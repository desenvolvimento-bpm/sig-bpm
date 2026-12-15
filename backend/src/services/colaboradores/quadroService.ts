import { getPrismaClient } from "../../config/prisma.js";
import type { MarcacaoCenario, OrigemDesligamento, VinculoColaborador } from "../../generated/prisma/enums.js";
import { auditar } from "../auditoriaService.js";
import { plural } from "../../utils/plural.js";
import { matriculaDoTexto } from "./matricula.js";
import { ROTULO_NATUREZA, TIPOS_DO_COLABORADOR } from "./tiposDoColaborador.js";
import { gruposDoCadastro, type GrupoDoCenario } from "../cenarios/centrosCenario.js";
import type { Acesso } from "../acesso/acesso.js";
import { podeVerCentro } from "../acesso/recorteDepartamento.js";
import { colaboradoresPorCentro, comparacaoDoQuadroService } from "./comparacaoDoQuadro.js";
import { departamentoEUnidade } from "./departamentoEUnidade.js";
import { vigentesAte } from "./colaboradoresVigentes.js";
import { centrosDoExercicio, centrosPelaIdentidade, identidadeDoCentro, ordemDosCentros } from "./cadastrosPelaIdentidade.js";
import { exercicioDoContexto } from "../../lib/exercicio.js";

/**
 * O recorte (13/11/2026, pedido do Adão): quem tem recorte por departamento ou por centro de custo só vê e decide, na aba
 * Aprovações, as movimentações dos centros que alcança; as abas Movimentações (também o Excluir) e Realizado e o Painel de
 * Bordo ficam inteiros.
 */
const doRecorte = (acesso: Acesso | undefined, centro: { id: string; departamento: string | null }) => !acesso || podeVerCentro(acesso, centro);

/**
 * O Quadro de Lotação da Gestão de Colaboradores (06/11/2026, pedido do Adão; etapa 2).
 *
 * - **Competências próprias:** abertas e fechadas aqui, fora do Fechamento Mensal. Só a aberta recebe movimentações (e
 *   aprovações); fechar exige nenhuma pendente.
 * - **Movimentações:** uma por colaborador ou vaga, com a data dentro do mês da competência. A aprovação vem do tipo
 *   (Cadastros › Movimentações): Automática nasce Aprovada; Manual nasce Pendente, até a aba Aprovações aprovar ou reprovar. Toda
 *   movimentação pode trazer a Matrícula (08/12/2026); a do Tipo de Movimentação Demissão (o cadastro, 09/12/2026; antes, a contagem
 *   Negativa) pede também a Origem e a Data de Admissão. Sem a caixa "Gerar Vaga em Aberto" (08/12/2026) e sem a Reposição (09/12/2026).
 * - **Pela matrícula (10/12/2026, pedido do Adão):** o centro de custo, o tipo e o cargo vêm do colaborador da matrícula no Quadro de
 *   Lotação vigente (colaboradoresVigentes) e não se editam, salvo na Atualização (o Tipo de Movimentação do cadastro), que os muda.
 *   A Demissão e a Atualização pedem uma matrícula do quadro; a Admissão, uma que não esteja nele (nada a puxar: os três se escolhem).
 * - **O quadro:** o saldo inicial é o Lançamento Inicial, no mês dele (ou na primeira competência, quando ela vem depois dele), ou o
 *   saldo final da competência anterior; o final
 *   soma as movimentações aprovadas de contagem Positiva e subtrai as de Negativa (as Nulas, as vagas, não mudam o quadro); a
 *   Atualização tira um da linha anterior e soma um na nova, sem ser entrada nem saída nos indicadores.
 *   Por centro de custo e tipo (CLT, PJ, Aprendiz ou Estagiário).
 * - **Indicadores (Painel de Bordo):** Quadro de Lotação = o saldo final; Turnover = (Positivas + Negativas) ÷ 2 ÷ Quadro de
 *   Lotação; Abertura de Vagas x Contratações = as contratações (as Positivas aprovadas).
 */

export class QuadroError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

type Db = ReturnType<typeof getPrismaClient>;
type Quem = { id: string; nome: string | null };
const mesAno = (ano: number, mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;
const dataBR = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");
const ordem = (c: { ano: number; mes: number }) => c.ano * 12 + c.mes;

/**
 * O tempo de empresa em meses completos (09/12/2026, pedido do Adão: o dos desligados, gravado no registro): os meses entre a
 * admissão e a saída, menos um quando o dia da saída é anterior ao da admissão (02/03/2020 → 01/03/2021: 11 meses). As datas em
 * UTC (as das movimentações). A mesma conta da migração 20261209120000.
 */
export function mesesDeEmpresa(admissao: Date, saida: Date): number {
  const meses = (saida.getUTCFullYear() - admissao.getUTCFullYear()) * 12 + (saida.getUTCMonth() - admissao.getUTCMonth());
  return Math.max(0, meses - (saida.getUTCDate() < admissao.getUTCDate() ? 1 : 0));
}

export function lerAnoMes(anoMes: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(anoMes);
  const mes = m ? Number(m[2]) : 0;
  if (!m || mes < 1 || mes > 12) throw new QuadroError(400, "Competência inválida: use aaaa-mm.");
  return { ano: Number(m[1]), mes };
}

async function competencia(db: Db, anoMes: string) {
  const { ano, mes } = lerAnoMes(anoMes);
  const c = await db.colaboradorCompetencia.findUnique({ where: { ano_mes: { ano, mes } } });
  if (!c) throw new QuadroError(404, `A competência ${mesAno(ano, mes)} do Quadro de Lotação não está aberta.`);
  return c;
}
function exigirAberta(c: { ano: number; mes: number; status: string }) {
  if (c.status !== "ABERTA") throw new QuadroError(409, `A competência ${mesAno(c.ano, c.mes)} está fechada: reabra-a para mudar as movimentações.`);
}

// --------------------------------------------------------------------------------------------------------- o quadro
/** A contagem de um quadro: por centro de custo e vínculo ("centroId|CLT"). */
export type Contagem = Map<string, number>;
const somar = (q: Contagem, chave: string, n: number) => q.set(chave, (q.get(chave) ?? 0) + n);
const total = (q: Contagem) => [...q.values()].reduce((a, b) => a + b, 0);

/** Quem entra na contagem: o centro e o tipo (e, para o QL Realizado por linha, a função). */
type ItemDoQuadro = { centroCustoId: string; vinculo: VinculoColaborador; funcaoId?: string };
/**
 * A troca de linha da Atualização (10/12/2026): `de`, de onde o colaborador sai (o centro, o tipo e o cargo anteriores); `entra`, se
 * ele entra na linha nova (a da movimentação). O recorte do Painel de Bordo deixa só a metade que cai nele (`de` nulo ou `entra` falso).
 */
export type TrocaDeLinha = { de: ItemDoQuadro | null; entra: boolean };
export type MovimentoDoQuadro = ItemDoQuadro & { contagem: "POSITIVA" | "NEGATIVA" | "NULA"; status: string; tipo: string; atualizacao?: TrocaDeLinha };

/** Os campos de uma movimentação gravada que dizem se ela é uma Atualização (com os anteriores) e de onde ela tira o colaborador. */
type ComAnteriores = { centroCustoAnteriorId: string | null; vinculoAnterior: VinculoColaborador | null; funcaoAnteriorId: string | null };
export const SELECT_DOS_ANTERIORES = { centroCustoAnteriorId: true, vinculoAnterior: true, funcaoAnteriorId: true } as const;
/** A troca de linha de uma movimentação gravada: só a Atualização tem os anteriores (pelos dados, mesmo se o cadastro mudar depois). */
export function trocaDeLinha(m: ComAnteriores): TrocaDeLinha | undefined {
  if (!m.centroCustoAnteriorId || !m.vinculoAnterior) return undefined;
  return { de: { centroCustoId: m.centroCustoAnteriorId, vinculo: m.vinculoAnterior, ...(m.funcaoAnteriorId ? { funcaoId: m.funcaoAnteriorId } : {}) }, entra: true };
}
/** A chave da contagem: o centro e o vínculo ("centroId|CLT"). */
const porCentroEVinculo = (i: ItemDoQuadro) => `${i.centroCustoId}|${i.vinculo}`;
export type QuadroDoMes = {
  ano: number;
  mes: number;
  inicial: Contagem;
  final: Contagem;
  positivas: number;
  negativas: number;
  /** As aprovadas de cada tipo de movimentação (o nome do tipo): os Movimentos do QL. */
  porTipo: Record<string, number>;
};

/**
 * O quadro de cada competência, em ordem: o inicial (o Lançamento Inicial no mês dele ou, se ele vier antes, na primeira; senão, o
 * final da anterior) e o final,
 * com as movimentações aprovadas. Uma função pura, para os testes: `carga` é o Lançamento Inicial (o mês e os
 * colaboradores), `movimentos`, as movimentações de cada competência. `chave` agrupa a contagem (o centro e o vínculo;
 * com a função, o QL Realizado das linhas dos cenários).
 */
export function calcularQuadros(
  competencias: Array<{ ano: number; mes: number }>,
  carga: { ano: number; mes: number; itens: ItemDoQuadro[] } | null,
  movimentos: (c: { ano: number; mes: number }) => MovimentoDoQuadro[],
  chave: (i: ItemDoQuadro) => string = porCentroEVinculo,
): QuadroDoMes[] {
  const ordenadas = [...competencias].sort((a, b) => ordem(a) - ordem(b));
  const quadros: QuadroDoMes[] = [];
  let anterior: Contagem = new Map();
  // O Lançamento Inicial de um mês antes da primeira competência (10/12/2026: o de 10/2026, com o Quadro de Lotação aberto só em
  // 11/2026) é o início dela: sem a competência do mês dele, nenhuma movimentação o mudou. Antes, a primeira começava vazia.
  if (carga && ordenadas.length && ordem(carga) < ordem(ordenadas[0])) for (const i of carga.itens) somar(anterior, chave(i), 1);
  for (const c of ordenadas) {
    let inicial: Contagem;
    if (carga && ordem(carga) === ordem(c)) {
      inicial = new Map();
      for (const i of carga.itens) somar(inicial, chave(i), 1);
    } else if (carga && ordem(c) < ordem(carga)) {
      // Antes do Lançamento Inicial, o quadro não tem base: só as movimentações do mês.
      inicial = new Map();
    } else inicial = new Map(anterior);
    const final = new Map(inicial);
    let positivas = 0;
    let negativas = 0;
    const porTipo: Record<string, number> = {};
    for (const m of movimentos(c)) {
      if (m.status !== "APROVADA") continue;
      porTipo[m.tipo] = (porTipo[m.tipo] ?? 0) + 1;
      if (m.atualizacao) {
        // A Atualização (10/12/2026) só troca a linha do colaborador: não é entrada nem saída (Turnover, Contratações).
        if (m.atualizacao.de) somar(final, chave(m.atualizacao.de), -1);
        if (m.atualizacao.entra) somar(final, chave(m), 1);
      } else if (m.contagem === "POSITIVA") {
        positivas++;
        somar(final, chave(m), 1);
      } else if (m.contagem === "NEGATIVA") {
        negativas++;
        somar(final, chave(m), -1);
      }
    }
    quadros.push({ ano: c.ano, mes: c.mes, inicial, final, positivas, negativas, porTipo });
    anterior = final;
  }
  return quadros;
}

/** Os indicadores do mês, como no Painel de Bordo. */
export function indicadoresDoMes(q: QuadroDoMes) {
  const quadro = total(q.final);
  return {
    quadroDeLotacao: quadro,
    turnover: quadro ? (q.positivas + q.negativas) / 2 / quadro : null,
    contratacoes: q.positivas,
    positivas: q.positivas,
    negativas: q.negativas,
  };
}

/** Os quadros de todas as competências, do banco. */
async function quadrosDoBanco(db: Db) {
  const [competencias, cargaItens, movs] = await Promise.all([
    db.colaboradorCompetencia.findMany({ select: { id: true, ano: true, mes: true } }),
    db.colaboradorCargaInicial.findMany({ select: { ano: true, mes: true, centroCustoId: true, vinculo: true } }),
    db.colaboradorMovimentacao.findMany({
      select: { competenciaId: true, centroCustoId: true, vinculo: true, status: true, ...SELECT_DOS_ANTERIORES, tipoMovimentacao: { select: { contagem: true, nome: true } } },
    }),
  ]);
  const carga = cargaItens.length ? { ano: cargaItens[0].ano, mes: cargaItens[0].mes, itens: cargaItens } : null;
  const idDe = new Map(competencias.map((c) => [ordem(c), c.id]));
  const porCompetencia = new Map<string, MovimentoDoQuadro[]>();
  for (const m of movs) {
    const lista = porCompetencia.get(m.competenciaId) ?? [];
    lista.push({ centroCustoId: m.centroCustoId, vinculo: m.vinculo, status: m.status, contagem: m.tipoMovimentacao.contagem, tipo: m.tipoMovimentacao.nome, atualizacao: trocaDeLinha(m) });
    porCompetencia.set(m.competenciaId, lista);
  }
  return calcularQuadros(competencias, carga, (c) => porCompetencia.get(idDe.get(ordem(c)) ?? "") ?? []);
}

/**
 * O QL Realizado de cada competência do Quadro de Lotação, por linha (12/11/2026: a fonte dos colaboradores dos cenários
 * analíticos): os colaboradores do fim de cada mês por centro de custo, tipo e função ("centroId|CLT|funcaoId"), em ordem,
 * e a unidade de cada linha (a mais comum dos colaboradores do Lançamento
 * Inicial com a mesma chave; as linhas que só as movimentações trazem ficam sem ela).
 */
export async function quadrosRealizadosPorLinha(db: Db) {
  const [competencias, cargaItens, movs] = await Promise.all([
    db.colaboradorCompetencia.findMany({ select: { id: true, ano: true, mes: true } }),
    db.colaboradorCargaInicial.findMany({ select: { ano: true, mes: true, centroCustoId: true, vinculo: true, funcaoId: true, unidadeNegocioId: true } }),
    db.colaboradorMovimentacao.findMany({
      select: { competenciaId: true, centroCustoId: true, vinculo: true, funcaoId: true, status: true, ...SELECT_DOS_ANTERIORES, tipoMovimentacao: { select: { contagem: true, nome: true } } },
    }),
  ]);
  const unidades = new Map<string, Map<string, number>>();
  for (const i of cargaItens) {
    const k = chaveDaLinhaDoQuadro(i);
    const porUnidade = unidades.get(k) ?? new Map<string, number>();
    porUnidade.set(i.unidadeNegocioId, (porUnidade.get(i.unidadeNegocioId) ?? 0) + 1);
    unidades.set(k, porUnidade);
  }
  const unidadeDaChave = new Map([...unidades].map(([k, porUnidade]) => [k, [...porUnidade].sort((a, b) => b[1] - a[1])[0][0]]));
  if (!competencias.length) return { quadros: [] as QuadroDoMes[], unidadeDaChave };
  const carga = cargaItens.length ? { ano: cargaItens[0].ano, mes: cargaItens[0].mes, itens: cargaItens } : null;
  const porCompetencia = new Map<string, MovimentoDoQuadro[]>();
  for (const m of movs) {
    const movimento: MovimentoDoQuadro = {
      centroCustoId: m.centroCustoId,
      vinculo: m.vinculo,
      funcaoId: m.funcaoId,
      status: m.status,
      contagem: m.tipoMovimentacao.contagem,
      tipo: m.tipoMovimentacao.nome,
      atualizacao: trocaDeLinha(m),
    };
    porCompetencia.set(m.competenciaId, [...(porCompetencia.get(m.competenciaId) ?? []), movimento]);
  }
  const idDe = new Map(competencias.map((c) => [ordem(c), c.id]));
  return { quadros: calcularQuadros(competencias, carga, (c) => porCompetencia.get(idDe.get(ordem(c)) ?? "") ?? [], chaveDaLinhaDoQuadro), unidadeDaChave };
}

/**
 * O QL Realizado da competência mais recente do Quadro de Lotação (11/11/2026, o Exportar Premissas dos cenários com a
 * referência realizada; 12/11/2026, também o Importar Quadro de Lotação Vigente da referência): os colaboradores do fim do
 * mês por centro de custo, tipo e função ("centroId|CLT|funcaoId"); nulo sem competência.
 */
export async function quadroRealizadoMaisRecente(db: Db) {
  const { quadros, unidadeDaChave } = await quadrosRealizadosPorLinha(db);
  const ultimo = quadros.at(-1);
  return ultimo ? { ano: ultimo.ano, mes: ultimo.mes, final: ultimo.final, unidadeDaChave } : null;
}
/** A chave do QL Realizado por linha: o centro, o tipo e a função. */
export const chaveDaLinhaDoQuadro = (i: { centroCustoId: string; vinculo: string; funcaoId?: string }) => `${i.centroCustoId}|${i.vinculo}|${i.funcaoId ?? ""}`;

/** Os quadros guardados por 10 segundos: os indicadores do ano pedem um mês de cada vez. */
let guardados: { em: number; quadros: Promise<QuadroDoMes[]> } | null = null;
function quadrosGuardados(db: Db) {
  if (!guardados || Date.now() - guardados.em > 10_000) guardados = { em: Date.now(), quadros: quadrosDoBanco(db) };
  return guardados.quadros;
}

/**
 * Os grupos de centros (a classificação dos cenários) guardados por 60 segundos, em cada exercício dos Cadastros Gerais (14/12/2026):
 * a consulta lê os lançamentos.
 */
const gruposEmCache = new Map<number, { em: number; grupos: Promise<GrupoDoCenario[]> }>();
function gruposGuardados() {
  const ano = exercicioDoContexto() ?? 0;
  const g = gruposEmCache.get(ano);
  if (g && Date.now() - g.em <= 60_000) return g.grupos;
  const novo = { em: Date.now(), grupos: gruposDoCadastro() };
  gruposEmCache.set(ano, novo);
  return novo.grupos;
}

/**
 * Os departamentos do Quadro de Lotação de um grupo de centros (09/11/2026), pela classificação dos cenários (a mesma dos
 * "Quadro de Lotação: MO …"): os custos de produção (CPP) na Matriz ou na Filial (pelo balde, ou a filial em que o grupo mais
 * lançou) e na Produção: Geral; os de montagem (CSM) em Serviços; as despesas pelo departamento (DL, DT, DC, DA).
 */
export function departamentosDoGrupo(g: Pick<GrupoDoCenario, "grupoDRE" | "balde" | "unidade">): string[] {
  switch (g.grupoDRE) {
    case "CPP":
      return [g.balde === "MATRIZ" ? "PRODUCAO_MATRIZ" : g.balde === "FILIAL" ? "PRODUCAO_FILIAL" : g.unidade === 2 ? "PRODUCAO_FILIAL" : "PRODUCAO_MATRIZ", "PRODUCAO_GERAL"];
    case "CSM":
      return ["SERVICOS"];
    case "DL":
      return ["LOGISTICA"];
    case "DT":
      return ["TECNICO"];
    case "DC":
      return ["COMERCIAL"];
    case "DA":
      return ["ADMINISTRATIVO"];
    default:
      return [];
  }
}

/**
 * O Quadro de Lotação de um mês para os indicadores (os itens [QL] e [MQL] da Metodologia): no fim do mês, o de cada
 * departamento (DEP|<departamento>|GERAL, DIRETA ou INDIRETA; a atribuição e o departamento pelo grupo dos centros, como nos
 * cenários; Geral = Direto + Indireto, e o Total conta todos) e o de cada centro (CC|<código RM>); e as movimentações
 * aprovadas de cada tipo, ou todas as de uma contagem (#POSITIVA, #NEGATIVA). Null sem a competência do Quadro de Lotação no mês.
 */
export async function valoresDoQuadro(ano: number, mes: number) {
  const db = getPrismaClient();
  const q = (await quadrosGuardados(db)).find((x) => x.ano === ano && x.mes === mes);
  if (!q) return null;
  return valoresDeUmQuadro(db, q);
}

/**
 * Os itens [QL] e [MQL] de um quadro do mês (09/12/2026: também o do Painel de Bordo com os filtros): o quadro do fim do mês de cada
 * departamento e de cada centro, e as movimentações de cada tipo ou de uma contagem.
 */
export async function valoresDeUmQuadro(db: Db, q: QuadroDoMes) {
  const ids = [...new Set([...q.final.keys()].map((k) => k.split("|")[0]))];
  // Pela identidade (14/12/2026, os Exercícios: cadastrosPelaIdentidade.ts).
  const [todos, grupos] = await Promise.all([centrosPelaIdentidade(db), gruposGuardados()]);
  const centros = ids.flatMap((id) => (todos.has(id) ? [todos.get(id)!] : []));
  const codigoDe = new Map(centros.map((c) => [c.id, c.codigoRM]));
  const grupoDoCodigo = new Map(grupos.flatMap((g) => g.centros.filter((c) => c.codigo).map((c) => [c.codigo!, g] as const)));
  const porChave = new Map<string, number>();
  for (const [k, n] of q.final) {
    somar(porChave, "DEP|TOTAL|GERAL", n);
    const codigo = codigoDe.get(k.split("|")[0]);
    if (codigo) somar(porChave, `CC|${codigo}`, n);
    const g = codigo ? grupoDoCodigo.get(codigo) : undefined;
    if (!g?.atribuicao) continue;
    somar(porChave, `DEP|TOTAL|${g.atribuicao}`, n);
    for (const d of departamentosDoGrupo(g)) {
      somar(porChave, `DEP|${d}|GERAL`, n);
      somar(porChave, `DEP|${d}|${g.atribuicao}`, n);
    }
  }
  return {
    quadro: (chave: string) => porChave.get(chave) ?? 0,
    movimentos: (tipo: string) => (tipo === "#POSITIVA" ? q.positivas : tipo === "#NEGATIVA" ? q.negativas : (q.porTipo[tipo] ?? 0)),
  };
}

// --------------------------------------------------------------------------------------------------- as movimentações
const INCLUIR = {
  tipoMovimentacao: { select: { nome: true, contagem: true, aprovacao: true, natureza: true } },
  classificacao: { select: { nome: true } },
  centroCusto: { select: { codigoRM: true, nomeRM: true, departamento: true } },
  funcao: { select: { nome: true } },
  // Os anteriores da Atualização (10/12/2026).
  centroCustoAnterior: { select: { codigoRM: true, nomeRM: true } },
  funcaoAnterior: { select: { nome: true } },
  geradaPor: { select: { id: true } },
  vagasGeradas: { select: { id: true } },
} as const;
type MovimentacaoLida = Awaited<ReturnType<Db["colaboradorMovimentacao"]["findMany"]>>[number] & {
  tipoMovimentacao: { nome: string; contagem: string; aprovacao: string; natureza: string | null };
  classificacao: { nome: string } | null;
  centroCusto: { codigoRM: string | null; nomeRM: string; departamento: string | null };
  funcao: { nome: string };
  centroCustoAnterior: { codigoRM: string | null; nomeRM: string } | null;
  funcaoAnterior: { nome: string } | null;
  geradaPor: { id: string } | null;
  vagasGeradas: Array<{ id: string }>;
};
const centroRotulo = (c: { codigoRM: string | null; nomeRM: string }) => `${c.codigoRM ? `${c.codigoRM} · ` : ""}${c.nomeRM}`;
function apresentar(m: MovimentacaoLida) {
  return {
    id: m.id,
    data: m.data.toISOString().slice(0, 10),
    tipo: m.tipoMovimentacao.nome,
    contagem: m.tipoMovimentacao.contagem,
    aprovacao: m.tipoMovimentacao.aprovacao,
    natureza: m.tipoMovimentacao.natureza,
    // Os ids (15/12/2026): o Editar abre o modal com a movimentação, a classificação e o cargo escolhidos.
    tipoMovimentacaoId: m.tipoMovimentacaoId,
    classificacaoId: m.classificacaoId,
    classificacao: m.classificacao?.nome ?? null,
    centroCustoId: m.centroCustoId,
    centroCusto: centroRotulo(m.centroCusto),
    departamento: m.centroCusto.departamento,
    vinculo: m.vinculo,
    funcaoId: m.funcaoId,
    funcao: m.funcao.nome,
    // Na Atualização (10/12/2026): o centro de custo, o tipo e o cargo de antes; nulos nas outras.
    centroCustoAnterior: m.centroCustoAnterior ? centroRotulo(m.centroCustoAnterior) : null,
    vinculoAnterior: m.vinculoAnterior,
    funcaoAnterior: m.funcaoAnterior?.nome ?? null,
    motivo: m.motivo,
    origem: m.origem,
    matricula: m.matricula,
    dataAdmissao: m.dataAdmissao?.toISOString().slice(0, 10) ?? null,
    tempoEmpresaMeses: m.tempoEmpresaMeses,
    status: m.status,
    geradaPorDesligamento: !!m.geradaPor,
    vagaGerada: m.vagasGeradas.length > 0,
    registradaPorNome: m.registradaPorNome,
    registradaEm: m.registradaEm.toISOString(),
    decididaPorNome: m.decididaPorNome,
    decididaEm: m.decididaEm?.toISOString() ?? null,
    justificativa: m.justificativa,
  };
}

export type NovaMovimentacao = {
  tipoMovimentacaoId: string;
  classificacaoId?: string | null;
  data: string;
  centroCustoId: string;
  vinculo: VinculoColaborador;
  funcaoId: string;
  motivo?: string | null;
  origem?: OrigemDesligamento | null;
  /** A Matrícula (08/12/2026): um número inteiro, opcional (conferida por matriculaDoTexto). */
  matricula?: number | string | null;
  /** A Data de Admissão (08/12/2026, aaaa-mm-dd): só no Tipo Demissão, obrigatória nele. */
  dataAdmissao?: string | null;
};

/** A movimentação gravada que o Editar muda (15/12/2026): o que fica de fora das conferências e o que pode seguir inativo. */
type MovimentacaoEditada = {
  id: string;
  tipoMovimentacaoId: string;
  classificacaoId: string | null;
  centroCustoId: string;
  funcaoId: string;
};

/**
 * A conferência de uma movimentação (a Nova e, desde 15/12/2026, o Editar) e os campos que ela grava. No Editar (`editada`), a própria
 * movimentação fica fora do Quadro de Lotação vigente e da busca da pendente da matrícula, e a movimentação, a classificação, o
 * centro de custo e o cargo que ela já tinha passam mesmo inativos (ou, o centro, de outro exercício), enquanto não mudam.
 */
async function prepararMovimentacao(db: Db, c: { id: string; ano: number; mes: number }, v: NovaMovimentacao, editada?: MovimentacaoEditada) {
  const data = new Date(`${v.data}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.getUTCFullYear() !== c.ano || data.getUTCMonth() + 1 !== c.mes) {
    throw new QuadroError(400, `A data da movimentação precisa estar em ${mesAno(c.ano, c.mes)}.`);
  }
  const mesmoCentro = !!editada && v.centroCustoId === editada.centroCustoId;
  const mesmoCargo = !!editada && v.funcaoId === editada.funcaoId;
  const [tipo, classificacao, centro, funcao] = await Promise.all([
    db.colaboradorTipoMovimentacao.findUnique({ where: { id: v.tipoMovimentacaoId } }),
    v.classificacaoId ? db.colaboradorClassificacao.findUnique({ where: { id: v.classificacaoId } }) : null,
    // Pela identidade (14/12/2026, os Exercícios): a do centro escolhido, com a situação no exercício da vez.
    mesmoCentro ? null : identidadeDoCentro(db, v.centroCustoId).then(async (id) => (id ? ((await centrosPelaIdentidade(db)).get(id) ?? null) : null)),
    db.colaboradorFuncao.findUnique({ where: { id: v.funcaoId }, select: { id: true, ativo: true, nome: true } }),
  ]);
  if (!tipo || (!tipo.ativo && tipo.id !== editada?.tipoMovimentacaoId)) throw new QuadroError(400, "Escolha um tipo de movimentação ativo.");
  if (v.classificacaoId && (!classificacao || (!classificacao.ativo && classificacao.id !== editada?.classificacaoId) || classificacao.natureza !== tipo.natureza)) {
    throw new QuadroError(400, tipo.natureza ? `A classificação não é do Tipo de Movimentação ${ROTULO_NATUREZA[tipo.natureza]}.` : `${tipo.nome} não tem Tipo de Movimentação: fica sem classificação.`);
  }
  // A Origem e a Data de Admissão: só no Tipo de Movimentação Demissão (09/12/2026), obrigatórias nele.
  const desligamento = tipo.natureza === "DEMISSAO";
  const atualizacao = tipo.natureza === "ATUALIZACAO";
  if (desligamento && !v.origem) throw new QuadroError(400, "Escolha a origem do desligamento.");
  const matricula = matriculaDoTexto(v.matricula);
  if (matricula === undefined) throw new QuadroError(400, "A matrícula é um número inteiro, sem pontos nem letras.");

  // Pela matrícula (10/12/2026, pedido do Adão): o colaborador do Quadro de Lotação vigente no fim da competência. A Demissão e a
  // Atualização são de quem está nele; a Admissão, de quem não está. A matrícula com uma movimentação pendente espera a decisão dela.
  const doQuadro = matricula !== null ? (await vigentesAte(db, c.ano, c.mes, editada?.id)).find((x) => x.matricula === matricula) : undefined;
  if ((desligamento || atualizacao) && matricula === null) throw new QuadroError(400, `Informe a matrícula: a ${desligamento ? "Demissão" : "Atualização"} é de um colaborador do Quadro de Lotação.`);
  if ((desligamento || atualizacao) && !doQuadro) throw new QuadroError(400, `A matrícula ${matricula} não está no Quadro de Lotação vigente de ${mesAno(c.ano, c.mes)}.`);
  if (tipo.natureza === "ADMISSAO" && doQuadro) throw new QuadroError(409, `A matrícula ${matricula} já está no Quadro de Lotação vigente de ${mesAno(c.ano, c.mes)}: a Admissão é de um colaborador novo.`);
  if (matricula !== null) {
    const pendente = await db.colaboradorMovimentacao.findFirst({
      where: { matricula, status: "PENDENTE", ...(editada ? { id: { not: editada.id } } : {}) },
      select: { data: true, tipoMovimentacao: { select: { nome: true } } },
    });
    if (pendente) {
      throw new QuadroError(409, `A matrícula ${matricula} tem a movimentação ${pendente.tipoMovimentacao.nome} de ${dataBR(pendente.data)} pendente de aprovação: decida-a na aba Aprovações antes.`);
    }
  }
  // Fora da Atualização, o colaborador do quadro traz o centro, o tipo e o cargo (o modal os mostra bloqueados); na Atualização, eles
  // são os novos, e os do quadro ficam como os anteriores.
  const travado = !atualizacao && !!doQuadro;
  const [centroId, vinculo, funcaoId] = travado ? [doQuadro.centroCustoId, doQuadro.vinculo, doQuadro.funcaoId] : [mesmoCentro && editada ? editada.centroCustoId : (centro?.id ?? v.centroCustoId), v.vinculo, v.funcaoId];
  if (!travado) {
    if (!mesmoCentro) {
      if (!centro?.ativo) throw new QuadroError(400, "Escolha um centro de custo ativo.");
      if (!centro.doExercicio) throw new QuadroError(400, `O centro de custo ${centroRotulo(centro)} não está nos Cadastros Gerais do Exercício ${exercicioDoContexto() ?? c.ano}: escolha um do exercício da competência.`);
    }
    if (!funcao || (!funcao.ativo && !mesmoCargo)) throw new QuadroError(400, "Escolha um cargo ativo.");
    if (!TIPOS_DO_COLABORADOR.includes(v.vinculo)) throw new QuadroError(400, "O tipo é CLT, PJ, Aprendiz ou Estagiário.");
  }
  if (atualizacao && doQuadro && doQuadro.centroCustoId === centroId && doQuadro.vinculo === vinculo && doQuadro.funcaoId === funcaoId) {
    throw new QuadroError(400, "A Atualização muda o centro de custo, o tipo ou o cargo: escolha ao menos um diferente dos da matrícula.");
  }
  // A Data de Admissão do desligamento: obrigatória, até a data da movimentação.
  const dataAdmissao = desligamento && v.dataAdmissao ? new Date(`${v.dataAdmissao}T00:00:00Z`) : null;
  if (desligamento && (!dataAdmissao || Number.isNaN(dataAdmissao.getTime()))) throw new QuadroError(400, "Informe a data de admissão do colaborador desligado.");
  if (dataAdmissao && dataAdmissao.getTime() > data.getTime()) throw new QuadroError(400, "A data de admissão não pode ser depois da data da movimentação.");
  // Na Atualização (10/12/2026), de onde o colaborador sai: o quadro tira um da linha anterior e soma um na nova.
  const anteriores = atualizacao && doQuadro ? { centroCustoId: doQuadro.centroCustoId, vinculo: doQuadro.vinculo, funcaoId: doQuadro.funcaoId } : null;
  return {
    tipo,
    anteriores,
    campos: {
      data,
      centroCustoId: centroId,
      vinculo,
      funcaoId,
      centroCustoAnteriorId: anteriores?.centroCustoId ?? null,
      vinculoAnterior: anteriores?.vinculo ?? null,
      funcaoAnteriorId: anteriores?.funcaoId ?? null,
      motivo: v.motivo?.trim() || null,
      tipoMovimentacaoId: tipo.id,
      classificacaoId: classificacao?.id ?? null,
      origem: desligamento ? (v.origem ?? null) : null,
      matricula,
      dataAdmissao,
      // O tempo de empresa do desligado (09/12/2026), gravado para os filtros do Painel de Bordo.
      tempoEmpresaMeses: dataAdmissao ? mesesDeEmpresa(dataAdmissao, data) : null,
    },
  };
}

export const quadroService = {
  // ------------------------------------------------------------------------------------------------- as competências
  async competencias() {
    const db = getPrismaClient();
    const [lista, contagens, pendentes, quadros, carga] = await Promise.all([
      db.colaboradorCompetencia.findMany({ orderBy: [{ ano: "desc" }, { mes: "desc" }] }),
      db.colaboradorMovimentacao.groupBy({ by: ["competenciaId"], _count: { _all: true } }),
      db.colaboradorMovimentacao.groupBy({ by: ["competenciaId"], where: { status: "PENDENTE" }, _count: { _all: true } }),
      quadrosDoBanco(db),
      db.colaboradorCargaInicial.findFirst({ select: { ano: true, mes: true } }),
    ]);
    const n = new Map(contagens.map((c) => [c.competenciaId, c._count._all]));
    const p = new Map(pendentes.map((c) => [c.competenciaId, c._count._all]));
    const doMes = new Map(quadros.map((q) => [ordem(q), q]));
    return {
      lancamentoInicial: carga ? mesAno(carga.ano, carga.mes) : null,
      itens: lista.map((c) => {
        const q = doMes.get(ordem(c));
        return {
          id: c.id,
          ano: c.ano,
          mes: c.mes,
          status: c.status,
          abertaEm: c.abertaEm.toISOString(),
          abertaPorNome: c.abertaPorNome,
          fechadaEm: c.fechadaEm?.toISOString() ?? null,
          fechadaPorNome: c.fechadaPorNome,
          movimentacoes: n.get(c.id) ?? 0,
          pendentes: p.get(c.id) ?? 0,
          quadroInicial: q ? total(q.inicial) : 0,
          quadroFinal: q ? total(q.final) : 0,
        };
      }),
    };
  },

  async abrir(ano: number, mes: number, quem: Quem) {
    if (!Number.isInteger(ano) || ano < 2000 || ano > 2100 || !Number.isInteger(mes) || mes < 1 || mes > 12) throw new QuadroError(400, "Mês ou ano inválido.");
    const db = getPrismaClient();
    if (await db.colaboradorCompetencia.findUnique({ where: { ano_mes: { ano, mes } } })) throw new QuadroError(409, `A competência ${mesAno(ano, mes)} já está aberta.`);
    const c = await db.colaboradorCompetencia.create({ data: { ano, mes, abertaPorNome: quem.nome } });
    await auditar({ usuarioId: quem.id, acao: "ABERTURA", entidade: "colaborador_competencia", entidadeId: c.id, metadados: { competencia: mesAno(ano, mes) } });
    return c;
  },

  async fechar(anoMes: string, quem: Quem) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    if (c.status === "FECHADA") throw new QuadroError(409, `A competência ${mesAno(c.ano, c.mes)} já está fechada.`);
    const pendentes = await db.colaboradorMovimentacao.count({ where: { competenciaId: c.id, status: "PENDENTE" } });
    if (pendentes) {
      throw new QuadroError(409, `A competência tem ${pendentes} ${plural(pendentes, "movimentação pendente", "movimentações pendentes")}: aprove ou reprove na aba Aprovações antes de fechar.`);
    }
    await db.colaboradorCompetencia.update({ where: { id: c.id }, data: { status: "FECHADA", fechadaEm: new Date(), fechadaPorNome: quem.nome } });
    await auditar({ usuarioId: quem.id, acao: "FECHAMENTO", entidade: "colaborador_competencia", entidadeId: c.id, metadados: { competencia: mesAno(c.ano, c.mes) } });
  },

  async reabrir(anoMes: string, quem: Quem) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    if (c.status === "ABERTA") throw new QuadroError(409, `A competência ${mesAno(c.ano, c.mes)} já está aberta.`);
    await db.colaboradorCompetencia.update({ where: { id: c.id }, data: { status: "ABERTA", fechadaEm: null, fechadaPorNome: null } });
    await auditar({ usuarioId: quem.id, acao: "REABERTURA", entidade: "colaborador_competencia", entidadeId: c.id, metadados: { competencia: mesAno(c.ano, c.mes) } });
  },

  /** Exclui a competência sem movimentações (aberta por engano). */
  async excluir(anoMes: string, quem: Quem) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    const n = await db.colaboradorMovimentacao.count({ where: { competenciaId: c.id } });
    if (n) throw new QuadroError(409, `A competência tem ${n} ${plural(n, "movimentação", "movimentações")}: exclua-as antes.`);
    await db.colaboradorCompetencia.delete({ where: { id: c.id } });
    await auditar({ usuarioId: quem.id, acao: "EXCLUSAO", entidade: "colaborador_competencia", entidadeId: c.id, metadados: { competencia: mesAno(c.ano, c.mes) } });
  },

  // ------------------------------------------------------------------------------------------------ as movimentações
  /** As listas do modal Nova Movimentação: só os cadastros ativos; os centros, os dos Cadastros Gerais do exercício da competência. */
  async opcoes() {
    const db = getPrismaClient();
    const [tipos, classificacoes, centros, funcoes] = await Promise.all([
      db.colaboradorTipoMovimentacao.findMany({
        where: { ativo: true },
        orderBy: [{ ordem: "asc" }, { nome: "asc" }],
        select: { id: true, nome: true, contagem: true, natureza: true, aprovacao: true },
      }),
      // As classificações são do Tipo de Movimentação (10/12/2026): o modal lista as da natureza da movimentação escolhida.
      db.colaboradorClassificacao.findMany({ where: { ativo: true }, orderBy: { nome: "asc" }, select: { id: true, nome: true, natureza: true } }),
      // Pela identidade (14/12/2026, os Exercícios): a movimentação grava a do centro; a lista, só os do exercício em análise.
      centrosDoExercicio(db).then((l) => l.filter((c) => c.ativo).sort(ordemDosCentros)),
      db.colaboradorFuncao.findMany({ where: { ativo: true }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    ]);
    return { tipos, classificacoes, centros: centros.map((c) => ({ id: c.id, nome: centroRotulo(c) })), funcoes };
  },

  /**
   * O Quadro de Lotação vigente por colaborador no fim da competência (10/12/2026, pedido do Adão): a lupa da Matrícula e o que a
   * matrícula puxa no modal Nova Movimentação, com as colunas do Lançamento Inicial (colaboradoresVigentes.ts); no Editar (15/12/2026,
   * `semMovimentacao`), sem a movimentação editada.
   */
  async vigentes(anoMes: string, semMovimentacao?: string) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    return { competencia: { ano: c.ano, mes: c.mes, status: c.status }, itens: await vigentesAte(db, c.ano, c.mes, semMovimentacao) };
  },

  /** Todas as movimentações do mês, sem o recorte (13/11/2026). */
  async movimentacoes(anoMes: string) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    const lista = (await db.colaboradorMovimentacao.findMany({ where: { competenciaId: c.id }, include: INCLUIR, orderBy: [{ data: "asc" }, { registradaEm: "asc" }] })) as MovimentacaoLida[];
    return {
      competencia: { ano: c.ano, mes: c.mes, status: c.status },
      itens: lista.map(apresentar),
    };
  },

  async registrar(anoMes: string, v: NovaMovimentacao, quem: Quem) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    exigirAberta(c);
    const { tipo, anteriores, campos } = await prepararMovimentacao(db, c, v);
    const criada = await db.colaboradorMovimentacao.create({
      data: {
        competenciaId: c.id,
        ...campos,
        registradaPor: quem.id,
        registradaPorNome: quem.nome,
        status: tipo.aprovacao === "AUTOMATICA" ? "APROVADA" : "PENDENTE",
        ...(tipo.aprovacao === "AUTOMATICA" ? { decididaEm: new Date(), decididaPorNome: "Automática" } : {}),
      },
    });
    await auditar({
      usuarioId: quem.id,
      acao: "CRIACAO",
      entidade: "colaborador_movimentacao",
      entidadeId: criada.id,
      depois: {
        tipo: tipo.nome,
        data: v.data,
        centroCustoId: campos.centroCustoId,
        vinculo: campos.vinculo,
        funcaoId: campos.funcaoId,
        ...(anteriores ? { anteriores } : {}),
        matricula: campos.matricula,
        dataAdmissao: campos.dataAdmissao ? v.dataAdmissao : null,
        tempoEmpresaMeses: criada.tempoEmpresaMeses,
        status: criada.status,
      },
      metadados: { competencia: mesAno(c.ano, c.mes) },
    });
    return criada;
  },

  /**
   * O Editar das movimentações (15/12/2026, pedido do Adão): os campos da Nova Movimentação, com as mesmas conferências (a própria
   * movimentação fora do quadro vigente), só na competência aberta. A situação: na de aprovação Automática, Aprovada; na de Manual, a
   * Aprovada continua Aprovada se o que muda o quadro (a movimentação, a matrícula, o centro de custo, o tipo e o cargo) ficou igual, e
   * volta a Pendente se mudou; a Reprovada volta a Pendente (a correção vai de novo à aprovação); a Pendente continua Pendente.
   */
  async editarMovimentacao(id: string, v: NovaMovimentacao, quem: Quem) {
    const db = getPrismaClient();
    const m = (await db.colaboradorMovimentacao.findUnique({ where: { id }, include: { ...INCLUIR, competencia: true } })) as
      | (MovimentacaoLida & { competencia: { id: string; ano: number; mes: number; status: string } })
      | null;
    if (!m) throw new QuadroError(404, "Movimentação não encontrada.");
    exigirAberta(m.competencia);
    const { tipo, campos } = await prepararMovimentacao(db, m.competencia, v, m);
    const mudaOQuadro =
      campos.tipoMovimentacaoId !== m.tipoMovimentacaoId ||
      campos.matricula !== m.matricula ||
      campos.centroCustoId !== m.centroCustoId ||
      campos.vinculo !== m.vinculo ||
      campos.funcaoId !== m.funcaoId;
    const mantem = m.status === "APROVADA" && !mudaOQuadro;
    const situacao = mantem
      ? {}
      : tipo.aprovacao === "AUTOMATICA"
        ? { status: "APROVADA" as const, decididaEm: new Date(), decididaPorNome: "Automática", justificativa: null }
        : { status: "PENDENTE" as const, decididaEm: null, decididaPorNome: null, justificativa: null };
    await db.colaboradorMovimentacao.update({ where: { id }, data: { ...campos, ...situacao } });
    const depois = (await db.colaboradorMovimentacao.findUnique({ where: { id }, include: INCLUIR })) as MovimentacaoLida;
    await auditar({
      usuarioId: quem.id,
      acao: "ALTERACAO",
      entidade: "colaborador_movimentacao",
      entidadeId: id,
      antes: apresentar(m),
      depois: apresentar(depois),
      metadados: { competencia: mesAno(m.competencia.ano, m.competencia.mes) },
    });
    return apresentar(depois);
  },

  async excluirMovimentacao(id: string, quem: Quem) {
    const db = getPrismaClient();
    const m = (await db.colaboradorMovimentacao.findUnique({ where: { id }, include: { ...INCLUIR, competencia: true } })) as (MovimentacaoLida & { competencia: { ano: number; mes: number; status: string } }) | null;
    if (!m) throw new QuadroError(404, "Movimentação não encontrada.");
    exigirAberta(m.competencia);
    // A vaga que o desligamento gerou (até 08/12/2026, com a caixa Gerar Vaga em Aberto) sai junto (onDelete: Cascade).
    await db.colaboradorMovimentacao.delete({ where: { id } });
    await auditar({ usuarioId: quem.id, acao: "EXCLUSAO", entidade: "colaborador_movimentacao", entidadeId: id, antes: apresentar(m), metadados: { competencia: mesAno(m.competencia.ano, m.competencia.mes) } });
  },

  // ---------------------------------------------------------------------------------------------------- as aprovações
  /** As movimentações de aprovação manual da competência (Pendentes, Aprovadas e Reprovadas): a aba Aprovações, com o recorte. */
  async controle(anoMes: string, acesso?: Acesso) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    const lista = (await db.colaboradorMovimentacao.findMany({
      where: { competenciaId: c.id, OR: [{ tipoMovimentacao: { aprovacao: "MANUAL" } }, { status: { in: ["PENDENTE", "REPROVADA"] } }], geradaPorId: null },
      include: INCLUIR,
      orderBy: [{ data: "asc" }, { registradaEm: "asc" }],
    })) as MovimentacaoLida[];
    return {
      competencia: { ano: c.ano, mes: c.mes, status: c.status },
      itens: lista.filter((m) => doRecorte(acesso, { id: m.centroCustoId, departamento: m.centroCusto.departamento })).map(apresentar),
    };
  },

  async decidir(id: string, aprovar: boolean, justificativa: string | null, quem: Quem, acesso?: Acesso) {
    const db = getPrismaClient();
    const m = await db.colaboradorMovimentacao.findUnique({
      where: { id },
      include: { competencia: true, tipoMovimentacao: { select: { nome: true } }, centroCusto: { select: { id: true, departamento: true } } },
    });
    if (!m) throw new QuadroError(404, "Movimentação não encontrada.");
    // O gestor decide as dos centros que alcança.
    if (!doRecorte(acesso, m.centroCusto)) throw new QuadroError(404, "Movimentação não encontrada.");
    exigirAberta(m.competencia);
    if (m.status !== "PENDENTE") throw new QuadroError(409, "A movimentação já foi decidida.");
    await db.colaboradorMovimentacao.update({
      where: { id },
      data: { status: aprovar ? "APROVADA" : "REPROVADA", decididaEm: new Date(), decididaPorNome: quem.nome, justificativa: aprovar ? null : justificativa?.trim() || null },
    });
    await auditar({
      usuarioId: quem.id,
      acao: aprovar ? "APROVACAO" : "REPROVACAO",
      entidade: "colaborador_movimentacao",
      entidadeId: id,
      metadados: { competencia: mesAno(m.competencia.ano, m.competencia.mes), tipo: m.tipoMovimentacao.nome, justificativa },
    });
  },

  // ------------------------------------------------------------------------------------------------------ o realizado
  /**
   * A aba Realizado: o quadro realizado da competência, por centro de custo e função (16/11/2026, pedido do Adão: as funções,
   * como no Lançamento Inicial; antes, só por centro) — o inicial, as entradas, as saídas e o final, com o final por tipo (CLT,
   * PJ, Aprendizes e Estagiários). Com a Comparação (09/11/2026, `marcacao`: o cenário marcado), cada linha traz os
   * colaboradores do mês com o mesmo centro e a mesma função na aba Quadro de Lotação do cenário (nos analíticos com linhas;
   * as do cenário sem realizado entram com o realizado zero).
   */
  async realizado(anoMes: string, marcacao?: MarcacaoCenario) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    // Os indicadores do mês e do ano pelo quadro por centro; as linhas pelo quadro por centro, tipo e função ("centro|tipo|função").
    const [quadros, { quadros: porLinha, unidadeDaChave }, du] = await Promise.all([quadrosDoBanco(db), quadrosRealizadosPorLinha(db), departamentoEUnidade(db)]);
    const q = quadros.find((x) => ordem(x) === ordem(c));
    const ql = porLinha.find((x) => ordem(x) === ordem(c));
    const movs = await db.colaboradorMovimentacao.findMany({
      where: { competenciaId: c.id, status: "APROVADA" },
      select: { centroCustoId: true, funcaoId: true, ...SELECT_DOS_ANTERIORES, tipoMovimentacao: { select: { contagem: true } } },
    });
    const cenario = marcacao ? await comparacaoDoQuadroService.cenarioDaMarcacao(marcacao) : null;
    const doCenario = cenario ? await colaboradoresPorCentro(cenario, true) : null;
    // As contagens de cada linha ("centro|função"): o início e o fim do mês (no fim, também por tipo), as entradas e as saídas.
    type Contagens = { inicial: number; final: number; entradas: number; saidas: number; porTipo: Record<string, number> };
    const porChave = new Map<string, Contagens>();
    const da = (chave: string) => {
      let x = porChave.get(chave);
      if (!x) porChave.set(chave, (x = { inicial: 0, final: 0, entradas: 0, saidas: 0, porTipo: {} }));
      return x;
    };
    for (const [k, n] of ql?.inicial ?? new Map<string, number>()) {
      const [centro, , funcao] = k.split("|");
      da(`${centro}|${funcao ?? ""}`).inicial += n;
    }
    for (const [k, n] of ql?.final ?? new Map<string, number>()) {
      const [centro, vinculo, funcao] = k.split("|");
      const x = da(`${centro}|${funcao ?? ""}`);
      x.final += n;
      x.porTipo[vinculo] = (x.porTipo[vinculo] ?? 0) + n;
    }
    for (const m of movs) {
      const x = da(`${m.centroCustoId}|${m.funcaoId}`);
      // A Atualização (10/12/2026): sai da linha anterior (o centro e o cargo de antes) e entra na nova; a do mesmo centro e cargo
      // (só o tipo mudou) não muda a linha.
      if (trocaDeLinha(m)) {
        const de = `${m.centroCustoAnteriorId}|${m.funcaoAnteriorId ?? ""}`;
        if (de !== `${m.centroCustoId}|${m.funcaoId}`) {
          da(de).saidas++;
          x.entradas++;
        }
      } else if (m.tipoMovimentacao.contagem === "POSITIVA") x.entradas++;
      else if (m.tipoMovimentacao.contagem === "NEGATIVA") x.saidas++;
    }
    for (const [k, vs] of doCenario ?? new Map<string, number[]>()) if (vs[c.mes - 1]) da(k);
    const chaves = [...porChave.keys()];
    // Sem o recorte (13/11/2026, pedido do Adão): o Realizado mostra todos os centros.
    const [centros, funcoes] = await Promise.all([
      // Pela identidade (14/12/2026, os Exercícios), com os dados do exercício da vez.
      centrosPelaIdentidade(db).then((m) => [...new Set(chaves.map((k) => k.split("|")[0]))].flatMap((id) => (m.has(id) ? [m.get(id)!] : []))),
      db.colaboradorFuncao.findMany({ where: { id: { in: [...new Set(chaves.map((k) => k.split("|")[1]).filter(Boolean))] } }, select: { id: true, nome: true } }),
    ]);
    const centroDe = new Map(centros.map((x) => [x.id, x]));
    const funcaoDe = new Map(funcoes.map((x) => [x.id, x.nome]));
    // A unidade de cada linha (18/11/2026, os quadros de destaque): a dos colaboradores do Lançamento Inicial no centro e na função
    // (a mais comum entre os tipos) ou, sem eles, no centro; a linha só das movimentações, sem a unidade.
    const contagemDaUnidade = new Map<string, Map<string, number>>();
    for (const [k, unidadeId] of unidadeDaChave) {
      const [centro, , funcao] = k.split("|");
      for (const chave of [`${centro}|${funcao ?? ""}`, centro]) {
        const m = contagemDaUnidade.get(chave) ?? new Map<string, number>();
        m.set(unidadeId, (m.get(unidadeId) ?? 0) + 1);
        contagemDaUnidade.set(chave, m);
      }
    }
    const maisComum = (chave: string) => {
      const m = contagemDaUnidade.get(chave);
      return m ? [...m].sort((a, b) => b[1] - a[1])[0][0] : null;
    };
    const linhas = chaves
      .flatMap((k) => {
        const [centroCustoId, funcaoId] = k.split("|");
        const ct = centroDe.get(centroCustoId);
        if (!ct) return [];
        const x = porChave.get(k)!;
        return [
          {
            chave: k,
            centroCustoId,
            centroCusto: centroRotulo(ct),
            funcaoId: funcaoId || null,
            funcao: (funcaoId && funcaoDe.get(funcaoId)) || null,
            departamento: ct.departamento,
            atribuicao: ct.atribuicao === "DIRETA" ? "Direta" : ct.atribuicao === "INDIRETA" ? "Indireta" : null,
            ...((): { departamentoDoCadastro: string | null; ordemDoDepartamento: number | null; unidade: string | null; ordemDaUnidade: number | null } => {
              const d = du.departamento(ct);
              const u = du.unidade(maisComum(k) ?? maisComum(centroCustoId));
              return { departamentoDoCadastro: d?.nome ?? null, ordemDoDepartamento: d?.ordem ?? null, unidade: u?.nome ?? null, ordemDaUnidade: u?.ordem ?? null };
            })(),
            inicial: x.inicial,
            entradas: x.entradas,
            saidas: x.saidas,
            final: x.final,
            clt: x.porTipo.CLT ?? 0,
            pj: x.porTipo.PJ ?? 0,
            aprendizes: x.porTipo.APRENDIZ ?? 0,
            estagiarios: x.porTipo.ESTAGIARIO ?? 0,
            cenario: doCenario ? (doCenario.get(k)?.[c.mes - 1] ?? 0) : null,
          },
        ];
      })
      .filter((l) => l.inicial || l.entradas || l.saidas || l.final || l.cenario)
      .sort((a, b) => a.centroCusto.localeCompare(b.centroCusto, "pt-BR") || (a.funcao ?? "~").localeCompare(b.funcao ?? "~", "pt-BR"));
    return {
      competencia: { ano: c.ano, mes: c.mes, status: c.status },
      linhas,
      indicadores: q ? indicadoresDoMes(q) : null,
      // Os indicadores dos meses do ano até este (09/11/2026): o acumulado da Comparação, como no Painel de Bordo.
      doAno: quadros.filter((x) => x.ano === c.ano && x.mes <= c.mes).map((x) => ({ mes: x.mes, ...indicadoresDoMes(x) })),
      comparacao: cenario ? { cenario: { nome: cenario.nome, ano: cenario.ano, analitico: cenario.tipo === "ANALITICO" }, porCentro: doCenario !== null } : null,
    };
  },

  // ------------------------------------------------------------------------------------------------------- a jornada
  /**
   * A aba Jornada (13/11/2026, pedido do Adão; por colaborador desde 12/12/2026): uma linha por colaborador do mês, pela matrícula,
   * com a Assiduidade (Sim ou Não) e as Refeições digitadas. Os colaboradores são os do Quadro de Lotação vigente no fim da
   * competência e os desligados nela (pela Demissão aprovada, com o centro de custo e o cargo dela). O do Lançamento Inicial sem
   * matrícula aparece sem ela e não se edita; a matrícula com jornada gravada que saiu da lista continua, sem o centro e o cargo.
   * Sem o recorte (só a aba Aprovações tem).
   */
  async jornada(anoMes: string) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    const [vigentes, desligamentos, jornadas] = await Promise.all([
      vigentesAte(db, c.ano, c.mes),
      db.colaboradorMovimentacao.findMany({
        where: { competenciaId: c.id, status: "APROVADA", matricula: { not: null }, tipoMovimentacao: { natureza: "DEMISSAO" } },
        select: { matricula: true, data: true, centroCustoId: true, funcaoId: true },
        orderBy: [{ data: "asc" }, { registradaEm: "asc" }],
      }),
      db.colaboradorJornada.findMany({ where: { competenciaId: c.id } }),
    ]);
    type ColaboradorDaJornada = { matricula: number | null; centroCustoId: string | null; funcaoId: string | null; desligadoEm: string | null };
    const colaboradores: ColaboradorDaJornada[] = vigentes.map((v) => ({ matricula: v.matricula, centroCustoId: v.centroCustoId, funcaoId: v.funcaoId, desligadoEm: null }));
    const presentes = new Set(vigentes.flatMap((v) => (v.matricula === null ? [] : [v.matricula])));
    // Os desligados no mês, fora do quadro do fim dele: a última Demissão de cada matrícula.
    const desligados = new Map<number, ColaboradorDaJornada>();
    for (const m of desligamentos) {
      if (m.matricula === null || presentes.has(m.matricula)) continue;
      desligados.set(m.matricula, { matricula: m.matricula, centroCustoId: m.centroCustoId, funcaoId: m.funcaoId, desligadoEm: m.data.toISOString().slice(0, 10) });
    }
    colaboradores.push(...desligados.values());
    for (const k of desligados.keys()) presentes.add(k);
    // A jornada gravada de uma matrícula que saiu da lista (uma movimentação excluída depois) continua, sem o centro e o cargo.
    for (const j of jornadas) if (!presentes.has(j.matricula)) colaboradores.push({ matricula: j.matricula, centroCustoId: null, funcaoId: null, desligadoEm: null });
    const idsDosCentros = [...new Set(colaboradores.flatMap((x) => (x.centroCustoId ? [x.centroCustoId] : [])))];
    const idsDosCargos = [...new Set(colaboradores.flatMap((x) => (x.funcaoId ? [x.funcaoId] : [])))];
    const [centros, funcoes] = await Promise.all([
      // Pela identidade (14/12/2026, os Exercícios), com os dados do exercício da vez.
      centrosPelaIdentidade(db).then((m) => idsDosCentros.flatMap((id) => (m.has(id) ? [m.get(id)!] : []))),
      db.colaboradorFuncao.findMany({ where: { id: { in: idsDosCargos } }, select: { id: true, nome: true } }),
    ]);
    const centroDe = new Map(centros.map((x) => [x.id, x]));
    const funcaoDe = new Map(funcoes.map((x) => [x.id, x.nome]));
    const daJornada = new Map(jornadas.map((j) => [j.matricula, j]));
    const linhas = colaboradores.map((x) => {
      const ct = x.centroCustoId ? centroDe.get(x.centroCustoId) : undefined;
      const j = x.matricula !== null ? daJornada.get(x.matricula) : undefined;
      return {
        matricula: x.matricula,
        departamento: ct?.departamento ?? null,
        centroCusto: ct ? centroRotulo(ct) : null,
        funcao: x.funcaoId ? (funcaoDe.get(x.funcaoId) ?? null) : null,
        desligadoEm: x.desligadoEm,
        assiduidade: j?.assiduidade ?? null,
        refeicoes: j?.refeicoes ?? 0,
        atualizadoPorNome: j?.atualizadoPorNome ?? null,
        atualizadoEm: j?.atualizadoEm.toISOString() ?? null,
      };
    });
    // Os vazios por último (o "~" não serve: no pt-BR, os símbolos vêm antes das letras).
    const texto = (x: string | null, y: string | null) => (x === null ? (y === null ? 0 : 1) : y === null ? -1 : x.localeCompare(y, "pt-BR"));
    linhas.sort(
      (a, b) =>
        texto(a.departamento, b.departamento) ||
        texto(a.centroCusto, b.centroCusto) ||
        texto(a.funcao, b.funcao) ||
        (a.matricula ?? Number.MAX_SAFE_INTEGER) - (b.matricula ?? Number.MAX_SAFE_INTEGER),
    );
    return { competencia: { ano: c.ano, mes: c.mes, status: c.status }, linhas };
  },

  /** Grava a Assiduidade (Sim ou Não) e as Refeições (inteiro) de um colaborador da Jornada, pela matrícula, na competência aberta. */
  async gravarJornada(anoMes: string, v: { matricula: number; assiduidade: boolean; refeicoes: number }, quem: Quem) {
    const db = getPrismaClient();
    const c = await competencia(db, anoMes);
    exigirAberta(c);
    if (typeof v.assiduidade !== "boolean") throw new QuadroError(400, "Escolha a assiduidade: Sim ou Não.");
    if (!Number.isInteger(v.refeicoes) || v.refeicoes < 0 || v.refeicoes > 9999) throw new QuadroError(400, "As refeições vão num número inteiro, de 0 a 9999.");
    const linha = (await this.jornada(anoMes)).linhas.find((l) => l.matricula === v.matricula);
    if (!linha) throw new QuadroError(404, `A matrícula ${v.matricula} não está na jornada de ${mesAno(c.ano, c.mes)}.`);
    const chave = { competenciaId: c.id, matricula: v.matricula };
    const dados = { assiduidade: v.assiduidade, refeicoes: v.refeicoes, atualizadoPorNome: quem.nome };
    await db.colaboradorJornada.upsert({ where: { competenciaId_matricula: chave }, create: { ...chave, ...dados }, update: dados });
    await auditar({
      usuarioId: quem.id,
      acao: "ALTERACAO",
      entidade: "colaborador_jornada",
      entidadeId: `${c.id}|${v.matricula}`,
      antes: { assiduidade: linha.assiduidade, refeicoes: linha.refeicoes },
      depois: { assiduidade: v.assiduidade, refeicoes: v.refeicoes },
      metadados: { competencia: mesAno(c.ano, c.mes), matricula: v.matricula, centroCusto: linha.centroCusto, funcao: linha.funcao },
    });
    return { ...linha, assiduidade: v.assiduidade, refeicoes: v.refeicoes };
  },

  // O Painel de Bordo (09/12/2026, com os filtros e a aba Operação): painelDoQuadro.ts.
};
