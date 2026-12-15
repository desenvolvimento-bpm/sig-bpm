import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { anoDoExercicio, comExercicio, comOExercicio, exercicioDoContexto, padraoEntre, vigenciaForaDoExercicio } from "../src/lib/exercicio.js";
import { vigenciaDaSituacao, valeNoMes } from "../src/services/volumes/vigenciasRateio.js";

/** Os Exercícios dos Cadastros Gerais (14/12/2026, pedido do Adão): as regras puras de lib/exercicio.ts e a vigência das regras de rateio. */
describe("os Exercícios dos Cadastros Gerais (14/12/2026)", () => {
  it("o exercício padrão: o do ano de hoje; senão, o último antes dele; senão, o primeiro", () => {
    assert.equal(padraoEntre([2026, 2027], 2026), 2026);
    assert.equal(padraoEntre([2026, 2027], 2028), 2027);
    assert.equal(padraoEntre([2026], 2025), 2026);
    assert.equal(padraoEntre([], 2026), null);
  });

  it("o ano de um exercício: quatro algarismos", () => {
    assert.equal(anoDoExercicio("2027"), 2027);
    assert.equal(anoDoExercicio(2026), 2026);
    assert.equal(anoDoExercicio("27"), null);
    assert.equal(anoDoExercicio("2027-01"), null);
    assert.equal(anoDoExercicio(undefined), null);
  });

  it("o filtro: põe o exercício, menos na consulta pelo id (a não ser nos indicadores), pelo exercício ou pela identidade", () => {
    assert.deepEqual(comOExercicio(undefined, 2027), { exercicio: 2027 });
    assert.deepEqual(comOExercicio({ ativo: true }, 2027), { ativo: true, exercicio: 2027 });
    assert.deepEqual(comOExercicio({ id: "x" }, 2027), { id: "x" });
    assert.deepEqual(comOExercicio({ id: "x" }, 2027, true), { id: "x", exercicio: 2027 });
    assert.deepEqual(comOExercicio({ exercicio: 2026 }, 2027), { exercicio: 2026 });
    assert.deepEqual(comOExercicio({ identidade: "y" }, 2027), { identidade: "y" });
  });

  it("o contexto: o exercício vale dentro de comExercicio, também depois de um await", async () => {
    assert.equal(exercicioDoContexto(), null);
    const visto = await comExercicio(2027, async () => {
      await new Promise((r) => setTimeout(r, 5));
      return exercicioDoContexto();
    });
    assert.equal(visto, 2027);
    assert.equal(exercicioDoContexto(), null);
  });

  it("a vigência das reclassificações e das redistribuições: os meses dentro do exercício (o Até em branco vale até dezembro)", () => {
    const mes = (a: number, m: number) => new Date(Date.UTC(a, m - 1, 1));
    assert.equal(vigenciaForaDoExercicio(mes(2026, 6), null, 2026), null);
    assert.equal(vigenciaForaDoExercicio(mes(2026, 6), mes(2026, 12), 2026), null);
    assert.ok(vigenciaForaDoExercicio(mes(2025, 12), null, 2026)?.startsWith("A vigência começa em 12/2025, fora do exercício 2026"));
    assert.ok(vigenciaForaDoExercicio(mes(2026, 6), mes(2027, 3), 2026)?.startsWith("A vigência termina em 03/2027, fora do exercício 2026"));
  });

  it("a vigência das Regras de Rateio pela situação: a ativa vale em todos os meses, a inativa em nenhum", () => {
    for (const [ano, m] of [[2026, 1], [2027, 12], [2030, 6]]) {
      assert.equal(valeNoMes(vigenciaDaSituacao(true), ano, m), true);
      assert.equal(valeNoMes(vigenciaDaSituacao(false), ano, m), false);
    }
  });
});
