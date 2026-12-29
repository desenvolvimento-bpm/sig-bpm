"use client";

import { useId, useLayoutEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { passoPratico } from "@/app/resultados-empresariais/components/MiniGrafico";
import { degradeDoRealizado, Quadradinho } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import type { Cores } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";

import type { Bloco, CorDaFaixa, DadosDoGrafico, OpcoesDeGrafico, TipoDeGrafico } from "../services/relatoriosExecutivosService";
import {
  COR_DOS_OUTROS,
  CORES_DAS_SERIES,
  comSinal,
  escalaDosValores,
  formatador,
  naOrdem,
  participacao,
  rotuloDaMarca,
  tabelaColada,
  tabelaDoSig,
  textoSobre,
  valorEMeta,
  type Formatador,
  type SerieDaTabela,
  type TabelaDoGrafico,
} from "./graficos";
import { useProcesso } from "./processo";

/**
 * O Gráfico dos slides (14/12/2026, pedido do Adão): os valores do SIG (a consulta das séries, por documento) ou os colados, num card
 * como os do Painel de Bordo (o destaque amarelo-ouro à esquerda), com o título, a unidade e o período, a legenda e o desenho do tipo
 * — Barras, Área com Linhas, Radar, Pizza/Rosca ou Atingimento —, num SVG nas medidas do bloco (sem esticar), com a dica dos valores
 * ao passar o mouse. Enquanto carrega ou mede, `data-carregando` (o PDF espera).
 */
export type BlocoDeGrafico = Extract<Bloco, { tipo: "GRAFICO" }>;

/** O pedido dos valores do SIG: as fórmulas, as fontes na ordem e, nos meses, se vão até dezembro. */
const pedidoDo = (d: Extract<DadosDoGrafico, { origem: "SIG" }>) => ({
  formulas: d.itens.map((i) => i.formula),
  fontes: naOrdem(d.fontes),
  ...(d.exercicioInteiro && d.periodo === "MESES" ? { exercicioInteiro: true } : {}),
});

/**
 * A tabela do gráfico: a dos dados colados, na hora; a do SIG, pela consulta dos valores (a mesma chave no slide, na apresentação, no
 * PDF e nas prévias dos modais). Sem os dados ainda, nula (`carregando`); com a falha, o erro.
 */
export function useTabelaDoGrafico(relatorioId: string, grafico: TipoDeGrafico, dados: DadosDoGrafico) {
  const { rota, servico } = useProcesso();
  const sig = dados.origem === "SIG" ? dados : null;
  const pedido = sig ? pedidoDo(sig) : null;
  const consulta = useQuery({
    queryKey: [rota, "grafico", relatorioId, pedido],
    queryFn: () => servico.grafico(relatorioId, pedido!),
    enabled: !!pedido && pedido.formulas.length > 0 && pedido.fontes.length > 0,
    staleTime: 5 * 60_000,
  });
  if (!sig) return { tabela: tabelaColada(dados as Extract<DadosDoGrafico, { origem: "COLADO" }>), carregando: false, erro: null };
  return {
    tabela: consulta.data ? tabelaDoSig(sig, consulta.data, grafico) : null,
    carregando: consulta.isPending,
    erro: consulta.isError ? mensagemDeErro(consulta.error, "Não foi possível carregar os dados do gráfico.") : null,
  };
}

export function GraficoDoSlide({ relatorioId, b, cores }: { relatorioId: string; b: BlocoDeGrafico; cores: Cores }) {
  const { tabela, erro } = useTabelaDoGrafico(relatorioId, b.modelo, b.dados);
  if (erro) return <div className="flex h-full items-center justify-center rounded-sm border border-dashed border-gray-300 bg-white p-3 text-center text-xs text-gray-500">{erro}</div>;
  if (!tabela) return <div className="h-full animate-pulse rounded-sm bg-gray-100" />;
  return <QuadroDoGrafico b={b} tabela={tabela} cores={cores} />;
}

/** O card do gráfico: o título, a unidade e o período, a legenda, o desenho e os avisos. */
export function QuadroDoGrafico({ b, tabela, cores }: { b: Pick<BlocoDeGrafico, "modelo" | "formato" | "opcoes">; tabela: TabelaDoGrafico; cores: Cores }) {
  const f = formatador(b.formato);
  const o = b.opcoes;
  const atingimento = b.modelo === "ATINGIMENTO";
  const pizza = b.modelo === "PIZZA";
  // A unidade: no Atingimento mostrado em atingimento, o %; o período, o dos dados do SIG.
  const mostraAtingimento = atingimento && mostrarDoAtingimento(o, tabela) === "ATINGIMENTO";
  const subtitulo = [mostraAtingimento ? "Atingimento (%)" : f.unidade, tabela.periodo].filter(Boolean).join(" · ");
  // A legenda: na pizza, as categorias (as fatias); nos demais, as séries, com duas ou mais (no Atingimento, nenhuma).
  const itensDaLegenda = atingimento
    ? []
    : pizza
      ? fatiasDaPizza(tabela).fatias.map((x) => ({ nome: x.nome, cor: x.cor }))
      : tabela.series.length > 1
        ? tabela.series.map((s) => ({ nome: s.nome, cor: s.cor }))
        : [];
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [tamanho, setTamanho] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    if (!area) return;
    const medir = () => setTamanho((t) => (t && t.w === area.clientWidth && t.h === area.clientHeight ? t : { w: area.clientWidth, h: area.clientHeight }));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(area);
    return () => obs.disconnect();
  }, [area]);
  const [dica, setDica] = useState<Dica | null>(null);
  const desenho = tamanho && tamanho.w > 40 && tamanho.h > 40 ? { w: tamanho.w, h: tamanho.h } : null;
  return (
    <article data-grafico-do-slide className="flex h-full flex-col gap-1 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3">
      {o.titulo?.trim() || subtitulo ? (
        <header className="min-w-0 shrink-0">
          {o.titulo?.trim() ? (
            <h3 className="truncate text-xl leading-snug font-bold text-gray-900" title={o.titulo}>
              {o.titulo}
            </h3>
          ) : null}
          {subtitulo ? <p className="truncate text-xs text-gray-500">{subtitulo}</p> : null}
        </header>
      ) : null}
      {o.comLegenda !== false && itensDaLegenda.length ? (
        <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-0.5 text-xs text-gray-700" aria-label="Legenda">
          {itensDaLegenda.map((x, k) => (
            <li key={k} className="inline-flex min-w-0 items-center gap-1.5">
              <Quadradinho cor={x.cor} />
              <span className="truncate">{x.nome}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div ref={setArea} className="relative min-h-0 flex-1" data-carregando={desenho ? undefined : ""} onMouseLeave={() => setDica(null)}>
        {desenho ? (
          b.modelo === "BARRAS" ? (
            <Colunas {...desenho} t={tabela} f={f} o={o} area={false} onDica={setDica} />
          ) : b.modelo === "AREA" ? (
            <Colunas {...desenho} t={tabela} f={f} o={o} area onDica={setDica} />
          ) : b.modelo === "RADAR" ? (
            <Radar {...desenho} t={tabela} f={f} o={o} onDica={setDica} />
          ) : b.modelo === "PIZZA" ? (
            <Pizza {...desenho} t={tabela} f={f} o={o} percentual={b.formato.tipo === "PERCENTUAL"} onDica={setDica} />
          ) : (
            <Velocimetro {...desenho} t={tabela} f={f} o={o} cores={cores} />
          )
        ) : null}
        {dica && desenho ? <CaixaDaDica dica={dica} w={desenho.w} /> : null}
      </div>
      {tabela.avisos.length ? (
        <p className="flex shrink-0 items-start gap-1 text-[11px] leading-tight text-gray-600" title={tabela.avisos.join("\n")}>
          <TriangleAlert className="mt-px size-3 shrink-0" aria-hidden />
          <span className="line-clamp-2">{tabela.avisos.join(" ")}</span>
        </p>
      ) : null}
    </article>
  );
}

/* ------------------------------------------------------------------ A dica */

type Dica = { x: number; y: number; titulo: string; linhas: Array<{ cor: string; nome: string; valor: string }> };

function CaixaDaDica({ dica, w }: { dica: Dica; w: number }) {
  const aDireita = dica.x < w / 2;
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-30 max-w-64 rounded-sm border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-700 shadow-md"
      style={{ top: Math.max(0, dica.y), ...(aDireita ? { left: dica.x + 12 } : { right: w - dica.x + 12 }) }}
    >
      <p className="mb-0.5 font-bold text-gray-900">{dica.titulo}</p>
      {dica.linhas.map((l, k) => (
        <p key={k} className="flex items-center gap-1.5 whitespace-nowrap">
          <Quadradinho cor={l.cor} />
          <span className="min-w-0 truncate">{l.nome}</span>
          <span className="ml-auto pl-2 font-semibold text-gray-900">{l.valor}</span>
        </p>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Medidas e textos */

const FONTE = 12;
/** A largura de um texto de 12 px, estimada (os algarismos e as letras do SIG têm uns 0,6 do tamanho). */
const larguraDe = (t: string, px = FONTE) => t.length * px * 0.6;
const ehNumero = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
/** O contorno do texto na cor do fundo (os rótulos sobre as linhas e as áreas). */
const CONTORNO = { paintOrder: "stroke" as const, strokeWidth: 3, strokeLinejoin: "round" as const };
/** O texto cortado para caber numa largura (com reticências). */
function caber(t: string, largura: number, px = FONTE) {
  const max = Math.max(1, Math.floor(largura / (px * 0.6)));
  return t.length <= max ? t : `${t.slice(0, Math.max(1, max - 1))}…`;
}

/**
 * O rótulo de um valor como nos cards (08/12/2026): a caixa branca com o contorno na cor da série e o número em negrito, a 3 px da
 * ponta (em cima no positivo, embaixo no negativo); em pé (lido de baixo para cima) quando deitado não cabe na largura.
 */
function RotuloEmCaixa({ x, y, texto, cor, emPe, negativo }: { x: number; y: number; texto: string; cor: string; emPe: boolean; negativo: boolean }) {
  const espessura = FONTE + 4;
  const comprimento = larguraDe(texto) + 6;
  const [largura, altura] = emPe ? [espessura, comprimento] : [comprimento, espessura];
  const topo = negativo ? y + 3 : y - 3 - altura;
  const meio = topo + altura / 2;
  return (
    <g className="pointer-events-none">
      <rect x={x - largura / 2} y={topo} width={largura} height={altura} rx={2} strokeWidth={1} className="fill-white" style={{ stroke: cor }} />
      <text x={x} y={meio} transform={emPe ? `rotate(-90 ${x} ${meio})` : undefined} textAnchor="middle" dominantBaseline="central" fontSize={FONTE} fontWeight={700} className="fill-gray-900">
        {texto}
      </text>
    </g>
  );
}

/* ------------------------------------------------------------------ Barras e Área com Linhas */

/**
 * As Barras e a Área com Linhas, com o desenho dos cards (o MiniGrafico do Painel de Bordo; 14/12/2026, pedido do Adão: "as barras e
 * linhas com a mesma aparência das barras e linhas dos cards"): nas Barras, as colunas retas de cada série lado a lado, sem vão entre
 * elas, em 73% da faixa da categoria; na Área, a primeira série em área com o degradê da cor dela (forte no maior valor, transparente
 * no zero) e a linha, as demais só em linhas, e os losangos dos pontos com o contorno branco (os da primeira série por cima). Sem os
 * rótulos, a escala à esquerda e a grade; com eles, só a linha do zero. Os rótulos das barras: Externos (na caixa dos cards, por fora
 * da ponta), Internos (dentro, na ponta) ou na Base (dentro, junto do zero); o que não cabe dentro vai para fora.
 */
function Colunas({ w, h, t, f, o, area, onDica }: { w: number; h: number; t: TabelaDoGrafico; f: Formatador; o: OpcoesDeGrafico; area: boolean; onDica: (d: Dica | null) => void }) {
  const [foco, setFoco] = useState<number | null>(null);
  const gradiente = `grafico-${useId().replace(/:/g, "")}`;
  const n = t.categorias.length;
  const k = t.series.length;
  const valores = t.series.flatMap((s) => s.valores).filter(ehNumero);
  if (!n || !k) return <Vazio />;
  const comRotulos = o.comRotulos ?? !area;
  const posicao = area ? "EXTERNO" : (o.rotulosDasBarras ?? "EXTERNO");
  const e = escalaDosValores(valores.length ? valores : [0], f.fator);
  const min = comRotulos ? Math.min(0, ...valores) : e.min;
  const max = comRotulos ? Math.max(0, ...valores) : e.max;
  const marcas = e.marcas.map((m) => ({ v: m, texto: rotuloDaMarca(m, f.fator, e.casas, f.unidade === "%") }));
  const esquerda = comRotulos ? 2 : Math.max(...marcas.map((m) => larguraDe(m.texto, 10))) + 8;
  const direita = 2;
  const faixa = (w - esquerda - direita) / n;
  // As colunas dos cards: 73% da faixa da categoria, divididas pelas séries, sem vão entre elas.
  const coluna = Math.max(1, (faixa * 0.73) / k);
  const grupo = coluna * k;
  const maisLargo = Math.max(0, ...valores.map((v) => larguraDe(f.curto(v))));
  // A caixa do rótulo deitada cabe na largura da coluna (na área, na faixa de cada série); sem caber, em pé, como nos cards.
  const emPe = comRotulos && maisLargo + 6 > (area ? faixa / k : coluna) - 2;
  const espacoDoRotulo = comRotulos ? (emPe ? maisLargo + 6 : FONTE + 4) + 5 : 0;
  const temNegativos = valores.some((v) => v < 0);
  const baixo = FONTE + 8;
  const topo = comRotulos ? espacoDoRotulo : 8;
  const pe = comRotulos && temNegativos ? espacoDoRotulo : 0;
  const y0 = topo;
  const y1 = h - baixo - pe;
  if (y1 - y0 < 20) return <Vazio texto="Aumente o bloco para ver o gráfico." />;
  const y = (v: number) => y0 + ((max - v) / (max - min || 1)) * (y1 - y0);
  const zero = y(0);
  const centro = (i: number) => esquerda + (i + 0.5) * faixa;
  const xColuna = (i: number, j: number) => centro(i) - grupo / 2 + j * coluna;
  const dicaDa = (i: number): Dica => ({
    x: centro(i),
    y: y0,
    titulo: t.categorias[i],
    linhas: t.series.map((s) => ({ cor: s.cor, nome: s.nome, valor: f.completo(s.valores[i]) })),
  });
  // Os rótulos de cada valor: dentro da coluna (o texto na cor que lê sobre ela) ou, por fora, na caixa dos cards.
  const rotulos: React.ReactNode[] = [];
  if (comRotulos) {
    t.series.forEach((s, j) =>
      s.valores.forEach((v, i) => {
        if (!ehNumero(v)) return;
        const texto = f.curto(v);
        const largura = larguraDe(texto);
        // Na área, cada série na sua faixa da categoria, da esquerda para a direita (como nos cards).
        const xc = area ? esquerda + i * faixa + (j + 0.5) * (faixa / k) : xColuna(i, j) + coluna / 2;
        const yv = y(v);
        const negativo = v < 0;
        const altura = Math.abs(zero - yv);
        const deitadoDentro = largura <= coluna - 4 && altura >= FONTE + 6;
        const emPeDentro = altura >= largura + 8 && coluna >= FONTE + 2;
        const dentro = !area && posicao !== "EXTERNO" && (deitadoDentro || emPeDentro);
        const chave = `${j}-${i}`;
        if (dentro) {
          const cor = textoSobre(s.cor);
          const naBase = posicao === "BASE";
          if (deitadoDentro) {
            const yt = naBase ? (negativo ? zero + FONTE + 2 : zero - 5) : negativo ? yv - 5 : yv + FONTE + 2;
            rotulos.push(
              <text key={chave} x={xc} y={yt} textAnchor="middle" fontSize={FONTE} fontWeight={700} style={{ fill: cor }}>
                {texto}
              </text>,
            );
          } else {
            // Em pé, lido de baixo para cima: na ponta, encostado nela; na base, a partir do zero.
            const ancora = naBase ? (negativo ? zero + 4 : zero - 4) : negativo ? yv - 4 : yv + 4;
            const fim = naBase ? negativo : !negativo;
            rotulos.push(
              <text key={chave} x={xc} y={ancora} transform={`rotate(-90 ${xc} ${ancora})`} textAnchor={fim ? "end" : "start"} dominantBaseline="central" fontSize={FONTE} fontWeight={700} style={{ fill: cor }}>
                {texto}
              </text>,
            );
          }
          return;
        }
        const yf = area ? yv : negativo ? Math.max(yv, zero) : Math.min(yv, zero);
        rotulos.push(<RotuloEmCaixa key={chave} x={xc} y={yf} texto={texto} cor={s.cor} emPe={emPe} negativo={negativo} />);
      }),
    );
  }
  // Os trechos contínuos de cada série (um valor vazio interrompe a linha e a área).
  const trechos = (valoresDaSerie: Array<number | null>) => {
    const r: Array<Array<{ i: number; v: number }>> = [];
    let atual: Array<{ i: number; v: number }> = [];
    valoresDaSerie.forEach((v, i) => {
      if (ehNumero(v)) atual.push({ i, v });
      else if (atual.length) {
        r.push(atual);
        atual = [];
      }
    });
    if (atual.length) r.push(atual);
    return r;
  };
  const primeira = t.series[0];
  const degrade = degradeDoRealizado(primeira.valores.map((v) => ({ mes: "", realizado: v, orcado: null })));
  const umPonto = n === 1;
  const losango = (s: SerieDaTabela, i: number, v: number) => (
    <rect key={i} x={centro(i) - 3.5} y={y(v) - 3.5} width={7} height={7} transform={`rotate(45 ${centro(i)} ${y(v)})`} strokeWidth={1} className="stroke-white" style={{ fill: s.cor }} />
  );
  return (
    <svg width={w} height={h} className="block overflow-visible" role="img" aria-label="Gráfico">
      <defs>
        <linearGradient id={gradiente} x1="0" y1={y0} x2="0" y2={y1} gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: primeira.cor }} stopOpacity={degrade.topo} />
          <stop offset={`${((zero - y0) / (y1 - y0 || 1)) * 100}%`} style={{ stopColor: primeira.cor }} stopOpacity={0} />
          <stop offset="100%" style={{ stopColor: primeira.cor }} stopOpacity={degrade.base} />
        </linearGradient>
      </defs>
      {/* A grade nas marcas da escala de dentro (sem os rótulos) e os números dela à esquerda, como nos cards. */}
      {!comRotulos
        ? marcas.map((m, q) => (
            <g key={m.v}>
              {Math.abs(m.v) > 1e-12 && q > 0 && q < marcas.length - 1 ? <line x1={esquerda} x2={w - direita} y1={y(m.v)} y2={y(m.v)} strokeWidth={1} style={{ stroke: "var(--cor-grafico-grade)" }} /> : null}
              <text x={esquerda - 6} y={y(m.v)} textAnchor="end" dominantBaseline="central" fontSize={10} fontWeight={700} className="fill-gray-500">
                {m.texto}
              </text>
            </g>
          ))
        : null}
      {foco !== null ? <rect x={esquerda + foco * faixa} y={0} width={faixa} height={y1 + pe} className="fill-gray-100" /> : null}
      {area ? (
        umPonto ? (
          // Um ponto só, como nos cards: a primeira série numa coluna (metade dos 73%) com o degradê e o contorno; as demais em linhas.
          <g>
            {ehNumero(primeira.valores[0]) ? (
              <rect
                x={centro(0) - (faixa * 0.73) / 4}
                y={Math.min(y(primeira.valores[0]), zero)}
                width={(faixa * 0.73) / 2}
                height={Math.max(Math.abs(y(primeira.valores[0]) - zero), 1)}
                fill={`url(#${gradiente})`}
                strokeWidth={2}
                style={{ stroke: primeira.cor }}
              />
            ) : null}
            {t.series.slice(1).map((s, j) => {
              const v = s.valores[0];
              return ehNumero(v) ? <line key={j} x1={esquerda} x2={w - direita} y1={y(v)} y2={y(v)} strokeWidth={2} style={{ stroke: s.cor }} /> : null;
            })}
          </g>
        ) : (
          <g>
            {/* A área da primeira série, com o degradê. */}
            {trechos(primeira.valores).map((tr, q) =>
              tr.length > 1 ? <path key={q} d={`M${centro(tr[0].i)},${zero} ${tr.map((p) => `L${centro(p.i)},${y(p.v)}`).join(" ")} L${centro(tr[tr.length - 1].i)},${zero} Z`} fill={`url(#${gradiente})`} /> : null,
            )}
            {/* As linhas de todas as séries; os losangos das demais e, por cima, os da primeira. */}
            {t.series.map((s, j) =>
              trechos(s.valores).map((tr, q) =>
                tr.length > 1 ? <polyline key={`${j}-${q}`} points={tr.map((p) => `${centro(p.i)},${y(p.v)}`).join(" ")} fill="none" strokeWidth={2} style={{ stroke: s.cor }} /> : null,
              ),
            )}
            {[...t.series.slice(1), primeira].map((s, j) => (
              <g key={`l-${j}`}>{s.valores.map((v, i) => (ehNumero(v) ? losango(s, i, v) : null))}</g>
            ))}
          </g>
        )
      ) : (
        t.series.map((s, j) =>
          s.valores.map((v, i) =>
            ehNumero(v) ? <rect key={`${j}-${i}`} x={xColuna(i, j)} y={Math.min(y(v), zero)} width={coluna} height={Math.max(Math.abs(y(v) - zero), 1)} style={{ fill: s.cor }} /> : null,
          ),
        )
      )}
      <line x1={esquerda} x2={w - direita} y1={zero} y2={zero} stroke="#9ca3af" strokeWidth={1.5} />
      {rotulos}
      {/* As categorias embaixo, cortadas na largura da faixa. */}
      {t.categorias.map((c, i) => (
        <text key={i} x={centro(i)} y={h - 4} textAnchor="middle" fontSize={FONTE} className="fill-gray-600">
          <title>{c}</title>
          {caber(c, faixa - 4)}
        </text>
      ))}
      {/* As faixas das categorias, para a dica. */}
      {t.categorias.map((_, i) => (
        <rect
          key={`d-${i}`}
          x={esquerda + i * faixa}
          y={0}
          width={faixa}
          height={h}
          fill="transparent"
          onMouseEnter={() => {
            setFoco(i);
            onDica(dicaDa(i));
          }}
          onMouseLeave={() => {
            setFoco(null);
            onDica(null);
          }}
        />
      ))}
    </svg>
  );
}

function Vazio({ texto = "Sem valores para o gráfico." }: { texto?: string }) {
  return <div className="flex h-full items-center justify-center text-center text-xs text-gray-500">{texto}</div>;
}

/* ------------------------------------------------------------------ Radar */

/**
 * O Radar: um eixo por categoria (três ou mais), do centro (o menor valor da escala) à borda (o maior), com os anéis da escala; um
 * polígono por série, preenchido ou só o contorno, com os pontos. Os rótulos dos valores por dentro ou por fora do polígono.
 */
function Radar({ w, h, t, f, o, onDica }: { w: number; h: number; t: TabelaDoGrafico; f: Formatador; o: OpcoesDeGrafico; onDica: (d: Dica | null) => void }) {
  const n = t.categorias.length;
  if (n < 3) return <Vazio texto="O radar precisa de três ou mais categorias (os meses ou os itens)." />;
  const valores = t.series.flatMap((s) => s.valores).filter(ehNumero);
  const e = escalaDosValores(valores.length ? valores : [0], f.fator);
  const comRotulos = o.comRotulos ?? false;
  const fora = (o.rotulosDoRadar ?? "FORA") === "FORA";
  // Com os rótulos por fora, as categorias um pouco mais longe (os rótulos dos valores ficam entre elas e o polígono).
  const afastamento = comRotulos && fora ? 18 : 0;
  const margemX = Math.min(w * 0.22, Math.max(...t.categorias.map((c) => larguraDe(c))) + 14 + afastamento);
  const margemY = FONTE * 2 + 4 + afastamento;
  const raio = Math.max(10, Math.min(w / 2 - margemX, h / 2 - margemY));
  const cx = w / 2;
  const cy = h / 2;
  const angulo = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const r = (v: number) => ((Math.min(Math.max(v, e.min), e.max) - e.min) / (e.max - e.min || 1)) * raio;
  const ponto = (i: number, d: number) => ({ x: cx + d * Math.cos(angulo(i)), y: cy + d * Math.sin(angulo(i)) });
  // Os rótulos das séries no mesmo eixo, lado a lado (na perpendicular do eixo), para não se encobrirem.
  const larguraDoRotulo = Math.max(16, ...valores.map((v) => larguraDe(f.curto(v), 11))) + 4;
  const anel = (d: number) =>
    Array.from({ length: n }, (_, i) => ponto(i, d))
      .map((p) => `${p.x},${p.y}`)
      .join(" ");
  const dicaDa = (i: number): Dica => {
    const p = ponto(i, raio);
    return { x: p.x, y: Math.max(0, p.y - 20), titulo: t.categorias[i], linhas: t.series.map((s) => ({ cor: s.cor, nome: s.nome, valor: f.completo(s.valores[i]) })) };
  };
  return (
    <svg width={w} height={h} className="block overflow-visible" role="img" aria-label="Gráfico de radar">
      {e.marcas
        .filter((m) => m > e.min)
        .map((m) => (
          <polygon key={m} points={anel(r(m))} fill="none" strokeWidth={1} style={{ stroke: "var(--cor-grafico-grade)" }} />
        ))}
      {t.categorias.map((_, i) => {
        const p = ponto(i, raio);
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} strokeWidth={1} style={{ stroke: "var(--cor-grafico-grade)" }} />;
      })}
      {/* As marcas da escala no eixo de cima (sem os rótulos dos valores). */}
      {!comRotulos
        ? e.marcas
            .filter((m) => m > e.min)
            .map((m) => (
              <text key={`m-${m}`} x={cx + 4} y={cy - r(m)} dominantBaseline="central" fontSize={10} className="fill-gray-500 stroke-white" style={CONTORNO}>
                {rotuloDaMarca(m, f.fator, e.casas, f.unidade === "%")}
              </text>
            ))
        : null}
      {t.series.map((s, j) => {
        const pts = s.valores.map((v, i) => ponto(i, r(ehNumero(v) ? v : e.min)));
        return (
          <g key={j}>
            <polygon
              points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
              strokeWidth={2}
              strokeLinejoin="round"
              style={{ stroke: s.cor, fill: o.preenchido === false ? "none" : s.cor, fillOpacity: o.preenchido === false ? 0 : 0.18 }}
            />
            {s.valores.map((v, i) => (ehNumero(v) ? <circle key={i} cx={pts[i].x} cy={pts[i].y} r={4} strokeWidth={2} className="stroke-white" style={{ fill: s.cor }} /> : null))}
          </g>
        );
      })}
      {comRotulos
        ? t.series.flatMap((s, j) =>
            s.valores.map((v, i) => {
              if (!ehNumero(v)) return null;
              const d = Math.max(0, r(v) + (fora ? 14 : -14));
              const p = ponto(i, d);
              const lado = (j - (t.series.length - 1) / 2) * larguraDoRotulo;
              return (
                <text key={`r-${j}-${i}`} x={p.x - lado * Math.sin(angulo(i))} y={p.y + lado * Math.cos(angulo(i))} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} className="fill-gray-900 stroke-white" style={CONTORNO}>
                  {f.curto(v)}
                </text>
              );
            }),
          )
        : null}
      {t.categorias.map((c, i) => {
        const p = ponto(i, raio + 10 + afastamento);
        const cos = Math.cos(angulo(i));
        const sin = Math.sin(angulo(i));
        return (
          <text
            key={`c-${i}`}
            x={p.x}
            y={p.y}
            textAnchor={cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle"}
            dominantBaseline={sin > 0.3 ? "hanging" : sin < -0.3 ? "auto" : "central"}
            fontSize={FONTE}
            className="fill-gray-600"
          >
            <title>{c}</title>
            {caber(c, margemX - 12)}
          </text>
        );
      })}
      {/* Os pontos de cada eixo, para a dica. */}
      {t.categorias.map((_, i) => {
        const p = ponto(i, raio);
        return <line key={`d-${i}`} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="transparent" strokeWidth={16} onMouseEnter={() => onDica(dicaDa(i))} onMouseLeave={() => onDica(null)} />;
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ Pizza e Rosca */

/** As fatias da pizza: os valores positivos da primeira série; depois da sexta maior, as menores juntam-se em "Outros". */
export function fatiasDaPizza(t: TabelaDoGrafico) {
  const s = t.series[0];
  const todas = (s?.valores ?? []).flatMap((v, i) =>
    ehNumero(v) && v > 0 ? [{ nome: t.categorias[i], valor: v, cor: t.coresDasCategorias[i] ?? COR_DOS_OUTROS, espessura: t.espessuras[i] ?? 100, i }] : [],
  );
  const foraDela = (s?.valores ?? []).some((v) => ehNumero(v) && v <= 0);
  if (todas.length <= 6) return { fatias: todas, foraDela };
  const maiores = new Set([...todas].sort((a, b) => b.valor - a.valor).slice(0, 6).map((x) => x.i));
  // As que ficam: a cor escolhida ou a da ordem delas.
  const ficam = todas.filter((x) => maiores.has(x.i)).map((x, k) => ({ ...x, cor: t.coresEscolhidas[x.i] ? x.cor : CORES_DAS_SERIES[k] }));
  const outros = todas.filter((x) => !maiores.has(x.i)).reduce((soma, x) => soma + x.valor, 0);
  return { fatias: [...ficam, { nome: "Outros", valor: outros, cor: COR_DOS_OUTROS, espessura: 100, i: -1 }], foraDela };
}

/** O caminho de uma fatia (do ângulo a0 ao a1, em radianos, a partir das 12 h, no sentido do relógio), entre os raios r0 e r1. */
function caminhoDaFatia(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  if (a1 - a0 >= 2 * Math.PI - 1e-6) {
    // O círculo inteiro: duas metades.
    return `${caminhoDaFatia(cx, cy, r0, r1, a0, a0 + Math.PI)} ${caminhoDaFatia(cx, cy, r0, r1, a0 + Math.PI, a1)}`;
  }
  const p = (r: number, a: number) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  if (r0 <= 0) return `M${cx},${cy} L${p(r1, a0)} A${r1},${r1} 0 ${grande} 1 ${p(r1, a1)} Z`;
  return `M${p(r1, a0)} A${r1},${r1} 0 ${grande} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0},${r0} 0 ${grande} 0 ${p(r0, a0)} Z`;
}

/**
 * A Pizza ou a Rosca (a abertura, de 0 a 90% do diâmetro): a participação de cada categoria no total da primeira série. Os rótulos:
 * Anotação (por fora, com a linha até a fatia), Interno (dentro das fatias, os que cabem) ou Centralizado (na rosca: a participação da
 * maior fatia, no meio). Com uma fatia só, ela ocupa o percentual do valor (no formato em %; nos outros, o círculo inteiro), e o
 * resto é uma linha em círculo no meio da espessura da fatia. A Espessura da Fatia (14/12/2026, pedido do Adão): cada fatia com 0 a
 * 100% da espessura da pizza (do centro à borda) ou da rosca (da abertura à borda), centralizada no meio dela; com 0%, uma linha.
 */
function Pizza({ w, h, t, f, o, percentual, onDica }: { w: number; h: number; t: TabelaDoGrafico; f: Formatador; o: OpcoesDeGrafico; percentual: boolean; onDica: (d: Dica | null) => void }) {
  const { fatias } = fatiasDaPizza(t);
  if (!fatias.length) return <Vazio texto="A pizza precisa de valores positivos na primeira série." />;
  const total = fatias.reduce((s, x) => s + x.valor, 0);
  const abertura = Math.min(90, Math.max(0, o.abertura ?? 0)) / 100;
  const comRotulos = o.comRotulos ?? true;
  const modo = o.rotulosDaPizza === "CENTRO" && abertura === 0 ? "INTERNO" : (o.rotulosDaPizza ?? "ANOTACAO");
  const unica = fatias.length === 1;
  // Com uma fatia: o percentual dela (no formato em %), ou o círculo inteiro.
  const fracaoUnica = unica && percentual ? Math.min(1, Math.max(0, fatias[0].valor)) : 1;
  const texto = (x: { valor: number }) => (unica && percentual ? f.curto(x.valor) : o.conteudoDaPizza === "VALOR" ? f.curto(x.valor) : participacao(x.valor / total));
  const anotacao = comRotulos && modo === "ANOTACAO";
  const margemX = anotacao ? Math.min(w * 0.3, Math.max(...fatias.map((x) => larguraDe(`${x.nome} ${texto(x)}`))) + 26) : 6;
  const margemY = anotacao ? FONTE + 6 : 6;
  const r1 = Math.max(8, Math.min(w / 2 - margemX, h / 2 - margemY));
  const r0 = r1 * abertura;
  const cx = w / 2;
  const cy = h / 2;
  // Os ângulos de cada fatia: o início é a soma das anteriores.
  const fracoes = fatias.map((x) => (unica ? fracaoUnica : x.valor / total));
  // O meio da espessura (da pizza ou da rosca) e os raios de cada fatia pela Espessura da Fatia, centralizada nele.
  const meioDaEspessura = (r0 + r1) / 2;
  const arcos = fatias.map((x, k) => {
    const a0 = fracoes.slice(0, k).reduce((s, q) => s + q, 0) * 2 * Math.PI;
    const a1 = a0 + fracoes[k] * 2 * Math.PI;
    const espessura = ((r1 - r0) * x.espessura) / 100;
    return { ...x, a0, a1, meio: (a0 + a1) / 2, dentro: meioDaEspessura - espessura / 2, fora: meioDaEspessura + espessura / 2 };
  });
  const dicaDa = (x: (typeof arcos)[number]): Dica => ({
    x: cx + x.fora * Math.sin(x.meio),
    y: Math.max(0, cy - x.fora * Math.cos(x.meio) - 20),
    titulo: x.nome,
    linhas: [{ cor: x.cor, nome: t.series[0]?.nome ?? "", valor: `${f.completo(x.valor)}${unica ? "" : ` (${participacao(x.valor / total)})`}` }],
  });
  // As anotações: a linha da fatia até o lado, e o texto; em cada lado, umas abaixo das outras, sem se encobrirem.
  const anotacoes = anotacao
    ? (["direita", "esquerda"] as const).flatMap((lado) => {
        const doLado = arcos.filter((x) => (Math.sin(x.meio) >= 0) === (lado === "direita")).map((x) => ({ x, y: cy - (r1 + 10) * Math.cos(x.meio) }));
        doLado.sort((p, q) => p.y - q.y);
        let ultimo = -Infinity;
        for (const p of doLado) {
          p.y = Math.max(p.y, ultimo + FONTE + 4);
          ultimo = p.y;
        }
        const excesso = ultimo - (h - 4);
        if (excesso > 0) doLado.forEach((p) => (p.y -= excesso));
        return doLado.map((p) => ({ ...p, lado }));
      })
    : [];
  const maior = arcos.reduce((m, x) => (x.valor > m.valor ? x : m), arcos[0]);
  return (
    <svg width={w} height={h} className="block overflow-visible" role="img" aria-label="Gráfico de pizza">
      {arcos.map((x, k) =>
        x.fora - x.dentro < 2 ? (
          // A fatia de espessura zero (ou quase): a linha no meio da espessura, na cor dela.
          x.a1 - x.a0 >= 2 * Math.PI - 1e-6 ? (
            <circle key={k} cx={cx} cy={cy} r={meioDaEspessura} fill="none" strokeWidth={2} style={{ stroke: x.cor }} onMouseEnter={() => onDica(dicaDa(x))} onMouseLeave={() => onDica(null)} />
          ) : (
            <path
              key={k}
              d={`M${cx + meioDaEspessura * Math.sin(x.a0)},${cy - meioDaEspessura * Math.cos(x.a0)} A${meioDaEspessura},${meioDaEspessura} 0 ${x.a1 - x.a0 > Math.PI ? 1 : 0} 1 ${cx + meioDaEspessura * Math.sin(x.a1)},${cy - meioDaEspessura * Math.cos(x.a1)}`}
              fill="none"
              strokeWidth={2}
              style={{ stroke: x.cor }}
              onMouseEnter={() => onDica(dicaDa(x))}
              onMouseLeave={() => onDica(null)}
            />
          )
        ) : (
          <path
            key={k}
            d={caminhoDaFatia(cx, cy, x.dentro, x.fora, x.a0, x.a1)}
            // O vão branco entre as fatias, menos nas fatias finas (o vão as apagaria).
            strokeWidth={unica || x.fora - x.dentro < 8 ? 0 : 2}
            strokeLinejoin="round"
            className="stroke-white"
            style={{ fill: x.cor }}
            onMouseEnter={() => onDica(dicaDa(x))}
            onMouseLeave={() => onDica(null)}
          />
        ),
      )}
      {/* O resto da fatia única: a linha em círculo no meio da espessura dela. */}
      {unica && fracaoUnica <= 0 ? <circle cx={cx} cy={cy} r={(r0 + r1) / 2} fill="none" strokeWidth={2} className="stroke-gray-300" /> : null}
      {unica && fracaoUnica > 0 && fracaoUnica < 1 ? (
        <path
          d={`M${cx + ((r0 + r1) / 2) * Math.sin(arcos[0].a1)},${cy - ((r0 + r1) / 2) * Math.cos(arcos[0].a1)} A${(r0 + r1) / 2},${(r0 + r1) / 2} 0 ${1 - fracaoUnica > 0.5 ? 1 : 0} 1 ${cx},${cy - (r0 + r1) / 2}`}
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          className="stroke-gray-300"
        />
      ) : null}
      {comRotulos && modo === "INTERNO"
        ? arcos.map((x, k) => {
            // No meio da fatia (na pizza inteira, um pouco para fora do meio, onde a fatia é mais larga).
            const rm = x.dentro <= 0 ? x.fora * 0.62 : (x.dentro + x.fora) / 2;
            const tx = texto(x);
            // Só o que cabe no arco da fatia e na espessura dela (os demais ficam na legenda e na dica).
            if ((x.a1 - x.a0) * rm < larguraDe(tx) + 6 || x.fora - x.dentro < FONTE + 4) return null;
            return (
              <text key={`i-${k}`} x={cx + rm * Math.sin(x.meio)} y={cy - rm * Math.cos(x.meio)} textAnchor="middle" dominantBaseline="central" fontSize={FONTE} fontWeight={600} style={{ fill: textoSobre(x.cor) }}>
                {tx}
              </text>
            );
          })
        : null}
      {comRotulos && modo === "CENTRO" ? (
        <g>
          <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={Math.max(14, Math.min(48, r0 * 0.42))} fontWeight={700} className="fill-gray-900">
            {texto(maior)}
          </text>
          {r0 > 40 ? (
            <text x={cx} y={cy + Math.max(14, Math.min(48, r0 * 0.42)) * 0.75 + 6} textAnchor="middle" dominantBaseline="hanging" fontSize={FONTE} className="fill-gray-600">
              {caber(maior.nome, r0 * 1.6)}
            </text>
          ) : null}
        </g>
      ) : null}
      {anotacoes.map(({ x, y: yt, lado }, k) => {
        const sentido = lado === "direita" ? 1 : -1;
        const p1 = { x: cx + (x.fora + 2) * Math.sin(x.meio), y: cy - (x.fora + 2) * Math.cos(x.meio) };
        const p2 = { x: cx + (r1 + 10) * Math.sin(x.meio), y: yt };
        const xFim = cx + sentido * (r1 + 18);
        return (
          <g key={`a-${k}`}>
            <polyline points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${xFim},${yt}`} fill="none" strokeWidth={1} className="stroke-gray-400" />
            <text x={xFim + sentido * 4} y={yt} textAnchor={lado === "direita" ? "start" : "end"} dominantBaseline="central" fontSize={FONTE}>
              <tspan className="fill-gray-700">{caber(x.nome, margemX - larguraDe(texto(x)) - 30)} </tspan>
              <tspan fontWeight={700} className="fill-gray-900">
                {texto(x)}
              </tspan>
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ Atingimento */

const COR_DA_FAIXA = (c: CorDaFaixa, cores: Cores) =>
  c === "VERDE" ? (cores === "daltonismo" ? "var(--color-blue-600)" : "var(--color-green-600)") : c === "VERMELHO" ? "var(--color-red-600)" : c === "AMARELO" ? "var(--color-yellow-500)" : null;

/** O que o ponteiro mostra: o escolhido; sem a escolha, o atingimento quando há o segundo valor (a meta), e o valor quando não há. */
export function mostrarDoAtingimento(o: OpcoesDeGrafico, t: TabelaDoGrafico): "VALOR" | "ATINGIMENTO" {
  if (o.mostrar) return o.mostrar;
  const { meta } = valorEMeta(t);
  return ehNumero(meta) && meta !== 0 ? "ATINGIMENTO" : "VALOR";
}

/**
 * A escala e as faixas do Atingimento, de início: no atingimento, de −50% a +50% (até o valor, se passar) com o vermelho até −10%, o
 * amarelo até 0% e o verde depois; no valor, do zero a um pouco acima do maior (o valor ou a meta), com o vermelho até 90% da meta,
 * o amarelo até a meta e o verde depois (sem a meta, sem faixas).
 */
export function escalaDoAtingimento(o: OpcoesDeGrafico, t: TabelaDoGrafico, f: Formatador) {
  const modo = mostrarDoAtingimento(o, t);
  const { valor, meta } = valorEMeta(t);
  const v = modo === "ATINGIMENTO" ? (ehNumero(valor) && ehNumero(meta) && meta !== 0 ? valor / meta - 1 : null) : valor;
  let min: number;
  let max: number;
  if (modo === "ATINGIMENTO") {
    const limite = Math.max(0.5, Math.ceil(Math.abs(v ?? 0) * 1.2 * 10) / 10);
    min = -limite;
    max = limite;
  } else {
    const e = escalaDosValores([valor, meta !== null ? meta * 1.2 : null, ehNumero(valor) ? valor * 1.15 : null].filter(ehNumero), f.fator);
    min = e.min;
    max = e.max || 1;
  }
  min = o.minimo ?? min;
  max = o.maximo ?? max;
  if (!(max > min)) max = min + 1;
  const faixas =
    o.faixas ??
    (modo === "ATINGIMENTO"
      ? [
          { ate: -0.1, cor: "VERMELHO" as const },
          { ate: 0, cor: "AMARELO" as const },
          { ate: max, cor: "VERDE" as const },
        ]
      : ehNumero(meta)
        ? [
            { ate: meta * 0.9, cor: "VERMELHO" as const },
            { ate: meta, cor: "AMARELO" as const },
            { ate: max, cor: "VERDE" as const },
          ]
        : []);
  return { modo, v, valor, meta, min, max, faixas };
}

/**
 * O Atingimento: o velocímetro (240°), com as faixas de cor na escala (verde — azul com a Acessibilidade Daltonismo —, vermelho,
 * amarelo ou nenhuma; cada faixa vai do fim da anterior até o valor dela), as marcas, o ponteiro no valor e, no meio de baixo, o valor
 * (ou o atingimento, com o sinal) e os dois valores comparados. A meta fica marcada na escala (no atingimento, o 0%).
 */
function Velocimetro({ w, h, t, f, o, cores }: { w: number; h: number; t: TabelaDoGrafico; f: Formatador; o: OpcoesDeGrafico; cores: Cores }) {
  const { modo, v, valor, meta, min, max, faixas } = escalaDoAtingimento(o, t, f);
  const { nomeDoValor, nomeDaMeta } = valorEMeta(t);
  const atingimento = modo === "ATINGIMENTO";
  // O raio cabe na largura e na altura: o arco, o valor (no vão de baixo) e a linha dos dois valores embaixo dele.
  const raio = Math.max(20, Math.min(w / 2 - 8, (h - 14) / 1.62));
  const cx = w / 2;
  const cy = 6 + raio;
  const espessura = Math.max(8, raio * 0.13);
  const INICIO = (-120 * Math.PI) / 180;
  const VARREDURA = (240 * Math.PI) / 180;
  const angulo = (x: number) => INICIO + ((Math.min(Math.max(x, min), max) - min) / (max - min)) * VARREDURA;
  const ponto = (r: number, a: number) => ({ x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) });
  // As marcas: o passo prático na unidade mostrada (o % no atingimento).
  const fator = atingimento ? 100 : f.fator;
  const passo = passoPratico(((max - min) * fator) / 6) / fator;
  const marcas: number[] = [];
  for (let m = Math.ceil(min / passo - 1e-9) * passo; m <= max + passo * 1e-6; m += passo) marcas.push(Math.abs(m) < passo * 1e-6 ? 0 : Number(m.toPrecision(12)));
  const casas = passo * fator >= 1 ? 0 : Math.min(2, Math.ceil(-Math.log10(passo * fator) - 1e-9));
  const rotuloDaEscala = (m: number) => (atingimento ? `${m > 0 ? "+" : ""}${rotuloDaMarca(m, 100, casas, true)}` : rotuloDaMarca(m, f.fator, casas, f.unidade === "%"));
  const ordenadas = [...faixas].sort((p, q) => p.ate - q.ate);
  const textoDoValor = ehNumero(v) ? (atingimento ? comSinal(v) : f.completo(v)) : "Sem valor";
  // O valor no vão de baixo, sem encostar nos números das pontas da escala.
  const tamanhoDoValor = Math.max(14, Math.min(40, raio * 0.2, (raio * 1.25) / (textoDoValor.length * 0.6)));
  const yDoValor = cy + raio * 0.34;
  const agulha = ehNumero(v) ? angulo(v) : null;
  const pontoDaMeta = atingimento ? 0 : meta;
  return (
    <svg width={w} height={h} className="block overflow-visible" role="img" aria-label={`Atingimento: ${atingimento ? comSinal(v) : f.completo(v)}`}>
      {/* A escala inteira (o trilho) e as faixas de cor por cima. */}
      <path d={caminhoDaFatia(cx, cy, raio - espessura, raio, INICIO, INICIO + VARREDURA)} className="fill-gray-200" />
      {ordenadas.map((x, k) => {
        const de = Math.max(min, k === 0 ? min : ordenadas[k - 1].ate);
        const ate = Math.min(max, x.ate);
        const cor = COR_DA_FAIXA(x.cor, cores);
        if (!cor || !(ate > de)) return null;
        return <path key={k} d={caminhoDaFatia(cx, cy, raio - espessura, raio, angulo(de), angulo(ate))} style={{ fill: cor }} />;
      })}
      {/* As marcas e os números da escala, por dentro. */}
      {marcas.map((m, k) => {
        const a = angulo(m);
        const p1 = ponto(raio - espessura - 2, a);
        const p2 = ponto(raio - espessura - 9, a);
        const pt = ponto(raio - espessura - 22, a);
        return (
          <g key={k}>
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} strokeWidth={1.5} className="stroke-gray-500" />
            {raio > 70 ? (
              <text x={pt.x} y={pt.y} textAnchor="middle" dominantBaseline="central" fontSize={11} className="fill-gray-600">
                {rotuloDaEscala(m)}
              </text>
            ) : null}
          </g>
        );
      })}
      {marcas.slice(0, -1).map((m, k) => {
        const a = angulo(m + passo / 2);
        const p1 = ponto(raio - espessura - 2, a);
        const p2 = ponto(raio - espessura - 6, a);
        return <line key={`m-${k}`} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} strokeWidth={1} className="stroke-gray-400" />;
      })}
      {/* A meta na escala (no atingimento, o 0%). */}
      {ehNumero(pontoDaMeta) && pontoDaMeta >= min && pontoDaMeta <= max ? (
        <line {...(() => {
          const a = angulo(pontoDaMeta);
          const p1 = ponto(raio + 4, a);
          const p2 = ponto(raio - espessura - 3, a);
          return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
        })()} strokeWidth={3} strokeLinecap="round" className="stroke-gray-900">
          <title>{atingimento ? "0%: o valor igual ao comparado" : `${nomeDaMeta || "Meta"}: ${f.completo(meta)}`}</title>
        </line>
      ) : null}
      {/* O ponteiro e o eixo. */}
      {agulha !== null ? (
        <g>
          <polygon
            points={[ponto(raio - espessura - 4, agulha), ponto(6, agulha + Math.PI / 2), ponto(14, agulha + Math.PI), ponto(6, agulha - Math.PI / 2)].map((p) => `${p.x},${p.y}`).join(" ")}
            className="fill-gray-900"
          />
          <circle cx={cx} cy={cy} r={9} className="fill-gray-900" />
          <circle cx={cx} cy={cy} r={3} className="fill-white" />
        </g>
      ) : null}
      {/* O valor (ou o atingimento) e, embaixo, os dois valores comparados. */}
      <text x={cx} y={yDoValor} textAnchor="middle" dominantBaseline="central" fontSize={tamanhoDoValor} fontWeight={700} className="fill-gray-900">
        {textoDoValor}
      </text>
      {atingimento || ehNumero(meta) ? (
        <text x={cx} y={yDoValor + tamanhoDoValor * 0.55 + 6} textAnchor="middle" dominantBaseline="hanging" fontSize={FONTE} className="fill-gray-600">
          {caber(`${nomeDoValor || "Valor"} ${f.completo(valor)} · ${nomeDaMeta || "Meta"} ${f.completo(meta)}`, w - 8)}
        </text>
      ) : null}
    </svg>
  );
}
