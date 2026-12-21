import { api } from "@/lib/api";

/**
 * As Pendências das mudanças de atribuição da Estrutura da DRE (10/12/2026, pedido do Adão): as contas que trocaram de atribuição,
 * as competências apuradas antes da troca e com valor nelas (reabrir, reapurar e fechar de novo) e os cenários com valor nelas
 * (Atualizar, Refazer Subtotais ou Manter).
 */
export type AcaoDoCenario = "ATUALIZAR" | "SUBTOTAIS" | "MANTER";

export type PendenciasDaEstrutura = {
  mudancas: Array<{ id: string; conta: string; de: string; para: string; criadoEm: string }>;
  competencias: Array<{ ano: number; mes: number; rotulo: string; status: string; contas: string[] }>;
  cenarios: Array<{
    id: string;
    nome: string;
    tipo: "SINTETICO" | "ANALITICO";
    ano: number;
    congelado: boolean;
    marcado: boolean;
    referencia: string | null;
    acoes: AcaoDoCenario[];
    sugerida: AcaoDoCenario;
    contas: string[];
  }>;
};

export type ResultadoDaCompetencia = { competencia: string; reaberta: boolean; fechada: boolean; motivos: string[]; avisos: string[] };

const base = "/proxy/cadastros/edicao/estrutura-dre/pendencias";

export const mudancasDeAtribuicaoService = {
  pendencias: async (): Promise<PendenciasDaEstrutura> => (await api.get<{ data: PendenciasDaEstrutura }>(base)).data.data,
  reapurar: async (ano: number, mes: number, justificativa: string): Promise<ResultadoDaCompetencia> =>
    (await api.post<{ data: ResultadoDaCompetencia }>(`${base}/competencias/${ano}/${mes}`, { justificativa })).data.data,
  conduzir: async (id: string, acao: AcaoDoCenario, aplicarPadrao = true) =>
    (await api.post<{ data: { cenario: string; mudancas: number; movidos?: number; realocadas?: number; linhasCentros?: number; linhasPremissas?: number; digitados?: number } }>(`${base}/cenarios/${id}`, { acao, aplicarPadrao })).data.data,
};
