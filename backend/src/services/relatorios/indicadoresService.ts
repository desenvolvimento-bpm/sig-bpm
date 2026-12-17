import { getPrismaClient } from "../../config/prisma.js";
import { valoresDoQuadro } from "../colaboradores/quadroService.js";
import { acumular, type DadosDoMes } from "./indicadores.js";
import { catalogoDeIndicadores, TOTAIS_DA_LOTACAO, TOTAIS_SINTETICOS } from "./catalogoIndicadores.js";
import { totaisDaCompetencia } from "../volumes/volumesService.js";
import { dreDasLinhasDoMes } from "../resultadosLinha/resultadosLinhaService.js";
import { dreDosCentrosDoMes } from "../dre/dreService.js";
import { dreSemCentrosDoMes } from "../dre/semCentroService.js";
import { PREFIXO_SEM_CENTRO } from "../dre/gruposSemCentro.js";
import { orcamentoDoExercicio, type CenariosDoProva } from "./orcamento.js";
import { rotuloDaComparacao, type Comparacao } from "../cenarios/indicadoresDoCenario.js";
import { mesesDoExercicio } from "./resultadosService.js";
import { indicadoresParaReferencias, nomeDaReferencia } from "./referenciasDosIndicadores.js";
import { CONSOLIDADO, departamentosDosIndicadores, type TipoDeIndicador } from "./tiposDeIndicador.js";

/**
 * A posição de cada indicador nos Painéis de Bordo (07/12/2026, a Reformulação dos Indicadores): o departamento (o Consolidado
 * primeiro, depois os departamentos na ordem do cadastro) e a ordem dentro dele. `departamentos`: os do cadastro, na ordem.
 */
export async function posicaoDosIndicadores() {
  const deps = await departamentosDosIndicadores(getPrismaClient());
  const porId = new Map(deps.map((d) => [d.id, d]));
  return (i: { departamentoId?: string | null; ordem?: number; grupo: string }) => {
    const d = i.departamentoId ? porId.get(i.departamentoId) : null;
    return { departamento: d?.rotulo ?? (i.departamentoId ? i.grupo : CONSOLIDADO), ordemDoDepartamento: d ? d.ordem : 0, ordem: i.ordem ?? 0 };
  };
}

/**
 * Os dados de um mês: a DRE de todas as visões e os volumes congelados dos
 * rateios (só no mês apurado; senão NaN, e o indicador fica sem valor) e os
 * indicadores importados (com ou sem apuração). `metasDoOrcamento`: o orçado do mês (o do cenário Orçamento
 * Empresarial, que os GME 4 e 8 e o item [META] das fórmulas usam); sem ele, sem metas. As metas importadas (aba Metas
 * (Orçamento)) não valem mais fora dos cenários (11/10/2026).
 */
export async function dadosDoMes(competenciaId: string, apurado: boolean, metasDoOrcamento?: Map<string, number> | null): Promise<DadosDoMes> {
  const prisma = getPrismaClient();
  const [dre, volumes, importados, digitados, totaisListas, competencia, referencias, lotacao, dasLinhas, dosCentros, semCentros] = await Promise.all([
    apurado
      ? prisma.resultadoApurado.findMany({
          where: { competenciaId, centroCustoId: null },
          select: { valor: true, linhaDRE: { select: { codigo: true } }, unidadeNegocio: { select: { codigo: true } } },
        })
      : [],
    apurado ? prisma.volumeOperacional.findMany({ where: { competenciaId }, select: { quantidade: true, regraRateio: { select: { origemDoVolume: true } } } }) : [],
    prisma.indicadorImportado.findMany({ where: { competenciaId }, select: { indicador: true, valor: true } }),
    // Os digitados nas abas Comercial e Administrativo das Listas sobrepõem os importados.
    prisma.indicadorDigitado.findMany({ where: { competenciaId }, select: { indicador: true, valor: true } }),
    // Os totais das listas do mês (os totalizadores que não têm volume congelado: Expedição, Montagem, Pistas…).
    apurado ? totaisDaCompetencia(competenciaId) : [],
    prisma.competencia.findUnique({ where: { id: competenciaId }, select: { ano: true, mes: true } }),
    // Os valores guardam o ID do indicador (25/11/2026): o nome atual, pelo cadastro.
    indicadoresParaReferencias(prisma),
    // A aba Quadro de Lotação das Listas (07/12/2026, os totais dela nas Listas Operacionais da Metodologia): a importação em vigor.
    prisma.importacao.findFirst({
      where: { competenciaId, tipo: "QUADRO_LOTACAO", status: "CONCLUIDA", substituidaEm: null },
      orderBy: { importadoEm: "desc" },
      select: { lotacoes: { select: { clt: true, pj: true, total: true } } },
    }),
    // A DRE das abas Linhas e Centros de Custo (16/12/2026, os itens [DREL] e [DREC]), só no mês apurado.
    apurado ? dreDasLinhasDoMes(competenciaId) : null,
    apurado ? dreDosCentrosDoMes(competenciaId) : null,
    // Os agrupadores S/ Centro de Custo (17/12/2026), como as abas deles.
    apurado ? dreSemCentrosDoMes(competenciaId) : null,
  ]);
  // O Quadro de Lotação do mês (os itens [QL] e [MQL], 06/11/2026), da competência dele no mesmo mês.
  const doQuadro = competencia ? await valoresDoQuadro(competencia.ano, competencia.mes) : null;
  const porLista = new Map(totaisListas.map((t) => [t.codigo as string, Number(t.quantidade)]));
  const totalDaLista = (c: string): number => (porOrigem.has(c) ? porOrigem.get(c)! : (porLista.get(c) ?? 0));
  const porMeta = metasDoOrcamento ?? new Map<string, number>();
  const porVisao = new Map(dre.map((r) => [`${r.unidadeNegocio?.codigo ?? 0}|${r.linhaDRE.codigo}`, Number(r.valor)]));
  // Cada origem aparece em mais de uma regra de rateio com o mesmo volume: vale uma vez.
  const porOrigem = new Map(volumes.map((v) => [v.regraRateio.origemDoVolume, Number(v.quantidade)]));
  const porNome = new Map([...importados, ...digitados].map((i) => [nomeDaReferencia(i.indicador, referencias), Number(i.valor)]));
  return {
    dre: (u, c) => (apurado ? (porVisao.get(`${u}|${c}`) ?? 0) : NaN),
    dreDaLinha: (l, c) => (dasLinhas ? (dasLinhas.get(`${l}|${c}`) ?? 0) : NaN),
    dreDoCentro: (g, c) =>
      g.startsWith(PREFIXO_SEM_CENTRO)
        ? semCentros
          ? (semCentros.get(`${g.slice(PREFIXO_SEM_CENTRO.length)}|${c}`) ?? 0)
          : NaN
        : dosCentros
          ? (dosCentros.get(`${g}|${c}`) ?? 0)
          : NaN,
    volume: (o) => (apurado ? (porOrigem.get(o) ?? 0) : NaN),
    importado: (n) => porNome.get(n) ?? null,
    meta: (n) => porMeta.get(n) ?? null,
    quadro: (k) => doQuadro?.quadro(k) ?? null,
    movimentosQL: (tipo) => doQuadro?.movimentos(tipo) ?? null,
    lista: (c) => {
      // Os totais da aba Quadro de Lotação: com a lista importada, mesmo sem a apuração.
      const daLotacao = TOTAIS_DA_LOTACAO[c];
      if (daLotacao) return lotacao ? lotacao.lotacoes.reduce((s, l) => s + l[daLotacao.campo], 0) : NaN;
      if (!apurado) return NaN;
      const sintetico = TOTAIS_SINTETICOS[c];
      return sintetico ? sintetico.codigos.reduce((s, x) => s + totalDaLista(x), 0) : totalDaLista(c);
    },
  };
}

/** Liga cada mês aos anteriores do exercício (em ordem), para os indicadores acumulados do GME 8. */
export function encadearMeses<T extends DadosDoMes | null>(dados: T[]): T[] {
  dados.forEach((d, i) => {
    if (d) d.anteriores = dados.slice(0, i).filter((x): x is NonNullable<T> => x !== null);
  });
  return dados;
}

export const indicadoresService = {
  /**
   * Os indicadores do exercício, mês a mês até `ate`, com o acumulado. Com `somenteFechadas` (Resultados Empresariais),
   * só os meses de competência fechada têm valor.
   */
  /**
   * `prova` (31/10/2026, os cards PROVA dos Relatórios Executivos): os orçados de outros cenários, cada um com a marcação;
   * cada indicador traz, em `prova`, o orçado de cada mês e o acumulado de cada um deles.
   */
  async listar(
    ano: number,
    ate?: number,
    somenteFechadas = false,
    comparaCom: Comparacao = "ORCAMENTO_EMPRESARIAL",
    prova: CenariosDoProva = [],
    /** Só os indicadores destes tipos (07/12/2026: as abas dos Painéis de Bordo que o usuário lê); sem ele, todos. */
    tipos?: TipoDeIndicador[],
  ) {
    const { ultimo, meses } = await mesesDoExercicio(ano, ate, somenteFechadas);
    const fechados = new Set(meses.filter((m) => m.competenciaId !== null).map((m) => m.mes));
    const competencias = new Map(
      (await getPrismaClient().competencia.findMany({ where: { ano, mes: { lte: ultimo } }, select: { id: true, mes: true } }))
        .filter((c) => !somenteFechadas || fechados.has(c.mes))
        .map((c) => [c.mes, c.id]),
    );
    // O orçado de cada mês, para o gráfico do indicador, como no Painel de Bordo: o cenário Orçamento Empresarial (sem ele, zero).
    const orcamento = await orcamentoDoExercicio(comparaCom);
    const metas = meses.map((m) => orcamento.porMes[m.mes - 1]);
    // Os indicadores do cadastro, com as fórmulas (todos se calculam: a Metodologia de um cita os de outros tipos).
    const catalogo = await catalogoDeIndicadores();
    const posicao = await posicaoDosIndicadores();
    const dados = encadearMeses(
      await Promise.all(meses.map((m) => (competencias.has(m.mes) ? dadosDoMes(competencias.get(m.mes)!, m.competenciaId !== null, orcamento.porMes[m.mes - 1]) : null))),
    );
    const doProva = await prova;
    // Os meses de cada indicador apurados no Quadro de Lotação (06/11/2026): a lupa com as movimentações do mês.
    const referencias = await indicadoresParaReferencias(getPrismaClient());
    const apurados = new Set(
      (
        await getPrismaClient().indicadorDigitado.findMany({
          where: { competenciaId: { in: [...competencias.values()] }, origem: "APURADO" },
          select: { competenciaId: true, indicador: true },
        })
      ).map((d) => `${d.competenciaId}|${nomeDaReferencia(d.indicador, referencias)}`),
    );
    return {
      ano,
      ate: ultimo,
      /** O cenário do orçado (null: nenhum cenário Orçamento Empresarial no exercício; o orçado é zero). */
      cenarioOrcado: orcamento.cenario?.nome ?? null,
      // O nome do comparado nos rótulos (21/10/2026): "Orçado" no Orçamento Empresarial; nos outros, o nome da marcação.
      rotuloComparado: rotuloDaComparacao(comparaCom, orcamento.cenario),
      meses: meses.map(({ mes, rotulo, competenciaId }) => ({ mes, rotulo, apurado: competenciaId !== null })),
      indicadores: catalogo.filter((i) => !tipos || tipos.includes(i.tipo as TipoDeIndicador)).map((i) => {
        const partes = dados.map((d) => (d ? i.calculo(d) : null));
        return {
          // O ID do indicador (25/11/2026): os blocos dos relatórios e dos painéis acham o card por ele.
          id: i.id ?? null,
          grupo: i.grupo,
          // O tipo, o departamento e a ordem (07/12/2026, a Reformulação dos Indicadores): as abas e os quadros dos Painéis de Bordo.
          tipo: i.tipo ?? null,
          ...posicao(i),
          numero: i.numero,
          nome: i.nome,
          sentido: i.sentido,
          unidade: i.unidade,
          metodologia: i.metodologia,
          acumulado: i.acumulado,
          meses: partes.map((p) => p?.valor ?? null),
          apurados: meses.map((m) => apurados.has(`${competencias.get(m.mes)}|${i.nome}`)),
          total: acumular(i, partes),
          // O Percentual sob o Valor (07/12/2026): o do mês e o acumulado, para o card.
          percentual: i.percentual ? { casas: i.percentual.casas, meses: partes.map((p) => p?.pct?.valor ?? null), total: i.percentual.acumular(partes) } : null,
          /** O orçado de cada mês e o acumulado do orçado (zero sem o cenário Orçamento Empresarial ou sem o valor nele). */
          orcado: metas.map((m) => m.get(i.nome) ?? 0),
          totalOrcado: orcamento.acumulado(i, ultimo),
          ...(doProva.length
            ? { prova: Object.fromEntries(doProva.map(([marcacao, o]) => [marcacao, { orcado: meses.map((m) => o.porMes[m.mes - 1].get(i.nome) ?? 0), totalOrcado: o.acumulado(i, ultimo) }])) }
            : {}),
        };
      }),
    };
  },
};
