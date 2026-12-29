import type { ReclassificacaoPorContestacaoDoMovimento } from "@/components/shared/EtiquetaReclassificacaoPorContestacao";
import type { ReclassificacaoPorItemDoMovimento } from "@/components/shared/EtiquetaReclassificacaoPorItem";
import type { RedistribuicaoDoMovimento } from "@/components/shared/EtiquetaRedistribuicao";
import { api } from "@/lib/api";
import type { LancamentoDetalhe } from "@/app/fechamento-mensal/[anoMes]/resultados/services/dreService";
import type { Natureza } from "@/app/fechamento-mensal/[anoMes]/previas/receita/services/receitaPreviaService";
import type { BasesDosServicos } from "@/lib/custosDeServicosAgrupados";

export type MesRelatorio = { mes: number; rotulo: string; apurado: boolean };
/** Valor, participação (fração: 0,25 = 25%) e valor unitário (R$/m³); null quando não se aplica ou o mês não foi apurado. */
export type Celula = { valor: number | null; pct: number | null; unitario: number | null };

export type LinhaResultado = {
  codigo: string;
  tipo: "SECAO" | "ITEM" | "SUBTOTAL" | "TOTAL";
  grupo: string;
  grupoSigla: string;
  descricao: string;
  /** Linha de volume (m³, kg, pistas, dias): sem % nem R$/m³. */
  volume: boolean;
  /** O usuário alcança os lançamentos da linha (o recorte do Gestor por departamento). */
  podeDetalhar: boolean;
  meses: Celula[];
  total: Celula;
  /**
   * Nas visões de Resultados Empresariais: o orçado do mês de referência e o acumulado, com o % e o R$/m³ (o cenário
   * Orçamento Empresarial; zero sem ele). Nos cenários com um cenário comparado (13/10/2026): só o total dele.
   */
  orcado?: { mes?: Celula; total: Celula } | null;
  /** Na Tabela PROVA dos Relatórios Executivos e na Comparação PROVA de Resultados (31/10/2026): o orçado de cada cenário, como o do comparado. */
  prova?: Partial<Record<MarcacaoComparavel, { mes: Celula; total: Celula }>>;
  /** Nas visões das unidades (18/11/2026, a aba Variações): a linha que é a base do % (as bases vêm em `basesDoPercentual`). */
  basePercentual?: string | null;
  /** Na aba Departamentos (23/11/2026): a linha de um grupo de centros de custo, logo abaixo do total do departamento. */
  centro?: boolean;
};

export type Resultados = {
  ano: number;
  ate: number;
  /** O cenário do orçado (o Orçamento Empresarial do exercício); null: nenhum (o orçado é zero). */
  cenarioOrcado?: string | null;
  /** O nome do comparado nos rótulos (21/10/2026): "Orçado" ou o nome da marcação escolhida no Compara Com. */
  rotuloComparado?: string;
  /** O exercício do comparado (17/12/2026): o dos rótulos das colunas dele (FORECAST TOTAL/26), e não o da referência. */
  anoComparado?: number | null;
  /**
   * Nos cenários (13/10/2026): o cenário comparado, cujos totais vêm no lugar do orçado. `dica` (22/11/2026): a dica do rótulo
   * da coluna, quando os valores não são os do comparado (a Média de Referência × 12 na aba Centros de Custo).
   */
  // `rotulo` (23/11/2026): o das colunas do comparado — pela marcação dele ("FORECAST TOTAL/26") ou "COMPARADO TOTAL/26".
  comparado?: { nome: string; ano: number; dica?: string; rotulo?: string } | null;
  /**
   * Nos Resultados dos cenários analíticos (21/11/2026, pedido do Adão): o Índice de Reajuste (a coluna antes de Janeiro) e, com
   * um cenário comparado, o Índice de Comparação (antes do Comparativo) de cada linha, pelo código — o texto e a dica.
   */
  indices?: {
    aplicados: boolean;
    reajuste: Record<string, { texto: string; dica: string }>;
    comparacao: Record<string, { texto: string; dica: string }> | null;
  } | null;
  /** Nos Relatórios Executivos (31/10/2026, a Tabela PROVA): os cenários marcados que existem, na ordem do PROVA. */
  prova?: Array<{ marcacao: MarcacaoComparavel; rotulo: string; cenario: string; ano?: number }>;
  /** Nas visões das unidades (18/11/2026, a aba Variações): o valor de cada base do % em cada mês (null: o mês não apurado). */
  basesDoPercentual?: Record<string, Array<number | null>>;
  meses: MesRelatorio[];
  linhas: LinhaResultado[];
  grupo?: string;
  /** Nos centros de custo: os centros do agrupamento com lançamento no período. */
  centros?: Array<{ codigoRM: string | null; nome: string }>;
  /** Nas obras: o código (centro 1.98 ou 1.99) e o nome da obra. */
  obra?: { codigo: string; nome: string };
  /**
   * Nas abas Departamentos e Centros de Custo (23/11/2026; 08/12/2026, também na aba Centros de Custo): o nome do cenário do orçado,
   * quando ele é sintético (sem centros de custo).
   */
  orcadoSemCentros?: string | null;
  /** Na aba Linhas (08/12/2026): o nome do cenário do orçado, quando ele é sintético (sem linhas). */
  orcadoSemLinhas?: string | null;
  /**
   * Na Comparação PROVA (08/12/2026), nas abas Departamentos e Centros de Custo e na aba Linhas: os cenários dela sintéticos, sem centros
   * de custo ou sem linhas, pelo rótulo e o nome ("Orçado (Orçamento Empresarial)"), para o aviso.
   */
  provaSemCentros?: string[];
  provaSemLinhas?: string[];
  /** As bases do CS agrupado da DRE de um grupo de centros (custosDeServicosAgrupados.ts). */
  basesDosServicos?: BasesDosServicos | null;
};
/** Os grupos dos movimentos sem centro de custo com lançamento no período (14/10/2026), com o total do exercício. */
export type SemCentrosResultados = { ano: number; ate: number; grupos: Array<{ codigo: string; nome: string; total: string }> };
export type CentrosResultados = { ano: number; ate: number; grupos: Array<{ grupo: string; departamentos: string[]; total: string }> };
/** Uma linha de produto ou de obra (26/10/2026), da unidade dela. */
export type LinhaDoNegocio = { id: string; codigo: string; nome: string; unidade: number; nomeUnidade: string; ativo: boolean };
/** As linhas da aba Linhas (e da Rateios por Linha das Premissas do Realizado por Obra); `semLinhas`: os meses fechados ainda sem as linhas gravadas. */
export type LinhasResultados = { ano: number; ate: number; linhas: LinhaDoNegocio[]; semLinhas: string[] };
export type ResultadosDaLinha = Resultados & {
  linha: LinhaDoNegocio;
  semLinhas: string[];
  /** O que a linha recebeu pelos Rateios sem Tarefa no período (02/12/2026, o aviso da aba Linhas). */
  rateioSemTarefa?: number;
  /** Os meses gravados antes das origens (sem o extrato e fora do total). */
  mesesSemExtrato?: string[];
};
/** O extrato de um valor da aba Linhas (02/12/2026): os grupos de lançamentos (ou a Receita Prévia) com o passo de cada um. */
export type ExtratoDaLinha = {
  linha: LinhaDoNegocio;
  competencia: string;
  codigo: string;
  linhas: Array<{
    item: string;
    passo: string;
    rotuloDoPasso: string;
    conta: string | null;
    centro: string | null;
    filial: number | null;
    tarefas: string | null;
    valor: number;
    /** O que o Balancete do movimento pede (02/12/2026): o item da DRE, a conta do balancete, o centro (código RM) e o nome dele. */
    codigoDoItem: string;
    reduzido: string | null;
    descricaoDaConta: string | null;
    codigoCentro: string | null;
    nomeDoCentro: string | null;
  }>;
  total: number;
  rateioSemTarefa: number;
  gravado: number;
  semExtrato: boolean;
  /** Ficaram de fora movimentos do recorte do usuário (02/12/2026): o total é só o dos que ele vê. */
  recortado: boolean;
  /** A unidade da linha (1 Matriz, 2 Filial, 3 Serviços). */
  unidade: number;
  /**
   * As receitas das linhas de Serviços (08/12/2026, pedido do Adão), no lugar das linhas "Receita Prévia": na Vedação e nas
   * complementares, as naturezas da Receita Prévia (a tabela dos andamentos e das receitas das medições da linha); na Montagem, o saldo
   * (os lançamentos de serviços de montagem, menos os impostos na líquida, a Vedação e as complementares). Nula quando não se aplica.
   */
  receitaDeServicos?: ReceitaDeServicosDaLinha | null;
};

export type ReceitaDeServicosDaLinha =
  | { tipo: "PREVIA"; componente: "BRUTA" | "LIQUIDA"; naturezas: Natureza[]; linha: string }
  | {
      tipo: "SALDO";
      componente: "BRUTA" | "LIQUIDA";
      /** O item da DRE dos lançamentos (a Receita Bruta de Montagem), para o Balancete de cada um. */
      itemDosLancamentos: string;
      lancamentos: LancamentoDetalhe[];
      totalDosLancamentos: number;
      impostos: number | null;
      vedacao: Array<{ nome: string; valor: number }>;
      complementares: Array<{ nome: string; valor: number }>;
      semLinha: number;
      saldo: number;
    };

/**
 * Os tipos de indicador (07/12/2026, pedido do Adão: a Reformulação dos Indicadores): uma aba de Cadastros Gerais / Analítico e dos
 * Painéis de Bordo cada; a aba de cada um (as chaves das permissões) e o nome.
 */
export const TIPOS_DE_INDICADOR = [
  { tipo: "RESULTADOS", aba: "resultados", nome: "Resultados" },
  { tipo: "PERFORMANCE", aba: "performance", nome: "Performance" },
  { tipo: "EFICIENCIA", aba: "eficiencia", nome: "Eficiência" },
  { tipo: "OPERACAO", aba: "operacao", nome: "Operação" },
  { tipo: "PRECIFICACAO", aba: "precificacao", nome: "Precificação" },
] as const;
export type TipoDeIndicador = (typeof TIPOS_DE_INDICADOR)[number]["tipo"];
/**
 * A ordem das abas dos Painéis de Bordo (17/12/2026, pedido do Adão: a Operação antes da Performance) — Fechamento Mensal, Resultados
 * Empresariais, Cenários, Realizado por Obra e Comparativos de Resultados —, também a das abas de Cadastros Gerais / Analítico (17/12/2026,
 * na configuração do menu).
 */
export const TIPOS_NOS_PAINEIS = (["RESULTADOS", "OPERACAO", "PERFORMANCE", "EFICIENCIA", "PRECIFICACAO"] as const).map(
  (tipo) => TIPOS_DE_INDICADOR.find((t) => t.tipo === tipo)!,
);
export const nomeDoTipo = (t: string | null | undefined) => TIPOS_DE_INDICADOR.find((x) => x.tipo === t)?.nome ?? t ?? "";

export type Indicador = {
  /** O ID do indicador no cadastro (25/11/2026: os cards dos relatórios e dos painéis o acham por ele). */
  id?: string | null;
  /** O nome do departamento (07/12/2026; antes, o grupo): "Produção (Matriz)", "Comercial"… ou "Consolidado". */
  grupo: string;
  /**
   * O tipo, o departamento e a ordem (07/12/2026, a Reformulação dos Indicadores): a aba e o quadro dos Painéis de Bordo. O
   * Consolidado tem a ordem 0 do departamento (vem primeiro).
   */
  tipo?: TipoDeIndicador | null;
  departamento?: string;
  ordemDoDepartamento?: number;
  ordem?: number;
  numero: string;
  nome: string;
  sentido: string;
  unidade: string;
  metodologia: string;
  acumulado: "ACUM" | "ATUAL";
  meses: Array<number | null>;
  /** Os meses com o valor apurado no Quadro de Lotação (06/11/2026): a lupa com as movimentações. */
  apurados?: boolean[];
  total: number | null;
  /** O orçado de cada mês e o acumulado do orçado: o cenário Orçamento Empresarial do exercício (zero sem ele). */
  orcado: Array<number | null>;
  totalOrcado: number | null;
  /**
   * O Percentual sob o Valor (07/12/2026, a Reformulação dos Indicadores): o do realizado em cada mês e no acumulado, que o card mostra
   * sob o valor, com o rótulo (/RL), em 1 ou 2 casas; nulo, sem percentual.
   */
  percentual?: { casas: 1 | 2; meses: Array<number | null>; total: number | null } | null;
  /** A Média de Referência (os indicadores manuais dos analíticos, 15/10/2026). */
  referencia?: number | null;
  /** Nos cards PROVA e na Comparação PROVA (31/10/2026): o orçado de cada mês e o acumulado de cada cenário marcado. */
  prova?: Partial<Record<MarcacaoComparavel, { orcado: Array<number | null>; totalOrcado: number | null }>>;
};
export type Indicadores = {
  ano: number;
  ate: number;
  /** O cenário do orçado (o Orçamento Empresarial do exercício); null: nenhum (o orçado é zero). */
  cenarioOrcado?: string | null;
  /** O nome do comparado nos rótulos (21/10/2026): "Orçado" ou o nome da marcação escolhida no Compara Com. */
  rotuloComparado?: string;
  meses: MesRelatorio[];
  indicadores: Indicador[];
};

/** Os formatos das células do Painel de Bordo, como na planilha. */
export type FormatoPainel = "MILHOES" | "MILHARES" | "M3" | "PISTAS" | "PCT" | "PCT_RL" | "RS_M3";
/** O item num período: realizado, orçado, o percentual sob o realizado, o desvio (fração) e o sinal (1 melhor, 0 dentro de 5%, −1 pior). */
export type BlocoPainel = { realizado: number | null; orcado: number | null; base: number | null; vsOrcado: number | null; sinal: -1 | 0 | 1 | null };
/**
 * Um termo da Metodologia de um card (02/12/2026: o modal da Metodologia): um indicador da fórmula ou do percentual, com a
 * unidade e os valores que as contas do card usam no Atual (o mês) e no Acumulado — do realizado, do orçado e, nos cards PROVA,
 * de cada cenário marcado.
 */
export type TermoDoPainel = {
  nome: string;
  unidade: string | null;
  mes: { realizado: number | null; orcado: number | null };
  acumulado: { realizado: number | null; orcado: number | null };
  prova?: Partial<Record<MarcacaoComparavel, { mes: number | null; acumulado: number | null }>>;
};
export type ItemPainel = {
  /** O ID do card no cadastro (25/11/2026: os cards dos relatórios e dos painéis o acham por ele). */
  id?: string | null;
  titulo: string;
  sigla: string;
  /** A Metodologia por extenso (21/10/2026), no modal da Metodologia do card (02/12/2026; antes, no card, à direita do nome). */
  metodologia?: string;
  /** O percentual sob o realizado por extenso (02/12/2026, no modal da Metodologia). */
  percentual?: string | null;
  /** Os termos da Metodologia e do percentual (02/12/2026, no modal da Metodologia). */
  termos?: TermoDoPainel[];
  /** O grupo do indicador (02/12/2026: os cards de Indicadores dos Relatórios Executivos, no modal da Metodologia). */
  grupo?: string;
  sentido: "↑" | "↓";
  formato: FormatoPainel;
  formatoAcumulado: FormatoPainel;
  base: { rotulo: string; casas: 1 | 2 } | null;
  separar: boolean;
  mes: BlocoPainel;
  acumulado: BlocoPainel;
  /** Os meses do exercício até o de referência (os gráficos): o realizado e o orçado de cada um. */
  serie: Array<{ mes: string; realizado: number | null; orcado: number | null }>;
  /** Nos cards PROVA e na Comparação PROVA (31/10/2026): o realizado contra cada cenário marcado e o orçado dele em cada mês. */
  prova?: Partial<Record<MarcacaoComparavel, { mes: BlocoPainel; acumulado: BlocoPainel; serie: Array<number | null> }>>;
};
export type QuadroPainel = { titulo: string; itens: ItemPainel[] };
export type Painel = {
  ano: number;
  ate: number;
  rotuloMes: string;
  rotuloAcumulado: string;
  mesApurado: boolean;
  mesesSemMeta: string[];
  /** O cenário do orçado (o Orçamento Empresarial do exercício); null: nenhum (o orçado é zero). */
  cenarioOrcado: string | null;
  rotuloComparado?: string;
  abas: Array<{ chave: string; titulo: string; quadros: QuadroPainel[] }>;
};

const periodo = (ano: number, ate?: number) => ({ ano, ...(ate ? { ate } : {}) });

/**
 * O Creditado e o Estornado num mês (04/11/2026): o R$ e o percentual (fração) sobre o custo da conta na unidade; nulo, sem os
 * créditos importados no mês (o percentual nulo também sem o custo).
 */
export type CreditosDoMes = { creditado: { valor: number | null; pct: number | null }; estornado: { valor: number | null; pct: number | null } } | null;
/**
 * A aba Impostos (Créditos de Impostos, 03/11/2026; por unidade desde 04/11/2026): em cada unidade (Matriz e Filial), de cada
 * mês fechado, os créditos do total, de cada grupo (Matérias Primas, Gastos Gerais Variáveis) e de cada conta dele.
 */
export type CreditosDosMeses = {
  meses: Array<{ mes: number; rotulo: string }>;
  unidades: Array<{
    codigo: number;
    nome: string;
    total: { meses: CreditosDoMes[] };
    grupos: Array<{ codigo: string; descricao: string; meses: CreditosDoMes[]; contas: Array<{ codigo: string; descricao: string; meses: CreditosDoMes[] }> }>;
  }>;
};
/**
 * A aba Custos Operacionais do Painel de Bordo (26/11/2026, pedido do Adão; 02/12/2026: saiu de Resultados), em Resultados
 * Empresariais e nos Cenários: os custos de produção e de serviços em R$/dia (÷ 20 dias por mês) ou em R$/m³ (÷ a Produção ou a
 * Montagem), com a média de cada trimestre (null: nenhum mês dele entra) e a Média Mensal e, com o comparado, a Média Mensal dele
 * (a base da Diferença e do Atingimento); na Comparação PROVA (02/12/2026), a de cada cenário dela.
 */
export type CustosOperacionais = {
  ano: number;
  ate: number;
  /**
   * O comparado: o rótulo (Orçado, Forecast… ou o nome do cenário), o cenário (null: nenhum marcado), a marcação dele e o rótulo da
   * Média Mensal dele (02/12/2026: Média Orçada, Prevista, Anterior, Vendida ou, sem marcação, Comparada). Null: o cenário sem comparado.
   */
  comparado: { rotulo: string; nome: string | null; marcacao: MarcacaoComparavel | null; rotuloDaMedia: string } | null;
  /** Na Comparação PROVA (02/12/2026): os cenários dela que existem, na ordem pedida, com o rótulo da média de cada um. */
  prova?: Array<{ marcacao: MarcacaoComparavel; rotulo: string; cenario: string; rotuloDaMedia: string }>;
  /** Os trimestres, com os meses que entram em cada um (os rótulos, JAN/26…). */
  trimestres: Array<{ rotulo: string; meses: string[] }>;
  mesesDaMedia: string[];
  /** Cada indicador: o nome (sem a unidade), a unidade, as médias e, na PROVA, a Média Mensal de cada cenário, pela marcação. */
  linhas: Array<{
    chave: string;
    descricao: string;
    unidade: "R$/dia" | "R$/m³";
    trimestres: Array<number | null>;
    media: number | null;
    comparado: number | null;
    prova?: Partial<Record<MarcacaoComparavel, number | null>>;
  }>;
};
/** As marcações dos cenários que o Compara Com escolhe (21/10/2026). */
export type MarcacaoComparavel = "ORCAMENTO_EMPRESARIAL" | "RESULTADOS_ANTERIORES" | "RESULTADOS_VENDIDOS" | "PREVISAO";
/** Um cenário marcado (o Compara Com): de qualquer exercício (22/10/2026), com o ano dele. */
/**
 * A aba Receitas por Obra (28/12/2026): as obras com lançamento nos centros de obra no mês, cada uma com a receita líquida de cada natureza
 * (as linhas ROL da Estrutura da DRE: `colunas`) e o total.
 */
export type ObraDaReceita = { numero: string; obra: string | null; nome: string | null; centros: string[]; valores: Record<string, number>; total: number };
export type ReceitasPorObra = {
  ano: number;
  mes: number;
  rotuloMes: string;
  colunas: Array<{ codigo: string; nome: string }>;
  obras: ObraDaReceita[];
  totais: Record<string, number>;
  total: number;
};
/** Um cenário marcado da Comparação; o tipo (28/12/2026) dá a etiqueta nas listas. */
export type Comparavel = { marcacao: MarcacaoComparavel; rotulo: string; cenario: { id: string; nome: string; ano: number; tipo: "SINTETICO" | "ANALITICO" } };
const comparado = (comparaCom?: MarcacaoComparavel) => (comparaCom && comparaCom !== "ORCAMENTO_EMPRESARIAL" ? { comparaCom } : {});
/** A Comparação PROVA (31/10/2026): as marcações dos cenários, separadas por vírgula; sem elas, a Comparação Padrão. */
const comProva = (prova?: MarcacaoComparavel[]) => (prova?.length ? { prova: prova.join(",") } : {});

/**
 * Uma ocorrência do Pesquisar de Resultados Empresariais (11/11/2026): um movimento do balancete, com o centro de custo, a
 * atribuição, a linha da DRE, a conta (a do balancete e a que vale na DRE), o fornecedor ou cliente e o que o Balancete
 * mostra para contestar.
 */
export type OcorrenciaDaPesquisa = {
  id: string;
  anoMes: string;
  filial: number;
  codigoCentroCusto: string | null;
  nomeCentroCusto: string | null;
  atribuicao: string | null;
  linha: { codigo: string; rotulo: string; grupo: string };
  contaDoBalancete: { reduzido: string; descricao: string };
  contaNaDRE: { reduzido: string; descricao: string };
  adotada: string | null;
  cliForn: string | null;
  emissao: string | null;
  historico: string | null;
  idMovimento: string | null;
  itens: number;
  valor: string;
  centroOriginal: { codigoRM: string | null; nome: string | null } | null;
  contestacaoAplicada: { numero: number; centro: boolean; conta: boolean } | null;
  contestacao: { numero: number; situacao: "PENDENTE" | "ACATADA" | "RECUSADA" | "VALIDADA"; deItens: boolean; comItensContestados: boolean } | null;
  /** A redistribuição de gastos (13/11/2026): os destinos; o movimento redistribuído não se contesta. */
  redistribuicao?: RedistribuicaoDoMovimento | null;
  /** A Reclassificação por Item (12/12/2026): o nome da regra e as partes; o movimento reclassificado por item não se contesta. */
  reclassificacaoPorItem?: ReclassificacaoPorItemDoMovimento | null;
  /** A Reclassificação por Contestação (14/12/2026): o número da contestação de origem; o movimento reclassificado por ela não se contesta. */
  reclassificacaoPorContestacao?: ReclassificacaoPorContestacaoDoMovimento | null;
};
export type TipoDaPesquisa = "fornecedor" | "conta";
export type ResultadoDaPesquisa = {
  ano: number;
  ate: number;
  tipo: TipoDaPesquisa;
  termo: string;
  conta: { reduzido: string; descricao: string } | null;
  total: number;
  /** A soma de todas as ocorrências (também das que passam do limite). */
  soma: string;
  limite: number;
  ocorrencias: OcorrenciaDaPesquisa[];
};

export const relatoriosService = {
  /** O Pesquisar (11/11/2026): os movimentos de um fornecedor ou cliente, ou de uma conta, no período e no recorte do usuário. */
  pesquisar: async (ano: number, ate: number | undefined, tipo: TipoDaPesquisa, termo: string) =>
    (await api.get<{ data: ResultadoDaPesquisa }>("/proxy/relatorios/resultados/pesquisa", { params: { ...periodo(ano, ate), tipo, termo } })).data.data,
  /** As listas do Pesquisar (18/11/2026): as contas e os fornecedores e clientes dos movimentos do período que o usuário vê. */
  contasDaPesquisa: async (ano: number, ate: number | undefined) =>
    (await api.get<{ data: Array<{ reduzido: string; descricao: string }> }>("/proxy/relatorios/resultados/pesquisa/contas", { params: periodo(ano, ate) })).data.data,
  fornecedoresDaPesquisa: async (ano: number, ate: number | undefined) =>
    (await api.get<{ data: string[] }>("/proxy/relatorios/resultados/pesquisa/fornecedores", { params: periodo(ano, ate) })).data.data,
  resultados: async (ano: number, ate: number | undefined, visao: number, comparaCom?: MarcacaoComparavel, prova?: MarcacaoComparavel[]) =>
    (await api.get<{ data: Resultados }>("/proxy/relatorios/resultados", { params: { ...periodo(ano, ate), visao, ...comparado(comparaCom), ...comProva(prova) } })).data.data,
  /**
   * A aba Departamentos (23/11/2026): a DRE do Consolidado com os departamentos abertos pelos centros de custo, com o orçado da Comparação
   * Padrão ou (08/12/2026) os cenários da PROVA.
   */
  departamentos: async (ano: number, ate: number | undefined, comparaCom?: MarcacaoComparavel, prova?: MarcacaoComparavel[]) =>
    (await api.get<{ data: Resultados }>("/proxy/relatorios/resultados", { params: { ...periodo(ano, ate), visao: "departamentos", ...comparado(comparaCom), ...comProva(prova) } })).data.data,
  /**
   * Os cenários marcados (21/10/2026): as opções da Comparação. Desde 08/12/2026, só os congelados e os das marcações de `manter` (as
   * escolhas guardadas no navegador).
   */
  /** A aba Receitas por Obra da tela Resultados (28/12/2026): as obras com movimento no mês e a receita líquida de cada natureza. */
  receitasPorObra: async (ano: number, mes: number) => (await api.get<{ data: ReceitasPorObra }>("/proxy/relatorios/receitas-por-obra", { params: { ano, mes } })).data.data,
  comparaveis: async (ano: number, manter: MarcacaoComparavel[] = []) =>
    (await api.get<{ data: Comparavel[] }>("/proxy/relatorios/comparaveis", { params: { ano, ...(manter.length ? { manter: manter.join(",") } : {}) } })).data.data,
  centros: async (ano: number, ate: number | undefined) =>
    (await api.get<{ data: CentrosResultados }>("/proxy/relatorios/resultados", { params: { ...periodo(ano, ate), visao: "centros" } })).data.data,
  semCentros: async (ano: number, ate: number | undefined) =>
    (await api.get<{ data: SemCentrosResultados }>("/proxy/relatorios/resultados", { params: { ...periodo(ano, ate), visao: "sem_centros" } })).data.data,
  semCentro: async (ano: number, ate: number | undefined, grupo: string) =>
    (await api.get<{ data: Resultados }>("/proxy/relatorios/resultados", { params: { ...periodo(ano, ate), visao: "sem_centros", grupo } })).data.data,
  /**
   * As linhas (26/10/2026): a lista e a DRE de uma (a aba Linhas). O rateado de cada linha é a aba Rateios por Linha das Premissas do
   * Realizado por Obra (07/12/2026; realizadoObraService.premissas).
   */
  linhas: async (ano: number, ate: number | undefined) =>
    (await api.get<{ data: LinhasResultados }>("/proxy/relatorios/resultados", { params: { ...periodo(ano, ate), visao: "linhas" } })).data.data,
  /** `comparacao` (08/12/2026, a aba Linhas): o cenário da Comparação Padrão ou os da PROVA na linha, como nas visões. */
  linha: async (ano: number, ate: number | undefined, linha: string, rateios: boolean, comparacao?: { comparaCom: MarcacaoComparavel; prova?: MarcacaoComparavel[] }) =>
    (
      await api.get<{ data: ResultadosDaLinha }>("/proxy/relatorios/resultados", {
        params: { ...periodo(ano, ate), visao: rateios ? "rateios_linhas" : "linhas", linha, ...(comparacao ? { comparar: 1, ...comparado(comparacao.comparaCom), ...comProva(comparacao.prova) } : {}) },
      })
    ).data.data,
  /** O extrato de um valor da aba Linhas (02/12/2026): o mês, a linha e o item da DRE (ou o total, pelos itens dele). */
  extratoDaLinha: async (ano: number, mes: number, linha: string, codigo: string) =>
    (await api.get<{ data: ExtratoDaLinha }>("/proxy/relatorios/resultados/linhas/extrato", { params: { ano, mes, linha, codigo } })).data.data,
  /** `comparacao` (08/12/2026, a aba Centros de Custo): o cenário da Comparação Padrão ou os da PROVA no grupo, como nas visões. */
  centro: async (ano: number, ate: number | undefined, grupo: string, comparacao?: { comparaCom: MarcacaoComparavel; prova?: MarcacaoComparavel[] }) =>
    (
      await api.get<{ data: Resultados }>("/proxy/relatorios/resultados", {
        params: { ...periodo(ano, ate), visao: "centros", grupo, ...(comparacao ? { comparar: 1, ...comparado(comparacao.comparaCom), ...comProva(comparacao.prova) } : {}) },
      })
    ).data.data,
  /**
   * Os indicadores (as abas dos tipos do Painel de Bordo, 07/12/2026). `etapa`: o Painel de Bordo do Fechamento Mensal, que vê o mês
   * aberto; sem ela, só as competências fechadas. `tipo`: só os desse tipo (sem ele, os das abas que o usuário lê).
   */
  indicadores: async (ano: number, ate: number | undefined, etapa = false, comparaCom?: MarcacaoComparavel, prova?: MarcacaoComparavel[], tipo?: TipoDeIndicador) =>
    (
      await api.get<{ data: Indicadores }>("/proxy/relatorios/indicadores", {
        params: { ...periodo(ano, ate), ...(etapa ? { etapa: 1 } : {}), ...comparado(comparaCom), ...comProva(prova), ...(tipo ? { tipo } : {}) },
      })
    ).data.data,
  /** As Variações do Painel de Bordo do Fechamento Mensal (07/12/2026): os Resultados de uma unidade com o mês aberto (?etapa=1). */
  resultadosDoMes: async (ano: number, ate: number | undefined, visao: number, comparaCom?: MarcacaoComparavel) =>
    (await api.get<{ data: Resultados }>("/proxy/relatorios/resultados", { params: { ...periodo(ano, ate), visao, etapa: 1, ...comparado(comparaCom) } })).data.data,
};

export function mensagemDeErro(error: unknown, padrao: string) {
  return (error as { response?: { data?: { error?: string } } }).response?.data?.error ?? padrao;
}

// signDisplay "negative": o que arredonda para zero sai sem o sinal ("0", e não "-0").
const numero = (casas: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas, signDisplay: "negative" });
const n0 = numero(0);
const n1 = numero(1);
const n2 = numero(2);

/** Os formatos dos relatórios, como nas planilhas: valores com duas casas, sem o símbolo da moeda (a tabela é larga). */
export const formato = {
  valor: (v: number) => n2.format(v),
  pct: (v: number) => `${n1.format(v * 100)}%`,
  inteiro: (v: number) => n0.format(v),
  umaCasa: (v: number) => n1.format(v),
  /**
   * O Atingimento (23/11/2026, pedido do Adão): o realizado sobre o comparado menos 100%, com o sinal — 106,5% vira "+6,5%" e
   * 92,5%, "-7,5%"; o que arredonda para zero fica "0,0%", sem sinal. `razao`: o realizado ÷ o comparado.
   */
  atingimento: (razao: number) => {
    const v = razao - 1;
    const t = `${n1.format(v * 100)}%`;
    if (!/[1-9]/.test(t)) return t.replace("-", "");
    return v > 0 ? `+${t}` : t;
  },
};

/**
 * A escala do gráfico na unidade do indicador (22/10/2026): os percentuais em %, o R$ M em milhões e o R$ K em milhares
 * (como os valores aparecem).
 */
export const fatorDaEscalaDa = (unidade: string) => (unidade === "%" ? 100 : unidade === "R$ M" ? 1e-6 : unidade === "R$ K" ? 1e-3 : 1);
