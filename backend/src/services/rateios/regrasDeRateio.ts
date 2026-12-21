import { Prisma } from "../../generated/prisma/client.js";
import type { BaldeAlocacao } from "../../generated/prisma/enums.js";
import { getPrismaClient } from "../../config/prisma.js";
import { LINHAS_DE_MONTAGEM } from "../../lib/linhas.js";
import { LINHAS_TOTAIS } from "../volumes/totaisOperacao.js";
import { valeNoMes, vigenciaDaSituacao } from "../volumes/vigenciasRateio.js";
import type { ItemDaReceita, Volume } from "../resultadosLinha/basesDasLinhas.js";

/**
 * As Regras de Rateio (02/12/2026, pedido do Adão): a aba Regras de Rateio (as regras dos centros de custo e das contas) e a aba
 * Rateios sem Tarefa (os movimentos dos centros de obra sem tarefa, pela Origem: Produção, Serviços ou Despesas). Cada regra tem o
 * Rótulo, o Tipo e a vigência:
 *
 * - Paramétrico: os itens Unidade, Chave e Destino (a linha dos Totais das Listas): cada unidade fica com o volume dos destinos
 *   dela sobre o de todos, e cada linha da unidade, com o volume dela nesses destinos (a chave vale também entre as linhas);
 * - Resultados: a Receita Bruta ou a Líquida de cada unidade e linha (Matriz, Filial e Serviços); Despesas, RN e Leben não recebem;
 * - Fixo: o percentual de cada unidade (somando 100%) e, nas unidades com linhas, o de cada linha dentro da unidade (somando 100%);
 * - Unidade: a unidade da filial do movimento (Matriz ou Filial); nas linhas, a tarefa (sem ela, segue o próximo passo).
 *
 * A DRE por unidade (até a Etapa 2 da reformulação) segue o balde da regra, derivado dos itens: o de uma unidade só, o UNIDADE,
 * ou a chave nas regras das cinco chaves de sempre — cujos itens ficam em regras_rateio (o retrato dos volumes, os percentuais
 * fixos e os cenários continuam como antes). As regras de várias unidades sem chave e as de Resultados ainda não têm balde:
 * valem nas linhas (os Rateios sem Tarefa) e esperam a DRE para os centros e as contas.
 */

// A Logística (20/12/2026, base teste 3600, pedido do Adão): rateia entre a Matriz e a Filial pela expedição do mês (m³).
export const CHAVES = ["PROJETO", "PRODUCAO", "METALURGIA", "ARMADURA", "ACOMPANHAMENTO", "LOGISTICA"] as const;
export const NOME_DA_CHAVE: Record<string, string> = { PROJETO: "Projeto", PRODUCAO: "Produção", METALURGIA: "Metalurgia", ARMADURA: "Armadura", ACOMPANHAMENTO: "Acompanhamento", LOGISTICA: "Logística" };
export const NOME_DO_TIPO: Record<string, string> = { PARAMETRICO: "Paramétrico", RESULTADOS: "Resultados", FIXO: "Fixo", UNIDADE: "Unidade" };
export const NOME_DA_ORIGEM: Record<string, string> = { PRODUCAO: "Produção", SERVICOS: "Serviços", DESPESAS: "Despesas" };
export const NOME_DO_RESULTADO: Record<string, string> = { RECEITA_BRUTA: "Receita Bruta", RECEITA_LIQUIDA: "Receita Líquida" };

/** As chaves de cada lista dos Totais (a Expedição é a base da Logística; a Montagem não é base de nenhuma). */
const CHAVES_DA_LISTA: Record<string, string[]> = {
  PROJETO: ["PROJETO"],
  PRODUCAO: ["PRODUCAO"],
  PRODUCAO_PISTA: ["PRODUCAO"],
  PRODUCAO_METALURGIA: ["METALURGIA"],
  PRODUCAO_ARMADURA: ["ARMADURA"],
  ACOMPANHAMENTO: ["ACOMPANHAMENTO"],
  EXPEDICAO: ["LOGISTICA"],
};
/** O destino de cada linha dos Totais (11/10/2026): o da unidade ou do serviço que ela mede (as pistas são da Filial). */
export const DESTINO_DO_TOTAL: Record<string, string> = {
  PROJETOS_MATRIZ: "MATRIZ",
  PROJETOS_FILIAL: "FILIAL",
  PREFABRICADO_MATRIZ: "MATRIZ",
  PREFABRICADO_FILIAL: "FILIAL",
  PREFABRICADO_PISTAS: "FILIAL",
  METALURGIA_MATRIZ: "MATRIZ",
  METALURGIA_FILIAL: "FILIAL",
  METALURGIA_MONTAGEM: "MONTAGEM",
  METALURGIA_COMPLEMENTAR: "COMPLEMENTAR",
  ARMADURA_MATRIZ: "MATRIZ",
  ARMADURA_FILIAL: "FILIAL",
  ARMADURA_MONTAGEM: "MONTAGEM",
  ARMADURA_COMPLEMENTAR: "COMPLEMENTAR",
  EXPEDICAO_MATRIZ: "MATRIZ",
  EXPEDICAO_FILIAL: "FILIAL",
  MONTAGEM: "MONTAGEM",
  ACOMPANHAMENTO_MONTAGEM: "MONTAGEM",
  ACOMPANHAMENTO_COMPLEMENTAR: "COMPLEMENTAR",
};
/** A unidade de cada destino: Matriz, Filial, ou Serviços para a Montagem e a Complementar. */
export const UNIDADE_DO_DESTINO: Record<string, number> = { MATRIZ: 1, FILIAL: 2, MONTAGEM: 3, COMPLEMENTAR: 3 };
const BASE_DA_MEDIDA: Record<string, "M3" | "KG" | "PISTA" | "DIA"> = { "m³": "M3", kg: "KG", und: "PISTA", d: "DIA" };
/** Os totais das Listas (a faixa acima de cada lista), com o rótulo como lá (sem o "(P)" ou "(S)" e com a medida) e as chaves. */
export const TOTAIS_DAS_LISTAS = LINHAS_TOTAIS.map((t) => ({
  codigo: t.codigo as string,
  rotulo: `${t.rotulo.replace(/^\([PS]\) /, "")} (${t.medida})`,
  chaves: CHAVES_DA_LISTA[t.tipo] ?? [],
  base: BASE_DA_MEDIDA[t.medida],
  destino: DESTINO_DO_TOTAL[t.codigo],
}));
/** Os destinos do Paramétrico: as linhas dos Totais que são base de alguma chave, com a chave, a unidade e o rótulo (com a medida). */
export const DESTINOS_DO_PARAMETRICO = LINHAS_TOTAIS.filter((t) => (CHAVES_DA_LISTA[t.tipo] ?? []).length).map((t) => ({
  codigo: t.codigo as string,
  rotulo: `${t.rotulo.replace(/^\([PS]\) /, "")} (${t.medida})`,
  rotuloDaRegra: t.rotulo,
  chave: CHAVES_DA_LISTA[t.tipo][0],
  destino: DESTINO_DO_TOTAL[t.codigo],
  unidade: UNIDADE_DO_DESTINO[DESTINO_DO_TOTAL[t.codigo]],
  base: BASE_DA_MEDIDA[t.medida],
}));
/** O balde (o destino na DRE) de uma unidade só, pelo código dela; em Serviços, pelo destino (Montagem ou Complementar). */
const BALDE_DA_UNIDADE: Record<number, BaldeAlocacao> = { 1: "MATRIZ", 2: "FILIAL", 4: "DESPESAS", 5: "RN", 6: "EXTRA", 7: "LEBEN" };
const BALDE_DO_DESTINO: Record<string, BaldeAlocacao> = { MATRIZ: "MATRIZ", FILIAL: "FILIAL", MONTAGEM: "OBRAS", COMPLEMENTAR: "COMPLEMENTAR" };
/** As unidades sem receita operacional (não recebem no tipo Resultados; Despesas, RN, Extra-Operacional e Leben). */
const COM_RECEITA = new Set([1, 2, 3]);

export class RegraDeRateioError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

// ------------------------------------------------------------------ a leitura
export type ItemParametrico = { unidade: number; chave: string; origem: string; destino: string };
/** Uma unidade de um Fixo: o percentual dela (0 a 1) e o de cada linha dentro dela (0 a 1). */
export type UnidadeFixa = { unidade: number; percentual: number; linhas: Map<string, number> };
export type RegraCarregada = {
  id: string;
  nome: string;
  escopo: "GERAL" | "SEM_TAREFA";
  tipo: "PARAMETRICO" | "RESULTADOS" | "FIXO" | "UNIDADE";
  origem: string | null;
  resultado: "RECEITA_BRUTA" | "RECEITA_LIQUIDA" | null;
  chave: string | null;
  balde: string | null;
  /**
   * A vigência derivada da situação (14/12/2026, os Exercícios: as regras não têm mais início e fim): a ativa vale em todos os meses,
   * a inativa em nenhum (vigenciaDaSituacao). O exercício (ou o cenário) já separa as regras de cada ano.
   */
  inicio: Date;
  fim: Date | null;
  ativo: boolean;
  ordem: number;
  parametrico: ItemParametrico[];
  fixo: UnidadeFixa[];
  /** Nas regras das chaves de percentual fixo: cada destino (Montagem e Complementar separados) com as linhas dele (0 a 1). */
  fixoPorDestino: Map<string, { percentual: number; linhas: Map<string, number> }>;
};

/**
 * Uma regra como sai das tabelas, com os itens (rateios_itens) e as linhas da chave (regras_rateio, com os percentuais por linha):
 * as dos Cadastros Gerais e, desde 03/12/2026 (Etapa 3 da reformulação dos rateios), as dos cenários analíticos.
 */
export type RegraLida = {
  id: string;
  nome: string;
  escopo: RegraCarregada["escopo"];
  tipo: RegraCarregada["tipo"];
  origem: string | null;
  resultado: RegraCarregada["resultado"];
  chave: string | null;
  balde: string | null;
  ativo: boolean;
  ordem: number;
  itens: Array<{ unidadeNegocio: { codigo: number }; chave: string | null; origemDoVolume: string | null; linhaId: string | null; percentual: Prisma.Decimal | null }>;
  regras: Array<{ destino: string; origemDoVolume: string; percentualFixo: Prisma.Decimal | null; chave: string; linhas: Array<{ linhaId: string; percentual: Prisma.Decimal }> }>;
};

/** As regras, com os itens (as das chaves, pelas regras_rateio delas). */
export async function carregarRegras(db: Pick<ReturnType<typeof getPrismaClient>, "rateio"> = getPrismaClient()): Promise<RegraCarregada[]> {
  const rs = await db.rateio.findMany({
    orderBy: [{ escopo: "asc" }, { ordem: "asc" }, { nome: "asc" }],
    include: {
      itens: { orderBy: { ordem: "asc" }, include: { unidadeNegocio: { select: { codigo: true } } } },
      regras: { orderBy: { ordem: "asc" }, select: { destino: true, origemDoVolume: true, percentualFixo: true, chave: true, linhas: { select: { linhaId: true, percentual: true } } } },
    },
  });
  return rs.map(montarRegra);
}

/** A regra lida no formato da apuração e das telas: os itens do Paramétrico e do Fixo (os das chaves, pelas linhas da chave). */
export function montarRegra(r: RegraLida): RegraCarregada {
  const parametrico: ItemParametrico[] = [];
  const fixo = new Map<number, UnidadeFixa>();
  const fixoPorDestino = new Map<string, { percentual: number; linhas: Map<string, number> }>();
  if (r.chave) {
    for (const x of r.regras) {
      const unidade = UNIDADE_DO_DESTINO[x.destino];
      if (x.percentualFixo === null) {
        parametrico.push({ unidade, chave: x.chave, origem: x.origemDoVolume, destino: x.destino });
        continue;
      }
      const p = Number(x.percentualFixo);
      const linhas = new Map(x.linhas.map((l) => [l.linhaId, Number(l.percentual)]));
      fixoPorDestino.set(x.destino, { percentual: p, linhas });
      // Na unidade, Montagem e Complementar juntas (Serviços): a linha fica com a parte dela no total da unidade.
      const u = fixo.get(unidade) ?? { unidade, percentual: 0, linhas: new Map<string, number>() };
      u.percentual += p;
      for (const [l, f] of linhas) u.linhas.set(l, (u.linhas.get(l) ?? 0) + f * p);
      fixo.set(unidade, u);
    }
    for (const u of fixo.values()) if (u.percentual > 0) for (const [l, v] of u.linhas) u.linhas.set(l, v / u.percentual);
  } else {
    for (const i of r.itens) {
      const unidade = i.unidadeNegocio.codigo;
      if (r.tipo === "PARAMETRICO" && i.origemDoVolume) {
        parametrico.push({ unidade, chave: i.chave ?? "", origem: i.origemDoVolume, destino: DESTINO_DO_TOTAL[i.origemDoVolume] ?? "" });
      } else if (r.tipo === "FIXO") {
        const u = fixo.get(unidade) ?? { unidade, percentual: 0, linhas: new Map<string, number>() };
        if (i.linhaId) u.linhas.set(i.linhaId, Number(i.percentual ?? 0));
        else u.percentual = Number(i.percentual ?? 0);
        fixo.set(unidade, u);
      }
    }
  }
  return {
    id: r.id,
    nome: r.nome,
    escopo: r.escopo,
    tipo: r.tipo,
    origem: r.origem,
    resultado: r.resultado,
    chave: r.chave,
    balde: r.balde,
    ...(({ inicio, fim }) => ({ inicio, fim }))(vigenciaDaSituacao(r.ativo)),
    ativo: r.ativo,
    ordem: r.ordem,
    parametrico,
    fixo: [...fixo.values()].sort((a, b) => a.unidade - b.unidade),
    fixoPorDestino,
  };
}

const vale = (r: RegraCarregada, ano: number, mes: number) => valeNoMes({ inicio: r.inicio, fim: r.fim }, ano, mes);

/**
 * A regra que vale no mês para um centro ou uma conta que aponta `id`: numa regra de chave, a da chave vigente no mês (os centros
 * de Produção seguem a "Produção 01/2027" em 2027); nas demais, ela mesma, se vigente. Nula sem regra no mês.
 */
export function regraNoMes(regras: RegraCarregada[], id: string | null | undefined, ano: number, mes: number): RegraCarregada | null {
  if (!id) return null;
  const r = regras.find((x) => x.id === id);
  if (!r) return null;
  if (r.chave) return (vale(r, ano, mes) ? r : null) ?? regras.find((x) => x.escopo === "GERAL" && x.chave === r.chave && vale(x, ano, mes)) ?? null;
  return vale(r, ano, mes) ? r : null;
}

/** A regra de um balde no mês (os lançamentos manuais, que escolhem o balde): a da chave, ou a primeira ativa com esse destino. */
export function regraDoBaldeNoMes(regras: RegraCarregada[], balde: string | null | undefined, ano: number, mes: number): RegraCarregada | null {
  if (!balde) return null;
  if ((CHAVES as readonly string[]).includes(balde)) return regras.find((x) => x.escopo === "GERAL" && x.chave === balde && vale(x, ano, mes)) ?? null;
  return regras.find((x) => x.escopo === "GERAL" && x.ativo && !x.chave && x.balde === balde && vale(x, ano, mes)) ?? null;
}

/** O Rateio sem Tarefa da Origem no mês (o primeiro ativo e vigente, na ordem). */
export function semTarefaNoMes(regras: RegraCarregada[], origem: string, ano: number, mes: number): RegraCarregada | null {
  return regras.find((x) => x.escopo === "SEM_TAREFA" && x.ativo && x.origem === origem && vale(x, ano, mes)) ?? null;
}

/**
 * Os pesos das linhas da unidade `u` numa regra (a parte do custo na unidade já é a da DRE; a regra só divide entre as linhas):
 * o volume de cada linha nos destinos da unidade (Paramétrico; `destino`, o da parte de rateio de uma chave, restringe a ele), o
 * percentual de cada linha (Fixo), a receita de cada linha (Resultados). Nulo quando a regra não leva nada às linhas da unidade
 * (o tipo Unidade, a unidade fora da regra, sem volume ou sem receita no mês): vale o próximo passo.
 */
export function pesosDaRegra(
  r: RegraCarregada,
  u: number,
  destino: string | undefined,
  dados: { volumes: Volume[]; receita: ItemDaReceita[] },
  unidadeDaLinha: Map<string, number>,
): Map<string, number> | null {
  const pesos = new Map<string, number>();
  const somar = (l: string, v: number) => pesos.set(l, (pesos.get(l) ?? 0) + v);
  if (r.tipo === "UNIDADE") return null;
  if (r.tipo === "RESULTADOS") {
    if (!COM_RECEITA.has(u)) return null;
    for (const i of dados.receita) {
      if (i.unidade !== u || !i.linhaId || i.natureza === "DEVOLUCOES_INVENTARIOS") continue;
      somar(i.linhaId, r.resultado === "RECEITA_LIQUIDA" ? i.liquida : i.bruta);
    }
  } else if (r.tipo === "FIXO" || (r.chave && r.fixoPorDestino.size)) {
    const linhas = destino && r.fixoPorDestino.has(destino) ? r.fixoPorDestino.get(destino)!.linhas : r.fixo.find((x) => x.unidade === u)?.linhas;
    for (const [l, p] of linhas ?? []) if (unidadeDaLinha.get(l) === u) somar(l, p);
  } else {
    const origens = new Set(r.parametrico.filter((i) => i.unidade === u && (!destino || !r.chave || i.destino === destino)).map((i) => i.origem));
    if (!origens.size) return null;
    for (const v of dados.volumes) if (origens.has(v.total) && unidadeDaLinha.get(v.linhaId) === u) somar(v.linhaId, v.quantidade);
  }
  for (const [l, v] of pesos) if (!(v > 0)) pesos.delete(l);
  return pesos.size ? pesos : null;
}

// --------------------------------------------------------- o destino na DRE
/**
 * O balde (o destino na DRE) de uma regra sem chave, pelos itens: UNIDADE no tipo Unidade; o da unidade, quando a regra leva tudo a
 * uma unidade só (em Serviços, Obras ou Complementar, pelos destinos do Paramétrico ou pelas linhas do Fixo: as de montagem são da
 * Montagem); nulo nas de várias unidades e nas de Resultados (a DRE ainda não as divide).
 */
export function baldeDosItens(
  tipo: string,
  parametrico: Array<{ unidade: number; origem: string }>,
  fixo: Array<{ unidade: number; percentual: number; linhas: Array<{ codigo: string; percentual: number }> }>,
): BaldeAlocacao | null {
  if (tipo === "UNIDADE") return "UNIDADE";
  if (tipo === "PARAMETRICO") {
    const destinos = new Set(parametrico.map((i) => DESTINO_DO_TOTAL[i.origem]));
    return destinos.size === 1 ? (BALDE_DO_DESTINO[[...destinos][0]] ?? null) : null;
  }
  if (tipo === "FIXO") {
    const com = fixo.filter((x) => x.percentual > 0);
    if (com.length !== 1) return null;
    const u = com[0];
    if (u.unidade !== 3) return BALDE_DA_UNIDADE[u.unidade] ?? null;
    const lados = new Set(u.linhas.filter((l) => l.percentual > 0).map((l) => (LINHAS_DE_MONTAGEM.has(l.codigo) ? "OBRAS" : "COMPLEMENTAR")));
    return lados.size === 1 ? ([...lados][0] as BaldeAlocacao) : null;
  }
  return null;
}

/** Por que a regra ainda não vale na DRE por unidade (nulo se vale): o texto do modal e da escolha nos centros e nas contas. */
export const semEfeitoNaDRE = (r: { escopo: string; balde: string | null }) =>
  r.escopo === "GERAL" && !r.balde
    ? "A DRE ainda não divide esta regra entre as unidades (várias unidades, ou Resultados): ela vale nas linhas, e os centros de custo e as contas só a escolhem quando a DRE passar a dividi-la."
    : null;

// ------------------------------------------------------------- a gravação
const MESES_TEXTO = /^(\d{4})-(\d{2})$/;
/** O mês MM/AAAA da tela (AAAA-MM) como data: o início no dia 1º, o fim no último dia do mês. */
export function dataDoMes(v: unknown, rotulo: string, fim = false): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const t = String(v).slice(0, 10);
  const m = MESES_TEXTO.exec(t.slice(0, 7));
  if (!m) throw new RegraDeRateioError(400, `${rotulo}: use o mês (MM/AAAA).`);
  const [ano, mes] = [Number(m[1]), Number(m[2])];
  if (mes < 1 || mes > 12) throw new RegraDeRateioError(400, `${rotulo}: mês inválido.`);
  return fim ? new Date(Date.UTC(ano, mes, 0)) : new Date(Date.UTC(ano, mes - 1, 1));
}
const pct = (v: unknown) => (v === null || v === undefined || v === "" ? NaN : Number(String(v).replace(",", ".")));
const textoPct = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

export type ItensEnviados = {
  parametrico?: Array<{ unidadeId?: string; chave?: string; origemDoVolume?: string }>;
  fixo?: Array<{ unidadeId?: string; percentual?: unknown; linhas?: Array<{ linhaId?: string; percentual?: unknown }> }>;
};

type Db = ReturnType<typeof getPrismaClient>;

/** As unidades vigentes (ativas) e as linhas ativas de cada uma (Matriz, Filial e Serviços). */
async function cadastrosDasUnidades(db: Db) {
  const [unidades, linhas] = await Promise.all([
    db.unidadeNegocio.findMany({ select: { id: true, codigo: true, nome: true, ativo: true } }),
    db.linha.findMany({ where: { tipo: { in: ["PRODUTO", "OBRA"] } }, select: { id: true, codigo: true, nome: true, ativo: true, unidadeNegocio: { select: { codigo: true } } } }),
  ]);
  return { unidades, linhas: linhas.map((l) => ({ ...l, unidade: l.unidadeNegocio?.codigo ?? null })) };
}

/**
 * Valida e normaliza os itens da tela no tipo da regra: Paramétrico (cada item com a unidade vigente, a chave e um destino da chave
 * na unidade; sem destino repetido), Fixo (as unidades vigentes somando 100%; nas unidades com linhas, as linhas ativas dela somando
 * 100%; a unidade com uma linha só fica com ela a 100%), Resultados e Unidade (sem itens).
 */
export async function validarItens(db: Db, tipo: string, itens: ItensEnviados, chaveDaRegra: string | null) {
  const { unidades, linhas } = await cadastrosDasUnidades(db);
  const unidadePorId = new Map(unidades.map((u) => [u.id, u]));
  const parametrico: Array<{ unidadeId: string; unidade: number; chave: string; origem: string }> = [];
  const fixo: Array<{ unidadeId: string; unidade: number; nome: string; percentual: number; linhas: Array<{ linhaId: string; codigo: string; percentual: number }> }> = [];
  if (tipo === "PARAMETRICO") {
    const enviados = (itens.parametrico ?? []).filter((i) => i.unidadeId || i.chave || i.origemDoVolume);
    if (!enviados.length) throw new RegraDeRateioError(400, "Inclua ao menos um destino na tabela (Unidade, Chave e Destino).");
    for (const [k, i] of enviados.entries()) {
      const u = unidadePorId.get(i.unidadeId ?? "");
      if (!u) throw new RegraDeRateioError(400, `Destino ${k + 1}: escolha a Unidade.`);
      if (!u.ativo) throw new RegraDeRateioError(400, `Destino ${k + 1}: a unidade ${u.nome} não está vigente.`);
      const chave = i.chave ?? "";
      if (!(CHAVES as readonly string[]).includes(chave)) throw new RegraDeRateioError(400, `Destino ${k + 1}: escolha a Chave.`);
      if (chaveDaRegra && chave !== chaveDaRegra) throw new RegraDeRateioError(400, `Destino ${k + 1}: a regra é da chave ${NOME_DA_CHAVE[chaveDaRegra]}; todas as linhas usam essa Chave.`);
      const d = DESTINOS_DO_PARAMETRICO.find((x) => x.codigo === i.origemDoVolume);
      if (!d) throw new RegraDeRateioError(400, `Destino ${k + 1}: escolha o Destino.`);
      if (d.chave !== chave) throw new RegraDeRateioError(400, `Destino ${k + 1}: o destino ${d.rotulo} não é da chave ${NOME_DA_CHAVE[chave]}.`);
      if (d.unidade !== u.codigo) throw new RegraDeRateioError(400, `Destino ${k + 1}: o destino ${d.rotulo} não é da unidade ${u.nome}.`);
      if (parametrico.some((x) => x.origem === d.codigo)) throw new RegraDeRateioError(400, `O destino ${d.rotulo} aparece mais de uma vez.`);
      parametrico.push({ unidadeId: u.id, unidade: u.codigo, chave, origem: d.codigo });
    }
  } else if (tipo === "FIXO") {
    const enviados = (itens.fixo ?? []).filter((i) => i.unidadeId);
    if (!enviados.length) throw new RegraDeRateioError(400, "Inclua ao menos uma unidade na tabela (Unidade e Percentual).");
    for (const i of enviados) {
      const u = unidadePorId.get(i.unidadeId!);
      if (!u) throw new RegraDeRateioError(400, "Unidade inexistente.");
      if (!u.ativo) throw new RegraDeRateioError(400, `A unidade ${u.nome} não está vigente.`);
      if (fixo.some((x) => x.unidadeId === u.id)) throw new RegraDeRateioError(400, `A unidade ${u.nome} aparece mais de uma vez.`);
      const p = pct(i.percentual);
      if (!Number.isFinite(p) || p < 0 || p > 100) throw new RegraDeRateioError(400, `${u.nome}: o percentual vai de 0% a 100%.`);
      const daUnidade = linhas.filter((l) => l.unidade === u.codigo);
      const ativas = daUnidade.filter((l) => l.ativo);
      let ls: Array<{ linhaId: string; codigo: string; percentual: number }> = [];
      if (p > 0 && daUnidade.length) {
        const enviadas = (i.linhas ?? []).filter((l) => l.linhaId && pct(l.percentual) !== 0 && String(l.percentual ?? "").trim() !== "");
        for (const l of enviadas) {
          const linha = daUnidade.find((x) => x.id === l.linhaId);
          if (!linha) throw new RegraDeRateioError(400, `${u.nome}: uma das linhas não é da unidade.`);
          const v = pct(l.percentual);
          if (!Number.isFinite(v) || v < 0 || v > 100) throw new RegraDeRateioError(400, `${u.nome}: o percentual de cada linha vai de 0% a 100%.`);
          if (!linha.ativo && v > 0) throw new RegraDeRateioError(400, `${u.nome}: a linha ${linha.nome} está inativa; passe o percentual dela a outra linha.`);
          ls.push({ linhaId: linha.id, codigo: linha.codigo, percentual: v });
        }
        if (!ls.length && ativas.length === 1) ls = [{ linhaId: ativas[0].id, codigo: ativas[0].codigo, percentual: 100 }];
        const soma = ls.reduce((s, l) => s + l.percentual, 0);
        if (Math.abs(soma - 100) > 0.005) throw new RegraDeRateioError(400, `${u.nome}: os percentuais das linhas somam ${textoPct(soma)}%; precisam somar 100%.`);
      }
      fixo.push({ unidadeId: u.id, unidade: u.codigo, nome: u.nome, percentual: p, linhas: ls });
    }
    const soma = fixo.reduce((s, x) => s + x.percentual, 0);
    if (Math.abs(soma - 100) > 0.005) throw new RegraDeRateioError(400, `Os percentuais das unidades somam ${textoPct(soma)}%; precisam somar 100%.`);
  }
  return { parametrico, fixo };
}

/** Os itens validados de uma regra (validarItens). */
export type ItensValidados = Awaited<ReturnType<typeof validarItens>>;
/** Uma linha de uma regra de chave (um destino, com o Destino dos Totais, o percentual fixo em % e as linhas em %). */
export type LinhaDaChave = { destino: string; origem: string; percentual: number | null; linhas: Array<{ linhaId: string; percentual: number }> };

/**
 * As linhas de uma regra de chave pelos itens validados (03/12/2026: também nas regras das chaves dos cenários): no Paramétrico,
 * uma por destino; no Fixo, os quatro destinos da chave (Matriz, Filial, Montagem e Complementar: Serviços se divide pelas linhas
 * de montagem e as complementares), com as linhas. `origemExistente`: o Destino que o destino já tem (o Fixo o mantém).
 */
export function linhasDaChave(chave: string, tipo: string, validados: ItensValidados, origemExistente: (destino: string) => string | undefined = () => undefined): LinhaDaChave[] {
  const novas: LinhaDaChave[] = [];
  if (tipo !== "FIXO") {
    for (const i of validados.parametrico) novas.push({ destino: DESTINO_DO_TOTAL[i.origem], origem: i.origem, percentual: null, linhas: [] });
  } else {
    if (validados.fixo.some((x) => x.unidade > 3 && x.percentual > 0)) throw new RegraDeRateioError(400, "Nas regras das chaves de sempre, o Fixo vai só à Matriz, à Filial e a Serviços.");
    const daUnidade = (u: number) => validados.fixo.find((x) => x.unidade === u);
    const origemPadrao = (destino: string) =>
      origemExistente(destino) ??
      DESTINOS_DO_PARAMETRICO.find((d) => d.chave === chave && d.destino === destino)?.codigo ??
      { MATRIZ: "PREFABRICADO_MATRIZ", FILIAL: "PREFABRICADO_FILIAL", MONTAGEM: "MONTAGEM", COMPLEMENTAR: "ACOMPANHAMENTO_COMPLEMENTAR" }[destino]!;
    for (const [destino, u] of [["MATRIZ", 1], ["FILIAL", 2]] as const) {
      const x = daUnidade(u);
      novas.push({ destino, origem: origemPadrao(destino), percentual: x?.percentual ?? 0, linhas: (x?.linhas ?? []).map((l) => ({ linhaId: l.linhaId, percentual: l.percentual })) });
    }
    const s = daUnidade(3);
    for (const destino of ["MONTAGEM", "COMPLEMENTAR"]) {
      const doLado = (s?.linhas ?? []).filter((l) => LINHAS_DE_MONTAGEM.has(l.codigo) === (destino === "MONTAGEM"));
      const parte = doLado.reduce((t, l) => t + l.percentual, 0);
      novas.push({
        destino,
        origem: origemPadrao(destino),
        percentual: s && parte > 0 ? (s.percentual * parte) / 100 : 0,
        linhas: parte > 0 ? doLado.map((l) => ({ linhaId: l.linhaId, percentual: (l.percentual / parte) * 100 })) : [],
      });
    }
  }
  return novas;
}

/** Os campos de uma linha de uma regra de chave em regras_rateio (e, desde 03/12/2026, em cenarios_regras_rateio). */
export function camposDaLinhaDaChave(regra: { chave: string }, n: LinhaDaChave, unidades: Map<number, string>) {
  const total = LINHAS_TOTAIS.find((t) => t.codigo === n.origem);
  return {
    chave: regra.chave as BaldeAlocacao,
    destino: n.destino as "MATRIZ" | "FILIAL" | "MONTAGEM" | "COMPLEMENTAR",
    unidadeDestinoId: unidades.get(UNIDADE_DO_DESTINO[n.destino])!,
    rotulo: total?.rotulo ?? n.origem,
    baseFisica: BASE_DA_MEDIDA[total?.medida ?? "m³"],
    origemDoVolume: n.origem,
    percentualFixo: n.percentual === null ? null : new Prisma.Decimal((n.percentual / 100).toFixed(6)),
  };
}

/**
 * Grava os itens de uma regra de chave nas regras_rateio dela (a DRE, o retrato e os cenários leem delas): no Paramétrico, uma por
 * destino, atualizada no lugar (o destino usado em apurações não sai: encerre a vigência); no Fixo, os quatro destinos da chave
 * (Matriz, Filial, Montagem e Complementar: Serviços se divide pelas linhas de montagem e as complementares), com as linhas.
 */
export async function gravarItensDaChave(
  tx: Prisma.TransactionClient,
  regra: { id: string; chave: string; tipo: string; ativo: boolean },
  validados: Awaited<ReturnType<typeof validarItens>>,
) {
  const existentes = await tx.regraRateio.findMany({ where: { rateioId: regra.id }, select: { id: true, destino: true, origemDoVolume: true, percentualFixo: true, _count: { select: { volumesOperacionais: true } } } });
  const novas = linhasDaChave(regra.chave, regra.tipo, validados, (destino) => existentes.find((e) => e.destino === destino)?.origemDoVolume);
  for (const e of existentes) {
    const nova = novas.find((n) => n.destino === e.destino);
    if (e._count.volumesOperacionais && (!nova || nova.origem !== e.origemDoVolume))
      throw new RegraDeRateioError(409, `O destino ${DESTINOS_DO_PARAMETRICO.find((d) => d.codigo === e.origemDoVolume)?.rotulo ?? e.destino} já foi usado em apurações de rateio: não sai nem muda. Inative esta regra e crie outra para a chave.`);
  }
  // As linhas ficam no exercício da regra (14/12/2026, os Exercícios), com as unidades dele.
  const { exercicio } = await tx.rateio.findUniqueOrThrow({ where: { id: regra.id }, select: { exercicio: true } });
  const unidades = new Map((await tx.unidadeNegocio.findMany({ where: { exercicio }, select: { id: true, codigo: true } })).map((u) => [u.codigo, u.id]));
  const ordem = await tx.regraRateio.count({ where: { exercicio } });
  for (const [k, n] of novas.entries()) {
    const dados = { ...camposDaLinhaDaChave(regra, n, unidades), rateioId: regra.id, exercicio };
    const e = existentes.find((x) => x.destino === n.destino);
    const id = e ? (await tx.regraRateio.update({ where: { id: e.id }, data: dados, select: { id: true } })).id : (await tx.regraRateio.create({ data: { ...dados, ordem: ordem + k + 1 }, select: { id: true } })).id;
    await tx.regraRateioLinha.deleteMany({ where: { regraRateioId: id } });
    if (n.linhas.length) await tx.regraRateioLinha.createMany({ data: n.linhas.filter((l) => l.percentual > 0).map((l) => ({ regraRateioId: id, linhaId: l.linhaId, percentual: new Prisma.Decimal((l.percentual / 100).toFixed(6)) })) });
  }
  const sair = existentes.filter((e) => !novas.some((n) => n.destino === e.destino));
  if (sair.length) await tx.regraRateio.deleteMany({ where: { id: { in: sair.map((e) => e.id) } } });
}

/**
 * A troca da regra ativa de uma chave (14/12/2026, os Exercícios: uma regra ativa por chave, sem a vigência): ativar a regra `id` da chave
 * inativa a outra ativa da chave no exercício dela, e os centros e as contas que apontavam a outra passam a esta. Devolve o Rótulo da
 * que ficou inativa (nulo sem outra).
 */
export async function trocarARegraAtivaDaChave(tx: Prisma.TransactionClient, chave: string, id: string): Promise<string | null> {
  const { exercicio } = await tx.rateio.findUniqueOrThrow({ where: { id }, select: { exercicio: true } });
  const outras = await tx.rateio.findMany({ where: { exercicio, escopo: "GERAL", chave: chave as BaldeAlocacao, ativo: true, NOT: { id } }, select: { id: true, nome: true } });
  if (!outras.length) return null;
  const ids = outras.map((o) => o.id);
  await tx.rateio.updateMany({ where: { id: { in: ids } }, data: { ativo: false } });
  await tx.centroCusto.updateMany({ where: { rateioId: { in: ids } }, data: { rateioId: id } });
  await tx.contaResultado.updateMany({ where: { rateioId: { in: ids } }, data: { rateioId: id } });
  return outras.map((o) => o.nome).join(", ");
}

/** Grava os itens de uma regra sem chave (rateios_itens), no lugar dos de antes. */
export async function gravarItens(tx: Prisma.TransactionClient, rateioId: string, tipo: string, validados: Awaited<ReturnType<typeof validarItens>>) {
  await tx.rateioItem.deleteMany({ where: { rateioId } });
  const dados: Prisma.RateioItemCreateManyInput[] = itensDaRegra(tipo, validados).map((i) => ({ ...i, rateioId }));
  if (dados.length) await tx.rateioItem.createMany({ data: dados });
}

/** Os itens de uma regra sem chave pelos itens validados (rateios_itens; desde 03/12/2026, também cenarios_rateios_itens). */
export function itensDaRegra(tipo: string, validados: ItensValidados) {
  const dados: Array<{ unidadeNegocioId: string; chave?: BaldeAlocacao; origemDoVolume?: string; linhaId?: string; percentual?: Prisma.Decimal; ordem: number }> = [];
  if (tipo === "PARAMETRICO") for (const [k, i] of validados.parametrico.entries()) dados.push({ unidadeNegocioId: i.unidadeId, chave: i.chave as BaldeAlocacao, origemDoVolume: i.origem, ordem: k + 1 });
  if (tipo === "FIXO")
    for (const [k, u] of validados.fixo.entries()) {
      dados.push({ unidadeNegocioId: u.unidadeId, percentual: new Prisma.Decimal((u.percentual / 100).toFixed(6)), ordem: (k + 1) * 100 });
      for (const [j, l] of u.linhas.entries()) if (l.percentual > 0) dados.push({ unidadeNegocioId: u.unidadeId, linhaId: l.linhaId, percentual: new Prisma.Decimal((l.percentual / 100).toFixed(6)), ordem: (k + 1) * 100 + j + 1 });
    }
  return dados;
}

/** O resumo da regra na lista: os destinos do Paramétrico, os percentuais do Fixo, o Resultado ou a filial do movimento. */
export function resumoDaRegra(r: RegraCarregada, nomeDaUnidade: (codigo: number) => string) {
  if (r.tipo === "UNIDADE") return "A unidade da filial do movimento; nas linhas, a tarefa";
  if (r.tipo === "RESULTADOS") return `${NOME_DO_RESULTADO[r.resultado ?? "RECEITA_BRUTA"]} das unidades e das linhas`;
  if (r.tipo === "FIXO") return r.fixo.filter((u) => u.percentual > 0).map((u) => `${nomeDaUnidade(u.unidade)} ${textoPct(u.percentual * 100)}%`).join(" · ");
  return r.parametrico.map((i) => DESTINOS_DO_PARAMETRICO.find((d) => d.codigo === i.origem)?.rotulo ?? i.origem).join(" · ");
}


