"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Check, EyeOff } from "lucide-react";

import type { TipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import type { Cores } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";

import { GradeDoRelatorio, larguraDoSlide, linhasDaPagina } from "./GradeDoRelatorio";
import type { DadosDoRelatorio, Pagina, TelaDoSumario } from "../services/relatoriosExecutivosService";

/** A dica do slide finalizado (28/12/2026): quem o finalizou e quando; o em elaboração, nada. */
const finalizado = (p: Pagina) =>
  p.situacao === "FINALIZADO"
    ? `Finalizado${p.finalizadoPor ? ` por ${p.finalizadoPor}` : ""}${p.finalizadoEm ? ` em ${new Date(p.finalizadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""} (só para leitura)`
    : "";

/** A altura da página na grade (a do espaço útil do slide), para a proporção das miniaturas: 12 px em cima e embaixo e 36 px por linha. */
const alturaDaGrade = () => linhasDaPagina() * 36 + 12;

/**
 * O carrossel dos slides (17/12/2026, pedido do Adão: "os slides devem aparecer num carrossel vertical à esquerda do slide em
 * edição, como no PowerPoint"; antes, as abas das páginas acima do slide): as páginas do grupo aberto, uma embaixo da outra, cada uma
 * com o número, a miniatura (os blocos e a Imagem de Fundo, como na página) e o nome. O clique abre a página; na edição, dois cliques
 * no nome o mudam (o do slide) e arrastar a miniatura para outra posição troca a página de lugar (a ordem dos slides acompanha). A
 * página oculta aparece apagada, com o olho cortado. Fica preso no alto ao rolar a tela, com a rolagem dele.
 */
export function CarrosselDosSlides({
  rotulo,
  paginas,
  aberta,
  editavel,
  nomeDaPagina,
  renomeando,
  onRenomear,
  onAbrir,
  onMover,
  relatorioId,
  dados,
  cores,
  tipo,
  sumario,
}: {
  rotulo: string;
  paginas: Pagina[];
  aberta: string | undefined;
  editavel: boolean;
  nomeDaPagina: (p: Pagina, k: number) => string;
  /** A página com o nome em edição (o lápis do menu da edição ou os dois cliques no nome). */
  renomeando: string | null;
  onRenomear: (id: string | null, nome?: string) => void;
  onAbrir: (id: string) => void;
  onMover: (de: string, para: string) => void;
  relatorioId: string;
  dados: DadosDoRelatorio | undefined;
  cores: Cores;
  tipo: TipoGrafico;
  sumario: TelaDoSumario[];
}) {
  const lista = useRef<HTMLDivElement>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  // A miniatura da página aberta fica à vista quando ela muda (Página Anterior, Próxima Página, uma página nova ou duplicada).
  useEffect(() => {
    const el = lista.current?.querySelector<HTMLElement>('[aria-current="true"]');
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [aberta, paginas.length]);
  return (
    <div
      ref={lista}
      role="list"
      aria-label={rotulo}
      data-tour="carrossel-dos-slides"
      className="sticky top-[calc(var(--topo-tabela,0px)+0.5rem)] flex max-h-[calc(100dvh-var(--topo-tabela,0px)-1.5rem)] w-48 shrink-0 flex-col gap-3 overflow-y-auto py-1 pr-2 [scrollbar-width:thin]"
    >
      {paginas.map((p, k) => {
        const atual = p.id === aberta;
        const nome = nomeDaPagina(p, k);
        return (
          <div
            key={p.id}
            role="listitem"
            aria-current={atual ? "true" : undefined}
            className={`flex gap-1.5 ${arrastando === p.id ? "opacity-50" : ""}`}
            // Arrastar a miniatura para trocar a página de lugar (17/10/2026, nas abas das páginas), na aba que se edita.
            draggable={editavel && renomeando !== p.id}
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", p.id);
              e.dataTransfer.effectAllowed = "move";
              setArrastando(p.id);
            }}
            onDragOver={(e) => {
              if (!arrastando || arrastando === p.id) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setSobre(p.id);
            }}
            onDragLeave={() => setSobre((s) => (s === p.id ? null : s))}
            onDrop={(e) => {
              e.preventDefault();
              if (arrastando) onMover(arrastando, p.id);
              setArrastando(null);
              setSobre(null);
            }}
            onDragEnd={() => {
              setArrastando(null);
              setSobre(null);
            }}
          >
            <span className={`w-5 shrink-0 pt-0.5 text-right text-xs ${atual ? "font-bold text-gray-900" : "text-gray-500"}`}>{k + 1}</span>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onAbrir(p.id)}
                title={[nome, p.oculta ? "Página oculta: fora da apresentação" : "", finalizado(p), editavel ? "Arraste para trocar de lugar" : ""].filter(Boolean).join(". ")}
                className={`relative block w-full overflow-hidden rounded-sm border-2 bg-white text-left ${
                  atual ? "border-black" : sobre === p.id ? "border-gray-500" : "border-gray-200 hover:border-gray-400"
                } ${editavel ? "cursor-grab active:cursor-grabbing" : ""}`}
                style={{ aspectRatio: `${larguraDoSlide()} / ${alturaDaGrade()}` }}
              >
                <MiniaturaDaPagina pagina={p} relatorioId={relatorioId} dados={dados} cores={cores} tipo={tipo} sumario={sumario} />
                {/* O slide finalizado (28/12/2026, Apresentações de Resultados): o check verde no canto, com quem o finalizou e quando na dica. */}
                {p.situacao === "FINALIZADO" ? (
                  <span className="absolute top-1 right-1 z-10 inline-flex size-4 items-center justify-center rounded-full bg-green-600 text-white shadow-sm" aria-label="Slide finalizado">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                ) : null}
                {/* A página oculta (12/11/2026): apagada, com o olho cortado. */}
                {p.oculta ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-white/70">
                    <EyeOff className="size-5 text-gray-500" aria-label="Oculta na apresentação" />
                  </span>
                ) : null}
              </button>
              {renomeando === p.id ? (
                <input
                  autoFocus
                  defaultValue={p.nome ?? ""}
                  placeholder={`Página ${k + 1}`}
                  maxLength={60}
                  aria-label="Nome da página"
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => onRenomear(null, e.target.value.trim())}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") {
                      e.currentTarget.value = p.nome ?? "";
                      e.currentTarget.blur();
                    }
                  }}
                  className="mt-1 w-full rounded-sm border border-gray-300 bg-white px-1.5 py-0.5 text-xs outline-none focus:border-gray-500"
                />
              ) : (
                <p
                  className={`mt-1 truncate text-xs ${atual ? "font-bold text-gray-900" : "text-gray-600"}`}
                  title={editavel && p.situacao !== "FINALIZADO" ? `${nome}: dois cliques para mudar o nome (o do slide)` : nome}
                  onDoubleClick={editavel && p.situacao !== "FINALIZADO" ? () => onRenomear(p.id) : undefined}
                >
                  {nome}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * A miniatura de uma página: a grade dela só para leitura (os vídeos como quadros, como no PDF), reduzida à largura do carrossel e
 * sem receber cliques. Desenhada só quando aparece no carrossel, e de novo só quando a página muda.
 */
const MiniaturaDaPagina = memo(
  function MiniaturaDaPagina({
    pagina,
    relatorioId,
    dados,
    cores,
    tipo,
    sumario,
  }: {
    pagina: Pagina;
    relatorioId: string;
    dados: DadosDoRelatorio | undefined;
    cores: Cores;
    tipo: TipoGrafico;
    sumario: TelaDoSumario[];
  }) {
    const caixa = useRef<HTMLDivElement>(null);
    const [visivel, setVisivel] = useState(false);
    useEffect(() => {
      const el = caixa.current;
      if (!el) return;
      const obs = new IntersectionObserver(([e]) => e.isIntersecting && setVisivel(true), { rootMargin: "200px" });
      obs.observe(el);
      return () => obs.disconnect();
    }, []);
    return (
      // A área da grade tem 12 px a mais de cada lado (as margens de fora dos blocos): o recuo devolve a grade à largura da miniatura.
      <div ref={caixa} aria-hidden inert className="pointer-events-none absolute inset-0 overflow-hidden px-3">
        {visivel ? (
          <GradeDoRelatorio
            relatorioId={relatorioId}
            blocos={pagina.blocos}
            fundo={pagina.fundo}
            dados={dados}
            editavel={false}
            cores={cores}
            tipo={tipo}
            sumario={sumario}
            linhas={linhasDaPagina()}
            paraImagem
            onMudar={() => undefined}
          />
        ) : null}
      </div>
    );
  },
  (a, b) => a.pagina === b.pagina && a.dados === b.dados && a.cores === b.cores && a.tipo === b.tipo && JSON.stringify(a.sumario) === JSON.stringify(b.sumario),
);
