import { api } from "@/lib/api";
import type { DadosDaRedistribuicao, FornecedorDaCombinacao, OpcoesDaRedistribuicao, Redistribuicao } from "@/app/cadastros-gerais/services/redistribuicoesService";
import type { Opcao, Registro } from "@/app/cadastros-gerais/services/edicaoService";

import type { Indicador, LinhasResultados, MesRelatorio, Resultados, ResultadosDaLinha } from "@/app/resultados-empresariais/services/relatoriosService";
import type { TipoDoColaborador } from "@/app/gestao-de-colaboradores/services/tiposDoColaborador";

export type MarcacaoCenario = "ORCAMENTO_EMPRESARIAL" | "RESULTADOS_ANTERIORES" | "RESULTADOS_VENDIDOS" | "PREVISAO";

export const MARCACOES: Array<{ valor: MarcacaoCenario; rotulo: string }> = [
  // Os nomes curtos (22/10/2026; antes, Orçamento Empresarial, Resultados Anteriores, Resultados Vendidos e Previsão de Resultados).
  { valor: "ORCAMENTO_EMPRESARIAL", rotulo: "Orçamento" },
  { valor: "RESULTADOS_ANTERIORES", rotulo: "Anterior" },
  { valor: "RESULTADOS_VENDIDOS", rotulo: "Vendido" },
  // 21/10/2026: escolhida no Compara Com de Resultados Empresariais.
  { valor: "PREVISAO", rotulo: "Forecast" },
];
export const rotuloMarcacao = (m: MarcacaoCenario | null) => MARCACOES.find((x) => x.valor === m)?.rotulo ?? null;
/** O rótulo da versão do cenário (13/10/2026): VER00, VER01… */
export const rotuloVersao = (v: number) => `VER${String(v).padStart(2, "0")}`;
/** O cenário nas listas de escolha (13/10/2026): "Exercício - Nome - Versão - Marcação" (a marcação, quando há). */
export const rotuloDoCenario = (c: Pick<Cenario, "ano" | "nome" | "versao" | "marcacao">) =>
  [String(c.ano), c.nome, rotuloVersao(c.versao), rotuloMarcacao(c.marcacao)].filter(Boolean).join(" - ");

/** Particular: só quem criou e os Administradores (o perfil Administrador); Pública: todos com permissão na lista do cenário (11/10/2026). */
export type Visualizacao = "PARTICULAR" | "PUBLICA";

/**
 * O tipo do cenário (13/10/2026): os sintéticos (a DRE importada ou digitada) e os analíticos (a DRE calculada a partir
 * das premissas), em listas separadas, cada uma com a sua permissão; as telas de um cenário são as mesmas nos dois.
 */
export type TipoCenario = "SINTETICO" | "ANALITICO";

/** Uma linha das premissas de um cenário analítico (13/10/2026): uma premissa (digitada) ou um cálculo. */
export type LinhaDaPremissa = {
  chave: string;
  secao: string;
  grupo: string | null;
  rotulo: string;
  und: string;
  tipo: "PREMISSA" | "CALCULO";
  /** A linha em negrito (19/10/2026); sem ele, os cálculos em R$ (os totais). */
  negrito?: boolean;
  casas: number;
  /** A Média de Referência (a média realizada da referência do cenário). */
  referencia: number | null;
  valores: Array<number | null>;
  /** Os meses com a premissa gravada; os demais valem o padrão. */
  gravados: boolean[];
  /**
   * O Total e a Média da linha (27/11/2026: os Encargos por Folha e os Benefícios por Colaborador, as somas do ano divididas), no
   * lugar da soma ou da média dos meses.
   */
  totalDoAno?: number | null;
  /**
   * A conta bloqueada para o usuário (28/12/2026, Configurações / Linhas da DRE): nas Premissas, só quem criou o cenário e o
   * Administrador a editam.
   */
  bloqueada?: boolean;
};
/** `jornada` (28/12/2026): os dias da Jornada de cada mês da venda (os marcados no calendário ou, sem eles, os dias úteis até a quantidade). */
export type TabelaDePremissas = { venda: "GLOBAL" | "MERCANTIL"; titulo: string; jornada: number[][]; linhas: LinhaDaPremissa[] };
/**
 * As Linhas da DRE do cenário analítico (28/12/2026): as contas das Premissas por Departamento e Grupo (`conta` falso), cada conta
 * editável (marcada) ou bloqueada; `podeEditar`, quem criou o cenário e o Administrador.
 */
export type LinhasDaDREDoCenario = {
  podeEditar: boolean;
  criadoPor: string | null;
  linhas: Array<{ codigo: string; descricao: string; tipo: string; conta: boolean; acima: string[]; editavel: boolean | null }>;
};
/** As contas do Replicar Médias (28/12/2026): as Contas Editáveis, as Contas Bloqueadas ou as duas. */
export type EscolhaDasContas = { editaveis: boolean; bloqueadas: boolean };
/** As Contas do Balancete de uma conta da DRE (13/11/2026): as contas do RM com essa Linha da DRE. */
export type ContasDoBalancete = {
  linha: { codigo: string; descricao: string; grupo: string; grupoSigla: string; atribuicao: string | null };
  contas: Array<{ reduzido: string; conta: string; descricao: string; departamento: string | null; balde: string | null; ativo: boolean }>;
};
/**
 * Um grupo de centros de custo no cenário analítico (13/10/2026): o grupo da Controladoria, os centros, o balde (o mais
 * comum; `baldes` com mais de um dá o aviso), o grupo da DRE das contas, o destino do valor e o total do exercício.
 */
export type GrupoDeCentros = {
  grupo: string;
  centros: Array<{ codigo: string | null; nome: string; balde: string | null }>;
  balde: string | null;
  baldes: string[];
  /** A Regra de Rateio do grupo (a mais comum entre os centros do balde dele) e as regras diferentes dos centros. */
  regra: string | null;
  regras: string[];
  grupoDRE: string;
  unidade: 1 | 2;
  destino: string;
  total: number;
};
/** Uma correspondência tarefa × linha (14/10/2026): a filial (nula: qualquer), a tarefa e o código da linha. */
/** Uma conta com movimentações do realizado fora dos padrões das premissas (14/10/2026). */
export type MovimentacaoForaDoPadrao = {
  chave: string;
  conta: { reduzido: string; descricao: string };
  /** A alocação na DRE: o departamento, a atribuição e a conta de resultado. */
  linha: { codigo: string; departamento: string; atribuicao: string; descricao: string };
  origens: string[];
  /** O total movimentado no período da carga. */
  total: number;
  valores: number[];
  /** Os grupos de centros que podem recebê-la. */
  destinos: Array<{ grupo: string; conta: string; departamento: string }>;
  /** A filial predominante dos lançamentos. */
  filial?: number;
  /** O grupo do padrão (Aplicar Padrão), quando ele pode recebê-la; ausente nas cargas antigas. */
  padrao?: string | null;
};
export type Realocacoes = {
  referencia: string | null;
  movimentacoes: MovimentacaoForaDoPadrao[];
  /** O grupo de centros escolhido para cada conta (nulo: fora do cenário); valem nas próximas cargas. */
  decisoes: Record<string, string | null>;
  aplicadas: Record<string, { grupo: string; conta: string; valores: number[] }>;
  atualizadoEm: string | null;
  atualizadoPor: string | null;
};
export type CentrosDoCenario = { ano: number; meses: Array<{ mes: number; rotulo: string }>; editavel: boolean; grupos: GrupoDeCentros[] };
export type ContasDoCentro = {
  grupo: Omit<GrupoDeCentros, "total">;
  /**
   * O quadro de lotação do grupo (14/10/2026; 19/10/2026: Colaboradores CLT e PJ; 11/11/2026: com linhas na aba Quadro de
   * Lotação, também os Aprendizes e os Estagiários, sem eles nos CLT e nos PJ) e os quadros dos indicadores em que ele
   * entra. `referencia`: a Média de Referência (o mês 0; 15/10/2026).
   */
  lotacao: { aprendizes: SerieDoCentro | null; estagiarios: SerieDoCentro | null; clt: SerieDoCentro; pj: SerieDoCentro; quadro: string; linhasDoQuadro: number };
  /**
   * Os Salários de cada tipo de colaborador (12/11/2026: Aprendizes, Estagiários, CLT e PJ; antes, os dos Aprendizes e dos
   * Estagiários de cada mão de obra), da aba Quadro de Lotação; deles saem as Remunerações da mão de obra principal.
   */
  salarios: Array<{ tipo: "aprendizes" | "estagiarios" | "clt" | "pj"; rotulo: string; valores: number[] }>;
  /** A mão de obra principal do grupo (o prefixo "CPP.MOD"…): a da atribuição dele, que recebe as remunerações do Quadro de Lotação. */
  principal: string | null;
  /** Os Encargos e Benefícios (19/10/2026): os percentuais em %, com o padrão nos meses sem valor gravado, e os Benefícios Adicionais em R$. */
  /**
   * `calculado` (21/11/2026): os Benefícios Padrão, da aba Quadro de Lotação, que não se digitam; e (27/11/2026) os Encargos
   * Trabalhistas, os Encargos por Folha (em %; sem Remunerações CLT, nulo) e os Benefícios por Colaborador (R$/colab.; sem
   * colaboradores, nulo), com o `total` do ano nos dois últimos (as somas do ano divididas).
   */
  encargos: Array<{ item: string; rotulo: string; und: string; calculado?: boolean; referencia: number | null; valores: Array<number | null>; gravados: boolean[]; total?: number | null }>;
  /**
   * `calculada`: a conta Encargos e Benefícios (19/10/2026) e, com o Quadro de Lotação, as Remunerações (`doQuadro`, 09/11/2026).
   * `comBeneficios` (17/11/2026): a conta Encargos e Benefícios que, na DRE, leva os Benefícios Adicionais; aqui vem sem eles
   * (a soma das duas linhas é o total), e o Total do Centro os soma.
   */
  /** `bloqueada` (28/12/2026): a conta bloqueada para o usuário (Configurações / Linhas da DRE). */
  contas: Array<SerieDoCentro & { codigo: string; descricao: string; atribuicao: string; calculada: boolean; doQuadro: boolean; comBeneficios?: boolean; bloqueada?: boolean }>;
};

/** Um mês de uma linha do Quadro de Lotação do cenário (09/11/2026): os colaboradores e o Salário Bruto e a Insalubridade / Periculosidade da linha (17/11/2026: de todos os colaboradores dela). */
/**
 * Um mês de uma linha do Quadro de Lotação: os três campos que se editam e (21/11/2026) os Benefícios — o valor (`beneficios`), os
 * Benefícios Padrão aplicados (os ids) e o valor digitado na importação (sem aplicados).
 */
export type MesDoQuadro = { colaboradores: number; salarioBruto: number; adicional: number; beneficios: number; beneficiosPadrao: string[]; beneficiosDigitados: number | null };
export type CampoDoMes = "colaboradores" | "salarioBruto" | "adicional";
/** Um Benefício Padrão do cenário (21/11/2026; Configurações / Benefícios Padrão): o Valor Mensal por colaborador. */
export type BeneficioPadrao = { id: string; nome: string; descricao: string | null; valorMensal: number };
/** A aba Benefícios Padrão: os benefícios, com os valores (as linhas × os meses) e as linhas do Quadro de Lotação que usam cada um. */
export type BeneficiosDoCenario = { editavel: boolean; beneficios: Array<BeneficioPadrao & { valores: number; linhas: number }> };
/** Uma linha da aba Quadro de Lotação: os cadastros (como no Lançamento Inicial), o grupo do centro (null: fora dos grupos) e os doze meses. */
export type LinhaDoQuadroDoCenario = {
  id: string;
  unidadeNegocioId: string;
  unidade: string;
  /** O Tipo (16/11/2026: CLT, PJ, Aprendiz ou Estagiário). */
  vinculo: TipoDoColaborador;
  funcaoId: string;
  funcao: string;
  centroCustoId: string;
  centro: string;
  /** Só o nome do centro (21/11/2026: a coluna Centro de Custo, sem o código RM). */
  nomeDoCentro: string;
  /** O departamento do centro, o da cópia do cenário (02/12/2026: a coluna Departamento, antes do Centro de Custo). */
  departamento: string | null;
  grupo: string | null;
  meses: MesDoQuadro[];
  /** Os colaboradores da linha na referência do cenário (16/11/2026; nulo: a linha não está nela, ou sem referência). */
  referencia: number | null;
  /** Na referência realizada (16/11/2026), os salários de cada colaborador da linha (a média do Lançamento Inicial); nulos sem salário. */
};
export type QuadroDoCenario = {
  ano: number;
  meses: Array<{ mes: number; rotulo: string }>;
  editavel: boolean;
  /** A referência do cenário para o Quadro de Lotação (16/11/2026): o QL Realizado mais recente ou o último mês do cenário de origem. */
  referencia: { rotulo: string } | null;
  linhas: LinhaDoQuadroDoCenario[];
  /** Os Benefícios Padrão do cenário (21/11/2026): o modal do botão Benefícios. */
  beneficios: BeneficioPadrao[];
  opcoes: {
    unidades: Array<{ id: string; nome: string }>;
    funcoes: Array<{ id: string; nome: string }>;
    centros: Array<{ id: string; nome: string; grupo: string }>;
  };
};
/** Os dados de uma linha: os cadastros e, na nova, os doze meses. */
export type DadosDaLinhaDoQuadro = Pick<LinhaDoQuadroDoCenario, "unidadeNegocioId" | "vinculo" | "funcaoId" | "centroCustoId"> & { meses?: Array<Pick<MesDoQuadro, CampoDoMes>> };
export type SerieDoCentro = { referencia: number | null; valores: number[]; gravados: boolean[] };
export type RateiosDoCenario = {
  ano: number;
  meses: Array<{ mes: number; rotulo: string }>;
  rateios: Array<{ chave: string; destino: string; rotulo: string; base: string; bases: number[]; percentuais: number[] }>;
  /** Os valores dos grupos de rateio num mês em que a chave não tem base nas premissas (13/10/2026): ficam fora da DRE. */
  semBase: Array<{ chave: string; nome: string; mes: number; rotuloMes: string; valor: number }>;
};
/** Um investimento do cenário analítico (13/10/2026), com a depreciação mensal calculada (19/10/2026: sem o ROI). */
export type InvestimentoDoCenario = {
  id: string;
  /** O Nome de Referência (15/10/2026): digitado, único no cenário; identifica o investimento na planilha das premissas. */
  nomeReferencia: string;
  unidade: 1 | 2 | 3 | 4;
  conta: string;
  descricao: string;
  /** A condição de pagamento (19/10/2026), em texto livre. */
  condicaoPagamento: string | null;
  inicio: number;
  valorTotal: number;
  valorPosUso: number;
  vidaUtil: number;
  depreciacaoMensal: number;
  /** O Departamento (12/11/2026): só nos de Despesas; sem ele, é dos cinco do patrimônio. */
  departamento: DepartamentoDoInvestimento | null;
  /** O Centro de Custo (07/12/2026): o nome de um grupo de centros do cenário; sem ele, nulo. */
  centroCusto: string | null;
  /** Quem o incluiu (19/11/2026; nulo nos de antes sem o registro) e se o usuário o altera e exclui (com recorte, só os seus). */
  incluidoPor: string | null;
  podeAlterar: boolean;
};
/** O Departamento de um investimento de Despesas (12/11/2026). */
export type DepartamentoDoInvestimento = "LOGISTICA" | "TECNICO" | "COMERCIAL" | "ADMINISTRATIVO" | "EXTRA_OPERACIONAL";
export const NOME_DO_DEPARTAMENTO_DO_INVESTIMENTO: Record<DepartamentoDoInvestimento, string> = {
  LOGISTICA: "Logística",
  TECNICO: "Técnico",
  COMERCIAL: "Comercial",
  ADMINISTRATIVO: "Administrativo",
  EXTRA_OPERACIONAL: "Extra-Operacional",
};
export type DadosDoInvestimento = Pick<InvestimentoDoCenario, "nomeReferencia" | "unidade" | "descricao" | "condicaoPagamento" | "inicio" | "valorTotal" | "valorPosUso" | "vidaUtil" | "departamento" | "centroCusto">;
export type InvestimentosDoCenario = {
  ano: number;
  meses: Array<{ mes: number; rotulo: string }>;
  editavel: boolean;
  /** As contas da Depreciação (as do recorte) e as da lista dos investimentos (19/11/2026: todas, para quem edita a aba). */
  contas: Array<{ unidade: 1 | 2 | 3 | 4; nomeUnidade: string; conta: string; rotulo: string }>;
  contasDosInvestimentos: Array<{ unidade: 1 | 2 | 3 | 4; nomeUnidade: string; conta: string; rotulo: string }>;
  /** As opções do Departamento (12/11/2026): os cinco do patrimônio (sem ele, é dos cinco). */
  departamentos: DepartamentoDoInvestimento[];
  /** As opções do Centro de Custo (07/12/2026): os grupos de centros do cenário, com o grupo da DRE de cada um (CPP, CSM, DA…). */
  centros: Array<{ grupo: string; grupoDRE: string }>;
  /** Altera e exclui todos (19/11/2026): o Administrador, quem criou o cenário e quem não tem recorte. */
  alteraTodos: boolean;
  depreciacao: LinhaDaPremissa[];
  investimentos: InvestimentoDoCenario[];
};
/** A aba Unidades das Configurações dos analíticos (20/11/2026, Cadastros por cenário): a cópia das unidades. */
export type UnidadesDoCenario = {
  editavel: boolean;
  /** `doCenario`: incluída só no cenário (02/12/2026, a Nova Unidade), sem código e sem o nome nos Cadastros Gerais. */
  unidades: Array<{ id: string; codigo: number | null; nome: string; nomeNosCadastros: string | null; ordem: number; ativo: boolean; doCenario: boolean }>;
};
/** Um centro da cópia dos Centros de Custo do cenário (20/11/2026). `grupo` nulo: de estoque ou de investimento, fora do cenário. */
export type CentroDoCadastroDoCenario = {
  id: string;
  codigoRM: string | null;
  coligada: number | null;
  nomeRM: string;
  nomeControladoria: string | null;
  grupo: string | null;
  departamento: string | null;
  atribuicao: "DIRETA" | "INDIRETA" | null;
  /** O destino na DRE, derivado da Regra de Rateio do centro. */
  balde: string | null;
  /** A Regra de Rateio do centro (03/12/2026): uma das regras do cenário (aba Regras de Rateio) e o Rótulo dela. */
  regraId: string | null;
  regra: string | null;
  unidadeNegocioId: string | null;
  unidade: string | null;
  ativo: boolean;
  doCenario: boolean;
  linhasDoQuadro: number;
};
export type CentrosDoCadastroDoCenario = {
  editavel: boolean;
  centros: CentroDoCadastroDoCenario[];
  /** `regras` (03/12/2026): as Regras de Rateio do cenário para o centro, com o destino na DRE de cada uma. */
  opcoes: { departamentos: string[]; regras: Array<{ valor: string; rotulo: string; balde: string; ativo: boolean }>; unidades: Array<{ id: string; nome: string }> };
};
/** O que o modal do centro grava: a Regra de Rateio (`regraId`) no lugar do balde, que o servidor deriva dela. */
export type DadosDoCentroDoCenario = Pick<CentroDoCadastroDoCenario, "codigoRM" | "coligada" | "nomeRM" | "nomeControladoria" | "departamento" | "atribuicao" | "regraId" | "unidadeNegocioId" | "ativo">;
/** A cópia dos Departamentos do cenário (20/11/2026, Cadastros por cenário, etapa 2). */
export type DepartamentoDoCenario = {
  id: string;
  unidadeNegocioId: string;
  unidade: string;
  nome: string;
  gruposDRE: string[];
  grupos: string[];
  ordem: number;
  ativo: boolean;
  doCenario: boolean;
  redistribuicoes: number;
};
export type DepartamentosDoCenario = {
  editavel: boolean;
  departamentos: DepartamentoDoCenario[];
  opcoes: { unidades: Array<{ id: string; nome: string }>; grupos: Array<{ sigla: string; nome: string; unidades: string[] }> };
};
export type DadosDoDepartamentoDoCenario = { unidadeNegocioId: string; nome: string; gruposDRE: string[]; ordem: number | null; ativo: boolean };
/** A cópia das Redistribuições de Gastos do cenário (20/11/2026, etapa 2): os campos do cadastro, com os centros da cópia. */
/**
 * Uma verificação das Premissas (20/11/2026, pedido do Adão): a inconsistência, a aba (e o grupo de centros, para abri-la), a linha
 * ou o centro de custo, os meses, o responsável (quem alterou os valores por último) e a situação.
 */
export type VerificacaoDoCenario = {
  chave: string;
  tipo: string;
  titulo: string;
  aba: string;
  abaRotulo: string;
  grupo: string | null;
  alvo: string;
  descricao: string;
  meses: number[];
  /** Os meses em texto ("Jan a Abr, Jun e Dez"). */
  mesesTexto: string;
  /** Quem alterou os valores por último (pelo Histórico; sem alteração, quem criou o cenário). */
  responsavel: { nome: string; em: string | null } | null;
  /**
   * O responsável imediato (21/11/2026): o Analista do recorte da verificação; sem ele, o Coordenador, o Estratégico ou o Gestor
   * (mais de um só no mesmo nível); sem nenhum, quem alterou por último. Ele (ou o Administrador) dá o De Acordo.
   */
  responsaveis: string[];
  acordo: { nome: string; em: string } | null;
  /** O De Acordo de antes de os valores mudarem (a verificação voltou a ficar pendente). */
  acordoAnterior: { nome: string; em: string } | null;
  podeAcordar: boolean;
};
export type VerificacoesDoCenario = { editavel: boolean; pendentes: number; pendentesNoCenario: number; verificacoes: VerificacaoDoCenario[] };

export type RedistribuicaoDoCenario = Omit<Redistribuicao, "competencias"> & { doCenario: boolean };
export type RedistribuicoesDoCenario = { editavel: boolean; redistribuicoes: RedistribuicaoDoCenario[]; opcoes: OpcoesDaRedistribuicao };
/**
 * O que o Trazer Novos dos Cadastros Gerais trouxe. `conflitos` (03/12/2026; desde 14/12/2026, sem a vigência): as regras das chaves
 * que vieram inativas, porque o cenário já tem a regra ativa da chave.
 */
export type TrazidosDosCadastros = { unidades: string[]; departamentos: string[]; centros: string[]; redistribuicoes: string[]; regras: string[]; conflitos: string[] };
export type TipoDaRegraDeRateio = "PARAMETRICO" | "RESULTADOS" | "FIXO" | "UNIDADE";
/**
 * Uma regra da cópia das Regras de Rateio do cenário (03/12/2026, Etapa 3 da reformulação dos rateios: o modelo das Regras de
 * Rateio dos Cadastros Gerais): o Rótulo, o Tipo, a chave (nas regras das chaves de sempre), o resumo da tabela do tipo, quantos centros
 * do cenário a usam; `doCenario`, sem origem nos Cadastros Gerais; `semEfeitoNaDRE`, por que a DRE ainda
 * não a divide entre as unidades (nula se divide).
 */
export type RegraDoCenario = {
  id: string;
  nome: string;
  tipo: TipoDaRegraDeRateio;
  chave: string | null;
  resumo: string;
  centros: number;
  ativo: boolean;
  doCenario: boolean;
  semEfeitoNaDRE: string | null;
};
/** A aba Regras de Rateio do cenário: as regras, os avisos do exercício e as opções dos campos do modal (as mesmas da definição dos Cadastros Gerais). */
export type RegrasDoCenario = {
  editavel: boolean;
  avisos: string[];
  campos: Array<{ nome: string; opcoes: Opcao[] }>;
  regras: RegraDoCenario[];
};
export type ExtraDoCenario = { ano: number; meses: Array<{ mes: number; rotulo: string }>; editavel: boolean; tabelas: Array<{ unidade: 5 | 6 | 7; nome: string; linhas: LinhaDaPremissa[] }> };
export type PremissasDaUnidade = {
  ano: number;
  unidade: 1 | 2 | 3;
  nome: string;
  meses: Array<{ mes: number; rotulo: string }>;
  editavel: boolean;
  /** As linhas de produto ou de obra da unidade, na ordem das tabelas (11/12/2026): o nome e o grupo das premissas dela. */
  linhas: Array<{ codigo: string; nome: string; grupo: string }>;
  /** O calendário de cada mês do exercício (28/12/2026, a Jornada no calendário): os dias úteis e os feriados nacionais. */
  calendario: Array<{ uteis: number[]; feriados: number[] }>;
  tabelas: TabelaDePremissas[];
};
/**
 * O caminho, o nome e as permissões de cada tipo (14/10/2026: por tela e por aba). `area` é o prefixo das áreas das
 * telas (cenarios_resultados, cenarios_analiticos_premissas.matriz…); `ler` é a leitura do grupo (alguma tela), e
 * `editar`, a criação de cenários (a edição da Lista de Cenários).
 */
export const DO_TIPO: Record<TipoCenario, { base: string; nomeDoTipo: string; area: string; ler: string; lerLista: string; editar: string }> = {
  SINTETICO: { base: "/cenarios-e-projecoes/sinteticos", nomeDoTipo: "cenários sintéticos", area: "cenarios", ler: "cenarios:ler", lerLista: "cenarios_lista:ler", editar: "cenarios_lista:editar" },
  ANALITICO: {
    base: "/cenarios-e-projecoes/analiticos",
    nomeDoTipo: "cenários analíticos",
    area: "cenarios_analiticos",
    ler: "cenarios_analiticos:ler",
    lerLista: "cenarios_analiticos_lista:ler",
    editar: "cenarios_analiticos_lista:editar",
  },
};
/**
 * O processo Cenários e Projeções (28/12/2026, pedido do Adão: "Agrupe Cenários Sintéticos e Analíticos num processo só"): a lista dos
 * dois tipos juntos, em /cenarios, com a etiqueta do tipo. As telas de cada cenário continuam nas rotas do tipo (DO_TIPO.base), com as
 * permissões dele; a lista abre com a de qualquer um dos tipos ("a|b", PermissionContext).
 */
export const PROCESSO_DOS_CENARIOS = { nome: "Cenários e Projeções", lista: "/cenarios-e-projecoes", lerLista: `${DO_TIPO.SINTETICO.lerLista}|${DO_TIPO.ANALITICO.lerLista}` } as const;
/** O tipo na etiqueta e nas listas de escolha (28/12/2026). */
export const ROTULO_DO_TIPO: Record<TipoCenario, string> = { SINTETICO: "Sintético", ANALITICO: "Analítico" };
/** O rótulo do cenário numa lista de escolha sem etiquetas (um select): o tipo antes, como uma etiqueta ("Sintético · 2026 - Orçamento - VER01"). */
export const rotuloDoCenarioComTipo = (c: Pick<Cenario, "ano" | "nome" | "versao" | "marcacao" | "tipo">) => `${ROTULO_DO_TIPO[c.tipo]} · ${rotuloDoCenario(c)}`;
/** A ordem das listas com os dois tipos (a do servidor em cada tipo): o exercício mais novo primeiro e, nele, o criado mais recente. */
export const naOrdemDosCenarios = <C extends Pick<Cenario, "ano" | "criadoEm">>(cs: C[]) => [...cs].sort((a, b) => b.ano - a.ano || b.criadoEm.localeCompare(a.criadoEm));
/** O tipo pela rota da tela. */
export const tipoDaRota = (pathname: string): TipoCenario => (pathname.startsWith("/cenarios-e-projecoes/analiticos") ? "ANALITICO" : "SINTETICO");
export const ROTULO_VISUALIZACAO: Record<Visualizacao, string> = { PARTICULAR: "Particular", PUBLICA: "Pública" };

/** Uma parte da referência dos sintéticos (15/10/2026): a origem e os meses do cenário (`mesDe`–`mesAte`) que ela preenche. */
/** Desde 18/12/2026, também a de outro cenário com o tipo de importação (Mês a Mês ou a média dos meses `de`–`ate`, replicada). */
export type ParteDaReferencia =
  | { tipo: "REALIZADO"; ano: number; modo: "MES_A_MES" | "MEDIA"; de?: number; ate?: number; mesDe: number; mesAte: number }
  | { tipo: "CENARIO"; origemId: string; modo?: "MES_A_MES" | "MEDIA"; de?: number; ate?: number; mesDe: number; mesAte: number };
/** Uma referência guardada dos sintéticos (18/12/2026, a tabela das referências): a parte, o nome dela e quando foi carregada. */
export type ParteGravada = ParteDaReferencia & { nome: string; carregadaEm: string; carregadaPor: string };
/**
 * A referência guardada no cenário (18/12/2026): nos sintéticos, a lista das referências (COMPOSTA); nos analíticos, a carregada, com as
 * opções da carga (as carregadas antes de 18/12/2026 não têm as opções).
 */
export type DetalheDaReferencia =
  | { tipo: "COMPOSTA"; partes: ParteGravada[] }
  | { tipo: "REALIZADO"; ano: number; meses: number[]; modo?: "MES_A_MES" | "MEDIA"; de?: number; ate?: number; manterMeses?: boolean; importarQuadro?: boolean }
  | { tipo: "CENARIO"; cenarioId: string; manterMeses?: boolean };

/** O Acesso às Informações de um cenário analítico (12/11/2026). */
export type AcessoInformacoes = "GERAL" | "POR_RECORTE";
/** A composição de um valor da aba Linhas dos Resultados (07/12/2026): as partes que formaram o valor de um item (ou de um total) num mês. */
/**
 * A Composição do Valor de um valor dos Resultados dos analíticos (07/12/2026 na aba Linhas; 13/12/2026, pedido do Adão, nas demais abas):
 * `tipo` diz de onde (a aba Linhas, uma unidade, o Consolidado — também as linhas dele na aba Departamentos —, a linha de um grupo de centros
 * na aba Departamentos ou uma conta de um grupo na aba Centros de Custo); `unidade`, a unidade das partes (o percentual do rateio no texto
 * das seções), nula quando há várias; `porUnidade`, a coluna Unidade; `rotuloDaOrigem`, o rótulo da coluna da origem (na aba Centros de
 * Custo, o Destino).
 */
export type ComposicaoDoValor = {
  tipo: "LINHA" | "UNIDADE" | "CONSOLIDADO" | "DEPARTAMENTO" | "CENTRO";
  nome: string;
  unidade: number | null;
  porUnidade: boolean;
  rotuloDaOrigem: string;
  competencia: string;
  codigo: string;
  descricao: string;
  /**
   * As partes, com a alocação (13/12/2026): "DIRETA" (as premissas e as partes que chegam direto à unidade), a chave do rateio pelo qual a
   * parte chegou à unidade (PRODUCAO, PROJETO, METALURGIA, ARMADURA, ACOMPANHAMENTO) ou "AJUSTE" (o acerto com a DRE gravada; nos grupos,
   * os reajustes). `unidade`: o nome dela, com `porUnidade`.
   */
  linhas: Array<{ item: string; codigoDoItem: string; unidade: string | null; passo: string; rotuloDoPasso: string; origem: string; regra: string | null; valor: number; alocacao: string }>;
  total: number;
  valor: number;
};
export type ComposicaoDaLinha = ComposicaoDoValor & { linha: { id: string; codigo: string; nome: string; unidade: number; nomeUnidade: string; ativo: boolean } };
/** O pedido da Composição do Valor nas demais abas: a visão (0 a 7, departamentos ou centros), o mês, a linha da tabela e o grupo de centros. */
export type PedidoDaComposicao = { visao: number | "departamentos" | "centros"; mes: number; codigo: string; grupo?: string };
/**
 * As Regras de Rateio do cenário num mês (13/12/2026, o botão Regras de Rateio da Composição do Valor): em cada chave, se a divisão é pelo
 * volume das Premissas ou por percentuais fixos, a vigência, os grupos de centros com o rateio e os destinos com a base e o percentual
 * (fração) do mês; e os baldes diretos, com os grupos deles.
 */
export type RegrasDeRateioDoCenario = {
  ano: number;
  mes: number;
  rotuloMes: string;
  chaves: Array<{
    chave: string;
    nome: string;
    fixo: boolean;
    /** A regra ativa da chave no cenário (o Rótulo; 14/12/2026, no lugar das vigências). */
    regras: string[];
    grupos: string[];
    destinos: Array<{ destino: string; rotulo: string; base: string; quantidade: number; percentual: number }>;
  }>;
  diretos: Array<{ balde: string; grupos: string[] }>;
};
export type RecorteDoCenario = { departamentos: string[]; porCentro: boolean; abas: string[] };
/** Os nomes dos departamentos das premissas (as chaves do Exportar Premissas). */
export const NOME_DO_DEPARTAMENTO: Record<string, string> = {
  PRODUCAO: "Produção",
  SERVICOS: "Serviços",
  LOGISTICA: "Logística",
  TECNICO: "Técnico",
  COMERCIAL: "Comercial",
  ADMINISTRATIVO: "Administrativo",
  EXTRA: "Extra-Operacional",
};
/** O que muda na troca do exercício dos Cadastros Gerais de um cenário (14/12/2026). */
export type PreviaDaTrocaDeExercicio = {
  de: number;
  para: number;
  contasQueSaem: string[];
  valoresQueSaem: number;
  unidadesSemPar: string[];
  centrosSoNoCenario: number;
  departamentosSoNoCenario: number;
  regrasSoNoCenario: number;
  redistribuicoesSoNoCenario: number;
  linhasQueSaemDasRegras: number;
};

export type Cenario = {
  id: string;
  nome: string;
  ano: number;
  /** O exercício dos Cadastros Gerais do cenário (14/12/2026, o Exercício Escolhido): de onde vêm a Estrutura da DRE e as cópias. */
  exercicio: number;
  tipo: TipoCenario;
  descricao: string | null;
  marcacao: MarcacaoCenario | null;
  nomeArquivo: string | null;
  importadoEm: string | null;
  criadoPor: string | null;
  criadoPorId: string | null;
  visualizacao: Visualizacao;
  /** O cenário com que este se compara (o comparativo, 12/10/2026); com ele, a tela Justificativas aparece. */
  comparadoComId: string | null;
  /**
   * O versionamento (13/10/2026): a versão (0 = VER00), a família (o id da VER00; nulo nela), a versão de origem da
   * revisão e quando e por quem a versão foi congelada (versaoSalva*: o nome antigo, de quando o botão era Salvar Versão).
   */
  versao: number;
  familiaId: string | null;
  revisaoDeId: string | null;
  versaoSalvaEm: string | null;
  versaoSalvaPor: string | null;
  /** A versão mais alta da família (13/10/2026: o filtro Apenas Vigentes). */
  vigente: boolean;
  /** Com mais de uma versão na família, o nome não muda (é o mesmo em todas). */
  nomeTravado: boolean;
  /** Quem criou o cenário e os Administradores mudam a visualização. */
  podeMudarVisualizacao: boolean;
  /**
   * A Edição das Configurações (12/11/2026): Particular, só quem criou e o Administrador alteram a tela Configurações; Pública,
   * todos com a permissão do perfil. `podeEditarConfiguracoes`: se o usuário as altera por ela.
   */
  edicaoConfiguracoes: Visualizacao;
  podeEditarConfiguracoes: boolean;
  /**
   * O Acesso às Informações dos analíticos (12/11/2026): Geral ou Por Recorte. `recorte`: o do usuário neste cenário (nulo: vê
   * tudo) — os departamentos (as chaves do Exportar Premissas), se é por centro de custo (o Coordenador) e as abas das Premissas.
   */
  acessoInformacoes: AcessoInformacoes;
  recorte: RecorteDoCenario | null;
  /** As movimentações fora dos padrões da última carga do realizado e as realocações delas (analíticos, 14/10/2026). */
  realocacoes: Realocacoes | null;
  /** A referência guardada (18/12/2026: a tabela das referências, em Configurações / Cenário). */
  referenciaDetalhe: DetalheDaReferencia | null;
  /** Nos analíticos (14/10/2026): os avisos dos rateios no exercício e se as regras mudaram depois do último cálculo. */
  rateios?: { avisos: string[]; desatualizados: boolean } | null;
  /**
   * A caixa Aplicar ao Recalcular (analíticos; 27/11/2026, em Configurações / Comparativo e Reajustes): marcada, todo Recalcular
   * aplica os Reajustes das Premissas na DRE; desmarcada, a DRE fica com as premissas. As premissas continuam editáveis.
   */
  reajustesAplicados: boolean;
  /**
   * As alterações ainda não recalculadas na DRE (analíticos, 21/11/2026): as gravações das Configurações, das Premissas e dos
   * Reajustes (os Índices de Reajuste com a caixa marcada, e a caixa mudada). O Recalcular dos Resultados as zera.
   */
  recalculo?: { configuracoes: number; premissas: number; reajustes: number; total: number } | null;
  criadoEm: string;
  /** As visões da DRE com valor (0 Consolidado, 1 a 5 as unidades). */
  visoes: number[];
  /** Os indicadores com meta. */
  indicadores: number;
  /** O total do exercício no Consolidado (a coluna Resultados da lista, 13/10/2026): o valor e o % como na tela Resultados; null sem DRE. */
  resultados: Record<"rol" | "cpv" | "ebitda" | "rl", { valor: number; pct: number | null }> | null;
};

/** O que a tela fez numa gravação de valores (o histórico de reajustes). */
/** `modo` REFERENCIA (13/11/2026): o Replicar Referências dos marcados. */
export type OrigemDaGravacao = { tipo: "MARCADOS" | "VALOR"; modo: "PERCENTUAL" | "ABSOLUTO" | "DIGITADO" | "REFERENCIA"; reajuste: number | null; replicado: boolean };
/** Uma linha do histórico de reajustes. */
export type ReajusteDoCenario = {
  id: string;
  criadoEm: string;
  usuarioNome: string;
  /** RECALCULO (14/10/2026), MEDIAS e IMPORTACAO (15/10/2026: Replicar Médias / Apagar Valores e Importar Valores). */
  tipo: "MARCADOS" | "VALOR" | "REFERENCIA" | "RECALCULO" | "MEDIAS" | "IMPORTACAO";
  modo: "PERCENTUAL" | "ABSOLUTO" | "DIGITADO" | "REFERENCIA" | null;
  reajuste: number | null;
  visao: number | null;
  replicado: boolean;
  /** As contas alteradas, com o departamento e a atribuição da linha delas na Estrutura da DRE. */
  contas: Array<{ codigo: string; descricao: string; departamento: string | null; atribuicao: string | null }>;
  meses: number[];
  valores: number;
  somaAntes: number | null;
  somaDepois: number | null;
  descricao: string | null;
};

/** O comparativo: o cenário comparado, os que se podem escolher e a variação máxima (%) de cada total da DRE (nula: não verifica). */
/** Um usuário do Compartilhar do cenário particular (21/11/2026): `soLe`, o perfil só lê os cenários; `ve`, ativo e com o acesso aos cenários. */
export type UsuarioDoCompartilhamento = { id: string; nome: string; email: string; perfil: string | null; soLe: boolean };
/** O Compartilhar do cenário particular (21/11/2026): os convidados e, para quem compartilha, os que se podem convidar. */
export type CompartilhamentoDoCenario = {
  podeCompartilhar: boolean;
  particular: boolean;
  criadoPor: string | null;
  usuarios: Array<UsuarioDoCompartilhamento & { convidadoPor: string; convidadoEm: string; ve: boolean }>;
  candidatos: UsuarioDoCompartilhamento[];
};
export type Comparativo = {
  comparadoCom: { id: string; nome: string; ano: number } | null;
  /** Os cenários que se podem escolher; `vigente`: a versão mais recente da família (13/10/2026). */
  /** Os cenários dos dois tipos (13/10/2026): o tipo vai numa etiqueta. */
  opcoes: Array<{ id: string; nome: string; ano: number; tipo: TipoCenario; marcacao: MarcacaoCenario | null; versao: number; vigente: boolean }>;
  /**
   * As linhas da DRE vigente (14/10/2026; antes, só os totais): totais, atribuições e contas. `verificada`: a linha sem
   * nada embaixo (a conta, ou o total e a atribuição sem contas), a que tem a variação máxima.
   */
  /** Vazio nos analíticos (21/11/2026): a variação de cada conta vem das combinações dos Índices de Comparação. */
  linhas: Array<{ codigo: string; descricao: string; tipo: string; verificada: boolean; limite: number | null }>;
};
/** A venda das combinações dos Índices de Reajuste (21/11/2026): nos Custos de Produção da Matriz e da Filial. */
export type VendaDoIndice = "GLOBAL" | "MERCANTIL";
/**
 * Uma combinação de um Índice de Comparação ou de Reajuste (21/11/2026, pedido do Adão): Unidade, Departamento, Atribuição,
 * Conta e (nos reajustes) Venda — cada um nulo ("Todas") ou uma escolha.
 */
export type CombinacaoDoIndice = { unidade: number | null; departamento: string | null; atribuicao: string | null; conta: string | null; venda: VendaDoIndice | null };
/** Uma conta numa unidade (e, nos Custos de Produção da Matriz e da Filial, nos reajustes, numa venda): o que as combinações alcançam. */
export type CelulaDoIndice = { chave: string; unidade: number; codigo: string; grupo: string; atribuicao: string; conta: string; venda: VendaDoIndice | null; descricao: string };
/** O que as combinações de um tipo de índice escolhem: as unidades, os departamentos (da cópia do cenário), as atribuições, as contas e as células. */
export type UniversoDosIndices = {
  tipo: "COMPARACAO" | "REAJUSTE";
  unidades: Array<{ codigo: number; nome: string }>;
  /** `porGrupo` (21/11/2026): o departamento Receita Operacional, cujas atribuições são os grupos da DRE (ROB, IRB e ROL). */
  departamentos: Array<{ id: string; unidade: number; nome: string; grupos: string[]; ativo: boolean; porGrupo?: boolean }>;
  atribuicoes: Array<{ chave: string; nome: string }>;
  contas: Array<{ chave: string; nome: string; atribuicao: string }>;
  celulas: CelulaDoIndice[];
};
/** Um Índice de Comparação do cenário analítico (19/10/2026, de Referência; 21/11/2026, com as combinações). */
export type IndiceDeComparacao = { chave: string; descricao: string; observacao: string | null; variacao: number; combinacoes: CombinacaoDoIndice[] };
/** Os Índices de Comparação (com quantas contas cada um alcança) e o universo das combinações. */
export type IndicesDeComparacao = { indices: Array<IndiceDeComparacao & { contas: number }>; universo: UniversoDosIndices };
/** Um reajuste de um Índice de Reajuste (11/11/2026): o percentual (5 = 5%) e o mês em que começa (1 a 12). */
export type ReajusteDoIndice = { valor: number; mes: number };
/** Um Índice de Reajuste dos analíticos (11/11/2026): até quatro reajustes; desde 21/11/2026, com as combinações. */
export type IndiceDosReajustes = { chave: string; descricao: string; observacao: string | null; reajustes: ReajusteDoIndice[]; combinacoes: CombinacaoDoIndice[] };
/** Os Índices de Reajuste (com quantas contas cada um alcança), o universo das combinações e se estão aplicados na DRE. */
export type ReajustesDasPremissas = {
  ano: number;
  meses: Array<{ mes: number; rotulo: string }>;
  editavel: boolean;
  aplicados: boolean;
  /** As contas que os reajustes mudam: sem nenhuma, não há o que aplicar. */
  contasComReajuste: number;
  indices: Array<IndiceDosReajustes & { contas: number }>;
  universo: UniversoDosIndices;
};
/** Uma linha acima da variação máxima: os meses (o valor, o comparado e a variação em %; nula sem base) e a justificativa. */
export type ItemJustificativa = {
  codigo: string;
  descricao: string;
  total: string;
  /** O total sem contas embaixo, verificado ele mesmo. */
  ehTotal: boolean;
  limite: number;
  meses: Array<{ mes: number; valor: number; comparado: number; variacao: number | null }>;
  justificativa: { texto: string; usuarioNome: string; atualizadoEm: string } | null;
};
export type Justificativas = { comparadoCom: { id: string; nome: string; ano: number } | null; visoes: Array<{ visao: number; nome: string; itens: ItemJustificativa[] }> };

/** Quantos valores entram, mudam e saem do cenário. */
export type Mudancas = { novas: number; alteradas: number; removidas: number; semMudanca: boolean };
/** A prévia da importação: o que o arquivo traz, aba por aba, e o que muda no cenário. */
export type PreviaCenario = {
  hash: string;
  nomeArquivo: string;
  ano: number;
  cenario: { id: string; nome: string; ano: number } | null;
  /** O que impede a importação (o exercício do arquivo diferente do do cenário). */
  bloqueio: string | null;
  visoes: Array<{ visao: number; nome: string; aba: string; meses: number; linhas: number; semPar: string[]; valores: number; acao: "NOVA" | "SUBSTITUI"; mudancas: Mudancas }>;
  faltam: Array<{ nome: string; temValores: boolean }>;
  metas: { aba: string; indicadores: number; meses: number; ignorados: string[]; acao: "NOVA" | "SUBSTITUI"; mudancas: Mudancas; digitados: number } | null;
  metasAtuais: number;
  ignoradas: string[];
};

/** RESULTADO: sai da DRE do cenário; MANUAL: lançamento manual; CALCULADO: DRE e lançamentos (eficiências); IMPORTADO: da aba das metas. */
export type ClasseIndicador = "RESULTADO" | "MANUAL" | "CALCULADO" | "IMPORTADO";
export type IndicadorDoCenario = Indicador & { classe: ClasseIndicador; digitados: boolean[]; /** A Liberação de Projetos digitada recalcula a DRE do analítico (25/11/2026). */ recalculaDRE?: boolean };
/** `comparado`: o cenário comparado (13/10/2026), cujo acumulado vem em `totalOrcado` de cada indicador. */
export type IndicadoresDoCenario = { ano: number; ate: number; meses: MesRelatorio[]; indicadores: IndicadorDoCenario[]; comparado?: { nome: string; ano: number } | null };

/** A análise de uma planilha do Importar Valores (15/10/2026): o padrão, as abas e as mudanças (os meses e as justificativas). */
/** Um investimento lido da aba Investimentos da planilha (15/10/2026). */
export type InvestimentoDaPlanilha = DadosDoInvestimento & { numero: number };
export type AnaliseDePremissas = {
  arquivo: string;
  valido: boolean;
  erros: string[];
  avisos: string[];
  abas: string[];
  /** Os trechos do arquivo (a unidade, cada centro, a depreciação base de uma unidade…), para conferir os repetidos (15/10/2026). */
  blocos: string[];
  linhas: number;
  /**
   * `item` (20/11/2026): o que o usuário desmarca na tabela para não importar — nas abas Matriz, Filial e Serviços, a aba e a
   * linha de produto ou de obra; nos Centros de Custo, o grupo; nas demais, o trecho.
   */
  alteracoes: Array<{ chave: string; mes: number; valor: number | null; bloco: string; item: string }>;
  justificativas: Array<{ chave: string; texto: string | null; bloco: string; item: string }>;
  /**
   * Os investimentos novos e os alterados e, com a aba Investimentos (19/11/2026: ela substitui os de quem importa), os Nomes de
   * Referência dela (`nomes`; null sem a aba) e os do usuário que saem (`excluidos`).
   */
  investimentos: {
    novos: InvestimentoDaPlanilha[];
    alterados: Array<InvestimentoDaPlanilha & { id: string }>;
    excluidos: Array<{ id: string; nomeReferencia: string; descricao: string }>;
    nomes: string[] | null;
  };
  /**
   * As linhas da aba Quadro de Lotação (09/11/2026): as novas e as alteradas, já com os cadastros, e (11/11/2026: a aba substitui
   * as linhas do cenário nos departamentos do arquivo) as que saem; `centro` (20/11/2026), o grupo do centro da linha (o item da
   * coluna Centros de Custo), e `bloco`, o trecho dela (o Quadro de Lotação do departamento do centro).
   */
  quadro: { novas: LinhaDoQuadroDaPlanilha[]; alteradas: Array<LinhaDoQuadroDaPlanilha & { id: string }>; excluidas: Array<{ id: string; descricao: string; centro: string; bloco: string }> };
  /**
   * O Importar Resultados (30/11/2026, regras do TI): a simulação da Ferramenta de Planejamento e a versão dela que a
   * pré-visualização leu; vai com a gravação, que a confere de novo na Ferramenta (e cada valor) antes de gravar.
   */
  origem?: OrigemDoResultadoVendido;
};
export type OrigemDoResultadoVendido = { simulacaoId: string; simulacaoNome: string; ano: number; calculadoEm: string | null; atualizadoEm: string };
export type LinhaDoQuadroDaPlanilha = Required<DadosDaLinhaDoQuadro> & { descricao: string; centro: string; bloco: string };
/** Os departamentos do Exportar Premissas (15/10/2026). */
export const DEPARTAMENTOS_DAS_PREMISSAS = [
  { chave: "PRODUCAO", nome: "Produção", detalhe: "Matriz, Filial, os centros de custo de produção e a depreciação da Matriz e da Filial" },
  { chave: "SERVICOS", nome: "Serviços", detalhe: "Serviços, os centros de custo de serviços e a depreciação de Serviços" },
  { chave: "LOGISTICA", nome: "Logística", detalhe: "os centros de custo de logística" },
  { chave: "TECNICO", nome: "Técnico", detalhe: "os centros de custo técnicos" },
  { chave: "COMERCIAL", nome: "Comercial", detalhe: "os centros de custo comerciais" },
  { chave: "ADMINISTRATIVO", nome: "Administrativo", detalhe: "os centros de custo administrativos" },
  { chave: "EXTRA", nome: "Extra-Operacional", detalhe: "a aba Extra-Operacional" },
] as const;
export type DepartamentoDasPremissas = (typeof DEPARTAMENTOS_DAS_PREMISSAS)[number]["chave"];

export const cenariosService = {
  /** Replicar Médias / Apagar Valores (15/10/2026), em todas as abas das premissas. */
  replicarMedias: async (id: string, acao: "replicar" | "apagar", contas?: EscolhaDasContas) =>
    // `grupos` (22/11/2026): os grupos de centros que ficaram com a mão de obra das médias.
    (await api.post<{ data: { linhas: number; valores: number; grupos?: number } }>(`/proxy/cenarios/${id}/premissas/medias`, { acao, ...(contas ? { contas } : {}) })).data.data,
  /** As Linhas da DRE do cenário analítico (28/12/2026). */
  linhasDaDRE: async (id: string) => (await api.get<{ data: LinhasDaDREDoCenario }>(`/proxy/cenarios/${id}/linhas-dre`)).data.data,
  /** Grava as contas desmarcadas (bloqueadas) das Linhas da DRE. */
  gravarLinhasDaDRE: async (id: string, bloqueadas: string[]) =>
    (await api.put<{ data: LinhasDaDREDoCenario & { alteradas: number } }>(`/proxy/cenarios/${id}/linhas-dre`, { bloqueadas })).data.data,
  /** Grava a Jornada pelo calendário (28/12/2026): os dias marcados de cada mês de uma unidade e venda. */
  gravarJornada: async (id: string, unidade: 1 | 2 | 3, venda: "GLOBAL" | "MERCANTIL", meses: Array<{ mes: number; dias: number[] }>) =>
    (await api.put<{ data: { alteradas: number; meses: number[]; recalculo: boolean } }>(`/proxy/cenarios/${id}/premissas/jornada`, { unidade, venda, meses })).data.data,
  /** O Importar Valores, passo 1: confere um arquivo (um .zip vira uma análise por planilha). */
  analisarPremissas: async (id: string, arquivo: File) =>
    (
      await api.post<{ data: AnaliseDePremissas[] }>(`/proxy/cenarios/${id}/premissas/importar/analise`, arquivo, {
        params: { arquivo: arquivo.name },
        headers: { "Content-Type": "application/octet-stream" },
      })
    ).data.data,
  /**
   * O Importar Resultados (27/11/2026), passo 1: as premissas do SIG de uma simulação do Resultado Vendido da Ferramenta de
   * Planejamento (pela API dela, com a chave de API do servidor) conferidas como um arquivo do Importar Valores, cada análise com
   * a `origem`; o passo 2 é o dele.
   */
  analisarResultadosVendidos: async (id: string, simulacao: string, ano: number) =>
    (await api.post<{ data: AnaliseDePremissas[] }>(`/proxy/cenarios/${id}/premissas/importar/resultados-vendidos`, { simulacao, ano })).data.data,
  /** O Importar Valores, passo 2: grava as mudanças das planilhas válidas. */
  importarPremissas: async (id: string, arquivos: Array<Pick<AnaliseDePremissas, "arquivo" | "alteracoes" | "justificativas" | "investimentos" | "quadro" | "origem">>) =>
    (
      await api.post<{
        data: { valores: number; justificativas: number; investimentosNovos: number; investimentosAlterados: number; investimentosExcluidos: number; quadroNovas: number; quadroAlteradas: number; quadroExcluidas: number };
      }>(`/proxy/cenarios/${id}/premissas/importar`, {
        arquivos: arquivos.map(({ arquivo, alteracoes, justificativas, investimentos, quadro, origem }) => ({
          arquivo,
          // O Importar Resultados (30/11/2026): a simulação lida, para a conferência do servidor.
          ...(origem ? { origem } : {}),
          alteracoes: alteracoes.map(({ chave, mes, valor }) => ({ chave, mes, valor })),
          justificativas: justificativas.map(({ chave, texto }) => ({ chave, texto })),
          investimentos: {
            novos: investimentos.novos.map(({ numero: _n, ...i }) => i),
            alterados: investimentos.alterados.map(({ numero: _n, ...i }) => i),
            nomes: investimentos.nomes,
          },
          quadro: {
            novas: quadro.novas.map(({ descricao: _d, centro: _c, bloco: _b, ...l }) => l),
            alteradas: quadro.alteradas.map(({ descricao: _d, centro: _c, bloco: _b, ...l }) => l),
            excluidas: quadro.excluidas.map(({ id }) => ({ id })),
          },
        })),
      })
    ).data.data,
  /** O Exportar Premissas (15/10/2026): o arquivo dos departamentos marcados, no tipo escolhido. */
  exportarPremissas: async (id: string, escopo: "todas" | "centros_abas" | "centros_arquivos", departamentos: DepartamentoDasPremissas[]) =>
    api.get<Blob>(`/proxy/cenarios/${id}/premissas/exportar`, { params: { escopo, departamentos: departamentos.join(","), formato: "xlsx" }, responseType: "blob" }),
  centros: async (id: string) => (await api.get<{ data: CentrosDoCenario }>(`/proxy/cenarios/${id}/centros`)).data.data,
  contasDoBalancete: async (id: string, linha: string) =>
    (await api.get<{ data: ContasDoBalancete }>(`/proxy/cenarios/${id}/contas-do-balancete`, { params: { linha } })).data.data,
  centro: async (id: string, grupo: string) => (await api.get<{ data: ContasDoCentro }>(`/proxy/cenarios/${id}/centros/contas`, { params: { grupo } })).data.data,
  gravarCentro: async (id: string, grupo: string, alteracoes: Array<{ linha: string; mes: number; valor: number | null }>, origem?: OrigemDaGravacao) =>
    (await api.put<{ data: { alteradas: number; meses: number[] } }>(`/proxy/cenarios/${id}/centros`, { grupo, alteracoes, origem })).data.data,
  /** A aba Quadro de Lotação dos analíticos (09/11/2026, etapa 4 da Gestão de Colaboradores). */
  quadro: async (id: string) => (await api.get<{ data: QuadroDoCenario }>(`/proxy/cenarios/${id}/quadro`)).data.data,
  /** O botão Benefícios da aba Quadro de Lotação (21/11/2026): os Benefícios Padrão das linhas e dos meses marcados. */
  aplicarBeneficiosNoQuadro: async (id: string, dados: { linhas: string[]; meses: number[]; beneficios: string[] }) =>
    (await api.put<{ data: QuadroDoCenario }>(`/proxy/cenarios/${id}/quadro/beneficios`, dados)).data.data,
  // A aba Benefícios Padrão das Configurações (21/11/2026).
  beneficiosDoCenario: async (id: string) => (await api.get<{ data: BeneficiosDoCenario }>(`/proxy/cenarios/${id}/cadastros/beneficios`)).data.data,
  gravarBeneficioDoCenario: async (id: string, beneficioId: string | null, dados: { nome: string; descricao: string | null; valorMensal: number }) =>
    (beneficioId
      ? await api.put<{ data: BeneficiosDoCenario }>(`/proxy/cenarios/${id}/cadastros/beneficios/${beneficioId}`, dados)
      : await api.post<{ data: BeneficiosDoCenario }>(`/proxy/cenarios/${id}/cadastros/beneficios`, dados)
    ).data.data,
  excluirBeneficioDoCenario: async (id: string, beneficioId: string) => (await api.delete<{ data: BeneficiosDoCenario }>(`/proxy/cenarios/${id}/cadastros/beneficios/${beneficioId}`)).data.data,
  criarLinhaDoQuadro: async (id: string, dados: DadosDaLinhaDoQuadro) => (await api.post<{ data: QuadroDoCenario }>(`/proxy/cenarios/${id}/quadro`, dados)).data.data,
  alterarLinhaDoQuadro: async (id: string, linhaId: string, dados: DadosDaLinhaDoQuadro) => (await api.put<{ data: QuadroDoCenario }>(`/proxy/cenarios/${id}/quadro/${linhaId}`, dados)).data.data,
  excluirLinhaDoQuadro: async (id: string, linhaId: string) => (await api.delete<{ data: QuadroDoCenario }>(`/proxy/cenarios/${id}/quadro/${linhaId}`)).data.data,
  excluirLinhasDoQuadro: async (id: string, ids: string[]) => (await api.post<{ data: QuadroDoCenario }>(`/proxy/cenarios/${id}/quadro/excluir`, { ids })).data.data,
  /** Grava os meses das linhas do Quadro de Lotação; a origem (16/11/2026: o modal Editar Valor) vai para o histórico. */
  gravarMesesDoQuadro: async (id: string, alteracoes: Array<{ linha: string; mes: number; campo: CampoDoMes; valor: number | null }>, origem?: OrigemDaGravacao) =>
    (await api.put<{ data: QuadroDoCenario }>(`/proxy/cenarios/${id}/quadro/meses`, { alteracoes, origem })).data.data,
  investimentos: async (id: string) => (await api.get<{ data: InvestimentosDoCenario }>(`/proxy/cenarios/${id}/investimentos`)).data.data,
  criarInvestimento: async (id: string, dados: DadosDoInvestimento) => (await api.post<{ data: InvestimentosDoCenario }>(`/proxy/cenarios/${id}/investimentos`, dados)).data.data,
  alterarInvestimento: async (id: string, investimentoId: string, dados: DadosDoInvestimento) =>
    (await api.put<{ data: InvestimentosDoCenario }>(`/proxy/cenarios/${id}/investimentos/${investimentoId}`, dados)).data.data,
  /** O Excluir Selecionados dos investimentos (15/10/2026). */
  excluirInvestimentos: async (id: string, ids: string[]) => (await api.post<{ data: InvestimentosDoCenario }>(`/proxy/cenarios/${id}/investimentos/excluir`, { ids })).data.data,
  excluirInvestimento: async (id: string, investimentoId: string) => (await api.delete<{ data: InvestimentosDoCenario }>(`/proxy/cenarios/${id}/investimentos/${investimentoId}`)).data.data,
  extraOperacional: async (id: string) => (await api.get<{ data: ExtraDoCenario }>(`/proxy/cenarios/${id}/extra-operacional`)).data.data,
  gravarMensais: async (id: string, tipo: "BASE" | "EXTRA", alteracoes: Array<{ linha: string; mes: number; valor: number | null }>, origem?: OrigemDaGravacao) =>
    (await api.put<{ data: { alteradas: number; meses: number[] } }>(`/proxy/cenarios/${id}/mensais`, { tipo, alteracoes, origem })).data.data,
  rateios: async (id: string) => (await api.get<{ data: RateiosDoCenario }>(`/proxy/cenarios/${id}/rateios`)).data.data,
  // As Verificações das Premissas (20/11/2026): a lista e o De Acordo (ou a retirada) nas marcadas.
  verificacoes: async (id: string) => (await api.get<{ data: VerificacoesDoCenario }>(`/proxy/cenarios/${id}/verificacoes`)).data.data,
  acordarVerificacoes: async (id: string, chaves: string[], deAcordo: boolean) =>
    (await api.post<{ data: VerificacoesDoCenario }>(`/proxy/cenarios/${id}/verificacoes/acordos`, { chaves, deAcordo })).data.data,
  premissas: async (id: string, unidade: 1 | 2 | 3) => (await api.get<{ data: PremissasDaUnidade }>(`/proxy/cenarios/${id}/premissas`, { params: { unidade } })).data.data,
  gravarPremissas: async (id: string, unidade: 1 | 2 | 3, alteracoes: Array<{ venda: "GLOBAL" | "MERCANTIL"; chave: string; mes: number; valor: number | null }>, origem?: OrigemDaGravacao) =>
    (await api.put<{ data: { alteradas: number; meses: number[] } }>(`/proxy/cenarios/${id}/premissas`, { unidade, alteracoes, origem })).data.data,
  listar: async (tipo: TipoCenario = "SINTETICO") => (await api.get<{ data: Cenario[] }>("/proxy/cenarios", { params: { tipo } })).data.data,
  obter: async (id: string) => (await api.get<{ data: Cenario }>(`/proxy/cenarios/${id}`)).data.data,
  criar: async (dados: { nome: string; ano: number; descricao: string | null; copiarDe: string | null; visualizacao: Visualizacao; tipo: TipoCenario; exercicio: number | null }) => (await api.post<{ data: Cenario }>("/proxy/cenarios", dados)).data.data,
  /** A prévia da troca do exercício dos Cadastros Gerais do cenário (14/12/2026, o Exercício Escolhido). */
  previaDoExercicio: async (id: string, para: number) => (await api.get<{ data: PreviaDaTrocaDeExercicio }>(`/proxy/cenarios/${id}/exercicio/previa`, { params: { para } })).data.data,
  /** Troca o exercício dos Cadastros Gerais do cenário. */
  trocarExercicio: async (id: string, para: number) => (await api.put<{ data: Cenario }>(`/proxy/cenarios/${id}/exercicio`, { para })).data.data,
  atualizar: async (id: string, dados: { nome: string; descricao: string | null; visualizacao: Visualizacao; edicaoConfiguracoes?: Visualizacao; acessoInformacoes?: AcessoInformacoes }) => (await api.patch<{ data: Cenario }>(`/proxy/cenarios/${id}`, dados)).data.data,
  excluir: async (id: string) => {
    await api.delete(`/proxy/cenarios/${id}`);
  },
  marcar: async (id: string, marcacao: MarcacaoCenario | null) =>
    (await api.put<{ data: { desmarcado: string | null } }>(`/proxy/cenarios/${id}/marcacao`, { marcacao })).data.data,
  /** Importação, passo 1: o arquivo vai cru no corpo; devolve a prévia (nada é gravado). */
  analisar: async (arquivo: File, cenarioId: string | null, onProgresso?: (percentual: number) => void) =>
    (
      await api.post<{ data: PreviaCenario }>("/proxy/cenarios/importar/analise", arquivo, {
        params: { nomeArquivo: arquivo.name, ...(cenarioId ? { cenarioId } : {}) },
        headers: { "Content-Type": "application/octet-stream" },
        onUploadProgress: (e) => {
          if (e.total) onProgresso?.(Math.round((e.loaded / e.total) * 100));
        },
      })
    ).data.data,
  /** Importação, passo 2: grava o que a prévia mostrou, no cenário ou num cenário novo (nome e descrição). */
  importar: async (previa: PreviaCenario, destino: { cenarioId: string } | { nome: string; ano: number; descricao: string | null; visualizacao: Visualizacao }) =>
    (
      await api.post<{ data: { cenario: Cenario; previa: PreviaCenario } }>("/proxy/cenarios/importar", {
        hash: previa.hash,
        nomeArquivo: previa.nomeArquivo,
        ...destino,
      })
    ).data.data,
  /** Uma visão da DRE para a edição: todas as linhas e os doze meses; `editaveis` são as contas que se editam. */
  edicao: async (id: string, visao: number) =>
    (await api.get<{ data: Resultados & { editaveis: string[] } }>(`/proxy/cenarios/${id}/edicao`, { params: { visao } })).data.data,
  /** Grava valores mensais de contas de uma unidade (1 a 5); os totais e o Consolidado se recalculam. */
  gravarValores: async (id: string, visao: number, alteracoes: Array<{ linha: string; mes: number; valor: number }>, origem?: OrigemDaGravacao) =>
    (await api.put<{ data: { alteradas: number; meses: number[] } }>(`/proxy/cenarios/${id}/edicao/valores`, { visao, alteracoes, origem })).data.data,
  /** O histórico de reajustes do cenário, do mais recente ao mais antigo. */
  reajustes: async (id: string) => (await api.get<{ data: ReajusteDoCenario[] }>(`/proxy/cenarios/${id}/reajustes`)).data.data,
  /** A referência pelo resultado realizado: a DRE das competências fechadas do exercício substitui a do cenário. */
  /** Mês a mês (os meses fechados) ou a média de um período (de–ate) replicada nos doze meses. */
  /** No analítico (14/10/2026), com os avisos do que não coube nas premissas. */
  /** Com `manterMeses` (11/11/2026), só as Médias de Referência mudam: os doze meses do cenário ficam. */
  /** Com `importarQuadro` (12/11/2026), as linhas da aba Quadro de Lotação pelo QL Realizado mais recente da Gestão de Colaboradores. */
  referenciaRealizado: async (
    id: string,
    ano: number,
    opcoes: { modo: "MES_A_MES" | "MEDIA"; de?: number; ate?: number; manterMeses?: boolean; importarQuadro?: boolean } = { modo: "MES_A_MES" },
  ) =>
    (
      await api.post<{ data: Cenario & { avisos?: string[]; quadroVigente?: { competencia: string; colaboradores: number; linhas: number } } }>(
        `/proxy/cenarios/${id}/referencia/realizado`,
        { ano, ...opcoes },
      )
    ).data.data,
  /** A referência dos sintéticos por cenários e realizados (15/10/2026): uma ou duas partes, sem meses em comum. */
  referenciaComposta: async (id: string, partes: ParteDaReferencia[]) =>
    (await api.post<{ data: Cenario & { avisos?: string[] } }>(`/proxy/cenarios/${id}/referencia/composta`, { partes })).data.data,
  /** Incluir Referência (18/12/2026, a tabela das referências dos sintéticos): a parte nova, carregada só nos meses dela. */
  incluirReferencia: async (id: string, parte: ParteDaReferencia) => (await api.post<{ data: Cenario }>(`/proxy/cenarios/${id}/referencia/partes`, { parte })).data.data,
  /** Recarregar a referência da linha (18/12/2026), só nos meses dela. */
  recarregarReferencia: async (id: string, indice: number) => (await api.post<{ data: Cenario }>(`/proxy/cenarios/${id}/referencia/partes/${indice}/recarregar`)).data.data,
  /** Excluir a referência da linha (18/12/2026): os valores dos meses dela ficam. */
  excluirReferencia: async (id: string, indice: number) => (await api.delete<{ data: Cenario }>(`/proxy/cenarios/${id}/referencia/partes/${indice}`)).data.data,
  /** A referência de um analítico por outro analítico (14/10/2026). */
  referenciaCenario: async (id: string, origemId: string, manterMeses = false) =>
    (await api.post<{ data: Cenario }>(`/proxy/cenarios/${id}/referencia/cenario`, { origemId, manterMeses })).data.data,
  resultados: async (id: string, visao: number) => (await api.get<{ data: Resultados }>(`/proxy/cenarios/${id}/resultados`, { params: { visao } })).data.data,
  /**
   * A aba Departamentos dos Resultados dos analíticos (23/11/2026): o Consolidado com os departamentos abertos pelos grupos de centros;
   * com um comparado sintético (sem centros), `comparadoSemCentros`, e as linhas dos centros ficam sem o comparativo.
   */
  /** A aba Linhas dos Resultados dos analíticos (07/12/2026): as linhas das unidades que o perfil lê. */
  linhasDosResultados: async (id: string) => (await api.get<{ data: LinhasResultados }>(`/proxy/cenarios/${id}/resultados/linhas`)).data.data,
  /** A DRE de uma linha (07/12/2026), da receita à Margem de Contribuição, pelos critérios da aba Linhas de Resultados Empresariais. */
  linhaDosResultados: async (id: string, linhaId: string) =>
    (
      await api.get<{ data: ResultadosDaLinha & { temDRE: boolean; semLinhaNaUnidade: number; comparadoSemLinhas: { nome: string; ano: number } | null } }>(
        `/proxy/cenarios/${id}/resultados/linhas/${linhaId}`,
      )
    ).data.data,
  /** A composição de um valor da aba Linhas (07/12/2026): as partes, com o passo, a origem e a regra de cada uma. */
  composicaoDaLinha: async (id: string, linhaId: string, mes: number, codigo: string) =>
    (await api.get<{ data: ComposicaoDaLinha }>(`/proxy/cenarios/${id}/resultados/linhas/${linhaId}/composicao`, { params: { mes, codigo } })).data.data,
  /** A Composição do Valor nas demais abas dos Resultados (13/12/2026). */
  composicaoDoValor: async (id: string, p: PedidoDaComposicao) =>
    (await api.get<{ data: ComposicaoDoValor }>(`/proxy/cenarios/${id}/resultados/composicao`, { params: p })).data.data,
  /** As Regras de Rateio do cenário num mês (13/12/2026): o botão do modal Composição do Valor. */
  regrasDeRateioDoMes: async (id: string, mes: number) => (await api.get<{ data: RegrasDeRateioDoCenario }>(`/proxy/cenarios/${id}/resultados/rateios`, { params: { mes } })).data.data,
  departamentosDosResultados: async (id: string) =>
    (
      await api.get<{ data: Resultados & { comparadoSemCentros: { nome: string; ano: number } | null; reajustado: boolean } }>(
        `/proxy/cenarios/${id}/resultados/departamentos`,
      )
    ).data.data,
  /** A aba Centros de Custo dos Resultados dos analíticos (19/11/2026): os grupos com valor e a DRE de um grupo. */
  centrosDosResultados: async (id: string) =>
    (await api.get<{ data: { ano: number; grupos: Array<{ grupo: string; departamento: string; total: number }> } }>(`/proxy/cenarios/${id}/resultados/centros`)).data.data,
  resultadosDoCentro: async (id: string, grupo: string) =>
    (
      // O comparado (22/11/2026): com um cenário comparado analítico, `comparado` e o total dele em cada linha; com um sintético
      // (sem centros de custo), `comparadoSemCentros`, e a aba fica sem o comparativo.
      await api.get<{
        data: Resultados & {
          grupo: string;
          departamento: string;
          destino: string;
          centros: Array<{ codigoRM: string | null; nome: string }>;
          comparadoSemCentros: { nome: string; ano: number } | null;
          // Os valores do grupo com os reajustes da DRE (22/11/2026): os totais batem com o Consolidado.
          reajustado?: boolean;
        };
      }>(
        `/proxy/cenarios/${id}/resultados/centro`,
        { params: { grupo } },
      )
    ).data.data,
  /** `aba` "manuais" (12/11/2026): a aba Indicadores Manuais das Premissas, no recorte do usuário. */
  /** `ate` (07/12/2026, os cards do Painel de Bordo): o Período (1 a 12); o acumulado vai de janeiro até ele. */
  indicadores: async (id: string, aba?: "manuais", ate?: number) =>
    (await api.get<{ data: IndicadoresDoCenario }>(`/proxy/cenarios/${id}/indicadores`, { params: { ...(aba ? { aba } : {}), ...(ate ? { ate } : {}) } })).data.data,
  /** Congelar Versão: trava o cenário. */
  /** Recalcula a DRE do analítico com as regras de rateio de hoje (14/10/2026), com os reajustes como estão (aplicados ou não). */
  recalcular: async (id: string) => (await api.post<{ data: Cenario }>(`/proxy/cenarios/${id}/recalcular`)).data.data,
  congelarVersao: async (id: string) => (await api.post<{ data: Cenario }>(`/proxy/cenarios/${id}/versao`)).data.data,
  /** Reabrir Versão: destrava a versão congelada. */
  reabrirVersao: async (id: string) => (await api.post<{ data: Cenario }>(`/proxy/cenarios/${id}/versao/reabrir`)).data.data,
  /** Criar Revisão: a cópia da versão congelada numa versão nova, aberta para edição (devolve o cenário novo). */
  criarRevisao: async (id: string) => (await api.post<{ data: Cenario }>(`/proxy/cenarios/${id}/revisao`)).data.data,
  /** O Compartilhar do cenário particular (21/11/2026). */
  compartilhamento: async (id: string) => (await api.get<{ data: CompartilhamentoDoCenario }>(`/proxy/cenarios/${id}/compartilhamento`)).data.data,
  compartilhar: async (id: string, usuarios: string[]) => (await api.post<{ data: CompartilhamentoDoCenario }>(`/proxy/cenarios/${id}/compartilhamento`, { usuarios })).data.data,
  removerCompartilhamento: async (id: string, usuarioId: string) =>
    (await api.delete<{ data: CompartilhamentoDoCenario }>(`/proxy/cenarios/${id}/compartilhamento/${usuarioId}`)).data.data,
  comparativo: async (id: string) => (await api.get<{ data: Comparativo }>(`/proxy/cenarios/${id}/comparativo`)).data.data,
  /** Sintéticos: `limites` (a variação de cada conta); analíticos (21/11/2026): só o cenário comparado. */
  gravarComparativo: async (id: string, dados: { comparadoComId: string | null; limites?: Record<string, number | null> }) =>
    (await api.put<{ data: Comparativo }>(`/proxy/cenarios/${id}/comparativo`, dados)).data.data,
  /** Os Índices de Comparação do cenário analítico (19/10/2026; 21/11/2026, com as combinações). */
  indices: async (id: string) => (await api.get<{ data: IndicesDeComparacao }>(`/proxy/cenarios/${id}/indices`)).data.data,
  /** Grava a lista inteira dos Índices de Comparação, com as combinações de cada um. */
  gravarIndices: async (id: string, indices: Array<{ chave: string | null; descricao: string; observacao: string | null; variacao: number; combinacoes: CombinacaoDoIndice[] }>) =>
    (await api.put<{ data: IndicesDeComparacao }>(`/proxy/cenarios/${id}/indices`, { indices })).data.data,
  // Cadastros por cenário (20/11/2026, etapa 1): as abas Unidades e Centros de Custo das Configurações dos analíticos.
  unidadesDoCenario: async (id: string) => (await api.get<{ data: UnidadesDoCenario }>(`/proxy/cenarios/${id}/cadastros/unidades`)).data.data,
  /** Sem `unidadeId`, inclui a unidade só no cenário (02/12/2026, a Nova Unidade; sem a ordem, a última posição). */
  gravarUnidadeDoCenario: async (id: string, unidadeId: string | null, dados: { nome: string; ordem: number | null; ativo: boolean }) =>
    (unidadeId
      ? await api.put<{ data: UnidadesDoCenario }>(`/proxy/cenarios/${id}/cadastros/unidades/${unidadeId}`, dados)
      : await api.post<{ data: UnidadesDoCenario }>(`/proxy/cenarios/${id}/cadastros/unidades`, dados)
    ).data.data,
  excluirUnidadeDoCenario: async (id: string, unidadeId: string) =>
    (await api.delete<{ data: UnidadesDoCenario }>(`/proxy/cenarios/${id}/cadastros/unidades/${unidadeId}`)).data.data,
  // As Regras de Rateio do cenário (21/11/2026; 03/12/2026, no modelo das Regras de Rateio dos Cadastros Gerais).
  regrasDoCenario: async (id: string) => (await api.get<{ data: RegrasDoCenario }>(`/proxy/cenarios/${id}/cadastros/regras`)).data.data,
  /** Uma regra do cenário no formato do modal (o `ler` das Regras de Rateio dos Cadastros Gerais). */
  regraDoCenario: async (id: string, regraId: string) => (await api.get<{ data: Registro }>(`/proxy/cenarios/${id}/cadastros/regras/${regraId}`)).data.data,
  /** Inclui (sem `regraId`) ou altera uma regra do cenário: o corpo do modal da regra (o Rótulo, o Tipo, a vigência e a tabela do tipo). */
  gravarRegraDoCenario: async (id: string, regraId: string | null, corpo: Record<string, unknown>) =>
    (regraId
      ? await api.put<{ data: { id: string } }>(`/proxy/cenarios/${id}/cadastros/regras/${regraId}`, corpo)
      : await api.post<{ data: { id: string } }>(`/proxy/cenarios/${id}/cadastros/regras`, corpo)
    ).data.data,
  excluirRegraDoCenario: async (id: string, regraId: string) => (await api.delete<{ data: { id: string } }>(`/proxy/cenarios/${id}/cadastros/regras/${regraId}`)).data.data,
  centrosDoCadastroDoCenario: async (id: string) => (await api.get<{ data: CentrosDoCadastroDoCenario }>(`/proxy/cenarios/${id}/cadastros/centros`)).data.data,
  gravarCentroDoCadastroDoCenario: async (id: string, centroId: string | null, dados: DadosDoCentroDoCenario, confirmar = false) =>
    (centroId
      ? await api.put<{ data: CentrosDoCadastroDoCenario }>(`/proxy/cenarios/${id}/cadastros/centros/${centroId}`, { ...dados, confirmar })
      : await api.post<{ data: CentrosDoCadastroDoCenario }>(`/proxy/cenarios/${id}/cadastros/centros`, { ...dados, confirmar })
    ).data.data,
  excluirCentroDoCadastroDoCenario: async (id: string, centroId: string, confirmar = false) =>
    (await api.delete<{ data: CentrosDoCadastroDoCenario }>(`/proxy/cenarios/${id}/cadastros/centros/${centroId}`, { params: confirmar ? { confirmar: "1" } : undefined })).data.data,
  renomearGrupoDoCenario: async (id: string, de: string, para: string) =>
    (await api.post<{ data: CentrosDoCadastroDoCenario }>(`/proxy/cenarios/${id}/cadastros/centros/renomear-grupo`, { de, para })).data.data,
  trazerNovosDosCadastrosDoCenario: async (id: string) => (await api.post<{ data: TrazidosDosCadastros }>(`/proxy/cenarios/${id}/cadastros/trazer-novos`)).data.data,
  departamentosDoCenario: async (id: string) => (await api.get<{ data: DepartamentosDoCenario }>(`/proxy/cenarios/${id}/cadastros/departamentos`)).data.data,
  gravarDepartamentoDoCenario: async (id: string, departamentoId: string | null, dados: DadosDoDepartamentoDoCenario) =>
    (departamentoId
      ? await api.put<{ data: DepartamentosDoCenario }>(`/proxy/cenarios/${id}/cadastros/departamentos/${departamentoId}`, dados)
      : await api.post<{ data: DepartamentosDoCenario }>(`/proxy/cenarios/${id}/cadastros/departamentos`, dados)
    ).data.data,
  excluirDepartamentoDoCenario: async (id: string, departamentoId: string) =>
    (await api.delete<{ data: DepartamentosDoCenario }>(`/proxy/cenarios/${id}/cadastros/departamentos/${departamentoId}`)).data.data,
  redistribuicoesDoCenario: async (id: string) => (await api.get<{ data: RedistribuicoesDoCenario }>(`/proxy/cenarios/${id}/cadastros/redistribuicoes`)).data.data,
  fornecedoresDaRedistribuicaoDoCenario: async (id: string, departamentosIds: string[], linhasDREIds: string[]) =>
    (
      await api.get<{ data: FornecedorDaCombinacao[] }>(`/proxy/cenarios/${id}/cadastros/redistribuicoes/fornecedores`, {
        params: { linhasDREIds: linhasDREIds.join(","), ...(departamentosIds.length ? { departamentosIds: departamentosIds.join(",") } : {}) },
      })
    ).data.data,
  gravarRedistribuicaoDoCenario: async (id: string, redistribuicaoId: string | null, dados: DadosDaRedistribuicao) =>
    (redistribuicaoId
      ? await api.put<{ data: RedistribuicoesDoCenario }>(`/proxy/cenarios/${id}/cadastros/redistribuicoes/${redistribuicaoId}`, dados)
      : await api.post<{ data: RedistribuicoesDoCenario }>(`/proxy/cenarios/${id}/cadastros/redistribuicoes`, dados)
    ).data.data,
  excluirRedistribuicaoDoCenario: async (id: string, redistribuicaoId: string) =>
    (await api.delete<{ data: RedistribuicoesDoCenario }>(`/proxy/cenarios/${id}/cadastros/redistribuicoes/${redistribuicaoId}`)).data.data,
  reajustesDasPremissas: async (id: string) => (await api.get<{ data: ReajustesDasPremissas }>(`/proxy/cenarios/${id}/premissas/reajustes`)).data.data,
  /** Grava a lista inteira dos Índices de Reajuste, com as combinações de cada um. */
  gravarIndicesDosReajustes: async (
    id: string,
    indices: Array<{ chave: string | null; descricao: string; observacao: string | null; reajustes: ReajusteDoIndice[]; combinacoes: CombinacaoDoIndice[] }>,
  ) =>
    (await api.put<{ data: ReajustesDasPremissas }>(`/proxy/cenarios/${id}/premissas/reajustes/indices`, { indices })).data.data,
  /** A caixa Aplicar ao Recalcular (27/11/2026): marca (true) ou desmarca; o Recalcular aplica ou não os reajustes. Devolve o cenário. */
  aplicarReajustes: async (id: string, aplicados: boolean) => (await api.put<{ data: Cenario }>(`/proxy/cenarios/${id}/premissas/reajustes/aplicados`, { aplicados })).data.data,
  /** Grava as realocações das movimentações fora dos padrões (o grupo de cada conta, ou nulo). */
  gravarRealocacoes: async (id: string, decisoes: Record<string, string | null>) =>
    (await api.put<{ data: Cenario }>(`/proxy/cenarios/${id}/realocacoes`, { decisoes })).data.data,
  justificativas: async (id: string) => (await api.get<{ data: Justificativas }>(`/proxy/cenarios/${id}/justificativas`)).data.data,
  /** Grava a justificativa de uma linha numa visão; o texto vazio a apaga. */
  gravarJustificativa: async (id: string, visao: number, linha: string, texto: string) => {
    await api.put(`/proxy/cenarios/${id}/justificativas`, { visao, linha, texto });
  },
  /** Grava os doze meses de um indicador manual; a origem (16/11/2026: o modal Editar Valor) vai para o Histórico. */
  salvarManual: async (id: string, nome: string, valores: Array<number | null>, origem?: OrigemDaGravacao) => {
    await api.put(`/proxy/cenarios/${id}/indicadores/manuais`, { nome, valores, origem });
  },
};
