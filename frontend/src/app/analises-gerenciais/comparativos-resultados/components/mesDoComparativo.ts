"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * O mês escolhido num comparativo (08/12/2026, pedido do Adão: “as configurações de Resultados devem migrar para o Painel de Bordo, e
 * vice-versa”): o Até o Mês da tela Resultados e o Período do Painel de Bordo são o mesmo, por comparativo. Fica na sessão do navegador
 * (sessionStorage), com uma cópia na memória para quando o navegador não deixa guardar, como a aba lembrada (`useAbaLembrada`). Os
 * Rótulos e o Tipo dos gráficos já ficam no navegador e valem nas duas telas. Sem mês guardado (ou com um que o comparativo não tem),
 * cada tela usa o último mês.
 */
const memoria = new Map<string, number>();
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
};
function ler(chave: string): number | null {
  const m = memoria.get(chave);
  if (m !== undefined) return m;
  try {
    const v = sessionStorage.getItem(chave);
    return v ? Number(v) || null : null;
  } catch {
    return null;
  }
}

export function useMesDoComparativo(id: string): [number | null, (mes: number) => void] {
  const chave = `sig:comparativo:${id}:mes`;
  const guardado = useSyncExternalStore(assinar, () => ler(chave), () => null);
  const mudar = useCallback(
    (mes: number) => {
      memoria.set(chave, mes);
      try {
        sessionStorage.setItem(chave, String(mes));
      } catch {
        // Sem a sessão do navegador, só a memória (vale até recarregar a página).
      }
      for (const f of ouvintes) f();
    },
    [chave],
  );
  return [guardado, mudar];
}
