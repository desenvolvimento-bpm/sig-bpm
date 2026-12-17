import type { LinhaRm } from "../../importacoes/rm/fontesRm.js";

/**
 * Os impostos creditados nas notas de entrada do mês (16/12/2026, pedido do Adão: a aba Estornos de Impostos das Listas busca no
 * TOTVS RM o que a Contabilidade montava à mão no arquivo "estornos do mes"). As linhas são as da sentença BPM.CONTR.002, de todos os
 * tipos de movimento: uma por item da nota e centro de custo (o rateio do item). Regras, conferidas em 11/2026 com o arquivo da
 * Contabilidade (os totais iguais ao centavo: Matriz COFINS 116.048,71 e PIS 25.194,89; Filial ICMS 114.053,21 — o arquivo menos o
 * DCIP 1/48 do imobilizado, que não está nas notas —, COFINS 124.077,39 e PIS 26.937,93):
 * - só o imposto de CST que dá crédito: no PIS e no COFINS, de 50 a 56 e de 60 a 66; no ICMS, todos menos 90, 40 e 51;
 * - o imposto é do item e se repete nas linhas do rateio: quando as linhas de um item têm centros de custo diferentes, cada uma fica
 *   com a parte do imposto na proporção do VLR_TOTAL dela;
 * - a conta é a contábil do item (CONTA_CONTABIL) ou, sem ela, a debitada (CONTA_DEBITO) ou a de estoque (CONTA_ESTOQUE), como na
 *   importação das Notas Fiscais;
 * - a unidade é a FILIAL da nota (1 Matriz, 2 Filial).
 */

export type ImpostoDaNota = "ICMS" | "PIS" | "COFINS";
export const IMPOSTOS: readonly ImpostoDaNota[] = ["ICMS", "PIS", "COFINS"];

/** O crédito de uma conta numa unidade, em R$ (com duas casas). */
export type CreditoDaContaRm = { unidade: number; conta: string; icms: number; pis: number; cofins: number; itens: number };

export type CreditosDasNotas = {
  contas: CreditoDaContaRm[];
  /** As linhas que a sentença devolveu. */
  lidas: number;
  /** As linhas com imposto creditado (as que entram). */
  linhas: LinhaRm[];
  /** O que ficou fora, com o motivo. */
  fora: Array<{ motivo: string; linhas: number }>;
};

const UNIDADES = new Set([1, 2]);
const CST_DO_PIS_E_COFINS = new Set(["50", "51", "52", "53", "54", "55", "56", "60", "61", "62", "63", "64", "65", "66"]);
const CST_DO_ICMS_SEM_CREDITO = new Set(["090", "040", "051", "90", "40", "51"]);

/** O número do RM ("11.48"); vazio ou inválido, zero. */
const numero = (v: string | undefined) => {
  const n = Number((v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const centavos = (x: number) => Math.round(x * 100) / 100;

/** O PIS e o COFINS creditáveis pelo CST ("50", "50 - Operação com Direito a Crédito…"). */
export const creditaPisCofins = (cst: string | undefined) => CST_DO_PIS_E_COFINS.has((cst ?? "").trim().slice(0, 2));
/** O ICMS creditável pelo CST (todos menos o 90 — outras —, o 40 — isenta — e o 51 — diferimento). */
export const creditaIcms = (cst: string | undefined) => !CST_DO_ICMS_SEM_CREDITO.has((cst ?? "").trim());

/** O imposto creditado da linha, antes do rateio. */
function impostosDaLinha(l: LinhaRm): Record<ImpostoDaNota, number> {
  return {
    ICMS: creditaIcms(l.CST_ICMS) ? numero(l.ICMS_VLR) : 0,
    PIS: creditaPisCofins(l.CST_PIS) ? numero(l.PIS_VLR) : 0,
    COFINS: creditaPisCofins(l.CST_COFINS) ? numero(l.COFINS_VLR) : 0,
  };
}

/** O item da nota: as linhas do mesmo movimento, produto, quantidade, preço e impostos são o mesmo item, uma por centro de custo. */
const chaveDoItem = (l: LinhaRm) => [l.IDENTIFICADOR, l.CD_PRODUTO, l.QTD, l.VLR_UNITARIO, l.ICMS_VLR, l.PIS_VLR, l.COFINS_VLR].join("|");

/** A parte de cada linha no imposto do item: a do VLR_TOTAL quando as linhas são de centros diferentes; senão, a linha inteira. */
function pesosDasLinhas(linhas: LinhaRm[]): number[] {
  const grupos = new Map<string, number[]>();
  linhas.forEach((l, i) => {
    const k = chaveDoItem(l);
    const g = grupos.get(k);
    if (g) g.push(i);
    else grupos.set(k, [i]);
  });
  const pesos = linhas.map(() => 1);
  for (const g of grupos.values()) {
    if (g.length < 2) continue;
    const centros = g.map((i) => linhas[i].CENTRO_CUSTO ?? "");
    if (new Set(centros).size !== centros.length) continue;
    const total = g.reduce((s, i) => s + numero(linhas[i].VLR_TOTAL), 0);
    for (const i of g) pesos[i] = total ? numero(linhas[i].VLR_TOTAL) / total : 1 / g.length;
  }
  return pesos;
}

/** A conta da linha no RM: a contábil, a debitada ou a de estoque. */
export const contaDaLinha = (l: LinhaRm) => l.CONTA_CONTABIL || l.CONTA_DEBITO || l.CONTA_ESTOQUE || "";

/** Os créditos do mês por unidade e conta, das linhas da sentença BPM.CONTR.002. */
export function creditosDasNotas(linhasDaSentenca: LinhaRm[]): CreditosDasNotas {
  const pesos = pesosDasLinhas(linhasDaSentenca);
  const somas = new Map<string, { unidade: number; conta: string; ICMS: number; PIS: number; COFINS: number; itens: number }>();
  const fora = new Map<string, number>();
  const entram: LinhaRm[] = [];
  linhasDaSentenca.forEach((l, i) => {
    const impostos = impostosDaLinha(l);
    if (IMPOSTOS.every((n) => impostos[n] === 0)) {
      fora.set("Itens sem ICMS, PIS ou COFINS creditado", (fora.get("Itens sem ICMS, PIS ou COFINS creditado") ?? 0) + 1);
      return;
    }
    const unidade = Number(l.FILIAL);
    if (!UNIDADES.has(unidade)) {
      const motivo = `Notas da filial ${l.FILIAL || "(sem filial)"} (só a Matriz e a Filial)`;
      fora.set(motivo, (fora.get(motivo) ?? 0) + 1);
      return;
    }
    const conta = contaDaLinha(l);
    const k = `${unidade}|${conta}`;
    const s = somas.get(k) ?? { unidade, conta, ICMS: 0, PIS: 0, COFINS: 0, itens: 0 };
    for (const n of IMPOSTOS) s[n] += impostos[n] * pesos[i];
    s.itens++;
    somas.set(k, s);
    entram.push(l);
  });
  const contas = [...somas.values()]
    .map((s) => ({ unidade: s.unidade, conta: s.conta, icms: centavos(s.ICMS), pis: centavos(s.PIS), cofins: centavos(s.COFINS), itens: s.itens }))
    .filter((c) => c.icms !== 0 || c.pis !== 0 || c.cofins !== 0)
    .sort((a, b) => a.unidade - b.unidade || a.conta.localeCompare(b.conta, "pt-BR", { numeric: true }));
  return { contas, lidas: linhasDaSentenca.length, linhas: entram, fora: [...fora].map(([motivo, linhas]) => ({ motivo, linhas })) };
}
