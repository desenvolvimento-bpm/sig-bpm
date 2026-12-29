import { api } from "@/lib/api";

import type { Indicadores, LinhasResultados, MarcacaoComparavel, Resultados, ResultadosDaLinha, TipoDeIndicador } from "@/app/resultados-empresariais/services/relatoriosService";
import type { MarcacaoCenario } from "@/app/cenarios-e-projecoes/services/cenariosService";

/**
 * Os Comparativos de Resultados (08/12/2026, Análises Gerenciais; pedido do Adão): cada comparativo tem o nome, os Valores de
 * Referência (o realizado de um exercício ou um cenário), de um a quatro Valores para Comparação (cenários e, no máximo uma vez no
 * comparativo, o realizado) e a visualização (Particular ou Pública). A tela de cada um é a dos Resultados Empresariais com esses valores.
 */
export type Visualizacao = "PARTICULAR" | "PUBLICA";
/** Os Valores de Referência ou um dos Valores para Comparação, como o cadastro os grava. */
export type Fonte = { tipo: "REALIZADO"; ano: number } | { tipo: "CENARIO"; cenarioId: string };
export type DadosDoComparativo = { nome: string; referencia: Fonte; comparacoes: Fonte[]; visualizacao: Visualizacao };

export type ResumoDoComparativo = {
  id: string;
  nome: string;
  visualizacao: Visualizacao;
  referencia: { nome: string; disponivel: boolean } | null;
  comparacoes: Array<{ nome: string; disponivel: boolean }>;
  criadoPor: string;
  criadoEm: string;
  atualizadoEm: string;
  /** Quem criou o comparativo (ou o Administrador), com a edição da tela: o altera e o exclui. */
  podeAlterar: boolean;
};

/** As opções do cadastro: o realizado de cada exercício com competência fechada e os cenários que o usuário vê. */
export type OpcoesDoComparativo = {
  maximoDeComparacoes: number;
  realizados: Array<{ ano: number; nome: string; meses: number }>;
  /** `nome`: o nome, a versão e o exercício por extenso; `cenario` e `versao`, separados (a linha da lista, com as etiquetas). */
  cenarios: Array<{
    id: string;
    nome: string;
    cenario: string;
    versao: number;
    ano: number;
    tipo: "SINTETICO" | "ANALITICO";
    marcacao: MarcacaoCenario | null;
    particular: boolean;
    vigente: boolean;
  }>;
};

/** Uma escolha por extenso: o nome, o rótulo das colunas e se o usuário a alcança (o cenário existe e ele o vê). */
export type FonteDescrita = {
  chave: string;
  tipo: "REALIZADO" | "CENARIO";
  ano: number | null;
  cenarioId: string | null;
  tipoCenario: "SINTETICO" | "ANALITICO" | null;
  nome: string;
  rotulo: string;
  disponivel: boolean;
  motivo: string | null;
  particular: boolean;
  /** As partes do nome e as etiquetas da legenda: o nome sem a versão ("Realizado" no realizado), a versão, a marcação, a vigente e as competências fechadas (no realizado). */
  nomeCurto: string;
  versao: number | null;
  marcacao: MarcacaoCenario | null;
  vigente: boolean | null;
  competenciasFechadas: number | null;
};

export type Comparativo = {
  id: string;
  nome: string;
  visualizacao: Visualizacao;
  criadoPor: string;
  criadoEm: string;
  atualizadoPor: string | null;
  atualizadoEm: string;
  podeAlterar: boolean;
  /** As escolhas como o cadastro as grava (o modal Editar Comparativo, da lista, e o Configurar Comparativo, das telas). */
  dados: { referencia: Fonte | null; comparacoes: Fonte[] };
  referencia: FonteDescrita | null;
  /** Todas as comparações, na ordem, com a posição (a chave nas linhas e a cor das colunas). */
  comparacoes: Array<FonteDescrita & { posicao: MarcacaoComparavel }>;
  /** O exercício da referência e os meses dela (o realizado: os fechados; o cenário: os doze). */
  ano: number | null;
  meses: number[];
  abas: { departamentos: boolean; centros: boolean; linhas: boolean; semCentros: boolean };
};

/** Uma comparação nos dados de uma aba: a posição (a chave em `prova` nas linhas), o nome e os rótulos das colunas. */
export type ComparacaoNaAba = { chave: MarcacaoComparavel; nome: string; rotulo: string; ano: number; tipo: "REALIZADO" | "CENARIO"; rotuloDoMes: string; rotuloDoTotal: string };
/**
 * Os dados de uma visão, de Departamentos ou (08/12/2026) de um grupo de centros: os dos Resultados Empresariais, com as comparações (as
 * que têm a dimensão da aba), os avisos e as comparações sem centros de custo (os cenários sintéticos).
 */
export type ResultadosDoComparativo = Resultados & { comparacoes: ComparacaoNaAba[]; avisos: string[]; semCentros?: string[] };
/** Os dados de uma linha (08/12/2026): os da aba Linhas, com as comparações, os avisos e as comparações sem linhas (os cenários sintéticos). */
export type LinhaDoComparativo = ResultadosDaLinha & { comparacoes: ComparacaoNaAba[]; avisos: string[]; comparacoesSemLinhas?: string[] };
export type CentrosDoComparativo = { grupos: Array<{ grupo: string }>; semCentros: Array<{ codigo: string; nome: string }> };

/**
 * Os indicadores do Painel de Bordo (08/12/2026), no formato dos Painéis de Bordo: os da referência no lugar do realizado e, em `prova`
 * (pela posição), os de cada comparação; com uma comparação só, os dela também no orçado (a Comparação Padrão). `referencia` e
 * `comparacoes`: os nomes e os rótulos; `avisos`: as comparações no realizado com meses ainda não fechados.
 */
export type IndicadoresDoComparativo = Indicadores & {
  referencia: { nome: string; rotulo: string; rotuloDoMes: string; rotuloDoAcumulado: string };
  comparacoes: Array<{ chave: MarcacaoComparavel; nome: string; rotulo: string; ano: number; tipo: "REALIZADO" | "CENARIO"; rotuloDoMes: string; rotuloDoAcumulado: string }>;
  avisos: string[];
};

const base = "/proxy/comparativos-resultados";
const doMes = (ate: number | undefined) => (ate ? { ate } : {});

export const comparativosService = {
  listar: async () => (await api.get<{ data: { comparativos: ResumoDoComparativo[] } }>(base)).data.data.comparativos,
  /** As opções do modal: os cenários congelados (08/12/2026) e, com `comparativo` (o Editar e o Configurar), os já gravados nele. */
  opcoes: async (comparativo?: string) => (await api.get<{ data: OpcoesDoComparativo }>(`${base}/opcoes`, { params: comparativo ? { comparativo } : {} })).data.data,
  obter: async (id: string) => (await api.get<{ data: Comparativo }>(`${base}/${id}`)).data.data,
  criar: async (d: DadosDoComparativo) => (await api.post<{ data: { id: string; nome: string } }>(base, d)).data.data,
  alterar: async (id: string, d: DadosDoComparativo) => (await api.put<{ data: { id: string; nome: string } }>(`${base}/${id}`, d)).data.data,
  excluir: async (id: string) => (await api.delete<{ data: { id: string } }>(`${base}/${id}`)).data.data,
  visao: async (id: string, visao: number, ate?: number) => (await api.get<{ data: ResultadosDoComparativo }>(`${base}/${id}/resultados`, { params: { visao, ...doMes(ate) } })).data.data,
  departamentos: async (id: string, ate?: number) =>
    (await api.get<{ data: ResultadosDoComparativo }>(`${base}/${id}/resultados`, { params: { visao: "departamentos", ...doMes(ate) } })).data.data,
  centros: async (id: string, ate?: number) => (await api.get<{ data: CentrosDoComparativo }>(`${base}/${id}/resultados`, { params: { visao: "centros", ...doMes(ate) } })).data.data,
  centro: async (id: string, grupo: string, ate?: number) =>
    (await api.get<{ data: ResultadosDoComparativo }>(`${base}/${id}/resultados`, { params: { visao: "centros", grupo, ...doMes(ate) } })).data.data,
  semCentro: async (id: string, codigo: string, ate?: number) =>
    (await api.get<{ data: Resultados }>(`${base}/${id}/resultados`, { params: { visao: "sem_centros", grupo: codigo, ...doMes(ate) } })).data.data,
  linhas: async (id: string, ate?: number) => (await api.get<{ data: LinhasResultados }>(`${base}/${id}/resultados`, { params: { visao: "linhas", ...doMes(ate) } })).data.data,
  linha: async (id: string, linha: string, ate?: number) =>
    (await api.get<{ data: LinhaDoComparativo }>(`${base}/${id}/resultados`, { params: { visao: "linhas", linha, ...doMes(ate) } })).data.data,
  /** Os indicadores de um tipo (uma aba do Painel de Bordo) até o mês `ate`. */
  indicadores: async (id: string, ate: number | undefined, tipo: TipoDeIndicador) =>
    (await api.get<{ data: IndicadoresDoComparativo }>(`${base}/${id}/indicadores`, { params: { tipo, ...doMes(ate) } })).data.data,
};

/** O nome de cada visualização. */
export const ROTULO_DA_VISUALIZACAO: Record<Visualizacao, string> = { PARTICULAR: "Particular", PUBLICA: "Pública" };

/** A chave de uma escolha nas listas do modal: "REALIZADO:2026" ou "CENARIO:<id>". */
export const chaveDaFonte = (f: Fonte) => (f.tipo === "REALIZADO" ? `REALIZADO:${f.ano}` : `CENARIO:${f.cenarioId}`);
export function fonteDaChave(chave: string): Fonte | null {
  const [tipo, valor] = [chave.slice(0, chave.indexOf(":")), chave.slice(chave.indexOf(":") + 1)];
  if (tipo === "REALIZADO" && /^\d{4}$/.test(valor)) return { tipo: "REALIZADO", ano: Number(valor) };
  if (tipo === "CENARIO" && valor) return { tipo: "CENARIO", cenarioId: valor };
  return null;
}
