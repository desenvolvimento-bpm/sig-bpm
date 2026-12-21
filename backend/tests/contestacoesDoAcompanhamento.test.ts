import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Prisma } from "../src/generated/prisma/client.js";
import { identico, mesmoMovimento, oQueMudou, type IdentidadeDaContestacao, type MovimentoParaConferir } from "../src/services/acompanhamentoGastos/contestacoesDoAcompanhamento.js";

/**
 * As contestações do Acompanhamento dos Gastos (21/12/2026): o movimento é o da contestação pela identidade inteira; o mesmo movimento
 * do RM com outro valor (o mesmo ID, filial, centro, conta e histórico) leva à revisão, com o que mudou.
 */
const c: IdentidadeDaContestacao = {
  filial: 1,
  codigoCentroCusto: "1.11.00000005",
  contaBalanceteId: "conta-36162",
  emissao: new Date("2026-12-02T00:00:00Z"),
  cliForn: null,
  historico: "BAIXA 000021116",
  valor: new Prisma.Decimal("4233.20"),
  idMovimento: "177011",
};
const m: MovimentoParaConferir = { id: "m1", filial: 1, codigoCentroCusto: "1.11.00000005", contaResultadoId: "conta-36162", emissao: new Date("2026-12-02T00:00:00Z"), cliForn: null, historico: "BAIXA 000021116", valorMovimento: "4233.20", idMovimento: "177011" };

describe("Acompanhamento dos Gastos: a conferência das contestações", () => {
  it("o mesmo movimento pela identidade inteira (o valor em texto ou decimal)", () => {
    assert.equal(identico(c, m), true);
    assert.equal(identico(c, { ...m, valorMovimento: new Prisma.Decimal("4233.2") }), true);
    assert.equal(identico(c, { ...m, valorMovimento: "4333.20" }), false);
    assert.equal(identico(c, { ...m, emissao: new Date("2026-12-03T00:00:00Z") }), false);
  });

  it("o mesmo movimento do RM com outro valor: o mesmo ID, filial, centro, conta e histórico", () => {
    const outroValor = { ...m, valorMovimento: "4333.20" };
    assert.equal(mesmoMovimento(c, outroValor), true);
    assert.equal(oQueMudou(c, outroValor), "O movimento mudou no RM: o valor passou de R$ 4.233,20 para R$ 4.333,20.");
    // Outra linha do mesmo ID (como os impostos de uma nota): outro histórico, outro movimento.
    assert.equal(mesmoMovimento(c, { ...outroValor, historico: "COFINS S/ FAT 000021867" }), false);
    // Sem o ID do RM, não há como saber: o movimento saiu.
    assert.equal(mesmoMovimento({ ...c, idMovimento: null }, outroValor), false);
    assert.equal(oQueMudou(c, { ...m, emissao: new Date("2026-12-05T00:00:00Z"), cliForn: "FORNECEDOR" }), "O movimento mudou no RM: a emissão mudou, o fornecedor mudou.");
  });
});

describe("Acompanhamento dos Gastos: a divisão dos itens contestados", () => {
  it("a marca do movimento e das partes não se confunde com uma Reclassificação por Item", async () => {
    const { ITENS_CONTESTADOS, contestacaoDaParte, ehDosItensContestados, marcaDosItensDa } = await import("../src/lib/acompanhamentoDosGastos.js");
    assert.equal(ehDosItensContestados(ITENS_CONTESTADOS), true);
    assert.equal(ehDosItensContestados(marcaDosItensDa("c-80")), true);
    // O id de uma Reclassificação por Item (um UUID) e o movimento sem marca.
    assert.equal(ehDosItensContestados("d8dab4af-4ea2-4c68-aa48-4628096cdb56"), false);
    assert.equal(ehDosItensContestados(null), false);
    // A parte dos itens leva a contestação; a do resto, não.
    assert.equal(contestacaoDaParte(marcaDosItensDa("c-80")), "c-80");
    assert.equal(contestacaoDaParte(ITENS_CONTESTADOS), null);
    assert.equal(contestacaoDaParte("d8dab4af-4ea2-4c68-aa48-4628096cdb56"), null);
  });
});
