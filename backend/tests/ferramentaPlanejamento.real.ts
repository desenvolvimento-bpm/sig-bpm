import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import { env } from "../src/config/env.js";
import { getPrismaClient } from "../src/config/prisma.js";
import { cenariosService } from "../src/services/cenarios/cenariosService.js";
import { configurada, ferramentaPlanejamento } from "../src/services/conectividade/ferramentaPlanejamento.js";

/**
 * O teste com a API REAL da Ferramenta de Planejamento (regra do TI, 30/11/2026): só quando pedido, pelo
 * `npm run test:planejamento-real` (na pasta backend; o `npm test` não o roda), com a PLANEJAMENTO_API_KEY do backend/.env,
 * SEMPRE com o X-Origem: teste e SEM GRAVAR NADA — nem na Ferramenta (só GETs), nem no banco (a pré-visualização e a conferência
 * do Gravar só leem; o teste confere que o Histórico e as importações externas do cenário não mudaram).
 *
 * A simulação e o ano: PLANEJAMENTO_TESTE_SIMULACAO (o nome; padrão "SIMULAÇÃO 1") e PLANEJAMENTO_TESTE_ANO (padrão 2027). O
 * cenário: PLANEJAMENTO_TESTE_CENARIO (o id); sem ele, o analítico do ano atualizado por último no banco do .env.
 */

// Sempre teste, qualquer que seja o .env.
env.PLANEJAMENTO_API_ORIGEM = "teste";
const NOME = process.env.PLANEJAMENTO_TESTE_SIMULACAO ?? "SIMULAÇÃO 1";
const ANO = Number(process.env.PLANEJAMENTO_TESTE_ANO ?? 2027);
const SISTEMA = { id: "", nome: "Teste da API real", admin: true };

describe("Ferramenta de Planejamento — a API real (X-Origem: teste, sem gravar)", { skip: configurada() ? false : "sem a PLANEJAMENTO_API_KEY no .env" }, () => {
  after(async () => {
    await getPrismaClient().$disconnect();
  });

  it("o X-Origem é teste e o Testar Chave lista as simulações", async () => {
    assert.equal(ferramentaPlanejamento.situacao().origem, "teste");
    const t = await ferramentaPlanejamento.testarChave();
    assert.ok(t.simulacoes > 0, "nenhuma simulação na Ferramenta");
  });

  it(`a ${NOME} de ${ANO}: as premissas (as quatro abas), a pré-visualização num cenário do banco e a conferência do Gravar, sem gravar`, async () => {
    const lista = await ferramentaPlanejamento.simulacoes();
    const s = lista.find((x) => x.nome.trim().toUpperCase() === NOME.toUpperCase());
    assert.ok(s, `a simulação ${NOME} não está na lista (${lista.map((x) => x.nome).join(", ")})`);
    assert.ok(s.temFoto && s.anos.includes(ANO), `a ${NOME} não tem as premissas de ${ANO} (anos: ${s.anos.join(", ")})`);

    const { origem, premissas } = await ferramentaPlanejamento.lerResultadoVendido(s.id, ANO);
    assert.equal(origem.simulacaoId, s.id);
    const porAba = Object.fromEntries(premissas.abas.map((a) => [a.aba, a.linhas.length]));
    console.log(`  ${NOME} (${ANO}): calculada em ${origem.calculadoEm}, salva em ${origem.atualizadoEm}; linhas por aba: ${JSON.stringify(porAba)}`);
    assert.deepEqual(Object.keys(porAba).sort(), ["filial", "indicadores", "matriz", "servicos"]);

    const prisma = getPrismaClient();
    const cenario = process.env.PLANEJAMENTO_TESTE_CENARIO
      ? await prisma.cenario.findUnique({ where: { id: process.env.PLANEJAMENTO_TESTE_CENARIO } })
      : await prisma.cenario.findFirst({ where: { tipo: "ANALITICO", ano: ANO }, orderBy: { atualizadoEm: "desc" } });
    assert.ok(cenario, `nenhum cenário analítico de ${ANO} no banco`);
    const antes = await Promise.all([prisma.cenarioReajuste.count({ where: { cenarioId: cenario.id } }), prisma.cenarioImportacaoExterna.count({ where: { cenarioId: cenario.id } })]);

    const nome = `Resultado Vendido · ${origem.simulacaoNome} (${origem.ano})`;
    const [analise] = await cenariosService.analisarResultadosVendidos(cenario.id, nome, premissas.abas, SISTEMA);
    console.log(
      `  Cenário ${cenario.nome}: ${analise.linhas} linhas achadas, ${analise.alteracoes.length} valores que mudariam; erros: ${JSON.stringify(analise.erros)}; avisos: ${JSON.stringify(analise.avisos)}`,
    );
    assert.ok(analise.linhas > 0, "nenhuma linha da simulação achada no cenário");

    // A conferência do Gravar: a simulação de novo e os valores da pré-visualização batem com os dela.
    const conferida = await ferramentaPlanejamento.conferirAntesDeGravar(origem);
    const alteracoes = analise.alteracoes.map(({ chave, mes, valor }) => ({ chave, mes, valor }));
    const conferencia = await cenariosService.conferirValoresDoResultadoVendido(cenario.id, nome, conferida.premissas.abas, alteracoes, SISTEMA);
    assert.deepEqual(conferencia.diferentes, []);
    // Todos os valores da pré-visualização ainda mudam o cenário (nada foi gravado no meio).
    assert.equal(alteracoes.filter((m) => conferencia.mudam.has(`${m.chave}|${m.mes}`)).length, alteracoes.length);
    // Um valor mexido no navegador não bate.
    if (alteracoes.length) {
      const mexido = [{ ...alteracoes[0], valor: (alteracoes[0].valor ?? 0) + 1 }];
      const d = await cenariosService.conferirValoresDoResultadoVendido(cenario.id, nome, conferida.premissas.abas, mexido, SISTEMA);
      assert.equal(d.diferentes.length, 1);
    }

    // Nada gravado.
    const depois = await Promise.all([prisma.cenarioReajuste.count({ where: { cenarioId: cenario.id } }), prisma.cenarioImportacaoExterna.count({ where: { cenarioId: cenario.id } })]);
    assert.deepEqual(depois, antes);
  });
});
