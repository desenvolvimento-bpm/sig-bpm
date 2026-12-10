import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { equivalentesDaDRE } from "../src/services/dre/descricaoDeOrigem.js";

const item = (codigo: string) => ({ tipo: "ITEM", grupoSigla: codigo.split(".")[0], codigo });

describe("a linha equivalente de outro grupo da DRE (equivalentesDaDRE)", () => {
  it("acha a da mesma atribuição e descrição de origem", () => {
    const eq = equivalentesDaDRE([item("CPP.GGV.MANUTENCAO_DO_MAQUINARIO"), item("CSM.GGV.MANUTENCAO_DO_MAQUINARIO"), item("CSC.GGV.MANUTENCAO_DO_MAQUINARIO")]);
    assert.equal(eq(item("CSM.GGV.MANUTENCAO_DO_MAQUINARIO"), "CPP")?.codigo, "CPP.GGV.MANUTENCAO_DO_MAQUINARIO");
    assert.equal(eq(item("CPP.GGV.MANUTENCAO_DO_MAQUINARIO"), "CSC")?.codigo, "CSC.GGV.MANUTENCAO_DO_MAQUINARIO");
  });

  it("sem ela, a única com a mesma descrição de origem (a do CP nos GGI, a de Serviços nos GGV)", () => {
    const eq = equivalentesDaDRE([item("CPP.GGI.MANUTENCAO_DO_MAQUINARIO"), item("CSM.GGV.MANUTENCAO_DO_MAQUINARIO"), item("CSC.GGV.MANUTENCAO_DO_MAQUINARIO")]);
    assert.equal(eq(item("CSM.GGV.MANUTENCAO_DO_MAQUINARIO"), "CPP")?.codigo, "CPP.GGI.MANUTENCAO_DO_MAQUINARIO");
    assert.equal(eq(item("CSC.GGV.MANUTENCAO_DO_MAQUINARIO"), "CPP")?.codigo, "CPP.GGI.MANUTENCAO_DO_MAQUINARIO");
    assert.equal(eq(item("CPP.GGI.MANUTENCAO_DO_MAQUINARIO"), "CSM")?.codigo, "CSM.GGV.MANUTENCAO_DO_MAQUINARIO");
  });

  it("não acha quando há mais de uma, nem a que já tem a equivalente exata", () => {
    const eq = equivalentesDaDRE([
      item("CPP.MOD.REMUNERACOES_CLT"),
      item("CPP.MOI.REMUNERACOES_CLT"),
      item("CSM.MOT.REMUNERACOES_CLT"),
      item("CPP.GGD.OUTROS_CUSTOS_DESPESAS"),
      item("CSM.GGD.OUTROS_CUSTOS_DESPESAS"),
      item("CSM.GGI.OUTROS_CUSTOS_DESPESAS"),
    ]);
    assert.equal(eq(item("CSM.MOT.REMUNERACOES_CLT"), "CPP"), undefined);
    // A CPP.GGD tem a exata (CSM.GGD): a CSM.GGI não fica com ela.
    assert.equal(eq(item("CSM.GGI.OUTROS_CUSTOS_DESPESAS"), "CPP"), undefined);
  });
});
