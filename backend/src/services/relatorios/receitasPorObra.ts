import { getPrismaClient } from "../../config/prisma.js";
import { receitasDasObras } from "../dre/obrasService.js";
import { receitasPorLinha, type PreviaDaVenda } from "../realizadoObra/realizadoObraService.js";
import { numeroDaObra } from "../resultadosLinha/alocacaoNasLinhas.js";
import { estruturaDaDRE } from "../resultadosLinha/resultadosLinhaService.js";
import { RelatorioError } from "./resultadosService.js";

/**
 * A aba Receitas por Obra da tela Resultados de Resultados Empresariais e do Fechamento Mensal (28/12/2026, pedido do Adão: "incluir aba
 * 'Receitas por Obra', com uma tabela (com filtros) que lista todas as obras com movimento no mês, e as receitas líquida (Pré-Fabricados,
 * Frete, Serviços...) de cada uma"; de início, nos Painéis de Bordo, e no mesmo dia nos Resultados, sem a tabela da conferência): as obras com
 * lançamento nos centros de obra (1.98 e 1.99) no mês e a receita líquida de cada natureza da Estrutura da DRE (as linhas ROL), pela regra do
 * Realizado por Obra (receitasPorLinha): os lançamentos da obra na receita bruta e nos impostos (os de Serviços, do balde OBRAS) e a Receita
 * Prévia de frete e complementar dela.
 */

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const arredonda = (v: number) => Math.round(v * 100) / 100 || 0;

/** O nome curto de uma receita líquida na coluna: sem "Receita Líquida do/da/de" ("Pré-Fabricado", "Frete", "Montagem"…). */
export const nomeDaColuna = (descricao: string) => descricao.replace(/^Receita\s+L[ií]quida\s+(d[aoe]s?\s+)?/i, "").trim() || descricao;

/** A receita líquida de cada natureza (as linhas ROL) de uma obra: a soma das linhas da regra do Realizado por Obra. */
export function liquidasDaObra(lancadas: Map<string, number>, previas: PreviaDaVenda[]): Map<string, number> {
  const r = new Map<string, number>();
  for (const itens of receitasPorLinha(lancadas, previas, previas).values()) {
    for (const [codigo, v] of itens) if (codigo.startsWith("ROL.")) r.set(codigo, (r.get(codigo) ?? 0) + v);
  }
  return r;
}

export type ObraDaReceita = { numero: string; obra: string | null; nome: string | null; centros: string[]; valores: Record<string, number>; total: number };
export type ReceitasPorObra = {
  ano: number;
  mes: number;
  rotuloMes: string;
  /** As receitas líquidas da Estrutura da DRE, na ordem dela: o código e o nome curto. */
  colunas: Array<{ codigo: string; nome: string }>;
  obras: ObraDaReceita[];
  totais: Record<string, number>;
  total: number;
};

/** As obras com movimento na competência e a receita líquida de cada natureza de cada uma (a maior receita primeiro). */
export async function receitasPorObra(ano: number, mes: number): Promise<ReceitasPorObra> {
  const db = getPrismaClient();
  const rotuloMes = `${MESES[mes - 1]}/${ano}`;
  const competencia = await db.competencia.findFirst({ where: { ano, mes }, select: { id: true } });
  if (!competencia) throw new RelatorioError(404, `A competência ${rotuloMes} não existe.`);
  const [porObra, previasDoMes, estrutura, cadastro] = await Promise.all([
    receitasDasObras([competencia.id]),
    db.receitaPreviaItem.findMany({
      where: { receitaPrevia: { competenciaId: competencia.id }, obraCodigo: { not: null } },
      select: { obraCodigo: true, receitaBruta: true, receitaLiquida: true, receitaPrevia: { select: { natureza: true, unidadeNegocio: { select: { codigo: true } } } } },
    }),
    estruturaDaDRE(),
    db.obra.findMany({ select: { codigo: true, nome: true, generica: true }, orderBy: { codigo: "asc" } }),
  ]);
  // A Receita Prévia de cada obra (pelo número), sem a linha: a regra soma as linhas.
  const previas = new Map<string, PreviaDaVenda[]>();
  for (const i of previasDoMes) {
    const n = numeroDaObra(i.obraCodigo);
    if (!n || i.receitaBruta.isZero()) continue;
    const lista = previas.get(n) ?? [];
    lista.push({ natureza: i.receitaPrevia.natureza, linhaId: null, bruta: Number(i.receitaBruta), liquida: Number(i.receitaLiquida), unidade: i.receitaPrevia.unidadeNegocio.codigo });
    previas.set(n, lista);
  }
  // A obra do cadastro de cada número: a vendida antes da genérica.
  const obras = new Map<string, { codigo: string; nome: string }>();
  for (const o of [...cadastro].sort((a, b) => Number(a.generica) - Number(b.generica))) {
    const n = numeroDaObra(o.codigo);
    if (n && !obras.has(n)) obras.set(n, o);
  }
  const colunas = estrutura.filter((l) => l.tipo === "ITEM" && l.codigo.startsWith("ROL.")).map((l) => ({ codigo: l.codigo, nome: nomeDaColuna(l.descricao) }));
  const linhas: ObraDaReceita[] = [];
  for (const [numero, porCompetencia] of porObra) {
    const doMes = porCompetencia.get(competencia.id);
    if (!doMes?.centros.size) continue;
    const liquidas = liquidasDaObra(doMes.receitas, previas.get(numero) ?? []);
    const valores = Object.fromEntries(colunas.map((c) => [c.codigo, arredonda(liquidas.get(c.codigo) ?? 0)]));
    const obra = obras.get(numero) ?? null;
    linhas.push({
      numero,
      obra: obra?.codigo ?? null,
      nome: obra?.nome ?? null,
      centros: [...doMes.centros.keys()].sort(),
      valores,
      total: arredonda(Object.values(valores).reduce((s, v) => s + v, 0)),
    });
  }
  linhas.sort((a, b) => b.total - a.total || a.numero.localeCompare(b.numero));
  const totais = Object.fromEntries(colunas.map((c) => [c.codigo, arredonda(linhas.reduce((s, l) => s + (l.valores[c.codigo] ?? 0), 0))]));
  const total = arredonda(Object.values(totais).reduce((s, v) => s + v, 0));
  return { ano, mes, rotuloMes, colunas, obras: linhas, totais, total };
}
