"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { botaoPrimario } from "@/app/cenarios/components/CenarioDialog";

/**
 * A Introdução ao SIG (21/10/2026; o arquivo "Apresentação SIG"), aberta pelo menu do usuário: um tour em etapas, num
 * modelo único que se sobrepõe à tela atual. As etapas com `alvo` destacam a parte da tela (o seletor, em geral um
 * data-tour nos componentes comuns: o menu lateral e as partes da barra do topo — o seletor, o caminho, o Sobre, as etiquetas, o menu do
 * usuário e as ações);
 * quando a tela atual não tem a parte (ou ela está escondida, como o menu lateral no celular), a etapa aparece no centro,
 * com o aviso `semAlvo`. Assim o tour vale em qualquer tela, sem depender de nenhuma.
 */
type Etapa = { titulo: string; texto: ReactNode; alvo?: string; semAlvo?: string };

const ETAPAS: Etapa[] = [
  {
    titulo: "Introdução ao SIG",
    texto: (
      <p>
        O SIG (Sistemas de Informações Gerenciais) é uma metodologia que centraliza e padroniza as informações e os relatórios
        fornecidos pela Controladoria, com o intuito de instrumentalizar a inteligência da empresa. O SIG da BPM era operado de
        forma caseira, via Excel, e agora, com o advento da IA, passa a ser uma ferramenta web, com recursos e acessibilidade
        superiores.
      </p>
    ),
  },
  {
    titulo: "Layout",
    texto: (
      <p>
        O SIG tem uma estrutura padronizada, voltada à facilidade da operação, que agrupa as atividades de um processo na mesma
        tela. Além disso, as telas seguem padrões que aproveitam o espaço útil dos cabeçalhos, pensando na horizontalidade dos
        monitores. As próximas etapas mostram cada parte na tela em que você está.
      </p>
    ),
  },
  {
    titulo: "Menu Lateral (Processos)",
    alvo: '[data-slot="sidebar-container"]',
    texto: (
      <>
        <p>
          À esquerda, no menu lateral, estão todos os processos já desenvolvidos no SIG, agrupados por finalidade. Recolhido, ele mostra só os ícones
          (o nome aparece ao parar o mouse em cima); aberto, passa por cima da tela, que não muda de tamanho.
        </p>
        <p>No pé do menu fica a versão do SIG em uso: o segundo número sobe nas publicações com novidades, e o terceiro, nas só de correções. O que cada versão trouxe está nas Novidades.</p>
      </>
    ),
    semAlvo: "O menu lateral está escondido nesta largura de tela: use o botão do menu, no início da barra do topo, para abri-lo.",
  },
  {
    titulo: "Telas (Atividades dos Processos)",
    texto: (
      <>
        <p>As telas têm a estrutura padronizada, com a barra do topo numa linha só, que as próximas etapas destacam:</p>
        <ol className="list-decimal space-y-0.5 pl-5">
          <li>o botão do menu;</li>
          <li>o caminho da tela, com o processo e a tela e a aba abertas;</li>
          <li>o “Sobre Esta Tela” e o “Como Usar Esta Tela”;</li>
          <li>as etiquetas, a primeira com o que está aberto no processo;</li>
          <li>o menu do usuário;</li>
          <li>o botão Ações, com a lista dos botões da tela.</li>
        </ol>
        <p>Abaixo da barra fica a parte prática do SIG: a visualização e o tratamento das informações.</p>
      </>
    ),
  },
  {
    titulo: "(1) Botão do Menu",
    alvo: '[data-tour="botao-do-menu"]',
    texto: (
      <p>
        No alto do menu lateral, a seta para a direita abre o menu por cima da tela; a seta para a esquerda, à direita do nome do SIG, o recolhe. O
        menu também se recolhe ao clicar num processo, fora dele ou no Esc, e o SIG abre sempre com ele recolhido.
      </p>
    ),
  },
  {
    titulo: "(2) Caminho da Tela",
    alvo: '[data-tour="caminho-da-tela"]',
    texto: (
      <p>
        Na etiqueta preta, o processo (nos processos com mais de uma tela; clique nele para voltar à tela inicial do processo, como a lista dos
        meses do Fechamento Mensal ou a dos cenários), a tela aberta e, depois da seta, a aba aberta. Clique no nome da tela para ver a lista das
        telas do processo (as etapas do mês, as telas de um cenário, as abas de um Relatório Executivo…; um ponto amarelo avisa que outra tela tem
        um aviso, como as pendências da classificação) e no nome da aba para ver a lista das abas da tela.
      </p>
    ),
    semAlvo: "Nesta tela, o caminho fica escondido.",
  },
  {
    titulo: "(3) Sobre Esta Tela",
    alvo: '[data-tour="sobre-da-tela"]',
    texto: (
      <p>
        O ícone de informação, logo depois do caminho, abre o “Sobre Esta Tela” (o que a tela faz e de onde vêm os dados) e o “Como Usar Esta Tela”
        (os passos, com os nomes dos botões e das abas).
      </p>
    ),
    semAlvo: "Esta tela não tem o Sobre Esta Tela.",
  },
  {
    titulo: "(4) Etiquetas",
    alvo: '[data-tour="etiquetas-da-barra"]',
    texto: (
      <p>
        À direita da barra do topo, as etiquetas. A primeira é o que está aberto no processo: o mês no Fechamento Mensal, o cenário, o
        relatório, o painel, o comparativo… (para abrir outro, clique no nome do processo, no início do caminho). Depois dela, a situação da
        competência, a versão e a marcação de um cenário, a situação de um relatório, o exercício dos cadastros…
      </p>
    ),
    semAlvo: "Esta tela não tem etiquetas: elas aparecem à direita da barra do topo, antes do menu do usuário.",
  },
  {
    titulo: "(5) Menu do Usuário",
    alvo: '[data-tour="menu-do-usuario"]',
    texto: (
      <p>
        Abre nas suas iniciais, perto do fim da barra do topo: o seu nome e o seu perfil; quatro listas, em que a opção escolhida, no retângulo, abre a
        lista das outras: a Tela Inicial (o processo que o SIG abre ao entrar), o Tema (Padrão, Claro ou Escuro), a Acessibilidade (as cores dos
        destaques: vermelho, amarelo e verde, ou, no Daltonismo, azul no lugar do verde) e o Zoom (Menor, Padrão ou Máximo); as Novidades (as
        atualizações do SIG nas telas que você acessa, por dia, processo e tela; com alguma ainda não vista, um sino balança antes das iniciais),
        Trocar Senha, Sair e esta Introdução ao SIG, para revê-la quando quiser. Para o Administrador, antes do sino, quantos usuários estão online
        (os nomes aparecem ao parar o mouse em cima).
      </p>
    ),
  },
  {
    titulo: "(6) Ações",
    alvo: '[data-tour="acoes-da-tela"]',
    texto: (
      <p>
        O botão Ações, no fim da barra do topo, abre a lista de ações, logo abaixo dele, com os botões da tela, um embaixo do outro: filtros,
        gravar, adicionar… e o Exportar, por último; as opções de ligar e desligar são chaves. A lista fecha depois de escolher uma ação, com
        outro clique em Ações, com o Esc ou com um clique fora dela. Ao rolar a tela para baixo, a barra do topo continua no alto, assim como
        os rótulos das tabelas, quando houver.
      </p>
    ),
    semAlvo: "Esta tela não tem botões de ação. Nas que têm, o botão Ações, no fim da barra do topo, abre a lista com eles.",
  },
  {
    titulo: "Bom Trabalho",
    texto: (
      <p>
        Esta é a estrutura de todas as telas do SIG. Para rever esta introdução, abra o menu do usuário, nas suas iniciais, na barra
        do topo, e escolha “Introdução ao SIG”.
      </p>
    ),
  },
];

/** A primeira parte visível da tela que casa com o seletor (com tamanho e sem estar escondida). */
function parteVisivel(seletor: string): HTMLElement | null {
  for (const e of document.querySelectorAll<HTMLElement>(seletor)) {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden") return e;
  }
  return null;
}

const FOLGA = 6;
const MARGEM = 16;
const LARGURA = 520;

/** O lugar do quadro: embaixo, em cima, à direita ou à esquerda do destaque, no primeiro que couber; senão, no centro. */
function lugarDoQuadro(r: DOMRect | null, altura: number): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const largura = Math.min(LARGURA, vw - 2 * MARGEM);
  const centro: CSSProperties = { left: (vw - largura) / 2, top: Math.max(MARGEM, (vh - altura) / 2), width: largura };
  if (!r) return centro;
  const x = Math.min(Math.max(MARGEM, r.left + r.width / 2 - largura / 2), vw - largura - MARGEM);
  const y = Math.min(Math.max(MARGEM, r.top + r.height / 2 - altura / 2), vh - altura - MARGEM);
  if (r.bottom + FOLGA + 12 + altura <= vh - MARGEM) return { left: x, top: r.bottom + FOLGA + 12, width: largura };
  if (r.top - FOLGA - 12 - altura >= MARGEM) return { left: x, top: r.top - FOLGA - 12 - altura, width: largura };
  if (r.right + FOLGA + 12 + largura <= vw - MARGEM) return { left: r.right + FOLGA + 12, top: y, width: largura };
  if (r.left - FOLGA - 12 - largura >= MARGEM) return { left: r.left - FOLGA - 12 - largura, top: y, width: largura };
  return centro;
}

/**
 * Aberta ou não: o menu do usuário (no cabeçalho) abre, e o layout desenha o tour fora da área da tela, ao lado do menu
 * lateral, para o escurecimento cobrir os dois.
 */
let aberta = false;
const ouvintes = new Set<() => void>();
const mudar = (v: boolean) => {
  aberta = v;
  ouvintes.forEach((o) => o());
};
export const abrirIntroducao = () => mudar(true);

/** O tour, quando aberto pelo menu do usuário (no ProtectedLayout). */
export function IntroducaoDoLayout() {
  const aberto = useSyncExternalStore(
    (o) => {
      ouvintes.add(o);
      return () => ouvintes.delete(o);
    },
    () => aberta,
    () => false,
  );
  return aberto ? <IntroducaoAoSig onEncerrar={() => mudar(false)} /> : null;
}

function IntroducaoAoSig({ onEncerrar }: { onEncerrar: () => void }) {
  const [n, setN] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [alturaDoQuadro, setAlturaDoQuadro] = useState(320);
  const quadro = useRef<HTMLDivElement>(null);
  const etapa = ETAPAS[n];
  const ultima = n === ETAPAS.length - 1;

  // A parte da etapa: rola até ela (se preciso) e mede; sem ela, o quadro vai para o centro.
  const medir = useCallback(() => {
    const e = etapa.alvo ? parteVisivel(etapa.alvo) : null;
    setRect(e ? e.getBoundingClientRect() : null);
  }, [etapa.alvo]);
  useLayoutEffect(() => {
    const e = etapa.alvo ? parteVisivel(etapa.alvo) : null;
    e?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const quadroDaTela = requestAnimationFrame(medir);
    return () => cancelAnimationFrame(quadroDaTela);
  }, [etapa.alvo, medir]);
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
  const proximo = useCallback(() => setN((x) => Math.min(ETAPAS.length - 1, x + 1)), []);
  // O teclado: as setas trocam de etapa e o Esc encerra.
  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onEncerrar();
      } else if (ev.key === "ArrowRight") proximo();
      else if (ev.key === "ArrowLeft") anterior();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [anterior, proximo, onEncerrar]);

  const semParte = !!etapa.alvo && !rect;
  return (
    // Fixo sobre a tela, acima de tudo (camada 60; os modais e os menus ficam na 50), bloqueando os cliques por baixo.
    <div className="fixed inset-0 z-[60]">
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
        aria-labelledby="introducao-titulo"
        tabIndex={-1}
        className="absolute flex max-h-[calc(100vh-2rem)] flex-col rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white text-sm text-gray-700 shadow-xl outline-none"
        style={lugarDoQuadro(rect, alturaDoQuadro)}
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 pt-3 pb-2">
          <div className="min-w-0">
            <p className="text-xs text-gray-500">
              Introdução ao SIG · Etapa {n + 1} de {ETAPAS.length}
            </p>
            <h2 id="introducao-titulo" className="text-base font-bold text-gray-900">
              {etapa.titulo}
            </h2>
          </div>
          <button type="button" onClick={onEncerrar} aria-label="Encerrar a introdução" title="Encerrar" className="rounded-sm p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900">
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 space-y-2 overflow-y-auto px-4 py-3 leading-relaxed">
          {etapa.texto}
          {semParte && etapa.semAlvo ? <p className="rounded-sm bg-gray-100 px-2 py-1.5 text-xs text-gray-600">{etapa.semAlvo}</p> : null}
        </div>
        {/* O andamento: um traço por etapa, a atual em amarelo-ouro. */}
        <div className="flex gap-1 px-4" aria-hidden>
          {ETAPAS.map((_, i) => (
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
            <Button type="button" className={botaoPrimario} onClick={proximo} disabled={ultima}>
              Próximo
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
