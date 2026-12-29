"use client";

import { Quadradinho } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { blocoComparado, useCoresDoPainel } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";

import { formatar } from "./definicoes";

/**
 * As cores do sinal, as dos cards dos Painéis de Bordo: melhor (verde; azul na Acessibilidade Daltonismo), até 5% (amarelo) e pior
 * (vermelho).
 */
const SINAIS = {
  padrao: {
    1: "var(--color-green-600)",
    0: "var(--color-yellow-500)",
    [-1]: "var(--color-red-600)",
  },
  daltonismo: {
    1: "var(--color-blue-600)",
    0: "var(--color-yellow-500)",
    [-1]: "var(--color-red-600)",
  },
} as const;
const TEXTO_DO_SINAL = {
  1: "Melhor que",
  0: "Até 5% de",
  [-1]: "Pior que",
} as const;

const desvio = (v: number | null) =>
  v === null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/** O ícone do sinal: a forma pela direção (▲ acima do comparado, ▼ abaixo, ■ igual) e a cor pelo sinal. */
function IconeDoSinal({ cor, direcao }: { cor: string; direcao: -1 | 0 | 1 }) {
  return (
    <svg viewBox="0 0 12 12" className="inline-block size-3 shrink-0" aria-hidden>
      {direcao === 1 ? (
        <polygon points="6,1 11.5,11 0.5,11" style={{ fill: cor }} />
      ) : direcao === -1 ? (
        <polygon points="0.5,1 11.5,1 6,11" style={{ fill: cor }} />
      ) : (
        <rect x={1.5} y={1.5} width={9} height={9} style={{ fill: cor }} />
      )}
    </svg>
  );
}

export type ComparadoDoAcumulado = {
  rotulo: string;
  cor: string;
  dica: string;
  valor: number | null;
};

/**
 * O Acumulado do Mês antes do gráfico (18/12/2026, pedido do Adão: "cada card deve mostrar o acumulado, com as variações em relação ao
 * comparado (como nos cards de painel de bordo)"): o rótulo com a unidade, o valor e, na Comparação Padrão, o destaque do desvio (a
 * variação com o ícone do sinal, "vs." o cenário e o valor dele, no quadro cinza com a faixa na cor do sinal à direita); na PROVA, uma
 * linha por cenário. A regra do sinal é a dos Painéis de Bordo (blocoComparado): até 5%, amarelo; senão, melhor ou pior (quanto maior,
 * melhor).
 */
export function BlocoDoAcumulado({
  rotulo,
  periodo,
  unidade,
  realizado,
  comparados,
  prova,
}: {
  rotulo: string;
  /** O período do acumulado (01 a 17/12/2026…), embaixo do valor. */
  periodo: string;
  unidade: string;
  realizado: number | null;
  comparados: ComparadoDoAcumulado[];
  prova: boolean;
}) {
  const [cores] = useCoresDoPainel();
  const cor = (s: -1 | 0 | 1 | null) => (s === null ? "var(--color-gray-400)" : SINAIS[cores][s]);
  const direcao = (v: number | null): -1 | 0 | 1 => (realizado === null || v === null || Math.abs(realizado - v) < 1e-9 ? 0 : realizado > v ? 1 : -1);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div>
        <p className="text-xs text-gray-600">
          {rotulo} ({unidade})
        </p>
        <p className="text-[32px] leading-tight font-extrabold whitespace-nowrap text-gray-900">{formatar(realizado, unidade)}</p>
        <p className="text-xs whitespace-nowrap text-gray-500">{periodo}</p>
      </div>
      {comparados.map((c) => {
        const b = blocoComparado(realizado, c.valor, "↑", c.valor !== null);
        const titulo = b.sinal === null ? `Sem a meta de ${c.rotulo}` : `${TEXTO_DO_SINAL[b.sinal]} ${c.rotulo}`;
        // O destaque do desvio (o quadro cinza com a faixa na cor do sinal), embaixo do valor; na PROVA, deitado, uma linha por cenário.
        return prova ? (
          <div
            key={c.rotulo}
            className="relative flex min-w-0 items-center gap-2 overflow-hidden rounded-sm border-r-[12px] bg-gray-100 px-2 py-0.5"
            style={{ borderRightColor: cor(b.sinal) }}
            title={`${c.dica}: ${titulo}`}
          >
            <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-gray-600">
              <Quadradinho cor={c.cor} />
              <span className="truncate">vs. {c.rotulo}</span>
            </span>
            <span className="shrink-0 text-right text-base leading-snug font-bold whitespace-nowrap text-gray-900">{formatar(c.valor, unidade)}</span>
            <span className="inline-flex min-w-[4.5rem] shrink-0 items-center justify-end gap-1.5 text-base leading-snug font-bold whitespace-nowrap text-gray-900">
              {b.sinal === null ? null : <IconeDoSinal cor={cor(b.sinal)} direcao={direcao(c.valor)} />}
              {desvio(b.vsOrcado)}
            </span>
          </div>
        ) : (
          <div
            key={c.rotulo}
            className="flex flex-col items-end self-stretch rounded-sm border-r-[12px] bg-gray-100 px-2 py-1 text-right"
            style={{ borderRightColor: cor(b.sinal) }}
            title={`${c.dica}: ${titulo}`}
          >
            <span className="inline-flex items-center gap-1.5 text-lg leading-snug font-bold text-gray-900">
              {b.sinal === null ? null : <IconeDoSinal cor={cor(b.sinal)} direcao={direcao(c.valor)} />}
              {desvio(b.vsOrcado)}
            </span>
            <span className="mt-0.5 text-xs whitespace-nowrap text-gray-600">vs. {c.rotulo}</span>
            <span className="text-[17.5px] leading-tight font-bold whitespace-nowrap text-gray-900">{formatar(c.valor, unidade)}</span>
          </div>
        );
      })}
    </div>
  );
}
