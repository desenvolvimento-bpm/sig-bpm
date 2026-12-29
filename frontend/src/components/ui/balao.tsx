"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

/**
 * Os balões do SIG (28/12/2026, pedido do Adão: "As descrições devem aparecer como balões flutuantes quando o usuário deixa o mouse por
 * pelo menos meio segundo num rótulo, título ou termo de destaque"). Um só componente, no layout, desenha o balão de qualquer elemento:
 * - com `data-balao`: a descrição de um título (o dos modais, `DialogTitle descricao`), de um rótulo (`Label descricao`) ou de um termo
 *   (`Termo`);
 * - com `title`: as dicas de sempre, que deixam de usar o balão do navegador (o texto passa para `data-balao-dica` no primeiro passar do
 *   mouse, e o elemento sem nome visível ganha o aria-label com ele).
 * O balão aparece depois de meio segundo com o mouse sobre o elemento e some ao sair dele, ao clicar, ao rolar a tela ou com uma tecla. Ele é
 * cinza-escuro, com o texto branco (29/12/2026, pedido do Adão; antes, branco com a faixa amarelo-ouro); no tema Escuro, claro, com o texto
 * escuro (a escala de cinzas se inverte).
 */
const ESPERA = 500;
const SELETOR = "[data-balao], [data-balao-dica], [title]";
const MARGEM = 8;

/** Passa o `title` do elemento para o balão do SIG (o do navegador não aparece mais). */
function adotarTitulo(el: Element) {
  const titulo = el.getAttribute("title");
  if (titulo === null) return;
  el.removeAttribute("title");
  if (!titulo.trim()) return;
  el.setAttribute("data-balao-dica", titulo);
  if (!el.getAttribute("aria-label") && !el.textContent?.trim()) el.setAttribute("aria-label", titulo);
}

/** O texto do balão de um elemento: a descrição, senão a dica. */
const textoDo = (el: Element) => el.getAttribute("data-balao") || el.getAttribute("data-balao-dica") || "";

type Aberto = { texto: string; ancora: DOMRect };

export function BaloesDoSig() {
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const atual = useRef<Element | null>(null);
  const espera = useRef<number | null>(null);

  useEffect(() => {
    const cancelar = () => {
      if (espera.current !== null) window.clearTimeout(espera.current);
      espera.current = null;
    };
    const fechar = () => {
      cancelar();
      atual.current = null;
      setAberto(null);
    };
    const aoEntrar = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const alvo = e.target instanceof Element ? e.target : null;
      const el = alvo?.closest(SELETOR) ?? null;
      if (el === atual.current) return;
      fechar();
      if (!el || el.closest("[data-sem-balao]") || el.tagName === "IFRAME" || el === document.documentElement || el === document.body) return;
      adotarTitulo(el);
      if (!textoDo(el)) return;
      atual.current = el;
      espera.current = window.setTimeout(() => {
        espera.current = null;
        if (atual.current !== el || !el.isConnected) return;
        setAberto({ texto: textoDo(el), ancora: el.getBoundingClientRect() });
      }, ESPERA);
    };
    const aoSair = (e: PointerEvent) => {
      const el = atual.current;
      if (!el) return;
      const para = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (para && el.contains(para)) return;
      fechar();
    };
    document.addEventListener("pointerover", aoEntrar, true);
    document.addEventListener("pointerout", aoSair, true);
    document.addEventListener("pointerdown", fechar, true);
    document.addEventListener("keydown", fechar, true);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("blur", fechar);
    return () => {
      cancelar();
      document.removeEventListener("pointerover", aoEntrar, true);
      document.removeEventListener("pointerout", aoSair, true);
      document.removeEventListener("pointerdown", fechar, true);
      document.removeEventListener("keydown", fechar, true);
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("blur", fechar);
    };
  }, []);

  return aberto ? createPortal(<Balao texto={aberto.texto} ancora={aberto.ancora} />, document.body) : null;
}

/** O balão: embaixo do elemento (ou em cima, sem espaço embaixo), centrado nele e sem passar das bordas da janela. */
function Balao({ texto, ancora }: Aberto) {
  const ref = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const b = ref.current;
    if (!b) return;
    const { offsetWidth: w, offsetHeight: h } = b;
    const left = Math.min(Math.max(MARGEM, ancora.left + ancora.width / 2 - w / 2), window.innerWidth - w - MARGEM);
    const embaixo = ancora.bottom + MARGEM;
    const top = embaixo + h <= window.innerHeight - MARGEM ? embaixo : Math.max(MARGEM, ancora.top - h - MARGEM);
    setLugar({ left, top });
  }, [ancora]);
  return (
    <div
      ref={ref}
      role="tooltip"
      // Na camada 70: por cima dos modais (50) e do tour do Sobre Esta Tela (60); sem pegar o mouse.
      className={cn(
        "pointer-events-none fixed z-[70] max-w-sm rounded-sm bg-gray-800 px-3 py-2 text-xs leading-relaxed whitespace-pre-line text-white shadow-lg",
        lugar ? "animate-in fade-in-0" : "invisible",
      )}
      style={lugar ?? { left: 0, top: 0 }}
    >
      {texto}
    </div>
  );
}

/** Um termo de destaque num texto, com a descrição no balão: sublinhado pontilhado. */
export function Termo({ dica, children }: { dica: string; children: ReactNode }) {
  return (
    <span data-balao={dica} className="cursor-help underline decoration-gray-400 decoration-dotted underline-offset-[3px]">
      {children}
    </span>
  );
}
