import { getPrismaClient } from "../../../config/prisma.js";
import { Prisma, type BaldeAlocacao, type TipoVerificacao } from "../../../generated/prisma/client.js";
import { abasDaConta, combinacoesDaConta } from "../../dre/apuracaoUnidades.js";
import { unidadeDoBalde } from "../../classificacao/regrasClassificacao.js";
import { aplicarMudanca, atribuicoesDoGrupo, incluirNoSubtotal, planoDaMudanca, porNaOrdem, RegraMudancaError, type PlanoDaMudanca } from "../../dre/atribuicoesDaEstrutura.js";
import { avaliarExpressao, codigosDaExpressao } from "../../dre/expressao.js";
import { GRUPOS_FIXOS, unidadesDaRegra, unidadesDaRegraNaLinhaDaConta, unidadesDaRegraNasLinhas } from "../../dre/reagrupamentoDaEstrutura.js";
import { chaveDaLinha } from "../../../lib/linhas.js";
import { siglaNaTela } from "../../../lib/siglaNaTela.js";
import { LINHAS_TOTAIS } from "../../volumes/totaisOperacao.js";
import {
  baldeDosItens,
  carregarRegras,
  CHAVES,
  DESTINOS_DO_PARAMETRICO,
  NOME_DA_CHAVE as NOME_DA_CHAVE_DA_REGRA,
  gravarItens,
  gravarItensDaChave,
  trocarARegraAtivaDaChave,
  NOME_DA_ORIGEM,
  NOME_DO_RESULTADO,
  NOME_DO_TIPO,
  RegraDeRateioError,
  resumoDaRegra,
  semEfeitoNaDRE,
  TOTAIS_DAS_LISTAS,
  UNIDADE_DO_DESTINO,
  validarItens,
} from "../../rateios/regrasDeRateio.js";
import { formulaEfetiva, formulasPorExtenso, INDICADORES_DAS_LISTAS, ROTULO_DO_REGISTRADO, rotuloDoMovimento, rotuloDoQuadro, TOTALIZADORES_DAS_LISTAS } from "../../relatorios/catalogoIndicadores.js";
import { DEPARTAMENTOS_DO_QUADRO } from "../../relatorios/formulaIndicador.js";
import { AGRUPADORES_SEM_CENTRO, agrupamentosDeCentros, linhasDeNegocio, opcoesDaDREDasAbas, rotuloDaLinhaNaFormula } from "../../relatorios/itensDaDREDasAbas.js";
import { codigoNoCS, linhasComOCS } from "../../relatorios/custosDeServicosAgrupados.js";
import { compilarFormula, FormulaInvalidaError, formulaPorExtenso } from "../../relatorios/formulaIndicador.js";
import { calculoDoSistema, metodologiaDoSistema } from "../../relatorios/indicadores.js";
import { ACAO_RENOMEACAO, carregarNomesDoSistema, idPeloOriginal, NOMES_ORIGINAIS } from "../../relatorios/indicadoresDoSistema.js";
import { carregarNomesDasUnidades, nomeDaUnidade } from "../nomesDasUnidades.js";
import { exigirNomeLivreNosDados, propagarNomeDoIndicador, textoDoResumo, TrocaDeNomeError } from "../../relatorios/renomearIndicador.js";
import { comNomesNasFormulas, formulaComIds, indicadoresParaReferencias, mapasDosIndicadores, movimentacoesParaReferencias } from "../../relatorios/referenciasDosIndicadores.js";
import { auditar } from "../../auditoriaService.js";
import { indicadoresDaFormula } from "../../relatorios/painelDeBordo.js";
import { CONSOLIDADO, departamentosDosIndicadores, ehTipoDeIndicador, ENTIDADE_DO_TIPO, ROTULO_DO_TIPO, TIPOS_DE_INDICADOR, type TipoDeIndicador } from "../../relatorios/tiposDeIndicador.js";
import { plural } from "../../../utils/plural.js";
import { chaveDoFornecedor } from "../../classificacao/regrasClassificacao.js";
import { departamentoDaLinha, gestaoDoCentro, ROTULO_DEPARTAMENTO } from "../../acesso/recorteDepartamento.js";
import { contaCabeNoCentro } from "../../contestacoes/contestacoesService.js";
import { nomeDoGrupo } from "../../cenarios/centrosCenario.js";
import { renomearNasLotacoes } from "../../listas/lotacaoDosCentros.js";
import { ehDaAbaDasListas } from "../../listas/indicadoresDasListas.js";
import { esquecerOsGruposGuardados } from "../../relatorios/centrosNaDRE.js";
import { DEFINICOES_COLABORADORES } from "./definicoesColaboradores.js";
import { DEFINICOES_TAREFAS_E_PRODUTOS } from "./definicoesTarefasEProdutos.js";
import { RegraCadastroError, type Sugestao } from "./erroCadastro.js";
import { exercicioAtual, idNoExercicio } from "../../../lib/exercicio.js";

/**
 * Cadastros editáveis pela tela (Passo 25, RF002 e RF003). Cada cadastro
 * declara os campos que a tela mostra e o que pode ser alterado, como validar,
 * o que é derivado de outro campo e o que impede a exclusão — registro usado
 * por lançamento ou apuração só se inativa.
 */

const Decimal = Prisma.Decimal;
type Db = ReturnType<typeof getPrismaClient>;
export type Valores = Record<string, unknown>;

// O erro de regra e a sugestão ficam em erroCadastro.ts (06/11/2026); daqui, os de sempre os importam.
export { RegraCadastroError, type Sugestao } from "./erroCadastro.js";

/**
 * Uma opção de lista; `grupos`: os valores do campo `filtradoPor` em que ela aparece. `chave`: liga as opções
 * equivalentes de grupos diferentes — ao trocar o filtro, a lista fica com a equivalente (24/10/2026).
 */
export type Opcao = {
  valor: string;
  rotulo: string;
  grupos?: string[];
  chave?: string;
  /** Fora da lista, a não ser no registro que já a tem (07/12/2026: o cargo inativo no Superior Imediato dos Cargos). */
  soSeEscolhida?: boolean;
  /** O grupo da opção na lista do formulário (18/12/2026: as linhas dos Produtos, pela unidade). */
  secao?: string;
};
export type Campo = {
  nome: string;
  rotulo: string;
  /** O rótulo curto no cabeçalho da tabela, quando o do formulário é longo demais. */
  rotuloColuna?: string;
  /**
   * "formula": a fórmula de um indicador, montada na tela com os itens das opções (Estrutura dos Indicadores). "metodologia" (base teste
   * 3600): a Metodologia de uma linha da Estrutura da DRE, montada na tela com as linhas das opções, somadas ou subtraídas; grava o texto
   * com os códigos ("A + B - C").
   */
  tipo: "texto" | "inteiro" | "decimal" | "booleano" | "data" | "opcao" | "multipla" | "formula" | "metodologia";
  obrigatorio?: boolean;
  /** Só na criação: a chave natural não muda depois (código RM, reduzido, código da linha). */
  somenteNaCriacao?: boolean;
  /** Calculado pelo sistema; a tela mostra, não edita. */
  derivado?: boolean;
  /**
   * Num derivado, a soma destes outros campos, refeita no formulário enquanto se digita (16/11/2026: o Salário Total do
   * Lançamento Inicial, o Salário Bruto mais o Salário Adicional).
   */
  soma?: string[];
  /**
   * Informação-chave, que liga o cadastro a outras telas (o código do balancete, o nome com que as planilhas citam a
   * linha…): não muda quando o registro já tem movimentos (11/10/2026).
   */
  travaComMovimento?: boolean;
  /** A lista mostra só as opções do valor escolhido neste outro campo (as Linhas dos Totais da Chave, nas regras de rateio). */
  filtradoPor?: string;
  /** Ocupa as duas colunas do formulário de edição. */
  larguraInteira?: boolean;
  /** Um texto longo, em várias linhas (06/11/2026: as Competências e as Atividades das funções). */
  multilinha?: boolean;
  /** As linhas do texto em várias linhas (07/12/2026: 2 no texto médio da Matriz dos Cargos); sem elas, 4. */
  linhas?: number;
  /**
   * O texto com o marcador ▪ no início de cada parágrafo (07/12/2026: as Principais Atribuições e as Competências Comportamentais
   * dos Cargos): o Enter abre o parágrafo com o marcador, e o Shift+Enter quebra a linha sem ele.
   */
  marcadores?: boolean;
  /**
   * Uma célula de uma matriz do formulário (07/12/2026: a Matriz de Diferenciação por Senioridade dos Cargos): os campos do mesmo
   * `grupo` formam um quadro com o título dele, uma linha por `linha` e uma coluna por `coluna`.
   */
  matriz?: { grupo: string; linha: string; coluna: string };
  /** Os campos com o mesmo valor ficam lado a lado numa linha do formulário, encostados à esquerda (07/12/2026). */
  mesmaLinha?: string;
  /** A lista sem o próprio registro (07/12/2026: o Superior Imediato dos Cargos). */
  semOProprio?: boolean;
  /** Uma coluna estreita na tabela (a ordem e o código, 12/10/2026): o nome fica com o resto. */
  estreita?: boolean;
  /** Um valor em reais: a tabela mostra "R$" e duas casas, e o formulário, duas casas (12/10/2026). */
  moeda?: boolean;
  /** Fora da tabela (só no formulário) ou fora do formulário (só na tabela). */
  naTabela?: boolean;
  noFormulario?: boolean;
  /** No formulário, só aparece com um destes valores no outro campo (o peso, na média ponderada). */
  visivelSe?: { campo: string; valores: string[] };
  /** O valor num registro novo (sem ele, as caixas de marcar começam marcadas, como o Ativo). */
  padrao?: unknown;
  ajuda?: string;
  /** A ajuda ao lado do campo, e não embaixo (21/10/2026; o Formato do Painel de Bordo). */
  ajudaAoLado?: boolean;
  /** A lista com busca (13/11/2026: o fornecedor e o centro imperativo das Reclassificações por Fornecedor), para as listas longas. */
  busca?: boolean;
  /**
   * Os valores são siglas dos grupos da DRE (03/12/2026, pedido do Adão: CP no lugar de CPP nas telas): a tabela e o campo calculado
   * as mostram como a tela as chama (lib/siglaNaTela); o dado continua com a sigla do cadastro.
   */
  siglaDaDRE?: boolean;
  opcoes?: (db: Db) => Promise<Opcao[]>;
};

export type DefinicaoCadastro = {
  entidade: string;
  titulo: string;
  /** Entidade no log de auditoria. */
  auditoria: string;
  campos: Campo[];
  /** Pode criar e excluir (as unidades de negócio, por exemplo, são fixas). */
  criar: boolean;
  excluir: boolean;
  /** O cadastro muda a classificação dos lançamentos: reclassifica as competências não apuradas. */
  reclassifica?: boolean;
  /** O texto explicativo do modal de edição (14/10/2026: as regras de rateio). */
  explicacao?: string;
  /**
   * O registro com revisões (07/12/2026: os Cargos): no modal de edição, o Gravar como Revisão ao lado do Gravar manda
   * `__comoRevisao` nos valores, e o `preparar` soma um à revisão.
   */
  revisao?: boolean;
  /** O modal mais largo (07/12/2026: os Cargos, com a Matriz de Diferenciação por Senioridade). */
  largo?: boolean;
  listar: (db: Db, busca?: string) => Promise<Valores[]>;
  ler: (db: Db, id: string) => Promise<Valores | null>;
  /** Normaliza, valida e completa os derivados; devolve os dados para gravar. */
  preparar: (db: Db, v: Valores, id: string | null) => Promise<Record<string, unknown>>;
  /**
   * Grava e devolve o ID; ou o ID e um aviso para a tela (19/11/2026: a troca do nome de um indicador ou de um card, com o
   * que ela atualizou). `quem`: o usuário (para a Auditoria da troca).
   */
  gravar: (db: Db, dados: Record<string, unknown>, id: string | null, quem?: string) => Promise<string | { id: string; aviso: string | null }>;
  /** Por que não pode ser excluído (nulo se pode). */
  impedimentoExclusao?: (db: Db, id: string) => Promise<string | null>;
  /**
   * O que a exclusão leva junto (17/12/2026, pedido do Adão: as metas dos cenários de um indicador), ou nulo: o aviso do modal de
   * confirmação da exclusão, que não a impede.
   */
  avisoExclusao?: (db: Db, id: string) => Promise<string | null>;
  /**
   * Por que o cadastro inteiro não se edita agora (13/11/2026: o Lançamento Inicial com competências fechadas na Gestão de
   * Colaboradores), ou nulo: com o motivo, o servidor recusa o Novo, a edição e a exclusão, e a tela esconde os botões.
   */
  trava?: (db: Db) => Promise<string | null>;
  /**
   * Os movimentos do registro (lançamentos, valores apurados, registros das listas…), em texto, ou nulo sem nenhum.
   * Com movimentos, os campos travaComMovimento não mudam e a exclusão é recusada.
   */
  movimentos?: (db: Db, id: string) => Promise<string | null>;
  /** Exclui o registro; o que devolve (17/12/2026: as metas dos cenários de um indicador) vai junto na Auditoria da exclusão. */
  remover?: (db: Db, id: string) => Promise<void | Record<string, unknown>>;
  /**
   * Reordenar arrastando as linhas da tabela (07/12/2026: os Indicadores, dentro de um departamento): a ordem nova dos IDs, do
   * primeiro ao último; devolve o resumo para a Auditoria.
   */
  reordenar?: (db: Db, ids: string[]) => Promise<Record<string, unknown>>;
};

// --------------------------------------------------------------- utilitários
/** O nome para comparar (19/11/2026): sem diferença de maiúsculas, acentos e espaços. */
const nomeComparavel = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** A troca de nome com a recusa da conferência como erro da tela. */
async function trocarNome<T>(fazer: () => Promise<T>): Promise<T> {
  try {
    return await fazer();
  } catch (e) {
    if (e instanceof TrocaDeNomeError) throw new RegraCadastroError(409, e.message);
    throw e;
  }
}

const texto = (v: unknown) => (v === undefined || v === null ? null : String(v).trim() || null);
const exigir = (v: unknown, rotulo: string) => {
  const t = texto(v);
  if (!t) throw new RegraCadastroError(400, `${rotulo} é obrigatório.`);
  return t;
};
const inteiro = (v: unknown, rotulo: string, obrigatorio = false) => {
  const t = texto(v);
  if (t === null) {
    if (obrigatorio) throw new RegraCadastroError(400, `${rotulo} é obrigatório.`);
    return null;
  }
  const n = Number(t);
  if (!Number.isInteger(n)) throw new RegraCadastroError(400, `${rotulo} precisa ser um número inteiro.`);
  return n;
};
const decimal = (v: unknown, rotulo: string) => {
  // Aceita "1298.19", "1298,19", "1.298,19" e "1.298": com vírgula, ou só com
  // pontos de milhar (grupos de três), o ponto é de milhar; senão, decimal.
  const bruto = texto(v);
  const t = bruto && (bruto.includes(",") || /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(bruto)) ? bruto.replace(/\./g, "").replace(",", ".") : bruto;
  if (!t || Number.isNaN(Number(t))) throw new RegraCadastroError(400, `${rotulo} precisa ser um número.`);
  return new Decimal(t);
};
const data = (v: unknown, rotulo: string, obrigatorio = false) => {
  const t = texto(v);
  if (!t) {
    if (obrigatorio) throw new RegraCadastroError(400, `${rotulo} é obrigatória.`);
    return null;
  }
  const d = new Date(`${t.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new RegraCadastroError(400, `${rotulo} não é uma data válida.`);
  return d;
};
const booleano = (v: unknown) => v === true || v === "true" || v === 1 || v === "1";
const opcoesFixas = (pares: Array<[string, string]>) => async () => pares.map(([valor, rotulo]) => ({ valor, rotulo }));
const dia = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const contem = (busca: string | undefined, ...xs: Array<string | null | undefined>) =>
  !busca || xs.some((x) => (x ?? "").toLowerCase().includes(busca.toLowerCase()));
/** "A, B e C". */
const emLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/** Baldes de alocação: as chaves de rateio e os baldes diretos (a coluna RATEIO da planilha). */
/** Os rateios (baldes) de um centro de custo; também os da cópia dos cenários analíticos (20/11/2026). */
export const BALDES: Array<[string, string]> = [
  ["UNIDADE", "UNIDADE — direto na unidade do lançamento"],
  ["PROJETO", "PROJETO — rateio por projetos"],
  ["PRODUCAO", "PRODUCAO — rateio pela produção"],
  ["METALURGIA", "METALURGIA — rateio pela metalurgia"],
  ["ARMADURA", "ARMADURA — rateio pela armadura"],
  ["ACOMPANHAMENTO", "ACOMPANHAMENTO — rateio pelos acompanhamentos"],
  ["LOGISTICA", "LOGISTICA — rateio pela expedição"],
  ["MATRIZ", "MATRIZ"],
  ["FILIAL", "FILIAL"],
  ["OBRAS", "OBRAS"],
  ["COMPLEMENTAR", "COMPLEMENTAR"],
  ["DESPESAS", "DESPESAS"],
  ["EXTRA", "EXTRA"],
  ["RN", "RN"],
  ["LEBEN", "LEBEN"],
];
const opcaoBalde = (v: unknown) => {
  const t = texto(v);
  if (t && !BALDES.some(([b]) => b === t)) throw new RegraCadastroError(400, `Rateio ${t} desconhecido.`);
  return t;
};

/** Departamentos que um centro pode ter: os dos cadastros e os grupos da DRE, com a sigla de cada um. */
export async function departamentos(db: Db) {
  const [centros, linhas] = await Promise.all([
    db.centroCusto.groupBy({ by: ["departamento", "departamentoSigla"], where: { departamento: { not: null } } }),
    db.linhaDRE.findMany({ where: { tipo: "ITEM" }, select: { grupo: true, grupoSigla: true }, distinct: ["grupo"], orderBy: { ordem: "asc" } }),
  ]);
  const sigla = new Map<string, string | null>();
  for (const l of linhas) if (/\(/.test(l.grupo)) sigla.set(l.grupo, l.grupoSigla);
  for (const c of centros) if (!sigla.get(c.departamento!) && c.departamentoSigla) sigla.set(c.departamento!, c.departamentoSigla);
  for (const c of centros) if (!sigla.has(c.departamento!)) sigla.set(c.departamento!, null);
  return sigla;
}

async function linhaPorId(db: Db, id: string) {
  const l = await db.linhaDRE.findUnique({ where: { id }, select: { id: true, tipo: true, grupo: true, grupoSigla: true, atribuicao: true, ativo: true } });
  if (!l) throw new RegraCadastroError(400, "Linha do DRE inexistente.");
  return l;
}

/** As linhas a que uma conta pode apontar: as de item e de total ativas dos departamentos da DRE (os grupos com sigla). */
async function linhasDasContas(db: Db) {
  const ls = await db.linhaDRE.findMany({ where: { tipo: { in: ["ITEM", "TOTAL"] }, ativo: true }, orderBy: { ordem: "asc" } });
  return ls.filter((l) => /\(/.test(l.grupo));
}

/**
 * Recusa a conta cuja linha e rateio nenhuma aba de resultado lê (24/10/2026): os lançamentos que seguem o rateio da
 * conta (obras, centros fora do cadastro e sem centro) ficariam fora do resultado, com a pendência Sem Aba de Resultado
 * da Classificação. O aviso traz as combinações que alguma aba lê, para o formulário aplicar.
 */
async function exigirAbaQueLeia(db: Db, linhaId: string, balde: string | null, unidadesDaRegraNaLinha: number[] = []) {
  const [ls, us] = await Promise.all([
    db.linhaDRE.findMany({
      orderBy: { ordem: "asc" },
      select: { id: true, codigo: true, tipo: true, grupo: true, grupoSigla: true, atribuicao: true, atribuicaoSigla: true, descricao: true, ativo: true, unidades: { select: { unidadeNegocio: { select: { codigo: true } } } } },
    }),
    db.unidadeNegocio.findMany({ select: { codigo: true, nome: true } }),
  ]);
  const linhas = ls.map((l) => ({ ...l, unidades: l.unidades.map((u) => u.unidadeNegocio.codigo) }));
  // O par da Montagem nos Complementares, como na Classificação: entre as linhas ativas.
  const ativas = linhas.filter((l) => l.ativo);
  // Com as unidades que a linha ganha da regra ao gravar a conta (21/12/2026, base teste 3600: unidadesDaRegraNaLinhaDaConta).
  const daLinha = linhas.find((l) => l.id === linhaId);
  const escolhida = daLinha && unidadesDaRegraNaLinha.length ? { ...daLinha, unidades: [...new Set([...daLinha.unidades, ...unidadesDaRegraNaLinha])] } : daLinha;
  if (!escolhida || abasDaConta(escolhida, balde, ativas).some((a) => a.length)) return;
  const nome = new Map(us.map((u) => [u.codigo, u.nome]));
  const nomes = (abas: number[]) => emLista(abas.map((u) => nome.get(u) ?? String(u)));
  // Iguais nas duas filiais, só as abas; senão, as de cada filial (o rateio UNIDADE: Matriz na filial 1, Filial na 2).
  const lidaEm = ([f1, f2]: [number[], number[]]) =>
    f1.join() === f2.join() ? nomes(f1) : [f1.length ? `${nomes(f1)} (filial 1)` : null, f2.length ? `${nomes(f2)} (filial 2)` : null].filter(Boolean).join(" ou ");
  // As regras de cada destino (02/12/2026: a conta escolhe a Regra de Rateio; a primeira de cada balde, na ordem da lista).
  const regraDoBalde = new Map<string, { id: string; nome: string }>();
  for (const r of await db.rateio.findMany({ where: { escopo: "GERAL", ativo: true, balde: { not: null } }, orderBy: [{ ordem: "asc" }, { nome: "asc" }], select: { id: true, nome: true, balde: true } }))
    if (!regraDoBalde.has(r.balde!)) regraDoBalde.set(r.balde!, r);
  const sugestoes = combinacoesDaConta(escolhida, ativas.filter((l) => /\(/.test(l.grupo)), BALDES.map(([b]) => b).filter((b) => b !== "LEBEN"))
    .filter((c) => regraDoBalde.has(c.balde))
    .map((c) => ({
      rotulo: `${siglaNaTela(c.linha.grupoSigla)} › ${c.linha.atribuicao ?? "—"} › ${c.linha.descricao} · Regra de Rateio ${regraDoBalde.get(c.balde)!.nome}`,
      detalhe: `lida em ${lidaEm(c.abas)}`,
      valores: { departamento: c.linha.grupo, linhaDREId: c.linha.id, rateioId: regraDoBalde.get(c.balde)!.id },
    }));
  throw new RegraCadastroError(
    400,
    `Nenhuma aba de resultado lê a linha “${escolhida.descricao}” (${siglaNaTela(escolhida.grupoSigla)}) com o destino ${balde ?? "vazio"} da Regra de Rateio: os lançamentos que seguem a regra da conta (de obras, de centros fora do cadastro e sem centro) ficariam fora do resultado, com a pendência Sem Aba de Resultado. ${sugestoes.length ? "Escolha uma das combinações que alguma aba lê:" : "Nenhuma regra faz uma aba ler esta linha: escolha outra Linha do DRE."}`,
    sugestoes,
  );
}

// ----------------------------------------------------------- centros de custo
/**
 * A Regra de Rateio de um centro ou de uma conta (02/12/2026) e o balde dela, o destino na DRE; sem regra, nenhum. Só as regras
 * ativas da aba Regras de Rateio com destino na DRE (as de várias unidades sem chave e as de Resultados esperam a DRE dividi-las).
 */
async function regraDoCadastro(db: Db, v: unknown): Promise<{ rateioId: string | null; balde: BaldeAlocacao | null }> {
  const id = texto(v);
  if (!id) return { rateioId: null, balde: null };
  const r = await db.rateio.findUnique({ where: { id }, select: { id: true, nome: true, balde: true, ativo: true, escopo: true } });
  if (!r || r.escopo !== "GERAL") throw new RegraCadastroError(400, "Regra de Rateio inexistente.");
  if (!r.ativo) throw new RegraCadastroError(400, `A Regra de Rateio ${r.nome} está inativa: escolha outra.`);
  const sem = semEfeitoNaDRE(r);
  if (sem) throw new RegraCadastroError(400, `${r.nome}: ${sem}`);
  return { rateioId: r.id, balde: r.balde };
}
/**
 * As regras que um centro ou uma conta escolhem: as ativas da aba Regras de Rateio com destino na DRE, em ordem alfabética
 * (21/12/2026, base teste 3600, pedido do Adão).
 */
const opcoesDasRegras = async (db: Db) =>
  (await db.rateio.findMany({ where: { escopo: "GERAL", ativo: true, balde: { not: null } }, select: { id: true, nome: true } }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((r) => ({ valor: r.id, rotulo: r.nome }));

const centros: DefinicaoCadastro = {
  entidade: "centros-custo",
  titulo: "Centro de custo",
  auditoria: "centro_custo",
  criar: true,
  excluir: true,
  reclassifica: true,
  campos: [
    { nome: "codigoRM", rotulo: "Código RM", tipo: "texto", travaComMovimento: true, ajuda: "A chave do Cubo Contábil. Vazio só para centros mantidos fora do RM." },
    { nome: "coligada", rotulo: "Coligada", tipo: "inteiro" },
    { nome: "nomeRM", rotulo: "Nome no RM", tipo: "texto", obrigatorio: true },
    // Desde 24/11/2026 (pedido do Adão), muda também com movimentos: o realizado se liga ao centro pelo ID, e os cenários, pelo
    // Código RM (a troca no gravar).
    { nome: "nomeControladoria", rotulo: "Centro de custo (controladoria)", tipo: "texto", ajuda: "Agrupa os centros na visão por centro de custo (Resultados, no mês e em Resultados Empresariais). Muda também com movimentos: o realizado passa ao nome novo, inclusive nas competências fechadas." },
    {
      nome: "departamento",
      rotulo: "Departamento",
      tipo: "opcao",
      opcoes: async (db) => [...(await departamentos(db)).keys()].sort().map((d) => ({ valor: d, rotulo: d })),
    },
    { nome: "departamentoSigla", rotulo: "Sigla do departamento", tipo: "texto", derivado: true, siglaDaDRE: true },
    { nome: "atribuicao", rotulo: "Atribuição", tipo: "opcao", opcoes: opcoesFixas([["DIRETA", "DIRETA"], ["INDIRETA", "INDIRETA"]]) },
    {
      nome: "rateioId",
      rotulo: "Regra de Rateio",
      tipo: "opcao",
      ajuda: "O destino do custo na DRE e como ele chega às linhas, depois da tarefa (Cadastros Gerais › Controladoria › Regras de Rateio).",
      opcoes: opcoesDasRegras,
    },
    {
      nome: "unidadeNegocioId",
      rotulo: "Unidade dedicada",
      tipo: "opcao",
      opcoes: async (db) => (await db.unidadeNegocio.findMany({ orderBy: { codigo: "asc" } })).map((u) => ({ valor: u.id, rotulo: `${u.codigo} · ${u.nome}` })),
    },
    { nome: "ativo", rotulo: "Ativo", tipo: "booleano" },
  ],
  async listar(db, busca) {
    const cs = await db.centroCusto.findMany({ orderBy: [{ ordem: "asc" }, { codigoRM: "asc" }] });
    return cs.filter((c) => contem(busca, c.codigoRM, c.nomeRM, c.nomeControladoria));
  },
  ler: (db, id) => db.centroCusto.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const codigoRM = texto(v.codigoRM);
    if (codigoRM) {
      const outro = await db.centroCusto.findFirst({ where: { codigoRM }, select: { id: true } });
      if (outro && outro.id !== id) throw new RegraCadastroError(409, `Já existe um centro com o código ${codigoRM}.`);
    }
    const departamento = texto(v.departamento);
    const atribuicao = texto(v.atribuicao);
    if (atribuicao && !["DIRETA", "INDIRETA"].includes(atribuicao)) throw new RegraCadastroError(400, "Atribuição deve ser DIRETA ou INDIRETA.");
    const unidadeNegocioId = texto(v.unidadeNegocioId);
    if (unidadeNegocioId && !(await db.unidadeNegocio.findUnique({ where: { id: unidadeNegocioId } }))) throw new RegraCadastroError(400, "Unidade inexistente.");
    return {
      codigoRM,
      coligada: inteiro(v.coligada, "Coligada"),
      nomeRM: exigir(v.nomeRM, "O nome no RM"),
      nomeControladoria: texto(v.nomeControladoria),
      departamento,
      departamentoSigla: departamento ? ((await departamentos(db)).get(departamento) ?? null) : null,
      atribuicao,
      atribuicaoSigla: atribuicao ? atribuicao.slice(0, 3) : null,
      // O Rateio do centro (01/12/2026): o destino na DRE (o balde) vem dele.
      ...(await regraDoCadastro(db, v.rateioId)),
      unidadeNegocioId,
      ativo: v.ativo === undefined ? true : booleano(v.ativo),
    };
  },
  async gravar(db, d, id, quem) {
    // As Unidades da regra de rateio nas linhas da DRE (20/12/2026, base teste 3600: a chave Logística): depois de gravar o centro, as
    // linhas em que os lançamentos dele caem ganham as unidades da regra, e as somas acima delas também.
    const gravado = await (async (): Promise<string | { id: string; aviso: string }> => {
    const dados = d as Prisma.CentroCustoUncheckedCreateInput;
    // A aba Departamentos guarda os grupos dos meses apurados: qualquer gravação de centro os recalcula.
    esquecerOsGruposGuardados();
    if (!id) return (await db.centroCusto.create({ data: { ...dados, ordem: (await db.centroCusto.count()) + 1 } })).id;
    const antes = await db.centroCusto.findUnique({ where: { id }, select: { nomeControladoria: true, nomeRM: true, codigoRM: true } });
    const de = antes ? nomeDoGrupo(antes) : null;
    const para = nomeDoGrupo({ nomeControladoria: dados.nomeControladoria ?? null, nomeRM: dados.nomeRM, codigoRM: dados.codigoRM ?? null });
    if (!antes || de === para) return (await db.centroCusto.update({ where: { id }, data: dados })).id;
    // A troca do Nome Controladoria (24/11/2026, pedido do Adão), também com movimentos, como a troca do nome dos cards: o realizado
    // se liga ao centro pelo ID e passa ao nome novo sozinho (todas as competências); as lotações importadas (Listas / Quadro de
    // Lotação), que só têm o nome, vão junto quando o grupo antigo fica sem centros. Os cenários analíticos têm a cópia deles
    // (Configurações / Centros de Custo) e ficam com o nome deles; as telas que comparam os dois os ligam pelo Código RM
    // (ligacaoDosGrupos.ts).
    const { lotacoes, noGrupoNovo } = await db.$transaction(
      async (tx) => {
        await tx.centroCusto.update({ where: { id }, data: dados });
        const ativos = (await tx.centroCusto.findMany({ where: { ativo: true, id: { not: id } }, select: { nomeControladoria: true, nomeRM: true, codigoRM: true } })).map(nomeDoGrupo);
        return {
          lotacoes: ativos.includes(de!) ? 0 : await renomearNasLotacoes(tx, de!, para),
          noGrupoNovo: ativos.filter((g) => g === para).length,
        };
      },
      { timeout: 60_000 },
    );
    const copias = await db.cenarioCentroCusto.findMany({
      where: { origemId: id },
      select: { nomeControladoria: true, nomeRM: true, codigoRM: true, cenario: { select: { nome: true, ano: true } } },
      orderBy: [{ cenario: { ano: "asc" } }, { cenario: { nome: "asc" } }],
    });
    const comOutroNome = copias.filter((c) => nomeDoGrupo(c) !== para).map((c) => `${c.cenario.nome} ${c.cenario.ano} (${nomeDoGrupo(c)})`);
    await auditar({ usuarioId: quem ?? null, acao: ACAO_RENOMEACAO, entidade: "centro_custo", entidadeId: id, antes: { nomeControladoria: de }, depois: { nomeControladoria: para }, metadados: { nome: para, lotacoes, noGrupoNovo, cenariosComOutroNome: comOutroNome } });
    const partes = [
      `Nome Controladoria trocado de ${de} para ${para}: o realizado (todas as competências, também as fechadas) já aparece com o nome novo`,
      noGrupoNovo ? `; o centro entrou no grupo ${para}, que já tinha ${noGrupoNovo} ${plural(noGrupoNovo, "centro", "centros")}` : "",
      lotacoes ? `; também em ${lotacoes} ${plural(lotacoes, "lotação importada", "lotações importadas")} (Listas / Quadro de Lotação): mude o nome na planilha antes de importar` : "",
      ".",
      comOutroNome.length
        ? ` ${plural(comOutroNome.length, "O cenário analítico", "Os cenários analíticos")} ${comOutroNome.join(", ")} ${plural(comOutroNome.length, "mantém", "mantêm")} o nome dele: para trocar, use Configurações / Centros de Custo do cenário. Os Resultados ligam os dois pelo Código RM.`
        : "",
    ];
    return { id, aviso: partes.join("") };
    })();
    const cid = typeof gravado === "string" ? gravado : gravado.id;
    const unidades = await unidadesDaRegraNasLinhas(db, cid, quem);
    if (!unidades) return gravado;
    return typeof gravado === "string" ? { id: cid, aviso: unidades } : { id: cid, aviso: `${gravado.aviso} ${unidades}` };
  },
  async movimentos(db, id) {
    const [l, m, r] = await Promise.all([
      db.lancamentoContabil.count({ where: { centroCustoId: id } }),
      db.lancamentoManual.count({ where: { centroCustoId: id } }),
      db.resultadoApurado.count({ where: { centroCustoId: id } }),
    ]);
    return l + m + r > 0 ? `O centro tem ${l} ${plural(l, "lançamento", "lançamentos")} do Cubo Contábil, ${m} ${plural(m, "manual", "manuais")} e ${r} ${plural(r, "valor apurado", "valores apurados")}.` : null;
  },
  async impedimentoExclusao(db, id) {
    if ((await db.regraRateio.findUnique({ where: { id }, select: { percentualFixo: true } }))?.percentualFixo != null) return "Esta regra é de percentual fixo: exclua-a em “Percentuais Fixos”, com os outros destinos da chave.";
    const m = await this.movimentos!(db, id);
    if (m) return `${m} Inative-o em vez de excluir.`;
    // A Gestão de Colaboradores (09/11/2026): o Lançamento Inicial e as movimentações. As linhas do Quadro de Lotação dos cenários
    // são dos centros das cópias deles (20/11/2026, Cadastros por cenário): o centro excluído aqui fica nas cópias, sem a origem.
    const centro = await db.centroCusto.findUnique({ where: { id }, select: { codigoRM: true, identidade: true } });
    const codigoRM = centro?.codigoRM ?? null;
    // A Gestão de Colaboradores grava a identidade do centro (14/12/2026, os Exercícios): vale para a cópia de qualquer exercício.
    const daGestao = centro?.identidade ?? id;
    const [c, q, f, r] = await Promise.all([
      db.colaboradorCargaInicial.count({ where: { centroCustoId: daGestao } }),
      db.colaboradorMovimentacao.count({ where: { OR: [{ centroCustoId: daGestao }, { centroCustoAnteriorId: daGestao }] } }),
      db.reclassificacaoFornecedor.count({ where: { centroCustoId: id } }),
      codigoRM ? db.reclassificacaoConta.count({ where: { OR: [{ codigoCentroCusto: codigoRM }, { codigoCentroCustoDestino: codigoRM }] } }) : 0,
    ]);
    // O centro imperativo de reclassificações por fornecedor (13/11/2026).
    if (f) return `O centro é o imperativo de ${f} ${plural(f, "reclassificação", "reclassificações")} por fornecedor (Cadastros Gerais › Contábil › Reclassificações por Fornecedor). Inative-o em vez de excluir.`;
    // O centro original ou reclassificado de reclassificações por conta (08/12/2026).
    if (r) return `O centro está em ${r} ${plural(r, "reclassificação", "reclassificações")} por conta (Cadastros Gerais › Contábil › Reclassificações por Conta). Inative-o em vez de excluir.`;
    const usos = [
      c ? `${c} ${plural(c, "colaborador", "colaboradores")} do Lançamento Inicial` : "",
      q ? `${q} ${plural(q, "movimentação", "movimentações")} do Quadro de Lotação` : "",
    ].filter(Boolean);
    return usos.length ? `O centro está em ${usos.join(", ")} (Gestão de Colaboradores). Inative-o em vez de excluir.` : null;
  },
  remover: async (db, id) => void (await db.centroCusto.delete({ where: { id } })),
};

// --------------------------------------------------------- contas de resultado
/**
 * A opção Sem Resultado da Linha do DRE (13/11/2026, pedido do Adão): sem grupo, aparece com qualquer departamento (e sem
 * ele); grava a conta sem linha e com `semResultado`, e os movimentos dela não viram pendência na classificação. Na lista
 * do cadastro, a conta aparece com o traço das sintéticas. O rótulo do campo é "Linha do DRE" (13/11/2026, pedido do Adão).
 */
export const SEM_RESULTADO = "SEM_RESULTADO";

/**
 * Os Tipos de Verificação das contas (09/12/2026), na ordem da lista. Desde 14/12/2026 (pedido do Adão), o TOTAL se chama Departamento e
 * Atribuição, e há o Por Unidade (a unidade das Regras de Rateio do centro e da conta; o plano de contas de 2027).
 */
const TIPOS_DE_VERIFICACAO: Array<[TipoVerificacao, string]> = [
  ["TOTAL", "Departamento e Atribuição"],
  ["SO_DEPARTAMENTO", "Só Departamento"],
  ["SO_ATRIBUICAO", "Só Atribuição"],
  ["POR_UNIDADE", "Por Unidade"],
];

const contas: DefinicaoCadastro = {
  entidade: "contas-resultado",
  titulo: "Conta de resultado",
  auditoria: "conta_resultado",
  criar: true,
  excluir: true,
  reclassifica: true,
  campos: [
    { nome: "reduzido", rotulo: "Reduzido", tipo: "texto", obrigatorio: true, somenteNaCriacao: true, travaComMovimento: true, ajuda: "A chave do Cubo Contábil." },
    { nome: "conta", rotulo: "Conta", tipo: "texto", obrigatorio: true },
    { nome: "descricao", rotulo: "Descrição", tipo: "texto", obrigatorio: true },
    { nome: "tipoConta", rotulo: "Tipo", tipo: "opcao", obrigatorio: true, opcoes: opcoesFixas([["ANALITICA", "Analítica"], ["SINTETICA", "Sintética"]]) },
    // O departamento escolhe o grupo da DRE, e a linha fica entre as dele (24/10/2026; antes, derivado da linha).
    {
      nome: "departamento",
      rotulo: "Departamento",
      tipo: "opcao",
      larguraInteira: true,
      ajuda: "O grupo da DRE. A Linha do DRE mostra só as linhas dele.",
      opcoes: async (db) => [...new Set((await linhasDasContas(db)).map((l) => l.grupo))].map((g) => ({ valor: g, rotulo: g })),
    },
    {
      nome: "linhaDREId",
      rotulo: "Linha do DRE",
      tipo: "opcao",
      filtradoPor: "departamento",
      larguraInteira: true,
      opcoes: async (db) => [
        { valor: SEM_RESULTADO, rotulo: "Sem Resultado" },
        ...(await linhasDasContas(db)).map((l) => ({
          valor: l.id,
          // A sigla do grupo como a tela a mostra (03/12/2026: CP no lugar de CPP).
          rotulo: `${siglaNaTela(l.grupoSigla)} › ${l.atribuicao ?? "—"} › ${l.descricao}`,
          grupos: [l.grupo],
          chave: `${l.atribuicao ?? ""}|${l.descricao}`.toUpperCase(),
        })),
      ],
    },
    // A atribuição vem da Linha do DRE (o nome da linha a traz): fora do modal (16/12/2026, pedido do Adão); gravada pela linha em preparar.
    { nome: "atribuicao", rotulo: "Atribuição", tipo: "texto", derivado: true, noFormulario: false },
    // O Tipo de Verificação (09/12/2026, pedido do Adão): o que a classificação dos fechamentos confere entre o centro e a conta.
    {
      nome: "tipoVerificacao",
      rotulo: "Tipo de Verificação",
      tipo: "opcao",
      obrigatorio: true,
      padrao: "TOTAL",
      opcoes: opcoesFixas(TIPOS_DE_VERIFICACAO),
    },
    {
      nome: "rateioId",
      rotulo: "Regra de Rateio",
      tipo: "opcao",
      opcoes: opcoesDasRegras,
    },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  async listar(db, busca) {
    const cs = await db.contaResultado.findMany({ orderBy: [{ conta: "asc" }, { ordem: "asc" }] });
    // Sem Resultado aparece na coluna Linha do DRE.
    return cs.filter((c) => contem(busca, c.reduzido, c.conta, c.descricao)).map(({ semResultado, ...c }) => ({ ...c, linhaDREId: semResultado ? SEM_RESULTADO : c.linhaDREId }));
  },
  // Com linha, o departamento é sempre o grupo dela (a lista da linha é filtrada por ele).
  async ler(db, id) {
    const c = await db.contaResultado.findUnique({ where: { id }, include: { linhaDRE: { select: { grupo: true } } } });
    if (!c) return null;
    const { linhaDRE, semResultado, ...conta } = c;
    return { ...conta, linhaDREId: semResultado ? SEM_RESULTADO : conta.linhaDREId, departamento: linhaDRE?.grupo ?? conta.departamento };
  },
  async preparar(db, v, id) {
    const reduzido = exigir(v.reduzido, "O reduzido");
    const outro = await db.contaResultado.findFirst({ where: { reduzido }, select: { id: true } });
    if (outro && outro.id !== id) throw new RegraCadastroError(409, `Já existe uma conta com o reduzido ${reduzido}.`);
    const tipoConta = exigir(v.tipoConta, "O tipo");
    if (!["ANALITICA", "SINTETICA"].includes(tipoConta)) throw new RegraCadastroError(400, "Tipo deve ser analítica ou sintética.");
    const departamento = texto(v.departamento);
    // Sem Resultado (13/11/2026): sem linha, com o departamento escolhido (ou nenhum).
    const semResultado = texto(v.linhaDREId) === SEM_RESULTADO;
    const linhaDREId = semResultado ? null : texto(v.linhaDREId);
    const linha = linhaDREId ? await linhaPorId(db, linhaDREId) : null;
    if (linha && linha.tipo !== "ITEM" && linha.tipo !== "TOTAL") throw new RegraCadastroError(400, "A conta só aponta para linha de item (ou para os impostos operacionais).");
    if ((linha || departamento) && tipoConta === "SINTETICA") throw new RegraCadastroError(400, "Conta sintética não classifica: deixe o Departamento vazio e a Linha do DRE vazia ou em Sem Resultado.");
    if (linha && departamento && departamento !== linha.grupo) throw new RegraCadastroError(400, `A Linha do DRE escolhida é do departamento ${linha.grupo}, e não de ${departamento}.`);
    const { rateioId, balde } = await regraDoCadastro(db, v.rateioId);
    // A linha de custo ou de despesa operacional ganha as unidades da regra ao gravar (21/12/2026, base teste 3600): a conferência conta com elas.
    const ganha = linha?.tipo === "ITEM" && !GRUPOS_FIXOS.has(linha.grupoSigla) ? await unidadesDaRegra(db, rateioId) : [];
    if (linha?.tipo === "ITEM" && tipoConta === "ANALITICA") await exigirAbaQueLeia(db, linha.id, balde, ganha);
    // O Tipo de Verificação (09/12/2026): sem ele, Departamento e Atribuição.
    const tipoVerificacao = (texto(v.tipoVerificacao) ?? "TOTAL") as TipoVerificacao;
    if (!TIPOS_DE_VERIFICACAO.some(([t]) => t === tipoVerificacao)) throw new RegraCadastroError(400, "Tipo de Verificação deve ser Departamento e Atribuição, Só Departamento, Só Atribuição ou Por Unidade.");
    // O Por Unidade (14/12/2026) compara a unidade da Regra de Rateio da conta: a conta analítica precisa de uma regra de uma unidade (não
    // de um rateio entre unidades); a regra Unidade vale (a unidade sai da filial do movimento).
    if (tipoVerificacao === "POR_UNIDADE" && tipoConta === "ANALITICA" && balde !== "UNIDADE" && unidadeDoBalde(balde) === null) {
      throw new RegraCadastroError(400, "No Tipo de Verificação Por Unidade, escolha a Regra de Rateio de uma unidade (Matriz, Filial, Serviços, Despesas, RN, Extra-Operacional, Leben ou Unidade): a verificação compara a unidade dela com a da Regra de Rateio do centro de custo.");
    }
    return {
      tipoVerificacao,
      reduzido,
      conta: exigir(v.conta, "A conta"),
      descricao: exigir(v.descricao, "A descrição"),
      tipoConta,
      linhaDREId,
      semResultado,
      departamento: linha?.grupo ?? departamento,
      atribuicao: linha?.atribuicao ?? null,
      rateioId,
      balde,
      ativo: v.ativo === undefined ? true : booleano(v.ativo),
    };
  },
  async gravar(db, d, id, quem) {
    const dados = d as Prisma.ContaResultadoUncheckedCreateInput;
    let cid: string;
    if (id) {
      const { reduzido: _, ...resto } = dados;
      cid = (await db.contaResultado.update({ where: { id }, data: resto })).id;
    } else cid = (await db.contaResultado.create({ data: { ...dados, ordem: (await db.contaResultado.count()) + 1 } })).id;
    // As Unidades da regra na linha da conta (21/12/2026, base teste 3600, como no centro de custo).
    const aviso = await unidadesDaRegraNaLinhaDaConta(db, cid, quem);
    return aviso ? { id: cid, aviso } : cid;
  },
  async impedimentoExclusao(db, id) {
    const [l, a, m, r] = await Promise.all([
      db.lancamentoContabil.count({ where: { contaResultadoId: id } }),
      db.lancamentoContabil.count({ where: { contaAdotadaId: id } }),
      db.lancamentoManual.count({ where: { contaResultadoId: id } }),
      db.reclassificacaoConta.count({ where: { OR: [{ contaOrigemId: id }, { contaDestinoId: id }] } }),
    ]);
    return l + a + m + r > 0 ? `A conta é usada por ${l + a} ${plural(l + a, "lançamento", "lançamentos")} do Cubo Contábil, ${m} ${plural(m, "manual", "manuais")} e ${r} ${plural(r, "reclassificação", "reclassificações")}: inative-a em vez de excluir.` : null;
  },
  async movimentos(db, id) {
    const [l, a, m] = await Promise.all([
      db.lancamentoContabil.count({ where: { contaResultadoId: id } }),
      db.lancamentoContabil.count({ where: { contaAdotadaId: id } }),
      db.lancamentoManual.count({ where: { contaResultadoId: id } }),
    ]);
    return l + a + m > 0 ? `A conta é usada por ${l + a} ${plural(l + a, "lançamento", "lançamentos")} do Cubo Contábil e ${m} ${plural(m, "manual", "manuais")}.` : null;
  },
  remover: async (db, id) => void (await db.contaResultado.delete({ where: { id } })),
};

// --------------------------------------------------------- reclassificações
/**
 * As Reclassificações por Conta (Cadastros Gerais › Contábil, desde 08/12/2026; antes, Cadastros da Apuração › Reclassificações ›
 * Por Conta): o lançamento do Centro de Custo Original na Conta Original vale no Centro de Custo Reclassificado e na Conta
 * Reclassificada. O modal da tela (ReclassificacaoContaDialog) tem as listas com a lupa, como o Contestar das Contestações de Gastos.
 *
 * Decisões (08/12/2026): os dois centros são do cadastro (pelo código RM); o original fora do cadastro (um centro de obra, 1.98 ou
 * 1.99, da carga antiga) continua aceito só enquanto não muda. A Conta Original é qualquer conta analítica: é a conta em que o RM
 * lançou, que pode ser de outro departamento — por isso a reclassificação existe. A Conta Reclassificada é analítica, com linha na
 * DRE e do departamento do Centro de Custo Reclassificado ou do Extra-Operacional (a regra do Contestar, `contaCabeNoCentro`); o
 * centro sem departamento da DRE (Almoxarifado, Investimento, Requisição) não restringe. O centro ou a conta precisa mudar.
 */
const reclassificacoes: DefinicaoCadastro = {
  entidade: "reclassificacoes",
  titulo: "Reclassificação por Conta",
  auditoria: "reclassificacao",
  criar: true,
  excluir: true,
  reclassifica: true,
  campos: [
    { nome: "codigoCentroCusto", rotulo: "Centro de Custo Original", tipo: "texto", obrigatorio: true, ajuda: "O centro de custo em que o RM lançou (o código RM)." },
    {
      nome: "codigoCentroCustoDestino",
      rotulo: "Centro de Custo Reclassificado",
      tipo: "texto",
      obrigatorio: true,
      ajuda: "O centro de custo que vale na DRE (o código RM); igual ao original quando só a conta muda.",
    },
    { nome: "contaOrigemId", rotulo: "Conta Original", tipo: "opcao", obrigatorio: true, opcoes: async (db) => opcoesContas(db) },
    { nome: "contaDestinoId", rotulo: "Conta Reclassificada", tipo: "opcao", obrigatorio: true, opcoes: async (db) => opcoesContas(db) },
    { nome: "motivo", rotulo: "Motivo", tipo: "texto", larguraInteira: true },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  async listar(db, busca) {
    const rs = await db.reclassificacaoConta.findMany({
      orderBy: [{ codigoCentroCusto: "asc" }, { ordem: "asc" }],
      include: { contaOrigem: { select: { reduzido: true, descricao: true } }, contaDestino: { select: { reduzido: true, descricao: true } } },
    });
    return rs.filter((r) => contem(busca, r.codigoCentroCusto, r.codigoCentroCustoDestino, r.contaOrigem.reduzido, r.contaDestino.reduzido, r.motivo));
  },
  ler: (db, id) => db.reclassificacaoConta.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const codigoCentroCusto = exigir(v.codigoCentroCusto, "O Centro de Custo Original");
    // Sem o reclassificado (um pedido de antes do campo), o original: só a conta muda.
    const codigoCentroCustoDestino = texto(v.codigoCentroCustoDestino) ?? codigoCentroCusto;
    const contaOrigemId = exigir(v.contaOrigemId, "A Conta Original");
    const contaDestinoId = exigir(v.contaDestinoId, "A Conta Reclassificada");
    const gravada = id ? await db.reclassificacaoConta.findUnique({ where: { id }, select: { codigoCentroCusto: true } }) : null;
    const [original, reclassificado] = await Promise.all(
      [codigoCentroCusto, codigoCentroCustoDestino].map((codigoRM) => db.centroCusto.findFirst({ where: { codigoRM }, select: { codigoRM: true, nomeRM: true, departamento: true } })),
    );
    // O original fora do cadastro (um centro de obra da carga antiga) vale só enquanto não muda.
    if (!original && gravada?.codigoCentroCusto !== codigoCentroCusto) throw new RegraCadastroError(400, `O Centro de Custo Original ${codigoCentroCusto} não está no cadastro de centros de custo.`);
    if (!reclassificado && codigoCentroCustoDestino !== codigoCentroCusto) {
      throw new RegraCadastroError(400, `O Centro de Custo Reclassificado ${codigoCentroCustoDestino} não está no cadastro de centros de custo.`);
    }
    if (contaOrigemId === contaDestinoId && codigoCentroCustoDestino === codigoCentroCusto) {
      throw new RegraCadastroError(400, "Mude o centro de custo e/ou a conta: o Centro de Custo Reclassificado e a Conta Reclassificada são iguais aos originais.");
    }
    const destino = await db.contaResultado.findUnique({
      where: { id: contaDestinoId },
      select: { reduzido: true, descricao: true, tipoConta: true, linhaDREId: true, linhaDRE: { select: { codigo: true, grupoSigla: true } } },
    });
    if (!destino || !(await db.contaResultado.findUnique({ where: { id: contaOrigemId } }))) throw new RegraCadastroError(400, "Conta inexistente.");
    if (destino.tipoConta !== "ANALITICA" || !destino.linhaDREId) throw new RegraCadastroError(400, "A Conta Reclassificada precisa ser analítica e ter linha na DRE.");
    // A Conta Reclassificada do departamento do Centro de Custo Reclassificado ou do Extra-Operacional, como no Contestar.
    const departamento = gestaoDoCentro(reclassificado?.departamento ?? null);
    if (!contaCabeNoCentro(departamento, destino.linhaDRE ? departamentoDaLinha(destino.linhaDRE) : null)) {
      throw new RegraCadastroError(
        400,
        `A Conta Reclassificada (${destino.reduzido} ${destino.descricao}) não é do departamento do Centro de Custo Reclassificado (${ROTULO_DEPARTAMENTO[departamento!]}) nem do Extra-Operacional.`,
      );
    }
    const outra = await db.reclassificacaoConta.findUnique({ where: { codigoCentroCusto_contaOrigemId: { codigoCentroCusto, contaOrigemId } }, select: { id: true } });
    if (outra && outra.id !== id) throw new RegraCadastroError(409, "Já existe uma reclassificação para este Centro de Custo Original e esta Conta Original.");
    return { codigoCentroCusto, codigoCentroCustoDestino, contaOrigemId, contaDestinoId, motivo: texto(v.motivo), ativo: v.ativo === undefined ? true : booleano(v.ativo) };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.ReclassificacaoContaUncheckedCreateInput;
    return id
      ? (await db.reclassificacaoConta.update({ where: { id }, data: dados })).id
      : (await db.reclassificacaoConta.create({ data: { ...dados, ordem: (await db.reclassificacaoConta.count()) + 1 } })).id;
  },
  // A reclassificação não é referenciada: o lançamento guarda a conta adotada, congelada na apuração.
  remover: async (db, id) => void (await db.reclassificacaoConta.delete({ where: { id } })),
};
async function opcoesContas(db: Db) {
  return (await db.contaResultado.findMany({ where: { tipoConta: "ANALITICA" }, orderBy: { reduzido: "asc" }, select: { id: true, reduzido: true, descricao: true } })).map((c) => ({
    valor: c.id,
    rotulo: `${c.reduzido} · ${c.descricao}`,
  }));
}

// ------------------------------------------------- reclassificações por fornecedor
/** Os fornecedores dos movimentos já importados (o CLI_FORN do balancete, de competências fechadas ou abertas), um por nome. */
async function opcoesFornecedores(db: Db) {
  const fs = await db.lancamentoContabil.findMany({ where: { cliForn: { not: null } }, distinct: ["cliForn"], select: { cliForn: true } });
  const porChave = new Map<string, string>();
  for (const { cliForn } of fs) {
    const nome = cliForn!.trim();
    if (nome && !porChave.has(chaveDoFornecedor(nome))) porChave.set(chaveDoFornecedor(nome), nome);
  }
  return [...porChave.values()].sort((a, b) => a.localeCompare(b, "pt-BR")).map((f) => ({ valor: f, rotulo: f }));
}

/**
 * As reclassificações por fornecedor (13/11/2026, pedido do Adão): o fornecedor e o centro de custo imperativo, para onde
 * vão todos os movimentos dele na classificação das competências ainda não apuradas. A contestação validada no balancete
 * continua por cima.
 */
const reclassificacoesFornecedor: DefinicaoCadastro = {
  entidade: "reclassificacoes-fornecedor",
  titulo: "Reclassificação por Fornecedor",
  auditoria: "reclassificacao_fornecedor",
  criar: true,
  excluir: true,
  reclassifica: true,
  campos: [
    {
      nome: "fornecedor",
      rotulo: "Fornecedor",
      tipo: "opcao",
      obrigatorio: true,
      busca: true,
      larguraInteira: true,
      ajuda: "Os fornecedores dos movimentos já importados, de competências fechadas ou abertas.",
      opcoes: opcoesFornecedores,
    },
    {
      nome: "centroCustoId",
      rotulo: "Centro de Custo Imperativo",
      tipo: "opcao",
      obrigatorio: true,
      busca: true,
      larguraInteira: true,
      ajuda: "Todos os movimentos do fornecedor vão para este centro de custo, seja qual for o centro em que o RM os lançou.",
      opcoes: async (db) =>
        (await db.centroCusto.findMany({ where: { OR: [{ ativo: true }, { reclassificacoesFornecedor: { some: {} } }] }, orderBy: { codigoRM: "asc" }, select: { id: true, codigoRM: true, nomeRM: true, ativo: true } })).map((c) => ({
          valor: c.id,
          rotulo: `${c.codigoRM ?? "sem código"} · ${c.nomeRM}${c.ativo ? "" : " (inativo)"}`,
        })),
    },
    { nome: "motivo", rotulo: "Motivo", tipo: "texto", larguraInteira: true },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  async listar(db, busca) {
    const rs = await db.reclassificacaoFornecedor.findMany({ orderBy: { fornecedor: "asc" }, include: { centroCusto: { select: { codigoRM: true, nomeRM: true } } } });
    return rs.filter((r) => contem(busca, r.fornecedor, r.centroCusto.codigoRM, r.centroCusto.nomeRM, r.motivo));
  },
  ler: (db, id) => db.reclassificacaoFornecedor.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const fornecedor = exigir(v.fornecedor, "O fornecedor");
    const centroCustoId = exigir(v.centroCustoId, "O centro de custo imperativo");
    if (!(await db.centroCusto.findUnique({ where: { id: centroCustoId }, select: { id: true } }))) throw new RegraCadastroError(400, "Centro de custo inexistente.");
    const chave = chaveDoFornecedor(fornecedor);
    const doFornecedor = await db.reclassificacaoFornecedor.findMany({ where: { fornecedor: { equals: fornecedor, mode: "insensitive" } }, select: { id: true, fornecedor: true } });
    if (doFornecedor.some((r) => r.id !== id && chaveDoFornecedor(r.fornecedor) === chave)) throw new RegraCadastroError(409, "Já existe uma reclassificação para este fornecedor.");
    if (!(await db.lancamentoContabil.findFirst({ where: { cliForn: { equals: fornecedor, mode: "insensitive" } }, select: { id: true } }))) {
      throw new RegraCadastroError(400, "O fornecedor não tem movimentos importados: escolha um da lista.");
    }
    return { fornecedor, centroCustoId, motivo: texto(v.motivo), ativo: v.ativo === undefined ? true : booleano(v.ativo) };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.ReclassificacaoFornecedorUncheckedCreateInput;
    return id
      ? (await db.reclassificacaoFornecedor.update({ where: { id }, data: dados })).id
      : (await db.reclassificacaoFornecedor.create({ data: { ...dados, ordem: (await db.reclassificacaoFornecedor.count()) + 1 } })).id;
  },
  // Como a por conta, não é referenciada: o lançamento guarda o centro que vale, congelado na apuração.
  remover: async (db, id) => void (await db.reclassificacaoFornecedor.delete({ where: { id } })),
};

// --------------------------------------------------------- estrutura da DRE
const estrutura: DefinicaoCadastro = {
  entidade: "estrutura-dre",
  titulo: "Linha da DRE",
  // Os textos do Código e da Descrição no cabeçalho do modal (21/12/2026, base teste 3600, pedido do Adão), e não embaixo dos campos.
  explicacao:
    "O Código é a referência estável nas Metodologias, nas regras e nos relatórios e não muda (ex.: CPP.MOD.REMUNERACOES_CLT: a sigla do grupo, a da atribuição e a descrição com que a linha nasceu). A Descrição é o nome nas telas e nos relatórios e muda a qualquer momento: as regras da apuração acham a linha pelo Código. A alteração fica no log de auditoria, com o antes e o depois.",
  auditoria: "linha_dre",
  criar: true,
  excluir: true,
  // A troca da Atribuição de uma conta muda a atribuição copiada nas contas contábeis (10/12/2026): as competências não apuradas se reclassificam.
  reclassifica: true,
  campos: [
    {
      nome: "codigo",
      rotulo: "Código",
      tipo: "texto",
      obrigatorio: true,
      somenteNaCriacao: true,
    },
    { nome: "ordem", rotulo: "Ordem", tipo: "inteiro", obrigatorio: true },
    { nome: "tipo", rotulo: "Tipo", tipo: "opcao", obrigatorio: true, travaComMovimento: true, opcoes: opcoesFixas([["SECAO", "Seção"], ["ITEM", "Item"], ["SUBTOTAL", "Subtotal"], ["TOTAL", "Total"]]) },
    { nome: "grupo", rotulo: "Grupo", tipo: "texto", obrigatorio: true, travaComMovimento: true },
    { nome: "grupoSigla", rotulo: "Sigla do grupo", tipo: "texto", obrigatorio: true, travaComMovimento: true },
    // A Atribuição muda também com movimentos (10/12/2026, pedido do Adão): nas contas (itens), a troca move a conta entre os subtotais
    // e registra a mudança para os passos guiados (atribuicoesDaEstrutura.ts); a sigla vem da atribuição escolhida.
    {
      nome: "atribuicao",
      rotulo: "Atribuição",
      tipo: "opcao",
      filtradoPor: "grupo",
      ajuda:
        "As do grupo. Numa conta (item), trocar a Atribuição — também com movimentos — move a conta entre os subtotais (sai do de antes e entra no novo, antes de Outros Custos/Despesas), leva a conta para o bloco novo (se a Ordem não for trocada junto) e atualiza a atribuição das contas contábeis dela; as competências apuradas e os cenários com valores nela vão para as Pendências.",
      opcoes: async (db) => {
        const ls = await db.linhaDRE.findMany({ where: { atribuicao: { not: null } }, select: { grupo: true, atribuicao: true, atribuicaoSigla: true, codigo: true }, orderBy: { ordem: "asc" } });
        const porNome = new Map<string, { sigla: string | null; grupos: Set<string> }>();
        for (const l of ls) {
          const x = porNome.get(l.atribuicao!) ?? { sigla: null, grupos: new Set<string>() };
          if (!x.sigla && l.codigo.split(".").length >= 3) x.sigla = l.atribuicaoSigla;
          x.grupos.add(l.grupo);
          porNome.set(l.atribuicao!, x);
        }
        return [...porNome].map(([nome, x]) => ({ valor: nome, rotulo: x.sigla ? `${nome} (${x.sigla})` : nome, grupos: [...x.grupos] }));
      },
    },
    { nome: "atribuicaoSigla", rotulo: "Sigla da atribuição", tipo: "texto", derivado: true },
    {
      nome: "descricao",
      rotulo: "Descrição",
      tipo: "texto",
      obrigatorio: true,
      // Livre desde 25/11/2026 (pedido do Adão): as regras acham a linha pela descrição de origem, no fim do Código.
    },
    // A Metodologia (21/12/2026, base teste 3600, pedido do Adão: no lugar da Expressão, como a dos Indicadores e as linhas dos Rateios):
    // as linhas da DRE do exercício (menos as seções), na ordem da estrutura, com a sigla do grupo, a da atribuição e o tipo.
    {
      nome: "expressao",
      rotulo: "Metodologia",
      rotuloColuna: "Metodologia",
      tipo: "metodologia",
      ajuda:
        "Subtotal e total: as linhas que a linha soma ou subtrai. O subtotal novo pode nascer sem Metodologia (valor zero) e receber as linhas arrastando-as para dentro dele na tabela; o total precisa dela. Item e seção não têm: o valor vem das contas.",
      opcoes: async (db) =>
        (await db.linhaDRE.findMany({ where: { ativo: true, tipo: { not: "SECAO" } }, orderBy: { ordem: "asc" }, select: { codigo: true, descricao: true, grupoSigla: true, atribuicaoSigla: true, tipo: true } })).map((l) => ({
          valor: l.codigo,
          rotulo: l.descricao,
          grupos: [l.grupoSigla, l.atribuicaoSigla ?? "", l.tipo],
        })),
    },
    {
      nome: "unidades",
      rotulo: "Unidades em que aparece",
      tipo: "multipla",
      travaComMovimento: true,
      opcoes: async (db) => (await db.unidadeNegocio.findMany({ orderBy: { codigo: "asc" } })).map((u) => ({ valor: String(u.codigo), rotulo: u.nome })),
    },
    { nome: "definicao", rotulo: "O que a linha significa", tipo: "texto" },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  async listar(db, busca) {
    const ls = await db.linhaDRE.findMany({ orderBy: { ordem: "asc" }, include: { unidades: { select: { unidadeNegocio: { select: { codigo: true } } } } } });
    return ls.filter((l) => contem(busca, l.codigo, l.descricao, l.grupo, l.atribuicao)).map(({ unidades, ...l }) => ({ ...l, unidades: unidades.map((u) => String(u.unidadeNegocio.codigo)) }));
  },
  async ler(db, id) {
    const l = await db.linhaDRE.findUnique({ where: { id }, include: { unidades: { select: { unidadeNegocio: { select: { codigo: true } } } } } });
    return l ? { ...l, unidades: l.unidades.map((u) => String(u.unidadeNegocio.codigo)) } : null;
  },
  async preparar(db, v, id) {
    const codigo = exigir(v.codigo, "O código").toUpperCase();
    const outra = await db.linhaDRE.findFirst({ where: { codigo }, select: { id: true } });
    if (outra && outra.id !== id) throw new RegraCadastroError(409, `Já existe uma linha com o código ${codigo}.`);
    const tipo = exigir(v.tipo, "O tipo");
    if (!["SECAO", "ITEM", "SUBTOTAL", "TOTAL"].includes(tipo)) throw new RegraCadastroError(400, "Tipo inválido.");
    const expressao = texto(v.expressao);
    const ativo = v.ativo === undefined ? true : booleano(v.ativo);
    // O Subtotal sem Composição (21/12/2026, base teste 3600, pedido do Adão: "faça o Novo aceitar Subtotal sem Composição"): nasce
    // vazio, com valor zero, e recebe as linhas pelo arrastar; na edição, fica vazio enquanto ainda não somou nada (o que já soma não
    // se esvazia pela edição). O Total precisa da Composição.
    if (tipo === "TOTAL" && !expressao) throw new RegraCadastroError(400, "O total precisa da Metodologia.");
    if (tipo === "SUBTOTAL" && !expressao && id && (await db.linhaDRE.findUnique({ where: { id }, select: { expressao: true } }))?.expressao) {
      throw new RegraCadastroError(400, "Este subtotal já soma outras linhas: a Metodologia não fica vazia. Para tirar linhas dele, arraste-as para outra soma.");
    }
    if ((tipo === "ITEM" || tipo === "SECAO") && expressao) throw new RegraCadastroError(400, "Item e seção não têm Metodologia: o valor vem das contas.");
    if (expressao) await validarExpressao(db, codigo, expressao);
    if (id && !ativo) await validarInativacao(db, id, codigo);
    const unidades = Array.isArray(v.unidades) ? v.unidades.map(String) : [];
    const grupo = exigir(v.grupo, "O grupo");
    const ordem = inteiro(v.ordem, "A ordem", true);
    // A Atribuição (10/12/2026): uma das do grupo, com a sigla dela; a de antes fica só se o grupo não a conhece (a carga da planilha).
    const atribuicao = texto(v.atribuicao);
    const antes = id ? await db.linhaDRE.findUnique({ where: { id }, select: { tipo: true, atribuicao: true, atribuicaoSigla: true, ordem: true } }) : null;
    const siglas = await atribuicoesDoGrupo(db, grupo);
    if (atribuicao && !siglas.has(atribuicao) && atribuicao !== antes?.atribuicao) {
      throw new RegraCadastroError(400, `O grupo ${grupo} não tem a atribuição ${atribuicao}: escolha uma das dele (${[...siglas.keys()].join(", ") || "nenhuma"}).`);
    }
    const atribuicaoSigla = atribuicao ? (siglas.get(atribuicao) || (atribuicao === antes?.atribuicao ? antes.atribuicaoSigla : null)) : null;
    // A troca numa conta (item) com a linha gravada: o plano (os subtotais, a posição e o registro); nas outras linhas, só sem movimentos.
    let mudanca: { plano: PlanoDaMudanca; mover: boolean } | undefined;
    if (id && antes && atribuicao !== antes.atribuicao) {
      if (tipo === "ITEM" && antes.tipo === "ITEM" && atribuicao) {
        try {
          mudanca = { plano: await planoDaMudanca(db, id, atribuicao), mover: ordem === antes.ordem };
        } catch (e) {
          if (e instanceof RegraMudancaError) throw new RegraCadastroError(e.status === 403 ? 400 : e.status, e.message);
          throw e;
        }
      } else if (await this.movimentos!(db, id)) {
        throw new RegraCadastroError(409, "Com movimentos, só a Atribuição das contas (itens) muda; a dos subtotais, das seções e dos totais fica.");
      }
    }
    return {
      codigo,
      ordem,
      tipo,
      grupo,
      grupoSigla: exigir(v.grupoSigla, "A sigla do grupo"),
      atribuicao,
      atribuicaoSigla,
      descricao: exigir(v.descricao, "A descrição"),
      expressao,
      definicao: texto(v.definicao),
      ativo,
      unidades,
      ...(mudanca ? { mudanca } : {}),
    };
  },
  async gravar(db, d, id, quem) {
    const { unidades, mudanca, ...dados } = d as { unidades: string[]; mudanca?: { plano: PlanoDaMudanca; mover: boolean } } & Prisma.LinhaDREUncheckedCreateInput;
    const ids = (await db.unidadeNegocio.findMany({ where: { codigo: { in: unidades.map(Number) } }, select: { id: true } })).map((u) => u.id);
    return db.$transaction(async (tx) => {
      const linha = id ? await tx.linhaDRE.update({ where: { id }, data: dados }) : await tx.linhaDRE.create({ data: dados });
      await tx.linhaDREUnidade.deleteMany({ where: { linhaDREId: linha.id } });
      if (ids.length) await tx.linhaDREUnidade.createMany({ data: ids.map((unidadeNegocioId) => ({ linhaDREId: linha.id, unidadeNegocioId })) });
      // A troca da Atribuição de uma conta (10/12/2026): os subtotais, a posição, as contas contábeis e o registro.
      if (mudanca) return { id: linha.id, aviso: await aplicarMudanca(tx, mudanca.plano, mudanca.mover, quem) };
      // A Ordem pedida numa posição ocupada (10/12/2026): as linhas de baixo descem.
      await porNaOrdem(tx, linha.id, linha.ordem);
      // A conta nova entra na soma do subtotal da atribuição dela (10/12/2026), se ele for uma soma simples.
      const subtotal = !id ? await incluirNoSubtotal(tx, linha.id) : null;
      return subtotal ? { id: linha.id, aviso: `A conta entrou na soma do subtotal ${subtotal}.` } : linha.id;
    }, { timeout: 120_000 });
  },
  async movimentos(db, id) {
    const [contasN, resultados, manuais, lancamentos] = await Promise.all([
      db.contaResultado.count({ where: { linhaDREId: id } }),
      db.resultadoApurado.count({ where: { linhaDREId: id } }),
      db.lancamentoManual.count({ where: { linhaDREId: id } }),
      db.lancamentoContabil.count({ where: { linhaDREId: id } }),
    ]);
    return contasN + resultados + manuais + lancamentos > 0
      ? `A linha tem ${contasN} ${plural(contasN, "conta vinculada", "contas vinculadas")}, ${lancamentos} ${plural(lancamentos, "lançamento", "lançamentos")} do Cubo Contábil, ${manuais} ${plural(manuais, "manual", "manuais")} e ${resultados} ${plural(resultados, "valor apurado", "valores apurados")}.`
      : null;
  },
  async impedimentoExclusao(db, id) {
    const l = await db.linhaDRE.findUniqueOrThrow({ where: { id }, select: { codigo: true } });
    const [contasN, resultados, manuais, lancamentos] = await Promise.all([
      db.contaResultado.count({ where: { linhaDREId: id } }),
      db.resultadoApurado.count({ where: { linhaDREId: id } }),
      db.lancamentoManual.count({ where: { linhaDREId: id } }),
      db.lancamentoContabil.count({ where: { linhaDREId: id } }),
    ]);
    const referencias = await quemReferencia(db, l.codigo);
    if (contasN + resultados + manuais + lancamentos + referencias.length > 0) {
      return `A linha é usada (${contasN} ${plural(contasN, "conta", "contas")}, ${lancamentos + manuais} ${plural(lancamentos + manuais, "lançamento", "lançamentos")}, ${resultados} ${plural(resultados, "valor apurado", "valores apurados")}${referencias.length ? `, nas Metodologias de ${referencias.join(", ")}` : ""}): inative-a em vez de excluir.`;
    }
    return null;
  },
  remover: async (db, id) => void (await db.linhaDRE.delete({ where: { id } })),
  // Arrastar as linhas da tabela (18/12/2026, base teste 3600, pedido do Adão: como os Indicadores): a ordem nova de todas as linhas do
  // exercício, da primeira à última, com a Ordem 1, 2, 3… A Ordem é só a posição na DRE: as somas seguem as expressões.
  async reordenar(db, ids) {
    const ls = await db.linhaDRE.findMany({ select: { id: true, codigo: true, ordem: true } });
    const porId = new Map(ls.map((l) => [l.id, l]));
    if (new Set(ids).size !== ids.length || ids.some((id) => !porId.has(id))) throw new RegraCadastroError(400, "Ordem inválida: linha repetida ou fora da Estrutura da DRE.");
    if (ids.length !== ls.length) throw new RegraCadastroError(409, "A lista mudou desde que a tela foi aberta: recarregue e arraste de novo.");
    const movidas: string[] = [];
    for (const [k, id] of ids.entries()) {
      const l = porId.get(id)!;
      if (l.ordem === k + 1) continue;
      await db.linhaDRE.update({ where: { id }, data: { ordem: k + 1 } });
      movidas.push(`${l.codigo}: ${l.ordem} → ${k + 1}`);
    }
    return { linhas: movidas };
  },
};

/** As linhas ativas cuja expressão cita o código. */
async function quemReferencia(db: Db, codigo: string) {
  const ls = await db.linhaDRE.findMany({ where: { expressao: { not: null }, ativo: true }, select: { codigo: true, expressao: true } });
  return ls.filter((l) => codigosDaExpressao(l.expressao!).includes(codigo)).map((l) => l.codigo);
}

/** A Metodologia (a expressão) precisa ser válida, citar só linhas ativas existentes e não fechar ciclo. */
async function validarExpressao(db: Db, codigo: string, expressao: string) {
  let citados: string[];
  try {
    avaliarExpressao(expressao, () => new Decimal(0)); // a sintaxe
    citados = codigosDaExpressao(expressao);
  } catch (e) {
    // A mensagem com o nome da tela (21/12/2026, base teste 3600: a Metodologia, no lugar da Expressão).
    const m = (e as Error).message;
    throw new RegraCadastroError(400, /^Expressão inválida/.test(m) ? m.replace(/^Expressão inválida/, "Metodologia inválida") : `Metodologia inválida: ${m}`);
  }
  if (citados.length === 0) throw new RegraCadastroError(400, "A Metodologia não cita nenhuma linha.");
  const linhas = await db.linhaDRE.findMany({ select: { codigo: true, expressao: true, ativo: true } });
  const porCodigo = new Map(linhas.map((l) => [l.codigo, l]));
  const faltam = citados.filter((c) => !porCodigo.get(c)?.ativo);
  if (faltam.length) throw new RegraCadastroError(400, `A Metodologia cita ${plural(faltam.length, "linha inexistente ou inativa", "linhas inexistentes ou inativas")}: ${faltam.join(", ")}.`);
  // Ciclo: a partir das linhas citadas, alguma chega de volta a esta?
  const grafo = new Map(linhas.map((l) => [l.codigo, l.expressao ? codigosDaExpressao(l.expressao) : []]));
  grafo.set(codigo, citados);
  const visitados = new Set<string>();
  const caminho: string[] = [];
  const temCiclo = (c: string): boolean => {
    if (c === codigo && caminho.length > 0) return true;
    if (visitados.has(c)) return false;
    visitados.add(c);
    caminho.push(c);
    for (const p of grafo.get(c) ?? []) if (temCiclo(p)) return true;
    caminho.pop();
    return false;
  };
  for (const c of citados) {
    caminho.length = 0;
    caminho.push(codigo);
    visitados.clear();
    if (temCiclo(c)) throw new RegraCadastroError(400, `A Metodologia é circular: ${[...caminho, codigo].join(" → ")}.`);
  }
}

/** Inativar exige que nenhuma linha ativa a cite e que nenhuma competência fechada a tenha apurada (RF003). */
async function validarInativacao(db: Db, id: string, codigo: string) {
  const referencias = await quemReferencia(db, codigo);
  if (referencias.length) throw new RegraCadastroError(409, `A linha é citada nas Metodologias de ${referencias.join(", ")}: ajuste-as antes de inativá-la.`);
  const fechadas = await db.resultadoApurado.findMany({ where: { linhaDREId: id, competencia: { status: "FECHADA" } }, select: { competencia: { select: { ano: true, mes: true } } }, distinct: ["competenciaId"] });
  if (fechadas.length) {
    throw new RegraCadastroError(
      409,
      `A linha tem valores apurados em competência fechada (${fechadas.map((f) => `${String(f.competencia.mes).padStart(2, "0")}/${f.competencia.ano}`).join(", ")}): a estrutura de competência fechada não muda.`,
    );
  }
}

// ------------------------------------------------------- unidades de negócio
const unidades: DefinicaoCadastro = {
  entidade: "unidades",
  titulo: "Unidade de negócio",
  auditoria: "unidade_negocio",
  // As seis unidades de 1 a 6 (27/11/2026: a 6, Extra-Operacional) são apuradas cada uma por uma regra própria. O Tipo saiu do cadastro (09/10/2026): a unidade é
  // identificada pelo código, também na carga da Estrutura da DRE (as abas Realizado (…), desde 25/11/2026), e o Nome muda a
  // qualquer momento (25/11/2026, pedido do Adão; as telas o leem de nomesDasUnidades.ts). Desde 24/11/2026 (pedido do Adão), com
  // o Novo: a unidade nova recebe o próximo código e fica fora da DRE (a apuração, os Resultados e os cenários calculam só as de 1
  // a 5) até ganhar a regra dela — o aviso ao criar diz isso.
  criar: true,
  excluir: false,
  campos: [
    { nome: "ordem", rotulo: "Ordem", tipo: "inteiro", estreita: true },
    { nome: "codigo", rotulo: "Código", tipo: "inteiro", derivado: true, estreita: true },
    {
      nome: "nome",
      rotulo: "Nome",
      tipo: "texto",
      obrigatorio: true,
      ajuda: "O nome nas telas, nos relatórios e nas exportações; muda a qualquer momento. As regras da apuração usam o Código.",
    },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  listar: async (db) => db.unidadeNegocio.findMany({ orderBy: { codigo: "asc" } }),
  async movimentos(db, id) {
    const u = await db.unidadeNegocio.findUnique({
      where: { id },
      select: { _count: { select: { resultadosApurados: true, receitasPrevias: true, volumesOperacionais: true, projetos: true, producoes: true, expedicoes: true, montagens: true, acompanhamentos: true, medicoes: true, devolucoes: true, saidas: true } } },
    });
    const n = u ? Object.values(u._count).reduce((s, x) => s + x, 0) : 0;
    return n ? `A unidade tem ${n} ${plural(n, "registro", "registros")} nas listas, nos rateios, na receita prévia e na DRE apurada.` : null;
  },
  ler: (db, id) => db.unidadeNegocio.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const nome = exigir(v.nome, "O nome");
    // Dois nomes iguais (sem diferença de maiúsculas e acentos) se confundiriam nas telas e nas planilhas que citam a unidade pelo nome.
    const outra = (await db.unidadeNegocio.findMany({ select: { id: true, nome: true } })).find((u) => u.id !== id && nomeComparavel(u.nome) === nomeComparavel(nome));
    if (outra) throw new RegraCadastroError(409, `Já existe a unidade ${outra.nome}.`);
    return { nome, ordem: inteiro(v.ordem, "A ordem") ?? 0, ativo: v.ativo === undefined ? true : booleano(v.ativo) };
  },
  async gravar(db, d, id) {
    if (id) {
      const gravada = await db.unidadeNegocio.update({ where: { id }, data: d as Prisma.UnidadeNegocioUpdateInput });
      // O nome novo já nas telas e nos relatórios (25/11/2026).
      await carregarNomesDasUnidades();
      return gravada.id;
    }
    // A unidade nova (24/11/2026): o próximo código e, sem a ordem, a última posição.
    const dados = d as { nome: string; ordem: number; ativo: boolean };
    const [maiores, comRegra] = await Promise.all([
      db.unidadeNegocio.aggregate({ _max: { codigo: true, ordem: true } }),
      db.unidadeNegocio.findMany({ where: { codigo: { in: [1, 2, 3, 4, 5, 6, 7] } }, orderBy: { codigo: "asc" }, select: { nome: true } }),
    ]);
    const codigo = (maiores._max.codigo ?? 0) + 1;
    const criada = await db.unidadeNegocio.create({ data: { ...dados, codigo, ordem: dados.ordem || (maiores._max.ordem ?? 0) + 1, exercicio: await exercicioAtual() } });
    await carregarNomesDasUnidades();
    return {
      id: criada.id,
      aviso: `A unidade ${criada.nome} foi incluída com o código ${codigo}. A apuração, os Resultados e os cenários calculam só as unidades com regra própria (${comRegra.map((u) => u.nome).join(", ")}): a unidade nova fica fora da DRE até ganhar a regra dela. Nos cenários analíticos, ela entra pelo Trazer Novos dos Cadastros Gerais.`,
    };
  },
};

// ---------------------------------------------------------------------- linhas
/**
 * As linhas por unidade (10/10/2026): os produtos (Estrutura, Alveolares, Estacas; a Metalúrgica, inativa desde 26/10/2026) na Matriz ou na Filial
 * e as linhas de obra (Montagem, Fundação, Capeamento…) em Serviços. É o cadastro que as Listas usam: elas acham a
 * linha pelo Código ou pelo Nome (o texto das planilhas, em maiúsculas). O Código nasce do Nome na criação e não muda
 * (25/11/2026): o Nome se edita a qualquer momento. As linhas de faturamento (das medições) ficam fora da tela.
 */
const UNIDADES_DAS_LINHAS = [1, 2, 3];
const tipoDaLinha = (codigoUnidade: number) => (codigoUnidade === 3 ? "OBRA" : "PRODUTO");
/** As unidades de medida das linhas (12/10/2026), para os Cenários Analíticos. */
const UNIDADES_DE_MEDIDA = ["m³", "m³ e pistas", "kg", "m", "m²", "dia", "%"];
function unidadeDeMedida(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  const u = String(v);
  if (!UNIDADES_DE_MEDIDA.includes(u)) throw new RegraCadastroError(400, `Unidade de medida inválida: ${u}. Use ${UNIDADES_DE_MEDIDA.join(", ")}.`);
  return u;
}

const linhas: DefinicaoCadastro = {
  entidade: "linhas",
  titulo: "Linha",
  auditoria: "linha",
  criar: true,
  excluir: true,
  campos: [
    { nome: "ordem", rotulo: "Ordem", tipo: "inteiro", estreita: true },
    {
      nome: "unidadeNegocioId",
      rotulo: "Unidade",
      tipo: "opcao",
      obrigatorio: true,
      ajuda: "Matriz ou Filial para os produtos; Serviços para as linhas de obra.",
      travaComMovimento: true,
      opcoes: async (db) =>
        (await db.unidadeNegocio.findMany({ where: { codigo: { in: UNIDADES_DAS_LINHAS } }, orderBy: { codigo: "asc" } })).map((u) => ({ valor: u.id, rotulo: u.nome })),
    },
    {
      nome: "nome",
      rotulo: "Linha",
      tipo: "texto",
      obrigatorio: true,
      ajuda: "O nome nas telas; muda a qualquer momento. As planilhas das Listas citam a linha pelo nome ou pelo Código (sem diferença de maiúsculas).",
    },
    {
      nome: "codigo",
      rotulo: "Código",
      tipo: "texto",
      derivado: true,
      estreita: true,
      ajuda: "Nasce do nome, em maiúsculas, e não muda: a chave das listas, do estoque, da receita prévia e das premissas dos cenários.",
    },
    {
      nome: "unidadeMedida",
      rotulo: "Und. de Medida",
      tipo: "opcao",
      ajuda: "Em que se mede a linha (para os Cenários Analíticos).",
      opcoes: async () => UNIDADES_DE_MEDIDA.map((u) => ({ valor: u, rotulo: u })),
    },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  listar: async (db, busca) =>
    (
      await db.linha.findMany({
        where: { tipo: { in: ["PRODUTO", "OBRA"] } },
        include: { unidadeNegocio: { select: { codigo: true, nome: true } } },
        orderBy: { ordem: "asc" },
      })
    )
      .sort((a, b) => (a.unidadeNegocio?.codigo ?? 9) - (b.unidadeNegocio?.codigo ?? 9) || a.ordem - b.ordem)
      .filter((l) => contem(busca, l.nome, l.codigo, l.unidadeNegocio?.nome))
      .map(({ unidadeNegocio: _u, ...l }) => l),
  ler: (db, id) => db.linha.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const unidade = await db.unidadeNegocio.findUnique({ where: { id: exigir(v.unidadeNegocioId, "A unidade") } });
    if (!unidade || !UNIDADES_DAS_LINHAS.includes(unidade.codigo)) throw new RegraCadastroError(400, "A unidade precisa ser Matriz, Filial ou Serviços.");
    const nome = exigir(v.nome, "A linha");
    const tipo = tipoDaLinha(unidade.codigo);
    const atual = id ? await db.linha.findUnique({ where: { id }, select: { tipo: true, codigo: true } }) : null;
    if (id) {
      if (!atual) throw new RegraCadastroError(404, "Linha não encontrada.");
      // O tipo (produto ou obra) vem da unidade e faz parte da chave com que as telas acham a linha: não muda.
      if (atual.tipo !== tipo) {
        throw new RegraCadastroError(400, atual.tipo === "OBRA" ? "Linha de obra fica em Serviços." : "Linha de produto fica na Matriz ou na Filial.");
      }
    }
    // O Código nasce do Nome na criação, em maiúsculas, e não muda depois (25/11/2026, pedido do Adão: os nomes dos cadastros
    // mudam a qualquer momento): as regras, a receita prévia, o estoque e as premissas dos cenários acham a linha por ele.
    const codigo = atual ? atual.codigo : chaveDaLinha(nome);
    const chave = chaveDaLinha(nome);
    const outras = (await db.linha.findMany({ where: { tipo }, select: { id: true, nome: true, codigo: true } })).filter((l) => l.id !== id);
    const mesmoNome = outras.find((l) => chaveDaLinha(l.nome) === chave);
    if (mesmoNome) throw new RegraCadastroError(409, `Já existe a linha ${mesmoNome.nome}.`);
    // As planilhas citam a linha pelo Código ou pelo Nome: o nome não pode ser o código de outra linha.
    const doCodigo = outras.find((l) => chaveDaLinha(l.codigo) === chave);
    if (doCodigo) throw new RegraCadastroError(409, `${chave} é o código da linha ${doCodigo.nome} (as planilhas citam a linha pelo código): escolha outro nome.`);
    return {
      tipo,
      codigo,
      nome,
      unidadeNegocioId: unidade.id,
      ordem: inteiro(v.ordem, "A ordem") ?? undefined,
      ativo: v.ativo === undefined ? true : booleano(v.ativo),
      unidadeMedida: unidadeDeMedida(v.unidadeMedida),
    };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.LinhaUncheckedCreateInput;
    if (id) {
      const { tipo: _t, ...editaveis } = dados;
      return (await db.linha.update({ where: { id }, data: editaveis })).id;
    }
    return (await db.linha.create({ data: { ...dados, ordem: dados.ordem ?? (await db.linha.count({ where: { tipo: { in: ["PRODUTO", "OBRA"] } } })) + 1 } })).id;
  },
  async movimentos(db, id) {
    const l = await db.linha.findUnique({
      where: { id },
      select: {
        _count: {
          select: {
            obras: true, precosContrato: true, estoqueSaldos: true, estoqueIniciais: true, projetos: true, producoes: true,
            producoesPista: true, producoesArmadura: true, producoesMetalurgia: true, expedicoes: true, montagens: true,
            acompanhamentos: true, medicoes: true, devolucoes: true, saidas: true,
          },
        },
      },
    });
    const n = l ? Object.values(l._count).reduce((s, x) => s + x, 0) : 0;
    return n ? `A linha está em ${n} ${plural(n, "registro", "registros")} das listas, do estoque, dos preços ou das obras.` : null;
  },
  async impedimentoExclusao(db, id) {
    const m = await this.movimentos!(db, id);
    if (m) return `${m} Inative-a em vez de excluir.`;
    // As linhas dos Fixos das Regras de Rateio (02/12/2026) não travam o nome, mas a exclusão, sim.
    const n = await db.rateioItem.count({ where: { linhaId: id } });
    if (n) return `A linha está em ${n} ${plural(n, "regra", "regras")} de rateio do tipo Fixo (Regras de Rateio ou Rateios sem Tarefa): passe o percentual dela a outra linha antes.`;
    // Os percentuais por linha dos rateios fixos (26/10/2026).
    const fixos = await db.regraRateioLinha.count({ where: { linhaId: id } });
    if (fixos) return `A linha está nos percentuais por linha de ${fixos} ${plural(fixos, "regra", "regras")} de rateio fixo (Regras de Rateio): passe o percentual dela a outra linha antes.`;
    // As Regras de Rateio dos cenários analíticos (03/12/2026): os itens do Fixo e os percentuais por linha das chaves.
    const [nosItens, nasChaves] = await Promise.all([db.cenarioRateioItem.count({ where: { linhaId: id } }), db.cenarioRegraRateioLinha.count({ where: { linhaId: id } })]);
    if (nosItens + nasChaves)
      return `A linha está em ${nosItens + nasChaves} ${plural(nosItens + nasChaves, "item", "itens")} das Regras de Rateio dos cenários analíticos (Configurações / Regras de Rateio): passe o percentual dela a outra linha nos cenários antes, ou inative-a.`;
    // Os resultados gravados pela etapa Linhas da apuração (26/10/2026).
    const r = await db.resultadoLinha.groupBy({ by: ["competenciaId"], where: { linhaId: id } });
    return r.length ? `A linha tem resultados gravados em ${r.length} ${plural(r.length, "competência", "competências")} (a etapa Linhas): inative-a em vez de excluir.` : null;
  },
  remover: async (db, id) => void (await db.linha.delete({ where: { id } })),
};

// --------------------------------------------------------- estrutura dos indicadores
/**
 * A Estrutura dos Indicadores (11/10/2026): os indicadores de resultado, com a fórmula (Metodologia) que os calcula —
 * itens da DRE (qualquer linha, por unidade), totalizadores das Listas, indicadores do Comercial e do Administrativo,
 * metas do orçamento e (23/10/2026) outros indicadores do cadastro, com + − × ÷ e parênteses. O nome identifica o
 * indicador nas metas importadas, nos valores digitados, no Painel de Bordo e na Metodologia de outros indicadores: com
 * eles, não muda.
 */
// Os grupos (Produção, Serviços, Logística, Técnico, Comercial, Administrativo, Geral e GME) deram lugar aos departamentos em
// 07/12/2026 (a Reformulação dos Indicadores): a coluna grupo guarda o nome do departamento.
const SENTIDOS: Array<[string, string]> = [["↑", "↑ Maior, melhor"], ["↓", "↓ Menor, melhor"], ["=", "= Acompanhamento"], ["-", "- Sem sentido"]];
// As unidades que as telas sabem mostrar (formatação dos valores). R$ M e R$ K (22/10/2026): o valor em R$ mostrado em
// milhões ou em milhares, com uma casa, como nos cards do Painel de Bordo.
const UNIDADES_DE_INDICADOR: Array<[string, string]> = [
  ["%", "%"],
  ["R$", "R$"],
  ["R$ M", "R$ em Milhões (M)"],
  ["R$ K", "R$ em Milhares (K)"],
  ["R$/m³", "R$/m³"],
  // O R$/kg e o kg (17/12/2026, pedido do Adão): o valor por kg e o peso, como a Produção da Metalurgia.
  ["R$/kg", "R$/kg"],
  // O R$/dia (07/12/2026, a Reformulação dos Indicadores): os Custos Operacionais, indicadores de Precificação.
  ["R$/dia", "R$/dia"],
  ["R$ (K)/colab.", "R$ (K)/colab."],
  ["m³", "m³"],
  ["kg", "kg"],
  ["m³/colab.", "m³/colab."],
  ["pistas", "pistas"],
  ["colab.", "colab."],
  ["ocorr.", "ocorr."],
];
// FORMULA (23/10/2026): o acumulado de janeiro até o mês por uma fórmula própria (a Fórmula do Acumulado), gravada na
// coluna peso — que nos outros modos é o Peso da Média ou fica vazia —, para não mudar o banco.
// As casas do Percentual sob o Valor (07/12/2026; antes, do cadastro do Painel de Bordo).
const CASAS_DO_PERCENTUAL: Array<[string, string]> = [
  ["1", "1 casa (48,4%)"],
  ["2", "2 casas (4,84%)"],
];
const MODOS_DO_ACUMULADO: Array<[string, string]> = [
  ["SOMA", "Soma dos meses"],
  ["MEDIA_PONDERADA", "Média ponderada"],
  ["ULTIMO", "Último mês"],
  ["FORMULA", "Fórmula do acumulado"],
  ["SISTEMA", "Cálculo do sistema"],
];

/** Os centros de custo do item Quadro de Lotação (09/11/2026): os ativos com o código RM, pelo código. */
const centrosDoQuadro = (db: Db) =>
  db.centroCusto.findMany({ where: { ativo: true, codigoRM: { not: null } }, orderBy: { codigoRM: "asc" }, select: { codigoRM: true, nomeRM: true } });

/** Os itens que a fórmula pode usar (as opções do montador): valor "TIPO|chave", grupo pelo tipo do item. */
async function itensDaFormula(db: Db): Promise<Opcao[]> {
  // O CSM e o CSC somados nas linhas do CS (17/12/2026, pedido do Adão: como nos DREs).
  const linhas = linhasComOCS(
    await db.linhaDRE.findMany({ where: { tipo: { not: "SECAO" }, ativo: true }, orderBy: { ordem: "asc" }, select: { codigo: true, descricao: true, grupo: true, grupoSigla: true, atribuicaoSigla: true, tipo: true } }),
  );
  const indicadores = await db.indicadorEstrutura.findMany({
    orderBy: [{ tipo: "asc" }, { grupo: "asc" }, { ordem: "asc" }],
    select: { nome: true, grupo: true, ativo: true, tipo: true, numero: true, formula: true, modo: true },
  });
  // As listas das abas Comercial e Administrativo das Listas (07/12/2026): os indicadores com o valor registrado no mês desses
  // departamentos (os mesmos que as abas mostram para digitar), como itens das Listas Operacionais.
  const dasAbasDasListas = indicadores.filter((i) => i.ativo && ehDaAbaDasListas(i));
  const nomes = indicadores.map((i) => i.nome);
  const centros = await centrosDoQuadro(db);
  const tiposDeMovimentacao = await db.colaboradorTipoMovimentacao.findMany({ orderBy: [{ ordem: "asc" }, { nome: "asc" }], select: { nome: true } });
  return [
    // No CP e no CS, a sigla da atribuição entre o grupo e a descrição (17/12/2026): rotuloDaLinhaNaFormula.
    ...linhas.map((l) => ({ valor: `DRE|${l.codigo}`, rotulo: rotuloDaLinhaNaFormula(l), grupos: ["DRE"] })),
    // A DRE (Linhas) e a DRE (Centros de Custo) (16/12/2026): as linhas da DRE das abas Linhas e Centros de Custo dos Resultados do
    // mês e, para escolher antes, as linhas de negócio e os agrupamentos de centros.
    ...(await opcoesDaDREDasAbas(db)),
    // As Listas Operacionais (07/12/2026; antes, Totalizador das Listas): os totalizadores das listas de rateio, as listas das abas
    // Comercial e Administrativo (o indicador da lista) e os totais da aba Quadro de Lotação.
    ...TOTALIZADORES_DAS_LISTAS.map((t) => ({ valor: `LISTA|${t.codigo}`, rotulo: t.rotulo, grupos: ["LISTA"] })),
    ...dasAbasDasListas.map((i) => ({ valor: `INDICADOR|${i.nome}`, rotulo: `${i.grupo} › ${i.nome}`, grupos: ["LISTA"] })),
    // O "Comercial e Administrativo" saiu do montador em 06/11/2026: as opções ficam só para mostrar os itens já gravados.
    ...[...INDICADORES_DAS_LISTAS].map((n) => ({ valor: `IND|${n}`, rotulo: n, grupos: ["IND"] })),
    // A marca ACUMULAVEL (23/10/2026): o montador oferece o Período (No Mês ou Acumulado no Ano) nas metas e nos indicadores.
    ...nomes.map((n) => ({ valor: `META|${n}`, rotulo: n, grupos: ["META", "ACUMULAVEL"] })),
    // Os outros indicadores do cadastro (23/10/2026; o Outro Indicador desde 07/12/2026), de todas as abas, com o tipo e o departamento
    // antes; o próprio, o cadastro recusa.
    ...indicadores
      .filter((i) => i.ativo)
      .map((i) => ({ valor: `INDICADOR|${i.nome}`, rotulo: `${ehTipoDeIndicador(i.tipo) ? ROTULO_DO_TIPO[i.tipo] : i.tipo} › ${i.grupo} › ${i.nome}`, grupos: ["INDICADOR", "ACUMULAVEL"] })),
    // O Quadro de Lotação (09/11/2026): por Departamento (com a Atribuição no montador: Geral, Direto ou Indireto) ou por
    // Centro de Custo. O valor do departamento é "QL|DEP|<código>"; o montador acrescenta a atribuição ao inserir.
    ...DEPARTAMENTOS_DO_QUADRO.map(([codigo, nome]) => ({ valor: `QL|DEP|${codigo}`, rotulo: nome, grupos: ["QL", "QL_DEP"] })),
    ...centros.map((c) => ({ valor: `QL|CC|${c.codigoRM}`, rotulo: `${c.codigoRM} · ${c.nomeRM}`, grupos: ["QL", "QL_CC"] })),
    // Os Movimentos do QL (06/11/2026): as movimentações aprovadas do mês de cada tipo e, desde 09/11/2026, todas as de uma contagem.
    { valor: "MQL|#POSITIVA", rotulo: rotuloDoMovimento("#POSITIVA"), grupos: ["MQL"] },
    { valor: "MQL|#NEGATIVA", rotulo: rotuloDoMovimento("#NEGATIVA"), grupos: ["MQL"] },
    ...tiposDeMovimentacao.map((t) => ({ valor: `MQL|${t.nome}`, rotulo: t.nome, grupos: ["MQL"] })),
    // O Valor Registrado (09/11/2026): o valor do mês com o nome do próprio indicador (importado, digitado ou apurado).
    { valor: "REGISTRADO|", rotulo: ROTULO_DO_REGISTRADO, grupos: ["REGISTRADO"] },
  ];
}

/**
 * Recusa a Metodologia (ou o Peso da Média) que faz um ciclo pelos indicadores que usa (23/10/2026): o indicador que
 * usa, direta ou indiretamente, a si mesmo. `id`: o indicador editado (o gravado dele sai da conta).
 */
async function exigirSemCiclo(db: Db, id: string | null, nome: string, formula: string | null, peso: string | null) {
  const gravados = await db.indicadorEstrutura.findMany({ select: { id: true, nome: true, formula: true, peso: true } });
  // As fórmulas gravadas pelo ID (25/11/2026), com os nomes atuais.
  const { nomePorId } = mapasDosIndicadores(gravados);
  const outros = gravados.map((o) => comNomesNasFormulas(o, nomePorId));
  const usa = new Map(outros.filter((o) => o.id !== id).map((o) => [o.nome, [...indicadoresDaFormula(o.formula), ...indicadoresDaFormula(o.peso)]]));
  usa.set(nome, [...indicadoresDaFormula(formula), ...indicadoresDaFormula(peso)]);
  const vistos = new Set<string>();
  const caminho = (de: string): string[] | null => {
    for (const p of usa.get(de) ?? []) {
      if (p === nome) return [de];
      if (vistos.has(p)) continue;
      vistos.add(p);
      const resto = caminho(p);
      if (resto) return [de, ...resto];
    }
    return null;
  };
  const ciclo = caminho(nome);
  if (ciclo) throw new RegraCadastroError(400, `A Metodologia faz um ciclo entre os indicadores: ${[...ciclo, nome].join(" → ")}.`);
}

/** Valida a fórmula: a escrita e os itens (linhas que existem na DRE, totalizadores, indicadores e metas conhecidos). */
async function validarFormula(db: Db, formula: string, rotulo: string, nomesDoCatalogo: string[]) {
  let compilada: ReturnType<typeof compilarFormula>;
  try {
    compilada = compilarFormula(formula);
  } catch (e) {
    throw new RegraCadastroError(400, `${rotulo}: ${e instanceof FormulaInvalidaError ? e.message : "fórmula inválida."}`);
  }
  const gravados = (await db.linhaDRE.findMany({ select: { codigo: true } })).map((l) => l.codigo);
  // Com as linhas do CS (17/12/2026): as do CSM e do CSC somadas.
  const codigos = new Set([...gravados, ...gravados.map(codigoNoCS).filter((c): c is string => c !== null)]);
  const listas = new Set(TOTALIZADORES_DAS_LISTAS.map((t) => t.codigo));
  const indicadores = new Set(INDICADORES_DAS_LISTAS);
  const metas = new Set(nomesDoCatalogo);
  // O Quadro de Lotação e os Movimentos do QL: os centros (pelo código RM) e os tipos de movimentação (ou uma contagem).
  const centros = new Set((await centrosDoQuadro(db)).map((c) => c.codigoRM!));
  const movimentos = new Set([...(await db.colaboradorTipoMovimentacao.findMany({ select: { nome: true } })).map((t) => t.nome), "#POSITIVA", "#NEGATIVA"]);
  // A DRE (Linhas) e a DRE (Centros de Custo) (16/12/2026): a linha de negócio pelo código; o agrupamento, também o dos centros inativos.
  const daFormula = [...compilada.itens.values()];
  const deNegocio = daFormula.some((i) => i.tipo === "DREL") ? new Set((await linhasDeNegocio(db)).map((l) => l.codigo)) : new Set<string>();
  const agrupamentos = daFormula.some((i) => i.tipo === "DREC") ? new Set([...AGRUPADORES_SEM_CENTRO.map((a) => a.valor), ...(await agrupamentosDeCentros(db, true))]) : new Set<string>();
  for (const i of compilada.itens.values()) {
    const ok =
      i.tipo === "DRE"
        ? codigos.has(i.codigo)
        : i.tipo === "DREL"
          ? codigos.has(i.codigo) && deNegocio.has(i.linha)
          : i.tipo === "DREC"
            ? codigos.has(i.codigo) && agrupamentos.has(i.grupo)
        : i.tipo === "LISTA"
          ? listas.has(i.codigo)
          : i.tipo === "IND"
            ? indicadores.has(i.nome)
            : i.tipo === "QL"
              ? i.chave.startsWith("DEP|") || centros.has(i.chave.slice(3))
              : i.tipo === "MQL"
                ? movimentos.has(i.nome)
                : i.tipo === "REGISTRADO" || ((i.tipo === "META" || i.tipo === "INDICADOR") && metas.has(i.nome));
    if (!ok) {
      const nome =
        i.tipo === "DREL" ? `${i.codigo} (linha ${i.linha})` : i.tipo === "DREC" ? `${i.codigo} (centro de custo ${i.grupo})` : i.tipo === "DRE" || i.tipo === "LISTA" ? i.codigo : i.tipo === "QL" ? rotuloDoQuadro(i.chave) : i.tipo === "REGISTRADO" ? ROTULO_DO_REGISTRADO : i.nome;
      throw new RegraCadastroError(400, `${rotulo}: o item ${nome} não existe.`);
    }
  }
}

/**
 * O indicador como a tela o mostra: a Metodologia por extenso e, no modo FORMULA (23/10/2026), a Fórmula do Acumulado
 * (gravada em peso) no campo dela, com o Peso da Média vazio.
 */
function paraATela<T extends { modo: string; peso: string | null; casasPercentual?: number; id?: string; nome?: string }>(i: T, texto: string | null) {
  const porFormula = i.modo === "FORMULA";
  return {
    ...i,
    peso: porFormula ? null : i.peso,
    formulaAcumulado: porFormula ? i.peso : null,
    // As casas do Percentual sob o Valor (07/12/2026): a opção do formulário.
    ...(i.casasPercentual !== undefined ? { casasPercentual: String(i.casasPercentual) } : {}),
    // O Cálculo do Sistema com a conta por extenso (14/12/2026, pedido do Adão: "cálculo do sistema significa o quê, exatamente?").
    metodologiaTexto: i.modo === "SISTEMA" ? metodologiaDoSistema({ id: i.id, nome: i.nome ?? "" }) : (texto ?? ROTULO_DO_REGISTRADO),
  };
}

/**
 * Os Indicadores por tipo (07/12/2026, pedido do Adão: a Reformulação dos Indicadores; antes, a Estrutura dos Indicadores, por grupo,
 * e o cadastro do Painel de Bordo): uma aba de Cadastros Gerais / Analítico por tipo — Resultados, Performance, Eficiência, Operação
 * e Precificação —, cada uma uma cópia da antiga aba Indicadores, com o Departamento (do cadastro Departamentos; sem ele, o
 * Consolidado) no lugar do Grupo e antes da Ordem. A Ordem vale dentro do departamento (1, 2, 3…): gravar com uma ordem põe o
 * indicador nessa posição e renumera os demais do departamento; arrastar as linhas da tabela (o Reordenar) faz o mesmo.
 */
const VALOR_CONSOLIDADO = "CONSOLIDADO";

/** O Departamento: o Consolidado e os departamentos vigentes (um inativo só no indicador que já o tem). */
async function opcoesDeDepartamento(db: Db): Promise<Opcao[]> {
  const ds = await departamentosDosIndicadores(db);
  return [{ valor: VALOR_CONSOLIDADO, rotulo: CONSOLIDADO }, ...ds.map((d) => ({ valor: d.id, rotulo: d.rotulo, ...(d.ativo ? {} : { soSeEscolhida: true }) }))];
}

/**
 * Renumera os indicadores de um tipo e de um departamento: 1, 2, 3…, na ordem gravada; com `mover`, o indicador vai para a
 * posição dada (1 é o primeiro; além do último, o último).
 */
async function renumerarIndicadores(db: Db, tipo: string, departamentoId: string | null, mover?: { id: string; posicao: number | null }) {
  const lista = await db.indicadorEstrutura.findMany({ where: { tipo, departamentoId }, orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }], select: { id: true, ordem: true } });
  let ids = lista.map((i) => i.id);
  if (mover) {
    ids = ids.filter((x) => x !== mover.id);
    const posicao = mover.posicao === null ? ids.length : Math.max(0, Math.min(ids.length, mover.posicao - 1));
    ids.splice(posicao, 0, mover.id);
  }
  const antes = new Map(lista.map((i) => [i.id, i.ordem]));
  for (const [k, id] of ids.entries()) if (antes.get(id) !== k + 1) await db.indicadorEstrutura.update({ where: await idNoExercicio(id), data: { ordem: k + 1 } });
}

/**
 * Os usos de um indicador (o ID liga o indicador a eles): as metas dos cenários do exercício (o mesmo ID vale nos outros exercícios, com
 * os cenários deles), os valores importados e digitados e a Metodologia (ou o Peso da Média) de outros indicadores, de qualquer aba.
 */
async function usosDoIndicador(db: Db, id: string) {
  const i = await db.indicadorEstrutura.findFirst({ where: { id }, select: { nome: true } });
  if (!i) return null;
  const exercicio = await exercicioAtual();
  const [metas, digitados, importados] = await Promise.all([
    // Os valores guardam o ID do indicador (25/11/2026).
    db.cenarioIndicador.count({ where: { indicador: id, cenario: { exercicio } } }),
    db.indicadorDigitado.count({ where: { indicador: id } }),
    db.indicadorImportado.count({ where: { indicador: id } }),
  ]);
  // As fórmulas gravadas pelo ID (25/11/2026), com os nomes atuais.
  const { nomePorId } = await indicadoresParaReferencias(db);
  const naMetodologia = (await db.indicadorEstrutura.findMany({ where: { id: { not: id } }, select: { formula: true, peso: true } }))
    .map((o) => comNomesNasFormulas(o, nomePorId))
    .filter((o) => indicadoresDaFormula(o.formula).includes(i.nome) || indicadoresDaFormula(o.peso).includes(i.nome)).length;
  return { exercicio, metas, digitados, importados, naMetodologia };
}

/** O indicador como a tela o mostra (paraATela), com o Departamento do formulário (o ID ou o Consolidado). */
const comDepartamento = <T extends { departamentoId: string | null }>(i: T) => ({ ...i, departamento: i.departamentoId ?? VALOR_CONSOLIDADO });

function indicadoresDoTipo(tipo: TipoDeIndicador): DefinicaoCadastro {
  const rotuloDoTipo = ROTULO_DO_TIPO[tipo];
  return {
    entidade: ENTIDADE_DO_TIPO[tipo],
    titulo: "Indicador",
    auditoria: "indicador_estrutura",
    criar: true,
    excluir: true,
    // Sem os textos explicativos sob os campos (09/12/2026, pedido do Adão): as explicações ficam no Como Usar da tela.
    campos: [
      {
        nome: "departamento",
        rotulo: "Departamento",
        tipo: "opcao",
        obrigatorio: true,
        opcoes: opcoesDeDepartamento,
        padrao: VALOR_CONSOLIDADO,
      },
      { nome: "ordem", rotulo: "Ordem", tipo: "inteiro", estreita: true },
      {
        nome: "nome",
        rotulo: "Nome",
        tipo: "texto",
        obrigatorio: true,
        // Nas duas colunas do modal (09/12/2026, pedido do Adão).
        larguraInteira: true,
      },
      { nome: "sentido", rotulo: "Comportamento", rotuloColuna: "Comp.", tipo: "opcao", obrigatorio: true, opcoes: opcoesFixas(SENTIDOS) },
      { nome: "unidade", rotulo: "Unidade de Medida", rotuloColuna: "Und.", tipo: "opcao", obrigatorio: true, opcoes: opcoesFixas(UNIDADES_DE_INDICADOR) },
      { nome: "descricao", rotulo: "Descrição", tipo: "texto", larguraInteira: true, naTabela: false },
      {
        nome: "formula",
        rotulo: "Metodologia",
        tipo: "formula",
        larguraInteira: true,
        naTabela: false,
        opcoes: itensDaFormula,
      },
      { nome: "metodologiaTexto", rotulo: "Metodologia", tipo: "texto", derivado: true, noFormulario: false },
      { nome: "modo", rotulo: "Acumulado", tipo: "opcao", obrigatorio: true, opcoes: opcoesFixas(MODOS_DO_ACUMULADO) },
      { nome: "peso", rotulo: "Peso da Média", tipo: "formula", larguraInteira: true, naTabela: false, visivelSe: { campo: "modo", valores: ["MEDIA_PONDERADA"] }, opcoes: itensDaFormula },
      // A Fórmula do Acumulado (23/10/2026): gravada na coluna peso; a tela a mostra num campo próprio.
      {
        nome: "formulaAcumulado",
        rotulo: "Fórmula do Acumulado",
        tipo: "formula",
        larguraInteira: true,
        naTabela: false,
        visivelSe: { campo: "modo", valores: ["FORMULA"] },
        opcoes: itensDaFormula,
      },
      // O Percentual sob o Valor e as casas dele (07/12/2026, pedido do Adão; antes, só no cadastro do Painel de Bordo).
      {
        nome: "percentual",
        rotulo: "Percentual sob o Valor",
        tipo: "formula",
        larguraInteira: true,
        naTabela: false,
        opcoes: itensDaFormula,
      },
      { nome: "casasPercentual", rotulo: "Casas do Percentual", tipo: "opcao", obrigatorio: true, naTabela: false, padrao: "1", opcoes: opcoesFixas(CASAS_DO_PERCENTUAL) },
      { nome: "ativo", rotulo: "Ativo", tipo: "booleano" },
    ],
    async listar(db, busca) {
      const [gravados, deps] = await Promise.all([db.indicadorEstrutura.findMany({ orderBy: { ordem: "asc" } }), departamentosDosIndicadores(db)]);
      // As fórmulas gravadas pelo ID (25/11/2026; o [MQL], 30/11/2026): a tela e o editor as mostram com os nomes atuais (os de todos os
      // tipos: a Metodologia cita qualquer indicador).
      const { nomePorId, movimentacaoPorId } = mapasDosIndicadores(gravados, await movimentacoesParaReferencias(db));
      const porDepartamento = new Map(deps.map((d) => [d.id, d]));
      // Na ordem: o Consolidado primeiro, depois os departamentos na ordem do cadastro; dentro de cada um, a Ordem.
      const posicao = (id: string | null) => (id ? (porDepartamento.get(id)?.ordem ?? 9999) : -1);
      const r = gravados
        .filter((i) => i.tipo === tipo)
        .sort((a, b) => posicao(a.departamentoId) - posicao(b.departamentoId) || a.ordem - b.ordem)
        .map((i) => comNomesNasFormulas(i, nomePorId, movimentacaoPorId))
        .filter((i) => contem(busca, i.grupo, i.nome));
      const textos = await formulasPorExtenso(r.map((i) => i.formula));
      return r.map((i, k) => comDepartamento(paraATela(i, textos[k])));
    },
    async ler(db, id) {
      const gravado = await db.indicadorEstrutura.findFirst({ where: { id } });
      if (!gravado || gravado.tipo !== tipo) return null;
      const { nomePorId, movimentacaoPorId } = await indicadoresParaReferencias(db);
      const i = comNomesNasFormulas(gravado, nomePorId, movimentacaoPorId);
      return comDepartamento(paraATela(i, (await formulasPorExtenso([i.formula]))[0]));
    },
    async preparar(db, v, id) {
      const nome = exigir(v.nome, "O nome").replace(/\s+/g, " ");
      // O nome (19/11/2026: editável, com a troca em todos os dados): sem os sinais das fórmulas e sem outro igual (em qualquer aba),
      // nem com diferença só de maiúsculas, acentos ou espaços.
      if (/[|[\]]/.test(nome)) throw new RegraCadastroError(400, "O nome não pode ter | [ ou ]: eles são da escrita das fórmulas.");
      const cadastrados = await db.indicadorEstrutura.findMany({ select: { id: true, nome: true, tipo: true } });
      if (id && !cadastrados.some((i) => i.id === id && i.tipo === tipo)) throw new RegraCadastroError(404, `O indicador não é da aba ${rotuloDoTipo}.`);
      const outro = cadastrados.find((i) => i.id !== id && nomeComparavel(i.nome) === nomeComparavel(nome));
      if (outro) {
        const aba = ehTipoDeIndicador(outro.tipo) && outro.tipo !== tipo ? ` (na aba ${ROTULO_DO_TIPO[outro.tipo]})` : "";
        throw new RegraCadastroError(
          409,
          outro.nome === nome ? `Já existe o indicador ${nome}${aba}.` : `Já existe o indicador ${outro.nome}${aba}, que só difere do nome dado em maiúsculas, acentos ou espaços.`,
        );
      }
      const anterior = id ? cadastrados.find((i) => i.id === id) : undefined;
      // Numa base com outros IDs, o código conheceria este indicador pelo nome original: a troca ficaria fora do código.
      if (id && anterior && anterior.nome !== nome && !(id in NOMES_ORIGINAIS) && idPeloOriginal(anterior.nome)) {
        throw new RegraCadastroError(409, `O ID de ${anterior.nome} nesta base não é o que o sistema conhece: o nome não se troca aqui. Fale com o desenvolvimento.`);
      }
      // O Departamento (no lugar do Grupo): um dos vigentes (o inativo, só se já era o do indicador) ou o Consolidado.
      const valorDoDepartamento = exigir(v.departamento, "O departamento");
      let departamentoId: string | null = null;
      let grupo = CONSOLIDADO;
      if (valorDoDepartamento !== VALOR_CONSOLIDADO) {
        const d = (await departamentosDosIndicadores(db)).find((x) => x.id === valorDoDepartamento);
        const atual = id ? (await db.indicadorEstrutura.findFirst({ where: { id }, select: { departamentoId: true } }))?.departamentoId : null;
        if (!d || (!d.ativo && atual !== d.id)) throw new RegraCadastroError(400, "Departamento inválido: escolha um dos departamentos vigentes ou o Consolidado.");
        departamentoId = d.id;
        grupo = d.rotulo;
      }
      const sentido = exigir(v.sentido, "O comportamento");
      if (!SENTIDOS.some(([s]) => s === sentido)) throw new RegraCadastroError(400, "Comportamento inválido.");
      const unidade = exigir(v.unidade, "A unidade de medida");
      if (!UNIDADES_DE_INDICADOR.some(([u]) => u === unidade)) throw new RegraCadastroError(400, "Unidade de medida inválida.");
      const modo = exigir(v.modo, "O acumulado");
      if (!MODOS_DO_ACUMULADO.some(([m]) => m === modo)) throw new RegraCadastroError(400, "Acumulado inválido.");
      const nomes = cadastrados.map((i) => i.nome).concat(nome);
      let formula = texto(v.formula);
      let peso = texto(v.peso);
      let percentual: string | null = null;
      if (modo === "SISTEMA") {
        // Só os que têm a conta no código; a fórmula não vale para eles.
        if (!calculoDoSistema({ id, nome })) throw new RegraCadastroError(400, "O cálculo do sistema só vale para os indicadores que já o têm; monte a Metodologia.");
        formula = null;
        peso = null;
      } else {
        // Para o valor registrado no mês com o nome do indicador, o item Valor Registrado (09/11/2026).
        if (!formula) throw new RegraCadastroError(400, "Monte a Metodologia; para o valor registrado no mês com o nome do indicador, use o item Valor Registrado.");
        await validarFormula(db, formula, "Metodologia", nomes);
        if (modo === "MEDIA_PONDERADA") {
          if (!peso) throw new RegraCadastroError(400, "Na média ponderada, monte o Peso da Média.");
          await validarFormula(db, peso, "Peso da Média", nomes);
        } else if (modo === "FORMULA") {
          // A Fórmula do Acumulado vai na coluna do peso (23/10/2026).
          peso = texto(v.formulaAcumulado);
          if (!peso) throw new RegraCadastroError(400, "No acumulado pela fórmula, monte a Fórmula do Acumulado.");
          await validarFormula(db, peso, "Fórmula do Acumulado", nomes);
        } else {
          peso = null;
        }
        // O Percentual sob o Valor (07/12/2026): opcional, com os mesmos itens; entra na conta do ciclo, como o Peso da Média.
        percentual = texto(v.percentual);
        if (percentual) await validarFormula(db, percentual, "Percentual sob o Valor", nomes);
        await exigirSemCiclo(db, id, nome, formula, [peso, percentual].filter(Boolean).join(" + ") || null);
        // As fórmulas gravadas pelo ID dos indicadores (25/11/2026) e das movimentações do [MQL] (30/11/2026): trocar o nome
        // de um indicador ou de uma movimentação não as muda.
        const idPorNome = new Map([...cadastrados.filter((i) => i.id !== id).map((i) => [i.nome, i.id] as const), ...(id ? [[nome, id] as const] : [])]);
        const { movimentacaoPorNome } = mapasDosIndicadores([], await movimentacoesParaReferencias(db));
        formula = formulaComIds(formula, idPorNome, movimentacaoPorNome);
        peso = formulaComIds(peso, idPorNome, movimentacaoPorNome);
        percentual = formulaComIds(percentual, idPorNome, movimentacaoPorNome);
      }
      const casas = texto(v.casasPercentual) ?? "1";
      if (!CASAS_DO_PERCENTUAL.some(([c]) => c === casas)) throw new RegraCadastroError(400, "Casas do Percentual inválidas.");
      return {
        // A ordem pedida (a posição no departamento); sem ela, depois do último. O gravar renumera o departamento.
        ordem: inteiro(v.ordem, "A ordem") ?? null,
        tipo,
        departamentoId,
        grupo,
        nome,
        sentido,
        unidade,
        descricao: texto(v.descricao),
        formula,
        modo,
        peso,
        percentual,
        casasPercentual: Number(casas),
        ativo: v.ativo === undefined ? true : booleano(v.ativo),
      };
    },
    async gravar(db, d, id, quem) {
      const { ordem, ...dados } = d as Prisma.IndicadorEstruturaUncheckedCreateInput & { ordem: number | null };
      if (!id) {
        const criado = await db.indicadorEstrutura.create({ data: { ...dados, ordem: 0 } });
        // O próprio nome nas fórmulas (o [IND|nome] do valor registrado) também pelo ID, que só agora existe.
        const proprio = new Map([[criado.nome, criado.id]]);
        const [formula, peso] = [formulaComIds(criado.formula, proprio), formulaComIds(criado.peso, proprio)];
        if (formula !== criado.formula || peso !== criado.peso) await db.indicadorEstrutura.update({ where: await idNoExercicio(criado.id), data: { formula, peso } });
        await renumerarIndicadores(db, tipo, criado.departamentoId, { id: criado.id, posicao: ordem });
        return criado.id;
      }
      const antes = await db.indicadorEstrutura.findFirst({ where: { id }, select: { nome: true, departamentoId: true, ordem: true } });
      const departamentoId = (dados.departamentoId as string | null) ?? null;
      // A posição: a pedida; sem ela, a mesma no departamento (no outro departamento, depois do último).
      const posicao = ordem ?? (antes && antes.departamentoId === departamentoId ? antes.ordem : null);
      const reordenar = async () => {
        await renumerarIndicadores(db, tipo, departamentoId, { id, posicao });
        if (antes && antes.departamentoId !== departamentoId) await renumerarIndicadores(db, tipo, antes.departamentoId);
      };
      if (!antes || antes.nome === dados.nome) {
        await db.indicadorEstrutura.update({ where: await idNoExercicio(id), data: dados });
        await reordenar();
        return id;
      }
      // A troca do nome (19/11/2026): tudo cita o indicador pelo ID (25/11/2026) e não muda; a transação só passa ao ID o que
      // ainda estiver com o nome antigo e confere que nada ficou com ele.
      const resumo = await trocarNome(() =>
        db.$transaction(
          async (tx) => {
            await exigirNomeLivreNosDados(tx, dados.nome);
            await tx.indicadorEstrutura.update({ where: await idNoExercicio(id), data: dados });
            return propagarNomeDoIndicador(tx, id, antes.nome);
          },
          { timeout: 120_000 },
        ),
      );
      await reordenar();
      await auditar({ usuarioId: quem ?? null, acao: ACAO_RENOMEACAO, entidade: "indicador_estrutura", entidadeId: id, antes: { nome: antes.nome }, depois: { nome: dados.nome }, metadados: { nome: dados.nome, ...resumo } });
      await carregarNomesDoSistema();
      const textoDaTroca = textoDoResumo(resumo);
      return { id, aviso: `Nome trocado de ${antes.nome} para ${dados.nome}${textoDaTroca ? `: também em ${textoDaTroca}` : ""}. Mude o nome nas planilhas antes de importar.` };
    },
    // O ID liga o indicador às metas dos cenários, aos valores importados e digitados e à Metodologia de outros indicadores. As metas
    // dos cenários não impedem a exclusão (17/12/2026, pedido do Adão): saem junto com o indicador, com o aviso no modal de confirmação.
    // Os valores importados e digitados e a Metodologia de outros indicadores continuam impedindo.
    async movimentos(db, id) {
      const u = await usosDoIndicador(db, id);
      if (!u || (!u.digitados && !u.importados && !u.naMetodologia)) return null;
      const partes = [
        u.metas ? `${u.metas} ${plural(u.metas, "meta", "metas")} de cenários` : null,
        u.importados + u.digitados ? `${u.importados + u.digitados} ${plural(u.importados + u.digitados, "valor importado ou digitado", "valores importados ou digitados")}` : null,
        u.naMetodologia ? `a Metodologia de ${u.naMetodologia} ${plural(u.naMetodologia, "outro indicador", "outros indicadores")}` : null,
      ].filter(Boolean);
      return `O indicador é usado por ${partes.join(", ")}.`;
    },
    async impedimentoExclusao(db, id) {
      const m = await this.movimentos!(db, id);
      return m ? `${m} Inative-o em vez de excluir.` : null;
    },
    async avisoExclusao(db, id) {
      const u = await usosDoIndicador(db, id);
      if (!u?.metas) return null;
      return `O indicador é usado por ${u.metas} ${plural(u.metas, "meta", "metas")} de cenários do Exercício ${u.exercicio}: ${plural(u.metas, "ela sai", "elas saem")} dos cenários junto com ele, também dos congelados.`;
    },
    async remover(db, id) {
      // As metas dos cenários do exercício (o mesmo ID vale nos outros exercícios, com os cenários deles) e o indicador, juntos.
      const exercicio = await exercicioAtual();
      const { metas } = await db.$transaction(async (tx) => {
        const apagadas = await tx.cenarioIndicador.deleteMany({ where: { indicador: id, cenario: { exercicio } } });
        const i = await tx.indicadorEstrutura.delete({ where: await idNoExercicio(id) });
        await renumerarIndicadores(tx as unknown as Db, tipo, i.departamentoId);
        return { metas: apagadas.count };
      });
      return metas ? { metasDosCenarios: metas } : undefined;
    },
    // Arrastar as linhas da tabela (07/12/2026): a ordem nova dos indicadores de um departamento, do primeiro ao último.
    async reordenar(db, ids) {
      const lista = await db.indicadorEstrutura.findMany({ where: { id: { in: ids } }, select: { id: true, tipo: true, departamentoId: true, nome: true } });
      if (lista.length !== ids.length || new Set(ids).size !== ids.length) throw new RegraCadastroError(400, "Ordem inválida: indicador repetido ou fora do cadastro.");
      const departamentos = new Set(lista.map((i) => i.departamentoId ?? ""));
      if (lista.some((i) => i.tipo !== tipo) || departamentos.size !== 1) throw new RegraCadastroError(400, "Só se reordenam os indicadores de um mesmo departamento, nesta aba.");
      const departamentoId = lista[0].departamentoId;
      const todos = await db.indicadorEstrutura.count({ where: { tipo, departamentoId } });
      if (todos !== ids.length) throw new RegraCadastroError(409, "A lista mudou desde que a tela foi aberta: recarregue e arraste de novo.");
      for (const [k, id] of ids.entries()) await db.indicadorEstrutura.update({ where: await idNoExercicio(id), data: { ordem: k + 1 } });
      return { departamento: departamentoId ?? CONSOLIDADO, ordem: ids.map((id) => lista.find((i) => i.id === id)!.nome) };
    },
  };
}

const indicadoresPorTipo = TIPOS_DE_INDICADOR.map(indicadoresDoTipo);

// ------------------------------------------------------------ regras de rateio
export { TOTAIS_DAS_LISTAS, UNIDADE_DO_DESTINO };

const OPCOES_DO_TIPO: Array<[string, string]> = Object.entries(NOME_DO_TIPO);
const OPCOES_DA_ORIGEM: Array<[string, string]> = Object.entries(NOME_DA_ORIGEM);
export const mesTexto = (d: Date | null) => (d ? `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}` : null);
export const mesIso = (d: Date | null) => (d ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}` : null);

/**
 * As Regras de Rateio e os Rateios sem Tarefa (02/12/2026, pedido do Adão; regrasDeRateio.ts): a lista de cada aba sai daqui; a
 * criação e a edição, do modal próprio da tela (o Rótulo, o Tipo e a tabela do tipo; sem vigência desde 14/12/2026, os Exercícios: a
 * regra vale no exercício dela), pelas mesmas rotas do cadastro:
 * os itens vêm em `parametrico` (Unidade, Chave e Destino) ou `fixo` (Unidade, Percentual e as linhas). Nas regras das chaves de
 * sempre, os itens ficam em regras_rateio (a DRE e o retrato dos volumes leem delas) e o Tipo e a Chave não mudam.
 */
function definicaoDasRegras(escopo: "GERAL" | "SEM_TAREFA"): DefinicaoCadastro {
  const geral = escopo === "GERAL";
  return {
    entidade: geral ? "regras-rateio" : "rateios-sem-tarefa",
    titulo: geral ? "Regra de Rateio" : "Rateio sem Tarefa",
    auditoria: geral ? "regra_rateio" : "rateio_sem_tarefa",
    criar: true,
    excluir: true,
    // A regra de um centro ou de uma conta muda o destino deles na DRE (o balde): reclassifica as competências não apuradas.
    reclassifica: geral,
    campos: [
      { nome: "nome", rotulo: "Rótulo", tipo: "texto", obrigatorio: true },
      ...(geral ? [] : [{ nome: "origem", rotulo: "Origem", tipo: "opcao" as const, obrigatorio: true, opcoes: opcoesFixas(OPCOES_DA_ORIGEM) }]),
      { nome: "tipo", rotulo: "Tipo", tipo: "opcao", obrigatorio: true, opcoes: opcoesFixas(OPCOES_DO_TIPO) },
      { nome: "resumo", rotulo: "Resumo", tipo: "texto", derivado: true, noFormulario: false },
      ...(geral
        ? [
            { nome: "centros", rotulo: "Centros", tipo: "inteiro" as const, derivado: true, noFormulario: false, estreita: true },
            { nome: "contas", rotulo: "Contas", tipo: "inteiro" as const, derivado: true, noFormulario: false, estreita: true },
          ]
        : []),
      { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
      // As listas do modal (fora da tabela e do formulário de sempre): as unidades (a vigente no grupo ATIVA; a chave, o código), as
      // linhas de cada unidade (o grupo, a unidade; a chave, "1|CÓDIGO" na ativa), as chaves, os destinos de cada chave (a chave, a
      // unidade) e os resultados.
      {
        nome: "unidadeId",
        rotulo: "Unidade",
        tipo: "opcao",
        naTabela: false,
        noFormulario: false,
        opcoes: async (db) => (await db.unidadeNegocio.findMany({ orderBy: { codigo: "asc" } })).map((u) => ({ valor: u.id, rotulo: u.nome, grupos: [u.ativo ? "ATIVA" : "INATIVA"], chave: String(u.codigo) })),
      },
      {
        nome: "linhaId",
        rotulo: "Linha",
        tipo: "opcao",
        naTabela: false,
        noFormulario: false,
        opcoes: async (db) =>
          (await db.linha.findMany({ where: { tipo: { in: ["PRODUTO", "OBRA"] }, unidadeNegocioId: { not: null } }, select: { id: true, codigo: true, nome: true, ativo: true, ordem: true, unidadeNegocioId: true, unidadeNegocio: { select: { codigo: true } } } }))
            .sort((a, b) => (a.unidadeNegocio?.codigo ?? 9) - (b.unidadeNegocio?.codigo ?? 9) || a.ordem - b.ordem)
            .map((l) => ({ valor: l.id, rotulo: l.nome, grupos: [l.unidadeNegocioId!], chave: `${l.ativo ? 1 : 0}|${l.codigo}` })),
      },
      { nome: "chave", rotulo: "Chave", tipo: "opcao", naTabela: false, noFormulario: false, opcoes: opcoesFixas(CHAVES.map((c) => [c, NOME_DA_CHAVE_DA_REGRA[c]])) },
      {
        nome: "origemDoVolume",
        rotulo: "Destino",
        tipo: "opcao",
        naTabela: false,
        noFormulario: false,
        opcoes: async () => DESTINOS_DO_PARAMETRICO.map((d) => ({ valor: d.codigo, rotulo: d.rotulo, grupos: [d.chave], chave: String(d.unidade) })),
      },
      { nome: "resultado", rotulo: "Resultado", tipo: "opcao", naTabela: false, noFormulario: false, opcoes: opcoesFixas(Object.entries(NOME_DO_RESULTADO)) },
    ],
    async listar(db, busca) {
      const [regras, centros, contas] = await Promise.all([
        carregarRegras(db),
        db.centroCusto.groupBy({ by: ["rateioId"], where: { rateioId: { not: null } }, _count: { _all: true } }),
        db.contaResultado.groupBy({ by: ["rateioId"], where: { rateioId: { not: null } }, _count: { _all: true } }),
      ]);
      const nCentros = new Map(centros.map((x) => [x.rateioId, x._count._all]));
      const nContas = new Map(contas.map((x) => [x.rateioId, x._count._all]));
      return regras
        .filter((r) => r.escopo === escopo && contem(busca, r.nome))
        .map((r) => ({
          id: r.id,
          nome: r.nome,
          origem: r.origem,
          tipo: r.tipo,
          resumo: resumoDaRegra(r, nomeDaUnidade),
          centros: nCentros.get(r.id) ?? 0,
          contas: nContas.get(r.id) ?? 0,
          ativo: r.ativo,
        }));
    },
    async ler(db, id) {
      const r = (await carregarRegras(db)).find((x) => x.id === id && x.escopo === escopo);
      if (!r) return null;
      const [centros, contas, usada, unidades] = await Promise.all([
        db.centroCusto.count({ where: { rateioId: id } }),
        db.contaResultado.count({ where: { rateioId: id } }),
        db.volumeOperacional.count({ where: { regraRateio: { rateioId: id } } }),
        db.unidadeNegocio.findMany({ select: { id: true, codigo: true } }),
      ]);
      const idDa = new Map(unidades.map((u) => [u.codigo, u.id]));
      return {
        id: r.id,
        nome: r.nome,
        escopo: r.escopo,
        origem: r.origem,
        tipo: r.tipo,
        resultado: r.resultado,
        chave: r.chave,
        balde: r.balde,
        ativo: r.ativo,
        parametrico: r.parametrico.map((i) => ({ unidadeId: idDa.get(i.unidade) ?? "", chave: i.chave, origemDoVolume: i.origem })),
        fixo: r.fixo.map((u) => ({
          unidadeId: idDa.get(u.unidade) ?? "",
          percentual: Math.round(u.percentual * 1e6) / 1e4,
          linhas: [...u.linhas].map(([linhaId, p]) => ({ linhaId, percentual: Math.round(p * 1e6) / 1e4 })),
        })),
        centros,
        contas,
        usada: usada > 0,
        semEfeitoNaDRE: semEfeitoNaDRE(r),
      };
    },
    async preparar(db, v, id) {
      const antes = id ? (await carregarRegras(db)).find((x) => x.id === id) : undefined;
      if (id && !antes) throw new RegraCadastroError(404, "Regra não encontrada.");
      const nome = exigir(v.nome, "O Rótulo");
      const outra = await db.rateio.findFirst({ where: { escopo, nome: { equals: nome, mode: "insensitive" } }, select: { id: true } });
      if (outra && outra.id !== id) throw new RegraCadastroError(409, `Já existe ${geral ? "uma Regra de Rateio" : "um Rateio sem Tarefa"} com o Rótulo ${nome}.`);
      const tipo = antes?.chave ? antes.tipo : exigir(v.tipo, "O Tipo");
      if (!NOME_DO_TIPO[tipo]) throw new RegraCadastroError(400, `Tipo ${tipo} desconhecido.`);
      if (!geral && tipo === "UNIDADE") throw new RegraCadastroError(400, "Nos Rateios sem Tarefa, o Tipo é Paramétrico, Resultados ou Fixo: o tipo Unidade usa a tarefa, que esses movimentos não têm.");
      const origem = geral ? null : exigir(v.origem, "A Origem");
      if (origem && !NOME_DA_ORIGEM[origem]) throw new RegraCadastroError(400, `Origem ${origem} desconhecida.`);
      const resultado = tipo === "RESULTADOS" ? exigir(v.resultado, "O Resultado") : null;
      if (resultado && !NOME_DO_RESULTADO[resultado]) throw new RegraCadastroError(400, `Resultado ${resultado} desconhecido.`);
      const ativo = v.ativo === undefined ? true : booleano(v.ativo);
      if (antes && !ativo && geral) {
        const [c, k] = await Promise.all([db.centroCusto.count({ where: { rateioId: id! } }), db.contaResultado.count({ where: { rateioId: id! } })]);
        if (c + k)
          throw new RegraCadastroError(
            400,
            antes.chave
              ? `A regra está em ${c} ${plural(c, "centro", "centros")} de custo e ${k} ${plural(k, "conta", "contas")}: para trocar a regra da chave, ative a outra (ela fica no lugar desta, com os centros e as contas).`
              : `A regra está em ${c} ${plural(c, "centro", "centros")} de custo e ${k} ${plural(k, "conta", "contas")}: troque a regra deles antes de inativá-la.`,
          );
      }
      let validados: Awaited<ReturnType<typeof validarItens>>;
      try {
        validados = await validarItens(db, tipo, { parametrico: v.parametrico as never, fixo: v.fixo as never }, antes?.chave ?? null);
      } catch (e) {
        if (e instanceof RegraDeRateioError) throw new RegraCadastroError(e.status, e.message);
        throw e;
      }
      const balde = antes?.chave
        ? (antes.chave as BaldeAlocacao)
        : geral
          ? baldeDosItens(
              tipo,
              validados.parametrico,
              validados.fixo.map((u) => ({ unidade: u.unidade, percentual: u.percentual, linhas: u.linhas.map((l) => ({ codigo: l.codigo, percentual: l.percentual })) })),
            )
          : null;
      // A regra já escolhida por centros ou contas não pode perder o destino na DRE (eles ficariam sem destino).
      if (antes && geral && antes.balde && balde !== antes.balde) {
        const [c, k] = await Promise.all([db.centroCusto.count({ where: { rateioId: id! } }), db.contaResultado.count({ where: { rateioId: id! } })]);
        if (!balde && c + k)
          throw new RegraCadastroError(
            400,
            `A regra está em ${c} ${plural(c, "centro", "centros")} de custo e ${k} ${plural(k, "conta", "contas")}, e a DRE ainda não divide uma regra assim entre as unidades: troque a regra deles antes, ou deixe a regra numa unidade só.`,
          );
      }
      return { nome, escopo, tipo, origem, resultado, balde, chave: antes?.chave ?? null, ativo, __itens: validados };
    },
    async gravar(db, d, id) {
      const { __itens, chave, ...dados } = d as Record<string, unknown> & { __itens: Awaited<ReturnType<typeof validarItens>>; chave: string | null };
      const regra = dados as unknown as Prisma.RateioUncheckedCreateInput;
      try {
        return await db.$transaction(async (tx) => {
          const salvo = id
            ? await tx.rateio.update({ where: { id }, data: regra, select: { id: true } })
            : await tx.rateio.create({ data: { ...regra, ordem: 100 + (await tx.rateio.count({ where: { escopo } })) }, select: { id: true } });
          if (chave) await gravarItensDaChave(tx, { id: salvo.id, chave, tipo: String(regra.tipo), ativo: regra.ativo !== false }, __itens);
          // Uma regra ativa por chave no exercício (14/12/2026, os Exercícios): ativar esta inativa a outra da chave, e os centros e as
          // contas dela passam a esta.
          if (chave && regra.ativo !== false) await trocarARegraAtivaDaChave(tx, chave, salvo.id);
          else await gravarItens(tx, salvo.id, String(regra.tipo), __itens);
          // O destino na DRE dos centros e das contas acompanha o da regra.
          if (geral && regra.balde) {
            await tx.centroCusto.updateMany({ where: { rateioId: salvo.id, NOT: { balde: regra.balde } }, data: { balde: regra.balde } });
            await tx.contaResultado.updateMany({ where: { rateioId: salvo.id, NOT: { balde: regra.balde } }, data: { balde: regra.balde } });
          }
          return salvo.id;
        });
      } catch (e) {
        if (e instanceof RegraDeRateioError) throw new RegraCadastroError(e.status, e.message);
        throw e;
      }
    },
    async movimentos(db, id) {
      const n = await db.volumeOperacional.count({ where: { regraRateio: { rateioId: id } } });
      return n ? `A regra já foi usada em ${n} ${plural(n, "apuração", "apurações")} de rateio.` : null;
    },
    async impedimentoExclusao(db, id) {
      const m = await this.movimentos!(db, id);
      if (m) return `${m} Encerre a vigência em vez de excluir.`;
      if (!geral) return null;
      const [c, k] = await Promise.all([db.centroCusto.count({ where: { rateioId: id } }), db.contaResultado.count({ where: { rateioId: id } })]);
      return c + k ? `A regra está em ${c} ${plural(c, "centro", "centros")} de custo e ${k} ${plural(k, "conta", "contas")}: troque a regra deles antes de excluí-la.` : null;
    },
    remover: async (db, id) => void (await db.$transaction([db.regraRateio.deleteMany({ where: { rateioId: id } }), db.rateio.delete({ where: { id } })])),
  };
}
const regrasDeRateio = definicaoDasRegras("GERAL");
const rateiosSemTarefa = definicaoDasRegras("SEM_TAREFA");

/** Os campos das listas do modal das Regras de Rateio (os itens e o Resultado), pelo nome. */
const CAMPOS_DO_MODAL_DAS_REGRAS = ["tipo", "unidadeId", "linhaId", "chave", "origemDoVolume", "resultado"];
/**
 * As listas do modal das Regras de Rateio com as opções da aba dos Cadastros Gerais (03/12/2026, pedido do Adão: a aba Regras de
 * Rateio das Configurações dos analíticos usa o mesmo modal): o Tipo, a Unidade, a Linha, a Chave, o Destino e o Resultado.
 */
export async function camposDoModalDasRegras(db: Db) {
  return Promise.all(
    regrasDeRateio.campos.filter((c) => CAMPOS_DO_MODAL_DAS_REGRAS.includes(c.nome)).map(async (c) => ({ nome: c.nome, opcoes: c.opcoes ? await c.opcoes(db) : [] })),
  );
}

// --------------------------------------------------------- tipos de movimento
// O cadastro do Painel de Bordo (17/10/2026) saiu em 07/12/2026 (a Reformulação dos Indicadores): os itens das abas Resultados e
// Performance são os indicadores desses tipos.

const tipos: DefinicaoCadastro = {
  entidade: "tipos-movimento",
  titulo: "Tipo de movimento",
  auditoria: "tipo_movimento",
  criar: true,
  excluir: true,
  campos: [
    { nome: "codigo", rotulo: "Código", tipo: "texto", obrigatorio: true, ajuda: "Ex.: 1.2.18." },
    { nome: "descricao", rotulo: "Descrição", tipo: "texto", obrigatorio: true },
    { nome: "retornaEstoque", rotulo: "Devolve a peça ao estoque", tipo: "booleano" },
    { nome: "ativo", rotulo: "Ativo", tipo: "booleano" },
  ],
  listar: async (db, busca) => (await db.tipoMovimento.findMany({ orderBy: { codigo: "asc" } })).filter((t) => contem(busca, t.codigo, t.descricao)),
  ler: (db, id) => db.tipoMovimento.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const codigo = exigir(v.codigo, "O código");
    const outro = await db.tipoMovimento.findUnique({ where: { codigo }, select: { id: true } });
    if (outro && outro.id !== id) throw new RegraCadastroError(409, `Já existe o tipo de movimento ${codigo}.`);
    return { codigo, descricao: exigir(v.descricao, "A descrição"), retornaEstoque: booleano(v.retornaEstoque), ativo: v.ativo === undefined ? true : booleano(v.ativo) };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.TipoMovimentoCreateInput;
    return id ? (await db.tipoMovimento.update({ where: { id }, data: dados })).id : (await db.tipoMovimento.create({ data: { ...dados, ordem: (await db.tipoMovimento.count()) + 1 } })).id;
  },
  async impedimentoExclusao(db, id) {
    const [s, d] = await Promise.all([db.saida.count({ where: { tipoMovimentoId: id } }), db.devolucao.count({ where: { tipoMovimentoId: id } })]);
    return s + d ? `O tipo de movimento está em ${s + d} ${plural(s + d, "registro", "registros")} de saídas e devoluções: inative-o em vez de excluir.` : null;
  },
  remover: async (db, id) => void (await db.tipoMovimento.delete({ where: { id } })),
};

// ---------------------------------------------------------------- departamentos
/**
 * Os grupos da DRE que um departamento pode ter (os Departamentos da DRE, 12/11/2026): os grupos com sigla e linhas de
 * item ativas (os do Departamento das Contas de Resultado, sem os volumes de Produção e Serviços, P e S), com as unidades em
 * que as linhas aparecem.
 */
const GRUPOS_DE_VOLUME = new Set(["P", "S"]);
/** Os grupos da DRE (os Departamentos da DRE) com as unidades em que têm linhas; também nos Departamentos dos cenários (20/11/2026). */
export async function gruposDaDRE(db: Db) {
  const ls = await db.linhaDRE.findMany({
    where: { tipo: "ITEM", ativo: true },
    orderBy: { ordem: "asc" },
    select: { grupo: true, grupoSigla: true, unidades: { select: { unidadeNegocio: { select: { id: true } } } } },
  });
  const grupos = new Map<string, { sigla: string; nome: string; unidades: Set<string> }>();
  for (const l of ls) {
    if (!l.grupoSigla || !/\(/.test(l.grupo) || GRUPOS_DE_VOLUME.has(l.grupoSigla)) continue;
    const g = grupos.get(l.grupoSigla) ?? { sigla: l.grupoSigla, nome: l.grupo, unidades: new Set<string>() };
    for (const u of l.unidades) g.unidades.add(u.unidadeNegocio.id);
    grupos.set(l.grupoSigla, g);
  }
  return grupos;
}

/**
 * Os Departamentos (11/11/2026, pedido do Adão; Cadastros Gerais / Controladoria): a ordem, a unidade de negócio
 * (a lista do cadastro Unidades), o nome do departamento, único na unidade, e os Departamentos da DRE (12/11/2026: os grupos
 * da DRE do departamento, pela sigla; só os que têm linhas na unidade, e cada grupo num departamento só da unidade). Inativo,
 * o departamento sai das listas.
 */
const departamentosDoCadastro: DefinicaoCadastro = {
  entidade: "departamentos",
  titulo: "Departamento",
  auditoria: "departamento",
  criar: true,
  excluir: true,
  // A Conferência e os Departamentos da DRE mudam a Classificação (21/12/2026, base teste 3600): as competências não apuradas se
  // reclassificam.
  reclassifica: true,
  campos: [
    { nome: "ordem", rotulo: "Ordem", tipo: "inteiro", estreita: true },
    {
      nome: "unidadeNegocioId",
      rotulo: "Unidade",
      tipo: "opcao",
      obrigatorio: true,
      opcoes: async (db) => (await db.unidadeNegocio.findMany({ orderBy: { codigo: "asc" } })).map((u) => ({ valor: u.id, rotulo: u.nome })),
      ajuda: "A unidade de negócio (cadastro Unidades).",
    },
    { nome: "nome", rotulo: "Departamento", tipo: "texto", obrigatorio: true },
    {
      nome: "gruposDRE",
      rotulo: "Departamentos da DRE",
      tipo: "multipla",
      naTabela: true,
      // Na tabela, pelas siglas, como a tela as chama (03/12/2026: CP); no formulário, pelos nomes dos grupos.
      siglaDaDRE: true,
      opcoes: async (db) => [...(await gruposDaDRE(db)).values()].map((g) => ({ valor: g.sigla, rotulo: g.nome })),
      ajuda: "Os grupos da DRE do departamento, entre os que têm linhas na unidade dele; cada grupo fica num departamento só da unidade.",
    },
    // A Conferência (21/12/2026, base teste 3600, pedido do Adão): a Classificação confere os grupos dos departamentos com Sim.
    {
      nome: "conferencia",
      rotulo: "Conferência",
      tipo: "booleano",
      ajuda:
        "Sim: a Classificação confere, nos grupos da DRE do departamento, o departamento do centro de custo do lançamento e o da conta contábil (as pendências de departamento e de atribuição). Um grupo em mais de um departamento é conferido quando algum deles está com Sim.",
    },
    { nome: "ativo", rotulo: "Ativo", tipo: "booleano" },
  ],
  async listar(db, busca) {
    const ds = await db.departamento.findMany({ orderBy: [{ ordem: "asc" }, { nome: "asc" }], include: { unidadeNegocio: { select: { nome: true } } } });
    return ds.filter((d) => contem(busca, d.nome, d.unidadeNegocio.nome, ...d.gruposDRE)).map(({ unidadeNegocio: _u, ...d }) => d);
  },
  ler: (db, id) => db.departamento.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const nome = exigir(v.nome, "O departamento");
    const unidadeNegocioId = exigir(v.unidadeNegocioId, "A unidade");
    const unidade = await db.unidadeNegocio.findUnique({ where: { id: unidadeNegocioId }, select: { nome: true } });
    if (!unidade) throw new RegraCadastroError(400, "Unidade inválida.");
    const outro = await db.departamento.findUnique({ where: { unidadeNegocioId_nome: { unidadeNegocioId, nome } }, select: { id: true } });
    if (outro && outro.id !== id) throw new RegraCadastroError(409, `Já existe o departamento ${nome} na unidade ${unidade.nome}.`);
    // Os Departamentos da DRE (12/11/2026): grupos que existem, com linhas na unidade, e fora dos outros departamentos ativos dela.
    const gruposDRE = [...new Set(Array.isArray(v.gruposDRE) ? v.gruposDRE.map(String) : [])];
    const grupos = await gruposDaDRE(db);
    for (const s of gruposDRE) {
      const g = grupos.get(s);
      if (!g) throw new RegraCadastroError(400, `O grupo ${s} não está na Estrutura da DRE.`);
      if (!g.unidades.has(unidadeNegocioId)) throw new RegraCadastroError(400, `O grupo ${g.nome} não tem linhas na unidade ${unidade.nome}.`);
    }
    const ativo = v.ativo === undefined ? true : booleano(v.ativo);
    if (ativo && gruposDRE.length) {
      const outros = await db.departamento.findMany({ where: { unidadeNegocioId, ativo: true, ...(id ? { id: { not: id } } : {}) }, select: { nome: true, gruposDRE: true } });
      for (const o of outros) {
        const repetido = gruposDRE.find((s) => o.gruposDRE.includes(s));
        if (repetido) throw new RegraCadastroError(409, `O grupo ${grupos.get(repetido)!.nome} já é do departamento ${o.nome} da unidade ${unidade.nome}.`);
      }
    }
    // Na ordem da DRE.
    const ordemDaDRE = [...grupos.keys()];
    gruposDRE.sort((a, b) => ordemDaDRE.indexOf(a) - ordemDaDRE.indexOf(b));
    return { ordem: inteiro(v.ordem, "A ordem") ?? undefined, unidadeNegocioId, nome, gruposDRE, conferencia: v.conferencia === undefined ? false : booleano(v.conferencia), ativo };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.DepartamentoUncheckedCreateInput;
    if (id) return (await db.departamento.update({ where: { id }, data: dados })).id;
    return (await db.departamento.create({ data: { ...dados, ordem: dados.ordem ?? (await db.departamento.count()) + 1 } })).id;
  },
  remover: async (db, id) => void (await db.departamento.delete({ where: { id } })),
};

// ---------------------------------------------------------- tabela de estacas
const estacas: DefinicaoCadastro = {
  entidade: "tabela-estacas",
  titulo: "Preço de estaca",
  auditoria: "tabela_estaca",
  criar: true,
  excluir: true,
  campos: [
    { nome: "secao", rotulo: "Seção", tipo: "texto", obrigatorio: true },
    { nome: "grupo", rotulo: "Grupo", tipo: "texto", obrigatorio: true },
    { nome: "peca", rotulo: "Peça", tipo: "texto", obrigatorio: true },
    { nome: "precoUnitario", rotulo: "Preço bruto (m³)", tipo: "decimal", obrigatorio: true, moeda: true },
    { nome: "precoLiquido", rotulo: "Preço líquido (m³)", tipo: "decimal", obrigatorio: true, moeda: true },
    { nome: "vigenciaInicio", rotulo: "Vigência: início", rotuloColuna: "Início", tipo: "data", obrigatorio: true },
    { nome: "vigenciaFim", rotulo: "Vigência: fim", rotuloColuna: "Fim", tipo: "data" },
  ],
  listar: async (db, busca) => (await db.tabelaEstaca.findMany({ orderBy: [{ ordem: "asc" }, { secao: "asc" }] })).filter((t) => contem(busca, t.secao, t.grupo, t.peca)),
  ler: (db, id) => db.tabelaEstaca.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const inicio = data(v.vigenciaInicio, "A vigência inicial", true)!;
    const fim = data(v.vigenciaFim, "A vigência final");
    if (fim && fim < inicio) throw new RegraCadastroError(400, "A vigência final é anterior à inicial.");
    const secao = exigir(v.secao, "A seção");
    const grupo = exigir(v.grupo, "O grupo");
    const outro = await db.tabelaEstaca.findUnique({ where: { secao_grupo_vigenciaInicio: { secao, grupo, vigenciaInicio: inicio } }, select: { id: true } });
    if (outro && outro.id !== id) throw new RegraCadastroError(409, "Já existe um preço desta seção e deste grupo com a mesma vigência.");
    return { secao, grupo, peca: exigir(v.peca, "A peça"), precoUnitario: decimal(v.precoUnitario, "O preço bruto"), precoLiquido: decimal(v.precoLiquido, "O preço líquido"), vigenciaInicio: inicio, vigenciaFim: fim };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.TabelaEstacaCreateInput;
    return id ? (await db.tabelaEstaca.update({ where: { id }, data: dados })).id : (await db.tabelaEstaca.create({ data: { ...dados, ordem: (await db.tabelaEstaca.count()) + 1 } })).id;
  },
  // A receita guarda o preço usado em cada item: a tabela não é referenciada.
  remover: async (db, id) => void (await db.tabelaEstaca.delete({ where: { id } })),
};

export const DEFINICOES: Record<string, DefinicaoCadastro> = Object.fromEntries(
  // Os cadastros da Gestão de Colaboradores (06/11/2026), no arquivo deles.
  [centros, contas, reclassificacoes, reclassificacoesFornecedor, estrutura, unidades, linhas, ...indicadoresPorTipo, regrasDeRateio, rateiosSemTarefa, departamentosDoCadastro, tipos, estacas, ...DEFINICOES_COLABORADORES].map((d) => [
    d.entidade,
    d,
  ]),
);
// As Tarefas e os Produtos (18/12/2026), nas abas deles da tela Controladoria.
for (const d of DEFINICOES_TAREFAS_E_PRODUTOS) DEFINICOES[d.entidade] = d;

/** Para a tela e para o log: Decimal e Date viram texto. */
export function apresentar(v: Valores | null) {
  if (!v) return null;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x instanceof Date ? dia(x) : Decimal.isDecimal(x) ? (x as Prisma.Decimal).toString() : x]));
}
