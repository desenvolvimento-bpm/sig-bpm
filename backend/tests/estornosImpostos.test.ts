import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { creditaIcms, creditaPisCofins, creditosDasNotas } from "../src/services/listas/estornosImpostos/creditosDasNotas.js";
import { chaveDoAproveitamento, estornadoDaConta, pendenciasDoMes, valoresFinais, type ContaDoMes } from "../src/services/listas/estornosImpostos/valoresFinais.js";
import { env } from "../src/config/env.js";
import { CREDITOS_PELO_RM, creditosPelaPlanilha, recusaDosCreditos } from "../src/services/listas/estornosImpostos/creditosPelaPlanilha.js";

// A aba Estornos de Impostos das Listas (16/12/2026, pedido do Adão): os impostos creditados nas notas de entrada do RM (BPM.CONTR.002),
// por unidade e conta, o aproveitamento por unidade e imposto e o De>Para para as contas dos Créditos de Impostos.

/** Uma linha da sentença: um item da nota num centro de custo. */
const linha = (l: Record<string, string>) => ({ IDENTIFICADOR: "1", FILIAL: "1", CD_PRODUTO: "P", QTD: "1", VLR_UNITARIO: "100", VLR_TOTAL: "100", ...l });

describe("Estornos de Impostos: os créditos das notas", () => {
  it("só o imposto de CST que dá crédito", () => {
    assert.equal(creditaPisCofins("50"), true);
    assert.equal(creditaPisCofins("66"), true);
    assert.equal(creditaPisCofins("70"), false);
    assert.equal(creditaPisCofins("98"), false);
    assert.equal(creditaPisCofins(undefined), false);
    assert.equal(creditaIcms("000"), true);
    assert.equal(creditaIcms("020"), true);
    assert.equal(creditaIcms("090"), false);
    assert.equal(creditaIcms("040"), false);
    assert.equal(creditaIcms("051"), false);
  });

  it("soma por unidade e conta: a contábil, ou a debitada, ou a de estoque", () => {
    const r = creditosDasNotas([
      linha({ IDENTIFICADOR: "1", CONTA_CONTABIL: "1194", CONTA_DEBITO: "9", CST_PIS: "50", PIS_VLR: "1.65", CST_COFINS: "50", COFINS_VLR: "7.6" }),
      linha({ IDENTIFICADOR: "2", CONTA_DEBITO: "1194", CST_PIS: "50", PIS_VLR: "1", CST_COFINS: "50", COFINS_VLR: "2" }),
      linha({ IDENTIFICADOR: "3", FILIAL: "2", CONTA_ESTOQUE: "1101", CST_ICMS: "000", ICMS_VLR: "12", CST_PIS: "70", PIS_VLR: "5" }),
    ]);
    assert.deepEqual(r.contas, [
      { unidade: 1, conta: "1194", icms: 0, pis: 2.65, cofins: 9.6, itens: 2 },
      { unidade: 2, conta: "1101", icms: 12, pis: 0, cofins: 0, itens: 1 },
    ]);
    assert.equal(r.lidas, 3);
    assert.equal(r.linhas.length, 3);
  });

  it("o imposto do item repetido nos centros de custo se divide pelo VLR_TOTAL de cada um", () => {
    const item = { IDENTIFICADOR: "7", FILIAL: "2", CONTA_CONTABIL: "111113", CST_ICMS: "000", ICMS_VLR: "100" };
    const r = creditosDasNotas([
      linha({ ...item, CENTRO_CUSTO: "A", VLR_TOTAL: "300" }),
      linha({ ...item, CENTRO_CUSTO: "B", VLR_TOTAL: "100", CONTA_CONTABIL: "4067" }),
    ]);
    assert.deepEqual(
      r.contas.map((c) => [c.conta, c.icms]),
      [
        ["4067", 25],
        ["111113", 75],
      ],
    );
  });

  it("linhas iguais no mesmo centro são itens diferentes, cada um com o seu imposto", () => {
    const item = { IDENTIFICADOR: "8", CONTA_CONTABIL: "1123", CENTRO_CUSTO: "A", CST_PIS: "50", PIS_VLR: "10" };
    const r = creditosDasNotas([linha(item), linha(item)]);
    assert.equal(r.contas[0].pis, 20);
  });

  it("ficam fora os itens sem imposto creditado e as notas de outra filial", () => {
    const r = creditosDasNotas([
      linha({ CONTA_CONTABIL: "1", CST_ICMS: "090", ICMS_VLR: "50", CST_PIS: "70", PIS_VLR: "3" }),
      linha({ IDENTIFICADOR: "2", FILIAL: "3", CONTA_CONTABIL: "1", CST_PIS: "50", PIS_VLR: "3" }),
    ]);
    assert.equal(r.contas.length, 0);
    assert.deepEqual(r.fora, [
      { motivo: "Itens sem ICMS, PIS ou COFINS creditado", linhas: 1 },
      { motivo: "Notas da filial 3 (só a Matriz e a Filial)", linhas: 1 },
    ]);
  });
});

describe("Estornos de Impostos: os valores finais", () => {
  const conta = (c: Partial<ContaDoMes>): ContaDoMes => ({ unidade: 1, contaRm: "1194", icms: 0, pis: 0, cofins: 0, linhaDREId: "CIM", fora: false, semEstorno: false, ...c });
  // Novembro de 2026: aproveitamento de 19,47% no PIS e no COFINS das duas unidades e de 41,01% no ICMS da Filial.
  const aproveitamentos = new Map([
    [chaveDoAproveitamento(1, "PIS"), 0.1947],
    [chaveDoAproveitamento(1, "COFINS"), 0.1947],
    [chaveDoAproveitamento(2, "ICMS"), 0.4101],
    [chaveDoAproveitamento(2, "PIS"), 0.1947],
    [chaveDoAproveitamento(2, "COFINS"), 0.1947],
  ]);

  it("o Estornado é cada imposto × (1 − o aproveitamento dele)", () => {
    assert.equal(estornadoDaConta(conta({ pis: 100, cofins: 1000 }), aproveitamentos), 885.83);
    assert.equal(estornadoDaConta(conta({ unidade: 2, icms: 1000, pis: 100 }), aproveitamentos), 670.43);
    // Sem o aproveitamento do ICMS da Matriz, o Estornado de uma conta da Matriz com ICMS não sai.
    assert.equal(estornadoDaConta(conta({ icms: 10 }), aproveitamentos), null);
  });

  it("soma por unidade e conta da DRE, sem as contas Fora dos Créditos", () => {
    const finais = valoresFinais(
      [
        conta({ contaRm: "4593", pis: 100, linhaDREId: "MAN" }),
        conta({ contaRm: "111120", cofins: 200, linhaDREId: "MAN" }),
        conta({ contaRm: "122737", pis: 50, linhaDREId: null, fora: true }),
        conta({ unidade: 2, contaRm: "4593", icms: 10, linhaDREId: "MAN" }),
      ],
      aproveitamentos,
    );
    assert.deepEqual(finais, [
      { unidade: 1, linhaDREId: "MAN", creditado: 300, estornado: 241.59 },
      { unidade: 2, linhaDREId: "MAN", creditado: 10, estornado: 5.9 },
    ]);
  });

  it("as contas Sem Estorno ficam com o crédito inteiro e não pedem aproveitamento", () => {
    const frete = conta({ unidade: 2, contaRm: "50038", icms: 8023.76, pis: 646.38, cofins: 2977.29, linhaDREId: "FRE", semEstorno: true });
    assert.equal(estornadoDaConta(frete, new Map()), 0);
    assert.deepEqual(valoresFinais([frete], new Map()), [{ unidade: 2, linhaDREId: "FRE", creditado: 11647.43, estornado: 0 }]);
    assert.deepEqual(pendenciasDoMes([frete], new Map()), { semDePara: [], semAproveitamento: [] });
  });

  it("pendências: as contas sem De>Para e os aproveitamentos que faltam (as Fora dos Créditos não pedem aproveitamento)", () => {
    const p = pendenciasDoMes(
      [
        conta({ contaRm: "111426", pis: 1, linhaDREId: null }),
        conta({ contaRm: "1194", icms: 1 }),
        conta({ contaRm: "2192", unidade: 2, icms: 1, linhaDREId: null, fora: true }),
      ],
      new Map([[chaveDoAproveitamento(1, "PIS"), 0.2]]),
    );
    assert.deepEqual(p, { semDePara: [{ unidade: 1, contaRm: "111426" }], semAproveitamento: [{ unidade: 1, imposto: "ICMS" }] });
  });
});

describe("Estornos de Impostos: a importação dos Créditos de Impostos sem o TOTVS RM", () => {
  it("a aba Impostos (Lista) se importa só enquanto o RM não está configurado no servidor (16/12/2026)", () => {
    const antes = { url: env.TOTVS_CONSULTA_SQL_URL, usuario: env.TOTVS_USER, senha: env.TOTVS_PASSWORD };
    try {
      Object.assign(env, { TOTVS_CONSULTA_SQL_URL: "https://rm/wsConsultaSQL/IwsConsultaSQL", TOTVS_USER: "u", TOTVS_PASSWORD: "s" });
      assert.equal(creditosPelaPlanilha(), false);
      assert.equal(recusaDosCreditos(), CREDITOS_PELO_RM);
      Object.assign(env, { TOTVS_PASSWORD: undefined });
      assert.equal(creditosPelaPlanilha(), true);
      assert.equal(recusaDosCreditos(), null);
      Object.assign(env, { TOTVS_CONSULTA_SQL_URL: undefined, TOTVS_USER: undefined });
      assert.equal(creditosPelaPlanilha(), true);
    } finally {
      Object.assign(env, { TOTVS_CONSULTA_SQL_URL: antes.url, TOTVS_USER: antes.usuario, TOTVS_PASSWORD: antes.senha });
    }
  });
});
