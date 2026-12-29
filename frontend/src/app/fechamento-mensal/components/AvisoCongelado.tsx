"use client";

import Link from "next/link";
import { Lock } from "lucide-react";

import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { buttonVariants } from "@/components/ui/button";
import { ITEM_DA_LISTA, useNaListaDeAcoes } from "@/components/ui/lista-de-acoes";
import { cn } from "@/lib/utils";

/** O que o selo explica: na competência fechada, que nada se recalcula; na apurada, que o recálculo é a reapuração. */
const explicacaoDo = (fechada: boolean, oQue: string) =>
  fechada
    ? `Competência fechada: os valores ${oQue} não podem ser recalculados. Para mudar, reabra a competência na tela Resultados.`
    : `Os valores ${oQue} estão congelados pela apuração da competência. Para recalcular, reapure a competência na tela Resultados.`;

/** A etapa do tour sobre o selo, na lista de ações (as telas que o mostram a incluem só com ele na tela). */
export const etapaDoCongelado = (fechada: boolean, oQue: string): EtapaDoTour => ({
  titulo: "Valores Congelados",
  acao: fechada ? "Fechada" : "Congelada",
  texto: explicacaoDo(fechada, oQue),
});

/**
 * O selo das telas de cálculo (classificação, rateios, receita, estoque) numa
 * competência apurada ou fechada, à direita do cabeçalho, em amarelo-ouro como
 * os demais botões da altura do título (leva à DRE): os valores estão congelados, e o recálculo é a reapuração da
 * competência inteira, na tela da DRE. `oQue` vem com a preposição: "da
 * classificação", "do rateio"…
 */
export function AvisoCongelado({ anoMes, fechada, oQue }: { anoMes: string; fechada: boolean; oQue: string }) {
  // Na lista das ações (18/12/2026), um item dela, como os botões.
  const naLista = useNaListaDeAcoes();
  return (
    <Link
      href={`/fechamento-mensal/${anoMes}/resultados`}
      title={explicacaoDo(fechada, oQue)}
      className={cn(buttonVariants(), "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm", naLista && ITEM_DA_LISTA)}
    >
      <Lock className="size-4" />
      {fechada ? "Fechada · Reabrir em Resultados" : "Congelada pela Apuração · Reapurar em Resultados"}
    </Link>
  );
}
