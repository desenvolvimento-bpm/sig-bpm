import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";

/**
 * O cliente da API do Plannix (17/12/2026, pedido do Adão), pelas regras do guia do Davi Dagostim, do Planejamento
 * (`Consulta ao Plannix/API-Plannix-para-SIG.md`, 16/12/2026):
 * - só leitura (GET, resposta em JSON, sem paginação), com a chave de API no `Authorization: Bearer` — a chave fica só no .env
 *   do backend (PLANNIX_API_KEY) e nunca sai daqui (nem nas respostas, nem nas mensagens, nem no log);
 * - o limite é de 2 consultas /bi ao mesmo tempo para a BPM inteira (o Planejamento também consulta): todas as chamadas deste
 *   backend passam por uma fila, uma por vez;
 * - o 429 BI_LIMITE_CLIENTE (mais de 2 ao mesmo tempo) espera 125 s e repete; o 429 API_RATE_LIMIT_EXCEEDED (mais de 120 por
 *   minuto), 2 s, 4 s, 8 s…; até 6 tentativas, e então "Plannix ocupado";
 * - o 401 (a chave ausente ou errada; o UNAUTHENTICATED é a rota que não existe), o 400 e o 500 não se repetem; o 500 traz o
 *   traceId, que vai ao suporte do Plannix;
 * - cada consulta tem até 120 s (a ficha das peças de uma obra chega a 5 MB).
 *
 * Os erros nunca saem como 401 (no SIG, ele desconecta o usuário).
 */

const NOME = "Plannix";

export class PlannixError extends Error {
  constructor(
    readonly status: 400 | 422 | 429 | 502 | 503 | 504,
    message: string,
    readonly codigo?: string,
  ) {
    super(message);
  }
}

/** Os limites das chamadas (guia do Davi, 16/12/2026); os testes os encurtam. */
export const limites = {
  porChamadaMs: 120_000,
  tentativas: 6,
  /** O 429 BI_LIMITE_CLIENTE: o Plannix bloqueia a BPM por cerca de 2 minutos. */
  esperaDoLimiteDaBpmMs: 125_000,
  /** O 429 API_RATE_LIMIT_EXCEEDED: a primeira espera, que dobra a cada tentativa. */
  esperaDoLimitePorMinutoMs: 2_000,
};
/** O relógio das esperas (os testes o trocam, para não esperar de verdade). */
export const relogio = { esperar: (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)) };

/** O endereço da API (a PLANNIX_API_URL), sem a barra do fim. */
export const enderecoDoPlannix = () => env.PLANNIX_API_URL.replace(/\/+$/, "");
/** A chave de API está no .env do backend. */
export const plannixConfigurado = () => !!env.PLANNIX_API_KEY?.trim();

type CorpoDeErro = { status?: number; title?: string; detail?: string; errorCode?: string; traceId?: string };

const emSegundos = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return `${s} ${s === 1 ? "segundo" : "segundos"}`;
};

/** A fila das chamadas: uma por vez neste backend (o limite do Plannix é da BPM inteira). */
let fila: Promise<unknown> = Promise.resolve();
function naFila<T>(fn: () => Promise<T>): Promise<T> {
  const vez = fila.then(fn, fn);
  fila = vez.catch(() => undefined);
  return vez;
}

/** Um GET, uma vez, com o tempo limite; sem resposta, o erro diz o endereço. */
async function chamarUmaVez(caminho: string): Promise<Response> {
  const headers = new Headers({ Accept: "application/json", "User-Agent": "SIG-BPM (Fechamento Mensal)" });
  headers.set("Authorization", `Bearer ${env.PLANNIX_API_KEY!.trim()}`);
  try {
    return await fetch(`${enderecoDoPlannix()}${caminho}`, { method: "GET", headers, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(limites.porChamadaMs) });
  } catch (e) {
    const tempo = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw tempo
      ? new PlannixError(504, `O ${NOME} não respondeu em ${emSegundos(limites.porChamadaMs)}.`, "TEMPO_ESGOTADO")
      : new PlannixError(502, `Não foi possível falar com o ${NOME} em ${enderecoDoPlannix()}: confira a internet do servidor e o endereço (PLANNIX_API_URL).`, "SEM_CONEXAO");
  }
}

async function corpoDeErro(r: Response): Promise<CorpoDeErro | null> {
  try {
    const x = (await r.json()) as unknown;
    return x && typeof x === "object" ? (x as CorpoDeErro) : null;
  } catch {
    return null;
  }
}

/** O erro de uma resposta que não é 200 nem 429 (o 401 nunca vai ao navegador como 401). */
function erroDa(status: number, corpo: CorpoDeErro | null, rota: string): PlannixError {
  const codigo = corpo?.errorCode ?? "";
  const detalhe = corpo?.detail?.trim();
  if (status >= 300 && status < 400)
    return new PlannixError(502, `O endereço do ${NOME} (${enderecoDoPlannix()}) redireciona, e o SIG não segue redirecionamentos (a chave não vai a outro endereço): confira a PLANNIX_API_URL.`, "REDIRECIONAMENTO");
  if (status === 401 && codigo === "UNAUTHENTICATED")
    return new PlannixError(502, `A rota ${rota} não existe no ${NOME} (401 UNAUTHENTICATED).`, "ROTA_INEXISTENTE");
  if (status === 401)
    return new PlannixError(502, `A chave de API do SIG no ${NOME} está ausente ou foi recusada (${codigo || "401"}): avise o Davi Dagostim, do Planejamento, ou o TI.`, "CHAVE_RECUSADA");
  if (status === 400) return new PlannixError(422, `O ${NOME} recusou os parâmetros da rota ${rota}${detalhe ? `: ${detalhe}` : ""}.`, codigo || "PARAMETROS");
  if (status >= 500)
    return new PlannixError(
      502,
      `O ${NOME} falhou na rota ${rota} (${status}${codigo ? ` ${codigo}` : ""})${corpo?.traceId ? `; o traceId para o suporte do Plannix é ${corpo.traceId}` : ""}.`,
      codigo || "ERRO_NO_PLANNIX",
    );
  return new PlannixError(502, `O ${NOME} respondeu ${status} na rota ${rota}${detalhe ? `: ${detalhe}` : ""}.`, codigo || undefined);
}

/**
 * Um GET com as esperas do guia: o 429 da BPM inteira espera 125 s, o de consultas por minuto 2 s, 4 s, 8 s…, até 6
 * tentativas. `aoEsperar` diz à tela o que está acontecendo ("O Plannix está ocupado: esperando 125 segundos"). Com `semEsperar` (a
 * consulta da aba aberta do Acompanhamento da Operação, 21/12/2026), o primeiro 429 já é o erro: a tela mostra os valores da última consulta.
 */
async function chamar(caminho: string, rota: string, aoEsperar?: (texto: string) => void, semEsperar = false): Promise<unknown> {
  let esperaPorMinuto = limites.esperaDoLimitePorMinutoMs;
  for (let tentativa = 1; tentativa <= limites.tentativas; tentativa++) {
    const r = await chamarUmaVez(caminho);
    if (r.status === 200) {
      try {
        return (await r.json()) as unknown;
      } catch {
        throw new PlannixError(502, `O ${NOME} devolveu uma resposta que não é JSON na rota ${rota}.`, "RESPOSTA_INVALIDA");
      }
    }
    const corpo = await corpoDeErro(r);
    if (r.status !== 429) throw erroDa(r.status, corpo, rota);
    if (semEsperar) throw new PlannixError(429, `O ${NOME} atingiu o limite de consultas da BPM.`, corpo?.errorCode ?? "PLANNIX_OCUPADO");
    if (tentativa === limites.tentativas) break;
    const daBpm = corpo?.errorCode === "BI_LIMITE_CLIENTE";
    const espera = daBpm ? limites.esperaDoLimiteDaBpmMs : esperaPorMinuto;
    if (!daBpm) esperaPorMinuto *= 2;
    logger("warn", "Plannix ocupado", { rota, codigo: corpo?.errorCode ?? null, tentativa, esperaMs: espera });
    aoEsperar?.(
      daBpm
        ? `O ${NOME} está atendendo outras consultas da BPM: esperando ${emSegundos(espera)} (tentativa ${tentativa + 1} de ${limites.tentativas})`
        : `O ${NOME} pediu menos consultas por minuto: esperando ${emSegundos(espera)}`,
    );
    await relogio.esperar(espera);
  }
  throw new PlannixError(429, `O ${NOME} está ocupado (${limites.tentativas} tentativas): tente de novo em alguns minutos.`, "PLANNIX_OCUPADO");
}

const SEM_CONFIGURACAO = () =>
  new PlannixError(503, `O ${NOME} não está configurado neste servidor: falta a chave de API (a variável PLANNIX_API_KEY, no .env do backend; o TI configura).`, "SEM_CONFIGURACAO");

/** Os parâmetros da rota (as datas em aaaa-mm-dd). */
export type ParametrosPlannix = Record<string, string>;

/** Uma rota /bi do Plannix (pela fila); a resposta é a lista de linhas (ou o objeto) da rota, sem mudança. */
export function consultarPlannix(
  rota: string,
  parametros: ParametrosPlannix,
  aoEsperar?: (texto: string) => void,
  opcoes: { semEsperar?: boolean } = {},
): Promise<unknown> {
  if (!plannixConfigurado()) return Promise.reject(SEM_CONFIGURACAO());
  const caminho = `/bi/${rota}?${new URLSearchParams(parametros).toString()}`;
  return naFila(async () => {
    const inicio = Date.now();
    const resposta = await chamar(caminho, rota, aoEsperar, opcoes.semEsperar);
    logger("info", "Consulta ao Plannix", { rota, parametros, linhas: Array.isArray(resposta) ? resposta.length : null, ms: Date.now() - inicio });
    return resposta;
  });
}

export type TesteDoPlannix = { cliente: string | null; validadeDaChave: string | null; horaDoServidor: string | null; ms: number };

/** O Testar Chave: o GET /test (não entra no limite das consultas /bi). */
export async function testarChaveDoPlannix(): Promise<TesteDoPlannix> {
  if (!plannixConfigurado()) throw SEM_CONFIGURACAO();
  const inicio = Date.now();
  const r = await chamarUmaVez("/test");
  if (r.status !== 200) throw erroDa(r.status, await corpoDeErro(r), "test");
  const corpo = (await r.json().catch(() => null)) as { status?: string; clientCode?: string; keyExpiresAt?: string | null; serverTime?: string } | null;
  if (corpo?.status !== "ok") throw new PlannixError(502, `O ${NOME} não confirmou a chave (status ${corpo?.status ?? "ausente"}).`, "CHAVE_NAO_CONFIRMADA");
  return { cliente: corpo.clientCode ?? null, validadeDaChave: corpo.keyExpiresAt ?? null, horaDoServidor: corpo.serverTime ?? null, ms: Date.now() - inicio };
}
