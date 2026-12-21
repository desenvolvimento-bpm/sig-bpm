import { getPrismaClient } from "../../config/prisma.js";
import { acumular, type DadosDoMes, type Parte } from "../relatorios/indicadores.js";
import { catalogoDeIndicadores } from "../relatorios/catalogoIndicadores.js";
import { dadosDoMes, posicaoDosIndicadores } from "../relatorios/indicadoresService.js";
import type { TipoDeIndicador } from "../relatorios/tiposDeIndicador.js";

/**
 * O Painel de Bordo do Realizado por Obra (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: os
 * indicadores do cadastro (uma aba por tipo, em cards) calculados com a DRE da venda escolhida na lista Venda — a mesma da tela
 * Resultados —, mês a mês, e o acumulado do período da obra contra o Vendido (a versão escolhida; o vendido não tem meses).
 *
 * - Os itens da DRE ([DRE|u|código]): no Consolidado (u = 0), a aba Consolidado; na Matriz, na Filial e em Serviços (u = 1 a 3), a
 *   soma das abas das linhas dessa unidade; nas outras unidades, zero. Um item que a DRE da obra não tem vale zero (como na DRE do
 *   mês), e a divisão por zero deixa o indicador sem valor.
 * - Os itens de uma linha de negócio ([DREL|linha|código], 18/12/2026): a aba da linha na obra (sem ela, zero).
 * - Os itens que a DRE da obra não calcula (18/12/2026, pedido do Adão: "verificar os indicadores"): os de depois da Margem de
 *   Contribuição (as despesas, o EBITDA, o resultado financeiro e o líquido) e as contas agrupadas ficam sem valor, em vez de zero
 *   — `calculados`, os códigos da tabela da obra. A receita líquida de cada natureza está na tabela (18/12/2026, receitasPorLinha).
 * - Os demais itens (as Listas, os centros de custo, o valor registrado, o Quadro de Lotação, as metas) não têm valor na obra: o
 *   indicador que os usa fica sem valor.
 * - O Vendido: o indicador calculado com o total vendido de cada item (a fórmula sobre os totais, como o acumulado da soma).
 * - As taxas por período (18/12/2026, pedido do Adão: "MO Direta de produção deveria ser o mesmo do realizado — a participação da
 *   obra nos custos e no volume é a mesma"): o indicador acumulado pela média (o modo Média Ponderada) que cresce na proporção dos
 *   itens da DRE (o custo por dia, como a Mão de Obra Direta ÷ 20) — `taxaDaObra`.
 */

type Celula = { valor: number | null };
type LinhaDaObra = { codigo: string; meses: Celula[]; total: Celula; orcado?: { total: Celula } };
type AbaDaObra = {
  chave: string;
  codigo?: string | null;
  unidade: number | null;
  dados: { ano: number; ate: number; meses: Array<{ mes: number; rotulo: string; apurado: boolean }>; comparado?: { nome: string }; linhas: LinhaDaObra[] };
};
export type ResultadosDaObra = { obra: unknown; versao: number; avisos: string[]; abas: AbaDaObra[] };

type Valores = { meses: Array<Map<string, number>>; vendido: Map<string, number> };

const finito = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? null : x);

/** Os mesmos dados com os itens da DRE (e os das linhas e dos centros) dobrados: o teste da proporção de `taxaDaObra`. */
function comADreDobrada(d: DadosDoMes): DadosDoMes {
  return {
    ...d,
    dre: (u, c) => 2 * d.dre(u, c),
    dreDaLinha: d.dreDaLinha ? (l, c) => 2 * d.dreDaLinha!(l, c) : undefined,
    dreDoCentro: d.dreDoCentro ? (g, c) => 2 * d.dreDoCentro!(g, c) : undefined,
    anteriores: undefined,
  };
}

/**
 * Uma taxa por período na obra (18/12/2026): o indicador acumulado pela média (as partes com peso, sem a fórmula sobre a soma dos
 * itens) cujo valor dobra quando os itens da DRE dobram — o custo por dia (a Mão de Obra Direta ÷ 20), não um custo por m³. O custo
 * da obra é a parte dela no da unidade (a participação no rateio é a do volume), mas os 20 dias são os do mês inteiro: o valor da obra
 * sairia na proporção da participação. Por isso, em cada mês em que a obra tem o item, a taxa é a da empresa (Resultados
 * Empresariais), e a participação do mês é a da obra no item (o valor da obra ÷ o da empresa).
 *
 * - O Acumulado: a média da taxa da empresa nos meses da obra, pesada pela participação dela (o mesmo que o custo da obra ÷ os dias
 *   dela, a soma das participações × 20).
 * - O Vendido: o indicador com o total vendido ÷ a soma das participações (o custo vendido pelos mesmos dias da obra).
 * - Os meses sem o item na obra ficam sem valor.
 *
 * Nulo quando o indicador não é uma taxa por período (ou quando não há mês da empresa para o teste).
 */
export function taxaDaObra(
  i: { calculo: (d: DadosDoMes) => Parte },
  partes: Array<Parte | null>,
  daEmpresa: Array<DadosDoMes | null>,
  vendido: number | null,
) {
  const empresa = daEmpresa.map((d) => (d ? i.calculo(d) : null));
  // O teste: o último mês com o valor da empresa.
  const k = empresa.map((p, j) => (p && finito(p.valor) !== null && p.valor !== 0 ? j : -1)).reduce((a, b) => Math.max(a, b), -1);
  if (k < 0) return null;
  const v1 = empresa[k]!.valor!;
  const v2 = i.calculo(comADreDobrada(daEmpresa[k]!)).valor;
  if (v2 === null || !Number.isFinite(v2) || Math.abs(v2 - 2 * v1) > 1e-6 * Math.abs(v1)) return null;
  const participacoes = partes.map((p, j) => {
    const obra = finito(p?.valor);
    const daUnidade = finito(empresa[j]?.valor);
    return obra === null || !daUnidade || obra === 0 ? null : obra / daUnidade;
  });
  const soma = participacoes.reduce<number>((s, x) => s + (x ?? 0), 0);
  return {
    meses: participacoes.map((x, j) => (x === null ? null : finito(empresa[j]?.valor))),
    total: soma === 0 ? null : finito(partes.reduce((s, p, j) => s + (participacoes[j] === null ? 0 : p!.valor!), 0) / soma),
    totalOrcado: vendido === null || soma === 0 ? null : finito(vendido / soma),
  };
}

export async function painelDaObra(r: ResultadosDaObra, tipos: TipoDeIndicador[], calculados: Set<string>) {
  const consolidado = r.abas.find((a) => a.chave === "consolidado");
  if (!r.obra || !consolidado) return { obra: r.obra, semVenda: !r.obra, ano: null, ate: 0, rotuloComparado: "Vendido", cenarioOrcado: null, meses: [], indicadores: [], avisos: r.avisos };
  const meses = consolidado.dados.meses;
  // O valor de cada item em cada mês (e o vendido), por visão: 0 o Consolidado; 1 a 3, as abas das linhas da unidade; e por linha.
  const porVisao = new Map<number, Valores>();
  const porLinha = new Map<string, Valores>();
  const somar = <K>(onde: Map<K, Valores>, chave: K, aba: AbaDaObra) => {
    const v = onde.get(chave) ?? { meses: meses.map(() => new Map<string, number>()), vendido: new Map<string, number>() };
    for (const l of aba.dados.linhas) {
      l.meses.forEach((c, i) => {
        if (c.valor !== null) v.meses[i].set(l.codigo, (v.meses[i].get(l.codigo) ?? 0) + c.valor);
      });
      const vendido = l.orcado?.total.valor;
      if (vendido !== null && vendido !== undefined) v.vendido.set(l.codigo, (v.vendido.get(l.codigo) ?? 0) + vendido);
    }
    onde.set(chave, v);
  };
  somar(porVisao, 0, consolidado);
  for (const a of r.abas) {
    if (a.chave === "consolidado") continue;
    if (a.unidade && a.unidade >= 1 && a.unidade <= 3) somar(porVisao, a.unidade, a);
    if (a.codigo) somar(porLinha, a.codigo, a);
  }

  // Um item da DRE da obra: o código fora da tabela dela fica sem valor; o da tabela, sem valor na visão, zero.
  const ler = (v: Valores | undefined, c: string, de: (v: Valores) => Map<string, number>) => (!calculados.has(c) ? NaN : v ? (de(v).get(c) ?? 0) : 0);
  const semValor = { volume: () => NaN, lista: () => NaN, importado: () => null, meta: () => null, quadro: () => null, movimentosQL: () => null };
  const dados: Array<DadosDoMes | null> = meses.map((m, i) =>
    m.apurado
      ? {
          ...semValor,
          dre: (u: number, c: string) => ler(porVisao.get(u), c, (v) => v.meses[i]),
          dreDaLinha: (l: string, c: string) => ler(porLinha.get(l), c, (v) => v.meses[i]),
        }
      : null,
  );
  dados.forEach((d, k) => {
    if (d) d.anteriores = dados.slice(0, k).filter((x): x is DadosDoMes => x !== null);
  });
  const comVendido = !!consolidado.dados.comparado;
  const doVendido: DadosDoMes = {
    ...semValor,
    dre: (u: number, c: string) => ler(porVisao.get(u), c, (v) => v.vendido),
    dreDaLinha: (l: string, c: string) => ler(porLinha.get(l), c, (v) => v.vendido),
  };

  const [catalogo, posicao] = await Promise.all([catalogoDeIndicadores(), posicaoDosIndicadores()]);
  const doTipo = catalogo.filter((i) => tipos.includes(i.tipo as TipoDeIndicador));
  const partesDe = new Map(doTipo.map((i) => [i, dados.map((d) => (d ? i.calculo(d) : null))]));
  // As taxas por período candidatas: acumuladas pela média (as partes com peso), sem a fórmula do acumulado, com valor na obra.
  const candidata = (i: (typeof doTipo)[number]) => {
    const partes = partesDe.get(i)!;
    return !i.porFormula && i.acumulado !== "ATUAL" && partes.some((p) => p?.peso !== undefined && finito(p.valor) !== null);
  };
  // Os dados da empresa nos meses da obra (Resultados Empresariais), só com uma candidata.
  const daEmpresa: Array<DadosDoMes | null> = doTipo.some(candidata) ? await dadosDaEmpresa(meses) : meses.map(() => null);

  const ultimo = meses.length;
  return {
    obra: r.obra,
    semVenda: false,
    ano: consolidado.dados.ano,
    ate: ultimo,
    // O Acumulado do card: o período da obra (do primeiro ao último mês da tela Resultados).
    rotuloDoAcumulado: meses.length ? (meses.length === 1 ? meses[0].rotulo : `${meses[0].rotulo}–${meses[meses.length - 1].rotulo}`) : "",
    rotuloComparado: "Vendido",
    cenarioOrcado: comVendido ? (consolidado.dados.comparado?.nome ?? "Vendido") : null,
    meses,
    avisos: r.avisos,
    indicadores: doTipo.map((i) => {
      const partes = partesDe.get(i)!;
      const vendido = comVendido ? finito(i.calculo(doVendido).valor) : null;
      const taxa = candidata(i) ? taxaDaObra(i, partes, daEmpresa, vendido) : null;
      return {
        id: i.id ?? null,
        grupo: i.grupo,
        tipo: i.tipo ?? null,
        ...posicao(i),
        numero: i.numero,
        nome: i.nome,
        sentido: i.sentido,
        unidade: i.unidade,
        metodologia: i.metodologia,
        acumulado: i.acumulado,
        meses: taxa ? taxa.meses : partes.map((p) => finito(p?.valor)),
        apurados: meses.map(() => false),
        total: taxa ? taxa.total : finito(acumular(i, partes)),
        percentual: i.percentual ? { casas: i.percentual.casas, meses: partes.map((p) => finito(p?.pct?.valor)), total: finito(i.percentual.acumular(partes)) } : null,
        // O Vendido não tem meses: só o acumulado.
        orcado: meses.map(() => null),
        totalOrcado: taxa ? taxa.totalOrcado : vendido,
      };
    }),
  };
}

/** Os dados de cada mês da obra na empresa (os de Resultados Empresariais), pela competência do mês (`mes` = ano × 100 + mês). */
async function dadosDaEmpresa(meses: Array<{ mes: number; apurado: boolean }>): Promise<Array<DadosDoMes | null>> {
  const competencias = await getPrismaClient().competencia.findMany({
    where: { OR: meses.filter((m) => m.apurado).map((m) => ({ ano: Math.floor(m.mes / 100), mes: m.mes % 100 })) },
    select: { id: true, ano: true, mes: true },
  });
  const idDo = new Map(competencias.map((c) => [c.ano * 100 + c.mes, c.id]));
  return Promise.all(meses.map((m) => (m.apurado && idDo.has(m.mes) ? dadosDoMes(idDo.get(m.mes)!, true) : null)));
}
