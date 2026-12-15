import type { Prisma } from "../../generated/prisma/client.js";
import { exercicioAtual, TODOS_OS_EXERCICIOS } from "../../lib/exercicio.js";

/**
 * Os centros de custo e as unidades da Gestão de Colaboradores pela identidade (14/12/2026, os Exercícios). O Quadro de Lotação passa de
 * um ano a outro (o Lançamento Inicial de 2026 com as movimentações de 2027), e cada exercício dos Cadastros Gerais tem as suas cópias
 * dos centros e das unidades: o Lançamento Inicial e as movimentações gravam a identidade do centro e da unidade (o id do primeiro da
 * cadeia de cópias), e as telas leem os dados (o nome, o departamento, a unidade) do cadastro do exercício em análise (o do ano da
 * competência), achado por ela. As listas para escolher e as gravações só aceitam os centros e as unidades desse exercício (`doExercicio`);
 * o colaborador num centro sem a cópia nele continua contado, com os dados do exercício mais novo que a tem.
 */

type Db = Pick<Prisma.TransactionClient, "centroCusto" | "unidadeNegocio">;

const SELECAO_DO_CENTRO = {
  id: true,
  identidade: true,
  exercicio: true,
  codigoRM: true,
  nomeRM: true,
  nomeControladoria: true,
  departamento: true,
  departamentoSigla: true,
  atribuicao: true,
  ativo: true,
  unidadeNegocioId: true,
  unidadeNegocio: { select: { id: true, identidade: true, nome: true, codigo: true } },
} as const;
type CentroLido = Prisma.CentroCustoGetPayload<{ select: typeof SELECAO_DO_CENTRO }>;
/** Um centro pela identidade: \`id\` é a identidade, \`unidadeNegocioId\` a da unidade. */
export type CentroPelaIdentidade = Omit<CentroLido, "unidadeNegocio" | "identidade" | "exercicio"> & {
  unidadeNegocio: { id: string; nome: string; codigo: number } | null;
  /** O centro está nos Cadastros Gerais do exercício em análise. */
  doExercicio: boolean;
};
export type UnidadePelaIdentidade = { id: string; nome: string; codigo: number; ordem: number; ativo: boolean; doExercicio: boolean };

const raiz = (x: { id: string; identidade: string | null }) => x.identidade ?? x.id;

/** Escolhe, entre as cópias de cada identidade, a do exercício \`ano\` (ou a do mais novo). */
function porIdentidade<T extends { id: string; identidade: string | null; exercicio: number }>(linhas: T[], ano: number) {
  const r = new Map<string, T>();
  for (const x of linhas) {
    const k = raiz(x);
    const atual = r.get(k);
    if (!atual || (x.exercicio === ano && atual.exercicio !== ano) || (atual.exercicio !== ano && x.exercicio > atual.exercicio)) r.set(k, x);
  }
  return r;
}

/** Os centros de todos os exercícios, um por identidade (\`id\` = a identidade), com os dados do exercício da vez. */
export async function centrosPelaIdentidade(db: Db): Promise<Map<string, CentroPelaIdentidade>> {
  const ano = await exercicioAtual();
  const linhas = await db.centroCusto.findMany({ where: TODOS_OS_EXERCICIOS, select: SELECAO_DO_CENTRO });
  const r = new Map<string, CentroPelaIdentidade>();
  for (const [k, c] of porIdentidade(linhas, ano)) {
    const { identidade: _i, exercicio: _e, unidadeNegocio, ...resto } = c;
    r.set(k, {
      ...resto,
      id: k,
      unidadeNegocioId: unidadeNegocio ? raiz(unidadeNegocio) : null,
      unidadeNegocio: unidadeNegocio ? { id: raiz(unidadeNegocio), nome: unidadeNegocio.nome, codigo: unidadeNegocio.codigo } : null,
      doExercicio: c.exercicio === ano,
    });
  }
  return r;
}

/** As unidades de todos os exercícios, uma por identidade (\`id\` = a identidade), com o nome do exercício da vez. */
export async function unidadesPelaIdentidade(db: Pick<Prisma.TransactionClient, "unidadeNegocio">): Promise<Map<string, UnidadePelaIdentidade>> {
  const ano = await exercicioAtual();
  const linhas = await db.unidadeNegocio.findMany({ where: TODOS_OS_EXERCICIOS, select: { id: true, identidade: true, exercicio: true, nome: true, codigo: true, ordem: true, ativo: true } });
  return new Map([...porIdentidade(linhas, ano)].map(([k, u]) => [k, { id: k, nome: u.nome, codigo: u.codigo, ordem: u.ordem, ativo: u.ativo, doExercicio: u.exercicio === ano }]));
}

/** Os centros dos Cadastros Gerais do exercício em análise (as listas para escolher), pela identidade. */
export async function centrosDoExercicio(db: Db): Promise<CentroPelaIdentidade[]> {
  return [...(await centrosPelaIdentidade(db)).values()].filter((c) => c.doExercicio);
}

/** As unidades dos Cadastros Gerais do exercício em análise (as listas para escolher), pela identidade. */
export async function unidadesDoExercicio(db: Pick<Prisma.TransactionClient, "unidadeNegocio">): Promise<UnidadePelaIdentidade[]> {
  return [...(await unidadesPelaIdentidade(db)).values()].filter((u) => u.doExercicio);
}

/** A identidade de um centro ou de uma unidade (de qualquer exercício), para gravar no Lançamento Inicial e nas movimentações. */
export async function identidadeDoCentro(db: Db, id: string): Promise<string | null> {
  const c = await db.centroCusto.findUnique({ where: { id }, select: { id: true, identidade: true } });
  return c ? raiz(c) : null;
}
export async function identidadeDaUnidade(db: Db, id: string): Promise<string | null> {
  const u = await db.unidadeNegocio.findUnique({ where: { id }, select: { id: true, identidade: true } });
  return u ? raiz(u) : null;
}

/** A ordem dos centros nas listas (a do banco: o código RM, os sem código por último, e o nome). */
export const ordemDosCentros = (a: { codigoRM: string | null; nomeRM: string }, b: { codigoRM: string | null; nomeRM: string }) =>
  a.codigoRM === b.codigoRM ? a.nomeRM.localeCompare(b.nomeRM, "pt-BR") : a.codigoRM === null ? 1 : b.codigoRM === null ? -1 : a.codigoRM.localeCompare(b.codigoRM, "pt-BR") || a.nomeRM.localeCompare(b.nomeRM, "pt-BR");
