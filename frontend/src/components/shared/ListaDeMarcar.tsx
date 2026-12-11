"use client";

import { Popover } from "@base-ui/react/popover";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export type OpcaoDeMarcar = { valor: string; rotulo: string };

/**
 * Uma lista com caixas de marcar (11/12/2026, pedido do Adão: o Departamento da DRE e a Unidade do modal Redistribuição de Gastos):
 * o campo mostra os marcados (nenhum: `todos`, como "Todos"), e o clique abre a lista, com a linha de todos no topo (desmarca os
 * demais) e a caixa de cada opção. Os marcados voltam na ordem das opções.
 */
export function ListaDeMarcar({
  id,
  opcoes,
  marcados,
  onMudar,
  todos,
  disabled,
}: {
  id: string;
  opcoes: OpcaoDeMarcar[];
  marcados: string[];
  onMudar: (marcados: string[]) => void;
  /** O texto de nenhum marcado ("Todos", "Todas"). */
  todos: string;
  disabled?: boolean;
}) {
  const conjunto = new Set(marcados);
  const nomes = opcoes.filter((o) => conjunto.has(o.valor)).map((o) => o.rotulo);
  const texto = nomes.length ? nomes.join(", ") : todos;
  const alternar = (valor: string) => onMudar(opcoes.filter((o) => (o.valor === valor ? !conjunto.has(valor) : conjunto.has(o.valor))).map((o) => o.valor));
  return (
    <Popover.Root>
      <Popover.Trigger
        id={id}
        disabled={disabled}
        title={texto}
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-sm border border-gray-300 bg-white px-3 text-left text-sm outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{texto}</span>
        <ChevronDown className="size-4 shrink-0 text-gray-500" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={4} align="start" className="z-50">
          <Popover.Popup className="max-h-72 w-[var(--anchor-width)] min-w-56 overflow-auto rounded-sm border border-gray-200 bg-white p-1 text-gray-900 shadow-lg outline-none">
            <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-gray-100">
              <input type="checkbox" checked={!marcados.length} onChange={() => onMudar([])} className="size-4 accent-black" />
              {todos}
            </label>
            {opcoes.map((o) => (
              <label key={o.valor} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-gray-100">
                <input type="checkbox" checked={conjunto.has(o.valor)} onChange={() => alternar(o.valor)} className="size-4 accent-black" />
                {o.rotulo}
              </label>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
