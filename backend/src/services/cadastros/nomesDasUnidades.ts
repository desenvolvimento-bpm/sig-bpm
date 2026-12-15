import { getPrismaClient } from "../../config/prisma.js";
import { anoDeHoje, exercicioDoContexto, padraoEntre } from "../../lib/exercicio.js";

/**
 * Os nomes das unidades (25/11/2026, pedido do Adão: o Nome das unidades muda a qualquer momento; as regras usam o código,
 * de 1 a 6; desde 27/11/2026, a 6, Extra-Operacional, e a 4, Despesas). As telas, os relatórios, as exportações e as APIs do Fechamento Mensal e dos Resultados mostram o nome do
 * cadastro, guardado aqui: carregado na partida do servidor e de novo a cada gravação do cadastro Unidades. Antes da carga
 * (e para um código fora do cadastro), os nomes de sempre. Os cenários têm a cópia deles (CenarioUnidade).
 */
export const NOMES_DE_SEMPRE: Readonly<Record<number, string>> = { 1: "Matriz", 2: "Filial", 3: "Serviços", 4: "Despesas", 5: "RN", 6: "Extra-Operacional", 7: "Leben" };

const DE_SEMPRE = () => new Map<number, string>(Object.entries(NOMES_DE_SEMPRE).map(([codigo, nome]) => [Number(codigo), nome]));
/** Os nomes de cada exercício dos Cadastros Gerais (14/12/2026, os Exercícios: cada um tem as suas unidades). */
let porExercicio = new Map<number, Map<number, string>>();
/** O exercício padrão na última leitura (o das telas fora de um exercício). */
let padrao: number | null = null;

/** Lê os nomes do cadastro, de todos os exercícios (na partida, depois de gravar uma unidade e de criar ou excluir um exercício). */
export async function carregarNomesDasUnidades(): Promise<void> {
  // Com o exercício na consulta, o filtro do exercício da vez não vale: vêm as unidades de todos.
  const unidades = await getPrismaClient().unidadeNegocio.findMany({ where: { exercicio: { gte: 0 } }, select: { exercicio: true, codigo: true, nome: true } });
  const novos = new Map<number, Map<number, string>>();
  for (const u of unidades) {
    if (!novos.has(u.exercicio)) novos.set(u.exercicio, DE_SEMPRE());
    novos.get(u.exercicio)!.set(u.codigo, u.nome);
  }
  porExercicio = novos;
  padrao = padraoEntre([...novos.keys()].sort((a, b) => a - b), anoDeHoje());
}

/** Os nomes do exercício da vez (o do contexto; senão, o padrão). */
const guardados = () => porExercicio.get(exercicioDoContexto() ?? padrao ?? 0) ?? DE_SEMPRE();

/** O nome da unidade no cadastro (o do exercício da vez). */
export function nomeDaUnidade(codigo: number): string {
  return guardados().get(codigo) ?? NOMES_DE_SEMPRE[codigo] ?? `Unidade ${codigo}`;
}

/** O nome da visão: 0 é o Consolidado; as outras, as unidades. */
export function nomeDaVisao(visao: number): string {
  return visao === 0 ? "Consolidado" : nomeDaUnidade(visao);
}

/** Os nomes de todas as unidades do cadastro, pelo código (a rota das telas). */
export function nomesDasUnidades(): Array<{ codigo: number; nome: string }> {
  return [...guardados()].map(([codigo, nome]) => ({ codigo, nome })).sort((a, b) => a.codigo - b.codigo);
}

/** As unidades dos baldes e dos destinos de rateio que são uma unidade. */
const UNIDADE_DO_BALDE: Readonly<Record<string, number>> = { MATRIZ: 1, FILIAL: 2, SERVICOS: 3 };

/** O nome de um balde ou destino de rateio que é uma unidade (MATRIZ, FILIAL, SERVICOS); dos outros, nada. */
export function nomeDoBalde(balde: string): string | undefined {
  const unidade = UNIDADE_DO_BALDE[balde];
  return unidade === undefined ? undefined : nomeDaUnidade(unidade);
}
