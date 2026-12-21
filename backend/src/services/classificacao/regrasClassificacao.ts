import type {
  AtribuicaoCusto,
  BaldeAlocacao,
  TipoAlocacao,
  TipoConta,
  TipoVerificacao,
  ValidacaoLancamento,
} from "../../generated/prisma/enums.js";
import { ehCentroDeObra } from "./centrosObra.js";

/**
 * Classificação de um lançamento do balancete — a versão sistêmica das colunas
 * G a T da aba `Gastos (Contábil)` do BASE REALIZADO (RESULTADOS).
 *
 * Diferenças deliberadas em relação à planilha:
 *  - o centro de custo é localizado pelo CÓDIGO do RM, não pelo nome;
 *  - a troca de conta (CONTA (ALOC.)) vem do cadastro de reclassificação, e não
 *    de um valor digitado ao lado da linha;
 *  - a verificação compara os NOMES de departamento e atribuição. As siglas
 *    (DEP., ATR.) da planilha são só abreviação visual.
 *
 * Função pura: recebe o cadastro já resolvido e devolve os campos derivados.
 */

export type CentroParaClassificar = {
  id: string;
  departamento: string | null;
  atribuicao: AtribuicaoCusto | null;
  balde: BaldeAlocacao | null;
};

export type ContaParaClassificar = {
  id: string;
  tipoConta: TipoConta;
  departamento: string | null;
  atribuicao: string | null;
  balde: BaldeAlocacao | null;
  linhaDREId: string | null;
  /** Rótulo da linha da DRE — a CONTA DRE da planilha, usado na etiqueta. */
  linhaDREDescricao: string | null;
  /** Sem Resultado (13/11/2026): a conta não vai à DRE, e o movimento não vira pendência. */
  semResultado?: boolean;
  /** O Tipo de Verificação (09/12/2026): Departamento e Atribuição (sem ele), Só Departamento, Só Atribuição ou Por Unidade (14/12/2026). */
  tipoVerificacao?: TipoVerificacao;
};

export type Classificacao = {
  centroCustoId: string | null;
  contaAdotadaId: string;
  departamento: string | null;
  atribuicao: string | null;
  linhaDREId: string | null;
  balde: BaldeAlocacao | null;
  alocacao: TipoAlocacao;
  etiqueta: string;
  validacao: ValidacaoLancamento;
};

/**
 * Departamentos de custo e despesa: só eles passam pela verificação. São
 * também os únicos que contam como parâmetro do centro — ALMOXARIFADO,
 * INVESTIMENTO e REQUISIÇÃO, que a planilha marca com sigla "-", não são
 * departamento da DRE e deixam o centro sem parâmetro.
 * Na base teste 3600 (21/12/2026, pedido do Adão), a lista vem dos Departamentos com Conferência Sim (departamentosConferidos.ts);
 * esta fica para quem não a passa (os testes) e para o exercício sem nenhum departamento cadastrado.
 */
export const DEPARTAMENTOS_VERIFICADOS = new Set([
  "CUSTOS DE PRODUÇÃO (CP)",
  "CUSTOS DE SERVIÇOS: MONTAGEM (CSM)",
  "CUSTOS DE SERVIÇOS: COMPLEMENTARES (CSC)",
  "DESPESAS DE LOGÍSTICA (DL)",
  "DESPESAS TÉCNICAS (DT)",
  "DESPESAS COMERCIAIS (DC)",
  "DESPESAS ADMINISTRATIVAS (DA)",
]);

/** Atribuições de conta que não cabem em centro direto, e em centro indireto. */
const PROIBIDAS_EM_DIRETA = new Set(["Mão de Obra Indireta", "Gastos Gerais Indiretos"]);
const PROIBIDAS_EM_INDIRETA = new Set(["Mão de Obra Direta", "Gastos Gerais Diretos"]);

/**
 * A atribuição da conta cabe na do centro (a <ATR.!> da verificação; desde 23/11/2026, também a conta de cada destino das
 * Redistribuições de Gastos): o centro direto não leva Mão de Obra Indireta nem Gastos Gerais Indiretos, o indireto não leva Mão de
 * Obra Direta nem Gastos Gerais Diretos; as outras atribuições (e o centro sem atribuição) aceitam qualquer uma.
 */
export function atribuicaoCabeNoCentro(atribuicaoDoCentro: AtribuicaoCusto | null, atribuicaoDaConta: string | null) {
  const atr = atribuicaoDaConta ?? "";
  if (atribuicaoDoCentro === "DIRETA") return !PROIBIDAS_EM_DIRETA.has(atr);
  if (atribuicaoDoCentro === "INDIRETA") return !PROIBIDAS_EM_INDIRETA.has(atr);
  return true;
}

/**
 * A unidade de destino de uma Regra de Rateio, pelo balde dela (14/12/2026, o Tipo de Verificação Por Unidade): Matriz (1), Filial (2),
 * Serviços (3: Obras/Montagem e Complementar), Despesas (4), RN (5), Extra-Operacional (6) e Leben (7); a regra Unidade, pela filial do
 * movimento (1 Matriz, 2 Filial). Nula nos rateios entre unidades (Projeto, Produção, Metalurgia, Armadura, Acompanhamento), sem regra e
 * na regra Unidade sem a filial.
 */
const UNIDADE_DO_BALDE: Partial<Record<BaldeAlocacao, number>> = { MATRIZ: 1, FILIAL: 2, OBRAS: 3, COMPLEMENTAR: 3, DESPESAS: 4, RN: 5, EXTRA: 6, LEBEN: 7 };
export function unidadeDoBalde(balde: BaldeAlocacao | null | undefined, filial?: number | null): number | null {
  if (!balde) return null;
  if (balde === "UNIDADE") return filial === 1 || filial === 2 ? filial : null;
  return UNIDADE_DO_BALDE[balde] ?? null;
}

/** Baldes que são chave de rateio; os demais são alocação direta. */
const CHAVES_RATEIO = new Set<BaldeAlocacao>([
  "PROJETO",
  "PRODUCAO",
  "METALURGIA",
  "ARMADURA",
  "ACOMPANHAMENTO",
  "LOGISTICA",
]);

/** Rótulo do balde como a planilha escreve — é o prefixo da etiqueta. */
const ROTULO_BALDE: Partial<Record<BaldeAlocacao, string>> = {
  PRODUCAO: "PRODUÇÃO",
  LOGISTICA: "LOGÍSTICA",
};

/**
 * A coluna LANÇ. OK?, na ordem da fórmula da planilha:
 *  1. o centro tem departamento ou atribuição e a conta não → <ERRO!>;
 *  2. a conta não é de custo nem de despesa → a verificação para;
 *  3. departamento do centro ≠ da conta → <DEP.!>; atribuição incompatível → <ATR.!>.
 * O caso inverso de 1 (conta com parâmetro, centro sem) NÃO é erro: é o caso
 * dos centros de obra, que por definição não têm parâmetro.
 *
 * O Tipo de Verificação da conta (09/12/2026, pedido do Adão: a Manutenção do Maquinário e os Equipamentos Locados do CP nos
 * Gastos Gerais Indiretos, lançados também nos centros diretos): Departamento e Atribuição (TOTAL, o padrão; antes chamado Total)
 * confere o departamento e a atribuição; Só Departamento deixa a atribuição de fora (nem <ATR.!>, nem o <ERRO!> da atribuição); Só
 * Atribuição deixa o departamento de fora (nem <DEP.!>, nem o <ERRO!> do departamento). A atribuição continua sendo conferida só nas
 * contas de custo e despesa.
 *
 * Por Unidade (14/12/2026, pedido do Adão; o plano de contas de 2027) confere só a unidade, nas contas de qualquer departamento: a de
 * destino da Regra de Rateio do centro (unidadeDoBalde, com a filial do movimento na regra Unidade) igual à da Regra de Rateio da conta;
 * diferente, <UNI.!> (ERRO_UNIDADE). O centro sem unidade (sem regra, ou de um rateio entre unidades) não se confere; a conta sem Regra
 * de Rateio, com o centro numa unidade, é o <ERRO!>; a conta de um rateio entre unidades não se confere.
 */
export function verificarLancamento(
  centro: { departamento: string | null; atribuicao: AtribuicaoCusto | null; balde?: BaldeAlocacao | null },
  conta: { departamento: string | null; atribuicao: string | null; tipoVerificacao?: TipoVerificacao; balde?: BaldeAlocacao | null },
  filial?: number | null,
  /** Os grupos que a Classificação confere (21/12/2026, base teste 3600: os dos departamentos com Conferência Sim); sem eles, a lista fixa. */
  verificados: ReadonlySet<string> = DEPARTAMENTOS_VERIFICADOS,
): ValidacaoLancamento {
  const tipo = conta.tipoVerificacao ?? "TOTAL";
  if (tipo === "POR_UNIDADE") {
    const doCentro = unidadeDoBalde(centro.balde, filial);
    if (doCentro === null) return "OK";
    if (!conta.balde) return "ERRO_PARAMETRIZACAO";
    const daConta = unidadeDoBalde(conta.balde, filial);
    return daConta === null || daConta === doCentro ? "OK" : "ERRO_UNIDADE";
  }
  const confereDepartamento = tipo !== "SO_ATRIBUICAO";
  const confereAtribuicao = tipo !== "SO_DEPARTAMENTO";
  if (confereDepartamento && centro.departamento && !conta.departamento) return "ERRO_PARAMETRIZACAO";
  if (confereAtribuicao && centro.atribuicao && !conta.atribuicao) return "ERRO_PARAMETRIZACAO";
  if (!conta.departamento || !verificados.has(conta.departamento)) return "OK";
  if (confereDepartamento && centro.departamento && centro.departamento !== conta.departamento) {
    return "ERRO_DEPARTAMENTO";
  }
  if (confereAtribuicao && !atribuicaoCabeNoCentro(centro.atribuicao, conta.atribuicao)) return "ERRO_ATRIBUICAO";
  return "OK";
}

/** `filial` (14/12/2026): a do movimento, para a regra Unidade no Tipo de Verificação Por Unidade. */
export function classificarLancamento(
  codigoCentroCusto: string | null,
  centro: CentroParaClassificar | null,
  contaAdotada: ContaParaClassificar,
  filial?: number | null,
  /** Os grupos que a Classificação confere (21/12/2026, base teste 3600: os dos departamentos com Conferência Sim); sem eles, a lista fixa. */
  verificados: ReadonlySet<string> = DEPARTAMENTOS_VERIFICADOS,
): Classificacao {
  const obra = codigoCentroCusto !== null && ehCentroDeObra(codigoCentroCusto);
  const centroNaoCadastrado = codigoCentroCusto !== null && !obra && !centro;
  const centroValido = obra ? null : centro;

  // Lançamento sem centro não é verificado: na planilha os dois lados viram "-".
  const semCentro = codigoCentroCusto === null;
  let validacao: ValidacaoLancamento = centroNaoCadastrado
    ? "CENTRO_NAO_CADASTRADO"
    : semCentro
      ? "OK"
      : verificarLancamento(
          {
            departamento:
              centroValido?.departamento && verificados.has(centroValido.departamento)
                ? centroValido.departamento
                : null,
            atribuicao: centroValido?.atribuicao ?? null,
            balde: centroValido?.balde ?? null,
          },
          {
            departamento: contaAdotada.departamento,
            atribuicao: contaAdotada.atribuicao,
            tipoVerificacao: contaAdotada.tipoVerificacao,
            balde: contaAdotada.balde,
          },
          filial,
          verificados,
        );

  if (
    validacao === "OK" &&
    contaAdotada.tipoConta === "ANALITICA" &&
    !contaAdotada.linhaDREId
  ) {
    validacao = "SEM_DESTINO";
  }
  // A conta Sem Resultado (13/11/2026, pedido do Adão) não vai à DRE: o movimento dela não vira pendência, qualquer que
  // seja o centro.
  if (contaAdotada.semResultado) validacao = "OK";

  // RATEIO: o do centro, quando o centro está no cadastro com uma Regra de Rateio
  // (mesmo sendo de obra); senão o da conta. O centro do cadastro sem regra (sem
  // balde: 1, 1.96 e 1.97) segue a conta, como os centros de obra (1.98 e 1.99),
  // que não estão no cadastro (02/12/2026, pedido do Adão).
  const balde = centro?.balde ?? contaAdotada.balde;
  const alocacao: TipoAlocacao = balde && CHAVES_RATEIO.has(balde) ? "RATEIO" : "DIRETO";

  const partes = [
    contaAdotada.departamento ?? "-",
    contaAdotada.atribuicao ?? "-",
    contaAdotada.linhaDREDescricao ?? "-",
  ];
  const etiqueta =
    alocacao === "RATEIO"
      ? [ROTULO_BALDE[balde!] ?? balde!, ...partes].join(".")
      : partes.join(".");

  return {
    centroCustoId: centro?.id ?? null,
    contaAdotadaId: contaAdotada.id,
    departamento: contaAdotada.departamento,
    atribuicao: contaAdotada.atribuicao,
    linhaDREId: contaAdotada.linhaDREId,
    balde,
    alocacao,
    etiqueta,
    validacao,
  };
}

/** O fornecedor como a reclassificação o compara (13/11/2026): o nome do CLI_FORN sem espaços nas pontas e sem caixa. */
export const chaveDoFornecedor = (nome: string) => nome.trim().toUpperCase();

/**
 * A chave de uma Reclassificação por Contestação (14/12/2026): o fornecedor (como chaveDoFornecedor), o código RM do centro de custo do
 * balancete e a conta do balancete — a do movimento e a da regra (o fornecedor, o centro antigo e a conta antiga).
 */
export const chaveDaReclassificacaoPorContestacao = (fornecedor: string, codigoCentroCusto: string, contaId: string) =>
  `${chaveDoFornecedor(fornecedor)}|${codigoCentroCusto.trim()}|${contaId}`;

/**
 * O centro e a conta que valem para um movimento do balancete (13/11/2026), na ordem das correções:
 *  1. a reclassificação por fornecedor: o centro imperativo do fornecedor no lugar do centro do RM — só o centro;
 *  2. a reclassificação por conta, pelo centro do RM (o do balancete), também no movimento que foi para o centro
 *     imperativo: a troca de conta não depende da reclassificação por fornecedor (decisão do Adão, 13/11/2026, depois da
 *     simulação de 01 a 09/2026: com a troca pelo centro imperativo, a VJR ENGENHARIA perdia as trocas Externo → Interno
 *     do centro do RM e mudava de linha na DRE consolidada);
 *  3. por cima das duas, a contestação validada no balancete: o centro novo dela (sem ele, fica o da 1 ou o do RM) e a
 *     conta nova (sem ela, fica a da 2 ou a do RM).
 * Desde 08/12/2026 (pedido do Adão), a reclassificação por conta tem também o Centro de Custo Reclassificado (`centroDestino`, só
 * quando é outro centro): ele vale no lugar do centro do RM, abaixo do imperativo do fornecedor e da contestação — o centro é o da
 * contestação, senão o imperativo, senão o reclassificado, senão o do RM. As reclassificações de antes têm o centro reclassificado
 * igual ao original e não entram em `centroDestino`: para elas, nada muda.
 * `centro` é nulo quando vale o do RM (`codigoCentroCusto`, o do balancete); senão, é o corrigido, com o código dele.
 */
export function corrigirCentroEConta<C extends { codigoRM: string | null }>(
  l: { codigoCentroCusto: string | null; contaResultadoId: string; cliForn: string | null },
  regras: {
    /** "código do centro|conta de origem" → a conta de destino (a reclassificação por conta; a própria, quando só o centro muda). */
    contaDestino: Map<string, string>;
    /** "código do centro|conta de origem" → o Centro de Custo Reclassificado, só quando é outro centro (08/12/2026). */
    centroDestino?: Map<string, C>;
    /** A chave do fornecedor → o centro imperativo (a reclassificação por fornecedor). */
    centroDoFornecedor: Map<string, C>;
  },
  contestacao: { centroNovo: C | null; contaNovaId: string | null } | null,
): { centro: C | null; codigoCentroCusto: string | null; contaId: string; porFornecedor: boolean; porConta: boolean } {
  const imperativo = l.cliForn ? (regras.centroDoFornecedor.get(chaveDoFornecedor(l.cliForn)) ?? null) : null;
  const chave = l.codigoCentroCusto ? `${l.codigoCentroCusto}|${l.contaResultadoId}` : null;
  const destino = chave ? regras.contaDestino.get(chave) : undefined;
  const reclassificado = chave ? (regras.centroDestino?.get(chave) ?? null) : null;
  const centro = contestacao?.centroNovo ?? imperativo ?? reclassificado;
  return {
    centro,
    codigoCentroCusto: centro ? centro.codigoRM : l.codigoCentroCusto,
    contaId: contestacao?.contaNovaId ?? destino ?? l.contaResultadoId,
    porFornecedor: !!imperativo && imperativo.codigoRM !== l.codigoCentroCusto,
    porConta: !!destino,
  };
}

/**
 * O Centro de Custo Reclassificado de cada reclassificação por conta (08/12/2026), pela chave "código do centro|conta de origem"
 * (o `centroDestino` de corrigirCentroEConta): só o que é outro centro e está no cadastro, pelo código RM, como o do balancete.
 */
export function centrosReclassificados<C>(
  reclassificacoes: Array<{ codigoCentroCusto: string; codigoCentroCustoDestino: string; contaOrigemId: string }>,
  centroPorCodigo: Map<string, C>,
): Map<string, C> {
  const m = new Map<string, C>();
  for (const r of reclassificacoes) {
    const c = r.codigoCentroCustoDestino !== r.codigoCentroCusto ? centroPorCodigo.get(r.codigoCentroCustoDestino) : undefined;
    if (c) m.set(`${r.codigoCentroCusto}|${r.contaOrigemId}`, c);
  }
  return m;
}

/** O departamento de uma redistribuição de gastos (13/11/2026): os grupos da DRE dele e, na Produção (Matriz e Filial), a filial. */
export type DepartamentoDaRedistribuicao = { grupos: Set<string>; filial: number | null };
/** Uma redistribuição de gastos, como a classificação a usa (13/11/2026): já filtrada pela vigência da competência. */
export type RegraDeRedistribuicao<C> = {
  id: string;
  /** As contas da DRE (20/11/2026: várias; o movimento de qualquer delas). */
  linhasDRE: Set<string>;
  /** Os departamentos (11/12/2026: um ou mais; o movimento de qualquer deles); vazio: todos. */
  departamentos: DepartamentoDaRedistribuicao[];
  /** As chaves dos fornecedores marcados (chaveDoFornecedor). */
  fornecedores: Set<string>;
  /** O centro, o percentual e a conta da DRE de cada destino (23/11/2026; nula: a conta do movimento). */
  destinos: Array<{ centro: C; percentual: number; linhaDREId: string | null }>;
};

/** A filial de um departamento na redistribuição: a da unidade, na Produção (1 Matriz, 2 Filial); nas demais unidades, todas. */
export const filialDoDepartamento = (codigoDaUnidade: number) => (codigoDaUnidade === 1 || codigoDaUnidade === 2 ? codigoDaUnidade : null);

/** O movimento é do departamento: a linha é de um grupo da DRE dele e, na Produção, a filial é a da unidade. */
export const movimentoNoDepartamento = (d: DepartamentoDaRedistribuicao, grupoSigla: string | null, filial: number) =>
  !!grupoSigla && d.grupos.has(grupoSigla) && (d.filial === null || d.filial === filial);
/** O movimento é de algum dos departamentos da redistribuição (11/12/2026); sem nenhum, de todos. */
export const movimentoNosDepartamentos = (ds: DepartamentoDaRedistribuicao[], grupoSigla: string | null, filial: number) =>
  !ds.length || ds.some((d) => movimentoNoDepartamento(d, grupoSigla, filial));

/**
 * A redistribuição de gastos de um movimento (13/11/2026), ou nula: a que tem a conta da DRE dele entre as suas (a linha da
 * conta que vale depois das reclassificações), o fornecedor dele entre os marcados e um dos departamentos (ou todos). As regras não se
 * sobrepõem (o cadastro recusa); havendo mais de uma, vale a primeira.
 */
export function redistribuicaoDoMovimento<R extends RegraDeRedistribuicao<unknown>>(
  m: { linhaDREId: string | null; grupoSigla: string | null; filial: number; cliForn: string | null },
  regras: R[],
): R | null {
  if (!m.linhaDREId || !m.cliForn) return null;
  const fornecedor = chaveDoFornecedor(m.cliForn);
  const linha = m.linhaDREId;
  return regras.find((r) => r.linhasDRE.has(linha) && r.fornecedores.has(fornecedor) && movimentoNosDepartamentos(r.departamentos, m.grupoSigla, m.filial)) ?? null;
}

/**
 * Uma Reclassificação por Item, como a classificação a usa (12/12/2026): já filtrada pela vigência da competência. As Contas da DRE
 * de origem, a de destino e os códigos dos produtos marcados (sem espaços nas pontas).
 */
export type RegraPorItem = { id: string; linhasOrigem: Set<string>; linhaDestinoId: string; produtos: Set<string> };

/** A Reclassificação por Item de um movimento (12/12/2026), ou nula: a primeira com a conta da DRE dele (a que vale) entre as de origem. */
export function reclassificacaoPorItemDoMovimento<R extends RegraPorItem>(linhaDREId: string | null, regras: R[]): R | null {
  if (!linhaDREId) return null;
  return regras.find((r) => r.linhasOrigem.has(linhaDREId)) ?? null;
}

/** Um item de requisição ou de nota fiscal de um movimento, para a Reclassificação por Item. */
export type ItemDoMovimento = { codigoProduto: string | null; valor: number };

/**
 * A fração do movimento que vai à Conta da DRE de destino (12/12/2026): a soma dos itens dos produtos da regra ÷ a soma de todos os
 * itens do movimento (no centro e na conta dele), de 0 a 1. Sem itens, ou com a soma não positiva, nada vai (0).
 */
export function fracaoDosItens(itens: ItemDoMovimento[], produtos: Set<string>) {
  const total = itens.reduce((s, i) => s + i.valor, 0);
  const doGrupo = itens.reduce((s, i) => s + (i.codigoProduto && produtos.has(i.codigoProduto.trim()) ? i.valor : 0), 0);
  if (!(total > 0) || !(doGrupo > 0)) return 0;
  return Math.min(1, doGrupo / total);
}

/**
 * O valor de um movimento dividido pelos percentuais (0 a 1, somando 1), em centavos (13/11/2026): cada parte arredondada
 * a duas casas e a última com o que falta, para as partes somarem exatamente o valor.
 */
export function partesDoValor(valor: number, percentuais: number[]): number[] {
  const centavos = Math.round(valor * 100);
  let usados = 0;
  return percentuais.map((p, i) => {
    const parte = i === percentuais.length - 1 ? centavos - usados : Math.round(centavos * p);
    usados += parte;
    return parte / 100;
  });
}
