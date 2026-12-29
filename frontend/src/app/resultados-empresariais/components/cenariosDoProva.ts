import { destaqueDaLinha, DIVISAS_ESCURAS, fundoDoOrcado, ROTULO_DO_ORCADO } from "@/app/fechamento-mensal/[anoMes]/resultados/components/NiveisDRE";

import type { MarcacaoComparavel } from "../services/relatoriosService";

/**
 * Os cenários dos objetos PROVA (31/10/2026, pedido do Adão), na ordem deles: o rótulo e a cor, nas variáveis do tema
 * (globals.css) — o Forecast em cinza forte (fraco no Escuro), o Orçado no preto do orçado (claro no Escuro), o Vendido em
 * ouro forte e o Anterior em ouro fraco. O Realizado continua no amarelo-ouro da BPM. Os mesmos nos Relatórios Executivos
 * e em Resultados Empresariais (a Comparação PROVA).
 */
export const CENARIOS_DO_PROVA: Array<{ marcacao: MarcacaoComparavel; rotulo: string; cor: string }> = [
  { marcacao: "PREVISAO", rotulo: "Forecast", cor: "var(--cor-grafico-previsao)" },
  { marcacao: "ORCAMENTO_EMPRESARIAL", rotulo: "Orçado", cor: "var(--cor-grafico-orcado)" },
  { marcacao: "RESULTADOS_VENDIDOS", rotulo: "Vendido", cor: "var(--cor-grafico-vendido)" },
  { marcacao: "RESULTADOS_ANTERIORES", rotulo: "Anterior", cor: "var(--cor-grafico-anterior)" },
];
const DA_MARCACAO = new Map(CENARIOS_DO_PROVA.map((c) => [c.marcacao, c]));
/** A cor de uma marcação nos objetos PROVA. */
export const corDaMarcacao = (m: MarcacaoComparavel) => DA_MARCACAO.get(m)!.cor;
/** O rótulo de uma marcação nos objetos PROVA (o Orçamento é “Orçado”). */
export const rotuloNoProva = (m: MarcacaoComparavel) => DA_MARCACAO.get(m)!.rotulo;

/** Um cenário marcado, como os dados o trazem: a marcação, o rótulo, o nome do cenário e (17/12/2026) o exercício dele, para os rótulos das colunas. */
export type CenarioMarcado = { marcacao: MarcacaoComparavel; rotulo: string; cenario: string; ano?: number };
/** Um cenário da Comparação PROVA com a cor dele. */
export type CenarioDoProva = CenarioMarcado & { cor: string };

/** Os cenários da Comparação PROVA (os que têm cenário marcado), na ordem do PROVA, com a cor de cada um. */
export const comCor = (marcados: CenarioMarcado[]): CenarioDoProva[] => marcados.map((c) => ({ ...c, cor: corDaMarcacao(c.marcacao) }));

/** O estilo das colunas de um cenário numa tabela: a classe do rótulo e o fundo de cada linha (`nivel`: o da estrutura da DRE). */
export type EstiloNaTabela = { rotulo: string; fundo: (l: { codigo: string; tipo: string }, nivel?: number) => string };
/**
 * O fundo em escala, como o do orçado (02/12/2026, pedido do Adão: um tom acima): as linhas de resultado na variação média com um
 * pouco da cor do rótulo (`forte`), os totais dos grupos na variação média, as atribuições na mais fraca, as contas brancas.
 */
// `divisas`: as divisas internas mais escuras nas células coloridas (09/12/2026, DIVISAS_ESCURAS), só nos rótulos cinza (o Forecast) e
// amarelo escuro (o Vendido).
const emEscala = (forte: string, resultado: string, total: string, divisas = false) => (l: { codigo: string; tipo: string }, nivel?: number) => {
  const d = destaqueDaLinha(l, nivel);
  return `celula-orcado ${d === "resultado" ? forte : d === "total" ? resultado : d === "atribuicao" ? total : "bg-white"}${divisas && d !== "conta" ? ` ${DIVISAS_ESCURAS}` : ""}`;
};
const ROTULO = {
  PREVISAO: "!bg-[var(--cor-grafico-previsao)] !text-[var(--cor-texto-rotulo-previsao)]",
  VENDIDO: "!bg-[var(--cor-grafico-vendido)] !text-[var(--cor-texto-rotulo-vendido)]",
  ANTERIOR: "!bg-[var(--cor-grafico-anterior)] !text-[var(--cor-texto-rotulo-anterior)]",
};
/**
 * As colunas de cada cenário na Tabela PROVA (31/10/2026): o rótulo na cor dele (a dos cards PROVA) e as linhas nas
 * variações mais fracas dela (globals.css); o Orçado, como o orçado da Tabela Padrão (o rótulo preto e as linhas em cinza).
 */
export const ESTILOS_NA_TABELA: Record<MarcacaoComparavel, EstiloNaTabela> = {
  PREVISAO: {
    rotulo: ROTULO.PREVISAO,
    fundo: emEscala(
      "bg-[color-mix(in_oklab,var(--cor-tabela-previsao-resultado)_80%,var(--cor-grafico-previsao))]",
      "bg-[var(--cor-tabela-previsao-resultado)]",
      "bg-[var(--cor-tabela-previsao-total)]",
      true,
    ),
  },
  ORCAMENTO_EMPRESARIAL: { rotulo: ROTULO_DO_ORCADO, fundo: fundoDoOrcado },
  RESULTADOS_VENDIDOS: {
    rotulo: ROTULO.VENDIDO,
    fundo: emEscala(
      "bg-[color-mix(in_oklab,var(--cor-tabela-vendido-resultado)_80%,var(--cor-grafico-vendido))]",
      "bg-[var(--cor-tabela-vendido-resultado)]",
      "bg-[var(--cor-tabela-vendido-total)]",
      true,
    ),
  },
  // O rótulo do Anterior é claro: a linha de resultado fica no meio do caminho até ele.
  RESULTADOS_ANTERIORES: {
    rotulo: ROTULO.ANTERIOR,
    fundo: emEscala(
      "bg-[color-mix(in_oklab,var(--cor-tabela-anterior-resultado)_50%,var(--cor-grafico-anterior))]",
      "bg-[var(--cor-tabela-anterior-resultado)]",
      "bg-[var(--cor-tabela-anterior-total)]",
    ),
  },
};

/**
 * As colunas de cada cenário na tabela dos Indicadores com a Comparação PROVA (31/10/2026): o rótulo, a faixa (os grupos e
 * os totais, sem numeração) e as linhas pares, nas mesmas variações da Tabela PROVA; o Orçado, como o orçado de sempre.
 */
/**
 * `grupo` (07/12/2026, pedido do Adão): a faixa dos nomes dos grupos (Produção, Serviços… Metas Estratégicas (GME)), no tom das linhas de
 * resultado da Tabela PROVA e do orçado (as mesmas classes de ESTILOS_NA_TABELA e de NiveisDRE).
 */
export type EstiloNosIndicadores = { rotulo: string; faixa: string; par: string; grupo: string };
// Nas pares, sem a celula-orcado, que no Escuro deixaria a célula quase branca entre as escuras: o cinza do tema no Orçado
// e, nos outros, a variação mais fraca deles, escura no Escuro (globals.css).
export const ESTILOS_NOS_INDICADORES: Record<MarcacaoComparavel, EstiloNosIndicadores> = {
  PREVISAO: {
    rotulo: ROTULO.PREVISAO,
    faixa: "celula-orcado bg-[var(--cor-tabela-previsao-resultado)]",
    par: "bg-[var(--cor-indicadores-previsao-par)]",
    grupo: "celula-orcado bg-[color-mix(in_oklab,var(--cor-tabela-previsao-resultado)_80%,var(--cor-grafico-previsao))]",
  },
  ORCAMENTO_EMPRESARIAL: {
    rotulo: ROTULO_DO_ORCADO,
    faixa: "celula-orcado bg-gray-300",
    par: "bg-gray-100",
    grupo: "celula-orcado bg-[color-mix(in_oklab,var(--color-gray-300)_70%,var(--color-gray-400))]",
  },
  RESULTADOS_VENDIDOS: {
    rotulo: ROTULO.VENDIDO,
    faixa: "celula-orcado bg-[var(--cor-tabela-vendido-resultado)]",
    par: "bg-[var(--cor-indicadores-vendido-par)]",
    grupo: "celula-orcado bg-[color-mix(in_oklab,var(--cor-tabela-vendido-resultado)_80%,var(--cor-grafico-vendido))]",
  },
  RESULTADOS_ANTERIORES: {
    rotulo: ROTULO.ANTERIOR,
    faixa: "celula-orcado bg-[var(--cor-tabela-anterior-resultado)]",
    par: "bg-[var(--cor-indicadores-anterior-par)]",
    grupo: "celula-orcado bg-[color-mix(in_oklab,var(--cor-tabela-anterior-resultado)_50%,var(--cor-grafico-anterior))]",
  },
};

/** O texto dos cenários da Comparação PROVA: “Forecast, Orçado e Anterior”. */
export function listaDosCenarios(marcados: Array<{ rotulo: string }>) {
  const r = marcados.map((c) => c.rotulo);
  return r.length > 1 ? `${r.slice(0, -1).join(", ")} e ${r[r.length - 1]}` : (r[0] ?? "");
}
