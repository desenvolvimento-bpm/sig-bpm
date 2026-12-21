import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { centrosSemClassificacao, itemDaDivergencia, produtosSemClassificacao, tarefasSemClassificacao } from "../src/services/divergencias/divergenciasDeCadastro.js";
import { lerListaDoPlannix } from "../src/services/importacoes/plannix/fontesPlannix.js";

// As divergências dos itens do mês fora dos Cadastros Gerais (18/12/2026): centros de custo, tarefas e produtos sem classificação.
describe("Divergências sem classificação", () => {
  it("centro: um por código fora do cadastro (sem os de obra), com a soma dos lançamentos e a filial quando é uma só", () => {
    const r = centrosSemClassificacao([
      { codigoCentroCusto: "1.02.0099", nomeCentroCusto: "CENTRO NOVO", filial: 1, valorMovimento: 100, importacaoId: "cubo" },
      { codigoCentroCusto: "1.02.0099", nomeCentroCusto: "CENTRO NOVO", filial: 1, valorMovimento: -30.5, importacaoId: "cubo" },
      { codigoCentroCusto: "1.03.0001", nomeCentroCusto: null, filial: 1, valorMovimento: 10, importacaoId: "cubo" },
      { codigoCentroCusto: "1.03.0001", nomeCentroCusto: null, filial: 2, valorMovimento: 5, importacaoId: "cubo" },
      { codigoCentroCusto: "1.98.0012", nomeCentroCusto: "OBRA", filial: 1, valorMovimento: 999, importacaoId: "cubo" },
    ]);
    assert.deepEqual(
      r.map((c) => [c.item, c.valor, c.filial, c.descricao]),
      [
        ["1.02.0099", 69.5, 1, "Centro de custo 1.02.0099 CENTRO NOVO fora de Cadastros Gerais › Contábil › Centros de Custo: 2 lançamentos do Cubo Contábil sem classificação · Filial 1"],
        ["1.03.0001", 15, null, "Centro de custo 1.03.0001 fora de Cadastros Gerais › Contábil › Centros de Custo: 2 lançamentos do Cubo Contábil sem classificação"],
      ],
    );
    assert.equal(itemDaDivergencia({ tipo: "CENTRO_SEM_CLASSIFICACAO", codigoCentroCusto: "1.02.0099", descricao: r[0].descricao }), "1.02.0099");
  });

  it("tarefa: só os centros de obra, uma por nome (sem diferença de maiúsculas e espaços), fora da aba Tarefas, com o valor dos documentos", () => {
    const r = tarefasSemClassificacao(
      [
        { tipo: "REQUISICAO", codigoCentroCusto: "1.98.0012", nomeTarefa: "arm.  fundação", valorTotal: 100, importacaoId: "req" },
        { tipo: "NOTA", codigoCentroCusto: "1.99.0300", nomeTarefa: "ARM. FUNDAÇÃO", valorTotal: 50, importacaoId: "nf" },
        { tipo: "REQUISICAO", codigoCentroCusto: "1.98.0012", nomeTarefa: "PILAR", valorTotal: 70, importacaoId: "req" },
        { tipo: "REQUISICAO", codigoCentroCusto: "1.01.0001", nomeTarefa: "ADMINISTRATIVO", valorTotal: 5, importacaoId: "req" },
        { tipo: "REQUISICAO", codigoCentroCusto: "1.98.0012", nomeTarefa: "  ", valorTotal: 5, importacaoId: "req" },
      ],
      new Set(["PILAR"]),
    );
    assert.deepEqual(
      r.map((t) => [t.item, t.valor, t.importacaoId, t.descricao]),
      [["ARM. FUNDAÇÃO", 150, "req", "Tarefa ARM. FUNDAÇÃO fora de Cadastros Gerais › Controladoria › Tarefas: 1 requisição e 1 nota fiscal em 2 centros de obra"]],
    );
    assert.equal(itemDaDivergencia({ tipo: "TAREFA_SEM_CLASSIFICACAO", codigoCentroCusto: null, descricao: r[0].descricao }), "ARM. FUNDAÇÃO");
  });

  it("produto: as peças recusadas por estar fora da aba Produtos nas importações do Plannix, um por produto, com o volume", () => {
    const leitura = lerListaDoPlannix(
      "PRODUCAO",
      [
        { siglaObra: "G1", unidade: "Unidade 01", data: "2026-11-10T07:00:00", codigoControle: "1", produto: "Peça Nova", volume: "0.5" },
        { siglaObra: "G1", unidade: "Unidade 01", data: "2026-11-11T07:00:00", codigoControle: "2", produto: "PECA NOVA", volume: "0.25" },
      ],
      2026,
      11,
    );
    assert.ok(leitura.ok);
    const r = produtosSemClassificacao([
      { id: "prod", tipo: "PRODUCAO", rejeicoes: leitura.rejeicoes },
      // Uma recusa gravada antes de 18/12/2026 (sem o produto e o volume): o nome sai da mensagem.
      { id: "mont", tipo: "MONTAGEM", rejeicoes: [{ linha: 1, codigo: "LINHA_INVALIDA", mensagem: 'O produto "PEÇA NOVA" não está em Cadastros Gerais › Controladoria › Produtos (peça 9): inclua-o.' }] },
      // Outras recusas não contam.
      { id: "exp", tipo: "EXPEDICAO", rejeicoes: [{ linha: 1, codigo: "DATA_INVALIDA", mensagem: "Data inválida." }] },
    ]);
    assert.deepEqual(
      r.map((p) => [p.item, p.valor, p.importacaoId, p.descricao]),
      [["PECA NOVA", 0.75, "prod", "Produto PEÇA NOVA fora de Cadastros Gerais › Controladoria › Produtos na busca do Plannix: 3 peças recusadas (Produção 2, Montagem 1), 0,750 m³"]],
    );
    assert.equal(itemDaDivergencia({ tipo: "PRODUTO_SEM_CLASSIFICACAO", codigoCentroCusto: null, descricao: r[0].descricao }), "PECA NOVA");
  });
});
