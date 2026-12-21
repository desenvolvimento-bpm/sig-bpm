import { api } from "@/lib/api";

/** As listas do Plannix (as colunas da aba Produtos). */
export type ListaDoPlannix = "PROJETO" | "PRODUCAO" | "EXPEDICAO" | "MONTAGEM";

export type TarefaDoRm = { tarefa: string; requisicoes: number; notas: number; valor: number; centros: number };
export type TarefasDoRm = { mes: string; consultadoEm: string; sentencas: string[]; lidas: number; deObra: number; semTarefa: number; tarefas: TarefaDoRm[] };

export type ProdutoDoPlannix = { produto: string; pecas: Record<ListaDoPlannix, number>; volume: number; unidades: string[] };
export type ProdutosDoPlannix = { mes: string; consultadoEm: string; rotas: string[]; pecas: number; semProduto: number; produtos: ProdutoDoPlannix[] };

/**
 * As consultas das abas Tarefas e Produtos (18/12/2026): as tarefas das requisições e das notas fiscais do TOTVS RM num mês, e os
 * produtos das peças do Plannix num mês. Só leem.
 */
export const consultasDeTarefasEProdutosService = {
  tarefasDoRm: async (mes: string) => (await api.get<{ data: TarefasDoRm }>("/proxy/cadastros/tarefas/consulta-rm", { params: { mes } })).data.data,
  produtosDoPlannix: async (mes: string) => (await api.get<{ data: ProdutosDoPlannix }>("/proxy/cadastros/produtos/consulta-plannix", { params: { mes } })).data.data,
};
