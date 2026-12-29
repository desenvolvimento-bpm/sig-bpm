"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Menu } from "lucide-react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ListaDeAcoes } from "@/components/ui/lista-de-acoes";
import { podeSair } from "@/lib/alteracoesPendentes";
import { iniciaisMaiusculas } from "@/lib/texto";

import { EtiquetaDoDesenvolvimento } from "./AmbienteDeDesenvolvimento";
import { ControlesDoUsuario } from "./ControlesDoUsuario";

/**
 * A barra do topo (17/12/2026, pedido do Adão: "refaça o cabeçalho de todas as telas", pela montagem Novo Cabeçalho e Rodapé SIG,
 * slide 4): uma linha só, no alto de todas as telas, fixa ao rolar. À esquerda, o caminho da tela (desde 29/12/2026, no fundo da barra, com a seta das listas em amarelo-ouro) — o processo
 * (18/12/2026, pedido do Adão: o botão com o nome dele, que leva à tela inicial do processo), a tela e a aba abertas, cada uma com a
 * lista das outras — e o ícone do Sobre Esta Tela; à direita, as etiquetas — a primeira, o que está aberto no processo (o mês, o
 * cenário, o relatório…); depois, a situação da competência, a versão do cenário… —, os
 * usuários online, as iniciais (o menu do usuário, com as Novidades) e o botão Ações, que abre a lista suspensa com os botões da
 * tela (18/12/2026; o Exportar por último).
 *
 * As partes vêm das telas: as barras de cada processo (EtapasDoMes, BarraDeTelas, BarraDoCenario…) mandam o seletor, as telas e as
 * etiquetas; o CabecalhoDaTela, o título (o caminho das telas sem barra), o Sobre e as ações; o componente Abas, as abas. O que tem
 * estado ou contexto da tela (o seletor, as etiquetas, as ações) entra por portais, nos espaços desta barra; o caminho (as telas e as
 * abas) entra pelo registro e é desenhado aqui.
 */

/**
 * Uma tela da lista do caminho: o link (href) ou o clique (onClick), com o sinal (o número das pendências, o check do finalizado…);
 * `aviso`, o sinal que pede atenção (as pendências, as divergências abertas…): numa tela que não é a aberta, acende o ponto
 * amarelo no caminho.
 */
// Sem ícone (21/12/2026, pedido do Adão: nenhum ícone nas listas de processo e tela); o sinal é só a situação (o check, o alerta),
// logo depois do nome (21/12/2026, pedido do Adão), nas listas e no caminho.
export type TelaNaBarra = { chave: string; rotulo: ReactNode; href?: string; onClick?: () => void; sinal?: ReactNode; aviso?: boolean; dica?: string };
/** Uma aba da lista do caminho: o link (href) ou a troca pelo onMudar do grupo. */
export type AbaNaBarra = { chave: string; rotulo: ReactNode; sinal?: ReactNode; href?: string };
/** O processo da tela (18/12/2026): o nome, como no menu lateral, e a tela inicial dele (sem ela, o nome não é um botão). */
export type ProcessoNaBarra = { nome: string; href?: string };
type GrupoDeTelas = { rotulo: string; telas: TelaNaBarra[]; atual: string; processo?: ProcessoNaBarra };
type GrupoDeAbas = { rotulo: string; abas: AbaNaBarra[]; ativa: string; onMudar?: (chave: string) => void; marcador: HTMLElement | null };

type Registro = {
  /** Fecha a lista suspensa das ações (depois de uma ação escolhida nela). */
  fecharAcoes: () => void;
  /** Abre ou fecha a lista suspensa das ações (28/12/2026: o tour do Sobre Esta Tela a abre para mostrar um botão dela). */
  mostrarAcoes: (aberta: boolean) => void;
  titulo: (id: string, titulo: ReactNode | null) => void;
  telas: (id: string, grupo: GrupoDeTelas | null) => void;
  abas: (id: string, grupo: GrupoDeAbas | null) => void;
};
type Dados = {
  titulos: Array<{ id: string; titulo: ReactNode }>;
  telas: Array<{ id: string } & GrupoDeTelas>;
  abas: Array<{ id: string } & GrupoDeAbas>;
};
/** Os espaços da barra que recebem as partes das telas por portais. */
type Espacos = { seletor: HTMLElement | null; info: HTMLElement | null; etiquetas: HTMLElement | null; salvamento: HTMLElement | null; acoes: HTMLElement | null };

const RegistroDaBarra = createContext<Registro | null>(null);
const EspacosDaBarra = createContext<Espacos | null>(null);

/** Os espaços da barra do topo (nulo fora do layout das telas, como no login). */
export const useEspacosDaBarra = () => useContext(EspacosDaBarra);
/** Abre ou fecha a lista suspensa das ações (o tour do Sobre Esta Tela, para mostrar um botão dela). */
export const useMostrarAcoes = () => useContext(RegistroDaBarra)?.mostrarAcoes;

/** Põe ou troca o item `valor` (pelo id) na lista, mantendo o lugar dele; nulo, tira. */
function trocar<T extends { id: string }>(lista: T[], id: string, valor: Omit<T, "id"> | null): T[] {
  if (valor === null) return lista.some((x) => x.id === id) ? lista.filter((x) => x.id !== id) : lista;
  const k = lista.findIndex((x) => x.id === id);
  const item = { ...valor, id } as T;
  return k < 0 ? [...lista, item] : lista.map((x, i) => (i === k ? item : x));
}

/** Registra um item enquanto o componente está na tela: troca a cada desenho (sem perder o lugar) e sai ao desmontar. */
function useRegistro(tipo: keyof Registro, valor: unknown) {
  const registro = useContext(RegistroDaBarra);
  const id = useId();
  useLayoutEffect(() => {
    (registro?.[tipo] as ((id: string, v: unknown) => void) | undefined)?.(id, valor);
  });
  useLayoutEffect(() => () => (registro?.[tipo] as ((id: string, v: unknown) => void) | undefined)?.(id, null), [registro, tipo, id]);
  return !!registro;
}

/** O título da tela: o caminho das telas sem a barra de um processo (a lista das competências, os Usuários…). */
export function useTituloNaBarra(titulo: ReactNode | null) {
  useRegistro("titulo", titulo);
}

/**
 * As telas do processo (as etapas do mês, as telas do cenário…), no caminho, com a lista delas; com `processo`, o nome dele antes, separado
 * por uma seta (18/12/2026).
 */
export function TelasNaBarra({ rotulo, telas, atual, processo }: GrupoDeTelas) {
  useRegistro("telas", { rotulo, telas, atual, processo });
  return null;
}

/**
 * As abas da tela no caminho (o componente Abas, fora dos modais): devolve o marcador (escondido) que dá a ordem das abas na página
 * (as de fora antes das de dentro) e se elas foram para a barra.
 */
export function useAbasNaBarra(grupo: Omit<GrupoDeAbas, "marcador"> | null): { marcador: ReactNode; naBarra: boolean } {
  const [marcador, setMarcador] = useState<HTMLElement | null>(null);
  const naBarra = useRegistro("abas", grupo ? { ...grupo, marcador } : null) && grupo !== null;
  return { marcador: naBarra ? <span ref={setMarcador} hidden aria-hidden /> : null, naBarra };
}

/**
 * O desenho do que está aberto no processo (18/12/2026, pedidos do Adão: "mude a lista suspensa em amarelo ouro para uma tag, antes das
 * outras" e "Deixe a etiqueta branca com borda cinza, como as outras, e sem a lista suspensa"): uma etiqueta como as outras; para ir a
 * outro mês, cenário ou relatório, o nome do processo, no início do caminho, leva à lista deles.
 */
export const ETIQUETA_DO_SELETOR =
  "inline-flex max-w-72 min-w-0 shrink items-center gap-1 rounded-sm border border-gray-300 bg-white px-1.5 py-px text-xs font-medium whitespace-nowrap text-gray-700 2xl:max-w-md";

/**
 * O que está aberto no processo (o mês, o cenário, o relatório…; 18/12/2026, pedido do Adão), na primeira etiqueta, antes das outras, à
 * direita da barra do topo (ETIQUETA_DO_SELETOR).
 */
export function SeletorNaBarra({ children }: { children: ReactNode }) {
  const espacos = useEspacosDaBarra();
  return espacos?.seletor ? createPortal(children, espacos.seletor) : null;
}

/**
 * As etiquetas da barra (27/10/2026, pedido do Adão; o padrão de todas as barras com etiquetas): a situação do relatório, a da
 * competência, a versão e a marcação do cenário… ficam à direita da barra do topo, antes dos usuários online e do menu do usuário, e
 * não ao lado do nome do relatório, da competência ou do cenário.
 */
export function EtiquetasNaBarra({ children }: { children: ReactNode }) {
  const espacos = useEspacosDaBarra();
  return espacos?.etiquetas ? createPortal(children, espacos.etiquetas) : null;
}

/**
 * A situação do salvamento ("Salvando…", "Salvo às 14:32", "Não Salvo"; 18/12/2026, pedido do Adão: "deve sempre ficar à esquerda do
 * indicador de usuários online"), no espaço dela, entre as etiquetas e os controles do usuário.
 */
export function SalvamentoNaBarra({ children }: { children: ReactNode }) {
  const espacos = useEspacosDaBarra();
  return espacos?.salvamento ? createPortal(children, espacos.salvamento) : null;
}

/** O que mantém a lista aberta ao clicar: as chaves, as caixas, as listas de opções e o que abre outro menu (o Exportar, um submenu). */
const MANTEM_ABERTA = '[aria-haspopup], [role="switch"], [role="checkbox"], [role="combobox"], [data-manter-aberta]';

/**
 * Os botões da tela, na lista suspensa do botão Ações (18/12/2026; o Exportar por último): um embaixo do outro, como itens da lista
 * (ListaDeAcoes), e as caixas de marcar como chaves. A lista fecha depois de uma ação escolhida nela — o clique num botão ou num item
 * de um menu aberto a partir dela —, menos nas chaves, nas listas de opções e no que abre outro menu. O clique chega aqui pela árvore
 * do React, também o dos menus que se abrem fora da lista (os portais deles).
 */
export function AcoesNaBarra({ children }: { children: ReactNode }) {
  const espacos = useEspacosDaBarra();
  const registro = useContext(RegistroDaBarra);
  if (!espacos?.acoes) return null;
  const aoClicar = (e: React.MouseEvent) => {
    const alvo = (e.target as Element).closest?.('button, a, [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
    if (!alvo || alvo.matches(MANTEM_ABERTA) || alvo.closest('[role="dialog"], [role="alertdialog"]')) return;
    registro?.fecharAcoes();
  };
  return createPortal(
    <ListaDeAcoes.Provider value={true}>
      <div className="contents" onClick={aoClicar}>
        {children}
      </div>
    </ListaDeAcoes.Provider>,
    espacos.acoes,
  );
}

/** O ícone do Sobre Esta Tela, logo depois do caminho. */
export function InfoNaBarra({ children }: { children: ReactNode }) {
  const espacos = useEspacosDaBarra();
  return espacos?.info ? createPortal(children, espacos.info) : null;
}

/**
 * A estrutura da barra: o registro e os espaços, com a barra no alto e as telas embaixo. As telas (`children`) não se redesenham
 * quando a barra muda: o registro é o mesmo objeto sempre, e só a barra lê os dados.
 */
export function EstruturaDaBarra({ children }: { children: ReactNode }) {
  const [dados, setDados] = useState<Dados>({ titulos: [], telas: [], abas: [] });
  // A lista suspensa das ações: aberta pelo botão Ações.
  const [aberta, setAberta] = useState(false);
  // Outra tela fecha a lista suspensa (aqui, com o estado dela: mudar o estado de outro componente durante a renderização dá o aviso
  // do React "Cannot update a component while rendering a different component", 21/12/2026).
  const pathname = usePathname();
  const [rota, setRota] = useState(pathname);
  if (rota !== pathname) {
    setRota(pathname);
    setAberta(false);
  }
  const [espacos, setEspacos] = useState<Espacos>({ seletor: null, info: null, etiquetas: null, salvamento: null, acoes: null });
  const registro = useMemo<Registro>(
    () => ({
      fecharAcoes: () => setAberta(false),
      mostrarAcoes: (a) => setAberta(a),
      titulo: (id, titulo) => setDados((d) => ({ ...d, titulos: trocar(d.titulos, id, titulo === null ? null : { titulo }) })),
      telas: (id, grupo) => setDados((d) => ({ ...d, telas: trocar(d.telas, id, grupo) })),
      abas: (id, grupo) => setDados((d) => ({ ...d, abas: trocar(d.abas, id, grupo) })),
    }),
    [],
  );
  const definir = useCallback((nome: keyof Espacos, el: HTMLElement | null) => setEspacos((e) => (e[nome] === el ? e : { ...e, [nome]: el })), []);
  return (
    <RegistroDaBarra.Provider value={registro}>
      <EspacosDaBarra.Provider value={espacos}>
        <BarraDoTopo dados={dados} definir={definir} aberta={aberta} setAberta={setAberta} />
        {children}
      </EspacosDaBarra.Provider>
    </RegistroDaBarra.Provider>
  );
}

/** As abas na ordem da página: as de fora (as do endereço, no CabecalhoDaTela) antes das de dentro (a aba de uma aba). */
function naOrdem(abas: Dados["abas"]) {
  return [...abas].sort((a, b) => (a.marcador && b.marcador ? (a.marcador.compareDocumentPosition(b.marcador) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1) : 0));
}

/** O que está no alto e passa por cima da lista suspensa sem fechá-la: o tour do Sobre Esta Tela, os menus, as listas e os modais abertos a partir dela. */
const POR_CIMA = '[data-tour-da-tela], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="dropdown-menu-content"], [data-slot="select-content"], [data-slot="popover-content"], [data-slot="sheet-content"]';

const SEGMENTO = "inline-flex min-w-0 items-center gap-1 rounded-sm px-2 py-1 whitespace-nowrap";

/** A seta para baixo das listas do caminho (a das telas e a das abas), num quadrinho amarelo-ouro (29/12/2026, pedido do Adão). */
function SetaDaLista() {
  return (
    <span aria-hidden className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm bg-bpm-primary text-black">
      <ChevronDown className="size-3.5" />
    </span>
  );
}

function BarraDoTopo({
  dados,
  definir,
  aberta,
  setAberta,
}: {
  dados: Dados;
  definir: (nome: keyof Espacos, el: HTMLElement | null) => void;
  aberta: boolean;
  setAberta: (a: boolean | ((x: boolean) => boolean)) => void;
}) {
  const router = useRouter();
  const fixa = useRef<HTMLDivElement>(null);
  const [presa, setPresa] = useState(false);
  // Sem nenhum botão na tela, o botão Ações não aparece.
  const [semAcoes, setSemAcoes] = useState(true);
  const espacoDasAcoes = useRef<HTMLDivElement | null>(null);
  const suspensa = useRef<HTMLDivElement>(null);
  const botaoAcoes = useRef<HTMLButtonElement>(null);
  // As refs dos espaços, estáveis (uma ref nova a cada desenho mandaria nulo e o elemento de novo, sem parar).
  const prenderSeletor = useCallback((el: HTMLDivElement | null) => definir("seletor", el), [definir]);
  const prenderInfo = useCallback((el: HTMLDivElement | null) => definir("info", el), [definir]);
  const prenderEtiquetas = useCallback((el: HTMLDivElement | null) => definir("etiquetas", el), [definir]);
  const prenderSalvamento = useCallback((el: HTMLDivElement | null) => definir("salvamento", el), [definir]);

  // A altura da parte fixa vai para --topo-tabela: os rótulos das tabelas e o menu da edição dos slides param logo abaixo dela.
  useEffect(() => {
    const el = fixa.current;
    const area = el?.closest<HTMLElement>('[data-slot="sidebar-inset"]');
    if (!el || !area) return;
    const mede = () => area.style.setProperty("--topo-tabela", `${el.offsetHeight}px`);
    const observador = new ResizeObserver(mede);
    observador.observe(el);
    mede();
    // A sombra embaixo só com a tela rolada (o conteúdo passando por baixo).
    const rolou = () => setPresa(window.scrollY > 0);
    window.addEventListener("scroll", rolou, { passive: true });
    rolou();
    return () => {
      observador.disconnect();
      window.removeEventListener("scroll", rolou);
      area.style.removeProperty("--topo-tabela");
    };
  }, []);

  // O botão Ações só com algum botão na lista suspensa (as telas sem ações não o mostram).
  const prenderAcoes = useCallback(
    (el: HTMLDivElement | null) => {
      espacoDasAcoes.current = el;
      definir("acoes", el);
    },
    [definir],
  );
  useEffect(() => {
    const el = espacoDasAcoes.current;
    if (!el) return;
    // Vazia: sem nenhum controle nem texto (o envoltório da lista fica sempre).
    const conferir = () => setSemAcoes(!el.querySelector('button, a[href], select, input:not([type="file"]):not([type="hidden"]), [role="switch"]') && !el.textContent?.trim());
    const observador = new MutationObserver(conferir);
    observador.observe(el, { childList: true, subtree: true, characterData: true });
    conferir();
    return () => observador.disconnect();
  }, []);

  // Fecha com um clique fora dela (menos nos menus, nas listas e nos modais abertos a partir dela) e com o Esc (sem menu aberto).
  useEffect(() => {
    if (!aberta) return;
    const aoApertar = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      if (!alvo || suspensa.current?.contains(alvo) || botaoAcoes.current?.contains(alvo) || alvo.closest?.(POR_CIMA)) return;
      setAberta(false);
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(POR_CIMA)) return;
      setAberta(false);
      botaoAcoes.current?.focus();
    };
    document.addEventListener("pointerdown", aoApertar, true);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("pointerdown", aoApertar, true);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberta, setAberta]);

  // Sem botões na tela, a lista suspensa fica fechada.
  const suspensaAberta = aberta && !semAcoes;
  const grupoDeTelas = dados.telas.at(-1);
  // A tela única com o nome do processo (o Acompanhamento dos Gastos, 21/12/2026) não se repete no caminho: só o processo.
  const telaRepeteOProcesso =
    !!grupoDeTelas?.processo?.nome && grupoDeTelas.telas.length <= 1 && grupoDeTelas.telas[0]?.rotulo === grupoDeTelas.processo.nome;
  const titulo = dados.titulos.at(-1)?.titulo;
  const abas = naOrdem(dados.abas);
  const temCaminho = !!grupoDeTelas || (titulo !== undefined && titulo !== null && titulo !== "") || abas.length > 0;
  const ir = (t: { href?: string; onClick?: () => void }) => {
    if (t.onClick) t.onClick();
    else if (t.href && podeSair()) router.push(t.href);
  };

  return (
    // A parte fixa (sticky) no alto, na camada 40: os rótulos fixos das tabelas (30) passam por baixo; os menus e os modais (50), por cima.
    <div
      ref={fixa}
      className={`sticky top-0 z-40 -mx-4 -mt-4 -mb-2 bg-[color-mix(in_srgb,var(--muted)_30%,var(--background))] px-4 pt-4 pb-2 md:-mx-6 md:-mt-6 md:px-6 md:pt-6 ${
        presa ? "shadow-md" : ""
      }`}
    >
      <div data-tour="barra-do-topo" className="relative flex min-h-[2.375rem] min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-sm border border-gray-200 bg-white py-1 pl-2">
        {/* No celular, o menu lateral se abre por aqui (no computador, pelo botão no alto do menu). */}
        <SidebarTrigger className="md:hidden" />
        {/*
          A etiqueta da base (Desenvolvimento, Teste, Novo Cabeçalho…; 18/12/2026, pedido do Adão: no centro da barra do topo); em telas
          estreitas, no início dela, para não cobrir o caminho nem as etiquetas.
        */}
        <div className="lg:hidden">
          <EtiquetaDoDesenvolvimento />
        </div>
        <div className="absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 lg:block">
          <EtiquetaDoDesenvolvimento />
        </div>
        {temCaminho ? (
          // O caminho no fundo da barra, em cinza-escuro e sem negrito (29/12/2026, pedidos do Adão; antes, numa etiqueta preta), com a seta das
          // listas em amarelo-ouro.
          <nav aria-label="Caminho da tela" data-tour="caminho-da-tela" className="flex min-w-0 items-center gap-0.5 rounded-sm px-0.5 py-0.5 text-sm font-normal text-gray-700">
            {/* O processo (18/12/2026, pedido do Adão: no lugar do seletor em amarelo-ouro), antes das telas, separado por uma seta. */}
            {grupoDeTelas?.processo?.nome ? (
              <>
                {grupoDeTelas.processo.href ? (
                  <button type="button" className={`${SEGMENTO} hover:bg-gray-100`} title={`Ir para a tela inicial de ${grupoDeTelas.processo.nome}`} onClick={() => ir({ href: grupoDeTelas.processo!.href })}>
                    {grupoDeTelas.processo.nome}
                  </button>
                ) : (
                  <span className={SEGMENTO}>{grupoDeTelas.processo.nome}</span>
                )}
                {telaRepeteOProcesso && !abas.length ? null : <ChevronRight aria-hidden className="size-3.5 shrink-0 text-gray-400" />}
              </>
            ) : null}
            {telaRepeteOProcesso ? null : grupoDeTelas ? <SegmentoDasTelas grupo={grupoDeTelas} ir={ir} /> : <span className={SEGMENTO}>{titulo}</span>}
            {abas.map((g, i) => (
              <Fragment key={g.id}>
                {telaRepeteOProcesso && i === 0 ? null : <ChevronRight aria-hidden className="size-3.5 shrink-0 text-gray-400" />}
                <SegmentoDasAbas grupo={g} ir={ir} />
              </Fragment>
            ))}
          </nav>
        ) : null}
        <div ref={prenderInfo} className="flex shrink-0 items-center empty:hidden" />
        <div className="ml-auto flex shrink-0 items-center gap-2 self-stretch">
          {/* O que está aberto no processo é a primeira das etiquetas (18/12/2026). */}
          <div data-tour="etiquetas-da-barra" className="flex min-w-0 items-center gap-2">
            <div ref={prenderSeletor} className="flex min-w-0 items-center empty:hidden" />
            <div ref={prenderEtiquetas} className="flex items-center gap-2 empty:hidden" />
          </div>
          {/* O "Salvo" sempre logo à esquerda dos usuários online (18/12/2026). */}
          <div ref={prenderSalvamento} className="flex items-center empty:hidden" />
          <ControlesDoUsuario />
          {/* O botão Ações (a lista suspensa): no fim da barra, encostado na borda dela, na altura toda. */}
          {semAcoes ? (
            <span className="w-1" />
          ) : (
            <button
              ref={botaoAcoes}
              type="button"
              data-tour="acoes-da-tela"
              aria-expanded={suspensaAberta}
              aria-controls="lista-suspensa-de-acoes"
              // Só o ícone, no fundo amarelo-ouro (29/12/2026, pedido do Adão): o nome Ações fica no balão e no nome acessível.
              aria-label="Ações"
              title={suspensaAberta ? "Ações: fechar a lista" : "Ações: os botões desta tela"}
              onClick={() => setAberta((a) => !a)}
              className={`-my-1 inline-flex items-center self-stretch rounded-r-sm px-3 text-black ${suspensaAberta ? "bg-bpm-primary-hover" : "bg-bpm-primary hover:bg-bpm-primary-hover"}`}
            >
              <Menu className="size-5" strokeWidth={2.5} />
            </button>
          )}
        </div>
        {/*
          A lista suspensa das ações (18/12/2026, pedido do Adão; antes, uma barra com os botões numa linha): os botões da tela um embaixo
          do outro, logo abaixo do botão Ações, alinhada à direita. Fechada, continua montada (escondida): os modais abertos pelos botões
          dela não se perdem.
        */}
        <div
          ref={suspensa}
          id="lista-suspensa-de-acoes"
          role="group"
          aria-label="Ações da tela"
          hidden={!suspensaAberta}
          // A largura e o desenho do menu do usuário (18/12/2026, pedido do Adão): 18 rem, cantos, sombra e contorno dos menus.
          className="absolute top-[calc(100%+0.375rem)] right-0 z-50 max-h-[calc(100dvh-7rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
        >
          <div ref={prenderAcoes} className="lista-de-acoes flex flex-col items-stretch" />
        </div>
      </div>
    </div>
  );
}

/**
 * A primeira parte do caminho: a tela aberta, com a lista das telas do processo (e um ponto amarelo se outra tem um aviso). Nas listas, a tela e a
 * aba abertas ficam em cinza-escuro (29/12/2026, pedido do Adão; antes, em preto); no tema Escuro, claras (a escala de cinzas se inverte).
 */
function SegmentoDasTelas({ grupo, ir }: { grupo: GrupoDeTelas; ir: (t: TelaNaBarra) => void }) {
  const atual = grupo.telas.find((t) => t.chave === grupo.atual);
  const comAviso = grupo.telas.filter((t) => t.chave !== grupo.atual && t.aviso).length;
  if (grupo.telas.length <= 1)
    return (
      <span className={SEGMENTO} title={atual?.dica}>
        {atual?.rotulo}
        {atual?.sinal}
      </span>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button type="button" className={`${SEGMENTO} hover:bg-gray-100`} title={`${grupo.rotulo}: clique para ir a outra`}>
            <span className="truncate">{atual?.rotulo ?? grupo.rotulo}</span>
            {atual?.sinal}
            {comAviso ? <span className="bg-bpm-primary size-1.5 shrink-0 rounded-full" title={`Outras telas com avisos: ${comAviso}`} /> : null}
            <SetaDaLista />
          </button>
        }
      />
      <DropdownMenuContent align="start" className="max-h-[70vh] w-auto min-w-56 overflow-y-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">{grupo.rotulo}</DropdownMenuLabel>
          {grupo.telas.map((t) => (
            <DropdownMenuItem key={t.chave} title={t.dica} onClick={() => ir(t)} className={`whitespace-nowrap ${t.chave === grupo.atual ? "bg-gray-800 font-bold text-white focus:bg-gray-800 focus:text-white" : ""}`}>
              {t.rotulo}
              {t.sinal ? <span className="flex items-center">{t.sinal}</span> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Uma parte do caminho com as abas: a aberta, com a lista das abas da tela. */
function SegmentoDasAbas({ grupo, ir }: { grupo: GrupoDeAbas; ir: (t: { href?: string; onClick?: () => void }) => void }) {
  const nome = (r: ReactNode) => (typeof r === "string" ? iniciaisMaiusculas(r) : r);
  const atual = grupo.abas.find((a) => a.chave === grupo.ativa);
  const trocarPara = (a: AbaNaBarra) => (a.href ? ir({ href: a.href }) : grupo.onMudar?.(a.chave));
  if (grupo.abas.length <= 1)
    return (
      <span className={SEGMENTO} data-segmento="abas">
        {nome(atual?.rotulo)}
        {atual?.sinal}
      </span>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button type="button" data-segmento="abas" className={`${SEGMENTO} hover:bg-gray-100`} title={`${grupo.rotulo}: clique para ir a outra aba`}>
            <span className="truncate">{atual ? nome(atual.rotulo) : grupo.rotulo}</span>
            {atual?.sinal}
            <SetaDaLista />
          </button>
        }
      />
      <DropdownMenuContent align="start" className="max-h-[70vh] w-auto min-w-48 overflow-y-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">{grupo.rotulo}</DropdownMenuLabel>
          {grupo.abas.map((a) => (
            <DropdownMenuItem key={a.chave} onClick={() => trocarPara(a)} className={`whitespace-nowrap ${a.chave === grupo.ativa ? "bg-gray-800 font-bold text-white focus:bg-gray-800 focus:text-white" : ""}`}>
              {nome(a.rotulo)}
              {a.sinal ? <span className="flex items-center">{a.sinal}</span> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
