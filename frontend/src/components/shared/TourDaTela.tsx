"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { useMostrarAcoes } from "@/components/layout/BarraDoTopo";

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: "O 'Sobre esta Tela' deve funcionar em modo 'tour', da mesma forma que o
 * 'Introdução ao SIG'"): etapas num quadro único, sobre a tela escurecida. A etapa com `alvo` destaca a parte da tela (um seletor, em geral
 * um data-tour); a com `acao`, um botão da lista de ações, pelo nome (a lista se abre na etapa e fecha depois). Sem a parte na tela (a
 * aba sem a tabela, o perfil sem o botão…), a etapa aparece no centro, com o aviso `semAlvo`, se houver.
 */
export type EtapaDoTour = {
  titulo: string;
  texto: ReactNode;
  /** A parte da tela destacada: um seletor (em geral, `[data-tour="..."]`). */
  alvo?: string;
  /** Um botão da lista de ações, pelo começo do nome dele ("Exportar", "Comparação"…). */
  acao?: string;
  /** O aviso quando a parte não está na tela. */
  semAlvo?: string;
};

/** A primeira parte visível da tela que casa com o seletor (com tamanho e sem estar escondida). */
function parteVisivel(seletor: string): HTMLElement | null {
  for (const e of document.querySelectorAll<HTMLElement>(seletor)) {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest('[data-slot="dialog-content"]')) return e;
  }
  return null;
}

const normalizar = (s: string) => s.replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");

/** O botão da lista de ações cujo nome começa com `nome` (os botões, os campos e as chaves da lista). */
function botaoDaLista(nome: string): HTMLElement | null {
  const lista = document.getElementById("lista-suspensa-de-acoes");
  if (!lista) return null;
  const procurado = normalizar(nome);
  for (const e of lista.querySelectorAll<HTMLElement>('button, label, a, [role="switch"]')) {
    const r = e.getBoundingClientRect();
    const texto = normalizar(e.textContent ?? "") || normalizar(e.getAttribute("aria-label") ?? "");
    if (r.width > 0 && r.height > 0 && texto.startsWith(procurado)) return e;
  }
  return null;
}

/** Se a parte fica presa na tela (a barra do topo, os rótulos presos das tabelas): rolar a tela não a move. */
function presa(e: HTMLElement) {
  for (let p: HTMLElement | null = e; p; p = p.parentElement) {
    const posicao = getComputedStyle(p).position;
    if (posicao === "sticky" || posicao === "fixed") return true;
  }
  return false;
}

/**
 * Rola a tela até a parte, abaixo da barra do topo e dos rótulos presos das tabelas (que a cobririam): no meio da tela ou, se for mais
 * alta que ela (uma tabela), com o começo logo abaixo deles.
 */
function trazerAVista(e: HTMLElement) {
  if (presa(e)) return;
  const r = e.getBoundingClientRect();
  const topo = (document.querySelector('[data-tour="barra-do-topo"]')?.getBoundingClientRect().bottom ?? 0) + 110;
  if (r.top >= topo && r.bottom <= window.innerHeight - MARGEM) return;
  if (r.height > window.innerHeight - topo - MARGEM) window.scrollBy(0, r.top - topo);
  else e.scrollIntoView({ block: "center", inline: "nearest" });
}

const FOLGA = 6;
const MARGEM = 16;
const LARGURA = 520;

/**
 * O lugar do quadro: embaixo, em cima, à direita ou à esquerda do destaque, no primeiro que couber; senão, no centro. Nos botões da lista de
 * ações (`aEsquerda`), à esquerda da lista, para não cobri-la.
 */
function lugarDoQuadro(r: DOMRect | null, altura: number, aEsquerda: boolean): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const largura = Math.min(LARGURA, vw - 2 * MARGEM);
  const centro: CSSProperties = { left: (vw - largura) / 2, top: Math.max(MARGEM, (vh - altura) / 2), width: largura };
  if (!r) return centro;
  const x = Math.min(Math.max(MARGEM, r.left + r.width / 2 - largura / 2), vw - largura - MARGEM);
  const y = Math.min(Math.max(MARGEM, r.top + r.height / 2 - altura / 2), vh - altura - MARGEM);
  const lista = aEsquerda ? document.getElementById("lista-suspensa-de-acoes")?.getBoundingClientRect() : undefined;
  if (lista && lista.left - 12 - largura >= MARGEM) return { left: lista.left - 12 - largura, top: Math.min(Math.max(MARGEM, r.top - 12), vh - altura - MARGEM), width: largura };
  if (r.bottom + FOLGA + 12 + altura <= vh - MARGEM) return { left: x, top: r.bottom + FOLGA + 12, width: largura };
  if (r.top - FOLGA - 12 - altura >= MARGEM) return { left: x, top: r.top - FOLGA - 12 - altura, width: largura };
  if (r.right + FOLGA + 12 + largura <= vw - MARGEM) return { left: r.right + FOLGA + 12, top: y, width: largura };
  if (r.left - FOLGA - 12 - largura >= MARGEM) return { left: r.left - FOLGA - 12 - largura, top: y, width: largura };
  return centro;
}

/** O tour: o nome ("Sobre Esta Tela"), as etapas e o que fazer ao encerrar. */
export function TourDaTela({ nome, etapas, onEncerrar }: { nome: string; etapas: EtapaDoTour[]; onEncerrar: () => void }) {
  const [n, setN] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [alturaDoQuadro, setAlturaDoQuadro] = useState(280);
  const quadro = useRef<HTMLDivElement>(null);
  const mostrarAcoes = useMostrarAcoes();
  const abriuALista = useRef(false);
  const etapa = etapas[Math.min(n, etapas.length - 1)];
  const ultima = n >= etapas.length - 1;

  const achar = useCallback(() => (etapa.acao ? botaoDaLista(etapa.acao) : etapa.alvo ? parteVisivel(etapa.alvo) : null), [etapa.acao, etapa.alvo]);
  const medir = useCallback(() => {
    const e = achar();
    setRect(e ? e.getBoundingClientRect() : null);
  }, [achar]);

  // A parte da etapa: a lista de ações aberta (na etapa de um botão dela) ou fechada; a parte rolada até a vista e medida. A lista
  // aparece um quadro depois de aberta: tenta por alguns quadros.
  useLayoutEffect(() => {
    if (etapa.acao) {
      mostrarAcoes?.(true);
      abriuALista.current = true;
    } else if (abriuALista.current) {
      mostrarAcoes?.(false);
      abriuALista.current = false;
    }
    let quadroDaTela = 0;
    let tentativas = 0;
    const procurar = () => {
      const e = achar();
      if (!e && (etapa.acao || etapa.alvo) && tentativas++ < 10) {
        quadroDaTela = requestAnimationFrame(procurar);
        return;
      }
      if (e && !etapa.acao) trazerAVista(e);
      quadroDaTela = requestAnimationFrame(medir);
    };
    quadroDaTela = requestAnimationFrame(procurar);
    return () => cancelAnimationFrame(quadroDaTela);
  }, [etapa.acao, etapa.alvo, achar, medir, mostrarAcoes]);
  // Ao encerrar, a lista de ações volta a fechar.
  useEffect(
    () => () => {
      if (abriuALista.current) mostrarAcoes?.(false);
    },
    [mostrarAcoes],
  );
  useEffect(() => {
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [medir]);
  // A altura do quadro, para o lugar dele caber na tela.
  useEffect(() => {
    const q = quadro.current;
    if (!q) return;
    const obs = new ResizeObserver(() => setAlturaDoQuadro(q.offsetHeight));
    obs.observe(q);
    return () => obs.disconnect();
  }, []);
  useEffect(() => quadro.current?.focus(), [n]);

  const anterior = useCallback(() => setN((x) => Math.max(0, x - 1)), []);
  const proximo = useCallback(() => setN((x) => Math.min(etapas.length - 1, x + 1)), [etapas.length]);
  // O teclado: as setas trocam de etapa e o Esc encerra.
  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        onEncerrar();
      } else if (ev.key === "ArrowRight") proximo();
      else if (ev.key === "ArrowLeft") anterior();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [anterior, proximo, onEncerrar]);

  const semParte = !!(etapa.alvo || etapa.acao) && !rect;
  return createPortal(
    // Fixo sobre a tela, acima de tudo (camada 60; a lista de ações, os modais e os menus ficam na 50), bloqueando os cliques por baixo.
    <div data-tour-da-tela className="fixed inset-0 z-[60]">
      {rect ? (
        // O destaque: um recorte da tela, com a borda amarelo-ouro, e o resto escurecido pela sombra dele.
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-md ring-2 ring-bpm-primary transition-all duration-200"
          style={{
            left: rect.left - FOLGA,
            top: rect.top - FOLGA,
            width: rect.width + 2 * FOLGA,
            height: rect.height + 2 * FOLGA,
            boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)",
          }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-black/55" />
      )}
      <div
        ref={quadro}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-da-tela-titulo"
        tabIndex={-1}
        className="absolute flex max-h-[calc(100vh-2rem)] flex-col rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white text-sm text-gray-700 shadow-xl outline-none"
        style={lugarDoQuadro(rect, alturaDoQuadro, !!etapa.acao)}
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 pt-3 pb-2">
          <div className="min-w-0">
            <p className="text-xs text-gray-500">
              {nome} · Etapa {n + 1} de {etapas.length}
            </p>
            <h2 id="tour-da-tela-titulo" className="text-base font-bold text-gray-900">
              {etapa.titulo}
            </h2>
          </div>
          <button type="button" onClick={onEncerrar} aria-label="Encerrar" className="rounded-sm p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900">
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 space-y-2 overflow-y-auto px-4 py-3 leading-relaxed">
          {typeof etapa.texto === "string" ? <p>{etapa.texto}</p> : etapa.texto}
          {semParte && etapa.semAlvo ? <p className="rounded-sm bg-gray-100 px-2 py-1.5 text-xs text-gray-600">{etapa.semAlvo}</p> : null}
        </div>
        {/* O andamento: um traço por etapa, a atual em amarelo-ouro. */}
        <div className="flex gap-1 px-4" aria-hidden>
          {etapas.map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i === n ? "bg-bpm-primary" : i < n ? "bg-gray-400" : "bg-gray-200"}`} />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-3">
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="rounded-sm" onClick={() => setN(0)} disabled={n === 0}>
              <RotateCcw className="size-4" />
              Reiniciar
            </Button>
            <Button type="button" variant="outline" className="rounded-sm" onClick={onEncerrar}>
              Encerrar
            </Button>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="rounded-sm" onClick={anterior} disabled={n === 0}>
              <ChevronLeft className="size-4" />
              Anterior
            </Button>
            {ultima ? (
              <Button type="button" className={botaoPrimario} onClick={onEncerrar}>
                <Check className="size-4" />
                Concluir
              </Button>
            ) : (
              <Button type="button" className={botaoPrimario} onClick={proximo}>
                Próximo
                <ChevronRight className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
