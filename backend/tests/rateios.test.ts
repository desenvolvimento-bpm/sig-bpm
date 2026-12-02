import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEFINICOES } from "../src/services/cadastros/edicao/definicoesCadastros.js";
import { baldeDosItens, pesosDaRegra, regraNoMes, semEfeitoNaDRE, semTarefaNoMes, type RegraCarregada } from "../src/services/rateios/regrasDeRateio.js";

const regra = (x: Partial<RegraCarregada>): RegraCarregada => ({
  id: "r",
  nome: "R",
  escopo: "GERAL",
  tipo: "PARAMETRICO",
  origem: null,
  resultado: null,
  chave: null,
  balde: null,
  inicio: new Date(Date.UTC(2026, 0, 1)),
  fim: null,
  ativo: true,
  ordem: 0,
  parametrico: [],
  fixo: [],
  fixoPorDestino: new Map(),
  ...x,
});
const unidadeDaLinha = new Map([
  ["estrutura", 1],
  ["alveolares", 2],
  ["estacas", 2],
  ["montagem", 3],
  ["fundacao", 3],
]);
const dados = {
  volumes: [
    { total: "PREFABRICADO_FILIAL" as const, linhaId: "alveolares", obraId: null, quantidade: 300 },
    { total: "PREFABRICADO_FILIAL" as const, linhaId: "estacas", obraId: null, quantidade: 100 },
    { total: "ACOMPANHAMENTO_MONTAGEM" as const, linhaId: "montagem", obraId: null, quantidade: 20 },
    { total: "ACOMPANHAMENTO_COMPLEMENTAR" as const, linhaId: "fundacao", obraId: null, quantidade: 10 },
  ],
  receita: [
    { natureza: "PRE_FABRICADO", unidade: 2, linhaId: "alveolares", obraCodigo: null, bruta: 900, liquida: 800 },
    { natureza: "PRE_FABRICADO", unidade: 2, linhaId: "estacas", obraCodigo: null, bruta: 100, liquida: 50 },
    { natureza: "DEVOLUCOES_INVENTARIOS", unidade: 2, linhaId: "estacas", obraCodigo: null, bruta: -500, liquida: -500 },
  ],
};

describe("Regras de Rateio (02/12/2026)", () => {
  it("as duas abas no cadastro; o centro e a conta escolhem a Regra de Rateio", () => {
    assert.ok(DEFINICOES["regras-rateio"]);
    assert.ok(DEFINICOES["rateios-sem-tarefa"]);
    assert.equal(DEFINICOES.rateios, undefined);
    assert.deepEqual(DEFINICOES["rateios-sem-tarefa"].campos.map((c) => c.nome).slice(0, 3), ["nome", "origem", "tipo"]);
    for (const e of ["centros-custo", "contas-resultado"]) {
      const campos = DEFINICOES[e].campos.map((c) => c.nome);
      assert.ok(campos.includes("rateioId"), e);
      assert.ok(!campos.includes("balde"), e);
    }
  });

  it("Paramétrico: as linhas da unidade pelo volume dos destinos dela; fora da unidade, nada", () => {
    const r = regra({ parametrico: [{ unidade: 2, chave: "PRODUCAO", origem: "PREFABRICADO_FILIAL", destino: "FILIAL" }] });
    assert.deepEqual([...pesosDaRegra(r, 2, undefined, dados, unidadeDaLinha)!], [["alveolares", 300], ["estacas", 100]]);
    assert.equal(pesosDaRegra(r, 1, undefined, dados, unidadeDaLinha), null);
  });

  it("Paramétrico de chave: a parte de rateio vai só às linhas do destino dela (Montagem ou Complementar)", () => {
    const r = regra({
      chave: "ACOMPANHAMENTO",
      parametrico: [
        { unidade: 3, chave: "ACOMPANHAMENTO", origem: "ACOMPANHAMENTO_MONTAGEM", destino: "MONTAGEM" },
        { unidade: 3, chave: "ACOMPANHAMENTO", origem: "ACOMPANHAMENTO_COMPLEMENTAR", destino: "COMPLEMENTAR" },
      ],
    });
    assert.deepEqual([...pesosDaRegra(r, 3, "COMPLEMENTAR", dados, unidadeDaLinha)!], [["fundacao", 10]]);
    assert.deepEqual([...pesosDaRegra(r, 3, undefined, dados, unidadeDaLinha)!].sort(), [["fundacao", 10], ["montagem", 20]]);
  });

  it("Resultados: a receita de cada linha (sem as devoluções); Fixo: os percentuais; Unidade: nada (vale a tarefa)", () => {
    assert.deepEqual([...pesosDaRegra(regra({ tipo: "RESULTADOS", resultado: "RECEITA_LIQUIDA" }), 2, undefined, dados, unidadeDaLinha)!], [["alveolares", 800], ["estacas", 50]]);
    assert.equal(pesosDaRegra(regra({ tipo: "RESULTADOS", resultado: "RECEITA_BRUTA" }), 4, undefined, dados, unidadeDaLinha), null);
    const fixo = regra({ tipo: "FIXO", fixo: [{ unidade: 2, percentual: 1, linhas: new Map([["alveolares", 0.7], ["estacas", 0.3]]) }] });
    assert.deepEqual([...pesosDaRegra(fixo, 2, undefined, dados, unidadeDaLinha)!], [["alveolares", 0.7], ["estacas", 0.3]]);
    assert.equal(pesosDaRegra(regra({ tipo: "UNIDADE" }), 2, undefined, dados, unidadeDaLinha), null);
  });

  it("o destino na DRE: uma unidade só tem balde; várias unidades e Resultados ainda não", () => {
    assert.equal(baldeDosItens("UNIDADE", [], []), "UNIDADE");
    assert.equal(baldeDosItens("PARAMETRICO", [{ unidade: 1, origem: "PREFABRICADO_MATRIZ" }], []), "MATRIZ");
    assert.equal(baldeDosItens("PARAMETRICO", [{ unidade: 3, origem: "ACOMPANHAMENTO_MONTAGEM" }], []), "OBRAS");
    assert.equal(baldeDosItens("PARAMETRICO", [{ unidade: 1, origem: "PREFABRICADO_MATRIZ" }, { unidade: 2, origem: "PREFABRICADO_FILIAL" }], []), null);
    assert.equal(baldeDosItens("FIXO", [], [{ unidade: 3, percentual: 100, linhas: [{ codigo: "MONTAGEM", percentual: 100 }] }]), "OBRAS");
    assert.equal(baldeDosItens("FIXO", [], [{ unidade: 3, percentual: 100, linhas: [{ codigo: "FUNDAÇÃO", percentual: 100 }] }]), "COMPLEMENTAR");
    assert.equal(baldeDosItens("FIXO", [], [{ unidade: 4, percentual: 100, linhas: [] }]), "DESPESAS");
    assert.equal(baldeDosItens("RESULTADOS", [], []), null);
    assert.ok(semEfeitoNaDRE({ escopo: "GERAL", balde: null }));
    assert.equal(semEfeitoNaDRE({ escopo: "SEM_TAREFA", balde: null }), null);
  });

  it("a regra no mês: a de chave segue a da chave vigente; o Rateio sem Tarefa pela Origem", () => {
    const de2026 = regra({ id: "p26", chave: "PRODUCAO", fim: new Date(Date.UTC(2026, 11, 31)) });
    const de2027 = regra({ id: "p27", chave: "PRODUCAO", tipo: "FIXO", inicio: new Date(Date.UTC(2027, 0, 1)) });
    const matriz = regra({ id: "m", fim: new Date(Date.UTC(2026, 5, 30)) });
    const semTarefa = regra({ id: "s", escopo: "SEM_TAREFA", origem: "SERVICOS" });
    const regras = [de2026, de2027, matriz, semTarefa];
    assert.equal(regraNoMes(regras, "p26", 2026, 5)?.id, "p26");
    assert.equal(regraNoMes(regras, "p26", 2027, 1)?.id, "p27");
    assert.equal(regraNoMes(regras, "m", 2026, 6)?.id, "m");
    assert.equal(regraNoMes(regras, "m", 2026, 7), null);
    assert.equal(semTarefaNoMes(regras, "SERVICOS", 2026, 3)?.id, "s");
    assert.equal(semTarefaNoMes(regras, "PRODUCAO", 2026, 3), null);
  });
});
