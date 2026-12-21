import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DO_RESULTADO, escopo, type LinhaDRE } from "../src/services/resultadosLinha/resultadosLinhaService.js";

/**
 * O escopo dos Resultados por Linha e do Realizado por Obra com o CF (21/12/2026, base teste 3600): as contas que o CPV soma, em
 * qualquer grupo (as da Logística, com o código DL…), entram como custo, e o CPV, a Margem Bruta e a Margem de Contribuição continuam.
 */
const l = (codigo: string, tipo: string, grupoSigla: string, expressao: string | null = null): LinhaDRE =>
  ({ id: codigo, codigo, tipo, grupo: grupoSigla, grupoSigla, atribuicao: null, atribuicaoSigla: null, descricao: codigo, expressao, unidades: [1, 2] }) as unknown as LinhaDRE;

const est = [
  l("RO.RECEITA_OPERACIONAL_LIQUIDA_ROL", "TOTAL", "RO", "ROL.RECEITA_OPERACIONAL_LIQUIDA_ROL"),
  l("ROL.RECEITA_OPERACIONAL_LIQUIDA_ROL", "SUBTOTAL", "ROL", "ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO"),
  l("ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO", "ITEM", "ROL"),
  l("CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", "TOTAL", "CPV", "CPP.CUSTOS_DE_PRODUCAO_CPP + CF.CUSTOS_DE_FRETE_CF"),
  l("CPP.CUSTOS_DE_PRODUCAO_CPP", "SUBTOTAL", "CPP", "CPP.MOI.MAO_DE_OBRA_INDIRETA"),
  l("CPP.MOI.MAO_DE_OBRA_INDIRETA", "SUBTOTAL", "CPP", "CPP.MOI.REMUNERACOES_CLT"),
  l("CPP.MOI.REMUNERACOES_CLT", "ITEM", "CPP"),
  l("CF.CUSTOS_DE_FRETE_CF", "SUBTOTAL", "CF", "CF.GGV.GASTOS_GERAIS_VARIAVEIS + DL.MOI.MAO_DE_OBRA_INDIRETA"),
  l("CF.GGV.GASTOS_GERAIS_VARIAVEIS", "SUBTOTAL", "CF", "DVV.GGV.FRETE_E_DESCARGA"),
  l("DVV.GGV.FRETE_E_DESCARGA", "ITEM", "CF"),
  l("DL.MOI.MAO_DE_OBRA_INDIRETA", "SUBTOTAL", "CF", "DL.MOI.REMUNERACOES_CLT"),
  l("DL.MOI.REMUNERACOES_CLT", "ITEM", "CF"),
  l("MB.MARGEM_BRUTA_MB", "TOTAL", "MB", "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL-CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV"),
  l("DVV.DESPESAS_VARIAVEIS_DE_VENDA_DVV", "TOTAL", "DVV", "DVV.GGV.GASTOS_GERAIS_VARIAVEIS"),
  l("DVV.GGV.GASTOS_GERAIS_VARIAVEIS", "SUBTOTAL", "DVV", "DVV.GGV.COMISSOES"),
  l("DVV.GGV.COMISSOES", "ITEM", "DVV"),
  l("MC.MARGEM_DE_CONTRIBUICAO_MC", "TOTAL", "MC", "MB.MARGEM_BRUTA_MB-DVV.DESPESAS_VARIAVEIS_DE_VENDA_DVV"),
  l("DFO.DESPESA_FIXA_OPERACIONAL_DFO", "TOTAL", "DFO", "DT.DESPESAS_TECNICAS_DT"),
  l("DT.DESPESAS_TECNICAS_DT", "SUBTOTAL", "DT", "DT.MOI.REMUNERACOES_CLT"),
  l("DT.MOI.REMUNERACOES_CLT", "ITEM", "DT"),
];

describe("o escopo dos Resultados por Linha com o CF", () => {
  it("as contas da Logística no CF entram, e o CPV, a Margem Bruta e a Margem de Contribuição continuam", () => {
    const s = escopo(est, DO_RESULTADO);
    for (const c of ["DL.MOI.REMUNERACOES_CLT", "DL.MOI.MAO_DE_OBRA_INDIRETA", "CF.GGV.GASTOS_GERAIS_VARIAVEIS", "CF.CUSTOS_DE_FRETE_CF", "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", "MB.MARGEM_BRUTA_MB", "MC.MARGEM_DE_CONTRIBUICAO_MC"]) {
      assert.ok(s.has(c), c);
    }
    for (const c of ["DFO.DESPESA_FIXA_OPERACIONAL_DFO", "DT.MOI.REMUNERACOES_CLT"]) assert.ok(!s.has(c), c);
  });
});
