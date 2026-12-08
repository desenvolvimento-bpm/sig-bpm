"use client";

import { EtiquetaMarcacao } from "@/app/cenarios/components/EtiquetasCenario";
import { rotuloVersao } from "@/app/cenarios/services/cenariosService";

import type { Comparativo, FonteDescrita } from "../services/comparativosService";
import { CorDaPosicao, ETIQUETA } from "./ComparativoDialog";
import { POSICOES } from "./posicoes";

/**
 * O nome de uma escolha na legenda: o cenário com o nome, a versão, o exercício e só a etiqueta da marcação (Anterior, Vendido, Orçado,
 * Forecast…), quando houver; o realizado com o exercício, sem etiqueta. A indisponível, só o nome, riscado.
 */
function NomeComEtiquetas({ f }: { f: FonteDescrita }) {
  if (!f.disponivel) return <span className="text-gray-400 line-through">{f.nome}</span>;
  if (f.tipo === "REALIZADO")
    return (
      <>
        <span className="font-medium text-gray-900">Realizado</span>
        <span className="shrink-0 text-gray-600">{f.ano}</span>
      </>
    );
  return (
    <>
      <span className="min-w-0 truncate font-medium text-gray-900" title={f.nomeCurto}>
        {f.nomeCurto}
      </span>
      <span className="shrink-0 text-gray-600">
        {rotuloVersao(f.versao ?? 0)} · {f.ano}
      </span>
      <EtiquetaMarcacao marcacao={f.marcacao} classe={ETIQUETA} />
    </>
  );
}

/**
 * A legenda do comparativo, no destaque padrão, no topo das telas Resultados e Painel de Bordo (08/12/2026, pedido do Adão: só o nome
 * dos cenários, ou do realizado, e a marcação): os Valores de Referência (no quadrado amarelo-ouro do realizado dos Resultados
 * Empresariais) e os Valores para Comparação, cada um com o quadrado da cor dele nas colunas e nos gráficos; passar o mouse diz qual é a
 * referência e qual a comparação. As indisponíveis, riscadas, com o motivo.
 */
export function LegendaDoComparativo({ c }: { c: Comparativo }) {
  return (
    <div className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {c.referencia ? (
          <span className="inline-flex min-w-0 items-center gap-2" title={`Valores de Referência: ${c.referencia.nome}`}>
            <span aria-label="Valores de Referência" className="inline-block size-3 shrink-0 rounded-[2px] border border-gray-300 bg-bpm-primary" />
            <NomeComEtiquetas f={c.referencia} />
          </span>
        ) : null}
        {c.comparacoes.map((x) => {
          const k = POSICOES.indexOf(x.posicao);
          return (
            <span key={x.chave} className="inline-flex min-w-0 items-center gap-2" title={x.disponivel ? `Comparação ${k + 1}: ${x.nome}` : `Comparação ${k + 1}, fora do comparativo: ${x.motivo}.`}>
              <CorDaPosicao posicao={k} />
              <NomeComEtiquetas f={x} />
            </span>
          );
        })}
      </div>
      {c.comparacoes.some((x) => !x.disponivel) ? (
        <p className="mt-2 text-xs text-gray-600">
          As comparações riscadas ficam fora da tela: {c.comparacoes.filter((x) => !x.disponivel).map((x) => `${x.nome} (${x.motivo})`).join("; ")}.
        </p>
      ) : null}
    </div>
  );
}
