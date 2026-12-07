import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Prisma } from "../src/generated/prisma/client.js";
import { conflitoAoTrazer, nomeLivre, regraDoBalde, regraDoCentro, type RegraParaOCentro } from "../src/services/cenarios/regrasDoCenario.js";
import { linhasDaChave, montarRegra, type ItensValidados, type RegraLida } from "../src/services/rateios/regrasDeRateio.js";

/**
 * As Regras de Rateio dos cenários analíticos no modelo novo (03/12/2026, pedido do Adão: Etapa 3 da reformulação dos rateios): a
 * regra de cada centro (a cópia da regra de origem ou a do balde), o Trazer Novos (a regra de chave com a vigência sobreposta não
 * vem), o Rótulo livre e as linhas da chave (as mesmas dos Cadastros Gerais).
 */
const jan = (ano: number) => new Date(Date.UTC(ano, 0, 1));
const dez = (ano: number) => new Date(Date.UTC(ano, 11, 31));
const regra = (x: Partial<RegraParaOCentro> & { id: string }): RegraParaOCentro => ({ nome: x.id, chave: null, balde: null, ativo: true, ordem: 0, inicio: jan(2026), fim: null, ...x });

describe("as Regras de Rateio do cenário (03/12/2026, Etapa 3 da reformulação dos rateios)", () => {
  const regras = [
    regra({ id: "p27", nome: "Produção 01/2027", chave: "PRODUCAO", balde: "PRODUCAO", inicio: jan(2027), ordem: 22 }),
    regra({ id: "p26", nome: "Produção", chave: "PRODUCAO", balde: "PRODUCAO", fim: dez(2026), ordem: 2 }),
    regra({ id: "matriz-inativa", nome: "Matriz antiga", balde: "MATRIZ", ativo: false, ordem: 1 }),
    regra({ id: "estrutura", nome: "Estrutura", balde: "MATRIZ", ordem: 103 }),
    regra({ id: "matriz", nome: "Matriz", balde: "MATRIZ", ordem: 7 }),
    regra({ id: "varias", nome: "Matriz e Filial", balde: null, ordem: 120 }),
  ];

  it("a regra do balde: numa chave, a de vigência mais antiga; nos demais, a primeira ativa sem chave, na ordem", () => {
    assert.equal(regraDoBalde(regras, "PRODUCAO")?.id, "p26");
    assert.equal(regraDoBalde(regras, "MATRIZ")?.id, "matriz");
    assert.equal(regraDoBalde(regras, "FILIAL"), null);
    assert.equal(regraDoBalde(regras, null), null);
  });

  it("a regra do centro: a cópia da regra de origem com o mesmo balde; senão, a do balde; sem balde, nenhuma", () => {
    assert.equal(regraDoCentro({ balde: "MATRIZ", regraDaOrigem: "estrutura" }, regras), "estrutura");
    // A cópia da regra de origem com outro balde (mudada no cenário): o centro fica com o balde dele, pela regra do balde.
    assert.equal(regraDoCentro({ balde: "PRODUCAO", regraDaOrigem: "estrutura" }, regras), "p26");
    assert.equal(regraDoCentro({ balde: "MATRIZ", regraDaOrigem: null }, regras), "matriz");
    assert.equal(regraDoCentro({ balde: "MATRIZ", regraDaOrigem: "nao-existe" }, regras), "matriz");
    assert.equal(regraDoCentro({ balde: null, regraDaOrigem: "estrutura" }, regras), null);
  });

  it("o Trazer Novos: a regra de chave com a vigência sobreposta à de outra da chave no cenário não vem, com o motivo", () => {
    const noCenario = [
      { id: "a", chave: "PRODUCAO", destino: "MATRIZ", inicio: jan(2027), fim: null, fixo: true },
      { id: "b", chave: "PRODUCAO", destino: "FILIAL", inicio: jan(2027), fim: null, fixo: true },
    ];
    const nova = { nome: "Produção 01/2028", chave: "PRODUCAO", vigenciaInicio: jan(2028), vigenciaFim: null };
    const motivo = conflitoAoTrazer(nova, [{ destino: "MATRIZ", percentualFixo: new Prisma.Decimal("0.5") }], noCenario);
    assert.ok(motivo?.startsWith("A regra Produção 01/2028 (Produção, de JAN/2028 em diante) não veio"), motivo ?? "");
    assert.ok(motivo?.includes("Já existe uma regra de Produção para este destino valendo de JAN/2027 em diante"), motivo ?? "");
    // Com a regra do cenário encerrada antes, vem.
    const encerradas = noCenario.map((r) => ({ ...r, fim: dez(2027) }));
    assert.equal(conflitoAoTrazer(nova, [{ destino: "MATRIZ", percentualFixo: new Prisma.Decimal("0.5") }], encerradas), null);
    // Paramétrico no período de um Fixo da chave: não vem (as regras de um período são todas de um tipo).
    assert.ok(conflitoAoTrazer({ ...nova, vigenciaInicio: jan(2027) }, [{ destino: "MONTAGEM", percentualFixo: null }], noCenario)?.includes("percentual fixo"));
    // Sem chave, sempre vem.
    assert.equal(conflitoAoTrazer({ ...nova, chave: null }, [], noCenario), null);
  });

  it("o Rótulo livre no cenário: o repetido (sem diferença de maiúsculas) ganha (2), (3)…", () => {
    const usados = new Set(["matriz", "estrutura (2)"]);
    assert.equal(nomeLivre("Filial", usados), "Filial");
    assert.equal(nomeLivre("Matriz", usados), "Matriz (2)");
    assert.equal(nomeLivre("MATRIZ", usados), "MATRIZ (3)");
    assert.equal(nomeLivre("Estrutura", usados), "Estrutura");
  });

  it("as linhas de uma regra de chave Fixo: Serviços dividido entre Montagem e Complementar pelas linhas, e a leitura de volta", () => {
    const validados: ItensValidados = {
      parametrico: [],
      fixo: [
        { unidadeId: "u1", unidade: 1, nome: "Matriz", percentual: 40, linhas: [{ linhaId: "estrutura", codigo: "ESTRUTURA", percentual: 100 }] },
        { unidadeId: "u2", unidade: 2, nome: "Filial", percentual: 40, linhas: [{ linhaId: "alveolares", codigo: "ALVEOLARES", percentual: 100 }] },
        {
          unidadeId: "u3",
          unidade: 3,
          nome: "Serviços",
          percentual: 20,
          linhas: [
            { linhaId: "montagem", codigo: "MONTAGEM", percentual: 75 },
            { linhaId: "fundacao", codigo: "FUNDAÇÃO", percentual: 25 },
          ],
        },
      ],
    };
    const linhas = linhasDaChave("PRODUCAO", "FIXO", validados, (d) => (d === "MATRIZ" ? "PREFABRICADO_MATRIZ" : undefined));
    assert.deepEqual(
      linhas.map((l) => [l.destino, l.percentual]),
      [["MATRIZ", 40], ["FILIAL", 40], ["MONTAGEM", 15], ["COMPLEMENTAR", 5]],
    );
    assert.deepEqual(linhas.find((l) => l.destino === "COMPLEMENTAR")?.linhas, [{ linhaId: "fundacao", percentual: 100 }]);
    // A regra lida das tabelas (a cópia no cenário) volta à unidade Serviços com as duas linhas.
    const lida: RegraLida = {
      id: "r",
      nome: "Produção 01/2027",
      escopo: "GERAL",
      tipo: "FIXO",
      origem: null,
      resultado: null,
      chave: "PRODUCAO",
      balde: "PRODUCAO",
      vigenciaInicio: jan(2027),
      vigenciaFim: null,
      ativo: true,
      ordem: 22,
      itens: [],
      regras: linhas.map((l) => ({
        destino: l.destino,
        origemDoVolume: l.origem,
        chave: "PRODUCAO",
        percentualFixo: new Prisma.Decimal(((l.percentual ?? 0) / 100).toFixed(6)),
        linhas: l.linhas.map((x) => ({ linhaId: x.linhaId, percentual: new Prisma.Decimal((x.percentual / 100).toFixed(6)) })),
      })),
    };
    const servicos = montarRegra(lida).fixo.find((u) => u.unidade === 3)!;
    assert.equal(Math.round(servicos.percentual * 1e6) / 1e4, 20);
    assert.deepEqual([...servicos.linhas].map(([l, p]) => [l, Math.round(p * 1e6) / 1e4]), [["montagem", 75], ["fundacao", 25]]);
  });

  it("as linhas de uma regra de chave Paramétrico: uma por destino", () => {
    const validados: ItensValidados = {
      parametrico: [
        { unidadeId: "u1", unidade: 1, chave: "METALURGIA", origem: "METALURGIA_MATRIZ" },
        { unidadeId: "u3", unidade: 3, chave: "METALURGIA", origem: "METALURGIA_COMPLEMENTAR" },
      ],
      fixo: [],
    };
    assert.deepEqual(
      linhasDaChave("METALURGIA", "PARAMETRICO", validados).map((l) => [l.destino, l.origem, l.percentual]),
      [["MATRIZ", "METALURGIA_MATRIZ", null], ["COMPLEMENTAR", "METALURGIA_COMPLEMENTAR", null]],
    );
  });
});
