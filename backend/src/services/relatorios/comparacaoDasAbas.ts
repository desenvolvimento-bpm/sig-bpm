import { getPrismaClient } from "../../config/prisma.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import type { Acesso } from "../acesso/acesso.js";
import { dreDaLinhaNoCenario, dreDoGrupo } from "../cenarios/cenariosService.js";
import { gruposDoCenario } from "../cenarios/centrosCenario.js";
import { cenarioDaComparacao, rotuloDaComparacao, type Comparacao } from "../cenarios/indicadoresDoCenario.js";
import { gruposDoRealizado, gruposQueLigam, type GrupoDaLigacao } from "../cenarios/ligacaoDosGrupos.js";
import { linhasDoCenario } from "../cenarios/linhasDoCenario.js";
import { dreService, RegraDREError } from "../dre/dreService.js";
import { linhasDoCentro } from "../dre/recorteCentros.js";
import { linhasDoNegocio } from "../resultadosLinha/basesDasLinhas.js";
import { RegraLinhasError, resultadosLinhaService } from "../resultadosLinha/resultadosLinhaService.js";
import { baseDoPercentual, baseDoUnitario, type VisaoResultados } from "./basesResultados.js";
import type { BasesDosServicos } from "./custosDeServicosAgrupados.js";
import { mesesDoExercicio, RelatorioError, resultadosService, valoresDaVisao } from "./resultadosService.js";

/**
 * As comparações das abas Centros de Custo e Linhas (08/12/2026, pedido do Adão: "Corrija as comparações da aba Departamentos, Centros
 * de Custo e Linhas … Use as regras de colunas visíveis (ou não) das outras abas"): o valor de um grupo de centros de custo ou de uma
 * linha de produto e de obra num cenário analítico ou no realizado de um exercício, no mês escolhido e no acumulado de janeiro até ele,
 * como o orçado das visões das unidades. Valem nos Resultados Empresariais (o cenário da Comparação Padrão ou os da PROVA) e nos
 * Comparativos de Resultados (cada comparação).
 *
 * - **O grupo:** num cenário analítico, a DRE do grupo nele (dreDoGrupo, a da aba Centros de Custo dos Resultados dele) — os grupos do
 *   cenário com os mesmos centros, pelo Código RM (ligacaoDosGrupos.ts) —, sobre as bases do Consolidado dele; no realizado, o recorte da
 *   DRE de cada grupo nas competências fechadas (como a aba Centros de Custo dos Resultados Empresariais), sobre as bases do Consolidado.
 * - **A linha:** num cenário analítico, a DRE da linha nele (a aba Linhas dos Resultados dele); no realizado, a gravada na etapa Linhas;
 *   o % e o R$/m³ sobre a DRE da própria linha.
 * - **Sem a dimensão:** um cenário sintético não tem centros de custo nem linhas: ele fica fora da tabela, e a tela avisa.
 */

type Celula = { valor: number | null; pct: number | null; unitario: number | null };
type Periodos = { mes: Map<string, number>; total: Map<string, number> };
/**
 * Os valores de uma comparação numa aba: os do mês escolhido e o acumulado de janeiro até ele, por código, e as bases do % e do R$/m³
 * (as do Consolidado, nos grupos; as da própria linha, nas linhas). `mesComValor`: o mês tem valor (no realizado, a competência
 * fechada); `algumComValor`: algum mês até ele tem; `mesesSemValor`: os meses sem (o aviso do realizado).
 */
export type ValoresDaAba = { valores: Periodos; bases: Periodos; mesComValor: boolean; algumComValor: boolean; mesesSemValor: number[] };

const arredonda = (x: number, casas: number) => Math.round(x * 10 ** casas) / 10 ** casas;
const divide = (a: number, b: number | undefined) => (b === undefined || b === 0 ? null : arredonda(a / b, 8));
const CELULA_VAZIA: Celula = { valor: null, pct: null, unitario: null };

/** Os meses de janeiro até `ate` somados (só os com valor) e o do mês `ate`. */
function periodos(porMes: Array<Map<string, number>>, com: boolean[], ate: number): Periodos {
  const r: Periodos = { mes: new Map(), total: new Map() };
  porMes.slice(0, ate).forEach((m, i) => {
    if (!com[i]) return;
    for (const [codigo, v] of m) {
      r.total.set(codigo, (r.total.get(codigo) ?? 0) + v);
      if (i === ate - 1) r.mes.set(codigo, v);
    }
  });
  return r;
}

/** Os valores de uma comparação a partir dos meses (os valores e as bases de cada um) e dos meses com valor. */
export function valoresDosMeses(valores: Array<Map<string, number>>, bases: Array<Map<string, number>>, com: boolean[], ate: number): ValoresDaAba {
  const meses = Array.from({ length: ate }, (_, k) => !!com[k]);
  return {
    valores: periodos(valores, meses, ate),
    bases: periodos(bases, meses, ate),
    mesComValor: meses[ate - 1],
    algumComValor: meses.some(Boolean),
    mesesSemValor: meses.flatMap((c, k) => (c ? [] : [k + 1])),
  };
}

/** A comparação zerada: o cenário da Comparação Padrão que não existe (zero, como o orçado das visões sem o cenário). */
export const COMPARACAO_ZERADA: ValoresDaAba = { valores: { mes: new Map(), total: new Map() }, bases: { mes: new Map(), total: new Map() }, mesComValor: true, algumComValor: true, mesesSemValor: [] };

/**
 * A célula de uma comparação numa linha da tabela: o valor, o % e o R$/m³ sobre as bases da própria comparação, como o orçado das
 * visões (`visao`: "centros" nos grupos; a unidade da linha nas linhas). O mês sem valor (no realizado, a competência não fechada) fica
 * em branco.
 */
export function celulaDaAba(o: ValoresDaAba, visao: VisaoResultados, l: { codigo: string; grupoSigla: string }, periodo: "mes" | "total"): Celula {
  if (periodo === "mes" ? !o.mesComValor : !o.algumComValor) return CELULA_VAZIA;
  const v = arredonda(o.valores[periodo].get(l.codigo) ?? 0, 4);
  const bp = baseDoPercentual(visao, l);
  const bu = baseDoUnitario(l);
  return { valor: v, pct: bp ? divide(v, o.bases[periodo].get(bp)) : null, unitario: bu ? divide(v, o.bases[periodo].get(bu)) : null };
}

/** As linhas com valor diferente de zero numa comparação: entram na tabela mesmo sem a referência, como as do orçado nas visões. */
export const codigosComValor = (o: ValoresDaAba) => [...new Set([...o.valores.total, ...o.valores.mes].filter(([, v]) => arredonda(v, 4) !== 0).map(([codigo]) => codigo))];

/** As células do mês e do acumulado de uma linha numa comparação. */
export const parDaAba = (o: ValoresDaAba, visao: VisaoResultados, l: { codigo: string; grupoSigla: string }) => ({ mes: celulaDaAba(o, visao, l, "mes"), total: celulaDaAba(o, visao, l, "total") });

/**
 * As bases do CS agrupado (`basesDosServicos`, a DRE de um grupo de centros) com as das comparações: a do orçado (a Comparação Padrão) e as
 * de cada cenário da PROVA ou comparação, pela chave, no mês e no acumulado.
 */
export function basesComAsComparacoes(b: BasesDosServicos | undefined, orcado: ValoresDaAba | null, prova: Array<{ chave: string; valores: ValoresDaAba }>): BasesDosServicos | undefined {
  if (!b) return b;
  const daComparacao = (o: ValoresDaAba, codigo: string) => ({
    mes: o.mesComValor ? arredonda(o.bases.mes.get(codigo) ?? 0, 4) : null,
    total: o.algumComValor ? arredonda(o.bases.total.get(codigo) ?? 0, 4) : null,
  });
  return Object.fromEntries(
    Object.entries(b).map(([codigo, x]) => [
      codigo,
      {
        ...x,
        ...(orcado ? { orcado: daComparacao(orcado, codigo) } : {}),
        ...(prova.length ? { prova: Object.fromEntries(prova.map((p) => [p.chave, daComparacao(p.valores, codigo)])) } : {}),
      },
    ]),
  );
}

// ---- As fontes -------------------------------------------------------------------------------------------------------------------

/** As competências fechadas de um exercício de janeiro até `ate`, uma por mês (null: o mês sem competência fechada). */
async function competenciasFechadas(ano: number, ate: number) {
  const cs = await getPrismaClient().competencia.findMany({ where: { ano, mes: { lte: ate }, status: "FECHADA", apuradaEm: { not: null } }, select: { id: true, mes: true } });
  return Array.from({ length: ate }, (_, i) => cs.find((c) => c.mes === i + 1)?.id ?? null);
}

/** Um grupo de centros (os grupos do cenário ligados a ele) num cenário analítico, de janeiro até `ate`, sobre as bases do Consolidado dele. */
export async function grupoNoCenario(cenarioId: string, grupos: string[], ate: number): Promise<ValoresDaAba> {
  const d = await dreDoGrupo(cenarioId, grupos);
  return valoresDosMeses(d.valores, d.consolidado.valores, d.consolidado.comValor, ate);
}

/**
 * Os grupos de centros do realizado de um exercício (o recorte da DRE de cada um, como a aba Centros de Custo dos Resultados
 * Empresariais), somados, de janeiro até `ate`: só as competências fechadas, sobre as bases do Consolidado. O mês sem valor do grupo
 * (ou fora do recorte do usuário) fica zero.
 */
export async function grupoNoRealizado(ano: number, grupos: string[], ate: number, acesso: Acesso): Promise<ValoresDaAba> {
  const competencias = await competenciasFechadas(ano, ate);
  const [valores, bases] = await Promise.all([
    Promise.all(
      competencias.map(async (c, k) => {
        const m = new Map<string, number>();
        if (!c) return m;
        for (const g of grupos) {
          try {
            const dre = await dreService.consultarCentros(ano, k + 1, g, acesso);
            for (const l of linhasDoCentro(dre.linhas)) if (l.valor !== null) m.set(l.codigo, (m.get(l.codigo) ?? 0) + Number(l.valor));
          } catch (error) {
            if (!(error instanceof RegraDREError && (error.status === 404 || error.status === 403))) throw error;
          }
        }
        return m;
      }),
    ),
    valoresDaVisao(competencias, 0),
  ]);
  return valoresDosMeses(valores, bases, competencias.map((c) => c !== null), ate);
}

/** A divisão de um cenário entre as linhas (linhasDoCenario), uma vez só por cenário num pedido (o Exportar de todas as linhas). */
export type DivisoesDosCenarios = Map<string, ReturnType<typeof linhasDoCenario>>;
const divisaoDe = (cache: DivisoesDosCenarios | undefined, cenarioId: string) => {
  if (!cache) return undefined;
  if (!cache.has(cenarioId)) cache.set(cenarioId, linhasDoCenario(cenarioId));
  return cache.get(cenarioId);
};

/** Uma linha de produto ou de obra num cenário analítico, de janeiro até `ate`: a DRE da linha nele (as bases do % e do R$/m³). */
export async function linhaNoCenario(cenarioId: string, linhaId: string, unidade: number, ate: number, cache?: DivisoesDosCenarios): Promise<ValoresDaAba> {
  const d = await dreDaLinhaNoCenario(cenarioId, linhaId, unidade, ate, divisaoDe(cache, cenarioId));
  return valoresDosMeses(d.valores, d.valores, d.comValor, ate);
}

/** Uma linha no realizado de um exercício, de janeiro até `ate`: a gravada na etapa Linhas das competências fechadas. */
export async function linhaNoRealizado(ano: number, linhaId: string, ate: number, acesso: Acesso): Promise<ValoresDaAba> {
  try {
    const [r, competencias] = await Promise.all([resultadosLinhaService.linha(ano, ate, linhaId, false, [1, 2, 3], false, acesso), competenciasFechadas(ano, ate)]);
    const porMes = r.meses.map((_, k) => new Map(r.linhas.flatMap((l): Array<[string, number]> => (l.tipo !== "SECAO" && typeof l.meses[k]?.valor === "number" ? [[l.codigo, l.meses[k].valor!]] : []))));
    // O aviso do realizado: os meses sem a competência fechada (os fechados antes da etapa Linhas têm o aviso da lista).
    return { ...valoresDosMeses(porMes, porMes, r.meses.map((m) => m.apurado), ate), mesesSemValor: competencias.flatMap((c, k) => (c ? [] : [k + 1])) };
  } catch (error) {
    // Sem competência fechada no exercício (ou a linha fora das unidades): sem valor.
    if (error instanceof RelatorioError || error instanceof RegraLinhasError) return valoresDosMeses([], [], [], ate);
    throw error;
  }
}

/** Uma fonte de comparação: um cenário (com o tipo) ou o realizado de um exercício. */
export type FonteDaComparacao = { tipo: "CENARIO"; cenarioId: string; analitico: boolean } | { tipo: "REALIZADO"; ano: number };

/**
 * Um grupo de centros da tabela (`grupo`, um dos grupos de `para`: os do realizado ou os do cenário da referência) numa fonte: o
 * cenário analítico pelos grupos dele com os mesmos centros, o realizado pelos grupos do cadastro com os mesmos centros. Null: a fonte não
 * tem centros de custo (um cenário sintético).
 */
export async function grupoNaFonte(f: FonteDaComparacao, grupo: string, para: GrupoDaLigacao[], ate: number, acesso: Acesso): Promise<ValoresDaAba | null> {
  if (f.tipo === "CENARIO") {
    if (!f.analitico) return null;
    return grupoNoCenario(f.cenarioId, gruposQueLigam(await gruposDoCenario(f.cenarioId), para, grupo), ate);
  }
  return grupoNoRealizado(f.ano, gruposQueLigam(await gruposDoRealizado(), para, grupo), ate, acesso);
}

/** Uma linha numa fonte. Null: a fonte não tem linhas (um cenário sintético). */
export async function linhaNaFonte(f: FonteDaComparacao, linhaId: string, unidade: number, ate: number, acesso: Acesso, cache?: DivisoesDosCenarios): Promise<ValoresDaAba | null> {
  if (f.tipo === "CENARIO") return f.analitico ? linhaNoCenario(f.cenarioId, linhaId, unidade, ate, cache) : null;
  return linhaNoRealizado(f.ano, linhaId, ate, acesso);
}

// ---- Os Resultados Empresariais ----------------------------------------------------------------------------------------------------

/** Os cenários das marcações (a da Comparação Padrão ou as da PROVA), com o tipo; null: a marcação sem cenário. */
async function cenariosDasMarcacoes(marcacoes: MarcacaoCenario[]) {
  const cenarios = await Promise.all(marcacoes.map((m) => cenarioDaComparacao(m as Comparacao)));
  const ids = cenarios.flatMap((c) => (c ? [c.id] : []));
  const tipos = new Map((ids.length ? await getPrismaClient().cenario.findMany({ where: { id: { in: ids } }, select: { id: true, tipo: true } }) : []).map((c) => [c.id, c.tipo]));
  return marcacoes.map((marcacao, k) => {
    const c = cenarios[k];
    return { marcacao, cenario: c, fonte: c ? ({ tipo: "CENARIO", cenarioId: c.id, analitico: tipos.get(c.id) === "ANALITICO" } as const) : null };
  });
}

/** O rótulo e o nome de um cenário da PROVA nos avisos: "Orçado (Orçamento Empresarial)". */
const comONome = (marcacao: MarcacaoCenario, nome: string) => `${rotuloDaComparacao(marcacao)} (${nome})`;

type ComparacaoDaTela = { comparaCom: MarcacaoCenario; prova: MarcacaoCenario[] };

/**
 * A comparação de uma aba dos Resultados Empresariais, como a das visões: na Comparação Padrão, o cenário dela no orçado (zero sem o
 * cenário); na PROVA, os cenários dela que existem, cada um em `prova`. `valores`: os da fonte (null: sem a dimensão).
 */
async function comparacoesDaTela(c: ComparacaoDaTela, valores: (f: FonteDaComparacao) => Promise<ValoresDaAba | null>) {
  const marcacoes = c.prova.length ? c.prova : [c.comparaCom];
  const cs = await cenariosDasMarcacoes(marcacoes);
  const vs = await Promise.all(cs.map((x) => (x.fonte ? valores(x.fonte) : Promise.resolve(c.prova.length ? null : COMPARACAO_ZERADA))));
  return cs.map((x, k) => ({ ...x, valores: vs[k] }));
}

type LinhaMontada = { codigo: string; tipo: string; grupoSigla: string };

/** O que as respostas das abas levam da comparação: o orçado (Padrão) ou a PROVA, e os cenários sem a dimensão, para o aviso. */
function respostaDaComparacao<L extends LinhaMontada>(
  c: ComparacaoDaTela,
  cs: Awaited<ReturnType<typeof comparacoesDaTela>>,
  linhas: L[],
  visao: VisaoResultados,
  sem: "orcadoSemCentros" | "orcadoSemLinhas",
  semNaProva: "provaSemCentros" | "provaSemLinhas",
  bases?: BasesDosServicos,
) {
  if (!c.prova.length) {
    const x = cs[0];
    const v = x.valores;
    return {
      cenarioOrcado: x.cenario?.nome ?? null,
      rotuloComparado: rotuloDaComparacao(c.comparaCom, x.cenario),
      // O exercício do comparado (17/12/2026, pedido do Adão: os rótulos das colunas comparadas com o ano do comparado, não o da referência).
      anoComparado: x.cenario?.ano ?? null,
      [sem]: x.cenario && !v ? x.cenario.nome : null,
      ...(bases ? { basesDosServicos: basesComAsComparacoes(bases, v, []) } : {}),
      linhas: linhas.map((l) => (v && l.tipo !== "SECAO" ? { ...l, orcado: parDaAba(v, visao, l) } : l)),
    };
  }
  const com = cs.flatMap((x) => (x.cenario && x.valores ? [{ marcacao: x.marcacao, nome: x.cenario.nome, ano: x.cenario.ano, valores: x.valores }] : []));
  return {
    prova: com.map((x) => ({ marcacao: x.marcacao, rotulo: rotuloDaComparacao(x.marcacao), cenario: x.nome, ano: x.ano })),
    [semNaProva]: cs.filter((x) => x.cenario && !x.valores).map((x) => comONome(x.marcacao, x.cenario!.nome)),
    ...(bases ? { basesDosServicos: basesComAsComparacoes(bases, null, com.map((x) => ({ chave: x.marcacao, valores: x.valores }))) } : {}),
    linhas: linhas.map((l) => (l.tipo === "SECAO" ? l : { ...l, prova: Object.fromEntries(com.map((x) => [x.marcacao, parDaAba(x.valores, visao, l)])) })),
  };
}

/**
 * Um grupo de centros dos Resultados Empresariais com a comparação da tela (08/12/2026): o de resultadosService.centros e, como nas visões,
 * o grupo no cenário da Comparação Padrão (`orcado`) ou nos da PROVA (`prova`); entram também as linhas que só a comparação tem. Um cenário
 * sintético não tem centros de custo: fica fora (`orcadoSemCentros` e `provaSemCentros` avisam).
 */
export async function centroComparado(ano: number, grupo: string, ate: number | undefined, acesso: Acesso, comparacao: ComparacaoDaTela) {
  const { ultimo } = await mesesDoExercicio(ano, ate, true);
  // Os grupos do realizado (a ligação pelo Código RM), pedidos uma vez só.
  let realizado: ReturnType<typeof gruposDoRealizado> | null = null;
  const cs = await comparacoesDaTela(comparacao, async (f) => grupoNaFonte(f, grupo, await (realizado ??= gruposDoRealizado()), ultimo, acesso));
  const outras = new Set(cs.flatMap((x) => (x.valores ? codigosComValor(x.valores) : [])));
  const base = await resultadosService.centros(ano, grupo, ultimo, acesso, true, outras);
  return { ...base, ...respostaDaComparacao(comparacao, cs, base.linhas, "centros", "orcadoSemCentros", "provaSemCentros", base.basesDosServicos) };
}

/**
 * Uma linha de produto ou de obra dos Resultados Empresariais com a comparação da tela (08/12/2026): a de resultadosLinhaService.linha e,
 * como nas visões, a linha no cenário da Comparação Padrão (`orcado`) ou nos da PROVA (`prova`). Um cenário sintético não tem linhas: fica
 * fora (`orcadoSemLinhas` e `provaSemLinhas` avisam).
 */
export async function linhaComparada(ano: number, linhaId: string, ate: number | undefined, unidades: number[], acesso: Acesso, comparacao: ComparacaoDaTela) {
  const doCadastro = (await linhasDoNegocio()).find((x) => x.id === linhaId && unidades.includes(x.unidade));
  // A linha que não existe ou fora das unidades do perfil: o erro de resultadosLinhaService.
  if (!doCadastro) return resultadosLinhaService.linha(ano, ate, linhaId, false, unidades, false, acesso);
  const { ultimo } = await mesesDoExercicio(ano, ate, true);
  const cs = await comparacoesDaTela(comparacao, (f) => linhaNaFonte(f, linhaId, doCadastro.unidade, ultimo, acesso));
  const outras = new Set(cs.flatMap((x) => (x.valores ? codigosComValor(x.valores) : [])));
  const base = await resultadosLinhaService.linha(ano, ultimo, linhaId, false, unidades, false, acesso, outras);
  return { ...base, ...respostaDaComparacao(comparacao, cs, base.linhas, doCadastro.unidade as 1 | 2 | 3, "orcadoSemLinhas", "provaSemLinhas") };
}
