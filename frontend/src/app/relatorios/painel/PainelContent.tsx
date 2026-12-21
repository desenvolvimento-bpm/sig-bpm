"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { usePermissions } from "@/context/PermissionContext";
import { useAcessibilidade } from "@/lib/acessibilidade";

import { MESES } from "../../competencias/[anoMes]/utils/formatacao";

import { ConfigurarGraficos } from "../components/ConfigurarGraficos";
import { ExportarRelatorio } from "../components/ExportarRelatorio";
import { BotaoRecolherGrupo, useGrupoRecolhido } from "./GrupoRecolhivel";
import { ExportarVariacoes, VisaoVariacoes } from "./VisaoVariacoes";
import { CopiarComoImagem } from "../components/CopiarComoImagem";
import { SeletorComparaCom, useComparaCom } from "../components/ComparaCom";
import type { CenarioDoProva } from "../components/cenariosDoProva";
import { MiniGrafico } from "../components/MiniGrafico";
import { BotaoDaMetodologia } from "./MetodologiaDoCard";
import {
  LegendaRealizadoOrcado,
  Quadradinho,
  SeletorRotulos,
  SeletorTipoGrafico,
  useRotulosDosValores,
  RotulosDoGrafico,
  useRotulosDoGrafico,
  useTipoGrafico,
  type TipoGrafico,
} from "../components/GraficoRealizadoOrcado";
import { Seletor, useExercicios } from "../components/SeletorPeriodo";
import { valor as valorDoIndicador, valorCurto as valorCurtoDoIndicador } from "../indicadores/TabelaIndicadores";
import {
  fatorDaEscalaDa,
  mensagemDeErro,
  relatoriosService,
  TIPOS_DE_INDICADOR,
  TIPOS_NOS_PAINEIS,
  type BlocoPainel,
  type FormatoPainel,
  type Indicador,
  type Indicadores,
  type ItemPainel,
  type MarcacaoComparavel,
  type Painel,
  type QuadroPainel,
  type TipoDeIndicador,
} from "../services/relatoriosService";

const numero = (casas: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas, signDisplay: "negative" });
const n0 = numero(0);
const n1 = numero(1);
const n2 = numero(2);

/** R$ com o sinal antes do símbolo (-R$ 381,2K), como nas demais telas. */
const moeda = (v: number, texto: (x: number) => string) => `${v < 0 ? "-" : ""}R$ ${texto(Math.abs(v))}`;

/** Os formatos dos valores do painel, como na planilha: R$ em milhões (M) ou milhares (K), volumes, percentuais e R$/m³. */
function formatar(v: number | null, f: FormatoPainel) {
  if (v === null) return "—";
  switch (f) {
    case "MILHOES":
      return moeda(v, (x) => `${n1.format(x / 1e6)}M`);
    case "MILHARES":
      return moeda(v, (x) => `${n1.format(x / 1e3)}K`);
    case "M3":
      return `${n0.format(v)} m³`;
    case "PISTAS":
      return `${n0.format(v)} pst`;
    case "PCT":
      return `${n1.format(v * 100)}%`;
    case "PCT_RL":
      return `${n1.format(v * 100)}%/RL`;
    case "RS_M3":
      return moeda(v, (x) => `${n0.format(x)}/m³`);
  }
}

/** O valor como o card mostra (11/11/2026: o Testar dos cadastros do Painel de Bordo). */
export const formatarValorDoPainel = formatar;

/**
 * O valor sem a unidade (13/10/2026: os rótulos e a escala dos gráficos), com as mesmas casas de `formatar`: os
 * milhões e os milhares sem o R$ e sem o M/K, os percentuais sem o %, os volumes sem o m³/pst, o R$/m³ sem o R$.
 */
function formatarCurto(v: number | null, f: FormatoPainel) {
  if (v === null) return "—";
  switch (f) {
    case "MILHOES":
      return n1.format(v / 1e6);
    case "MILHARES":
      return n1.format(v / 1e3);
    case "M3":
    case "PISTAS":
    case "RS_M3":
      return n0.format(v);
    case "PCT":
    case "PCT_RL":
      return n1.format(v * 100);
  }
}

/**
 * A unidade de cada formato (21/10/2026), no rótulo do Atual e do Acumulado: os valores dos cards vão sem ela. O espaço
 * inquebrável não parte "R$ M" em duas linhas.
 */
const UNIDADE_DO_FORMATO: Record<FormatoPainel, string> = {
  MILHOES: "R$ M",
  MILHARES: "R$ K",
  M3: "m³",
  PISTAS: "pst",
  PCT: "%",
  PCT_RL: "%/RL",
  RS_M3: "R$/m³",
};

/**
 * A formatação de um card (22/10/2026): a unidade (no rótulo do Atual e do Acumulado), o valor com e sem a unidade e o
 * fator da escala dos gráficos — a do formato do item do painel ou, nos cards de Indicadores dos Relatórios Executivos, a
 * do indicador.
 */
export type FormatacaoDoCard = { unidade: string; formatar: (v: number | null) => string; formatarCurto: (v: number | null) => string; fatorDaEscala: number };

/** O fator da escala dos gráficos de cada formato (19/10/2026): a unidade em que as marcas práticas se escolhem. */
const fatorDaEscala = (f: FormatoPainel) => (f === "MILHOES" ? 1e-6 : f === "MILHARES" ? 1e-3 : f === "PCT" || f === "PCT_RL" ? 100 : 1);
const formatacaoDo = (f: FormatoPainel): FormatacaoDoCard => ({ unidade: UNIDADE_DO_FORMATO[f], formatar: (v) => formatar(v, f), formatarCurto: (v) => formatarCurto(v, f), fatorDaEscala: fatorDaEscala(f) });

const desvio = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${n1.format(v * 100)}%`);

/**
 * As cores do sinal (lista Cores, 11/10/2026): Padrão, verde, amarelo e vermelho; Daltonismo (a Acessibilidade do menu
 * do usuário, 16/10/2026), com azul no lugar do verde (melhor que o orçado). Desde 21/10/2026, o destaque do desvio é
 * cinza (claro ou escuro, conforme o tema), e a cor do sinal fica na faixa à direita dele e no ícone (antes, o destaque
 * todo na cor forte, com o texto em branco). O valor guardado continua "daltonismo", para manter a escolha já feita.
 */
export type Cores = "padrao" | "daltonismo";
// O rótulo curto é o da legenda (21/10/2026); o texto completo ("Melhor que o Orçado"), o das dicas.
const SINAIS = {
  padrao: {
    1: { cor: "var(--color-green-600)", texto: "Melhor que o", rotulo: "Melhor" },
    0: { cor: "var(--color-yellow-500)", texto: "Até 5% do", rotulo: "Até 5% Var." },
    [-1]: { cor: "var(--color-red-600)", texto: "Pior que o", rotulo: "Pior" },
  },
  daltonismo: {
    1: { cor: "var(--color-blue-600)", texto: "Melhor que o", rotulo: "Melhor" },
    0: { cor: "var(--color-yellow-500)", texto: "Até 5% do", rotulo: "Até 5% Var." },
    [-1]: { cor: "var(--color-red-600)", texto: "Pior que o", rotulo: "Pior" },
  },
} as const;
const CoresDoPainel = createContext<Cores>("padrao");
/** Os sinais com o texto completo: "Melhor que o Orçado" (ou "… o Comparado", nos cenários). */
function useSinais() {
  const base = SINAIS[useContext(CoresDoPainel)];
  const { orcado } = useRotulosDoGrafico();
  return { 1: { ...base[1], texto: `${base[1].texto} ${orcado}` }, 0: { ...base[0], texto: `${base[0].texto} ${orcado}` }, [-1]: { ...base[-1], texto: `${base[-1].texto} ${orcado}` } } as const;
}

/**
 * O ícone do sinal (21/10/2026), na cor dele (melhor, até 5% ou pior). A forma (23/11/2026, pedido do Adão) é a da direção do valor,
 * qualquer que seja o comportamento do card: ▲ o realizado maior que o comparado, ▼ menor e ■ igual (ou sem comparado); na legenda,
 * só o quadrado na cor. Em SVG, para sair no Copiar como Imagem.
 */
function IconeDoSinal({ s, direcao, titulo }: { s: -1 | 0 | 1; direcao: -1 | 0 | 1; titulo?: string }) {
  const SINAL = useSinais();
  const fill = SINAL[s].cor;
  return (
    <svg viewBox="0 0 12 12" className="inline-block size-3 shrink-0" role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      {titulo ? <title>{titulo}</title> : null}
      {direcao === 1 ? (
        <polygon points="6,1 11.5,11 0.5,11" style={{ fill }} />
      ) : direcao === -1 ? (
        <polygon points="0.5,1 11.5,1 6,11" style={{ fill }} />
      ) : (
        <rect x={1.5} y={1.5} width={9} height={9} style={{ fill }} />
      )}
    </svg>
  );
}

/** A direção do realizado contra o comparado (23/11/2026): 1 maior, -1 menor, 0 igual ou sem um deles. */
const direcaoDo = (b: Pick<BlocoPainel, "realizado" | "orcado">): -1 | 0 | 1 =>
  b.realizado === null || b.orcado === null || Math.abs(b.realizado - b.orcado) < 1e-9 ? 0 : b.realizado > b.orcado ? 1 : -1;

/** O sinal da legenda (23/11/2026, pedido do Adão): o quadrado na cor do sinal. */
function Sinal({ s }: { s: -1 | 0 | 1 }) {
  return <IconeDoSinal s={s} direcao={0} titulo={useSinais()[s].texto} />;
}

/**
 * O destaque do desvio (21/10/2026; antes, só o selo da variação): a variação com o ícone do sinal, "vs. Orçado" (ou
 * "vs. Comparado") e o valor orçado, num quadro cinza (claro ou escuro, conforme o tema), com os valores em preto e o
 * "vs." em cinza, e, à direita, a faixa na cor do sinal, com o triplo da espessura da faixa amarela à esquerda dos cards
 * (12 px; sem orçado, cinza). A faixa é uma borda (no Copiar como Imagem do Firefox, o fundo em CSS saía em branco; o do
 * quadro vai em SVG).
 */
function DestaqueDoDesvio({ b, formatarOrcado }: { b: Pick<BlocoPainel, "realizado" | "orcado" | "vsOrcado" | "sinal">; formatarOrcado: (v: number | null) => string }) {
  const SINAL = useSinais();
  const { orcado } = useRotulosDoGrafico();
  const cor = b.sinal === null ? "var(--color-gray-400)" : SINAL[b.sinal].cor;
  return (
    <div
      className="relative flex shrink-0 flex-col items-end overflow-hidden rounded-sm border-r-[12px] px-2 py-1 text-right"
      style={{ borderRightColor: cor }}
      title={b.sinal === null ? `Sem ${orcado.toLowerCase()}` : SINAL[b.sinal].texto}
    >
      <svg className="pointer-events-none absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden>
        <rect width="100%" height="100%" style={{ fill: "var(--color-gray-100)" }} />
      </svg>
      {/* A variação 50% maior (21/10/2026; antes, 12 px). */}
      <span className="relative inline-flex items-center gap-1.5 text-lg leading-snug font-bold text-gray-900">
        {b.sinal === null ? null : <IconeDoSinal s={b.sinal} direcao={direcaoDo(b)} />}
        {desvio(b.vsOrcado)}
      </span>
      <span className="relative mt-0.5 text-xs whitespace-nowrap text-gray-600">vs. {orcado}</span>
      {/* 25% maior (21/10/2026; antes, 14 px); sem a unidade, que fica no rótulo do período. */}
      <span className="relative text-[17.5px] leading-tight font-bold whitespace-nowrap text-gray-900">{formatarOrcado(b.orcado)}</span>
    </div>
  );
}

/**
 * Um cenário dos cards PROVA (31/10/2026: os Relatórios Executivos): o nome, a cor (a das séries do gráfico), a dica (o
 * nome do cenário), o realizado contra ele no mês e no acumulado e o orçado dele em cada mês da série. A marcação (02/12/2026):
 * os valores dos termos da Metodologia do cenário, no modal da Metodologia.
 */
export type ComparacaoDoCard = {
  rotulo: string;
  cor: string;
  dica?: string;
  marcacao?: MarcacaoComparavel;
  mes: BlocoPainel;
  acumulado: BlocoPainel;
  serie: Array<number | null>;
};

/**
 * Uma linha da lista dos cards PROVA (31/10/2026, pedido do Adão): o destaque do desvio deitado — "vs." e o cenário, com o
 * quadradinho da cor dele no gráfico, o orçado dele e a variação com o ícone do sinal —, no cinza do destaque, com a
 * faixa na cor do sinal à direita (sem orçado, cinza). Os fundos em SVG, como os do destaque (o Copiar como Imagem).
 */
function LinhaDoCenario({ c, b, formatarOrcado }: { c: Pick<ComparacaoDoCard, "rotulo" | "cor" | "dica">; b: BlocoPainel; formatarOrcado: (v: number | null) => string }) {
  const SINAL = useSinais();
  const cor = b.sinal === null ? "var(--color-gray-400)" : SINAL[b.sinal].cor;
  return (
    <div
      className="relative flex min-w-0 items-center gap-2 overflow-hidden rounded-sm border-r-[12px] px-2 py-0.5"
      style={{ borderRightColor: cor }}
      title={`${c.dica ?? c.rotulo}: ${b.sinal === null ? "sem sinal" : SINAL[b.sinal].rotulo}`}
    >
      <svg className="pointer-events-none absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden>
        <rect width="100%" height="100%" style={{ fill: "var(--color-gray-100)" }} />
      </svg>
      <span className="relative flex min-w-0 flex-1 items-center gap-1.5 text-xs text-gray-600">
        <Quadradinho cor={c.cor} />
        <span className="truncate">vs. {c.rotulo}</span>
      </span>
      <span className="relative min-w-12 shrink-0 text-right text-base leading-snug font-bold whitespace-nowrap text-gray-900">{formatarOrcado(b.orcado)}</span>
      <span className="relative inline-flex min-w-[4.5rem] shrink-0 items-center justify-end gap-1.5 text-base leading-snug font-bold whitespace-nowrap text-gray-900">
        {b.sinal === null ? null : <IconeDoSinal s={b.sinal} direcao={direcaoDo(b)} />}
        {desvio(b.vsOrcado)}
      </span>
    </div>
  );
}

/**
 * O realizado contra o orçado fora do painel (22/10/2026: os cards de Indicadores dos Relatórios Executivos), com a mesma
 * regra do painel: o desvio é o realizado sobre o orçado, menos 1, com o sinal invertido no orçado negativo; até 5%,
 * amarelo; senão, melhor ou pior conforme o sentido — ↑ quanto maior, melhor; ↓ quanto menor, melhor; nos indicadores
 * de acompanhamento, sem sinal (cinza).
 */
export function blocoComparado(realizado: number | null, orcado: number | null, sentido: string, comOrcado = true): BlocoPainel {
  const vsOrcado = realizado === null || orcado === null || orcado === 0 ? null : (realizado / orcado - 1) * (orcado < 0 ? -1 : 1);
  const comSentido = sentido === "↑" || sentido === "↓";
  // Com o orçado zero (22/10/2026: a meta zero, como a de Acidentes c/ Afastamento), sem o desvio, o sinal pelo lado do
  // realizado: até 5% se também for zero; senão melhor ou pior conforme o sentido (sem o cenário orçado, `comOrcado`
  // falso, o zero é a falta dele: sem sinal). É a regra do painelDeBordo.sinal do backend.
  const sinal: BlocoPainel["sinal"] =
    orcado === 0 && realizado !== null
      ? !comOrcado || !comSentido
        ? null
        : realizado === 0
          ? 0
          : (sentido === "↑" ? realizado > 0 : realizado < 0)
            ? 1
            : -1
      : vsOrcado === null || !comSentido
        ? null
        : Math.abs(vsOrcado) <= 0.05
          ? 0
          : (sentido === "↑" ? realizado! < orcado! : realizado! > orcado!)
            ? -1
            : 1;
  return { realizado, orcado, base: null, vsOrcado, sinal };
}

/** A largura da escala dos gráficos dos cards (a do MiniGrafico, w-10). */
const LARGURA_DA_ESCALA = 40;

/** O percentual sob o realizado (▪ 48,4% (/RL)), quando o item tem. */
const percentualDaBase = (i: ItemPainel, b: BlocoPainel) =>
  i.base ? `${b.base === null ? "—" : `${(i.base.casas === 2 ? n2 : n1).format(b.base * 100)}%`} ${i.base.rotulo}` : null;

/**
 * Um período do card (o Atual ou o Acumulado; 13/10/2026): à esquerda, "Atual (R$ M)" (ou "Acumulado"; 21/10/2026: antes,
 * "Realizado (Atual)", e o valor com a unidade), o valor em destaque e o percentual da base; à direita, na altura do rótulo, o destaque do desvio
 * (a variação, "vs. Orçado" ou "vs. Comparado" e o valor orçado).
 */
function GrupoPeriodo({
  periodo,
  b,
  f,
  base,
  dica,
  comparacoes,
}: {
  periodo: string;
  b: BlocoPainel;
  f: FormatacaoDoCard;
  base: string | null;
  dica?: string;
  /** Nos cards PROVA (31/10/2026): um cenário por linha, embaixo do valor, no lugar do destaque do desvio. */
  comparacoes?: Array<Pick<ComparacaoDoCard, "rotulo" | "cor" | "dica"> & { b: BlocoPainel }>;
}) {
  if (comparacoes)
    return (
      <div className="min-w-0" title={dica}>
        <p className="text-xs text-gray-600">
          {periodo}
          {f.unidade ? ` (${f.unidade})` : ""}
        </p>
        <p className="text-[27.5px] leading-tight font-extrabold whitespace-nowrap text-gray-900 card-2xl:text-[32.5px]">{f.formatarCurto(b.realizado)}</p>
        <p className="h-4 text-xs whitespace-nowrap text-gray-500">{base}</p>
        <div className="mt-1.5 flex flex-col gap-0.5">
          {comparacoes.map((c) => (
            <LinhaDoCenario key={c.rotulo} c={c} b={c.b} formatarOrcado={f.formatarCurto} />
          ))}
        </div>
      </div>
    );
  return (
    // Sem espaço para os dois lado a lado (21/10/2026), o destaque do desvio desce para baixo do valor, em vez de cortá-lo.
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2" title={dica}>
      {/* Na largura mínima do conteúdo (21/10/2026): apertado, o rótulo quebra antes de o destaque descer para baixo do valor. */}
      <div className="min-w-min flex-1 basis-0">
        <p className="text-xs text-gray-600">
          {periodo}
          {f.unidade ? ` (${f.unidade})` : ""}
        </p>
        {/* 25% maior (21/10/2026; antes, 22 px até 1536 px e 26 px acima). */}
        <p className="text-[27.5px] leading-tight font-extrabold whitespace-nowrap text-gray-900 card-2xl:text-[32.5px]">{f.formatarCurto(b.realizado)}</p>
        <p className="h-4 text-xs whitespace-nowrap text-gray-500">{base}</p>
      </div>
      <DestaqueDoDesvio b={b} formatarOrcado={f.formatarCurto} />
    </div>
  );
}

/**
 * Um indicador num card da largura da tela (09/10/2026; a versão com os cards lado a lado está na etiqueta
 * painel-cards-lado-a-lado do git): o título e o botão da Metodologia em cima do Atual e do Acumulado (2/5 do card, 1/5 cada) e o
 * gráfico dos meses do exercício, com o do acumulado ao lado (3/5). Em telas estreitas, um embaixo do outro (só no Painel
 * de Bordo: no slide, o CardDoPainel fica sempre lado a lado; as variantes card-lg: e card-2xl:, globals.css).
 */
function CardIndicador({
  i,
  rotuloMes,
  tipo,
  comRotulos,
  formatacao,
  comparacoes,
  corDoOrcado,
  rotuloDoAcumulado,
  alto = false,
  soAcumulado = false,
}: {
  i: ItemPainel;
  rotuloMes: string;
  tipo: TipoGrafico;
  comRotulos: boolean;
  /** A formatação do Atual e do Acumulado, quando não é a do formato do item (os cards de Indicadores, 22/10/2026). */
  formatacao?: { mes: FormatacaoDoCard; acumulado: FormatacaoDoCard };
  /** Os cenários dos cards PROVA (31/10/2026), no lugar do orçado. */
  comparacoes?: ComparacaoDoCard[];
  /** A cor do orçado no gráfico (31/10/2026: a do cenário, nos slides com cards PROVA). */
  corDoOrcado?: string;
  /** O período do acumulado (03/11/2026: o Realizado por Obra, da obra inteira); sem ele, de janeiro ao mês. */
  rotuloDoAcumulado?: string;
  /**
   * Os cards das telas de Painel de Bordo (08/12/2026, pedido do Adão): 25% mais altos que os 154 px do card de uma linha, para
   * os gráficos terem mais altura com os rótulos compridos (a Precificação, em R$/dia); fora deles (os slides), a altura do bloco.
   */
  alto?: boolean;
  /**
   * Só o Acumulado (18/12/2026, pedido do Adão: o Realizado por Obra, em que o Atual não faz sentido): o valor e o destaque do desvio
   * na primeira coluna (2/5 do card, com o nome em cima), o gráfico ao lado; o modal da Metodologia, sem a coluna do Atual.
   */
  soAcumulado?: boolean;
}) {
  const fm = formatacao?.mes ?? formatacaoDo(i.formato);
  const fa = formatacao?.acumulado ?? formatacaoDo(i.formatoAcumulado);
  // As séries do gráfico e os valores delas em cada mês e no acumulado (os cards PROVA).
  const comparados = comparacoes?.map((c) => ({ rotulo: c.rotulo, cor: c.cor }));
  const serie = comparacoes ? i.serie.map((m, k) => ({ ...m, comparados: comparacoes.map((c) => c.serie[k] ?? null) })) : i.serie;
  const doPeriodo = (p: "mes" | "acumulado") => comparacoes?.map((c) => ({ rotulo: c.rotulo, cor: c.cor, dica: c.dica, b: c[p] }));
  const acumulado = rotuloDoAcumulado ?? (rotuloMes.startsWith("JAN") ? rotuloMes : `JAN–${rotuloMes}`);
  // O espaço entre os blocos menor (12 px), para o rótulo, a tag e os valores caberem em 1/5 do card.
  const coluna = "card-lg:border-l card-lg:border-gray-100 card-lg:pl-3";
  return (
    // O leiaute de 13/10/2026: o título e a legenda, maiores, em cima dos dois blocos (o Atual e o Acumulado); o gráfico
    // na terceira coluna, na altura do card. Em telas estreitas, um embaixo do outro.
    // data-card-indicador e data-grafico-do-card: a imagem sem os gráficos (globals.css, 14/10/2026).
    <article
      data-card-indicador
      className={`grid gap-4 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 ${soAcumulado ? "card-lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "card-lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,3fr)]"} card-lg:grid-rows-[auto_1fr] card-lg:gap-x-0 card-lg:gap-y-2 ${alto ? "card-lg:min-h-[193px]" : ""}`}
    >
      {/*
        O nome e, à direita dele, o botão da Metodologia (02/12/2026, pedido do Adão; antes, a Metodologia e o comportamento
        escritos): o modal com a Metodologia, o comportamento e os valores do Atual e do Acumulado. O botão fica fora da imagem e
        do PDF. O mês fica no nome do grupo (13/10/2026).
      */}
      <header data-cabecalho-do-card className={`flex min-w-0 items-baseline justify-between gap-3 card-lg:pr-3 ${soAcumulado ? "" : "card-lg:col-span-2"}`}>
        <h3 className="min-w-0 text-xl leading-snug font-bold text-gray-900" title={i.titulo}>
          {i.titulo}
        </h3>
        <BotaoDaMetodologia i={i} rotuloMes={rotuloMes} rotuloAcumulado={acumulado} fm={fm} fa={fa} comparacoes={comparacoes} soAcumulado={soAcumulado} />
      </header>
      {soAcumulado ? null : (
        <div data-valor-atual className="self-end card-lg:col-start-1 card-lg:row-start-2 card-lg:pr-3">
          <GrupoPeriodo periodo="Atual" b={i.mes} f={fm} base={percentualDaBase(i, i.mes)} dica={`Atual: ${rotuloMes}`} comparacoes={doPeriodo("mes")} />
        </div>
      )}
      <div data-valor-acumulado className={`self-end card-lg:row-start-2 card-lg:pr-3 ${soAcumulado ? "card-lg:col-start-1" : `card-lg:col-start-2 ${coluna}`}`}>
        <GrupoPeriodo periodo="Acumulado" b={i.acumulado} f={fa} base={percentualDaBase(i, i.acumulado)} dica={`Acumulado: ${acumulado}`} comparacoes={doPeriodo("acumulado")} />
      </div>
      {/*
        O gráfico dos meses e, ao lado, o do acumulado (realizado × orçado), como na planilha, na altura do card: os meses e
        o ACUM. perto do pé dele. O gráfico fica preso à célula (absolute), para a altura do card vir dos valores.
      */}
      <div
        data-grafico-do-card
        className={`relative ${alto ? "min-h-40" : "min-h-32"} min-w-0 ${soAcumulado ? "card-lg:col-start-2" : "card-lg:col-start-3"} card-lg:row-span-2 card-lg:row-start-1 card-lg:border-l card-lg:border-gray-100`}
      >
        <div className="absolute inset-0 flex gap-3 card-lg:left-5">
          {/*
            O acumulado na largura de um mês (23/10/2026; antes, 96 px com os rótulos e 144 px com a escala): os dois gráficos
            crescem na proporção dos períodos (os meses e 1), a partir da mesma base (a escala, quando há, e, no acumulado, o
            espaço do quadro cinza).
          */}
          <div data-grafico-dos-meses className="min-w-0" style={{ flex: `${Math.max(1, i.serie.length)} 1 ${comRotulos ? 0 : LARGURA_DA_ESCALA}px` }}>
            <MiniGrafico
              dados={serie}
              formatar={fm.formatar}
              formatarCurto={fm.formatarCurto}
              tipo={tipo}
              comRotulos={comRotulos}
              comEscala={!comRotulos}
              fatorDaEscala={fm.fatorDaEscala}
              comparados={comparados}
              corDoOrcado={corDoOrcado}
            />
          </div>
          {/*
            O acumulado também com os rótulos ou com a escala, num quadro no cinza do destaque do desvio (23/10/2026; antes, só
            separado por uma linha); o fundo em SVG, como o do destaque (o Copiar como Imagem do Firefox perdia o fundo em CSS).
          */}
          <div
            data-grafico-acumulado
            className="relative min-w-0 overflow-hidden rounded-sm px-1.5"
            style={{ flex: `1 1 ${(comRotulos ? 0 : LARGURA_DA_ESCALA) + 12}px` }}
            title={rotuloDoAcumulado ? `Acumulado (${acumulado})` : `Acumulado do exercício (${acumulado}): realizado × orçado`}
          >
            <svg className="pointer-events-none absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden>
              <rect width="100%" height="100%" style={{ fill: "var(--color-gray-100)" }} />
            </svg>
            <div className="relative h-full">
            <MiniGrafico
              dados={[{ mes: "ACUM.", realizado: i.acumulado.realizado, orcado: i.acumulado.orcado, comparados: comparacoes?.map((c) => c.acumulado.orcado) }]}
              formatar={fa.formatar}
              formatarCurto={fa.formatarCurto}
              tipo={tipo}
              comRotulos={comRotulos}
              comEscala={!comRotulos}
              fatorDaEscala={fa.fatorDaEscala}
              acumulado
              comparados={comparados}
              corDoOrcado={corDoOrcado}
            />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Um card do painel fora dele (15/10/2026: os Relatórios Executivos), com as cores escolhidas, na altura e na largura do
 * bloco; sem o gráfico, os valores em duas colunas, como no Copiar como Imagem (sem gráficos), mas sem estreitar o card.
 * O leiaute é sempre o da tela padrão de 1920 px (24/11/2026), em qualquer janela e no PDF: o slide só se reduz ou se amplia.
 */
export function CardDoPainel({
  i,
  rotuloMes,
  tipo,
  cores,
  comGrafico,
  soAcumulado = false,
  periodos,
  comRotulos = false,
  formatacao,
  comparacoes,
  corDoOrcado,
}: {
  i: ItemPainel;
  rotuloMes: string;
  tipo: TipoGrafico;
  cores: Cores;
  comGrafico: boolean;
  /** Só o gráfico do acumulado (22/10/2026), na terceira coluna, da largura dos valores. */
  soAcumulado?: boolean;
  /**
   * Os dados antes do gráfico (12/11/2026): só o Atual ou só o Acumulado (sem ele, os dois). Com um só, ele ocupa a primeira
   * coluna, o gráfico vem logo depois, e o nome (com o botão da Metodologia) fica na largura dele.
   */
  periodos?: "ATUAL" | "ACUMULADO";
  comRotulos?: boolean;
  /** A formatação do indicador (os cards de Indicadores dos Relatórios Executivos, 22/10/2026). */
  formatacao?: { mes: FormatacaoDoCard; acumulado: FormatacaoDoCard };
  /** O card PROVA (31/10/2026): o realizado contra estes cenários, cada um numa linha e numa série do gráfico. */
  comparacoes?: ComparacaoDoCard[];
  /** A cor do orçado no gráfico do card padrão (31/10/2026: a do cenário, nos slides com cards PROVA). */
  corDoOrcado?: string;
}) {
  // Os nomes inteiros das classes (o Tailwind só gera as que aparecem no código).
  const umPeriodo = periodos === "ATUAL" || periodos === "ACUMULADO";
  const doGrafico = !comGrafico
    ? umPeriodo
      ? "[&_[data-grafico-do-card]]:hidden card-lg:[&_[data-card-indicador]]:grid-cols-1"
      : "[&_[data-grafico-do-card]]:hidden card-lg:[&_[data-card-indicador]]:grid-cols-2"
    : soAcumulado
      ? umPeriodo
        ? "[&_[data-grafico-dos-meses]]:hidden card-lg:[&_[data-card-indicador]]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] [&_[data-grafico-acumulado]]:w-full"
        : "[&_[data-grafico-dos-meses]]:hidden card-lg:[&_[data-card-indicador]]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] [&_[data-grafico-acumulado]]:w-full"
      : umPeriodo
        ? "card-lg:[&_[data-card-indicador]]:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]"
        : "";
  // Um período só: o outro some, o que fica vai à primeira coluna (o Acumulado sem a linha da esquerda), o gráfico à segunda
  // e o cabeçalho (o nome e o botão da Metodologia), na largura dos valores.
  const doPeriodo = !umPeriodo
    ? ""
    : `card-lg:[&_[data-cabecalho-do-card]]:col-span-1 card-lg:[&_[data-grafico-do-card]]:col-start-2 ${
        periodos === "ATUAL"
          ? "[&_[data-valor-acumulado]]:hidden"
          : "[&_[data-valor-atual]]:hidden card-lg:[&_[data-valor-acumulado]]:col-start-1 card-lg:[&_[data-valor-acumulado]]:border-l-0 card-lg:[&_[data-valor-acumulado]]:pl-0"
      }`;
  return (
    <CoresDoPainel.Provider value={cores}>
      {/* data-card-do-slide: as colunas do card (card-lg:, card-2xl:, globals.css) valem sempre, como na tela padrão do slide. */}
      <div data-card-do-slide className={`h-full [&>article]:h-full ${doGrafico} ${doPeriodo}`}>
        <CardIndicador i={i} rotuloMes={rotuloMes} tipo={tipo} comRotulos={comRotulos} formatacao={formatacao} comparacoes={comparacoes} corDoOrcado={corDoOrcado} />
      </div>
    </CoresDoPainel.Provider>
  );
}

/** As linhas dos cenários de um card com a Comparação PROVA (31/10/2026): os que o item traz, na ordem do PROVA. */
const comparacoesDo = (i: ItemPainel, prova: CenarioDoProva[] | null | undefined) =>
  prova?.flatMap((c): ComparacaoDoCard[] => {
    const p = i.prova?.[c.marcacao];
    return p ? [{ rotulo: c.rotulo, cor: c.cor, dica: `${c.rotulo} (${c.cenario})`, marcacao: c.marcacao, ...p }] : [];
  });

/**
 * Um quadro do painel (Consolidado, Produção: Matriz…): uma seção com um card por indicador, um abaixo do outro, e uma seção
 * abaixo da outra. Com a Comparação PROVA (31/10/2026), os cards PROVA, como os dos Relatórios Executivos.
 */
function Secao({
  q,
  rotuloMes,
  tipo,
  comRotulos,
  prova,
  rotuloDoAcumulado,
}: {
  q: QuadroPainel;
  rotuloMes: string;
  tipo: TipoGrafico;
  comRotulos: boolean;
  prova?: CenarioDoProva[] | null;
  rotuloDoAcumulado?: string;
}) {
  const secao = useRef<HTMLElement>(null);
  const [recolhido, alternar] = useGrupoRecolhido(q.titulo);
  return (
    <section ref={secao}>
      {/* O nome do grupo e o mês de referência (13/10/2026; antes, em cada card): o mês em cinza; ao lado, o botão de copiar o grupo. Em 24 px (14/10/2026; antes, 16). */}
      <div className="mb-2 flex items-center gap-2">
        {/* Recolher e expandir o grupo (21/10/2026). */}
        <BotaoRecolherGrupo recolhido={recolhido} onAlternar={alternar} nome={q.titulo} />
        <h2 className="text-2xl font-bold tracking-wide text-gray-900 uppercase">
          {q.titulo}
          <span className="font-semibold text-gray-500"> · {rotuloMes}</span>
        </h2>
        <CopiarComoImagem alvo={secao} nome={`${q.titulo} ${rotuloMes}`} dica="Copiar o grupo como imagem" />
        {/* Ao lado, o grupo sem os gráficos: só os valores dos cards (14/10/2026). */}
        <CopiarComoImagem alvo={secao} nome={`${q.titulo} ${rotuloMes}`} dica="Copiar o grupo como imagem (sem gráficos)" semGraficos />
      </div>
      <div className={recolhido ? "hidden" : "space-y-3"}>
        {q.itens.map((i) => (
          <CardIndicador
            key={`${i.titulo}|${i.sigla}`}
            i={i}
            rotuloMes={rotuloMes}
            tipo={tipo}
            comRotulos={comRotulos}
            comparacoes={comparacoesDo(i, prova)}
            rotuloDoAcumulado={rotuloDoAcumulado}
            alto
          />
        ))}
      </div>
    </section>
  );
}

/**
 * O corpo do painel (13/10/2026; reaproveitado no Painel de Bordo dos cenários): as abas, o aviso (`aviso`) e as seções com
 * os cards (a legenda das cores e dos sinais foi para a linha do título, 14/10/2026). Os nomes das séries vêm do
 * RotulosDoGrafico.
 */
export function CorpoDoPainel({
  dados,
  aba,
  onAba,
  tipo,
  cores,
  aviso,
  comRotulos = false,
  extras = [],
  prova,
  rotuloDoAcumulado,
}: {
  dados: Painel;
  aba: string;
  onAba: (a: string) => void;
  tipo: TipoGrafico;
  cores: Cores;
  aviso?: ReactNode;
  /** Os rótulos dos valores mensais nos gráficos (caixa Rótulos). */
  comRotulos?: boolean;
  /** As abas depois de Resultados e Performance (19/10/2026: os Indicadores), com o conteúdo de cada uma. */
  extras?: Array<{ chave: string; rotulo: string; conteudo: ReactNode }>;
  /** A Comparação PROVA de Resultados Empresariais (31/10/2026): os cards PROVA, com estes cenários. */
  prova?: CenarioDoProva[] | null;
  /** O período do acumulado nos cards (03/11/2026: o Realizado por Obra); sem ele, de janeiro ao mês. */
  rotuloDoAcumulado?: string;
}) {
  const extra = extras.find((e) => e.chave === aba);
  const atual = extra ? null : (dados.abas.find((a) => a.chave === aba) ?? dados.abas[0]);
  const daTela = extra ?? (atual ? null : extras[0]);
  // O servidor manda só as abas que o perfil lê (14/10/2026); as de mais, a tela já filtrou.
  if (!atual && !daTela) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>;
  return (
    <CoresDoPainel.Provider value={cores}>
      <Abas
        rotulo="Painel de Bordo"
        ativa={daTela?.chave ?? atual!.chave}
        onMudar={onAba}
        abas={[...dados.abas.map((a) => ({ chave: a.chave, rotulo: a.titulo })), ...extras.map((e) => ({ chave: e.chave, rotulo: e.rotulo }))]}
      />
      {aviso}
      {daTela ? (
        daTela.conteudo
      ) : (
        <div className="space-y-6">
          {atual!.quadros.map((q) => (
            <Secao key={q.titulo} q={q} rotuloMes={dados.rotuloMes} tipo={tipo} comRotulos={comRotulos} prova={prova} rotuloDoAcumulado={rotuloDoAcumulado} />
          ))}
        </div>
      )}
    </CoresDoPainel.Provider>
  );
}

const MESES_DO_CARD = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
/** O mês de referência dos cards dos indicadores: "SET/2026" (o do mês `ate` do exercício). */
export const rotuloDoMesDosCards = (ano: number, ate: number) => `${MESES_DO_CARD[ate - 1] ?? ""}/${ano}`;

/**
 * Um indicador como card do Painel de Bordo (22/10/2026, os Relatórios Executivos; 07/12/2026, as abas dos tipos dos Painéis de
 * Bordo): o item com o Atual (o mês `ate`) e o Acumulado contra o comparado, a série dos meses, a formatação da unidade do
 * indicador e, na Comparação PROVA, a linha de cada cenário.
 */
export function cardDoIndicador(i: Indicador, dados: Pick<Indicadores, "ate" | "meses" | "cenarioOrcado">, cenarios?: CenarioDoProva[] | null) {
  const ate = dados.ate;
  const serie = dados.meses.slice(0, ate).map((m, k) => ({ mes: m.rotulo.split("/")[0], realizado: i.meses[k] ?? null, orcado: i.orcado[k] ?? null }));
  const f: FormatacaoDoCard = {
    unidade: i.unidade,
    formatar: (v) => valorDoIndicador(i, v),
    formatarCurto: (v) => valorCurtoDoIndicador(i, v),
    fatorDaEscala: fatorDaEscalaDa(i.unidade),
  };
  const comOrcado = !!dados.cenarioOrcado;
  const item: ItemPainel = {
    id: i.id ?? null,
    titulo: i.nome,
    sigla: "",
    // A Metodologia e o departamento do indicador no modal do botão Metodologia.
    metodologia: i.metodologia,
    grupo: i.grupo,
    sentido: i.sentido as ItemPainel["sentido"],
    formato: "PCT",
    formatoAcumulado: "PCT",
    // O Percentual sob o Valor (07/12/2026), como o dos cards do antigo Painel de Bordo: "48,4% (/RL)".
    base: i.percentual ? { rotulo: "(/RL)", casas: i.percentual.casas } : null,
    separar: false,
    mes: { ...blocoComparado(i.meses[ate - 1] ?? null, i.orcado[ate - 1] ?? null, i.sentido, comOrcado && i.orcado[ate - 1] !== null), base: i.percentual?.meses[ate - 1] ?? null },
    acumulado: { ...blocoComparado(i.total, i.totalOrcado, i.sentido, comOrcado && i.totalOrcado !== null), base: i.percentual?.total ?? null },
    serie,
  };
  const comparacoes = cenarios?.flatMap((c): ComparacaoDoCard[] => {
    const p = i.prova?.[c.marcacao];
    if (!p) return [];
    return [
      {
        rotulo: c.rotulo,
        cor: c.cor,
        dica: `${c.rotulo} (${c.cenario})`,
        marcacao: c.marcacao,
        mes: blocoComparado(i.meses[ate - 1] ?? null, p.orcado[ate - 1] ?? null, i.sentido),
        acumulado: blocoComparado(i.total, p.totalOrcado, i.sentido),
        serie: p.orcado.slice(0, ate),
      },
    ];
  });
  return { item, formatacao: { mes: f, acumulado: f }, comparacoes };
}

/** Os departamentos dos indicadores, na ordem dos Painéis de Bordo (o Consolidado primeiro), cada um com os dele, na ordem. */
export function departamentosDosIndicadores(indicadores: Indicador[]) {
  const ordenados = [...indicadores].sort((a, b) => (a.ordemDoDepartamento ?? 0) - (b.ordemDoDepartamento ?? 0) || (a.ordem ?? 0) - (b.ordem ?? 0));
  const grupos: Array<{ nome: string; indicadores: Indicador[] }> = [];
  for (const i of ordenados) {
    const nome = i.departamento ?? i.grupo;
    const g = grupos.find((x) => x.nome === nome);
    if (g) g.indicadores.push(i);
    else grupos.push({ nome, indicadores: [i] });
  }
  return grupos;
}

/** Um departamento numa aba de tipo (07/12/2026): a seção com o nome e o mês, o recolher, o copiar como imagem e um card por indicador. */
function SecaoDoDepartamento({
  nome,
  indicadores,
  dados,
  rotuloMes,
  tipo,
  comRotulos,
  prova,
  rotuloDoAcumulado,
  legenda,
  soAcumulado,
}: {
  /** A legenda (18/12/2026, pedido do Adão: à direita, na altura do nome de cada grupo; antes, na linha do título da tela). */
  legenda?: React.ReactNode;
  nome: string;
  indicadores: Indicador[];
  dados: Pick<Indicadores, "ate" | "meses" | "cenarioOrcado">;
  rotuloMes: string;
  tipo: TipoGrafico;
  comRotulos: boolean;
  prova?: CenarioDoProva[] | null;
  rotuloDoAcumulado?: string;
  soAcumulado?: boolean;
}) {
  const secao = useRef<HTMLElement>(null);
  const [recolhido, alternar] = useGrupoRecolhido(nome);
  return (
    <section ref={secao}>
      <div className="mb-2 flex items-center gap-2">
        <BotaoRecolherGrupo recolhido={recolhido} onAlternar={alternar} nome={nome} />
        <h2 className="text-2xl font-bold tracking-wide text-gray-900 uppercase">
          {nome}
          <span className="font-semibold text-gray-500"> · {rotuloMes}</span>
        </h2>
        <CopiarComoImagem alvo={secao} nome={`${nome} ${rotuloMes}`} dica="Copiar o departamento como imagem" />
        <CopiarComoImagem alvo={secao} nome={`${nome} ${rotuloMes}`} dica="Copiar o departamento como imagem (sem gráficos)" semGraficos />
        {legenda ? <div className="ml-auto pl-4">{legenda}</div> : null}
      </div>
      <div className={recolhido ? "hidden" : "space-y-3"}>
        {indicadores.map((i) => {
          const c = cardDoIndicador(i, dados, prova);
          return (
            <CardIndicador
              key={i.id ?? i.nome}
              i={c.item}
              rotuloMes={rotuloMes}
              tipo={tipo}
              comRotulos={comRotulos}
              formatacao={c.formatacao}
              comparacoes={prova ? c.comparacoes : undefined}
              rotuloDoAcumulado={rotuloDoAcumulado}
              alto
              soAcumulado={soAcumulado}
            />
          );
        })}
      </div>
    </section>
  );
}

/**
 * Os cards de uma aba de tipo de indicador (07/12/2026, pedido do Adão: a Reformulação dos Indicadores; os Painéis de Bordo do
 * Fechamento Mensal, dos Resultados Empresariais e do Realizado por Obra): um departamento por seção (o Consolidado primeiro, depois
 * os departamentos na ordem do cadastro), com um card por indicador, na ordem dele — os cards da antiga aba Resultados.
 */
export function SecoesDosIndicadores({
  dados,
  rotuloMes,
  tipo,
  cores,
  comRotulos = false,
  prova,
  rotuloDoAcumulado,
  legenda,
  soAcumulado,
}: {
  /** A legenda das cores e dos sinais, repetida à direita do nome de cada grupo (18/12/2026). */
  legenda?: React.ReactNode;
  dados: Indicadores;
  rotuloMes: string;
  tipo: TipoGrafico;
  cores: Cores;
  comRotulos?: boolean;
  prova?: CenarioDoProva[] | null;
  rotuloDoAcumulado?: string;
  /** Os cards só com o Acumulado (18/12/2026: o Realizado por Obra). */
  soAcumulado?: boolean;
}) {
  const grupos = departamentosDosIndicadores(dados.indicadores);
  if (!grupos.length) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhum indicador ativo nesta aba (Cadastros Gerais / Analítico).</p>;
  return (
    <CoresDoPainel.Provider value={cores}>
      <div className="space-y-6">
        {grupos.map((g) => (
          <SecaoDoDepartamento
            key={g.nome}
            nome={g.nome}
            indicadores={g.indicadores}
            dados={dados}
            rotuloMes={rotuloMes}
            tipo={tipo}
            comRotulos={comRotulos}
            prova={prova}
            rotuloDoAcumulado={rotuloDoAcumulado}
            legenda={legenda}
            soAcumulado={soAcumulado}
          />
        ))}
      </div>
    </CoresDoPainel.Provider>
  );
}

/** As abas dos tipos de indicador que o perfil lê, pelo prefixo da permissão (relatorio_painel, totais, cenarios_painel…). */
export function useAbasDosTipos(prefixo: string): Array<{ chave: string; rotulo: string; tipo: TipoDeIndicador }> {
  const { hasPermission } = usePermissions();
  // Na ordem dos painéis (17/12/2026: a Operação antes da Performance).
  return TIPOS_NOS_PAINEIS.filter((t) => hasPermission(`${prefixo}.${t.aba}:ler`)).map((t) => ({ chave: t.aba, rotulo: t.nome, tipo: t.tipo }));
}

/**
 * A legenda, na linha do título, antes do Configurar Gráficos (14/10/2026): os sinais (Melhor, Até 5% Var. e Pior), as
 * cores do gráfico (Realizado e Orçado ou Comparado) e, numa etiqueta, o cenário comparado, "(vs. <nome>)", quando há
 * (21/10/2026; antes, as cores primeiro e os sinais com o texto completo).
 */
/**
 * `comparados` (31/10/2026: os slides com cards PROVA dos Relatórios Executivos e a Comparação PROVA de Resultados
 * Empresariais): as séries no lugar do orçado (com o nome do cenário na dica, quando há). `semSinais` (08/12/2026, pedido do Adão: a tela
 * Resultados dos Comparativos de Resultados, que não pinta os sinais): só as séries.
 */
export function LegendaDoPainel({
  tipo,
  cores,
  comparado,
  comparados,
  semSinais = false,
}: {
  tipo: TipoGrafico;
  cores: Cores;
  comparado?: string | null;
  comparados?: Array<{ rotulo: string; cor: string; dica?: string }>;
  semSinais?: boolean;
}) {
  return (
    <CoresDoPainel.Provider value={cores}>
      <ItensDaLegenda tipo={tipo} comparado={comparado} comparados={comparados} semSinais={semSinais} />
    </CoresDoPainel.Provider>
  );
}
function ItensDaLegenda({
  tipo,
  comparado,
  comparados,
  semSinais,
}: {
  tipo: TipoGrafico;
  comparado?: string | null;
  comparados?: Array<{ rotulo: string; cor: string; dica?: string }>;
  semSinais: boolean;
}) {
  const SINAL = useSinais();
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-gray-600 lg:justify-end">
      {semSinais ? null : (
        <span className="inline-flex flex-wrap items-center gap-x-5 gap-y-1">
          {([1, 0, -1] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <Sinal s={s} />
              {SINAL[s].rotulo}
            </span>
          ))}
        </span>
      )}
      <LegendaRealizadoOrcado tipo={tipo} comparados={comparados} />
      <EtiquetaDoComparado nome={comparado} />
    </div>
  );
}

/** O cenário comparado no fim da legenda (21/10/2026), numa etiqueta: "(vs. <nome>)". */
export function EtiquetaDoComparado({ nome }: { nome?: string | null }) {
  if (!nome) return null;
  return <span className="inline-flex rounded-sm border border-gray-300 bg-white px-1.5 py-px text-xs font-medium whitespace-nowrap text-gray-700">(vs. {nome})</span>;
}

/**
 * As cores dos sinais: as da Acessibilidade do menu do usuário (16/10/2026; antes, a lista Cores do Configurar Gráficos),
 * Padrão (verde) ou Daltonismo (azul no lugar do verde), as mesmas em todas as telas.
 */
export function useCoresDoPainel(): [Cores] {
  const [a] = useAcessibilidade();
  return [a];
}

/** O quadro dos avisos do painel (13/10/2026): o quadro comum, com o destaque vermelho à esquerda. */
export const AVISO_DO_PAINEL = "rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700";

/**
 * Os textos comuns dos Painéis de Bordo com as abas dos tipos (07/12/2026, a Reformulação dos Indicadores): o card de um indicador e
 * o Metodologia, para o Como Usar de cada tela.
 */
export function ComoUsarDosCards({
  comparado = "o orçado",
  acumulado = "o acumulado de janeiro até o mês",
  soAcumulado = false,
}: {
  comparado?: string;
  acumulado?: string;
  /** Os cards só com o Acumulado (18/12/2026: o Realizado por Obra). */
  soAcumulado?: boolean;
}) {
  return (
    <>
      <li>
        Cada aba de tipo mostra os indicadores dele em cards, um departamento por seção (o Consolidado primeiro, depois os departamentos na
        ordem do cadastro Departamentos), cada indicador na ordem do departamento — o tipo, o departamento e a ordem vêm de Cadastros Gerais /
        Analítico.
      </li>
      <li>
        Cada card, da largura da tela: em cima, o nome do indicador e, à direita dele, o botão Metodologia (o ícone “i”: a Metodologia, o
        departamento, o comportamento e os valores do card); embaixo, {soAcumulado ? `o Acumulado (${acumulado})` : `o Atual (o mês) e o Acumulado (${acumulado})`}, com a
        unidade do indicador no rótulo, {soAcumulado ? "com" : "cada um com"} o valor em destaque, o Percentual sob o Valor do indicador embaixo dele, quando ele tem (como
        48,4% (/RL)), e, à direita, o destaque do desvio contra {comparado}, num quadro cinza com a faixa na cor do sinal; ao lado, o gráfico dos
        meses e o do acumulado (ACUM.).
      </li>
      <li>A seta antes do nome de cada departamento recolhe e expande os cards dele; os dois botões ao lado copiam o departamento como imagem (com e sem os gráficos).</li>
    </>
  );
}

export function PainelContent() {
  useRegistrarAcessoTela("/relatorios/painel");
  const exercicios = useExercicios();
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [ateEscolhido, setAte] = useState<number | null>(null);
  // A aba pedida no endereço (?aba=…).
  const pedida = useSearchParams().get("aba");
  const { hasPermission } = usePermissions();
  // As abas (07/12/2026, a Reformulação dos Indicadores): Variações e uma por tipo de indicador, as que o perfil lê.
  const comVariacoes = hasPermission("relatorio_painel.variacoes:ler");
  const tipos = useAbasDosTipos("relatorio_painel");
  const abas = [...(comVariacoes ? [{ chave: "variacoes", rotulo: "Variações" }] : []), ...tipos.map(({ chave, rotulo }) => ({ chave, rotulo }))];
  const [abaGuardada, setAba] = useAbaLembrada("aba", pedida ?? "resultados");
  const aba = abas.some((a) => a.chave === abaGuardada) ? abaGuardada : (abas[0]?.chave ?? "");
  const doTipo = tipos.find((t) => t.chave === aba);
  // O tipo dos gráficos (Barras ou Área), lembrado neste navegador; as cores dos sinais, as da Acessibilidade do menu do usuário.
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const ano = anoEscolhido ?? exercicios.anos[0];
  const meses = ano ? exercicios.mesesDe(ano) : [];
  const ate = ateEscolhido && meses.includes(ateEscolhido) ? ateEscolhido : meses[meses.length - 1];
  // O cenário comparado: a Comparação, entre os marcados (de qualquer exercício; a mesma de Resultados).
  const comparacao = useComparaCom(ano ?? null);
  const { prova } = comparacao;
  const marcacoes = prova?.map((c) => c.marcacao);
  const consulta = useQuery({
    queryKey: ["relatorios", "indicadores", ano, ate, false, comparacao.comparaCom, marcacoes ?? null, doTipo?.tipo ?? null],
    queryFn: () => relatoriosService.indicadores(ano!, ate, false, comparacao.comparaCom, marcacoes, doTipo!.tipo),
    enabled: !!ano && !!ate && comparacao.pronta && !!doTipo,
  });
  // As séries da legenda na Comparação PROVA, com o nome do cenário na dica.
  const comparados = prova?.map((c) => ({ rotulo: c.rotulo, cor: c.cor, dica: `${c.rotulo}: ${c.cenario}` }));
  const dados = consulta.data;
  const comparacaoDasVariacoes = { comparaCom: comparacao.comparaCom, prova };
  const naAbaVariacoes = aba === "variacoes";

  return (
    // O nome do comparado nos rótulos: "Orçado" no Orçamento Empresarial; nos outros, o nome da marcação.
    <RotulosDoGrafico.Provider value={{ realizado: "Realizado", orcado: dados?.rotuloComparado ?? "Orçado" }}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          comoUsar={
            <ul>
              <li>
                Em “Configurar Gráficos”, na lista de ações, escolha o Exercício, o Período (o mês de referência, entre as competências
                fechadas; o acumulado vai de janeiro até ele), os Rótulos (os valores de cada mês escritos nos gráficos) e o Tipo dos gráficos
                (Barras ou Área); o Tipo e os Rótulos ficam guardados neste navegador. As legendas (as cores das séries e os sinais) ficam à
                direita do nome de cada grupo de cards.
              </li>
              <li>
                As abas: Variações e uma por tipo de indicador — Resultados, Operação, Performance, Eficiência e Precificação. Aparecem só as que
                o seu perfil lê (Controle de Usuários / Perfis).
              </li>
              <ComoUsarDosCards />
              <li>
                Na aba Variações, o “Ordenar Por” (em destaque, flutuante ao rolar a tela) escolhe a medida das três maiores variações:
                Diferença, Atingimento ou Eficiência. Embaixo, cada unidade que o seu perfil lê em Resultados, com os departamentos de custos e
                despesas e três cards cada: o Atual contra a média dos meses fechados anteriores, o Atual contra o cenário da Comparação e o
                Acumulado contra ele. A lupa ao lado do valor abre os gastos (o extrato do mês ou os meses do acumulado). No centro do
                rodapé do extrato, “&lt; Maio” e “Julho &gt;” abrem o extrato da conta no mês anterior e no seguinte (só os meses fechados com
                valor nela).
              </li>
              <li>
                “Comparação”, à esquerda do Configurar Gráficos, escolhe a comparação, como na tela Resultados (a escolha vale nas duas telas e
                fica guardada neste navegador; a lista traz os cenários marcados com a versão congelada e os já escolhidos neste navegador): na
                Comparação Padrão, um cenário marcado (Forecast, Orçamento, Anterior ou Vendido), com o nome no
                fim da legenda, “(vs. …)”; na Comparação PROVA (dois a quatro cenários), os cards PROVA, com uma linha e uma série por cenário,
                cada um na cor dele.
              </li>
              <li>“Exportar”, o último botão, baixa os indicadores da aba em Excel ou PDF (na aba Variações, as variações de todas as unidades).</li>
            </ul>
          }
          sobre={
            <>
              <p>
                O realizado contra o cenário da Comparação no mês e no acumulado do exercício, só das competências fechadas, com os indicadores do
                cadastro de Cadastros Gerais / Analítico, uma aba por tipo. O realizado sai da Metodologia de cada indicador: a DRE apurada, as
                Listas Operacionais, os valores registrados (importados, digitados ou apurados no Quadro de Lotação) e outros indicadores; o
                acumulado, pelo Acumulado do indicador (a soma dos meses, a média ponderada, o último mês ou a fórmula do acumulado). O comparado sai
                das mesmas contas sobre o cenário; sem cenário marcado, ou sem o valor nele, o comparado é zero.
              </p>
              <p>
                O desvio é o realizado sobre o comparado, menos 1 (com o comparado negativo, o sinal se inverte). A faixa e o ícone ficam verdes
                (azuis, com a Acessibilidade Daltonismo) quando o realizado está do lado bom do comparado, vermelhos do lado ruim e amarelos com
                até 5% de desvio; o lado bom segue o comportamento do indicador (↑ quanto maior, melhor; ↓ quanto menor, melhor).
              </p>
              <p>
                Na aba Variações, os valores são os das abas das unidades de Resultados: em cada departamento de custos e despesas, as contas que
                mais mudaram, pela Diferença, pelo Atingimento ou pela Eficiência.
              </p>
            </>
          }
          acoes={
            ano && ate ? (
              <div className="flex flex-wrap items-center justify-end gap-4">
                {/* Na aba Variações, nenhuma legenda: a dos sinais fica no destaque do Ordenar Por. */}
                <SeletorComparaCom comparacao={comparacao} />
                <ConfigurarGraficos>
                  <Seletor
                    rotulo="Exercício"
                    valor={String(ano)}
                    onMudar={(v) => {
                      setAno(Number(v));
                      setAte(null);
                    }}
                    largura="w-28"
                    opcoes={exercicios.anos.map((a) => ({ valor: String(a), rotulo: String(a) }))}
                  />
                  <Seletor rotulo="Período" valor={String(ate)} onMudar={(v) => setAte(Number(v))} largura="w-36" opcoes={meses.map((m) => ({ valor: String(m), rotulo: MESES[m - 1] }))} />
                  <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                  <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
                </ConfigurarGraficos>
                {naAbaVariacoes ? (
                  comparacao.pronta ? (
                    <ExportarVariacoes ano={ano} ate={ate} comparacao={comparacaoDasVariacoes} />
                  ) : null
                ) : doTipo ? (
                  <ExportarRelatorio
                    caminho="indicadores"
                    padrao={`Indicadores de ${doTipo.rotulo} ${ano}`}
                    opcoes={[{ chave: "todos", excel: `Indicadores de ${doTipo.rotulo}`, pdf: `Indicadores de ${doTipo.rotulo}`, params: { ano, ate, tipo: doTipo.tipo } }]}
                  />
                ) : null}
              </div>
            ) : null
          }
        />

        {exercicios.carregando ? (
          <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
        ) : !ano || !ate ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma competência fechada ainda.</p>
        ) : abas.length === 0 ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
        ) : (
          <>
            <Abas rotulo="Painel de Bordo" ativa={aba} onMudar={setAba} abas={abas} />
            {naAbaVariacoes ? (
              comparacao.pronta ? (
                <VisaoVariacoes ano={ano} ate={ate} comparacao={comparacaoDasVariacoes} />
              ) : (
                <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
              )
            ) : consulta.isError ? (
              <div className="rounded-sm border border-red-200 bg-red-50 p-4">
                <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores.")}</p>
              </div>
            ) : !dados ? (
              <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
            ) : (
              <div className="space-y-4">
                {/* O aviso do cenário da Comparação Padrão (na PROVA, os cenários são só os marcados). */}
                {prova || dados.cenarioOrcado ? null : (
                  <div className={AVISO_DO_PAINEL}>
                    Nenhum cenário está marcado (Orçamento, Anterior, Vendido ou Forecast): o comparado aparece como zero. Marque um cenário em
                    Análises Gerenciais / Cenários Sintéticos.
                  </div>
                )}
                <SecoesDosIndicadores dados={dados} rotuloMes={rotuloDoMesDosCards(dados.ano, dados.ate)} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} prova={prova} legenda={<LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={prova ? null : dados?.cenarioOrcado} comparados={comparados} />} />
              </div>
            )}
          </>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
