import { getPrismaClient } from "../config/prisma.js";

/**
 * O mesmo cadastro em outro exercício (14/12/2026, os Exercícios): cada cópia guarda a `identidade` (o id do primeiro, de que ela é
 * cópia; nula no próprio primeiro). As leituras que juntam dados de exercícios diferentes — o realizado de um ano na referência de um
 * cenário de outro exercício, o Quadro de Lotação de um ano com o Lançamento Inicial de outro — acham o mesmo cadastro por aqui, e
 * não pelo id.
 */

export type ModeloComIdentidade = "unidadeNegocio" | "centroCusto" | "contaResultado" | "linhaDRE" | "departamento" | "linha" | "rateio";

type Delegado = {
  findMany(args: { where: Record<string, unknown>; select: { id: true; identidade: true; exercicio?: true } }): Promise<Array<{ id: string; identidade: string | null; exercicio?: number }>>;
};
const delegado = (modelo: ModeloComIdentidade) => (getPrismaClient() as unknown as Record<ModeloComIdentidade, Delegado>)[modelo];

/** A identidade de cada id (de qualquer exercício): o id do primeiro da cadeia de cópias. */
export async function identidadesDe(modelo: ModeloComIdentidade, ids: Iterable<string>): Promise<Map<string, string>> {
  const lista = [...new Set(ids)];
  if (!lista.length) return new Map();
  // Pelo id, a consulta não recebe o filtro do exercício da vez: vêm os de qualquer exercício.
  const rs = await delegado(modelo).findMany({ where: { id: { in: lista } }, select: { id: true, identidade: true } });
  return new Map(rs.map((r) => [r.id, r.identidade ?? r.id]));
}

/** O id, no exercício `ano`, do mesmo cadastro de cada id (de qualquer exercício); o que não tem cópia nele fica de fora. */
export async function noExercicio(modelo: ModeloComIdentidade, ids: Iterable<string>, ano: number): Promise<Map<string, string>> {
  const identidade = await identidadesDe(modelo, ids);
  const raizes = [...new Set(identidade.values())];
  if (!raizes.length) return new Map();
  const alvos = await delegado(modelo).findMany({ where: { exercicio: ano, OR: [{ id: { in: raizes } }, { identidade: { in: raizes } }] }, select: { id: true, identidade: true } });
  const daRaiz = new Map(alvos.map((a) => [a.identidade ?? a.id, a.id]));
  const r = new Map<string, string>();
  for (const [id, raiz] of identidade) {
    const alvo = daRaiz.get(raiz);
    if (alvo) r.set(id, alvo);
  }
  return r;
}

/**
 * As linhas da DRE do exercício `ano` com o código de cada id (de qualquer exercício): as Estruturas da DRE de exercícios diferentes se
 * casam pelo código (a regra de sempre das telas). O id sem a linha de mesmo código no exercício fica de fora.
 */
export async function linhasDREPeloCodigo(ids: Iterable<string>, ano: number): Promise<Map<string, string>> {
  const lista = [...new Set(ids)];
  if (!lista.length) return new Map();
  const prisma = getPrismaClient();
  const origem = await prisma.linhaDRE.findMany({ where: { id: { in: lista } }, select: { id: true, codigo: true, exercicio: true } });
  if (origem.every((l) => l.exercicio === ano)) return new Map(origem.map((l) => [l.id, l.id]));
  const alvo = new Map(
    (await prisma.linhaDRE.findMany({ where: { exercicio: ano, codigo: { in: [...new Set(origem.map((l) => l.codigo))] } }, select: { id: true, codigo: true } })).map((l) => [l.codigo, l.id]),
  );
  return new Map(origem.flatMap((l) => (alvo.has(l.codigo) ? [[l.id, alvo.get(l.codigo)!] as const] : [])));
}
