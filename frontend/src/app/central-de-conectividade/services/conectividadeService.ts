import { api } from "@/lib/api";

/** A Biblioteca de APIs (24/10/2026): o catálogo, a prévia, os acessos e os bloqueios (a sessão do SIG). */
const base = "/proxy/conectividade";

export type Parametro = { nome: string; descricao: string; obrigatorio: boolean; exemplo: string };
export type Formato = "dados" | "visual";
export type ApiDoCatalogo = {
  codigo: string;
  nome: string;
  origem: "Resultados Empresariais" | "Realizado por Obra" | "Cenários";
  descricao: string;
  exige: string;
  formatos: Formato[];
  parametros: Parametro[];
  alcanca: boolean;
  bloqueio: { bloqueadoPor: string | null; bloqueadoEm: string } | null;
};
/** O modo da API (a API_EXTERNA do backend, que só o TI liga): desligada, só por HTTPS ou também por HTTP. */
export type ModoDaApi = "desligada" | "https" | "http";
export type Catalogo = { modo: ModoDaApi; podeEditar: boolean; duracaoDoToken: number; apis: ApiDoCatalogo[] };

export type Coluna = { chave: string; titulo: string; tipo: "texto" | "numero" | "percentual" };
export type Visual = { titulo: string; largura: number; altura: number; svg: string };
export type Previa =
  | { api: string; formato: "dados"; colunas: Coluna[]; linhas: Array<Record<string, string | number | null>> }
  | { api: string; formato: "visual"; visuais: Visual[] };

export type TipoDeBloqueio = "API" | "USUARIO" | "ENDERECO";
export type Acessos = {
  dias: number;
  todos: boolean;
  totais: { pedidos: number; recusados: number; usuarios: number; enderecos: number };
  porDia: Array<{ dia: string; atendidos: number; recusados: number }>;
  porUsuario: Array<{ usuarioId: string; nome: string; total: number; recusados: number; ultimo: string; enderecos: string[]; bloqueado: boolean }>;
  porEndereco: Array<{ endereco: string; total: number; recusados: number; ultimo: string; usuarios: string[]; bloqueado: boolean }>;
  porApi: Array<{ codigo: string; nome: string; total: number; recusados: number }>;
  ultimos: Array<{ quando: string; usuario: string; endereco: string | null; api: string; formato: string | null; status: number | null; motivo: string | null; ms: number | null }>;
  bloqueios: Array<{ tipo: TipoDeBloqueio; valor: string; nome: string }>;
};

export const conectividadeService = {
  catalogo: async () => (await api.get<{ data: Catalogo }>(`${base}/catalogo`)).data.data,
  previa: async (codigo: string, params: Record<string, string>) => (await api.get<{ data: Previa; meta: Record<string, unknown> }>(`${base}/previa/${codigo}`, { params })).data,
  acessos: async (dias: number) => (await api.get<{ data: Acessos }>(`${base}/acessos`, { params: { dias } })).data.data,
  bloquear: async (tipo: TipoDeBloqueio, valor: string, bloqueado: boolean) =>
    (await api.put<{ data: { tipo: TipoDeBloqueio; valor: string; bloqueado: boolean } }>(`${base}/bloqueios`, { tipo, valor, bloqueado })).data.data,
};

/** O endereço da API para os aplicativos: o do SIG aberto, com /api/v1. */
export const enderecoDaApi = () => (typeof window === "undefined" ? "/api/v1" : `${window.location.origin}/api/v1`);

/**
 * Copia o texto (24/10/2026): a área de transferência do navegador só existe em HTTPS; no endereço HTTP do SIG, o
 * copiar de antes (um campo escondido e o comando copy).
 */
export async function copiarTexto(texto: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(texto);
    return;
  }
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.setAttribute("readonly", "");
  campo.style.position = "fixed";
  campo.style.opacity = "0";
  document.body.appendChild(campo);
  campo.select();
  document.execCommand("copy");
  campo.remove();
}

/**
 * A tela Externo (27/11/2026), aba Ferramenta de Planejamento: a situação da integração e as APIs do Resultado Vendido dela, com
 * a chave de API do .env do servidor (regra do TI, 30/11/2026: a tela só diz se ela está configurada). O Importar Resultados dos
 * Cenários Analíticos / Premissas usa as mesmas rotas.
 */
const externo = "/proxy/conectividade/externo/planejamento";

export type SituacaoDaFerramenta = {
  endereco: string;
  /** A chave de API está no .env do servidor (sim/não; nunca a chave). */
  configurada: boolean;
  /** O X-Origem das chamadas ("teste" fora da produção; "sig" na produção). */
  origem: string;
};
export type SimulacaoDaFerramenta = {
  id: string;
  nome: string;
  descricao: string | null;
  atualizadoEm: string;
  atualizadoPor: string;
  temFoto: boolean;
  calculadoEm: string | null;
  anos: number[];
  resumo: { receitaLiquida: number | null; margemContribuicao: number | null; m3: number | null; obras: number | null; negocios: number | null };
};
export type AbaDaFerramenta = "matriz" | "filial" | "servicos" | "indicadores";
export const ABAS_DA_FERRAMENTA: Array<{ chave: AbaDaFerramenta; nome: string }> = [
  { chave: "matriz", nome: "Matriz" },
  { chave: "filial", nome: "Filial" },
  { chave: "servicos", nome: "Serviços" },
  { chave: "indicadores", nome: "Indicadores Manuais" },
];
export const MESES_DA_FERRAMENTA = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;
export type LinhaDaFerramenta = Record<string, string | number | null | Record<string, number>> & { variacaoMaxima?: number | string | null; meses: Record<string, number> };
export type PremissasDaFerramenta = {
  simulacao: { id: string; nome: string };
  ano: number;
  calculadoEm: string | null;
  etiquetas: number | null;
  abas: Array<{ aba: AbaDaFerramenta; nome: string; linhas: LinhaDaFerramenta[] }>;
};
/** Uma resposta da Ferramenta pelo SIG, com o tempo da chamada. */
export type RespostaDaFerramenta<T> = { data: T; meta: { ms: number } };

export const externoService = {
  situacao: async () => (await api.get<{ data: SituacaoDaFerramenta }>(externo)).data.data,
  /** O Testar Chave: um GET na lista das simulações, com a chave. */
  testarChave: async () => (await api.get<RespostaDaFerramenta<{ simulacoes: number }>>(`${externo}/chave`)).data,
  simulacoes: async () => (await api.get<RespostaDaFerramenta<SimulacaoDaFerramenta[]>>(`${externo}/simulacoes`)).data,
  simulacao: async (id: string) => (await api.get<RespostaDaFerramenta<SimulacaoDaFerramenta>>(`${externo}/simulacoes/${encodeURIComponent(id)}`)).data,
  premissasSig: async (id: string, ano: number, aba?: AbaDaFerramenta) =>
    (await api.get<RespostaDaFerramenta<PremissasDaFerramenta>>(`${externo}/simulacoes/${encodeURIComponent(id)}/premissas-sig`, { params: { ano, ...(aba ? { aba } : {}) } })).data,
};

/** A aba TOTVS RM (14/12/2026): a conexão do SIG com o RM (sem a senha) e as sentenças que ele usa. */
export type SituacaoDoRm = {
  endereco: string | null;
  enderecoDataServer: string | null;
  usuario: string | null;
  /** A senha está no .env do servidor (sim/não; nunca a senha). */
  senhaConfigurada: boolean;
  configurado: boolean;
  coligada: number;
  sistema: string;
  importacoes: Array<{ tipo: string; rotulo: string; sentenca: string; sistema: string; coligadaDaChave: number; parametros: string[]; porDia: boolean }>;
  cadastros: Array<{ rotulo: string; sentenca: string; ativa: boolean }>;
};
export type TesteDoRm = { sentenca: string; dia: string; linhas: number; ms: number };

export const totvsRmService = {
  situacao: async () => (await api.get<{ data: SituacaoDoRm }>("/proxy/conectividade/externo/totvs-rm")).data.data,
  /** O Testar Conexão: as devoluções de hoje (uma sentença leve, só leitura). */
  testar: async () => (await api.get<{ data: TesteDoRm }>("/proxy/conectividade/externo/totvs-rm/teste")).data.data,
};

/** A aba Plannix (17/12/2026): o endereço da API, se a chave está configurada (nunca a chave) e as rotas das importações. */
export type SituacaoDoPlannix = {
  endereco: string;
  configurado: boolean;
  /** A espera quando o Plannix recusa por excesso de consultas da BPM ao mesmo tempo (125 s) e as tentativas. */
  esperaDoLimiteSegundos: number;
  tentativas: number;
  importacoes: Array<{ tipo: string; rotulo: string; rota: string; parametros: string[]; regra: string }>;
};
export type TesteDoPlannix = { cliente: string | null; validadeDaChave: string | null; horaDoServidor: string | null; ms: number };

export const plannixService = {
  situacao: async () => (await api.get<{ data: SituacaoDoPlannix }>("/proxy/conectividade/externo/plannix")).data.data,
  /** O Testar Chave: o GET /test do Plannix (fora do limite das consultas /bi). */
  testar: async () => (await api.get<{ data: TesteDoPlannix }>("/proxy/conectividade/externo/plannix/teste")).data.data,
};

/** O código do erro da Ferramenta (SEM_CONFIGURACAO, CHAVE_RECUSADA, LIMITE, SEM_CONEXAO…), da resposta do SIG. */
export const codigoDoErroExterno = (e: unknown) => (e as { response?: { data?: { codigo?: unknown } } })?.response?.data?.codigo as string | undefined;
