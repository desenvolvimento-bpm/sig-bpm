import { getPrismaClient } from "../../config/prisma.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { INDICADORES_DAS_LISTAS, montarCatalogo, formulaEfetiva, naOrdemDosPaineis } from "../relatorios/catalogoIndicadores.js";
import { originalDe } from "../relatorios/indicadoresDoSistema.js";
import { compilarFormula } from "../relatorios/formulaIndicador.js";
import { acumular, type DadosDoMes, type Indicador, type Parte } from "../relatorios/indicadores.js";
import { acumularMeta } from "../relatorios/metasOrcamento.js";
import { marcadosParaEscolha } from "./cenariosCongelados.js";
import { gruposDoCenario } from "./centrosCenario.js";
import { QUADROS_DE_LOTACAO, quadrosDeLotacao, VENDAS_LOTACAO } from "./lotacaoCenario.js";
import { liberacaoTotal, LIBERACOES_DA_LISTA, LIBERACOES_DIGITADAS } from "./projetosCenario.js";
import { comNomesDosIndicadores, comNomesNasFormulas, mapasDosIndicadores, movimentacoesParaReferencias } from "../relatorios/referenciasDosIndicadores.js";

/**
 * Os indicadores de um cenário sintético (11/10/2026), com as fórmulas do cadastro Estrutura dos Indicadores — as
 * mesmas de Resultados Empresariais —, sobre a DRE do cenário e os lançamentos manuais dele. Cada indicador fica numa
 * classe:
 *
 * - RESULTADO: a fórmula só usa linhas da DRE (custos, volumes, receitas, margens…): sai da DRE do cenário;
 * - MANUAL: os que não saem da DRE — os quadros de lotação e os numerados do Comercial e do Administrativo (os das
 *   abas Comercial e Administrativo das Listas): vêm da aba das metas e se digitam na tela;
 * - CALCULADO: a fórmula junta a DRE e os lançamentos manuais (as eficiências: volume ou receita por colaborador), ou
 *   usa outros indicadores (23/10/2026: o item [INDICADOR], com o valor deles no cenário — nos importados, o das metas);
 * - IMPORTADO: os que o cenário não tem como calcular (a liberação de projetos, que vem das Listas, e os GME 4 e 8,
 *   que usam a demanda condicionada à venda e o orçado acumulado): ficam com o valor da aba das metas.
 *
 * O acumulado é o de Resultados Empresariais (acumular); nos importados, o das metas (acumularMeta).
 *
 * No cenário analítico (14/10/2026), os quadros de lotação são CALCULADOS: saem do Quadro de Lotação dos grupos de
 * centros de custo (lotacaoCenario.ts), e não são lançamentos manuais. A Liberação de Projetos: Matriz e Filial (16/11/2026)
 * são MANUAIS — a base do rateio de Projeto (projetosCenario.ts) —, e a Liberação de Projetos: Total, CALCULADA (a soma).
 */

export type ClasseIndicador = "RESULTADO" | "MANUAL" | "CALCULADO" | "IMPORTADO";

// Os nomes atuais (19/11/2026: pelo ID, acompanham as trocas de nome).
const MANUAIS = INDICADORES_DAS_LISTAS;

type Linha = { nome: string; formula: string | null; peso: string | null; modo: string };

export function classificar(r: Linha, analitico = false): ClasseIndicador {
  if (analitico && QUADROS_DE_LOTACAO.has(r.nome)) return "CALCULADO";
  if (analitico && LIBERACOES_DIGITADAS.has(r.nome)) return "MANUAL";
  if (analitico && r.nome === liberacaoTotal()) return "CALCULADO";
  if (MANUAIS.has(r.nome)) return "MANUAL";
  // Sem itens na Metodologia (06/11/2026), a mesma do [IND|nome] do próprio nome.
  const formula = formulaEfetiva(r);
  // Do sistema, só a eficiência da operação total se calcula (a DRE e os quadros); os GME, não.
  // Pelo nome original (19/11/2026): a troca do nome não muda a classe.
  if (r.modo === "SISTEMA" || !formula) return originalDe(r.nome).startsWith("Eficiência") ? "CALCULADO" : "IMPORTADO";
  // O peso da média e a Fórmula do Acumulado (o modo FORMULA, 23/10/2026) também contam.
  const itens = [...compilarFormula(formula).itens.values(), ...((r.modo === "MEDIA_PONDERADA" || r.modo === "FORMULA") && r.peso ? compilarFormula(r.peso).itens.values() : [])];
  const tipos = new Set(itens.map((i) => i.tipo));
  if (tipos.has("LISTA") || tipos.has("META")) return "IMPORTADO";
  // O Quadro de Lotação e os Movimentos do QL (06/11/2026) contam como os indicadores; nos cenários, sem valor por ora.
  if (tipos.has("IND") || tipos.has("INDICADOR") || tipos.has("QL") || tipos.has("MQL") || tipos.has("REGISTRADO")) return "CALCULADO";
  return "RESULTADO";
}

export type IndicadorDoCenario = {
  indicador: Indicador;
  classe: ClasseIndicador;
  /** As partes de cada mês (JAN a DEZ), para o valor e o acumulado. */
  partes: Array<Parte | null>;
  /** Os meses digitados (só nos manuais). */
  digitados: boolean[];
};

export type CalculoDoCenario = {
  ano: number;
  /** Os meses com a DRE do cenário. */
  mesesComDRE: boolean[];
  indicadores: IndicadorDoCenario[];
  /** As metas importadas de cada mês (null sem nenhuma), para o acumulado dos importados. */
  importadas: Array<Map<string, number> | null>;
  /** O acumulado de janeiro até `ate` (1 a 12). */
  acumulado: (i: IndicadorDoCenario, ate: number) => number | null;
};

/** Calcula os indicadores do cenário, mês a mês. */
export async function calcularCenario(cenarioId: string): Promise<CalculoDoCenario> {
  const prisma = getPrismaClient();
  const [cenario, dre, metasGravadas, gravada] = await Promise.all([
    prisma.cenario.findUniqueOrThrow({ where: { id: cenarioId }, select: { ano: true, tipo: true } }),
    prisma.cenarioResultado.findMany({ where: { cenarioId }, select: { visao: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
    prisma.cenarioIndicador.findMany({ where: { cenarioId }, select: { indicador: true, mes: true, valor: true, origem: true } }),
    // Todos (os inativos também), para o item [INDICADOR]; só os ativos vão no resultado. Na ordem dos Painéis de Bordo (07/12/2026).
    prisma.indicadorEstrutura.findMany({ orderBy: { ordem: "asc" } }).then(naOrdemDosPaineis),
  ]);
  // As fórmulas com os nomes atuais (25/11/2026: gravadas pelo ID; o [MQL], 30/11/2026).
  const referencias = mapasDosIndicadores(gravada, await movimentacoesParaReferencias(prisma));
  const estrutura = gravada.map((r) => comNomesNasFormulas(r, referencias.nomePorId, referencias.movimentacaoPorId));
  // Os valores do cenário pelo nome atual do indicador (25/11/2026: gravados pelo ID).
  const metas = comNomesDosIndicadores(metasGravadas, referencias);
  const porLinha = new Map(dre.map((r) => [`${r.mes}|${r.visao}|${r.linhaDRE.codigo}`, Number(r.valor)]));
  // No analítico, os quadros de lotação dos grupos de centros de custo.
  const analitico = cenario.tipo === "ANALITICO";
  let quadros: Map<string, Array<number | null>> | null = null;
  if (analitico) {
    const [grupos, lotacao] = await Promise.all([gruposDoCenario(cenarioId), prisma.cenarioPremissa.findMany({ where: { cenarioId, venda: { in: VENDAS_LOTACAO } } })]);
    const porGrupo = new Map<string, number[]>();
    for (const p of lotacao) {
      if (p.mes < 1 || p.mes > 12) continue;
      const lista = porGrupo.get(p.chave) ?? Array<number>(12).fill(0);
      // O Total de Colaboradores: CLT + PJ (19/10/2026; 11/11/2026: também os Aprendizes e os Estagiários).
      lista[p.mes - 1] += Number(p.valor);
      porGrupo.set(p.chave, lista);
    }
    quadros = quadrosDeLotacao(grupos, porGrupo);
  }
  const mesesComDRE = Array.from({ length: 12 }, (_, k) => dre.some((r) => r.mes === k + 1));
  const porMeta = new Map(metas.map((m) => [`${m.mes}|${m.nome}`, { valor: Number(m.valor), digitado: m.origem === "DIGITADO" }]));
  const importadas = Array.from({ length: 12 }, (_, k) => {
    const doMes = metas.filter((m) => m.mes === k + 1);
    return doMes.length ? new Map(doMes.map((m) => [m.nome, Number(m.valor)])) : null;
  });

  // A DRE (Linhas) e a DRE (Centros de Custo) (16/12/2026): no analítico, as das linhas e dos agrupamentos que as fórmulas usam; o
  // sintético não tem linhas nem centros (sem valor).
  const linhasUsadas = new Set<string>();
  const gruposUsados = new Set<string>();
  if (analitico) {
    for (const r of estrutura) {
      for (const f of [formulaEfetiva(r), r.peso]) {
        if (!f || !/\[DRE[LC]\|/.test(f)) continue;
        try {
          for (const i of compilarFormula(f).itens.values()) {
            if (i.tipo === "DREL") linhasUsadas.add(i.linha);
            if (i.tipo === "DREC") gruposUsados.add(i.grupo);
          }
        } catch {
          // A fórmula inválida fica sem valor na conta do indicador.
        }
      }
    }
  }
  const dasAbas =
    linhasUsadas.size || gruposUsados.size ? await (await import("./cenariosService.js")).dreDasAbasNoCenario(cenarioId, linhasUsadas, gruposUsados) : null;

  const classes = new Map(estrutura.map((r) => [r.nome, classificar(r, analitico)]));
  const dados: DadosDoMes[] = Array.from({ length: 12 }, (_, k) => {
    const mes = k + 1;
    const temDRE = mesesComDRE[k];
    return {
      dre: (u, c) => (temDRE ? (porLinha.get(`${mes}|${u}|${c}`) ?? 0) : NaN),
      dreDaLinha: (l, c) => (analitico && temDRE ? (dasAbas?.porLinha.get(l)?.[k].get(c) ?? 0) : NaN),
      // Os agrupadores S/ Centro de Custo (sem:…) são só do realizado: nos cenários, sem valor.
      dreDoCentro: (g, c) => (analitico && temDRE && !g.startsWith("sem:") ? (dasAbas?.porGrupo.get(g)?.[k].get(c) ?? 0) : NaN),
      volume: () => NaN,
      // No analítico, os Projetos Liberados das Listas (o item [LISTA] da Liberação de Projetos) são os da Liberação de
      // Projetos digitada no cenário (16/11/2026); os demais totalizadores das Listas, sem valor.
      lista: (codigo) => {
        const nomes = analitico ? (LIBERACOES_DA_LISTA[codigo] ?? []) : [];
        const vs = nomes.map((n) => porMeta.get(`${mes}|${n}`)?.valor).filter((v): v is number => v !== undefined);
        return vs.length ? vs.reduce((s, v) => s + v, 0) : NaN;
      },
      importado: (n) => (quadros?.has(n) ? quadros.get(n)![k] : (porMeta.get(`${mes}|${n}`)?.valor ?? null)),
      meta: () => null,
      // O item [INDICADOR]: num importado, o valor das metas; nos outros, a conta dele no cenário.
      indicador: (n) => (classes.get(n) === "IMPORTADO" ? (importadas[k]?.get(n) ?? null) : undefined),
    };
  });
  // Os meses anteriores de cada um, para o Acumulado no Ano dos itens (23/10/2026).
  dados.forEach((d, k) => (d.anteriores = dados.slice(0, k)));

  const catalogo = montarCatalogo(estrutura);
  const indicadores = estrutura.flatMap((r, n): IndicadorDoCenario[] => {
    if (!r.ativo) return [];
    const indicador = catalogo[n];
    const classe = classes.get(r.nome)!;
    const partes =
      classe === "IMPORTADO"
        ? importadas.map((m) => (m ? { valor: m.get(r.nome) ?? null } : null))
        : dados.map((d) => indicador.calculo(d));
    return [{ indicador, classe, partes, digitados: Array.from({ length: 12 }, (_, k) => classe === "MANUAL" && !!porMeta.get(`${k + 1}|${r.nome}`)?.digitado) }];
  });

  return {
    ano: cenario.ano,
    mesesComDRE,
    indicadores,
    importadas,
    acumulado: (i, ate) => {
      if (i.classe === "IMPORTADO") {
        const meses = importadas.slice(0, ate);
        return meses.every((m) => m !== null) ? acumularMeta(i.indicador, meses) : null;
      }
      return acumular(i.indicador, i.partes.slice(0, ate));
    },
  };
}

/** As metas orçadas de cada mês (todos os indicadores com valor), como Resultados Empresariais lê o orçado. */
export function metasPorMes(c: CalculoDoCenario): Array<Map<string, number> | null> {
  return Array.from({ length: 12 }, (_, k) => {
    const m = new Map<string, number>();
    for (const i of c.indicadores) {
      const v = i.partes[k]?.valor;
      if (v !== null && v !== undefined) m.set(i.indicador.nome, v);
    }
    return m.size ? m : null;
  });
}

/**
 * O cenário com a marcação (o Orçamento Empresarial dá o orçado de Resultados Empresariais). Cada marcação fica em um cenário
 * só; desde 22/10/2026, de qualquer exercício (antes, só o do mesmo exercício da tela): num de outro exercício, valem os
 * mesmos meses dele.
 */
export async function cenarioMarcado(marcacao: MarcacaoCenario) {
  return getPrismaClient().cenario.findFirst({ where: { marcacao }, select: { id: true, nome: true, ano: true, marcacao: true } });
}

/**
 * O cenário comparado (22/10/2026): o da marcação no exercício (o Compara Com de Resultados Empresariais) ou um cenário
 * escolhido (as Configurações dos Relatórios Executivos).
 */
export type Comparacao = MarcacaoCenario | { cenarioId: string };
export async function cenarioDaComparacao(c: Comparacao) {
  if (typeof c === "string") return cenarioMarcado(c);
  return getPrismaClient().cenario.findUnique({ where: { id: c.cenarioId }, select: { id: true, nome: true, ano: true, marcacao: true } });
}
/**
 * O nome do comparado nos rótulos (as colunas das tabelas e o "vs." dos cards): "Orçado" no Orçamento Empresarial; nas
 * outras marcações, o nome dela; no cenário escolhido (22/10/2026: os Relatórios Executivos), o da marcação dele ("Orçado" no
 * Orçamento Empresarial) ou, sem marcação, o nome do cenário.
 */
export function rotuloDaComparacao(c: Comparacao, cenario?: { nome: string; marcacao: MarcacaoCenario | null } | null) {
  const marcacao = typeof c === "string" ? c : (cenario?.marcacao ?? null);
  if (typeof c !== "string" && !marcacao) return cenario?.nome ?? "Orçado";
  return !marcacao || marcacao === "ORCAMENTO_EMPRESARIAL" ? "Orçado" : ROTULO_DA_MARCACAO[marcacao];
}

/**
 * O rótulo das colunas do cenário comparado nos Resultados dos cenários (23/11/2026, pedido do Adão), na tela e nos arquivos
 * exportados: com marcação, o nome dela e o exercício do comparado — ORÇADO (o Orçamento Empresarial), FORECAST, ANTERIOR ou
 * VENDIDO ("FORECAST TOTAL/26"); sem marcação, "COMPARADO TOTAL/26".
 */
export const rotuloDoComparado = (c: { marcacao: MarcacaoCenario | null; ano: number }) =>
  `${(c.marcacao ? rotuloDaComparacao(c.marcacao) : "Comparado").toUpperCase()} TOTAL/${String(c.ano).slice(2)}`;

/** O nome de cada marcação (21/10/2026: o Compara Com de Resultados Empresariais e os rótulos do comparado). */
export const ROTULO_DA_MARCACAO: Record<MarcacaoCenario, string> = {
  // Os nomes curtos (22/10/2026; antes, Orçamento Empresarial, Resultados Anteriores, Resultados Vendidos e Previsão de Resultados).
  ORCAMENTO_EMPRESARIAL: "Orçamento",
  RESULTADOS_ANTERIORES: "Anterior",
  RESULTADOS_VENDIDOS: "Vendido",
  PREVISAO: "Forecast",
};

/**
 * Os cenários marcados (21/10/2026): as opções da Comparação de Resultados Empresariais e, desde 09/11/2026, da do Quadro de Lotação.
 * Só os congelados (08/12/2026, pedido do Adão; cenariosCongelados.ts) e os das marcações de `manter`, as escolhas guardadas no
 * navegador (a tela as manda), que continuam na lista mesmo com o cenário não congelado.
 */
export async function cenariosMarcados(manter: MarcacaoCenario[] = []) {
  // De qualquer exercício (22/10/2026), com o ano dele.
  // Com o tipo (28/12/2026: a etiqueta do tipo nas listas de escolha, com os dois tipos juntos).
  const todos = await getPrismaClient().cenario.findMany({ where: { marcacao: { not: null } }, select: { id: true, nome: true, ano: true, tipo: true, marcacao: true, versaoSalvaEm: true } });
  const cs = marcadosParaEscolha(todos, manter);
  // Na ordem do padrão da Comparação (23/10/2026): Forecast, Orçamento, Anterior e Vendido.
  const ordem: MarcacaoCenario[] = ["PREVISAO", "ORCAMENTO_EMPRESARIAL", "RESULTADOS_ANTERIORES", "RESULTADOS_VENDIDOS"];
  return cs
    .map((c) => ({ marcacao: c.marcacao!, rotulo: ROTULO_DA_MARCACAO[c.marcacao!], cenario: { id: c.id, nome: c.nome, ano: c.ano, tipo: c.tipo } }))
    .sort((a, b) => ordem.indexOf(a.marcacao) - ordem.indexOf(b.marcacao));
}
