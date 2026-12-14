import { api } from "@/lib/api";
import type { CentroDaLupa } from "@/app/contestacoes-de-gastos/components/CentrosDeCustoDialog";
import type { ContaOpcao } from "@/app/contestacoes-de-gastos/services/contestacoesService";

/**
 * Leitura dos cadastros. Passa pelo BFF do Next (`/api/proxy/...`), nunca
 * direto no Express — regra de ouro do CONVENTIONS.md.
 */

export type PaginaCadastro<T> = {
  itens: T[];
  total: number;
  pagina: number;
  porPagina: number;
};

export type CentroCusto = {
  id: string;
  codigoRM: string | null;
  nomeRM: string;
  nomeControladoria: string | null;
  departamento: string | null;
  departamentoSigla: string | null;
  atribuicao: "DIRETA" | "INDIRETA" | null;
  atribuicaoSigla: string | null;
  balde: string | null;
  /** O Rótulo da Regra de Rateio do centro (02/12/2026). */
  rateio: string | null;
  ativo: boolean;
};

export type ContaResultado = {
  id: string;
  reduzido: string;
  conta: string;
  descricao: string;
  tipoConta: "SINTETICA" | "ANALITICA";
  departamento: string | null;
  atribuicao: string | null;
  balde: string | null;
  /** O Rótulo da Regra de Rateio da conta (02/12/2026). */
  rateio: string | null;
  ativo: boolean;
  /** Sem Resultado na Linha do DRE (13/11/2026): fora da DRE, sem pendência. */
  semResultado: boolean;
  /** O Tipo de Verificação (09/12/2026; Por Unidade desde 14/12/2026): o que a Classificação confere entre o centro e a conta. */
  tipoVerificacao: "TOTAL" | "SO_DEPARTAMENTO" | "SO_ATRIBUICAO" | "POR_UNIDADE";
  linhaDRE: { codigo: string; descricao: string } | null;
};

/** O rótulo de cada Tipo de Verificação das contas (09/12/2026; desde 14/12/2026, Departamento e Atribuição no lugar de Total, e Por Unidade). */
export const ROTULO_DO_TIPO_DE_VERIFICACAO: Record<ContaResultado["tipoVerificacao"], string> = {
  TOTAL: "Departamento e Atribuição",
  SO_DEPARTAMENTO: "Só Departamento",
  SO_ATRIBUICAO: "Só Atribuição",
  POR_UNIDADE: "Por Unidade",
};

export type LinhaDRE = {
  id: string;
  codigo: string;
  ordem: number;
  grupo: string;
  grupoSigla: string;
  atribuicao: string | null;
  atribuicaoSigla: string | null;
  descricao: string;
  tipo: "SECAO" | "ITEM" | "SUBTOTAL" | "TOTAL";
  expressao: string | null;
  definicao: string | null;
  ativo: boolean;
  unidades: { unidadeNegocio: { nome: string } }[];
  _count: { contas: number };
};

/** Conta vista pela verificação do lançamento: código, nome e parâmetros. */
export type ContaResumida = {
  reduzido: string;
  descricao: string;
  departamento: string | null;
  atribuicao: string | null;
};

/** O centro de uma reclassificação por conta, no cadastro (nulo fora dele). */
type CentroDaReclassificacao = {
  nomeRM: string;
  departamento: string | null;
  atribuicao: "DIRETA" | "INDIRETA" | null;
} | null;

/** A reclassificação por conta: o centro original e, desde 08/12/2026, o reclassificado (os códigos RM), e as duas contas. */
export type Reclassificacao = {
  id: string;
  codigoCentroCusto: string;
  codigoCentroCustoDestino: string;
  motivo: string | null;
  ativo: boolean;
  contaOrigem: ContaResumida;
  contaDestino: ContaResumida;
  centro: CentroDaReclassificacao;
  centroDestino: CentroDaReclassificacao;
};

/** As listas do modal das Reclassificações por Conta (08/12/2026): os centros e as contas, com o que as lupas mostram. */
export type OpcoesDasReclassificacoes = {
  centros: Array<CentroDaLupa & { ativo: boolean }>;
  contas: Array<ContaOpcao & { ativo: boolean }>;
};

/** A reclassificação por fornecedor (13/11/2026): o fornecedor, o centro imperativo e os movimentos dele, abertos e fechados. */
export type ReclassificacaoFornecedor = {
  id: string;
  fornecedor: string;
  motivo: string | null;
  ativo: boolean;
  centroCusto: {
    codigoRM: string | null;
    nomeRM: string;
    departamento: string | null;
    atribuicao: "DIRETA" | "INDIRETA" | null;
    ativo: boolean;
  };
  movimentos: { abertas: number; fechadas: number };
};

export type PrecoContrato = {
  id: string;
  versao: number;
  etapa: string | null;
  linhaTexto: string;
  contaResultado: string;
  departamento: string | null;
  atribuicao: string | null;
  unidade: string | null;
  fornecimento: string | null;
  valorUnitario: string | null;
  valorTotal: string | null;
  percentualRL: string | null;
  vigenteDesde: string;
  substituidoEm: string | null;
  obra: { codigo: string; nome: string; situacaoCadastro: string };
};

export type ResumoCadastros = {
  unidades: number;
  centrosCusto: number;
  contas: number;
  contasVinculadas: number;
  linhas: number;
};

export type ParametrosListagem = {
  busca?: string;
  pagina?: number;
  porPagina?: number;
};

async function listar<T>(
  recurso: string,
  parametros: ParametrosListagem,
): Promise<PaginaCadastro<T>> {
  const { data } = await api.get<{ data: PaginaCadastro<T> }>(
    `/proxy/cadastros/${recurso}`,
    { params: parametros },
  );
  return data.data;
}

export type MudancaCadastro = {
  chave: string;
  rotulo: string;
  campos: Array<{ campo: string; antes: string | null; depois: string | null }>;
};

export type SecaoRecarga = {
  contagem: { novos: number; alterados: number; removidos: number; mantidos: number; iguais: number };
  novos: MudancaCadastro[];
  alterados: MudancaCadastro[];
  removidos: MudancaCadastro[];
  mantidos: MudancaCadastro[];
};

export type PreviaRecarga = {
  hash: string;
  centros: SecaoRecarga;
  contas: SecaoRecarga;
  dre: SecaoRecarga;
  semDestino: string[];
  avisos: Array<{ origem: string; chave: string; motivo: string }>;
  /** O que impede a recarga (a linha da DRE em uso que sairia; a conta que nenhuma aba leria): a confirmação é recusada. */
  bloqueios: string[];
  ajustesObsoletos: string[];
};

export type ResultadoRecarga = {
  centros: number;
  centrosRemovidos: number;
  contas: number;
  linhasDRE: number;
  linhasRemovidas: number;
  contasVinculadas: number;
  reclassificadas: string[];
  /** Competências apuradas: ficam com a classificação da apuração até serem reapuradas. */
  apuradasSemReclassificar: string[];
};

export const cadastrosService = {
  recargaPrevia: async (arquivo: File): Promise<PreviaRecarga> => {
    const { data } = await api.post<{ data: PreviaRecarga }>("/proxy/cadastros/recarga/previa", arquivo, {
      headers: { "Content-Type": "application/octet-stream" },
    });
    return data.data;
  },
  recargaConfirmar: async (hash: string): Promise<ResultadoRecarga> => {
    const { data } = await api.post<{ data: ResultadoRecarga }>("/proxy/cadastros/recarga/confirmar", { hash });
    return data.data;
  },
  resumo: async (): Promise<ResumoCadastros> => {
    const { data } = await api.get<{ data: ResumoCadastros }>(
      "/proxy/cadastros/resumo",
    );
    return data.data;
  },
  centrosCusto: (p: ParametrosListagem) => listar<CentroCusto>("centros-custo", p),
  contasResultado: (p: ParametrosListagem) =>
    listar<ContaResultado>("contas-resultado", p),
  linhasDRE: (p: ParametrosListagem) => listar<LinhaDRE>("linhas-dre", p),
  precosContrato: async (p: ParametrosListagem & { historico: boolean }) => {
    const { data } = await api.get<{ data: PaginaCadastro<PrecoContrato> & { substituidos: number } }>(
      "/proxy/cadastros/precos-contrato",
      { params: { ...p, historico: String(p.historico) } },
    );
    return data.data;
  },
  reclassificacoes: (p: ParametrosListagem) =>
    listar<Reclassificacao>("reclassificacoes", p),
  opcoesDasReclassificacoes: async (): Promise<OpcoesDasReclassificacoes> =>
    (await api.get<{ data: OpcoesDasReclassificacoes }>("/proxy/cadastros/reclassificacoes/opcoes")).data.data,
  reclassificacoesFornecedor: (p: ParametrosListagem) =>
    listar<ReclassificacaoFornecedor>("reclassificacoes-fornecedor", p),
};
