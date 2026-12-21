import { randomUUID } from "node:crypto";

import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { esquecerExercicios } from "../../lib/exercicio.js";
import { plural } from "../../utils/plural.js";
import { auditar } from "../auditoriaService.js";
import { carregarNomesDasUnidades } from "../cadastros/nomesDasUnidades.js";

/**
 * Os Exercícios dos Cadastros Gerais (14/12/2026, pedido do Adão: "Em Cadastros Gerais, criar uma tela anterior de Exercícios (como as
 * Competências dos Fechamentos Mensais), e alocar todos os cadastros atuais em 2026. Ao criar um Novo Exercício, deve ser possível abrir
 * com base num anterior (copia todos os cadastros gerais)."). Cada exercício tem a sua cópia das abas das telas Contábil, Controladoria e
 * Analítico; o Fechamento Mensal usa a do ano da competência, e cada cenário, a do exercício escolhido nele.
 *
 * A cópia de um exercício leva tudo, com as ligações entre os cadastros (a unidade de cada centro, a Regra de Rateio de cada conta…)
 * apontando as cópias novas, e a `identidade` (o mesmo registro em todos os exercícios). Os indicadores mantêm o id (são citados pelo id
 * nos valores e nas fórmulas). As Redistribuições de Gastos e as Reclassificações por Item e por Contestação com vigência até dezembro
 * (o Até em branco) passam ao exercício novo a partir de janeiro (decisão do Adão); as que terminam antes, não. O recorte dos usuários
 * (os centros de cada um) acompanha os centros copiados.
 */

type Tx = Prisma.TransactionClient;

export class ExercicioError extends Error {
  constructor(
    public readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

const anoValido = (ano: number) => Number.isInteger(ano) && ano >= 2000 && ano <= 2999;

/** Grava em lotes (as cópias têm centenas de contas). */
async function emLotes<T>(itens: T[], gravar: (lote: T[]) => Promise<unknown>, tamanho = 500) {
  for (let i = 0; i < itens.length; i += tamanho) await gravar(itens.slice(i, i + tamanho));
}

/** O id da cópia nova de cada registro do exercício base (o de origem → o novo). */
class Mapa {
  private m = new Map<string, string>();
  novo(de: string) {
    const id = randomUUID();
    this.m.set(de, id);
    return id;
  }
  get(de: string) {
    const id = this.m.get(de);
    if (!id) throw new Error(`Cópia do exercício: o registro ${de} não foi copiado.`);
    return id;
  }
  /** O id novo, ou nulo (sem o de origem). */
  opcional(de: string | null | undefined) {
    return de ? this.get(de) : null;
  }
}

/** A identidade de um registro copiado: a do de origem, ou o id dele (a primeira cópia). */
const identidadeDe = (r: { id: string; identidade: string | null }) => r.identidade ?? r.id;

/** O mês de janeiro do ano (a vigência que passa ao exercício novo começa nele). */
const janeiro = (ano: number) => new Date(Date.UTC(ano, 0, 1));

/** Copia todos os Cadastros Gerais do exercício `base` para o `novo`. Devolve quantos de cada um. */
async function copiarCadastros(tx: Tx, base: number, novo: number) {
  const de = { exercicio: base };
  const n: Record<string, number> = {};

  // As unidades e as linhas (as da unidade de cada uma).
  const unidades = await tx.unidadeNegocio.findMany({ where: de });
  const mu = new Mapa();
  await tx.unidadeNegocio.createMany({
    data: unidades.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, ...u }) => ({ ...u, id: mu.novo(id), exercicio: novo, identidade: identidadeDe({ id, identidade: u.identidade }) })),
  });
  n.unidades = unidades.length;
  const linhas = await tx.linha.findMany({ where: de });
  const ml = new Mapa();
  await tx.linha.createMany({
    data: linhas.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, unidadeNegocioId, ...l }) => ({
      ...l,
      id: ml.novo(id),
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: l.identidade }),
      unidadeNegocioId: mu.opcional(unidadeNegocioId),
    })),
  });
  n.linhas = linhas.length;
  // As Correspondências das Tarefas (a aba Tarefas), nas linhas copiadas.
  const correspondencias = await tx.correspondenciaTarefa.findMany({ where: de });
  await emLotes(
    correspondencias.map(({ id: _id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, linhaId, ...x }) => ({ ...x, exercicio: novo, linhaId: ml.get(linhaId) })),
    (lote) => tx.correspondenciaTarefa.createMany({ data: lote }),
  );
  n.correspondenciasDasTarefas = correspondencias.length;
  // Os Produtos do Plannix (17/12/2026), com as linhas copiadas.
  const produtos = await tx.produtoPlannix.findMany({ where: de });
  await emLotes(
    produtos.map(({ id: _id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, linhaProjetoId, linhaProducaoId, linhaExpedicaoId, linhaMontagemId, ...p }) => ({
      ...p,
      exercicio: novo,
      linhaProjetoId: ml.opcional(linhaProjetoId),
      linhaProducaoId: ml.opcional(linhaProducaoId),
      linhaExpedicaoId: ml.opcional(linhaExpedicaoId),
      linhaMontagemId: ml.opcional(linhaMontagemId),
    })),
    (lote) => tx.produtoPlannix.createMany({ data: lote }),
  );
  n.produtosDoPlannix = produtos.length;

  // A Estrutura da DRE, com as unidades de cada linha.
  const linhasDRE = await tx.linhaDRE.findMany({ where: de, include: { unidades: true } });
  const mld = new Mapa();
  await emLotes(
    linhasDRE.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, unidades: _u, ...l }) => ({ ...l, id: mld.novo(id), exercicio: novo, identidade: identidadeDe({ id, identidade: l.identidade }) })),
    (lote) => tx.linhaDRE.createMany({ data: lote }),
  );
  await emLotes(
    linhasDRE.flatMap((l) => l.unidades.map((u) => ({ linhaDREId: mld.get(l.id), unidadeNegocioId: mu.get(u.unidadeNegocioId) }))),
    (lote) => tx.linhaDREUnidade.createMany({ data: lote }),
  );
  n.linhasDRE = linhasDRE.length;

  // Os departamentos.
  const departamentos = await tx.departamento.findMany({ where: de });
  const md = new Mapa();
  await tx.departamento.createMany({
    data: departamentos.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, unidadeNegocioId, ...d }) => ({
      ...d,
      id: md.novo(id),
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: d.identidade }),
      unidadeNegocioId: mu.get(unidadeNegocioId),
    })),
  });
  n.departamentos = departamentos.length;

  // As Regras de Rateio e os Rateios sem Tarefa, com os itens e as linhas das chaves (e os percentuais por linha delas).
  const rateios = await tx.rateio.findMany({ where: de, include: { itens: true } });
  const mr = new Mapa();
  await tx.rateio.createMany({
    data: rateios.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, itens: _i, ...r }) => ({ ...r, id: mr.novo(id), exercicio: novo, identidade: identidadeDe({ id, identidade: r.identidade }) })),
  });
  await emLotes(
    rateios.flatMap((r) =>
      r.itens.map(({ id: _id, rateioId, unidadeNegocioId, linhaId, ...i }) => ({ ...i, rateioId: mr.get(rateioId), unidadeNegocioId: mu.get(unidadeNegocioId), linhaId: ml.opcional(linhaId) })),
    ),
    (lote) => tx.rateioItem.createMany({ data: lote }),
  );
  const regras = await tx.regraRateio.findMany({ where: de, include: { linhas: true } });
  const mrr = new Mapa();
  await tx.regraRateio.createMany({
    data: regras.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, linhas: _l, rateioId, unidadeDestinoId, ...r }) => ({
      ...r,
      id: mrr.novo(id),
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: r.identidade }),
      rateioId: mr.opcional(rateioId),
      unidadeDestinoId: mu.get(unidadeDestinoId),
    })),
  });
  await emLotes(
    regras.flatMap((r) => r.linhas.map((l) => ({ regraRateioId: mrr.get(r.id), linhaId: ml.get(l.linhaId), percentual: l.percentual }))),
    (lote) => tx.regraRateioLinha.createMany({ data: lote }),
  );
  n.regrasDeRateio = rateios.length;

  // Os centros de custo e as contas de resultado (a unidade, a regra e a linha da DRE de cada um).
  const centros = await tx.centroCusto.findMany({ where: de });
  const mc = new Mapa();
  await emLotes(
    centros.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, unidadeNegocioId, rateioId, ...c }) => ({
      ...c,
      id: mc.novo(id),
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: c.identidade }),
      unidadeNegocioId: mu.opcional(unidadeNegocioId),
      rateioId: mr.opcional(rateioId),
    })),
    (lote) => tx.centroCusto.createMany({ data: lote }),
  );
  n.centros = centros.length;
  const contas = await tx.contaResultado.findMany({ where: de });
  const mk = new Mapa();
  await emLotes(
    contas.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, linhaDREId, rateioId, ...k }) => ({
      ...k,
      id: mk.novo(id),
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: k.identidade }),
      linhaDREId: mld.opcional(linhaDREId),
      rateioId: mr.opcional(rateioId),
    })),
    (lote) => tx.contaResultado.createMany({ data: lote }),
  );
  n.contas = contas.length;

  // As Reclassificações por Conta e por Fornecedor.
  const porConta = await tx.reclassificacaoConta.findMany({ where: de });
  await tx.reclassificacaoConta.createMany({
    data: porConta.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, contaOrigemId, contaDestinoId, ...r }) => ({
      ...r,
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: r.identidade }),
      contaOrigemId: mk.get(contaOrigemId),
      contaDestinoId: mk.get(contaDestinoId),
    })),
  });
  n.reclassificacoesPorConta = porConta.length;
  const porFornecedor = await tx.reclassificacaoFornecedor.findMany({ where: de });
  await tx.reclassificacaoFornecedor.createMany({
    data: porFornecedor.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, centroCustoId, ...r }) => ({
      ...r,
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: r.identidade }),
      centroCustoId: mc.get(centroCustoId),
    })),
  });
  n.reclassificacoesPorFornecedor = porFornecedor.length;

  // As com vigência que vão até dezembro (o Até em branco): a partir de janeiro do exercício novo.
  const ateDezembro = { ...de, vigenciaFim: null };
  const porItem = await tx.reclassificacaoItem.findMany({ where: ateDezembro, include: { contas: true } });
  for (const { id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, contas: cs, linhaDREDestinoId, vigenciaInicio: _vi, ...r } of porItem)
    await tx.reclassificacaoItem.create({
      data: {
        ...r,
        exercicio: novo,
        identidade: identidadeDe({ id, identidade: r.identidade }),
        linhaDREDestinoId: mld.get(linhaDREDestinoId),
        vigenciaInicio: janeiro(novo),
        contas: { create: cs.map((x) => ({ linhaDREId: mld.get(x.linhaDREId), ordem: x.ordem })) },
      },
    });
  n.reclassificacoesPorItem = porItem.length;
  const porContestacao = await tx.reclassificacaoContestacao.findMany({ where: ateDezembro });
  await tx.reclassificacaoContestacao.createMany({
    data: porContestacao.map(({ id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, centroAntigoId, centroNovoId, contaAntigaId, contaNovaId, vigenciaInicio: _vi, ...r }) => ({
      ...r,
      exercicio: novo,
      identidade: identidadeDe({ id, identidade: r.identidade }),
      centroAntigoId: mc.get(centroAntigoId),
      centroNovoId: mc.get(centroNovoId),
      contaAntigaId: mk.get(contaAntigaId),
      contaNovaId: mk.get(contaNovaId),
      vigenciaInicio: janeiro(novo),
    })),
  });
  n.reclassificacoesPorContestacao = porContestacao.length;
  const redistribuicoes = await tx.redistribuicaoGasto.findMany({ where: ateDezembro, include: { departamentos: true, contas: true, destinos: true } });
  for (const { id, criadoEm: _c, atualizadoEm: _a, exercicio: _e, departamentos: ds, contas: cs, destinos, vigenciaInicio: _vi, ...r } of redistribuicoes)
    await tx.redistribuicaoGasto.create({
      data: {
        ...r,
        exercicio: novo,
        identidade: identidadeDe({ id, identidade: r.identidade }),
        vigenciaInicio: janeiro(novo),
        departamentos: { create: ds.map((x) => ({ departamentoId: md.get(x.departamentoId), ordem: x.ordem })) },
        contas: { create: cs.map((x) => ({ linhaDREId: mld.get(x.linhaDREId), ordem: x.ordem })) },
        destinos: { create: destinos.map((x) => ({ centroCustoId: mc.get(x.centroCustoId), linhaDREId: mld.opcional(x.linhaDREId), percentual: x.percentual, ordem: x.ordem })) },
      },
    });
  n.redistribuicoes = redistribuicoes.length;

  // Os indicadores, com o mesmo id (e o departamento copiado).
  const indicadores = await tx.indicadorEstrutura.findMany({ where: de });
  await tx.indicadorEstrutura.createMany({
    data: indicadores.map(({ criadoEm: _c, atualizadoEm: _a, exercicio: _e, departamentoId, ...i }) => ({ ...i, exercicio: novo, departamentoId: md.opcional(departamentoId) })),
  });
  n.indicadores = indicadores.length;

  // O recorte dos usuários: quem tem um centro do exercício base passa a ter a cópia dele.
  const recortes = await tx.usuarioCentro.findMany({ where: { centroCustoId: { in: centros.map((c) => c.id) } } });
  await emLotes(
    recortes.map((r) => ({ usuarioId: r.usuarioId, centroCustoId: mc.get(r.centroCustoId) })),
    (lote) => tx.usuarioCentro.createMany({ data: lote, skipDuplicates: true }),
  );
  return n;
}

/** Os Cadastros Gerais do exercício, na ordem em que podem sair (os que apontam outros antes). */
async function apagarCadastros(tx: Tx, ano: number) {
  const de = { exercicio: ano };
  await tx.indicadorEstrutura.deleteMany({ where: de });
  await tx.redistribuicaoGasto.deleteMany({ where: de });
  await tx.reclassificacaoContestacao.deleteMany({ where: de });
  await tx.reclassificacaoItem.deleteMany({ where: de });
  await tx.reclassificacaoFornecedor.deleteMany({ where: de });
  await tx.reclassificacaoConta.deleteMany({ where: de });
  await tx.contaResultado.deleteMany({ where: de });
  await tx.centroCusto.deleteMany({ where: de });
  await tx.regraRateio.deleteMany({ where: de });
  await tx.rateio.deleteMany({ where: de });
  await tx.departamento.deleteMany({ where: de });
  await tx.linhaDRE.deleteMany({ where: de });
  await tx.correspondenciaTarefa.deleteMany({ where: de });
  await tx.produtoPlannix.deleteMany({ where: de });
  await tx.linha.deleteMany({ where: de });
  await tx.unidadeNegocio.deleteMany({ where: de });
}

export const exerciciosService = {
  /** Os exercícios, do mais novo ao mais velho, com o que cada um tem: as competências, os cenários e os cadastros principais. */
  async listar() {
    const prisma = getPrismaClient();
    const [exercicios, competencias, cenarios] = await Promise.all([
      prisma.exercicio.findMany({
        orderBy: { ano: "desc" },
        include: { _count: { select: { centrosCusto: true, contasResultado: true, linhasDRE: true, rateios: true, indicadores: true } } },
      }),
      prisma.competencia.groupBy({ by: ["ano", "status"], _count: { _all: true } }),
      prisma.cenario.groupBy({ by: ["exercicio"], _count: { _all: true } }),
    ]);
    return exercicios.map((e) => {
      const doAno = competencias.filter((c) => c.ano === e.ano);
      return {
        ano: e.ano,
        baseadoEm: e.baseadoEm,
        criadoPor: e.criadoPor,
        criadoEm: e.criadoEm,
        competencias: doAno.reduce((s, c) => s + c._count._all, 0),
        fechadas: doAno.filter((c) => c.status === "FECHADA").reduce((s, c) => s + c._count._all, 0),
        cenarios: cenarios.find((c) => c.exercicio === e.ano)?._count._all ?? 0,
        centros: e._count.centrosCusto,
        contas: e._count.contasResultado,
        linhasDRE: e._count.linhasDRE,
        regras: e._count.rateios,
        indicadores: e._count.indicadores,
      };
    });
  },

  /** Os anos dos exercícios (as listas de escolha: o Novo Cenário, a troca do exercício de um cenário). */
  async anos() {
    return (await getPrismaClient().exercicio.findMany({ orderBy: { ano: "desc" }, select: { ano: true } })).map((e) => e.ano);
  },

  /** O Novo Exercício: vazio, ou com a cópia de todos os Cadastros Gerais de um anterior (`baseadoEm`). */
  async criar(dados: { ano: number; baseadoEm: number | null }, usuario: { id: string; nome: string }) {
    const prisma = getPrismaClient();
    if (!anoValido(dados.ano)) throw new ExercicioError(400, "Informe o ano do exercício (quatro algarismos).");
    if (await prisma.exercicio.findUnique({ where: { ano: dados.ano } })) throw new ExercicioError(409, `O exercício ${dados.ano} já existe.`);
    if (dados.baseadoEm !== null && !(await prisma.exercicio.findUnique({ where: { ano: dados.baseadoEm } })))
      throw new ExercicioError(404, `O exercício ${dados.baseadoEm} não existe.`);
    const copiados = await prisma.$transaction(
      async (tx) => {
        await tx.exercicio.create({ data: { ano: dados.ano, baseadoEm: dados.baseadoEm, criadoPor: usuario.nome } });
        return dados.baseadoEm === null ? {} : copiarCadastros(tx, dados.baseadoEm, dados.ano);
      },
      { timeout: 300_000, maxWait: 30_000 },
    );
    esquecerExercicios();
    await carregarNomesDasUnidades();
    await auditar({
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: "CRIACAO",
      entidade: "exercicio",
      entidadeId: String(dados.ano),
      depois: { ano: dados.ano, baseadoEm: dados.baseadoEm, copiados },
    });
    return { ano: dados.ano, baseadoEm: dados.baseadoEm, copiados };
  },

  /**
   * Exclui um exercício e todos os Cadastros Gerais dele: só sem competências do ano dele, sem cenários com os cadastros dele e quando
   * há outro (o SIG não fica sem exercício).
   */
  async excluir(ano: number, usuario: { id: string; nome: string }) {
    const prisma = getPrismaClient();
    const e = await prisma.exercicio.findUnique({ where: { ano } });
    if (!e) throw new ExercicioError(404, `O exercício ${ano} não existe.`);
    const [competencias, cenarios, total] = await Promise.all([
      prisma.competencia.count({ where: { ano } }),
      prisma.cenario.count({ where: { exercicio: ano } }),
      prisma.exercicio.count(),
    ]);
    if (total <= 1) throw new ExercicioError(409, `O exercício ${ano} é o único: crie outro antes de excluí-lo.`);
    if (competencias) throw new ExercicioError(409, `O exercício ${ano} tem ${competencias} ${plural(competencias, "competência", "competências")} no Fechamento Mensal: não se exclui.`);
    if (cenarios) throw new ExercicioError(409, `${cenarios} ${plural(cenarios, "cenário usa", "cenários usam")} os cadastros do exercício ${ano}: troque o exercício ${plural(cenarios, "dele", "deles")} (Configurações › Cenário › Cadastros Gerais) ou ${plural(cenarios, "exclua-o", "exclua-os")} antes de excluir o exercício.`);
    const outro = await prisma.exercicio.findFirst({ where: { baseadoEm: ano }, select: { ano: true } });
    await prisma.$transaction(
      async (tx) => {
        await apagarCadastros(tx, ano);
        // Quem foi copiado deste continua: só perde a referência.
        await tx.exercicio.updateMany({ where: { baseadoEm: ano }, data: { baseadoEm: null } });
        await tx.exercicio.delete({ where: { ano } });
      },
      { timeout: 120_000, maxWait: 30_000 },
    );
    esquecerExercicios();
    await carregarNomesDasUnidades();
    await auditar({ usuarioId: usuario.id, usuarioNome: usuario.nome, acao: "EXCLUSAO", entidade: "exercicio", entidadeId: String(ano), antes: { ano, baseadoEm: e.baseadoEm, copiadoPara: outro?.ano ?? null } });
    return { ano };
  },
};
