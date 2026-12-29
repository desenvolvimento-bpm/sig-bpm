import { api } from "@/lib/api";
import type { TipoDoColaborador } from "./tiposDoColaborador";

/** O Quadro de Lotação e o Painel de Bordo da Gestão de Colaboradores (06/11/2026, etapa 2). */
export type StatusCompetenciaQuadro = "ABERTA" | "FECHADA";
export type StatusMovimentacao = "PENDENTE" | "APROVADA" | "REPROVADA";
export type Contagem = "POSITIVA" | "NEGATIVA" | "NULA";
/** O Tipo de Movimentação do cadastro (09/12/2026): Admissão ou Demissão; desde 10/12/2026, também a Atualização. */
export type NaturezaDaMovimentacao = "ADMISSAO" | "DEMISSAO" | "ATUALIZACAO";

export type CompetenciaDoQuadro = {
  id: string;
  ano: number;
  mes: number;
  status: StatusCompetenciaQuadro;
  abertaEm: string;
  abertaPorNome: string | null;
  fechadaEm: string | null;
  fechadaPorNome: string | null;
  movimentacoes: number;
  pendentes: number;
  quadroInicial: number;
  quadroFinal: number;
};

export type Movimentacao = {
  id: string;
  data: string;
  tipo: string;
  contagem: Contagem;
  aprovacao: "AUTOMATICA" | "MANUAL";
  natureza: NaturezaDaMovimentacao | null;
  /** Os ids da movimentação, da classificação e do cargo (15/12/2026): o modal Editar Movimentação. */
  tipoMovimentacaoId: string;
  classificacaoId: string | null;
  classificacao: string | null;
  centroCustoId: string;
  centroCusto: string;
  departamento: string | null;
  vinculo: TipoDoColaborador;
  funcaoId: string;
  funcao: string;
  /** Na Atualização (10/12/2026): o centro de custo, o tipo e o cargo de antes; nulos nas outras. */
  centroCustoAnterior: string | null;
  vinculoAnterior: TipoDoColaborador | null;
  funcaoAnterior: string | null;
  motivo: string | null;
  origem: "INICIATIVA_EMPRESA" | "PEDIDO_COLABORADOR" | null;
  matricula: number | null;
  /** A Data de Admissão do desligamento (aaaa-mm-dd). */
  dataAdmissao: string | null;
  /** O tempo de empresa do desligado, em meses completos (09/12/2026), gravado no registro. */
  tempoEmpresaMeses: number | null;
  status: StatusMovimentacao;
  geradaPorDesligamento: boolean;
  vagaGerada: boolean;
  registradaPorNome: string | null;
  registradaEm: string;
  decididaPorNome: string | null;
  decididaEm: string | null;
  justificativa: string | null;
};

export type OpcoesDoQuadro = {
  /**
   * `natureza`: o Tipo de Movimentação do cadastro (09/12/2026); a Demissão libera a Origem e a Data de Admissão; a Atualização (10/12/2026)
   * libera o centro de custo, o tipo e o cargo, que nas outras vêm da matrícula.
   */
  tipos: Array<{ id: string; nome: string; contagem: Contagem; natureza: NaturezaDaMovimentacao | null; aprovacao: "AUTOMATICA" | "MANUAL" }>;
  /** As classificações do Tipo de Movimentação (10/12/2026): a lista do modal, as da `natureza` da movimentação escolhida. */
  classificacoes: Array<{ id: string; nome: string; natureza: NaturezaDaMovimentacao }>;
  centros: Array<{ id: string; nome: string }>;
  funcoes: Array<{ id: string; nome: string }>;
};

export type NovaMovimentacao = {
  tipoMovimentacaoId: string;
  classificacaoId: string | null;
  data: string;
  centroCustoId: string;
  vinculo: TipoDoColaborador;
  funcaoId: string;
  motivo: string | null;
  origem: "INICIATIVA_EMPRESA" | "PEDIDO_COLABORADOR" | null;
  /** A Matrícula como se digita (só algarismos); vazia: sem ela. */
  matricula: string;
  /** A Data de Admissão (aaaa-mm-dd): só na Demissão. */
  dataAdmissao: string | null;
};

/** Um colaborador do Quadro de Lotação vigente (10/12/2026): a lupa da Matrícula, com as colunas do Lançamento Inicial. */
export type ColaboradorVigente = {
  matricula: number | null;
  unidadeNegocioId: string | null;
  unidade: string | null;
  vinculo: TipoDoColaborador;
  funcaoId: string;
  funcao: string;
  centroCustoId: string;
  centroCusto: string;
};

export type IndicadoresDoMes = { quadroDeLotacao: number; turnover: number | null; contratacoes: number; positivas: number; negativas: number };
export type LinhaDoRealizado = {
  /** O centro e a função ("centroId|funcaoId"): a linha (16/11/2026: o Realizado por função, como no Lançamento Inicial). */
  chave: string;
  centroCustoId: string;
  centroCusto: string;
  funcaoId: string | null;
  funcao: string | null;
  departamento: string | null;
  atribuicao: string | null;
  /** Os quadros de destaque (18/11/2026): o departamento do cadastro Departamentos e a unidade, com as ordens deles. */
  departamentoDoCadastro: string | null;
  ordemDoDepartamento: number | null;
  unidade: string | null;
  ordemDaUnidade: number | null;
  inicial: number;
  entradas: number;
  saidas: number;
  final: number;
  clt: number;
  pj: number;
  aprendizes: number;
  estagiarios: number;
  /** Com a Comparação (09/11/2026): os colaboradores do centro e da função no mês, na aba Quadro de Lotação do cenário; null sem ela. */
  cenario: number | null;
};
type DaCompetencia = { competencia: { ano: number; mes: number; status: StatusCompetenciaQuadro } };
/**
 * Uma linha da aba Jornada (13/11/2026; por colaborador desde 12/12/2026): o colaborador do mês pela matrícula (o do quadro do fim
 * do mês ou o desligado nele, com `desligadoEm`), com a Assiduidade (nula, sem informar) e as Refeições.
 */
export type LinhaDaJornada = {
  matricula: number | null;
  departamento: string | null;
  centroCusto: string | null;
  funcao: string | null;
  /** A data da Demissão (aaaa-mm-dd) do desligado no mês; nula nos do quadro do fim do mês. */
  desligadoEm: string | null;
  assiduidade: boolean | null;
  refeicoes: number;
  atualizadoPorNome: string | null;
  atualizadoEm: string | null;
};

/** As marcações dos cenários da Comparação (as mesmas de Resultados Empresariais). */
export type MarcacaoComparavel = "PREVISAO" | "ORCAMENTO_EMPRESARIAL" | "RESULTADOS_ANTERIORES" | "RESULTADOS_VENDIDOS";
export type OpcaoDaComparacao = { marcacao: MarcacaoComparavel; rotulo: string; cenario: { id: string; nome: string; ano: number; tipo: "SINTETICO" | "ANALITICO" } };
/** O cenário comparado (09/11/2026): os indicadores do Painel de Bordo mês a mês (12 valores; null sem valor). */
export type CenarioComparado = {
  cenario: { id: string; nome: string; ano: number; analitico: boolean; porCentro: boolean };
  indicadores: { quadroDeLotacao: Array<number | null>; turnover: Array<number | null>; contratacoes: Array<number | null> };
  /** Os indicadores da aba Operação do Painel de Bordo (09/12/2026), pelo ID: o de mesmo nome no cenário, mês a mês. */
  operacao?: Record<string, Array<number | null>>;
};

/** Os filtros do Filtrar Resultados do Painel de Bordo (09/12/2026): os IDs escolhidos (vazio: todos) e o tempo de empresa, em meses. */
export type FiltrosDoPainel = { unidades: string[]; centros: string[]; classificacoes: string[]; tempoMinimo: number | null; tempoMaximo: number | null };
export const SEM_FILTROS: FiltrosDoPainel = { unidades: [], centros: [], classificacoes: [], tempoMinimo: null, tempoMaximo: null };
export const temFiltro = (f: FiltrosDoPainel) => !!(f.unidades.length || f.centros.length || f.classificacoes.length || f.tempoMinimo !== null || f.tempoMaximo !== null);
/** As listas dos filtros. */
export type OpcoesDosFiltros = {
  unidades: Array<{ id: string; nome: string; codigo: number }>;
  centros: Array<{ id: string; codigo: string | null; nome: string; unidade: string | null; ativo: boolean }>;
  /** `tipoMovimentacao`: o rótulo do Tipo de Movimentação da classificação (10/12/2026). */
  classificacoes: Array<{ id: string; nome: string; tipoMovimentacao: string; ativo: boolean }>;
};
/** Um indicador da aba Operação (09/12/2026): o do cadastro, com o valor e o acumulado de cada mês com competência. */
export type IndicadorDaOperacao = {
  id: string;
  nome: string;
  unidade: string;
  sentido: string;
  metodologia: string;
  /** ATUAL: o acumulado é o do último mês; ACUM: o dos meses. */
  acumuladoPor: "ATUAL" | "ACUM";
  meses: Array<{ mes: number; valor: number | null; acumulado: number | null }>;
};
type Chave = "quadroDeLotacao" | "turnover" | "contratacoes";
export type PainelDoQuadro = {
  ano: number;
  anos: number[];
  /** Com algum filtro (a Comparação com o cenário some). */
  filtrado: boolean;
  meses: Array<IndicadoresDoMes & { mes: number; porTipo: Record<string, number> }>;
  sentidos: Record<Chave, string>;
  /** Os nomes atuais dos indicadores no cadastro (19/11/2026). */
  nomes?: Record<Chave, string>;
  /** Os ativos no cadastro (09/12/2026): só eles na aba Resultados. */
  ativos: Record<Chave, boolean>;
  operacao: IndicadorDaOperacao[];
};

export const ROTULO_ORIGEM: Record<string, string> = { INICIATIVA_EMPRESA: "Iniciativa da Empresa", PEDIDO_COLABORADOR: "Pedido do Colaborador" };
export const ROTULO_STATUS: Record<StatusMovimentacao, string> = { PENDENTE: "Pendente", APROVADA: "Aprovada", REPROVADA: "Reprovada" };

const base = "/proxy/gestao-de-colaboradores";
const dados = <T>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

export const quadroService = {
  competencias: () => dados(api.get<{ data: { lancamentoInicial: string | null; itens: CompetenciaDoQuadro[] } }>(`${base}/quadro/competencias`)),
  abrir: (ano: number, mes: number) => dados(api.post<{ data: { ano: number; mes: number } }>(`${base}/quadro/competencias`, { ano, mes })),
  fechar: (anoMes: string) => api.post(`${base}/quadro/competencias/${anoMes}/fechar`),
  reabrir: (anoMes: string) => api.post(`${base}/quadro/competencias/${anoMes}/reabrir`),
  excluir: (anoMes: string) => api.delete(`${base}/quadro/competencias/${anoMes}`),
  opcoes: () => dados(api.get<{ data: OpcoesDoQuadro }>(`${base}/quadro/opcoes`)),
  movimentacoes: (anoMes: string) => dados(api.get<{ data: DaCompetencia & { itens: Movimentacao[] } }>(`${base}/quadro/competencias/${anoMes}/movimentacoes`)),
  // `sem` (15/12/2026): o quadro sem a movimentação em edição.
  vigentes: (anoMes: string, sem?: string) =>
    dados(api.get<{ data: DaCompetencia & { itens: ColaboradorVigente[] } }>(`${base}/quadro/competencias/${anoMes}/vigentes`, { params: sem ? { sem } : undefined })),
  registrar: (anoMes: string, m: NovaMovimentacao) => api.post(`${base}/quadro/competencias/${anoMes}/movimentacoes`, m),
  // O Editar (15/12/2026): a movimentação como ficou (a situação pode voltar a Pendente).
  editarMovimentacao: (id: string, m: NovaMovimentacao) => dados(api.put<{ data: Movimentacao }>(`${base}/quadro/movimentacoes/${id}`, m)),
  excluirMovimentacao: (id: string) => api.delete(`${base}/quadro/movimentacoes/${id}`),
  controle: (anoMes: string) => dados(api.get<{ data: DaCompetencia & { itens: Movimentacao[] } }>(`${base}/quadro/competencias/${anoMes}/controle`)),
  decidir: (id: string, aprovar: boolean, justificativa: string | null) => api.post(`${base}/quadro/movimentacoes/${id}/decisao`, { aprovar, justificativa }),
  // A Jornada (13/11/2026).
  jornada: (anoMes: string) => dados(api.get<{ data: DaCompetencia & { linhas: LinhaDaJornada[] } }>(`${base}/quadro/competencias/${anoMes}/jornada`)),
  gravarJornada: (anoMes: string, v: { matricula: number; assiduidade: boolean; refeicoes: number }) => api.put(`${base}/quadro/competencias/${anoMes}/jornada`, v),
  realizado: (anoMes: string, comparacao: MarcacaoComparavel | null) =>
    dados(
      api.get<{
        data: DaCompetencia & {
          linhas: LinhaDoRealizado[];
          indicadores: IndicadoresDoMes | null;
          doAno: Array<IndicadoresDoMes & { mes: number }>;
          comparacao: { cenario: { nome: string; ano: number; analitico: boolean }; porCentro: boolean } | null;
        };
      }>(`${base}/quadro/competencias/${anoMes}/realizado`, { params: comparacao ? { comparacao } : {} }),
    ),
  /**
   * A Comparação (09/11/2026): os cenários marcados e, com a marcação, o cenário dela mês a mês. Nas opções (08/12/2026), só os
   * congelados e os das marcações de `manter` (as escolhas guardadas no navegador).
   */
  comparacao: (comparacao: MarcacaoComparavel | null, manter: MarcacaoComparavel[] = []) =>
    dados(
      api.get<{ data: { opcoes: OpcaoDaComparacao[]; comparado: CenarioComparado | null } }>(`${base}/comparacao`, {
        params: { ...(comparacao ? { comparacao } : {}), ...(manter.length ? { manter: manter.join(",") } : {}) },
      }),
    ),
  /**
   * Sem o ano (12/11/2026), o da competência mais recente; `sentidos`: o comportamento de cada indicador no cadastro. Com filtros
   * (09/12/2026), pelo POST: as listas de IDs vão no corpo.
   */
  painel: (filtros: FiltrosDoPainel = SEM_FILTROS, ano?: number) =>
    dados(
      temFiltro(filtros)
        ? api.post<{ data: PainelDoQuadro }>(`${base}/painel`, { ...filtros, ...(ano ? { ano } : {}) })
        : api.get<{ data: PainelDoQuadro }>(`${base}/painel`, { params: ano ? { ano } : {} }),
    ),
  /** As listas do Filtrar Resultados (09/12/2026). */
  opcoesDosFiltros: () => dados(api.get<{ data: OpcoesDosFiltros }>(`${base}/painel/filtros`)),
};
