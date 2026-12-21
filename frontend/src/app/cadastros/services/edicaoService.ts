import { api } from "@/lib/api";

/**
 * Uma opção de lista; `grupos`: os valores do campo `filtradoPor` em que ela aparece. `chave`: liga as opções
 * equivalentes de grupos diferentes — ao trocar o filtro, a lista fica com a equivalente (24/10/2026).
 */
/** `soSeEscolhida` (07/12/2026): fora da lista, a não ser no registro que já a tem (o cargo inativo no Superior Imediato). */
/** `secao` (18/12/2026): o grupo da opção na lista do formulário (as linhas dos Produtos, pela unidade). */
export type Opcao = { valor: string; rotulo: string; grupos?: string[]; chave?: string; soSeEscolhida?: boolean; secao?: string };
/** Uma correção que o formulário aplica com um clique (24/10/2026: as combinações de linha e rateio de uma conta). */
export type Sugestao = { rotulo: string; detalhe?: string; valores: Record<string, unknown> };
export type Campo = {
  nome: string;
  rotulo: string;
  /** O rótulo curto no cabeçalho da tabela, quando o do formulário é longo demais. */
  rotuloColuna?: string;
  /**
   * "formula": a fórmula de um indicador, montada com os itens das opções (Estrutura dos Indicadores). "metodologia" (base teste 3600):
   * a Metodologia de uma linha da Estrutura da DRE, as linhas das opções somadas ou subtraídas (EditorMetodologia).
   */
  tipo: "texto" | "inteiro" | "decimal" | "booleano" | "data" | "opcao" | "multipla" | "formula" | "metodologia";
  obrigatorio?: boolean;
  somenteNaCriacao?: boolean;
  derivado?: boolean;
  /** Num derivado, a soma destes outros campos, refeita no formulário enquanto se digita (16/11/2026: o Salário Total do Lançamento Inicial). */
  soma?: string[];
  /** Informação-chave: não muda quando o registro tem movimentos. */
  travaComMovimento?: boolean;
  /** A lista mostra só as opções do valor escolhido neste outro campo. */
  filtradoPor?: string;
  /** Ocupa as duas colunas do formulário de edição. */
  larguraInteira?: boolean;
  /** Um texto longo, em várias linhas (06/11/2026). */
  multilinha?: boolean;
  /** As linhas do texto em várias linhas (07/12/2026: 2 no texto médio); sem elas, 4. */
  linhas?: number;
  /** O marcador ▪ no início de cada parágrafo (07/12/2026): o Enter abre o parágrafo com ele; o Shift+Enter quebra a linha sem ele. */
  marcadores?: boolean;
  /** Uma célula de uma matriz do formulário (07/12/2026: a Matriz de Diferenciação por Senioridade dos Cargos). */
  matriz?: { grupo: string; linha: string; coluna: string };
  /** Os campos com o mesmo valor ficam lado a lado numa linha do formulário, encostados à esquerda (07/12/2026). */
  mesmaLinha?: string;
  /** A lista sem o próprio registro (07/12/2026: o Superior Imediato dos Cargos). */
  semOProprio?: boolean;
  /** Uma coluna estreita na tabela (a ordem e o código). */
  estreita?: boolean;
  /** Um valor em reais: "R$" e duas casas na tabela, duas casas no formulário. */
  moeda?: boolean;
  /** Fora da tabela (só no formulário) ou fora do formulário (só na tabela). */
  naTabela?: boolean;
  noFormulario?: boolean;
  /** No formulário, só aparece com um destes valores no outro campo. */
  visivelSe?: { campo: string; valores: string[] };
  /** O valor num registro novo (sem ele, as caixas de marcar começam marcadas). */
  padrao?: unknown;
  ajuda?: string;
  /** A ajuda ao lado do campo, e não embaixo (21/10/2026). */
  ajudaAoLado?: boolean;
  /** A lista com busca (`BuscaNaLista`, 13/11/2026), para as listas longas: o fornecedor e o centro das Reclassificações por Fornecedor. */
  busca?: boolean;
  /** Siglas dos grupos da DRE (03/12/2026): a tabela e o campo calculado as mostram como a tela as chama (CP no lugar de CPP, lib/siglaNaTela). */
  siglaDaDRE?: boolean;
  opcoes?: Opcao[];
};
/** `trava` (13/11/2026): por que o cadastro inteiro não se edita agora (o Lançamento Inicial com competências fechadas), ou nula. */
/**
 * `revisao` (07/12/2026: os Cargos): no modal de edição, o Gravar como Revisão ao lado do Gravar. `largo`: o modal mais largo (a
 * Matriz de Diferenciação por Senioridade dos Cargos).
 */
export type DefinicaoCadastro = {
  entidade: string;
  titulo: string;
  criar: boolean;
  excluir: boolean;
  reclassifica: boolean;
  campos: Campo[];
  explicacao?: string | null;
  trava?: string | null;
  revisao?: boolean;
  largo?: boolean;
  /** O Reordenar arrastando as linhas da tabela (07/12/2026: os Indicadores, dentro de um departamento). */
  reordenavel?: boolean;
};
/** As travas do registro: com movimentos, os campos-chave não mudam e a exclusão é recusada (11/10/2026). */
/** `avisoExclusao` (17/12/2026): o que a exclusão leva junto (as metas dos cenários de um indicador), no modal de confirmação, sem impedi-la. */
export type Travas = { movimentos: string | null; campos: string[]; exclusao: string | null; avisoExclusao?: string | null };
export type Registro = Record<string, unknown> & { id: string; __travas?: Travas };
/**
 * Os valores acumulados dos itens da Metodologia (11/11/2026: os cards do Painel de Bordo e os indicadores), de janeiro
 * até a competência fechada mais recente, pela chave do item (DRE|unidade|linha, INDICADOR|nome…); `percentuais`: as
 * chaves em %. Sem competência fechada, `competencia` vem nula.
 */
export type ValoresDaMetodologia = { competencia: string | null; valores: Record<string, number | null>; percentuais: string[] };
/** O Testar (11/11/2026): o Realizado (Atual) na competência fechada mais recente, com o formulário ainda não gravado. */
export type TesteDaFormula = {
  competencia: string;
  realizado: number | null;
  /** No card: o Percentual sob o Valor e o Formato. */
  percentual?: number | null;
  formato?: string | null;
  /** No indicador: o Acumulado (pelo modo escolhido) e a unidade. */
  acumulado?: number | null;
  unidade?: string;
};
/**
 * O efeito de uma alteração que classifica: o que foi reclassificado e o que precisa ser reapurado; e o aviso da gravação
 * (19/11/2026: a troca do nome de um indicador ou de um card, com o que ela atualizou).
 */
export type Efeito = { reclassificadas: string[]; apuradasPorReapurar: string[]; aviso?: string | null };

/** O arrastar que reagrupa a Estrutura da DRE (20/12/2026, base teste 3600): a linha arrastada, a linha de destino e onde soltou. */
export type PedidoReagrupar = { linhaId: string; alvoId: string; posicao: "ANTES" | "DEPOIS" | "DENTRO" };
type RefLinha = { id: string; codigo: string; descricao: string };
type CamposDaLinha = { grupo: string; grupoSigla: string; atribuicao: string | null; atribuicaoSigla: string | null };
/** O plano do arrastar (o que muda), para o modal. */
export type PlanoReagrupar = {
  tipo: "REORDENAR" | "REAGRUPAR";
  linha: RefLinha & { papel: string };
  bloco: string[];
  de: RefLinha[];
  para: RefLinha | null;
  novoGrupo: { codigo: string; descricao: string; grupoSigla: string; atribuicaoSigla: string } | null;
  campos: Array<RefLinha & { de: CamposDaLinha; para: CamposDaLinha }>;
  expressoes: Array<RefLinha & { de: string | null; para: string | null }>;
  unidades: Array<RefLinha & { ganha: number[] }>;
  vazio: (RefLinha & { papel: string; expressoesSemEle: Array<RefLinha & { de: string | null; para: string | null }> }) | null;
  mudancaDeAtribuicao: { de: { nome: string; sigla: string }; para: { nome: string; sigla: string } } | null;
  nomesDasUnidades: Record<number, string>;
  classificacoes: { contas: number; centros: string[]; departamentos: string[] };
  vazioPodeExcluir: boolean;
  vazioMotivo: string | null;
  /** Os indicadores que citam a soma que fica vazia (na fórmula ou no peso). */
  vazioNosIndicadores: string[];
};

const base = (entidade: string) => `/proxy/cadastros/edicao/${entidade}`;

export const edicaoService = {
  definicao: async (entidade: string): Promise<DefinicaoCadastro> => (await api.get<{ data: DefinicaoCadastro }>(`${base(entidade)}/definicao`)).data.data,
  listar: async (entidade: string, busca?: string): Promise<Registro[]> => (await api.get<{ data: Registro[] }>(base(entidade), { params: busca ? { busca } : {} })).data.data,
  ler: async (entidade: string, id: string): Promise<Registro> => (await api.get<{ data: Registro }>(`${base(entidade)}/${id}`)).data.data,
  criar: async (entidade: string, valores: Record<string, unknown>) => (await api.post<{ data: { registro: Registro } & Efeito }>(base(entidade), valores)).data.data,
  atualizar: async (entidade: string, id: string, valores: Record<string, unknown>) =>
    (await api.put<{ data: { registro: Registro } & Efeito }>(`${base(entidade)}/${id}`, valores)).data.data,
  excluir: async (entidade: string, id: string) => (await api.delete<{ data: Efeito }>(`${base(entidade)}/${id}`)).data.data,
  valoresDaMetodologia: async (entidade: string): Promise<ValoresDaMetodologia> =>
    (await api.get<{ data: ValoresDaMetodologia }>(`${base(entidade)}/valores-da-metodologia`)).data.data,
  testar: async (entidade: string, valores: Record<string, unknown>, id: string | null): Promise<TesteDaFormula> =>
    (await api.post<{ data: TesteDaFormula }>(`${base(entidade)}/testar`, valores, { params: id ? { id } : {} })).data.data,
  /** O Reordenar (07/12/2026): a ordem nova de todos os registros de um grupo (os indicadores de um departamento), do primeiro ao último. */
  reordenar: async (entidade: string, ids: string[]) => (await api.post<{ data: { ok: true } }>(`${base(entidade)}/reordenar`, { ids })).data.data,
  // O arrastar que reagrupa a Estrutura da DRE (20/12/2026, base teste 3600): o plano para o modal e a gravação.
  planoReagrupar: async (pedido: PedidoReagrupar) => (await api.post<{ data: PlanoReagrupar }>(`${base("estrutura-dre")}/reagrupar/plano`, pedido)).data.data,
  reagrupar: async (pedido: PedidoReagrupar, opcoes: { atualizarClassificacoes: boolean; vazio: "INATIVAR" | "EXCLUIR" | null }) =>
    (await api.post<{ data: { aviso: string; reclassificadas: string[]; apuradasPorReapurar: string[] } }>(`${base("estrutura-dre")}/reagrupar`, { ...pedido, ...opcoes })).data.data,
  /** O Consultar RM (15/12/2026: os Centros de Custo e as Contas de Resultado): as diferenças entre o SIG e o TOTVS RM. */
  consultarRm: async (entidade: string): Promise<ConsultaDoRm> => (await api.get<{ data: ConsultaDoRm }>(`${base(entidade)}/consulta-rm`)).data.data,
};

/** O que difere entre o SIG e o RM, numa linha do Consultar RM: FORA_DO_SIG (o Novo), SEM_CODIGO, DIFERENTE e FORA_DO_RM. */
export type TipoDaDiferenca = "FORA_DO_SIG" | "SEM_CODIGO" | "DIFERENTE" | "FORA_DO_RM";
export type CampoDiferente = { campo: string; rotulo: string; sig: string; rm: string };
export type DiferencaDoRm = {
  chave: string;
  nome: string;
  tipo: TipoDaDiferenca;
  campos: CampoDiferente[];
  /** O registro do SIG; nulo: o Novo. */
  id: string | null;
  /** Os campos do formulário com os valores do RM, que a edição abre destacados. */
  sugeridos: Record<string, unknown>;
};
export type ConsultaDoRm = {
  entidade: "centros-custo" | "contas-resultado";
  sentenca: string;
  consultadoEm: string;
  lidosNoRm: number;
  comparadosDoRm: number;
  noSig: number;
  diferencas: DiferencaDoRm[];
};

export function mensagemDeErro(error: unknown, padrao: string) {
  return (error as { response?: { data?: { error?: string } } }).response?.data?.error ?? padrao;
}

/** As correções que o backend propõe junto da recusa, quando há. */
export function sugestoesDoErro(error: unknown): Sugestao[] {
  return (error as { response?: { data?: { sugestoes?: Sugestao[] } } }).response?.data?.sugestoes ?? [];
}

/** O aviso depois de gravar um cadastro que classifica ou um Cadastro da Controladoria (17/10/2026: pede reapurar). */
export function textoDoEfeito(e: Efeito) {
  const partes = [];
  if (e.aviso) partes.push(e.aviso);
  if (e.reclassificadas.length) partes.push(`Reclassificadas: ${e.reclassificadas.join(", ")}.`);
  if (e.apuradasPorReapurar.length) partes.push(`Reapure antes de fechar: ${e.apuradasPorReapurar.join(", ")}.`);
  return partes.join(" ");
}
