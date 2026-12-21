import { siglaNaTela } from "@/lib/siglaNaTela";

/**
 * A Metodologia de uma linha da Estrutura da DRE (21/12/2026, base teste 3600, pedido do Adão: no lugar da Expressão, no modelo dos
 * Indicadores e dos Rateios): as linhas que ela soma ou subtrai. Grava-se o texto com os códigos ("A + B - C"), que a apuração lê;
 * na tela, cada linha aparece pelo nome.
 */

/** Uma parcela da Metodologia: a linha (o código) e se ela soma (1) ou subtrai (−1). */
export type Parcela = { sinal: 1 | -1; codigo: string };

/**
 * As parcelas de uma Metodologia gravada: códigos com + e −, parênteses e SUM(a, b) (que soma). Vazia: nenhuma parcela. Nula: a
 * Metodologia tem o que as parcelas não mostram (um número ou um texto que não se lê).
 */
export function parcelasDaMetodologia(texto: string | null | undefined): Parcela[] | null {
  const e = (texto ?? "").trim();
  if (!e) return [];
  const tokens = e.match(/SUM\(|[A-Za-z0-9_.]+|[-+(),]/g) ?? [];
  if (tokens.join("") !== e.replace(/\s+/g, "")) return null;
  const parcelas: Parcela[] = [];
  let i = 0;
  const comer = (esperado: string) => {
    if (tokens[i++] !== esperado) throw new Error(esperado);
  };
  function soma(sinal: 1 | -1) {
    termo(sinal);
    while (tokens[i] === "+" || tokens[i] === "-") {
      const op = tokens[i++];
      termo(op === "-" ? (-sinal as 1 | -1) : sinal);
    }
  }
  function termo(sinal: 1 | -1) {
    const t = tokens[i++];
    if (t === "-") return termo(-sinal as 1 | -1);
    if (t === "+") return termo(sinal);
    if (t === "(") {
      soma(sinal);
      return comer(")");
    }
    if (t === "SUM(") {
      soma(sinal);
      while (tokens[i] === ",") {
        i++;
        soma(sinal);
      }
      return comer(")");
    }
    if (t === undefined || t === ")" || t === "," || /^\d+(\.\d+)?$/.test(t)) throw new Error(t ?? "fim");
    parcelas.push({ sinal, codigo: t });
  }
  try {
    soma(1);
    return i === tokens.length ? parcelas : null;
  } catch {
    return null;
  }
}

/** O texto que se grava: "A + B - C" (a primeira que subtrai começa com "-"). */
export const textoDaMetodologia = (parcelas: Parcela[]) =>
  parcelas.map((p, k) => (k === 0 ? `${p.sinal < 0 ? "-" : ""}${p.codigo}` : `${p.sinal < 0 ? "-" : "+"} ${p.codigo}`)).join(" ");

/** Uma linha da DRE como as listas a mostram. */
export type LinhaDaMetodologia = { codigo: string; descricao: string; grupoSigla: string; atribuicaoSigla: string | null };

/**
 * O nome de cada linha (pelo código): a descrição; a que se repete (DEPRECIAÇÃO, MÃO DE OBRA DIRETA…) leva a sigla do grupo e a da
 * atribuição, como a tela as chama (CP · D).
 */
export function nomesDasLinhas(linhas: LinhaDaMetodologia[]) {
  const vezes = new Map<string, number>();
  for (const l of linhas) vezes.set(l.descricao, (vezes.get(l.descricao) ?? 0) + 1);
  return new Map(
    linhas.map((l) => {
      const siglas = [siglaNaTela(l.grupoSigla), l.atribuicaoSigla].filter(Boolean).join(" · ");
      return [l.codigo, (vezes.get(l.descricao) ?? 0) > 1 && siglas ? `${l.descricao} (${siglas})` : l.descricao] as const;
    }),
  );
}

/** A Metodologia por extenso, com os nomes das linhas ("RECEITA OPERACIONAL LÍQUIDA − CUSTO DE PRODUTO VENDIDO"); a que não se lê, como está. */
export function metodologiaPorExtenso(texto: string | null | undefined, nomes: Map<string, string>) {
  const parcelas = parcelasDaMetodologia(texto);
  if (parcelas === null) return (texto ?? "").trim();
  return parcelas.map((p, k) => `${k === 0 ? (p.sinal < 0 ? "− " : "") : p.sinal < 0 ? " − " : " + "}${nomes.get(p.codigo) ?? p.codigo}`).join("");
}
