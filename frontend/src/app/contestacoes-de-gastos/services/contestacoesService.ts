import { api } from "@/lib/api";

import type { ItensDoMovimento, SituacaoContestacao } from "@/app/fechamento-mensal/[anoMes]/resultados/services/dreService";

export type { SituacaoContestacao };
/** O Processamento da contestação (15/12/2026): pronta para o Processar, à espera do Importar, parcial, processada ou validada fora do SIG. */
export type StatusDoProcessamento = "PRONTA" | "AGUARDA_IMPORTAR" | "PARCIAL" | "PROCESSADA" | "FORA_DO_SIG" | "AGUARDA_FECHAMENTO";

/** Um movimento de uma contestação (30/10/2026): o contestado (o principal) ou um das anteriores e posteriores. */
export type MovimentoDaContestacao = {
  id: string;
  principal: boolean;
  competencia: string;
  competenciaFechada: boolean;
  comItem: boolean;
  filial: number;
  emissao: string | null;
  cliForn: string | null;
  historico: string | null;
  valor: string;
  formaValidacao: "NO_BALANCETE" | "LANCAMENTO_MANUAL" | null;
  /** O ID do movimento no RM (10/11/2026) e quantos itens ele tem nas requisições e nas notas fiscais importadas. */
  idMovimento: string | null;
  itens: number;
  /** A contestação de itens (10/11/2026): quantos itens do movimento e o valor dele inteiro (nulo na do movimento inteiro). */
  itensContestados: number;
  valorDoMovimento: string | null;
};

/** Uma contestação de gasto (27/10/2026): os movimentos, o antes e o depois, a situação e quem fez o quê. */
export type Contestacao = {
  id: string;
  numero: number;
  /** A competência do movimento contestado ("09/2026"). */
  competencia: string;
  /** As competências dos movimentos, em ordem (com as anteriores e as posteriores). */
  competencias: string[];
  competenciaFechada: boolean;
  /**
   * A contestação do Acompanhamento dos Gastos (21/12/2026) ainda sem a competência: o mês ("12/2026"), à espera da importação dele no
   * Fechamento Mensal; nulo na de um balancete importado.
   */
  doAcompanhamento: string | null;
  /**
   * A revisão (21/12/2026, decisão do Adão): o movimento mudou de valor ou saiu do RM; o solicitante confirma ou cancela (Solicitadas).
   * `valorNoRm`: o valor de agora no RM (nulo, quando saiu).
   */
  revisao: { texto: string; em: string | null; valorNoRm: string | null } | null;
  /** O item ainda está no balancete (uma reimportação pode tê-lo tirado). */
  comItem: boolean;
  /** O Editar das Validações (10/11/2026): o centro e a conta de antes e os novos, os departamentos e por que não se edita (nulo se edita). */
  edicao: {
    centroAntesId: string | null;
    contaAntesId: string;
    centroNovoId: string | null;
    contaNovaId: string | null;
    departamentoDoCentroAntes: DepartamentoDoRecorte | null;
    departamentoDaContaAntes: DepartamentoDoRecorte | null;
    motivoNaoEditar: string | null;
    /** O centro do balancete no cadastro (pelo código RM) e a conta do balancete (14/12/2026): os antigos da Criar Reclassificação. */
    centroBalanceteId: string | null;
    contaBalanceteId: string;
  };
  /** Quantas Reclassificações por Contestação foram criadas a partir dela (14/12/2026). */
  reclassificacoes: number;
  filial: number;
  emissao: string | null;
  cliForn: string | null;
  historico: string | null;
  /** O valor dos movimentos todos (na contestação de itens, o deles). */
  valor: string;
  /** O valor do movimento contestado (o inteiro, também na contestação de itens). */
  valorDoMovimento: string;
  /** Na contestação de itens do movimento (10/11/2026), quantos itens; 0 na do movimento inteiro. */
  itensContestados: number;
  anteriores: boolean;
  posteriores: boolean;
  movimentos: MovimentoDaContestacao[];
  /** A correção dos movimentos: no balancete, pelos lançamentos, os que o Processar corrige e os que esperam o Importar. */
  correcao: {
    noBalancete: number;
    porLancamentos: number;
    diretos: number;
    /** Os de itens (10/11/2026) que o Processar corrige pelos lançamentos na competência deles. */
    itensNoMes: number;
    paraLancamentos: number;
    valorParaLancamentos: string;
    competenciasParaLancamentos: string[];
  };
  /** O Processamento (15/12/2026, a coluna das Validações): onde a contestação está no Processar, pelos critérios dele. */
  processamento: {
    status: StatusDoProcessamento | null;
    total: number;
    /** Os movimentos que o Processar corrige agora (a competência deles aberta e eles no balancete). */
    prontos: number;
    /** Os que esperam o Importar dos Lançamentos (a competência fechada, ou fora do balancete reimportado). */
    aguardam: number;
    /** Os do Acompanhamento dos Gastos à espera da importação do mês no Fechamento Mensal (21/12/2026). */
    aguardamFechamento: number;
    corrigidos: number;
    competenciasQueAguardam: string[];
    foraDoBalancete: number;
  };
  contaBalancete: string | null;
  /** A conta do balancete pelo código reduzido (10/11/2026). */
  contaBalanceteReduzido: string | null;
  /** O centro de custo do balancete (o código RM), o dos movimentos todos (10/11/2026). */
  codigoCentroCusto: string | null;
  centroAntes: string | null;
  contaAntes: string | null;
  centroNovo: string | null;
  contaNova: string | null;
  motivo: string | null;
  situacao: SituacaoContestacao;
  solicitante: string;
  solicitanteId: string;
  solicitadaEm: string;
  respondidaPor: string | null;
  respondidaEm: string | null;
  justificativa: string | null;
  justificadaPor: string | null;
  justificadaEm: string | null;
  validadaPor: string | null;
  validadaEm: string | null;
  formaValidacao: "NO_BALANCETE" | "LANCAMENTO_MANUAL" | null;
  /** A competência em que a contestação virou lançamentos manuais. */
  lancadaEm: string | null;
  /** Quem responde pelo centro, com recorte (os nomes); a Controladoria (os sem recorte) em `controladoria`. */
  responsaveis: string[];
  controladoria: boolean;
  souResponsavel: boolean;
};

/** O departamento do recorte (o da gestão): o do centro de custo e o da linha da DRE da conta. */
export type DepartamentoDoRecorte = "PRODUCAO" | "SERVICOS" | "LOGISTICA" | "TECNICO" | "COMERCIAL" | "ADMINISTRATIVO" | "EXTRA_OPERACIONAL";
export type CentroOpcao = {
  id: string;
  codigoRM: string | null;
  nomeRM: string;
  departamento: string | null;
  /** A atribuição (DIRETA ou INDIRETA) e o balde do centro (04/11/2026, a lista da lupa). */
  atribuicao: "DIRETA" | "INDIRETA" | null;
  balde: string | null;
  departamentoDoRecorte: DepartamentoDoRecorte;
};
export type ContaOpcao = {
  id: string;
  reduzido: string;
  descricao: string;
  departamento: string | null;
  atribuicao: string | null;
  /** O balde da conta (a chave de rateio ou o destino direto): vale para os lançamentos sem centro de custo. */
  balde: string | null;
  departamentoDoRecorte: DepartamentoDoRecorte | null;
  /** A linha da DRE da conta (04/11/2026, a consulta Contas do modal Contestar): o grupo e a descrição. */
  linha: { grupo: string; descricao: string } | null;
};

/**
 * As regras de rateio vigentes no mês (04/11/2026, a consulta Rateios do modal Contestar): por chave, os centros de custo e
 * as contas com o balde dela, a vigência, se é por volume ou por percentuais fixos e os destinos (o percentual do mês: o
 * apurado; sem a apuração, o fixo ou nulo); e os baldes diretos, que não se rateiam.
 */
export type DestinoDoRateio = {
  destino: "MATRIZ" | "FILIAL" | "MONTAGEM" | "COMPLEMENTAR";
  unidade: string;
  rotulo: string;
  origem: string;
  medida: string | null;
  quantidade: string | null;
  percentual: string | null;
  percentualFixo: string | null;
  linhas: Array<{ nome: string; percentual: string }>;
};
export type RegrasDeRateioDoMes = {
  competencia: { ano: number; mes: number; status: string };
  apurado: boolean;
  chaves: Array<{ chave: string; nome: string; centros: number; contas: number; baseFisica: string | null; fixo: boolean; regras: string[]; destinos: DestinoDoRateio[] }>;
  diretos: Array<{ balde: string; centros: number; contas: number }>;
};

export const ROTULO_DEPARTAMENTO: Record<DepartamentoDoRecorte, string> = {
  PRODUCAO: "Produção",
  SERVICOS: "Serviços",
  LOGISTICA: "Logística",
  TECNICO: "Técnico",
  COMERCIAL: "Comercial",
  ADMINISTRATIVO: "Administrativo",
  EXTRA_OPERACIONAL: "Extra-Operacional",
};

/** As anteriores ou as posteriores de um movimento: quantos movimentos, o valor e cada competência. */
export type ResumoDaCombinacao = { movimentos: number; valor: string; competencias: Array<{ competencia: string; movimentos: number; valor: string }> };
export type PreviaDaContestacao = {
  departamentoDoCentro: DepartamentoDoRecorte | null;
  /** A conta do movimento e o departamento dela (10/11/2026): com um centro novo de outro departamento, a nova conta é obrigatória. */
  contaDoMovimento: { reduzido: string; descricao: string; departamento: DepartamentoDoRecorte | null };
  semFornecedor: boolean;
  valor: string;
  anteriores: ResumoDaCombinacao;
  posteriores: ResumoDaCombinacao;
  emAndamento: number;
  foraDoAcesso: number;
};

/**
 * A conta cabe no centro (30/10/2026): a do departamento do centro ou a do Extra-Operacional; o centro sem departamento
 * não restringe. A mesma regra do backend (contaCabeNoCentro).
 */
export const contaCabeNoCentro = (departamentoDoCentro: DepartamentoDoRecorte | null, departamentoDaConta: DepartamentoDoRecorte | null) =>
  !departamentoDoCentro || departamentoDaConta === departamentoDoCentro || departamentoDaConta === "EXTRA_OPERACIONAL";

/** Quem responde, para as telas: "Maiko Arcaro, Marcelo Rech e a Controladoria". */
export function quemResponde(c: Pick<Contestacao, "responsaveis" | "controladoria">) {
  const partes = [...c.responsaveis, ...(c.controladoria ? ["a Controladoria"] : [])];
  if (!partes.length) return "ninguém (nenhum usuário responde pelo centro)";
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}` : partes[0];
}

export const ROTULO_SITUACAO: Record<SituacaoContestacao, string> = { PENDENTE: "Pendente", ACATADA: "Acatada", RECUSADA: "Recusada", VALIDADA: "Validada" };

export function mensagemDeErro(e: unknown, padrao: string) {
  const r = (e as { response?: { data?: { error?: string } } })?.response?.data?.error;
  return r || padrao;
}

/** A competência do Fechamento Mensal que não está fechada (23/11/2026): com ela, as Contestações de Gastos ficam somente leitura. */
export type CompetenciaAberta = { ano: number; mes: number; status: "ABERTA" | "EM_CONFERENCIA" };

export const contestacoesService = {
  fechamentoAberto: async (): Promise<CompetenciaAberta | null> => (await api.get("/proxy/contestacoes/fechamento-aberto")).data.data.competencia,
  opcoes: async (): Promise<{ centros: CentroOpcao[]; contas: ContaOpcao[] }> => (await api.get("/proxy/contestacoes/opcoes")).data.data,
  /** As Regras de Rateio vigentes no mês (a rota da DRE do mês: o extrato e o modal Contestar). */
  rateios: async (anoMes: string): Promise<RegrasDeRateioDoMes> => (await api.get(`/proxy/competencias/${anoMes}/dre/rateios`)).data.data,
  previa: async (d: { lancamentoId: string; centroNovoId: string | null; contaNovaId: string | null }): Promise<PreviaDaContestacao> =>
    (await api.get("/proxy/contestacoes/previa", { params: { lancamentoId: d.lancamentoId, centroNovoId: d.centroNovoId ?? "", contaNovaId: d.contaNovaId ?? "" } })).data.data,
  criar: async (d: {
    lancamentoId: string;
    centroNovoId: string | null;
    contaNovaId: string | null;
    motivo: string | null;
    anteriores: boolean;
    posteriores: boolean;
    /** Contestar Selecionados (10/11/2026): só estes itens do movimento. */
    itens?: Array<{ origem: "REQUISICAO" | "NOTA_FISCAL"; id: string }>;
  }): Promise<Contestacao> => (await api.post("/proxy/contestacoes", d)).data.data,
  /** O Contestar de um movimento do Acompanhamento dos Gastos (21/12/2026): a prévia e o pedido (só o movimento). */
  previaDoAcompanhamento: async (d: { movimentoId: string; centroNovoId: string | null; contaNovaId: string | null }): Promise<PreviaDaContestacao> =>
    (await api.get("/proxy/contestacoes/acompanhamento/previa", { params: { movimentoId: d.movimentoId, centroNovoId: d.centroNovoId ?? "", contaNovaId: d.contaNovaId ?? "" } })).data
      .data,
  criarDoAcompanhamento: async (d: {
    movimentoId: string;
    centroNovoId: string | null;
    contaNovaId: string | null;
    motivo: string | null;
    /** Os itens marcados (21/12/2026, o Contestar Selecionados dos Itens): só o valor deles muda. */
    itens?: Array<{ origem: "REQUISICAO" | "NOTA_FISCAL"; id: string }>;
  }): Promise<Contestacao> =>
    (await api.post("/proxy/contestacoes/acompanhamento", d)).data.data,
  /** A revisão (21/12/2026): o solicitante confirma ou cancela a contestação do movimento que mudou ou saiu do RM. */
  confirmar: async (id: string): Promise<Contestacao> => (await api.post(`/proxy/contestacoes/${id}/confirmar`)).data.data,
  cancelar: async (id: string): Promise<{ numero: number }> => (await api.post(`/proxy/contestacoes/${id}/cancelar`)).data.data,
  listar: async (aba: "solicitadas" | "recebidas" | "validacoes"): Promise<Contestacao[]> => (await api.get(`/proxy/contestacoes/${aba}`)).data.data,
  /** Os itens de um movimento da contestação (10/11/2026), na aba em que ela aparece. */
  itensDoMovimento: async (aba: "solicitadas" | "recebidas" | "validacoes", id: string, movimentoId: string): Promise<ItensDoMovimento> =>
    (await api.get(`/proxy/contestacoes/${id}/movimentos/${movimentoId}/itens`, { params: { aba } })).data.data,
  responder: async (id: string, d: { acatar: boolean; justificativa: string | null }): Promise<Contestacao> => (await api.post(`/proxy/contestacoes/${id}/responder`, d)).data.data,
  alterarSituacao: async (id: string, d: { situacao: SituacaoContestacao; justificativa: string }): Promise<Contestacao> => (await api.post(`/proxy/contestacoes/${id}/situacao`, d)).data.data,
  /** O Editar das Validações (10/11/2026): o centro e/ou a conta novos da contestação. */
  editar: async (id: string, d: { centroNovoId: string | null; contaNovaId: string | null }): Promise<Contestacao> => (await api.put(`/proxy/contestacoes/${id}`, d)).data.data,
  processar: async (): Promise<{
    validadas: number;
    movimentos: number;
    porLancamentos: number;
    paraLancamentos: number;
    reclassificadas: string[];
    reapurar: string[];
    recusadas: Array<{ numero: number; motivo: string }>;
  }> =>
    (await api.post("/proxy/contestacoes/processar")).data.data,
  paraLancamentos: async (anoMes: string): Promise<Contestacao[]> => (await api.get(`/proxy/competencias/${anoMes}/contestacoes/pendentes`)).data.data,
  importar: async (anoMes: string, ids: string[]): Promise<{ importadas: number; recusadas: Array<{ numero: number; motivo: string }> }> =>
    (await api.post(`/proxy/competencias/${anoMes}/contestacoes/importar`, { ids })).data.data,
  desfazerImportacao: async (id: string): Promise<void> => {
    await api.delete(`/proxy/contestacoes/${id}/importacao`);
  },
};
