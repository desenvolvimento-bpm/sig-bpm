import { centrosPelaIdentidade, unidadesDoExercicio, ordemDosCentros } from "./cadastrosPelaIdentidade.js";
import { getPrismaClient } from "../../config/prisma.js";
import { noExercicioDoAno } from "../../lib/exercicio.js";
import type { VinculoColaborador } from "../../generated/prisma/enums.js";
import { acumular, type DadosDoMes, type Parte } from "../relatorios/indicadores.js";
import { IND } from "../relatorios/indicadoresDoSistema.js";
import { NOMES_DOS_INDICADORES } from "./comparacaoDoQuadro.js";
import { indicadoresDaOperacao } from "./indicadoresDaOperacao.js";
import { ROTULO_NATUREZA } from "./tiposDoColaborador.js";
import { unidadesDoQuadro } from "./unidadeDoColaborador.js";
import { calcularQuadros, indicadoresDoMes, SELECT_DOS_ANTERIORES, trocaDeLinha, valoresDeUmQuadro, type MovimentoDoQuadro, type QuadroDoMes } from "./quadroService.js";

/**
 * O Painel de Bordo da Gestão de Colaboradores com os filtros (09/12/2026, pedido do Adão: o botão Filtrar Resultados), nas abas
 * Resultados (Quadro de Lotação, Turnover e Abertura de Vagas x Contratações, só os ativos no cadastro dos indicadores) e Operação (os
 * indicadores ativos dos Movimentos do Quadro de Lotação, como Admissões e Desligamentos).
 *
 * Os filtros agem pela natureza do dado (decisão do Adão, 09/12/2026):
 * - Unidade e Centro de Custo recortam tudo: o quadro (o Lançamento Inicial pela unidade do colaborador e pelo centro dele) e as
 *   movimentações (pelo centro e pela unidade dele: a mais comum dos colaboradores do Lançamento Inicial no centro e no cargo, ou só no
 *   centro, como na aba Realizado; sem eles, a do cadastro do centro, quase sempre vazia na produção);
 * - Classificação recorta só as movimentações que se contam (as do quadro do fim do mês continuam todas as do recorte);
 * - Tempo de Empresa (Mínimo e Máximo, em meses) recorta só os desligamentos (as movimentações do Tipo Demissão); o desligamento sem o
 *   tempo gravado fica de fora com o filtro.
 * Sem filtro, os números são os de sempre (os do Quadro de Lotação e dos indicadores).
 */

export type FiltrosDoPainel = {
  unidades: string[];
  centros: string[];
  classificacoes: string[];
  tempoMinimo: number | null;
  tempoMaximo: number | null;
};
export const SEM_FILTROS: FiltrosDoPainel = { unidades: [], centros: [], classificacoes: [], tempoMinimo: null, tempoMaximo: null };
export const temFiltro = (f: FiltrosDoPainel) => !!(f.unidades.length || f.centros.length || f.classificacoes.length || f.tempoMinimo !== null || f.tempoMaximo !== null);

/** Um colaborador do Lançamento Inicial, com a unidade dele. */
export type ItemDaCarga = { centroCustoId: string; vinculo: VinculoColaborador; unidadeId: string | null };
/**
 * Uma movimentação com o que os filtros leem: a unidade do centro, a classificação, se é do Tipo Demissão e o tempo de empresa; na
 * Atualização (10/12/2026), também a unidade do centro anterior.
 */
export type MovimentoDoPainel = MovimentoDoQuadro & {
  unidadeId: string | null;
  classificacaoId: string | null;
  demissao: boolean;
  tempoEmpresaMeses: number | null;
  unidadeAnteriorId?: string | null;
};

/**
 * Os quadros de cada competência com os filtros (uma função pura, para os testes): o inicial e o final com o recorte de Unidade e
 * Centro de Custo; as Positivas, as Negativas e as de cada tipo com todos os filtros.
 */
export function quadrosDoPainel(
  competencias: Array<{ ano: number; mes: number }>,
  carga: { ano: number; mes: number; itens: ItemDaCarga[] } | null,
  movimentos: (c: { ano: number; mes: number }) => MovimentoDoPainel[],
  f: FiltrosDoPainel,
): QuadroDoMes[] {
  const noRecorte = (centro: string, unidade: string | null) =>
    (!f.centros.length || f.centros.includes(centro)) && (!f.unidades.length || (!!unidade && f.unidades.includes(unidade)));
  // A Atualização (10/12/2026) fica com a metade que cai no recorte: a saída da linha anterior, a entrada na nova ou as duas.
  const doRecorte = (c: { ano: number; mes: number }) =>
    movimentos(c).flatMap((m) => {
      const entra = noRecorte(m.centroCustoId, m.unidadeId);
      if (!m.atualizacao?.de) return entra ? [m] : [];
      const sai = noRecorte(m.atualizacao.de.centroCustoId, m.unidadeAnteriorId ?? null);
      if (!entra && !sai) return [];
      return [{ ...m, atualizacao: { de: sai ? m.atualizacao.de : null, entra } }];
    });
  const cargaDoRecorte = carga ? { ...carga, itens: carga.itens.filter((i) => noRecorte(i.centroCustoId, i.unidadeId)) } : null;
  const comTempo = f.tempoMinimo !== null || f.tempoMaximo !== null;
  const noTempo = (t: number | null) => t !== null && (f.tempoMinimo === null || t >= f.tempoMinimo) && (f.tempoMaximo === null || t <= f.tempoMaximo);
  const conta = (m: MovimentoDoPainel) =>
    m.status === "APROVADA" &&
    (!f.classificacoes.length || (!!m.classificacaoId && f.classificacoes.includes(m.classificacaoId))) &&
    (!m.demissao || !comTempo || noTempo(m.tempoEmpresaMeses));
  return calcularQuadros(competencias, cargaDoRecorte, doRecorte).map((q) => {
    let positivas = 0;
    let negativas = 0;
    const porTipo: Record<string, number> = {};
    for (const m of doRecorte(q).filter(conta)) {
      porTipo[m.tipo] = (porTipo[m.tipo] ?? 0) + 1;
      // A Atualização não é entrada nem saída (10/12/2026), como em calcularQuadros.
      if (m.atualizacao) continue;
      if (m.contagem === "POSITIVA") positivas++;
      else if (m.contagem === "NEGATIVA") negativas++;
    }
    return { ...q, positivas, negativas, porTipo };
  });
}

// A unidade de uma movimentação ou de um centro: unidadeDoColaborador.ts (10/12/2026; também o Quadro de Lotação vigente).
export { unidadesDoQuadro };

/** Os dados de um mês para as fórmulas da aba Operação: só os itens do Quadro de Lotação ([QL] e [MQL]); os demais, sem valor. */
const dadosDoQuadro = (v: Awaited<ReturnType<typeof valoresDeUmQuadro>>): DadosDoMes => ({
  dre: () => NaN,
  volume: () => NaN,
  importado: () => null,
  meta: () => null,
  lista: () => NaN,
  quadro: (k) => v.quadro(k),
  movimentosQL: (t) => v.movimentos(t),
});

/** O ano do painel: o pedido ou o da competência mais recente do Quadro de Lotação (sem nenhuma, o de hoje). */
async function anoDoPainel(pedido: number | undefined): Promise<number> {
  if (pedido) return pedido;
  const ultima = await getPrismaClient().colaboradorCompetencia.findFirst({ orderBy: [{ ano: "desc" }, { mes: "desc" }], select: { ano: true } });
  return ultima?.ano ?? new Date().getFullYear();
}

export const painelDoQuadroService = {
  /**
   * O Painel de Bordo de um ano (sem ele, o da competência mais recente do Quadro de Lotação), com os filtros: os indicadores de cada
   * mês da aba Resultados, os que estão ativos no cadastro, e os da aba Operação, com o valor e o acumulado de cada mês. Com os Cadastros
   * Gerais do exercício do ano (14/12/2026, os Exercícios).
   */
  async painel(pedido: number | undefined, f: FiltrosDoPainel = SEM_FILTROS) {
    return noExercicioDoAno(await anoDoPainel(pedido), () => this.painelNoExercicio(pedido, f));
  },

  /** O painel() já no exercício do ano. */
  async painelNoExercicio(pedido: number | undefined, f: FiltrosDoPainel) {
    const db = getPrismaClient();
    const [competencias, cargaItens, movs, centros, cadastro, operacao] = await Promise.all([
      db.colaboradorCompetencia.findMany({ select: { id: true, ano: true, mes: true } }),
      db.colaboradorCargaInicial.findMany({ select: { ano: true, mes: true, centroCustoId: true, funcaoId: true, vinculo: true, unidadeNegocioId: true } }),
      db.colaboradorMovimentacao.findMany({
        select: {
          competenciaId: true,
          centroCustoId: true,
          funcaoId: true,
          vinculo: true,
          status: true,
          classificacaoId: true,
          tempoEmpresaMeses: true,
          ...SELECT_DOS_ANTERIORES,
          tipoMovimentacao: { select: { contagem: true, nome: true, natureza: true } },
        },
      }),
      // Pela identidade (14/12/2026, os Exercícios: cadastrosPelaIdentidade.ts).
      centrosPelaIdentidade(db).then((m) => [...m.values()]),
      db.indicadorEstrutura.findMany({ where: { id: { in: [IND.QUADRO_TOTAL, IND.TURNOVER, IND.CONTRATACOES] } }, select: { id: true, nome: true, sentido: true, ativo: true } }),
      indicadoresDaOperacao(db),
    ]);
    const unidadeDe = unidadesDoQuadro(cargaItens, new Map(centros.map((c) => [c.id, c.unidadeNegocioId])));
    const carga = cargaItens.length
      ? { ano: cargaItens[0].ano, mes: cargaItens[0].mes, itens: cargaItens.map((i) => ({ centroCustoId: i.centroCustoId, vinculo: i.vinculo, unidadeId: i.unidadeNegocioId })) }
      : null;
    const ordem = (c: { ano: number; mes: number }) => c.ano * 12 + c.mes;
    const idDe = new Map(competencias.map((c) => [ordem(c), c.id]));
    const porCompetencia = new Map<string, MovimentoDoPainel[]>();
    for (const m of movs) {
      const lista = porCompetencia.get(m.competenciaId) ?? [];
      lista.push({
        centroCustoId: m.centroCustoId,
        vinculo: m.vinculo,
        status: m.status,
        contagem: m.tipoMovimentacao.contagem,
        tipo: m.tipoMovimentacao.nome,
        unidadeId: unidadeDe(m.centroCustoId, m.funcaoId),
        classificacaoId: m.classificacaoId,
        demissao: m.tipoMovimentacao.natureza === "DEMISSAO",
        tempoEmpresaMeses: m.tempoEmpresaMeses,
        atualizacao: trocaDeLinha(m),
        unidadeAnteriorId: m.centroCustoAnteriorId ? unidadeDe(m.centroCustoAnteriorId, m.funcaoAnteriorId ?? undefined) : null,
      });
      porCompetencia.set(m.competenciaId, lista);
    }
    const quadros = quadrosDoPainel(competencias, carga, (c) => porCompetencia.get(idDe.get(ordem(c)) ?? "") ?? [], f);
    const anos = [...new Set(quadros.map((q) => q.ano))].sort((a, b) => b - a);
    const ano = pedido ?? anos[0] ?? new Date().getFullYear();
    const doAno = quadros.filter((q) => q.ano === ano);

    // A aba Resultados: o comportamento, o nome atual e se está ativo, de cada um dos três no cadastro (sem ele no cadastro, ativo).
    const doCadastro = (id: string) => cadastro.find((i) => i.id === id);
    const chaves = { quadroDeLotacao: IND.QUADRO_TOTAL, turnover: IND.TURNOVER, contratacoes: IND.CONTRATACOES } as const;
    const porChave = <T>(v: (id: string) => T) => Object.fromEntries(Object.entries(chaves).map(([chave, id]) => [chave, v(id)])) as Record<keyof typeof chaves, T>;

    // A aba Operação: cada indicador mês a mês, pela fórmula com os itens do quadro filtrado; o acumulado de janeiro até o mês.
    const valoresDosMeses = await Promise.all(doAno.map((q) => valoresDeUmQuadro(db, q)));
    const daOperacao = operacao.map((o) => {
      const partes: Array<Parte | null> = Array(12).fill(null);
      doAno.forEach((q, k) => (partes[q.mes - 1] = o.indicador.calculo(dadosDoQuadro(valoresDosMeses[k]))));
      return {
        id: o.id,
        nome: o.nome,
        unidade: o.unidade,
        sentido: o.sentido,
        metodologia: o.metodologia,
        // ATUAL: o acumulado é o do último mês; ACUM: o dos meses somados (a tela faz o mesmo com o cenário da Comparação).
        acumuladoPor: o.indicador.acumulado,
        meses: doAno.map((q) => ({ mes: q.mes, valor: partes[q.mes - 1]?.valor ?? null, acumulado: acumular(o.indicador, partes.slice(0, q.mes)) })),
      };
    });

    return {
      ano,
      anos,
      filtrado: temFiltro(f),
      meses: doAno.map((q) => ({ mes: q.mes, ...indicadoresDoMes(q), porTipo: q.porTipo })),
      sentidos: porChave((id) => doCadastro(id)?.sentido ?? "="),
      // Os nomes atuais no cadastro (19/11/2026: os nomes se editam), os títulos dos cards.
      nomes: { ...NOMES_DOS_INDICADORES } as Record<keyof typeof chaves, string>,
      // Só os ativos no cadastro aparecem na aba Resultados (09/12/2026, pedido do Adão).
      ativos: porChave((id) => doCadastro(id)?.ativo ?? true),
      operacao: daOperacao,
    };
  },

  /**
   * As listas do Filtrar Resultados: as unidades, os centros de custo do Quadro de Lotação e as classificações das movimentações, com os
   * Cadastros Gerais do exercício do ano do painel.
   */
  async opcoesDosFiltros(pedido?: number) {
    return noExercicioDoAno(await anoDoPainel(pedido), () => this.opcoesDosFiltrosNoExercicio());
  },

  /** O opcoesDosFiltros() já no exercício do ano. */
  async opcoesDosFiltrosNoExercicio() {
    const db = getPrismaClient();
    const [unidades, carga, movs, classificacoes] = await Promise.all([
      // Pela identidade (14/12/2026, os Exercícios).
      unidadesDoExercicio(db).then((l) => l.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"))),
      db.colaboradorCargaInicial.findMany({ select: { centroCustoId: true, funcaoId: true, unidadeNegocioId: true } }),
      // Com os centros anteriores das Atualizações (10/12/2026).
      db.colaboradorMovimentacao.findMany({ select: { centroCustoId: true, centroCustoAnteriorId: true } }),
      db.colaboradorClassificacao.findMany({ orderBy: [{ natureza: "asc" }, { nome: "asc" }], select: { id: true, nome: true, ativo: true, natureza: true } }),
    ]);
    // Os centros que o Quadro de Lotação tem (o Lançamento Inicial e as movimentações): os outros não mudam nenhum número.
    const ids = [...new Set([...carga.map((c) => c.centroCustoId), ...movs.flatMap((m) => [m.centroCustoId, m.centroCustoAnteriorId ?? m.centroCustoId])])];
    const todos = await centrosPelaIdentidade(db);
    const centros = ids
      .flatMap((id) => (todos.has(id) ? [todos.get(id)!] : []))
      .sort(ordemDosCentros);
    // A unidade de cada centro pela regra do filtro (a dos colaboradores do Lançamento Inicial; sem eles, a do cadastro).
    const unidadeDe = unidadesDoQuadro(carga, new Map(centros.map((c) => [c.id, c.unidadeNegocioId])));
    const nomeDaUnidade = new Map(unidades.map((u) => [u.id, u.nome]));
    return {
      unidades: unidades.map((u) => ({ id: u.id, nome: u.nome, codigo: u.codigo })),
      centros: centros.map((c) => ({ id: c.id, codigo: c.codigoRM, nome: c.nomeRM, unidade: nomeDaUnidade.get(unidadeDe(c.id) ?? "") ?? null, ativo: c.ativo })),
      // O Tipo de Movimentação de cada uma (10/12/2026: as classificações são dele).
      classificacoes: classificacoes.map((c) => ({ id: c.id, nome: c.nome, tipoMovimentacao: ROTULO_NATUREZA[c.natureza], ativo: c.ativo })),
    };
  },
};
