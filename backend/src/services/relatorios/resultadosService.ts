import { getPrismaClient } from "../../config/prisma.js";
import { ACESSO_TOTAL, type Acesso } from "../acesso/acesso.js";
import { podeVerMovimentos, podeVerSensiveis } from "../acesso/recorteDepartamento.js";
import { cenarioDaComparacao, rotuloDaComparacao, type Comparacao } from "../cenarios/indicadoresDoCenario.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { dreService, RegraDREError } from "../dre/dreService.js";
import { GRUPOS_SEM_CENTRO, nomeDoGrupoSemCentro, semCentroService, type GrupoSemCentro } from "../dre/semCentroService.js";
import { linhasDoCentro, prefixoDaAtribuicao } from "../dre/recorteCentros.js";
import { baseDoPercentual, baseDoUnitario, basesDoConsolidado, COD, GRUPOS_DE_VOLUME, type VisaoResultados } from "./basesResultados.js";
import { centrosNaDRE } from "./centrosNaDRE.js";
import { basesDosServicos } from "./custosDeServicosAgrupados.js";
import { montarDepartamentos } from "./departamentosDaDRE.js";
import { centrosNaDREDoCenario } from "../cenarios/premissasCenario.js";
import { gruposDoCenario } from "../cenarios/centrosCenario.js";
import { gruposDoRealizado, juntarPelaLigacao, ligarGrupos } from "../cenarios/ligacaoDosGrupos.js";
import { atribuicoesDoCentro } from "../dre/recorteCentros.js";
import { chaveDoMesDoAcompanhamento, ehDoAcompanhamento, lancamentosDe, mesDoAcompanhamento, partesDe } from "../../lib/acompanhamentoDosGastos.js";
import { SEM_PARTES } from "../classificacao/partesDoMovimento.js";
import { avaliarEstrutura, soSoma } from "../dre/consolidacao.js";
import { estrutura as estruturaDaDRE } from "../dre/dreService.js";
import { Prisma } from "../../generated/prisma/client.js";

/**
 * Relatório de Resultados: as visões da DRE (unidades, consolidado e centros
 * de custo) mês a mês no exercício, com a participação (%) e o valor unitário
 * (R$/m³) de cada linha, como as abas Resultados (…) do SIG BPM 2026 - BASE
 * REALIZADO (RESULTADOS). Os valores são os apurados (congelados) de cada
 * competência; o mês sem apuração fica vazio e não entra no total.
 */

export class RelatorioError extends Error {
  constructor(
    readonly status: 400 | 404,
    message: string,
  ) {
    super(message);
  }
}

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const rotuloMes = (ano: number, mes: number) => `${MESES[mes - 1]}/${String(ano).slice(2)}`;

export type LinhaEstrutura = { id: string; codigo: string; tipo: string; grupo: string; grupoSigla: string; atribuicaoSigla: string | null; descricao: string };
type Celula = { valor: number | null; pct: number | null; unitario: number | null };

/**
 * Os meses do exercício até `ate`, com a competência apurada de cada um (ou nenhuma). Com `somenteFechadas` (as telas
 * de Resultados Empresariais, 11/10/2026), só as competências fechadas contam: os meses abertos ou em conferência ficam
 * vazios, e sem `ate` o último mês é o último fechado.
 */
export async function mesesDoExercicio(ano: number, ate?: number, somenteFechadas = false) {
  // O mês do Acompanhamento dos Gastos (21/12/2026): só ele, com a chave do mês no lugar da competência (lib/acompanhamentoDosGastos).
  const doAcompanhamento = mesDoAcompanhamento();
  if (doAcompanhamento && doAcompanhamento.ano === ano) {
    const { mes } = doAcompanhamento;
    return { ultimo: mes, meses: [{ mes, rotulo: rotuloMes(ano, mes), competenciaId: chaveDoMesDoAcompanhamento(ano, mes) as string | null }] };
  }
  const competencias = await getPrismaClient().competencia.findMany({
    where: { ano },
    select: { id: true, mes: true, apuradaEm: true, status: true },
    orderBy: { mes: "asc" },
  });
  const apuradas = competencias.filter((c) => c.apuradaEm !== null && (!somenteFechadas || c.status === "FECHADA"));
  if (apuradas.length === 0) throw new RelatorioError(404, `Nenhuma competência de ${ano} foi ${somenteFechadas ? "fechada" : "apurada"}.`);
  const ultimo = ate ?? apuradas[apuradas.length - 1].mes;
  return {
    ultimo,
    meses: Array.from({ length: ultimo }, (_, i) => {
      const c = apuradas.find((x) => x.mes === i + 1);
      return { mes: i + 1, rotulo: rotuloMes(ano, i + 1), competenciaId: c?.id ?? null };
    }),
  };
}

export async function estrutura(): Promise<LinhaEstrutura[]> {
  return getPrismaClient().linhaDRE.findMany({
    where: { ativo: true },
    orderBy: { ordem: "asc" },
    select: { id: true, codigo: true, tipo: true, grupo: true, grupoSigla: true, atribuicaoSigla: true, descricao: true },
  });
}

/** Os códigos das linhas que a Estrutura da DRE dá a uma unidade (26/11/2026), sem as seções; também no RN e na Leben dos analíticos. */
export async function codigosDaUnidade(unidade: number) {
  const ls = await getPrismaClient().linhaDRE.findMany({
    where: { ativo: true, tipo: { not: "SECAO" }, unidades: { some: { unidadeNegocio: { codigo: unidade } } } },
    select: { codigo: true },
  });
  return ls.map((l) => l.codigo);
}

/**
 * As linhas de uma visão (08/12/2026): as da unidade (codigosDaUnidade) e, no Consolidado (0), todas as da Estrutura da DRE, sem as
 * seções — a apuração grava todas nele, zeradas também. Com algum mês apurado, entram com zero as incluídas depois da apuração
 * dos meses (as Depreciações de DL, DT e DC, depois de 10/2026).
 */
export async function codigosDaVisao(visao: number) {
  if (visao !== 0) return codigosDaUnidade(visao);
  const ls = await getPrismaClient().linhaDRE.findMany({ where: { ativo: true, tipo: { not: "SECAO" } }, select: { codigo: true } });
  return ls.map((l) => l.codigo);
}

/**
 * O orçado de uma visão (o cenário Orçamento Empresarial do exercício, 11/10/2026): por linha, o valor do mês de
 * referência e o acumulado de janeiro até ele, da visão e do Consolidado (as bases do % e do R$/m³ em Despesas e
 * Extra e no RN). Sem cenário marcado, nenhum (as linhas mostram zero).
 */
export async function orcadoDaVisao(visao: number, ate: number, comparacao: Comparacao = "ORCAMENTO_EMPRESARIAL") {
  const cenario = await cenarioDaComparacao(comparacao);
  const vazio = () => ({ mes: new Map<string, number>(), total: new Map<string, number>() });
  const daVisao = vazio();
  const doConsolidado = vazio();
  if (!cenario) return { cenario: null, daVisao, doConsolidado };
  const rs = await getPrismaClient().cenarioResultado.findMany({
    where: { cenarioId: cenario.id, visao: { in: [...new Set([visao, 0])] }, mes: { lte: ate } },
    select: { visao: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } },
  });
  const somar = (alvo: ReturnType<typeof vazio>, codigo: string, mes: number, v: number) => {
    alvo.total.set(codigo, (alvo.total.get(codigo) ?? 0) + v);
    if (mes === ate) alvo.mes.set(codigo, (alvo.mes.get(codigo) ?? 0) + v);
  };
  for (const r of rs) {
    const v = Number(r.valor);
    if (r.visao === 0) somar(doConsolidado, r.linhaDRE.codigo, r.mes, v);
    // Em Despesas, no Extra-Operacional, no RN e na Leben, a ROL é a do Consolidado, como no realizado.
    const entra = visao >= 4 ? (r.visao === 0) === (r.linhaDRE.codigo === COD.RO) : r.visao === visao;
    if (entra) somar(daVisao, r.linhaDRE.codigo, r.mes, v);
  }
  return { cenario, daVisao, doConsolidado };
}

/**
 * Os valores de um cenário numa visão (11/12/2026, a Referência dos Painéis e Apresentações), como os de valoresDaVisao: por mês (de
 * janeiro até `ate`) e código, da tabela de resultados do cenário (a visão dele: 0 o Consolidado, 1..7 as unidades).
 */
export async function valoresDoCenarioNaVisao(cenarioId: string, visao: number, ate: number) {
  const rs = await getPrismaClient().cenarioResultado.findMany({
    where: { cenarioId, visao, mes: { gte: 1, lte: ate } },
    select: { mes: true, valor: true, linhaDRE: { select: { codigo: true } } },
  });
  const porMes = Array.from({ length: ate }, () => new Map<string, number>());
  for (const r of rs) porMes[r.mes - 1].set(r.linhaDRE.codigo, (porMes[r.mes - 1].get(r.linhaDRE.codigo) ?? 0) + Number(r.valor));
  return porMes;
}

/**
 * O "Consolidado" de um mês do Acompanhamento dos Gastos (21/12/2026): a soma dos movimentos classificados de cada conta da DRE (os
 * diretos e as partes) e os totais que só somam (avaliarEstrutura, como os agregadores dos centros). Sem a apuração (os rateios, a
 * receita, as margens), só os gastos: a aba Departamentos do acompanhamento mostra os departamentos de CPV a DA.
 */
async function consolidadoDoAcompanhamento(competenciaId: string) {
  const [linhas, diretos, partes] = await Promise.all([
    estruturaDaDRE(),
    lancamentosDe(competenciaId).findMany({ where: { competenciaId, ...SEM_PARTES, linhaDREId: { not: null } }, select: { linhaDREId: true, valorMovimento: true } }),
    partesDe(competenciaId).findMany({ where: { competenciaId }, select: { linhaDREId: true, valorMovimento: true } }),
  ]);
  const porId = new Map(linhas.map((l) => [l.id, l]));
  const somas = new Map<string, Prisma.Decimal>();
  for (const m of [...diretos, ...partes]) {
    const l = m.linhaDREId ? porId.get(m.linhaDREId) : undefined;
    if (l) somas.set(l.codigo, (somas.get(l.codigo) ?? new Prisma.Decimal(0)).plus(m.valorMovimento));
  }
  const r = new Map<string, number>();
  for (const [codigo, v] of [...somas, ...avaliarEstrutura(linhas, somas, soSoma)]) r.set(codigo, Number(v));
  return r;
}

/**
 * Os departamentos de gastos (21/12/2026, o Acompanhamento dos Gastos): de CUSTO DE PRODUTO VENDIDO a DESPESAS ADMINISTRATIVAS. Sem a
 * apuração, as receitas e as margens não têm valor: a aba Departamentos do acompanhamento mostra só estas linhas.
 */
const DEPARTAMENTOS_DE_GASTOS = new Set(["CPV", "CPP", "CSM", "CSC", "DVV", "DFO", "DL", "DT", "DC", "DA"]);
export const naRegiaoDosGastos = (codigo: string) => DEPARTAMENTOS_DE_GASTOS.has(codigo.split(".")[0]);

/** Valores por mês e código, de uma unidade (1..5) ou do consolidado (0). */
export async function valoresDaVisao(competencias: Array<string | null>, unidade: number) {
  // O mês do Acompanhamento dos Gastos (21/12/2026): o consolidado dos gastos dele.
  if (unidade === 0 && competencias.some(ehDoAcompanhamento))
    return Promise.all(competencias.map((c) => (c && ehDoAcompanhamento(c) ? consolidadoDoAcompanhamento(c) : new Map<string, number>())));
  const ids = competencias.filter((c): c is string => c !== null);
  const rs = await getPrismaClient().resultadoApurado.findMany({
    where: { competenciaId: { in: ids }, centroCustoId: null, ...(unidade === 0 ? { unidadeNegocioId: null } : { unidadeNegocio: { codigo: unidade } }) },
    select: { competenciaId: true, valor: true, linhaDRE: { select: { codigo: true } } },
  });
  const porMes = competencias.map(() => new Map<string, number>());
  for (const r of rs) porMes[competencias.indexOf(r.competenciaId)].set(r.linhaDRE.codigo, Number(r.valor));
  return porMes;
}

// Valores com quatro casas (os volumes têm três) e razões com oito: sem o resíduo das somas em ponto flutuante.
const arredonda = (x: number, casas: number) => Math.round(x * 10 ** casas) / 10 ** casas;
const divide = (a: number, b: number | undefined) => (b === undefined || b === 0 ? null : arredonda(a / b, 8));
const soma = (xs: Array<number | null | undefined>) => arredonda(xs.reduce<number>((s, x) => s + (x ?? 0), 0), 4);

/**
 * Monta as linhas: os valores de cada mês, a participação e o valor unitário,
 * e o total do exercício (a soma dos meses apurados), com o % e o R$/m³ do
 * total sobre as bases somadas.
 */
export function montar(
  linhas: LinhaEstrutura[],
  visao: VisaoResultados,
  apurado: boolean[],
  valores: Array<Map<string, number>>,
  bases: Array<Map<string, number>>,
  acesso: Acesso,
  /** As linhas que entram mesmo sem valor nos meses (as que só têm o orçado). */
  outras: Set<string> = new Set(),
) {
  const temValor = new Set([...valores.flatMap((m) => [...m.keys()]), ...outras]);
  return linhas
    .filter((l) => l.tipo === "SECAO" || temValor.has(l.codigo))
    .map((l) => {
      const volume = GRUPOS_DE_VOLUME.has(l.grupoSigla);
      const bp = baseDoPercentual(visao, l);
      const bu = baseDoUnitario(l);
      const meses: Celula[] = valores.map((m, i) => {
        if (l.tipo === "SECAO" || !apurado[i]) return { valor: null, pct: null, unitario: null };
        const v = arredonda(m.get(l.codigo) ?? 0, 4);
        return { valor: v, pct: bp ? divide(v, bases[i].get(bp)) : null, unitario: bu ? divide(v, bases[i].get(bu)) : null };
      });
      const total = l.tipo === "SECAO" ? null : soma(meses.map((c) => c.valor));
      const somaBase = (codigo: string | null) => (codigo ? soma(bases.map((b, i) => (apurado[i] ? b.get(codigo) : 0))) : undefined);
      return {
        codigo: l.codigo,
        tipo: l.tipo,
        grupo: l.grupo,
        grupoSigla: l.grupoSigla,
        descricao: l.descricao,
        volume,
        /** O usuário alcança os lançamentos da linha (o recorte do Gestor por departamento), como na DRE. */
        // Sem o Acesso a Informações Sensíveis (27/10/2026), as linhas de Mão de Obra Direta e Indireta sem a lupa, em todas as visões.
        podeDetalhar: podeVerSensiveis(acesso, l) && (visao === "centros" || podeVerMovimentos(acesso, l)),
        meses,
        total: {
          valor: total,
          pct: total !== null && bp ? divide(total, somaBase(bp)) : null,
          unitario: total !== null && bu ? divide(total, somaBase(bu)) : null,
        },
      };
    });
}

export const resultadosService = {
  /** Uma visão da DRE (0 Consolidado, 1..5 as unidades) mês a mês, até o mês `ate`. */
  /** `comparaCom` (21/10/2026): a marcação do cenário comparado (as colunas pretas); sem ela, o Orçamento Empresarial. */
  /**
   * `prova` (31/10/2026, a Tabela PROVA dos Relatórios Executivos): as marcações dos outros cenários; os que existem vêm em
   * `prova` (a marcação, o rótulo e o nome), e cada linha traz, em `prova`, o orçado de cada um, como o do comparado.
   */
  /**
   * `cenarioReferencia` (11/12/2026, os Painéis e Apresentações com a Referência em Cenários): a DRE do cenário no lugar do realizado,
   * de janeiro até `ate` (todos os meses com valor; o `ano` é o exercício do cenário), sem a lupa dos lançamentos.
   */
  async unidade(
    ano: number,
    visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
    ate?: number,
    acesso: Acesso = ACESSO_TOTAL,
    somenteFechadas = false,
    comparaCom: Comparacao = "ORCAMENTO_EMPRESARIAL",
    prova: MarcacaoCenario[] = [],
    cenarioReferencia?: string,
  ) {
    const { ultimo, meses } = cenarioReferencia
      ? { ultimo: ate ?? 12, meses: Array.from({ length: ate ?? 12 }, (_, i) => ({ mes: i + 1, rotulo: rotuloMes(ano, i + 1), competenciaId: cenarioReferencia as string | null })) }
      : await mesesDoExercicio(ano, ate, somenteFechadas);
    const competencias = meses.map((m) => m.competenciaId);
    const valoresDe = (unidade: number) => (cenarioReferencia ? valoresDoCenarioNaVisao(cenarioReferencia, unidade, ultimo) : valoresDaVisao(competencias, unidade));
    // As linhas da visão (08/12/2026: também no Consolidado, todas as da estrutura).
    const [linhas, valores, daUnidade] = await Promise.all([estrutura(), valoresDe(visao), codigosDaVisao(visao)]);
    const consolidado = basesDoConsolidado(visao) ? await valoresDe(0) : valores;
    // Em Despesas, no Extra-Operacional, no RN e na Leben, a ROL do Consolidado abre a tabela, como nas abas da planilha.
    if (visao === 4 || visao === 5 || visao === 6 || visao === 7) valores.forEach((m, i) => consolidado[i].has(COD.RO) && m.set(COD.RO, consolidado[i].get(COD.RO)!));
    const apurado = meses.map((m) => m.competenciaId !== null);
    const [orcado, ...dosCenarios] = await Promise.all([orcadoDaVisao(visao, ultimo, comparaCom), ...prova.map((m) => orcadoDaVisao(visao, ultimo, m))]);
    // Os cenários da Tabela PROVA que existem, com a marcação.
    const doProva = prova.flatMap((m, k) => (dosCenarios[k].cenario ? [{ marcacao: m, orcado: dosCenarios[k] }] : []));
    // O % e o R$/m³ do orçado sobre as bases do próprio orçado (em Despesas, no Extra-Operacional, no RN e na Leben, as do Consolidado).
    const celulaDo = (o: typeof orcado) => (l: LinhaEstrutura, periodo: "mes" | "total") => {
      const basesOrcado = basesDoConsolidado(visao) ? o.doConsolidado : o.daVisao;
      const v = arredonda(o.daVisao[periodo].get(l.codigo) ?? 0, 4);
      const bp = baseDoPercentual(visao, l);
      const bu = baseDoUnitario(l);
      return { valor: v, pct: bp ? divide(v, basesOrcado[periodo].get(bp)) : null, unitario: bu ? divide(v, basesOrcado[periodo].get(bu)) : null };
    };
    const celulaOrcada = celulaDo(orcado);
    const porCodigo = new Map(linhas.map((l) => [l.codigo, l]));
    // As linhas que entram mesmo sem o realizado: as que têm o orçado do comparado ou de um dos cenários, diferente de zero
    // (16/11/2026, pedido do Adão: o cenário guarda zeradas as linhas que a unidade não usa — na Matriz, as dos Serviços —,
    // e elas apareciam zeradas na tabela e nos arquivos do Exportar).
    const temOrcado = (o: typeof orcado) =>
      [...o.daVisao.total, ...o.daVisao.mes].filter(([, v]) => arredonda(v, 4) !== 0).map(([codigo]) => codigo);
    const semValor = new Set([orcado, ...doProva.map((c) => c.orcado)].flatMap(temOrcado));
    // E, com algum mês apurado, as linhas que a Estrutura da DRE dá à unidade (26/11/2026): as incluídas nela depois da apuração
    // dos meses (como as Assessorias e Consultorias da DA no RN) entram com zero, como a apuração as grava.
    if (apurado.some(Boolean)) for (const codigo of daUnidade) semValor.add(codigo);
    const montadas = montar(linhas, visao, apurado, valores, consolidado, acesso, semValor).map((l) => (cenarioReferencia ? { ...l, podeDetalhar: false } : l));
    // A base do % de cada linha e o valor dela em cada mês apurado (18/11/2026: a aba Variações, cujo % da média dos meses
    // anteriores é a soma dos valores sobre a soma das bases, como o % do total).
    const basePercentual = new Map(montadas.map((l) => [l.codigo, l.tipo === "SECAO" ? null : baseDoPercentual(visao, porCodigo.get(l.codigo)!)]));
    const basesDoPercentual = Object.fromEntries(
      [...new Set([...basePercentual.values()].filter((b): b is string => !!b))].map((b) => [b, consolidado.map((m, i) => (apurado[i] ? arredonda(m.get(b) ?? 0, 4) : null))]),
    );
    return {
      ano,
      ate: ultimo,
      meses: meses.map(({ mes, rotulo, competenciaId }) => ({ mes, rotulo, apurado: competenciaId !== null })),
      /** O cenário do orçado (o Orçamento Empresarial do exercício); null: nenhum (o orçado é zero). */
      cenarioOrcado: orcado.cenario?.nome ?? null,
      // O nome do comparado nos rótulos (21/10/2026): "Orçado" no Orçamento Empresarial; nos outros, o nome da marcação.
      rotuloComparado: rotuloDaComparacao(comparaCom, orcado.cenario),
      // O exercício do comparado (17/12/2026, pedido do Adão: os rótulos das colunas comparadas com o ano do comparado, não o da referência).
      anoComparado: orcado.cenario?.ano ?? null,
      ...(prova.length ? { prova: doProva.map((c) => ({ marcacao: c.marcacao, rotulo: rotuloDaComparacao(c.marcacao), cenario: c.orcado.cenario!.nome, ano: c.orcado.cenario!.ano })) } : {}),
      basesDoPercentual,
      linhas: montadas.map((l) => ({
        ...l,
        basePercentual: basePercentual.get(l.codigo) ?? null,
        /** O orçado do mês de referência e o acumulado de janeiro até ele, com o % e o R$/m³ (zero sem o cenário ou sem a linha nele). */
        orcado: l.tipo === "SECAO" ? null : { mes: celulaOrcada(porCodigo.get(l.codigo)!, "mes"), total: celulaOrcada(porCodigo.get(l.codigo)!, "total") },
        ...(prova.length && l.tipo !== "SECAO"
          ? {
              prova: Object.fromEntries(
                doProva.map((c) => {
                  const celula = celulaDo(c.orcado);
                  return [c.marcacao, { mes: celula(porCodigo.get(l.codigo)!, "mes"), total: celula(porCodigo.get(l.codigo)!, "total") }];
                }),
              ),
            }
          : {}),
      })),
    };
  },

  /**
   * Os grupos dos movimentos sem centro de custo (aba Sem Centros de Custo, 14/10/2026) com lançamento em algum mês, na
   * ordem da lista, com o total do exercício.
   */
  async listarSemCentros(ano: number, ate?: number, acesso: Acesso = ACESSO_TOTAL, somenteFechadas = false) {
    const { ultimo, meses } = await mesesDoExercicio(ano, ate, somenteFechadas);
    const totais = new Map<string, number>();
    for (const m of meses) {
      if (!m.competenciaId) continue;
      for (const g of (await semCentroService.listar(ano, m.mes, acesso)).grupos) totais.set(g.codigo, (totais.get(g.codigo) ?? 0) + Number(g.total));
    }
    return {
      ano,
      ate: ultimo,
      grupos: GRUPOS_SEM_CENTRO.filter((g) => totais.has(g.codigo)).map((g) => ({ codigo: g.codigo, nome: g.nome, total: totais.get(g.codigo)!.toFixed(2) })),
    };
  },

  /** Um grupo dos movimentos sem centro de custo mês a mês; as bases do % e do R$/m³ são as do Consolidado, como nos centros. */
  async semCentro(ano: number, grupo: GrupoSemCentro, ate?: number, acesso: Acesso = ACESSO_TOTAL, somenteFechadas = false) {
    const { ultimo, meses } = await mesesDoExercicio(ano, ate, somenteFechadas);
    const competencias = meses.map((m) => m.competenciaId);
    const [linhas, consolidado] = await Promise.all([estrutura(), valoresDaVisao(competencias, 0)]);
    const valores = await Promise.all(
      meses.map(async (m) => {
        const mapa = new Map<string, number>();
        if (!m.competenciaId) return mapa;
        try {
          const dre = await semCentroService.consultar(ano, m.mes, grupo, acesso);
          for (const l of dre.linhas) if (l.valor !== null && l.tipo !== "SECAO") mapa.set(l.codigo, Number(l.valor));
        } catch (error) {
          if (!(error instanceof RegraDREError && error.status === 404)) throw error; // sem lançamento no mês
        }
        return mapa;
      }),
    );
    if (valores.every((m) => m.size === 0)) throw new RelatorioError(404, `Nenhum lançamento sem centro de custo em ${nomeDoGrupoSemCentro(grupo)} em ${ano}.`);
    const apurado = meses.map((m) => m.competenciaId !== null);
    return {
      ano,
      ate: ultimo,
      grupo: nomeDoGrupoSemCentro(grupo),
      meses: meses.map(({ mes, rotulo, competenciaId }) => ({ mes, rotulo, apurado: competenciaId !== null })),
      linhas: montar(linhas, "centros", apurado, valores, consolidado, acesso).filter((l) => l.tipo !== "SECAO"),
    };
  },

  /** Os agrupamentos de centros de custo com valor em algum mês, com o total do exercício (o da tabela de cada um). */
  async listarCentros(ano: number, ate?: number, acesso: Acesso = ACESSO_TOTAL, somenteFechadas = false) {
    const { ultimo, meses } = await mesesDoExercicio(ano, ate, somenteFechadas);
    const grupos = new Map<string, { departamentos: Set<string>; total: number }>();
    for (const m of meses) {
      if (!m.competenciaId) continue;
      const { grupos: doMes } = await dreService.listarCentros(ano, m.mes, acesso);
      for (const g of doMes) {
        const x = grupos.get(g.grupo) ?? { departamentos: new Set<string>(), total: 0 };
        g.departamentos.forEach((d) => x.departamentos.add(d));
        x.total += Number(g.total);
        grupos.set(g.grupo, x);
      }
    }
    return {
      ano,
      ate: ultimo,
      grupos: [...grupos]
        .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
        .map(([grupo, g]) => ({ grupo, departamentos: [...g.departamentos].sort(), total: g.total.toFixed(2) })),
    };
  },

  /**
   * Um agrupamento de centros de custo mês a mês: em cada mês, o recorte da
   * tela da DRE (linhasDoCentro); as bases do % e do R$/m³ são as do Consolidado. `outras` (08/12/2026, a comparação da aba Centros de
   * Custo): as linhas que entram mesmo sem valor no realizado (as que só a comparação tem).
   */
  async centros(ano: number, grupo: string, ate?: number, acesso: Acesso = ACESSO_TOTAL, somenteFechadas = false, outras: Set<string> = new Set()) {
    const { ultimo, meses } = await mesesDoExercicio(ano, ate, somenteFechadas);
    const competencias = meses.map((m) => m.competenciaId);
    const [linhas, consolidado] = await Promise.all([estrutura(), valoresDaVisao(competencias, 0)]);
    // Os centros do agrupamento com lançamento em algum mês (o painel explicativo, como na DRE).
    const centros = new Map<string, { codigoRM: string | null; nome: string }>();
    const valores = await Promise.all(
      meses.map(async (m) => {
        const mapa = new Map<string, number>();
        if (!m.competenciaId) return mapa;
        try {
          const dre = await dreService.consultarCentros(ano, m.mes, grupo, acesso);
          for (const l of linhasDoCentro(dre.linhas)) if (l.valor !== null) mapa.set(l.codigo, Number(l.valor));
          for (const cc of dre.centros) centros.set(`${cc.codigoRM}|${cc.nome}`, cc);
        } catch (error) {
          if (!(error instanceof RegraDREError && error.status === 404)) throw error; // sem valor no mês
        }
        return mapa;
      }),
    );
    if (valores.every((m) => m.size === 0)) throw new RelatorioError(404, `Nenhum valor apurado para o centro de custo ${grupo} em ${ano}.`);
    const apurado = meses.map((m) => m.competenciaId !== null);
    return {
      ano,
      ate: ultimo,
      grupo,
      centros: [...centros.values()].sort((a, b) => (a.codigoRM ?? "").localeCompare(b.codigoRM ?? "")),
      meses: meses.map(({ mes, rotulo, competenciaId }) => ({ mes, rotulo, apurado: competenciaId !== null })),
      linhas: montar(linhas, "centros", apurado, valores, consolidado, acesso, outras).filter((l) => l.tipo !== "SECAO"),
      // As bases do Consolidado para o CS agrupado (03/12/2026, pedido do Adão: custosDeServicosAgrupados.ts): a tabela do grupo não
      // tem as receitas de montagem e complementar nem a montagem.
      basesDosServicos: basesDosServicos(consolidado, apurado),
    };
  },

  /**
   * A aba Departamentos (23/11/2026, pedido do Adão), antes de Centros de Custo: a DRE do Consolidado mês a mês, com os mesmos
   * totais, mas cada departamento com centros de custo (de CPP a DA) mostra só os grupos de centros (montarDepartamentos), cada um
   * com o valor dele no departamento pela regra da apuração (centrosNaDRE), sem as atribuições. Com o orçado da Comparação Padrão
   * (`comparaCom`), como o Consolidado: o do cenário analítico abre pelos centros dele do mesmo jeito (os valores do rateio do
   * cenário, centrosNaDREDoCenario, nas mesmas atribuições, cada grupo do cenário no grupo do realizado com os mesmos centros, pelo
   * Código RM: ligacaoDosGrupos.ts, 24/11/2026); um sintético não tem centros (`orcadoSemCentros`), e as linhas dos centros ficam
   * sem o orçado. Com recorte (o Gestor e o Coordenador), só os centros e as linhas dele. As linhas dos centros (`centro`) não
   * abrem os lançamentos. `prova` (08/12/2026, pedido do Adão: a aba segue as regras de comparação das outras abas): os cenários da
   * Comparação PROVA, cada um aberto pelos centros do mesmo jeito, em `prova` (como nas visões); os sintéticos ficam sem as linhas dos
   * centros (`provaSemCentros` avisa).
   */
  async departamentos(
    ano: number,
    ate?: number,
    acesso: Acesso = ACESSO_TOTAL,
    somenteFechadas = false,
    comparaCom: Comparacao = "ORCAMENTO_EMPRESARIAL",
    prova: MarcacaoCenario[] = [],
  ) {
    const { ultimo, meses } = await mesesDoExercicio(ano, ate, somenteFechadas);
    const competencias = meses.map((m) => m.competenciaId);
    const [linhas, consolidado, centros, orcado, ...dosCenarios] = await Promise.all([
      estrutura(),
      valoresDaVisao(competencias, 0),
      centrosNaDRE(competencias, acesso),
      orcadoDaVisao(0, ultimo, comparaCom),
      ...prova.map((m) => orcadoDaVisao(0, ultimo, m)),
    ]);
    const apurado = meses.map((m) => m.competenciaId !== null);
    // Os cenários da Comparação PROVA que existem, com a marcação (como nas visões).
    const doProva = prova.flatMap((m, k) => (dosCenarios[k].cenario ? [{ marcacao: m, orcado: dosCenarios[k] }] : []));
    const ids = [...new Set([orcado, ...doProva.map((c) => c.orcado)].flatMap((o) => (o.cenario ? [o.cenario.id] : [])))];
    const tipos = new Map((ids.length ? await getPrismaClient().cenario.findMany({ where: { id: { in: ids } }, select: { id: true, tipo: true } }) : []).map((c) => [c.id, c.tipo]));
    const permitidas = atribuicoesDoCentro(linhas);
    const visiveis = acesso.recorteCentro || acesso.recorteDepartamento ? new Set(centros.keys()) : null;
    // Os grupos do realizado (a ligação pelo Código RM), pedidos uma vez só e só com um cenário analítico.
    let ligacao: ReturnType<typeof gruposDoRealizado> | null = null;
    const doRealizadoNaLigacao = () => (ligacao ??= gruposDoRealizado());
    // Os centros de um cenário no mês de referência e no acumulado até ele; com recorte, só os grupos que o realizado mostra. Sem o
    // cenário, nenhum (o orçado zero); o sintético não tem centros (null).
    const centrosDoCenario = async (o: typeof orcado): Promise<Map<string, Array<Map<string, number>>> | null> => {
      const r = new Map<string, Array<Map<string, number>>>();
      if (!o.cenario) return r;
      if (tipos.get(o.cenario.id) !== "ANALITICO") return null;
      // Os grupos do cenário com o nome do grupo do realizado pelo Código RM (24/11/2026): o Nome Controladoria de um e do outro
      // pode ser diferente (ligacaoDosGrupos.ts).
      const [doCenario, gruposDoOrcado, doRealizado] = await Promise.all([centrosNaDREDoCenario(getPrismaClient(), o.cenario.id), gruposDoCenario(o.cenario.id), doRealizadoNaLigacao()]);
      for (const [g, contas] of juntarPelaLigacao(doCenario, ligarGrupos(gruposDoOrcado, doRealizado))) {
        if (visiveis && !visiveis.has(g)) continue;
        const mes = new Map<string, number>();
        const total = new Map<string, number>();
        for (const [codigo, lista] of contas) {
          if (!permitidas.has(prefixoDaAtribuicao(codigo))) continue;
          mes.set(codigo, lista[ultimo - 1] ?? 0);
          total.set(codigo, lista.slice(0, ultimo).reduce((s, v) => s + v, 0));
        }
        r.set(g, [mes, total]);
      }
      return r;
    };
    const [centrosDoOrcado, ...centrosDoProva] = await Promise.all([centrosDoCenario(orcado), ...doProva.map((c) => centrosDoCenario(c.orcado))]);
    const dep = montarDepartamentos(linhas, [
      { consolidado, centros },
      { consolidado: [orcado.daVisao.mes, orcado.daVisao.total], centros: centrosDoOrcado },
      ...doProva.map((c, k) => ({ consolidado: [c.orcado.daVisao.mes, c.orcado.daVisao.total], centros: centrosDoProva[k] })),
    ]);
    const [doRealizado, doOrcado, ...seriesDoProva] = dep.series;
    // As linhas que entram só com o orçado (diferente de zero; na PROVA, também as de cada cenário dela), como nas visões.
    const comOrcado = new Set([doOrcado, ...seriesDoProva].flatMap((s) => s.valores.flatMap((m) => [...m].filter(([, v]) => arredonda(v, 4) !== 0).map(([codigo]) => codigo))));
    const porCodigo = new Map(dep.linhas.map((l) => [l.codigo, l]));
    // O % e o R$/m³ de um cenário sobre as bases do Consolidado dele, como no Consolidado.
    const celulaDo = (serie: (typeof dep.series)[number], o: typeof orcado) => (l: LinhaEstrutura, k: 0 | 1) => {
      const v = arredonda(serie.valores[k].get(l.codigo) ?? 0, 4);
      const bases = k === 0 ? o.doConsolidado.mes : o.doConsolidado.total;
      const bp = baseDoPercentual(0, l);
      const bu = baseDoUnitario(l);
      return { valor: v, pct: bp ? divide(v, bases.get(bp)) : null, unitario: bu ? divide(v, bases.get(bu)) : null };
    };
    const celula = celulaDo(doOrcado, orcado);
    const celulasDoProva = doProva.map((c, k) => celulaDo(seriesDoProva[k], c.orcado));
    return {
      ano,
      ate: ultimo,
      meses: meses.map(({ mes, rotulo, competenciaId }) => ({ mes, rotulo, apurado: competenciaId !== null })),
      cenarioOrcado: orcado.cenario?.nome ?? null,
      rotuloComparado: rotuloDaComparacao(comparaCom, orcado.cenario),
      // O exercício do comparado (17/12/2026, pedido do Adão: os rótulos das colunas comparadas com o ano do comparado, não o da referência).
      anoComparado: orcado.cenario?.ano ?? null,
      // O cenário do orçado é sintético (sem centros de custo): a tela avisa.
      orcadoSemCentros: orcado.cenario && centrosDoOrcado === null ? orcado.cenario.nome : null,
      ...(prova.length
        ? {
            prova: doProva.map((c) => ({ marcacao: c.marcacao, rotulo: rotuloDaComparacao(c.marcacao), cenario: c.orcado.cenario!.nome, ano: c.orcado.cenario!.ano })),
            // Os cenários sintéticos da PROVA (sem centros de custo), pelo rótulo e o nome: a tela avisa.
            provaSemCentros: doProva.filter((_, k) => centrosDoProva[k] === null).map((c) => `${rotuloDaComparacao(c.marcacao)} (${c.orcado.cenario!.nome})`),
          }
        : {}),
      linhas: montar(dep.linhas, 0, apurado, doRealizado.valores, consolidado, acesso, comOrcado).map((l) => ({
        ...l,
        ...(dep.centros.has(l.codigo) ? { centro: true } : {}),
        podeDetalhar: l.podeDetalhar && !dep.parciais.has(l.codigo),
        orcado: l.tipo === "SECAO" ? null : doOrcado.semValor.has(l.codigo) ? undefined : { mes: celula(porCodigo.get(l.codigo)!, 0), total: celula(porCodigo.get(l.codigo)!, 1) },
        ...(prova.length && l.tipo !== "SECAO"
          ? {
              prova: Object.fromEntries(
                doProva.flatMap((c, k) =>
                  seriesDoProva[k].semValor.has(l.codigo) ? [] : [[c.marcacao, { mes: celulasDoProva[k](porCodigo.get(l.codigo)!, 0), total: celulasDoProva[k](porCodigo.get(l.codigo)!, 1) }]],
                ),
              ),
            }
          : {}),
      }))
        // No Acompanhamento dos Gastos (21/12/2026), só os departamentos de gastos.
        .filter((l) => !mesDoAcompanhamento() || naRegiaoDosGastos(l.codigo)),
    };
  },
};
