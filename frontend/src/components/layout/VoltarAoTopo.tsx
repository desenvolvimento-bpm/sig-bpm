"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

/** A faixa, à esquerda da barra de rolagem vertical, em que o mouse mostra o botão (px): a margem da tela e um pouco do conteúdo. */
const FAIXA_DA_BARRA = 48;
/**
 * O espaço entre o botão e a barra de rolagem (px; 12/12/2026, pedido do Adão: "um pouco afastado da barra de rolagem… inteiro, com um
 * pouco de espaço"): também nos navegadores com a barra por cima da página (sem largura medida), o botão fica inteiro, fora dela.
 */
const AFASTAMENTO = 20;
/** A rolagem a partir da qual o botão aparece (px). */
const ROLAGEM_MINIMA = 200;
/** A altura do botão (px), para centralizá-lo na altura do mouse. */
const ALTURA = 32;
/** A duração da volta ao topo (ms): rápida. */
const DURACAO = 350;

/**
 * O botão Voltar ao Topo (11/12/2026, pedido do Adão: "Em todas as telas, ao rolar para baixo, inclua um botão flutuante cinza
 * 'Voltar ao Topo', que rola a tela rapidamente até o topo. Este botão deve ficar visível somente quando o usuário aproxima o mouse
 * da barra de rolagem vertical da tela, e deve ficar centralizado na altura da seta do mouse"): com a tela rolada, o mouse na faixa
 * junto à barra de rolagem (ou sobre o próprio botão) mostra o botão, ao lado da barra (desde 12/12/2026, a 20 px dela) e na altura do mouse; o clique leva a tela
 * ao topo em pouco mais de um terço de segundo. Fica abaixo dos modais (z-40) e some ao chegar ao topo ou ao mouse sair da faixa.
 */
export function VoltarAoTopo() {
  const [topo, setTopo] = useState<number | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let mouse: { x: number; y: number } | null = null;
    const avaliar = () => {
      const largura = document.documentElement.clientWidth;
      const sobreOBotao = (() => {
        const r = botao.current?.getBoundingClientRect();
        return !!r && !!mouse && r.width > 0 && mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom;
      })();
      const naFaixa = !!mouse && mouse.x >= largura - FAIXA_DA_BARRA;
      if (!mouse || window.scrollY < ROLAGEM_MINIMA || !(naFaixa || sobreOBotao)) return setTopo(null);
      setTopo(Math.max(8, Math.min(window.innerHeight - ALTURA - 8, mouse.y - ALTURA / 2)));
    };
    const mover = (e: MouseEvent) => {
      mouse = { x: e.clientX, y: e.clientY };
      avaliar();
    };
    const sair = () => {
      mouse = null;
      setTopo(null);
    };
    window.addEventListener("mousemove", mover, { passive: true });
    window.addEventListener("scroll", avaliar, { passive: true });
    document.documentElement.addEventListener("mouseleave", sair);
    return () => {
      window.removeEventListener("mousemove", mover);
      window.removeEventListener("scroll", avaliar);
      document.documentElement.removeEventListener("mouseleave", sair);
    };
  }, []);
  const voltar = () => {
    const inicio = window.scrollY;
    const t0 = performance.now();
    const passo = (t: number) => {
      const p = Math.min(1, (t - t0) / DURACAO);
      window.scrollTo(0, inicio * (1 - (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };
  if (topo === null) return null;
  return (
    <button
      ref={botao}
      type="button"
      onClick={voltar}
      title="Voltar ao topo da tela"
      className="fixed z-40 inline-flex items-center gap-1.5 rounded-sm bg-gray-700 px-3 text-xs font-medium whitespace-nowrap text-white shadow-md hover:bg-gray-800"
      style={{ top: topo, height: ALTURA, right: `calc(100vw - ${typeof document === "undefined" ? 0 : document.documentElement.clientWidth}px + ${AFASTAMENTO}px)` }}
    >
      <ArrowUp className="size-3.5" />
      Voltar ao Topo
    </button>
  );
}
