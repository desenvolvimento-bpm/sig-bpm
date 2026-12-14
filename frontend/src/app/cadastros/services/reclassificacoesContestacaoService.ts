import { api } from "@/lib/api";

import type { DepartamentoDoRecorte } from "@/app/contestacoes-de-gastos/services/contestacoesService";

/** Um centro de custo da Reclassificação por Contestação, como a lista o mostra. */
export type CentroDaReclassificacaoContestacao = { codigoRM: string | null; nomeRM: string; departamento: string | null; atribuicao: string | null };
/** Uma conta de resultado da Reclassificação por Contestação: o código reduzido, a descrição e a linha da DRE (o grupo e a descrição). */
export type ContaDaReclassificacaoContestacao = { reduzido: string; descricao: string; linha: { grupo: string; descricao: string } | null };

/** As Reclassificações por Contestação (14/12/2026): Cadastros Gerais › Contábil › Reclassificações por Contestação. */
export type ReclassificacaoContestacao = {
  id: string;
  contestacaoId: string | null;
  /** O número da contestação de origem; nulo se ela saiu. */
  numeroDaContestacao: number | null;
  fornecedor: string;
  centroAntigoId: string;
  centroNovoId: string;
  contaAntigaId: string;
  contaNovaId: string;
  centroAntigo: CentroDaReclassificacaoContestacao;
  centroNovo: CentroDaReclassificacaoContestacao;
  contaAntiga: ContaDaReclassificacaoContestacao;
  contaNova: ContaDaReclassificacaoContestacao;
  /** "AAAA-MM". */
  vigenciaInicio: string;
  /** "AAAA-MM"; nulo, sem data limite. */
  vigenciaFim: string | null;
  /** As competências em que já valeu (MM/AAAA). */
  competencias: string[];
  /** Os movimentos reclassificados e o valor deles, em todas as competências em que valeu. */
  movimentos: number;
  valor: number;
  criadoEm: string;
};

/** Um centro do modal: os antigos são todos com o código do RM; `podeSerNovo`, os que servem de centro novo. */
export type CentroNoModal = {
  id: string;
  ativo: boolean;
  codigoRM: string | null;
  nomeRM: string;
  departamento: string | null;
  atribuicao: "DIRETA" | "INDIRETA" | null;
  balde: string | null;
  departamentoDoRecorte: DepartamentoDoRecorte | null;
  podeSerNovo: boolean;
};
/** Uma conta do modal: as antigas são as analíticas; `podeSerNova`, as ativas com destino na DRE. */
export type ContaNoModal = {
  id: string;
  ativo: boolean;
  reduzido: string;
  descricao: string;
  departamento: string | null;
  atribuicao: string | null;
  balde: string | null;
  departamentoDoRecorte: DepartamentoDoRecorte | null;
  linha: { grupo: string; descricao: string } | null;
  podeSerNova: boolean;
};
export type OpcoesDaReclassificacaoContestacao = { centros: CentroNoModal[]; contas: ContaNoModal[] };

export type DadosDaReclassificacaoContestacao = {
  fornecedor: string;
  centroAntigoId: string;
  centroNovoId: string;
  contaAntigaId: string;
  contaNovaId: string;
  vigenciaInicio: string;
  vigenciaFim: string | null;
};
/** O efeito de gravar ou excluir: as competências reclassificadas e as apuradas que pedem reapurar. */
export type EfeitoDaReclassificacaoContestacao = { id?: string; reclassificadas: string[]; apuradasPorReapurar: string[] };

const base = "/proxy/cadastros/reclassificacoes-contestacao";
export const reclassificacoesContestacaoService = {
  listar: async () => (await api.get<{ data: ReclassificacaoContestacao[] }>(base)).data.data,
  opcoes: async () => (await api.get<{ data: OpcoesDaReclassificacaoContestacao }>(`${base}/opcoes`)).data.data,
  /** Criar (a ação Criar Reclassificação da tela Validações), com a contestação de origem. */
  criar: async (d: DadosDaReclassificacaoContestacao & { contestacaoId: string | null }) => (await api.post<{ data: EfeitoDaReclassificacaoContestacao }>(base, d)).data.data,
  atualizar: async (id: string, d: DadosDaReclassificacaoContestacao) => (await api.put<{ data: EfeitoDaReclassificacaoContestacao }>(`${base}/${id}`, d)).data.data,
  excluir: async (id: string) => (await api.delete<{ data: EfeitoDaReclassificacaoContestacao }>(`${base}/${id}`)).data.data,
};
