import type { Prisma } from "../../generated/prisma/client.js";
import { idNoExercicio } from "../../lib/exercicio.js";

/**
 * As referências aos indicadores e aos cards pelo ID (25/11/2026, pedido do Adão: os nomes dos cadastros mudam a qualquer
 * momento; passo 2 de renomear os cadastros).
 *
 * - As fórmulas gravadas (a Metodologia, o Peso da Média e a Fórmula do Acumulado dos indicadores; a Metodologia e o
 *   Percentual dos cards do Painel de Bordo) citam o indicador pelo ID: [IND|id], [META|id(|ACUM)] e [INDICADOR|id(|ACUM)].
 *   Na leitura, o ID vira o nome atual (`formulaComNomes`): o cálculo, as telas e o editor das fórmulas trabalham com os
 *   nomes. Na gravação, o nome vira o ID (`formulaComIds`). O item com um nome que não é de nenhum indicador do cadastro (um
 *   [IND|nome] importado que não está no cadastro) fica com o nome.
 * - Os blocos dos Relatórios Executivos e dos Painéis de Bordo guardam o `indicadorId` (o card de um indicador) e o `cardId`
 *   (o card do Painel de Bordo); a tela acha o card por eles e, num bloco sem eles, pelo nome.
 * - As movimentações do Quadro de Lotação nas fórmulas (30/11/2026, pedido do Adão): o [MQL|tipo] cita o tipo de
 *   movimentação (Cadastros Auxiliares / Gestão de Colaboradores / Movimentações) pelo ID, com a mesma tradução — o mapa das
 *   movimentações vai como o terceiro argumento. [MQL|#POSITIVA] e [MQL|#NEGATIVA] não são tipos e ficam como estão.
 *
 * Assim, trocar o nome de um indicador, de um card ou de uma movimentação não muda as fórmulas nem os blocos.
 */

/** Um item de indicador ou de movimentação numa fórmula: o tipo, a referência (o ID ou o nome) e o Acumulado no Ano. */
const ITEM_DA_FORMULA = /\[(IND|META|INDICADOR|MQL)\|([^|\]]+)(\|ACUM)?\]/g;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEM_MOVIMENTACOES: ReadonlyMap<string, string> = new Map();

/** É um ID (UUID)? */
export const ehId = (s: string) => UUID.test(s);

/**
 * A fórmula com os nomes atuais no lugar dos IDs (um ID sem indicador ou sem movimentação fica como está: a fórmula acusa o
 * item). `movimentacaoPorId`: os tipos de movimentação, para o [MQL|id]; sem ele, o [MQL] fica como está.
 */
export function formulaComNomes(formula: string, nomePorId: ReadonlyMap<string, string>, movimentacaoPorId?: ReadonlyMap<string, string>): string;
export function formulaComNomes(formula: string | null, nomePorId: ReadonlyMap<string, string>, movimentacaoPorId?: ReadonlyMap<string, string>): string | null;
export function formulaComNomes(formula: string | null, nomePorId: ReadonlyMap<string, string>, movimentacaoPorId: ReadonlyMap<string, string> = SEM_MOVIMENTACOES): string | null {
  if (!formula) return formula;
  return formula.replace(ITEM_DA_FORMULA, (todo, tipo: string, ref: string, acum?: string) => {
    const nome = ehId(ref) ? (tipo === "MQL" ? movimentacaoPorId : nomePorId).get(ref) : undefined;
    return nome === undefined ? todo : `[${tipo}|${nome}${acum ?? ""}]`;
  });
}

/** A fórmula com os IDs no lugar dos nomes do cadastro (o que se grava). `movimentacaoPorNome`: os tipos, para o [MQL|nome]. */
export function formulaComIds(formula: string, idPorNome: ReadonlyMap<string, string>, movimentacaoPorNome?: ReadonlyMap<string, string>): string;
export function formulaComIds(formula: string | null, idPorNome: ReadonlyMap<string, string>, movimentacaoPorNome?: ReadonlyMap<string, string>): string | null;
export function formulaComIds(formula: string | null, idPorNome: ReadonlyMap<string, string>, movimentacaoPorNome: ReadonlyMap<string, string> = SEM_MOVIMENTACOES): string | null {
  if (!formula) return formula;
  return formula.replace(ITEM_DA_FORMULA, (todo, tipo: string, ref: string, acum?: string) => {
    const id = ehId(ref) ? undefined : (tipo === "MQL" ? movimentacaoPorNome : idPorNome).get(ref);
    return id === undefined ? todo : `[${tipo}|${id}${acum ?? ""}]`;
  });
}

type ComNome = { id: string; nome: string };

/** Os nomes pelo ID e os IDs pelo nome, dos indicadores dados e dos tipos de movimentação dados (o [MQL]). */
export function mapasDosIndicadores(indicadores: ReadonlyArray<ComNome>, movimentacoes: ReadonlyArray<ComNome> = []) {
  return {
    nomePorId: new Map(indicadores.map((i) => [i.id, i.nome])),
    idPorNome: new Map(indicadores.map((i) => [i.nome, i.id])),
    movimentacaoPorId: new Map(movimentacoes.map((m) => [m.id, m.nome])),
    movimentacaoPorNome: new Map(movimentacoes.map((m) => [m.nome, m.id])),
  };
}

type ComFormulas = { formula: string | null; peso?: string | null; percentual?: string | null };

/** O registro (indicador ou card) com as fórmulas pelos nomes atuais. */
export function comNomesNasFormulas<T extends ComFormulas>(r: T, nomePorId: ReadonlyMap<string, string>, movimentacaoPorId?: ReadonlyMap<string, string>): T {
  return {
    ...r,
    formula: formulaComNomes(r.formula, nomePorId, movimentacaoPorId),
    ...("peso" in r ? { peso: formulaComNomes(r.peso ?? null, nomePorId, movimentacaoPorId) } : {}),
    ...("percentual" in r ? { percentual: formulaComNomes(r.percentual ?? null, nomePorId, movimentacaoPorId) } : {}),
  };
}

/** Os tipos de movimentação do Quadro de Lotação (o ID e o nome), para o [MQL] das fórmulas. */
export async function movimentacoesParaReferencias(db: Pick<Prisma.TransactionClient, "colaboradorTipoMovimentacao">): Promise<ComNome[]> {
  return db.colaboradorTipoMovimentacao.findMany({ select: { id: true, nome: true } });
}

/** Os indicadores e os tipos de movimentação do cadastro (o ID e o nome), para as traduções. */
export async function indicadoresParaReferencias(db: Pick<Prisma.TransactionClient, "indicadorEstrutura" | "colaboradorTipoMovimentacao">) {
  const [indicadores, movimentacoes] = await Promise.all([db.indicadorEstrutura.findMany({ select: { id: true, nome: true } }), movimentacoesParaReferencias(db)]);
  return mapasDosIndicadores(indicadores, movimentacoes);
}

/**
 * Passa ao ID os itens pelo nome que ainda houver nas fórmulas dos indicadores (também o [MQL]) e dos cards (a carga inicial
 * dos indicadores grava as fórmulas com os nomes). Devolve quantos registros mudaram.
 */
export async function gravarFormulasPeloId(db: Pick<Prisma.TransactionClient, "indicadorEstrutura" | "painelItem" | "colaboradorTipoMovimentacao">): Promise<number> {
  const indicadores = await db.indicadorEstrutura.findMany({ select: { id: true, nome: true, formula: true, peso: true } });
  const { idPorNome, movimentacaoPorNome } = mapasDosIndicadores(indicadores, await movimentacoesParaReferencias(db));
  let mudaram = 0;
  for (const i of indicadores) {
    const [formula, peso] = [formulaComIds(i.formula, idPorNome, movimentacaoPorNome), formulaComIds(i.peso, idPorNome, movimentacaoPorNome)];
    if (formula === i.formula && peso === i.peso) continue;
    await db.indicadorEstrutura.update({ where: await idNoExercicio(i.id), data: { formula, peso } });
    mudaram++;
  }
  for (const c of await db.painelItem.findMany({ select: { id: true, formula: true, percentual: true } })) {
    const [formula, percentual] = [formulaComIds(c.formula, idPorNome), formulaComIds(c.percentual, idPorNome)];
    if (formula === c.formula && percentual === c.percentual) continue;
    await db.painelItem.update({ where: { id: c.id }, data: { formula, percentual } });
    mudaram++;
  }
  return mudaram;
}

/**
 * Os valores ligados aos indicadores (25/11/2026, a parte 2b): os importados e digitados, as metas importadas, os valores dos
 * cenários (o campo `indicador`, na coluna "nome") e as justificativas das Premissas (o código I|…) guardam o ID do
 * indicador; o nome só quando não há indicador com ele no cadastro. `nomeDaReferencia` na leitura, `referenciaDoNome` na
 * gravação (as planilhas e as telas citam o indicador pelo nome).
 */
export type Referencias = { nomePorId: ReadonlyMap<string, string>; idPorNome: ReadonlyMap<string, string> };
export const nomeDaReferencia = (ref: string, r: Referencias) => r.nomePorId.get(ref) ?? ref;
export const referenciaDoNome = (nome: string, r: Referencias) => r.idPorNome.get(nome) ?? nome;

/** As linhas com o `nome` do indicador (o atual, pela referência gravada). */
export function comNomesDosIndicadores<T extends { indicador: string }>(linhas: T[], r: Referencias): Array<T & { nome: string }> {
  return linhas.map((l) => ({ ...l, nome: nomeDaReferencia(l.indicador, r) }));
}
