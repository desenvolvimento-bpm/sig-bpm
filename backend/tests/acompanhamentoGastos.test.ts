import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { horaUtcDaBusca, jaPassouAHora, mesDaBusca, proximaBusca } from "../src/jobs/acompanhamentoGastosJob.js";
import { chaveDoMesDoAcompanhamento, competenciaDoAcompanhamento, ehDoAcompanhamento, mesDoAcompanhamento, noAcompanhamentoDosGastos } from "../src/lib/acompanhamentoDosGastos.js";
import { naRegiaoDosGastos } from "../src/services/relatorios/resultadosService.js";

/**
 * O Acompanhamento dos Gastos (21/12/2026): a hora da busca diária no RM, o mês buscado, a chave do mês no lugar da competência (o
 * contexto que leva os cálculos dos Resultados às tabelas do acompanhamento) e os departamentos de gastos da aba Departamentos.
 */

describe("Acompanhamento dos Gastos: a busca diária", () => {
  it("a hora de Brasília em UTC (5h = 8h UTC); desligada, nenhuma", () => {
    assert.equal(horaUtcDaBusca("5"), 8);
    assert.equal(horaUtcDaBusca("6"), 9);
    assert.equal(horaUtcDaBusca("22"), 1);
    assert.equal(horaUtcDaBusca("desligada"), null);
  });

  it("a próxima busca: hoje, antes da hora; amanhã, depois dela", () => {
    assert.equal(proximaBusca(new Date("2026-12-21T07:30:00Z"), 8).toISOString(), "2026-12-21T08:00:00.000Z");
    assert.equal(proximaBusca(new Date("2026-12-21T08:00:00Z"), 8).toISOString(), "2026-12-22T08:00:00.000Z");
    assert.equal(jaPassouAHora(new Date("2026-12-21T07:59:00Z"), 8), false);
    assert.equal(jaPassouAHora(new Date("2026-12-21T09:00:00Z"), 8), true);
  });

  it("o mês buscado é o de ontem, até ontem; no dia 1º, o mês que terminou, inteiro", () => {
    assert.deepEqual(mesDaBusca(new Date("2026-12-21T08:00:00Z")), { ano: 2026, mes: 12, ateDia: 20 });
    assert.deepEqual(mesDaBusca(new Date("2027-01-01T08:00:00Z")), { ano: 2026, mes: 12, ateDia: 31 });
    assert.deepEqual(mesDaBusca(new Date("2027-03-01T08:00:00Z")), { ano: 2027, mes: 2, ateDia: 28 });
  });
});

describe("Acompanhamento dos Gastos: o mês no lugar da competência", () => {
  it("a chave do mês e o reconhecimento dela", () => {
    assert.equal(chaveDoMesDoAcompanhamento(2026, 12), "acompanhamento-dos-gastos:2026-12");
    assert.equal(ehDoAcompanhamento("acompanhamento-dos-gastos:2026-12"), true);
    assert.equal(ehDoAcompanhamento("4b1f0c2e-0000-0000-0000-000000000000"), false);
    assert.equal(ehDoAcompanhamento(null), false);
  });

  it("dentro do contexto, a competência do mês é a chave dele (aberta e sem apuração); fora dele ou em outro mês, nenhuma", async () => {
    assert.equal(competenciaDoAcompanhamento(2026, 12), null);
    assert.equal(mesDoAcompanhamento(), null);
    await noAcompanhamentoDosGastos(2026, 12, async () => {
      assert.deepEqual(competenciaDoAcompanhamento(2026, 12), { id: "acompanhamento-dos-gastos:2026-12", status: "ABERTA", apuradaEm: null });
      assert.equal(competenciaDoAcompanhamento(2026, 11), null);
      assert.deepEqual(mesDoAcompanhamento(), { ano: 2026, mes: 12 });
    });
    assert.equal(mesDoAcompanhamento(), null);
  });

  it("a aba Departamentos mostra só os departamentos de gastos (de CPV a DA)", () => {
    for (const c of ["CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", "CPP.CENTRO.ACABAMENTO", "DVV.GGV.FRETE_E_DESCARGA", "DFO.DESPESA_FIXA_OPERACIONAL_DFO", "DA.MOI.REMUNERACOES_CLT"]) assert.equal(naRegiaoDosGastos(c), true, c);
    for (const c of ["ROB.RECEITA_OPERACIONAL_BRUTA_ROB", "MB.MARGEM_BRUTA_MB", "EBITDA.LUCRO_OPERACIONAL_EBITDA", "PS.PRODUCAO_E_SERVICOS_PS", "DFC.DFC.DESPESAS_BANCARIAS"]) assert.equal(naRegiaoDosGastos(c), false, c);
  });
});
