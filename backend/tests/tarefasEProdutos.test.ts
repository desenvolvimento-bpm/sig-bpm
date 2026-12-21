import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { produtosDasPecas, tarefasDasLinhas } from "../src/services/cadastros/consultasDeTarefasEProdutos.js";
import { FONTES_PLANNIX } from "../src/services/importacoes/plannix/fontesPlannix.js";

// As consultas das abas Tarefas (o TOTVS RM) e Produtos (o Plannix) de Cadastros Gerais › Controladoria (18/12/2026).
describe("Consultar RM das Tarefas", () => {
  it("só os centros de obra, uma tarefa por nome (sem diferença de maiúsculas e espaços), com as requisições, as notas, o valor e os centros", () => {
    const r = tarefasDasLinhas([
      { tipo: "REQUISICOES", linha: { CENTRO_CUSTO: "1.98.0012", NOME_TAREFA: "pilar", VLR_TOTAL: "100.5" } },
      { tipo: "NOTAS_FISCAIS", linha: { CENTRO_CUSTO: "1.99.0300", NOME_TAREFA: "  PILAR ", VLR_TOTAL: "50" } },
      { tipo: "REQUISICOES", linha: { CENTRO_CUSTO: "1.98.0012", NOME_TAREFA: "Bloco  /  Sapata", VLR_TOTAL: "10" } },
      { tipo: "REQUISICOES", linha: { CENTRO_CUSTO: "1.98.0012", NOME_TAREFA: "", VLR_TOTAL: "7" } },
      // Fora dos centros de obra: não pede tarefa.
      { tipo: "REQUISICOES", linha: { CENTRO_CUSTO: "1.01.0001", NOME_TAREFA: "ADMINISTRATIVO", VLR_TOTAL: "999" } },
    ]);
    assert.equal(r.deObra, 4);
    assert.equal(r.semTarefa, 1);
    assert.deepEqual(r.tarefas, [
      { tarefa: "PILAR", requisicoes: 1, notas: 1, valor: 150.5, centros: 2 },
      { tarefa: "BLOCO / SAPATA", requisicoes: 1, notas: 0, valor: 10, centros: 1 },
    ]);
  });
});

describe("Consultar Plannix dos Produtos", () => {
  it("as peças que a importação leria (as regras de cada rota), um produto por nome, com as peças de cada lista, o volume e as unidades", () => {
    const producao = FONTES_PLANNIX.PRODUCAO.separar(
      [
        { siglaObra: "G1", Unidade: "Unidade 01", Data: "2026-11-10T07:00:00", FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "1", produto: "Tesoura Metálica", volume: 0.5 },
        { siglaObra: "G1", Unidade: "Unidade 01", Data: "2026-11-10T07:00:00", FaseProducao: "ARMAÇÃO", status: "Liberado", codigoControle: "2", produto: "TESOURA METALICA", volume: 0.5 },
        { siglaObra: "G1", Unidade: "Unidade 02", Data: "2026-11-11T07:00:00", FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "3", produto: "", volume: 1 },
      ],
      "2026-11",
      new Map(),
    ).linhas;
    const montagem = FONTES_PLANNIX.MONTAGEM.separar(
      [{ siglaObra: "G1", Data: "2026-11-12T07:00:00", codigoControle: "1", produto: "TESOURA  METALICA", volume: 0.5 }],
      "2026-11",
      new Map(),
    ).linhas;
    const r = produtosDasPecas([...producao.map((linha) => ({ tipo: "PRODUCAO" as const, linha })), ...montagem.map((linha) => ({ tipo: "MONTAGEM" as const, linha }))]);
    assert.equal(r.semProduto, 1);
    assert.deepEqual(r.produtos, [{ produto: "TESOURA METÁLICA", pecas: { PROJETO: 0, PRODUCAO: 1, EXPEDICAO: 0, MONTAGEM: 1 }, volume: 1, unidades: ["Unidade 01"] }]);
  });
});
