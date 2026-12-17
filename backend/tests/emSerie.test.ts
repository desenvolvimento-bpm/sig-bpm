import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emSerie } from "../src/lib/emSerie.js";
import { aguardarImportacoes, entrouNaFila, importacoesEmAndamento, saiuDaFila } from "../src/services/importacoes/importacoesEmAndamento.js";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// O defeito de 16/12/2026: a classificação da importação do Cubo Contábil (depois do "Concluída") e a do Apurar corriam juntas, e as
// partes da Reclassificação por Item ficavam em dobro. A classificação passou a correr em série por competência, e a apuração espera
// as importações da competência.
describe("uma tarefa por vez para a mesma chave (a classificação da competência)", () => {
  it("a segunda com a mesma chave só começa depois de a primeira terminar; chaves diferentes correm juntas", async () => {
    const ordem: string[] = [];
    const tarefa = (nome: string, ms: number) => async () => {
      ordem.push(`${nome} começa`);
      await esperar(ms);
      ordem.push(`${nome} termina`);
      return nome;
    };
    const [a, b, c] = await Promise.all([emSerie("comp-1", tarefa("importação", 40)), emSerie("comp-1", tarefa("apuração", 5)), emSerie("comp-2", tarefa("outra competência", 5))]);
    assert.deepEqual([a, b, c], ["importação", "apuração", "outra competência"]);
    assert.ok(ordem.indexOf("importação termina") < ordem.indexOf("apuração começa"));
    assert.ok(ordem.indexOf("outra competência termina") < ordem.indexOf("importação termina"));
  });

  it("o erro da primeira não impede a segunda, e cada uma devolve o seu resultado", async () => {
    const primeira = emSerie("comp-3", async () => {
      await esperar(10);
      throw new Error("falhou");
    });
    const segunda = emSerie("comp-3", async () => "classificada");
    await assert.rejects(primeira, /falhou/);
    assert.equal(await segunda, "classificada");
  });
});

describe("as importações da competência na fila (a apuração espera)", () => {
  it("conta as entradas e as saídas, e a espera termina quando a competência fica sem nenhuma", async () => {
    entrouNaFila("c11");
    entrouNaFila("c11");
    assert.equal(importacoesEmAndamento("c11"), 2);
    assert.equal(importacoesEmAndamento("c10"), 0);
    setTimeout(() => saiuDaFila("c11"), 10);
    setTimeout(() => saiuDaFila("c11"), 30);
    assert.equal(await aguardarImportacoes("c11", 1000, 5), true);
    assert.equal(importacoesEmAndamento("c11"), 0);
    assert.equal(await aguardarImportacoes("c10", 1000, 5), true);
  });

  it("devolve false se a competência ainda tem importação depois do limite", async () => {
    entrouNaFila("c12");
    assert.equal(await aguardarImportacoes("c12", 30, 5), false);
    saiuDaFila("c12");
    saiuDaFila("c12"); // a mais: não fica negativa
    assert.equal(importacoesEmAndamento("c12"), 0);
  });
});
