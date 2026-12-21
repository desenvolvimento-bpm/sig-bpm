import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { montarCatalogo } from "../src/services/relatorios/catalogoIndicadores.js";
import type { DadosDoMes } from "../src/services/relatorios/indicadores.js";
import { taxaDaObra } from "../src/services/realizadoObra/painelDaObra.js";

const MOD = "CPP.MOD.MAO_DE_OBRA_DIRETA";
const VOL = "P.PRODUCAO_DO_PRE_FABRICADO_M";

/** Um mês com os itens da DRE da Matriz (unidade 1). */
const mes = (itens: Record<string, number>): DadosDoMes => ({
  dre: (u, c) => (u === 1 ? (itens[c] ?? 0) : 0),
  volume: () => NaN,
  importado: () => null,
});

const linha = (nome: string, formula: string, modo: string, peso: string | null) => ({ grupo: "PRECIFICACAO", numero: "", nome, sentido: "↓", unidade: "R$/dia", descricao: null, formula, modo, peso });

describe("Painel de Bordo do Realizado por Obra: as taxas por período (18/12/2026)", () => {
  const [porDia, porM3] = montarCatalogo([
    linha("MOD por Dia", `[DRE|1|${MOD}] / 20`, "MEDIA_PONDERADA", "1"),
    linha("MOD por m³", `[DRE|1|${MOD}] / [DRE|1|${VOL}]`, "MEDIA_PONDERADA", `[DRE|1|${VOL}]`),
  ]);
  // A empresa: 400 mil e 600 mil de MOD; a obra, 10% e 50% deles (a mesma participação no volume).
  const empresa = [mes({ [MOD]: 400_000, [VOL]: 1_000 }), mes({ [MOD]: 600_000, [VOL]: 1_500 })];
  const obra = [mes({ [MOD]: 40_000, [VOL]: 100 }), mes({ [MOD]: 300_000, [VOL]: 750 })];

  it("o custo por dia na obra: a taxa da empresa em cada mês, o acumulado pesado pela participação e o vendido pelos mesmos dias", () => {
    const partes = obra.map((d) => porDia.calculo(d));
    // O vendido: 320 mil de MOD ÷ 20.
    const t = taxaDaObra(porDia, partes, empresa, 320_000 / 20)!;
    assert.deepEqual(t.meses, [20_000, 30_000]);
    // O custo da obra (340 mil) ÷ os dias dela ((0,1 + 0,5) × 20 = 12): 28.333,33.
    assert.ok(Math.abs(t.total! - 340_000 / 12) < 1e-6);
    // O vendido pelos mesmos 12 dias: 26.666,67 (o realizado 6,25% acima, como os 340 mil sobre os 320 mil).
    assert.ok(Math.abs(t.totalOrcado! - 320_000 / 12) < 1e-6);
  });

  it("o mês sem o item na obra fica sem valor e fora do acumulado", () => {
    const partes = [mes({ [MOD]: 0 }), obra[1]].map((d) => porDia.calculo(d));
    const t = taxaDaObra(porDia, partes, empresa, null)!;
    assert.deepEqual(t.meses, [null, 30_000]);
    assert.equal(t.total, 30_000);
    assert.equal(t.totalOrcado, null);
  });

  it("o custo por m³ não é taxa por período: fica o da obra", () => {
    const partes = obra.map((d) => porM3.calculo(d));
    assert.equal(taxaDaObra(porM3, partes, empresa, null), null);
  });

  it("sem um mês da empresa com valor, nada muda", () => {
    const partes = obra.map((d) => porDia.calculo(d));
    assert.equal(taxaDaObra(porDia, partes, [null, null], null), null);
  });
});
