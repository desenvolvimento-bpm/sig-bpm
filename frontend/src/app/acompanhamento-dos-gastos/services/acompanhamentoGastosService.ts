import { api } from "@/lib/api";

import type {
  CentrosResultados,
  MarcacaoComparavel,
  Resultados,
  SemCentrosResultados,
} from "@/app/resultados-empresariais/services/relatoriosService";
import type {
  BalanceteDaConta,
  BlocoDetalhe,
  DetalheDRE,
  ItensDoMovimento,
  MovimentoDoBalancete,
} from "@/app/fechamento-mensal/[anoMes]/resultados/services/dreService";

/**
 * O Acompanhamento dos Gastos (21/12/2026, pedido do Adão; Apuração dos Resultados): as abas Departamentos e Centros de Custo dos
 * Resultados Empresariais com os gastos do mês buscados no RM toda manhã (numa base própria, fora do Fechamento Mensal). Os dados das
 * abas têm o formato dos Resultados (um mês só); o extrato e o Exportar são deste processo.
 */

/** Um mês buscado no RM: o último dia coberto, os movimentos e o erro da última busca que falhou. */
export type MesBuscado = {
  ano: number;
  mes: number;
  buscadoEm: string | null;
  ateDia: number | null;
  movimentos: number;
  erro: string | null;
  erroEm: string | null;
};

/**
 * O extrato de um valor (21/12/2026, pedido do Adão: "igual ao de Resultados Realizados"): o formato do detalhamento dos Resultados, com
 * um bloco de lançamentos por linha da DRE; a conta de um lançamento abre o Cubo Contábil dela no mês, e cada movimento, os itens.
 */
export type ExtratoDoAcompanhamento = Omit<DetalheDRE, "blocos"> & {
  blocos: Array<
    Extract<BlocoDetalhe, { tipo: "CONTABIL" | "RATEIO" | "MANUAL" }>
  >;
};

/** Um movimento do Cubo Contábil do acompanhamento: o do modal Balancete dos Resultados, com a revisão da contestação dele. */
export type MovimentoDoCubo = Omit<MovimentoDoBalancete, "contestacao"> & {
  contestacao:
    | (NonNullable<MovimentoDoBalancete["contestacao"]> & {
        revisao: string | null;
      })
    | null;
};
export type CuboDoAcompanhamento = Omit<BalanceteDaConta, "linhas"> & {
  linhas: MovimentoDoCubo[];
};

/** O recorte do Cubo Contábil: o do lançamento do extrato (o centro, a filial e a conta que vale) ou a conta inteira. */
export type FiltroDoCubo = {
  linha: string;
  conta: string;
  centro?: string | null;
  semCentro?: boolean;
  filial?: number;
  adotada?: string;
};

/** O alvo do extrato: um grupo de centros (`doCentro`: só as atribuições dos centros), um agrupador sem centro ou todos os movimentos. */
export type AlvoDoExtrato =
  | { grupo: string; doCentro?: boolean }
  | { semCentro: string }
  | { todos: true };

const BASE = "/proxy/acompanhamento-gastos";
const daComparacao = (
  comparaCom: MarcacaoComparavel,
  prova?: MarcacaoComparavel[],
) => (prova?.length ? { prova: prova.join(",") } : { comparaCom });
const doAlvo = (alvo: AlvoDoExtrato) =>
  "grupo" in alvo
    ? { grupo: alvo.grupo, ...(alvo.doCentro ? { doCentro: 1 } : {}) }
    : "semCentro" in alvo
      ? { semCentro: alvo.semCentro }
      : { todos: 1 };
const doFiltro = (f: FiltroDoCubo) => ({
  linha: f.linha,
  conta: f.conta,
  ...(f.centro ? { centro: f.centro } : f.semCentro ? { semCentro: "1" } : {}),
  ...(f.filial ? { filial: f.filial } : {}),
  ...(f.adotada ? { adotada: f.adotada } : {}),
});

export const acompanhamentoGastosService = {
  meses: async () =>
    (await api.get<{ data: MesBuscado[] }>(`${BASE}/meses`)).data.data,
  departamentos: async (
    ano: number,
    mes: number,
    comparaCom: MarcacaoComparavel,
    prova?: MarcacaoComparavel[],
  ) =>
    (
      await api.get<{ data: Resultados }>(`${BASE}/resultados`, {
        params: {
          ano,
          mes,
          visao: "departamentos",
          ...daComparacao(comparaCom, prova),
        },
      })
    ).data.data,
  centros: async (ano: number, mes: number) =>
    (
      await api.get<{ data: CentrosResultados }>(`${BASE}/resultados`, {
        params: { ano, mes, visao: "centros" },
      })
    ).data.data,
  semCentros: async (ano: number, mes: number) =>
    (
      await api.get<{ data: SemCentrosResultados }>(`${BASE}/resultados`, {
        params: { ano, mes, visao: "sem_centros" },
      })
    ).data.data,
  centro: async (
    ano: number,
    mes: number,
    grupo: string,
    comparaCom: MarcacaoComparavel,
    prova?: MarcacaoComparavel[],
  ) =>
    (
      await api.get<{ data: Resultados }>(`${BASE}/resultados`, {
        params: {
          ano,
          mes,
          visao: "centros",
          grupo,
          comparar: 1,
          ...daComparacao(comparaCom, prova),
        },
      })
    ).data.data,
  semCentro: async (ano: number, mes: number, grupo: string) =>
    (
      await api.get<{ data: Resultados }>(`${BASE}/resultados`, {
        params: { ano, mes, visao: "sem_centros", grupo },
      })
    ).data.data,
  extrato: async (
    ano: number,
    mes: number,
    linha: string,
    alvo: AlvoDoExtrato,
  ) =>
    (
      await api.get<{ data: ExtratoDoAcompanhamento }>(`${BASE}/extrato`, {
        params: { ano, mes, linha, ...doAlvo(alvo) },
      })
    ).data.data,
  /** O extrato em Excel: as Movimentações e os Detalhes; com `recorte` (o Cubo Contábil), só a conta. */
  exportarExtrato: (
    ano: number,
    mes: number,
    linha: string,
    alvo: AlvoDoExtrato,
    recorte?: {
      conta: string;
      centro?: string | null;
      filial?: number | null;
      semCentro?: boolean;
    },
  ) =>
    api.get<Blob>(`${BASE}/extrato/exportar`, {
      params: {
        ano,
        mes,
        linha,
        ...doAlvo(alvo),
        ...(recorte
          ? {
              conta: recorte.conta,
              ...(recorte.centro
                ? { centro: recorte.centro }
                : recorte.semCentro
                  ? { semCentro: "1" }
                  : {}),
              ...(recorte.filial ? { filial: recorte.filial } : {}),
            }
          : {}),
      },
      responseType: "blob",
    }),
  /** O Cubo Contábil de uma conta no mês, no recorte do lançamento. */
  cubo: async (ano: number, mes: number, filtro: FiltroDoCubo) =>
    (
      await api.get<{ data: CuboDoAcompanhamento }>(`${BASE}/cubo`, {
        params: { ano, mes, ...doFiltro(filtro) },
      })
    ).data.data,
  /** Os itens de um movimento do Cubo Contábil (as requisições e as notas fiscais com o ID dele). */
  itens: async (
    ano: number,
    mes: number,
    filtro: FiltroDoCubo,
    movimento: string,
  ) =>
    (
      await api.get<{ data: ItensDoMovimento }>(`${BASE}/cubo/itens`, {
        params: { ano, mes, ...doFiltro(filtro), movimento },
      })
    ).data.data,
};
