import { randomUUID } from "node:crypto";

import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { BaldeAlocacao, ResultadoRateio, TipoRateio } from "../../generated/prisma/enums.js";
import { peloTexto } from "../../lib/ordemDoSqlite.js";
import { plural } from "../../utils/plural.js";
import { camposDoModalDasRegras } from "../cadastros/edicao/definicoesCadastros.js";
import { nomeDaUnidade as nomeNoCadastro } from "../cadastros/nomesDasUnidades.js";
import {
  baldeDosItens,
  camposDaLinhaDaChave,
  CHAVES,
  itensDaRegra,
  linhasDaChave,
  montarRegra,
  NOME_DA_CHAVE,
  NOME_DO_RESULTADO,
  NOME_DO_TIPO,
  RegraDeRateioError,
  resumoDaRegra,
  semEfeitoNaDRE,
  validarItens,
  type ItensValidados,
  type RegraCarregada,
} from "../rateios/regrasDeRateio.js";
import { avisosDosRateios, chavesExigidas, mesesDoAno, type RegraDoMes } from "../volumes/vigenciaDosRateios.js";
import { vigenciaDaSituacao } from "../volumes/vigenciasRateio.js";

/**
 * As Regras de Rateio de cada cenário analítico (21/11/2026, pedido do Adão: a aba Regras de Rateio das Configurações; desde
 * 03/12/2026, a Etapa 3 da reformulação dos rateios, no modelo das Regras de Rateio unificadas dos Cadastros Gerais de 02/12/2026):
 * a cópia da aba Regras de Rateio dos Cadastros Gerais (só o escopo GERAL: o cenário não tem tarefas nem documentos), cada regra
 * com o Rótulo (único no cenário), o Tipo (Paramétrico, Resultados, Fixo ou Unidade) e os itens (sem vigência desde 14/12/2026, os
 * Exercícios: a regra ativa vale em todos os meses do cenário, e cada chave tem uma ativa), editada pelo mesmo
 * modal da aba dos Cadastros Gerais. Como lá, as regras das cinco chaves guardam os itens em cenarios_regras_rateio — de que o
 * cálculo do cenário (percentuaisPelasRegras) e os meses sem regra (Congelar, Reabrir, Criar Revisão) leem, como antes — e o Tipo e a
 * Chave delas não mudam; as demais guardam os itens em cenarios_rateios_itens e dão o balde dos centros pelo destino delas. Os
 * centros do cenário apontam a regra deles (cenarios_centros_custo.cenario_rateio_id), e o balde do centro é o da regra.
 *
 * A cópia é tirada na criação do cenário (a revisão e a cópia de um cenário levam as do cenário de origem; os de antes, na migração
 * de 03/12/2026) e o "Trazer Novos" traz as regras que surgiram depois no exercício do cenário dos Cadastros Gerais; a de uma chave que
 * já tem regra ativa no cenário vem inativa (volta em `conflitos`, com o motivo).
 */

type Tx = Prisma.TransactionClient;

export class RegraDoCenarioError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

const nomeDaChave = (c: string) => NOME_DA_CHAVE[c] ?? c;
const texto = (v: unknown) => (v === undefined || v === null ? null : String(v).trim() || null);
const exigir = (v: unknown, rotulo: string) => {
  const t = texto(v);
  if (!t) throw new RegraDoCenarioError(400, `${rotulo} é obrigatório.`);
  return t;
};
const booleano = (v: unknown) => v === true || v === "true" || v === 1 || v === "1";
/** As recusas das regras dos Cadastros Gerais (validarItens, linhasDaChave, dataDoMes) como recusas do cenário. */
async function comoDoCenario<T>(f: () => T | Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof RegraDeRateioError) throw new RegraDoCenarioError(e.status, e.message);
    throw e;
  }
}

/**
 * As regras do cenário no formato do cálculo (vigenciaDosRateios): o id da regra de origem (o da cópia, na regra só do cenário) e
 * a data de alteração — a assinatura das regras do cálculo (Recalcular) segue a mesma enquanto a cópia for igual às de origem.
 */
export async function regrasDoCenario(db: Pick<Tx, "cenarioRegraRateio">, cenarioId: string): Promise<RegraDoMes[]> {
  const rs = await db.cenarioRegraRateio.findMany({
    where: { cenarioId },
    select: { id: true, origemId: true, chave: true, destino: true, percentualFixo: true, atualizadoEm: true, cenarioRateio: { select: { ativo: true } } },
  });
  // A ordem das de Cadastros Gerais (regrasDeRateio): o id (o da origem) e a chave pelo texto. A vigência vem da situação da regra
  // (14/12/2026, os Exercícios): a ativa vale em todos os meses, a inativa em nenhum.
  return rs
    .map(({ origemId, cenarioRateio, ...r }) => {
      const v = vigenciaDaSituacao(cenarioRateio?.ativo ?? true);
      return { ...r, id: origemId ?? r.id, vigenciaInicio: v.inicio, vigenciaFim: v.fim };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .sort(peloTexto((r) => r.chave));
}

// ------------------------------------------------------------------ a leitura
export type RegraDoCenarioCarregada = RegraCarregada & { origemId: string | null };

/** As regras do cenário (ou só a `id`) no formato das dos Cadastros Gerais (carregarRegras), com a origem. */
export async function carregarRegrasDoCenario(db: Pick<Tx, "cenarioRateio">, cenarioId: string, id?: string): Promise<RegraDoCenarioCarregada[]> {
  const rs = await db.cenarioRateio.findMany({
    where: { cenarioId, ...(id ? { id } : {}) },
    orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    include: {
      itens: { orderBy: { ordem: "asc" }, include: { unidadeNegocio: { select: { codigo: true } } } },
      regras: { orderBy: { ordem: "asc" }, select: { destino: true, origemDoVolume: true, percentualFixo: true, chave: true, linhas: { select: { linhaId: true, percentual: true } } } },
    },
  });
  return rs.map((r) => ({ ...montarRegra({ ...r, escopo: "GERAL", origem: null }), origemId: r.origemId }));
}

/** O nome de cada unidade no cenário (a cópia das Unidades), pelo código; sem a cópia, o dos Cadastros Gerais. */
async function nomesDasUnidadesDoCenario(db: Pick<Tx, "cenarioUnidade">, cenarioId: string) {
  const us = await db.cenarioUnidade.findMany({ where: { cenarioId, unidadeNegocioId: { not: null } }, select: { nome: true, unidadeNegocio: { select: { codigo: true } } } });
  const nomes = new Map(us.flatMap((u) => (u.unidadeNegocio ? [[u.unidadeNegocio.codigo, u.nome] as const] : [])));
  return (codigo: number) => nomes.get(codigo) ?? nomeNoCadastro(codigo);
}

/**
 * A aba Regras de Rateio de um cenário: as regras (o Resumo, os centros do cenário que as usam), as listas do modal (as
 * mesmas da aba dos Cadastros Gerais) e os avisos dos meses do exercício (os sem regra e os conjuntos fixos que não somam 100%).
 */
export async function abaDasRegras(db: Pick<Tx, "cenarioRateio" | "cenarioCentroCusto" | "cenarioUnidade" | "cenarioRegraRateio">, cenarioId: string, ano: number) {
  const [regras, centros, nomeDaUnidade, doCalculo, campos, baldes] = await Promise.all([
    carregarRegrasDoCenario(db, cenarioId),
    db.cenarioCentroCusto.groupBy({ by: ["cenarioRateioId"], where: { cenarioId, cenarioRateioId: { not: null } }, _count: { _all: true } }),
    nomesDasUnidadesDoCenario(db, cenarioId),
    regrasDoCenario(db, cenarioId),
    camposDoModalDasRegras(getPrismaClient()),
    // As chaves que o cenário exige (base teste 3600): a Logística só com algum centro de custo dele nela.
    db.cenarioCentroCusto.findMany({ where: { cenarioId, ativo: true }, select: { balde: true }, distinct: ["balde"] }),
  ]);
  const nCentros = new Map(centros.map((c) => [c.cenarioRateioId, c._count._all]));
  return {
    avisos: avisosDosRateios(doCalculo, mesesDoAno(ano), "Configurações / Regras de Rateio", chavesExigidas(baldes.map((c) => c.balde))),
    campos,
    regras: regras.map((r) => ({
      id: r.id,
      nome: r.nome,
      tipo: r.tipo,
      chave: r.chave,
      // O tipo Unidade no cenário (sem movimentos nem tarefas): a filial em que os centros do grupo mais lançaram (centrosCenario.ts).
      resumo: r.tipo === "UNIDADE" ? "A unidade da filial em que os centros do grupo mais lançaram" : resumoDaRegra(r, nomeDaUnidade),
      centros: nCentros.get(r.id) ?? 0,
      ativo: r.ativo,
      /** Incluída só no cenário (sem a regra de origem nos Cadastros Gerais). */
      doCenario: !r.origemId,
      semEfeitoNaDRE: semEfeitoNaDRE(r),
    })),
  };
}

/** Uma regra do cenário para o modal, no formato do `ler` da aba dos Cadastros Gerais (sem as contas: o cenário não as tem). */
export async function lerRegra(db: Pick<Tx, "cenarioRateio" | "cenarioCentroCusto" | "unidadeNegocio">, cenarioId: string, regraId: string) {
  const [r] = await carregarRegrasDoCenario(db, cenarioId, regraId);
  if (!r) return null;
  const [centros, unidades] = await Promise.all([
    db.cenarioCentroCusto.count({ where: { cenarioId, cenarioRateioId: r.id } }),
    db.unidadeNegocio.findMany({ select: { id: true, codigo: true } }),
  ]);
  const idDa = new Map(unidades.map((u) => [u.codigo, u.id]));
  return {
    id: r.id,
    nome: r.nome,
    escopo: "GERAL" as const,
    origem: null,
    tipo: r.tipo,
    resultado: r.resultado,
    chave: r.chave,
    balde: r.balde,
    ativo: r.ativo,
    parametrico: r.parametrico.map((i) => ({ unidadeId: idDa.get(i.unidade) ?? "", chave: i.chave, origemDoVolume: i.origem })),
    fixo: r.fixo.map((u) => ({
      unidadeId: idDa.get(u.unidade) ?? "",
      percentual: Math.round(u.percentual * 1e6) / 1e4,
      linhas: [...u.linhas].map(([linhaId, p]) => ({ linhaId, percentual: Math.round(p * 1e6) / 1e4 })),
    })),
    centros,
    contas: 0,
    usada: false,
    semEfeitoNaDRE: semEfeitoNaDRE(r),
    doCenario: !r.origemId,
  };
}

// ------------------------------------------------------------- a gravação
/** O texto de uma regra no Histórico: o Rótulo, o Tipo (e a chave) e a situação. */
const descricaoDaRegra = (r: { nome: string; tipo: string; chave: string | null; ativo: boolean }) =>
  `${r.nome} (${NOME_DO_TIPO[r.tipo] ?? r.tipo}${r.chave ? ` de ${nomeDaChave(r.chave)}` : ""}${r.ativo ? "" : ", inativa"})`;

/**
 * Inclui (sem `regraId`) ou altera uma regra do cenário pelo corpo do modal da aba dos Cadastros Gerais ({ nome, tipo, resultado,
 * ativo, parametrico, fixo }), com as regras de lá: o Rótulo único no cenário; nas regras de chave, o Tipo e a Chave não mudam, os
 * itens vão às cenarios_regras_rateio e só uma regra da chave fica ativa no cenário (14/12/2026, sem a vigência); o
 * balde derivado dos itens; a regra em uso por centros do cenário não perde o balde nem se inativa, e os centros dela acompanham o
 * balde. Devolve o id, a descrição para o Histórico e os centros que mudaram de balde (`centros`: os grupos do cenário mudam).
 */
export async function gravarRegra(tx: Tx, cenarioId: string, regraId: string | null, v: Record<string, unknown>): Promise<{ id: string; descricao: string; centros: number }> {
  const [antes] = regraId ? await carregarRegrasDoCenario(tx, cenarioId, regraId) : [];
  if (regraId && !antes) throw new RegraDoCenarioError(404, "Regra não encontrada no cenário.");
  const nome = exigir(v.nome, "O Rótulo");
  const outra = await tx.cenarioRateio.findFirst({ where: { cenarioId, nome: { equals: nome, mode: "insensitive" } }, select: { id: true } });
  if (outra && outra.id !== regraId) throw new RegraDoCenarioError(409, `Já existe uma Regra de Rateio com o Rótulo ${nome} no cenário.`);
  const tipo = antes?.chave ? antes.tipo : exigir(v.tipo, "O Tipo");
  if (!NOME_DO_TIPO[tipo]) throw new RegraDoCenarioError(400, `Tipo ${tipo} desconhecido.`);
  const resultado = tipo === "RESULTADOS" ? exigir(v.resultado, "O Resultado") : null;
  if (resultado && !NOME_DO_RESULTADO[resultado]) throw new RegraDoCenarioError(400, `Resultado ${resultado} desconhecido.`);
  const ativo = v.ativo === undefined ? true : booleano(v.ativo);
  const centros = antes ? await tx.cenarioCentroCusto.count({ where: { cenarioId, cenarioRateioId: antes.id } }) : 0;
  if (antes && !ativo && centros)
    throw new RegraDoCenarioError(
      400,
      antes.chave
        ? `A regra está em ${centros} ${plural(centros, "centro", "centros")} de custo do cenário: para trocar a regra da chave, ative a outra (ela fica no lugar desta, com os centros).`
        : `A regra está em ${centros} ${plural(centros, "centro", "centros")} de custo do cenário: troque a regra deles antes de inativá-la.`,
    );
  const chave = antes?.chave ?? null;
  // As unidades e as linhas são as dos Cadastros Gerais (lidas fora da transação, como no cadastro).
  const validados: ItensValidados = await comoDoCenario(() => validarItens(getPrismaClient(), tipo, { parametrico: v.parametrico as never, fixo: v.fixo as never }, chave));
  const balde: BaldeAlocacao | null = chave
    ? (chave as BaldeAlocacao)
    : baldeDosItens(
        tipo,
        validados.parametrico,
        validados.fixo.map((u) => ({ unidade: u.unidade, percentual: u.percentual, linhas: u.linhas.map((l) => ({ codigo: l.codigo, percentual: l.percentual })) })),
      );
  // A regra já escolhida por centros não pode perder o destino na DRE (eles ficariam sem destino).
  if (antes?.balde && !balde && centros)
    throw new RegraDoCenarioError(
      400,
      `A regra está em ${centros} ${plural(centros, "centro", "centros")} de custo do cenário, e a DRE ainda não divide uma regra assim entre as unidades: troque a regra deles antes, ou deixe a regra numa unidade só.`,
    );
  const campos = { nome, tipo: tipo as TipoRateio, resultado: resultado as ResultadoRateio | null, balde, ativo };
  const id = antes
    ? (await tx.cenarioRateio.update({ where: { id: antes.id }, data: campos, select: { id: true } })).id
    : (await tx.cenarioRateio.create({ data: { ...campos, cenarioId, origemId: null, chave: null, ordem: 100 + (await tx.cenarioRateio.count({ where: { cenarioId } })) }, select: { id: true } })).id;
  // Uma regra ativa por chave no cenário (14/12/2026, os Exercícios): ativar esta inativa a outra da chave, e os centros dela passam a esta.
  let trocada: string | null = null;
  if (chave && ativo) {
    const outras = await tx.cenarioRateio.findMany({ where: { cenarioId, chave: chave as BaldeAlocacao, ativo: true, NOT: { id } }, select: { id: true, nome: true } });
    if (outras.length) {
      await tx.cenarioRateio.updateMany({ where: { id: { in: outras.map((o) => o.id) } }, data: { ativo: false } });
      await tx.cenarioCentroCusto.updateMany({ where: { cenarioId, cenarioRateioId: { in: outras.map((o) => o.id) } }, data: { cenarioRateioId: id } });
      trocada = outras.map((o) => o.nome).join(", ");
    }
  }
  if (chave) await gravarItensDaChave(tx, cenarioId, { id, chave, tipo }, validados);
  else {
    await tx.cenarioRateioItem.deleteMany({ where: { cenarioRateioId: id } });
    const itens = itensDaRegra(tipo, validados);
    if (itens.length) await tx.cenarioRateioItem.createMany({ data: itens.map((i) => ({ ...i, cenarioRateioId: id })) });
  }
  // O destino na DRE dos centros do cenário acompanha o da regra.
  const mudaram = balde ? (await tx.cenarioCentroCusto.updateMany({ where: { cenarioId, cenarioRateioId: id, OR: [{ balde: null }, { NOT: { balde } }] }, data: { balde } })).count : 0;
  return {
    id,
    descricao: `Regras de Rateio do cenário (Configurações): ${antes ? "alterada" : "incluída"} a regra ${descricaoDaRegra({ nome, tipo, chave, ativo })}${trocada ? `, no lugar de ${trocada} (inativa)` : ""}${mudaram ? `; ${mudaram} ${plural(mudaram, "centro de custo passou", "centros de custo passaram")} ao destino novo` : ""}`,
    centros: mudaram,
  };
}

/**
 * Grava os itens de uma regra de chave do cenário nas cenarios_regras_rateio dela, como gravarItensDaChave nos Cadastros Gerais
 * (uma por destino no Paramétrico; os quatro destinos da chave no Fixo, com os percentuais por linha), atualizadas no lugar (a
 * origem da cópia fica).
 */
async function gravarItensDaChave(tx: Tx, cenarioId: string, regra: { id: string; chave: string; tipo: string }, validados: ItensValidados) {
  const existentes = await tx.cenarioRegraRateio.findMany({ where: { cenarioId, cenarioRateioId: regra.id }, orderBy: { ordem: "asc" }, select: { id: true, destino: true, origemDoVolume: true } });
  const novas = await comoDoCenario(() => linhasDaChave(regra.chave, regra.tipo, validados, (destino) => existentes.find((e) => e.destino === destino)?.origemDoVolume));
  const unidades = new Map((await tx.unidadeNegocio.findMany({ select: { id: true, codigo: true } })).map((u) => [u.codigo, u.id]));
  const ordem = await tx.cenarioRegraRateio.count({ where: { cenarioId } });
  const usadas = new Set<string>();
  for (const [k, n] of novas.entries()) {
    const dados = { ...camposDaLinhaDaChave(regra, n, unidades), cenarioRateioId: regra.id };
    const e = existentes.find((x) => x.destino === n.destino && !usadas.has(x.id));
    const id = e
      ? (await tx.cenarioRegraRateio.update({ where: { id: e.id }, data: dados, select: { id: true } })).id
      : (await tx.cenarioRegraRateio.create({ data: { ...dados, cenarioId, origemId: null, ordem: ordem + k + 1 }, select: { id: true } })).id;
    usadas.add(id);
    await tx.cenarioRegraRateioLinha.deleteMany({ where: { cenarioRegraRateioId: id } });
    const linhas = n.linhas.filter((l) => l.percentual > 0);
    if (linhas.length) await tx.cenarioRegraRateioLinha.createMany({ data: linhas.map((l) => ({ cenarioRegraRateioId: id, linhaId: l.linhaId, percentual: new Prisma.Decimal((l.percentual / 100).toFixed(6)) })) });
  }
  const sair = existentes.filter((e) => !usadas.has(e.id));
  if (sair.length) await tx.cenarioRegraRateio.deleteMany({ where: { id: { in: sair.map((e) => e.id) } } });
}

/** Exclui uma regra do cenário (com os itens e, na de chave, as cenarios_regras_rateio dela); a regra em uso por centros fica. */
export async function excluirRegra(tx: Tx, cenarioId: string, regraId: string): Promise<{ id: string; descricao: string }> {
  const r = await tx.cenarioRateio.findFirst({ where: { id: regraId, cenarioId } });
  if (!r) throw new RegraDoCenarioError(404, "Regra não encontrada no cenário.");
  const centros = await tx.cenarioCentroCusto.count({ where: { cenarioId, cenarioRateioId: r.id } });
  if (centros) throw new RegraDoCenarioError(409, `A regra está em ${centros} ${plural(centros, "centro", "centros")} de custo do cenário: troque a regra deles antes de excluí-la.`);
  await tx.cenarioRegraRateio.deleteMany({ where: { cenarioId, cenarioRateioId: r.id } });
  await tx.cenarioRateio.delete({ where: { id: r.id } });
  return { id: r.id, descricao: `Regras de Rateio do cenário (Configurações): excluída a regra ${descricaoDaRegra({ nome: r.nome, tipo: r.tipo, chave: r.chave, ativo: r.ativo })}` };
}

// ------------------------------------------------------- as cópias e os centros
/** Uma regra do cenário na escolha da regra de um centro. */
export type RegraParaOCentro = { id: string; nome: string; chave: string | null; balde: string | null; ativo: boolean; ordem: number };

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, "pt-BR");
/**
 * A regra de um balde no cenário (o centro sem a cópia da regra de origem): numa chave, a regra ativa da chave (sem ela, a primeira na
 * ordem; 14/12/2026, sem a vigência); nos demais, a primeira regra ativa (na ordem) sem chave com esse balde.
 */
export function regraDoBalde<T extends RegraParaOCentro>(regras: T[], balde: string | null): T | null {
  if (!balde) return null;
  if ((CHAVES as readonly string[]).includes(balde))
    return (
      regras
        .filter((r) => r.chave === balde)
        .sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.ordem - b.ordem || porNome(a, b))[0] ?? null
    );
  return regras.filter((r) => !r.chave && r.ativo && r.balde === balde).sort((a, b) => a.ordem - b.ordem || porNome(a, b))[0] ?? null;
}

/**
 * A regra de um centro do cenário (03/12/2026; a mesma decisão da migração): a cópia da regra do centro de origem (`regraDaOrigem`,
 * já a do cenário) quando o balde dela é o do centro; senão, a do balde (regraDoBalde). Sem balde, nenhuma: o balde do centro fica.
 */
export function regraDoCentro(centro: { balde: string | null; regraDaOrigem: string | null | undefined }, regras: RegraParaOCentro[]): string | null {
  if (!centro.balde) return null;
  const copia = centro.regraDaOrigem ? regras.find((r) => r.id === centro.regraDaOrigem) : undefined;
  if (copia && copia.balde === centro.balde) return copia.id;
  return regraDoBalde(regras, centro.balde)?.id ?? null;
}

/** As regras do cenário para a escolha da regra dos centros, com o id da regra de origem de cada uma. */
export async function regrasParaOsCentros(db: Pick<Tx, "cenarioRateio">, cenarioId: string) {
  const rs = await db.cenarioRateio.findMany({
    where: { cenarioId },
    orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    select: { id: true, origemId: true, nome: true, chave: true, balde: true, ativo: true, ordem: true },
  });
  return rs;
}

/**
 * Tira a cópia das regras para o cenário: as do cenário `de` (a revisão e a cópia de um cenário), quando ele tem cópia; senão, as da
 * aba Regras de Rateio dos Cadastros Gerais de hoje (com a origem). As linhas das chaves levam a data de alteração delas (a
 * assinatura das regras do cálculo segue a mesma). Devolve a regra de `de` (ou dos Cadastros Gerais) → a da cópia nova, para os
 * centros copiados apontarem a cópia.
 */
export async function copiarRegras(tx: Tx, cenarioId: string, de: string | null): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const doCenario = de ? await tx.cenarioRateio.findMany({ where: { cenarioId: de }, include: { itens: true } }) : [];
  if (doCenario.length) {
    for (const r of doCenario) mapa.set(r.id, randomUUID());
    await tx.cenarioRateio.createMany({ data: doCenario.map(({ id, criadoEm: _c, cenarioId: _ce, itens: _i, ...r }) => ({ ...r, id: mapa.get(id)!, cenarioId })) });
    const itens = doCenario.flatMap((r) => r.itens.map(({ id: _id, cenarioRateioId, ...i }) => ({ ...i, cenarioRateioId: mapa.get(cenarioRateioId)! })));
    if (itens.length) await tx.cenarioRateioItem.createMany({ data: itens });
    const regras = await tx.cenarioRegraRateio.findMany({ where: { cenarioId: de! }, include: { linhas: true } });
    const ids = new Map(regras.map((r) => [r.id, randomUUID()]));
    if (regras.length)
      await tx.cenarioRegraRateio.createMany({
        data: regras.map(({ id, criadoEm: _c, cenarioId: _ce, linhas: _l, cenarioRateioId, ...r }) => ({ ...r, id: ids.get(id)!, cenarioId, cenarioRateioId: cenarioRateioId ? (mapa.get(cenarioRateioId) ?? null) : null })),
      });
    const linhas = regras.flatMap((r) => r.linhas.map((l) => ({ cenarioRegraRateioId: ids.get(r.id)!, linhaId: l.linhaId, percentual: l.percentual })));
    if (linhas.length) await tx.cenarioRegraRateioLinha.createMany({ data: linhas });
    return mapa;
  }
  const gerais = await tx.rateio.findMany({ where: { escopo: "GERAL" }, include: { itens: true } });
  await criarCopiasDasGerais(tx, cenarioId, gerais, mapa);
  // As linhas das chaves sem regra (não há desde 02/12/2026): entram no cálculo, como antes, sem a regra.
  const soltas = await tx.regraRateio.findMany({ where: { rateioId: null }, include: { linhas: true } });
  await criarLinhasDasChaves(tx, cenarioId, soltas, null);
  return mapa;
}

type RegraGeral = Prisma.RateioGetPayload<{ include: { itens: true } }>;
type LinhaGeral = Prisma.RegraRateioGetPayload<{ include: { linhas: true } }>;

/** Cria no cenário a cópia das regras dos Cadastros Gerais (os nomes dados em `nomes`, ou o delas), com os itens e as linhas. */
async function criarCopiasDasGerais(tx: Tx, cenarioId: string, gerais: RegraGeral[], mapa: Map<string, string>, nomes = new Map<string, string>(), inativas = new Set<string>()) {
  if (!gerais.length) return;
  for (const r of gerais) mapa.set(r.id, randomUUID());
  await tx.cenarioRateio.createMany({
    data: gerais.map((r) => ({
      id: mapa.get(r.id)!,
      cenarioId,
      origemId: r.id,
      nome: nomes.get(r.id) ?? r.nome,
      tipo: r.tipo,
      resultado: r.resultado,
      chave: r.chave,
      balde: r.balde,
      ativo: r.ativo && !inativas.has(r.id),
      ordem: r.ordem,
    })),
  });
  const itens = gerais.flatMap((r) =>
    r.itens.map((i) => ({ cenarioRateioId: mapa.get(r.id)!, unidadeNegocioId: i.unidadeNegocioId, chave: i.chave, origemDoVolume: i.origemDoVolume, linhaId: i.linhaId, percentual: i.percentual, ordem: i.ordem })),
  );
  if (itens.length) await tx.cenarioRateioItem.createMany({ data: itens });
  const daChave = gerais.filter((r) => r.chave).map((r) => r.id);
  if (!daChave.length) return;
  const linhas = await tx.regraRateio.findMany({ where: { rateioId: { in: daChave } }, include: { linhas: true } });
  for (const id of daChave)
    await criarLinhasDasChaves(
      tx,
      cenarioId,
      linhas.filter((l) => l.rateioId === id),
      mapa.get(id)!,
    );
}

/** Cria no cenário a cópia das linhas de uma regra de chave dos Cadastros Gerais (com a origem e a data de alteração delas). */
async function criarLinhasDasChaves(tx: Tx, cenarioId: string, linhas: LinhaGeral[], cenarioRateioId: string | null) {
  if (!linhas.length) return;
  const ids = new Map(linhas.map((r) => [r.id, randomUUID()]));
  await tx.cenarioRegraRateio.createMany({
    data: linhas.map((r) => ({
      id: ids.get(r.id)!,
      cenarioId,
      origemId: r.id,
      cenarioRateioId,
      chave: r.chave,
      destino: r.destino,
      unidadeDestinoId: r.unidadeDestinoId,
      rotulo: r.rotulo,
      baseFisica: r.baseFisica,
      origemDoVolume: r.origemDoVolume,
      percentualFixo: r.percentualFixo,
      ordem: r.ordem,
      atualizadoEm: r.atualizadoEm,
    })),
  });
  const porLinha = linhas.flatMap((r) => r.linhas.map((l) => ({ cenarioRegraRateioId: ids.get(r.id)!, linhaId: l.linhaId, percentual: l.percentual })));
  if (porLinha.length) await tx.cenarioRegraRateioLinha.createMany({ data: porLinha });
}

/** Um Rótulo livre no cenário: o da regra, ou com " (2)", " (3)"… quando já há outro igual. */
export function nomeLivre(nome: string, usados: Set<string>) {
  let n = 1;
  let candidato = nome;
  while (usados.has(candidato.toLocaleLowerCase("pt-BR"))) candidato = `${nome} (${++n})`;
  usados.add(candidato.toLocaleLowerCase("pt-BR"));
  return candidato;
}

/**
 * O "Trazer Novos" das regras: as da aba Regras de Rateio do exercício do cenário nos Cadastros Gerais ainda sem cópia no cenário (pela
 * origem), com os itens e as linhas das chaves. A ativa de uma chave que já tem regra ativa no cenário vem inativa (14/12/2026, sem a
 * vigência: uma ativa por chave): volta em `conflitos`, com o motivo. Devolve os Rótulos das trazidas e os avisos.
 */
export async function trazerNovasRegras(tx: Tx, cenarioId: string): Promise<{ regras: string[]; conflitos: string[] }> {
  const [gerais, minhas] = await Promise.all([
    tx.rateio.findMany({ where: { escopo: "GERAL" }, orderBy: [{ ordem: "asc" }, { nome: "asc" }], include: { itens: true } }),
    tx.cenarioRateio.findMany({ where: { cenarioId }, select: { origemId: true, nome: true, chave: true, ativo: true } }),
  ]);
  const copiadas = new Set(minhas.flatMap((r) => (r.origemId ? [r.origemId] : [])));
  const novas = gerais.filter((r) => !copiadas.has(r.id));
  if (!novas.length) return { regras: [], conflitos: [] };
  // A regra ativa de cada chave no cenário (e as que vão chegando).
  const ativaDaChave = new Map(minhas.flatMap((r) => (r.chave && r.ativo ? [[r.chave as string, r.nome] as const] : [])));
  const usados = new Set(minhas.map((r) => r.nome.toLocaleLowerCase("pt-BR")));
  const nomes = new Map<string, string>();
  const inativas = new Set<string>();
  const conflitos: string[] = [];
  for (const r of novas) {
    nomes.set(r.id, nomeLivre(r.nome, usados));
    if (!r.chave || !r.ativo) continue;
    const outra = ativaDaChave.get(r.chave);
    if (outra) {
      inativas.add(r.id);
      conflitos.push(`A regra ${nomes.get(r.id)} (${nomeDaChave(r.chave)}) veio inativa: o cenário já tem a regra ${outra} ativa da chave. Para usá-la, marque Ativa nela em Configurações › Regras de Rateio: a ${outra} fica inativa, e os centros dela passam a esta.`);
    } else ativaDaChave.set(r.chave, nomes.get(r.id)!);
  }
  await criarCopiasDasGerais(tx, cenarioId, novas, new Map(), nomes, inativas);
  return { regras: novas.map((r) => nomes.get(r.id) ?? r.nome), conflitos };
}
