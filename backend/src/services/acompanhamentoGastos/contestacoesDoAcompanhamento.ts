import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { auditar } from "../auditoriaService.js";
import type { ContestacoesDaClassificacao } from "../classificacao/classificacaoService.js";

/**
 * As contestações feitas no Acompanhamento dos Gastos (21/12/2026, pedido do Adão), ainda sem competência (o mês não foi importado no
 * Fechamento Mensal): cada uma tem a identidade do movimento do RM (a filial, o centro e a conta do RM, a emissão, o fornecedor, o
 * histórico, o valor e o ID). A busca de cada manhã as confere contra os movimentos novos do mês:
 * - o mesmo movimento (a identidade inteira): a acatada vale na classificação do acompanhamento (o centro e a conta novos; decisão
 *   do Adão: "mudar já no Acompanhamento"), e a pendente o tira das Reclassificações por Contestação e por Item, como no Fechamento;
 * - o movimento mudou (o mesmo ID, filial, centro e conta, com outro valor, histórico, emissão ou fornecedor) ou saiu do RM: a revisão
 *   (decisão do Adão: "Fica Pendente. O solicitante deve Confirmar ou Cancelar a contestação em Contestações de Gastos / Solicitadas"):
 *   a contestação fica pendente (a acatada volta a pendente), com o aviso, até o solicitante confirmar ou cancelar.
 *
 * A contestação de itens (21/12/2026, o Contestar Selecionados dos Itens): a identidade é a do movimento inteiro (o valor da contestação é
 * o dele, como no balancete); o movimento pode ter várias, de itens diferentes; a acatada divide o movimento (o valor dos itens vai ao
 * centro e à conta novos, e o resto fica), em vez de movê-lo inteiro.
 */

/** Um movimento do acompanhamento, como a conferência o lê. */
export type MovimentoParaConferir = {
  id: string;
  filial: number;
  codigoCentroCusto: string | null;
  contaResultadoId: string;
  emissao: Date | null;
  cliForn: string | null;
  historico: string | null;
  valorMovimento: Prisma.Decimal | string | number;
  idMovimento: string | null;
};

/** A identidade de uma contestação (ou de um movimento dela), como o Contestar a gravou. */
export type IdentidadeDaContestacao = {
  filial: number;
  codigoCentroCusto: string | null;
  contaBalanceteId: string;
  emissao: Date | null;
  cliForn: string | null;
  historico: string | null;
  valor: Prisma.Decimal;
  idMovimento: string | null;
};

const mesmaData = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null);
const decimal = (v: Prisma.Decimal | string | number) => new Prisma.Decimal(v);

/** O movimento é o da contestação: a identidade inteira (como o religar das reimportações). */
export const identico = (c: IdentidadeDaContestacao, m: MovimentoParaConferir) =>
  c.filial === m.filial &&
  c.codigoCentroCusto === m.codigoCentroCusto &&
  c.contaBalanceteId === m.contaResultadoId &&
  mesmaData(c.emissao, m.emissao) &&
  c.cliForn === m.cliForn &&
  c.historico === m.historico &&
  c.valor.equals(decimal(m.valorMovimento));

/**
 * O mesmo movimento do RM com outro valor (ou outra emissão ou fornecedor): o mesmo ID, na mesma filial, centro e conta, com o mesmo
 * histórico (um ID tem várias linhas no mesmo centro e na mesma conta, como os impostos de uma nota: o histórico as separa).
 */
export const mesmoMovimento = (c: IdentidadeDaContestacao, m: MovimentoParaConferir) =>
  !!c.idMovimento &&
  c.idMovimento === m.idMovimento &&
  c.filial === m.filial &&
  c.codigoCentroCusto === m.codigoCentroCusto &&
  c.contaBalanceteId === m.contaResultadoId &&
  c.historico === m.historico;

const moeda = (v: Prisma.Decimal) => `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** O que mudou no movimento, para o aviso da revisão. */
export function oQueMudou(c: IdentidadeDaContestacao, m: MovimentoParaConferir) {
  const partes: string[] = [];
  if (!c.valor.equals(decimal(m.valorMovimento))) partes.push(`o valor passou de ${moeda(c.valor)} para ${moeda(decimal(m.valorMovimento))}`);
  if (!mesmaData(c.emissao, m.emissao)) partes.push("a emissão mudou");
  if (c.cliForn !== m.cliForn) partes.push("o fornecedor mudou");
  return `O movimento mudou no RM: ${partes.join(", ")}.`;
}
export const SAIU_DO_RM = "O movimento não está mais no RM (no Cubo Contábil do mês).";

/**
 * As contestações do mês do acompanhamento (as não recusadas) contra os movimentos: o que a classificação usa (as acatadas, pelo
 * movimento; os movimentos com uma contestação) e, de cada contestação, o movimento dela (nulo, sem). Com `revisar` (a busca da
 * manhã), grava a revisão das que mudaram ou saíram do RM e tira a das que voltaram a ser iguais.
 */
export async function contestacoesDoMes(anoMes: string, movimentos: MovimentoParaConferir[], revisar: boolean) {
  const prisma = getPrismaClient();
  const cs = await prisma.contestacao.findMany({
    where: { competenciaId: null, mesDoAcompanhamento: anoMes, situacao: { not: "RECUSADA" } },
    select: {
      id: true,
      numero: true,
      situacao: true,
      filial: true,
      codigoCentroCusto: true,
      contaBalanceteId: true,
      emissao: true,
      cliForn: true,
      historico: true,
      valor: true,
      idMovimento: true,
      centroNovoId: true,
      contaNovaId: true,
      revisao: true,
      valorNoRm: true,
      semMovimentoConfirmadaEm: true,
      // O movimento da contestação: na de itens, o valor deles (`valor`) e o do movimento inteiro (`valorMovimento`).
      movimentos: { where: { principal: true }, select: { valor: true, valorMovimento: true }, take: 1 },
    },
    orderBy: { numero: "asc" },
  });
  const classificacao: ContestacoesDaClassificacao = { contestacaoDo: new Map(), comContestacao: new Set() };
  const movimentoDa = new Map<string, string | null>();
  // As de itens acatadas, pelo movimento: o valor dos itens (no sinal do movimento) e o centro e a conta novos.
  const itensAcatados = new Map<string, Array<{ contestacaoId: string; centroNovoId: string | null; contaNovaId: string | null; valor: Prisma.Decimal }>>();
  // Os movimentos já de uma contestação do movimento inteiro (um por contestação); os de itens podem ter várias.
  const usados = new Set<string>();
  const agora = new Date();
  const revisao = async (c: (typeof cs)[number], texto: string | null, valorNoRm: Prisma.Decimal | null) => {
    await prisma.contestacao.update({
      where: { id: c.id },
      data: texto
        ? { revisao: texto, revisaoEm: agora, valorNoRm, ...(c.situacao === "ACATADA" ? { situacao: "PENDENTE" } : {}) }
        : { revisao: null, revisaoEm: null, valorNoRm: null },
    });
    await auditar({
      usuarioId: null,
      usuarioNome: "SIG (busca do Acompanhamento dos Gastos)",
      acao: "ALTERACAO",
      entidade: "contestacao",
      entidadeId: c.id,
      antes: { situacao: c.situacao, revisao: c.revisao },
      depois: { situacao: texto && c.situacao === "ACATADA" ? "PENDENTE" : c.situacao, revisao: texto },
      metadados: { numero: c.numero, acompanhamento: anoMes },
    });
  };
  for (const c of cs) {
    const doMovimento = c.movimentos[0];
    const deItens = !!doMovimento && doMovimento.valorMovimento !== null;
    const exato = movimentos.find((m) => !usados.has(m.id) && identico(c, m));
    if (exato) {
      if (!deItens) usados.add(exato.id);
      movimentoDa.set(c.id, exato.id);
      classificacao.comContestacao.add(exato.id);
      const acatada = c.situacao === "ACATADA" || c.situacao === "VALIDADA";
      if (acatada && deItens) {
        itensAcatados.set(exato.id, [...(itensAcatados.get(exato.id) ?? []), { contestacaoId: c.id, centroNovoId: c.centroNovoId, contaNovaId: c.contaNovaId, valor: doMovimento.valor }]);
      } else if (acatada) classificacao.contestacaoDo.set(exato.id, { id: c.id, centroNovoId: c.centroNovoId, contaNovaId: c.contaNovaId });
      // O movimento voltou a ser o da contestação: a revisão sai.
      if (revisar && c.revisao) await revisao(c, null, null);
      continue;
    }
    movimentoDa.set(c.id, null);
    if (!revisar) continue;
    const mudou = movimentos.find((m) => !usados.has(m.id) && mesmoMovimento(c, m));
    if (mudou) {
      const texto = oQueMudou(c, mudou);
      if (c.revisao === texto) continue;
      await revisao(c, texto, decimal(mudou.valorMovimento));
    } else if (!c.semMovimentoConfirmadaEm && c.revisao !== SAIU_DO_RM) await revisao(c, SAIU_DO_RM, null);
  }
  return { classificacao, movimentoDa, itensAcatados };
}
