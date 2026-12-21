"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

/** A rolagem a partir da qual o botão aparece (px). */
export const ROLAGEM_MINIMA = 200;

/**
 * As barras suspensas (18/12/2026, pedido do Adão: "o botão Voltar ao Topo deve ficar junto da barra suspensa, à direita, como se fosse
 * um botão a mais"): a barra da marcação das tabelas e o menu da edição dos slides levam este atributo e o botão deles; com uma delas na
 * tela (à vista), o botão flutuante não aparece.
 */
export const COM_VOLTAR_AO_TOPO = "data-com-voltar-ao-topo";

/** Leva a tela ao topo em pouco mais de um terço de segundo. */
export function voltarAoTopo() {
  const inicio = window.scrollY;
  const t0 = performance.now();
  const passo = (t: number) => {
    const p = Math.min(1, (t - t0) / DURACAO);
    window.scrollTo(0, inicio * (1 - (1 - (1 - p) ** 3)));
    if (p < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

/** Se a tela está rolada além do mínimo do Voltar ao Topo (o botão das barras suspensas só aparece assim). */
export function useTelaRolada() {
  const [rolada, setRolada] = useState(false);
  useEffect(() => {
    const ver = () => setRolada(window.scrollY >= ROLAGEM_MINIMA);
    window.addEventListener("scroll", ver, { passive: true });
    ver();
    return () => window.removeEventListener("scroll", ver);
  }, []);
  return rolada;
}
/**
 * Uma barra suspensa com o Voltar ao Topo à vista: na janela e não coberta pela parte fixa (o elemento no centro dela é dela). Fora da
 * vista (a barra acima de todas as tabelas, já rolada para cima), o botão flutuante volta.
 */
function barraSuspensaNaTela() {
  return [...document.querySelectorAll<HTMLElement>(`[${COM_VOLTAR_AO_TOPO}]`)].some((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0 || r.top >= window.innerHeight) return false;
    const y = Math.min(Math.max(r.top + r.height / 2, 0), window.innerHeight - 1);
    const noCentro = document.elementFromPoint(r.left + r.width / 2, y);
    return !!noCentro && el.contains(noCentro);
  });
}
/** A altura do botão (px). */
const ALTURA = 32;
/** A largura aproximada do botão (px): as sondas da parte fixa cobrem a coluna dele. */
const LARGURA = 140;
/**
 * O espaço entre a parte fixa da tela e o botão (px; 14/12/2026, pedido do Adão: "Deixe um espaçamento para que o botão não fique
 * colado na parte fixa da tela").
 */
const ESPACO = 12;
/** O passo das sondas, de cima para baixo (px). */
const PASSO = 4;
/** O vão livre que basta para o botão (px): um vão menor (o que separa os rótulos presos de um destaque flutuante) ainda é parte fixa. */
const VAO_LIVRE = ALTURA + 2 * ESPACO;
/** Até onde a parte fixa pode ir, na altura da janela: mais que isso (um modal aberto), o botão não aparece. */
const PARTE_FIXA_MAXIMA = 0.6;
/** A duração da volta ao topo (ms): rápida. */
const DURACAO = 350;
/** De quanto em quanto tempo a parte fixa se mede de novo, com a tela parada (ms): um destaque que aparece, um menu que abre. */
const REMEDIDA = 700;

/**
 * Se o elemento está preso na tela: ele ou um dos seus pais com a posição fixa, ou presa (sticky) e parada no alto dela (o topo dele
 * no `top` da regra). `cache`: os já vistos nesta medida (o caminho até o pai que decidiu fica com a mesma resposta).
 */
function presoNaTela(el: Element, cache: Map<Element, boolean>): boolean {
  const caminho: Element[] = [];
  let atual: Element | null = el;
  let preso = false;
  while (atual && atual !== document.documentElement && atual !== document.body) {
    const visto = cache.get(atual);
    if (visto !== undefined) {
      preso = visto;
      break;
    }
    caminho.push(atual);
    const estilo = getComputedStyle(atual);
    if (estilo.position === "fixed") {
      preso = true;
      break;
    }
    if (estilo.position === "sticky") {
      const topo = parseFloat(estilo.top);
      if (!Number.isNaN(topo) && Math.abs(atual.getBoundingClientRect().top - topo) < 1.5) {
        preso = true;
        break;
      }
    }
    atual = atual.parentElement;
  }
  for (const x of caminho) cache.set(x, preso);
  return preso;
}

/**
 * O botão Voltar ao Topo (11/12/2026, pedido do Adão: "Em todas as telas, ao rolar para baixo, inclua um botão flutuante cinza
 * 'Voltar ao Topo', que rola a tela rapidamente até o topo"). Desde 14/12/2026 (pedido do Adão: o botão junto à barra de rolagem
 * cobria os botões de ação de algumas tabelas; "Ao rolar a página para baixo, o botão deve aparecer flutuando no centro superior da
 * tela, logo abaixo da parte fixa (linha do título ou rótulos de tabela)… um espaçamento para que o botão não fique colado"): com a
 * tela rolada, o botão fica no centro da área das telas (sem o menu lateral), 12 px abaixo da parte fixa — tudo o que está preso no
 * alto da tela na coluna dele: a linha do título, os rótulos presos das tabelas, os destaques flutuantes com os botões de ação. A
 * parte fixa se mede pelos elementos sob a coluna do botão (sondas de cima para baixo, até um vão livre do tamanho dele), a cada
 * rolagem e, com a tela parada, a cada 0,7 s. O clique leva a tela ao topo em pouco mais de um terço de segundo. Fica abaixo dos
 * modais (z-40); com um modal aberto (a parte fixa toma a tela), não aparece.
 */
export function VoltarAoTopo() {
  const [posicao, setPosicao] = useState<{ topo: number; centro: number } | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    /** A borda de baixo da parte fixa na coluna x (as sondas), ou null sem lugar para o botão. */
    const fundoDaParteFixa = (xs: number[]) => {
      const cache = new Map<Element, boolean>();
      const limite = window.innerHeight * PARTE_FIXA_MAXIMA;
      const presoEm = (x: number, y: number) => {
        const el = document.elementsFromPoint(x, y).find((e) => !botao.current?.contains(e));
        return !!el && presoNaTela(el, cache);
      };
      let fundo = 0;
      let ultimo = -1;
      for (let y = 1; y < limite; y += PASSO) {
        if (xs.some((x) => presoEm(x, y))) {
          fundo = y + PASSO;
          ultimo = y;
        } else if (y - fundo >= VAO_LIVRE) break;
      }
      if (limite - fundo < VAO_LIVRE) return null;
      // A borda exata, pixel a pixel, depois da última sonda presa: o espaço fica sempre o mesmo.
      if (ultimo >= 0) {
        fundo = ultimo + 1;
        for (let y = ultimo + 1; y < ultimo + PASSO; y++) if (xs.some((x) => presoEm(x, y))) fundo = y + 1;
      }
      return fundo;
    };
    const medir = () => {
      // Numa tela com barra suspensa, o botão fica nela (18/12/2026).
      if (window.scrollY < ROLAGEM_MINIMA || barraSuspensaNaTela()) return setPosicao(null);
      // O centro da área das telas (sem o menu lateral); sem ela, o da janela.
      const area = document.querySelector('[data-slot="sidebar-inset"]')?.getBoundingClientRect();
      const centro = Math.round(area && area.width > 0 ? area.left + area.width / 2 : document.documentElement.clientWidth / 2);
      const fundo = fundoDaParteFixa([centro - LARGURA / 2, centro, centro + LARGURA / 2]);
      if (fundo === null) return setPosicao(null);
      const topo = Math.round(fundo + ESPACO);
      setPosicao((p) => (p && p.topo === topo && p.centro === centro ? p : { topo, centro }));
    };
    let quadro = 0;
    const pedir = () => {
      if (!quadro)
        quadro = requestAnimationFrame(() => {
          quadro = 0;
          medir();
        });
    };
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    const relogio = window.setInterval(pedir, REMEDIDA);
    pedir();
    return () => {
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
      window.clearInterval(relogio);
      cancelAnimationFrame(quadro);
    };
  }, []);
  if (!posicao) return null;
  return (
    <button
      ref={botao}
      type="button"
      onClick={voltarAoTopo}
      title="Voltar ao topo da tela"
      className="fixed z-40 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-sm bg-gray-700 px-3 text-xs font-medium whitespace-nowrap text-white shadow-md hover:bg-gray-800"
      style={{ top: posicao.topo, left: posicao.centro, height: ALTURA }}
    >
      <ArrowUp className="size-3.5" />
      Voltar ao Topo
    </button>
  );
}
