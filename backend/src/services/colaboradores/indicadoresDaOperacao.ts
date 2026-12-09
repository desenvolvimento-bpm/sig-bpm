import { getPrismaClient } from "../../config/prisma.js";
import { formulasPorExtenso, montarCatalogo, naOrdemDosPaineis } from "../relatorios/catalogoIndicadores.js";
import type { Indicador } from "../relatorios/indicadores.js";
import { IND } from "../relatorios/indicadoresDoSistema.js";
import { comNomesNasFormulas, mapasDosIndicadores, movimentacoesParaReferencias } from "../relatorios/referenciasDosIndicadores.js";

type Db = ReturnType<typeof getPrismaClient>;

/** Os três indicadores da aba Resultados do Painel de Bordo da Gestão de Colaboradores (o cálculo deles fica no código). */
export const INDICADORES_DA_ABA_RESULTADOS: string[] = [IND.QUADRO_TOTAL, IND.TURNOVER, IND.CONTRATACOES];

/** Um indicador da aba Operação: o do cadastro, pronto para calcular, com a Metodologia por extenso. */
export type IndicadorDaOperacao = { id: string; nome: string; unidade: string; sentido: string; metodologia: string; indicador: Indicador };

/**
 * Os indicadores da aba Operação do Painel de Bordo da Gestão de Colaboradores (09/12/2026, pedido do Adão: "os indicadores de
 * Admissão e Desligamento, quando ativos"): os ativos do cadastro (Cadastros Gerais / Analítico) cuja Metodologia usa os Movimentos do
 * Quadro de Lotação ([MQL|…]), fora os três da aba Resultados, na ordem dos Painéis de Bordo. As fórmulas com os nomes atuais (as
 * gravadas citam os IDs), como no catálogo dos indicadores.
 */
export async function indicadoresDaOperacao(db: Db = getPrismaClient()): Promise<IndicadorDaOperacao[]> {
  const gravadas = await naOrdemDosPaineis(await db.indicadorEstrutura.findMany({ orderBy: { ordem: "asc" } }));
  const { nomePorId, movimentacaoPorId } = mapasDosIndicadores(gravadas, await movimentacoesParaReferencias(db));
  const linhas = gravadas.map((r) => comNomesNasFormulas(r, nomePorId, movimentacaoPorId));
  // O catálogo com todos (o item [INDICADOR] de um pode citar outro, mesmo inativo).
  const todos = montarCatalogo(linhas);
  const daResultados = new Set(INDICADORES_DA_ABA_RESULTADOS);
  const escolhidos = linhas.flatMap((r, k) => (r.ativo && !daResultados.has(r.id) && /\[MQL\|/.test(r.formula ?? "") ? [{ r, indicador: todos[k] }] : []));
  const extensos = await formulasPorExtenso(escolhidos.map((x) => x.r.formula));
  return escolhidos.map(({ r, indicador }, k) => ({ id: r.id, nome: r.nome, unidade: r.unidade, sentido: r.sentido, metodologia: extensos[k] ?? "", indicador }));
}
