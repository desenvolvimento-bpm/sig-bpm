import { AsyncLocalStorage } from "node:async_hooks";

import { getPrismaClient } from "../config/prisma.js";

/**
 * O mês do Acompanhamento dos Gastos (21/12/2026, pedido do Adão: "uma cópia funcional de Resultados Empresariais / Resultados /
 * Centros de Custo", com os gastos do mês buscados no RM toda manhã, numa base própria, fora do Fechamento Mensal).
 *
 * Os movimentos do mês ficam em acompanhamento_gastos_movimentos e acompanhamento_gastos_partes, com os mesmos campos do lançamento
 * contábil e das partes dele, e o `competenciaId` deles é a chave do mês ("acompanhamento-dos-gastos:aaaa-mm"). Os cálculos dos
 * Resultados (os centros de custo, os movimentos sem centro e os departamentos) rodam sem mudança:
 *
 * - dentro de `noAcompanhamentoDosGastos(ano, mes, …)`, a competência do mês é a do acompanhamento (competenciaDoAcompanhamento): a
 *   chave do mês, aberta e sem apuração;
 * - as leituras dos lançamentos e das partes pela competência escolhem a tabela pela chave (lancamentosDe e partesDe).
 *
 * Fora do contexto, nada muda: uma competência de verdade nunca tem essa chave.
 */

export const PREFIXO_DO_ACOMPANHAMENTO = "acompanhamento-dos-gastos:";

/** A chave do mês: "acompanhamento-dos-gastos:2026-12". */
export const chaveDoMesDoAcompanhamento = (ano: number, mes: number) => `${PREFIXO_DO_ACOMPANHAMENTO}${ano}-${String(mes).padStart(2, "0")}`;

/** O id é a chave de um mês do Acompanhamento dos Gastos (não de uma competência). */
export const ehDoAcompanhamento = (competenciaId: string | null | undefined) => !!competenciaId?.startsWith(PREFIXO_DO_ACOMPANHAMENTO);

const contexto = new AsyncLocalStorage<{ ano: number; mes: number }>();

/** Roda `fn` no mês do Acompanhamento dos Gastos: as leituras da competência desse mês vão às tabelas do acompanhamento. */
export function noAcompanhamentoDosGastos<T>(ano: number, mes: number, fn: () => Promise<T>): Promise<T> {
  return contexto.run({ ano, mes }, fn);
}

/** O mês do acompanhamento da vez, ou nulo fora dele. */
export const mesDoAcompanhamento = () => contexto.getStore() ?? null;

/** A competência do mês dentro do acompanhamento: a chave do mês, aberta e sem apuração; nula fora dele ou em outro mês. */
export function competenciaDoAcompanhamento(ano: number, mes: number) {
  const c = contexto.getStore();
  return c && c.ano === ano && c.mes === mes ? { id: chaveDoMesDoAcompanhamento(ano, mes), status: "ABERTA" as const, apuradaEm: null } : null;
}

/**
 * Os lançamentos de uma competência: os do balancete importado ou, com a chave de um mês do acompanhamento, os movimentos dele (os
 * mesmos campos). Só para as leituras de campos simples (sem as ligações com os cadastros, que a tabela do acompanhamento não tem).
 */
export function lancamentosDe(competenciaId: string) {
  const prisma = getPrismaClient();
  return (ehDoAcompanhamento(competenciaId) ? prisma.acompanhamentoGastoMovimento : prisma.lancamentoContabil) as unknown as typeof prisma.lancamentoContabil;
}

/** As partes (a redistribuição e a Reclassificação por Item) de uma competência ou de um mês do acompanhamento (lancamentosDe). */
export function partesDe(competenciaId: string) {
  const prisma = getPrismaClient();
  return (ehDoAcompanhamento(competenciaId) ? prisma.acompanhamentoGastoParte : prisma.lancamentoRedistribuido) as unknown as typeof prisma.lancamentoRedistribuido;
}

/**
 * A contestação de itens acatada no acompanhamento (21/12/2026, pedido do Adão: contestar os itens dos movimentos): o movimento vale pelas
 * partes, como o reclassificado por item — a dos itens de cada contestação, no centro e na conta novos dela, e a do resto, no centro e na
 * conta do movimento. A marca vai no `reclassificacaoItemId` do movimento (as somas dos Resultados leem pelas partes: SEM_PARTES) e das
 * partes (a das partes dos itens leva o id da contestação). As tabelas do acompanhamento não têm ligação com os cadastros.
 */
export const ITENS_CONTESTADOS = "itens-contestados";
export const marcaDosItensDa = (contestacaoId: string) => `${ITENS_CONTESTADOS}:${contestacaoId}`;
/** A marca é a dos itens contestados (e não uma Reclassificação por Item). */
export const ehDosItensContestados = (reclassificacaoItemId: string | null | undefined) => !!reclassificacaoItemId?.startsWith(ITENS_CONTESTADOS);
/** A contestação da parte dos itens (nula na do resto). */
export const contestacaoDaParte = (reclassificacaoItemId: string | null | undefined) =>
  reclassificacaoItemId?.startsWith(`${ITENS_CONTESTADOS}:`) ? reclassificacaoItemId.slice(ITENS_CONTESTADOS.length + 1) : null;
