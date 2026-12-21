import { api } from "@/lib/api";

import type { StatusCompetencia } from "../../../services/competenciasService";

export type StatusImportacao = "PROCESSANDO" | "CONCLUIDA" | "REJEITADA";

export type Importacao = {
  id: string;
  tipo: string;
  nomeArquivo: string;
  importadoEm: string;
  status: StatusImportacao;
  progresso: number;
  linhasLidas: number;
  linhasAceitas: number;
  linhasRejeitadas: number;
  linhasIgnoradas: number;
  motivoRejeicao: string | null;
  substituidaEm: string | null;
  /** Balancete de competência fechada: só comparado com o gravado (Passo 24). */
  comparacao: boolean;
  usuario: { nome: string } | null;
};

export type Rejeicao = {
  linha: number;
  codigo: string;
  mensagem: string;
  filial?: string;
  codigoCentroCusto?: string | null;
  reduzido?: string | null;
  valor?: string;
};

export type CentroSemCadastro = {
  codigo: string;
  nome: string | null;
  obra: boolean;
  linhas: number;
  valor: string;
};

export type ResumoBalancete = {
  aba: string;
  somaArquivo: string;
  totalGeral: string | null;
  valorAceito: string;
  valorRejeitado: string;
  ignoradas: { subtotais: number; semMovimento: number };
  porFilial: Array<{ filial: number; linhas: number; valor: string }>;
  centrosSemCadastro: CentroSemCadastro[];
  substituiu: string[];
  /** Comparação com competência fechada: quantas divergências entraram. */
  modo?: "COMPARACAO";
  divergencias?: number;
  diferenca?: string;
  /** Os outros meses fechados do arquivo, comparados com o gravado. */
  retroativas?: Array<{ competencia: string; divergencias: number; diferenca: string }>;
};

/** Resumo das listas operacionais: volumes pelas linhas da aba Totais. */
export type ResumoLista = {
  aba: string;
  lista: string;
  registros: number;
  ignoradas: { vazias: number; outrosMeses: number; semEfeito?: number };
  totais: Array<{ codigo: string; rotulo: string; medida: string; quantidade: string }>;
  /** Lista da receita prévia: os totais são por unidade, não linhas da Totais. */
  receita?: boolean;
  obrasCriadas: number;
  avisos: string[];
  substituiu: string[];
};

/** Resumo da DRE do Comercial: o que a importação fez com os preços vigentes. */
export type ResumoDreComercial = {
  aba: string;
  obras: number;
  obrasCriadas: number;
  precos: { novos: number; alterados: number; inalterados: number; removidos: number };
  alteracoes: Array<{
    obra: string;
    etapa: string | null;
    linha: string;
    conta: string;
    departamento: string | null;
    antes: { unitario: string | null; total: string | null };
    depois: { unitario: string | null; total: string | null };
  }>;
  removidosExemplos: Array<{ obra: string; etapa: string | null; linha: string; conta: string }>;
  obrasComAditivo: string[];
  /** Obras sem nome que receberam o da aba Pedidos (desde 11/10/2026). */
  obrasNomeadas?: number;
  obrasRepetidas: Array<{ obra: string; linhas: number }>;
  obrasSemContrato: number;
  /** Preços alterados que valoraram receita de meses já apurados: viram divergências. */
  divergencias?: Array<{ competencia: string; obra: string; impacto: string }>;
  /** foraDoFiltro: linhas da DRE que a receita prévia não usa (custos, quantidades…). */
  ignoradas?: { vazias: number; repetidas: number; foraDoFiltro: number };
};

/** Resumo dos indicadores do mês (abas Indicadores (Admin.) e (Comercial)). */
export type ResumoIndicadores = { aba: string; indicadores: Array<{ nome: string; valor: number }> };

/** Resumo do saldo inicial do estoque. */
export type ResumoEstoqueInicial = {
  aba: string;
  saldos: number;
  obrasCriadas: number;
  porLinha: Array<{ linha: string; saldos: number; volume: string; valor: string }>;
};

/** O Saldo do Estoque do mês pelo TOTVS RM (15/12/2026): a posição das peças acabadas na data de corte, por obra e linha. */
export type ResumoEstoque = ResumoEstoqueInicial & {
  dataDeCorte: string | null;
  /** O saldo do mês foi gravado (false: estava congelado pela apuração; reapurar o aplica). */
  aplicado: boolean;
  fora: Array<{ motivo: string; linhas: number }>;
};

/**
 * O que a importação em lote faz com um mês da aba: importar, comparar (balancete de mês fechado),
 * nada (sem mudança), só avisar (mês anterior já fechado) ou recusar (estrutura inválida no mês).
 */
export type AcaoMes = "IMPORTAR" | "COMPARAR" | "SEM_MUDANCA" | "FECHADA" | "INVALIDA";
export type MesDaAba = {
  /** aaaa-mm */
  anoMes: string;
  /** O mês da competência em que o arquivo foi enviado. */
  atual: boolean;
  acao: AcaoMes;
  registros?: number;
  mensagem?: string;
  avisos: string[];
  /** Depois de importar: a importação na fila, ou o erro ao pôr na fila. */
  importacaoId?: string;
  erro?: string;
};
/** Uma aba do arquivo do lote: o tipo e, mês a mês, o que fazer com ela. */
export type AbaLote = {
  aba: string;
  tipo: string;
  rotulo: string;
  /** IGNORADA: não se importa (fora do setor, mês fechado…); INVALIDA: estrutura errada. O motivo vai em mensagem. */
  situacao: "ANALISADA" | "IGNORADA" | "INVALIDA";
  mensagem?: string;
  meses: MesDaAba[];
};
export type PreviaLote = { hash: string; nomeArquivo: string; abas: AbaLote[]; outras: string[] };

/**
 * Os tipos que também se buscam no TOTVS RM (Fase 2, 14/12/2026), com a sentença de cada um e se a busca é uma consulta por
 * dia do mês (o balancete).
 */
export type RmDisponivel = { configurado: boolean; tipos: Array<{ tipo: string; rotulo: string; sentenca: string; porDia: boolean; eventual: boolean }> };

/** O que veio do RM em cada tipo: as linhas da sentença, as que entram na importação e o que ficou fora (ou o erro). */
export type ResumoDoRm = {
  tipo: string;
  rotulo: string;
  sentenca: string;
  linhas: number;
  entram: number;
  fora: Array<{ motivo: string; linhas: number }>;
  /** No Plannix (17/12/2026): os produtos fora do cadastro Produtos (as peças deles são recusadas), com as peças de cada um. */
  semCadastro?: Array<{ produto: string; linhas: number }>;
  segundos: number;
  erro?: string;
};

/** A busca no RM, em segundo plano: pronta, traz a prévia do arquivo montado (a mesma do arquivo Excel). */
export type BuscaNoRm = {
  id: string;
  /** O tipo da linha; null no Importar Dados (todos os tipos do RM). */
  tipo: string | null;
  anoMes: string;
  situacao: "BUSCANDO" | "PRONTA" | "ERRO";
  /** O que está sendo buscado agora ("Balancete: dia 12 de 30"). */
  andamento?: string;
  segundos: number;
  mensagem?: string;
  previa?: PreviaLote;
  rm?: ResumoDoRm[];
};

/** A busca no Plannix (17/12/2026): a mesma da busca no RM, com o que veio de cada rota em `resumos`. */
type BuscaNoPlannix = Omit<BuscaNoRm, "rm"> & { resumos?: ResumoDoRm[] };
const comoBuscaNoRm = ({ resumos, ...b }: BuscaNoPlannix): BuscaNoRm => ({ ...b, rm: resumos });

export type ImportacaoDetalhe = Importacao & {
  hashArquivo: string;
  relatorioErros: Rejeicao[] | null;
  /** ResumoBalancete quando tipo é BALANCETE; ResumoLista nas listas. */
  resumo: ResumoBalancete | ResumoLista | ResumoDreComercial | ResumoEstoqueInicial | ResumoIndicadores | null;
  competencia: { ano: number; mes: number; status: StatusCompetencia };
};

export type ImportacoesDaCompetencia = {
  competencia: { id: string; ano: number; mes: number; status: StatusCompetencia };
  itens: Importacao[];
  /** A primeira competência do SIG: só nela aparece o Saldo Inicial do Estoque (06/11/2026). */
  primeira: boolean;
};

/** Resposta de erro do backend: mensagem pronta e, às vezes, um código. */
export type ErroImportacao = { error?: string; codigo?: string };

export const importacoesService = {
  listar: async (anoMes: string): Promise<ImportacoesDaCompetencia> => {
    const { data } = await api.get<{ data: ImportacoesDaCompetencia }>(
      `/proxy/competencias/${anoMes}/importacoes`,
    );
    return data.data;
  },

  detalhar: async (id: string): Promise<ImportacaoDetalhe> => {
    const { data } = await api.get<{ data: ImportacaoDetalhe }>(
      `/proxy/importacoes/${id}`,
    );
    return data.data;
  },

  /** Importação em lote, passo 1: envia o arquivo e recebe a prévia (nada é importado). Com `tipo`, só a aba dele. */
  analisarLote: async (anoMes: string, arquivo: File, onProgresso?: (percentual: number) => void, tipo?: string): Promise<PreviaLote> => {
    const { data } = await api.post<{ data: PreviaLote }>(`/proxy/competencias/${anoMes}/importacoes/lote/analise`, arquivo, {
      params: { nomeArquivo: arquivo.name, tipo },
      headers: { "Content-Type": "application/octet-stream" },
      onUploadProgress: (e) => {
        if (e.total) onProgresso?.(Math.round((e.loaded / e.total) * 100));
      },
    });
    return data.data;
  },

  /** Os tipos que se buscam no TOTVS RM e se o RM está configurado no servidor. */
  rmDisponivel: async (anoMes: string): Promise<RmDisponivel> => {
    const { data } = await api.get<{ data: RmDisponivel }>(`/proxy/competencias/${anoMes}/importacoes/rm`);
    return data.data;
  },

  /** Começa a busca no RM do mês da competência: do tipo ou, sem ele, de todos os do RM; a prévia sai na situação da busca. */
  buscarNoRm: async (anoMes: string, tipo?: string): Promise<BuscaNoRm> => {
    const { data } = await api.post<{ data: BuscaNoRm }>(`/proxy/competencias/${anoMes}/importacoes/rm`, { tipo });
    return data.data;
  },

  situacaoDaBuscaNoRm: async (anoMes: string, id: string): Promise<BuscaNoRm> => {
    const { data } = await api.get<{ data: BuscaNoRm }>(`/proxy/competencias/${anoMes}/importacoes/rm/${id}`);
    return data.data;
  },

  /** Os tipos que se buscam no Plannix (17/12/2026: Projetos, Produção, Expedição e Montagem) e se ele está configurado no servidor. */
  plannixDisponivel: async (anoMes: string): Promise<RmDisponivel> => {
    const { data } = await api.get<{ data: RmDisponivel }>(`/proxy/competencias/${anoMes}/importacoes/plannix`);
    return data.data;
  },

  /** Começa a busca no Plannix do mês da competência: do tipo ou, sem ele, dos quatro; a situação vem como a da busca no RM. */
  buscarNoPlannix: async (anoMes: string, tipo?: string): Promise<BuscaNoRm> => {
    const { data } = await api.post<{ data: BuscaNoPlannix }>(`/proxy/competencias/${anoMes}/importacoes/plannix`, { tipo });
    return comoBuscaNoRm(data.data);
  },

  situacaoDaBuscaNoPlannix: async (anoMes: string, id: string): Promise<BuscaNoRm> => {
    const { data } = await api.get<{ data: BuscaNoPlannix }>(`/proxy/competencias/${anoMes}/importacoes/plannix/${id}`);
    return comoBuscaNoRm(data.data);
  },

  /** Importação em lote, passo 2: importa o que a prévia indicou; devolve as importações na fila. */
  importarLote: async (anoMes: string, previa: PreviaLote, reimportar = false, tipo?: string): Promise<PreviaLote> => {
    const { data } = await api.post<{ data: PreviaLote }>(`/proxy/competencias/${anoMes}/importacoes/lote/importar`, {
      hash: previa.hash,
      nomeArquivo: previa.nomeArquivo,
      // Sem nenhuma mudança no arquivo: reimporta o mês do envio assim mesmo.
      reimportar,
      // O da prévia do Importar da linha do tipo: só a aba dele entra.
      tipo,
    });
    return data.data;
  },
};
