import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { permissoesDasRotas } from "../src/services/acesso/acesso.js";
import { chaveValida } from "../src/services/acesso/telas.js";

// Desde 07/12/2026 (a Reformulação dos Indicadores): a tela Totais é o Painel de Bordo do mês (a chave totais, com Variações e uma aba
// por tipo de indicador); os Rateios e as Linhas são abas da tela Resultados (dre.rateios e dre.linhas).
describe("Fechamento Mensal: o Painel de Bordo, as Prévias e as abas Rateios e Linhas de Resultados (07/12/2026)", () => {
  const matriz = ["totais", "totais.resultados", "totais.operacao", "previas", "previas.receita", "previas.estoque", "dre", "dre.rateios", "dre.linhas", "dre.consolidado"].map((chave) => ({
    chave,
    acao: "EDITAR" as const,
  }));

  it("as chaves antigas saem do catálogo; as abas novas entram", () => {
    for (const c of ["indicadores_mes", "rateios", "receita", "estoque", "totais.indicadores", "totais.rateios", "linhas_mes"]) assert.ok(!chaveValida(c), c);
    for (const c of ["totais", "totais.variacoes", "totais.resultados", "totais.performance", "totais.eficiencia", "totais.operacao", "totais.precificacao", "previas", "previas.receita", "previas.estoque", "dre", "dre.rateios", "dre.linhas"]) {
      assert.ok(chaveValida(c), c);
    }
  });

  it("sem recorte, as abas valem como as marcadas (Ler e Editar)", () => {
    const sem = permissoesDasRotas(matriz, { recorteSetor: false, recorteDepartamento: false });
    for (const p of ["totais.resultados:ler", "totais.operacao:ler", "dre.rateios:editar", "dre.linhas:editar", "previas.receita:editar", "previas.estoque:editar"]) assert.ok(sem.includes(p), p);
    assert.ok(!sem.includes("totais.performance:ler"));
  });

  it("com o recorte por departamento ou por centro, fica o Painel de Bordo; saem os Rateios, as Linhas e as Prévias", () => {
    for (const recorte of [{ recorteDepartamento: true }, { recorteDepartamento: false, recorteCentro: true }]) {
      const com = permissoesDasRotas(matriz, { recorteSetor: false, ...recorte });
      for (const p of ["totais:ler", "totais.resultados:ler", "dre.consolidado:ler"]) assert.ok(com.includes(p), p);
      for (const p of ["dre.rateios:ler", "dre.linhas:ler", "previas:ler", "previas.receita:ler", "previas.estoque:ler"]) assert.ok(!com.includes(p), p);
    }
  });

  it("a aba só vale com a tela lida", () => {
    const soAba = permissoesDasRotas([{ chave: "dre.rateios", acao: "LER" }], { recorteSetor: false, recorteDepartamento: false });
    assert.ok(!soAba.includes("dre.rateios:ler"));
  });
});
