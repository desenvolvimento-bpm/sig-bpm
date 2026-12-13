import type { Prisma } from "../../generated/prisma/client.js";

/**
 * O movimento do balancete que vale por inteiro (12/12/2026): nem redistribuído (Redistribuições de Gastos, 13/11/2026), nem
 * reclassificado por item (Reclassificações por Item, 12/12/2026). Os outros valem pelas partes (`lancamentos_redistribuidos`), no
 * lugar do movimento: as apurações, os extratos e as listas leem os movimentos com este filtro e somam as partes.
 */
export const SEM_PARTES = { redistribuicaoId: null, reclassificacaoItemId: null } as const;

/** O movimento vale pelas partes (redistribuído ou reclassificado por item). */
export const temPartes = (l: { redistribuicaoId?: string | null; reclassificacaoItemId?: string | null }) => !!(l.redistribuicaoId || l.reclassificacaoItemId);

/**
 * As partes de um movimento reclassificado por item (12/12/2026), para as consultas que leem o movimento pelo centro em que ele vale
 * (as obras, a aba Obras): o centro continua o dele, só a conta da DRE e o valor mudam de parte a parte.
 */
export const PARTES_POR_ITEM = {
  reclassificacaoItemId: true,
  partesRedistribuidas: { where: { reclassificacaoItemId: { not: null } }, select: { linhaDREId: true, valorMovimento: true } },
} as const satisfies Prisma.LancamentoContabilSelect;

/**
 * O movimento pelas contas da DRE (12/12/2026): o reclassificado por item vira uma cópia por parte, com a linha e o valor dela; os
 * demais ficam como estão. `linhaParte`: a linha da parte, para o extrato achar a parte certa.
 */
export function pelasPartesPorItem<M extends { linhaDREId: string | null; valorMovimento: Prisma.Decimal; reclassificacaoItemId: string | null; partesRedistribuidas: Array<{ linhaDREId: string; valorMovimento: Prisma.Decimal }> }>(
  ms: M[],
): Array<M & { linhaParte?: string }> {
  return ms.flatMap((m) =>
    m.reclassificacaoItemId && m.partesRedistribuidas.length ? m.partesRedistribuidas.map((p) => ({ ...m, linhaDREId: p.linhaDREId, valorMovimento: p.valorMovimento, linhaParte: p.linhaDREId })) : [m],
  );
}
