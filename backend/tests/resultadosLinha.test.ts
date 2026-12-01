import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { permissoesDasRotas } from "../src/services/acesso/acesso.js";
import { chaveValida } from "../src/services/acesso/telas.js";
import {
  alocar,
  chaveDoGravado,
  chaveForaDasLinhas,
  comOResto,
  fracoesDaTarefa,
  fracoesDosDocumentos,
  ligacoesDasTarefas,
  numeroDaObra,
  passoDoResto,
  porPesos,
  semLinha,
  semTarefa,
  type Passo,
} from "../src/services/resultadosLinha/alocacaoNasLinhas.js";
import { motivosDaSemTarefa } from "../src/services/resultadosLinha/divergenciasDasTarefas.js";
import { linhasDoDepartamento } from "../src/lib/linhas.js";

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

  it("em Serviços, a CSM só às linhas de montagem e a CSC só às complementares (30/11/2026)", () => {
    const servicos = ["MONTAGEM", "VEDAÇÃO", "FUNDAÇÃO", "METÁLICA", "TURN-KEY"].map((codigo) => ({ id: codigo.toLowerCase(), codigo }));
    assert.deepEqual([...linhasDoDepartamento(servicos, 3, "CSM")], ["montagem", "vedação"]);
    assert.deepEqual([...linhasDoDepartamento(servicos, 3, "CSC")], ["fundação", "metálica", "turn-key"]);
    // As despesas variáveis de venda, a todas; e as outras unidades não se dividem por departamento.
    assert.equal(linhasDoDepartamento(servicos, 3, "DVV").size, 5);
    const matriz = [{ id: "e", codigo: "ESTRUTURA" }];
    assert.deepEqual([...linhasDoDepartamento(matriz, 1, "CPP")], ["e"]);
    assert.deepEqual([...linhasDoDepartamento(matriz, 1, "CSM")], ["e"]);
  });

  it("a linha de outro departamento não recebe: o passo sem linha do departamento vale o próximo", () => {
    // A obra só tem a Montagem; o custo da CSC passa ao rateio, que tem a Fundação.
    const pode = linhasDoDepartamento([{ id: "M", codigo: "MONTAGEM" }, { id: "F", codigo: "FUNDAÇÃO" }], 3, "CSC");
    const so = (m: Map<string, number>) => new Map([...m].filter(([l]) => pode.has(l)));
    const partes = alocar(
      90,
      new Map(),
      [
        { nivel: "OBRA", pesos: () => so(new Map([["M", 24]])) },
        { nivel: "RATEIO", pesos: () => so(new Map([["M", 10], ["F", 5]])) },
      ],
      semLinha(3),
    );
    assert.deepEqual(partes, [{ linhaId: "F", nivel: "RATEIO", valor: 90 }]);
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

  it("uma linha por unidade (01/12/2026): a mesma tarefa vai à linha da unidade do custo", () => {
    const unidadeDaLinha = new Map([["E", 1], ["A", 2], ["M", 3], ["F", 3]]);
    const { naUnidade, todas } = ligacoesDasTarefas(
      [
        { filial: 1, tarefa: "PRÉ-FABRICADO", linhaId: "E" },
        { filial: 2, tarefa: "PRÉ-FABRICADO", linhaId: "A" },
        { filial: null, tarefa: "Pré-Fabricado", linhaId: "M" },
        { filial: null, tarefa: "VERBA IN-LOCO", linhaId: "F" },
        { filial: null, tarefa: "INATIVA", linhaId: "fora-do-cadastro" },
      ],
      unidadeDaLinha,
    );
    // Na Matriz, a da filial 1; em Serviços, a de qualquer filial (a única de Serviços).
    assert.equal(naUnidade(1, " pré-fabricado ", 1), "E");
    assert.equal(naUnidade(1, "PRÉ-FABRICADO", 3), "M");
    assert.equal(naUnidade(2, "PRÉ-FABRICADO", 2), "A");
    // Sem linha na unidade: nula, mesmo com linha em outra (segue a ordem; sem regra, a divergência cita as outras).
    assert.equal(naUnidade(1, "VERBA IN-LOCO", 1), null);
    assert.deepEqual(todas(1, "VERBA IN-LOCO"), ["F"]);
    assert.deepEqual(todas(1, "PRÉ-FABRICADO"), ["E", "M"]);
    assert.deepEqual(todas(2, "PRÉ-FABRICADO"), ["A", "M"]);
    // A tarefa vazia e a linha fora do cadastro das linhas não têm linha.
    assert.equal(naUnidade(1, "", 1), null);
    assert.deepEqual(todas(1, "INATIVA"), []);
  });

  it("sem nenhum passo com pesos, o resto fica Sem Linha da unidade", () => {
    const partes = alocar(80, new Map(), [{ nivel: "RATEIO", pesos: () => new Map() }], semLinha(3));
    assert.deepEqual(partes, [{ linhaId: "SEM_LINHA|3", nivel: "SEM_LINHA", valor: 80 }]);
  });

  it("a obra sem atividade nas linhas no mês e com ela no exercício: o custo vai para a Sem Tarefa da unidade (01/12/2026)", () => {
    // Como na etapa: a obra no mês (vazia), a Sem Tarefa pela obra no exercício (com pesos), e os passos seguintes não valem.
    const fundacao = "fundacao";
    const passos = (doMes: Map<string, number>, doAno: Map<string, number>): Passo[] => [
      { nivel: "OBRA", pesos: () => doMes },
      { nivel: "SEM_TAREFA", pesos: () => (doAno.size ? new Map([[semTarefa(3), 1]]) : null) },
      { nivel: "RATEIO", pesos: () => new Map([["metalica", 1]]) },
    ];
    const tarefa = new Map([[fundacao, 0.6]]);
    const partes = alocar(1000, tarefa, passos(new Map(), new Map([["turnkey", 18]])), semLinha(3));
    assert.deepEqual(partes, [
      { linhaId: fundacao, nivel: "TAREFA", valor: 600 },
      { linhaId: "SEM_TAREFA|3", nivel: "SEM_TAREFA", valor: 400 },
    ]);
    // Com a atividade no mês, a obra leva o resto; sem a do mês e a do exercício, vale o passo seguinte, como antes.
    assert.deepEqual(alocar(1000, new Map(), passos(new Map([["fundacao", 5]]), new Map([["turnkey", 18]])), semLinha(3)), [{ linhaId: fundacao, nivel: "OBRA", valor: 1000 }]);
    assert.deepEqual(alocar(1000, new Map(), passos(new Map(), new Map()), semLinha(3)), [{ linhaId: "metalica", nivel: "RATEIO", valor: 1000 }]);
  });

  it("a Sem Tarefa e a Sem Linha gravadas com a linha nula, separadas pela marca (01/12/2026)", () => {
    assert.deepEqual(chaveForaDasLinhas(semTarefa(2)), { unidade: 2, semTarefa: true });
    assert.deepEqual(chaveForaDasLinhas(semLinha(1)), { unidade: 1, semTarefa: false });
    assert.equal(chaveForaDasLinhas("3f2c0e5a-0000-4000-8000-000000000000"), null);
    assert.equal(chaveDoGravado({ linhaId: null, unidade: 3, semTarefa: true }), "SEM_TAREFA|3");
    assert.equal(chaveDoGravado({ linhaId: null, unidade: 3, semTarefa: false }), "SEM_LINHA|3");
    assert.equal(chaveDoGravado({ linhaId: "x", unidade: 3, semTarefa: false }), "x");
  });

  it("os motivos da divergência da Sem Tarefa: as tarefas sem linha, a tarefa vazia e o lançamento sem documento (01/12/2026)", () => {
    const nome = (id: string) => (id === "estrutura" ? "Estrutura (Matriz)" : null);
    assert.deepEqual(motivosDaSemTarefa({ tarefas: [{ tarefa: "VIGA", linhaIds: ["estrutura"] }, { tarefa: "NOVA", linhaIds: [] }], vazia: 4600, semDocumento: true }, nome), [
      "tarefa VIGA ligada a Estrutura (Matriz)",
      "tarefa NOVA sem correspondência",
      "documentos com a tarefa vazia",
      "lançamento sem documento no mês",
    ]);
    assert.deepEqual(motivosDaSemTarefa({ tarefas: [], vazia: 0, semDocumento: false }, nome), ["sem tarefa"]);
  });

  it("o número da obra, do código da obra ou do centro de obra", () => {
    assert.equal(numeroDaObra("G829003"), "829003");
    assert.equal(numeroDaObra("1.98.00829003"), "829003");
    assert.equal(numeroDaObra("1.98.00003171"), "3171");
    assert.equal(numeroDaObra("3171"), "3171");
  });

  it("as linhas juntam todos os departamentos: fora do recorte por departamento e por centro de custo", () => {
    const matriz = ["relatorio_resultados", "relatorio_resultados.linhas", "linhas_mes"].map((chave) => ({ chave, acao: "EDITAR" as const }));
    const sem = permissoesDasRotas(matriz, { recorteSetor: false, recorteDepartamento: false });
    for (const p of ["relatorio_resultados.linhas:ler", "linhas_mes:ler", "linhas_mes:editar"]) assert.ok(sem.includes(p), p);
    for (const recorte of [{ recorteDepartamento: true }, { recorteDepartamento: false, recorteCentro: true }]) {
      const com = permissoesDasRotas(matriz, { recorteSetor: false, ...recorte });
      assert.ok(com.includes("relatorio_resultados:ler"));
      for (const p of ["relatorio_resultados.linhas:ler", "linhas_mes:ler"]) assert.ok(!com.includes(p), p);
    }
  });

  it("os Rateios das Linhas ficam fora da tela (27/10/2026): fora do catálogo, nenhuma matriz os alcança", () => {
    for (const c of ["relatorio_resultados.rateios_obras", "relatorio_resultados.rateios_linhas"]) assert.ok(!chaveValida(c), c);
    const matriz = ["relatorio_resultados", "relatorio_resultados.rateios_linhas"].map((chave) => ({ chave, acao: "EDITAR" as const }));
    assert.ok(!permissoesDasRotas(matriz, { recorteSetor: false, recorteDepartamento: false }).includes("relatorio_resultados.rateios_linhas:ler"));
  });
});
