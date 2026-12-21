import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { chaveDoMesDoAcompanhamento, contestacaoDaParte, ehDosItensContestados } from "../../lib/acompanhamentoDosGastos.js";
import { siglaNaTela } from "../../lib/siglaNaTela.js";
import { ESTILO, gerarXlsx, type Celula } from "../../lib/xlsxEscrita.js";
import type { Acesso } from "../acesso/acesso.js";
import { MENSAGEM_SENSIVEL, podeVerCentro, podeVerLinhaNoCentro, podeVerMovimentos, podeVerSensiveis } from "../acesso/recorteDepartamento.js";
import { contestacoesService } from "../contestacoes/contestacoesService.js";
import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { estrutura, grupoDoCentro } from "../dre/dreService.js";
import { atribuicoesDoCentro, prefixoDaAtribuicao } from "../dre/recorteCentros.js";
import { deveriaTerCentro, grupoSemCentro, nomeDoGrupoSemCentro, veSemCentros } from "../dre/semCentroService.js";
import { AcompanhamentoGastosError, noMesDoAcompanhamento, type AlvoDoExtrato } from "./acompanhamentoGastosService.js";
import { anoMesDe } from "./buscaDosGastos.js";
import { identico } from "./contestacoesDoAcompanhamento.js";
import { contarItens, listarItens } from "./itensDoAcompanhamento.js";

/**
 * O extrato de um valor do Acompanhamento dos Gastos (21/12/2026, pedido do Adão: "igual ao de Resultados Realizados, incluindo a
 * possibilidade de ver / contestar os itens dos movimentos"), nos formatos do extrato dos Resultados (o detalhamento), do Cubo Contábil
 * de uma conta (o balancete) e dos Itens do Movimento, com os movimentos do mês buscados no RM:
 * - o extrato: os lançamentos somados por filial, centro, conta, rateio e correção (agrupar, como no Fechamento Mensal), num bloco por
 *   linha da DRE (o total: uma por conta que ele soma);
 * - o Cubo Contábil: os movimentos de uma conta no recorte do lançamento (o centro, a filial e a conta que vale na DRE), com o ID do RM,
 *   os itens e a contestação de cada um;
 * - os itens: os das requisições e das notas fiscais com o ID do movimento (itensDoAcompanhamento), com os já contestados.
 */

type Decimal = Prisma.Decimal;
const Decimal = Prisma.Decimal;
const doisDigitos = (n: number) => String(n).padStart(2, "0");
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const dataHora = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const data = (d: Date | null) => (d ? `${doisDigitos(d.getUTCDate())}/${doisDigitos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}` : "");

// ------------------------------------------------------------------------------------------------------------------ Os movimentos do mês

const SELECAO = {
  id: true,
  filial: true,
  centroCustoId: true,
  contaResultadoId: true,
  contaAdotadaId: true,
  linhaDREId: true,
  valorMovimento: true,
  codigoCentroCusto: true,
  nomeCentroCusto: true,
  cliForn: true,
  emissao: true,
  historico: true,
  idMovimento: true,
  balde: true,
  alocacao: true,
  validacao: true,
  contestacaoId: true,
  redistribuicaoId: true,
  reclassificacaoItemId: true,
  reclassificacaoContestacaoId: true,
} as const;
type Movimento = Prisma.AcompanhamentoGastoMovimentoGetPayload<{ select: typeof SELECAO }>;
type Parte = Prisma.AcompanhamentoGastoParteGetPayload<{ select: { [K in keyof Prisma.AcompanhamentoGastoParteSelect]: true } }>;

/**
 * Um pedaço do mês numa linha da DRE: o movimento que vale inteiro ou uma parte de um dividido (a redistribuição, a Reclassificação por
 * Item ou os itens contestados acatados), com o centro, a linha, a conta que vale e o valor dele.
 */
type Pedaco = {
  id: string;
  m: Movimento;
  parte: Parte | null;
  centroCustoId: string | null;
  linhaDREId: string;
  contaId: string;
  balde: string | null;
  alocacao: string | null;
  valor: Decimal;
  /** A contestação aplicada (a do movimento inteiro acatada ou a dos itens da parte). */
  contestacaoId: string | null;
};

type Contestacoes = Awaited<ReturnType<typeof contestacoesDoMesParaTela>>;

/** As contestações do mês do acompanhamento não recusadas, com o movimento (a de itens: o valor dos itens), para as telas. */
async function contestacoesDoMesParaTela(anoMes: string) {
  return getPrismaClient().contestacao.findMany({
    where: { competenciaId: null, mesDoAcompanhamento: anoMes, situacao: { not: "RECUSADA" } },
    select: {
      id: true,
      numero: true,
      situacao: true,
      revisao: true,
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
      movimentos: { where: { principal: true }, select: { valorMovimento: true }, take: 1 },
    },
    orderBy: { numero: "asc" },
  });
}

/** O mês do acompanhamento: os movimentos e as partes, a estrutura da DRE, os centros, as contas e as contestações. */
async function oMes(ano: number, mes: number, ondeDosMovimentos: Prisma.AcompanhamentoGastoMovimentoWhereInput = {}) {
  const prisma = getPrismaClient();
  const competenciaId = chaveDoMesDoAcompanhamento(ano, mes);
  const movimentos = await prisma.acompanhamentoGastoMovimento.findMany({ where: { competenciaId, ...ondeDosMovimentos }, select: SELECAO, orderBy: [{ emissao: { sort: "asc", nulls: "first" } }, { id: "asc" }] });
  const divididos = movimentos.filter((m) => m.redistribuicaoId || m.reclassificacaoItemId).map((m) => m.id);
  const [partes, linhas, contestacoes] = await Promise.all([
    divididos.length ? prisma.acompanhamentoGastoParte.findMany({ where: { competenciaId, lancamentoContabilId: { in: divididos } } }) : Promise.resolve([] as Parte[]),
    estrutura(),
    contestacoesDoMesParaTela(anoMes(ano, mes)),
  ]);
  const centroIds = new Set<string>();
  for (const x of [...movimentos, ...partes]) if (x.centroCustoId) centroIds.add(x.centroCustoId);
  for (const c of contestacoes) if (c.centroNovoId) centroIds.add(c.centroNovoId);
  const contaIds = new Set<string>();
  for (const m of movimentos) {
    contaIds.add(m.contaResultadoId);
    if (m.contaAdotadaId) contaIds.add(m.contaAdotadaId);
  }
  for (const c of contestacoes) if (c.contaNovaId) contaIds.add(c.contaNovaId);
  const [centros, contas, porContestacao, porItem] = await Promise.all([
    prisma.centroCusto.findMany({ where: { id: { in: [...centroIds] } }, select: { id: true, codigoRM: true, nomeRM: true, nomeControladoria: true, departamento: true } }),
    prisma.contaResultado.findMany({ where: { id: { in: [...contaIds] } }, select: { id: true, reduzido: true, descricao: true } }),
    prisma.reclassificacaoContestacao.findMany({
      where: { id: { in: [...new Set(movimentos.flatMap((m) => (m.reclassificacaoContestacaoId ? [m.reclassificacaoContestacaoId] : [])))] } },
      select: { id: true, contestacao: { select: { numero: true } } },
    }),
    prisma.reclassificacaoItem.findMany({
      where: { id: { in: [...new Set(movimentos.flatMap((m) => (m.reclassificacaoItemId && !ehDosItensContestados(m.reclassificacaoItemId) ? [m.reclassificacaoItemId] : [])))] } },
      select: { id: true, nome: true },
    }),
  ]);
  const partesDo = new Map<string, Parte[]>();
  for (const p of partes) partesDo.set(p.lancamentoContabilId, [...(partesDo.get(p.lancamentoContabilId) ?? []), p]);
  const contestacaoPorId = new Map(contestacoes.map((c) => [c.id, c]));
  return {
    movimentos,
    partesDo,
    linhas,
    linhaPorId: new Map(linhas.map((l) => [l.id, l])),
    centroPorId: new Map(centros.map((c) => [c.id, c])),
    contaPorId: new Map(contas.map((c) => [c.id, c])),
    contestacoes,
    contestacaoPorId,
    numeroDaReclassificacaoPorContestacao: new Map(porContestacao.map((x) => [x.id, x.contestacao?.numero ?? null])),
    nomeDaReclassificacaoPorItem: new Map(porItem.map((x) => [x.id, x.nome])),
  };
}
type OMes = Awaited<ReturnType<typeof oMes>>;
const anoMes = (ano: number, mes: number) => anoMesDe(ano, mes);

/** A conta que vale de uma parte: a nova da contestação dos itens dela ou a do movimento. */
function contaDaParte(o: OMes, m: Movimento, p: Parte) {
  const ct = contestacaoDaParte(p.reclassificacaoItemId);
  const nova = ct ? o.contestacaoPorId.get(ct)?.contaNovaId : null;
  return nova ?? m.contaAdotadaId ?? m.contaResultadoId;
}

/** Os pedaços do mês: os movimentos que valem inteiros e as partes dos divididos. */
function pedacos(o: OMes): Pedaco[] {
  return o.movimentos.flatMap((m): Pedaco[] => {
    if (m.redistribuicaoId || m.reclassificacaoItemId) {
      return (o.partesDo.get(m.id) ?? []).map((p) => ({
        id: p.id,
        m,
        parte: p,
        centroCustoId: p.centroCustoId,
        linhaDREId: p.linhaDREId,
        contaId: contaDaParte(o, m, p),
        balde: p.balde,
        alocacao: p.alocacao,
        valor: p.valorMovimento,
        contestacaoId: contestacaoDaParte(p.reclassificacaoItemId),
      }));
    }
    if (!m.linhaDREId) return [];
    return [
      {
        id: m.id,
        m,
        parte: null,
        centroCustoId: m.centroCustoId,
        linhaDREId: m.linhaDREId,
        contaId: m.contaAdotadaId ?? m.contaResultadoId,
        balde: m.balde,
        alocacao: m.alocacao,
        valor: m.valorMovimento,
        contestacaoId: m.contestacaoId,
      },
    ];
  });
}

// ------------------------------------------------------------------------------------------------------------------ O extrato

/** As contas (ITEM) que uma linha soma: ela mesma ou as da expressão dela (só as que somam), descendo pelos subtotais. */
function contasDaLinha(linhas: LinhaEstrutura[], codigo: string): LinhaEstrutura[] {
  const porCodigo = new Map(linhas.map((l) => [l.codigo, l]));
  const r = new Map<string, LinhaEstrutura>();
  const descer = (c: string, pilha: Set<string>) => {
    const l = porCodigo.get(c);
    if (!l || pilha.has(c)) return;
    if (l.tipo === "ITEM") {
      r.set(l.codigo, l);
      return;
    }
    if (!l.expressao || l.expressao.includes("-")) return;
    pilha.add(c);
    for (const ref of l.expressao.match(/[A-Z0-9_]+(?:\.[A-Z0-9_]+)+/g) ?? []) descer(ref, pilha);
    pilha.delete(c);
  };
  descer(codigo, new Set());
  return [...r.values()];
}

/** Um lançamento do extrato (o LancamentoDetalhe dos Resultados): os pedaços da mesma filial, centro, conta, rateio e correção somados. */
export type LancamentoDoExtrato = {
  id: string;
  filial: number;
  centro: { codigoRM: string | null; nome: string | null } | null;
  conta: { reduzido: string; descricao: string };
  contaAdotada: { reduzido: string; descricao: string } | null;
  balde: string | null;
  alocacao: string | null;
  descricao?: string;
  valor: string;
  parcela: string;
  centroOriginal: { codigoRM: string | null; nome: string | null } | null;
  contestacaoId: string | null;
  contestacao?: { numero: number; centro: boolean; conta: boolean } | null;
  reclassificacaoContestacao?: { numero: number | null } | null;
  redistribuido?: boolean;
  porItem?: boolean;
  linhaParte?: string;
  /** A linha da DRE do lançamento (o Cubo Contábil e o Contestar dele). */
  linha: string;
};

/** Os pedaços de um alvo e de uma linha (a conta ou o total, pelas contas dele), no recorte do usuário. */
function doAlvo(o: OMes, alvo: AlvoDoExtrato, codigo: string, acesso: Acesso) {
  const doCodigo = o.linhas.find((l) => l.codigo === codigo);
  if (!doCodigo) throw new AcompanhamentoGastosError(404, "Linha da DRE não encontrada.");
  let contas = contasDaLinha(o.linhas, codigo);
  if ("semCentro" in alvo) {
    if (!veSemCentros(acesso)) throw new AcompanhamentoGastosError(403, "Os movimentos sem centro de custo não são do seu recorte.");
    contas = contas.filter((l) => deveriaTerCentro(l) && podeVerMovimentos(acesso, l));
  } else if ("grupo" in alvo && alvo.soDoCentro) {
    const permitidas = atribuicoesDoCentro(o.linhas);
    contas = contas.filter((l) => permitidas.has(prefixoDaAtribuicao(l.codigo)) && podeVerLinhaNoCentro(acesso, l));
  } else if ("grupo" in alvo) contas = contas.filter((l) => podeVerLinhaNoCentro(acesso, l));
  const sensiveis = contas.filter((l) => !podeVerSensiveis(acesso, l));
  contas = contas.filter((l) => podeVerSensiveis(acesso, l));
  if (!contas.length && sensiveis.length) throw new AcompanhamentoGastosError(403, MENSAGEM_SENSIVEL(doCodigo.descricao));
  const porLinha = new Map(contas.map((l) => [l.id, l]));
  const escolhidos = pedacos(o).filter((x) => {
    const l = porLinha.get(x.linhaDREId);
    if (!l) return false;
    if ("semCentro" in alvo) return !x.centroCustoId && grupoSemCentro(l.codigo, x.m.filial) === alvo.semCentro;
    const c = x.centroCustoId ? o.centroPorId.get(x.centroCustoId) : undefined;
    // Todos (um total da aba Departamentos): os dos centros do recorte e, para quem os vê, os sem centro.
    if ("todos" in alvo) return c ? podeVerCentro(acesso, c) && podeVerLinhaNoCentro(acesso, l) : !x.centroCustoId && veSemCentros(acesso) && podeVerMovimentos(acesso, l);
    return !!c && grupoDoCentro(c) === alvo.grupo && podeVerCentro(acesso, c);
  });
  return { doCodigo, contas, sensiveis, escolhidos };
}

/** Os pedaços somados em lançamentos (a mesma filial, centro, conta, rateio e correção), do maior ao menor. */
function agrupar(o: OMes, xs: Pedaco[]): LancamentoDoExtrato[] {
  const grupos = new Map<string, { x: Pedaco; valor: Decimal }>();
  for (const x of xs) {
    const k = [x.m.filial, x.m.codigoCentroCusto ?? "", x.centroCustoId ?? "", x.m.contaResultadoId, x.contaId, x.balde ?? "", x.alocacao ?? "", x.contestacaoId ?? "", x.m.redistribuicaoId ?? "", x.parte?.reclassificacaoItemId ?? "", x.linhaDREId, x.m.reclassificacaoContestacaoId ?? ""].join("|");
    const g = grupos.get(k);
    if (g) g.valor = g.valor.plus(x.valor);
    else grupos.set(k, { x, valor: new Decimal(x.valor) });
  }
  return [...grupos.values()]
    .filter((g) => !g.valor.isZero())
    .map(({ x, valor }) => {
      const centro = x.centroCustoId ? o.centroPorId.get(x.centroCustoId) : undefined;
      const conta = o.contaPorId.get(x.m.contaResultadoId)!;
      const vale = o.contaPorId.get(x.contaId);
      const ct = x.contestacaoId ? o.contestacaoPorId.get(x.contestacaoId) : undefined;
      const dosItens = ehDosItensContestados(x.parte?.reclassificacaoItemId);
      const rc = x.m.reclassificacaoContestacaoId;
      return {
        id: x.id,
        filial: x.m.filial,
        centro: centro || x.m.codigoCentroCusto ? { codigoRM: centro?.codigoRM ?? x.m.codigoCentroCusto, nome: centro?.nomeRM ?? x.m.nomeCentroCusto } : null,
        conta: { reduzido: conta.reduzido, descricao: conta.descricao },
        contaAdotada: vale && vale.id !== conta.id ? { reduzido: vale.reduzido, descricao: vale.descricao } : null,
        balde: x.balde,
        alocacao: x.alocacao,
        ...(dosItens ? { descricao: ct ? `Itens da contestação nº ${ct.numero}` : "O resto do movimento com itens contestados" } : {}),
        valor: valor.toFixed(2),
        parcela: valor.toFixed(2),
        centroOriginal: centro && x.m.codigoCentroCusto && centro.codigoRM !== x.m.codigoCentroCusto ? { codigoRM: x.m.codigoCentroCusto, nome: x.m.nomeCentroCusto } : null,
        contestacaoId: x.contestacaoId,
        contestacao: ct ? { numero: ct.numero, centro: !!ct.centroNovoId, conta: !!ct.contaNovaId } : null,
        ...(rc ? { reclassificacaoContestacao: { numero: o.numeroDaReclassificacaoPorContestacao.get(rc) ?? null } } : {}),
        ...(x.m.redistribuicaoId ? { redistribuido: true } : {}),
        ...(x.parte?.reclassificacaoItemId && !dosItens ? { porItem: true } : {}),
        ...(x.parte ? { linhaParte: x.linhaDREId } : {}),
        linha: o.linhaPorId.get(x.linhaDREId)?.codigo ?? "",
      };
    })
    .sort((a, b) => Math.abs(Number(b.valor)) - Math.abs(Number(a.valor)));
}

const tituloDoAlvo = (alvo: AlvoDoExtrato) =>
  "semCentro" in alvo ? `Sem Centro de Custo · ${nomeDoGrupoSemCentro(alvo.semCentro)}` : "todos" in alvo ? "Todos os Centros de Custo" : `Centro de Custo ${alvo.grupo}`;

/**
 * O extrato de um valor da tela, no formato do detalhamento dos Resultados: um bloco de lançamentos por linha da DRE que o valor soma (a
 * conta: um bloco só), no alvo e no recorte do usuário.
 */
export async function detalhe(ano: number, mes: number, alvo: AlvoDoExtrato, codigo: string, acesso: Acesso) {
  return noMesDoAcompanhamento(ano, mes, async () => {
    const o = await oMes(ano, mes);
    const b = await getPrismaClient().acompanhamentoGastoBusca.findUniqueOrThrow({ where: { anoMes: anoMes(ano, mes) }, select: { ateDia: true } });
    const { doCodigo, contas, sensiveis, escolhidos } = doAlvo(o, alvo, codigo, acesso);
    const somar = (xs: Pedaco[]) => xs.reduce((s, x) => s.plus(x.valor), new Decimal(0));
    const blocos = contas
      .map((l) => {
        const xs = escolhidos.filter((x) => x.linhaDREId === l.id);
        return {
          tipo: "CONTABIL" as const,
          titulo: doCodigo.tipo === "ITEM" ? "Lançamentos Contábeis" : [siglaNaTela(l.grupoSigla), l.atribuicao, l.descricao].filter(Boolean).join(" · "),
          filtro: `${"semCentro" in alvo ? "sem centro de custo do cadastro" : "todas as filiais"}, antes do rateio`,
          total: somar(xs).toFixed(2),
          lancamentos: agrupar(o, xs),
        };
      })
      .filter((x) => x.lancamentos.length);
    const valor = somar(escolhidos);
    const periodo = `de 01 a ${doisDigitos(b.ateDia ?? 1)}/${doisDigitos(mes)}/${ano}`;
    const quem = "semCentro" in alvo ? "sem centro de custo do cadastro, do grupo" : "todos" in alvo ? "de todos os centros de custo do seu recorte" : "dos centros do agrupamento";
    return {
      competencia: { ano, mes },
      visao: tituloDoAlvo(alvo),
      linha: { codigo: doCodigo.codigo, descricao: doCodigo.descricao, tipo: doCodigo.tipo },
      valor: valor.toFixed(2),
      regra: `Os movimentos do mês ${quem}, buscados no RM (o Cubo Contábil ${periodo}), antes do rateio`,
      observacao: [
        !blocos.length ? "Nenhum movimento no mês." : null,
        sensiveis.length ? "As contas com informações sensíveis (Mão de Obra Direta e Indireta) ficaram fora: o seu perfil não tem o Acesso a Informações Sensíveis." : null,
      ]
        .filter(Boolean)
        .join(" ") || null,
      somaOrigens: blocos.length ? valor.toFixed(2) : null,
      blocos,
    };
  });
}

// ------------------------------------------------------------------------------------------------------------------ O Cubo Contábil

/** O recorte do Cubo Contábil (o do lançamento do extrato): a linha, a conta do RM, o centro, a filial e a conta que vale na DRE. */
export type FiltroDoCubo = { linha: string; conta: string; centro: string | null; filial: number | null; adotada: string | null; semCentro: boolean };

/** A linha do recorte, depois de conferir que o usuário vê os movimentos da conta nele (como o modal Balancete dos Resultados). */
async function conferirAcesso(filtro: FiltroDoCubo, acesso: Acesso) {
  const prisma = getPrismaClient();
  const linha = await prisma.linhaDRE.findFirst({ where: { codigo: filtro.linha }, select: { codigo: true, descricao: true, grupoSigla: true, atribuicaoSigla: true } });
  if (!linha) throw new AcompanhamentoGastosError(404, `A linha ${filtro.linha} não está na estrutura da DRE.`);
  if (!podeVerSensiveis(acesso, linha)) throw new AcompanhamentoGastosError(403, MENSAGEM_SENSIVEL(linha.descricao));
  const doCentroDele =
    acesso.recorteCentro &&
    !!filtro.centro &&
    podeVerLinhaNoCentro(acesso, linha) &&
    !!(await prisma.centroCusto.findFirst({ where: { codigoRM: filtro.centro, id: { in: acesso.centros } }, select: { id: true } }));
  if (!podeVerMovimentos(acesso, linha) && !doCentroDele) {
    throw new AcompanhamentoGastosError(403, acesso.recorteCentro ? "Só as movimentações dos seus centros de custo: marque o Centro de Custo do Lançamento." : `As movimentações de "${linha.descricao}" não são de um departamento seu.`);
  }
  return linha;
}

/** A contestação do movimento para a coluna Ações: a última não recusada, se é de itens, se ele tem itens contestados e a revisão. */
function contestacaoDoMovimento(contestacoes: Contestacoes, m: Movimento) {
  const dele = contestacoes.filter((c) => identico(c, m));
  const ultima = dele.at(-1);
  if (!ultima) return null;
  const deItens = (c: Contestacoes[number]) => c.movimentos[0]?.valorMovimento !== null && c.movimentos[0]?.valorMovimento !== undefined;
  return { numero: ultima.numero, situacao: ultima.situacao, deItens: deItens(ultima), comItensContestados: dele.some(deItens), revisao: ultima.revisao };
}

/** O Cubo Contábil de uma conta no mês do acompanhamento: os movimentos dela no recorte, no formato do modal Balancete dos Resultados. */
export async function cubo(ano: number, mes: number, filtro: FiltroDoCubo, acesso: Acesso) {
  return noMesDoAcompanhamento(ano, mes, async () => {
    await conferirAcesso(filtro, acesso);
    const prisma = getPrismaClient();
    const conta = await prisma.contaResultado.findFirst({ where: { reduzido: filtro.conta }, select: { id: true, reduzido: true, descricao: true } });
    if (!conta) return { conta: { reduzido: filtro.conta, descricao: "" }, detalhado: true, linhas: [] };
    const o = await oMes(ano, mes, { contaResultadoId: conta.id, ...(filtro.filial ? { filial: filtro.filial } : {}) });
    const reduzidoDe = (id: string) => o.contaPorId.get(id)?.reduzido;
    const codigoDoCentro = (id: string | null) => (id ? (o.centroPorId.get(id)?.codigoRM ?? null) : null);
    const naConta = (contaId: string) => !filtro.adotada || reduzidoDe(contaId) === filtro.adotada;
    const linhas = o.movimentos.flatMap((m) => {
      const partes = o.partesDo.get(m.id) ?? [];
      const dividido = !!m.redistribuicaoId || ehDosItensContestados(m.reclassificacaoItemId);
      // A parte do recorte, num movimento dividido pelos centros (a redistribuição, os itens contestados): a do centro e da conta pedidos.
      let parte: Parte | null = null;
      if (filtro.centro || filtro.semCentro || filtro.adotada) {
        if (dividido) {
          parte =
            partes.find(
              (p) =>
                (filtro.centro ? codigoDoCentro(p.centroCustoId) === filtro.centro || (!p.centroCustoId && m.codigoCentroCusto === filtro.centro) : filtro.semCentro ? !p.centroCustoId && !m.codigoCentroCusto : true) &&
                naConta(contaDaParte(o, m, p)),
            ) ?? null;
          if (!parte) return [];
        } else {
          const doCentro = filtro.centro ? codigoDoCentro(m.centroCustoId) === filtro.centro || (!m.centroCustoId && m.codigoCentroCusto === filtro.centro) : filtro.semCentro ? !m.centroCustoId && !m.codigoCentroCusto : true;
          if (!doCentro || !naConta(m.contaAdotadaId ?? m.contaResultadoId)) return [];
        }
      }
      const centroId = parte ? parte.centroCustoId : m.centroCustoId;
      const centro = centroId ? o.centroPorId.get(centroId) : undefined;
      const contaVale = parte ? contaDaParte(o, m, parte) : (m.contaAdotadaId ?? m.contaResultadoId);
      const vale = contaVale !== conta.id ? o.contaPorId.get(contaVale) : undefined;
      const ctId = parte ? contestacaoDaParte(parte.reclassificacaoItemId) : m.contestacaoId;
      const aplicada = ctId ? o.contestacaoPorId.get(ctId) : undefined;
      const porItem = m.reclassificacaoItemId && !ehDosItensContestados(m.reclassificacaoItemId) ? partes : [];
      const nomeDaLinha = (id: string) => {
        const l = o.linhaPorId.get(id);
        return l ? [siglaNaTela(l.grupoSigla), l.atribuicao, l.descricao].filter(Boolean).join(" · ") : "";
      };
      return [
        {
          id: m.id,
          filial: m.filial,
          codigoCentroCusto: centro?.codigoRM ?? (centroId ? null : m.codigoCentroCusto),
          nomeCentroCusto: centro?.nomeRM ?? (centroId ? null : m.nomeCentroCusto),
          cliForn: m.cliForn,
          emissao: m.emissao,
          historico: m.historico,
          idMovimento: m.idMovimento,
          itens: 0,
          valor: (parte?.valorMovimento ?? m.valorMovimento).toFixed(2),
          centroOriginal: centro && m.codigoCentroCusto && centro.codigoRM !== m.codigoCentroCusto ? { codigoRM: m.codigoCentroCusto, nome: m.nomeCentroCusto } : null,
          contaNaDRE: vale ? { reduzido: vale.reduzido, descricao: vale.descricao } : null,
          contestacaoAplicada: aplicada ? { numero: aplicada.numero, centro: !!aplicada.centroNovoId, conta: !!aplicada.contaNovaId } : null,
          reclassificacaoPorContestacao: m.reclassificacaoContestacaoId ? { numero: o.numeroDaReclassificacaoPorContestacao.get(m.reclassificacaoContestacaoId) ?? null } : null,
          contestacao: contestacaoDoMovimento(o.contestacoes, m),
          rateioDe: null,
          redistribuicao: m.redistribuicaoId
            ? {
                destinos: partes.map((p) => ({
                  centro: `${codigoDoCentro(p.centroCustoId) ?? "sem código"} · ${p.centroCustoId ? (o.centroPorId.get(p.centroCustoId)?.nomeRM ?? "") : ""}`,
                  conta: nomeDaLinha(p.linhaDREId),
                  percentual: Number(p.percentual),
                  valor: p.valorMovimento.toFixed(2),
                })),
                parte: !!parte,
              }
            : null,
          reclassificacaoPorItem: porItem.length
            ? {
                nome: o.nomeDaReclassificacaoPorItem.get(m.reclassificacaoItemId!) ?? "",
                partes: porItem.map((p) => ({ conta: nomeDaLinha(p.linhaDREId), percentual: Number(p.percentual), valor: p.valorMovimento.toFixed(2) })),
                parte: false,
              }
            : null,
        },
      ];
    });
    const itens = await contarItens(anoMes(ano, mes), o.movimentos);
    for (const l of linhas) l.itens = itens.get(l.id) ?? 0;
    return { conta: { reduzido: conta.reduzido, descricao: conta.descricao }, detalhado: true, linhas };
  });
}

/**
 * Os itens de um movimento do Cubo Contábil do acompanhamento: o movimento tem de estar no recorte (o mesmo acesso do Cubo Contábil); os
 * itens são os das requisições e das notas fiscais com o ID dele, com os já contestados (as contestações de itens do movimento).
 */
export async function itens(ano: number, mes: number, filtro: FiltroDoCubo, movimentoId: string, acesso: Acesso) {
  return noMesDoAcompanhamento(ano, mes, async () => {
    await conferirAcesso(filtro, acesso);
    const prisma = getPrismaClient();
    const m = await prisma.acompanhamentoGastoMovimento.findFirst({
      where: { id: movimentoId, competenciaId: chaveDoMesDoAcompanhamento(ano, mes) },
      select: { id: true, filial: true, codigoCentroCusto: true, contaResultadoId: true, emissao: true, cliForn: true, historico: true, valorMovimento: true, idMovimento: true },
    });
    const conta = m ? await prisma.contaResultado.findUnique({ where: { id: m.contaResultadoId }, select: { reduzido: true } }) : null;
    if (!m || conta?.reduzido !== filtro.conta) throw new AcompanhamentoGastosError(404, "O movimento não está no Cubo Contábil da conta (a busca de cada manhã regrava o mês): abra o extrato de novo.");
    if (!m.idMovimento) throw new AcompanhamentoGastosError(404, "O movimento não tem o ID do RM.");
    const lista = await listarItens(anoMes(ano, mes), m);
    return { ...lista, contestados: await contestacoesService.itensContestadosDoAcompanhamento(anoMes(ano, mes), m, lista) };
  });
}

// ------------------------------------------------------------------------------------------------------------------ O Exportar

/**
 * O extrato em Excel (como o dos Resultados): a aba Movimentações (os lançamentos do extrato, por bloco) e a aba Detalhes (os movimentos de
 * cada lançamento, um a um: a emissão, o cliente ou fornecedor e o histórico). Com `recorte` (o Exportar do Cubo Contábil), só a conta: o
 * lançamento numa aba e os movimentos dele, no recorte da caixa, na outra.
 */
export async function exportarExtrato(
  ano: number,
  mes: number,
  alvo: AlvoDoExtrato,
  codigo: string,
  acesso: Acesso,
  usuarioNome: string,
  recorte?: { conta: string; centro: string | null; filial: number | null; semCentro: boolean },
) {
  return noMesDoAcompanhamento(ano, mes, async () => {
    const o = await oMes(ano, mes);
    const b = await getPrismaClient().acompanhamentoGastoBusca.findUniqueOrThrow({ where: { anoMes: anoMes(ano, mes) } });
    const { doCodigo, escolhidos } = doAlvo(o, alvo, codigo, acesso);
    const codigoDoCentro = (id: string | null) => (id ? (o.centroPorId.get(id)?.codigoRM ?? null) : null);
    const xs = recorte
      ? escolhidos.filter(
          (x) =>
            o.contaPorId.get(x.m.contaResultadoId)?.reduzido === recorte.conta &&
            (!recorte.filial || x.m.filial === recorte.filial) &&
            (recorte.centro ? (codigoDoCentro(x.centroCustoId) ?? (x.centroCustoId ? null : x.m.codigoCentroCusto)) === recorte.centro : recorte.semCentro ? !x.centroCustoId && !x.m.codigoCentroCusto : true),
        )
      : escolhidos;
    const periodo = `${MESES[mes - 1]}/${ano}`;
    const geracao = `Gerado em ${dataHora(new Date())} por ${usuarioNome} · SIG BPM · os gastos do RM de 01 a ${doisDigitos(b.ateDia ?? 1)}/${doisDigitos(mes)}/${ano}, buscados em ${b.buscadoEm ? dataHora(b.buscadoEm) : "—"}`;
    const titulo = `Acompanhamento dos Gastos · ${tituloDoAlvo(alvo)} · ${doCodigo.descricao} · ${periodo}`;
    const nomeDaLinha = (id: string) => o.linhaPorId.get(id)?.descricao ?? "";
    const centroTexto = (x: Pedaco) => {
      const c = x.centroCustoId ? o.centroPorId.get(x.centroCustoId) : undefined;
      return c ? `${c.codigoRM ?? "sem código"} · ${c.nomeRM}` : x.m.codigoCentroCusto ? `${x.m.codigoCentroCusto} · ${x.m.nomeCentroCusto ?? ""}` : "";
    };
    const contaTexto = (id: string) => {
      const c = o.contaPorId.get(id);
      return c ? `${c.reduzido} · ${c.descricao}` : "";
    };
    const cab = (xs: string[], direita: string[]) => xs.map((c) => ({ valor: c, estilo: direita.includes(c) ? ESTILO.cabecalhoDireita : ESTILO.cabecalho }));
    // Movimentações: os lançamentos (somados), na linha da DRE de cada um.
    const lancamentos = agrupar(o, xs);
    const movimentacoes: Celula[][] = [[{ valor: titulo, estilo: ESTILO.titulo }], [{ valor: geracao, estilo: ESTILO.informacao }], [], cab(["Linha da DRE", "Filial", "Centro de Custo", "Conta", "Conta na DRE", "Rateio", "Valor"], ["Valor"])];
    for (const l of lancamentos) {
      movimentacoes.push([
        { valor: o.linhas.find((x) => x.codigo === l.linha)?.descricao ?? "", estilo: ESTILO.item },
        { valor: l.filial, estilo: ESTILO.item },
        { valor: l.centro ? `${l.centro.codigoRM ?? "sem código"} · ${l.centro.nome ?? ""}` : "", estilo: ESTILO.item },
        { valor: `${l.conta.reduzido} · ${l.conta.descricao}`, estilo: ESTILO.item },
        { valor: l.contaAdotada ? `${l.contaAdotada.reduzido} · ${l.contaAdotada.descricao}` : "", estilo: ESTILO.item },
        { valor: l.balde ?? "", estilo: ESTILO.item },
        { valor: Number(l.valor), estilo: ESTILO.itemMoeda },
      ]);
    }
    movimentacoes.push([{ valor: "Total", estilo: ESTILO.destaque }, ...Array.from({ length: 5 }, () => ({ valor: "", estilo: ESTILO.destaque })), { valor: Number(lancamentos.reduce((s, l) => s + Number(l.valor), 0).toFixed(2)), estilo: ESTILO.destaqueMoeda }]);
    // Detalhes: os movimentos, um a um.
    const detalhes: Celula[][] = [
      [{ valor: titulo, estilo: ESTILO.titulo }],
      [{ valor: geracao, estilo: ESTILO.informacao }],
      [],
      cab(["Linha da DRE", "Filial", "ID", "Emissão", "Cliente ou Fornecedor", "Histórico", "Centro de Custo", "Conta", "Conta na DRE", "Valor", "Parte"], ["Valor"]),
    ];
    const ordenados = [...xs].sort((a, b) => nomeDaLinha(a.linhaDREId).localeCompare(nomeDaLinha(b.linhaDREId)) || (a.m.emissao?.getTime() ?? 0) - (b.m.emissao?.getTime() ?? 0));
    for (const x of ordenados) {
      const ct = x.contestacaoId ? o.contestacaoPorId.get(x.contestacaoId) : undefined;
      const parte = !x.parte
        ? ""
        : x.m.redistribuicaoId
          ? "Redistribuição"
          : ehDosItensContestados(x.parte.reclassificacaoItemId)
            ? ct
              ? `Itens da contestação nº ${ct.numero}`
              : "O resto do movimento com itens contestados"
            : "Reclassificação por Item";
      detalhes.push([
        { valor: nomeDaLinha(x.linhaDREId), estilo: ESTILO.item },
        { valor: x.m.filial, estilo: ESTILO.item },
        { valor: x.m.idMovimento ?? "", estilo: ESTILO.item },
        { valor: data(x.m.emissao), estilo: ESTILO.item },
        { valor: x.m.cliForn ?? "", estilo: ESTILO.item },
        { valor: x.m.historico ?? "", estilo: ESTILO.item },
        { valor: centroTexto(x), estilo: ESTILO.item },
        { valor: contaTexto(x.m.contaResultadoId), estilo: ESTILO.item },
        { valor: x.contaId !== x.m.contaResultadoId ? contaTexto(x.contaId) : "", estilo: ESTILO.item },
        { valor: Number(x.valor.toFixed(2)), estilo: ESTILO.itemMoeda },
        { valor: parte, estilo: ESTILO.item },
      ]);
    }
    const nomeArquivo = `Acompanhamento dos Gastos ${ano}-${doisDigitos(mes)} - Extrato - ${doCodigo.descricao}${recorte ? ` - ${recorte.conta}` : ""}.xlsx`.replace(/[\\/:*?"<>|]/g, "-");
    return {
      conteudo: gerarXlsx(
        [
          { nome: "Movimentações", larguras: [40, 8, 40, 40, 40, 14, 16], linhas: movimentacoes, linhaCabecalho: 4 },
          { nome: "Detalhes", larguras: [40, 8, 12, 12, 36, 52, 40, 40, 40, 16, 34], linhas: detalhes, linhaCabecalho: 4, paisagem: true },
        ],
        "Acompanhamento dos Gastos",
      ),
      nomeArquivo,
      tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  });
}
