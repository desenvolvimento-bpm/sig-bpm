import { getPrismaClient } from "../../config/prisma.js";
import { plural } from "../../utils/plural.js";
import { auditar } from "../auditoriaService.js";
import { classificacaoService } from "../classificacao/classificacaoService.js";
import { exercicioAtual, vigenciaForaDoExercicio } from "../../lib/exercicio.js";
import { LINHA_SEL, opcaoDaLinha, rotuloDaLinha, rotuloDaVigencia, textoDoMes, type LinhaDaRegra } from "../redistribuicoes/redistribuicoesService.js";

/**
 * As Reclassificações por Item (12/12/2026, pedido do Adão; Cadastros Gerais › Contábil › Reclassificações por Item): nos movimentos das
 * Contas da DRE de origem, a parte dos itens dos produtos marcados (pelas Requisições (Lista) e pelas Notas Fiscais (Lista) de cada
 * movimento) vai à Conta da DRE de destino, nas competências da vigência. A classificação aplica (classificacaoService); aqui, o
 * cadastro: as listas do modal, a validação, a gravação (com a reclassificação das competências ainda não apuradas da vigência) e a
 * exclusão. A conta de destino é do mesmo grupo e da mesma atribuição das de origem: os totais do grupo e da atribuição não mudam.
 */

export class RegraReclassificacaoItemError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export type DadosDaReclassificacaoItem = {
  nome: string;
  /** As Contas da DRE de origem (uma ou mais), na ordem do modal. */
  linhasDREIds: string[];
  /** A Conta da DRE de destino. */
  linhaDREDestinoId: string;
  /** Os códigos dos produtos marcados. */
  produtos: string[];
  /** "AAAA-MM". */
  vigenciaInicio: string;
  vigenciaFim: string | null;
  motivo: string | null;
  ativo: boolean;
};

const rotulo = (ano: number, mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;
const ordemDoRotulo = (a: string, b: string) => a.slice(3).localeCompare(b.slice(3)) || a.localeCompare(b);
/** "AAAA-MM" → o dia 1º do mês (UTC), como a classificação compara. */
function mesDe(texto: string, campo: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(texto.trim());
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw new RegraReclassificacaoItemError(400, `${campo}: informe o mês e o ano.`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
}
const mesDaCompetencia = (c: { ano: number; mes: number }) => new Date(Date.UTC(c.ano, c.mes - 1, 1));
const naVigencia = (c: { ano: number; mes: number }, inicio: Date, fim: Date | null) => mesDaCompetencia(c) >= inicio && (!fim || mesDaCompetencia(c) <= fim);
const SEM_FIM = new Date(Date.UTC(9999, 0, 1));
/** O código do produto como a regra o guarda e a classificação o compara: sem espaços nas pontas. */
export const codigoDoProduto = (codigo: string) => codigo.trim();
/** "A, B e C". */
const emLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/**
 * Depois de gravar: reclassifica as competências ainda não apuradas da vigência e diz quais apuradas pedem reapurar. Também o das
 * Reclassificações por Contestação (14/12/2026).
 */
export async function aplicarNasCompetencias(vigencias: Array<{ inicio: Date; fim: Date | null }>) {
  const prisma = getPrismaClient();
  const abertas = await prisma.competencia.findMany({ where: { status: { not: "FECHADA" } }, select: { id: true, ano: true, mes: true, apuradaEm: true }, orderBy: [{ ano: "asc" }, { mes: "asc" }] });
  const afetadas = abertas.filter((c) => vigencias.some((v) => naVigencia(c, v.inicio, v.fim)));
  const reclassificadas: string[] = [];
  for (const c of afetadas.filter((x) => !x.apuradaEm)) {
    await classificacaoService.classificarCompetencia(c.id);
    reclassificadas.push(rotulo(c.ano, c.mes));
  }
  return { reclassificadas, apuradasPorReapurar: afetadas.filter((x) => x.apuradaEm).map((c) => rotulo(c.ano, c.mes)) };
}

async function ler(id: string) {
  const r = await getPrismaClient().reclassificacaoItem.findUnique({
    where: { id },
    include: { contas: { orderBy: { ordem: "asc" }, select: { linhaDREId: true } } },
  });
  if (!r) throw new RegraReclassificacaoItemError(404, "Reclassificação por item não encontrada.");
  return r;
}
/** Para a auditoria: os campos como a tela os mostra. */
const paraAuditoria = (r: Awaited<ReturnType<typeof ler>>) => ({
  nome: r.nome,
  linhasDREIds: r.contas.map((c) => c.linhaDREId),
  linhaDREDestinoId: r.linhaDREDestinoId,
  produtos: r.produtos,
  vigenciaInicio: textoDoMes(r.vigenciaInicio),
  vigenciaFim: textoDoMes(r.vigenciaFim),
  motivo: r.motivo,
  ativo: r.ativo,
});

/** As unidades de uma linha da DRE (os códigos). */
const unidadesDa = (l: LinhaDaRegra) => l.unidades.map((u) => u.unidadeNegocio.codigo);

/** Valida e normaliza o que veio do modal. */
async function preparar(d: DadosDaReclassificacaoItem, id: string | null) {
  const prisma = getPrismaClient();
  const nome = d.nome.trim().replace(/\s+/g, " ");
  if (!nome) throw new RegraReclassificacaoItemError(400, "Dê um nome à reclassificação.");
  if (nome.length > 120) throw new RegraReclassificacaoItemError(400, "O nome da reclassificação passa de 120 caracteres.");
  // As Contas da DRE de origem: linhas de item ativas, sem repetir, na ordem do modal.
  const ids = [...new Set(d.linhasDREIds.filter(Boolean))];
  if (!ids.length) throw new RegraReclassificacaoItemError(400, "Escolha ao menos uma Conta da DRE de origem.");
  const achadas = new Map((await prisma.linhaDRE.findMany({ where: { id: { in: [...ids, d.linhaDREDestinoId] } }, select: LINHA_SEL })).map((l) => [l.id, l]));
  const origens = ids.map((x) => {
    const l = achadas.get(x);
    if (!l || l.tipo !== "ITEM") throw new RegraReclassificacaoItemError(400, "Escolha Contas da DRE de origem que sejam linhas de item da Estrutura da DRE.");
    if (!l.ativo) throw new RegraReclassificacaoItemError(400, `A Conta da DRE ${rotuloDaLinha(l)} está inativa.`);
    return l;
  });
  // A Conta da DRE de destino: uma linha de item ativa, fora das de origem, do mesmo grupo e da mesma atribuição de cada uma (os totais
  // do grupo e da atribuição não mudam) e em todas as unidades delas (a parte vai à mesma unidade do movimento).
  if (!d.linhaDREDestinoId) throw new RegraReclassificacaoItemError(400, "Escolha a Conta da DRE de destino.");
  const destino = achadas.get(d.linhaDREDestinoId);
  if (!destino || destino.tipo !== "ITEM") throw new RegraReclassificacaoItemError(400, "A Conta da DRE de destino precisa ser uma linha de item da Estrutura da DRE.");
  if (!destino.ativo) throw new RegraReclassificacaoItemError(400, `A Conta da DRE de destino ${rotuloDaLinha(destino)} está inativa.`);
  if (ids.includes(destino.id)) throw new RegraReclassificacaoItemError(400, "A Conta da DRE de destino não pode ser também uma das de origem.");
  for (const o of origens) {
    if (o.grupoSigla !== destino.grupoSigla || (o.atribuicao ?? "") !== (destino.atribuicao ?? "")) {
      throw new RegraReclassificacaoItemError(400, `A conta de origem ${rotuloDaLinha(o)} não é do grupo e da atribuição da conta de destino (${rotuloDaLinha(destino)}): escolha contas do mesmo grupo e da mesma atribuição.`);
    }
    const faltam = unidadesDa(o).filter((u) => !unidadesDa(destino).includes(u));
    if (faltam.length) {
      throw new RegraReclassificacaoItemError(400, `A conta de destino ${rotuloDaLinha(destino)} não aparece ${plural(faltam.length, "na unidade", "nas unidades")} ${emLista(faltam.map(String))} da conta de origem ${rotuloDaLinha(o)}: inclua-${plural(faltam.length, "a", "as")} na Estrutura da DRE.`);
    }
  }
  // Os produtos marcados, um por código.
  const produtos = [...new Set(d.produtos.map(codigoDoProduto).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  if (!produtos.length) throw new RegraReclassificacaoItemError(400, "Marque ao menos um produto.");
  // A vigência por mês.
  const inicio = mesDe(d.vigenciaInicio, "O início da vigência");
  const fim = d.vigenciaFim ? mesDe(d.vigenciaFim, "O fim da vigência") : null;
  if (fim && fim < inicio) throw new RegraReclassificacaoItemError(400, "O fim da vigência é anterior ao início.");
  // Os meses do exercício aberto (14/12/2026, os Exercícios).
  const exercicio = await exercicioAtual();
  const fora = vigenciaForaDoExercicio(inicio, fim, exercicio);
  if (fora) throw new RegraReclassificacaoItemError(400, fora);
  // Sem sobreposição: numa conta de origem em comum, com um produto em comum e na mesma época.
  if (d.ativo) {
    const outras = await prisma.reclassificacaoItem.findMany({
      where: { ativo: true, contas: { some: { linhaDREId: { in: ids } } }, ...(id ? { id: { not: id } } : {}) },
      select: { nome: true, produtos: true, vigenciaInicio: true, vigenciaFim: true, contas: { select: { linhaDREId: true } } },
    });
    const conflito = outras.find((o) => o.vigenciaInicio <= (fim ?? SEM_FIM) && inicio <= (o.vigenciaFim ?? SEM_FIM) && o.produtos.some((p) => produtos.includes(codigoDoProduto(p))));
    if (conflito) {
      const comuns = conflito.produtos.filter((p) => produtos.includes(codigoDoProduto(p)));
      const contas = origens.filter((l) => conflito.contas.some((c) => c.linhaDREId === l.id)).map(rotuloDaLinha);
      throw new RegraReclassificacaoItemError(
        409,
        `Já há uma reclassificação por item ativa, ${conflito.nome}, ${plural(contas.length, "na conta", "nas contas")} ${contas.slice(0, 3).join(", ")} (vigência ${rotuloDaVigencia(conflito.vigenciaInicio, conflito.vigenciaFim)}) com ${plural(comuns.length, "o produto", "os produtos")} ${comuns.slice(0, 3).join(", ")}${comuns.length > 3 ? "…" : ""} no mesmo período. Encerre a vigência de uma delas ou tire o produto.`,
      );
    }
  }
  return { nome, linhasDREIds: ids, linhaDREDestinoId: destino.id, produtos, vigenciaInicio: inicio, vigenciaFim: fim, motivo: d.motivo?.trim() || null, ativo: d.ativo, exercicio };
}

/** As contas de origem para gravar, na ordem do modal. */
const contasParaGravar = (ids: string[]) => ids.map((linhaDREId, i) => ({ linhaDREId, ordem: i + 1 }));

/**
 * A descrição de cada produto (a mais frequente nas listas importadas; no empate, a da competência mais recente), pelo código. Para a
 * tabela e o Exportar.
 */
async function descricoesDos(codigos: string[]) {
  const prisma = getPrismaClient();
  if (!codigos.length) return new Map<string, string>();
  const onde = { codigoProduto: { in: codigos } };
  const [rs, ns] = await Promise.all([
    prisma.requisicaoItem.groupBy({ by: ["codigoProduto", "descricaoItem"], where: onde, _count: { _all: true } }),
    prisma.notaFiscalItem.groupBy({ by: ["codigoProduto", "descricaoItem"], where: onde, _count: { _all: true } }),
  ]);
  const contagem = new Map<string, Map<string, number>>();
  for (const g of [...rs, ...ns]) {
    if (!g.codigoProduto || !g.descricaoItem) continue;
    const m = contagem.get(g.codigoProduto) ?? new Map<string, number>();
    m.set(g.descricaoItem, (m.get(g.descricaoItem) ?? 0) + g._count._all);
    contagem.set(g.codigoProduto, m);
  }
  return new Map([...contagem].map(([c, m]) => [c, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
}

export const reclassificacoesItemService = {
  /**
   * A lista da aba: as contas de origem e a de destino, os produtos (com a descrição), a vigência, as competências em que a regra já
   * valeu e o valor que foi à conta de destino nelas.
   */
  async listar() {
    const prisma = getPrismaClient();
    const [rs, usos, competencias] = await Promise.all([
      prisma.reclassificacaoItem.findMany({
        orderBy: [{ ativo: "desc" }, { vigenciaInicio: "desc" }, { criadoEm: "asc" }],
        include: {
          contas: { orderBy: { ordem: "asc" }, select: { linhaDREId: true, linhaDRE: { select: { codigo: true, descricao: true, grupo: true, grupoSigla: true, atribuicao: true } } } },
          linhaDREDestino: { select: { codigo: true, descricao: true, grupo: true, grupoSigla: true, atribuicao: true } },
        },
      }),
      prisma.lancamentoRedistribuido.groupBy({ by: ["reclassificacaoItemId", "competenciaId", "linhaDREId"], where: { reclassificacaoItemId: { not: null } }, _sum: { valorMovimento: true }, _count: { _all: true } }),
      prisma.competencia.findMany({ select: { id: true, ano: true, mes: true } }),
    ]);
    const comp = new Map(competencias.map((c) => [c.id, c]));
    const descricoes = await descricoesDos([...new Set(rs.flatMap((r) => r.produtos))]);
    return rs.map((r) => {
      const meus = usos.filter((u) => u.reclassificacaoItemId === r.id);
      const meses = [...new Set(meus.flatMap((u) => (comp.has(u.competenciaId) ? [rotulo(comp.get(u.competenciaId)!.ano, comp.get(u.competenciaId)!.mes)] : [])))].sort(ordemDoRotulo);
      const noDestino = meus.filter((u) => u.linhaDREId === r.linhaDREDestinoId);
      return {
        id: r.id,
        nome: r.nome,
        linhasDREIds: r.contas.map((c) => c.linhaDREId),
        contas: r.contas.map((c) => ({ codigo: c.linhaDRE.codigo, rotulo: rotuloDaLinha(c.linhaDRE), grupo: c.linhaDRE.grupo, atribuicao: c.linhaDRE.atribuicao, descricao: c.linhaDRE.descricao })),
        linhaDREDestinoId: r.linhaDREDestinoId,
        destino: { codigo: r.linhaDREDestino.codigo, rotulo: rotuloDaLinha(r.linhaDREDestino), grupo: r.linhaDREDestino.grupo, atribuicao: r.linhaDREDestino.atribuicao, descricao: r.linhaDREDestino.descricao },
        produtos: r.produtos.map((codigo) => ({ codigo, descricao: descricoes.get(codigo) ?? null })),
        vigenciaInicio: textoDoMes(r.vigenciaInicio)!,
        vigenciaFim: textoDoMes(r.vigenciaFim),
        motivo: r.motivo,
        ativo: r.ativo,
        competencias: meses,
        /** Os movimentos com a parte na conta de destino e o valor dessas partes, em todas as competências em que a regra valeu. */
        movimentos: noDestino.reduce((s, u) => s + u._count._all, 0),
        valor: Math.round(noDestino.reduce((s, u) => s + Number(u._sum.valorMovimento ?? 0), 0) * 100) / 100,
      };
    });
  },

  /** As listas do modal: as unidades (o filtro das contas) e as contas da DRE (linhas de item, com o grupo, a atribuição e as unidades). */
  async opcoes() {
    const prisma = getPrismaClient();
    const [linhas, unidades] = await Promise.all([
      prisma.linhaDRE.findMany({ where: { tipo: "ITEM", ativo: true }, orderBy: { ordem: "asc" }, select: LINHA_SEL }),
      prisma.unidadeNegocio.findMany({ orderBy: { codigo: "asc" }, select: { codigo: true, nome: true } }),
    ]);
    return { unidades, linhas: linhas.map((l) => ({ ...opcaoDaLinha(l), grupoSigla: l.grupoSigla })) };
  },

  /**
   * Os produtos dos itens das requisições e das notas fiscais importadas (de competências fechadas ou abertas) nas contas contábeis das
   * Contas da DRE de origem (as contas de resultado vinculadas a elas), com os itens, o valor, as competências e de que lista vêm.
   */
  async produtos(linhasDREIds: string[]) {
    const prisma = getPrismaClient();
    const ids = [...new Set(linhasDREIds.filter(Boolean))];
    if (!ids.length) throw new RegraReclassificacaoItemError(400, "Escolha ao menos uma Conta da DRE de origem.");
    const contas = await prisma.contaResultado.findMany({ where: { linhaDREId: { in: ids } }, select: { reduzido: true } });
    if (!contas.length) return [];
    const onde = { contaContabil: { in: contas.map((c) => c.reduzido) }, codigoProduto: { not: null } };
    const [rs, ns, competencias] = await Promise.all([
      prisma.requisicaoItem.groupBy({ by: ["codigoProduto", "descricaoItem", "competenciaId"], where: onde, _count: { _all: true }, _sum: { valorTotal: true } }),
      prisma.notaFiscalItem.groupBy({ by: ["codigoProduto", "descricaoItem", "competenciaId"], where: onde, _count: { _all: true }, _sum: { valorTotal: true } }),
      prisma.competencia.findMany({ select: { id: true, ano: true, mes: true } }),
    ]);
    const comp = new Map(competencias.map((c) => [c.id, c]));
    type Produto = { codigo: string; descricoes: Map<string, number>; itens: number; valor: number; meses: Array<{ ano: number; mes: number }>; listas: Set<string> };
    const porCodigo = new Map<string, Produto>();
    const somar = (g: (typeof rs)[number], lista: string) => {
      const codigo = codigoDoProduto(g.codigoProduto ?? "");
      if (!codigo) return;
      const p = porCodigo.get(codigo) ?? { codigo, descricoes: new Map<string, number>(), itens: 0, valor: 0, meses: [], listas: new Set<string>() };
      p.itens += g._count._all;
      p.valor += Number(g._sum.valorTotal ?? 0);
      if (g.descricaoItem) p.descricoes.set(g.descricaoItem, (p.descricoes.get(g.descricaoItem) ?? 0) + g._count._all);
      const c = comp.get(g.competenciaId);
      if (c) p.meses.push({ ano: c.ano, mes: c.mes });
      p.listas.add(lista);
      porCodigo.set(codigo, p);
    };
    for (const g of rs) somar(g, "Requisições");
    for (const g of ns) somar(g, "Notas Fiscais");
    return [...porCodigo.values()]
      .map((p) => {
        const ordem = p.meses.sort((a, b) => a.ano - b.ano || a.mes - b.mes);
        const [de, ate] = [ordem[0], ordem[ordem.length - 1]];
        return {
          codigo: p.codigo,
          descricao: [...p.descricoes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
          itens: p.itens,
          valor: Math.round(p.valor * 100) / 100,
          competencias: de ? (de.ano === ate.ano && de.mes === ate.mes ? rotulo(de.ano, de.mes) : `${rotulo(de.ano, de.mes)} a ${rotulo(ate.ano, ate.mes)}`) : "",
          origem: [...p.listas].sort().join(" e "),
        };
      })
      .sort((a, b) => a.descricao.localeCompare(b.descricao, "pt-BR") || a.codigo.localeCompare(b.codigo, "pt-BR"));
  },

  async criar(d: DadosDaReclassificacaoItem, usuarioId: string) {
    const prisma = getPrismaClient();
    const { linhasDREIds, ...regra } = await preparar(d, null);
    const criada = await prisma.reclassificacaoItem.create({
      data: { ...regra, ordem: (await prisma.reclassificacaoItem.count()) + 1, contas: { create: contasParaGravar(linhasDREIds) } },
    });
    await auditar({ usuarioId, acao: "CRIACAO", entidade: "reclassificacao_item", entidadeId: criada.id, depois: paraAuditoria(await ler(criada.id)), metadados: { nome: regra.nome } });
    return { id: criada.id, ...(await aplicarNasCompetencias([{ inicio: regra.vigenciaInicio, fim: regra.vigenciaFim }])) };
  },

  async atualizar(id: string, d: DadosDaReclassificacaoItem, usuarioId: string) {
    const prisma = getPrismaClient();
    const anterior = await ler(id);
    const { linhasDREIds, ...regra } = await preparar(d, id);
    await prisma.$transaction([
      prisma.reclassificacaoItemConta.deleteMany({ where: { reclassificacaoItemId: id } }),
      prisma.reclassificacaoItem.update({ where: { id }, data: { ...regra, contas: { create: contasParaGravar(linhasDREIds) } } }),
    ]);
    await auditar({ usuarioId, acao: "ALTERACAO", entidade: "reclassificacao_item", entidadeId: id, antes: paraAuditoria(anterior), depois: paraAuditoria(await ler(id)), metadados: { nome: regra.nome } });
    // A vigência de antes e a de agora: as competências que saíram e as que entraram se reclassificam.
    return { id, ...(await aplicarNasCompetencias([{ inicio: anterior.vigenciaInicio, fim: anterior.vigenciaFim }, { inicio: regra.vigenciaInicio, fim: regra.vigenciaFim }])) };
  },

  /** A exclusão: recusada se a reclassificação já valeu numa competência apurada ou fechada (encerre a vigência). */
  async excluir(id: string, usuarioId: string) {
    const prisma = getPrismaClient();
    const anterior = await ler(id);
    const usadas = await prisma.lancamentoRedistribuido.findMany({
      where: { reclassificacaoItemId: id, competencia: { OR: [{ status: "FECHADA" }, { apuradaEm: { not: null } }] } },
      distinct: ["competenciaId"],
      select: { competencia: { select: { ano: true, mes: true } } },
    });
    if (usadas.length) {
      const meses = usadas.map((u) => rotulo(u.competencia.ano, u.competencia.mes)).sort(ordemDoRotulo);
      throw new RegraReclassificacaoItemError(409, `A reclassificação já valeu na apuração de ${meses.join(", ")}: encerre a vigência (o Fim) em vez de excluir.`);
    }
    await prisma.$transaction([
      // As partes das competências ainda não apuradas saem com a regra; a classificação as refaz sem ela.
      prisma.lancamentoRedistribuido.deleteMany({ where: { reclassificacaoItemId: id } }),
      prisma.reclassificacaoItem.delete({ where: { id } }),
    ]);
    await auditar({ usuarioId, acao: "EXCLUSAO", entidade: "reclassificacao_item", entidadeId: id, antes: paraAuditoria(anterior), metadados: { nome: anterior.nome } });
    return aplicarNasCompetencias([{ inicio: anterior.vigenciaInicio, fim: anterior.vigenciaFim }]);
  },
};
