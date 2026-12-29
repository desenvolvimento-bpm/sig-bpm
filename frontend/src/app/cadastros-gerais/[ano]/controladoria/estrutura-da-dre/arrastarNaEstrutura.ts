import type { LinhaDRE } from "@/app/cadastros-gerais/services/cadastrosService";

/**
 * O arrastar que reagrupa a Estrutura da DRE (20/12/2026, base teste 3600), do lado da tela: o nível de cada linha, o bloco que vai
 * junto e onde a linha arrastada pode cair sobre outra (as mesmas regras do servidor, que confere de novo e diz o motivo de uma
 * recusa: backend/src/services/dre/reagrupamentoDaEstrutura.ts).
 *  - Dentro (a linha inteira marcada): a conta num Grupo ou num Subtotal; o grupo num Subtotal; o subtotal num Total.
 *  - Antes ou depois (a marca em cima ou embaixo): ao lado de uma linha do mesmo nível, na soma dela.
 * As linhas fixas (os totais, os resultados, as receitas, o financeiro e os volumes) só mudam de posição ao lado de outra da mesma soma.
 */
export type Papel = "CONTA" | "GRUPO" | "SUBTOTAL" | "TOTAL" | "FIXA";
export type Posicao = "ANTES" | "DEPOIS" | "DENTRO";

const GRUPOS_FIXOS = new Set(["PS", "P", "S", "RO", "ROB", "IRB", "ROL", "MB", "MC", "EBITDA", "EBIT", "DML", "NOPAT", "RFC", "RFNC", "DFC", "DFNC", "RL"]);
const RECEBE: Partial<Record<Papel, Papel[]>> = { CONTA: ["GRUPO", "SUBTOTAL"], GRUPO: ["SUBTOTAL"], SUBTOTAL: ["TOTAL"] };

function termosDaSoma(expressao: string | null): string[] | null {
  const e = (expressao ?? "").trim();
  if (!e) return [];
  const sum = /^SUM\((.*)\)$/i.exec(e);
  const termos = (sum ? sum[1] : e).split(sum ? "," : "+").map((t) => t.trim());
  return termos.every((t) => /^[A-Za-z0-9_.]+$/.test(t)) ? termos : null;
}

export function estruturaDoArrastar(linhas: LinhaDRE[]) {
  const ativas = linhas.filter((l) => l.ativo);
  const porCodigo = new Map(ativas.map((l) => [l.codigo, l]));
  const termos = new Map(ativas.map((l) => [l.id, l.tipo === "ITEM" || l.tipo === "SECAO" ? null : termosDaSoma(l.expressao)]));
  const filhos = (l: LinhaDRE) => (termos.get(l.id) ?? []).map((c) => porCodigo.get(c)).filter((x): x is LinhaDRE => !!x);
  const pais = new Map<string, LinhaDRE[]>();
  for (const p of ativas) for (const f of filhos(p)) pais.set(f.id, [...(pais.get(f.id) ?? []), p]);
  const papeis = new Map<string, Papel>();
  const papel = (l: LinhaDRE): Papel => {
    const ja = papeis.get(l.id);
    if (ja) return ja;
    let p: Papel;
    if (!l.ativo || l.tipo === "SECAO" || GRUPOS_FIXOS.has(l.grupoSigla)) p = "FIXA";
    else if (l.tipo === "ITEM") p = "CONTA";
    else if (termos.get(l.id) === null) p = "FIXA";
    else if (l.atribuicao) p = "GRUPO";
    else if (l.tipo === "TOTAL" && !filhos(l).some((f) => f.tipo === "ITEM" || !!f.atribuicao)) p = "TOTAL";
    else p = "SUBTOTAL";
    papeis.set(l.id, p);
    return p;
  };
  /** Os ids da linha e das que ela soma, até as contas. */
  const bloco = (l: LinhaDRE) => {
    const vistos = new Set([l.id]);
    const fila = [l];
    while (fila.length) {
      for (const f of filhos(fila.shift()!)) {
        if (vistos.has(f.id)) continue;
        vistos.add(f.id);
        fila.push(f);
      }
    }
    return vistos;
  };
  /** Onde `x` cai sobre `t`, pela altura do ponteiro na linha (0 em cima, 1 embaixo); nulo: não cai. */
  const zona = (x: LinhaDRE, t: LinhaDRE, altura: number): Posicao | null => {
    if (x.id === t.id || !t.ativo || bloco(x).has(t.id)) return null;
    const px = papel(x);
    const pt = papel(t);
    const movel = px === "CONTA" || px === "GRUPO" || px === "SUBTOTAL";
    if (movel && RECEBE[px]?.includes(pt)) return "DENTRO";
    const paisT = pais.get(t.id) ?? [];
    const paisX = pais.get(x.id) ?? [];
    const lado: Posicao = altura < 0.5 ? "ANTES" : "DEPOIS";
    if (movel) return pt === px && paisT.length === 1 && papel(paisT[0]) !== "FIXA" ? lado : null;
    return paisT.length === 1 && paisX.length === 1 && paisT[0].id === paisX[0].id ? lado : null;
  };
  /** A linha pode ser arrastada: as que se reagrupam, e as fixas que estão numa soma (só a posição, ao lado das outras dela). */
  const arrastavel = (l: LinhaDRE) => {
    const p = papel(l);
    return p === "CONTA" || p === "GRUPO" || p === "SUBTOTAL" || (p === "FIXA" && l.ativo && (pais.get(l.id) ?? []).length === 1);
  };
  return { papel, bloco, zona, arrastavel };
}

export const NOME_DO_PAPEL: Record<string, string> = { CONTA: "a conta", GRUPO: "o grupo", SUBTOTAL: "o subtotal", TOTAL: "o total", FIXA: "a linha" };
