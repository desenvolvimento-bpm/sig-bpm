import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { permissoesDasRotas } from "../src/services/acesso/acesso.js";
import { chaveValida } from "../src/services/acesso/telas.js";
import {
  alocar,
  chaveDoGravado,
  comOResto,
  fracoesDaTarefa,
  fracoesDosDocumentos,
  colunaDoCusto,
  ligacoesDasTarefas,
  numeroDaObra,
  passoDoResto,
  porPesos,
  semLinha,
  unidadeDaSemLinha,
  type Passo,
} from "../src/services/resultadosLinha/alocacaoNasLinhas.js";
import { motivosDaSemTarefa, parteDasTarefas } from "../src/services/resultadosLinha/divergenciasDasTarefas.js";
import { itensDoTotal, type LinhaDRE } from "../src/services/resultadosLinha/resultadosLinhaService.js";

const soma = (xs: Array<{ valor: number }>) => xs.reduce((s, x) => s + x.valor, 0);

describe("Resultados por Linha (26/10/2026)", () => {
  it("divide pelos pesos, na proporção", () => {
    assert.deepEqual(porPesos(100, new Map([["A", 3], ["B", 1]])), [["A", 75], ["B", 25]]);
    assert.deepEqual(porPesos(100, new Map()), []);
  });

  it("a tarefa explica só a parte dos documentos (sobre o maior entre o balancete e os documentos)", () => {
    // Balancete 100, documentos com tarefa 40 (A) e 20 (B), sem tarefa 10: A fica com 40%, B com 20%.
    assert.deepEqual([...fracoesDaTarefa(100, new Map([["A", 40], ["B", 20]]), 10)], [["A", 0.4], ["B", 0.2]]);
    // Documentos maiores que o balancete: sobre os documentos (60 + 60 = 120).
    assert.deepEqual([...fracoesDaTarefa(100, new Map([["A", 60]]), 60)], [["A", 0.5]]);
    // Sem valor positivo no balancete ou nos documentos com tarefa, nenhuma.
    assert.equal(fracoesDaTarefa(-50, new Map([["A", 40]]), 0).size, 0);
    assert.equal(fracoesDaTarefa(100, new Map([["A", -5]]), 0).size, 0);
  });

  it("a ordem: a tarefa, depois o primeiro passo com pesos; nada se perde", () => {
    const vazio: Passo = { nivel: "CENTRO", pesos: () => null };
    const obra: Passo = { nivel: "OBRA", pesos: () => new Map([["A", 1], ["C", 1]]) };
    const unidade: Passo = { nivel: "UNIDADE", pesos: () => new Map([["B", 1]]) };
    const partes = alocar(200, new Map([["A", 0.25]]), [vazio, obra, unidade], semLinha(1));
    assert.deepEqual(partes, [
      { linhaId: "A", nivel: "TAREFA", valor: 50 },
      { linhaId: "A", nivel: "OBRA", valor: 75 },
      { linhaId: "C", nivel: "OBRA", valor: 75 },
    ]);
    assert.equal(soma(partes), 200);
  });

  it("a receita de montagem (30/11/2026): a Vedação com as medições dela, a Montagem com o resto", () => {
    // A DRE 1.000; medições: Montagem 700, Vedação 200 e 50 sem linha. A Vedação fica com 200, a Montagem com 800.
    assert.deepEqual(comOResto(1000, new Map([["M", 700], ["V", 200], [semLinha(3), 50]]), "M", semLinha(3)), [
      { linhaId: "V", nivel: "RECEITA", valor: 200 },
      { linhaId: "M", nivel: "RECEITA", valor: 800 },
    ]);
    // A DRE negativa (o balancete abaixo das complementares): a Vedação continua com as medições, e a Montagem fica com o negativo.
    assert.deepEqual(comOResto(-100, new Map([["M", 500], ["V", 300]]), "M", semLinha(3)), [
      { linhaId: "V", nivel: "RECEITA", valor: 300 },
      { linhaId: "M", nivel: "RECEITA", valor: -400 },
    ]);
    // Sem medições da Vedação, tudo na Montagem.
    assert.deepEqual(comOResto(50, new Map([["M", 40]]), "M", semLinha(3)), [{ linhaId: "M", nivel: "RECEITA", valor: 50 }]);
  });

  it("a tarefa sem linha na unidade segue a ordem (01/12/2026); a base das divergências é a dos documentos", () => {
    // Balancete 100; documentos: 40 da linha A e 80 sem linha na unidade (a tarefa vazia e a sem linha). A fica com 40 de 120;
    // o resto segue a ordem.
    const f = fracoesDosDocumentos(100, new Map([["A", 40]]), 80);
    assert.deepEqual([...f.linhas], [["A", 40 / 120]]);
    assert.equal(f.base, 120);
    // Só documentos sem linha: nenhuma fração, mas a base fica (a parte de cada tarefa nas divergências).
    const so = fracoesDosDocumentos(100, new Map(), 30);
    assert.equal(so.linhas.size, 0);
    assert.equal(so.base, 100);
    // Sem valor positivo no balancete, base zero.
    assert.equal(fracoesDosDocumentos(-10, new Map([["A", 5]]), 5).base, 0);
    // O passo que levou o resto: o volume da unidade, a Sem Linha ou nenhum (a tarefa levou tudo).
    const pelaUnidade = alocar(200, f.linhas, [{ nivel: "RATEIO", pesos: () => null }, { nivel: "UNIDADE", pesos: () => new Map([["B", 1]]) }], semLinha(1));
    assert.equal(passoDoResto(pelaUnidade), "UNIDADE");
    assert.equal(soma(pelaUnidade), 200);
    assert.equal(passoDoResto(alocar(50, new Map(), [{ nivel: "RATEIO", pesos: () => new Map() }], semLinha(2))), "SEM_LINHA");
    assert.equal(passoDoResto(alocar(50, new Map(), [{ nivel: "RATEIO", pesos: () => new Map([["C", 1]]) }], semLinha(2))), "RATEIO");
    assert.equal(passoDoResto(alocar(50, new Map([["A", 1]]), [], semLinha(2))), null);
  });

  it("a Correspondência por coluna (02/12/2026): a tarefa vai à linha da coluna do custo (a unidade e o departamento)", () => {
    const { naColuna, todas } = ligacoesDasTarefas([
      { coluna: "PRODUCAO_MATRIZ", tarefa: "PRÉ-FABRICADO", linhaId: "E" },
      { coluna: "PRODUCAO_FILIAL", tarefa: "PRÉ-FABRICADO", linhaId: "A" },
      { coluna: "SERVICOS", tarefa: "Pré-Fabricado", linhaId: "M" },
      { coluna: "SERVICOS", tarefa: "VERBA IN-LOCO", linhaId: "F" },
      { coluna: "DVV_SERVICOS", tarefa: "VERBA IN-LOCO", linhaId: "F" },
    ]);
    assert.equal(naColuna(" pré-fabricado ", "PRODUCAO_MATRIZ"), "E");
    assert.equal(naColuna("PRÉ-FABRICADO", "SERVICOS"), "M");
    assert.equal(naColuna("PRÉ-FABRICADO", "PRODUCAO_FILIAL"), "A");
    // Sem linha na coluna: nula, mesmo com linha em outra (a divergência cita as outras).
    assert.equal(naColuna("VERBA IN-LOCO", "PRODUCAO_MATRIZ"), null);
    assert.equal(naColuna("PRÉ-FABRICADO", "DVV_MATRIZ"), null);
    assert.deepEqual(todas("VERBA IN-LOCO"), ["F"]);
    assert.deepEqual(todas("PRÉ-FABRICADO"), ["E", "A", "M"]);
    assert.equal(naColuna("", "SERVICOS"), null);
    assert.equal(naColuna("PRÉ-FABRICADO", null), null);
    // A coluna do custo: a DVV da unidade; o resto, a Produção da Matriz ou da Filial ou Serviços.
    assert.equal(colunaDoCusto(1, "CPP"), "PRODUCAO_MATRIZ");
    assert.equal(colunaDoCusto(2, "DVV"), "DVV_FILIAL");
    assert.equal(colunaDoCusto(3, "DVV"), "DVV_SERVICOS");
    assert.equal(colunaDoCusto(3, "CSC"), "SERVICOS");
    assert.equal(colunaDoCusto(3, "CSM"), "SERVICOS");
    assert.equal(colunaDoCusto(4, "DA"), null);
    assert.equal(chaveDoGravado({ linhaId: null, unidade: 3 }), "SEM_LINHA|3");
    assert.equal(chaveDoGravado({ linhaId: "x", unidade: 3 }), "x");
  });

  it("a divergência da Sem Tarefa (02/12/2026): só as tarefas sem linha na coluna, na parte dos documentos delas", () => {
    const nome = (id: string) => (id === "estrutura" ? "Estrutura (Matriz)" : null);
    assert.deepEqual(motivosDaSemTarefa({ tarefas: [{ tarefa: "VIGA", linhaIds: ["estrutura"], valor: 300 }, { tarefa: "NOVA", linhaIds: [], valor: 100 }] }, nome), [
      "tarefa VIGA ligada a Estrutura (Matriz) em outras colunas",
      "tarefa NOVA sem correspondência",
    ]);
    // A parte das tarefas: os documentos delas (400) sobre os do grupo (as tarefas, a vazia 600 e o balancete sem documento 1.000).
    assert.equal(parteDasTarefas({ tarefas: [{ tarefa: "VIGA", linhaIds: [], valor: 300 }, { tarefa: "NOVA", linhaIds: [], valor: 100 }], vazia: 600, documentos: 1000, balancete: 2000 }), 0.2);
    // Só a tarefa vazia e o lançamento sem documento: nenhuma divergência.
    assert.equal(parteDasTarefas({ tarefas: [], vazia: 600, documentos: 600, balancete: 900 }), 0);
  });

  it("o número da obra, do código da obra ou do centro de obra", () => {
    assert.equal(numeroDaObra("G829003"), "829003");
    assert.equal(numeroDaObra("1.98.00829003"), "829003");
    assert.equal(numeroDaObra("1.98.00003171"), "3171");
    assert.equal(numeroDaObra("3171"), "3171");
  });

  it("a aba Linhas do mês (dre.linhas, 07/12/2026) fica fora do recorte; nos Resultados Empresariais, todas as abas valem com a tela (o recorte, nos extratos)", () => {
    // Só a tela marcada: as abas dela vêm junto (02/12/2026, pedido do Adão), com ou sem recorte.
    const matriz = ["relatorio_resultados", "dre", "dre.linhas"].map((chave) => ({ chave, acao: "EDITAR" as const }));
    const sem = permissoesDasRotas(matriz, { recorteSetor: false, recorteDepartamento: false });
    for (const p of ["relatorio_resultados.linhas:ler", "relatorio_resultados.centros:ler", "relatorio_resultados.consolidado:ler", "dre.linhas:ler", "dre.linhas:editar"]) assert.ok(sem.includes(p), p);
    for (const recorte of [{ recorteDepartamento: true }, { recorteDepartamento: false, recorteCentro: true }]) {
      const com = permissoesDasRotas(matriz, { recorteSetor: false, ...recorte });
      for (const p of ["relatorio_resultados:ler", "relatorio_resultados.linhas:ler", "relatorio_resultados.departamentos:ler", "relatorio_resultados.centros:ler"]) assert.ok(com.includes(p), p);
      assert.ok(!com.includes("dre.linhas:ler"));
    }
  });

  it("os Rateios das Linhas ficam fora dos Resultados Empresariais: são a aba Rateios por Linha das Premissas do Realizado por Obra (07/12/2026)", () => {
    for (const c of ["relatorio_resultados.rateios_obras", "relatorio_resultados.rateios_linhas"]) assert.ok(!chaveValida(c), c);
    const matriz = ["relatorio_resultados", "relatorio_resultados.rateios_linhas"].map((chave) => ({ chave, acao: "EDITAR" as const }));
    assert.ok(!permissoesDasRotas(matriz, { recorteSetor: false, recorteDepartamento: false }).includes("relatorio_resultados.rateios_linhas:ler"));
    assert.ok(chaveValida("realizado_obra_premissas.rateios_linhas"));
    const premissas = permissoesDasRotas([{ chave: "realizado_obra_premissas", acao: "LER" }], { recorteSetor: false, recorteDepartamento: true });
    assert.ok(premissas.includes("realizado_obra_premissas.rateios_linhas:ler"));
  });
});

describe("O extrato de um total das linhas (07/12/2026)", () => {
  const linha = (codigo: string, tipo: string, expressao: string | null = null): LinhaDRE =>
    ({ codigo, tipo, expressao, grupo: "", grupoSigla: codigo.split(".")[0], atribuicaoSigla: null, descricao: codigo, unidades: [1], id: codigo }) as unknown as LinhaDRE;
  const est = [
    linha("ROL.RLPF", "ITEM"),
    linha("RO.RECEITA_OPERACIONAL_LIQUIDA_ROL", "TOTAL", "ROL.RLPF"),
    linha("CPP.MOD.REMUNERACOES_CLT", "ITEM"),
    linha("CPP.MOD.ENCARGOS", "ITEM"),
    linha("CPP.MOD.MAO_DE_OBRA_DIRETA", "SUBTOTAL", "CPP.MOD.REMUNERACOES_CLT + CPP.MOD.ENCARGOS"),
    linha("CPP.MP.CIMENTO", "ITEM"),
    linha("CPP.CUSTOS_DE_PRODUCAO_CPP", "SUBTOTAL", "CPP.MOD.MAO_DE_OBRA_DIRETA + CPP.MP.CIMENTO"),
    linha("CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", "TOTAL", "CPP.CUSTOS_DE_PRODUCAO_CPP"),
    linha("MB.MARGEM_BRUTA_MB", "TOTAL", "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL - CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV"),
  ];
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));

  it("os itens de um subtotal pela expressão (os códigos dos itens não começam pelo do total)", () => {
    assert.deepEqual([...itensDoTotal("CPP.MOD.MAO_DE_OBRA_DIRETA", porCodigo)], [
      ["CPP.MOD.REMUNERACOES_CLT", 1],
      ["CPP.MOD.ENCARGOS", 1],
    ]);
    assert.deepEqual([...itensDoTotal("CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", porCodigo)].sort(), [
      ["CPP.MOD.ENCARGOS", 1],
      ["CPP.MOD.REMUNERACOES_CLT", 1],
      ["CPP.MP.CIMENTO", 1],
    ]);
  });

  it("o sinal de cada item no total (MB = ROL − CPV) e o item, ele mesmo", () => {
    const mb = itensDoTotal("MB.MARGEM_BRUTA_MB", porCodigo);
    assert.equal(mb.get("ROL.RLPF"), 1);
    assert.equal(mb.get("CPP.MP.CIMENTO"), -1);
    assert.equal(mb.get("CPP.MOD.ENCARGOS"), -1);
    assert.deepEqual([...itensDoTotal("CPP.MP.CIMENTO", porCodigo)], [["CPP.MP.CIMENTO", 1]]);
    assert.equal(itensDoTotal("NAO.EXISTE", porCodigo).size, 0);
  });
});
