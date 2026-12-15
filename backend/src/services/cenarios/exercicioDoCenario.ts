import type { Prisma } from "../../generated/prisma/client.js";
import { traducaoPara } from "../../lib/traducaoDeExercicio.js";

/**
 * A troca do exercício dos Cadastros Gerais de um cenário (14/12/2026, pedido do Adão: o Exercício Escolhido, "só troca quando alguém
 * muda esse campo"; Configurações › Cenário). Tudo o que o cenário aponta nos Cadastros Gerais passa ao mesmo cadastro do exercício novo
 * (lib/traducaoDeExercicio.ts: pela identidade e, sem ela, pela chave de negócio):
 * - os valores da DRE, os dos centros e as justificativas, pela linha da DRE (pelo código); o valor de uma conta que não existe no
 *   exercício novo sai (a prévia lista as contas e o total);
 * - as cópias das Configurações (Unidades, Departamentos, Centros de Custo, Regras de Rateio, Redistribuições de Gastos) passam a ter a
 *   origem no exercício novo; a que não tem par nele fica "só no cenário" (sem origem), com o que foi editado nela;
 * - as unidades das cópias, das regras e do Quadro de Lotação; sem a unidade no exercício novo, a troca é recusada;
 * - as linhas dos percentuais das regras; a linha sem par sai da regra.
 * Os valores não se recalculam: a DRE fica pendente de recálculo (Resultados / Recalcular).
 */

type Tx = Prisma.TransactionClient;

export type PreviaDaTroca = {
  de: number;
  para: number;
  /** As contas da DRE (códigos) com valores no cenário que não existem no exercício novo: os valores delas saem. */
  contasQueSaem: string[];
  valoresQueSaem: number;
  /** As unidades (do cenário) sem par no exercício novo: a troca não pode. */
  unidadesSemPar: string[];
  centrosSoNoCenario: number;
  departamentosSoNoCenario: number;
  regrasSoNoCenario: number;
  redistribuicoesSoNoCenario: number;
  linhasQueSaemDasRegras: number;
};

async function plano(tx: Tx, cenarioId: string, de: number, para: number) {
  const t = await traducaoPara(para, tx);
  const [resultados, centros, justificativas, unidades, centrosCusto, departamentos, regrasDaChave, linhasDasRegras, rateios, itens, redistribuicoes, contasDasRedis, destinos, lotacao] =
    await Promise.all([
      tx.cenarioResultado.findMany({ where: { cenarioId } }),
      tx.cenarioCentro.findMany({ where: { cenarioId } }),
      tx.cenarioJustificativa.findMany({ where: { cenarioId } }),
      tx.cenarioUnidade.findMany({ where: { cenarioId }, select: { id: true, nome: true, unidadeNegocioId: true } }),
      tx.cenarioCentroCusto.findMany({ where: { cenarioId }, select: { id: true, origemId: true, unidadeNegocioId: true } }),
      tx.cenarioDepartamento.findMany({ where: { cenarioId }, select: { id: true, origemId: true, unidadeNegocioId: true, nome: true } }),
      tx.cenarioRegraRateio.findMany({ where: { cenarioId }, select: { id: true, origemId: true, unidadeDestinoId: true } }),
      tx.cenarioRegraRateioLinha.findMany({ where: { regra: { cenarioId } }, select: { id: true, linhaId: true } }),
      tx.cenarioRateio.findMany({ where: { cenarioId }, select: { id: true, origemId: true } }),
      tx.cenarioRateioItem.findMany({ where: { cenarioRateio: { cenarioId } }, select: { id: true, unidadeNegocioId: true, linhaId: true } }),
      tx.cenarioRedistribuicao.findMany({ where: { cenarioId }, select: { id: true, origemId: true } }),
      tx.cenarioRedistribuicaoConta.findMany({ where: { redistribuicao: { cenarioId } }, select: { redistribuicaoId: true, linhaDREId: true, ordem: true } }),
      tx.cenarioRedistribuicaoDestino.findMany({ where: { redistribuicao: { cenarioId } }, select: { id: true, linhaDREId: true } }),
      tx.cenarioLotacao.findMany({ where: { cenarioId }, select: { id: true, unidadeNegocioId: true } }),
    ]);
  // As contas que saem: as dos valores (da DRE e dos centros) sem a linha no exercício novo.
  const contasQueSaem = new Set<string>();
  let valoresQueSaem = 0;
  for (const r of [...resultados, ...centros])
    if (!t.linhaDRE(r.linhaDREId) && !r.valor.isZero()) {
      contasQueSaem.add(t.codigoDaLinhaDRE.get(r.linhaDREId) ?? r.linhaDREId);
      valoresQueSaem++;
    }
  // As unidades obrigatórias (dos departamentos, das regras, dos itens e do Quadro de Lotação) sem par.
  const nomeDaUnidade = new Map(unidades.flatMap((u) => (u.unidadeNegocioId ? [[u.unidadeNegocioId, u.nome] as const] : [])));
  const semPar = new Set<string>();
  for (const id of [...departamentos.map((d) => d.unidadeNegocioId), ...regrasDaChave.map((r) => r.unidadeDestinoId), ...itens.map((i) => i.unidadeNegocioId), ...lotacao.map((l) => l.unidadeNegocioId)])
    if (!t.unidade(id)) semPar.add(nomeDaUnidade.get(id) ?? id);
  const previa: PreviaDaTroca = {
    de,
    para,
    contasQueSaem: [...contasQueSaem].sort(),
    valoresQueSaem,
    unidadesSemPar: [...semPar].sort(),
    centrosSoNoCenario: centrosCusto.filter((c) => c.origemId && !t.centro(c.origemId)).length,
    departamentosSoNoCenario: departamentos.filter((d) => d.origemId && !t.departamento(d.origemId)).length,
    regrasSoNoCenario: rateios.filter((r) => r.origemId && !t.rateio(r.origemId)).length,
    redistribuicoesSoNoCenario: redistribuicoes.filter((r) => r.origemId && !t.redistribuicao(r.origemId)).length,
    linhasQueSaemDasRegras: linhasDasRegras.filter((l) => !t.linha(l.linhaId)).length + itens.filter((i) => i.linhaId && !t.linha(i.linhaId)).length,
  };
  return { t, previa, resultados, centros, justificativas, unidades, centrosCusto, departamentos, regrasDaChave, linhasDasRegras, rateios, itens, redistribuicoes, contasDasRedis, destinos, lotacao };
}

/** A prévia da troca (o que muda e o que sai), sem gravar. */
export async function previaDaTroca(tx: Tx, cenarioId: string, de: number, para: number): Promise<PreviaDaTroca> {
  return (await plano(tx, cenarioId, de, para)).previa;
}

/** Grava os valores de novo, sem os repetidos pela chave (os que caem na mesma linha ficam com o primeiro). */
async function regravar<T extends Record<string, unknown>>(itens: T[], chave: (x: T) => string, apagar: () => Promise<unknown>, criar: (lote: T[]) => Promise<unknown>) {
  const unicos = new Map<string, T>();
  for (const x of itens) if (!unicos.has(chave(x))) unicos.set(chave(x), x);
  await apagar();
  const lista = [...unicos.values()];
  for (let i = 0; i < lista.length; i += 500) await criar(lista.slice(i, i + 500));
}

/** Troca o exercício do cenário (na transação `tx`); recusa com as unidades sem par. Devolve a prévia do que foi feito. */
export async function trocarExercicioDoCenario(tx: Tx, cenarioId: string, de: number, para: number): Promise<PreviaDaTroca> {
  const p = await plano(tx, cenarioId, de, para);
  const { t } = p;
  if (p.previa.unidadesSemPar.length) throw new Error(`UNIDADES:${p.previa.unidadesSemPar.join(", ")}`);
  // Os valores da DRE, dos centros e as justificativas, pela linha da DRE.
  await regravar(
    p.resultados.flatMap((r) => (t.linhaDRE(r.linhaDREId) ? [{ ...r, linhaDREId: t.linhaDRE(r.linhaDREId)! }] : [])),
    (r) => `${r.visao}|${r.linhaDREId}|${r.mes}`,
    () => tx.cenarioResultado.deleteMany({ where: { cenarioId } }),
    (lote) => tx.cenarioResultado.createMany({ data: lote }),
  );
  await regravar(
    p.centros.flatMap((r) => (t.linhaDRE(r.linhaDREId) ? [{ ...r, linhaDREId: t.linhaDRE(r.linhaDREId)! }] : [])),
    (r) => `${r.grupo}|${r.linhaDREId}|${r.mes}`,
    () => tx.cenarioCentro.deleteMany({ where: { cenarioId } }),
    (lote) => tx.cenarioCentro.createMany({ data: lote }),
  );
  await regravar(
    p.justificativas.flatMap((r) => (t.linhaDRE(r.linhaDREId) ? [{ ...r, linhaDREId: t.linhaDRE(r.linhaDREId)! }] : [])),
    (r) => `${r.visao}|${r.linhaDREId}`,
    () => tx.cenarioJustificativa.deleteMany({ where: { cenarioId } }),
    (lote) => tx.cenarioJustificativa.createMany({ data: lote }),
  );
  // As cópias das Configurações: a origem e a unidade no exercício novo (sem par, a origem sai: fica só no cenário).
  for (const u of p.unidades) if (u.unidadeNegocioId) await tx.cenarioUnidade.update({ where: { id: u.id }, data: { unidadeNegocioId: t.unidade(u.unidadeNegocioId) } });
  for (const c of p.centrosCusto)
    await tx.cenarioCentroCusto.update({ where: { id: c.id }, data: { origemId: t.centro(c.origemId), unidadeNegocioId: t.unidade(c.unidadeNegocioId) } });
  for (const d of p.departamentos) await tx.cenarioDepartamento.update({ where: { id: d.id }, data: { origemId: t.departamento(d.origemId), unidadeNegocioId: t.unidade(d.unidadeNegocioId)! } });
  for (const r of p.regrasDaChave) await tx.cenarioRegraRateio.update({ where: { id: r.id }, data: { origemId: t.regraRateio(r.origemId), unidadeDestinoId: t.unidade(r.unidadeDestinoId)! } });
  for (const l of p.linhasDasRegras) {
    const linhaId = t.linha(l.linhaId);
    if (linhaId) await tx.cenarioRegraRateioLinha.update({ where: { id: l.id }, data: { linhaId } });
    else await tx.cenarioRegraRateioLinha.delete({ where: { id: l.id } });
  }
  for (const r of p.rateios) await tx.cenarioRateio.update({ where: { id: r.id }, data: { origemId: t.rateio(r.origemId) } });
  for (const i of p.itens) {
    if (i.linhaId && !t.linha(i.linhaId)) await tx.cenarioRateioItem.delete({ where: { id: i.id } });
    else await tx.cenarioRateioItem.update({ where: { id: i.id }, data: { unidadeNegocioId: t.unidade(i.unidadeNegocioId)!, linhaId: i.linhaId ? t.linha(i.linhaId) : null } });
  }
  for (const r of p.redistribuicoes) await tx.cenarioRedistribuicao.update({ where: { id: r.id }, data: { origemId: t.redistribuicao(r.origemId) } });
  for (const c of p.contasDasRedis) {
    const novo = t.linhaDRE(c.linhaDREId);
    if (novo === c.linhaDREId) continue;
    await tx.cenarioRedistribuicaoConta.delete({ where: { redistribuicaoId_linhaDREId: { redistribuicaoId: c.redistribuicaoId, linhaDREId: c.linhaDREId } } });
    if (novo) await tx.cenarioRedistribuicaoConta.upsert({ where: { redistribuicaoId_linhaDREId: { redistribuicaoId: c.redistribuicaoId, linhaDREId: novo } }, create: { redistribuicaoId: c.redistribuicaoId, linhaDREId: novo, ordem: c.ordem }, update: {} });
  }
  for (const d of p.destinos) if (d.linhaDREId) await tx.cenarioRedistribuicaoDestino.update({ where: { id: d.id }, data: { linhaDREId: t.linhaDRE(d.linhaDREId) } });
  for (const l of p.lotacao) await tx.cenarioLotacao.update({ where: { id: l.id }, data: { unidadeNegocioId: t.unidade(l.unidadeNegocioId)! } });
  await tx.cenario.update({ where: { id: cenarioId }, data: { exercicio: para } });
  return p.previa;
}
