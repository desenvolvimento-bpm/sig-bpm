import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { centrosDoRm, compararCentros, compararContas, contasDoRm, type CentroDoSig, type ContaDoSig } from "../src/services/cadastros/consultaRm.js";

describe("Consultar RM dos Centros de Custo (15/12/2026)", () => {
  const rm = centrosDoRm([
    { CODCOLIGADA: "1", CODCCUSTO: "1.01", NOME: "ADMINISTRATIVO", ATIVO: "T" },
    { CODCOLIGADA: "1", CODCCUSTO: "1.12.00000010", NOME: "PLANEJAMENTO E PROJETO", ATIVO: "T" },
    { CODCOLIGADA: "1", CODCCUSTO: "1.16.00000001", NOME: "SUPORTE INTERNO", ATIVO: "F" },
    { CODCOLIGADA: "1", CODCCUSTO: "1.18.00000003", NOME: "AQUECEDOR PISTAS (CURATEC)", ATIVO: "T" },
    { CODCOLIGADA: "1", CODCCUSTO: "1.97.00000062", NOME: "SETOR ADM+SALA DE TREINAMENTO", ATIVO: "T" },
    { CODCOLIGADA: "1", CODCCUSTO: "1.97.00000063", NOME: "INATIVO FORA DO SIG", ATIVO: "F" },
    { CODCOLIGADA: "1", CODCCUSTO: "1.98.00776303", NOME: "MELNICK - GBM", ATIVO: "T" },
    { CODCOLIGADA: "2", CODCCUSTO: "9.01", NOME: "OUTRA COLIGADA", ATIVO: "T" },
    { CODCOLIGADA: "1", CODCCUSTO: "  ", NOME: "SEM CÓDIGO" },
  ]);
  const sig: CentroDoSig[] = [
    { id: "a", codigoRM: "1.01", nomeRM: "ADMINISTRATIVO", coligada: 1, ativo: true },
    { id: "b", codigoRM: "1.12.00000010", nomeRM: "TECNICO", coligada: 1, ativo: true },
    { id: "c", codigoRM: "1.16.00000001", nomeRM: "SUPORTE  INTERNO", coligada: null, ativo: true },
    { id: "d", codigoRM: null, nomeRM: "Aquecedor Pistas (CURATEC)", coligada: null, ativo: true },
    { id: "e", codigoRM: null, nomeRM: "CONSTRUÇÃO EM ANDAMENTO", coligada: null, ativo: true },
    { id: "f", codigoRM: "1.01.ADM", nomeRM: "GERENCIA ADMINISTRATIVA", coligada: 1, ativo: true },
  ];
  const { comparados, diferencas } = compararCentros(sig, rm, 1);
  const de = (chave: string) => diferencas.find((d) => d.chave === chave);

  it("lê o GCCUSTO: o ATIVO T/F e sem as linhas sem código", () => {
    assert.equal(rm.length, 8);
    assert.equal(rm.find((c) => c.codigo === "1.16.00000001")?.ativo, false);
  });
  it("compara só a coligada do SIG, sem os centros de obra", () => assert.equal(comparados, 6));
  it("igual não aparece; o espaço repetido e as maiúsculas não contam no nome", () => {
    assert.equal(de("1.01"), undefined);
    assert.deepEqual(de("1.16.00000001")?.campos.map((c) => c.campo), ["coligada", "ativo"]);
  });
  it("o nome diferente traz o do RM", () => {
    const d = de("1.12.00000010")!;
    assert.equal(d.tipo, "DIFERENTE");
    assert.equal(d.id, "b");
    assert.deepEqual(d.sugeridos, { nomeRM: "PLANEJAMENTO E PROJETO" });
  });
  it("inativo no RM sugere inativar", () => assert.deepEqual(de("1.16.00000001")?.sugeridos, { coligada: 1, ativo: false }));
  it("o centro sem código acha o do RM pelo nome", () => {
    const d = de("1.18.00000003")!;
    assert.equal(d.tipo, "SEM_CODIGO");
    assert.equal(d.id, "d");
    assert.deepEqual(d.sugeridos, { codigoRM: "1.18.00000003", coligada: 1 });
  });
  it("o ativo do RM sem centro no SIG é o Novo; o inativo não aparece", () => {
    const d = de("1.97.00000062")!;
    assert.equal(d.tipo, "FORA_DO_SIG");
    assert.equal(d.id, null);
    assert.deepEqual(d.sugeridos, { codigoRM: "1.97.00000062", nomeRM: "SETOR ADM+SALA DE TREINAMENTO", coligada: 1, ativo: true });
    assert.equal(de("1.97.00000063"), undefined);
  });
  it("o código do SIG que o RM não tem; o só da controladoria (sem código) não aparece", () => {
    assert.equal(de("1.01.ADM")?.tipo, "FORA_DO_RM");
    assert.deepEqual(de("1.01.ADM")?.sugeridos, {});
    assert.equal(diferencas.some((d) => d.id === "e"), false);
  });
  it("ordem: fora do SIG, sem código, diferentes, fora do RM", () =>
    assert.deepEqual(diferencas.map((d) => d.tipo), ["FORA_DO_SIG", "SEM_CODIGO", "DIFERENTE", "DIFERENTE", "FORA_DO_RM"]));
});

describe("Consultar RM das Contas de Resultado (15/12/2026)", () => {
  const rm = contasDoRm([
    { CD_REDUZIDO: "3702", CD_CONTA: "3.06.04.03", DESCRICAO: "DEPRECIACAO DE EQUIPTOS DE INFORMATICA", TIPO: "ANALITICA" },
    { CD_REDUZIDO: "10991", CD_CONTA: "3.11.02.01", DESCRICAO: "IOF - IMPOSTO SOBRE OPERACOES FINANCEIRAS", TIPO: "ANALITICA" },
    { CD_REDUZIDO: "968990", CD_CONTA: "3.03.05", DESCRICAO: "DEPRECIACOES E AMORTIZACOES", TIPO: "SINTETICA" },
    { CD_REDUZIDO: "968991", CD_CONTA: "3.03.05.01", DESCRICAO: "DEPRECIACAO DE EQUIPTOS DE INFORMATICA", TIPO: "ANALITICA" },
    { CD_REDUZIDO: "123181", CD_CONTA: "2.1.1.08.00001.00687", DESCRICAO: "CAMINHOS DA SERRA GAUCHA SA", TIPO: "ANALITICA" },
    { CD_REDUZIDO: "5339", CD_CONTA: "5.01.01.01", DESCRICAO: "LUCRO APURADO NO PERIODO", TIPO: "ANALITICA" },
  ]);
  const sig: ContaDoSig[] = [
    { id: "a", reduzido: "3702", conta: "3.06.04.03", descricao: "DEPRECIACAO  DE EQUIPTOS DE INFORMATICA", tipoConta: "ANALITICA" },
    { id: "b", reduzido: "10991", conta: "3.11.02.01", descricao: "CORRECAO MONET. S/EMPR. PESSOAS FISICAS", tipoConta: "ANALITICA" },
    { id: "c", reduzido: "5339", conta: "5.01.01", descricao: "LUCRO APURADO NO PERIODO", tipoConta: "SINTETICA" },
    { id: "d", reduzido: "RN.CSLL", conta: "3.9.1.01.00001", descricao: "CSLL", tipoConta: "ANALITICA" },
  ];
  const { comparados, diferencas } = compararContas(sig, rm);
  const de = (chave: string) => diferencas.find((d) => d.chave === chave);

  it("compara do RM só o grupo 3", () => assert.equal(comparados, 4));
  it("igual não aparece", () => assert.equal(de("3702"), undefined));
  it("a descrição diferente traz a do RM", () => assert.deepEqual(de("10991")?.sugeridos, { descricao: "IOF - IMPOSTO SOBRE OPERACOES FINANCEIRAS" }));
  it("a conta do SIG fora do grupo 3 também se compara: a conta e o tipo", () => assert.deepEqual(de("5339")?.sugeridos, { conta: "5.01.01.01", tipoConta: "ANALITICA" }));
  it("as do grupo 3 sem conta no SIG são o Novo, com o tipo do RM; a de outro grupo não", () => {
    assert.deepEqual(de("968990")?.sugeridos, { reduzido: "968990", conta: "3.03.05", descricao: "DEPRECIACOES E AMORTIZACOES", tipoConta: "SINTETICA" });
    assert.equal(de("968991")?.id, null);
    assert.equal(de("123181"), undefined);
  });
  it("a conta só do SIG", () => assert.equal(de("RN.CSLL")?.tipo, "FORA_DO_RM"));
});
