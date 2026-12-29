import type { ReactNode } from "react";

import { iniciaisMaiusculas } from "@/lib/texto";

export type Indicador = {
  rotulo: string;
  valor: ReactNode;
  /** "atencao" pinta o valor de vermelho (pendências, diferenças). */
  tom?: "atencao";
  /** Texto do title: o detalhe que não cabe na faixa. */
  dica?: string;
  /** O rótulo antes do valor ("classificado em 01/10/2026"); o padrão é depois ("1.146 lançamentos"). */
  rotuloAntes?: boolean;
};

/** Um número da faixa: o rótulo e o valor, antes ou depois dele. */
function Numero({ i }: { i: Indicador }) {
  return (
    <div className="flex items-baseline gap-1.5" title={i.dica}>
      <dt className={`text-xs text-gray-600 ${i.rotuloAntes ? "" : "order-2"}`}>{iniciaisMaiusculas(i.rotulo)}</dt>
      <dd className={`${i.rotuloAntes ? "" : "order-1"} text-base font-extrabold ${i.tom === "atencao" ? "text-red-700" : "text-gray-900"}`}>{i.valor}</dd>
    </div>
  );
}

/**
 * Os números da tela numa faixa só (E4 do levantamento de layout), em vez de
 * um cartão grande para cada número. `titulo` (21/11/2026: o Pendente de Recálculo dos cenários) vem antes dos números, em
 * negrito e no tamanho deles; `borda` "atencao" é o destaque vermelho: as bordas cinza padrão e só a esquerda vermelha.
 * `grupos` (08/12/2026, pedido do Adão: os totais por unidade e por departamento do Lançamento Inicial e do Quadro de Lotação num card
 * só, numa linha): cada grupo na mesma linha, depois dos `itens`, separado por uma barra vertical; o título dele fica só para os leitores
 * de tela.
 */
export function FaixaIndicadores({
  itens,
  titulo,
  borda,
  grupos,
}: {
  itens: Indicador[];
  titulo?: string;
  borda?: "atencao";
  grupos?: Array<{ titulo: string; itens: Indicador[] }>;
}) {
  return (
    // Destaque amarelo-ouro à esquerda, como nos quadros das tabelas (vermelho no de atenção).
    <dl
      data-tour="faixa-de-indicadores"
      className={`flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-sm border border-l-4 bg-white px-4 py-2.5 border-gray-200 ${borda === "atencao" ? "border-l-red-600" : "border-l-bpm-primary"}`}
    >
      {titulo ? (
        <div className="flex items-baseline">
          <dt className="text-base font-extrabold text-gray-900">{titulo}</dt>
        </div>
      ) : null}
      {itens.map((i) => (
        <Numero key={i.rotulo} i={i} />
      ))}
      {grupos?.map((g) => (
        <div key={g.titulo} className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span aria-hidden className="text-base text-gray-300">
            |
          </span>
          <dt className="sr-only">{g.titulo}</dt>
          {g.itens.map((i) => (
            <Numero key={i.rotulo} i={i} />
          ))}
        </div>
      ))}
    </dl>
  );
}
