import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CONTA_DO_PATRIMONIO, participacoesDosGrupos, repartir, repartirDepreciacao, type InvestimentoDoGrupo } from "../src/services/cenarios/depreciacaoDosGrupos.js";

const MAQUINARIO = "CPP.D.DEPRECIACAO_DO_MAQUINARIO";
const doze = (v: number) => Array<number>(12).fill(v);
const soma = (l: number[] | undefined) => (l ?? []).reduce((s, v) => s + v, 0);
const perto = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);
// Um investimento de Despesas de 6.000 em 60 meses (100 por mês) a partir de maio, como o da base teste.
const deDespesas = (centroCusto: string | null): InvestimentoDoGrupo => ({ unidade: 4, conta: CONTA_DO_PATRIMONIO, inicio: 5, valorTotal: 6000, valorPosUso: 0, vidaUtil: 60, centroCusto });

describe("a Depreciação do Patrimônio nos grupos dos cenários (07/12/2026)", () => {
  it("é a conta de depreciação da unidade Despesas", () => {
    assert.equal(CONTA_DO_PATRIMONIO, "DA.D.DEPRECIACAO_DO_PATRIMONIO");
  });

  it("reparte pelo realizado de cada grupo (o realizado de 2026, 01 a 10: FINANCEIRO e TI)", () => {
    const grupos = new Map([
      ["fin", "FINANCEIRO"],
      ["ti", "TECNOLOGIA DA INFORMAÇÃO"],
    ]);
    const p = participacoesDosGrupos(
      [
        { centroCustoId: "fin", valor: 71930.4 },
        { centroCustoId: "ti", valor: 26764.8 },
      ],
      grupos,
    );
    assert.ok(Math.abs(p.get("FINANCEIRO")! - 0.72882) < 0.00001);
    assert.ok(Math.abs(p.get("TECNOLOGIA DA INFORMAÇÃO")! - 0.27118) < 0.00001);
    // A Projeção de Resultados (p/ Orçamento 2027) VER01: 9.869,52 por mês na DRE.
    const r = repartir(Array<number>(12).fill(9869.52), p);
    const soma = [...r.values()].flat().reduce((s, v) => s + v, 0);
    assert.ok(Math.abs(soma - 118434.24) < 0.01);
    assert.ok(Math.abs(r.get("FINANCEIRO")!.reduce((s, v) => s + v, 0) - 86316.48) < 0.01);
  });

  it("junta os centros do mesmo grupo e reparte entre os ligados a parte dos centros sem grupo", () => {
    const p = participacoesDosGrupos(
      [
        { centroCustoId: "a1", valor: 30 },
        { centroCustoId: "a2", valor: 30 },
        { centroCustoId: "b", valor: 40 },
        { centroCustoId: "fora", valor: 100 },
      ],
      new Map([
        ["a1", "A"],
        ["a2", "A"],
        ["b", "B"],
      ]),
    );
    assert.deepEqual([...p], [
      ["A", 0.6],
      ["B", 0.4],
    ]);
  });

  it("leva a depreciação do investimento com Centro de Custo ao grupo dele e reparte o resto do patrimônio", () => {
    // A base: 1.000 por mês; o investimento: 100 por mês de maio a dezembro.
    const calculado = doze(1000).map((v, m) => v + (m >= 4 ? 100 : 0));
    const r = repartirDepreciacao({
      gravados: new Map([
        [`0|${CONTA_DO_PATRIMONIO}`, calculado],
        [`4|${CONTA_DO_PATRIMONIO}`, calculado],
      ]),
      calculados: new Map([[`4|${CONTA_DO_PATRIMONIO}`, calculado]]),
      investimentos: [deDespesas("TECNOLOGIA DA INFORMAÇÃO")],
      grupos: new Set(["FINANCEIRO", "TECNOLOGIA DA INFORMAÇÃO"]),
      participacoes: new Map([
        ["FINANCEIRO", 0.75],
        ["TECNOLOGIA DA INFORMAÇÃO", 0.25],
      ]),
    });
    // O resto (12.000 da base) pela participação; os 800 do investimento só na TI.
    perto(soma(r.get("FINANCEIRO")?.get(CONTA_DO_PATRIMONIO)), 9000);
    perto(soma(r.get("TECNOLOGIA DA INFORMAÇÃO")?.get(CONTA_DO_PATRIMONIO)), 3000 + 800);
    perto(soma(r.get("FINANCEIRO")?.get(CONTA_DO_PATRIMONIO)) + soma(r.get("TECNOLOGIA DA INFORMAÇÃO")?.get(CONTA_DO_PATRIMONIO)), soma(calculado));
  });

  it("sem Centro de Custo, ou com um que não é grupo do cenário, o investimento se reparte com a base", () => {
    const calculado = doze(1000).map((v, m) => v + (m >= 4 ? 100 : 0));
    for (const centro of [null, "GRUPO APAGADO"]) {
      const r = repartirDepreciacao({
        gravados: new Map([[`0|${CONTA_DO_PATRIMONIO}`, calculado]]),
        calculados: new Map([[`4|${CONTA_DO_PATRIMONIO}`, calculado]]),
        investimentos: [deDespesas(centro)],
        grupos: new Set(["FINANCEIRO"]),
        participacoes: new Map([["FINANCEIRO", 1]]),
      });
      perto(soma(r.get("FINANCEIRO")?.get(CONTA_DO_PATRIMONIO)), soma(calculado));
      assert.equal(r.has("GRUPO APAGADO"), false);
    }
  });

  it("acompanha a DRE gravada (com os reajustes) e leva o maquinário só dos investimentos com centro", () => {
    // Matriz: 10.000 de base e 500 do investimento (30.000 em 60 meses, desde janeiro); a DRE gravada com 10% de reajuste.
    const investimento: InvestimentoDoGrupo = { unidade: 1, conta: MAQUINARIO, inicio: 1, valorTotal: 30000, valorPosUso: 0, vidaUtil: 60, centroCusto: "FÁBRICA" };
    const r = repartirDepreciacao({
      gravados: new Map([
        [`0|${MAQUINARIO}`, doze(10500 * 1.1)],
        [`1|${MAQUINARIO}`, doze(10500 * 1.1)],
      ]),
      calculados: new Map([[`1|${MAQUINARIO}`, doze(10500)]]),
      investimentos: [investimento],
      grupos: new Set(["FÁBRICA", "FINANCEIRO"]),
      participacoes: new Map([["FINANCEIRO", 1]]),
    });
    perto(soma(r.get("FÁBRICA")?.get(MAQUINARIO)), 500 * 1.1 * 12);
    // A base do maquinário não vai a nenhum grupo, e sem patrimônio nada se reparte.
    assert.deepEqual([...r.keys()], ["FÁBRICA"]);
  });

  it("sem realizado nos grupos, nenhuma parte", () => {
    assert.equal(participacoesDosGrupos([{ centroCustoId: "fora", valor: 10 }], new Map([["a", "A"]])).size, 0);
    assert.equal(participacoesDosGrupos([], new Map()).size, 0);
    assert.equal(repartir([1, 2], new Map()).size, 0);
  });
});
