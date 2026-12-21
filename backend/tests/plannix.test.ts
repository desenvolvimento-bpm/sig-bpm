import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";

import { env } from "../src/config/env.js";
import { analisarRetrato, type Competencia, type FontesAnalise } from "../src/services/importacoes/analiseArquivo.js";
import { chaveDoProduto, FONTES_PLANNIX, lerListaDoPlannix, type ClassificacaoDosProdutos, type LinhaDoProduto } from "../src/services/importacoes/plannix/fontesPlannix.js";
import { ehRetratoDoRm, gravarRetrato, lerRetrato, origemDoRetrato, type RetratoDoRm } from "../src/services/importacoes/rm/retratoDoRm.js";
import { consultarPlannix, limites, PlannixError, relogio, testarChaveDoPlannix } from "../src/services/plannix/clientePlannix.js";

/**
 * A origem Plannix das importações (17/12/2026): as regras da planilha LISTAS REALIZADO (OPERAÇÃO) em cada rota (o que entra e o
 * que fica fora), as peças nos registros do SIG, o retrato e a prévia, e o cliente da API pelas regras do guia do Davi (a chave
 * em todo GET, uma consulta por vez, a espera de 125 s do limite da BPM, a chave recusada sem repetir). Um Plannix de mentira
 * local; o relógio das esperas é de mentira.
 */

const motivos = (fora: Map<string, number>) => Object.fromEntries(fora);

/** O cadastro Produtos de teste (como a carga inicial: a SAPATA fora da Produção; a LAJE MACIÇA nos Alveolares só na Expedição). */
const E: LinhaDoProduto = { codigo: "ESTRUTURA", unidade: 1, tipo: "PRODUTO" };
const A: LinhaDoProduto = { codigo: "ALVEOLARES", unidade: 2, tipo: "PRODUTO" };
const S: LinhaDoProduto = { codigo: "ESTACAS", unidade: 2, tipo: "PRODUTO" };
/** Uma linha de Serviços (18/12/2026: todas as linhas vigentes no cadastro Produtos). */
const M: LinhaDoProduto = { codigo: "METÁLICA", unidade: 3, tipo: "OBRA" };
const PRODUTOS: ClassificacaoDosProdutos = new Map(
  (
    [
      ["LAJE ALVEOLAR", A, A, A, A],
      ["PILAR", E, E, E, E],
      ["ESCADA", E, E, E, E],
      ["PAINEL MACIÇO", E, E, E, E],
      ["LAJE MACIÇA", E, E, A, E],
      ["ESTACA", E, S, S, S],
      ["SAPATA", E, null, E, E],
      ["TESOURA METALICA", M, M, M, M],
    ] as const
  ).map(([nome, PROJETO, PRODUCAO, EXPEDICAO, MONTAGEM]) => [chaveDoProduto(nome), { nome, linhas: { PROJETO, PRODUCAO, EXPEDICAO, MONTAGEM } }]),
);

describe("Plannix: as regras da planilha em cada rota", () => {
  it("produção: só as concretagens liberadas do mês; a armação e as recusadas ficam fora, e a peça repetida entra uma vez (a mais recente)", () => {
    const base = { Unidade: "Unidade 02", siglaObra: "L940700", nomeObra: "OBRA", produto: "LAJE ALVEOLAR", grupo: "LABN", secao: "LABN20.10", comprimento: 5.1, volume: 0.637 };
    const s = FONTES_PLANNIX.PRODUCAO.separar(
      [
        { ...base, FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "1", Data: "2026-11-10T07:00:00", nomePeca: "L-1", tracoProjeto: { NomeTraco: "CS 50" }, componentes: [{ descricao: "CIMENTO" }] },
        { ...base, FaseProducao: "ARMAÇÃO", status: null, codigoControle: "1", Data: "2026-11-09T07:00:00" },
        { ...base, FaseProducao: "CONCRETAGEM", status: "Recusado", codigoControle: "2", Data: "2026-11-11T07:00:00" },
        { ...base, FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "3", Data: "2026-11-12T07:00:00", volume: 1 },
        { ...base, FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "3", Data: "2026-11-20T07:00:00", volume: 2 },
        { ...base, FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "4", Data: "2026-10-31T23:00:00" },
        { ...base, FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "5", Data: "2026-11-12T07:00:00", Unidade: "Unidade 01", produto: "SAPATA", volume: 0.18 },
        { ...base, FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "6", Data: "2026-11-13T07:00:00", Unidade: "Unidade 01", produto: "Peça Nova", volume: 0.5 },
      ],
      "2026-11",
      PRODUTOS,
    );
    assert.equal(s.lidas, 8);
    // A linha e a unidade vêm do cadastro Produtos (a LAJE ALVEOLAR nos Alveolares, da Filial); o produto fora do cadastro segue sem elas.
    assert.deepEqual(s.linhas.map((l) => [l.codigoControle, l.volume, l.data, l.linha, l.unidadeDaLinha]), [
      ["1", "0.637", "2026-11-10T07:00:00", "ALVEOLARES", "2"],
      ["3", "2", "2026-11-20T07:00:00", "ALVEOLARES", "2"],
      ["6", "0.5", "2026-11-13T07:00:00", undefined, undefined],
    ]);
    assert.deepEqual(motivos(s.fora), {
      "Registros da armação (a produção conta a concretagem)": 1,
      "Concretagens recusadas": 1,
      "Concretagens de outro mês": 1,
      "Concretagens repetidas da mesma peça (vale a mais recente)": 1,
      // A sapata, sem linha na Produção no cadastro: fora (decisão do Adão, 17/12/2026: as sapatas in loco fora da Produção).
      "SAPATA: produto fora da Produção (Cadastros Gerais › Controladoria › Produtos)": 1,
    });
    // Só os campos que o SIG usa (nada do traço nem dos componentes).
    assert.deepEqual(Object.keys(s.linhas[0]).sort(), ["codigoControle", "comprimento", "data", "grupo", "linha", "nomeObra", "nomePeca", "produto", "secao", "siglaObra", "unidade", "unidadeDaLinha", "volume"]);
  });

  it("expedição: as peças EXPEDIDAS das cargas do mês; as devolvidas ficam fora; nada do motorista, das placas nem do CNPJ", () => {
    const s = FONTES_PLANNIX.EXPEDICAO.separar(
      [
        {
          siglaObra: "E826405", nomeObra: "VENTISOL", numCarga: 8082, Data: "2026-11-26T03:00:00", Motorista: "FULANO", cnhMotorista: "123", Placa1: "ABC1D23", cnpjobra: "00.000.000/0001-00",
          pecas: [
            { CodigoControle: "387225903", NomePeca: "ES26-12", Volume: 0.8427, Peso: 2096.51, StatusPeca: "EXPEDIDA", produto: "ESTACA", grupo: "ES", secao: "26,5X26,5" },
            { CodigoControle: "387225904", NomePeca: "ES26-12", Volume: 0.8427, Peso: 2096.51, StatusPeca: "DEVOLVIDA" },
          ],
        },
        { siglaObra: "G3168", nomeObra: "ABIMAR", numCarga: 1, Data: "2026-12-01T01:00:00", pecas: [{ CodigoControle: "9", NomePeca: "P-1", Volume: 1, Peso: 2500, StatusPeca: "EXPEDIDA" }] },
      ],
      "2026-11",
      PRODUTOS,
    );
    assert.equal(s.lidas, 3);
    assert.deepEqual(s.linhas, [
      { siglaObra: "E826405", nomeObra: "VENTISOL", numeroCarga: "8082", data: "2026-11-26T03:00:00", codigoControle: "387225903", nomePeca: "ES26-12", volume: "0.8427", peso: "2096.51", produto: "ESTACA", grupo: "ES", secao: "26,5X26,5", linha: "ESTACAS", unidadeDaLinha: "2" },
    ]);
    assert.deepEqual(motivos(s.fora), { "Peças devolvidas": 1, "Peças de cargas de outro mês": 1 });
  });

  it("montagem: só as obras de venda global (sigla com G); as mercantis ficam fora", () => {
    const s = FONTES_PLANNIX.MONTAGEM.separar(
      [
        { siglaObra: "G921904", nomeObra: "OBRA G", Data: "2026-11-04T09:49:00", codigoControle: "1", nomePeca: "P-32", produto: "PILAR", grupo: "P", secao: "40X60", volume: 2.83, responsavelEquipe: "FULANO" },
        { siglaObra: "L998701", nomeObra: "OBRA L", Data: "2026-11-05T10:00:00", codigoControle: "2", nomePeca: "L-1", grupo: "LABN", volume: 1 },
      ],
      "2026-11",
      PRODUTOS,
    );
    assert.deepEqual(s.linhas.map((l) => [l.siglaObra, l.linha]), [["G921904", "ESTRUTURA"]]);
    assert.equal(s.linhas[0].responsavelEquipe, undefined);
    assert.deepEqual(motivos(s.fora), { "Peças das obras de venda mercantil (sigla sem G)": 1 });
  });

  it("projetos: todas as peças do mês (também as recusadas depois e as das obras mercantis), cada uma com o volume dela", () => {
    const s = FONTES_PLANNIX.PROJETO.separar(
      [
        { Unidade: "Unidade 01", siglaObra: "G878501", Data: "2026-11-03T00:00:00", codigoControle: "1", nomePeca: "ESC-2", codPeca: 305751, produto: "ESCADA", volume: 0.802, quantidade: 13, pesoTotalPeca: 2046.65, status: "LIBERADA" },
        { Unidade: "Unidade 02", siglaObra: "L990901", Data: "2026-11-13T00:00:00", codigoControle: "2", nomePeca: "L-1", produto: "LAJE ALVEOLAR", volume: 1.5, quantidade: 9, status: "RECUSADA" },
      ],
      "2026-11",
      PRODUTOS,
    );
    assert.deepEqual(s.linhas.map((l) => [l.codigoControle, l.volume, l.status]), [["1", "0.802", "LIBERADA"], ["2", "1.5", "RECUSADA"]]);
    assert.equal(s.fora.size, 0);
  });
});

describe("Plannix: as peças nos registros do SIG (a linha e a unidade da busca)", () => {
  it("produção e projetos: a linha e a unidade do cadastro Produtos; o volume exato; o produto fora do cadastro é recusado, com o nome", () => {
    const p = lerListaDoPlannix(
      "PRODUCAO",
      [
        { siglaObra: "E1", nomeObra: "ESTACAS", unidade: "Unidade 02", data: "2026-11-10T07:00:00", codigoControle: "10", nomePeca: "E26-6", produto: "ESTACA", grupo: "E", secao: "26,5X26,5", comprimento: "6", volume: "0.421", linha: "ESTACAS", unidadeDaLinha: "2" },
        { siglaObra: "M2", unidade: "Unidade 02", data: "2026-11-10T07:00:00", codigoControle: "11", produto: "LAJE ALVEOLAR", volume: "1.74", linha: "ALVEOLARES", unidadeDaLinha: "2" },
        { siglaObra: "G1", unidade: "Unidade 01", data: "2026-11-10T07:00:00", codigoControle: "12", produto: "PILAR", volume: "0.1", linha: "ESTRUTURA", unidadeDaLinha: "1" },
        { siglaObra: "G1", unidade: "Unidade 01", data: "2026-11-10T07:00:00", codigoControle: "13", produto: "PEÇA NOVA", volume: "1" },
      ],
      2026,
      11,
    );
    assert.ok(p.ok);
    assert.deepEqual(p.registros.map((r) => [r.obra?.codigo, r.unidade, r.linha?.codigo, r.quantidade.toString()]), [
      ["E1", 2, "ESTACAS", "0.421"],
      ["M2", 2, "ALVEOLARES", "1.74"],
      ["G1", 1, "ESTRUTURA", "0.1"],
    ]);
    const [estaca] = p.registros;
    assert.deepEqual(estaca.campos.data, new Date(Date.UTC(2026, 10, 10)));
    assert.equal(estaca.campos.grupo, "E");
    assert.equal(estaca.campos.secao, "26,5X26,5");
    assert.equal(estaca.campos.codigoControle, "10");
    assert.equal(estaca.campos.quantidadePecas, 1);
    assert.deepEqual(p.rejeicoes.map((r) => [r.linha, r.codigo]), [[4, "LINHA_INVALIDA"]]);
    assert.match(p.rejeicoes[0].mensagem, /O produto "PEÇA NOVA" não está em Cadastros Gerais › Controladoria › Produtos \(peça 13\)/);

    const j = lerListaDoPlannix("PROJETO", [{ siglaObra: "G878501", unidade: "Unidade 01", data: "2026-11-03T00:00:00", nomePeca: "ESC-2", codPeca: "305751", produto: "ESCADA", volume: "0.802", peso: "2046.65", linha: "ESTRUTURA", unidadeDaLinha: "1" }], 2026, 11);
    assert.ok(j.ok);
    assert.equal(j.registros[0].campos.codigoPeca, "305751");
    assert.equal(String(j.registros[0].campos.pesoKg), "2046.65");
  });

  it("uma linha de Serviços (tipo OBRA): a peça leva a linha, a unidade Serviços e o tipo; o retrato de antes, sem o tipo, fica na linha de produto", () => {
    const s = FONTES_PLANNIX.MONTAGEM.separar(
      [{ siglaObra: "G921904", nomeObra: "OBRA G", Data: "2026-11-04T09:49:00", codigoControle: "7", nomePeca: "TM-1", produto: "Tesoura Metálica", volume: 0.5 }],
      "2026-11",
      PRODUTOS,
    );
    assert.deepEqual(s.linhas.map((l) => [l.linha, l.unidadeDaLinha, l.tipoDaLinha]), [["METÁLICA", "3", "OBRA"]]);
    const m = lerListaDoPlannix("MONTAGEM", s.linhas, 2026, 11);
    assert.ok(m.ok);
    assert.deepEqual(m.registros.map((r) => [r.unidade, r.linha]), [[3, { tipo: "OBRA", codigo: "METÁLICA" }]]);
    const antes = lerListaDoPlannix("MONTAGEM", [{ siglaObra: "G1", data: "2026-11-04T09:49:00", codigoControle: "8", volume: "1", linha: "ESTRUTURA", unidadeDaLinha: "1" }], 2026, 11);
    assert.ok(antes.ok);
    assert.deepEqual(antes.registros[0].linha, { tipo: "PRODUTO", codigo: "ESTRUTURA" });
  });

  it("expedição: a linha e a unidade da busca, o volume adotado; montagem: a linha e a unidade da busca", () => {
    const e = lerListaDoPlannix(
      "EXPEDICAO",
      [
        { siglaObra: "E826405", numeroCarga: "8082", data: "2026-11-26T03:00:00", codigoControle: "1", nomePeca: "ES26-12", volume: "0.8427", peso: "2096.51", linha: "ESTACAS", unidadeDaLinha: "2" },
        { siglaObra: "G1", numeroCarga: "9", data: "2026-11-26T03:00:00", codigoControle: "2", nomePeca: "XX26-8", volume: "0", peso: "5000", linha: "ESTRUTURA", unidadeDaLinha: "1" },
        { siglaObra: "L1", numeroCarga: "9", data: "2026-11-26T03:00:00", codigoControle: "3", nomePeca: "L-200", volume: "0.637", peso: "1593.83", linha: "ALVEOLARES", unidadeDaLinha: "2" },
      ],
      2026,
      11,
    );
    assert.ok(e.ok);
    assert.deepEqual(e.registros.map((r) => [r.unidade, r.linha?.codigo, r.quantidade.toFixed(6), r.campos.numeroCarga]), [
      [2, "ESTACAS", "0.842700", "8082"],
      // Sem volume: a seção de 26 cm (+0,5) ao quadrado vezes 8 m, como a coluna V. Adot. da planilha.
      [1, "ESTRUTURA", "0.561800", "9"],
      [2, "ALVEOLARES", "0.637000", "9"],
    ]);
    const m = lerListaDoPlannix(
      "MONTAGEM",
      [
        { siglaObra: "G1", data: "2026-11-04T09:49:00", grupo: "LABN", secao: "LABN20.10", volume: "1.2", linha: "ALVEOLARES", unidadeDaLinha: "2" },
        { siglaObra: "G1", data: "2026-11-04T09:49:00", grupo: "P", volume: "2.83", linha: "ESTRUTURA", unidadeDaLinha: "1" },
      ],
      2026,
      11,
    );
    assert.ok(m.ok);
    assert.deepEqual(m.registros.map((r) => [r.unidade, r.linha?.codigo, r.quantidade.toString()]), [[2, "ALVEOLARES", "1.2"], [1, "ESTRUTURA", "2.83"]]);
  });

  it("o cadastro Produtos: a chave do nome sem diferença de maiúsculas, acentos e espaços; a laje maciça nos Alveolares só na Expedição", () => {
    assert.equal(chaveDoProduto("  Laje   Maciça "), "LAJE MACICA");
    const carga = (produto: string) => [{ siglaObra: "G1", numCarga: 1, Data: "2026-11-05T10:00:00", pecas: [{ CodigoControle: "1", NomePeca: "LMP-1", Volume: 1, Peso: 2500, StatusPeca: "EXPEDIDA", produto }] }];
    assert.equal(FONTES_PLANNIX.EXPEDICAO.separar(carga("laje maciça"), "2026-11", PRODUTOS).linhas[0].linha, "ALVEOLARES");
    const producao = [{ FaseProducao: "CONCRETAGEM", status: "Liberado", codigoControle: "1", Data: "2026-11-05T10:00:00", produto: "LAJE MACIÇA", siglaObra: "G1", volume: 1 }];
    assert.equal(FONTES_PLANNIX.PRODUCAO.separar(producao, "2026-11", PRODUTOS).linhas[0].linha, "ESTRUTURA");
  });
});

describe("Plannix: o retrato e a prévia", () => {
  const retrato: RetratoDoRm = {
    formato: "SIG · Plannix",
    versao: 1,
    competencia: "2026-11",
    buscadoEm: "2026-12-17T19:00:00.000Z",
    tipos: {
      PRODUCAO: { sentenca: "producao", origem: "PLANNIX", parametros: { dataInicial: "2026-11-01", dataFinal: "2026-11-30" }, linhas: [{ siglaObra: "M2", unidade: "Unidade 02", data: "2026-11-10T07:00:00", codigoControle: "11", produto: "LAJE ALVEOLAR", volume: "1.74", linha: "ALVEOLARES", unidadeDaLinha: "2" }], lidas: 2, fora: [{ motivo: "Concretagens recusadas", linhas: 1 }] },
      MONTAGEM: { sentenca: "pecasMontadas", origem: "PLANNIX", linhas: [], lidas: 0, fora: [] },
    },
  };

  it("o retrato do Plannix: o mesmo gzip do RM, lido de volta igual; a origem diz Plannix e a rota", () => {
    const conteudo = gravarRetrato(retrato);
    assert.ok(ehRetratoDoRm(conteudo));
    assert.deepEqual(lerRetrato(conteudo), retrato);
    assert.equal(origemDoRetrato(retrato.tipos.PRODUCAO!), "Plannix (producao)");
    assert.equal(origemDoRetrato({ sentenca: "BPM.CONTR.005", linhas: [], lidas: 0, fora: [] }), "TOTVS RM (BPM.CONTR.005)");
  });

  it("a prévia: o tipo pelo nome do Plannix, o que importar, o mês sem registros e a competência errada", async () => {
    const meses: Competencia[] = Array.from({ length: 11 }, (_, i) => ({ id: `c${i + 1}`, ano: 2026, mes: i + 1, status: "EM_CONFERENCIA" }));
    const fontes: FontesAnalise = { doAno: async () => meses, primeira: async () => meses[0], assinaturaEmVigor: async () => "outra" };
    const r = await analisarRetrato(retrato, meses[10], () => true, fontes);
    const porTipo = Object.fromEntries(r.abas.map((a) => [a.tipo, a]));
    assert.equal(porTipo.PRODUCAO.aba, "Produção (m³)");
    assert.equal(porTipo.PRODUCAO.rotulo, "Plannix (producao)");
    assert.deepEqual(porTipo.PRODUCAO.meses.map((m) => [m.anoMes, m.acao, m.registros]), [["2026-11", "IMPORTAR", 1]]);
    assert.match(porTipo.MONTAGEM.mensagem ?? "", /O Plannix não tem registros de 11\/2026/);
    await assert.rejects(analisarRetrato(retrato, meses[9], () => true, fontes), /A busca no Plannix é de 11\/2026/);
  });
});

// ---------------------------------------------------------------------------
// O cliente da API, contra um Plannix de mentira.

const CHAVE = "plan_live_chave-de-mentira-do-teste-0123456789";
type Forcada = { status: number; corpo?: unknown };
const estado = { fila: [] as Forcada[], abertas: 0, maximoAbertas: 0, demoraMs: 0 };
const pedidos: Array<{ url: string; authorization?: string }> = [];
const servidor = createServer((req: IncomingMessage, res: ServerResponse) => {
  req.resume();
  req.on("end", () => {
    pedidos.push({ url: req.url!, authorization: req.headers.authorization });
    estado.abertas++;
    estado.maximoAbertas = Math.max(estado.maximoAbertas, estado.abertas);
    const responder = (status: number, x: unknown) => {
      estado.abertas--;
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(x));
    };
    setTimeout(() => {
      const f = estado.fila.shift();
      if (f) return responder(f.status, f.corpo ?? {});
      if (req.headers.authorization !== `Bearer ${CHAVE}`) return responder(401, { status: 401, title: "Unauthorized", errorCode: "API_KEY_INVALID", traceId: "t-1" });
      const url = new URL(req.url!, "http://x");
      if (url.pathname.endsWith("/test")) return responder(200, { status: "ok", clientCode: "BP08M11", keySlot: 1, keyExpiresAt: null, serverTime: "2026-12-17T18:49:27Z" });
      if (url.pathname.endsWith("/bi/producao")) return responder(200, [{ codigoControle: "1", FaseProducao: "CONCRETAGEM" }]);
      responder(401, { status: 401, title: "Unauthorized", errorCode: "UNAUTHENTICATED", traceId: "t-2" });
    }, estado.demoraMs);
  });
});

const antes = { url: env.PLANNIX_API_URL, chave: env.PLANNIX_API_KEY, limites: { ...limites }, relogio: { ...relogio } };
const esperas: number[] = [];

const recusa = (codigo: string, texto?: RegExp) => (e: unknown) => {
  assert.ok(e instanceof PlannixError, String(e));
  assert.equal(e.codigo, codigo);
  assert.notEqual(e.status as number, 401);
  if (texto) assert.match(e.message, texto);
  // A chave nunca vai às mensagens (a tela e o log).
  assert.equal(e.message.includes(CHAVE), false);
  return true;
};

describe("Plannix: o cliente da API pelas regras do guia (16/12/2026)", () => {
  before(async () => {
    await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
  });
  after(() => {
    Object.assign(env, { PLANNIX_API_URL: antes.url, PLANNIX_API_KEY: antes.chave });
    Object.assign(limites, antes.limites);
    Object.assign(relogio, antes.relogio);
    servidor.closeAllConnections();
    servidor.close();
  });
  beforeEach(() => {
    Object.assign(env, { PLANNIX_API_URL: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/public/v1/`, PLANNIX_API_KEY: CHAVE });
    Object.assign(limites, antes.limites, { porChamadaMs: 2_000 });
    Object.assign(relogio, { esperar: async (ms: number) => void esperas.push(ms) });
    esperas.length = 0;
    estado.fila = [];
    estado.maximoAbertas = 0;
    estado.demoraMs = 0;
  });

  it("sem a chave no .env: pede a configuração (503, nunca 401), sem chamar o Plannix", async () => {
    env.PLANNIX_API_KEY = "";
    const n = pedidos.length;
    await assert.rejects(consultarPlannix("producao", { dataInicial: "2026-11-01", dataFinal: "2026-11-30" }), recusa("SEM_CONFIGURACAO", /PLANNIX_API_KEY/));
    await assert.rejects(testarChaveDoPlannix(), recusa("SEM_CONFIGURACAO"));
    assert.equal(pedidos.length, n);
  });

  it("a chave em Authorization: Bearer; a rota /bi com o período; o Testar Chave pelo /test", async () => {
    const n = pedidos.length;
    assert.deepEqual(await consultarPlannix("producao", { dataInicial: "2026-11-01", dataFinal: "2026-11-30" }), [{ codigoControle: "1", FaseProducao: "CONCRETAGEM" }]);
    const t = await testarChaveDoPlannix();
    assert.equal(t.cliente, "BP08M11");
    assert.equal(t.validadeDaChave, null);
    const feitos = pedidos.slice(n);
    assert.deepEqual(feitos.map((p) => p.url), ["/public/v1/bi/producao?dataInicial=2026-11-01&dataFinal=2026-11-30", "/public/v1/test"]);
    assert.ok(feitos.every((p) => p.authorization === `Bearer ${CHAVE}`));
  });

  it("o 429 BI_LIMITE_CLIENTE espera 125 s e repete; o de consultas por minuto, 2 s, 4 s…; o andamento conta a espera", async () => {
    estado.fila = [
      { status: 429, corpo: { status: 429, errorCode: "BI_LIMITE_CLIENTE" } },
      { status: 429, corpo: { status: 429, errorCode: "API_RATE_LIMIT_EXCEEDED" } },
      { status: 429, corpo: { status: 429, errorCode: "API_RATE_LIMIT_EXCEEDED" } },
    ];
    const andamento: string[] = [];
    const r = await consultarPlannix("producao", { dataInicial: "2026-11-01", dataFinal: "2026-11-30" }, (t) => andamento.push(t));
    assert.ok(Array.isArray(r));
    assert.deepEqual(esperas, [125_000, 2_000, 4_000]);
    assert.match(andamento[0], /esperando 125 segundos \(tentativa 2 de 6\)/);
  });

  it("6 recusas pelo limite: Plannix ocupado (429), sem 7ª tentativa", async () => {
    estado.fila = Array.from({ length: 6 }, () => ({ status: 429, corpo: { errorCode: "BI_LIMITE_CLIENTE" } }));
    const n = pedidos.length;
    await assert.rejects(consultarPlannix("producao", { dataInicial: "2026-11-01", dataFinal: "2026-11-30" }), recusa("PLANNIX_OCUPADO"));
    assert.equal(pedidos.length - n, 6);
    assert.equal(esperas.length, 5);
  });

  it("sem esperar (a aba aberta do Acompanhamento da Operação): o primeiro 429 já é o erro, sem espera nem 2ª tentativa", async () => {
    estado.fila = [{ status: 429, corpo: { status: 429, errorCode: "BI_LIMITE_CLIENTE" } }];
    const n = pedidos.length;
    await assert.rejects(consultarPlannix("producao", {}, undefined, { semEsperar: true }), (e: unknown) => {
      assert.ok(e instanceof PlannixError);
      assert.equal(e.status, 429);
      assert.equal(e.codigo, "BI_LIMITE_CLIENTE");
      return true;
    });
    assert.equal(pedidos.length - n, 1);
    assert.deepEqual(esperas, []);
  });

  it("a chave recusada e a rota que não existe não se repetem; o 500 traz o traceId; o 400, o detalhe", async () => {
    env.PLANNIX_API_KEY = "outra-chave";
    let n = pedidos.length;
    await assert.rejects(consultarPlannix("producao", { dataInicial: "2026-11-01", dataFinal: "2026-11-30" }), recusa("CHAVE_RECUSADA", /API_KEY_INVALID/));
    assert.equal(pedidos.length - n, 1);
    env.PLANNIX_API_KEY = CHAVE;
    n = pedidos.length;
    await assert.rejects(consultarPlannix("naoExiste", {}), recusa("ROTA_INEXISTENTE", /naoExiste/));
    assert.equal(pedidos.length - n, 1);
    estado.fila = [{ status: 500, corpo: { status: 500, errorCode: "INTERNAL_ERROR", traceId: "abc-123" } }];
    await assert.rejects(consultarPlannix("producao", {}), recusa("INTERNAL_ERROR", /traceId para o suporte do Plannix é abc-123/));
    estado.fila = [{ status: 400, corpo: { status: 400, errorCode: "VALIDATION_ERROR", detail: "dataInicial é obrigatório" } }];
    await assert.rejects(consultarPlannix("producao", {}), recusa("VALIDATION_ERROR", /dataInicial é obrigatório/));
    assert.deepEqual(esperas, []);
  });

  it("uma consulta por vez: duas pedidas juntas não chegam juntas ao Plannix", async () => {
    estado.demoraMs = 50;
    await Promise.all([consultarPlannix("producao", {}), consultarPlannix("producao", {}), consultarPlannix("producao", {})]);
    assert.equal(estado.maximoAbertas, 1);
  });
});
