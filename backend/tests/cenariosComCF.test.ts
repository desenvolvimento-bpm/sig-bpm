import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LinhaEstrutura } from "../src/services/dre/apuracaoUnidades.js";
import { alocarCentros, contasDoGrupo, type GrupoDoCenario } from "../src/services/cenarios/centrosCenario.js";

/**
 * Os cenários com o CF (21/12/2026, base teste 3600, caminho b): a conta da Logística arrastada ao CF fica com o código DL…, mas o
 * Grupo da linha é o CF; o cenário a acha pelo Grupo e a leva às unidades pela regra do Fechamento Mensal (as unidades da linha e a
 * regra do grupo: a chave Logística pelos percentuais, o balde Despesas direto).
 */
const linha = (codigo: string, grupoSigla: string, unidades: number[]) =>
  ({ id: codigo, codigo, tipo: "ITEM", grupo: grupoSigla, grupoSigla, atribuicao: "Mão de Obra Indireta", atribuicaoSigla: "MOI", descricao: codigo, unidades }) as unknown as LinhaEstrutura;
const est = [linha("DL.MOI.REMUNERACOES_CLT", "CF", [1, 2, 4]), linha("DT.MOI.REMUNERACOES_CLT", "DT", [4])];
const grupo = (balde: string, grupoDRE = "CF"): GrupoDoCenario =>
  ({ grupo: "LOGISTICA", centros: [], balde, baldes: [balde], regra: null, regras: [], grupoDRE, unidade: 1, destino: "", atribuicao: "INDIRETA", departamento: null }) as GrupoDoCenario;
const percentuais = Array.from({ length: 12 }, () => new Map([["LOGISTICA|MATRIZ", 0.6], ["LOGISTICA|FILIAL", 0.4]]));
const valores = [{ grupo: "LOGISTICA", codigo: "DL.MOI.REMUNERACOES_CLT", mes: 1, valor: 1000 }];

describe("os cenários com o CF", () => {
  it("as contas do grupo pelo Grupo da linha (o CF), e não pelo código (DL…)", () => {
    assert.deepEqual(contasDoGrupo(est, { grupoDRE: "CF" }).map((l) => l.codigo), ["DL.MOI.REMUNERACOES_CLT"]);
    assert.deepEqual(contasDoGrupo(est, { grupoDRE: "DL" }), []);
  });

  it("a chave Logística divide entre a Matriz e a Filial pelos percentuais dela", () => {
    const r = alocarCentros(est, [grupo("LOGISTICA")], valores, percentuais);
    assert.equal(r.get("1|DL.MOI.REMUNERACOES_CLT")?.[0], 600);
    assert.equal(r.get("2|DL.MOI.REMUNERACOES_CLT")?.[0], 400);
    assert.equal(r.get("4|DL.MOI.REMUNERACOES_CLT"), undefined);
  });

  it("o balde Despesas vai direto a Despesas (a linha aparece nela)", () => {
    const r = alocarCentros(est, [grupo("DESPESAS")], valores, percentuais);
    assert.equal(r.get("4|DL.MOI.REMUNERACOES_CLT")?.[0], 1000);
    assert.equal(r.get("1|DL.MOI.REMUNERACOES_CLT"), undefined);
  });
});
