import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { percentuaisDasBases, type GrupoDoCenario } from "../src/services/cenarios/centrosCenario.js";
import { comOAcerto, origemDoAcerto, partesDasUnidades, regraDoGrupo, type EntradaDasUnidades, type ParteDaDRE } from "../src/services/cenarios/composicaoDaDRE.js";
import type { LinhaEstrutura } from "../src/services/dre/apuracaoUnidades.js";

/**
 * A Composição do Valor nas demais abas dos Resultados dos analíticos (13/12/2026, pedido do Adão: "Inclua nas demais abas de Resultados"):
 * as partes da DRE de cada unidade, com a alocação de cada uma (direta, por um rateio ou o ajuste), e o acerto com a DRE gravada.
 */
const item = (codigo: string, unidades: number[]): LinhaEstrutura => ({
  id: codigo,
  codigo,
  tipo: "ITEM",
  grupo: "",
  grupoSigla: codigo.split(".")[0],
  atribuicao: codigo.split(".")[1],
  atribuicaoSigla: codigo.split(".")[1],
  descricao: codigo,
  expressao: null,
  unidades,
});
const EST = [
  item("ROB.RBPF.RECEITA", [1, 2]),
  item("CPP.MOD.CLT", [1, 2]),
  item("CPP.D.DEPRECIACAO", [1, 2]),
  item("CSM.MOD.CLT", [3]),
  item("CSC.MOD.CLT", [3]),
  item("DA.D.DEPRECIACAO", [4]),
  item("DML.IR", [5, 6]),
];
const grupo = (g: string, balde: string, grupoDRE: string): GrupoDoCenario =>
  ({ grupo: g, centros: [], balde, baldes: [balde], grupoDRE, unidade: 1, destino: "", regra: null, regras: [], atribuicao: null, departamento: null }) as GrupoDoCenario;
const mes = (v: number) => [v, ...Array<number>(11).fill(0)];
const PERCENTUAIS = percentuaisDasBases(
  new Map([
    ["METALURGIA|MATRIZ", mes(40)],
    ["METALURGIA|FILIAL", mes(10)],
    ["METALURGIA|MONTAGEM", mes(20)],
    ["METALURGIA|COMPLEMENTAR", mes(30)],
  ]),
);
const entrada = (over: Partial<EntradaDasUnidades> = {}): EntradaDasUnidades => ({
  est: EST,
  grupos: [grupo("Estrutura", "MATRIZ", "CPP"), grupo("Metalurgia", "METALURGIA", "CPP")],
  centros: [
    { grupo: "Estrutura", codigo: "CPP.MOD.CLT", mes: 1, valor: 1000 },
    { grupo: "Metalurgia", codigo: "CPP.MOD.CLT", mes: 1, valor: 500 },
  ],
  percentuais: PERCENTUAIS,
  premissas: new Map([["1|ROB.RBPF.RECEITA", mes(800)]]),
  porLinha: [{ unidade: 1, nome: "Estrutura", contas: new Map([["ROB.RBPF.RECEITA", mes(600)]]) }],
  investimentos: [{ unidade: 1, conta: "CPP.D.DEPRECIACAO", nome: "Ponte Rolante", centroCusto: "Estrutura", inicio: 1, valorTotal: 1200, valorPosUso: 0, vidaUtil: 12 }],
  mensais: [
    { venda: "BASE", chave: "4|DA.D.DEPRECIACAO", mes: 1, valor: 70 },
    { venda: "EXTRA", chave: "5|DML.IR", mes: 1, valor: 30 },
    // As premissas de outras vendas não são mensais.
    { venda: "GLOBAL", chave: "1|CPP.MOD.CLT", mes: 1, valor: 999 },
  ],
  ...over,
});
const doMes = (ps: ParteDaDRE[], u: number, conta: string) => ps.filter((p) => p.unidade === u && p.conta === conta && p.mes === 0);
const soma = (ps: ParteDaDRE[]) => Math.round(ps.reduce((s, p) => s + p.valor, 0) * 100) / 100;

describe("a Composição do Valor nas unidades (13/12/2026)", () => {
  it("as premissas: as de cada linha e o resto da unidade, diretas", () => {
    const ps = doMes(partesDasUnidades(entrada()), 1, "ROB.RBPF.RECEITA");
    assert.deepEqual(
      ps.map((p) => [p.passo, p.origem, p.valor, p.alocacao]),
      [
        ["PREMISSA", "Linha: Estrutura", 600, "DIRETA"],
        ["PREMISSA", "Premissas da Unidade", 200, "DIRETA"],
      ],
    );
  });

  it("os grupos de centros pelo balde e pelos rateios: o direto inteiro na unidade; o do rateio pelo percentual do destino, na chave dele", () => {
    const ps = partesDasUnidades(entrada());
    const naMatriz = doMes(ps, 1, "CPP.MOD.CLT").filter((p) => p.passo === "CENTRO");
    assert.deepEqual(
      naMatriz.map((p) => [p.origem, Math.round(p.valor), p.alocacao, p.regra, p.grupo]),
      [
        ["Centro de Custo: Estrutura", 1000, "DIRETA", "Direto: Matriz", "Estrutura"],
        ["Centro de Custo: Metalurgia", 200, "METALURGIA", "Metalurgia · Matriz 40,00%", "Metalurgia"],
      ],
    );
    // Em Serviços, na conta equivalente da Montagem e da Complementar, com o destino de cada uma.
    assert.deepEqual(
      doMes(ps, 3, "CSC.MOD.CLT").map((p) => [Math.round(p.valor), p.regra]),
      [[150, "Metalurgia · Serviços: Complementar 30,00%"]],
    );
    // O grupo do rateio soma, nas unidades, o valor dele.
    assert.equal(soma(ps.filter((p) => p.grupo === "Metalurgia")), 500);
  });

  it("a depreciação do investimento, a Depreciação Base e o extra-operacional: diretos, cada um na unidade e na conta dele", () => {
    const ps = partesDasUnidades(entrada());
    assert.deepEqual(
      doMes(ps, 1, "CPP.D.DEPRECIACAO").map((p) => [p.passo, p.origem, p.valor, p.alocacao]),
      [["INVESTIMENTO", "Investimento: Ponte Rolante (Estrutura)", 100, "DIRETA"]],
    );
    assert.deepEqual(doMes(ps, 4, "DA.D.DEPRECIACAO").map((p) => [p.passo, p.valor]), [["DEPRECIACAO", 70]]);
    assert.deepEqual(doMes(ps, 5, "DML.IR").map((p) => [p.passo, p.origem, p.valor]), [["EXTRA", "Tabela RN (Premissas, Aba Extra-Operacional)", 30]]);
    // A premissa de outra venda não entra como mensal.
    assert.equal(doMes(ps, 1, "CPP.MOD.CLT").filter((p) => p.passo !== "CENTRO").length, 0);
  });

  it("só as contas que a DRE da unidade tem, como o cálculo da DRE", () => {
    const ps = partesDasUnidades(entrada({ investimentos: [{ unidade: 3, conta: "CPP.D.DEPRECIACAO", nome: "X", centroCusto: null, inicio: 1, valorTotal: 120, valorPosUso: 0, vidaUtil: 12 }] }));
    assert.equal(doMes(ps, 3, "CPP.D.DEPRECIACAO").length, 0);
  });

  it("o acerto com a DRE gravada: a diferença como Ajuste, com o fator quando é só a proporção (os reajustes); a soma dá a DRE", () => {
    const ps = partesDasUnidades(entrada());
    const dre = new Map([
      [1, new Map([["ROB.RBPF.RECEITA", mes(840)], ["CPP.MOD.CLT", mes(1200)]])],
      // Uma conta gravada sem nenhuma parte: o valor inteiro é o ajuste, sem fator.
      [2, new Map([["CPP.MOD.CLT", mes(55)]])],
    ]);
    const com = comOAcerto(ps, dre, origemDoAcerto(true, false));
    const receita = doMes(com, 1, "ROB.RBPF.RECEITA");
    assert.deepEqual(
      receita.filter((p) => p.passo === "AJUSTE").map((p) => [Math.round(p.valor), p.regra, p.alocacao, p.origem]),
      [[40, "Proporcional (× 1,0500)", "AJUSTE", "Reajustes da DRE (Aplicar ao Recalcular)"]],
    );
    assert.equal(soma(receita), 840);
    // A Matriz da mão de obra já bate (1000 do direto e 200 da Metalurgia): sem ajuste.
    assert.equal(doMes(com, 1, "CPP.MOD.CLT").filter((p) => p.passo === "AJUSTE").length, 0);
    // Na Filial, a Metalurgia leva 50 (10%), e a DRE gravada tem 55: o ajuste (5, × 1,1000) leva a soma à DRE.
    assert.deepEqual(doMes(com, 2, "CPP.MOD.CLT").filter((p) => p.passo === "AJUSTE").map((p) => [Math.round(p.valor), p.regra]), [[5, "Proporcional (× 1,1000)"]]);
    assert.equal(soma(doMes(com, 2, "CPP.MOD.CLT")), 55);
    // Sem nenhuma parte na conta, o ajuste é o valor gravado, sem o fator.
    const so = comOAcerto([], new Map([[4, new Map([["DA.D.DEPRECIACAO", mes(10)]])]]), origemDoAcerto(false, true));
    assert.deepEqual(so.map((p) => [p.valor, p.regra, p.origem]), [[10, null, "Alterações ainda sem Recalcular"]]);
  });

  it("a regra de um grupo de centros: no rateio, a chave, o destino e o percentual do mês; no balde direto, a unidade", () => {
    assert.equal(regraDoGrupo({ balde: "METALURGIA" }, 2, "CPP.MOD.CLT", 0, PERCENTUAIS), "Metalurgia · Filial 10,00%");
    assert.equal(regraDoGrupo({ balde: "OBRAS" }, 3, "CSM.MOD.CLT", 0, PERCENTUAIS), "Direto: Serviços: Montagem");
    assert.equal(regraDoGrupo({ balde: null }, 1, "CPP.MOD.CLT", 0, PERCENTUAIS), "Direto: Matriz");
  });
});
