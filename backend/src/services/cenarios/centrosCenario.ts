import { TODOS_OS_EXERCICIOS } from "../../lib/exercicio.js";
import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { atribuicaoDaLinha, equivalentesDaDRE } from "../dre/descricaoDeOrigem.js";

/**
 * Os centros de custo dos cenários analíticos (13/10/2026, etapa 3): os valores mensais de cada grupo de centros da
 * Controladoria (o nome da Controladoria, como em Resultados Empresariais), por conta da DRE, e a alocação deles às
 * unidades com as regras do fechamento mensal (apuracaoUnidades):
 *
 * - nas contas dos custos de produção (CPP), o balde do grupo: MATRIZ e FILIAL vão direto para a unidade; UNIDADE, para
 *   a unidade da filial do grupo (a filial em que os centros dele mais lançaram no realizado); PRODUCAO e PROJETO se
 *   rateiam entre Matriz e Filial; METALURGIA e ARMADURA, entre Matriz, Filial, Montagem e Complementar (em Serviços, na
 *   conta de mesma atribuição e descrição da CSM ou da CSC);
 * - nas contas dos custos de montagem (CSM), o balde OBRAS vai direto para Serviços; ACOMPANHAMENTO se rateia entre a
 *   Montagem (CSM) e a Complementar (na conta equivalente da CSC); COMPLEMENTAR (20/11/2026) vai para a conta equivalente da
 *   CSC, como no fechamento;
 * - nas despesas (DL, DT, DC e DA), Despesas (antes de 27/11/2026, Despesas e Extra).
 *
 * Os percentuais dos rateios saem das premissas (premissasCenario.ts): Produção pelo m³ produzido, Projeto pela Liberação
 * de Projetos: Matriz e Filial dos Indicadores Manuais (projetosCenario.ts, 16/11/2026; como no Fechamento Mensal, os
 * Projetos Liberados), Metalurgia e Armadura pelo kg das linhas (o volume × a demanda por unidade) e
 * Acompanhamento pelos acompanhamentos das linhas de Serviços; numa chave sem base no mês, o percentual é zero (como no
 * fechamento: o valor dos grupos dela não entra).
 *
 * Os centros de estoque e de investimento não entram. As
 * contas dos grupos no cenário são as de mão de obra (direta e indireta) e de gastos gerais diretos, indiretos e
 * comerciais: as Matérias Primas, a Mão de Obra Terceirizada (14/10/2026), os Gastos Gerais Variáveis e o Estoque vêm
 * das premissas (R$ por unidade produzida), e a depreciação, dos investimentos.
 */

/** As atribuições das contas dos centros no cenário (a sigla da Atribuição da linha; até 10/12/2026, o segundo pedaço do código). */
export const ATRIBUICOES_DOS_CENTROS = new Set(["MOD", "MOI", "GGD", "GGI", "GGC"]);
const ATRIBUICOES = ATRIBUICOES_DOS_CENTROS;
/**
 * A conta é de centros no cenário (mão de obra ou gastos gerais diretos, indiretos ou comerciais), pela Atribuição da linha (10/12/2026:
 * a do cadastro, que muda pela Estrutura da DRE; só com o código, a de nascimento).
 */
export const ehContaDeCentro = (l: string | { codigo: string; atribuicaoSigla?: string | null }) => ATRIBUICOES.has(atribuicaoDaLinha(typeof l === "string" ? { codigo: l } : l));
/** O grupo da DRE de cada departamento; os demais (requisição, sem departamento) são de produção. */
const GRUPO_DO_DEPARTAMENTO: Record<string, string> = {
  "CUSTOS DE SERVIÇOS: MONTAGEM (CSM)": "CSM",
  "DESPESAS ADMINISTRATIVAS (DA)": "DA",
  "DESPESAS COMERCIAIS (DC)": "DC",
  "DESPESAS DE LOGÍSTICA (DL)": "DL",
  "DESPESAS TÉCNICAS (DT)": "DT",
};
/**
 * O que fica fora do cenário: o estoque e os investimentos — os departamentos Almoxarifado, Requisição e Investimento e
 * os centros dos códigos 1.96 (Estoque e Almoxarifado) e 1.97 (Investimento). Os almoxarifados das fábricas (a equipe,
 * departamento Custos de Produção) ficam.
 */
const FORA = new Set(["ALMOXARIFADO", "REQUISIÇÃO", "INVESTIMENTO"]);
export const foraDoCenario = (c: { departamento: string | null; codigoRM: string | null }) =>
  FORA.has((c.departamento ?? "").trim().toUpperCase()) || /^1.9[67](.|$)/.test(c.codigoRM ?? "");
const DESPESAS = new Set(["DL", "DT", "DC", "DA"]);

/** O grupo de um centro: o nome da Controladoria; sem ele, o nome do centro (como em Resultados Empresariais). */
export const nomeDoGrupo = (c: { nomeControladoria: string | null; nomeRM: string | null; codigoRM: string | null }) => c.nomeControladoria?.trim() || c.nomeRM?.trim() || c.codigoRM || "Centro";

export type GrupoDoCenario = {
  /** O nome do grupo (o nome da Controladoria; sem ele, o nome do centro). */
  grupo: string;
  /**
   * Os centros do grupo: `id`, o do centro (nos cenários, o da cópia do cenário: 20/11/2026); `origemId`, o dos Cadastros Gerais
   * de que veio (o realizado chega por ele; nulo no centro incluído só no cenário).
   */
  centros: Array<{ id: string; origemId: string | null; codigo: string | null; nome: string; balde: string | null }>;
  /** O balde do grupo: o mais comum entre os centros dele. */
  balde: string | null;
  /** Os baldes diferentes dos centros (mais de um: o aviso na tela). */
  baldes: string[];
  /**
   * A Regra de Rateio do grupo (03/12/2026, pedido do Adão: o modelo novo dos rateios): a mais comum entre os centros do balde do
   * grupo; `regras`, as regras diferentes dos centros (o aviso dos destinos diferentes as cita).
   */
  regra: string | null;
  regras: string[];
  /** O grupo da DRE das contas: CPP, CSM, DL, DT, DC ou DA. */
  grupoDRE: string;
  /** A unidade do balde UNIDADE (a filial em que os centros mais lançaram); 1 sem lançamentos. */
  unidade: 1 | 2;
  /** Para onde vai o valor, em texto. */
  destino: string;
  /** A atribuição mais comum dos centros (14/10/2026: o quadro de lotação em que o grupo entra); sem ela, nula. */
  atribuicao: "DIRETA" | "INDIRETA" | null;
  /** O departamento mais comum dos centros, como no cadastro (14/10/2026: o nome dos arquivos exportados). */
  departamento: string | null;
};

/** A sigla de um grupo da DRE guardada no centro (sem o traço dos departamentos fora da DRE). */
const siglaValida = (s: string | null | undefined) => (s && /^[A-Z][A-Z0-9]*$/.test(s.trim()) ? s.trim() : null);

const maisComum = <T>(xs: T[]) => {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
};

/** Um centro de custo para os grupos: o dos Cadastros Gerais ou o da cópia de um cenário (com o centro de origem). */
type CentroDoGrupo = {
  id: string;
  origemId: string | null;
  codigoRM: string | null;
  nomeRM: string;
  nomeControladoria: string | null;
  departamento: string | null;
  /** A sigla do grupo da DRE do departamento do centro (a da Estrutura da DRE: CPP, CF…; 21/12/2026, base teste 3600). */
  departamentoSigla?: string | null;
  atribuicao: "DIRETA" | "INDIRETA" | null;
  balde: string | null;
  /** O nome da Regra de Rateio do centro (03/12/2026). */
  regra: string | null;
};
// Os vazios primeiro, como no SQLite (23/10/2026): o desempate do maisComum é a posição, e decide o balde do grupo.
const ORDEM_DOS_CENTROS = [{ nomeControladoria: { sort: "asc", nulls: "first" } }, { codigoRM: { sort: "asc", nulls: "first" } }, { criadoEm: "asc" }, { id: "asc" }] as const;

/**
 * Quantos lançamentos cada centro dos Cadastros Gerais tem em cada filial (a unidade do balde UNIDADE), pela identidade do centro
 * (14/12/2026, os Exercícios: os lançamentos de todos os anos contam no mesmo centro, em qualquer exercício).
 */
async function lancamentosPorFilial(db: Pick<Prisma.TransactionClient, "lancamentoContabil" | "lancamentoRedistribuido">) {
  const [diretos, partes, raizes] = await Promise.all([
    db.lancamentoContabil.groupBy({ by: ["centroCustoId", "filial"], _count: { _all: true }, where: { centroCustoId: { not: null }, redistribuicaoId: null } }),
    // Os redistribuídos (13/11/2026) contam nos centros dos destinos (só as partes das redistribuições: o reclassificado por item, de
    // 12/12/2026, fica no centro dele e já conta acima).
    db.lancamentoRedistribuido.groupBy({ by: ["centroCustoId", "filial"], _count: { _all: true }, where: { redistribuicaoId: { not: null } } }),
    raizesDosCentros(),
  ]);
  return { raizes, filiais: [...diretos, ...partes].map((f) => ({ centroCustoId: raizes.get(f.centroCustoId!) ?? f.centroCustoId!, filial: f.filial, n: f._count._all })) };
}

/** A identidade de cada centro de todos os exercícios (o id → o do primeiro da cadeia de cópias). */
async function raizesDosCentros() {
  const cs = await getPrismaClient().centroCusto.findMany({ where: TODOS_OS_EXERCICIOS, select: { id: true, identidade: true } });
  return new Map(cs.map((c) => [c.id, c.identidade ?? c.id]));
}

/** Os grupos de centros de custo ativos dos Cadastros Gerais (sem os de estoque e de investimento), com o balde e o destino. */
export async function gruposDoCadastro(): Promise<GrupoDoCenario[]> {
  const prisma = getPrismaClient();
  const [centros, { filiais, raizes }] = await Promise.all([
    prisma.centroCusto.findMany({ where: { ativo: true }, orderBy: [...ORDEM_DOS_CENTROS], include: { rateio: { select: { nome: true } } } }),
    lancamentosPorFilial(prisma),
  ]);
  return montarGrupos(
    centros.map(({ rateio, ...c }) => ({ ...c, origemId: c.id, regra: rateio?.nome ?? null })),
    filiais,
    raizes,
  );
}

/**
 * Os grupos de centros de custo de um cenário analítico (20/11/2026, Cadastros por cenário): os da cópia dele (a aba Centros de
 * Custo das Configurações), ativos e sem os de estoque e de investimento. A unidade do balde UNIDADE sai dos lançamentos dos
 * centros de origem (o centro só do cenário não tem lançamentos).
 */
export async function gruposDoCenario(cenarioId: string, db: Pick<Prisma.TransactionClient, "cenarioCentroCusto" | "lancamentoContabil" | "lancamentoRedistribuido"> = getPrismaClient()): Promise<GrupoDoCenario[]> {
  const [centros, { filiais, raizes }] = await Promise.all([
    db.cenarioCentroCusto.findMany({ where: { cenarioId, ativo: true }, orderBy: [...ORDEM_DOS_CENTROS], include: { rateio: { select: { nome: true } } } }),
    lancamentosPorFilial(db),
  ]);
  return montarGrupos(
    centros.map(({ rateio, ...c }) => ({ ...c, regra: rateio?.nome ?? null })),
    filiais,
    raizes,
  );
}

function montarGrupos(centros: CentroDoGrupo[], filiais: Array<{ centroCustoId: string; filial: number; n: number }>, raizes: Map<string, string>): GrupoDoCenario[] {
  const porGrupo = new Map<string, CentroDoGrupo[]>();
  for (const c of centros) {
    if (foraDoCenario(c)) continue;
    const g = nomeDoGrupo(c);
    porGrupo.set(g, [...(porGrupo.get(g) ?? []), c]);
  }
  return [...porGrupo].map(([grupo, cs]): GrupoDoCenario => {
    const origens = new Set(cs.flatMap((c) => (c.origemId ? [raizes.get(c.origemId) ?? c.origemId] : [])));
    const lancamentos = new Map<number, number>();
    for (const f of filiais) if (origens.has(f.centroCustoId)) lancamentos.set(f.filial, (lancamentos.get(f.filial) ?? 0) + f.n);
    const unidade = (lancamentos.get(2) ?? 0) > (lancamentos.get(1) ?? 0) ? 2 : 1;
    const balde = maisComum(cs.map((c) => c.balde)) ?? null;
    // O grupo da DRE: o da tabela de sempre e, fora dela, a sigla do departamento do centro (21/12/2026, base teste 3600: a da
    // Estrutura da DRE, como o CF); sem nenhum, o CP.
    const grupoDRE = maisComum(cs.map((c) => GRUPO_DO_DEPARTAMENTO[(c.departamento ?? "").trim().toUpperCase()] ?? siglaValida(c.departamentoSigla) ?? "CPP")) ?? "CPP";
    return {
      grupo,
      centros: cs.map((c) => ({ id: c.id, origemId: c.origemId, codigo: c.codigoRM, nome: c.nomeRM ?? c.nomeControladoria ?? c.codigoRM ?? "Centro", balde: c.balde })),
      balde,
      baldes: [...new Set(cs.map((c) => c.balde ?? "—"))],
      regra: maisComum(cs.filter((c) => c.balde === balde).map((c) => c.regra)) ?? null,
      regras: [...new Set(cs.map((c) => c.regra ?? "—"))],
      grupoDRE,
      unidade,
      destino: destinoDoGrupo(grupoDRE, balde, unidade),
      atribuicao: maisComum(cs.map((c) => c.atribuicao).filter((a): a is "DIRETA" | "INDIRETA" => !!a)) ?? null,
      departamento: maisComum(cs.map((c) => c.departamento?.trim()).filter((d): d is string => !!d)) ?? null,
    };
  });
}

function destinoDoGrupo(grupoDRE: string, balde: string | null, unidade: 1 | 2) {
  if (DESPESAS.has(grupoDRE)) return "Despesas";
  // Um grupo fora dos de sempre (o CF; 21/12/2026, base teste 3600): o balde direto diz a unidade, como no cálculo (alocarCentros).
  const direto: Record<string, string> = { DESPESAS: "Despesas", EXTRA: "Extra-Operacional", RN: "RN", LEBEN: "Leben", OBRAS: "Serviços", COMPLEMENTAR: "Serviços (Complementares)" };
  if (grupoDRE !== "CPP" && grupoDRE !== "CSM" && balde && direto[balde]) return direto[balde];
  if (grupoDRE === "CSM") return balde === "ACOMPANHAMENTO" ? "Rateio de Acompanhamento (Montagem e Complementar)" : balde === "COMPLEMENTAR" ? "Serviços (Complementares)" : "Serviços";
  switch (balde) {
    case "MATRIZ":
      return "Matriz";
    case "FILIAL":
      return "Filial";
    case "PRODUCAO":
      return "Rateio de Produção (Matriz e Filial)";
    case "PROJETO":
      return "Rateio de Projeto (Matriz e Filial)";
    case "METALURGIA":
      return "Rateio de Metalurgia (Matriz, Filial, Montagem e Complementar)";
    case "ARMADURA":
      return "Rateio de Armadura (Matriz, Filial, Montagem e Complementar)";
    case "LOGISTICA":
      return "Rateio de Logística (Matriz e Filial)";
    case "OBRAS":
      return "Serviços";
    default:
      return unidade === 2 ? "Filial" : "Matriz";
  }
}

/**
 * As contas de um grupo no cenário: as da atribuição dos centros, no grupo da DRE dele (21/12/2026, base teste 3600: pelo Grupo da linha
 * na Estrutura da DRE, e não pelo código, que fica com o grupo de nascimento: as da Logística arrastadas ao CF são do CF).
 */
export function contasDoGrupo(est: LinhaEstrutura[], g: Pick<GrupoDoCenario, "grupoDRE">) {
  return est.filter((l) => l.tipo === "ITEM" && l.grupoSigla === g.grupoDRE && ATRIBUICOES.has(atribuicaoDaLinha(l)));
}

/** Os percentuais de um mês: a parte de cada destino em cada chave ("PRODUCAO|MATRIZ" → 0,6). */
export type Percentuais = Map<string, number>;

/** As chaves e os destinos dos rateios, na ordem da aba Rateios, com a base das premissas. */
export const RATEIOS: Array<{ chave: string; destino: string; rotulo: string; base: string }> = [
  { chave: "PRODUCAO", destino: "MATRIZ", rotulo: "Produção: Matriz", base: "m³" },
  { chave: "PRODUCAO", destino: "FILIAL", rotulo: "Produção: Filial", base: "m³" },
  // A base do Projeto: a Liberação de Projetos (16/11/2026), em m³.
  { chave: "PROJETO", destino: "MATRIZ", rotulo: "Projeto: Matriz", base: "m³" },
  { chave: "PROJETO", destino: "FILIAL", rotulo: "Projeto: Filial", base: "m³" },
  { chave: "METALURGIA", destino: "MATRIZ", rotulo: "Metalurgia: Matriz", base: "kg" },
  { chave: "METALURGIA", destino: "FILIAL", rotulo: "Metalurgia: Filial", base: "kg" },
  { chave: "METALURGIA", destino: "MONTAGEM", rotulo: "Metalurgia: Montagem", base: "kg" },
  { chave: "METALURGIA", destino: "COMPLEMENTAR", rotulo: "Metalurgia: Complementar", base: "kg" },
  { chave: "ARMADURA", destino: "MATRIZ", rotulo: "Armadura: Matriz", base: "kg" },
  { chave: "ARMADURA", destino: "FILIAL", rotulo: "Armadura: Filial", base: "kg" },
  { chave: "ARMADURA", destino: "MONTAGEM", rotulo: "Armadura: Montagem", base: "kg" },
  { chave: "ARMADURA", destino: "COMPLEMENTAR", rotulo: "Armadura: Complementar", base: "kg" },
  { chave: "ACOMPANHAMENTO", destino: "MONTAGEM", rotulo: "Acompanhamento: Montagem", base: "acomp." },
  { chave: "ACOMPANHAMENTO", destino: "COMPLEMENTAR", rotulo: "Acompanhamento: Complementar", base: "acomp." },
  // A Logística (21/12/2026, base teste 3600): pela expedição das linhas de cada fábrica (a Expedição no Mês das premissas).
  { chave: "LOGISTICA", destino: "MATRIZ", rotulo: "Logística: Matriz", base: "m³" },
  { chave: "LOGISTICA", destino: "FILIAL", rotulo: "Logística: Filial", base: "m³" },
];

/** Os percentuais de cada mês pelas bases das premissas ("CHAVE|DESTINO" → os doze meses): o destino sobre a chave. */
export function percentuaisDasBases(bases: Map<string, number[]>): Percentuais[] {
  return Array.from({ length: 12 }, (_, k) => {
    const total = new Map<string, number>();
    for (const r of RATEIOS) total.set(r.chave, (total.get(r.chave) ?? 0) + (bases.get(`${r.chave}|${r.destino}`)?.[k] ?? 0));
    const p: Percentuais = new Map();
    for (const r of RATEIOS) {
      const t = total.get(r.chave) ?? 0;
      p.set(`${r.chave}|${r.destino}`, t ? (bases.get(`${r.chave}|${r.destino}`)?.[k] ?? 0) / t : 0);
    }
    return p;
  });
}

/** As chaves de rateio (os baldes que se rateiam). */
const CHAVES = new Set(["PRODUCAO", "PROJETO", "METALURGIA", "ARMADURA", "ACOMPANHAMENTO", "LOGISTICA"]);

/**
 * Os valores dos grupos que ficam fora de todas as unidades (13/10/2026): por chave e mês, a soma dos valores dos grupos
 * de rateio num mês em que a chave não tem base nas premissas (todo custo e despesa deve ir para algum lugar). O
 * acompanhamento conta só nas contas da CSM, que são as que ele rateia.
 */
export function rateiosSemBase(grupos: GrupoDoCenario[], valores: Array<{ grupo: string; codigo: string; mes: number; valor: number }>, percentuais: Percentuais[], est?: LinhaEstrutura[]) {
  const porGrupo = new Map(grupos.map((g) => [g.grupo, g]));
  const grupoDa = new Map((est ?? []).map((l) => [l.codigo, l.grupoSigla]));
  const r = new Map<string, { chave: string; mes: number; valor: number }>();
  for (const x of valores) {
    const g = porGrupo.get(x.grupo);
    if (!g?.balde || !CHAVES.has(g.balde) || !x.valor) continue;
    // O grupo da conta pela Estrutura da DRE (21/12/2026, base teste 3600); sem ela, pelo código.
    const sigla = grupoDa.get(x.codigo) ?? x.codigo.split(".")[0];
    const conhecido = DESPESAS.has(sigla) || sigla === "CSM" || sigla === "CPP";
    if (DESPESAS.has(sigla) || (conhecido && (g.balde === "ACOMPANHAMENTO" ? sigla !== "CSM" : sigla !== "CPP"))) continue;
    const soma = [...(percentuais[x.mes - 1] ?? new Map())].filter(([k]) => k.startsWith(`${g.balde}|`)).reduce((a, [, p]) => a + p, 0);
    if (soma > 0) continue;
    const k = `${g.balde}|${x.mes}`;
    r.set(k, { chave: g.balde, mes: x.mes, valor: (r.get(k)?.valor ?? 0) + x.valor });
  }
  return [...r.values()].sort((a, b) => a.chave.localeCompare(b.chave) || a.mes - b.mes);
}

/**
 * Aloca os valores dos grupos às unidades (13/10/2026): devolve, por unidade e conta da DRE ("u|código"), os doze
 * meses. `valores`: por grupo, conta (código) e mês (1 a 12).
 */
export function alocarCentros(est: LinhaEstrutura[], grupos: GrupoDoCenario[], valores: Array<{ grupo: string; codigo: string; mes: number; valor: number }>, percentuais: Percentuais[]) {
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));
  // A conta equivalente de outro grupo da DRE: a mesma atribuição e descrição de origem (25/11/2026: pelo código sem o grupo, e
  // não pelos nomes, que mudam a qualquer momento); sem ela, a única com a mesma descrição de origem (09/12/2026, como na apuração
  // do realizado: equivalentesDaDRE).
  const equivalente = equivalentesDaDRE(est);
  const porGrupo = new Map(grupos.map((g) => [g.grupo, g]));
  const r = new Map<string, number[]>();
  const somar = (u: number, codigo: string | undefined, mes: number, v: number) => {
    if (!codigo || !v) return;
    const k = `${u}|${codigo}`;
    const lista = r.get(k) ?? Array<number>(12).fill(0);
    lista[mes - 1] += v;
    r.set(k, lista);
  };
  for (const x of valores) {
    const g = porGrupo.get(x.grupo);
    const l = porCodigo.get(x.codigo);
    if (!g || !l) continue;
    const pct = (chave: string, destino: string) => percentuais[x.mes - 1]?.get(`${chave}|${destino}`) ?? 0;
    // O grupo pela Estrutura da DRE (21/12/2026, base teste 3600: o Grupo da linha, e não o código, que fica com o de nascimento).
    const sigla = l.grupoSigla;
    if (!DESPESAS.has(sigla) && sigla !== "CSM" && sigla !== "CPP") {
      // Um grupo fora dos de sempre (o CF): a regra do Fechamento Mensal — as unidades em que a linha aparece e a regra do grupo
      // (a chave se divide pelos percentuais dela; o balde direto vai à unidade dele, se a linha aparece nela).
      const tem = (u: number) => l.unidades.includes(u);
      if (g.balde && CHAVES.has(g.balde)) {
        for (const [destino, u] of [["MATRIZ", 1], ["FILIAL", 2], ["MONTAGEM", 3], ["COMPLEMENTAR", 3]] as const) if (tem(u)) somar(u, l.codigo, x.mes, x.valor * pct(g.balde, destino));
      } else {
        const u = ({ MATRIZ: 1, FILIAL: 2, UNIDADE: g.unidade, OBRAS: 3, COMPLEMENTAR: 3, DESPESAS: 4, RN: 5, EXTRA: 6, LEBEN: 7 } as Record<string, number>)[g.balde ?? ""];
        if (u && tem(u)) somar(u, l.codigo, x.mes, x.valor);
      }
    } else if (DESPESAS.has(sigla)) {
      somar(4, l.codigo, x.mes, x.valor);
    } else if (sigla === "CSM") {
      if (g.balde === "ACOMPANHAMENTO") {
        somar(3, l.codigo, x.mes, x.valor * pct("ACOMPANHAMENTO", "MONTAGEM"));
        somar(3, equivalente(l, "CSC")?.codigo, x.mes, x.valor * pct("ACOMPANHAMENTO", "COMPLEMENTAR"));
        // O acompanhamento com percentual fixo na Matriz ou na Filial (14/10/2026): na conta de produção equivalente.
        somar(1, equivalente(l, "CPP")?.codigo, x.mes, x.valor * pct("ACOMPANHAMENTO", "MATRIZ"));
        somar(2, equivalente(l, "CPP")?.codigo, x.mes, x.valor * pct("ACOMPANHAMENTO", "FILIAL"));
      } else if (g.balde === "COMPLEMENTAR") {
        // O balde Complementar nas contas da Montagem (20/11/2026, pedido do Adão: a regra do fechamento para todo o centro): na
        // conta equivalente da CSC (sem ela, como no fechamento, o valor não entra; a aba Verificações o aponta).
        somar(3, equivalente(l, "CSC")?.codigo, x.mes, x.valor);
      } else somar(3, l.codigo, x.mes, x.valor);
    } else if (sigla === "CPP") {
      switch (g.balde) {
        case "MATRIZ":
          somar(1, l.codigo, x.mes, x.valor);
          break;
        case "FILIAL":
          somar(2, l.codigo, x.mes, x.valor);
          break;
        case "PRODUCAO":
        case "PROJETO":
          somar(1, l.codigo, x.mes, x.valor * pct(g.balde, "MATRIZ"));
          somar(2, l.codigo, x.mes, x.valor * pct(g.balde, "FILIAL"));
          // Com percentual fixo em Serviços (14/10/2026): na conta equivalente da montagem e da complementar.
          somar(3, equivalente(l, "CSM")?.codigo, x.mes, x.valor * pct(g.balde, "MONTAGEM"));
          somar(3, equivalente(l, "CSC")?.codigo, x.mes, x.valor * pct(g.balde, "COMPLEMENTAR"));
          break;
        case "METALURGIA":
        case "ARMADURA":
          somar(1, l.codigo, x.mes, x.valor * pct(g.balde, "MATRIZ"));
          somar(2, l.codigo, x.mes, x.valor * pct(g.balde, "FILIAL"));
          // Em Serviços, na conta de mesma atribuição e descrição (sem ela, como no fechamento, a parte não entra).
          somar(3, equivalente(l, "CSM")?.codigo, x.mes, x.valor * pct(g.balde, "MONTAGEM"));
          somar(3, equivalente(l, "CSC")?.codigo, x.mes, x.valor * pct(g.balde, "COMPLEMENTAR"));
          break;
        case "OBRAS":
          somar(3, equivalente(l, "CSM")?.codigo, x.mes, x.valor);
          break;
        default:
          somar(g.unidade, l.codigo, x.mes, x.valor);
      }
    }
  }
  return r;
}
