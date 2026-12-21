import { randomUUID } from "node:crypto";

import { getPrismaClient } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { Prisma } from "../../generated/prisma/client.js";
import { chaveDoMesDoAcompanhamento, ITENS_CONTESTADOS, marcaDosItensDa } from "../../lib/acompanhamentoDosGastos.js";
import { comExercicio } from "../../lib/exercicio.js";
import { logger } from "../../utils/logger.js";
import { emSerie } from "../../lib/emSerie.js";
import { contestacoesDoMes, type MovimentoParaConferir } from "./contestacoesDoAcompanhamento.js";
import { anoEMes } from "./itensDoAcompanhamento.js";
import { classificarMovimentos, type DocumentosDoMes, type MovimentoParaClassificar, type ParteDaClassificacao } from "../classificacao/classificacaoService.js";
import type { ItemNotaFiscal, ItemRequisicao } from "../importacoes/documentos/leituraDocumentos.js";
import { FONTES_RM, lerBalanceteDoRm, lerDocumentosDoRm, linhasDoResultado, type LinhaRm } from "../importacoes/rm/fontesRm.js";
import { realizarConsultaSql } from "../totvs/consultaSql.js";

/**
 * A busca dos gastos de um mês no RM (21/12/2026, o Acompanhamento dos Gastos): o Cubo Contábil (CUBO.0001), um dia por consulta, como a
 * importação do Balancete (FONTES_RM.BALANCETE: só a competência buscada e as contas de resultado), do dia 1 ao `ateDia`; os movimentos
 * pelo mesmo leitor (lerBalanceteDoRm), a conta pelo Reduzido e o centro pelo Código RM do cadastro do exercício do mês (como a
 * importação: a conta fora do cadastro fica fora; o centro fora dele fica sem centro), e a classificação pelas mesmas regras do
 * Fechamento Mensal (classificarMovimentos). Regrava o mês inteiro numa transação; com erro, o mês fica como estava e o erro fica gravado.
 *
 * Os itens (21/12/2026, pedido do Adão: ver e contestar os itens dos movimentos, como nos Resultados): as requisições e as notas fiscais
 * do mês, do dia 1 ao `ateDia`, pelas sentenças e regras da importação (FONTES_RM.REQUISICOES e NOTAS_FISCAIS, lerDocumentosDoRm), uma
 * consulta cada. Servem ao botão Itens do Cubo Contábil e à Reclassificação por Item. Se a busca deles falhar, os gastos se gravam e os
 * itens ficam os da busca anterior.
 */

/** Até 15 minutos por consulta (um dia do cubo leva uns 20 segundos), como a busca da importação. */
const TIMEOUT_CONSULTA_MS = 15 * 60_000;
const doisDigitos = (n: number) => String(n).padStart(2, "0");
export const anoMesDe = (ano: number, mes: number) => `${ano}-${doisDigitos(mes)}`;

/** O RM está configurado neste servidor (o endereço das consultas, o usuário e a senha, no .env). */
export const rmConfigurado = () => Boolean(env.TOTVS_CONSULTA_SQL_URL && env.TOTVS_USER && env.TOTVS_PASSWORD);

export type ResultadoDaBusca = { anoMes: string; ateDia: number; lidas: number; movimentos: number; itens: number | null; fora: Array<{ motivo: string; linhas: number }>; duracaoMs: number };

type ItemDoMes = Prisma.AcompanhamentoGastoItemCreateManyInput;

/** Um item do RM como registro do mês: os campos da requisição ou da nota fiscal numa linha só. */
function paraItem(anoMes: string, tipo: "REQUISICOES" | "NOTAS_FISCAIS", i: ItemRequisicao | ItemNotaFiscal): ItemDoMes {
  const comum = {
    id: randomUUID(),
    anoMes,
    identificador: i.identificador,
    tipoMovimento: i.tipoMovimento,
    nomeTipoMovimento: i.nomeTipoMovimento,
    filial: i.filial,
    codigoCentroCusto: i.codigoCentroCusto,
    nomeCentroCusto: i.nomeCentroCusto,
    projeto: i.projeto,
    tarefa: i.tarefa,
    nomeTarefa: i.nomeTarefa,
    naturezaOrcamentaria: i.naturezaOrcamentaria,
    contaContabil: i.contaContabil,
    codigoProduto: i.codigoProduto,
    descricaoItem: i.descricaoItem,
    quantidade: i.quantidade,
    valorTotal: i.valorTotal,
    linhaArquivo: i.linhaArquivo,
  };
  if (tipo === "REQUISICOES") {
    const r = i as ItemRequisicao;
    return { ...comum, origem: "REQUISICAO", dataBaixa: r.dataBaixa, descricaoConta: r.descricaoConta, contaEstoque: r.contaEstoque, valorUnitario: r.valorUnitario };
  }
  const n = i as ItemNotaFiscal;
  return { ...comum, origem: "NOTA_FISCAL", dataEmissao: n.dataEmissao, dataSaida: n.dataSaida, numero: n.numero, codigoFornecedor: n.codigoFornecedor, fornecedor: n.fornecedor, subtotal: n.subtotal, desconto: n.desconto, cfop: n.cfop };
}

/** As requisições e as notas fiscais do mês no RM, do dia 1 ao `ateDia` (uma consulta cada), como os registros do mês. */
async function buscarItensDoMes(ano: number, mes: number, ateDia: number): Promise<ItemDoMes[]> {
  const anoMes = anoMesDe(ano, mes);
  const inicio = `01/${doisDigitos(mes)}/${ano}`;
  const fim = `${doisDigitos(ateDia)}/${doisDigitos(mes)}/${ano}`;
  const itens: ItemDoMes[] = [];
  for (const tipo of ["REQUISICOES", "NOTAS_FISCAIS"] as const) {
    const fonte = FONTES_RM[tipo];
    const xml = await realizarConsultaSql(fonte.sentenca, {
      codSistema: fonte.codSistema,
      codColigada: fonte.codColigada,
      parametros: fonte.parametros(inicio, fim, env.TOTVS_CODCOLIGADA),
      timeoutMs: TIMEOUT_CONSULTA_MS,
    });
    // Os tipos de movimento fora da importação ficam fora também.
    const linhas = linhasDoResultado(xml).filter((r) => !fonte.foraDaImportacao?.(r, inicio));
    const leitura = tipo === "REQUISICOES" ? lerDocumentosDoRm("REQUISICOES", linhas) : lerDocumentosDoRm("NOTAS_FISCAIS", linhas);
    if (!leitura.ok) throw new Error(leitura.motivo);
    for (const i of leitura.itens) itens.push(paraItem(anoMes, tipo, i));
  }
  return itens;
}

/** Os itens do mês para a Reclassificação por Item (DocumentosDoMes): os da lista dada, pelos IDs pedidos. */
function documentosDe(competenciaId: string | null, itens: Array<Pick<ItemDoMes, "identificador" | "filial" | "codigoCentroCusto" | "contaContabil" | "codigoProduto" | "valorTotal" | "origem" | "dataBaixa" | "dataEmissao" | "dataSaida">>): DocumentosDoMes {
  const porId = new Map<string, typeof itens>();
  for (const i of itens) if (i.identificador) porId.set(i.identificador, [...(porId.get(i.identificador) ?? []), i]);
  const data = (d: Date | string | null | undefined) => (d ? new Date(d) : null);
  return {
    competenciaId,
    listar: async (ids) =>
      ids.flatMap((id) =>
        (porId.get(id) ?? []).map((i) => ({
          identificador: i.identificador ?? null,
          filial: i.filial ?? null,
          codigoCentroCusto: i.codigoCentroCusto ?? null,
          contaContabil: i.contaContabil,
          codigoProduto: i.codigoProduto ?? null,
          valorTotal: new Prisma.Decimal(i.valorTotal.toString()),
          datas: i.origem === "REQUISICAO" ? [data(i.dataBaixa)] : [data(i.dataEmissao), data(i.dataSaida)],
        })),
      ),
  };
}

/** A competência importada do mês (as listas dela ficam fora da Reclassificação por Item do acompanhamento), ou nula. */
async function competenciaDoMes(ano: number, mes: number) {
  return (await getPrismaClient().competencia.findUnique({ where: { ano_mes: { ano, mes } }, select: { id: true } }))?.id ?? null;
}

/**
 * A classificação do mês com as contestações (21/12/2026): as mesmas regras do Fechamento Mensal, com as contestações do mês conferidas
 * contra os movimentos (`revisar`: a revisão das que mudaram ou saíram do RM). A acatada do movimento inteiro o move (o centro e a conta
 * novos dela); a de itens o divide: uma cópia do movimento por contestação, com o valor dos itens, no centro e na conta novos, e uma
 * do resto, classificadas como ele, viram as partes dele.
 */
async function classificarNoAcompanhamento(ano: number, mes: number, movimentos: Array<MovimentoParaClassificar & MovimentoParaConferir>, revisar: boolean, documentos: DocumentosDoMes) {
  const { classificacao, itensAcatados } = await contestacoesDoMes(anoMesDe(ano, mes), movimentos, revisar);
  const copias: MovimentoParaClassificar[] = [];
  const divisoes = new Map<string, Array<{ id: string; contestacaoId: string | null; valor: Prisma.Decimal }>>();
  for (const m of movimentos) {
    const xs = itensAcatados.get(m.id);
    if (!xs?.length) continue;
    const resto = new Prisma.Decimal(m.valorMovimento.toString()).minus(xs.reduce((s, x) => s.add(x.valor), new Prisma.Decimal(0)));
    const ds: Array<{ id: string; contestacaoId: string | null; valor: Prisma.Decimal }> = xs.map((x) => ({ id: `${m.id}|${x.contestacaoId}`, contestacaoId: x.contestacaoId, valor: x.valor }));
    xs.forEach((x, k) => classificacao.contestacaoDo.set(ds[k].id, { id: x.contestacaoId, centroNovoId: x.centroNovoId, contaNovaId: x.contaNovaId }));
    if (!resto.isZero()) ds.push({ id: `${m.id}|resto`, contestacaoId: null, valor: resto });
    for (const d of ds) {
      classificacao.comContestacao.add(d.id);
      copias.push({ ...m, id: d.id, valorMovimento: d.valor });
    }
    divisoes.set(m.id, ds);
  }
  const r = await classificarMovimentos({ ano, mes }, [...movimentos, ...copias], classificacao, documentos);
  const atualizacoes = r.atualizacoes.slice(0, movimentos.length);
  const daCopia = new Map(r.atualizacoes.slice(movimentos.length).map((u) => [u.id, u.data]));
  const idsDasCopias = new Set(copias.map((c) => c.id));
  const partes: ParteDaClassificacao[] = r.partes.filter((p) => !idsDasCopias.has(p.lancamentoContabilId));
  movimentos.forEach((m, i) => {
    const ds = divisoes.get(m.id);
    if (!ds) return;
    const u = atualizacoes[i];
    const pedacos = ds.map((d) => ({ d, c: daCopia.get(d.id)! }));
    // Só no movimento sem outras partes (a redistribuição, a Reclassificação por Item) e com cada pedaço numa linha da DRE.
    if (u.data.redistribuicaoId || u.data.reclassificacaoItemId || pedacos.some(({ c }) => !c || !c.linhaDREId || c.redistribuicaoId || c.reclassificacaoItemId)) return;
    const total = new Prisma.Decimal(m.valorMovimento.toString());
    for (const { d, c } of pedacos) {
      partes.push({
        lancamentoContabilId: m.id,
        reclassificacaoItemId: d.contestacaoId ? marcaDosItensDa(d.contestacaoId) : ITENS_CONTESTADOS,
        filial: m.filial,
        linhaDREId: c.linhaDREId!,
        centroCustoId: c.centroCustoId,
        percentual: total.isZero() ? "0" : d.valor.div(total).toDecimalPlaces(10).toString(),
        valorMovimento: d.valor.toFixed(2),
        balde: c.balde,
        alocacao: c.alocacao,
        etiqueta: c.etiqueta,
      });
    }
    u.data = { ...u.data, reclassificacaoItemId: ITENS_CONTESTADOS };
  });
  return { atualizacoes, partes };
}

export async function buscarGastosDoMes(ano: number, mes: number, ateDia: number): Promise<ResultadoDaBusca> {
  const prisma = getPrismaClient();
  const anoMes = anoMesDe(ano, mes);
  const inicio = Date.now();
  try {
    const fonte = FONTES_RM.BALANCETE;
    const primeiro = `01/${doisDigitos(mes)}/${ano}`;
    const linhasRm: LinhaRm[] = [];
    const fora = new Map<string, number>();
    let lidas = 0;
    for (let dia = 1; dia <= ateDia; dia++) {
      const data = `${doisDigitos(dia)}/${doisDigitos(mes)}/${ano}`;
      const xml = await realizarConsultaSql(fonte.sentenca, {
        codSistema: fonte.codSistema,
        codColigada: fonte.codColigada,
        parametros: fonte.parametros(data, data, env.TOTVS_CODCOLIGADA),
        timeoutMs: TIMEOUT_CONSULTA_MS,
      });
      for (const r of linhasDoResultado(xml)) {
        lidas++;
        const motivo = fonte.foraDaImportacao?.(r, primeiro);
        if (motivo) fora.set(motivo, (fora.get(motivo) ?? 0) + 1);
        else linhasRm.push(r);
      }
    }
    const leitura = lerBalanceteDoRm(linhasRm);
    if (!leitura.ok) throw new Error(leitura.motivo);
    for (const r of leitura.rejeicoes) fora.set(r.mensagem, (fora.get(r.mensagem) ?? 0) + 1);

    // Os itens do mês (21/12/2026): sem eles (a busca falhou), os da busca anterior ficam.
    let itens: ItemDoMes[] | null = null;
    try {
      itens = await buscarItensDoMes(ano, mes, ateDia);
    } catch (error) {
      const erro = error instanceof Error ? error.message : String(error);
      logger("error", "Acompanhamento dos Gastos: a busca das requisições e das notas fiscais no RM falhou", { anoMes, erro });
      fora.set(`Itens das requisições e das notas fiscais: a busca falhou (${erro.slice(0, 200)}); ficaram os da busca anterior`, 0);
    }

    // Uma gravação por vez no mês (a busca e a reclassificação de uma contestação acatada).
    const gravados = await emSerie(`acompanhamento-gastos|${anoMes}`, () => comExercicio(ano, async () => {
      const [contas, centros] = await Promise.all([
        prisma.contaResultado.findMany({ select: { id: true, reduzido: true } }),
        prisma.centroCusto.findMany({ where: { codigoRM: { not: null } }, select: { id: true, codigoRM: true } }),
      ]);
      const contaPorReduzido = new Map(contas.map((c) => [c.reduzido, c.id]));
      const centroPorCodigo = new Map(centros.map((c) => [c.codigoRM!, c.id]));
      const movimentos = leitura.lancamentos.flatMap((l) => {
        const contaResultadoId = contaPorReduzido.get(l.reduzido);
        if (!contaResultadoId) {
          const motivo = `Contas fora do cadastro de contas de resultado (${l.reduzido})`;
          fora.set(motivo, (fora.get(motivo) ?? 0) + 1);
          return [];
        }
        return [
          {
            id: randomUUID(),
            filial: l.filial,
            centroCustoId: l.codigoCentroCusto ? (centroPorCodigo.get(l.codigoCentroCusto) ?? null) : null,
            contaResultadoId,
            valorMovimento: l.valorMovimento.toString(),
            codigoCentroCusto: l.codigoCentroCusto,
            nomeCentroCusto: l.nomeCentroCusto,
            cliForn: l.cliForn,
            emissao: l.emissao,
            historico: l.historico,
            idMovimento: l.idMovimento,
            contaResultado: { reduzido: l.reduzido },
          },
        ];
      });
      // Os itens da Reclassificação por Item: os desta busca ou, sem eles, os gravados.
      const itensDoMes = itens ?? (await prisma.acompanhamentoGastoItem.findMany({ where: { anoMes } }));
      // As contestações do mês conferidas contra os movimentos novos (a revisão das que mudaram ou saíram do RM) e as mesmas regras do
      // Fechamento Mensal, no exercício do mês, com as acatadas (21/12/2026).
      const r = await classificarNoAcompanhamento(ano, mes, movimentos, true, documentosDe(await competenciaDoMes(ano, mes), itensDoMes));
      const competenciaId = chaveDoMesDoAcompanhamento(ano, mes);
      const linhas: Prisma.AcompanhamentoGastoMovimentoCreateManyInput[] = movimentos.map(({ contaResultado: _conta, ...m }, i) => ({
        ...m,
        competenciaId,
        valorMovimento: new Prisma.Decimal(m.valorMovimento),
        ...r.atualizacoes[i].data,
      }));
      const partes = r.partes.map((p) => ({ ...p, competenciaId }));
      await prisma.$transaction(
        async (tx) => {
          await tx.acompanhamentoGastoParte.deleteMany({ where: { competenciaId } });
          await tx.acompanhamentoGastoMovimento.deleteMany({ where: { competenciaId } });
          for (let k = 0; k < linhas.length; k += 2000) await tx.acompanhamentoGastoMovimento.createMany({ data: linhas.slice(k, k + 2000) });
          for (let k = 0; k < partes.length; k += 2000) await tx.acompanhamentoGastoParte.createMany({ data: partes.slice(k, k + 2000) });
          if (itens) {
            await tx.acompanhamentoGastoItem.deleteMany({ where: { anoMes } });
            for (let k = 0; k < itens.length; k += 2000) await tx.acompanhamentoGastoItem.createMany({ data: itens.slice(k, k + 2000) });
          }
        },
        { timeout: 180_000 },
      );
      return linhas.length;
    }));

    const resultado: ResultadoDaBusca = {
      anoMes,
      ateDia,
      lidas,
      movimentos: gravados,
      itens: itens?.length ?? null,
      fora: [...fora].map(([motivo, linhas]) => ({ motivo, linhas })),
      duracaoMs: Date.now() - inicio,
    };
    const agora = new Date();
    const comItens = itens ? { itens: itens.length } : {};
    await prisma.acompanhamentoGastoBusca.upsert({
      where: { anoMes },
      create: { anoMes, buscadoEm: agora, ateDia, movimentos: gravados, ...comItens, lidas, fora: resultado.fora, duracaoMs: resultado.duracaoMs },
      update: { buscadoEm: agora, ateDia, movimentos: gravados, ...comItens, lidas, fora: resultado.fora, duracaoMs: resultado.duracaoMs, erro: null, erroEm: null },
    });
    return resultado;
  } catch (error) {
    const erro = error instanceof Error ? error.message : String(error);
    logger("error", "Acompanhamento dos Gastos: a busca no RM falhou", { anoMes, erro });
    await prisma.acompanhamentoGastoBusca.upsert({ where: { anoMes }, create: { anoMes, erro, erroEm: new Date() }, update: { erro, erroEm: new Date() } });
    throw error;
  }
}

/**
 * A classificação do mês de novo, sem buscar no RM (21/12/2026): depois de uma contestação do acompanhamento acatada, confirmada,
 * cancelada ou editada, o centro e a conta novos da acatada valem já (decisão do Adão: "mudar já no Acompanhamento"). Uns segundos.
 */
export async function reclassificarMesDoAcompanhamento(ano: number, mes: number) {
  const prisma = getPrismaClient();
  const anoMes = anoMesDe(ano, mes);
  const competenciaId = chaveDoMesDoAcompanhamento(ano, mes);
  return emSerie(`acompanhamento-gastos|${anoMes}`, () =>
    comExercicio(ano, async () => {
      const ms = await prisma.acompanhamentoGastoMovimento.findMany({
        where: { competenciaId },
        select: { id: true, filial: true, codigoCentroCusto: true, contaResultadoId: true, cliForn: true, valorMovimento: true, idMovimento: true, emissao: true, historico: true },
      });
      if (!ms.length) return 0;
      const contas = await prisma.contaResultado.findMany({ where: { id: { in: [...new Set(ms.map((m) => m.contaResultadoId))] } }, select: { id: true, reduzido: true } });
      const reduzido = new Map(contas.map((c) => [c.id, c.reduzido]));
      const movimentos = ms.map((m) => ({ ...m, contaResultado: { reduzido: reduzido.get(m.contaResultadoId) ?? "" } }));
      const itensDoMes = await prisma.acompanhamentoGastoItem.findMany({ where: { anoMes } });
      const r = await classificarNoAcompanhamento(ano, mes, movimentos, false, documentosDe(await competenciaDoMes(ano, mes), itensDoMes));
      // Os movimentos com a mesma classificação num comando só, como na classificação da competência.
      const porDados = new Map<string, { data: (typeof r.atualizacoes)[number]["data"]; ids: string[] }>();
      for (const u of r.atualizacoes) {
        const chave = JSON.stringify(u.data);
        const g = porDados.get(chave) ?? { data: u.data, ids: [] };
        g.ids.push(u.id);
        porDados.set(chave, g);
      }
      const partes = r.partes.map((p) => ({ ...p, competenciaId }));
      await prisma.$transaction(
        async (tx) => {
          await tx.acompanhamentoGastoParte.deleteMany({ where: { competenciaId } });
          for (const { data, ids } of porDados.values()) {
            for (let k = 0; k < ids.length; k += 5000) await tx.acompanhamentoGastoMovimento.updateMany({ where: { id: { in: ids.slice(k, k + 5000) } }, data });
          }
          for (let k = 0; k < partes.length; k += 2000) await tx.acompanhamentoGastoParte.createMany({ data: partes.slice(k, k + 2000) });
        },
        { timeout: 120_000 },
      );
      return ms.length;
    }),
  );
}

/** A reclassificação depois de uma mudança numa contestação do acompanhamento, sem esperar nem falhar a ação (o erro vai ao log). */
export function reclassificarDepoisDaContestacao(mesDoAcompanhamento: string | null, competenciaId: string | null) {
  if (!mesDoAcompanhamento || competenciaId) return;
  const { ano, mes } = anoEMes(mesDoAcompanhamento);
  void reclassificarMesDoAcompanhamento(ano, mes).catch((error) =>
    logger("error", "Acompanhamento dos Gastos: a reclassificação depois da contestação falhou", { mesDoAcompanhamento, erro: error instanceof Error ? error.message : String(error) }),
  );
}
