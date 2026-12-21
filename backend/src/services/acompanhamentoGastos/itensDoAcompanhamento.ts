import { getPrismaClient } from "../../config/prisma.js";
import type { OrigemItemMovimento } from "../../generated/prisma/enums.js";
import { documentoDoMovimento, itensDoMovimentoService, type ItensDoMovimento } from "../dre/itensDoMovimento.js";

/**
 * Os itens dos movimentos do Acompanhamento dos Gastos (21/12/2026, pedido do Adão: ver e contestar os itens, como nos Resultados): as
 * requisições e as notas fiscais com o ID do movimento no RM e a data perto da emissão dele (documentoDoMovimento, a mesma regra do
 * modal Itens do Movimento). Do mês do acompanhamento, os itens buscados no RM com os gastos (acompanhamento_gastos_itens); dos outros
 * meses, os das listas importadas no Fechamento Mensal (o documento de um mês anterior lançado neste). As listas importadas do próprio
 * mês, se houver, ficam fora: os itens dele são os da busca.
 */

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const rotulo = (ano: number, mes: number) => `${doisDigitos(mes)}/${ano}`;
const valor = (v: { toFixed: (n: number) => string } | null) => (v === null ? null : v.toFixed(2));
const quantidade = (v: { toString: () => string } | null) => (v === null ? null : v.toString());

/** O mês do acompanhamento ("2026-12") em ano e mês. */
export const anoEMes = (anoMes: string) => ({ ano: Number(anoMes.slice(0, 4)), mes: Number(anoMes.slice(5, 7)) });

/** Um movimento do acompanhamento, para os itens dele: o ID do RM e a emissão. */
export type MovimentoComItens = { id: string; idMovimento: string | null; emissao: Date | null };

/** As datas do item que a janela compara: a baixa da requisição; a emissão e a saída da nota. */
const datasDoItem = (i: { origem: OrigemItemMovimento; dataBaixa: Date | null; dataEmissao: Date | null; dataSaida: Date | null }) =>
  i.origem === "REQUISICAO" ? [i.dataBaixa] : [i.dataEmissao, i.dataSaida];

/** A competência importada do próprio mês (as listas dela ficam fora), ou nula. */
async function competenciaDoMes(ano: number, mes: number) {
  return (await getPrismaClient().competencia.findUnique({ where: { ano_mes: { ano, mes } }, select: { id: true } }))?.id ?? null;
}

/** Quantos itens cada movimento tem (o botão Itens do Cubo Contábil), pelo id do movimento. */
export async function contarItens(anoMes: string, movimentos: MovimentoComItens[]) {
  const r = new Map<string, number>();
  const ids = [...new Set(movimentos.flatMap((m) => (m.idMovimento ? [m.idMovimento] : [])))];
  if (!ids.length) return r;
  const prisma = getPrismaClient();
  const { ano, mes } = anoEMes(anoMes);
  const doMes = await competenciaDoMes(ano, mes);
  const foraDoMes = doMes ? { competenciaId: { not: doMes } } : {};
  const competencia = { select: { ano: true, mes: true } } as const;
  const documentos = new Map<string, Array<{ datas: Array<Date | null>; competencia: { ano: number; mes: number } }>>();
  const guardar = (id: string | null, datas: Array<Date | null>, c: { ano: number; mes: number }) => {
    if (id) documentos.set(id, [...(documentos.get(id) ?? []), { datas, competencia: c }]);
  };
  for (let k = 0; k < ids.length; k += 10_000) {
    const lote = ids.slice(k, k + 10_000);
    const [rs, ns, deste] = await Promise.all([
      prisma.requisicaoItem.findMany({ where: { identificador: { in: lote }, ...foraDoMes }, select: { identificador: true, dataBaixa: true, competencia } }),
      prisma.notaFiscalItem.findMany({ where: { identificador: { in: lote }, ...foraDoMes }, select: { identificador: true, dataEmissao: true, dataSaida: true, competencia } }),
      prisma.acompanhamentoGastoItem.findMany({ where: { anoMes, identificador: { in: lote } }, select: { identificador: true, origem: true, dataBaixa: true, dataEmissao: true, dataSaida: true } }),
    ]);
    for (const x of rs) guardar(x.identificador, [x.dataBaixa], x.competencia);
    for (const x of ns) guardar(x.identificador, [x.dataEmissao, x.dataSaida], x.competencia);
    for (const x of deste) guardar(x.identificador, datasDoItem(x), { ano, mes });
  }
  for (const m of movimentos) {
    if (!m.idMovimento) continue;
    const n = (documentos.get(m.idMovimento) ?? []).filter((x) => documentoDoMovimento({ idMovimento: m.idMovimento, emissao: m.emissao, ano, mes }, x.datas, x.competencia)).length;
    if (n) r.set(m.id, n);
  }
  return r;
}

/** Os itens de um movimento do acompanhamento, no formato do modal Itens do Movimento (sem os contestados). */
export async function listarItens(anoMes: string, m: { idMovimento: string | null; emissao: Date | null }): Promise<ItensDoMovimento> {
  const { ano, mes } = anoEMes(anoMes);
  const id = m.idMovimento ?? "";
  const prisma = getPrismaClient();
  const [importados, deste] = await Promise.all([
    itensDoMovimentoService.listar({ idMovimento: id, emissao: m.emissao, ano, mes }),
    prisma.acompanhamentoGastoItem.findMany({ where: { anoMes, identificador: id }, orderBy: [{ origem: "asc" }, { linhaArquivo: "asc" }] }),
  ]);
  const doMes = rotulo(ano, mes);
  const dosDocumentos = deste.filter((i) => documentoDoMovimento({ idMovimento: id, emissao: m.emissao, ano, mes }, datasDoItem(i), { ano, mes }));
  // A descrição das contas das notas (o RM não a traz nelas): a do cadastro das Contas de Resultado.
  const reduzidos = [...new Set(dosDocumentos.filter((i) => i.origem === "NOTA_FISCAL").map((i) => i.contaContabil))];
  const contas = reduzidos.length
    ? new Map((await prisma.contaResultado.findMany({ where: { reduzido: { in: reduzidos } }, select: { reduzido: true, descricao: true } })).map((c) => [c.reduzido, c.descricao]))
    : new Map<string, string>();
  const comum = (i: (typeof deste)[number]) => ({
    id: i.id,
    competencia: doMes,
    tipoMovimento: i.tipoMovimento,
    nomeTipoMovimento: i.nomeTipoMovimento,
    filial: i.filial,
    codigoCentroCusto: i.codigoCentroCusto,
    nomeCentroCusto: i.nomeCentroCusto,
    projeto: i.projeto,
    contaContabil: i.contaContabil,
    codigoProduto: i.codigoProduto,
    descricaoItem: i.descricaoItem,
    quantidade: quantidade(i.quantidade),
    valorTotal: i.valorTotal.toFixed(2),
  });
  return {
    id,
    // As listas importadas do próprio mês ficam fora (os itens dele são os da busca).
    requisicoes: [
      ...importados.requisicoes.filter((r) => r.competencia !== doMes),
      ...dosDocumentos.filter((i) => i.origem === "REQUISICAO").map((i) => ({ ...comum(i), data: i.dataBaixa, descricaoConta: i.descricaoConta, valorUnitario: valor(i.valorUnitario) })),
    ],
    notas: [
      ...importados.notas.filter((n) => n.competencia !== doMes),
      ...dosDocumentos
        .filter((i) => i.origem === "NOTA_FISCAL")
        .map((i) => ({
          ...comum(i),
          numero: i.numero,
          data: i.dataEmissao,
          fornecedor: i.fornecedor,
          descricaoConta: contas.get(i.contaContabil) ?? null,
          subtotal: valor(i.subtotal),
          desconto: valor(i.desconto),
          cfop: i.cfop,
        })),
    ],
  };
}

/**
 * Os itens escolhidos no Contestar Selecionados, pelo id e pela lista de origem: os do RM do mês (acompanhamento_gastos_itens) ou os das
 * listas importadas (o documento de um mês anterior), com a identidade que a contestação guarda.
 */
export async function itensPelosIds(escolhidos: Array<{ origem: OrigemItemMovimento; id: string }>) {
  const prisma = getPrismaClient();
  const ids = (origem: OrigemItemMovimento) => [...new Set(escolhidos.filter((x) => x.origem === origem).map((x) => x.id))];
  const sel = { id: true, identificador: true, codigoProduto: true, descricaoItem: true, codigoCentroCusto: true, contaContabil: true, quantidade: true, valorTotal: true } as const;
  const [deste, rs, ns] = await Promise.all([
    prisma.acompanhamentoGastoItem.findMany({ where: { id: { in: escolhidos.map((x) => x.id) } }, select: { ...sel, origem: true } }),
    prisma.requisicaoItem.findMany({ where: { id: { in: ids("REQUISICAO") } }, select: sel }),
    prisma.notaFiscalItem.findMany({ where: { id: { in: ids("NOTA_FISCAL") } }, select: sel }),
  ]);
  const todos = [...deste, ...rs.map((x) => ({ ...x, origem: "REQUISICAO" as const })), ...ns.map((x) => ({ ...x, origem: "NOTA_FISCAL" as const }))];
  // Cada escolhido uma vez, na origem dele.
  const unicos = [...new Map(escolhidos.map((e) => [`${e.origem}:${e.id}`, e])).values()];
  return { pedidos: unicos.length, achados: unicos.flatMap((e) => todos.filter((x) => x.id === e.id && x.origem === e.origem).slice(0, 1)) };
}
