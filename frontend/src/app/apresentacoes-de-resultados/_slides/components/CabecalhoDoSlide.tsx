import { ChevronRightIcon } from "lucide-react";

import { BpmLogo } from "@/components/layout/BpmLogo";

/**
 * O cabeçalho dos slides em tela inteira e no PDF (28/12/2026, pedido do Adão: a logo da BPM no canto superior esquerdo; o mesmo cabeçalho
 * nas Apresentações de Resultados e no Apresentar do Acompanhamento da Operação): a logo, de 30 px, centrada na altura da barra; o grupo
 * (o nome da apresentação; no acompanhamento, a tela) em cinza, a seta dos caminhos do topo das telas, em cinza, e o título (o do slide; a
 * aba) em preto; à direita, o documento (Apresentação de Resultados; Acompanhamento da Operação) em cinza, a seta e o período em preto.
 */
export function CabecalhoDoSlide({ grupo, titulo, documento, periodo, className = "" }: { grupo?: string; titulo?: string; documento: string; periodo: string; className?: string }) {
  return (
    <header className={`relative flex h-10 shrink-0 items-center gap-1.5 border-b border-gray-200 pb-3 ${className}`}>
      <BpmLogo className="mr-3 h-[30px] w-auto shrink-0" />
      {grupo ? (
        <>
          <span className="shrink-0 text-lg font-semibold whitespace-nowrap text-gray-500">{grupo}</span>
          <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-gray-500" />
        </>
      ) : null}
      <h1 className="min-w-0 truncate text-lg font-bold text-gray-900">{titulo}</h1>
      <span className="ml-auto shrink-0 text-lg font-semibold whitespace-nowrap text-gray-500">{documento}</span>
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-gray-500" />
      <span className="shrink-0 text-lg font-bold whitespace-nowrap text-gray-900">{periodo}</span>
    </header>
  );
}
