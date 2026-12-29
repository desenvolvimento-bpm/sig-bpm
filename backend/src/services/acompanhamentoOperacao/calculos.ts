import { Prisma } from "../../generated/prisma/client.js";
import type { LinhaPlanilha, ValorCelula } from "../../lib/xlsx.js";
import { volumeAdotado } from "../importacoes/listas/definicoesListas.js";
import type { LinhaPlannix } from "../importacoes/plannix/fontesPlannix.js";
import { BLOCOS_COMERCIAIS, comparacaoDoCard, INDICADORES_DO_PLANNIX, ultimoDiaDo, type BlocoComercial, type ChaveDaComparacao, type IndicadorDoPlannix } from "./definicoes.js";

const Decimal = Prisma.Decimal;

// ------------------------------------------------------------------------------------------------------------------ Plannix

function decimal(v: string | undefined): Prisma.Decimal {
  if (!v) return new Decimal(0);
  try {
    const d = new Decimal(v);
    return d.isFinite() ? d : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

/**
 * O total de cada dia de um indicador, com as linhas que a Lista Operacional do mesmo nome leria do Plannix (as de `separar`, com as
 * regras da importação): o volume de cada peça no dia dela (a data do Plannix, só o dia), só as das unidades do indicador (a unidade da
 * linha do produto no cadastro Produtos: 1, a Matriz; 2, a Filial; 21/12/2026, pedido do Adão). Na Liberação de Projetos, só as obras de
 * venda global (sigla com G; pedido do Adão: "apenas Global"); na Expedição, o volume adotado (como a aba Expedição (Lista)).
 */
export function totaisPorDia(indicador: IndicadorDoPlannix, linhas: LinhaPlannix[], anoMes: string): Map<number, Prisma.Decimal> {
  const { tipo, unidades } = INDICADORES_DO_PLANNIX[indicador];
  const porDia = new Map<number, Prisma.Decimal>();
  for (const l of linhas) {
    const data = l.data ?? "";
    if (data.slice(0, 7) !== anoMes) continue;
    if (unidades && !(unidades as readonly number[]).includes(Number(l.unidadeDaLinha))) continue;
    if (tipo === "PROJETO" && !(l.siglaObra ?? "").trim().toUpperCase().startsWith("G")) continue;
    const dia = Number(data.slice(8, 10));
    if (!dia) continue;
    const volume = tipo === "EXPEDICAO" ? volumeAdotado(decimal(l.volume), l.nomePeca || null, decimal(l.peso)) : decimal(l.volume);
    porDia.set(dia, (porDia.get(dia) ?? new Decimal(0)).plus(volume));
  }
  return porDia;
}

/**
 * Os dias do mês na tela: o valor de cada um ou nulo (sem valor ainda). Nos indicadores do Plannix, o mês consultado tem valor (zero
 * sem peças) em todos os dias até o da consulta; o dia da consulta, só com peças (ele ainda não terminou); os seguintes, nulos. Sem
 * consulta, ou nas pistas (digitadas), só os dias gravados.
 */
export function diasDoMes(
  ano: number,
  mes: number,
  gravados: Map<number, number>,
  consultadoAte: { ano: number; mes: number; dia: number } | null,
): Array<number | null> {
  const n = ultimoDiaDo(ano, mes);
  const fim = !consultadoAte
    ? 0
    : consultadoAte.ano * 100 + consultadoAte.mes > ano * 100 + mes
      ? n + 1
      : consultadoAte.ano * 100 + consultadoAte.mes < ano * 100 + mes
        ? 0
        : consultadoAte.dia;
  return Array.from({ length: n }, (_, i) => {
    const dia = i + 1;
    const v = gravados.get(dia);
    if (v !== undefined) return v;
    return dia < fim ? 0 : null;
  });
}

// ------------------------------------------------------------------------------------------------------------------ Comercial

/** Uma linha de um bloco da aba Painel: o nome (Estrutura (Global), TOTAL (GERAL)…), se é um total, e os doze meses. */
export type LinhaComercial = { nome: string; total: boolean; meses: Array<number | null> };
export type BlocoLido = { chave: BlocoComercial; titulo: string; unidade: string; linhas: LinhaComercial[] };

export const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

/** O bloco pelo título na coluna B da aba Painel (VENDA (R$), RECEITA LÍQUIDA (R$)…); os outros (o PREÇO MÉDIO) ficam fora. */
function blocoDoTitulo(titulo: string): { chave: BlocoComercial; unidade: string } | null {
  const t = normalizar(titulo);
  if (t.startsWith("VENDA")) return { chave: "VENDA", unidade: "R$" };
  if (t.startsWith("RECEITA LIQUIDA")) return { chave: "RECEITA", unidade: "R$" };
  if (t.startsWith("MARGEM DE CONTRIB")) return { chave: "MARGEM", unidade: "%" };
  if (t.startsWith("DEMANDA") && t.includes("PISTA")) return { chave: "DEMANDA_PISTAS", unidade: "pistas" };
  if (t.startsWith("DEMANDA")) return { chave: "DEMANDA", unidade: "m³" };
  return null;
}

const texto = (v: ValorCelula | undefined) => (typeof v === "string" ? v.trim() : "");
const numero = (v: ValorCelula | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** Um mês no cabeçalho de um bloco: a data do Excel (o número de série; 2026-01-01 é 46023). */
const ehDataDoExcel = (v: ValorCelula | undefined) => typeof v === "number" && v > 30000 && v < 80000;

/**
 * Os blocos da aba Painel da planilha do Comercial: o Período (o ano, na célula abaixo de "Período") e, de cada bloco (a linha com o
 * título na coluna B e os meses de C a N), as linhas seguintes até a primeira vazia, cada uma com os doze meses (C a N).
 */
export function blocosDoPainel(linhas: LinhaPlanilha[]): { ano: number | null; blocos: BlocoLido[] } {
  let ano: number | null = null;
  const porNumero = new Map(linhas.map((l) => [l.numero, l.celulas]));
  for (const l of linhas.slice(0, 10)) {
    const i = l.celulas.findIndex((c) => normalizar(texto(c)) === "PERIODO");
    if (i >= 0) {
      const v = numero(porNumero.get(l.numero + 1)?.[i]);
      if (v && v > 2000 && v < 2100) ano = v;
    }
  }
  const blocos: BlocoLido[] = [];
  const ordenadas = [...linhas].sort((a, b) => a.numero - b.numero);
  for (let k = 0; k < ordenadas.length; k++) {
    const c = ordenadas[k].celulas;
    const titulo = texto(c[1]);
    if (!titulo || !ehDataDoExcel(c[2])) continue;
    const b = blocoDoTitulo(titulo);
    if (!b || blocos.some((x) => x.chave === b.chave)) continue;
    const bloco: BlocoLido = { ...b, titulo, linhas: [] };
    for (let j = k + 1; j < ordenadas.length && ordenadas[j].numero === ordenadas[j - 1].numero + 1; j++) {
      const r = ordenadas[j].celulas;
      const nome = texto(r[1]);
      if (!nome) break;
      bloco.linhas.push({ nome, total: normalizar(nome).startsWith("TOTAL"), meses: Array.from({ length: 12 }, (_, m) => numero(r[2 + m])) });
    }
    blocos.push(bloco);
  }
  blocos.sort((a, b) => BLOCOS_COMERCIAIS.indexOf(a.chave) - BLOCOS_COMERCIAIS.indexOf(b.chave));
  return { ano, blocos };
}

/** Um card do Comercial: a linha, o valor do mês, o acumulado do ano até ele, os doze meses (o gráfico) e o indicador da Comparação. */
export type CardComercial = {
  nome: string;
  total: boolean;
  mes: number | null;
  acumulado: number | null;
  meses: Array<number | null>;
  comparacao: ChaveDaComparacao | null;
};

/**
 * Os cards de um bloco no mês: o valor do mês e o acumulado do ano até ele (a soma dos meses). Na Margem de Contribuição (em %), o
 * acumulado é a média dos meses ponderada pela Receita Líquida da mesma linha, como a coluna TOTAL da aba Painel.
 */
export function cardsDoBloco(bloco: BlocoLido, mes: number, receita: BlocoLido | undefined): CardComercial[] {
  return bloco.linhas.map((l) => {
    const ate = l.meses.slice(0, mes);
    let acumulado: number | null;
    if (bloco.chave === "MARGEM") {
      const rl = receita?.linhas.find((r) => normalizar(r.nome) === normalizar(l.nome))?.meses.slice(0, mes);
      const pesos = rl ? rl.reduce<number>((s, v) => s + (v ?? 0), 0) : 0;
      acumulado = rl && pesos !== 0 ? ate.reduce<number>((s, v, i) => s + (v ?? 0) * (rl[i] ?? 0), 0) / pesos : null;
    } else acumulado = ate.some((v) => v !== null) ? ate.reduce<number>((s, v) => s + (v ?? 0), 0) : null;
    return { nome: l.nome, total: l.total, mes: l.meses[mes - 1] ?? null, acumulado, meses: l.meses, comparacao: comparacaoDoCard(bloco.chave, l.nome) };
  });
}

// ------------------------------------------------------------------------------------------------------------------ Metas diárias

/**
 * As metas de cada dia do mês de um indicador diário (28/12/2026, pedido do Adão: "os valores diários de metas pelos cenários devem
 * aparecer apenas nos dias da Jornada"): a meta do mês ÷ os dias da Jornada do cenário, em cada dia dela (nos outros dias, sem meta). Nos
 * totais (`partes`: a Matriz e a Filial), cada dia leva a meta do dia de cada parte que trabalha nele (a meta dela ÷ os dias da Jornada dela),
 * na proporção da meta do total: os dias somam a meta do total do mês. Sem as metas das partes, a meta do total ÷ os dias de alguma delas.
 */
export function metasDosDias(
  ultimo: number,
  meta: number | null,
  dias: readonly number[],
  partes?: ReadonlyArray<{ meta: number | null; dias: readonly number[] }>,
): Array<number | null> {
  const vazio = Array<number | null>(ultimo).fill(null);
  if (meta === null) return vazio;
  if (!partes?.length) {
    const naJornada = dias.filter((d) => d >= 1 && d <= ultimo);
    return naJornada.length ? vazio.map((_, i) => (naJornada.includes(i + 1) ? meta / naJornada.length : null)) : vazio;
  }
  const uniao = [...new Set(partes.flatMap((p) => p.dias.filter((d) => d >= 1 && d <= ultimo)))].sort((a, b) => a - b);
  if (!uniao.length) return vazio;
  const pesos = vazio.map((_, i) => partes.reduce((s, p) => s + (p.meta !== null && p.dias.length && p.dias.includes(i + 1) ? p.meta / p.dias.length : 0), 0));
  const soma = pesos.reduce((s, v) => s + v, 0);
  if (Math.abs(soma) < 1e-9) return vazio.map((_, i) => (uniao.includes(i + 1) ? meta / uniao.length : null));
  return vazio.map((_, i) => (uniao.includes(i + 1) ? (meta * pesos[i]) / soma : null));
}
