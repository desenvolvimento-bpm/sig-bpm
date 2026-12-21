"use client";

import { createContext, isValidElement, useContext, type ReactNode } from "react";

/**
 * As barras suspensas das tabelas (18/12/2026, pedido do Adão: os cards de destaque sobre as tabelas no modelo da barra da marcação e do
 * menu da edição dos slides): dentro delas, o botão (`Button`) mostra só o ícone, com o nome na dica. Os modais e os painéis abertos a
 * partir delas voltam ao normal (DialogContent e SheetContent desligam o contexto).
 */
export const BarraDeIcones = createContext(false);
export const useNaBarraDeIcones = () => useContext(BarraDeIcones);

/** O botão da barra, como os da barra da marcação: o quadrado do ícone, sem fundo nem contorno; o texto some (o nome vai para a dica). */
export const BOTAO_DA_BARRA =
  "size-7 gap-0 rounded-sm border-transparent bg-transparent p-0 text-[0px] font-normal text-gray-700 shadow-none hover:bg-gray-100 hover:text-gray-900 aria-pressed:bg-gray-200 aria-pressed:text-gray-900 disabled:opacity-40 [&_svg:not([class*='size-'])]:size-4 [&>svg.lucide-chevron-down]:hidden";

/** O texto de um conteúdo do React (o nome de um botão, uma descrição), sem os ícones: para as dicas. */
export function textoDe(n: ReactNode): string {
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textoDe).join("");
  if (isValidElement(n)) return textoDe((n.props as { children?: ReactNode }).children);
  return "";
}
