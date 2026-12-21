import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ehContaDeCentro } from "../src/services/cenarios/centrosCenario.js";
import { atribuicaoDaLinha, equivalentesDaDRE, semOGrupoDaLinha, subtotalDaAtribuicao } from "../src/services/dre/descricaoDeOrigem.js";
import { semAsContasAgrupadas } from "../src/services/realizadoObra/realizadoObraService.js";

const linha = (codigo: string, atribuicaoSigla?: string, tipo = "ITEM") => ({ tipo, grupoSigla: codigo.split(".")[0], codigo, atribuicaoSigla: atribuicaoSigla ?? codigo.split(".")[1] });

describe("as regras pela Atribuição da linha, e não pelo código (10/12/2026)", () => {
  it("a atribuição: a do cadastro nas linhas com ela no código; nas outras, a parte do código", () => {
    assert.equal(atribuicaoDaLinha({ codigo: "CPP.GGV.MANUTENCAO_DO_MAQUINARIO", atribuicaoSigla: "GGI" }), "GGI");
    assert.equal(atribuicaoDaLinha({ codigo: "CPP.GGV.MANUTENCAO_DO_MAQUINARIO" }), "GGV");
    assert.equal(atribuicaoDaLinha({ codigo: "P.PRODUCAO_DO_PRE_FABRICADO_M", atribuicaoSigla: null }), "PRODUCAO_DO_PRE_FABRICADO_M");
    assert.equal(semOGrupoDaLinha({ codigo: "CPP.GGV.MANUTENCAO_DO_MAQUINARIO", atribuicaoSigla: "GGI" }), "GGI.MANUTENCAO_DO_MAQUINARIO");
  });

  it("a conta que mudou para os GGI é de centro nos cenários e fica agrupada no Realizado por Obra", () => {
    const manutencao = linha("CPP.GGV.MANUTENCAO_DO_MAQUINARIO", "GGI");
    assert.equal(ehContaDeCentro(manutencao), true);
    assert.equal(ehContaDeCentro("CPP.GGV.MANUTENCAO_DO_MAQUINARIO"), false);
    assert.equal(semAsContasAgrupadas(manutencao), false);
    assert.equal(semAsContasAgrupadas(linha("CPP.GGV.ACESSORIOS_E_FERRAMENTAS")), true);
  });

  it("o subtotal e a equivalente seguem a atribuição nova (a parte dos rateios vai à conta GGI de Serviços)", () => {
    const totais = [linha("CPP.GGV.GASTOS_GERAIS_VARIAVEIS", "GGV", "SUBTOTAL"), linha("CPP.GGI.GASTOS_GERAIS_INDIRETOS", "GGI", "SUBTOTAL")];
    const manutencao = linha("CPP.GGV.MANUTENCAO_DO_MAQUINARIO", "GGI");
    assert.equal(subtotalDaAtribuicao(totais, manutencao)?.codigo, "CPP.GGI.GASTOS_GERAIS_INDIRETOS");
    const eq = equivalentesDaDRE([manutencao, linha("CSM.GGV.MANUTENCAO_DO_MAQUINARIO"), linha("CSM.GGI.MANUTENCAO_DO_MAQUINARIO")]);
    assert.equal(eq(manutencao, "CSM")?.codigo, "CSM.GGI.MANUTENCAO_DO_MAQUINARIO");
    assert.equal(eq(linha("CSM.GGV.MANUTENCAO_DO_MAQUINARIO"), "CPP"), undefined);
    // Sem a conta GGI em Serviços, a de mesmo nome (a regra de 09/12/2026).
    const semGGI = equivalentesDaDRE([manutencao, linha("CSM.GGV.MANUTENCAO_DO_MAQUINARIO")]);
    assert.equal(semGGI(manutencao, "CSM")?.codigo, "CSM.GGV.MANUTENCAO_DO_MAQUINARIO");
  });
});
