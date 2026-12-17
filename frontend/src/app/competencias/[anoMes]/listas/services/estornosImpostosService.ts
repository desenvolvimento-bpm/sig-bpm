import { api } from "@/lib/api";

import type { StatusCompetencia } from "../../../services/competenciasService";

/**
 * A aba Estornos de Impostos das Listas (16/12/2026, pedido do Adão), depois de Acompanhamento de Obra: os créditos do mês buscados no
 * TOTVS RM, uma tabela por unidade, com os percentuais de aproveitamento na barra dela e a Conta da DRE (o De>Para) de cada conta. O
 * tipo é o da importação dos créditos (o recorte por setor).
 */
export const LISTA_ESTORNOS = { tipo: "CREDITOS_IMPOSTOS", slug: "estornos-de-impostos", rotulo: "Estornos de Impostos" } as const;

export type Imposto = "ICMS" | "PIS" | "COFINS";
export const IMPOSTOS: readonly Imposto[] = ["ICMS", "PIS", "COFINS"];
export const UNIDADES_DOS_ESTORNOS = [
  { codigo: 1, nome: "Matriz" },
  { codigo: 2, nome: "Filial" },
] as const;

export type ContaDoRm = {
  id: string;
  unidade: number;
  unidadeNome: string;
  contaRm: string;
  descricao: string | null;
  icms: number;
  pis: number;
  cofins: number;
  creditado: number;
  /** Null: a conta está Fora dos Créditos ou falta o aproveitamento de um imposto dela. */
  estornado: number | null;
  itens: number;
  linhaDREId: string | null;
  fora: boolean;
  /** O crédito fica inteiro (Estornado zero), sem o aproveitamento. */
  semEstorno: boolean;
};

export type DestinoDoDePara = { id: string; codigo: string; descricao: string; atribuicao: string | null };

export type Pendencias = { semDePara: Array<{ unidade: number; contaRm: string }>; semAproveitamento: Array<{ unidade: number; imposto: Imposto }> };

export type CreditoGravado = { unidade: number; unidadeNome: string; linhaDREId: string; atribuicao: string | null; conta: string; creditado: number; estornado: number };

export type OrigemDosCreditos = "ESTORNOS_IMPOSTOS" | "IMPORTACOES" | "CARGA_RETROATIVA";

export type EstornosDoMes = {
  competencia: { ano: number; mes: number; status: StatusCompetencia };
  rmConfigurado: boolean;
  busca: { importacaoId: string; nomeArquivo: string; buscadoEm: string; usuario: string | null } | null;
  contas: ContaDoRm[];
  aproveitamentos: Array<{ unidade: number; imposto: Imposto; percentual: number }>;
  pendencias: Pendencias;
  destinos: DestinoDoDePara[];
  gravados: {
    importacao: { id: string; nomeArquivo: string; importadoEm: string; usuario: string | null; origem: OrigemDosCreditos } | null;
    daBusca: boolean;
    itens: CreditoGravado[];
    total: { creditado: number; estornado: number };
  };
};

export type BuscaDosEstornos = {
  id: string;
  anoMes: string;
  situacao: "BUSCANDO" | "PRONTA" | "ERRO";
  andamento?: string;
  segundos: number;
  mensagem?: string;
  resultado?: { contas: number; icms: number; pis: number; cofins: number; gravou: boolean; pendencias: Pendencias };
};

export type ResultadoDaGravacao = { gravou: boolean; pendencias: Pendencias };

const base = (anoMes: string) => `/proxy/competencias/${anoMes}/listas/${LISTA_ESTORNOS.slug}`;

export const estornosImpostosService = {
  doMes: async (anoMes: string) => {
    const { data } = await api.get<{ data: EstornosDoMes }>(base(anoMes));
    return data.data;
  },
  buscar: async (anoMes: string) => {
    const { data } = await api.post<{ data: BuscaDosEstornos }>(`${base(anoMes)}/buscar`);
    return data.data;
  },
  /** As unidades com o aproveitamento por gravar no mês: o número amarelo da etapa Listas na barra do mês. */
  pendencias: async (anoMes: string) => {
    const { data } = await api.get<{ data: { semAproveitamento: number[] } }>(`${base(anoMes)}/pendencias`);
    return data.data;
  },
  situacaoDaBusca: async (anoMes: string, id: string) => {
    const { data } = await api.get<{ data: BuscaDosEstornos }>(`${base(anoMes)}/buscar/${id}`);
    return data.data;
  },
  gravarAproveitamentos: async (anoMes: string, itens: Array<{ unidade: number; imposto: Imposto; percentual: number | null }>) => {
    const { data } = await api.put<{ data: ResultadoDaGravacao }>(`${base(anoMes)}/aproveitamentos`, { itens });
    return data.data;
  },
  gravarDePara: async (anoMes: string, contaRm: string, linhaDREId: string | null) => {
    const { data } = await api.put<{ data: ResultadoDaGravacao }>(`${base(anoMes)}/de-para`, { contaRm, linhaDREId });
    return data.data;
  },
  gravarSemEstorno: async (anoMes: string, contaRm: string, semEstorno: boolean) => {
    const { data } = await api.put<{ data: ResultadoDaGravacao }>(`${base(anoMes)}/sem-estorno`, { contaRm, semEstorno });
    return data.data;
  },
};
