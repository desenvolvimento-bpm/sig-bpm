import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { chaveValida } from "../src/services/acesso/telas.js";
import { dividirNasLinhas, semLinha, type EntradaDasLinhas } from "../src/services/cenarios/linhasDoCenario.js";
import type { RegraCarregada } from "../src/services/rateios/regrasDeRateio.js";
import type { Volume } from "../src/services/resultadosLinha/basesDasLinhas.js";

const ROB = "ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO";
const MO = "CPP.MO.MAO_DE_OBRA";
const GG = "CPP.GGI.ENERGIA";
const doze = (v: number) => Array<number>(12).fill(v);
const regra = (r: Partial<RegraCarregada> & Pick<RegraCarregada, "id" | "nome" | "tipo">): RegraCarregada => ({
  escopo: "GERAL",
  origem: null,
  resultado: null,
  chave: null,
  balde: null,
  inicio: new Date("2020-01-01T00:00:00Z"),
  fim: null,
  ativo: true,
  ordem: 0,
  parametrico: [],
  fixo: [],
  fixoPorDestino: new Map(),
  ...r,
});
const volumes = (a: number, b: number): Volume[] => [
  { total: "PREFABRICADO_MATRIZ", linhaId: "A", obraId: null, quantidade: a },
  { total: "PREFABRICADO_MATRIZ", linhaId: "B", obraId: null, quantidade: b },
];
const base = (over: Partial<EntradaDasLinhas> = {}): EntradaDasLinhas => ({
  ano: 2027,
  linhas: [
    { id: "A", unidade: 1 },
    { id: "B", unidade: 1 },
  ],
  itens: [ROB, MO, GG].map((codigo) => ({ codigo, unidades: [1] })),
  diretos: new Map(),
  dados: Array.from({ length: 12 }, () => ({ volumes: volumes(10, 30), receita: [] })),
  partes: [],
  regras: [],
  regraDaConta: new Map(),
  dre: new Map(),
  ...over,
});
const valor = (r: ReturnType<typeof dividirNasLinhas>, linha: string, conta: string, mes = 0) => Math.round((r.valores.get(linha)?.get(conta)?.[mes] ?? 0) * 100) / 100;

describe("A aba Linhas dos Resultados dos analíticos (07/12/2026)", () => {
  it("o que as premissas dão a cada linha vai a ela; a soma é a DRE da unidade", () => {
    const r = dividirNasLinhas(
      base({
        diretos: new Map([
          ["A", new Map([[ROB, doze(100)]])],
          ["B", new Map([[ROB, doze(300)]])],
        ]),
        dre: new Map([[1, new Map([[ROB, doze(400)]])]]),
      }),
    );
    assert.equal(valor(r, "A", ROB), 100);
    assert.equal(valor(r, "B", ROB), 300);
    assert.deepEqual(r.semLinha, []);
  });

  it("o grupo de centros vai às linhas pela regra dele: o Fixo pelos percentuais, o Paramétrico pelos volumes", () => {
    const fixo = regra({ id: "r1", nome: "Fixo 25/75", tipo: "FIXO", fixo: [{ unidade: 1, percentual: 1, linhas: new Map([["A", 0.25], ["B", 0.75]]) }] });
    const parametrico = regra({ id: "r2", nome: "Produção", tipo: "PARAMETRICO", parametrico: [{ unidade: 1, chave: "PRODUCAO", origem: "PREFABRICADO_MATRIZ", destino: "MATRIZ" }] });
    const r = dividirNasLinhas(
      base({
        partes: [
          { unidade: 1, conta: MO, valores: doze(1000), regra: "Fixo 25/75", origem: "Grupo 1" },
          { unidade: 1, conta: GG, valores: doze(400), regra: "Produção", origem: "Grupo 2" },
        ],
        regras: [fixo, parametrico],
        dre: new Map([[1, new Map([[MO, doze(1000)], [GG, doze(400)]])]]),
      }),
    );
    assert.equal(valor(r, "A", MO), 250);
    assert.equal(valor(r, "B", MO), 750);
    // Os volumes 10 e 30: 25% e 75%.
    assert.equal(valor(r, "A", GG), 100);
    assert.equal(valor(r, "B", GG), 300);
  });

  it("sem a regra do grupo, a da conta; sem nenhuma, o volume da unidade", () => {
    const fixo = regra({ id: "r1", nome: "Só A", tipo: "FIXO", fixo: [{ unidade: 1, percentual: 1, linhas: new Map([["A", 1]]) }] });
    const r = dividirNasLinhas(
      base({
        partes: [
          { unidade: 1, conta: MO, valores: doze(800), regra: null, origem: "Grupo sem regra" },
          { unidade: 1, conta: GG, valores: doze(800), regra: null, origem: "Grupo sem regra" },
        ],
        regras: [fixo],
        regraDaConta: new Map([[MO, "r1"]]),
        dre: new Map([[1, new Map([[MO, doze(800)], [GG, doze(800)]])]]),
      }),
    );
    assert.equal(valor(r, "A", MO), 800);
    assert.equal(valor(r, "B", MO), 0);
    assert.equal(valor(r, "A", GG), 200);
    assert.equal(valor(r, "B", GG), 600);
  });

  it("os reajustes da DRE gravada seguem a proporção de cada linha; a diferença sem proporção vai pelos passos da conta", () => {
    const r = dividirNasLinhas(
      base({
        diretos: new Map([
          ["A", new Map([[ROB, doze(100)]])],
          ["B", new Map([[ROB, doze(300)]])],
        ]),
        partes: [],
        // A ROB reajustada em 5%; a mão de obra só na DRE gravada (mudou depois do último cálculo): pelo volume da unidade.
        dre: new Map([[1, new Map([[ROB, doze(420)], [MO, doze(100)]])]]),
      }),
    );
    assert.equal(valor(r, "A", ROB), 105);
    assert.equal(valor(r, "B", ROB), 315);
    assert.equal(valor(r, "A", MO), 25);
    assert.equal(valor(r, "B", MO), 75);
  });

  it("o que nenhum passo leva às linhas (sem regra, sem volume e sem receita) fica Sem Linha, com o aviso", () => {
    const r = dividirNasLinhas(
      base({
        dados: Array.from({ length: 12 }, () => ({ volumes: [], receita: [] })),
        partes: [{ unidade: 1, conta: MO, valores: doze(50), regra: null, origem: "Grupo" }],
        dre: new Map([[1, new Map([[MO, doze(50)]])]]),
      }),
    );
    assert.equal(valor(r, semLinha(1), MO), 50);
    assert.equal(valor(r, "A", MO), 0);
    assert.deepEqual(r.semLinha, [{ unidade: 1, valor: 600 }]);
  });

  it("a composição de cada valor: a premissa da linha, a regra do grupo, o volume da unidade e o ajuste à DRE gravada somam a célula", () => {
    const fixo = regra({ id: "r1", nome: "Fixo 25/75", tipo: "FIXO", fixo: [{ unidade: 1, percentual: 1, linhas: new Map([["A", 0.25], ["B", 0.75]]) }] });
    const r = dividirNasLinhas(
      base({
        diretos: new Map([["A", new Map([[MO, doze(100)]])]]),
        partes: [
          { unidade: 1, conta: MO, valores: doze(1000), regra: "Fixo 25/75", origem: "Centro de Custo: Formas" },
          { unidade: 1, conta: MO, valores: doze(400), regra: null, origem: "Centro de Custo: Pátio" },
        ],
        regras: [fixo],
        // 1.500 calculados, 1.575 gravados: 5% de reajuste.
        dre: new Map([[1, new Map([[MO, doze(1575)]])]]),
      }),
      true,
    );
    const daA = r.composicao.filter((x) => x.linhaId === "A" && x.conta === MO && x.mes === 0);
    const soma = daA.reduce((s, x) => s + x.valor, 0);
    assert.equal(Math.round(soma * 100) / 100, valor(r, "A", MO));
    const por = (passo: string) => daA.filter((x) => x.passo === passo);
    assert.equal(por("PREMISSA")[0].valor, 100);
    assert.equal(por("REGRA")[0].regra, "Fixo 25/75");
    assert.equal(por("REGRA")[0].valor, 250);
    assert.equal(por("UNIDADE")[0].valor, 100);
    assert.equal(por("UNIDADE")[0].origem, "Centro de Custo: Pátio");
    assert.equal(Math.round(por("AJUSTE")[0].valor * 100) / 100, 22.5);
    // Sem pedir a composição, ela fica vazia.
    assert.equal(dividirNasLinhas(base()).composicao.length, 0);
  });

  it("a alocação de cada parte (13/12/2026): as premissas e os grupos diretos, DIRETA; o grupo de um rateio, a chave dele; o acerto, AJUSTE", () => {
    const fixo = regra({ id: "r1", nome: "Fixo 25/75", tipo: "FIXO", fixo: [{ unidade: 1, percentual: 1, linhas: new Map([["A", 0.25], ["B", 0.75]]) }] });
    const r = dividirNasLinhas(
      base({
        diretos: new Map([["A", new Map([[MO, doze(100)]])]]),
        partes: [
          { unidade: 1, conta: MO, valores: doze(1000), regra: "Fixo 25/75", origem: "Centro de Custo: Armadura", rateio: "ARMADURA" },
          { unidade: 1, conta: MO, valores: doze(400), regra: null, origem: "Centro de Custo: Pátio" },
        ],
        regras: [fixo],
        dre: new Map([[1, new Map([[MO, doze(1575)]])]]),
      }),
      true,
    );
    const daA = r.composicao.filter((x) => x.linhaId === "A" && x.conta === MO && x.mes === 0);
    const de = (origem: string) => daA.filter((x) => x.origem === origem).map((x) => x.alocacao);
    assert.deepEqual(de("Premissas da Linha"), ["DIRETA"]);
    assert.deepEqual(de("Centro de Custo: Armadura"), ["ARMADURA"]);
    assert.deepEqual(de("Centro de Custo: Pátio"), ["DIRETA"]);
    assert.deepEqual([...new Set(daA.filter((x) => x.passo === "AJUSTE").map((x) => x.alocacao))], ["AJUSTE"]);
    // A soma das seções é a célula.
    assert.equal(Math.round(daA.reduce((s, x) => s + x.valor, 0) * 100) / 100, valor(r, "A", MO));
  });

  it("a aba Linhas está no catálogo da tela Resultados dos analíticos (não nos sintéticos)", () => {
    assert.equal(chaveValida("cenarios_analiticos_resultados.linhas"), true);
    assert.equal(chaveValida("cenarios_resultados.linhas"), false);
  });
});
