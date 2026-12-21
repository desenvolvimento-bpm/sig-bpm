"use client";

import type { ReactNode } from "react";
import Link from "next/link";

import { useAbasNaBarra } from "@/components/layout/BarraDoTopo";
import { useDentroDoModal } from "@/components/ui/dialog";
import { useDentroDoPainel } from "@/components/ui/sheet";
import { iniciaisMaiusculas } from "@/lib/texto";

export type Aba = {
  chave: string;
  rotulo: ReactNode;
  /** O sinal da situação (o alerta, as pendências…), logo depois do rótulo. */
  sinal?: ReactNode;
  /** Com href, a aba é um link (muda a rota); sem, chama onMudar. */
  href?: string;
};

type Props = { abas: Aba[]; ativa: string; onMudar?: (chave: string) => void; rotulo: string };

/**
 * As abas de todas as telas (G9 do levantamento de layout). Desde 17/12/2026 (pedido do Adão, a barra do topo numa linha só), as
 * abas de uma tela vão para o caminho, na etiqueta preta da barra do topo, depois do nome da tela: a aba aberta, com a lista das
 * outras; aqui fica só o marcador (escondido), que dá a ordem quando há abas dentro de uma aba. Nos modais e nos painéis laterais,
 * elas continuam no lugar: sublinhado na atual e rolagem horizontal quando não cabem. Os rótulos saem com iniciais maiúsculas, como
 * os nomes das telas. Sem números ao lado do rótulo (13/10/2026): as abas mostram só o nome (e o sinal, quando há).
 */
export function Abas({ abas, ativa, onMudar, rotulo }: Props) {
  const noModal = useDentroDoModal();
  const noPainel = useDentroDoPainel();
  const { marcador, naBarra } = useAbasNaBarra(noModal || noPainel ? null : { rotulo, abas, ativa, onMudar });
  if (naBarra) return <>{marcador}</>;
  return (
    <div role="tablist" aria-label={rotulo} data-tour="abas" className="flex min-w-0 gap-1 overflow-x-auto overflow-y-hidden border-b border-gray-200">
      {abas.map((a) => {
        const atual = a.chave === ativa;
        const classe = `-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm whitespace-nowrap ${
          atual ? "border-black font-bold text-gray-900" : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900"
        }`;
        const conteudo = (
          <>
            {typeof a.rotulo === "string" ? iniciaisMaiusculas(a.rotulo) : a.rotulo}
            {a.sinal}
          </>
        );
        return a.href ? (
          <Link key={a.chave} href={a.href} role="tab" aria-selected={atual} className={classe}>
            {conteudo}
          </Link>
        ) : (
          <button key={a.chave} type="button" role="tab" aria-selected={atual} onClick={() => onMudar?.(a.chave)} className={classe}>
            {conteudo}
          </button>
        );
      })}
    </div>
  );
}
