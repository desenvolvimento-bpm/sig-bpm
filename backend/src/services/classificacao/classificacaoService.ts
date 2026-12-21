import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { ValidacaoLancamento } from "../../generated/prisma/enums.js";
import { lancamentosManuaisService } from "../lancamentosManuais/lancamentosManuaisService.js";
import {
  centrosReclassificados,
  chaveDaReclassificacaoPorContestacao,
  chaveDoFornecedor,
  classificarLancamento,
  corrigirCentroEConta,
  filialDoDepartamento,
  fracaoDosItens,
  partesDoValor,
  reclassificacaoPorItemDoMovimento,
  redistribuicaoDoMovimento,
  type CentroParaClassificar,
  type ItemDoMovimento,
  type RegraDeRedistribuicao,
  type RegraPorItem,
  type ContaParaClassificar,
} from "./regrasClassificacao.js";
import { abasQueSomam } from "../dre/apuracaoUnidades.js";
import { semOGrupoDaLinha } from "../dre/descricaoDeOrigem.js";
import { documentoDoMovimento } from "../dre/itensDoMovimento.js";
import { comExercicio } from "../../lib/exercicio.js";
import { departamentosConferidos } from "./departamentosConferidos.js";
import { emSerie } from "../../lib/emSerie.js";
import { sincronizarSemFalhar } from "../divergencias/divergenciasDeCadastro.js";

/** Erro de regra — vira 404/409 no controller, não 500. */
export class RegraClassificacaoError extends Error {
  constructor(
    readonly status: 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export const VALIDACOES_PENDENTES: ValidacaoLancamento[] = [
  "ERRO_PARAMETRIZACAO",
  "ERRO_DEPARTAMENTO",
  "ERRO_ATRIBUICAO",
  // A unidade (14/12/2026): a conta de Tipo de Verificação Por Unidade num centro de outra unidade.
  "ERRO_UNIDADE",
  "SEM_DESTINO",
  "CENTRO_NAO_CADASTRADO",
  "SEM_ABA",
];

function rotulo(ano: number, mes: number) {
  return `${String(mes).padStart(2, "0")}/${ano}`;
}

async function competenciaPorAnoMes(ano: number, mes: number) {
  const competencia = await getPrismaClient().competencia.findUnique({
    where: { ano_mes: { ano, mes } },
    select: { id: true, ano: true, mes: true, status: true },
  });
  if (!competencia) {
    throw new RegraClassificacaoError(404, `A competência ${rotulo(ano, mes)} não existe.`);
  }
  return competencia;
}

/** Um movimento do balancete, para os itens dele (12/12/2026): o ID do RM, a emissão, a filial, o centro e a conta do balancete. */
type MovimentoComItens = {
  id: string;
  idMovimento: string | null;
  emissao: Date | null;
  filial: number;
  codigoCentroCusto: string | null;
  contaResultado: { reduzido: string };
};

/**
 * Os itens de cada movimento (12/12/2026, a Reclassificação por Item), pelo id do lançamento: os das Requisições (Lista) e das Notas
 * Fiscais (Lista) importadas, de qualquer competência, com o ID dele e a data perto da emissão (documentoDoMovimento, como o modal
 * Itens do Movimento), no centro de custo e na conta do balancete do RM e na filial dele (a "Só do Centro de Custo e da Conta do
 * Movimento" do modal). `competenciaDoMovimento`: a do balancete (a data do movimento sem emissão). Com `documentosDoMes` (21/12/2026, o
 * Acompanhamento dos Gastos), os itens do mês vêm dele, e as listas importadas do mesmo mês ficam fora.
 */
async function itensDosMovimentos(movimentos: MovimentoComItens[], competenciaDoMovimento: { ano: number; mes: number }, documentosDoMes?: DocumentosDoMes) {
  const prisma = getPrismaClient();
  const ids = [...new Set(movimentos.flatMap((m) => (m.idMovimento ? [m.idMovimento] : [])))];
  const competencia = { select: { ano: true, mes: true } } as const;
  const doc = { identificador: true, filial: true, codigoCentroCusto: true, contaContabil: true, codigoProduto: true, valorTotal: true, competencia } as const;
  type Documento = { identificador: string | null; filial: number | null; codigoCentroCusto: string | null; contaContabil: string; codigoProduto: string | null; valorTotal: Prisma.Decimal; competencia: { ano: number; mes: number }; datas: Array<Date | null> };
  const porId = new Map<string, Documento[]>();
  const guardar = (d: Documento) => {
    if (d.identificador) porId.set(d.identificador, [...(porId.get(d.identificador) ?? []), d]);
  };
  const foraDoMes = documentosDoMes?.competenciaId ? { competenciaId: { not: documentosDoMes.competenciaId } } : {};
  for (let k = 0; k < ids.length; k += 10_000) {
    const lote = ids.slice(k, k + 10_000);
    const [rs, ns, doMes] = await Promise.all([
      prisma.requisicaoItem.findMany({ where: { identificador: { in: lote }, ...foraDoMes }, select: { ...doc, dataBaixa: true } }),
      prisma.notaFiscalItem.findMany({ where: { identificador: { in: lote }, ...foraDoMes }, select: { ...doc, dataEmissao: true, dataSaida: true } }),
      documentosDoMes ? documentosDoMes.listar(lote) : Promise.resolve([]),
    ]);
    for (const { dataBaixa, ...r } of rs) guardar({ ...r, datas: [dataBaixa] });
    for (const { dataEmissao, dataSaida, ...n } of ns) guardar({ ...n, datas: [dataEmissao, dataSaida] });
    for (const d of doMes) guardar({ ...d, competencia: competenciaDoMovimento });
  }
  const r = new Map<string, ItemDoMovimento[]>();
  for (const m of movimentos) {
    if (!m.idMovimento) continue;
    const doMovimento = (porId.get(m.idMovimento) ?? []).filter(
      (d) =>
        d.codigoCentroCusto === m.codigoCentroCusto &&
        d.contaContabil === m.contaResultado.reduzido &&
        (d.filial === null || d.filial === m.filial) &&
        documentoDoMovimento({ idMovimento: m.idMovimento, emissao: m.emissao, ...competenciaDoMovimento }, d.datas, d.competencia),
    );
    r.set(m.id, doMovimento.map((d) => ({ codigoProduto: d.codigoProduto, valor: Number(d.valorTotal) })));
  }
  return r;
}

export type FiltroClassificacao = {
  ano: number;
  mes: number;
  /** PENDENCIAS, TODOS ou uma validação específica. */
  situacao: "PENDENCIAS" | "TODOS" | ValidacaoLancamento;
  busca?: string;
  pagina: number;
  porPagina: number;
};

/** Um movimento a classificar: o lançamento do balancete de uma competência ou o movimento do Acompanhamento dos Gastos (21/12/2026). */
export type MovimentoParaClassificar = {
  id: string;
  codigoCentroCusto: string | null;
  contaResultadoId: string;
  filial: number;
  cliForn: string | null;
  valorMovimento: Prisma.Decimal | number | string;
  idMovimento: string | null;
  emissao: Date | null;
  contaResultado: { reduzido: string };
};

/**
 * Os itens do mês de fora das listas importadas (21/12/2026: os do RM do mês do Acompanhamento dos Gastos), para a Reclassificação por
 * Item: `listar` dá os documentos com os IDs pedidos; as listas importadas da competência `competenciaId` (a do mesmo mês) ficam fora.
 */
export type DocumentosDoMes = {
  competenciaId: string | null;
  listar: (ids: string[]) => Promise<
    Array<{ identificador: string | null; filial: number | null; codigoCentroCusto: string | null; contaContabil: string; codigoProduto: string | null; valorTotal: Prisma.Decimal; datas: Array<Date | null> }>
  >;
};

/** As contestações que valem na classificação: as validadas no balancete, pelo movimento, e os movimentos com outra contestação não recusada. */
export type ContestacoesDaClassificacao = {
  contestacaoDo: Map<string, { id: string; centroNovoId: string | null; contaNovaId: string | null }>;
  comContestacao: Set<string>;
};

/** Uma parte de um movimento (a redistribuição ou a Reclassificação por Item), sem a competência: quem grava a põe. */
export type ParteDaClassificacao = Omit<Prisma.LancamentoRedistribuidoCreateManyInput, "competenciaId">;

/**
 * O núcleo da classificação (21/12/2026, separado de classificarNoExercicio para o Acompanhamento dos Gastos usar as mesmas regras): os
 * cadastros vigentes no mês (as reclassificações por conta, por centro e por fornecedor, as Reclassificações por Contestação, as
 * redistribuições e as Reclassificações por Item) aplicados aos movimentos, com as contestações dadas. Não grava nada: devolve a
 * classificação de cada movimento (na ordem deles), as partes e as contagens. Chamado dentro do exercício do mês (comExercicio).
 */
export async function classificarMovimentos(
  competencia: { ano: number; mes: number },
  lancamentos: MovimentoParaClassificar[],
  contestacoes: ContestacoesDaClassificacao = { contestacaoDo: new Map(), comContestacao: new Set() },
  documentosDoMes?: DocumentosDoMes,
) {
  const prisma = getPrismaClient();
  // Os grupos que se conferem (21/12/2026, base teste 3600): os dos Departamentos com Conferência Sim.
  const conferidos = await departamentosConferidos(prisma);
  const [centros, contas, reclassificacoes, porFornecedor] = await Promise.all([
    // Todos os centros (27/10/2026): os do balancete pelo código; o de uma contestação, pelo id (com ou sem código).
    prisma.centroCusto.findMany({
      select: {
        id: true,
        codigoRM: true,
        departamento: true,
        atribuicao: true,
        balde: true,
      },
    }),
    prisma.contaResultado.findMany({
      select: {
        id: true,
        tipoConta: true,
        departamento: true,
        atribuicao: true,
        balde: true,
        linhaDREId: true,
        semResultado: true,
        // O Tipo de Verificação (09/12/2026): o que a verificação confere entre o centro e a conta.
        tipoVerificacao: true,
        linhaDRE: { select: { descricao: true } },
      },
    }),
    // O Centro de Custo Reclassificado (08/12/2026), além da conta.
    prisma.reclassificacaoConta.findMany({
      where: { ativo: true },
      select: { codigoCentroCusto: true, codigoCentroCustoDestino: true, contaOrigemId: true, contaDestinoId: true },
    }),
    // As reclassificações por fornecedor (13/11/2026): o centro imperativo de cada fornecedor.
    prisma.reclassificacaoFornecedor.findMany({ where: { ativo: true }, select: { fornecedor: true, centroCustoId: true } }),
  ]);

  const centroPorCodigo = new Map<string, CentroParaClassificar>(
    centros.filter((c) => c.codigoRM).map((c) => [c.codigoRM!, c]),
  );
  const centroPorId = new Map(centros.map((c) => [c.id, c]));
  const { contestacaoDo, comContestacao } = contestacoes;
  let contestados = 0;
  const contaPorId = new Map<string, ContaParaClassificar>(
    contas.map(({ linhaDRE, ...c }) => [
      c.id,
      { ...c, linhaDREDescricao: linhaDRE?.descricao ?? null },
    ]),
  );
  // As linhas da DRE com as abas de cada uma (21/10/2026): a verificação "Sem Aba de Resultado".
  const linhasDRE = await prisma.linhaDRE.findMany({
    where: { ativo: true },
    select: { id: true, codigo: true, tipo: true, grupo: true, grupoSigla: true, atribuicao: true, atribuicaoSigla: true, descricao: true, unidades: { select: { unidadeNegocio: { select: { codigo: true } } } } },
  });
  const linhaPorId = new Map(linhasDRE.map((l) => [l.id, { ...l, unidades: l.unidades.map((u) => u.unidadeNegocio.codigo) }]));
  // O par da Montagem nos Complementares pelo código sem o grupo (25/11/2026: a atribuição e a descrição de origem, que não
  // mudam com os nomes).
  const complementares = new Set(linhasDRE.filter((l) => l.tipo === "ITEM" && l.grupoSigla === "CSC").map((l) => semOGrupoDaLinha(l)));

  const regras = {
    contaDestino: new Map(reclassificacoes.map((r) => [`${r.codigoCentroCusto}|${r.contaOrigemId}`, r.contaDestinoId])),
    centroDestino: centrosReclassificados(reclassificacoes, new Map(centros.filter((c) => c.codigoRM).map((c) => [c.codigoRM!, c]))),
    centroDoFornecedor: new Map(porFornecedor.flatMap((r) => (centroPorId.has(r.centroCustoId) ? [[chaveDoFornecedor(r.fornecedor), centroPorId.get(r.centroCustoId)!] as const] : []))),
  };

  // As redistribuições de gastos vigentes no mês (13/11/2026): a vigência por mês (dia 1º do início ao dia 1º do fim).
  const doMes = new Date(Date.UTC(competencia.ano, competencia.mes - 1, 1));
  // As Reclassificações por Contestação vigentes no mês (14/12/2026), pelo fornecedor, pelo centro do balancete (o código RM do centro
  // antigo) e pela conta do balancete (a antiga); com duas na mesma chave (o cadastro não deixa), a mais recente.
  const porContestacao = new Map(
    (
      await prisma.reclassificacaoContestacao.findMany({
        where: { vigenciaInicio: { lte: doMes }, OR: [{ vigenciaFim: null }, { vigenciaFim: { gte: doMes } }] },
        orderBy: { criadoEm: "asc" },
        select: { id: true, fornecedor: true, contaAntigaId: true, centroNovoId: true, contaNovaId: true, centroAntigo: { select: { codigoRM: true } } },
      })
    ).flatMap((r) => (r.centroAntigo.codigoRM && centroPorId.has(r.centroNovoId) ? [[chaveDaReclassificacaoPorContestacao(r.fornecedor, r.centroAntigo.codigoRM, r.contaAntigaId), r] as const] : [])),
  );
  const redistribuicoes: Array<RegraDeRedistribuicao<(typeof centros)[number]>> = (
    await prisma.redistribuicaoGasto.findMany({
      where: { ativo: true, vigenciaInicio: { lte: doMes }, OR: [{ vigenciaFim: null }, { vigenciaFim: { gte: doMes } }] },
      orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
      select: {
        id: true,
        contas: { select: { linhaDREId: true } },
        fornecedores: true,
        departamentos: { select: { departamento: { select: { gruposDRE: true, unidadeNegocio: { select: { codigo: true } } } } } },
        destinos: { orderBy: { ordem: "asc" }, select: { centroCustoId: true, percentual: true, linhaDREId: true } },
      },
    })
  ).map((r) => ({
    id: r.id,
    linhasDRE: new Set(r.contas.map((c) => c.linhaDREId)),
    // Os departamentos (11/12/2026: um ou mais; nenhum = todos).
    departamentos: r.departamentos.map(({ departamento: d }) => ({ grupos: new Set(d.gruposDRE), filial: filialDoDepartamento(d.unidadeNegocio.codigo) })),
    fornecedores: new Set(r.fornecedores.map(chaveDoFornecedor)),
    destinos: r.destinos.flatMap((d) => (centroPorId.has(d.centroCustoId) ? [{ centro: centroPorId.get(d.centroCustoId)!, percentual: Number(d.percentual), linhaDREId: d.linhaDREId }] : [])),
  }));
  // A conta de uma parte (23/11/2026, pedido do Adão): a Conta da DRE do destino (uma do departamento do centro), com o departamento,
  // a atribuição e a descrição dela na etiqueta; sem ela (um destino anterior sem conta equivalente), a conta do movimento.
  const contaDaParte = (contaDoMovimento: ContaParaClassificar, linhaDREId: string | null): ContaParaClassificar => {
    const linha = linhaDREId ? linhaPorId.get(linhaDREId) : undefined;
    return linha ? { ...contaDoMovimento, departamento: linha.grupo, atribuicao: linha.atribuicao, linhaDREId: linha.id, linhaDREDescricao: linha.descricao } : contaDoMovimento;
  };
  const partes: ParteDaClassificacao[] = [];

  // As Reclassificações por Item vigentes no mês (12/12/2026), na ordem do cadastro.
  const regrasPorItem: RegraPorItem[] = (
    await prisma.reclassificacaoItem.findMany({
      where: { ativo: true, vigenciaInicio: { lte: doMes }, OR: [{ vigenciaFim: null }, { vigenciaFim: { gte: doMes } }] },
      orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
      select: { id: true, produtos: true, linhaDREDestinoId: true, contas: { select: { linhaDREId: true } } },
    })
  ).map((r) => ({ id: r.id, linhasOrigem: new Set(r.contas.map((c) => c.linhaDREId)), linhaDestinoId: r.linhaDREDestinoId, produtos: new Set(r.produtos.map((p) => p.trim())) }));
  // Os movimentos numa conta de origem de uma delas (classificados sem pendência), que a divisão pelos itens examina depois.
  const candidatosPorItem: Array<{ l: (typeof lancamentos)[number]; regra: RegraPorItem; conta: ContaParaClassificar; codigoCentroCusto: string | null; centro: CentroParaClassificar | null; i: number }> = [];

  const agora = new Date();
  const contagem = new Map<ValidacaoLancamento, number>();
  let reclassificados = 0;
  let doFornecedor = 0;
  let porReclassificacaoDeContestacao = 0;
  let redistribuidos = 0;
  // A combinação da linha e do balde que nenhuma aba soma (21/10/2026): a verificação "Sem Aba de Resultado".
  const semAba = (linhaDREId: string | null, filial: number, balde: (typeof centros)[number]["balde"], alocacao: string) => {
    const linha = linhaDREId ? linhaPorId.get(linhaDREId) : undefined;
    if (!linha || linha.tipo !== "ITEM") return false;
    const par = linha.grupoSigla === "CSM" && complementares.has(semOGrupoDaLinha(linha));
    return !abasQueSomam(linha, { filial, balde, rateio: alocacao === "RATEIO", parNaComplementar: par }).length;
  };

  const atualizacoes = lancamentos.map((l, i) => {
    // A redistribuição de gastos (13/11/2026) vale por cima de tudo, inclusive da contestação (pedido do Adão): a conta da
    // DRE que casa com a regra é a das reclassificações (sem a contestação); o movimento se divide entre os centros dos destinos,
    // cada parte na conta do destino (23/11/2026), e as partes não passam pela verificação de departamento e atribuição, só pela
    // de aba.
    const semContestacao = corrigirCentroEConta(l, regras, null);
    const contaSem = contaPorId.get(semContestacao.contaId)!;
    const rd = redistribuicoes.length
      ? redistribuicaoDoMovimento({ linhaDREId: contaSem.linhaDREId, grupoSigla: contaSem.linhaDREId ? (linhaPorId.get(contaSem.linhaDREId)?.grupoSigla ?? null) : null, filial: l.filial, cliForn: l.cliForn }, redistribuicoes)
      : null;
    if (rd && rd.destinos.length) {
      redistribuidos++;
      if (semContestacao.porConta) reclassificados++;
      if (semContestacao.porFornecedor) doFornecedor++;
      const centroDoMovimento = semContestacao.centro ?? (l.codigoCentroCusto ? (centroPorCodigo.get(l.codigoCentroCusto) ?? null) : null);
      const c = { ...classificarLancamento(semContestacao.codigoCentroCusto, centroDoMovimento, contaSem, l.filial, conferidos), validacao: "OK" as ValidacaoLancamento, contestacaoId: null, redistribuicaoId: rd.id, reclassificacaoItemId: null as string | null, reclassificacaoContestacaoId: null as string | null };
      const valores = partesDoValor(Number(l.valorMovimento), rd.destinos.map((d) => d.percentual));
      rd.destinos.forEach((d, i) => {
        const conta = contaDaParte(contaSem, d.linhaDREId);
        const p = classificarLancamento(d.centro.codigoRM, d.centro, conta, l.filial, conferidos);
        if (semAba(conta.linhaDREId, l.filial, p.balde, p.alocacao)) c.validacao = "SEM_ABA";
        partes.push({
          lancamentoContabilId: l.id,
          redistribuicaoId: rd.id,
          filial: l.filial,
          linhaDREId: conta.linhaDREId!,
          centroCustoId: d.centro.id,
          // Em texto (13/11/2026): o número do JavaScript gravava 9796.799999999999 no lugar de 9796.80.
          percentual: String(d.percentual),
          valorMovimento: valores[i].toFixed(2),
          balde: p.balde,
          alocacao: p.alocacao,
          etiqueta: p.etiqueta,
        });
      });
      contagem.set(c.validacao, (contagem.get(c.validacao) ?? 0) + 1);
      return { id: l.id, data: { ...c, classificadoEm: agora } };
    }
    // O centro e a conta que valem (13/11/2026): o centro imperativo do fornecedor, a troca de conta do centro (desde 08/12/2026,
    // também o Centro de Custo Reclassificado, abaixo do imperativo) e, por cima, a contestação validada no balancete (o centro
    // novo e a conta nova dela).
    const ct = contestacaoDo.get(l.id);
    if (ct) contestados++;
    // A Reclassificação por Contestação (14/12/2026), no lugar da contestação validada no balancete, no movimento sem contestação não
    // recusada (a dele vale, em qualquer situação: a correção pelos lançamentos manuais parte do centro e da conta de antes): o centro
    // novo e a conta nova da regra, por cima das reclassificações por conta e por fornecedor.
    const rc =
      !ct && porContestacao.size && l.cliForn && l.codigoCentroCusto && !comContestacao.has(l.id)
        ? porContestacao.get(chaveDaReclassificacaoPorContestacao(l.cliForn, l.codigoCentroCusto, l.contaResultadoId))
        : undefined;
    if (rc) porReclassificacaoDeContestacao++;
    const corrigido = corrigirCentroEConta(
      l,
      regras,
      ct
        ? { centroNovo: ct.centroNovoId ? (centroPorId.get(ct.centroNovoId) ?? null) : null, contaNovaId: ct.contaNovaId }
        : rc
          ? { centroNovo: centroPorId.get(rc.centroNovoId) ?? null, contaNovaId: rc.contaNovaId }
          : null,
    );
    if (corrigido.porConta) reclassificados++;
    if (corrigido.porFornecedor) doFornecedor++;
    const conta = contaPorId.get(corrigido.contaId)!;
    const centro = corrigido.centro ?? (l.codigoCentroCusto ? (centroPorCodigo.get(l.codigoCentroCusto) ?? null) : null);
    const c = {
      ...classificarLancamento(corrigido.codigoCentroCusto, centro, conta, l.filial, conferidos),
      contestacaoId: ct?.id ?? null,
      redistribuicaoId: null as string | null,
      reclassificacaoItemId: null as string | null,
      reclassificacaoContestacaoId: rc?.id ?? null,
    };
    // Sem aba de resultado (21/10/2026): a combinação da linha e do balde que nenhuma aba soma.
    if (c.validacao === "OK" && semAba(c.linhaDREId, l.filial, c.balde, c.alocacao)) c.validacao = "SEM_ABA";
    // A Reclassificação por Item (12/12/2026): o movimento sem pendência, numa conta de origem, com o ID do RM.
    const porItem = c.validacao === "OK" && l.idMovimento && regrasPorItem.length && !comContestacao.has(l.id) ? reclassificacaoPorItemDoMovimento(c.linhaDREId, regrasPorItem) : null;
    if (porItem) candidatosPorItem.push({ l, regra: porItem, conta, codigoCentroCusto: corrigido.codigoCentroCusto, centro, i });
    contagem.set(c.validacao, (contagem.get(c.validacao) ?? 0) + 1);
    return { id: l.id, data: { ...c, classificadoEm: agora } };
  });

  // A Reclassificação por Item (12/12/2026): os itens de cada movimento candidato (o ID, a data perto da emissão, o centro e a conta
  // do balancete do RM, a filial) dão a fração dos produtos da regra; o movimento se divide entre a Conta da DRE de destino (a fração)
  // e a conta dele (o resto), no centro, no rateio e na alocação dele.
  let porItem = 0;
  if (candidatosPorItem.length) {
    const itens = await itensDosMovimentos(candidatosPorItem.map((x) => x.l), competencia, documentosDoMes);
    for (const x of candidatosPorItem) {
      const { l, regra } = x;
      const f = fracaoDosItens(itens.get(l.id) ?? [], regra.produtos);
      if (!(f > 0)) continue;
      const percentual = f >= 1 ? 1 : Number(f.toFixed(10));
      const valores = percentual >= 1 ? [Number(l.valorMovimento)] : partesDoValor(Number(l.valorMovimento), [percentual, 1 - percentual]);
      if (valores[0] === 0) continue;
      const u = atualizacoes[x.i];
      const destino = classificarLancamento(x.codigoCentroCusto, x.centro, contaDaParte(x.conta, regra.linhaDestinoId), l.filial, conferidos);
      const base = { lancamentoContabilId: l.id, reclassificacaoItemId: regra.id, filial: l.filial, centroCustoId: u.data.centroCustoId };
      partes.push({ ...base, linhaDREId: regra.linhaDestinoId, percentual: String(percentual), valorMovimento: valores[0].toFixed(2), balde: destino.balde, alocacao: destino.alocacao, etiqueta: destino.etiqueta });
      if (valores.length > 1 && valores[1] !== 0) {
        partes.push({ ...base, linhaDREId: u.data.linhaDREId!, percentual: String(Number((1 - percentual).toFixed(10))), valorMovimento: valores[1].toFixed(2), balde: u.data.balde, alocacao: u.data.alocacao, etiqueta: u.data.etiqueta });
      }
      const validacao: ValidacaoLancamento = semAba(regra.linhaDestinoId, l.filial, destino.balde, destino.alocacao) ? "SEM_ABA" : u.data.validacao;
      if (validacao !== u.data.validacao) {
        contagem.set(u.data.validacao, (contagem.get(u.data.validacao) ?? 1) - 1);
        contagem.set(validacao, (contagem.get(validacao) ?? 0) + 1);
      }
      u.data = { ...u.data, reclassificacaoItemId: regra.id, validacao };
      porItem++;
    }
  }

  return { atualizacoes, partes, contagem, reclassificados, doFornecedor, porReclassificacaoDeContestacao, redistribuidos, porItem, contestados };
}

export const classificacaoService = {
  /**
   * Recalcula os campos derivados de todos os lançamentos da competência, a
   * partir do cadastro vigente. É o que faz "corrigir o cadastro reclassifica
   * sem reimportar". Recusado em competência fechada: lá a classificação está
   * congelada.
   */
  async classificarCompetencia(competenciaId: string) {
    // Uma classificação por vez na competência (16/12/2026): a da importação do Cubo Contábil (depois do "Concluída") e a do Apurar
    // corriam juntas, e as partes do mês (lancamentos_redistribuidos) ficavam em dobro. A segunda espera a primeira e relê tudo.
    return emSerie(`classificacao|${competenciaId}`, async () => {
      // Com os Cadastros Gerais do ano da competência (14/12/2026, os Exercícios), seja quem for que chame.
      const { ano } = await getPrismaClient().competencia.findUniqueOrThrow({ where: { id: competenciaId }, select: { ano: true } });
      return comExercicio(ano, () => this.classificarNoExercicio(competenciaId));
    });
  },

  /** A classificação em si, já no exercício da competência (classificarCompetencia). */
  async classificarNoExercicio(competenciaId: string) {
    const prisma = getPrismaClient();
    const inicio = Date.now();

    const competencia = await prisma.competencia.findUniqueOrThrow({
      where: { id: competenciaId },
      select: { ano: true, mes: true, status: true },
    });
    if (competencia.status === "FECHADA") {
      throw new RegraClassificacaoError(
        409,
        `A competência ${rotulo(competencia.ano, competencia.mes)} está fechada; a classificação dela está congelada.`,
      );
    }

    const [lancamentos, contestacoes, comContestacao] = await Promise.all([
      prisma.lancamentoContabil.findMany({
        where: { competenciaId },
        // O ID do RM, a emissão e a conta do balancete (12/12/2026): os itens do movimento, na Reclassificação por Item.
        select: { id: true, codigoCentroCusto: true, contaResultadoId: true, filial: true, cliForn: true, valorMovimento: true, idMovimento: true, emissao: true, contaResultado: { select: { reduzido: true } } },
      }),
      // Os movimentos contestados corrigidos no balancete (27/10/2026; desde 30/10/2026, os de cada contestação, com as
      // anteriores e as posteriores): o centro e a conta novos valem no lugar dos do RM.
      prisma.contestacaoMovimento
        .findMany({
          where: { competenciaId, formaValidacao: "NO_BALANCETE", lancamentoContabilId: { not: null }, contestacao: { situacao: { in: ["ACATADA", "VALIDADA"] } } },
          select: { lancamentoContabilId: true, contestacao: { select: { id: true, centroNovoId: true, contaNovaId: true } } },
        })
        .then((ms) => ms.map((m) => ({ lancamentoContabilId: m.lancamentoContabilId, ...m.contestacao }))),
      // Os movimentos com uma contestação não recusada que não seja a validada no balancete (12/12/2026): a correção deles vai pelos
      // lançamentos manuais, na conta de antes, e eles não se reclassificam por item.
      prisma.contestacaoMovimento
        .findMany({
          where: { competenciaId, lancamentoContabilId: { not: null }, contestacao: { situacao: { not: "RECUSADA" } }, OR: [{ formaValidacao: null }, { formaValidacao: { not: "NO_BALANCETE" } }] },
          select: { lancamentoContabilId: true },
        })
        .then((ms) => new Set(ms.map((m) => m.lancamentoContabilId!))),
    ]);
    // O núcleo (21/12/2026, o mesmo do Acompanhamento dos Gastos): a classificação de cada lançamento e as partes do mês.
    const r = await classificarMovimentos(competencia, lancamentos, {
      contestacaoDo: new Map(contestacoes.map((c) => [c.lancamentoContabilId!, c])),
      comContestacao,
    });
    const { atualizacoes, contagem, reclassificados, doFornecedor, porReclassificacaoDeContestacao, redistribuidos, porItem, contestados } = r;
    const partes: Prisma.LancamentoRedistribuidoCreateManyInput[] = r.partes.map((p) => ({ ...p, competenciaId }));

    // Em lote (23/10/2026, PostgreSQL): os lançamentos com a mesma classificação num comando só, em blocos de 5.000 ids. Um
    // a um eram uma ida ao banco por lançamento — no PostgreSQL, em outra máquina, a maior parte do tempo da apuração.
    const porDados = new Map<string, { data: (typeof atualizacoes)[number]["data"]; ids: string[] }>();
    for (const u of atualizacoes) {
      const chave = JSON.stringify(u.data);
      const grupo = porDados.get(chave) ?? { data: u.data, ids: [] };
      grupo.ids.push(u.id);
      porDados.set(chave, grupo);
    }
    await prisma.$transaction(
      async (tx) => {
        // A trava da competência no banco (16/12/2026), para duas classificações de processos diferentes (um script e o backend) não
        // apagarem e gravarem as partes ao mesmo tempo: a segunda espera a primeira gravar e apaga as partes dela.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`classificacao|${competenciaId}`}))`;
        // As partes redistribuídas do mês (13/11/2026) se refazem junto com a classificação.
        await tx.lancamentoRedistribuido.deleteMany({ where: { competenciaId } });
        for (const { data, ids } of porDados.values()) {
          for (let k = 0; k < ids.length; k += 5000) await tx.lancamentoContabil.updateMany({ where: { id: { in: ids.slice(k, k + 5000) } }, data });
        }
        for (let k = 0; k < partes.length; k += 2000) await tx.lancamentoRedistribuido.createMany({ data: partes.slice(k, k + 2000) });
      },
      { timeout: 120_000 },
    );

    // Os lançamentos manuais derivam rateio e destino da conta: correm junto.
    const manuais = await lancamentosManuaisService.rederivar(competenciaId);
    // As divergências dos itens sem classificação (18/12/2026): o centro fora do cadastro, a tarefa e o produto.
    await sincronizarSemFalhar(competenciaId);

    return {
      lancamentos: lancamentos.length,
      manuais,
      reclassificados,
      /** Os movimentos que foram para o centro imperativo do fornecedor (13/11/2026). */
      porFornecedor: doFornecedor,
      /** Os movimentos redistribuídos (13/11/2026) e as partes deles. */
      redistribuidos,
      partesRedistribuidas: partes.filter((p) => p.redistribuicaoId).length,
      /** Os movimentos reclassificados por item (12/12/2026) e as partes deles. */
      porItem,
      partesPorItem: partes.filter((p) => p.reclassificacaoItemId).length,
      contestados,
      /** Os movimentos reclassificados por contestação (14/12/2026). */
      porContestacao: porReclassificacaoDeContestacao,
      porValidacao: Object.fromEntries(contagem),
      duracaoMs: Date.now() - inicio,
    };
  },

  /**
   * Reclassificação avulsa, pela tela. Recusada em competência apurada: a
   * classificação dos lançamentos é parte do retrato congelado (Passo 21), e só
   * a reapuração da competência a refaz — junto com o resto do resultado.
   */
  async reclassificar(ano: number, mes: number) {
    const competencia = await competenciaPorAnoMes(ano, mes);
    const { apuradaEm } = await getPrismaClient().competencia.findUniqueOrThrow({ where: { id: competencia.id }, select: { apuradaEm: true } });
    if (apuradaEm) {
      throw new RegraClassificacaoError(
        409,
        `A competência ${rotulo(ano, mes)} está apurada; a classificação dela está congelada. Para recalcular, reapure a competência (tela da DRE).`,
      );
    }
    return this.classificarCompetencia(competencia.id);
  },

  async resumo(ano: number, mes: number) {
    const prisma = getPrismaClient();
    const competencia = await competenciaPorAnoMes(ano, mes);

    const [grupos, reclassificados, classificacao, naoClassificados] = await Promise.all([
      // A soma não vem do groupBy: com o adaptador do SQLite, o groupBy trunca
      // todas as somas para inteiro quando a primeira do resultado é inteira.
      // O aggregate, um por grupo, soma certo.
      prisma.lancamentoContabil
        .groupBy({ by: ["validacao"], where: { competenciaId: competencia.id }, _count: { _all: true } })
        .then((gs) =>
          Promise.all(
            gs.map(async (g) => ({
              ...g,
              _sum: (await prisma.lancamentoContabil.aggregate({ where: { competenciaId: competencia.id, validacao: g.validacao }, _sum: { valorMovimento: true } }))._sum,
            })),
          ),
        ),
      prisma.lancamentoContabil.count({
        where: {
          competenciaId: competencia.id,
          contaAdotadaId: { not: null },
          NOT: { contaAdotadaId: { equals: prisma.lancamentoContabil.fields.contaResultadoId } },
        },
      }),
      prisma.lancamentoContabil.aggregate({
        where: { competenciaId: competencia.id },
        _min: { classificadoEm: true },
      }),
      prisma.lancamentoContabil.count({
        where: { competenciaId: competencia.id, classificadoEm: null },
      }),
    ]);

    const porValidacao = grupos.map((g) => ({
      validacao: g.validacao,
      lancamentos: g._count._all,
      valor: (g._sum.valorMovimento ?? new Prisma.Decimal(0)).toFixed(2),
    }));

    return {
      competencia,
      total: porValidacao.reduce((n, g) => n + g.lancamentos, 0),
      pendentes: porValidacao
        .filter((g) => VALIDACOES_PENDENTES.includes(g.validacao))
        .reduce((n, g) => n + g.lancamentos, 0),
      reclassificados,
      naoClassificados,
      // A mais antiga: toda a competência foi classificada ao menos desde então.
      classificadoEm: classificacao._min.classificadoEm,
      porValidacao,
    };
  },

  async listar(filtro: FiltroClassificacao) {
    const prisma = getPrismaClient();
    const competencia = await competenciaPorAnoMes(filtro.ano, filtro.mes);
    const busca = filtro.busca?.trim();

    const where: Prisma.LancamentoContabilWhereInput = {
      competenciaId: competencia.id,
      ...(filtro.situacao === "PENDENCIAS"
        ? { validacao: { in: VALIDACOES_PENDENTES } }
        : filtro.situacao === "TODOS"
          ? {}
          : { validacao: filtro.situacao }),
      ...(busca
        ? {
            OR: [
              { codigoCentroCusto: { contains: busca, mode: "insensitive" } },
              { nomeCentroCusto: { contains: busca, mode: "insensitive" } },
              { contaResultado: { reduzido: { contains: busca, mode: "insensitive" } } },
              { contaResultado: { descricao: { contains: busca, mode: "insensitive" } } },
              { contaAdotada: { reduzido: { contains: busca, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const contaCampos = {
      reduzido: true,
      descricao: true,
      departamento: true,
      atribuicao: true,
      semResultado: true,
    } as const;

    const [itens, total] = await Promise.all([
      prisma.lancamentoContabil.findMany({
        where,
        // Sem centro primeiro, como no SQLite (23/10/2026).
        orderBy: [{ filial: "asc" }, { codigoCentroCusto: { sort: "asc", nulls: "first" } }, { linhaArquivo: "asc" }],
        skip: (filtro.pagina - 1) * filtro.porPagina,
        take: filtro.porPagina,
        select: {
          id: true,
          filial: true,
          linhaArquivo: true,
          codigoCentroCusto: true,
          nomeCentroCusto: true,
          valorMovimento: true,
          validacao: true,
          balde: true,
          alocacao: true,
          etiqueta: true,
          contaResultadoId: true,
          contaAdotadaId: true,
          // De onde veio a conta reclassificada (15/12/2026, o ícone da Reclassificação no lugar da conta riscada): a contestação
          // aplicada ou a Reclassificação por Contestação; sem elas, o cadastro (Reclassificações por Conta).
          contestacaoId: true,
          reclassificacaoContestacaoId: true,
          reclassificacaoContestacao: { select: { contestacao: { select: { numero: true } } } },
          centroCusto: {
            select: { nomeRM: true, departamento: true, atribuicao: true },
          },
          contaResultado: { select: contaCampos },
          contaAdotada: { select: contaCampos },
          linhaDRE: { select: { codigo: true, descricao: true } },
        },
      }),
      prisma.lancamentoContabil.count({ where }),
    ]);
    // As contestações aplicadas da página que trocaram a conta (o número, para o modal da Reclassificação).
    const contestacoes = await prisma.contestacao.findMany({
      where: { id: { in: [...new Set(itens.flatMap((l) => (l.contestacaoId ? [l.contestacaoId] : [])))] }, contaNovaId: { not: null } },
      select: { id: true, numero: true },
    });
    const numeroDaContestacao = new Map(contestacoes.map((x) => [x.id, x.numero]));
    // As Reclassificações por Conta do exercício da competência (15/12/2026, a ação Criar Reclassificação da aba Pendências): a do centro
    // e da conta do balancete de cada lançamento, ativa ou não, para a ação abri-la em vez de criar outra (o par é único no cadastro).
    const regras = await prisma.reclassificacaoConta.findMany({ select: { id: true, codigoCentroCusto: true, contaOrigemId: true } });
    const regraDoPar = new Map(regras.map((x) => [`${x.codigoCentroCusto}|${x.contaOrigemId}`, x.id]));

    return {
      competencia,
      total,
      pagina: filtro.pagina,
      porPagina: filtro.porPagina,
      itens: itens.map(({ contaResultadoId, contaAdotadaId, valorMovimento, contestacaoId, reclassificacaoContestacaoId, reclassificacaoContestacao, ...l }) => {
        const reclassificado = contaAdotadaId !== null && contaAdotadaId !== contaResultadoId;
        const contestacao = contestacaoId ? numeroDaContestacao.get(contestacaoId) : undefined;
        return {
          ...l,
          valorMovimento: valorMovimento.toFixed(2),
          contaResultadoId,
          reclassificacaoContaId: l.codigoCentroCusto ? (regraDoPar.get(`${l.codigoCentroCusto}|${contaResultadoId}`) ?? null) : null,
          reclassificado,
          origemDaReclassificacao: !reclassificado
            ? null
            : reclassificacaoContestacaoId
              ? { tipo: "reclassificacaoContestacao" as const, numero: reclassificacaoContestacao?.contestacao?.numero ?? null }
              : contestacao !== undefined
                ? { tipo: "contestacao" as const, numero: contestacao }
                : { tipo: "reclassificacao" as const },
        };
      }),
    };
  },
};
