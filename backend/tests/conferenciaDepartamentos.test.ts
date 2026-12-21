import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { classificarLancamento, verificarLancamento } from "../src/services/classificacao/regrasClassificacao.js";

/**
 * A Conferência dos Departamentos (21/12/2026, base teste 3600, pedido do Adão): a Classificação confere os grupos dos departamentos
 * com Sim (departamentosConferidos.ts), no lugar da lista fixa; sem a lista, a fixa de antes.
 */
const CF = "CUSTOS DE FRETE (CF)";
const DL = "DESPESAS DE LOGÍSTICA (DL)";
const centro = (departamento: string) => ({ departamento, atribuicao: "INDIRETA" as const });
const conta = (departamento: string) => ({ departamento, atribuicao: "Mão de Obra Indireta" });

describe("a Conferência dos Departamentos", () => {
  it("sem a lista, a fixa: o CF não é conferido", () => {
    assert.equal(verificarLancamento(centro(DL), conta(CF)), "OK");
  });

  it("com o CF na lista (o departamento Logística com Conferência Sim), centro e conta de grupos diferentes viram pendência", () => {
    const conferidos = new Set([CF, DL]);
    assert.equal(verificarLancamento(centro(DL), conta(CF), null, conferidos), "ERRO_DEPARTAMENTO");
    assert.equal(verificarLancamento(centro(CF), conta(CF), null, conferidos), "OK");
    const c = classificarLancamento("1.16.00000003", { id: "c", departamento: DL, atribuicao: "INDIRETA", balde: "DESPESAS" }, { id: "k", tipoConta: "ANALITICA", departamento: CF, atribuicao: "Mão de Obra Indireta", balde: null, linhaDREId: "l", linhaDREDescricao: "Remunerações CLT" }, 1, conferidos);
    assert.equal(c.validacao, "ERRO_DEPARTAMENTO");
  });

  it("um grupo fora da lista (Conferência Não) não é conferido", () => {
    assert.equal(verificarLancamento(centro(DL), conta(CF), null, new Set([DL])), "OK");
  });
});
