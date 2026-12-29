import { escalaPratica } from "@/app/resultados-empresariais/components/MiniGrafico";

import { CENARIOS_DO_PROVA } from "./cenariosDoProva";
import type {
  DadosDoGrafico,
  FonteDoGrafico,
  FormatoDoGrafico,
  ItemDoGrafico,
  OpcoesDeGrafico,
  PeriodoDoGrafico,
  TipoDeGrafico,
  ValoresDoGrafico,
} from "../services/relatoriosExecutivosService";

/**
 * Os Gráficos dos slides (14/12/2026, pedido do Adão: Adicionar / Gráficos nos Relatórios Executivos e nos Painéis de Bordo): os
 * tipos, as cores das séries, o formato dos números, a tabela do gráfico (as categorias e as séries) a partir dos dados do SIG ou
 * colados e a leitura de uma tabela colada do Excel.
 */

/** Os tipos, na ordem do Adicionar, com o nome curto (o do menu) e o da explicação. */
export const TIPOS_DE_GRAFICO: Array<{ tipo: TipoDeGrafico; nome: string; detalhe: string }> = [
  { tipo: "BARRAS", nome: "Barras", detalhe: "Colunas lado a lado: os meses ou os itens, uma cor por série." },
  { tipo: "AREA", nome: "Área c/ Linhas", detalhe: "A área e a linha de cada série ao longo dos meses ou dos itens." },
  { tipo: "RADAR", nome: "Radar", detalhe: "Um eixo por categoria (três ou mais), um polígono por série." },
  { tipo: "PIZZA", nome: "Pizza/Rosca", detalhe: "A participação de cada categoria no total da primeira série." },
  { tipo: "ATINGIMENTO", nome: "Atingimento", detalhe: "O velocímetro: o ponteiro no valor atingido, com as faixas de cor." },
];
export const nomeDoTipo = (t: TipoDeGrafico) => TIPOS_DE_GRAFICO.find((x) => x.tipo === t)?.nome ?? t;

/**
 * As cores das séries, na ordem fixa (globals.css: o amarelo-ouro do Realizado e cinco cores conferidas para o daltonismo, nos dois
 * temas); depois da sexta, as categorias da pizza juntam-se em "Outros".
 */
// Com o valor do tema claro de reserva (o CSS de antes, sem as variáveis, ainda aberto no navegador).
const CLARAS = ["#ffcc00", "#257de0", "#f47230", "#00b894", "#6a4ce2", "#ee7fac"];
export const CORES_DAS_SERIES = CLARAS.map((c, k) => `var(--cor-serie-${k + 1}, ${c})`);
export const COR_DOS_OUTROS = "var(--cor-serie-outros, #9ca3af)";
/** A cor do texto dentro de uma cor (os rótulos internos): branco nas escuras, quase preto nas claras. */
const TEXTO_SOBRE: Record<string, string> = {
  [CORES_DAS_SERIES[1]]: "#ffffff",
  [CORES_DAS_SERIES[4]]: "#ffffff",
  "var(--cor-grafico-orcado)": "var(--cor-texto-rotulo-orcado)",
  "var(--cor-grafico-previsao)": "var(--cor-texto-rotulo-previsao)",
};
/** A cor escolhida (#rrggbb): o texto branco nas escuras (a luminância abaixo da metade). */
function luminancia(hex: string) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const textoSobre = (cor: string) => TEXTO_SOBRE[cor] ?? (/^#[0-9a-f]{6}$/i.test(cor) ? (luminancia(cor) < 0.5 ? "#ffffff" : "#111827") : "#111827");

/** As fontes do SIG, na ordem: o Realizado (no amarelo-ouro dos cards) e os cenários marcados (nas cores dos cards PROVA). */
export const FONTES: Array<{ fonte: FonteDoGrafico; rotulo: string; cor: string }> = [
  { fonte: "REALIZADO", rotulo: "Realizado", cor: CORES_DAS_SERIES[0] },
  ...CENARIOS_DO_PROVA.map((c) => ({ fonte: c.marcacao as FonteDoGrafico, rotulo: c.rotulo, cor: c.cor })),
];
const DA_FONTE = new Map(FONTES.map((f) => [f.fonte, f]));
export const rotuloDaFonte = (f: FonteDoGrafico) => DA_FONTE.get(f)?.rotulo ?? f;
export const corDaFonte = (f: FonteDoGrafico) => DA_FONTE.get(f)?.cor ?? COR_DOS_OUTROS;
/** As fontes escolhidas na ordem da lista (a do Realizado primeiro). */
export const naOrdem = (fontes: FonteDoGrafico[]) => FONTES.map((f) => f.fonte).filter((f) => fontes.includes(f));

/* ------------------------------------------------------------------ O formato dos números */

export const FORMATO_PADRAO: FormatoDoGrafico = { tipo: "MOEDA", casas: 0, escala: "MIL" };
/** O fator do valor para a unidade mostrada: ×100 no percentual; ÷1.000 nos milhares; ÷1.000.000 nos milhões. */
export const fatorDo = (f: FormatoDoGrafico) => (f.tipo === "PERCENTUAL" ? 100 : f.escala === "MIL" ? 1e-3 : f.escala === "MILHAO" ? 1e-6 : 1);
/** A unidade dos números do gráfico (o subtítulo): "R$ mil", "R$ milhões", "%", "mil"… (vazia no número sem escala). */
export function unidadeDo(f: FormatoDoGrafico) {
  if (f.tipo === "PERCENTUAL") return "%";
  const escala = f.escala === "MIL" ? "mil" : f.escala === "MILHAO" ? "milhões" : "";
  return f.tipo === "MOEDA" ? `R$${escala ? ` ${escala}` : ""}` : escala;
}
/** Os números do gráfico: `curto` (os rótulos e a escala: o número na unidade, com o % no percentual) e `completo` (as dicas). */
export function formatador(f: FormatoDoGrafico) {
  const nf = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: f.casas, maximumFractionDigits: f.casas });
  const fator = fatorDo(f);
  const unidade = unidadeDo(f);
  const curto = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : `${nf.format(v * fator)}${f.tipo === "PERCENTUAL" ? "%" : ""}`);
  return {
    fator,
    unidade,
    curto,
    completo: (v: number | null | undefined) => {
      if (v === null || v === undefined || !Number.isFinite(v)) return "—";
      if (f.tipo === "PERCENTUAL") return curto(v);
      if (f.tipo === "MOEDA") return `R$ ${curto(v)}${f.escala === "MIL" ? " mil" : f.escala === "MILHAO" ? " mi" : ""}`;
      return `${curto(v)}${f.escala === "MIL" ? " mil" : f.escala === "MILHAO" ? " mi" : ""}`;
    },
  };
}
export type Formatador = ReturnType<typeof formatador>;
/** O atingimento com o sinal (a regra do SIG: realizado ÷ comparado − 100%, “+6,5%” ou “-7,5%”). */
const umaCasa = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const comSinal = (v: number | null) => (v === null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${umaCasa.format(v * 100)}%`);
/** A participação na pizza (uma casa). */
export const participacao = (v: number) => `${umaCasa.format(v * 100)}%`;

/** O formato de início do gráfico pela unidade do primeiro indicador escolhido (ou da linha da DRE, em reais). */
export function formatoDaUnidade(unidade: string | null): FormatoDoGrafico {
  if (unidade === null) return FORMATO_PADRAO;
  if (unidade.includes("%")) return { tipo: "PERCENTUAL", casas: 1, escala: "UNIDADE" };
  if (/R\$/.test(unidade)) return { tipo: "MOEDA", casas: 2, escala: "UNIDADE" };
  return { tipo: "NUMERO", casas: 1, escala: "UNIDADE" };
}

/* ------------------------------------------------------------------ A tabela do gráfico */

export type SerieDaTabela = { nome: string; cor: string; valores: Array<number | null> };
/**
 * A tabela que o gráfico desenha: as categorias (os meses ou os itens), as séries (cada uma com a cor) e a cor de cada categoria
 * (as fatias da pizza); os avisos (as fórmulas com erro, as fontes sem cenário marcado) e a descrição do período.
 */
/**
 * `coresEscolhidas`: as categorias com a cor escolhida na paleta (as demais, na ordem; na pizza com "Outros", na ordem das que ficam).
 * `espessuras` (14/12/2026): a Espessura da Fatia de cada categoria na pizza, de 0 a 100%.
 */
export type TabelaDoGrafico = {
  categorias: string[];
  series: SerieDaTabela[];
  coresDasCategorias: string[];
  coresEscolhidas: boolean[];
  espessuras: number[];
  avisos: string[];
  periodo: string;
};
/** A Espessura da Fatia gravada (0 a 100%) ou, sem ela, a inteira. */
const daEspessura = (e: number | null | undefined) => (typeof e === "number" ? Math.min(100, Math.max(0, e)) : 100);

/** As cores de n categorias ou séries: a escolhida ou, sem ela, a da ordem. */
const cores = (n: number, escolhidas: Array<string | null | undefined> = []) => Array.from({ length: n }, (_, k) => escolhidas[k] || (CORES_DAS_SERIES[k] ?? COR_DOS_OUTROS));

/** O período mostrado no subtítulo: os meses, o mês ou o acumulado até o mês do documento. */
function descricaoDoPeriodo(periodo: PeriodoDoGrafico, v: ValoresDoGrafico, exercicioInteiro: boolean) {
  const mes = v.meses[v.ate - 1] ?? "";
  if (periodo === "MES") return `${mes}/${v.ano}`;
  if (periodo === "ACUMULADO") return v.ate === 1 ? `${mes}/${v.ano}` : `Acumulado JAN–${mes}/${v.ano}`;
  return `JAN–${exercicioInteiro ? "DEZ" : mes}/${v.ano}`;
}

/**
 * A tabela dos dados do SIG. Nos Meses, as categorias são os meses, e as séries, cada item em cada fonte (um item: a cor da fonte;
 * uma fonte: a cor do item na ordem). No Mês e no Acumulado, as categorias são os itens, e as séries, as fontes (na cor de cada uma).
 * No Atingimento, os Meses valem como o Acumulado.
 */
export function tabelaDoSig(d: Extract<DadosDoGrafico, { origem: "SIG" }>, v: ValoresDoGrafico, tipo: TipoDeGrafico): TabelaDoGrafico {
  const fontes = naOrdem(d.fontes);
  const periodo: PeriodoDoGrafico = tipo === "ATINGIMENTO" && d.periodo === "MESES" ? "ACUMULADO" : d.periodo;
  const avisos = [
    ...d.itens.flatMap((it, k) => (v.series[k]?.erro ? [`${it.nome || `Série ${k + 1}`}: ${v.series[k].erro}`] : [])),
    ...fontes.flatMap((f) => (v.fontes.find((x) => x.fonte === f)?.cenario ? [] : [`Nenhum cenário está marcado como ${rotuloDaFonte(f)}: a série fica sem valores.`])),
  ];
  const nomeDoItem = (it: ItemDoGrafico, k: number) => it.nome.trim() || `Série ${k + 1}`;
  if (periodo === "MESES") {
    const series: SerieDaTabela[] = [];
    d.itens.forEach((it, k) =>
      fontes.forEach((f) => {
        const n = series.length;
        series.push({
          nome: d.itens.length > 1 && fontes.length > 1 ? `${nomeDoItem(it, k)} · ${rotuloDaFonte(f)}` : d.itens.length > 1 ? nomeDoItem(it, k) : fontes.length > 1 ? rotuloDaFonte(f) : nomeDoItem(it, k),
          // Um item: a cor da fonte; uma fonte: a do item (a escolhida ou a da ordem); os dois, a da ordem das séries.
          cor: d.itens.length === 1 ? corDaFonte(f) : fontes.length === 1 ? it.cor || (CORES_DAS_SERIES[k] ?? COR_DOS_OUTROS) : (CORES_DAS_SERIES[n] ?? COR_DOS_OUTROS),
          valores: v.meses.map((_, m) => v.series[k]?.valores[f]?.meses[m] ?? null),
        });
      }),
    );
    return {
      categorias: v.meses,
      series,
      coresDasCategorias: cores(v.meses.length),
      coresEscolhidas: v.meses.map(() => false),
      espessuras: v.meses.map(() => 100),
      avisos,
      periodo: descricaoDoPeriodo(periodo, v, !!d.exercicioInteiro),
    };
  }
  const campo = periodo === "MES" ? "mes" : "acumulado";
  return {
    categorias: d.itens.map(nomeDoItem),
    series: fontes.map((f) => ({ nome: rotuloDaFonte(f), cor: corDaFonte(f), valores: d.itens.map((_, k) => v.series[k]?.valores[f]?.[campo] ?? null) })),
    coresDasCategorias: cores(d.itens.length, d.itens.map((it) => it.cor)),
    coresEscolhidas: d.itens.map((it) => !!it.cor),
    espessuras: d.itens.map((it) => daEspessura(it.espessura)),
    avisos,
    periodo: descricaoDoPeriodo(periodo, v, false),
  };
}

/** A tabela dos dados colados: as categorias (as linhas) e as séries (as colunas), nas cores da ordem. */
export function tabelaColada(d: Extract<DadosDoGrafico, { origem: "COLADO" }>): TabelaDoGrafico {
  return {
    categorias: d.categorias,
    series: d.series.map((s, k) => ({ nome: s.nome || `Série ${k + 1}`, cor: s.cor || (CORES_DAS_SERIES[k] ?? COR_DOS_OUTROS), valores: d.categorias.map((_, c) => s.valores[c] ?? null) })),
    coresDasCategorias: cores(d.categorias.length, d.coresDasCategorias ?? []),
    coresEscolhidas: d.categorias.map((_, k) => !!d.coresDasCategorias?.[k]),
    espessuras: d.categorias.map((_, k) => daEspessura(d.espessurasDasCategorias?.[k])),
    avisos: [],
    periodo: "",
  };
}

/**
 * O valor e a meta do Atingimento: o primeiro valor da primeira série e o da segunda série (no SIG, o primeiro item na primeira fonte
 * e na segunda); com uma série só, a segunda categoria dela.
 */
export function valorEMeta(t: TabelaDoGrafico) {
  const s1 = t.series[0];
  const s2 = t.series[1];
  if (!s1) return { valor: null, meta: null, nomeDoValor: "", nomeDaMeta: "" };
  if (s2) return { valor: s1.valores[0] ?? null, meta: s2.valores[0] ?? null, nomeDoValor: s1.nome, nomeDaMeta: s2.nome };
  return { valor: s1.valores[0] ?? null, meta: s1.valores[1] ?? null, nomeDoValor: t.categorias[0] ?? s1.nome, nomeDaMeta: t.categorias[1] ?? "" };
}

/* ------------------------------------------------------------------ As opções de início */

/** As opções de cada tipo, de início: com os rótulos nas barras e na pizza (a rosca, com a abertura de 50%), o radar preenchido. */
export function opcoesDoTipo(tipo: TipoDeGrafico, atuais: OpcoesDeGrafico = {}): OpcoesDeGrafico {
  const base: OpcoesDeGrafico = { comLegenda: true, ...atuais };
  if (tipo === "BARRAS") return { comRotulos: true, rotulosDasBarras: "EXTERNO", ...base };
  if (tipo === "AREA") return { comRotulos: false, ...base };
  if (tipo === "RADAR") return { comRotulos: false, preenchido: true, rotulosDoRadar: "FORA", ...base };
  if (tipo === "PIZZA") return { comRotulos: true, abertura: 50, rotulosDaPizza: "ANOTACAO", conteudoDaPizza: "PARTICIPACAO", ...base };
  return { ...base };
}

/** Os dados do SIG para o tipo: o Atingimento não usa os meses (passa ao acumulado). */
export function dadosParaOTipo(d: DadosDoGrafico, tipo: TipoDeGrafico): DadosDoGrafico {
  return tipo === "ATINGIMENTO" && d.origem === "SIG" && d.periodo === "MESES" ? { ...d, periodo: "ACUMULADO", exercicioInteiro: undefined } : d;
}

/* ------------------------------------------------------------------ A escala */

/** A escala prática dos valores (na unidade mostrada, como os cards): o mínimo, o máximo e as marcas, de volta na unidade dos dados. */
export function escalaDosValores(valores: number[], fator: number, comZero = true) {
  const lo = Math.min(...(comZero ? [0] : []), ...valores);
  const hi = Math.max(...(comZero ? [0] : []), ...valores);
  const e = escalaPratica(lo * fator, hi * fator);
  return { min: e.min / fator, max: e.max / fator, marcas: e.marcas.map((m) => m / fator), casas: e.casas };
}

/** As marcas da escala: o número na unidade mostrada, com as casas do passo (nenhuma com o passo inteiro). */
export function rotuloDaMarca(v: number, fator: number, casas: number, percentual: boolean) {
  const t = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(Math.abs(v * fator) < 1e-9 ? 0 : v * fator);
  return percentual ? `${t}%` : t;
}

/* ------------------------------------------------------------------ A tabela colada do Excel */

/**
 * Um número como o Excel o copia: "1.234,56", "R$ 1.234,56", "12,5%", "(1.234)" (negativo), "-"; também "1,234.56". `undefined`:
 * não é número (um texto); null: a célula vazia ou o traço.
 */
export function numeroDoExcel(texto: string): number | null | undefined {
  let s = texto.trim().replace(/ /g, " ");
  if (!s || /^[-–—]$/.test(s)) return null;
  const percentual = s.endsWith("%");
  const parenteses = /^\(.*\)$/.test(s);
  s = s.replace(/R\$|%|\(|\)|\s/g, "");
  let negativo = parenteses;
  if (s.startsWith("-")) {
    negativo = !negativo;
    s = s.slice(1);
  }
  let n: number;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^\d+(,\d+)?$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) || /^\d+\.\d+$/.test(s)) n = Number(s.replace(/,/g, ""));
  else return undefined;
  if (!Number.isFinite(n)) return undefined;
  return (negativo ? -n : n) / (percentual ? 100 : 1);
}

/** Os limites da tabela colada (os da gravação): 60 categorias e 12 séries. */
export const MAXIMO_DE_CATEGORIAS = 60;
export const MAXIMO_DE_SERIES = 12;

/**
 * A tabela colada do Excel (o texto com as células separadas por tabulação): a primeira linha, com textos, dá os nomes das séries; a
 * primeira coluna, com textos, as categorias. Com mais colunas que linhas (os meses na horizontal), as linhas viram as séries. Nula
 * quando o texto não é uma tabela com números (uma linha sem tabulação, ou sem nenhum número). `percentual`: algum valor veio com %.
 */
export function tabelaDoExcel(texto: string): (Extract<DadosDoGrafico, { origem: "COLADO" }> & { percentual: boolean; cortada: boolean }) | null {
  if (!texto.includes("\t")) return null;
  const linhas = texto
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.split("\t"))
    .filter((l) => l.some((c) => c.trim()));
  if (!linhas.length) return null;
  const largura = Math.max(...linhas.map((l) => l.length));
  const grade = linhas.map((l) => Array.from({ length: largura }, (_, k) => (l[k] ?? "").trim()));
  const ehNumero = (c: string) => numeroDoExcel(c) !== undefined && numeroDoExcel(c) !== null;
  // Os nomes: a primeira linha (sem números depois da primeira célula) e a primeira coluna (sem números depois da primeira linha).
  const comCabecalho = grade.length > 1 && grade[0].slice(1).every((c) => !ehNumero(c)) && grade[0].slice(1).some((c) => c);
  const comNomes = grade.slice(comCabecalho ? 1 : 0).every((l) => !ehNumero(l[0]) || largura === 1) && largura > 1;
  const corpo = grade.slice(comCabecalho ? 1 : 0).map((l) => l.slice(comNomes ? 1 : 0));
  if (!corpo.length || !corpo[0].length || !corpo.some((l) => l.some(ehNumero))) return null;
  const nomesDasColunas = comCabecalho ? grade[0].slice(comNomes ? 1 : 0) : corpo[0].map((_, k) => `Série ${k + 1}`);
  const nomesDasLinhas = comNomes ? grade.slice(comCabecalho ? 1 : 0).map((l) => l[0]) : corpo.map((_, k) => String(k + 1));
  const valores = corpo.map((l) => l.map((c) => numeroDoExcel(c) ?? null));
  const percentual = corpo.some((l) => l.some((c) => c.trim().endsWith("%")));
  // Mais colunas que linhas: as linhas são as séries (os itens), e as colunas, as categorias (os meses).
  const transpor = nomesDasColunas.length > nomesDasLinhas.length;
  const categorias = transpor ? nomesDasColunas : nomesDasLinhas;
  const series = transpor
    ? nomesDasLinhas.map((nome, k) => ({ nome, valores: valores[k] }))
    : nomesDasColunas.map((nome, k) => ({ nome, valores: valores.map((l) => l[k] ?? null) }));
  const cortada = categorias.length > MAXIMO_DE_CATEGORIAS || series.length > MAXIMO_DE_SERIES;
  return {
    origem: "COLADO",
    categorias: categorias.slice(0, MAXIMO_DE_CATEGORIAS).map((c, k) => c.slice(0, 80) || String(k + 1)),
    series: series.slice(0, MAXIMO_DE_SERIES).map((s, k) => ({ nome: s.nome.slice(0, 80) || `Série ${k + 1}`, valores: s.valores.slice(0, MAXIMO_DE_CATEGORIAS) })),
    percentual,
    cortada,
  };
}

/** Troca as linhas e as colunas da tabela colada (as categorias viram as séries), com as cores escolhidas de cada uma. */
export function transpostos(d: Extract<DadosDoGrafico, { origem: "COLADO" }>): Extract<DadosDoGrafico, { origem: "COLADO" }> {
  return {
    origem: "COLADO",
    categorias: d.series.map((s) => s.nome).slice(0, MAXIMO_DE_CATEGORIAS),
    coresDasCategorias: d.series.map((s) => s.cor ?? null).slice(0, MAXIMO_DE_CATEGORIAS),
    series: d.categorias.slice(0, MAXIMO_DE_SERIES).map((nome, c) => ({
      nome,
      valores: d.series.map((s) => s.valores[c] ?? null),
      ...(d.coresDasCategorias?.[c] ? { cor: d.coresDasCategorias[c]! } : {}),
    })),
  };
}
