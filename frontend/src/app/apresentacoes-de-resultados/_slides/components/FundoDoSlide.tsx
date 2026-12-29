"use client";

import { useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";

import { enderecoDaFoto, type Fundo } from "../services/relatoriosExecutivosService";
import { ajustesNoPadrao, ajustesRestaurados, BarraComValor, BotaoRestaurarAjustes, ControlesDosAjustes, estiloDosAjustes } from "./AjustesDaImagem";
import { enviarImagem } from "./enviarImagem";
import { emTodoOGrupo, useProcesso } from "./processo";
import { TELA_PADRAO } from "./TelaPadrao";

/** O zoom da Imagem de Fundo: de 1 (o tamanho que cobre a tela) a 4. */
const ZOOM_MAXIMO = 4;
const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * A Imagem de Fundo (20/10/2026): a foto cobrindo a caixa (object-fit: cover), aumentada pelo zoom a partir do ponto da
 * posição. Com a origem do aumento no mesmo ponto de `object-position`, x = 0 encosta a imagem à esquerda e x = 1 à
 * direita, com qualquer zoom; ela sempre cobre a caixa inteira.
 */
export function CamadaDoFundo({ relatorioId, fundo, className, style }: { relatorioId: string; fundo: Fundo; className?: string; style?: React.CSSProperties }) {
  const { rota } = useProcesso();
  const ponto = `${fundo.x * 100}% ${fundo.y * 100}%`;
  return (
    <div aria-hidden className={`pointer-events-none overflow-hidden ${className ?? ""}`} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a foto vem do servidor, pelo proxy, com o login. */}
      <img
        src={enderecoDaFoto(relatorioId, fundo.arquivo, rota)}
        alt=""
        draggable={false}
        className="size-full max-w-none object-cover select-none"
        style={{ objectPosition: ponto, transform: `scale(${fundo.zoom})`, transformOrigin: ponto, ...estiloDosAjustes(fundo.ajustes) }}
      />
    </div>
  );
}

/** A tela do slide (a padrão, 27/10/2026): a proporção e a altura do cabeçalho do slide (24 px de margem e 40 px do título). */
function daTela() {
  const { largura, altura } = TELA_PADRAO;
  return { proporcao: largura / altura, cabecalho: (24 + 40) / altura };
}

/**
 * O modal Imagem de Fundo (20/10/2026): a miniatura da tela inteira, com a imagem como ficará no slide. Arraste a imagem
 * para posicioná-la; o Tamanho (ou a roda do mouse sobre ela) a aumenta. A faixa tracejada do topo é o cabeçalho do
 * slide, que a imagem cobre.
 */
export function AjustarFundoDialog({
  relatorioId,
  fundo,
  grupo,
  onAplicar,
  onFechar,
}: {
  relatorioId: string;
  fundo: Fundo;
  /** O nome do grupo aberto (27/10/2026), para a caixa Aplicar Em Todo o Grupo. */
  grupo?: string;
  onAplicar: (f: Fundo, todoOGrupo: boolean) => void;
  onFechar: () => void;
}) {
  const processo = useProcesso();
  const [f, setF] = useState(fundo);
  // A mesma Imagem de Fundo em todas as páginas do grupo (27/10/2026, pedido do Adão).
  const [todoOGrupo, setTodoOGrupo] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const arrasto = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const tela = daTela();
  // O quanto a imagem passa da caixa (em px), na largura e na altura: o arrasto de tudo isso a leva de uma ponta à outra.
  const sobras = () => {
    const el = caixa.current;
    if (!el) return { x: 0, y: 0 };
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    return { x: Math.max(cw, ch * f.proporcao) * f.zoom - cw, y: Math.max(ch, cw / f.proporcao) * f.zoom - ch };
  };
  const mudar = (m: Partial<Fundo>) => setF((x) => ({ ...x, ...m }));
  // Trocar Imagem (22/10/2026): a nova imagem no lugar, com a posição, o tamanho e os ajustes de agora.
  const seletor = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const trocar = async (arquivo: File) => {
    setEnviando(true);
    try {
      mudar(await enviarImagem(processo, relatorioId, arquivo, 2560));
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Não foi possível enviar a imagem.");
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Dialog open onOpenChange={(a) => (!a ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle descricao="A imagem cobre o slide inteiro, por cima do cabeçalho e atrás dos blocos. Arraste-a para posicioná-la e use o Tamanho ou a roda do mouse para aumentá-la. Restaurar Ajustes volta a imagem ao centro, a 100% e sem os ajustes, e Trocar Imagem põe outra no lugar.">
            Imagem de Fundo
          </DialogTitle>
        </DialogHeader>
        <div
          ref={caixa}
          className="relative w-full cursor-grab touch-none overflow-hidden rounded-sm border border-gray-300 bg-gray-100 select-none active:cursor-grabbing"
          style={{ aspectRatio: tela.proporcao }}
          onPointerDown={(e) => {
            // Sem selecionar os textos do modal ao arrastar.
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            arrasto.current = { px: e.clientX, py: e.clientY, x: f.x, y: f.y };
          }}
          onPointerMove={(e) => {
            const a = arrasto.current;
            if (!a) return;
            const s = sobras();
            mudar({ x: s.x > 0 ? entre(a.x - (e.clientX - a.px) / s.x, 0, 1) : a.x, y: s.y > 0 ? entre(a.y - (e.clientY - a.py) / s.y, 0, 1) : a.y });
          }}
          onPointerUp={() => (arrasto.current = null)}
          onPointerCancel={() => (arrasto.current = null)}
          onWheel={(e) => mudar({ zoom: entre(f.zoom - e.deltaY * 0.001, 1, ZOOM_MAXIMO) })}
        >
          <CamadaDoFundo relatorioId={relatorioId} fundo={f} className="absolute inset-0" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 border-b border-dashed border-white/90 bg-black/10" style={{ height: `${tela.cabecalho * 100}%` }}>
            <span className="absolute top-1/2 left-2 -translate-y-1/2 rounded-sm bg-black/50 px-1.5 text-[10px] text-white">Cabeçalho</span>
          </div>
        </div>
        {/* O Tamanho (em %), como as barras dos ajustes da imagem (21/10/2026). */}
        <div className="space-y-2">
          <BarraComValor id="fundo-tamanho" rotulo="Tamanho" min={100} max={ZOOM_MAXIMO * 100} valor={Math.round(f.zoom * 100)} unidade="%" onMudar={(v) => mudar({ zoom: v / 100 })} />
          <ControlesDosAjustes ajustes={f.ajustes} onMudar={(ajustes) => mudar({ ajustes })} />
        </div>
        {grupo ? (
          <label
            className="flex items-center gap-2 text-sm"
            title={`A mesma imagem, na mesma posição e com os mesmos ajustes, em todas as páginas ${processo.comGrupos ? `de ${grupo}` : "da apresentação, menos os slides finalizados"}`}
          >
            <input type="checkbox" className="accent-black" checked={todoOGrupo} onChange={(e) => setTodoOGrupo(e.target.checked)} />
            {/* Na apresentação, “Aplicar Em Toda a Apresentação”, sem o nome do grupo (é o da tela). */}
            Aplicar {emTodoOGrupo(processo)}
            {processo.comGrupos ? ` (${grupo})` : null}
          </label>
        ) : null}
        <DialogFooter className="sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <BotaoRestaurarAjustes
              disabled={ajustesNoPadrao(f.ajustes) && f.zoom === 1 && f.x === 0.5 && f.y === 0.5}
              titulo="A imagem no centro, a 100% e sem os ajustes"
              onClick={() => mudar({ zoom: 1, x: 0.5, y: 0.5, ajustes: ajustesRestaurados(f.ajustes) })}
            />
            <Button type="button" variant="outline" className="rounded-sm" disabled={enviando} onClick={() => seletor.current?.click()} title="Outra imagem no lugar desta, com a posição, o tamanho e os ajustes de agora">
              <ImageUp className="size-4" />
              {enviando ? "Enviando…" : "Trocar Imagem"}
            </Button>
          </div>
          <input
            ref={seletor}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              e.target.value = "";
              if (arquivo) void trocar(arquivo);
            }}
          />
          <div className="flex gap-2">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={enviando} onClick={() => onAplicar(f, todoOGrupo)}>
            Aplicar
          </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
