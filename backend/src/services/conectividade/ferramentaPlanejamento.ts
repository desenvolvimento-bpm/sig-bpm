import { env } from "../../config/env.js";

/**
 * A Ferramenta de Planejamento (27/11/2026, pedido do Adão; Central de Conectividade / Externo): o SIG lê a API do Resultado
 * Vendido dela — a lista das simulações e as premissas do SIG de cada uma (Matriz, Filial, Serviços e Indicadores Manuais),
 * o mesmo conteúdo do botão “Exportar Premissas (SIG)” da tela Resultado Vendido —, que o botão Do Planejamento do Importar Valores
 * (Cenários Analíticos / Premissas) leva à lista dos arquivos a importar.
 *
 * As regras do TI (Eduardo, 30/11/2026):
 * - só o backend chama a API, pelo endereço da PLANEJAMENTO_API_URL (https://planejamento.bpm.com.br/api/v1, certificado
 *   válido, só da rede interna), e só GETs; o SIG não segue redirecionamentos (3xx é erro) e confere o certificado;
 * - a autenticação é a chave de API da conta de serviço do SIG (PLANEJAMENTO_API_KEY, só no .env do backend), em
 *   `Authorization: Bearer` em toda chamada; a chave nunca sai daqui (nem nas respostas, nem nas mensagens, nem no log);
 * - toda chamada leva o `X-Origem` (PLANEJAMENTO_API_ORIGEM): "teste" fora da produção, "sig" só pelo docker-compose dela;
 * - o 401 (a chave inválida, revogada ou vencida) não se repete; o 429 espera o Retry-After / RateLimit-Reset e repete até
 *   2 vezes (com a espera de até 20 s); o 5xx, o tempo esgotado e a falha de conexão repetem até 3 tentativas (15 s cada,
 *   teto de 45 s); o 400 e o certificado recusado nunca se repetem.
 *
 * Os erros não usam o 401 (no SIG, ele desconecta o usuário).
 */

export class ExternoError extends Error {
  constructor(
    readonly status: 403 | 404 | 409 | 422 | 429 | 502 | 503 | 504,
    message: string,
    readonly codigo?: string,
    /** A falha passageira (tempo esgotado, sem conexão), que se repete. */
    readonly repetivel = false,
  ) {
    super(message);
  }
}

/** Uma simulação do Resultado Vendido, como a API da Ferramenta devolve (rv-simulacoes e rv-simulacao). */
export type SimulacaoDaFerramenta = {
  id: string;
  nome: string;
  descricao: string | null;
  atualizadoEm: string;
  atualizadoPor: string;
  /** A simulação tem as premissas do SIG gravadas (a foto de quando foi salva). */
  temFoto: boolean;
  calculadoEm: string | null;
  /** Os anos com as premissas do SIG. */
  anos: number[];
  resumo: { receitaLiquida: number | null; margemContribuicao: number | null; m3: number | null; obras: number | null; negocios: number | null };
};

/** As abas das premissas do SIG na API da Ferramenta (o parâmetro aba). */
export const ABAS_DA_FERRAMENTA = { matriz: "Matriz", filial: "Filial", servicos: "Serviços", indicadores: "Indicadores Manuais" } as const;
export type AbaDaFerramenta = keyof typeof ABAS_DA_FERRAMENTA;

/** Uma linha das premissas do SIG (rv-premissas-sig): a identificação (venda, seção, linha, premissa e und.; nos indicadores, grupo, indicador e und.), a variação máxima e os doze meses. */
export type LinhaDaFerramenta = Record<string, unknown> & { variacaoMaxima?: number | string | null; meses?: Record<string, unknown> };
export type PremissasDaFerramenta = {
  simulacao: { id: string; nome: string };
  ano: number;
  calculadoEm: string | null;
  etiquetas: number | null;
  abas: Array<{ aba: string; nome: string; linhas: LinhaDaFerramenta[] }>;
};

/**
 * A origem de uma importação do Resultado Vendido (30/11/2026, regra do TI): a simulação e a versão dela que a
 * pré-visualização leu. Vai com a gravação, que a confere de novo na Ferramenta antes de gravar.
 */
export type OrigemDoResultadoVendido = { simulacaoId: string; simulacaoNome: string; ano: number; calculadoEm: string | null; atualizadoEm: string };

/** A chave de hoje vence em 30/11/2027 (TI, 30/11/2026); a chave nova troca só a PLANEJAMENTO_API_KEY do .env e esta data. */
export const VENCIMENTO_DA_CHAVE = "30/11/2027";
const NOME = "Ferramenta de Planejamento";

/** Os limites das chamadas (regras do TI, 30/11/2026); os testes os encurtam. */
export const limites = {
  /** O tempo de cada chamada. */
  porChamadaMs: 15_000,
  /** O teto de uma consulta, com as repetições e as esperas. */
  tetoMs: 45_000,
  /** As esperas antes da 2ª e da 3ª tentativa (5xx, tempo esgotado, sem conexão): até 3 tentativas. */
  esperas: [1_000, 3_000],
  /** O 429: repete só com a espera de até 20 s, até 2 vezes; sem Retry-After nem RateLimit-Reset, espera 5 s. */
  esperaMaximaDoLimiteMs: 20_000,
  repeticoesDoLimite: 2,
  esperaPadraoDoLimiteMs: 5_000,
};
/** O relógio das esperas (os testes o trocam, para não esperar de verdade). */
export const relogio = { agora: () => Date.now(), esperar: (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)) };

/** O endereço da API da Ferramenta (a PLANEJAMENTO_API_URL), sem a barra do fim. */
export const enderecoDaFerramenta = () => env.PLANEJAMENTO_API_URL.replace(/\/+$/, "");
/** A chave de API está no .env do backend. */
export const configurada = () => !!env.PLANEJAMENTO_API_KEY?.trim();
/** O X-Origem de todas as chamadas: "teste" fora da produção (o padrão); "sig" só pelo docker-compose da produção. */
export const origemDasChamadas = () => env.PLANEJAMENTO_API_ORIGEM;

type CorpoDaApi = { data?: unknown; error?: string; code?: string };
const corpoDe = async (r: Response): Promise<CorpoDaApi | null> => {
  try {
    const x = (await r.json()) as unknown;
    return x && typeof x === "object" ? (x as CorpoDaApi) : null;
  } catch {
    return null;
  }
};

const segundos = (ms: number) => Math.max(1, Math.ceil(ms / 1000));
const emSegundos = (ms: number) => `${segundos(ms)} ${segundos(ms) === 1 ? "segundo" : "segundos"}`;

/** Um GET à API da Ferramenta (o caminho depois de /api/v1), uma vez, com o tempo limite; sem resposta, o erro diz o endereço. */
async function chamarUmaVez(caminho: string, tempoMs: number): Promise<Response> {
  const headers = new Headers({ Accept: "application/json", "User-Agent": "SIG-BPM (Central de Conectividade)", "X-Origem": origemDasChamadas() });
  headers.set("Authorization", `Bearer ${env.PLANEJAMENTO_API_KEY!.trim()}`);
  try {
    return await fetch(`${enderecoDaFerramenta()}${caminho}`, { method: "GET", headers, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(tempoMs) });
  } catch (e) {
    const tempo = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    // O certificado HTTPS recusado (vencido, de outro nome, sem a cadeia…): o SIG nunca ignora a verificação, e não repete.
    const causa = String((e as { cause?: { code?: unknown } })?.cause?.code ?? "");
    if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ALTNAME|TLS|SSL/i.test(causa)) {
      throw new ExternoError(
        502,
        `O certificado HTTPS da ${NOME} (${enderecoDaFerramenta()}) não foi aceito (${causa}): o SIG não ignora a verificação; o TI confere o certificado.`,
        "CERTIFICADO",
      );
    }
    throw tempo
      ? new ExternoError(504, `A ${NOME} (${enderecoDaFerramenta()}) não respondeu em ${emSegundos(tempoMs)}.`, "TEMPO_ESGOTADO", true)
      : new ExternoError(
          502,
          `Não foi possível falar com a ${NOME} em ${enderecoDaFerramenta()}: confira se ela está no ar e se o endereço (PLANEJAMENTO_API_URL) está certo.`,
          "SEM_CONEXAO",
          true,
        );
  }
}

/** A espera do 429, pelo Retry-After (segundos ou data) ou pelo RateLimit-Reset (segundos); sem eles, 5 s. */
export function esperaDoLimite(h: Headers): number {
  const ra = h.get("retry-after")?.trim();
  if (ra) {
    const s = Number(ra);
    if (Number.isFinite(s) && s >= 0) return Math.ceil(s * 1000);
    const d = Date.parse(ra);
    if (Number.isFinite(d)) return Math.max(0, d - Date.now());
  }
  const reset = h.get("ratelimit-reset")?.trim() ?? /(?:^|[;,\s])reset=(\d+)/i.exec(h.get("ratelimit") ?? "")?.[1];
  if (reset) {
    const s = Number(reset);
    // Os segundos que faltam; um instante (segundos desde 1970), o que falta até ele.
    if (Number.isFinite(s) && s >= 0) return s > 1e9 ? Math.max(0, s * 1000 - Date.now()) : Math.ceil(s * 1000);
  }
  return limites.esperaPadraoDoLimiteMs;
}

type Resposta = { status: number; corpo: CorpoDaApi | null; redirecionaPara: string | null };

/**
 * Um GET à API da Ferramenta com as repetições do TI: o 5xx, o tempo esgotado e a falha de conexão até 3 tentativas (as
 * esperas de `limites.esperas`); o 429, até 2 vezes, se a espera for de até 20 s; tudo dentro do teto de 45 s. O resto (2xx,
 * 3xx, 4xx) volta para quem chamou.
 */
async function chamar(caminho: string): Promise<Resposta> {
  const inicio = relogio.agora();
  const restante = () => limites.tetoMs - (relogio.agora() - inicio);
  // Depois da espera, sobra pelo menos 1 s para outra chamada dentro do teto? Senão, não repete.
  const esperarParaRepetir = async (ms: number | undefined) => {
    if (ms === undefined || restante() - ms < 1_000) return false;
    await relogio.esperar(ms);
    return true;
  };
  let falhas = 0;
  let limitadas = 0;
  for (;;) {
    let r: Response;
    try {
      r = await chamarUmaVez(caminho, Math.min(limites.porChamadaMs, Math.max(1, restante())));
    } catch (e) {
      if (e instanceof ExternoError && e.repetivel) {
        if (await esperarParaRepetir(limites.esperas[falhas])) {
          falhas++;
          continue;
        }
        if (falhas > 0) throw new ExternoError(e.status, `${e.message} (${falhas + 1} tentativas)`, e.codigo);
      }
      throw e;
    }
    if (r.status >= 300 && r.status < 400) return { status: r.status, corpo: null, redirecionaPara: r.headers.get("location") ?? "outro endereço" };
    const corpo = await corpoDe(r);
    if (r.status >= 500) {
      if (await esperarParaRepetir(limites.esperas[falhas])) {
        falhas++;
        continue;
      }
      const msg = corpo?.error?.trim();
      throw new ExternoError(
        502,
        `A ${NOME} falhou (${r.status}${corpo?.code ? ` ${corpo.code}` : ""}${msg ? `: ${msg}` : ""}) em ${falhas + 1} ${falhas === 0 ? "tentativa" : "tentativas"}: tente mais tarde; persistindo, avise a equipe do Planejamento.`,
        "ERRO_NA_FERRAMENTA",
      );
    }
    if (r.status === 429) {
      const espera = esperaDoLimite(r.headers);
      if (espera <= limites.esperaMaximaDoLimiteMs && limitadas < limites.repeticoesDoLimite && (await esperarParaRepetir(espera))) {
        limitadas++;
        continue;
      }
      throw new ExternoError(429, `A ${NOME} recebeu muitas chamadas do SIG (o limite é de 60 por minuto): tente de novo em ${emSegundos(espera)}.`, "LIMITE");
    }
    return { status: r.status, corpo, redirecionaPara: null };
  }
}

const SEM_CONFIGURACAO = () =>
  new ExternoError(
    503,
    `A ${NOME} não está configurada neste servidor: falta a chave de API do SIG (a variável PLANEJAMENTO_API_KEY, no .env do backend; o TI configura).`,
    "SEM_CONFIGURACAO",
  );

const CHAVE_RECUSADA = () =>
  new ExternoError(
    502,
    `A chave de API do SIG no Planejamento é inválida, foi revogada ou venceu (a atual vale até ${VENCIMENTO_DA_CHAVE}): avise o administrador do Planejamento ou o TI.`,
    "CHAVE_RECUSADA",
  );

/** O erro de uma consulta que não deu certo (3xx, 401, 403, 404, 400; nunca o 401 para o navegador). */
function erroDa(r: Resposta): ExternoError {
  if (r.redirecionaPara)
    return new ExternoError(
      502,
      `O endereço da API da ${NOME} (${enderecoDaFerramenta()}) redireciona para ${r.redirecionaPara}, e o SIG não segue redirecionamentos (a chave não vai a outro endereço): confira com o TI a variável PLANEJAMENTO_API_URL.`,
      "REDIRECIONAMENTO",
    );
  const { status, corpo } = r;
  const msg = corpo?.error?.trim();
  if (status === 401) return CHAVE_RECUSADA();
  // O 403 sem o JSON da API: o servidor de entrada da Ferramenta recusou este servidor (a API aceita só a rede interna).
  if (status === 403 && !corpo) return new ExternoError(403, `O servidor da ${NOME} recusou o acesso deste servidor (403): a API aceita só chamadas da rede interna; o TI confere a rede.`, "ACESSO_RECUSADO");
  if (status === 403) return new ExternoError(403, `A conta de serviço do SIG no Planejamento não tem a leitura do Resultado Vendido (403): avise o administrador do Planejamento.`, "SEM_PERMISSAO_NA_FERRAMENTA");
  if (status === 404 && !corpo) return new ExternoError(503, `O endereço da API da ${NOME} (${enderecoDaFerramenta()}) não foi encontrado (404): confira com o TI a variável PLANEJAMENTO_API_URL.`, "ENDERECO_NAO_ENCONTRADO");
  if (status === 404) return new ExternoError(404, msg ? `A ${NOME} não encontrou: ${msg}.` : `A ${NOME} não encontrou a simulação (ou o ano) pedida.`, corpo?.code ?? "NAO_ENCONTRADO");
  if (status === 400 || status === 422) return new ExternoError(422, msg ? `A ${NOME} recusou os parâmetros: ${msg}.` : `A ${NOME} recusou os parâmetros.`, corpo?.code ?? "PARAMETROS");
  return new ExternoError(502, msg ? `A ${NOME} respondeu ${status}: ${msg}` : `A ${NOME} respondeu ${status}.`, corpo?.code);
}

/** O mesmo instante (o calculadoEm e o atualizadoEm de duas leituras; os dois nulos também). */
export const mesmoInstante = (a: string | null | undefined, b: string | null | undefined) => (!a || !b ? !a && !b : Date.parse(a) === Date.parse(b));
/** A data e a hora de Brasília, para as mensagens. */
export const quandoNoBrasil = (x: string | null | undefined) =>
  x ? new Date(x).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : "—";

export type SituacaoDaFerramenta = {
  endereco: string;
  /** A chave de API está no .env (sim/não; nunca a chave nem o começo dela). */
  configurada: boolean;
  /** O X-Origem das chamadas ("teste" fora da produção). */
  origem: string;
};

export const ferramentaPlanejamento = {
  /** O endereço e a situação da integração (sem a chave). */
  situacao(): SituacaoDaFerramenta {
    return { endereco: enderecoDaFerramenta(), configurada: configurada(), origem: origemDasChamadas() };
  },

  /** Um GET à API da Ferramenta (o caminho depois de /api/v1), com a chave de API e as repetições do TI. */
  async consultar<T>(caminho: string, consulta: Record<string, string | number | undefined> = {}): Promise<T> {
    if (!configurada()) throw SEM_CONFIGURACAO();
    const q = new URLSearchParams(Object.entries(consulta).flatMap(([k, v]) => (v === undefined || v === "" ? [] : [[k, String(v)]]))).toString();
    const r = await chamar(`${caminho}${q ? `?${q}` : ""}`);
    if (r.redirecionaPara || r.status < 200 || r.status >= 300) throw erroDa(r);
    if (!r.corpo || !("data" in r.corpo)) throw new ExternoError(502, `A ${NOME} respondeu fora do formato da API ({ data }).`, "FORMATO");
    return r.corpo.data as T;
  },

  simulacoes() {
    return this.consultar<SimulacaoDaFerramenta[]>("/resultado-vendido/simulacoes");
  },

  simulacao(id: string) {
    return this.consultar<SimulacaoDaFerramenta>(`/resultado-vendido/simulacoes/${encodeURIComponent(id)}`);
  },

  premissasSig(id: string, ano: number, aba?: AbaDaFerramenta) {
    return this.consultar<PremissasDaFerramenta>(`/resultado-vendido/simulacoes/${encodeURIComponent(id)}/premissas-sig`, { ano, aba });
  },

  /** O Testar Chave da tela Externo (TI, 30/11/2026): um GET na lista das simulações, com a chave. */
  async testarChave() {
    const lista = await this.simulacoes();
    return { simulacoes: Array.isArray(lista) ? lista.length : 0 };
  },

  /**
   * A leitura do Do Planejamento do Importar Valores (a pré-visualização): a simulação (o atualizadoEm, que as premissas não trazem) e as
   * premissas do ano, da mesma versão (o mesmo calculadoEm; a simulação salva de novo no meio da leitura recusa, 409).
   */
  async lerResultadoVendido(id: string, ano: number): Promise<{ origem: OrigemDoResultadoVendido; premissas: PremissasDaFerramenta }> {
    const s = await this.simulacao(id);
    const p = await this.premissasSig(id, ano);
    if (!mesmoInstante(p.calculadoEm, s.calculadoEm))
      throw new ExternoError(409, `A simulação ${s.nome} foi salva de novo no Planejamento durante a leitura: escolha-a de novo em Do Planejamento.`, "SIMULACAO_MUDOU");
    return { origem: { simulacaoId: s.id, simulacaoNome: s.nome, ano: p.ano ?? ano, calculadoEm: s.calculadoEm ?? null, atualizadoEm: s.atualizadoEm }, premissas: p };
  },

  /**
   * A conferência do Gravar (regra do TI, 30/11/2026): a simulação de novo — apagada, 404; o calculadoEm ou o atualizadoEm
   * diferente do da pré-visualização, 409 — e as premissas do ano, que a gravação confere valor a valor.
   */
  async conferirAntesDeGravar(o: OrigemDoResultadoVendido): Promise<{ origem: OrigemDoResultadoVendido; premissas: PremissasDaFerramenta }> {
    let s: SimulacaoDaFerramenta;
    try {
      s = await this.simulacao(o.simulacaoId);
    } catch (e) {
      if (e instanceof ExternoError && e.status === 404)
        throw new ExternoError(404, `A simulação ${o.simulacaoNome} não existe mais no Planejamento (foi apagada): nada foi gravado.`, "SIMULACAO_APAGADA");
      throw e;
    }
    const mudou = () =>
      new ExternoError(
        409,
        `A simulação ${s.nome} foi salva de novo no Planejamento depois da pré-visualização (antes: salva em ${quandoNoBrasil(o.atualizadoEm)}, calculada em ${quandoNoBrasil(o.calculadoEm)}; agora: salva em ${quandoNoBrasil(s.atualizadoEm)}, calculada em ${quandoNoBrasil(s.calculadoEm)}). Nada foi gravado: tire a simulação da lista do Importar Valores e escolha-a de novo em Do Planejamento para conferir.`,
        "SIMULACAO_MUDOU",
      );
    if (!mesmoInstante(s.calculadoEm, o.calculadoEm) || !mesmoInstante(s.atualizadoEm, o.atualizadoEm)) throw mudou();
    let p: PremissasDaFerramenta;
    try {
      p = await this.premissasSig(o.simulacaoId, o.ano);
    } catch (e) {
      if (e instanceof ExternoError && e.status === 404) throw mudou();
      throw e;
    }
    if (!mesmoInstante(p.calculadoEm, o.calculadoEm)) throw mudou();
    return { origem: { ...o, simulacaoNome: s.nome }, premissas: p };
  },
};
