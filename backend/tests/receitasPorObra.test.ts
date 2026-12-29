import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { liquidasDaObra, nomeDaColuna } from "../src/services/relatorios/receitasPorObra.js";

const RBPF = "ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO";
const RBM = "ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM";
const IMPOSTOS = "IRB.IO.IMPOSTOS_OPERACIONAIS";
const valor = (m: Map<string, number>, c: string) => Math.round((m.get(c) ?? 0) * 100) / 100;

describe("a aba Receitas por Obra da tela Resultados (28/12/2026)", () => {
  it("a receita líquida de cada natureza da obra, pela regra do Realizado por Obra, somadas as linhas", () => {
    const r = liquidasDaObra(
      new Map([
        [RBPF, 1000],
        [RBM, 500],
        [IMPOSTOS, 100],
        [`${IMPOSTOS}@OBRAS`, 60],
      ]),
      [
        { natureza: "FRETE", linhaId: null, bruta: 40, liquida: 36, unidade: 1 },
        { natureza: "COMPLEMENTAR", linhaId: null, bruta: 50, liquida: 45, unidade: 3 },
      ],
    );
    assert.equal(valor(r, "ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO"), 864);
    assert.equal(valor(r, "ROL.RLF.RECEITA_LIQUIDA_DE_FRETE"), 36);
    assert.equal(valor(r, "ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM"), 395);
    assert.equal(valor(r, "ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR"), 45);
    // Só as linhas da receita líquida.
    assert.ok([...r.keys()].every((c) => c.startsWith("ROL.")));
  });

  it("a obra só com custos fica sem receita", () => {
    assert.equal(liquidasDaObra(new Map([["CPP.MOD.X", 100]]), []).size, 0);
  });

  it("o nome curto da coluna", () => {
    assert.equal(nomeDaColuna("Receita Líquida do Pré-Fabricado"), "Pré-Fabricado");
    assert.equal(nomeDaColuna("Receita Líquida de Frete"), "Frete");
    assert.equal(nomeDaColuna("Receita Líquida Complementar"), "Complementar");
    assert.equal(nomeDaColuna("Receita Líquida de Devoluções e Inventários"), "Devoluções e Inventários");
  });
});
