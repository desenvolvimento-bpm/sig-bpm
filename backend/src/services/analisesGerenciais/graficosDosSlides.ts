import { getPrismaClient } from "../../config/prisma.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { siglaNaTela } from "../../lib/siglaNaTela.js";
import { cenarioMarcado } from "../cenarios/indicadoresDoCenario.js";
import { compilarFormula, FormulaInvalidaError, type FormulaCompilada, type Item } from "../relatorios/formulaIndicador.js";
import { indicadoresService } from "../relatorios/indicadoresService.js";
import { orcamentoDoExercicio } from "../relatorios/orcamento.js";
import { mesesDoExercicio, RelatorioError, valoresDoCenarioNaVisao } from "../relatorios/resultadosService.js";
import { ehTipoDeIndicador, ROTULO_DO_TIPO } from "../relatorios/tiposDeIndicador.js";
import { MARCACOES_DO_PROVA, type ComparacoesDoDocumento } from "./slides.js";

/**
 * Os Gráficos dos Relatórios Executivos e dos Painéis de Bordo (14/12/2026, pedido do Adão: Adicionar / Gráficos — Barras, Área
 * com Linhas, Radar, Pizza/Rosca e Atingimento): cada série é uma fórmula montada como a Metodologia dos indicadores (Cadastros
 * Gerais / Analítico), com as linhas da DRE (por unidade) e os indicadores do cadastro (os do Painel de Bordo, desde a
 * Reformulação dos Indicadores de 07/12/2026), e cada fórmula se calcula em cada fonte escolhida: o Realizado (Resultados
 * Empresariais, só as competências fechadas, até o mês do documento) e os cenários marcados (Forecast, Orçado, Vendido e
 * Anterior). A tela monta a tabela do gráfico (os meses, o mês ou o acumulado) com o que vem daqui.
 */

/** As fontes dos valores: o Realizado e as marcações dos cenários, na ordem do PROVA. */
export const FONTES_DO_GRAFICO = ["REALIZADO", "PREVISAO", "ORCAMENTO_EMPRESARIAL", "RESULTADOS_VENDIDOS", "RESULTADOS_ANTERIORES"] as const satisfies ReadonlyArray<"REALIZADO" | MarcacaoCenario>;
export type FonteDoGrafico = (typeof FONTES_DO_GRAFICO)[number];
const ROTULO_DA_FONTE: Record<string, string> = {
  REALIZADO: "Realizado",
  PREVISAO: "Forecast",
  ORCAMENTO_EMPRESARIAL: "Orçado",
  RESULTADOS_VENDIDOS: "Vendido",
  RESULTADOS_ANTERIORES: "Anterior",
};
const MESES_CURTOS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** O pedido: as fórmulas das séries, as fontes e, com `exercicioInteiro`, os meses até dezembro (sem ele, até o mês do documento). */
export type PedidoDoGrafico = { formulas: string[]; fontes: FonteDoGrafico[]; exercicioInteiro?: boolean };
/** Os valores de uma fórmula numa fonte: os meses (de janeiro em diante), o do mês do documento e o acumulado de janeiro até ele. */
type ValoresDaFonte = { meses: Array<number | null>; mes: number | null; acumulado: number | null };

/** Quem lê os valores dos itens numa fonte: o do mês (1 a 12) e o acumulado até o mês do documento; NaN sem dado. */
type Leitor = { noMes: (item: Item, mes: number) => number; acumulado: (item: Item) => number };

/** Os itens que o gráfico aceita: as linhas da DRE e os indicadores do mês (sem o Acumulado no Ano: o período é o do gráfico). */
function itensAceitos(f: FormulaCompilada) {
  for (const i of f.itens.values()) {
    if (i.tipo === "DRE" || (i.tipo === "INDICADOR" && !i.acumulado)) continue;
    throw new FormulaInvalidaError("O gráfico usa só as linhas da DRE (Resultados) e os indicadores do cadastro (Painel de Bordo / Indicadores).");
  }
}

const SEM_VALOR: Leitor = { noMes: () => NaN, acumulado: () => NaN };

/** Os códigos das linhas e as visões que as fórmulas usam. */
function doQueSePrecisa(formulas: Array<FormulaCompilada | null>) {
  const codigos = new Set<string>();
  const visoes = new Set<number>();
  const indicadores = new Set<string>();
  for (const f of formulas) {
    for (const i of f?.itens.values() ?? []) {
      if (i.tipo === "DRE") {
        codigos.add(i.codigo);
        visoes.add(i.unidade);
      } else if (i.tipo === "INDICADOR") indicadores.add(i.nome);
    }
  }
  return { codigos, visoes, indicadores };
}

/**
 * O Realizado (Resultados Empresariais): a DRE apurada das competências fechadas do exercício até o mês do documento (os meses
 * abertos ficam sem valor; a linha sem valor num mês fechado vale zero, como nos indicadores) e os indicadores, como no Painel de
 * Bordo. Sem nenhuma competência fechada no exercício, sem valor.
 */
async function leitorDoRealizado(ano: number, ate: number, precisa: ReturnType<typeof doQueSePrecisa>): Promise<Leitor> {
  let meses: Array<{ mes: number; competenciaId: string | null }>;
  try {
    meses = (await mesesDoExercicio(ano, ate, true)).meses;
  } catch (e) {
    if (e instanceof RelatorioError) return SEM_VALOR;
    throw e;
  }
  const fechados = new Map(meses.filter((m) => m.competenciaId !== null).map((m) => [m.competenciaId!, m.mes]));
  const dre = new Map<string, number>();
  if (precisa.codigos.size && fechados.size) {
    const rs = await getPrismaClient().resultadoApurado.findMany({
      where: { competenciaId: { in: [...fechados.keys()] }, centroCustoId: null, linhaDRE: { codigo: { in: [...precisa.codigos] } } },
      select: { competenciaId: true, valor: true, linhaDRE: { select: { codigo: true } }, unidadeNegocio: { select: { codigo: true } } },
    });
    for (const r of rs) dre.set(`${fechados.get(r.competenciaId)}|${r.unidadeNegocio?.codigo ?? 0}|${r.linhaDRE.codigo}`, Number(r.valor));
  }
  const mesesFechados = new Set(fechados.values());
  const indicadores = new Map<string, { meses: Array<number | null>; total: number | null }>();
  if (precisa.indicadores.size) {
    const lista = await indicadoresService.listar(ano, ate, true);
    for (const i of lista.indicadores) if (precisa.indicadores.has(i.nome)) indicadores.set(i.nome, { meses: i.meses, total: i.total });
  }
  const numero = (v: number | null | undefined) => (v === null || v === undefined ? NaN : v);
  const noMes = (item: Item, mes: number) => {
    if (mes > ate) return NaN;
    if (item.tipo === "DRE") return mesesFechados.has(mes) ? (dre.get(`${mes}|${item.unidade}|${item.codigo}`) ?? 0) : NaN;
    if (item.tipo === "INDICADOR") return numero(indicadores.get(item.nome)?.meses[mes - 1]);
    return NaN;
  };
  return {
    noMes,
    acumulado: (item) => {
      if (item.tipo === "INDICADOR") return numero(indicadores.get(item.nome)?.total);
      // A DRE: a soma dos meses fechados até o mês do documento (sem nenhum, sem valor).
      const valores = Array.from({ length: ate }, (_, k) => noMes(item, k + 1)).filter((v) => !Number.isNaN(v));
      return valores.length ? valores.reduce((s, v) => s + v, 0) : NaN;
    },
  };
}

/**
 * Um cenário marcado: a DRE dele (a tabela de resultados, por visão e mês; a linha sem valor vale zero) e os indicadores do
 * cálculo dele (os do Painel de Bordo do cenário, como nos cards PROVA), de janeiro a dezembro; o acumulado, até o mês do documento.
 */
async function leitorDoCenario(cenarioId: string, marcacao: MarcacaoCenario, ate: number, precisa: ReturnType<typeof doQueSePrecisa>): Promise<Leitor> {
  const [dre, orcamento] = await Promise.all([
    Promise.all([...precisa.visoes].map(async (v) => [v, await valoresDoCenarioNaVisao(cenarioId, v, 12)] as const)).then((l) => new Map(l)),
    precisa.indicadores.size ? orcamentoDoExercicio(marcacao) : null,
  ]);
  const noMes = (item: Item, mes: number) => {
    if (item.tipo === "DRE") return dre.get(item.unidade)?.[mes - 1]?.get(item.codigo) ?? 0;
    if (item.tipo === "INDICADOR") return orcamento?.porMes[mes - 1]?.get(item.nome) ?? 0;
    return NaN;
  };
  return {
    noMes,
    acumulado: (item) => {
      if (item.tipo === "INDICADOR") return orcamento ? orcamento.acumulado({ nome: item.nome } as Parameters<typeof orcamento.acumulado>[0], ate) : NaN;
      return Array.from({ length: ate }, (_, k) => noMes(item, k + 1)).reduce((s, v) => s + v, 0);
    },
  };
}

/**
 * Os valores dos gráficos de um documento (um relatório executivo ou um painel de bordo): cada fórmula em cada fonte pedida, nos
 * meses (até o mês do documento ou, com `exercicioInteiro`, até dezembro; o Realizado só até o mês do documento), no mês do
 * documento e no acumulado. A fórmula inválida (ou com um item que o gráfico não usa) vem com o erro, sem valores. As fontes vêm
 * todas, com o nome do cenário marcado (nulo: nenhum cenário com a marcação).
 */
export async function dadosDoGrafico(r: ComparacoesDoDocumento, pedido: PedidoDoGrafico) {
  const ate = r.mes;
  const n = pedido.exercicioInteiro ? 12 : ate;
  const compiladas = pedido.formulas.map((formula) => {
    try {
      const f = compilarFormula(formula);
      itensAceitos(f);
      return { f, erro: null };
    } catch (e) {
      if (e instanceof FormulaInvalidaError) return { f: null, erro: e.message };
      throw e;
    }
  });
  const precisa = doQueSePrecisa(compiladas.map((c) => c.f));
  const cenarios = new Map(await Promise.all(MARCACOES_DO_PROVA.map(async (m) => [m, await cenarioMarcado(m)] as const)));
  const fontes = [...new Set(pedido.fontes)];
  const leitores = new Map(
    await Promise.all(
      fontes.map(async (fonte) => {
        if (fonte === "REALIZADO") return [fonte, await leitorDoRealizado(r.ano, ate, precisa)] as const;
        const c = cenarios.get(fonte);
        return [fonte, c ? await leitorDoCenario(c.id, fonte, ate, precisa) : SEM_VALOR] as const;
      }),
    ),
  );
  const valor = (x: number | null) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 1e8) / 1e8);
  return {
    ano: r.ano,
    ate,
    meses: MESES_CURTOS.slice(0, n),
    fontes: FONTES_DO_GRAFICO.map((fonte) => ({
      fonte,
      rotulo: ROTULO_DA_FONTE[fonte],
      cenario: fonte === "REALIZADO" ? "Resultados Empresariais" : (cenarios.get(fonte)?.nome ?? null),
    })),
    series: compiladas.map(({ f, erro }) => ({
      erro,
      valores: Object.fromEntries(
        fontes.map((fonte): [string, ValoresDaFonte] => {
          const leitor = leitores.get(fonte)!;
          if (!f) return [fonte, { meses: [], mes: null, acumulado: null }];
          const doItem = (ler: (i: Item) => number) => (chave: string) => ler(f.itens.get(chave)!);
          const meses = Array.from({ length: n }, (_, k) => valor(f.avaliar(doItem((i) => leitor.noMes(i, k + 1)))));
          return [fonte, { meses, mes: meses[ate - 1] ?? null, acumulado: valor(f.avaliar(doItem((i) => leitor.acumulado(i)))) }];
        }),
      ),
    })),
  };
}

/**
 * As opções do montador das séries (o EditorFormula da Metodologia): as linhas da DRE (a sigla do grupo e a descrição) e os indicadores
 * ativos do cadastro (o tipo e o departamento antes do nome), com a unidade de cada indicador, para o formato de início do gráfico.
 */
export async function opcoesDoGrafico() {
  const prisma = getPrismaClient();
  const [linhas, indicadores] = await Promise.all([
    prisma.linhaDRE.findMany({ where: { tipo: { not: "SECAO" }, ativo: true }, orderBy: { ordem: "asc" }, select: { codigo: true, descricao: true, grupoSigla: true, tipo: true } }),
    prisma.indicadorEstrutura.findMany({ where: { ativo: true }, orderBy: [{ tipo: "asc" }, { grupo: "asc" }, { ordem: "asc" }], select: { nome: true, grupo: true, tipo: true, unidade: true } }),
  ]);
  return {
    opcoes: [
      ...linhas.map((l) => ({ valor: `DRE|${l.codigo}`, rotulo: `${siglaNaTela(l.grupoSigla)} › ${l.descricao}${l.tipo === "ITEM" ? "" : " (total)"}`, grupos: ["DRE"] })),
      ...indicadores.map((i) => ({ valor: `INDICADOR|${i.nome}`, rotulo: `${ehTipoDeIndicador(i.tipo) ? ROTULO_DO_TIPO[i.tipo] : i.tipo} › ${i.grupo} › ${i.nome}`, grupos: ["INDICADOR"] })),
    ],
    unidades: Object.fromEntries(indicadores.map((i) => [i.nome, i.unidade])),
  };
}
