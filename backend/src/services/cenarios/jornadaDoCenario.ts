import { getPrismaClient } from "../../config/prisma.js";
import { DIAS_DA_JORNADA, diasDaJornada, diasUteisDoMes } from "./calendario.js";
import { UNIDADES_PREMISSAS, VENDAS_DA_UNIDADE, type UnidadePremissa } from "./premissasCenario.js";

/**
 * Os dias da Jornada de cada unidade das premissas (1, a Matriz; 2, a Filial; 3, Serviços) em cada mês do cenário (28/12/2026, pedido do
 * Adão: as metas diárias do Acompanhamento da Operação só nos dias da Jornada): os dias de qualquer venda da unidade (a Global e a
 * Mercantil), como a tela Premissas os mostra no calendário (diasDaJornada). Nos sintéticos, que não têm premissas, os dias úteis do
 * calendário.
 */
export async function jornadasDoCenario(c: { id: string; ano: number; tipo: string }): Promise<Record<UnidadePremissa, number[][]>> {
  const doCalendario = () => Array.from({ length: 12 }, (_, k) => diasUteisDoMes(c.ano, k + 1));
  if (c.tipo !== "ANALITICO") return { 1: doCalendario(), 2: doCalendario(), 3: doCalendario() };
  const gravadas = await getPrismaClient().cenarioPremissa.findMany({
    where: { cenarioId: c.id, unidade: { in: [...UNIDADES_PREMISSAS] }, chave: { in: ["DIAS_UTEIS", DIAS_DA_JORNADA] }, mes: { gte: 1, lte: 12 } },
    select: { unidade: true, venda: true, chave: true, mes: true, valor: true },
  });
  const valor = new Map(gravadas.map((p) => [`${p.unidade}|${p.venda}|${p.chave}|${p.mes}`, Number(p.valor)]));
  const r = {} as Record<UnidadePremissa, number[][]>;
  for (const u of UNIDADES_PREMISSAS)
    r[u] = Array.from({ length: 12 }, (_, k) => {
      const dias = new Set<number>();
      for (const v of VENDAS_DA_UNIDADE[u]) for (const d of diasDaJornada(c.ano, k + 1, valor.get(`${u}|${v}|DIAS_UTEIS|${k + 1}`), valor.get(`${u}|${v}|${DIAS_DA_JORNADA}|${k + 1}`))) dias.add(d);
      return [...dias].sort((a, b) => a - b);
    });
  return r;
}
