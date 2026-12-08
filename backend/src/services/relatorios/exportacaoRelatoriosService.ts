import { getPrismaClient } from "../../config/prisma.js";
import { A4_PAISAGEM, caber, DocumentoPDF, type Cor, type Fonte } from "../../lib/pdfEscrita.js";
import { ESTILO, naCorDaDRE, gerarXlsx, type AbaEscrita, type Celula } from "../../lib/xlsxEscrita.js";
import { fundosDaDRE, semPrimeiroTotalDaRol } from "./linhasDaDRE.js";
import { LINHAS_COM_UNITARIO } from "../../lib/linhas.js";
import { ACESSO_TOTAL, type Acesso } from "../acesso/acesso.js";
import { indicadoresService } from "./indicadoresService.js";
import { ROTULO_DO_TIPO, TIPOS_DE_INDICADOR, type TipoDeIndicador } from "./tiposDeIndicador.js";
import { RelatorioError, resultadosService } from "./resultadosService.js";
import { nomeDoGrupoSemCentro, type GrupoSemCentro } from "../dre/semCentroService.js";
import { resultadosLinhaService } from "../resultadosLinha/resultadosLinhaService.js";
import { detalhesDosResultados, type AbaDetalhada, type AlvoDosDetalhes } from "./detalhesDosResultados.js";
import { plural } from "../../utils/plural.js";
import { limparNome, nomeDoDepartamento, TIPO_ZIP, zipDeArquivos } from "../../lib/arquivosExportados.js";
import type { Comparacao } from "../cenarios/indicadoresDoCenario.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { nomeDaVisao } from "../cadastros/nomesDasUnidades.js";
import { agruparResultados, agrupamentoDaVisao, AGRUPAMENTO_DOS_CENTROS, type OpcoesDoAgrupamento } from "./custosDeServicosAgrupados.js";

/**
 * Exportação dos relatórios em Excel e PDF, como a tela: os Resultados (uma
 * visão, todas as unidades ou todos os centros de custo, uma por aba ou por
 * página) e os Indicadores. No Excel vão todas as colunas da tela; no PDF
 * (A4 deitada), cada mês traz o valor e, embaixo, a participação, e o fim da
 * linha o total do exercício com o % e o R$/m³. O R$/m³ só aparece no mês de
 * referência (o último) e no total; no Consolidado (também na aba Departamentos) e nas linhas que não são Estrutura, Alveolares,
 * Estacas e Montagem, não aparece (02/12/2026, como na tela).
 */

export type EscopoResultados =
  | { tipo: "visao"; visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 }
  | { tipo: "centro"; grupo: string }
  /** A aba Departamentos (23/11/2026): o Consolidado com os departamentos abertos pelos centros de custo. */
  | { tipo: "departamentos" }
  | { tipo: "unidades" }
  | { tipo: "centros" }
  /** Todos os centros de custo, um arquivo Excel por centro, num ZIP (14/10/2026). */
  | { tipo: "centrosArquivos" }
  // Os movimentos sem centro de custo (14/10/2026): um (o da tela) ou todos.
  | { tipo: "semCentro"; grupo: GrupoSemCentro }
  | { tipo: "semCentros" }
  // As linhas (26/10/2026): uma (a da tela) ou todas, das unidades que o perfil lê; `rateios`, a aba Rateios por Linha das Premissas do Realizado por Obra.
  | { tipo: "linha"; id: string; rateios: boolean; unidades: number[] }
  | { tipo: "linhas"; rateios: boolean; unidades: number[] };
export type Formato = "xlsx" | "pdf";
/**
 * A comparação da tela (16/11/2026): nas visões das unidades, as linhas que entram sem o realizado são as que têm o orçado
 * do cenário comparado (ou de um dos da PROVA), como na tela; sem ela, o Orçamento Empresarial.
 */
export type ComparacaoDaTela = { comparaCom: Comparacao; prova: MarcacaoCenario[] };
const SEM_COMPARACAO: ComparacaoDaTela = { comparaCom: "ORCAMENTO_EMPRESARIAL", prova: [] };

// O que as visões e os centros de custo têm em comum (o orçado das visões não vai para a exportação).
type Resultados = Pick<Awaited<ReturnType<typeof resultadosService.centros>>, "ano" | "ate" | "meses" | "linhas">;
/**
 * Uma aba (Excel) ou um conjunto de páginas (PDF); nos centros de custo, o departamento (para o nome do arquivo). `comparado`
 * (23/11/2026, os Resultados dos cenários): o rótulo das colunas do cenário comparado — com ele, o total do comparado de cada linha
 * (o `orcado.total` dela) e as variações (Diferença, Atingimento, Eficiência) entram no arquivo.
 */
export type Bloco = {
  nome: string;
  titulo: string;
  dados: Resultados;
  departamento?: string;
  detalhe?: AlvoDosDetalhes | null;
  comparado?: { rotulo: string } | null;
  /**
   * Mais de uma comparação (08/12/2026, os Comparativos de Resultados): o rótulo das colunas de cada uma e a chave dela no campo `prova`
   * das linhas — depois do total, o acumulado de cada uma (o valor, o % e o R$/m³), lado a lado, e (08/12/2026, pedido do Adão, como na
   * tela) a Diferença e o Atingimento dela.
   */
  comparados?: Array<{ chave: string; rotulo: string }>;
  /** Sem as colunas R$/m³ (02/12/2026, pedido do Adão, como na tela): o Consolidado, a aba Departamentos e as linhas fora de LINHAS_COM_UNITARIO. */
  semUnitario?: boolean;
  /**
   * Os Custos de Serviços agrupados (03/12/2026, pedido do Adão: o arquivo como a tela; custosDeServicosAgrupados.ts): o CSM e o CSC
   * somados no CS e as receitas de montagem e complementar nas de serviços — o Consolidado, Serviços (com o Frete e Descarga sobre a
   * Receita Líquida de Serviços), a aba Departamentos, os grupos de centros e as linhas de Serviços. Sem ele, as linhas de origem.
   */
  agrupamento?: OpcoesDoAgrupamento | null;
};

/** O bloco como a tela mostra: com o agrupamento, o CS e as receitas de serviços no lugar das linhas de origem. */
const comoNaTela = (b: Bloco): Bloco => (b.agrupamento ? { ...b, dados: agruparResultados(b.dados, b.agrupamento) } : b);

/** A linha de produto ou de obra com o R$/m³ (02/12/2026): Estrutura, Alveolares, Estacas e Montagem, pelo Código. */
export const linhaComUnitario = (codigo: string) => LINHAS_COM_UNITARIO.has(codigo);

/** Uma célula do total (o valor, o % e o R$/m³). */
type CelulaDoTotal = { valor: number | null; pct: number | null; unitario: number | null };
type LinhaDoBloco = Resultados["linhas"][number];
/** O total do cenário comparado na linha (o campo do orçado, só o total). */
const doComparado = (l: LinhaDoBloco): CelulaDoTotal | null => (l as { orcado?: { total?: CelulaDoTotal } | null }).orcado?.total ?? null;
/** O total de uma das comparações na linha (08/12/2026, os Comparativos de Resultados: o campo `prova`, pela chave). */
const daComparacao = (l: LinhaDoBloco, chave: string): CelulaDoTotal | null =>
  (l as { prova?: Record<string, { total?: CelulaDoTotal } | undefined> }).prova?.[chave]?.total ?? null;
/**
 * As variações do cenário contra o comparado (23/11/2026), como na tela: a Diferença (o cenário menos o comparado), o Atingimento (o
 * cenário sobre o comparado; comparado zero, sem ele) e a Eficiência (o % do cenário menos o do comparado, em pontos percentuais; só
 * nas linhas com %).
 */
function variacoes(l: LinhaDoBloco, o: CelulaDoTotal | null) {
  const r = l.total;
  const comPct = !l.volume && (l.meses.some((c) => c.pct !== null) || r.pct !== null);
  return {
    diferenca: o && r.valor !== null && o.valor !== null ? r.valor - o.valor : null,
    atingimento: o && r.valor !== null && o.valor ? r.valor / o.valor : null,
    eficiencia: !o || !comPct ? undefined : r.pct !== null && o.pct !== null ? (r.pct - o.pct) * 100 : null,
  };
}
/**
 * O Atingimento com o sinal (23/11/2026, pedido do Adão, como na tela): o cenário sobre o comparado menos 100% — "+6,5%" (106,5%),
 * "-7,5%" (92,5%); o que arredonda para zero, "0,0%", sem sinal. `razao`: o cenário ÷ o comparado.
 */
const atingimentoComSinal = (razao: number) => {
  const v = razao - 1;
  const t = pct(v);
  if (!/[1-9]/.test(t)) return t.replace("-", "");
  return v > 0 ? `+${t}` : t;
};
/** Os pontos percentuais com o sinal ("+1,2 p.p."; o que arredonda para zero, sem sinal). */
const pontos = (pp: number) => {
  const t = n1.format(pp);
  if (!/[1-9]/.test(t)) return `${t.replace("-", "")} p.p.`;
  return `${pp > 0 ? "+" : ""}${t} p.p.`;
};

// As visões com o nome das unidades no cadastro (25/11/2026: mudam a qualquer momento).
const visoes = () => ([0, 1, 2, 3, 4, 6, 5, 7] as const).map((visao) => ({ visao, nome: nomeDaVisao(visao) }));
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const dataHora = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d).replace(",", "");
const n0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v: number) => `${n1.format(v * 100)}%`;

/** A identificação do arquivo: o período, o estado das competências e quem gerou. */
async function identificar(ano: number, ate: number, usuarioNome: string) {
  const competencias = await getPrismaClient().competencia.findMany({ where: { ano, mes: { lte: ate } }, select: { status: true, apuradaEm: true } });
  const apuradas = competencias.filter((c) => c.apuradaEm !== null);
  const abertas = apuradas.filter((c) => c.status !== "FECHADA").length;
  return {
    periodo: `Exercício ${ano} · de janeiro a ${MESES[ate - 1]} · ${apuradas.length} ${plural(apuradas.length, "competência apurada", "competências apuradas")}`,
    avisos: abertas ? [`Valores provisórios: ${abertas} ${plural(abertas, "competência do período ainda não está fechada", "competências do período ainda não estão fechadas")}.`] : [],
    geracao: `Gerado em ${dataHora(new Date())} por ${usuarioNome} · SIG BPM`,
  };
}
export type Identificacao = Awaited<ReturnType<typeof identificar>>;

/** A identificação de um arquivo de fora dos Resultados Empresariais (os cenários, 14/10/2026): o período e quem gerou. */
export const identificacaoLivre = (periodo: string, usuarioNome: string): Identificacao => ({ periodo, avisos: [], geracao: `Gerado em ${dataHora(new Date())} por ${usuarioNome} · SIG BPM` });

/** O que a aba Detalhes detalha numa visão (27/10/2026): a unidade, ou as cinco no Consolidado. */
const alvoDaVisao = (visao: number): AlvoDosDetalhes => ({ tipo: "unidades", unidades: visao === 0 ? [1, 2, 3, 4, 5, 6, 7] : [visao] });
/** Uma aba exportada, para a aba Detalhes: o nome, as linhas dela e o que detalhar. */
const abaDetalhada = (b: Bloco): AbaDetalhada => ({ nome: b.nome, codigos: b.dados.linhas.map((l) => l.codigo), alvo: b.detalhe ?? null });

// A exportação de Resultados é a tela de Resultados Empresariais: só as competências fechadas (11/10/2026).
async function blocos(ano: number, ate: number | undefined, escopo: EscopoResultados, acesso: Acesso, comparacao: ComparacaoDaTela = SEM_COMPARACAO): Promise<Bloco[]> {
  const daVisao = (visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7) => resultadosService.unidade(ano, visao, ate, acesso, true, comparacao.comparaCom, comparacao.prova);
  // O CS agrupado (03/12/2026, como a tela): o Consolidado e Serviços pela visão, a aba Departamentos (a visão consolidada), os grupos
  // de centros e as linhas de Serviços; os sem centro de custo e as demais unidades e linhas, não.
  if (escopo.tipo === "visao") {
    const v = visoes().find((x) => x.visao === escopo.visao)!;
    return [{ nome: v.nome, titulo: v.nome, dados: await daVisao(v.visao), detalhe: alvoDaVisao(v.visao), semUnitario: v.visao === 0, agrupamento: agrupamentoDaVisao(v.visao) }];
  }
  // A aba Departamentos (23/11/2026), sem a aba Detalhes (as linhas dos centros não são as do balancete); as linhas da comparação da tela
  // (08/12/2026: também as dos cenários da PROVA), como nas visões.
  if (escopo.tipo === "departamentos")
    return [
      {
        nome: "Departamentos",
        titulo: "Departamentos",
        dados: await resultadosService.departamentos(ano, ate, acesso, true, comparacao.comparaCom, comparacao.prova),
        detalhe: null,
        semUnitario: true,
        agrupamento: agrupamentoDaVisao(0),
      },
    ];
  if (escopo.tipo === "semCentro" || escopo.tipo === "semCentros") {
    const grupos = escopo.tipo === "semCentro" ? [escopo.grupo] : (await resultadosService.listarSemCentros(ano, ate, acesso, true)).grupos.map((g) => g.codigo as GrupoSemCentro);
    const r: Bloco[] = [];
    for (const g of grupos) {
      // A aba do Excel tem até 31 caracteres: a DVV abreviada.
      const nome = nomeDoGrupoSemCentro(g).replace("Despesas Variáveis de Venda", "DVV");
      r.push({ nome, titulo: `Sem Centro de Custo · ${nomeDoGrupoSemCentro(g)}`, dados: await resultadosService.semCentro(ano, g, ate, acesso, true), detalhe: { tipo: "semCentro", grupo: g } });
    }
    return r;
  }
  if (escopo.tipo === "linha" || escopo.tipo === "linhas") {
    const ids = escopo.tipo === "linha" ? [escopo.id] : (await resultadosLinhaService.listar(ano, ate, escopo.unidades)).linhas.map((l) => l.id);
    const r: Bloco[] = [];
    for (const id of ids) {
      const dados = await resultadosLinhaService.linha(ano, ate, id, escopo.rateios, escopo.unidades);
      const nome = `${dados.linha.nome} (${dados.linha.nomeUnidade})`;
      r.push({
        nome,
        titulo: escopo.rateios ? `Rateios por Linha · ${nome}` : `Linha ${nome}`,
        dados,
        detalhe: null,
        semUnitario: !linhaComUnitario(dados.linha.codigo),
        // A DRE da linha na visão da unidade dela, como a tela: as de Serviços agrupam.
        agrupamento: agrupamentoDaVisao(dados.linha.unidade),
      });
    }
    return r;
  }
  if (escopo.tipo === "unidades")
    return Promise.all(
      visoes().map(async (v) => ({ nome: v.nome, titulo: v.nome, dados: await daVisao(v.visao), detalhe: alvoDaVisao(v.visao), semUnitario: v.visao === 0, agrupamento: agrupamentoDaVisao(v.visao) })),
    );
  // Os centros, com o departamento de cada um (o do cadastro; com mais de um, todos) para o nome do arquivo.
  const lista = (await resultadosService.listarCentros(ano, ate, acesso, true)).grupos;
  const departamento = (g: string) => (lista.find((x) => x.grupo === g)?.departamentos ?? []).map(nomeDoDepartamento).join(" e ") || nomeDoDepartamento(null);
  const grupos = escopo.tipo === "centro" ? [escopo.grupo] : lista.map((g) => g.grupo);
  const r: Bloco[] = [];
  for (const g of grupos)
    r.push({
      nome: g,
      titulo: `Centro de Custo ${g}`,
      dados: await resultadosService.centros(ano, g, ate, acesso, true),
      departamento: departamento(g),
      detalhe: { tipo: "centro", grupo: g },
      agrupamento: AGRUPAMENTO_DOS_CENTROS,
    });
  return r;
}

// ---- Excel ------------------------------------------------------------------------------------

function abaResultados(b: Bloco, id: Identificacao): AbaEscrita {
  const { dados } = b;
  const u = !b.semUnitario;
  const linhas: Celula[][] = [
    [{ valor: `Resultados · ${b.titulo}`, estilo: ESTILO.titulo }],
    [{ valor: id.periodo, estilo: ESTILO.informacao }],
    [{ valor: id.geracao, estilo: ESTILO.informacao }],
    ...id.avisos.map((a) => [{ valor: a, estilo: ESTILO.aviso }]),
    [],
  ];
  const cab = (t: string) => ({ valor: t, estilo: ESTILO.cabecalhoDireita });
  linhas.push([
    { valor: "Linha", estilo: ESTILO.cabecalho },
    // Cada mês com o valor e o %; o mês de referência (o último) também com o R$/m³.
    ...dados.meses.flatMap((m, i) => [cab(m.rotulo), cab("%"), ...(u && i === dados.meses.length - 1 ? [cab("R$/m³")] : [])]),
    cab(`TOTAL/${String(dados.ano).slice(2)}`),
    cab("%"),
    ...(u ? [cab("R$/m³")] : []),
    // O cenário comparado (23/11/2026): o total dele e as variações, depois do total, como na tela.
    ...(b.comparado ? [cab(b.comparado.rotulo), cab("%"), ...(u ? [cab("R$/m³")] : []), cab("DIFERENÇA"), cab("ATINGIMENTO"), cab("EFICIÊNCIA")] : []),
    // As comparações lado a lado (08/12/2026, os Comparativos de Resultados): o acumulado de cada uma, com a Diferença e o Atingimento.
    ...(b.comparados ?? []).flatMap((c) => [cab(c.rotulo), cab("%"), ...(u ? [cab("R$/m³")] : []), cab("DIFERENÇA"), cab("ATINGIMENTO")]),
  ]);
  const cabecalho = linhas.length;
  // Sem o primeiro total da ROL e com os fundos das telas (22/10/2026; 02/12/2026: as atribuições, os totais e os resultados).
  const fundoDaDRE = fundosDaDRE(dados.linhas);
  for (const l of semPrimeiroTotalDaRol(dados.linhas.filter((x) => x.tipo !== "SECAO"))) {
    const fundo = fundoDaDRE(l);
    const d = fundo !== "item";
    const t = (e: Parameters<typeof naCorDaDRE>[0]) => (fundo === "item" ? ESTILO[e] : naCorDaDRE(e, fundo));
    const num = (v: number | null): Celula => (v === null ? { valor: null, estilo: d ? t("destaqueDireita") : ESTILO.itemDireita } : { valor: v, estilo: d ? t("destaqueNumero") : ESTILO.itemNumero });
    const per = (v: number | null): Celula => (v === null || l.volume ? { valor: null, estilo: d ? t("destaqueDireita") : ESTILO.itemDireita } : { valor: v, estilo: d ? t("destaquePercentual") : ESTILO.itemPercentual });
    const o = b.comparado ? doComparado(l) : null;
    const v = variacoes(l, o);
    const texto = (s: string | null): Celula => ({ valor: s, estilo: d ? t("destaqueDireita") : ESTILO.itemDireita });
    linhas.push([
      { valor: l.descricao, estilo: d ? t("destaque") : ESTILO.item },
      ...l.meses.flatMap((c, i) => [num(c.valor), per(c.pct), ...(u && i === l.meses.length - 1 ? [num(l.volume ? null : c.unitario)] : [])]),
      num(l.total.valor),
      per(l.total.pct),
      ...(u ? [num(l.volume ? null : l.total.unitario)] : []),
      ...(b.comparado
        ? [
            num(o?.valor ?? null),
            per(o?.pct ?? null),
            ...(u ? [num(l.volume ? null : (o?.unitario ?? null))] : []),
            num(v.diferenca),
            // O Atingimento (o cenário ÷ o comparado − 100%, com o sinal, como na tela), também nas linhas de volume.
            texto(v.atingimento === null ? null : atingimentoComSinal(v.atingimento)),
            texto(v.eficiencia === undefined || v.eficiencia === null ? null : pontos(v.eficiencia)),
          ]
        : []),
      ...(b.comparados ?? []).flatMap((c) => {
        const x = daComparacao(l, c.chave);
        const vx = variacoes(l, x);
        return [
          num(x?.valor ?? null),
          per(x?.pct ?? null),
          ...(u ? [num(l.volume ? null : (x?.unitario ?? null))] : []),
          num(vx.diferenca),
          texto(vx.atingimento === null ? null : atingimentoComSinal(vx.atingimento)),
        ];
      }),
    ]);
  }
  return {
    nome: b.nome,
    larguras: [
      48,
      ...dados.meses.flatMap((_, i) => (u && i === dados.meses.length - 1 ? [15, 8, 10] : [15, 8])),
      16,
      8,
      ...(u ? [10] : []),
      ...(b.comparado ? [18, 8, ...(u ? [10] : []), 15, 13, 12] : []),
      ...(b.comparados ?? []).flatMap(() => [18, 8, ...(u ? [10] : []), 15, 13]),
    ],
    linhas,
    linhaCabecalho: cabecalho,
    rodape: `Resultados ${dados.ano} · ${b.titulo}`,
    paisagem: true,
    congelarPrimeiraColuna: true,
  };
}

type Indicadores = Awaited<ReturnType<typeof indicadoresService.listar>>;
const NOME_DO_GRUPO: Record<string, string> = { GME: "Metas Estratégicas (GME)" };

/** Só o mês da competência (a etapa Indicadores do Fechamento Mensal): sem os meses anteriores e sem o acumulado. */
function soOMes(dados: Indicadores): Indicadores {
  return { ...dados, meses: dados.meses.slice(-1), indicadores: dados.indicadores.map((i) => ({ ...i, meses: i.meses.slice(-1) })) };
}

/** Um indicador num arquivo: os meses, o acumulado e, num comparativo (08/12/2026), o mês e o acumulado de cada comparação. */
type IndicadorDoArquivo = {
  grupo: string;
  nome: string;
  numero: string;
  sentido: string;
  unidade: string;
  metodologia: string;
  meses: Array<number | null>;
  total: number | null;
  comparados?: Array<{ mes: number | null; acumulado: number | null }>;
};
/**
 * Os dados de um arquivo de indicadores: os de Resultados Empresariais ou os de um comparativo (08/12/2026, o Painel de Bordo dos
 * Comparativos de Resultados), que traz os rótulos da referência e das comparações (as colunas delas, depois do Acumulado).
 */
export type DadosDosIndicadores = {
  ano: number;
  meses: Array<{ rotulo: string }>;
  indicadores: IndicadorDoArquivo[];
  /** `rotulo` e `ano`: o nome curto e o exercício de cada um, nas colunas das páginas das comparações do PDF. */
  referencia?: { rotulo?: string; ano?: number | null; rotuloDoMes: string; rotuloDoAcumulado: string };
  comparados?: Array<{ rotulo?: string; ano?: number | null; rotuloDoMes: string; rotuloDoAcumulado: string }>;
};

function abaIndicadores(dados: DadosDosIndicadores, id: Identificacao, acumulado = true): AbaEscrita {
  const cs = dados.comparados ?? [];
  const linhas: Celula[][] = [
    [{ valor: "Indicadores", estilo: ESTILO.titulo }],
    [{ valor: id.periodo, estilo: ESTILO.informacao }],
    [{ valor: id.geracao, estilo: ESTILO.informacao }],
    ...id.avisos.map((a) => [{ valor: a, estilo: ESTILO.aviso }]),
    [],
  ];
  const cab = (t: string, direita = false) => ({ valor: t, estilo: direita ? ESTILO.cabecalhoDireita : ESTILO.cabecalho });
  linhas.push([
    cab("Indicador"),
    cab("Nº"),
    cab("Sentido"),
    cab("Und."),
    cab("Metodologia"),
    ...dados.meses.map((m) => cab(m.rotulo, true)),
    ...(acumulado ? [cab("Acumulado", true)] : []),
    // As comparações de um comparativo (08/12/2026): o mês e o acumulado de cada uma.
    ...cs.flatMap((c) => [cab(c.rotuloDoMes, true), cab(c.rotuloDoAcumulado, true)]),
  ]);
  const cabecalho = linhas.length;
  let grupo = "";
  // A faixa do grupo (07/12/2026, pedido do Adão, como nas telas): o amarelo das linhas de resultado da DRE, na linha inteira.
  const FAIXA_DO_GRUPO = naCorDaDRE("destaque", "resultado");
  const colunasDaAba = 5 + dados.meses.length + (acumulado ? 1 : 0) + 2 * cs.length;
  for (const i of dados.indicadores) {
    if (i.grupo !== grupo) {
      grupo = i.grupo;
      linhas.push([{ valor: (NOME_DO_GRUPO[grupo] ?? grupo).toUpperCase(), estilo: FAIXA_DO_GRUPO }, ...Array.from({ length: colunasDaAba - 1 }, () => ({ valor: null, estilo: FAIXA_DO_GRUPO }))]);
    }
    // R$ M e R$ K (22/10/2026): em milhões ou em milhares, como a coluna Und. diz.
    const escala = i.unidade === "R$ M" ? 1e-6 : i.unidade === "R$ K" ? 1e-3 : 1;
    const valor = (v: number | null): Celula =>
      v === null ? { valor: null, estilo: ESTILO.itemDireita } : { valor: v * escala, estilo: i.unidade === "%" ? ESTILO.itemPercentual : ESTILO.itemNumero };
    linhas.push([
      { valor: i.nome, estilo: ESTILO.item },
      { valor: i.numero || null },
      { valor: i.sentido },
      { valor: i.unidade },
      { valor: i.metodologia, estilo: ESTILO.informacao },
      ...i.meses.map(valor),
      ...(acumulado ? [valor(i.total)] : []),
      ...cs.flatMap((_, k) => [valor(i.comparados?.[k]?.mes ?? null), valor(i.comparados?.[k]?.acumulado ?? null)]),
    ]);
  }
  return {
    nome: "Indicadores",
    larguras: [46, 7, 8, 12, 40, ...dados.meses.map(() => 14), ...(acumulado ? [16] : []), ...cs.flatMap(() => [18, 18])],
    linhas,
    linhaCabecalho: cabecalho,
    rodape: `Indicadores ${dados.ano}`,
    paisagem: true,
    congelarPrimeiraColuna: true,
  };
}

// ---- PDF --------------------------------------------------------------------------------------

const CINZA: Cor = [75, 85, 99];
const CLARO: Cor = [107, 114, 128];
const AMBAR: Cor = [146, 64, 14];
const FUNDO: Cor = [243, 244, 246];
/**
 * Os fundos das linhas da DRE, como nas telas (22/10/2026; 02/12/2026, pedido do Adão: um tom acima): as atribuições (yellow-100), os
 * totais dos grupos (yellow-200) e as linhas de resultado (entre o yellow-200 e o yellow-300).
 */
const FUNDO_DA_LINHA: Record<"atribuicao" | "total" | "resultado", Cor> = { atribuicao: [254, 249, 195], total: [254, 240, 138], resultado: [254, 232, 108] };
const TRACO: Cor = [156, 163, 175];
const M = 30;
const DIREITA = A4_PAISAGEM.largura - M;
const CORPO = 6.8;

/** Cabeçalho da página (título, período e avisos na primeira; "continuação" nas demais). */
function topo(doc: DocumentoPDF, titulo: string, id: Identificacao, primeira: boolean) {
  doc.novaPagina();
  let y = A4_PAISAGEM.altura - 36;
  if (primeira) {
    doc.texto(M, y, titulo, { fonte: "negrito", tamanho: 13 });
    y -= 14;
    doc.texto(M, y, id.periodo, { tamanho: 8, cor: CINZA });
    y -= 10;
    for (const a of id.avisos) {
      doc.texto(M, y, a, { tamanho: 8, cor: AMBAR });
      y -= 10;
    }
    return y - 6;
  }
  doc.texto(M, y, `${titulo} (continuação)`, { fonte: "negrito", tamanho: 9 });
  return y - 14;
}

function paginasResultados(doc: DocumentoPDF, b: Bloco, id: Identificacao) {
  const { dados } = b;
  const u = !b.semUnitario;
  const larguraDescricao = 190;
  // O R$/m³ do mês de referência (o último) fica logo depois dele, antes do total; sem ele (02/12/2026), o total logo depois do mês.
  const colunas = [...dados.meses.map((m) => m.rotulo), ...(u ? ["R$/m³"] : []), `TOTAL/${String(dados.ano).slice(2)}`, "%", ...(u ? ["R$/m³"] : [])];
  const w = (DIREITA - M - larguraDescricao) / colunas.length;
  const x = (i: number) => M + larguraDescricao + w * (i + 1) - 3; // borda direita da coluna
  const ALTURA = 15;
  let y = 0;
  const cabecalho = () => {
    doc.retangulo(M, y - 4, DIREITA - M, 13, FUNDO);
    doc.texto(M + 3, y, "Linha", { fonte: "negrito", tamanho: CORPO });
    colunas.forEach((c, i) => doc.texto(x(i), y, c, { fonte: "negrito", tamanho: CORPO, alinhar: "direita" }));
    doc.linha(M, y - 4, DIREITA, y - 4, TRACO);
    y -= 15;
  };
  const titulo = `Resultados · ${b.titulo}`;
  y = topo(doc, titulo, id, true);
  cabecalho();
  const fundoDaDRE = fundosDaDRE(dados.linhas);
  for (const l of semPrimeiroTotalDaRol(dados.linhas.filter((z) => z.tipo !== "SECAO"))) {
    if (y < 40) {
      y = topo(doc, titulo, id, false);
      cabecalho();
    }
    const fundo = fundoDaDRE(l);
    const d = fundo !== "item";
    const fonte: Fonte = d ? "negrito" : "normal";
    if (fundo !== "item") doc.retangulo(M, y - 9.5, DIREITA - M, ALTURA - 1, FUNDO_DA_LINHA[fundo]);
    const xt = d ? M + 3 : M + 11;
    doc.texto(xt, y - 2, caber(l.descricao, fonte, CORPO, larguraDescricao - (xt - M) - 4), { fonte, tamanho: CORPO });
    const valor = (v: number | null) => (v === null ? "—" : l.volume ? n2.format(v) : n0.format(v));
    l.meses.forEach((c, i) => {
      // Sem a participação embaixo (linhas de volume), o valor fica na altura da descrição.
      doc.texto(x(i), l.volume ? y - 2 : y, valor(c.valor), { fonte, tamanho: CORPO, alinhar: "direita" });
      if (!l.volume && c.pct !== null) doc.texto(x(i), y - 7, pct(c.pct), { tamanho: 5.5, cor: CLARO, alinhar: "direita" });
    });
    const ultimo = l.meses[l.meses.length - 1];
    if (u && !l.volume && ultimo.unitario !== null) doc.texto(x(l.meses.length), y - 2, n2.format(ultimo.unitario), { tamanho: CORPO, alinhar: "direita" });
    const k = dados.meses.length + (u ? 1 : 0);
    doc.texto(x(k), y - 2, valor(l.total.valor), { fonte, tamanho: CORPO, alinhar: "direita" });
    if (!l.volume && l.total.pct !== null) doc.texto(x(k + 1), y - 2, pct(l.total.pct), { tamanho: CORPO, alinhar: "direita" });
    if (u && !l.volume && l.total.unitario !== null) doc.texto(x(k + 2), y - 2, n2.format(l.total.unitario), { tamanho: CORPO, alinhar: "direita" });
    y -= ALTURA;
  }
}

/**
 * O comparativo de um bloco no PDF (23/11/2026, os Resultados dos cenários): os doze meses, o total e o comparado não cabem lado a
 * lado no A4; depois das páginas da DRE, as do comparativo — o total do cenário, o do comparado (o valor, o % e o R$/m³) e as
 * variações (Diferença, Atingimento, Eficiência), como na tela.
 */
function paginasDoComparado(doc: DocumentoPDF, b: Bloco, id: Identificacao) {
  const { dados } = b;
  const u = !b.semUnitario;
  const larguraDescricao = 230;
  // Sem o R$/m³ (02/12/2026: o Consolidado e a aba Departamentos), as colunas dele saem.
  const comUnitario = [true, true, u, true, true, u, true, true, true];
  const colunas = [`TOTAL/${String(dados.ano).slice(2)}`, "%", "R$/m³", b.comparado!.rotulo, "%", "R$/m³", "DIFERENÇA", "ATINGIMENTO", "EFICIÊNCIA"].filter((_, i) => comUnitario[i]);
  // A largura de cada coluna, em partes do espaço depois da descrição: a do rótulo do comparado, a mais larga.
  const pesos = [1.2, 0.7, 0.8, 1.7, 0.7, 0.8, 1.1, 1.1, 1.0].filter((_, i) => comUnitario[i]);
  const parte = (DIREITA - M - larguraDescricao) / pesos.reduce((s, p) => s + p, 0);
  const x = (i: number) => M + larguraDescricao + parte * pesos.slice(0, i + 1).reduce((s, p) => s + p, 0) - 3;
  const ALTURA = 13;
  let y = 0;
  const cabecalho = () => {
    doc.retangulo(M, y - 4, DIREITA - M, 13, FUNDO);
    doc.texto(M + 3, y, "Linha", { fonte: "negrito", tamanho: CORPO });
    // O rótulo cortado na largura da coluna (08/12/2026: os nomes dos cenários dos Comparativos de Resultados são longos).
    colunas.forEach((c, i) => doc.texto(x(i), y, caber(c, "negrito", CORPO, parte * pesos[i] - 4), { fonte: "negrito", tamanho: CORPO, alinhar: "direita" }));
    doc.linha(M, y - 4, DIREITA, y - 4, TRACO);
    y -= 15;
  };
  const titulo = `Resultados · ${b.titulo} · Comparativo`;
  y = topo(doc, titulo, id, true);
  cabecalho();
  const fundoDaDRE = fundosDaDRE(dados.linhas);
  for (const l of semPrimeiroTotalDaRol(dados.linhas.filter((z) => z.tipo !== "SECAO"))) {
    if (y < 40) {
      y = topo(doc, titulo, id, false);
      cabecalho();
    }
    const fundo = fundoDaDRE(l);
    const d = fundo !== "item";
    const fonte: Fonte = d ? "negrito" : "normal";
    if (fundo !== "item") doc.retangulo(M, y - 7.5, DIREITA - M, ALTURA - 1, FUNDO_DA_LINHA[fundo]);
    const xt = d ? M + 3 : M + 11;
    doc.texto(xt, y - 2, caber(l.descricao, fonte, CORPO, larguraDescricao - (xt - M) - 4), { fonte, tamanho: CORPO });
    const valor = (v: number | null | undefined) => (v === null || v === undefined ? "—" : l.volume ? n2.format(v) : n0.format(v));
    const o = doComparado(l);
    const v = variacoes(l, o);
    const comSinal = (n: number, t: string) => (n > 0 && /[1-9]/.test(t) ? `+${t}` : t);
    const celulas = [
      valor(l.total.valor),
      l.volume || l.total.pct === null ? "" : pct(l.total.pct),
      l.volume || l.total.unitario === null ? "" : n2.format(l.total.unitario),
      valor(o?.valor),
      l.volume || !o || o.pct === null ? "" : pct(o.pct),
      l.volume || !o || o.unitario === null ? "" : n2.format(o.unitario),
      v.diferenca === null ? "—" : comSinal(v.diferenca, valor(v.diferenca)),
      v.atingimento === null ? "—" : atingimentoComSinal(v.atingimento),
      v.eficiencia === undefined ? "" : v.eficiencia === null ? "—" : pontos(v.eficiencia),
    ].filter((_, i) => comUnitario[i]);
    // Em negrito, o total e o do comparado (as colunas 0 e 3, ou 0 e 2 sem o R$/m³).
    const negritas = u ? [0, 3] : [0, 2];
    celulas.forEach((t, i) => (t ? doc.texto(x(i), y - 2, t, { fonte: negritas.includes(i) ? fonte : "normal", tamanho: CORPO, alinhar: "direita" }) : undefined));
    y -= ALTURA;
  }
}

/**
 * As comparações lado a lado no PDF (08/12/2026, os Comparativos de Resultados): depois das páginas da DRE, as do comparativo — o total
 * da referência e o acumulado de cada comparação, cada um com o %, e, depois de cada comparação, a Diferença e o Atingimento dela (como
 * na tela); sem o R$/m³, que não cabe no A4.
 */
function paginasDosComparados(doc: DocumentoPDF, b: Bloco, id: Identificacao) {
  const { dados } = b;
  const comparados = b.comparados ?? [];
  const larguraDescricao = 150;
  // Com quatro comparações (18 colunas), a letra um pouco menor; os rótulos mais longos (os nomes dos cenários) se cortam.
  const corpo = comparados.length >= 4 ? 6 : CORPO;
  // As colunas: o valor (em negrito), o %, a Diferença e o Atingimento.
  type Coluna = { rotulo: string; peso: number; negrito?: boolean };
  const colunas: Coluna[] = [
    { rotulo: `TOTAL/${String(dados.ano).slice(2)}`, peso: 1.8, negrito: true },
    { rotulo: "%", peso: 0.7 },
    ...comparados.flatMap((c): Coluna[] => [
      { rotulo: c.rotulo, peso: 1.8, negrito: true },
      { rotulo: "%", peso: 0.7 },
      { rotulo: "DIFERENÇA", peso: 1.6 },
      { rotulo: "ATINGIMENTO", peso: 1.9 },
    ]),
  ];
  const pesos = colunas.map((c) => c.peso);
  const parte = (DIREITA - M - larguraDescricao) / pesos.reduce((s, p) => s + p, 0);
  const x = (i: number) => M + larguraDescricao + parte * pesos.slice(0, i + 1).reduce((s, p) => s + p, 0) - 3;
  const ALTURA = 13;
  let y = 0;
  const cabecalho = () => {
    doc.retangulo(M, y - 4, DIREITA - M, 13, FUNDO);
    doc.texto(M + 3, y, "Linha", { fonte: "negrito", tamanho: corpo });
    colunas.forEach((c, i) => doc.texto(x(i), y, caber(c.rotulo, "negrito", corpo, parte * pesos[i] - 4), { fonte: "negrito", tamanho: corpo, alinhar: "direita" }));
    doc.linha(M, y - 4, DIREITA, y - 4, TRACO);
    y -= 15;
  };
  const titulo = `Resultados · ${b.titulo} · Comparativo`;
  y = topo(doc, titulo, id, true);
  cabecalho();
  const fundoDaDRE = fundosDaDRE(dados.linhas);
  for (const l of semPrimeiroTotalDaRol(dados.linhas.filter((z) => z.tipo !== "SECAO"))) {
    if (y < 40) {
      y = topo(doc, titulo, id, false);
      cabecalho();
    }
    const fundo = fundoDaDRE(l);
    const d = fundo !== "item";
    const fonte: Fonte = d ? "negrito" : "normal";
    if (fundo !== "item") doc.retangulo(M, y - 7.5, DIREITA - M, ALTURA - 1, FUNDO_DA_LINHA[fundo]);
    const xt = d ? M + 3 : M + 11;
    doc.texto(xt, y - 2, caber(l.descricao, fonte, corpo, larguraDescricao - (xt - M) - 4), { fonte, tamanho: corpo });
    const valor = (v: number | null | undefined) => (v === null || v === undefined ? "—" : l.volume ? n2.format(v) : n0.format(v));
    const comSinal = (n: number, t: string) => (n > 0 && /[1-9]/.test(t) ? `+${t}` : t);
    const parDe = (c: CelulaDoTotal | null) => [valor(c?.valor), l.volume || !c || c.pct === null ? "" : pct(c.pct)];
    const celulas = [
      ...parDe(l.total),
      ...comparados.flatMap((c) => {
        const x = daComparacao(l, c.chave);
        const v = variacoes(l, x);
        return [...parDe(x), v.diferenca === null ? "—" : comSinal(v.diferenca, valor(v.diferenca)), v.atingimento === null ? "—" : atingimentoComSinal(v.atingimento)];
      }),
    ];
    celulas.forEach((t, i) => (t ? doc.texto(x(i), y - 2, t, { fonte: colunas[i].negrito ? fonte : "normal", tamanho: corpo, alinhar: "direita" }) : undefined));
    y -= ALTURA;
  }
}

function valorIndicador(unidade: string, v: number | null) {
  if (v === null) return "—";
  if (unidade === "%") return pct(v);
  if (unidade === "R$" || unidade === "colab." || unidade === "ocorr.") return n0.format(v);
  if (unidade === "pistas") return n1.format(v);
  // Em milhões ou em milhares, com uma casa (22/10/2026), como nos cards do Painel de Bordo.
  if (unidade === "R$ M") return n1.format(v / 1e6);
  if (unidade === "R$ K") return n1.format(v / 1e3);
  return n2.format(v);
}

/** As setas não existem na fonte padrão do PDF (WinAnsi): o sentido vai por extenso. */
const SENTIDO_PDF: Record<string, string> = { "↑": "maior", "↓": "menor", "=": "=", "-": "-" };

/**
 * Uma coluna de valores das páginas dos indicadores: o rótulo, o valor de cada indicador e se vai em negrito (o Acumulado); `grupo`, o
 * período em cima dos rótulos (as páginas das comparações: "Atual · SET/26" e "Acumulado · JAN a SET/26").
 */
type ColunaDosIndicadores = { rotulo: string; valor: (i: IndicadorDoArquivo) => number | null; negrito?: boolean; grupo?: string };

function paginasIndicadores(doc: DocumentoPDF, dados: DadosDosIndicadores, id: Identificacao, acumulado = true) {
  const colunas: ColunaDosIndicadores[] = [
    ...dados.meses.map((m, k): ColunaDosIndicadores => ({ rotulo: m.rotulo, valor: (i) => i.meses[k] ?? null })),
    ...(acumulado ? [{ rotulo: "Acumulado", valor: (i: IndicadorDoArquivo) => i.total, negrito: true }] : []),
  ];
  paginasDasColunas(doc, dados, id, "Indicadores", colunas);
}

/**
 * As páginas das comparações de um comparativo (08/12/2026, o Painel de Bordo dos Comparativos de Resultados), depois das dos meses: o
 * Atual (o mês) da referência e de cada comparação, e o Acumulado da referência e de cada comparação, lado a lado.
 */
function paginasDasComparacoesDosIndicadores(doc: DocumentoPDF, dados: DadosDosIndicadores, id: Identificacao) {
  const cs = dados.comparados ?? [];
  const ref = dados.referencia;
  if (!cs.length || !ref) return;
  // O período em cima e, embaixo, o nome curto de cada um (com o exercício, quando é outro: o mesmo mês no exercício da comparação).
  const ultimo = dados.meses[dados.meses.length - 1]?.rotulo ?? "";
  const atual = `Atual · ${ultimo}`;
  const acumulado = `Acumulado · ${dados.meses.length > 1 ? `${dados.meses[0].rotulo.slice(0, 3)} a ${ultimo}` : ultimo}`;
  const nome = (f: { rotulo?: string; ano?: number | null; rotuloDoMes: string }) => (f.rotulo ? `${f.rotulo}${f.ano && f.ano !== dados.ano ? ` (${f.ano})` : ""}` : f.rotuloDoMes);
  const colunas: ColunaDosIndicadores[] = [
    { rotulo: nome(ref), grupo: atual, valor: (i) => i.meses[i.meses.length - 1] ?? null },
    ...cs.map((c, k): ColunaDosIndicadores => ({ rotulo: nome(c), grupo: atual, valor: (i) => i.comparados?.[k]?.mes ?? null })),
    { rotulo: nome(ref), grupo: acumulado, valor: (i) => i.total, negrito: true },
    ...cs.map((c, k): ColunaDosIndicadores => ({ rotulo: nome(c), grupo: acumulado, valor: (i) => i.comparados?.[k]?.acumulado ?? null, negrito: true })),
  ];
  paginasDasColunas(doc, dados, id, "Indicadores · Comparações", colunas);
}

function paginasDasColunas(doc: DocumentoPDF, dados: DadosDosIndicadores, id: Identificacao, titulo: string, colunas: ColunaDosIndicadores[]) {
  const larguraNome = 230;
  const fixas = [
    { rotulo: "Sent.", w: 26 },
    { rotulo: "Und.", w: 52 },
  ];
  const inicio = M + larguraNome + fixas.reduce((s, f) => s + f.w, 0);
  const w = (DIREITA - inicio) / colunas.length;
  const x = (i: number) => inicio + w * (i + 1) - 3;
  let y = 0;
  const cabecalho = () => {
    // Os períodos (as páginas das comparações), numa linha em cima: cada um à direita da última coluna dele.
    if (colunas.some((c) => c.grupo)) {
      doc.retangulo(M, y - 4, DIREITA - M, 13, FUNDO);
      colunas.forEach((c, i) => {
        if (!c.grupo || colunas[i + 1]?.grupo === c.grupo) return;
        const primeira = colunas.findIndex((x) => x.grupo === c.grupo);
        doc.texto(x(i), y, caber(c.grupo, "negrito", CORPO, w * (i - primeira + 1) - 4), { fonte: "negrito", tamanho: CORPO, alinhar: "direita" });
      });
      y -= 11;
    }
    doc.retangulo(M, y - 4, DIREITA - M, 13, FUNDO);
    doc.texto(M + 3, y, "Indicador", { fonte: "negrito", tamanho: CORPO });
    doc.texto(M + larguraNome, y, "Sent.", { fonte: "negrito", tamanho: CORPO });
    doc.texto(M + larguraNome + fixas[0].w, y, "Und.", { fonte: "negrito", tamanho: CORPO });
    colunas.forEach((c, i) => doc.texto(x(i), y, caber(c.rotulo, "negrito", CORPO, w - 4), { fonte: "negrito", tamanho: CORPO, alinhar: "direita" }));
    doc.linha(M, y - 4, DIREITA, y - 4, TRACO);
    y -= 15;
  };
  y = topo(doc, titulo, id, true);
  cabecalho();
  let grupo = "";
  for (const i of dados.indicadores) {
    if (y < 48) {
      y = topo(doc, titulo, id, false);
      cabecalho();
    }
    if (i.grupo !== grupo) {
      grupo = i.grupo;
      // No amarelo das linhas de resultado da DRE (07/12/2026, pedido do Adão; antes, o cinza-claro).
      doc.retangulo(M, y - 4, DIREITA - M, 12, FUNDO_DA_LINHA.resultado);
      doc.texto(M + 3, y, (NOME_DO_GRUPO[grupo] ?? grupo).toUpperCase(), { fonte: "negrito", tamanho: CORPO });
      y -= 14;
    }
    const principal = i.numero === "";
    const fonte: Fonte = principal ? "negrito" : "normal";
    const xt = principal ? M + 3 : M + 11;
    doc.texto(xt, y, caber(`${i.numero ? `${i.numero}  ` : ""}${i.nome}`, fonte, CORPO, larguraNome - (xt - M) - 4), { fonte, tamanho: CORPO });
    doc.texto(xt, y - 7, caber(i.metodologia, "normal", 5.5, larguraNome - (xt - M) - 4), { tamanho: 5.5, cor: CLARO });
    doc.texto(M + larguraNome, y, SENTIDO_PDF[i.sentido] ?? i.sentido, { tamanho: CORPO, cor: CINZA });
    doc.texto(M + larguraNome + fixas[0].w, y, i.unidade, { tamanho: CORPO, cor: CINZA });
    colunas.forEach((c, k) => doc.texto(x(k), y, valorIndicador(i.unidade, c.valor(i)), { fonte: c.negrito ? "negrito" : fonte, tamanho: CORPO, alinhar: "direita" }));
    y -= 16;
  }
}

function rodapes(doc: DocumentoPDF, id: Identificacao) {
  for (let p = 1; p <= doc.total; p++) {
    doc.texto(M, 18, id.geracao, { tamanho: 6.5, cor: CINZA, pagina: p });
    doc.texto(DIREITA, 18, `Página ${p} de ${doc.total}`, { tamanho: 6.5, cor: CINZA, alinhar: "direita", pagina: p });
  }
}

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const limpar = (nome: string) => nome.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ");

/**
 * O arquivo dos indicadores de um comparativo (08/12/2026, o Painel de Bordo dos Comparativos de Resultados), como o dos indicadores de
 * Resultados Empresariais: no Excel, os meses e o Acumulado da referência e, depois, o mês e o acumulado de cada comparação; no PDF, as
 * páginas dos meses e, depois, as das comparações (o Atual e o Acumulado da referência e de cada uma, lado a lado).
 */
export function arquivoDeIndicadores(dados: DadosDosIndicadores, id: Identificacao, formato: Formato, titulo: string, nomeArquivo: string) {
  const nome = limpar(nomeArquivo);
  if (formato === "xlsx") return { nomeArquivo: nome, tipo: XLSX, conteudo: gerarXlsx([abaIndicadores(dados, id, true)], titulo), visoes: ["Indicadores"] };
  const doc = new DocumentoPDF(A4_PAISAGEM);
  paginasIndicadores(doc, dados, id, true);
  paginasDasComparacoesDosIndicadores(doc, dados, id);
  rodapes(doc, id);
  return { nomeArquivo: nome, tipo: "application/pdf", conteudo: doc.gerar(titulo), visoes: ["Indicadores"] };
}

/**
 * O arquivo (Excel ou PDF) com os blocos: uma aba ou um conjunto de páginas por bloco. Também para os cenários. No Excel,
 * `extras` vão no fim (27/10/2026: a aba Detalhes).
 */
export function arquivoDeResultados(blocosRecebidos: Bloco[], id: Identificacao, formato: Formato, titulo: string, nomeArquivo: string, extras: AbaEscrita[] = []) {
  // Como a tela (03/12/2026): o CS agrupado nos blocos com o agrupamento (a aba Detalhes, nos `extras`, fica com as linhas de origem).
  const bs = blocosRecebidos.map(comoNaTela);
  if (formato === "xlsx") return { nomeArquivo, tipo: XLSX, conteudo: gerarXlsx([...bs.map((b) => abaResultados(b, id)), ...extras], titulo), visoes: bs.map((b) => b.nome) };
  const doc = new DocumentoPDF(A4_PAISAGEM);
  for (const b of bs) {
    paginasResultados(doc, b, id);
    // O comparativo (23/11/2026): com o cenário comparado, as páginas dele logo depois das da DRE do bloco.
    if (b.comparado) paginasDoComparado(doc, b, id);
    // Mais de uma comparação (08/12/2026, os Comparativos de Resultados): as páginas delas, lado a lado.
    if (b.comparados?.length) paginasDosComparados(doc, b, id);
  }
  rodapes(doc, id);
  return { nomeArquivo, tipo: "application/pdf", conteudo: doc.gerar(titulo), visoes: bs.map((b) => b.nome) };
}

/**
 * Um arquivo Excel por centro de custo, num ZIP (14/10/2026): cada um com o departamento e o centro no nome
 * ("Custos de Produção (CP) - ESTRUTURA - Resultados 2026 até 08.xlsx").
 */
export function zipDosCentros(bs: Bloco[], id: Identificacao, sufixo: string, nomeArquivo: string, extras: AbaEscrita[][] = []) {
  const conteudo = zipDeArquivos(
    bs.map((b, i) => ({ nome: `${b.departamento ?? nomeDoDepartamento(null)} - ${b.nome} - ${sufixo}.xlsx`, conteudo: gerarXlsx([abaResultados(comoNaTela(b), id), ...(extras[i] ?? [])], `${sufixo} - ${b.nome}`) })),
  );
  return { nomeArquivo: limparNome(nomeArquivo), tipo: TIPO_ZIP, conteudo, visoes: bs.map((b) => b.nome) };
}

export const exportacaoRelatoriosService = {
  /**
   * `detalhes` (27/10/2026): no Excel, a aba Detalhes no fim (num arquivo por centro, em cada um). `comparacao` (16/11/2026):
   * a da tela, para as visões das unidades trazerem as mesmas linhas dela.
   */
  async resultados(ano: number, ate: number | undefined, escopo: EscopoResultados, formato: Formato, usuarioNome: string, acesso: Acesso = ACESSO_TOTAL, detalhes = false, comparacao: ComparacaoDaTela = SEM_COMPARACAO) {
    if (escopo.tipo === "centrosArquivos" && formato !== "xlsx") throw new RelatorioError(400, "Um arquivo por centro de custo só sai em Excel.");
    // Sem `ate`, até o último mês apurado (como na tela).
    const bs = await blocos(ano, ate, escopo.tipo === "centrosArquivos" ? { tipo: "centros" } : escopo, acesso, comparacao);
    if (bs.length === 0) throw new RelatorioError(404, escopo.tipo === "linhas" ? "Nenhuma linha para exportar." : escopo.tipo === "semCentros" ? "Nenhum movimento sem centro de custo para exportar." : "Nenhum centro de custo com valor para exportar.");
    const ultimo = bs[0].dados.ate;
    const id = await identificar(ano, ultimo, usuarioNome);
    const nomeVisao =
      escopo.tipo === "unidades"
        ? "todas as unidades"
        : escopo.tipo === "centros"
          ? "todos os centros de custo"
          : escopo.tipo === "centrosArquivos"
            ? "centros de custo (um arquivo por centro)"
            : escopo.tipo === "centro"
              ? `${bs[0].departamento} - ${bs[0].nome}`
            : escopo.tipo === "semCentros"
              ? "sem centros de custo"
              : escopo.tipo === "semCentro"
                ? `sem centro de custo - ${bs[0].nome}`
                : escopo.tipo === "linhas"
                  ? escopo.rateios
                    ? "rateios por linha - todas as linhas"
                    : "todas as linhas"
                  : escopo.tipo === "linha" && escopo.rateios
                    ? `rateios por linha - ${bs[0].nome}`
                    : bs[0].nome;
    // Os rateios (07/12/2026): a aba Rateios por Linha das Premissas do Realizado por Obra.
    const daTela = (escopo.tipo === "linha" || escopo.tipo === "linhas") && escopo.rateios ? "Premissas" : "Resultados";
    const titulo = `${daTela} ${ano} - ${nomeVisao}`;
    const nomeArquivo = limpar(`${daTela} ${ano} até ${String(ultimo).padStart(2, "0")} - ${nomeVisao}.${formato}`);
    const det = detalhes && formato === "xlsx" ? await detalhesDosResultados(ano, ultimo, acesso) : null;
    if (escopo.tipo === "centrosArquivos") {
      const sufixo = `Resultados ${ano} até ${String(ultimo).padStart(2, "0")}`;
      const extras = det ? await Promise.all(bs.map(async (b) => [await det.aba([abaDetalhada(b)], `${sufixo} - ${b.nome}`)])) : [];
      return zipDosCentros(bs, id, sufixo, nomeArquivo.replace(/\.xlsx$/, ".zip"), extras);
    }
    // Em Todas as Unidades, o Consolidado é a soma das outras cinco: na aba Detalhes, só elas.
    const detalhadas = escopo.tipo === "unidades" ? bs.filter((b) => b.nome !== "Consolidado") : bs;
    const notas = escopo.tipo === "unidades" ? ["O Consolidado é a soma das seis unidades: os movimentos dele são os delas."] : [];
    const extras = det ? [await det.aba(detalhadas.map(abaDetalhada), titulo, notas)] : [];
    return arquivoDeResultados(bs, id, formato, titulo, nomeArquivo, extras);
  },

  /**
   * `apenasMes`: só o mês `ate` (a etapa Indicadores do Fechamento Mensal), sem os anteriores nem o acumulado.
   * `somenteFechadas`: só as competências fechadas (Resultados Empresariais).
   */
  async indicadores(ano: number, ate: number | undefined, formato: Formato, usuarioNome: string, apenasMes = false, somenteFechadas = false, tipos?: TipoDeIndicador[]) {
    const lidos = await indicadoresService.listar(ano, ate, somenteFechadas, undefined, undefined, tipos);
    // Na ordem das abas e dos departamentos (07/12/2026, a Reformulação dos Indicadores), com a faixa "Tipo › Departamento".
    const posicaoDoTipo = (t: string | null) => TIPOS_DE_INDICADOR.indexOf(t as TipoDeIndicador);
    const todos = {
      ...lidos,
      indicadores: [...lidos.indicadores]
        .sort((a, b) => posicaoDoTipo(a.tipo) - posicaoDoTipo(b.tipo) || a.ordemDoDepartamento - b.ordemDoDepartamento || a.ordem - b.ordem)
        .map((i) => ({ ...i, grupo: `${ROTULO_DO_TIPO[i.tipo as TipoDeIndicador] ?? i.tipo} › ${i.departamento}` })),
    };
    const dados = apenasMes ? soOMes(todos) : todos;
    const id = await identificar(ano, dados.ate, usuarioNome);
    const mm = String(dados.ate).padStart(2, "0");
    const titulo = apenasMes ? `Indicadores ${mm}/${ano}` : `Indicadores ${ano}`;
    const nomeArquivo = limpar(apenasMes ? `Indicadores ${ano}-${mm}.${formato}` : `Indicadores ${ano} até ${mm}.${formato}`);
    if (formato === "xlsx") return { nomeArquivo, tipo: XLSX, conteudo: gerarXlsx([abaIndicadores(dados, id, !apenasMes)], titulo), visoes: ["Indicadores"] };
    const doc = new DocumentoPDF(A4_PAISAGEM);
    paginasIndicadores(doc, dados, id, !apenasMes);
    rodapes(doc, id);
    return { nomeArquivo, tipo: "application/pdf", conteudo: doc.gerar(titulo), visoes: ["Indicadores"] };
  },
};

