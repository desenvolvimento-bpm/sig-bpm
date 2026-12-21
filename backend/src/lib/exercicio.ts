import { AsyncLocalStorage } from "node:async_hooks";

/**
 * O exercício dos Cadastros Gerais (14/12/2026, pedido do Adão: os Exercícios). Cada exercício tem a sua cópia de todos os Cadastros
 * Gerais (a coluna `exercicio` dos 14 modelos abaixo). Quem lê um cadastro lê o do exercício da vez, que vem, nesta ordem:
 *
 * 1. de `comExercicio(ano, …)`, para o código que sabe o ano (a competência de uma apuração, o exercício de um cenário);
 * 2. da requisição (o middleware `exercicioDaRequisicao`): o ano da competência no endereço (/competencias/aaaa-mm/…), o exercício
 *    do cenário no endereço (/cenarios/:id/…) ou o cabeçalho X-Exercicio, que as telas mandam dentro de um exercício
 *    (/cadastros/aaaa/…) e de uma competência;
 * 3. do exercício padrão: o do ano de hoje, se existe; senão, o último antes dele; senão, o primeiro.
 *
 * O filtro é aplicado no acesso ao banco (a extensão do Prisma em config/prisma.ts), para que cada consulta aos cadastros não precise
 * dizer o ano. Ficam de fora as consultas pelo id (a linha de qualquer exercício, como a de um lançamento) e as que já dizem o
 * exercício ou a identidade.
 */

/** Os modelos dos Cadastros Gerais com a coluna `exercicio` (os nomes do Prisma). */
export const MODELOS_DO_EXERCICIO = new Set([
  "UnidadeNegocio",
  "CentroCusto",
  "ContaResultado",
  "LinhaDRE",
  "Departamento",
  "Linha",
  "Rateio",
  "RegraRateio",
  "RedistribuicaoGasto",
  "ReclassificacaoConta",
  "ReclassificacaoFornecedor",
  "ReclassificacaoItem",
  "ReclassificacaoContestacao",
  "IndicadorEstrutura",
  "CorrespondenciaTarefa",
  // Os Produtos do Plannix (17/12/2026): a linha de cada produto em cada Lista Operacional da origem Plannix.
  "ProdutoPlannix",
]);

const contexto = new AsyncLocalStorage<{ ano: number }>();

/** Roda `fn` com os cadastros do exercício `ano` (as consultas de dentro dela, inclusive as assíncronas, leem desse exercício). */
export function comExercicio<T>(ano: number, fn: () => T): T {
  return contexto.run({ ano }, fn);
}

/** O exercício dito pelo código ou pela requisição; nulo sem nenhum (vale o padrão). */
export function exercicioDoContexto(): number | null {
  return contexto.getStore()?.ano ?? null;
}

/** Um ano válido de exercício (quatro algarismos), ou nulo. */
export function anoDoExercicio(valor: unknown): number | null {
  const n = typeof valor === "number" ? valor : typeof valor === "string" && /^\d{4}$/.test(valor.trim()) ? Number(valor.trim()) : NaN;
  return Number.isInteger(n) && n >= 2000 && n <= 2999 ? n : null;
}

type LeitorDosExercicios = () => Promise<number[]>;
let leitor: LeitorDosExercicios | null = null;
let guardado: { anos: number[]; em: number } | null = null;
/** Quanto tempo a lista dos exercícios fica guardada (a criação e a exclusão a refazem na hora). */
const VALIDADE_MS = 60_000;

/** Quem lê os anos dos exercícios do banco (config/prisma.ts, sem o filtro). */
export function definirLeitorDosExercicios(f: LeitorDosExercicios) {
  leitor = f;
  guardado = null;
}

/** Esquece a lista guardada (depois de criar ou excluir um exercício). */
export function esquecerExercicios() {
  guardado = null;
}

/** Os anos dos exercícios, em ordem. */
export async function anosDosExercicios(): Promise<number[]> {
  if (guardado && Date.now() - guardado.em < VALIDADE_MS) return guardado.anos;
  if (!leitor) return [];
  const anos = (await leitor()).sort((a, b) => a - b);
  guardado = { anos, em: Date.now() };
  return anos;
}

/** O exercício padrão entre `anos` (em ordem) no ano `hoje`: o de hoje; senão, o último antes; senão, o primeiro. */
export function padraoEntre(anos: number[], hoje: number): number | null {
  if (!anos.length) return null;
  const antes = anos.filter((a) => a <= hoje);
  return antes.length ? antes[antes.length - 1] : anos[0];
}

/** O exercício de um ano que pode não ter o seu: o próprio, ou o mais próximo antes dele (sem nenhum antes, o primeiro). */
export async function exercicioDoAno(ano: number): Promise<number | null> {
  return padraoEntre(await anosDosExercicios(), ano);
}

/** Roda `fn` no exercício do ano `ano` (exercicioDoAno); sem nenhum exercício, no contexto de quem chama. */
export async function noExercicioDoAno<T>(ano: number, fn: () => Promise<T>): Promise<T> {
  const e = await exercicioDoAno(ano);
  return e === null ? fn() : comExercicio(e, fn);
}

/** O ano de hoje no fuso de Brasília. */
export const anoDeHoje = () => Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(new Date()));

/** O exercício padrão (sem nenhum no contexto). */
export async function exercicioPadrao(): Promise<number | null> {
  return padraoEntre(await anosDosExercicios(), anoDeHoje());
}

/** O exercício da vez: o do contexto ou o padrão. Sem nenhum exercício cadastrado, um erro. */
export async function exercicioAtual(): Promise<number> {
  const ano = exercicioDoContexto() ?? (await exercicioPadrao());
  if (ano === null) throw new Error("Nenhum exercício cadastrado nos Cadastros Gerais.");
  return ano;
}

/**
 * Os modelos com o mesmo id em todos os exercícios (a chave é o id e o exercício): os indicadores (a aba Analítico), citados pelo id nos
 * valores, nas fórmulas, nos cards e no código. Neles, a consulta pelo id também fica no exercício da vez.
 */
export const MODELOS_COM_O_MESMO_ID = new Set(["IndicadorEstrutura"]);

/**
 * O filtro do exercício numa consulta (`where`): o `where` com o exercício, ou o mesmo `where` quando ele já diz o id (a linha de
 * qualquer exercício; menos nos modelos com o mesmo id em todos), o exercício ou a identidade.
 */
export function comOExercicio(where: Record<string, unknown> | undefined, ano: number, mesmoId = false): Record<string, unknown> {
  if (where && ("exercicio" in where || "identidade" in where || "id_exercicio" in where || (!mesmoId && "id" in where))) return where;
  return { ...(where ?? {}), exercicio: ano };
}

/** As operações de leitura e de alteração em massa que recebem o filtro. */
export const OPERACOES_FILTRADAS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "count",
  "aggregate",
  "groupBy",
  "updateMany",
  "updateManyAndReturn",
  "deleteMany",
]);

const mesAno = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

/**
 * Por que a vigência por mês (início e fim no dia 1º) não cabe no exercício `ano` (nula se cabe): as Redistribuições de Gastos e as
 * Reclassificações por Item e por Contestação (decisão do Adão, 14/12/2026) têm os meses De e Até dentro do exercício; o Até em branco
 * vale até dezembro, e só ela passa ao exercício seguinte no Novo Exercício.
 */
export function vigenciaForaDoExercicio(inicio: Date, fim: Date | null, ano: number): string | null {
  if (inicio.getUTCFullYear() !== ano) return `A vigência começa em ${mesAno(inicio)}, fora do exercício ${ano}: escolha um mês de ${ano}.`;
  if (fim && fim.getUTCFullYear() !== ano)
    return `A vigência termina em ${mesAno(fim)}, fora do exercício ${ano}: escolha um mês de ${ano}, ou deixe o fim em branco (até dezembro; o Novo Exercício a leva ao ano seguinte).`;
  return null;
}

/** A chave de um indicador no exercício da vez (os modelos com o mesmo id em todos os exercícios: MODELOS_COM_O_MESMO_ID). */
export async function idNoExercicio(id: string) {
  return { id_exercicio: { id, exercicio: await exercicioAtual() } };
}

/** O filtro que pega todos os exercícios (uma consulta que diz o exercício não recebe o da vez). */
export const TODOS_OS_EXERCICIOS = { exercicio: { gte: 0 } } as const;
