import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cenariosEscolhidosAgora } from "../src/services/analisesGerenciais/comparativosResultadosService.js";
import { cenariosParaEscolha, estaCongelado, marcadosParaEscolha, recusaDoNaoCongelado } from "../src/services/cenarios/cenariosCongelados.js";

const congelado = new Date("2026-12-01T12:00:00Z");
const cenarios = [
  { id: "a", nome: "Orçamento Empresarial", versao: 1, marcacao: "ORCAMENTO_EMPRESARIAL" as const, versaoSalvaEm: congelado },
  { id: "b", nome: "Resultados Realizados", versao: 0, marcacao: "RESULTADOS_ANTERIORES" as const, versaoSalvaEm: null },
  { id: "c", nome: "Projeção de Resultados", versao: 0, marcacao: null, versaoSalvaEm: congelado },
  { id: "d", nome: "Teste", versao: 2, marcacao: null, versaoSalvaEm: null },
];

describe("só os cenários congelados nas listas de escolha (08/12/2026)", () => {
  it("o congelado é o que tem a versão congelada (Congelar Versão)", () => {
    assert.equal(estaCongelado(cenarios[0]), true);
    assert.equal(estaCongelado(cenarios[1]), false);
  });

  it("a lista traz os congelados e os já escolhidos, na ordem em que vieram", () => {
    assert.deepEqual(
      cenariosParaEscolha(cenarios).map((c) => c.id),
      ["a", "c"],
    );
    assert.deepEqual(
      cenariosParaEscolha(cenarios, ["d", null, undefined]).map((c) => c.id),
      ["a", "c", "d"],
    );
  });

  it("pela marcação: os congelados e os das marcações já escolhidas", () => {
    assert.deepEqual(
      marcadosParaEscolha(cenarios).map((c) => c.id),
      ["a", "c"],
    );
    assert.deepEqual(
      marcadosParaEscolha(cenarios, ["RESULTADOS_ANTERIORES"]).map((c) => c.id),
      ["a", "b", "c"],
    );
    // A marcação de outro cenário não traz o não congelado sem marcação.
    assert.deepEqual(
      marcadosParaEscolha(cenarios, ["PREVISAO", null]).map((c) => c.id),
      ["a", "c"],
    );
  });

  it("a escolha nova de um não congelado é recusada, com a versão e o caminho do Congelar Versão", () => {
    assert.equal(recusaDoNaoCongelado(cenarios[0]), null);
    const recusa = recusaDoNaoCongelado(cenarios[3]);
    assert.ok(recusa?.startsWith("A VER02 do cenário Teste não está congelada"));
    assert.ok(recusa?.includes("Congelar Versão, em Configurações / Cenário"));
  });
});

describe("os Comparativos de Resultados: o que conta como escolha nova (08/12/2026)", () => {
  it("os cenários já gravados no comparativo se regravam; os outros são escolhas novas", () => {
    const gravadas = [
      { tipo: "REALIZADO" as const, ano: 2026 },
      { tipo: "CENARIO" as const, cenarioId: "b" },
    ];
    // Regravar as mesmas escolhas (também em outra posição): nenhuma nova.
    assert.deepEqual(cenariosEscolhidosAgora([{ tipo: "CENARIO", cenarioId: "b" }, { tipo: "REALIZADO", ano: 2026 }], gravadas), []);
    // Um cenário a mais: só ele é novo (o realizado nunca entra na conferência).
    assert.deepEqual(cenariosEscolhidosAgora([{ tipo: "REALIZADO", ano: 2025 }, { tipo: "CENARIO", cenarioId: "b" }, { tipo: "CENARIO", cenarioId: "d" }], gravadas), ["d"]);
    // No Novo Comparativo, nada está gravado.
    assert.deepEqual(cenariosEscolhidosAgora([{ tipo: "CENARIO", cenarioId: "b" }, { tipo: "CENARIO", cenarioId: "d" }], []), ["b", "d"]);
  });
});
