import { getPrismaClient } from "../../config/prisma.js";
import type { MarcacaoCenario, VisualizacaoCenario } from "../../generated/prisma/enums.js";
import type { Acesso } from "../acesso/acesso.js";
import { auditar } from "../auditoriaService.js";
import { nomeDaVisao } from "../cadastros/nomesDasUnidades.js";
import { alcanca, cenariosService, dreDoCenario, dreDoGrupo, rotuloVersao } from "../cenarios/cenariosService.js";
import { cenariosParaEscolha, recusaDoNaoCongelado } from "../cenarios/cenariosCongelados.js";
import { gruposDoCenario } from "../cenarios/centrosCenario.js";
import { calcularCenario, rotuloDaComparacao, type Comparacao } from "../cenarios/indicadoresDoCenario.js";
import { gruposDoRealizado, juntarPelaLigacao, ligarGrupos, type GrupoDaLigacao } from "../cenarios/ligacaoDosGrupos.js";
import { centrosNaDREDoCenario } from "../cenarios/premissasCenario.js";
import { gruposDoRecorte, recorteDoPerfil, veGrupo, type RecorteDoUsuario } from "../cenarios/recorteCenario.js";
import { ehGrupoSemCentro, veSemCentros, type GrupoSemCentro } from "../dre/semCentroService.js";
import { baseDoPercentual, baseDoUnitario, basesDoConsolidado, COD, type VisaoResultados } from "../relatorios/basesResultados.js";
import { basesComAsComparacoes, codigosComValor, grupoNaFonte, linhaNaFonte, parDaAba, type DivisoesDosCenarios, type FonteDaComparacao, type ValoresDaAba } from "../relatorios/comparacaoDasAbas.js";
import { centrosNaDRE } from "../relatorios/centrosNaDRE.js";
import { AGRUPAMENTO_DOS_CENTROS, agrupamentoDaVisao, basesDosServicos } from "../relatorios/custosDeServicosAgrupados.js";
import { montarDepartamentos } from "../relatorios/departamentosDaDRE.js";
import { arquivoDeIndicadores, arquivoDeResultados, identificacaoLivre, linhaComUnitario, type Bloco, type Formato } from "../relatorios/exportacaoRelatoriosService.js";
import { indicadoresService, posicaoDosIndicadores } from "../relatorios/indicadoresService.js";
import { ROTULO_DO_TIPO, TIPOS_DE_INDICADOR, type TipoDeIndicador } from "../relatorios/tiposDeIndicador.js";
import { codigosDaUnidade, codigosDaVisao, estrutura, mesesDoExercicio, montar, orcadoDaVisao, resultadosService, valoresDaVisao, type LinhaEstrutura } from "../relatorios/resultadosService.js";
import { linhasDoNegocio } from "../resultadosLinha/basesDasLinhas.js";
import { resultadosLinhaService } from "../resultadosLinha/resultadosLinhaService.js";
import { plural } from "../../utils/plural.js";

/**
 * Os Comparativos de Resultados (08/12/2026, pedido do Adão; Análises Gerenciais, acima dos Cenários Analíticos): a lista dos
 * comparativos e a tela de cada um, uma cópia dos Resultados Empresariais › Resultados em que o realizado dá lugar aos **Valores de
 * Referência** (o realizado de um exercício ou um cenário, sintético ou analítico) e o orçado, aos **Valores para Comparação** (de um a
 * quatro: cenários e, no máximo uma vez no comparativo, o realizado). Sem a Comparação e o Pesquisar dos Resultados Empresariais, e
 * sem os extratos (nada abre os lançamentos).
 *
 * - **As colunas:** os meses da referência até o escolhido (o realizado: as competências fechadas; o cenário: os doze meses) e o total
 *   deles; cada comparação, no mês escolhido (o mesmo número do mês, no exercício dela, como na Comparação dos Resultados Empresariais) e
 *   no acumulado de janeiro até ele. Com uma comparação, também a Diferença, o Atingimento e a Eficiência (a Comparação Padrão); com
 *   mais, lado a lado (a Comparação PROVA). A cor das colunas de cada comparação vem da posição dela (as cores dos cenários da PROVA:
 *   `POSICOES`); as linhas trazem os valores em `prova`, pela posição.
 * - **As abas:** o Consolidado e as unidades; com a referência no realizado ou num cenário analítico, também Departamentos, Centros de
 *   Custo e Linhas (o sintético não tem centros de custo nem linhas). Desde 08/12/2026 (pedido do Adão: as regras de comparação das
 *   outras abas), os Centros de Custo e as Linhas também trazem as comparações (comparacaoDasAbas.ts): cada uma no mesmo grupo (pelos
 *   centros, ligacaoDosGrupos.ts) ou na mesma linha; uma comparação num cenário sintético, sem centros de custo nem linhas, fica fora
 *   (`semCentros`, `comparacoesSemLinhas` avisam). Os agrupadores S/ Centro de Custo são só do realizado: sem as comparações.
 * - **Quem vê:** Particular, quem o criou e o Administrador; Pública, todos os que leem a tela. Um comparativo Público só usa cenários
 *   públicos; o cenário que ficar particular depois sai da tela de quem não o vê (a referência fica indisponível, com o aviso).
 * - **Quem altera e exclui:** quem o criou e o Administrador, com a edição da tela.
 * - **O Painel de Bordo** (08/12/2026, pedido do Adão: a segunda tela do comparativo, como nos Resultados Empresariais): os indicadores
 *   da referência contra os de cada comparação, uma aba por tipo (`indicadores`), e as Variações, com as visões da tela Resultados.
 */

export class ComparativoError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** Os Valores de Referência ou um dos Valores para Comparação: o realizado de um exercício ou um cenário. */
export type Fonte = { tipo: "REALIZADO"; ano: number } | { tipo: "CENARIO"; cenarioId: string };
export type DadosDoComparativo = { nome: string; referencia: Fonte; comparacoes: Fonte[]; visualizacao: VisualizacaoCenario };
/** O usuário da tela: `edita`, a edição da tela no perfil; `recorte`, o do perfil (os centros de custo dos cenários analíticos). */
export type UsuarioDoComparativo = { id: string; nome: string; admin: boolean; edita: boolean; acesso: Acesso; recorte: RecorteDoUsuario | null };
type Visao = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * As posições das comparações (a primeira, a segunda…): cada uma com as cores de um dos cenários da Comparação PROVA dos Resultados
 * Empresariais — a primeira no preto e cinza do orçado, a segunda no cinza do Forecast, a terceira no ouro forte do Vendido e a quarta
 * no ouro fraco do Anterior. A marcação aqui é só a chave da posição (a cor e o campo `prova` das linhas), e não a do cenário.
 */
export const POSICOES: MarcacaoCenario[] = ["ORCAMENTO_EMPRESARIAL", "PREVISAO", "RESULTADOS_VENDIDOS", "RESULTADOS_ANTERIORES"];
export const MAXIMO_DE_COMPARACOES = POSICOES.length;

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const MESES_POR_EXTENSO = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const rotuloMes = (ano: number, mes: number) => `${MESES[mes - 1]}/${String(ano).slice(2)}`;
const arredonda = (x: number, casas: number) => Math.round(x * 10 ** casas) / 10 ** casas;
const divide = (a: number, b: number | undefined) => (b === undefined || b === 0 ? null : arredonda(a / b, 8));
const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));

export type CenarioDaFonte = {
  id: string;
  nome: string;
  ano: number;
  tipo: string;
  versao: number;
  marcacao: MarcacaoCenario | null;
  visualizacao: VisualizacaoCenario;
  criadoPorId: string | null;
  compartilhamentos: unknown;
  /** A versão mais recente da família do cenário (a etiqueta Vigente); sem a informação, vigente. */
  vigente?: boolean;
};
const CAMPOS_DO_CENARIO = { id: true, nome: true, ano: true, tipo: true, versao: true, marcacao: true, visualizacao: true, criadoPorId: true, compartilhamentos: true } as const;

/** Uma fonte com o nome e o rótulo das colunas, e se o usuário a alcança (o cenário existe e ele o vê; o realizado tem competência fechada). */
export type FonteDescrita = {
  chave: string;
  tipo: "REALIZADO" | "CENARIO";
  ano: number | null;
  cenarioId: string | null;
  /** SINTETICO ou ANALITICO (o cenário); null no realizado e no cenário excluído. */
  tipoCenario: string | null;
  /** O nome por extenso: "Realizado 2026" ou "Orçamento Empresarial VER01 · 2027". */
  nome: string;
  /** O nome curto das colunas: "Realizado", a marcação do cenário (Orçado, Forecast, Anterior, Vendido) ou o nome e a versão dele. */
  rotulo: string;
  disponivel: boolean;
  /** Por que a fonte não está disponível. */
  motivo: string | null;
  particular: boolean;
  /**
   * As partes do nome e as etiquetas (08/12/2026, a legenda da tela do comparativo): o nome sem a versão ("Realizado" no realizado), a
   * versão, a marcação e se é a versão vigente (no cenário) e as competências fechadas do exercício (no realizado).
   */
  nomeCurto: string;
  versao: number | null;
  marcacao: MarcacaoCenario | null;
  vigente: boolean | null;
  competenciasFechadas: number | null;
};
export type FonteDaTela = FonteDescrita & { fonte: Fonte; cenario: CenarioDaFonte | null };
/** Uma comparação na tela: a posição (a chave dela nas linhas e a cor) e os rótulos das colunas do mês e do acumulado. */
export type ComparacaoDaTela = FonteDaTela & { posicao: MarcacaoCenario };

const chaveDaFonte = (f: Fonte) => (f.tipo === "REALIZADO" ? `REALIZADO:${f.ano}` : `CENARIO:${f.cenarioId}`);

function lerFonte(x: unknown): Fonte | null {
  if (!x || typeof x !== "object") return null;
  const f = x as Record<string, unknown>;
  if (f.tipo === "REALIZADO" && typeof f.ano === "number") return { tipo: "REALIZADO", ano: f.ano };
  if (f.tipo === "CENARIO" && typeof f.cenarioId === "string") return { tipo: "CENARIO", cenarioId: f.cenarioId };
  return null;
}
const lerFontes = (x: unknown) => (Array.isArray(x) ? x.map(lerFonte).filter((f): f is Fonte => f !== null) : []);

/** Os exercícios com alguma competência fechada (o realizado que a tela mostra), com os meses fechados de cada um. */
async function exerciciosFechados() {
  const cs = await getPrismaClient().competencia.findMany({ where: { status: "FECHADA", apuradaEm: { not: null } }, select: { ano: true, mes: true }, orderBy: [{ ano: "desc" }, { mes: "asc" }] });
  const porAno = new Map<number, number[]>();
  for (const c of cs) porAno.set(c.ano, [...(porAno.get(c.ano) ?? []), c.mes]);
  return porAno;
}

/** O nome e o rótulo de uma fonte, e se o usuário a alcança. */
export function descrever(f: Fonte, cenarios: Map<string, CenarioDaFonte>, fechados: Map<number, number[]>, u: UsuarioDoComparativo): FonteDaTela {
  if (f.tipo === "REALIZADO") {
    const tem = (fechados.get(f.ano) ?? []).length > 0;
    return {
      fonte: f,
      cenario: null,
      chave: chaveDaFonte(f),
      tipo: "REALIZADO",
      ano: f.ano,
      cenarioId: null,
      tipoCenario: null,
      nome: `Realizado ${f.ano}`,
      rotulo: "Realizado",
      disponivel: tem,
      motivo: tem ? null : `nenhuma competência de ${f.ano} está fechada`,
      particular: false,
      nomeCurto: "Realizado",
      versao: null,
      marcacao: null,
      vigente: null,
      competenciasFechadas: (fechados.get(f.ano) ?? []).length,
    };
  }
  const c = cenarios.get(f.cenarioId) ?? null;
  if (!c)
    return { fonte: f, cenario: null, chave: chaveDaFonte(f), tipo: "CENARIO", ano: null, cenarioId: f.cenarioId, tipoCenario: null, nome: "Cenário excluído", rotulo: "Cenário excluído", disponivel: false, motivo: "o cenário foi excluído", particular: false, nomeCurto: "Cenário excluído", versao: null, marcacao: null, vigente: null, competenciasFechadas: null };
  const ve = alcanca(c, u);
  return {
    fonte: f,
    cenario: c,
    chave: chaveDaFonte(f),
    tipo: "CENARIO",
    ano: c.ano,
    cenarioId: c.id,
    tipoCenario: c.tipo,
    nome: `${c.nome} ${rotuloVersao(c.versao)} · ${c.ano}`,
    // A marcação do cenário (Orçado, Forecast…) ou, sem ela, o nome e a versão.
    rotulo: c.marcacao ? rotuloDaComparacao(c.marcacao) : `${c.nome} ${rotuloVersao(c.versao)}`,
    disponivel: ve,
    motivo: ve ? null : `o cenário ${c.nome} é particular de outro usuário`,
    particular: c.visualizacao === "PARTICULAR",
    nomeCurto: c.nome,
    versao: c.versao,
    marcacao: c.marcacao,
    vigente: c.vigente ?? true,
    competenciasFechadas: null,
  };
}

async function cenariosDasFontes(fontes: Fonte[]) {
  const ids = [...new Set(fontes.flatMap((f) => (f.tipo === "CENARIO" ? [f.cenarioId] : [])))];
  const prisma = getPrismaClient();
  const cs = ids.length ? await prisma.cenario.findMany({ where: { id: { in: ids } }, select: { ...CAMPOS_DO_CENARIO, familiaId: true } }) : [];
  // A versão vigente (a etiqueta Vigente): a maior da família (o id da VER00, ou o próprio cenário sem família).
  const familias = [...new Set(cs.map((c) => c.familiaId ?? c.id))];
  const versoes = familias.length
    ? await prisma.cenario.findMany({ where: { OR: [{ id: { in: familias } }, { familiaId: { in: familias } }] }, select: { id: true, familiaId: true, versao: true } })
    : [];
  const maior = new Map<string, number>();
  for (const v of versoes) maior.set(v.familiaId ?? v.id, Math.max(maior.get(v.familiaId ?? v.id) ?? 0, v.versao));
  return new Map(cs.map(({ familiaId, ...c }) => [c.id, { ...c, vigente: c.versao === (maior.get(familiaId ?? c.id) ?? c.versao) } as CenarioDaFonte]));
}

export const veComparativo = (c: { visualizacao: VisualizacaoCenario; criadoPorId: string }, u: UsuarioDoComparativo) => c.visualizacao === "PUBLICA" || u.admin || c.criadoPorId === u.id;
export const alteraComparativo = (c: { criadoPorId: string }, u: UsuarioDoComparativo) => u.edita && (u.admin || c.criadoPorId === u.id);

async function obterVisivel(id: string, u: UsuarioDoComparativo) {
  const c = await getPrismaClient().comparativoResultados.findUnique({ where: { id } });
  if (!c || !veComparativo(c, u)) throw new ComparativoError(404, "Comparativo não encontrado.");
  return c;
}

/** Os valores de um comparativo para a tela: a referência (alcançável, ou o erro) e as comparações alcançáveis, cada uma na posição dela. */
async function fontesDaTela(id: string, u: UsuarioDoComparativo) {
  const c = await obterVisivel(id, u);
  const referencia = lerFonte(c.referencia);
  if (!referencia) throw new ComparativoError(409, "O comparativo está sem os Valores de Referência: edite-o e escolha-os.");
  const comparacoes = lerFontes(c.comparacoes);
  const [cenarios, fechados] = await Promise.all([cenariosDasFontes([referencia, ...comparacoes]), exerciciosFechados()]);
  const ref = descrever(referencia, cenarios, fechados, u);
  if (!ref.disponivel) throw new ComparativoError(409, `Os Valores de Referência (${ref.nome}) não estão disponíveis: ${ref.motivo}. Edite o comparativo e escolha outros.`);
  const todas = comparacoes.map((f, k) => ({ ...descrever(f, cenarios, fechados, u), posicao: POSICOES[k] }));
  return { comparativo: c, ref, comparacoes: todas.filter((x) => x.disponivel) as ComparacaoDaTela[], fora: todas.filter((x) => !x.disponivel), fechados };
}

const exigirComCentros = (ref: FonteDaTela) => {
  if (ref.tipo === "CENARIO" && ref.tipoCenario !== "ANALITICO")
    throw new ComparativoError(400, "Os Valores de Referência são um cenário sintético, sem centros de custo, departamentos abertos pelos centros nem linhas.");
};

/** O usuário dos serviços dos cenários (o recorte do perfil nos centros de custo dos analíticos). */
const usuarioDoCenario = (u: UsuarioDoComparativo) => ({ id: u.id, nome: u.nome, admin: u.admin, recorte: u.recorte });

// ---- Os valores ---------------------------------------------------------------------------------------------------------------

/**
 * A referência numa visão, de janeiro até `ate`: os meses (com valor ou não), os valores, as bases (as do Consolidado em Despesas, no
 * Extra-Operacional, no RN e na Leben, com a ROL dele no topo) e as linhas que entram mesmo sem valor (as da unidade na Estrutura da DRE,
 * como nos Resultados Empresariais e nos analíticos). O realizado: só as competências fechadas, como nos Resultados Empresariais.
 */
async function serieDaReferencia(ref: FonteDaTela, visao: Visao, ate: number | undefined) {
  if (ref.fonte.tipo === "REALIZADO") {
    const { ultimo, meses } = await mesesDoExercicio(ref.fonte.ano, ate, true);
    const competencias = meses.map((m) => m.competenciaId);
    const valores = await valoresDaVisao(competencias, visao);
    const consolidado = basesDoConsolidado(visao) ? await valoresDaVisao(competencias, 0) : valores;
    if (visao >= 4) valores.forEach((m, i) => consolidado[i].has(COD.RO) && m.set(COD.RO, consolidado[i].get(COD.RO)!));
    const apurado = meses.map((m) => m.competenciaId !== null);
    // As linhas da visão (08/12/2026: também no Consolidado), como os Resultados Empresariais.
    const extras = apurado.some(Boolean) ? await codigosDaVisao(visao) : [];
    return { ano: ref.fonte.ano, ate: ultimo, meses: meses.map((m) => ({ mes: m.mes, rotulo: m.rotulo, apurado: m.competenciaId !== null })), competencias, apurado, valores, consolidado, extras };
  }
  const c = ref.cenario!;
  const fim = ate ?? 12;
  const d = await dreDoCenario(c.id, visao);
  const apurado = d.comValor.slice(0, fim);
  // No RN, no Extra-Operacional e na Leben dos analíticos, as contas que a Estrutura da DRE dá a eles (como a tela Resultados deles);
  // nos sintéticos (08/12/2026), as linhas da visão, com zero nas que o cenário não tem (como a tela Resultados deles).
  const extras = !apurado.some(Boolean)
    ? []
    : c.tipo === "ANALITICO"
      ? visao === 5 || visao === 6 || visao === 7
        ? await codigosDaUnidade(visao)
        : []
      : await codigosDaVisao(visao);
  return {
    ano: c.ano,
    ate: fim,
    meses: Array.from({ length: fim }, (_, k) => ({ mes: k + 1, rotulo: rotuloMes(c.ano, k + 1), apurado: apurado[k] })),
    competencias: [] as Array<string | null>,
    apurado,
    valores: d.valores.slice(0, fim),
    consolidado: d.consolidado.slice(0, fim),
    extras,
  };
}

/** As competências fechadas de um exercício de janeiro até `ate`, uma por mês (null: o mês sem competência fechada). */
async function competenciasFechadas(ano: number, ate: number) {
  const cs = await getPrismaClient().competencia.findMany({ where: { ano, mes: { lte: ate }, status: "FECHADA", apuradaEm: { not: null } }, select: { id: true, mes: true } });
  return Array.from({ length: ate }, (_, i) => cs.find((c) => c.mes === i + 1)?.id ?? null);
}

type Periodos = { mes: Map<string, number>; total: Map<string, number> };
/** Os valores de uma comparação numa visão: os do mês `ate` e o acumulado de janeiro até ele, da visão e do Consolidado (as bases). */
export type ValoresDaComparacao = { daVisao: Periodos; doConsolidado: Periodos; mesComValor: boolean; algumComValor: boolean; mesesSemValor: number[] };

/**
 * Uma comparação numa visão: o cenário, como o orçado dos Resultados Empresariais (orcadoDaVisao, pelo id); o realizado, pelas
 * competências fechadas do exercício dele até o mesmo mês (o mês sem competência fechada fica sem valor, e o acumulado soma só os
 * fechados), com a ROL do Consolidado em Despesas, no Extra-Operacional, no RN e na Leben.
 */
async function valoresDaComparacao(f: ComparacaoDaTela, visao: Visao, ate: number): Promise<ValoresDaComparacao> {
  if (f.fonte.tipo === "CENARIO") {
    const o = await orcadoDaVisao(visao, ate, { cenarioId: f.fonte.cenarioId });
    return { daVisao: o.daVisao, doConsolidado: o.doConsolidado, mesComValor: true, algumComValor: true, mesesSemValor: [] };
  }
  const competencias = await competenciasFechadas(f.fonte.ano, ate);
  const [daVisao, doConsolidado] = await Promise.all([valoresDaVisao(competencias, visao), visao === 0 ? null : valoresDaVisao(competencias, 0)]);
  const consolidado = doConsolidado ?? daVisao;
  if (visao >= 4) daVisao.forEach((m, i) => consolidado[i].has(COD.RO) && m.set(COD.RO, consolidado[i].get(COD.RO)!));
  const periodos = (porMes: Array<Map<string, number>>): Periodos => {
    const r: Periodos = { mes: new Map(), total: new Map() };
    porMes.forEach((m, i) => {
      for (const [codigo, v] of m) {
        r.total.set(codigo, (r.total.get(codigo) ?? 0) + v);
        if (i === ate - 1) r.mes.set(codigo, v);
      }
    });
    return r;
  };
  return {
    daVisao: periodos(daVisao),
    doConsolidado: periodos(consolidado),
    mesComValor: competencias[ate - 1] !== null,
    algumComValor: competencias.some((c) => c !== null),
    mesesSemValor: competencias.flatMap((c, i) => (c === null ? [i + 1] : [])),
  };
}

const CELULA_VAZIA = { valor: null, pct: null, unitario: null };
/** A célula de uma comparação numa linha: o valor, o % e o R$/m³ sobre as bases da própria comparação, como o orçado dos Resultados Empresariais. */
export function celulaDaComparacao(o: ValoresDaComparacao, visao: Visao, l: LinhaEstrutura, periodo: "mes" | "total") {
  if (periodo === "mes" ? !o.mesComValor : !o.algumComValor) return CELULA_VAZIA;
  const bases = basesDoConsolidado(visao) ? o.doConsolidado : o.daVisao;
  const v = arredonda(o.daVisao[periodo].get(l.codigo) ?? 0, 4);
  const bp = baseDoPercentual(visao, l);
  const bu = baseDoUnitario(l);
  return { valor: v, pct: bp ? divide(v, bases[periodo].get(bp)) : null, unitario: bu ? divide(v, bases[periodo].get(bu)) : null };
}

/** As linhas com valor diferente de zero numa comparação (entram na tabela mesmo sem a referência, como as do orçado). */
const comValor = (o: ValoresDaComparacao) => [...o.daVisao.total, ...o.daVisao.mes].filter(([, v]) => arredonda(v, 4) !== 0).map(([codigo]) => codigo);

/** As comparações na resposta: a posição (a chave nas linhas), o nome, o rótulo e os rótulos das colunas do mês e do acumulado. */
export const comparacoesDaResposta = (cs: ComparacaoDaTela[], ate: number) =>
  cs.map((c) => ({
    chave: c.posicao,
    nome: c.nome,
    rotulo: c.rotulo,
    ano: c.ano,
    tipo: c.tipo,
    rotuloDoMes: `${c.rotulo.toUpperCase()} ${rotuloMes(c.ano!, ate)}`,
    rotuloDoTotal: `${c.rotulo.toUpperCase()} TOTAL/${String(c.ano).slice(2)}`,
  }));

/** O aviso das comparações no realizado com meses ainda não fechados até o escolhido (na tabela e nos indicadores). */
export function avisosDoRealizado(
  cs: Array<Pick<ComparacaoDaTela, "tipo" | "nome" | "ano">>,
  os: Array<Pick<ValoresDaComparacao, "mesesSemValor">>,
  /** O fim do aviso: na tabela, a soma; nos indicadores, o acumulado de cada um pelo modo dele. */
  acumulado = "o acumulado dele soma só os meses fechados",
) {
  return cs.flatMap((c, k) => {
    const sem = os[k].mesesSemValor;
    if (c.tipo !== "REALIZADO" || !sem.length) return [];
    const meses = lista(sem.map((m) => rotuloMes(c.ano!, m)));
    return [`${c.nome}: ${sem.length === 1 ? "a competência" : "as competências"} ${meses} ${sem.length === 1 ? "não está fechada" : "não estão fechadas"}; ${acumulado}.`];
  });
}

/** Uma comparação como fonte das abas de grupo e de linha (comparacaoDasAbas.ts): o cenário, com o tipo, ou o realizado de um exercício. */
const fonteDaComparacao = (c: ComparacaoDaTela): FonteDaComparacao =>
  c.fonte.tipo === "CENARIO" ? { tipo: "CENARIO", cenarioId: c.fonte.cenarioId, analitico: c.tipoCenario === "ANALITICO" } : { tipo: "REALIZADO", ano: c.fonte.ano };

/**
 * As comparações numa aba de grupo de centros ou de linha (08/12/2026): as que têm a dimensão, nas colunas (em `prova`, pela posição, como
 * nas visões), com o aviso do realizado; os nomes das sem ela (os cenários sintéticos), para o aviso da tela; e as bases do CS agrupado.
 */
function comparacoesNaAba<L extends { codigo: string; tipo: string; grupoSigla: string }>(cs: ComparacaoDaTela[], os: Array<ValoresDaAba | null>, linhas: L[], visao: VisaoResultados, ate: number) {
  const com = cs.flatMap((c, k) => (os[k] ? [{ c, o: os[k]! }] : []));
  return {
    comparacoes: comparacoesDaResposta(
      com.map((x) => x.c),
      ate,
    ),
    avisos: avisosDoRealizado(
      com.map((x) => x.c),
      com.map((x) => x.o),
    ),
    sem: cs.filter((_, k) => !os[k]).map((c) => c.nome),
    linhas: linhas.map((l) => (l.tipo === "SECAO" ? l : { ...l, prova: Object.fromEntries(com.map((x) => [x.c.posicao, parDaAba(x.o, visao, l)])) })),
    bases: com.map((x) => ({ chave: x.c.posicao as string, valores: x.o })),
  };
}

/** Os grupos de centros por conta (os doze meses) em mapas por período: os meses de janeiro a `ate`. */
const porMes = (m: Map<string, Map<string, number[]>>, ate: number, entra: (g: string) => boolean = () => true) =>
  new Map([...m].filter(([g]) => entra(g)).map(([g, contas]) => [g, Array.from({ length: ate }, (_, k) => new Map([...contas].map(([codigo, l]) => [codigo, l[k] ?? 0])))] as const));
/** Os grupos de centros por conta (os doze meses) no mês `ate` e no acumulado de janeiro até ele. */
const noMesENoTotal = (m: Map<string, Map<string, number[]>>, ate: number, entra: (g: string) => boolean = () => true) =>
  new Map<string, Array<Map<string, number>>>(
    [...m]
      .filter(([g]) => entra(g))
      .map(([g, contas]) => [g, [new Map([...contas].map(([c, l]) => [c, l[ate - 1] ?? 0])), new Map([...contas].map(([c, l]) => [c, l.slice(0, ate).reduce((s, v) => s + v, 0)]))]]),
  );

// ---- Os indicadores (o Painel de Bordo) ---------------------------------------------------------------------------------------

/**
 * O cenário das metas do realizado (os indicadores que usam a meta de um cenário — os do GME 4 e 8: as médias móveis da demanda sobre a
 * capacidade e os atingimentos acumulados — e o item [META] das fórmulas): nos Resultados Empresariais, o cenário da Comparação; aqui, a
 * referência, quando é um cenário, ou o primeiro cenário das comparações; sem nenhum, o cenário marcado como Orçamento Empresarial.
 */
export function cenarioDasMetas(fontes: Array<Pick<FonteDaTela, "fonte">>): Comparacao {
  const f = fontes.map((x) => x.fonte).find((x) => x.tipo === "CENARIO");
  return f?.tipo === "CENARIO" ? { cenarioId: f.cenarioId } : "ORCAMENTO_EMPRESARIAL";
}

/** Os valores de um indicador numa fonte: o de cada mês de janeiro até o escolhido e o acumulado até ele. */
type ValoresDoIndicador = { meses: Array<number | null>; total: number | null };

/** Os meses de janeiro até `fim` de um exercício sem competência fechada (o realizado de uma comparação). */
export const mesesSemFechamento = (fechados: number[] | undefined, fim: number) => Array.from({ length: fim }, (_, k) => k + 1).filter((m) => !(fechados ?? []).includes(m));

/**
 * Os indicadores de um cenário até `fim`, pelo nome: os valores do cálculo dele (os da tela Painel de Bordo do cenário) e o acumulado de
 * janeiro até `fim`; sem o valor no cenário, o mês (ou o acumulado) fica sem valor.
 */
async function indicadoresDoCenario(cenarioId: string, fim: number) {
  const calculo = await calcularCenario(cenarioId);
  return { calculo, valores: new Map(calculo.indicadores.map((i): [string, ValoresDoIndicador] => [i.indicador.nome, { meses: i.partes.slice(0, fim).map((p) => p?.valor ?? null), total: calculo.acumulado(i, fim) }])) };
}

/**
 * Uma comparação nos indicadores: o cenário, pelo cálculo dele; o realizado, pelos indicadores dos Resultados Empresariais até o mesmo mês
 * (o mês sem competência fechada fica sem valor, e o acumulado vai só pelos fechados).
 */
async function indicadoresDaComparacao(c: ComparacaoDaTela, fim: number, metas: Comparacao, tipos?: TipoDeIndicador[]): Promise<Map<string, ValoresDoIndicador>> {
  if (c.fonte.tipo === "CENARIO") return (await indicadoresDoCenario(c.fonte.cenarioId, fim)).valores;
  const r = await indicadoresService.listar(c.fonte.ano, fim, true, metas, [], tipos);
  return new Map(r.indicadores.map((i) => [i.nome, { meses: i.meses, total: i.total }]));
}

/** Os rótulos das colunas de uma fonte nos indicadores: "ORÇADO SET/26" e "ORÇADO ACUM./26". */
const rotulosDosIndicadores = (f: Pick<FonteDescrita, "rotulo" | "ano">, fim: number) => ({
  rotuloDoMes: `${f.rotulo.toUpperCase()} ${rotuloMes(f.ano!, fim)}`,
  rotuloDoAcumulado: `${f.rotulo.toUpperCase()} ACUM./${String(f.ano).slice(2)}`,
});

// ---- O serviço ----------------------------------------------------------------------------------------------------------------

function nomeValido(nome: string) {
  const n = nome.trim();
  if (!n || n.length > 80) throw new ComparativoError(400, "Dê um nome ao comparativo (até 80 caracteres).");
  return n;
}

/** Os cenários escolhidos agora (08/12/2026): os das fontes que não estavam gravadas no comparativo, sem repetir. */
export function cenariosEscolhidosAgora(fontes: Fonte[], gravadas: Fonte[]) {
  const jaGravadas = new Set(gravadas.map(chaveDaFonte));
  return [...new Set(fontes.flatMap((f) => (f.tipo === "CENARIO" && !jaGravadas.has(chaveDaFonte(f)) ? [f.cenarioId] : [])))];
}

/**
 * Confere as escolhas do cadastro: as fontes existem, o usuário as vê, nenhuma se repete, o realizado entra uma vez só e o Público só usa
 * cenários públicos. Desde 08/12/2026 (pedido do Adão), o cenário escolhido agora é congelado; os já gravados no comparativo (`gravadas`,
 * ao alterar) se regravam mesmo sem estar.
 */
async function validar(d: DadosDoComparativo, u: UsuarioDoComparativo, gravadas: Fonte[] = []) {
  const nome = nomeValido(d.nome);
  if (!d.comparacoes.length) throw new ComparativoError(400, "Escolha ao menos um dos Valores para Comparação.");
  if (d.comparacoes.length > MAXIMO_DE_COMPARACOES) throw new ComparativoError(400, `Escolha até ${MAXIMO_DE_COMPARACOES} Valores para Comparação.`);
  const todas = [d.referencia, ...d.comparacoes];
  const chaves = todas.map(chaveDaFonte);
  if (new Set(chaves).size !== chaves.length) throw new ComparativoError(400, "Os mesmos valores aparecem mais de uma vez: cada escolha (a referência e as comparações) tem de ser diferente das outras.");
  if (todas.filter((f) => f.tipo === "REALIZADO").length > 1) throw new ComparativoError(400, "O realizado entra uma vez só no comparativo: nos Valores de Referência ou num dos Valores para Comparação.");
  const [cenarios, fechados] = await Promise.all([cenariosDasFontes(todas), exerciciosFechados()]);
  for (const f of todas) {
    const x = descrever(f, cenarios, fechados, u);
    if (!x.disponivel) throw new ComparativoError(400, f.tipo === "REALIZADO" ? `Realizado ${f.ano}: nenhuma competência do exercício está fechada.` : "Cenário não encontrado.");
    if (d.visualizacao === "PUBLICA" && x.particular)
      throw new ComparativoError(400, `O cenário ${x.cenario!.nome} ${rotuloVersao(x.cenario!.versao)} é particular: um comparativo Público só usa cenários públicos. Escolha a visualização Particular ou outro cenário.`);
  }
  const novos = cenariosEscolhidosAgora(todas, gravadas);
  if (novos.length) {
    const cs = await getPrismaClient().cenario.findMany({ where: { id: { in: novos } }, select: { nome: true, versao: true, versaoSalvaEm: true } });
    const recusa = cs.map(recusaDoNaoCongelado).find((r) => r !== null);
    if (recusa) throw new ComparativoError(400, recusa);
  }
  return { nome, referencia: d.referencia, comparacoes: d.comparacoes, visualizacao: d.visualizacao };
}

/** A descrição das escolhas na Auditoria. */
async function descricaoDasFontes(d: { referencia: Fonte; comparacoes: Fonte[] }, u: UsuarioDoComparativo) {
  const [cenarios, fechados] = await Promise.all([cenariosDasFontes([d.referencia, ...d.comparacoes]), exerciciosFechados()]);
  return { referencia: descrever(d.referencia, cenarios, fechados, u).nome, comparacoes: d.comparacoes.map((f) => descrever(f, cenarios, fechados, u).nome) };
}

export const comparativosResultadosService = {
  /** Os comparativos que o usuário vê (os seus e os públicos; o Administrador, todos), com as escolhas por extenso. */
  async listar(u: UsuarioDoComparativo) {
    const todos = (await getPrismaClient().comparativoResultados.findMany({ orderBy: { nome: "asc" } })).filter((c) => veComparativo(c, u));
    const fontes = todos.flatMap((c) => [lerFonte(c.referencia), ...lerFontes(c.comparacoes)].filter((f): f is Fonte => f !== null));
    const [cenarios, fechados] = await Promise.all([cenariosDasFontes(fontes), exerciciosFechados()]);
    const nomeDe = (f: Fonte | null) => (f ? descrever(f, cenarios, fechados, u) : null);
    return {
      comparativos: todos
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        .map((c) => {
          const ref = nomeDe(lerFonte(c.referencia));
          const comps = lerFontes(c.comparacoes).map((f) => nomeDe(f)!);
          return {
            id: c.id,
            nome: c.nome,
            visualizacao: c.visualizacao,
            referencia: ref ? { nome: ref.nome, disponivel: ref.disponivel } : null,
            comparacoes: comps.map((x) => ({ nome: x.nome, disponivel: x.disponivel })),
            criadoPor: c.criadoPorNome,
            criadoEm: c.criadoEm.toISOString(),
            atualizadoEm: c.atualizadoEm.toISOString(),
            podeAlterar: alteraComparativo(c, u),
          };
        }),
    };
  },

  /**
   * As opções do cadastro: o realizado de cada exercício com competência fechada (o mais recente primeiro) e os cenários que o usuário
   * vê (sintéticos e analíticos), com a versão vigente de cada família marcada. Dos cenários, só os congelados (08/12/2026, pedido do
   * Adão) e, com `comparativoId` (o Editar Comparativo), os já gravados nele, que continuam escolhidos mesmo sem estar.
   */
  async opcoes(u: UsuarioDoComparativo, comparativoId?: string) {
    const prisma = getPrismaClient();
    const [fechados, todos, gravado] = await Promise.all([
      exerciciosFechados(),
      prisma.cenario.findMany({ select: { ...CAMPOS_DO_CENARIO, familiaId: true, versaoSalvaEm: true }, orderBy: [{ ano: "desc" }, { nome: "asc" }, { versao: "desc" }] }),
      comparativoId ? prisma.comparativoResultados.findUnique({ where: { id: comparativoId } }) : null,
    ]);
    const maior = new Map<string, number>();
    for (const c of todos) maior.set(c.familiaId ?? c.id, Math.max(maior.get(c.familiaId ?? c.id) ?? 0, c.versao));
    const fontesGravadas = gravado && veComparativo(gravado, u) ? [lerFonte(gravado.referencia), ...lerFontes(gravado.comparacoes)] : [];
    const cenarios = cenariosParaEscolha(todos, fontesGravadas.map((f) => (f?.tipo === "CENARIO" ? f.cenarioId : null)));
    return {
      maximoDeComparacoes: MAXIMO_DE_COMPARACOES,
      realizados: [...fechados].map(([ano, meses]) => ({ ano, nome: `Realizado ${ano}`, meses: meses.length })),
      cenarios: cenarios
        .filter((c) => alcanca(c, u))
        .map((c) => ({
          id: c.id,
          nome: `${c.nome} ${rotuloVersao(c.versao)} · ${c.ano}`,
          // O nome do cenário e a versão, separados (08/12/2026: a linha da lista com as etiquetas, como no Escolher Cenário Comparado).
          cenario: c.nome,
          versao: c.versao,
          ano: c.ano,
          tipo: c.tipo,
          marcacao: c.marcacao,
          particular: c.visualizacao === "PARTICULAR",
          vigente: c.versao === maior.get(c.familiaId ?? c.id),
        })),
    };
  },

  async criar(d: DadosDoComparativo, u: UsuarioDoComparativo) {
    if (!u.edita) throw new ComparativoError(403, "Sem permissão para criar comparativos.");
    const v = await validar(d, u);
    const c = await getPrismaClient().comparativoResultados.create({
      data: { nome: v.nome, referencia: v.referencia, comparacoes: v.comparacoes, visualizacao: v.visualizacao, criadoPorId: u.id, criadoPorNome: u.nome, atualizadoPor: u.nome },
    });
    await auditar({ usuarioId: u.id, usuarioNome: u.nome, acao: "CRIACAO", entidade: "comparativo_resultados", entidadeId: c.id, metadados: { nome: c.nome, visualizacao: c.visualizacao, ...(await descricaoDasFontes(v, u)) } });
    return { id: c.id, nome: c.nome };
  },

  async alterar(id: string, d: DadosDoComparativo, u: UsuarioDoComparativo) {
    const antes = await obterVisivel(id, u);
    if (!alteraComparativo(antes, u)) throw new ComparativoError(403, `O comparativo ${antes.nome} é de ${antes.criadoPorNome}: só quem o criou (ou o Administrador) o altera.`);
    const v = await validar(d, u, [lerFonte(antes.referencia), ...lerFontes(antes.comparacoes)].filter((f): f is Fonte => f !== null));
    const c = await getPrismaClient().comparativoResultados.update({ where: { id }, data: { nome: v.nome, referencia: v.referencia, comparacoes: v.comparacoes, visualizacao: v.visualizacao, atualizadoPor: u.nome } });
    const deAntes = lerFonte(antes.referencia);
    await auditar({
      usuarioId: u.id,
      usuarioNome: u.nome,
      acao: "ALTERACAO",
      entidade: "comparativo_resultados",
      entidadeId: id,
      antes: { nome: antes.nome, visualizacao: antes.visualizacao, ...(deAntes ? await descricaoDasFontes({ referencia: deAntes, comparacoes: lerFontes(antes.comparacoes) }, u) : {}) },
      depois: { nome: c.nome, visualizacao: c.visualizacao, ...(await descricaoDasFontes(v, u)) },
      metadados: { nome: c.nome },
    });
    return { id: c.id, nome: c.nome };
  },

  async excluir(id: string, u: UsuarioDoComparativo) {
    const c = await obterVisivel(id, u);
    if (!alteraComparativo(c, u)) throw new ComparativoError(403, `O comparativo ${c.nome} é de ${c.criadoPorNome}: só quem o criou (ou o Administrador) o exclui.`);
    await getPrismaClient().comparativoResultados.delete({ where: { id } });
    await auditar({ usuarioId: u.id, usuarioNome: u.nome, acao: "EXCLUSAO", entidade: "comparativo_resultados", entidadeId: id, metadados: { nome: c.nome } });
    return { id };
  },

  /**
   * Um comparativo: as escolhas (as do cadastro, para editar, e as descritas, com as indisponíveis), os meses da referência (o realizado:
   * os fechados; o cenário: os doze), as abas que a referência tem e quem pode alterá-lo.
   */
  async obter(id: string, u: UsuarioDoComparativo) {
    const c = await obterVisivel(id, u);
    const referencia = lerFonte(c.referencia);
    const comparacoes = lerFontes(c.comparacoes);
    const [cenarios, fechados] = await Promise.all([cenariosDasFontes(referencia ? [referencia, ...comparacoes] : comparacoes), exerciciosFechados()]);
    const ref = referencia ? descrever(referencia, cenarios, fechados, u) : null;
    const comps = comparacoes.map((f, k) => ({ ...descrever(f, cenarios, fechados, u), posicao: POSICOES[k] }));
    const semFonte = ({ fonte: _f, cenario: _c, ...resto }: FonteDaTela) => resto;
    const comCentros = !!ref?.disponivel && (ref.tipo === "REALIZADO" || ref.tipoCenario === "ANALITICO");
    return {
      id: c.id,
      nome: c.nome,
      visualizacao: c.visualizacao,
      criadoPor: c.criadoPorNome,
      criadoEm: c.criadoEm.toISOString(),
      atualizadoPor: c.atualizadoPor,
      atualizadoEm: c.atualizadoEm.toISOString(),
      podeAlterar: alteraComparativo(c, u),
      // As escolhas como o cadastro as grava (o modal Editar Comparativo).
      dados: { referencia, comparacoes },
      referencia: ref ? semFonte(ref) : null,
      comparacoes: comps.map((x) => ({ ...semFonte(x), posicao: x.posicao })),
      ano: ref?.ano ?? null,
      meses: !ref?.disponivel ? [] : ref.tipo === "REALIZADO" ? (fechados.get(ref.ano!) ?? []) : Array.from({ length: 12 }, (_, k) => k + 1),
      abas: { departamentos: comCentros, centros: comCentros, linhas: comCentros, semCentros: !!ref?.disponivel && ref.tipo === "REALIZADO" && veSemCentros(u.acesso) },
    };
  },

  /** Uma visão (0 Consolidado, 1 a 7 as unidades), como as dos Resultados Empresariais: a referência mês a mês e as comparações. */
  async visao(id: string, visao: Visao, ate: number | undefined, u: UsuarioDoComparativo) {
    const { ref, comparacoes } = await fontesDaTela(id, u);
    const [linhas, s] = await Promise.all([estrutura(), serieDaReferencia(ref, visao, ate)]);
    const os = await Promise.all(comparacoes.map((c) => valoresDaComparacao(c, visao, s.ate)));
    const porCodigo = new Map(linhas.map((l) => [l.codigo, l]));
    const semValor = new Set([...os.flatMap(comValor), ...s.extras]);
    const montadas = montar(linhas, visao, s.apurado, s.valores, s.consolidado, u.acesso, semValor);
    return {
      ano: s.ano,
      ate: s.ate,
      meses: s.meses,
      comparacoes: comparacoesDaResposta(comparacoes, s.ate),
      avisos: avisosDoRealizado(comparacoes, os),
      linhas: montadas.map((l) => ({
        ...l,
        podeDetalhar: false,
        ...(l.tipo === "SECAO"
          ? {}
          : { prova: Object.fromEntries(comparacoes.map((c, k) => [c.posicao, { mes: celulaDaComparacao(os[k], visao, porCodigo.get(l.codigo)!, "mes"), total: celulaDaComparacao(os[k], visao, porCodigo.get(l.codigo)!, "total") }])) }),
      })),
    };
  },

  /**
   * A aba Departamentos, como a dos Resultados Empresariais: o Consolidado da referência com cada departamento de CPP a DA aberto pelos
   * grupos de centros de custo (montarDepartamentos), e as comparações nas mesmas linhas. Os grupos são os da referência (no realizado,
   * os do cadastro; no analítico, os dele); os das comparações entram no grupo com os mesmos centros, pelo Código RM (ligacaoDosGrupos.ts).
   * Uma comparação num cenário sintético não tem centros: as linhas dos centros ficam sem ela (`semCentros` avisa). Com recorte, só os
   * grupos do recorte.
   */
  async departamentos(id: string, ate: number | undefined, u: UsuarioDoComparativo) {
    const { ref, comparacoes } = await fontesDaTela(id, u);
    exigirComCentros(ref);
    const prisma = getPrismaClient();
    const [linhas, s] = await Promise.all([estrutura(), serieDaReferencia(ref, 0, ate)]);
    // Os grupos da referência: os nomes da aba, e para onde vão os das comparações.
    let para: GrupoDaLigacao[];
    let centrosDaReferencia: Map<string, Array<Map<string, number>>>;
    let visiveis: Set<string> | null;
    if (ref.fonte.tipo === "REALIZADO") {
      [centrosDaReferencia, para] = await Promise.all([centrosNaDRE(s.competencias, u.acesso), gruposDoRealizado()]);
      visiveis = u.acesso.recorteCentro || u.acesso.recorteDepartamento ? new Set(centrosDaReferencia.keys()) : null;
    } else {
      const grupos = await gruposDoCenario(ref.fonte.cenarioId);
      const recorte = recorteDoPerfil(u);
      const doRecorte = new Set(gruposDoRecorte(recorte, grupos).map((g) => g.grupo));
      centrosDaReferencia = porMes(await centrosNaDREDoCenario(prisma, ref.fonte.cenarioId), s.ate, (g) => doRecorte.has(g));
      para = grupos;
      visiveis = recorte ? doRecorte : null;
    }
    const entra = (g: string) => !visiveis || visiveis.has(g);
    const os = await Promise.all(comparacoes.map((c) => valoresDaComparacao(c, 0, s.ate)));
    const centrosDasComparacoes = await Promise.all(
      comparacoes.map(async (c): Promise<Map<string, Array<Map<string, number>>> | null> => {
        if (c.fonte.tipo === "CENARIO") {
          if (c.tipoCenario !== "ANALITICO") return null;
          const [v, gs] = await Promise.all([centrosNaDREDoCenario(prisma, c.fonte.cenarioId), gruposDoCenario(c.fonte.cenarioId)]);
          return noMesENoTotal(juntarPelaLigacao(v, ligarGrupos(gs, para)), s.ate, entra);
        }
        // O realizado contra um analítico: os grupos do cadastro no grupo do cenário com os mesmos centros.
        const [doRealizado, gruposReais] = await Promise.all([centrosNaDRE(await competenciasFechadas(c.fonte.ano, s.ate), u.acesso), gruposDoRealizado()]);
        const ligacao = ligarGrupos(gruposReais, para);
        const r = new Map<string, Array<Map<string, number>>>();
        for (const [g, meses] of doRealizado) {
          const nome = ligacao.get(g) ?? g;
          if (!entra(nome)) continue;
          const [mes, total] = r.get(nome) ?? [new Map<string, number>(), new Map<string, number>()];
          meses.forEach((m, k) => {
            for (const [conta, v] of m) {
              total.set(conta, (total.get(conta) ?? 0) + v);
              if (k === s.ate - 1) mes.set(conta, (mes.get(conta) ?? 0) + v);
            }
          });
          r.set(nome, [mes, total]);
        }
        return r;
      }),
    );
    const dep = montarDepartamentos(linhas, [
      { consolidado: s.valores, centros: centrosDaReferencia },
      ...comparacoes.map((_, k) => ({ consolidado: [os[k].daVisao.mes, os[k].daVisao.total], centros: centrosDasComparacoes[k] })),
    ]);
    const porCodigo = new Map(dep.linhas.map((l) => [l.codigo, l]));
    // As linhas que entram só pelas comparações (diferente de zero), como nas visões.
    const pelasComparacoes = new Set(dep.series.slice(1).flatMap((x) => x.valores.flatMap((m) => [...m].filter(([, v]) => arredonda(v, 4) !== 0).map(([codigo]) => codigo))));
    const celula = (k: number, l: LinhaEstrutura, p: 0 | 1) => {
      const o = os[k];
      if (p === 0 ? !o.mesComValor : !o.algumComValor) return CELULA_VAZIA;
      const v = arredonda(dep.series[k + 1].valores[p].get(l.codigo) ?? 0, 4);
      const bases = p === 0 ? o.doConsolidado.mes : o.doConsolidado.total;
      const bp = baseDoPercentual(0, l);
      const bu = baseDoUnitario(l);
      return { valor: v, pct: bp ? divide(v, bases.get(bp)) : null, unitario: bu ? divide(v, bases.get(bu)) : null };
    };
    return {
      ano: s.ano,
      ate: s.ate,
      meses: s.meses,
      comparacoes: comparacoesDaResposta(comparacoes, s.ate),
      avisos: avisosDoRealizado(comparacoes, os),
      // As comparações em cenários sintéticos, sem centros de custo: a tela avisa.
      semCentros: comparacoes.filter((_, k) => centrosDasComparacoes[k] === null).map((c) => c.nome),
      linhas: montar(dep.linhas, 0, s.apurado, dep.series[0].valores, s.consolidado, u.acesso, pelasComparacoes).map((l) => ({
        ...l,
        podeDetalhar: false,
        ...(dep.centros.has(l.codigo) ? { centro: true } : {}),
        ...(l.tipo === "SECAO"
          ? {}
          : {
              prova: Object.fromEntries(
                comparacoes.flatMap((c, k) => (dep.series[k + 1].semValor.has(l.codigo) ? [] : [[c.posicao, { mes: celula(k, porCodigo.get(l.codigo)!, 0), total: celula(k, porCodigo.get(l.codigo)!, 1) }]])),
              ),
            }),
      })),
    };
  },

  /**
   * A lista da aba Centros de Custo (só a referência, como nos Resultados Empresariais): no realizado, os grupos com valor no período e,
   * para quem os vê, os agrupadores sem centro de custo; no analítico, os grupos dele no recorte do perfil.
   */
  async centros(id: string, ate: number | undefined, u: UsuarioDoComparativo) {
    const { ref } = await fontesDaTela(id, u);
    exigirComCentros(ref);
    if (ref.fonte.tipo === "REALIZADO") {
      const [grupos, semCentros] = await Promise.all([
        resultadosService.listarCentros(ref.fonte.ano, ate, u.acesso, true),
        veSemCentros(u.acesso) ? resultadosService.listarSemCentros(ref.fonte.ano, ate, u.acesso, true) : null,
      ]);
      return { grupos: grupos.grupos.map((g) => ({ grupo: g.grupo })), semCentros: (semCentros?.grupos ?? []).map((g) => ({ codigo: g.codigo, nome: g.nome })) };
    }
    const { grupos } = await cenariosService.centrosDosResultados(ref.fonte.cenarioId, usuarioDoCenario(u));
    return { grupos: grupos.map((g) => ({ grupo: g.grupo })), semCentros: [] as Array<{ codigo: string; nome: string }> };
  },

  /**
   * Um grupo de centros de custo mês a mês até `ate` (ou, no realizado, um agrupador sem centro de custo, sem as comparações), como nos
   * Resultados Empresariais, e (08/12/2026, pedido do Adão) as comparações no mesmo grupo, como nas visões: entram também as linhas que só
   * elas têm; uma comparação num cenário sintético fica fora (`semCentros`).
   */
  async centro(id: string, ate: number | undefined, grupo: { nome: string } | { semCentro: GrupoSemCentro }, u: UsuarioDoComparativo) {
    const { ref, comparacoes } = await fontesDaTela(id, u);
    exigirComCentros(ref);
    if (ref.fonte.tipo === "REALIZADO") {
      if ("semCentro" in grupo) {
        if (!veSemCentros(u.acesso)) throw new ComparativoError(403, "Os movimentos sem centro de custo não são do seu recorte.");
        return resultadosService.semCentro(ref.fonte.ano, grupo.semCentro, ate, u.acesso, true);
      }
      const ano = ref.fonte.ano;
      const [{ ultimo }, para] = await Promise.all([mesesDoExercicio(ano, ate, true), gruposDoRealizado()]);
      const os = await Promise.all(comparacoes.map((c) => grupoNaFonte(fonteDaComparacao(c), grupo.nome, para, ultimo, u.acesso)));
      const base = await resultadosService.centros(ano, grupo.nome, ultimo, u.acesso, true, new Set(os.flatMap((o) => (o ? codigosComValor(o) : []))));
      const n = comparacoesNaAba(comparacoes, os, base.linhas, "centros", base.ate);
      return { ...base, comparacoes: n.comparacoes, avisos: n.avisos, semCentros: n.sem, basesDosServicos: basesComAsComparacoes(base.basesDosServicos, null, n.bases), linhas: n.linhas };
    }
    if ("semCentro" in grupo) throw new ComparativoError(400, "Os cenários não têm os agrupadores sem centro de custo.");
    const cenarioId = ref.fonte.cenarioId;
    const grupos = await gruposDoCenario(cenarioId);
    const g = grupos.find((x) => x.grupo === grupo.nome);
    if (!g) throw new ComparativoError(404, "Grupo de centros de custo não encontrado.");
    if (!veGrupo(recorteDoPerfil(u), g)) throw new ComparativoError(403, "Fora do seu recorte: o seu perfil só vê os centros de custo dos seus departamentos ou os seus centros de custo.");
    const fim = ate ?? 12;
    const [linhas, d, os] = await Promise.all([
      estrutura(),
      dreDoGrupo(cenarioId, grupo.nome),
      Promise.all(comparacoes.map((c) => grupoNaFonte(fonteDaComparacao(c), grupo.nome, grupos, fim, u.acesso))),
    ]);
    const apurado = d.consolidado.comValor.slice(0, fim);
    const bases = d.consolidado.valores.slice(0, fim);
    const montadas = montar(linhas, "centros", apurado, d.valores.slice(0, fim), bases, u.acesso, new Set(os.flatMap((o) => (o ? codigosComValor(o) : []))))
      .filter((l) => l.tipo !== "SECAO")
      .map((l) => ({ ...l, podeDetalhar: false }));
    const n = comparacoesNaAba(comparacoes, os, montadas, "centros", fim);
    return {
      ano: ref.ano!,
      ate: fim,
      grupo: g.grupo,
      centros: g.centros.map((x) => ({ codigoRM: x.codigo, nome: x.nome })),
      meses: Array.from({ length: fim }, (_, k) => ({ mes: k + 1, rotulo: rotuloMes(ref.ano!, k + 1), apurado: apurado[k] })),
      reajustado: d.reajustado,
      comparacoes: n.comparacoes,
      avisos: n.avisos,
      semCentros: n.sem,
      basesDosServicos: basesComAsComparacoes(basesDosServicos(bases, apurado), null, n.bases),
      linhas: n.linhas,
    };
  },

  /** A lista da aba Linhas (só a referência): as linhas de produto e de obra da Matriz, da Filial e de Serviços. */
  async linhas(id: string, ate: number | undefined, u: UsuarioDoComparativo) {
    const { ref } = await fontesDaTela(id, u);
    exigirComCentros(ref);
    if (ref.fonte.tipo === "REALIZADO") return resultadosLinhaService.listar(ref.fonte.ano, ate, [1, 2, 3]);
    return cenariosService.linhasDosResultados(ref.fonte.cenarioId, [1, 2, 3], usuarioDoCenario(u));
  },

  /**
   * A DRE de uma linha mês a mês até `ate`, da receita à Margem de Contribuição, e (08/12/2026, pedido do Adão) as comparações na mesma
   * linha, como nas visões: entram também as linhas da DRE que só elas têm; uma comparação num cenário sintético, sem linhas, fica fora
   * (`comparacoesSemLinhas`). `divisoes`: as divisões dos cenários já pedidas (o Exportar de todas as linhas).
   */
  async linha(id: string, linhaId: string, ate: number | undefined, u: UsuarioDoComparativo, divisoes?: DivisoesDosCenarios) {
    const { ref, comparacoes } = await fontesDaTela(id, u);
    exigirComCentros(ref);
    const doCadastro = (await linhasDoNegocio()).find((x) => x.id === linhaId && [1, 2, 3].includes(x.unidade));
    const fim = ref.fonte.tipo === "REALIZADO" ? (await mesesDoExercicio(ref.fonte.ano, ate, true)).ultimo : ate && ate >= 1 && ate <= 12 ? ate : 12;
    const os = doCadastro ? await Promise.all(comparacoes.map((c) => linhaNaFonte(fonteDaComparacao(c), linhaId, doCadastro.unidade, fim, u.acesso, divisoes))) : comparacoes.map(() => null);
    const outras = new Set(os.flatMap((o) => (o ? codigosComValor(o) : [])));
    const r =
      ref.fonte.tipo === "REALIZADO"
        ? await resultadosLinhaService.linha(ref.fonte.ano, fim, linhaId, false, [1, 2, 3], false, u.acesso, outras)
        : await cenariosService.linhaDosResultados(ref.fonte.cenarioId, linhaId, [1, 2, 3], usuarioDoCenario(u), { semComparado: true, ate: fim, outras });
    const n = comparacoesNaAba(comparacoes, os, r.linhas, r.linha.unidade as 1 | 2 | 3, fim);
    return { ...r, comparacoes: n.comparacoes, avisos: n.avisos, comparacoesSemLinhas: n.sem, linhas: n.linhas.map((l) => ({ ...l, podeDetalhar: false })) };
  },

  /**
   * Os indicadores do comparativo (08/12/2026, o Painel de Bordo), como os dos Painéis de Bordo dos Resultados Empresariais e dos cenários:
   * os da referência mês a mês até `ate` (o realizado: as competências fechadas, como nos Resultados Empresariais; o cenário: o cálculo
   * dele, como no Painel de Bordo do cenário) e o acumulado até ele, com o Percentual sob o Valor; de cada comparação, os mesmos meses (no
   * exercício dela) e o acumulado, em `prova`, pela posição. Com uma comparação só, os valores dela também no orçado (a Comparação
   * Padrão). O tipo, o departamento e a ordem de cada indicador são os do cadastro (Cadastros Gerais / Analítico). `tipos`: só os
   * indicadores destes tipos (as abas da tela); sem ele, todos.
   */
  async indicadores(id: string, ate: number | undefined, tipos: TipoDeIndicador[] | undefined, u: UsuarioDoComparativo) {
    const { ref, comparacoes, fechados } = await fontesDaTela(id, u);
    const metas = cenarioDasMetas([ref, ...comparacoes]);
    const doRealizado = ref.fonte.tipo === "REALIZADO" ? (fechados.get(ref.fonte.ano) ?? []) : null;
    const fim = ate ?? (doRealizado ? Math.max(...doRealizado) : 12);
    const [daReferencia, dasComparacoes] = await Promise.all([
      (async () => {
        if (ref.fonte.tipo === "REALIZADO") {
          const r = await indicadoresService.listar(ref.fonte.ano, fim, true, metas, [], tipos);
          return r.indicadores.map(({ orcado: _o, totalOrcado: _t, apurados: _a, ...i }) => i);
        }
        const [{ calculo }, posicao] = await Promise.all([indicadoresDoCenario(ref.fonte.cenarioId, fim), posicaoDosIndicadores()]);
        return calculo.indicadores
          .filter((i) => !tipos || tipos.includes(i.indicador.tipo as TipoDeIndicador))
          .map((i) => ({
            id: i.indicador.id ?? null,
            grupo: i.indicador.grupo,
            tipo: i.indicador.tipo ?? null,
            ...posicao(i.indicador),
            numero: i.indicador.numero,
            nome: i.indicador.nome,
            sentido: i.indicador.sentido,
            unidade: i.indicador.unidade,
            metodologia: i.indicador.metodologia,
            acumulado: i.indicador.acumulado,
            meses: i.partes.slice(0, fim).map((p) => p?.valor ?? null),
            total: calculo.acumulado(i, fim),
            percentual: i.indicador.percentual
              ? { casas: i.indicador.percentual.casas, meses: i.partes.slice(0, fim).map((p) => p?.pct?.valor ?? null), total: i.indicador.percentual.acumular(i.partes.slice(0, fim)) }
              : null,
          }));
      })(),
      Promise.all(comparacoes.map((c) => indicadoresDaComparacao(c, fim, metas, tipos))),
    ]);
    const vazio: Array<number | null> = Array.from({ length: fim }, () => null);
    const primeira = comparacoes[0] ?? null;
    return {
      ano: ref.ano!,
      ate: fim,
      meses: Array.from({ length: fim }, (_, k) => ({ mes: k + 1, rotulo: rotuloMes(ref.ano!, k + 1), apurado: doRealizado ? doRealizado.includes(k + 1) : true })),
      referencia: { nome: ref.nome, rotulo: ref.rotulo, ...rotulosDosIndicadores(ref, fim) },
      comparacoes: comparacoes.map((c) => ({ chave: c.posicao, nome: c.nome, rotulo: c.rotulo, ano: c.ano, tipo: c.tipo, ...rotulosDosIndicadores(c, fim) })),
      // A Comparação Padrão (uma comparação só): o nome dela no fim da legenda e o rótulo no "vs." dos cards.
      cenarioOrcado: comparacoes.length === 1 ? primeira!.nome : null,
      rotuloComparado: primeira?.rotulo ?? "Comparado",
      avisos: avisosDoRealizado(
        comparacoes,
        comparacoes.map((c) => ({ mesesSemValor: c.fonte.tipo === "REALIZADO" ? mesesSemFechamento(fechados.get(c.fonte.ano), fim) : [] })),
        "o acumulado dele vai só pelos meses fechados",
      ),
      indicadores: daReferencia.map((i) => {
        const prova = Object.fromEntries(
          comparacoes.map((c, k) => {
            const v = dasComparacoes[k].get(i.nome);
            return [c.posicao, { orcado: v?.meses ?? vazio, totalOrcado: v?.total ?? null }];
          }),
        ) as Partial<Record<MarcacaoCenario, { orcado: Array<number | null>; totalOrcado: number | null }>>;
        const daPrimeira = primeira ? prova[primeira.posicao] : undefined;
        return { ...i, orcado: daPrimeira?.orcado ?? vazio, totalOrcado: daPrimeira?.totalOrcado ?? null, prova };
      }),
    };
  },

  /**
   * O Exportar do Painel de Bordo (Excel ou PDF), como o dos indicadores de Resultados Empresariais: os indicadores da aba (o tipo; sem
   * ele, todos), na ordem dos departamentos, com os meses e o acumulado da referência e, depois, o mês e o acumulado de cada comparação.
   */
  async exportarIndicadores(id: string, ate: number | undefined, tipo: TipoDeIndicador | undefined, formato: Formato, u: UsuarioDoComparativo) {
    const [comparativo, d] = await Promise.all([obterVisivel(id, u), this.indicadores(id, ate, tipo ? [tipo] : undefined, u)]);
    const posicaoDoTipo = (t: string | null) => TIPOS_DE_INDICADOR.indexOf(t as TipoDeIndicador);
    const indicadores = [...d.indicadores]
      .sort((a, b) => posicaoDoTipo(a.tipo) - posicaoDoTipo(b.tipo) || a.ordemDoDepartamento - b.ordemDoDepartamento || a.ordem - b.ordem)
      .map((i) => ({
        ...i,
        grupo: `${ROTULO_DO_TIPO[i.tipo as TipoDeIndicador] ?? i.tipo} › ${i.departamento}`,
        comparados: d.comparacoes.map((c) => ({ mes: i.prova[c.chave]?.orcado[d.ate - 1] ?? null, acumulado: i.prova[c.chave]?.totalOrcado ?? null })),
      }));
    const doQue = tipo ? `Indicadores de ${ROTULO_DO_TIPO[tipo]}` : "Indicadores";
    const periodo = [
      `Referência: ${d.referencia.nome}, de janeiro a ${MESES_POR_EXTENSO[d.ate - 1]} de ${d.ano}`,
      d.comparacoes.length ? `${plural(d.comparacoes.length, "Comparação", "Comparações")}: ${lista(d.comparacoes.map((c) => c.nome))}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return arquivoDeIndicadores(
      { ano: d.ano, meses: d.meses, indicadores, referencia: d.referencia, comparados: d.comparacoes },
      { ...identificacaoLivre(periodo, u.nome), avisos: d.avisos },
      formato,
      `${comparativo.nome} - ${doQue}`,
      `${comparativo.nome} até ${String(d.ate).padStart(2, "0")}-${d.ano} - ${doQue}.${formato}`,
    );
  },

  /**
   * O Exportar (Excel ou PDF), como o dos Resultados Empresariais: a Visão Atual (também Departamentos), o Centro de Custo Atual (também
   * um agrupador sem centro de custo) ou a Linha Atual, Todas as Unidades, Todos os Centros de Custo e Todas as Linhas. Nas visões e em
   * Departamentos, as comparações vão ao arquivo: o acumulado de cada uma depois do total e, com uma só, a Diferença, o Atingimento e a
   * Eficiência.
   */
  async exportar(id: string, escopo: EscopoDoComparativo, ate: number | undefined, formato: Formato, u: UsuarioDoComparativo) {
    const { comparativo, ref, comparacoes: daTela } = await fontesDaTela(id, u);
    // Uma comparação só no comparativo: a Comparação Padrão, como na tela, também nas abas em que só uma das comparações tem a dimensão.
    const padrao = daTela.length === 1;
    const doVisao = async (visao: Visao): Promise<Bloco> => blocoComComparacoes(nomeDaVisao(visao), await this.visao(id, visao, ate, u), visao === 0, agrupamentoDaVisao(visao), padrao);
    // Os grupos e as linhas com as comparações (08/12/2026), como na tela.
    const doCentro = async (g: string): Promise<Bloco> => {
      const dados = await this.centro(id, ate, { nome: g }, u);
      return "comparacoes" in dados ? blocoComComparacoes(g, dados, false, AGRUPAMENTO_DOS_CENTROS, padrao, `Centro de Custo ${g}`) : { nome: g, titulo: `Centro de Custo ${g}`, dados, agrupamento: AGRUPAMENTO_DOS_CENTROS };
    };
    // A divisão de cada cenário entre as linhas, uma vez só no arquivo.
    const divisoes: DivisoesDosCenarios = new Map();
    const daLinha = async (linhaId: string): Promise<Bloco> => {
      const dados = await this.linha(id, linhaId, ate, u, divisoes);
      const nome = `${dados.linha.nome} (${dados.linha.nomeUnidade})`;
      return blocoComComparacoes(nome, dados, !linhaComUnitario(dados.linha.codigo), agrupamentoDaVisao(dados.linha.unidade), padrao, `Linha ${nome}`);
    };
    let bs: Bloco[];
    let nomeDoEscopo: string;
    if (escopo.tipo === "visao") {
      bs = [await doVisao(escopo.visao)];
      nomeDoEscopo = bs[0].nome;
    } else if (escopo.tipo === "departamentos") {
      bs = [blocoComComparacoes("Departamentos", await this.departamentos(id, ate, u), true, agrupamentoDaVisao(0), padrao)];
      nomeDoEscopo = "Departamentos";
    } else if (escopo.tipo === "unidades") {
      bs = [];
      for (const v of [0, 1, 2, 3, 4, 6, 5, 7] as const) bs.push(await doVisao(v));
      nomeDoEscopo = "todas as unidades";
    } else if (escopo.tipo === "centro") {
      bs = [await doCentro(escopo.grupo)];
      nomeDoEscopo = escopo.grupo;
    } else if (escopo.tipo === "semCentro") {
      const dados = await this.centro(id, ate, { semCentro: escopo.grupo }, u);
      const nome = "grupo" in dados ? String(dados.grupo) : escopo.grupo;
      bs = [{ nome: nome.replace("Despesas Variáveis de Venda", "DVV"), titulo: `Sem Centro de Custo · ${nome}`, dados }];
      nomeDoEscopo = `sem centro de custo - ${bs[0].nome}`;
    } else if (escopo.tipo === "centros") {
      bs = [];
      for (const g of (await this.centros(id, ate, u)).grupos) bs.push(await doCentro(g.grupo));
      nomeDoEscopo = "todos os centros de custo";
    } else if (escopo.tipo === "linha") {
      bs = [await daLinha(escopo.id)];
      nomeDoEscopo = bs[0].nome;
    } else {
      bs = [];
      for (const l of (await this.linhas(id, ate, u)).linhas) bs.push(await daLinha(l.id));
      nomeDoEscopo = "todas as linhas";
    }
    if (!bs.length) throw new ComparativoError(404, escopo.tipo === "linhas" ? "Nenhuma linha para exportar." : "Nenhum centro de custo com valor para exportar.");
    const ultimo = bs[0].dados.ate;
    const anoDaReferencia = bs[0].dados.ano;
    const comparacoes = (bs[0] as BlocoDoComparativo).nomesDasComparacoes ?? [];
    const periodo = [
      `Referência: ${ref.nome}, de janeiro a ${MESES_POR_EXTENSO[ultimo - 1]} de ${anoDaReferencia}`,
      comparacoes.length ? `${plural(comparacoes.length, "Comparação", "Comparações")}: ${lista(comparacoes)}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const titulo = `${comparativo.nome} - ${nomeDoEscopo}`;
    const nomeArquivo = `${comparativo.nome} até ${String(ultimo).padStart(2, "0")}-${anoDaReferencia} - ${nomeDoEscopo}.${formato}`.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ");
    return arquivoDeResultados(bs, identificacaoLivre(periodo, u.nome), formato, titulo, nomeArquivo);
  },
};

/** O que o Exportar leva. */
export type EscopoDoComparativo =
  | { tipo: "visao"; visao: Visao }
  | { tipo: "departamentos" }
  | { tipo: "unidades" }
  | { tipo: "centro"; grupo: string }
  | { tipo: "semCentro"; grupo: GrupoSemCentro }
  | { tipo: "centros" }
  | { tipo: "linha"; id: string }
  | { tipo: "linhas" };

type BlocoDoComparativo = Bloco & { nomesDasComparacoes?: string[] };
type DadosComComparacoes = Bloco["dados"] & { comparacoes: ReturnType<typeof comparacoesDaResposta> };

/**
 * O bloco de uma aba no Exportar (as visões, Departamentos e, desde 08/12/2026, os grupos de centros e as linhas): com uma comparação
 * no comparativo (`padrao`), o total dela no campo do orçado e as variações (o `comparado` dos arquivos); com mais, o total de cada uma
 * lado a lado, com a Diferença e o Atingimento (`comparados`), também quando só uma delas tem a dimensão da aba.
 */
function blocoComComparacoes(nome: string, dados: DadosComComparacoes, semUnitario: boolean, agrupamento: Bloco["agrupamento"], padrao: boolean, titulo = nome): BlocoDoComparativo {
  const cs = dados.comparacoes;
  const umaSo = padrao && cs.length === 1 ? cs[0] : null;
  const daComparacao = (l: Bloco["dados"]["linhas"][number], chave: string) => (l as { prova?: Record<string, { mes: unknown; total: unknown } | undefined> }).prova?.[chave];
  return {
    nome,
    titulo,
    dados: umaSo ? { ...dados, linhas: dados.linhas.map((l) => ({ ...l, ...(daComparacao(l, umaSo.chave) ? { orcado: daComparacao(l, umaSo.chave) } : {}) })) } : dados,
    semUnitario,
    agrupamento,
    comparado: umaSo ? { rotulo: umaSo.rotuloDoTotal } : null,
    comparados: !umaSo && cs.length ? cs.map((c) => ({ chave: c.chave, rotulo: c.rotuloDoTotal })) : undefined,
    nomesDasComparacoes: cs.map((c) => c.nome),
  };
}

/** O agrupador sem centro de custo pedido pelo código (a lista dos Centros de Custo do realizado). */
export const grupoSemCentroValido = (codigo: string): codigo is GrupoSemCentro => ehGrupoSemCentro(codigo);
