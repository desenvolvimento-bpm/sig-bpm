import { api } from "@/lib/api";

import type { CreditosDosMeses, ExtratoDaLinha, Indicadores, LinhasResultados, Resultados, ResultadosDaLinha, TipoDeIndicador } from "@/app/resultados-empresariais/services/relatoriosService";

/**
 * O Painel de Bordo da venda (07/12/2026, a Reformulação dos Indicadores): os indicadores dos tipos com a DRE da venda escolhida, mês a
 * mês, e o acumulado do período da obra contra o Vendido (sem meses).
 */
export type PainelDaObra = Indicadores & { obra: ObraDoRealizado | null; semVenda: boolean; rotuloDoAcumulado?: string; avisos: string[] };

/** A venda dos Resultados (03/11/2026): a obra principal dela, o código (sem a numeração) e o nome. */
export type ObraDoRealizado = {
  id: string;
  codigo: string;
  nome: string;
  tipoVenda: "GLOBAL" | "MERCANTIL" | null;
  generica: boolean;
  unidade: string | null;
  linha: string | null;
};
/** A DRE do Comercial que dá o vendido: a competência fechada em que foi importada, o arquivo e quando. */
export type FonteDoVendido = { competencia: string; arquivo: string; importadoEm: string } | null;

/** Uma opção da lista Venda: a venda numa versão vendida (sem o vendido, `versao` nula). */
export type OpcaoDeVenda = {
  obraId: string;
  codigo: string;
  nome: string;
  tipoVenda: "GLOBAL" | "MERCANTIL" | null;
  generica: boolean;
  comRealizado: boolean;
  versao: number | null;
};
export type VendasDoRealizado = {
  vendas: OpcaoDeVenda[];
  /** A escolhida pelo usuário, com a versão que vale; nula sem a escolha. */
  escolhida: { obraId: string; versao: number | null } | null;
  fonte: FonteDoVendido;
  indisponivel: string | null;
};
/** A composição de um item num mês (as consultas): o direto (os lançamentos dos centros da obra), o rateio da linha e os créditos de impostos. */
export type Composicao = { direto: number; rateio: number; creditos: number };
/**
 * Uma aba dos Resultados da obra: o Consolidado ou uma linha, com a DRE no formato da tabela de Resultados e a composição de
 * cada item em cada mês.
 */
/** `codigo` (02/12/2026): o Código da linha da aba (no Consolidado, nulo), que decide o R$/m³ da tabela. */
export type AbaDaObra = {
  chave: string;
  nome: string;
  codigo?: string | null;
  unidade: number | null;
  nomeUnidade: string | null;
  composicao: Record<string, Array<Composicao | null>>;
  dados: Resultados;
};
export type ResultadosDaObra = {
  obra: ObraDoRealizado | null;
  versao: number;
  versoes: number[];
  fonte: FonteDoVendido;
  /** As competências fechadas sem as obras gravadas (a etapa Linhas do mês grava). */
  semObras: string[];
  avisos: string[];
  abas: AbaDaObra[];
  /** O centro de obra da venda em cada mês (as consultas dos lançamentos); nulo, o mês sem as obras gravadas. */
  centros: Array<string | null>;
  /** Os códigos das obras da venda (as consultas dos volumes). */
  obras: string[];
};

/**
 * A memória de cálculo de um subtotal agrupado (a Mão de Obra e os Gastos Gerais, Diretos e Indiretos) num mês: em cada linha,
 * o custo dela sem os centros de obra, a base (da linha e da venda), a parte calculada, a gravada (o rateio), o direto e as contas.
 */
export type MemoriaDoRateio = {
  venda: ObraDoRealizado;
  descricao: string;
  mes: string;
  aba: string;
  total: number;
  blocos: Array<{
    linha: string;
    unidade: string | null;
    rateado: number;
    base: { nome: string; medida: string; doExercicio: boolean; total: number; daVenda: number } | null;
    calculado: number;
    rateio: number;
    direto: number;
    total: number;
    confere: boolean;
    contas: Array<{ codigo: string; descricao: string; rateado: number; rateio: number; direto: number }>;
  }>;
};

/**
 * A aba Fichas Técnicas dos Resultados (18/12/2026, pedido do Adão): os indicadores de cada linha de produção da obra (a Capacidade de
 * Produção, o Volume Médio e o Aço CA e CP) e os da Montagem (a Capacidade de Montagem), com o realizado de cada mês, o do período e o
 * vendido. Na tela, uma tabela só, com uma subdivisão por linha (20/12/2026).
 */
export type IndicadorDaFicha = { chave: string; descricao: string; meses: Array<number | null>; realizado: number | null; vendido: number | null };
export type TabelaDaFicha = { chave: string; nome: string; unidade: number; indicadores: IndicadorDaFicha[] };
export type FichasTecnicas = {
  meses: Array<{ mes: number; rotulo: string; apurado: boolean }>;
  versao: number;
  comVendido: boolean;
  tabelas: TabelaDaFicha[];
  avisos: string[];
};

/** "VER00". */
export const rotuloDaVersao = (versao: number) => `VER${String(versao).padStart(2, "0")}`;
export const ROTULO_DA_VENDA = { GLOBAL: "Venda Global", MERCANTIL: "Venda Mercantil" } as const;

const base = "/proxy/realizado-por-obra";
/** O exercício e o último mês (sem ele, o último fechado). */
const periodo = (ano: number, ate?: number) => ({ ano, ...(ate ? { ate } : {}) });
export const realizadoObraService = {
  /** `doPainel` (07/12/2026): as rotas do Painel de Bordo, com a permissão dele. */
  vendas: async (doPainel = false) => (await api.get<{ data: VendasDoRealizado }>(`${base}${doPainel ? "/painel" : ""}/vendas`)).data.data,
  escolher: async (obraId: string, versao: number, doPainel = false) => {
    await api.put(`${base}${doPainel ? "/painel" : ""}/venda`, { obraId, versao });
  },
  painel: async (tipo: TipoDeIndicador) => (await api.get<{ data: PainelDaObra }>(`${base}/painel`, { params: { tipo } })).data.data,
  resultados: async () => (await api.get<{ data: ResultadosDaObra }>(`${base}/resultados`)).data.data,
  /** A aba Fichas Técnicas (18/12/2026), pedida só quando ela abre (o servidor consulta o Plannix). */
  fichasTecnicas: async () => (await api.get<{ data: FichasTecnicas }>(`${base}/fichas-tecnicas`)).data.data,
  /** `mes`: AAAAMM; `aba`: consolidado ou o id da linha; `codigo`: o subtotal da DRE. */
  memoria: async (mes: number, aba: string, codigo: string) => (await api.get<{ data: MemoriaDoRateio }>(`${base}/memoria`, { params: { mes, aba, codigo } })).data.data,
  /**
   * A tela Premissas (07/12/2026): na aba Rateios por Linha, a lista das linhas, o rateado de uma (os custos que ela divide entre as
   * obras, sobre os volumes) e o extrato de um valor; na aba Créditos e Estornos, os créditos de impostos de cada mês fechado.
   */
  premissas: {
    linhas: async (ano: number, ate: number | undefined) => (await api.get<{ data: LinhasResultados }>(`${base}/premissas/linhas`, { params: periodo(ano, ate) })).data.data,
    linha: async (ano: number, ate: number | undefined, linha: string) =>
      (await api.get<{ data: ResultadosDaLinha }>(`${base}/premissas/linhas`, { params: { ...periodo(ano, ate), linha } })).data.data,
    extrato: async (ano: number, mes: number, linha: string, codigo: string) =>
      (await api.get<{ data: ExtratoDaLinha }>(`${base}/premissas/linhas/extrato`, { params: { ano, mes, linha, codigo } })).data.data,
    creditos: async (ano: number, ate: number | undefined) => (await api.get<{ data: CreditosDosMeses }>(`${base}/premissas/creditos`, { params: periodo(ano, ate) })).data.data,
  },
};
