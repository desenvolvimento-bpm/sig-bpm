import type { NextFunction, Request, Response } from "express";

import { getPrismaClient } from "../config/prisma.js";
import { anoDoExercicio, comExercicio, exercicioDoAno as doAno } from "../lib/exercicio.js";

/**
 * O exercício dos Cadastros Gerais de cada requisição (14/12/2026, os Exercícios; lib/exercicio.ts), nesta ordem:
 * 1. a competência no endereço (um trecho aaaa-mm: /competencias/aaaa-mm/…, o Quadro de Lotação, a apuração da Gestão de
 *    Colaboradores): os cadastros do ano do mês (o Quadro de Lotação de um ano ainda sem exercício, os do mais próximo antes);
 * 2. o exercício do cenário no endereço (/cenarios/:id/…): o Exercício Escolhido do cenário (decisão do Adão);
 * 3. o cabeçalho X-Exercicio, que as telas mandam dentro de um exercício dos Cadastros Gerais (/cadastros/aaaa/…) e de uma competência;
 * 4. o ano do documento no endereço: o Relatório Executivo e o Painel (o ano deles; o Painel com um cenário de referência, o exercício
 *    dele) e o Comparativo de Resultados (o da referência: o ano do realizado ou o exercício do cenário);
 * 5. o ano da consulta (?ano=, ?anoMes=, ?competencia=): os Resultados Empresariais, o Realizado por Obra, as APIs…
 * Os anos dos passos 1, 4 e 5 sem exercício usam o mais próximo antes deles (sem nenhum antes, o primeiro). Sem nada, o exercício padrão.
 */

const ID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";
const DO_CENARIO = new RegExp(`^/cenarios/${ID}(/|$)`, "i");
const DO_RELATORIO = new RegExp(`^/relatorios-executivos/${ID}(/|$)`, "i");
const DO_PAINEL = new RegExp(`^/paineis-de-bordo/${ID}(/|$)`, "i");
const DO_COMPARATIVO = new RegExp(`^/comparativos-resultados/${ID}(/|$)`, "i");
/** Um trecho do endereço com a competência (aaaa-mm). */
const DA_COMPETENCIA = /\/(\d{4})-(0[1-9]|1[0-2])(\/|$)/;

/** Os anos de cada documento, guardados por um minuto (a troca do exercício de um cenário o esquece na hora). */
const guardados = new Map<string, { ano: number | null; em: number }>();
const VALIDADE_MS = 60_000;

export function esquecerExercicioDoCenario(id?: string) {
  if (id) guardados.delete(`cenario:${id}`);
  else guardados.clear();
}

async function guardado(chave: string, ler: () => Promise<number | null>): Promise<number | null> {
  const g = guardados.get(chave);
  if (g && Date.now() - g.em < VALIDADE_MS) return g.ano;
  const ano = await ler();
  guardados.set(chave, { ano, em: Date.now() });
  return ano;
}

const db = () => getPrismaClient();
const doCenario = (id: string) => guardado(`cenario:${id}`, async () => (await db().cenario.findUnique({ where: { id }, select: { exercicio: true } }))?.exercicio ?? null);

/** O exercício de um ano que pode não ter o seu: o próprio, ou o mais próximo antes dele. */
async function exercicioDoAno(ano: number | null): Promise<number | null> {
  return ano === null ? null : doAno(ano);
}

/** O exercício do documento do endereço (passo 4), ou nulo. */
async function doDocumento(path: string): Promise<number | null> {
  const r = DO_RELATORIO.exec(path);
  if (r) return exercicioDoAno(await guardado(`relatorio:${r[1]}`, async () => (await db().relatorioExecutivo.findUnique({ where: { id: r[1] }, select: { ano: true } }))?.ano ?? null));
  const p = DO_PAINEL.exec(path);
  if (p) {
    const painel = await db().painelDeBordo.findUnique({ where: { id: p[1] }, select: { ano: true, cenarioReferenciaId: true } });
    if (!painel) return null;
    return (painel.cenarioReferenciaId ? await doCenario(painel.cenarioReferenciaId) : null) ?? exercicioDoAno(painel.ano);
  }
  const c = DO_COMPARATIVO.exec(path);
  if (c) {
    const comp = await db().comparativoResultados.findUnique({ where: { id: c[1] }, select: { referencia: true } });
    const ref = (comp?.referencia ?? null) as { tipo?: string; ano?: number; cenarioId?: string } | null;
    if (ref?.tipo === "CENARIO" && ref.cenarioId) return doCenario(ref.cenarioId);
    return exercicioDoAno(anoDoExercicio(ref?.ano));
  }
  return null;
}

/** O ano da consulta (passo 5): ?ano=, ?anoMes= ou ?competencia= (aaaa-mm). */
function anoDaConsulta(request: Request): number | null {
  const q = request.query as Record<string, unknown>;
  const ano = anoDoExercicio(Array.isArray(q.ano) ? q.ano[0] : q.ano);
  if (ano !== null) return ano;
  for (const k of ["anoMes", "competencia"]) {
    const v = Array.isArray(q[k]) ? q[k][0] : q[k];
    const m = typeof v === "string" ? /^(\d{4})-\d{2}$/.exec(v.trim()) : null;
    if (m) return Number(m[1]);
  }
  return null;
}

export function exercicioDaRequisicao(request: Request, _response: Response, next: NextFunction) {
  const continuar = (ano: number | null) => (ano === null ? next() : comExercicio(ano, () => next()));
  const resolver = async (): Promise<number | null> => {
    const mes = DA_COMPETENCIA.exec(request.path);
    if (mes) return exercicioDoAno(Number(mes[1]));
    const cenario = DO_CENARIO.exec(request.path);
    if (cenario) {
      const ano = await doCenario(cenario[1]);
      if (ano !== null) return ano;
    }
    const doCabecalho = anoDoExercicio(request.header("x-exercicio"));
    if (doCabecalho !== null) return doCabecalho;
    return (await doDocumento(request.path)) ?? (await exercicioDoAno(anoDaConsulta(request)));
  };
  resolver().then(continuar, (erro) => next(erro));
}
