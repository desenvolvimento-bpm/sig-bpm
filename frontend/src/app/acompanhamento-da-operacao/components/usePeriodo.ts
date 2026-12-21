"use client";

import { useSyncExternalStore } from "react";

/**
 * O Exercício e a Competência do Acompanhamento da Operação (18/12/2026): os mesmos em todas as abas e telas do processo, guardados
 * nesta aba do navegador (a sessão); numa sessão nova, o mês de hoje.
 */
const CHAVE = "sig.acompanhamento.periodo";
const EVENTO = "sig:acompanhamento-periodo";

export type Periodo = { ano: number; mes: number };

function hoje(): Periodo {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  return {
    ano: Number(partes.find((p) => p.type === "year")?.value),
    mes: Number(partes.find((p) => p.type === "month")?.value),
  };
}

let guardado: string | null = null;
let periodo: Periodo | null = null;

function ler(): Periodo {
  let texto: string | null;
  try {
    texto = window.sessionStorage.getItem(CHAVE);
  } catch {
    return (periodo ??= hoje());
  }
  if (periodo && texto === guardado) return periodo;
  guardado = texto;
  try {
    const v = texto ? (JSON.parse(texto) as Periodo) : null;
    periodo = v && Number.isInteger(v.ano) && v.mes >= 1 && v.mes <= 12 ? v : hoje();
  } catch {
    periodo = hoje();
  }
  return periodo;
}

const NO_SERVIDOR: Periodo = { ano: 0, mes: 0 };

function assinar(aoMudar: () => void) {
  window.addEventListener(EVENTO, aoMudar);
  return () => window.removeEventListener(EVENTO, aoMudar);
}

export function usePeriodo(): [Periodo, (p: Periodo) => void] {
  const atual = useSyncExternalStore(assinar, ler, () => NO_SERVIDOR);
  const mudar = (p: Periodo) => {
    try {
      window.sessionStorage.setItem(CHAVE, JSON.stringify(p));
    } catch {
      // Sem o armazenamento da sessão, vale só até sair da tela.
      guardado = JSON.stringify(p);
      periodo = p;
    }
    window.dispatchEvent(new Event(EVENTO));
  };
  return [atual, mudar];
}
