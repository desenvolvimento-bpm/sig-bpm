"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minimize2, Presentation } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { entrarEmTelaInteira } from "@/app/apresentacoes-de-resultados/_slides/components/ApresentacaoDoRelatorio";
import { CabecalhoDoSlide } from "@/app/apresentacoes-de-resultados/_slides/components/CabecalhoDoSlide";
import { TRANSICOES } from "@/app/apresentacoes-de-resultados/_slides/components/TransicoesDoSlide";
import type { Transicao } from "@/app/apresentacoes-de-resultados/_slides/services/relatoriosExecutivosService";
import { MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";

import type { TelaDoAcompanhamento } from "../services/acompanhamentoService";
import { ConteudoDaAba, type CenariosComparados, type OpcoesDoGrafico } from "./ConteudoDaAba";
import { usePermissions } from "@/context/PermissionContext";

import { ABAS, abasDaTela, NOME_DA_TELA, PERMISSAO_DA_TELA, type AbaDoAcompanhamento } from "./definicoes";

/**
 * O Apresentar do Acompanhamento da Operação (18/12/2026, pedido do Adão: "como nas REs"; no mesmo dia, "inclua Telas e Abas nas opções
 * (deve mostrar apenas as do recorte do usuário)"): o modal com o Tempo por Aba (em segundos), a Transição (as dos Relatórios Executivos)
 * e as Telas e Abas que entram (só as das telas que o perfil lê; marcar a tela marca as abas dela); "Apresentar" mostra as abas em tela
 * inteira, sem o menu lateral, uma de cada vez, na ordem do menu, em ciclo (depois da última, volta à primeira), a partir da aba aberta.
 * As escolhas ficam guardadas neste navegador.
 */

export type Configuracao = {
  segundos: number;
  transicao?: Transicao;
  abas: string[];
};
const NENHUMA = "NENHUMA";
const PADRAO_SEGUNDOS = 20;
const CHAVE = "sig.acompanhamento.apresentacao";
const TELAS: TelaDoAcompanhamento[] = ["projetos", "producao", "servicos", "comercial"];

/** As escolhas guardadas, só com as abas que o perfil lê; sem nenhuma guardada, todas elas. */
function lerConfiguracao(permitidas: string[]): Configuracao {
  try {
    const v = JSON.parse(window.localStorage.getItem(CHAVE) ?? "null") as Partial<Configuracao> | null;
    const abas = (v?.abas ?? []).filter((a) => permitidas.includes(a));
    return {
      segundos: v?.segundos && v.segundos >= 3 && v.segundos <= 3600 ? Math.round(v.segundos) : PADRAO_SEGUNDOS,
      transicao: TRANSICOES.some((t) => t.valor && t.valor === v?.transicao) ? v!.transicao : undefined,
      abas: abas.length ? abas : permitidas,
    };
  } catch {
    return { segundos: PADRAO_SEGUNDOS, abas: permitidas };
  }
}

/**
 * O botão e o modal. A apresentação fica fora do cabeçalho da tela (a tela a desenha com `onApresentar`): dentro dele, a camada do
 * cabeçalho fixo a deixaria sob o menu lateral.
 */
export function Apresentar({ ano, mes, onApresentar }: { ano: number; mes: number; onApresentar: (c: Configuracao) => void }) {
  const { hasPermission } = usePermissions();
  const [aberto, setAberto] = useState(false);
  const [config, setConfig] = useState<Configuracao | null>(null);
  const telas = TELAS.filter((t) => hasPermission(`${PERMISSAO_DA_TELA[t]}:ler`));
  const permitidas = ABAS.filter((a) => telas.includes(a.tela)).map((a) => a.chave);
  const abrir = () => {
    setConfig(lerConfiguracao(permitidas));
    setAberto(true);
  };
  const apresentar = () => {
    if (!config) return;
    try {
      window.localStorage.setItem(CHAVE, JSON.stringify(config));
    } catch {
      // Sem o armazenamento do navegador, vale só agora.
    }
    setAberto(false);
    entrarEmTelaInteira();
    onApresentar(config);
  };
  // Marca ou desmarca abas (as de uma tela, ou uma só), na ordem do menu; ao menos uma fica marcada.
  const marcar = (chaves: string[], marcadas: boolean) =>
    setConfig((c) => {
      if (!c) return c;
      const novas = marcadas ? [...new Set([...c.abas, ...chaves])] : c.abas.filter((a) => !chaves.includes(a));
      return novas.length ? { ...c, abas: permitidas.filter((a) => novas.includes(a)) } : c;
    });
  return (
    <>
      <Button type="button" className={botaoPrimario} onClick={abrir} title="Apresentar as telas e as abas em tela inteira, em ciclo">
        <Presentation className="size-4" />
        Apresentar
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        {config ? (
          <DialogContent className="rounded-sm sm:max-w-md">
            <DialogHeader>
              <DialogTitle descricao="Passa as abas marcadas em tela inteira, uma de cada vez e em ciclo, com o mês e a Comparação da tela. As setas do teclado trocam a aba, e o Esc encerra.">
                Apresentar
              </DialogTitle>
              <DialogDescription>
                {MESES[mes - 1]}/{ano}
              </DialogDescription>
            </DialogHeader>
            <section className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-gray-800">
                <span data-balao="Quanto tempo cada aba fica na tela antes de passar para a próxima." className="w-32 shrink-0 cursor-help">
                  Tempo por Aba
                </span>
                <input
                  type="number"
                  min={3}
                  max={3600}
                  step={1}
                  inputMode="numeric"
                  value={config.segundos}
                  onChange={(e) => setConfig({ ...config, segundos: Number(e.target.value) })}
                  onBlur={() =>
                    setConfig({
                      ...config,
                      segundos: Math.min(3600, Math.max(3, Math.round(config.segundos) || PADRAO_SEGUNDOS)),
                    })
                  }
                  aria-label="Tempo por aba (segundos)"
                  className="h-8 w-20 rounded-sm border border-gray-300 px-2 text-sm outline-none focus:border-gray-500"
                />
                <span className="text-gray-500">segundos</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-800">
                <span data-balao="O efeito na troca de uma aba para a outra." className="w-32 shrink-0 cursor-help">
                  Transição
                </span>
                <Select
                  value={config.transicao ?? NENHUMA}
                  onValueChange={(v) =>
                    v !== null &&
                    setConfig({
                      ...config,
                      transicao: v === NENHUMA ? undefined : (v as Transicao),
                    })
                  }
                >
                  <SelectTrigger className="h-8 w-44 rounded-sm bg-white" aria-label="Transição">
                    <SelectValue>{(v: string | null) => TRANSICOES.find((t) => (t.valor ?? NENHUMA) === v)?.rotulo ?? "Nenhuma"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {TRANSICOES.map((t) => (
                      <SelectItem key={t.rotulo} value={t.valor ?? NENHUMA}>
                        {t.rotulo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </section>
            <fieldset className="space-y-2 border-t border-gray-200 pt-3">
              <legend data-balao="As abas que entram na apresentação. Marcar uma tela marca todas as abas dela." className="mb-1.5 cursor-help text-xs text-gray-500">
                Telas e Abas
              </legend>
              {telas.map((t) => {
                const daTela = abasDaTela(t).map((a) => a.chave);
                const marcadas = daTela.filter((a) => config.abas.includes(a)).length;
                return (
                  <div key={t} className="space-y-1">
                    <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-gray-900">
                      <input
                        type="checkbox"
                        checked={marcadas === daTela.length}
                        ref={(el) => {
                          if (el) el.indeterminate = marcadas > 0 && marcadas < daTela.length;
                        }}
                        onChange={(e) => marcar(daTela, e.target.checked)}
                        className="size-4 accent-black"
                      />
                      {NOME_DA_TELA[t]}
                    </label>
                    {abasDaTela(t).map((a) => (
                      <label key={a.chave} className="ml-6 flex w-fit cursor-pointer items-center gap-2 text-sm text-gray-800">
                        <input
                          type="checkbox"
                          checked={config.abas.includes(a.chave)}
                          onChange={(e) => marcar([a.chave], e.target.checked)}
                          className="size-4 accent-black"
                        />
                        {a.nome}
                      </label>
                    ))}
                  </div>
                );
              })}
            </fieldset>
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setAberto(false)}>
                Cancelar
              </Button>
              <Button type="button" className={botaoPrimario} onClick={apresentar}>
                <Presentation className="size-4" />
                Apresentar
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}

const DURACAO_DA_TRANSICAO = 600;
const ESTILO_DAS_TRANSICOES = `
@keyframes ao-esmaecer { from { opacity: 0 } to { opacity: 1 } }
@keyframes ao-entra-x { from { transform: translateX(calc(var(--sentido) * 100%)) } to { transform: none } }
@keyframes ao-sai-x { from { transform: none } to { transform: translateX(calc(var(--sentido) * -100%)) } }
@keyframes ao-entra-y { from { transform: translateY(calc(var(--sentido) * 100%)) } to { transform: none } }
@keyframes ao-sai-y { from { transform: none } to { transform: translateY(calc(var(--sentido) * -100%)) } }
`;
type Troca = { de: number; sentido: 1 | -1 };
function animacao(transicao: Transicao, sentido: 1 | -1, papel: "entra" | "sai"): React.CSSProperties | undefined {
  const nome = transicao === "ESMAECER" ? (papel === "entra" ? "ao-esmaecer" : null) : `ao-${papel}-${transicao === "ROLAR_HORIZONTAL" ? "x" : "y"}`;
  if (!nome) return undefined;
  return {
    animation: `${nome} ${DURACAO_DA_TRANSICAO}ms ease-in-out both`,
    ["--sentido" as string]: sentido,
  };
}

/**
 * A apresentação (como a dos Relatórios Executivos): em tela inteira, sem o menu lateral, cada aba com o topo (a BPM, o processo, a tela,
 * a aba e o mês) e os cards na altura da tela. Passa sozinha à próxima aba depois do Tempo por Aba; depois da última, volta à primeira. Os
 * botões (anterior, próxima e sair) aparecem no centro da base quando o mouse se move; as setas do teclado também trocam a aba, e Esc
 * encerra. Os dados se atualizam a cada 5 minutos (a consulta ao Plannix da aba, a planilha do Comercial, as pistas digitadas).
 */
export function ApresentacaoDasAbas({
  abas,
  inicial,
  segundos,
  transicao,
  ano,
  mes,
  comparados,
  grafico,
  onSair,
}: {
  abas: AbaDoAcompanhamento[];
  /** A aba que começa: a aberta na tela (se marcada); senão, a primeira. */
  inicial: number;
  segundos: number;
  transicao?: Transicao;
  ano: number;
  mes: number;
  comparados: CenariosComparados;
  grafico: OpcoesDoGrafico;
  onSair: () => void;
}) {
  const [k, setKAgora] = useState(inicial);
  const [troca, setTroca] = useState<Troca | null>(null);
  const setK = (j: number, sentido: 1 | -1) => {
    if (j === k) return;
    setTroca(transicao ? { de: k, sentido } : null);
    setKAgora(j);
  };
  const ir = (d: 1 | -1) => setK((k + d + abas.length) % abas.length, d);
  useEffect(() => {
    if (!troca) return;
    const t = window.setTimeout(() => setTroca(null), DURACAO_DA_TRANSICAO + 100);
    return () => window.clearTimeout(t);
  }, [troca]);
  const avancar = useEffectEvent(() => ir(1));
  useEffect(() => {
    if (abas.length < 2) return;
    const t = window.setTimeout(avancar, segundos * 1000);
    return () => window.clearTimeout(t);
  }, [k, segundos, abas.length]);
  const [comBotoes, setComBotoes] = useState(false);
  const sobreOsBotoes = useRef(false);
  const relogio = useRef<number | undefined>(undefined);
  const mostrarBotoes = () => {
    setComBotoes(true);
    window.clearTimeout(relogio.current);
    relogio.current = window.setTimeout(() => {
      if (!sobreOsBotoes.current) setComBotoes(false);
    }, 2500);
  };
  useEffect(() => () => window.clearTimeout(relogio.current), []);
  const sair = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    onSair();
  };
  useEffect(() => {
    const aoMudar = () => {
      if (!document.fullscreenElement) onSair();
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) ir(1);
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) ir(-1);
      else if (e.key === "Escape") sair();
      else return;
      e.preventDefault();
    };
    document.addEventListener("fullscreenchange", aoMudar);
    window.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("fullscreenchange", aoMudar);
      window.removeEventListener("keydown", aoTeclar);
    };
  });
  const aba = abas[k];
  const pagina = (a: AbaDoAcompanhamento) => (
    <div className="flex h-full flex-col gap-3 p-4">
      {/* O cabeçalho das Apresentações de Resultados (28/12/2026, pedido do Adão): a logo à esquerda, a tela em cinza, a seta e a aba em preto; à direita, Acompanhamento da Operação em cinza, a seta e o mês em preto. */}
      <CabecalhoDoSlide grupo={NOME_DA_TELA[a.tela]} titulo={a.nome} documento="Acompanhamento da Operação" periodo={`${MESES[mes - 1]}/${ano}`} />
      <div className="flex min-h-0 flex-1 flex-col">
        <ConteudoDaAba aba={a} ano={ano} mes={mes} comparados={comparados} grafico={grafico} atualizarACada={5 * 60_000} />
      </div>
    </div>
  );
  const botao =
    "inline-flex size-9 items-center justify-center rounded-sm text-gray-100 hover:bg-gray-700 hover:text-white disabled:pointer-events-none disabled:opacity-40";
  return (
    <div
      role="dialog"
      aria-modal
      aria-label="Apresentação do Acompanhamento da Operação"
      className="fixed inset-0 z-[60] overflow-hidden bg-background select-none"
      onMouseMove={mostrarBotoes}
    >
      <style>{ESTILO_DAS_TRANSICOES}</style>
      {troca && transicao && abas[troca.de] ? (
        <div key={`sai-${abas[troca.de].chave}`} aria-hidden className="absolute inset-0 bg-background" style={animacao(transicao, troca.sentido, "sai")}>
          {pagina(abas[troca.de])}
        </div>
      ) : null}
      <div
        key={`entra-${aba.chave}`}
        className="absolute inset-0 bg-background"
        style={troca && transicao ? animacao(transicao, troca.sentido, "entra") : undefined}
      >
        {pagina(aba)}
      </div>
      <nav
        aria-label="Abas"
        onMouseEnter={() => (sobreOsBotoes.current = true)}
        onMouseLeave={() => {
          sobreOsBotoes.current = false;
          mostrarBotoes();
        }}
        className={`fixed bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-sm bg-gray-800 p-1 shadow-lg transition-opacity duration-300 ${comBotoes ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <button type="button" className={botao} disabled={abas.length < 2} onClick={() => ir(-1)} title="Aba anterior (←)" aria-label="Aba anterior">
          <ChevronLeft className="size-5" />
        </button>
        <span className="px-2 text-sm text-gray-100">
          {k + 1} de {abas.length}
        </span>
        <button type="button" className={botao} disabled={abas.length < 2} onClick={() => ir(1)} title="Próxima aba (→)" aria-label="Próxima aba">
          <ChevronRight className="size-5" />
        </button>
        <span className="mx-1 h-6 w-px bg-gray-600" />
        <button type="button" className={botao} onClick={sair} title="Sair da apresentação (Esc)" aria-label="Sair da apresentação">
          <Minimize2 className="size-4" />
        </button>
      </nav>
    </div>
  );
}
