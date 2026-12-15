import type { Prisma } from "../generated/prisma/client.js";
import { getPrismaClient } from "../config/prisma.js";
import { TODOS_OS_EXERCICIOS } from "./exercicio.js";

/**
 * A tradução dos Cadastros Gerais de um exercício para outro (14/12/2026, os Exercícios): o mesmo cadastro no exercício `para`, achado
 * pela identidade (a cadeia de cópias) e, sem ela, pela chave de negócio — o código da unidade, o código da linha da DRE (a regra das
 * telas: as Estruturas da DRE se casam pelo código), o tipo e o código da linha, o código RM do centro, a unidade e o nome do
 * departamento, o escopo e o Rótulo da regra. A troca do exercício de um cenário e as cópias entre cenários de exercícios diferentes
 * passam por aqui. Nulo: o cadastro não existe no exercício `para`.
 */

type Db = Prisma.TransactionClient | ReturnType<typeof getPrismaClient>;
type Linha = { id: string; exercicio: number; identidade: string | null };

/** O mapa de um modelo: id (de qualquer exercício) → id em `para`, pela identidade e, sem ela, pela chave. */
function mapear<T extends Linha>(todos: T[], para: number, chave: (x: T) => string | null, primeiroAChave = false) {
  const raiz = (x: T) => x.identidade ?? x.id;
  const noAlvo = todos.filter((x) => x.exercicio === para);
  const daRaiz = new Map(noAlvo.map((x) => [raiz(x), x.id]));
  const daChave = new Map(noAlvo.flatMap((x) => (chave(x) !== null ? [[chave(x)!, x.id] as const] : [])));
  const r = new Map<string, string>();
  for (const x of todos) {
    const k = chave(x);
    const pelaRaiz = daRaiz.get(raiz(x));
    const pelaChave = k !== null ? daChave.get(k) : undefined;
    const alvo = primeiroAChave ? (pelaChave ?? pelaRaiz) : (pelaRaiz ?? pelaChave);
    if (alvo) r.set(x.id, alvo);
  }
  return (id: string | null | undefined): string | null => (id ? (r.get(id) ?? null) : null);
}

export type TraducaoDeExercicio = Awaited<ReturnType<typeof traducaoPara>>;

/** Os tradutores de cada cadastro para o exercício `para`. */
export async function traducaoPara(para: number, db: Db = getPrismaClient()) {
  const todos = TODOS_OS_EXERCICIOS;
  const sel = { id: true, exercicio: true, identidade: true } as const;
  const [unidades, linhasDRE, linhas, centros, departamentos, rateios, regras, redistribuicoes] = await Promise.all([
    db.unidadeNegocio.findMany({ where: todos, select: { ...sel, codigo: true } }),
    db.linhaDRE.findMany({ where: todos, select: { ...sel, codigo: true } }),
    db.linha.findMany({ where: todos, select: { ...sel, tipo: true, codigo: true } }),
    db.centroCusto.findMany({ where: todos, select: { ...sel, codigoRM: true } }),
    db.departamento.findMany({ where: todos, select: { ...sel, nome: true, unidadeNegocio: { select: { codigo: true } } } }),
    db.rateio.findMany({ where: todos, select: { ...sel, escopo: true, nome: true } }),
    db.regraRateio.findMany({ where: todos, select: { ...sel, destino: true, rateio: { select: { identidade: true, id: true } } } }),
    db.redistribuicaoGasto.findMany({ where: todos, select: sel }),
  ]);
  const minusc = (t: string) => t.trim().toLocaleLowerCase("pt-BR");
  return {
    para,
    unidade: mapear(unidades, para, (u) => String(u.codigo)),
    // As linhas da DRE primeiro pelo código, como as telas casam as estruturas.
    linhaDRE: mapear(linhasDRE, para, (l) => l.codigo, true),
    linha: mapear(linhas, para, (l) => `${l.tipo}|${l.codigo}`),
    centro: mapear(centros, para, (c) => c.codigoRM),
    departamento: mapear(departamentos, para, (d) => `${d.unidadeNegocio.codigo}|${minusc(d.nome)}`),
    rateio: mapear(rateios, para, (r) => `${r.escopo}|${minusc(r.nome)}`),
    regraRateio: mapear(regras, para, (r) => (r.rateio ? `${r.rateio.identidade ?? r.rateio.id}|${r.destino}` : null)),
    redistribuicao: mapear(redistribuicoes, para, () => null),
    /** O código de cada linha da DRE (de qualquer exercício), para os avisos. */
    codigoDaLinhaDRE: new Map(linhasDRE.map((l) => [l.id, l.codigo])),
  };
}
