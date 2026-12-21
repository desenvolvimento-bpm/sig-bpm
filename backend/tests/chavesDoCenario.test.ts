import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Prisma } from "../src/generated/prisma/client.js";
import { bloqueioPorRateios, chavesExigidas, mesesDoAno, type RegraDoMes } from "../src/services/volumes/vigenciaDosRateios.js";

/**
 * As chaves que um cenário analítico exige (21/12/2026, base teste 3600): a Logística, a chave mais nova, só quando algum centro de
 * custo do cenário está nela. Sem isso, um cenário congelado de antes dela (sem a cópia da regra Logística) não se reabria, e o
 * Trazer Novos, que traz a regra, só vale no cenário aberto.
 */
const regra = (chave: string): RegraDoMes => ({
  id: chave,
  chave,
  destino: "MATRIZ",
  vigenciaInicio: new Date(Date.UTC(2000, 0, 1)),
  vigenciaFim: null,
  percentualFixo: new Prisma.Decimal(1),
  atualizadoEm: new Date(0),
});
const SEM_LOGISTICA = ["PROJETO", "PRODUCAO", "METALURGIA", "ARMADURA", "ACOMPANHAMENTO"].map(regra);

describe("as chaves que um cenário analítico exige", () => {
  it("sem centro na Logística, todas menos ela", () => {
    assert.deepEqual(chavesExigidas(["PRODUCAO", "DESPESAS", null]), ["PROJETO", "PRODUCAO", "METALURGIA", "ARMADURA", "ACOMPANHAMENTO"]);
  });

  it("com um centro na Logística, ela também", () => {
    assert.ok(chavesExigidas(["LOGISTICA", "DESPESAS"]).includes("LOGISTICA"));
  });

  it("o cenário sem a regra Logística e sem centro nela se reabre; com o centro nela, não", () => {
    const meses = mesesDoAno(2026);
    assert.equal(bloqueioPorRateios(SEM_LOGISTICA, meses, "reabrir", "Configurações / Regras de Rateio", chavesExigidas(["DESPESAS"])), null);
    const comCentro = bloqueioPorRateios(SEM_LOGISTICA, meses, "congelar", "Configurações / Regras de Rateio", chavesExigidas(["LOGISTICA"]));
    assert.match(comCentro ?? "", /Rateio de Logística sem regra vigente/);
  });

  it("fora dos cenários (as competências), a Logística continua exigida", () => {
    assert.match(bloqueioPorRateios(SEM_LOGISTICA, mesesDoAno(2026), "abrir a competência") ?? "", /Logística/);
  });
});
