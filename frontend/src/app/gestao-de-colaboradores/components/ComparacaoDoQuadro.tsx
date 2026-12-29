"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ROTULO_DO_TIPO } from "@/app/cenarios-e-projecoes/services/cenariosService";
import { Seletor } from "@/app/resultados-empresariais/components/SeletorPeriodo";

import { quadroService, type CenarioComparado, type IndicadoresDoMes, type MarcacaoComparavel } from "../services/quadroService";

/**
 * Os indicadores do Quadro de Lotação (Painel de Bordo, aba Realizado e a Comparação, 09/11/2026): o valor do mês, a chave do
 * cenário comparado, o acumulado no ano (dos valores dos meses, na ordem) e a explicação.
 */
export const INDICADORES_DO_QUADRO: Array<{
  chave: keyof CenarioComparado["indicadores"];
  nome: string;
  unidade: string;
  /** A conta, à direita do nome no card padrão do Painel de Bordo (12/11/2026). */
  metodologia: string;
  valor: (m: IndicadoresDoMes) => number | null;
  acumulado: (valores: Array<number | null>) => number | null;
  formatar: (v: number | null) => string;
  /** O valor sem a unidade (o card padrão: a unidade vai no rótulo do Atual e do Acumulado) e o fator da escala dos gráficos. */
  formatarCurto: (v: number | null) => string;
  fatorDaEscala: number;
  explicacao: string;
}> = [
  {
    chave: "quadroDeLotacao",
    nome: "Quadro de Lotação",
    unidade: "colab.",
    metodologia: "Início do Mês + Positivas − Negativas",
    valor: (m) => m.quadroDeLotacao,
    acumulado: (vs) => vs.filter((v): v is number => v !== null).at(-1) ?? null,
    formatar: (v) => (v === null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })),
    formatarCurto: (v) => (v === null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })),
    fatorDaEscala: 1,
    explicacao: "O quadro do fim do mês: o do início (o Lançamento Inicial, no mês dele ou na primeira competência depois dele, ou o fim do mês anterior) + as movimentações Positivas − as Negativas, aprovadas. No ano, o do último mês.",
  },
  {
    chave: "turnover",
    nome: "Turnover",
    unidade: "%",
    metodologia: "(Positivas + Negativas) ÷ 2 ÷ Quadro de Lotação",
    valor: (m) => m.turnover,
    acumulado: (vs) => (vs.some((v) => v !== null) ? vs.reduce<number>((a, v) => a + (v ?? 0), 0) : null),
    formatar: (v) => (v === null ? "—" : `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`),
    formatarCurto: (v) => (v === null ? "—" : (v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })),
    fatorDaEscala: 100,
    explicacao: "(Movimentações Positivas + Negativas) ÷ 2 ÷ Quadro de Lotação do mês. No ano, a soma dos meses.",
  },
  {
    chave: "contratacoes",
    nome: "Abertura de Vagas x Contratações",
    unidade: "ocorr.",
    metodologia: "Movimentações Positivas aprovadas",
    valor: (m) => m.contratacoes,
    acumulado: (vs) => (vs.some((v) => v !== null) ? vs.reduce<number>((a, v) => a + (v ?? 0), 0) : null),
    formatar: (v) => (v === null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })),
    formatarCurto: (v) => (v === null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })),
    fatorDaEscala: 1,
    explicacao: "As contratações do mês: as movimentações aprovadas de contagem Positiva. No ano, a soma dos meses.",
  },
];

/** A diferença (realizado − cenário) no formato do indicador; sem um dos dois, "—". */
export function diferenca(ind: (typeof INDICADORES_DO_QUADRO)[number], realizado: number | null, cenario: number | null) {
  if (realizado === null || cenario === null) return "—";
  const d = realizado - cenario;
  const texto = ind.formatar(Math.abs(d));
  return d > 0 ? `+${texto}` : d < 0 ? `−${texto}` : texto;
}

const CHAVE = "sig.quadro.comparacao";
/** A escolha de Resultados Empresariais (a Comparação Padrão), o ponto de partida. */
const CHAVE_DE_RESULTADOS = "sig.comparaCom";
function ler(chave: string) {
  try {
    return window.localStorage.getItem(chave);
  } catch {
    return null;
  }
}
function guardar(valor: string) {
  try {
    window.localStorage.setItem(CHAVE, valor);
  } catch {
    // Sem o armazenamento do navegador, vale só nesta tela.
  }
}

/**
 * A Comparação do Quadro de Lotação (09/11/2026, etapa 4): um dos cenários marcados (Forecast, Orçamento, Anterior e
 * Vendido), como a de Resultados Empresariais, ou nenhum. A escolha fica guardada neste navegador e vale no Quadro de
 * Lotação e no Painel de Bordo; de início, a de Resultados (ou a primeira marcação que houver). Desde 08/12/2026 (pedido do
 * Adão), a lista traz só os cenários marcados com a versão congelada e o da escolha guardada neste navegador (a do Quadro ou, sem
 * ela, a de Resultados), que o servidor mantém nas opções mesmo sem estar congelado.
 */
export function useComparacaoDoQuadro() {
  const naTela = typeof window !== "undefined";
  const [escolhida, setEscolhida] = useState<string | null>(() => (naTela ? ler(CHAVE) : null));
  const deResultados = naTela ? ler(CHAVE_DE_RESULTADOS) : null;
  // A escolha guardada do Quadro (sem ela, a de Resultados, o ponto de partida) fica nas opções mesmo sem estar congelada (08/12/2026).
  const guardada = escolhida ?? deResultados;
  const manter = guardada && guardada !== "NENHUMA" ? [guardada as MarcacaoComparavel] : [];
  const opcoes = useQuery({
    queryKey: ["quadro", "comparacao", "opcoes", manter.join(",")],
    queryFn: () => quadroService.comparacao(null, manter),
    placeholderData: keepPreviousData,
  });
  const lista = opcoes.data?.opcoes ?? [];
  const tem = (m: string | null) => !!m && lista.some((o) => o.marcacao === m);
  const marcacao = (escolhida === "NENHUMA" ? null : tem(escolhida) ? escolhida : tem(deResultados) ? deResultados : (lista[0]?.marcacao ?? null)) as MarcacaoComparavel | null;
  const comparado = useQuery({ queryKey: ["quadro", "comparacao", marcacao], queryFn: () => quadroService.comparacao(marcacao), enabled: marcacao !== null });
  return {
    opcoes: lista,
    marcacao,
    atual: lista.find((o) => o.marcacao === marcacao) ?? null,
    comparado: marcacao ? (comparado.data?.comparado ?? null) : null,
    /** As opções chegaram (ou falharam): a tela pode pedir os dados com a escolha. */
    pronta: opcoes.isSuccess || opcoes.isError,
    mudar: (m: MarcacaoComparavel | null) => {
      setEscolhida(m ?? "NENHUMA");
      guardar(m ?? "NENHUMA");
    },
  };
}
export type ComparacaoDoQuadro = ReturnType<typeof useComparacaoDoQuadro>;

/**
 * A lista Comparação, na altura do título: os cenários marcados (pelo nome da marcação) ou Sem Comparação. No padrão das
 * listas da linha do título das outras telas (12/11/2026: o Seletor do Exercício de Resultados Empresariais).
 */
export function SeletorDaComparacao({ comparacao }: { comparacao: ComparacaoDoQuadro }) {
  if (!comparacao.opcoes.length) return null;
  const dica = comparacao.atual ? `Comparação: ${comparacao.atual.rotulo} (${comparacao.atual.cenario.nome}, ${comparacao.atual.cenario.ano})` : "Sem Comparação";
  return (
    <span title={dica}>
      <Seletor
        rotulo="Comparação"
        valor={comparacao.marcacao ?? "NENHUMA"}
        // O tipo do cenário depois da marcação (28/12/2026: os dois tipos juntos, com a etiqueta do tipo).
        opcoes={[{ valor: "NENHUMA", rotulo: "Sem Comparação" }, ...comparacao.opcoes.map((o) => ({ valor: o.marcacao, rotulo: `${o.rotulo} · ${ROTULO_DO_TIPO[o.cenario.tipo]}` }))]}
        onMudar={(v) => comparacao.mudar(v === "NENHUMA" ? null : (v as MarcacaoComparavel))}
        largura="w-40"
      />
    </span>
  );
}
