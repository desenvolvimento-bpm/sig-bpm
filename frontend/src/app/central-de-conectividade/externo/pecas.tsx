"use client";

import type { ReactNode } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { copiarTexto } from "../services/conectividadeService";

/** As peças comuns das abas da tela Externo: o botão de copiar, a seção com título e a lista das informações gerais. */
export function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  return (
    <button
      type="button"
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-200 hover:text-gray-900"
      title={`Copiar ${rotulo}`}
      aria-label={`Copiar ${rotulo}`}
      onClick={() => void copiarTexto(texto).then(() => toast.success("Copiado."))}
    >
      <Copy className="size-4" />
    </button>
  );
}

/**
 * A seção de uma aba, com o título. A `dica` (28/12/2026, pedido do Adão: as descrições em balões) explica a seção, no balão do título; o
 * `tour` marca a seção para o tour do Sobre Esta Tela.
 */
export function Secao({ titulo, dica, tour, children }: { titulo: string; dica?: string; tour?: string; children: ReactNode }) {
  return (
    <section data-tour={tour} className="space-y-3 rounded-sm border border-gray-200 bg-white p-5">
      <h2 data-balao={dica} className={`w-fit text-base font-bold text-gray-900 ${dica ? "cursor-help" : ""}`}>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/** Uma informação geral da aba: o nome, o dado e a explicação, no balão do nome (28/12/2026, pedido do Adão: as descrições em balões). */
export type Informacao = readonly [titulo: string, dado: string, dica?: string];

/** A lista das informações gerais de uma aba: o nome à esquerda e o dado à direita. */
export function Informacoes({ itens }: { itens: readonly Informacao[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
      {itens.map(([titulo, dado, dica]) => (
        <div key={titulo} className="contents">
          <dt data-balao={dica} className={`font-semibold text-gray-800 ${dica ? "w-fit cursor-help" : ""}`}>
            {titulo}
          </dt>
          <dd className="text-gray-700">{dado}</dd>
        </div>
      ))}
    </dl>
  );
}
