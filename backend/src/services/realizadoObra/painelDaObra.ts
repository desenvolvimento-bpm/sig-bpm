import { acumular, type DadosDoMes } from "../relatorios/indicadores.js";
import { catalogoDeIndicadores } from "../relatorios/catalogoIndicadores.js";
import { posicaoDosIndicadores } from "../relatorios/indicadoresService.js";
import type { TipoDeIndicador } from "../relatorios/tiposDeIndicador.js";

/**
 * O Painel de Bordo do Realizado por Obra (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: os
 * indicadores do cadastro (uma aba por tipo, em cards) calculados com a DRE da venda escolhida na lista Venda — a mesma da tela
 * Resultados —, mês a mês, e o acumulado do período da obra contra o Vendido (a versão escolhida; o vendido não tem meses).
 *
 * - Os itens da DRE ([DRE|u|código]): no Consolidado (u = 0), a aba Consolidado; na Matriz, na Filial e em Serviços (u = 1 a 3), a
 *   soma das abas das linhas dessa unidade; nas outras unidades, zero. Um item que a DRE da obra não tem vale zero (como na DRE do
 *   mês), e a divisão por zero deixa o indicador sem valor.
 * - Os demais itens (as Listas, o valor registrado, o Quadro de Lotação, as metas) não têm valor na obra: o indicador que os usa
 *   fica sem valor.
 * - O Vendido: o indicador calculado com o total vendido de cada item (a fórmula sobre os totais, como o acumulado da soma).
 */

type Celula = { valor: number | null };
type LinhaDaObra = { codigo: string; meses: Celula[]; total: Celula; orcado?: { total: Celula } };
type AbaDaObra = {
  chave: string;
  unidade: number | null;
  dados: { ano: number; ate: number; meses: Array<{ mes: number; rotulo: string; apurado: boolean }>; comparado?: { nome: string }; linhas: LinhaDaObra[] };
};
export type ResultadosDaObra = { obra: unknown; versao: number; avisos: string[]; abas: AbaDaObra[] };

export async function painelDaObra(r: ResultadosDaObra, tipos: TipoDeIndicador[]) {
  const consolidado = r.abas.find((a) => a.chave === "consolidado");
  if (!r.obra || !consolidado) return { obra: r.obra, semVenda: !r.obra, ano: null, ate: 0, rotuloComparado: "Vendido", cenarioOrcado: null, meses: [], indicadores: [], avisos: r.avisos };
  const meses = consolidado.dados.meses;
  // O valor de cada item em cada mês (e o vendido), por visão: 0 o Consolidado; 1 a 3, as abas das linhas da unidade.
  const porVisao = new Map<number, { meses: Array<Map<string, number>>; vendido: Map<string, number> }>();
  const somar = (visao: number, aba: AbaDaObra) => {
    const v = porVisao.get(visao) ?? { meses: meses.map(() => new Map<string, number>()), vendido: new Map<string, number>() };
    for (const l of aba.dados.linhas) {
      l.meses.forEach((c, i) => {
        if (c.valor !== null) v.meses[i].set(l.codigo, (v.meses[i].get(l.codigo) ?? 0) + c.valor);
      });
      const vendido = l.orcado?.total.valor;
      if (vendido !== null && vendido !== undefined) v.vendido.set(l.codigo, (v.vendido.get(l.codigo) ?? 0) + vendido);
    }
    porVisao.set(visao, v);
  };
  somar(0, consolidado);
  for (const a of r.abas) if (a.chave !== "consolidado" && a.unidade && a.unidade >= 1 && a.unidade <= 3) somar(a.unidade, a);

  const semValor = { volume: () => NaN, lista: () => NaN, importado: () => null, meta: () => null, quadro: () => null, movimentosQL: () => null };
  const dados: Array<DadosDoMes | null> = meses.map((m, i) =>
    m.apurado ? { ...semValor, dre: (u: number, c: string) => (porVisao.get(u) ? (porVisao.get(u)!.meses[i].get(c) ?? 0) : 0) } : null,
  );
  dados.forEach((d, k) => {
    if (d) d.anteriores = dados.slice(0, k).filter((x): x is DadosDoMes => x !== null);
  });
  const comVendido = !!consolidado.dados.comparado;
  const doVendido: DadosDoMes = { ...semValor, dre: (u: number, c: string) => (porVisao.get(u) ? (porVisao.get(u)!.vendido.get(c) ?? 0) : 0) };

  const [catalogo, posicao] = await Promise.all([catalogoDeIndicadores(), posicaoDosIndicadores()]);
  const ultimo = meses.length;
  const finito = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? null : x);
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
    indicadores: catalogo
      .filter((i) => tipos.includes(i.tipo as TipoDeIndicador))
      .map((i) => {
        const partes = dados.map((d) => (d ? i.calculo(d) : null));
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
          meses: partes.map((p) => finito(p?.valor)),
          apurados: meses.map(() => false),
          total: finito(acumular(i, partes)),
          percentual: i.percentual ? { casas: i.percentual.casas, meses: partes.map((p) => finito(p?.pct?.valor)), total: finito(i.percentual.acumular(partes)) } : null,
          // O Vendido não tem meses: só o acumulado.
          orcado: meses.map(() => null),
          totalOrcado: comVendido ? finito(i.calculo(doVendido).valor) : null,
        };
      }),
  };
}
