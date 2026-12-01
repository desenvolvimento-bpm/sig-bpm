import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";

import { env } from "../src/config/env.js";
import { arquivoDosResultadosVendidos } from "../src/services/cenarios/planilhaPremissas.js";
import { esperaDoLimite, ExternoError, ferramentaPlanejamento, limites, mesmoInstante, relogio } from "../src/services/conectividade/ferramentaPlanejamento.js";

/**
 * A Ferramenta de Planejamento pela chave de API (regras do TI, 30/11/2026): a chave em todo GET, o X-Origem, o 401 sem repetir, o
 * 429 com a espera, o 5xx / tempo esgotado / sem conexão com até 3 tentativas e o teto, os 409 da simulação salva de novo e a
 * conversão das premissas no arquivo do Importar Valores. Uma Ferramenta de Mentira local; o relógio das esperas é de mentira.
 */

const CHAVE = "pv_live_chave-de-mentira-do-teste-0123456789";
const SIMULACAO = { id: "sim-1", nome: "Carteira 2027", descricao: null, atualizadoEm: "2026-11-30T13:40:12.345Z", atualizadoPor: "planejamento@bpm.com.br", temFoto: true, calculadoEm: "2026-11-30T13:40:10.120Z", anos: [2027], resumo: {} };
const PREMISSAS = {
  simulacao: { id: "sim-1", nome: "Carteira 2027" },
  ano: 2027,
  calculadoEm: SIMULACAO.calculadoEm,
  etiquetas: 3,
  abas: [
    {
      aba: "matriz",
      nome: "Matriz",
      linhas: [
        { venda: "Global", secao: "JORNADA", linha: null, premissa: "Dias Úteis", und: "dia", variacaoMaxima: null, meses: { jan: 21, fev: 19, mar: 22, abr: 20, mai: 20, jun: 21, jul: 22, ago: 21, set: 21, out: 21, nov: 19, dez: 22 } },
        { venda: "Global", secao: "PRODUÇÃO E SERVIÇOS", linha: "Estrutura (m³)", premissa: "Demanda Diária", und: "m³/dia", variacaoMaxima: null, meses: { jan: 41.2, fev: 39.8 } },
      ],
    },
    { aba: "indicadores", nome: "Indicadores Manuais", linhas: [{ grupo: "Técnico", indicador: "Liberação de Projetos: Matriz", und: "m³", variacaoMaxima: null, meses: { jan: 900 } }] },
  ],
};

/** As respostas forçadas, na ordem (cada pedido consome a primeira); sem elas, a API normal. `pendurar`: não responde. */
type Forcada = { status: number; corpo?: unknown; html?: string; headers?: Record<string, string>; pendurar?: boolean };
const estado = { fila: [] as Forcada[], simulacao: { ...SIMULACAO }, premissas: { ...PREMISSAS } };
const pedidos: Array<{ metodo: string; url: string; authorization?: string; origem?: string }> = [];
const servidor = createServer((req: IncomingMessage, res: ServerResponse) => {
  req.resume();
  req.on("end", () => {
    pedidos.push({ metodo: req.method!, url: req.url!, authorization: req.headers.authorization, origem: req.headers["x-origem"] as string | undefined });
    const json = (status: number, x: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(JSON.stringify(x));
    };
    const url = new URL(req.url!, "http://x");
    if (url.pathname.startsWith("/redireciona/")) {
      res.writeHead(302, { Location: `https://outro.exemplo${url.pathname.slice("/redireciona".length)}` });
      return res.end();
    }
    const f = estado.fila.shift();
    if (f?.pendurar) return; // não responde (o tempo esgotado)
    if (f) {
      if (f.html !== undefined) {
        res.writeHead(f.status, { "Content-Type": "text/html", ...f.headers });
        return res.end(f.html);
      }
      return json(f.status, f.corpo ?? {}, f.headers);
    }
    if (req.headers.authorization !== `Bearer ${CHAVE}`) return json(401, { error: "Chave de API inválida", code: "UNAUTHORIZED" });
    const rota = url.pathname.replace(/^\/api\/v1/, "");
    if (rota === "/resultado-vendido/simulacoes") return json(200, { data: [estado.simulacao] });
    if (rota === "/resultado-vendido/simulacoes/sim-1") return json(200, { data: estado.simulacao });
    if (rota === "/resultado-vendido/simulacoes/sim-1/premissas-sig") {
      if (url.searchParams.get("ano") !== "2027") return json(404, { error: "Simulação sem premissas para este ano: abra e salve a simulação para gerar os números", code: "NOT_FOUND" });
      return json(200, { data: estado.premissas });
    }
    if (rota.startsWith("/resultado-vendido/simulacoes/")) return json(404, { error: "Simulação não encontrada", code: "NOT_FOUND" });
    json(404, { error: "Rota não encontrada", code: "NOT_FOUND" });
  });
});

const antes = { url: env.PLANEJAMENTO_API_URL, chave: env.PLANEJAMENTO_API_KEY, origem: env.PLANEJAMENTO_API_ORIGEM, limites: { ...limites }, relogio: { ...relogio } };
/** O relógio de mentira: as esperas avançam o tempo na hora e ficam anotadas. */
let agora = 0;
const esperas: number[] = [];
let base = "";

const recusa = (status: number, codigo: string, texto?: RegExp) => (e: unknown) => {
  assert.ok(e instanceof ExternoError, String(e));
  assert.equal(e.status, status);
  assert.equal(e.codigo, codigo);
  if (texto) assert.match(e.message, texto);
  // A chave nunca vai às mensagens (a tela e o log).
  assert.equal(e.message.includes(CHAVE), false);
  return true;
};

describe("Ferramenta de Planejamento — a chave de API e as regras do TI (30/11/2026)", () => {
  before(async () => {
    await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api/v1/`;
  });
  after(() => {
    Object.assign(env, { PLANEJAMENTO_API_URL: antes.url, PLANEJAMENTO_API_KEY: antes.chave, PLANEJAMENTO_API_ORIGEM: antes.origem });
    Object.assign(limites, antes.limites);
    Object.assign(relogio, antes.relogio);
    servidor.closeAllConnections();
    servidor.close();
  });
  beforeEach(() => {
    Object.assign(env, { PLANEJAMENTO_API_URL: base, PLANEJAMENTO_API_KEY: CHAVE, PLANEJAMENTO_API_ORIGEM: "teste" });
    Object.assign(limites, antes.limites, { porChamadaMs: 300 });
    agora = 0;
    esperas.length = 0;
    Object.assign(relogio, {
      agora: () => agora,
      esperar: async (ms: number) => {
        esperas.push(ms);
        agora += ms;
      },
    });
    estado.fila = [];
    estado.simulacao = { ...SIMULACAO };
    estado.premissas = { ...PREMISSAS };
  });

  it("sem a chave no .env: a situação diz (sem a chave), e as consultas pedem a configuração (503, nunca 401), sem chamar a Ferramenta", async () => {
    env.PLANEJAMENTO_API_KEY = "";
    const s = ferramentaPlanejamento.situacao();
    assert.deepEqual(s, { endereco: base.replace(/\/$/, ""), configurada: false, origem: "teste" });
    const n = pedidos.length;
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(503, "SEM_CONFIGURACAO", /PLANEJAMENTO_API_KEY/));
    assert.equal(pedidos.length, n);
  });

  it("a chave em Authorization: Bearer em todo GET, o X-Origem teste, nenhum POST /token; a situação nunca mostra a chave", async () => {
    const n = pedidos.length;
    assert.deepEqual(await ferramentaPlanejamento.testarChave(), { simulacoes: 1 });
    await ferramentaPlanejamento.simulacao("sim-1");
    await ferramentaPlanejamento.premissasSig("sim-1", 2027, "matriz");
    const feitos = pedidos.slice(n);
    assert.deepEqual(
      feitos.map((p) => `${p.metodo} ${p.url}`),
      ["GET /api/v1/resultado-vendido/simulacoes", "GET /api/v1/resultado-vendido/simulacoes/sim-1", "GET /api/v1/resultado-vendido/simulacoes/sim-1/premissas-sig?ano=2027&aba=matriz"],
    );
    assert.equal(feitos.every((p) => p.authorization === `Bearer ${CHAVE}` && p.origem === "teste"), true);
    assert.equal(JSON.stringify(ferramentaPlanejamento.situacao()).includes(CHAVE.slice(0, 12)), false);
  });

  it("o X-Origem vem da PLANEJAMENTO_API_ORIGEM (sig só na produção, pelo docker-compose)", async () => {
    env.PLANEJAMENTO_API_ORIGEM = "sig";
    const n = pedidos.length;
    await ferramentaPlanejamento.simulacoes();
    assert.equal(pedidos[n].origem, "sig");
    assert.equal(ferramentaPlanejamento.situacao().origem, "sig");
  });

  it("401 (a chave inválida, revogada ou vencida): CHAVE_RECUSADA com a data de vencimento, sem repetir", async () => {
    env.PLANEJAMENTO_API_KEY = "pv_live_revogada";
    const n = pedidos.length;
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(502, "CHAVE_RECUSADA", /inválida, foi revogada ou venceu.*30\/11\/2027.*administrador/));
    assert.equal(pedidos.length, n + 1);
    assert.deepEqual(esperas, []);
  });

  it("403 (da rede e da API), 404 (da API e do endereço) e 400: mensagens próprias, sem repetir", async () => {
    estado.fila = [{ status: 403, corpo: { error: "Sem permissão", code: "FORBIDDEN" } }];
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(403, "SEM_PERMISSAO_NA_FERRAMENTA", /conta de serviço/));
    estado.fila = [{ status: 403, html: "<html>nginx</html>" }];
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(403, "ACESSO_RECUSADO", /rede interna/));
    await assert.rejects(ferramentaPlanejamento.premissasSig("sim-1", 2030), recusa(404, "NOT_FOUND", /abra e salve/));
    estado.fila = [{ status: 404, html: "<html>404</html>" }];
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(503, "ENDERECO_NAO_ENCONTRADO", /PLANEJAMENTO_API_URL/));
    const n = pedidos.length;
    estado.fila = [{ status: 400, corpo: { error: "ano fora de 2000 a 2100", code: "VALIDATION_ERROR" } }];
    await assert.rejects(ferramentaPlanejamento.premissasSig("sim-1", 1999), recusa(422, "VALIDATION_ERROR", /ano fora/));
    assert.equal(pedidos.length, n + 1);
    assert.deepEqual(esperas, []);
  });

  it("429: espera o Retry-After e repete até 2 vezes; na 3ª recusa, LIMITE", async () => {
    estado.fila = [
      { status: 429, corpo: {}, headers: { "Retry-After": "2" } },
      { status: 429, corpo: {}, headers: { "RateLimit-Reset": "3" } },
    ];
    assert.equal((await ferramentaPlanejamento.simulacoes()).length, 1);
    assert.deepEqual(esperas, [2000, 3000]);
    esperas.length = 0;
    agora = 0;
    const n = pedidos.length;
    estado.fila = [1, 2, 3].map(() => ({ status: 429, corpo: {}, headers: { "Retry-After": "1" } }));
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(429, "LIMITE", /60 por minuto.*1 segundo/));
    assert.equal(pedidos.length, n + 3);
    assert.deepEqual(esperas, [1000, 1000]);
  });

  it("429 com a espera acima de 20 s: não repete, e a mensagem diz quando tentar", async () => {
    const n = pedidos.length;
    estado.fila = [{ status: 429, corpo: {}, headers: { "RateLimit-Reset": "42" } }];
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(429, "LIMITE", /42 segundos/));
    assert.equal(pedidos.length, n + 1);
    assert.deepEqual(esperas, []);
  });

  it("a espera do 429: Retry-After em segundos ou data, RateLimit-Reset, o RateLimit com reset= e, sem eles, 5 s", () => {
    assert.equal(esperaDoLimite(new Headers({ "Retry-After": "7" })), 7000);
    const d = esperaDoLimite(new Headers({ "Retry-After": new Date(Date.now() + 10_000).toUTCString() }));
    assert.ok(d > 8000 && d <= 10_000, String(d));
    assert.equal(esperaDoLimite(new Headers({ "RateLimit-Reset": "12" })), 12_000);
    assert.equal(esperaDoLimite(new Headers({ RateLimit: "limit=60, remaining=0, reset=9" })), 9000);
    assert.equal(esperaDoLimite(new Headers()), 5000);
  });

  it("5xx: até 3 tentativas, com as esperas de 1 s e 3 s; na 3ª falha, ERRO_NA_FERRAMENTA", async () => {
    estado.fila = [
      { status: 503, corpo: { error: "Indisponível", code: "EXTERNAL_UNAVAILABLE" } },
      { status: 500, corpo: { error: "Falha", code: "INTERNAL_ERROR" } },
    ];
    assert.equal((await ferramentaPlanejamento.simulacoes()).length, 1);
    assert.deepEqual(esperas, [1000, 3000]);
    esperas.length = 0;
    agora = 0;
    const n = pedidos.length;
    estado.fila = [1, 2, 3].map(() => ({ status: 500, corpo: { error: "Falha", code: "INTERNAL_ERROR" } }));
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(502, "ERRO_NA_FERRAMENTA", /3 tentativas.*equipe do Planejamento/));
    assert.equal(pedidos.length, n + 3);
  });

  it("o tempo esgotado: até 3 tentativas, depois TEMPO_ESGOTADO (504)", async () => {
    const n = pedidos.length;
    estado.fila = [{ status: 0, pendurar: true }, { status: 0, pendurar: true }, { status: 0, pendurar: true }];
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(504, "TEMPO_ESGOTADO", /não respondeu.*3 tentativas/));
    assert.equal(pedidos.length, n + 3);
    assert.deepEqual(esperas, [1000, 3000]);
  });

  it("sem conexão: até 3 tentativas, depois SEM_CONEXAO, com o endereço", async () => {
    env.PLANEJAMENTO_API_URL = "http://127.0.0.1:9/api/v1";
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(502, "SEM_CONEXAO", /127\.0\.0\.1:9.*3 tentativas/));
    assert.deepEqual(esperas, [1000, 3000]);
  });

  it("o teto de 45 s: a espera que passaria do teto não acontece (menos tentativas)", async () => {
    limites.tetoMs = 3500;
    const n = pedidos.length;
    estado.fila = [1, 2, 3].map(() => ({ status: 502, corpo: {} }));
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(502, "ERRO_NA_FERRAMENTA", /2 tentativas/));
    assert.equal(pedidos.length, n + 2);
    assert.deepEqual(esperas, [1000]);
    estado.fila = [];
  });

  it("o endereço que redireciona: o SIG não segue (a chave não vai a outro endereço)", async () => {
    env.PLANEJAMENTO_API_URL = base.replace("/api/v1/", "/redireciona/api/v1");
    const n = pedidos.length;
    await assert.rejects(ferramentaPlanejamento.simulacoes(), recusa(502, "REDIRECIONAMENTO", /outro\.exemplo/));
    assert.equal(pedidos.length, n + 1);
  });

  it("a leitura do Importar Resultados: a origem com o calculadoEm e o atualizadoEm; a simulação salva no meio da leitura, 409", async () => {
    const { origem, premissas } = await ferramentaPlanejamento.lerResultadoVendido("sim-1", 2027);
    assert.deepEqual(origem, { simulacaoId: "sim-1", simulacaoNome: "Carteira 2027", ano: 2027, calculadoEm: SIMULACAO.calculadoEm, atualizadoEm: SIMULACAO.atualizadoEm });
    assert.equal(premissas.abas.length, 2);
    estado.premissas = { ...PREMISSAS, calculadoEm: "2026-11-30T14:00:00.000Z" };
    await assert.rejects(ferramentaPlanejamento.lerResultadoVendido("sim-1", 2027), recusa(409, "SIMULACAO_MUDOU"));
  });

  it("a conferência do Gravar: a mesma versão passa; salva de novo, 409; apagada, 404", async () => {
    const { origem } = await ferramentaPlanejamento.lerResultadoVendido("sim-1", 2027);
    const ok = await ferramentaPlanejamento.conferirAntesDeGravar(origem);
    assert.equal(ok.premissas.calculadoEm, SIMULACAO.calculadoEm);
    estado.simulacao = { ...SIMULACAO, atualizadoEm: "2026-11-30T15:00:00.000Z" };
    await assert.rejects(ferramentaPlanejamento.conferirAntesDeGravar(origem), recusa(409, "SIMULACAO_MUDOU", /Nada foi gravado/));
    estado.simulacao = { ...SIMULACAO, calculadoEm: "2026-11-30T15:00:00.000Z" };
    await assert.rejects(ferramentaPlanejamento.conferirAntesDeGravar(origem), recusa(409, "SIMULACAO_MUDOU"));
    await assert.rejects(ferramentaPlanejamento.conferirAntesDeGravar({ ...origem, simulacaoId: "apagada" }), recusa(404, "SIMULACAO_APAGADA", /apagada/));
  });

  it("o mesmo instante: pela data, não pelo texto; os dois nulos também", () => {
    assert.equal(mesmoInstante("2026-11-30T13:40:10.120Z", "2026-11-30T10:40:10.120-03:00"), true);
    assert.equal(mesmoInstante(null, null), true);
    assert.equal(mesmoInstante(null, "2026-11-30T13:40:10.120Z"), false);
  });

  it("converte as premissas da API no arquivo lido do Importar Valores (as descrições, os meses e sem a justificativa)", () => {
    const r = arquivoDosResultadosVendidos("Resultado Vendido · Carteira 2027 (2027)", [...PREMISSAS.abas, { aba: "dre", nome: "DRE", linhas: [] }]);
    assert.deepEqual(r.abas, ["Matriz", "Indicadores Manuais"]);
    assert.equal(r.erros.length, 0);
    assert.match(r.avisos[0], /DRE/);
    assert.deepEqual(r.linhas[0].descricao, ["Global", "JORNADA", "", "Dias Úteis"]);
    assert.equal(r.linhas[0].doTipo, "1");
    assert.equal(r.linhas[1].meses[0], 41.2);
    assert.equal(r.linhas[1].meses[2], null);
    assert.equal("justificativa" in r.linhas[0], false);
    assert.deepEqual(r.linhas[2].descricao, ["Técnico", "Liberação de Projetos: Matriz"]);
    assert.equal(r.linhas[2].doTipo, "manuais");
    assert.match(arquivoDosResultadosVendidos("x", []).erros[0], /nenhuma das abas/);
  });
});
