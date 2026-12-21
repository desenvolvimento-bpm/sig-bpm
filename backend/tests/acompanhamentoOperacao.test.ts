import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { blocosDoPainel, cardsDoBloco, diasDoMes, totaisPorDia } from "../src/services/acompanhamentoOperacao/calculos.js";
import { atingimento, diasUteisDoMes, mesesDaConsulta } from "../src/services/acompanhamentoOperacao/acompanhamentoService.js";
import { comparacaoDoCard, diaEmBrasilia } from "../src/services/acompanhamentoOperacao/definicoes.js";
import { depoisDasQuatro, proximaExecucao } from "../src/jobs/acompanhamentoOperacaoJob.js";

// O Acompanhamento da Operação (18/12/2026): os totais diários do Plannix, os dias da tela, a aba Painel do Comercial e a consulta das 4h.
describe("Acompanhamento da Operação: os dias", () => {
  it("soma o volume de cada dia, por unidade da linha (o Total, a Matriz e a Filial); a Liberação de Projetos só com as obras de venda global", () => {
    const linhas = [
      { siglaObra: "G1234", data: "2026-12-01T08:00:00", volume: "1.5", unidadeDaLinha: "1" },
      { siglaObra: "G1234", data: "2026-12-01T15:00:00", volume: "2.25", unidadeDaLinha: "2" },
      { siglaObra: "L0042", data: "2026-12-01T09:00:00", volume: "10", unidadeDaLinha: "1" },
      { siglaObra: "g0007", data: "2026-12-03T09:00:00", volume: "4", unidadeDaLinha: "2" },
      { siglaObra: "G1234", data: "2026-12-03T09:00:00", volume: "7", unidadeDaLinha: "3" },
      { siglaObra: "G1234", data: "2026-12-03T10:00:00", volume: "8" },
      { siglaObra: "G1234", data: "2026-11-30T09:00:00", volume: "99", unidadeDaLinha: "1" },
    ];
    const valores = (m: Map<number, { toNumber(): number }>) => [...m].map(([d, v]) => [d, v.toNumber()]);
    assert.deepEqual(valores(totaisPorDia("PROJETOS_TOTAL", linhas, "2026-12")), [[1, 3.75], [3, 4]]);
    assert.deepEqual(valores(totaisPorDia("PROJETOS_MATRIZ", linhas, "2026-12")), [[1, 1.5]]);
    assert.deepEqual(valores(totaisPorDia("PROJETOS_FILIAL", linhas, "2026-12")), [[1, 2.25], [3, 4]]);
    // Na Produção, as obras mercantis entram; as linhas de Serviços (unidade 3) e os produtos sem linha, só na Montagem.
    assert.deepEqual(valores(totaisPorDia("PRODUCAO_TOTAL", linhas, "2026-12")), [[1, 13.75], [3, 4]]);
    assert.deepEqual(valores(totaisPorDia("MONTAGEM", linhas, "2026-12")), [[1, 13.75], [3, 19]]);
  });

  it("na Expedição, o volume adotado (sem o volume informado, o da seção e do comprimento da peça)", () => {
    const r = totaisPorDia("EXPEDICAO_TOTAL", [{ data: "2026-12-02T10:00:00", volume: "0", nomePeca: "V20-10", peso: "1000", unidadeDaLinha: "1" }], "2026-12");
    // (20 + 0,5)² ÷ 100² × 10 = 0,42025
    assert.equal(r.get(2)?.toNumber(), 0.42025);
  });

  it("o mês consultado tem zero nos dias sem peças até o da consulta; o dia da consulta só com peças; os seguintes sem valor", () => {
    const gravados = new Map([[2, 5], [18, 1]]);
    const dias = diasDoMes(2026, 12, gravados, { ano: 2026, mes: 12, dia: 18 });
    assert.equal(dias.length, 31);
    assert.deepEqual(dias.slice(0, 3), [0, 5, 0]);
    assert.equal(dias[16], 0);
    assert.equal(dias[17], 1);
    assert.equal(dias[18], null);
    // Consultado depois do fim do mês: todos os dias com valor.
    assert.ok(diasDoMes(2026, 11, new Map(), { ano: 2026, mes: 12, dia: 1 }).every((v) => v === 0));
    // Sem consulta (ou as pistas, digitadas): só os gravados.
    assert.deepEqual(diasDoMes(2026, 2, new Map([[3, 7]]), null).slice(0, 4), [null, null, 7, null]);
  });

  it("os dias úteis: de segunda a sexta, menos os feriados nacionais", () => {
    const uteis = diasUteisDoMes(2026, 12);
    assert.equal(uteis.filter(Boolean).length, 22);
    assert.equal(uteis[24], false); // 25/12, Natal (sexta)
    assert.equal(uteis[25], false); // 26/12, sábado
  });

  it("o Atingimento com sinal: realizado ÷ comparado − 100%", () => {
    assert.equal(atingimento(110, 100)?.toFixed(4), "0.1000");
    assert.equal(atingimento(90, 100)?.toFixed(4), "-0.1000");
    assert.equal(atingimento(5, 0), null);
    assert.equal(atingimento(null, 10), null);
  });
});

describe("Acompanhamento da Operação: a consulta das 4h", () => {
  it("às 4h de Brasília (07:00 UTC): hoje, se ainda não passou; senão, amanhã", () => {
    assert.equal(proximaExecucao(new Date("2026-12-18T06:59:00Z")).toISOString(), "2026-12-18T07:00:00.000Z");
    assert.equal(proximaExecucao(new Date("2026-12-18T07:00:00Z")).toISOString(), "2026-12-19T07:00:00.000Z");
    // 22h de Brasília (01:00 UTC do dia seguinte): a próxima é às 4h do dia seguinte em Brasília.
    assert.equal(proximaExecucao(new Date("2026-12-19T01:00:00Z")).toISOString(), "2026-12-19T07:00:00.000Z");
    assert.equal(depoisDasQuatro(new Date("2026-12-18T06:59:00Z")), false);
    assert.equal(depoisDasQuatro(new Date("2026-12-19T01:00:00Z")), true);
    assert.deepEqual(diaEmBrasilia(new Date("2026-12-19T01:00:00Z")), { ano: 2026, mes: 12, dia: 18 });
  });

  it("consulta o mês de ontem e, no dia 1º, também o que começa", () => {
    assert.deepEqual(mesesDaConsulta(new Date("2026-12-18T07:00:00Z")), [{ ano: 2026, mes: 12 }]);
    assert.deepEqual(mesesDaConsulta(new Date("2027-01-01T07:00:00Z")), [{ ano: 2026, mes: 12 }, { ano: 2027, mes: 1 }]);
  });
});

describe("Acompanhamento da Operação: a aba Painel do Comercial", () => {
  // As linhas como o leitor de xlsx as dá: a coluna A é a 0; os meses, datas do Excel (46023 = 01/01/2026).
  const linhas = [
    { numero: 2, celulas: [null, null, "| INDICADORES COMERCIAIS", null, null, null, null, null, null, null, null, null, null, null, null, "Período"] },
    { numero: 3, celulas: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, 2026] },
    { numero: 6, celulas: [null, "VENDA (R$)", ...Array.from({ length: 12 }, (_, i) => 46023 + i * 31)] },
    { numero: 7, celulas: [null, "Estrutura (Global)", ...[100, 200, 300, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
    { numero: 8, celulas: [null, "TOTAL (GLOBAL)", ...[100, 200, 300, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
    { numero: 10, celulas: [null, "RECEITA LÍQUIDA (R$)", ...Array.from({ length: 12 }, (_, i) => 46023 + i * 31)] },
    { numero: 11, celulas: [null, "TOTAL (GLOBAL)", ...[80, 160, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
    { numero: 13, celulas: [null, "MARGEM DE CONTRIB. (%)", ...Array.from({ length: 12 }, (_, i) => 46023 + i * 31)] },
    { numero: 14, celulas: ["E", "TOTAL (GLOBAL)", ...[0.1, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
    { numero: 16, celulas: [null, "PREÇO MÉDIO (R$/m³)", ...Array.from({ length: 12 }, (_, i) => 46023 + i * 31)] },
    { numero: 17, celulas: [null, "TOTAL (GLOBAL)", ...[1, 2, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
  ];

  it("lê o Período e os blocos (o Preço Médio fica fora), cada um com as linhas até a primeira vazia", () => {
    const { ano, blocos } = blocosDoPainel(linhas);
    assert.equal(ano, 2026);
    assert.deepEqual(blocos.map((b) => [b.chave, b.unidade, b.linhas.length]), [["VENDA", "R$", 2], ["RECEITA", "R$", 1], ["MARGEM", "%", 1]]);
    assert.equal(blocos[0].linhas[1].total, true);
  });

  it("o mês e o acumulado do ano até ele; na Margem, ponderado pela Receita Líquida da mesma linha", () => {
    const { blocos } = blocosDoPainel(linhas);
    const receita = blocos.find((b) => b.chave === "RECEITA");
    const venda = cardsDoBloco(blocos[0], 2, receita);
    assert.deepEqual(venda.map((c) => [c.nome, c.mes, c.acumulado, c.comparacao]), [["Estrutura (Global)", 200, 300, null], ["TOTAL (GLOBAL)", 200, 300, "VENDA_GLOBAL"]]);
    const [margem] = cardsDoBloco(blocos.find((b) => b.chave === "MARGEM")!, 2, receita);
    // (0,10 × 80 + 0,25 × 160) ÷ 240 = 0,2
    assert.equal(margem.acumulado?.toFixed(4), "0.2000");
    assert.equal(margem.mes, 0.25);
  });

  it("o indicador da Comparação dos totais", () => {
    assert.equal(comparacaoDoCard("RECEITA", "TOTAL (GERAL)"), "RECEITA_GERAL");
    assert.equal(comparacaoDoCard("DEMANDA", "TOTAL (SERVIÇOS)"), "DEMANDA_SERVICOS");
    assert.equal(comparacaoDoCard("DEMANDA_PISTAS", "TOTAL (FILIAL)"), "DEMANDA_PISTAS_FILIAL");
    assert.equal(comparacaoDoCard("VENDA", "Estrutura (Global)"), null);
    assert.equal(comparacaoDoCard("DEMANDA", "TOTAL (ESTRUTURA)"), null);
  });
});
