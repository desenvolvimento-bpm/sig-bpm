import { api } from "@/lib/api";

import type { ContaDaRedistribuicao } from "./redistribuicoesService";

/** Uma conta da DRE de uma Reclassificação por Item, como a lista a mostra: o código, o rótulo, o grupo, a atribuição e a descrição. */
export type ContaDaReclassificacaoItem = { codigo: string; rotulo: string; grupo: string; atribuicao: string | null; descricao: string };

/** As Reclassificações por Item (12/12/2026): Cadastros Gerais › Contábil › Reclassificações por Item. */
export type ReclassificacaoItem = {
  id: string;
  nome: string;
  /** As Contas da DRE de origem (uma ou mais), na ordem do modal. */
  linhasDREIds: string[];
  contas: ContaDaReclassificacaoItem[];
  /** A Conta da DRE de destino. */
  linhaDREDestinoId: string;
  destino: ContaDaReclassificacaoItem;
  /** Os produtos marcados: o código e a descrição (a mais frequente nas listas importadas; nula sem itens importados). */
  produtos: Array<{ codigo: string; descricao: string | null }>;
  /** "AAAA-MM". */
  vigenciaInicio: string;
  vigenciaFim: string | null;
  motivo: string | null;
  ativo: boolean;
  /** As competências em que já valeu (MM/AAAA). */
  competencias: string[];
  /** Os movimentos com a parte na conta de destino e o valor dessas partes, em todas as competências em que valeu. */
  movimentos: number;
  valor: number;
};

/** Uma Conta da DRE do modal: a linha de item, com o grupo (e a sigla dele), a atribuição e as unidades em que aparece. */
export type ContaDaReclassificacaoItemNoModal = ContaDaRedistribuicao & { grupoSigla: string };
export type OpcoesDaReclassificacaoItem = { unidades: Array<{ codigo: number; nome: string }>; linhas: ContaDaReclassificacaoItemNoModal[] };

/** Um produto dos itens das requisições e das notas fiscais nas contas de origem: os itens, o valor, as competências e as listas. */
export type ProdutoDasContas = { codigo: string; descricao: string; itens: number; valor: number; competencias: string; origem: string };

export type DadosDaReclassificacaoItem = {
  nome: string;
  linhasDREIds: string[];
  linhaDREDestinoId: string;
  produtos: string[];
  vigenciaInicio: string;
  vigenciaFim: string | null;
  motivo: string | null;
  ativo: boolean;
};
/** O efeito de gravar ou excluir: as competências reclassificadas e as apuradas que pedem reapurar. */
export type EfeitoDaReclassificacaoItem = { id?: string; reclassificadas: string[]; apuradasPorReapurar: string[] };

const base = "/proxy/cadastros/reclassificacoes-item";
export const reclassificacoesItemService = {
  listar: async () => (await api.get<{ data: ReclassificacaoItem[] }>(base)).data.data,
  opcoes: async () => (await api.get<{ data: OpcoesDaReclassificacaoItem }>(`${base}/opcoes`)).data.data,
  produtos: async (linhasDREIds: string[]) => (await api.get<{ data: ProdutoDasContas[] }>(`${base}/produtos`, { params: { linhasDREIds: linhasDREIds.join(",") } })).data.data,
  gravar: async (id: string | null, d: DadosDaReclassificacaoItem) =>
    (id ? await api.put<{ data: EfeitoDaReclassificacaoItem }>(`${base}/${id}`, d) : await api.post<{ data: EfeitoDaReclassificacaoItem }>(base, d)).data.data,
  excluir: async (id: string) => (await api.delete<{ data: EfeitoDaReclassificacaoItem }>(`${base}/${id}`)).data.data,
};
