"use client";

import { Children, type ComponentProps } from "react";

import { iniciaisMaiusculas } from "@/lib/texto";
import { cn } from "@/lib/utils";

/**
 * Os nomes dos campos com iniciais maiúsculas (padrão de nomes do SPEC). A `descricao` (28/12/2026, pedido do Adão: as descrições em
 * balões) explica o campo: aparece no balão, com o mouse parado sobre o nome.
 */
function Label({ className, children, descricao, ...props }: ComponentProps<"label"> & { descricao?: string }) {
  return (
    <label
      data-slot="label"
      data-balao={descricao}
      className={cn(
        "text-sm leading-none font-medium text-gray-900 select-none",
        descricao && "cursor-help",
        className,
      )}
      {...props}
    >
      {Children.map(children, (c) => (typeof c === "string" ? iniciaisMaiusculas(c) : c))}
    </label>
  );
}

export { Label };
