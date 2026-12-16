import { getPrismaClient } from "../../config/prisma.js";
import { departamentoDaLinha, gestaoDoCentro, ROTULO_DEPARTAMENTO } from "../acesso/recorteDepartamento.js";
import { auditar } from "../auditoriaService.js";
import { chaveDoFornecedor } from "../classificacao/regrasClassificacao.js";
import { centroForaDaContestacao, contaCabeNoCentro } from "../contestacoes/contestacoesService.js";
import { aplicarNasCompetencias } from "../reclassificacoesItem/reclassificacoesItemService.js";
import { rotuloDaVigencia, textoDoMes } from "../redistribuicoes/redistribuicoesService.js";
import { vigenciaForaDoExercicio } from "../../lib/exercicio.js";

/**
 * As Reclassificações por Contestação (14/12/2026, pedido do Adão; Cadastros Gerais › Contábil › Reclassificações por Contestação): a ação
 * Criar Reclassificação da tela Validações das Contestações de Gastos grava a regra a partir da contestação de um movimento inteiro — o
 * fornecedor, o centro de custo e a conta de resultado antigos (os do balancete), os novos e a vigência. A classificação de cada
 * competência da vigência a aplica (classificacaoService): os movimentos do fornecedor no centro e na conta antigos valem no centro novo e
 * na conta nova. Aqui, o cadastro: as listas do modal, a validação, a gravação (com a reclassificação das competências ainda não apuradas
 * da vigência) e a exclusão.
 */

export class RegraReclassificacaoContestacaoError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export type DadosDaReclassificacaoContestacao = {
  /** A contestação que originou a regra (só ao criar; a edição a mantém). */
  contestacaoId?: string | null;
  fornecedor: string;
  centroAntigoId: string;
  centroNovoId: string;
  contaAntigaId: string;
  contaNovaId: string;
  /** "AAAA-MM". */
  vigenciaInicio: string;
  /** "AAAA-MM"; nulo, sem data limite. */
  vigenciaFim: string | null;
};

const rotulo = (ano: number, mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;
const ordemDoRotulo = (a: string, b: string) => a.slice(3).localeCompare(b.slice(3)) || a.localeCompare(b);
const SEM_FIM = new Date(Date.UTC(9999, 0, 1));
/** "AAAA-MM" → o dia 1º do mês (UTC), como a classificação compara. */
function mesDe(texto: string, campo: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(texto.trim());
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw new RegraReclassificacaoContestacaoError(400, `${campo}: informe o mês e o ano.`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
}
const centroTexto = (c: { codigoRM: string | null; nomeRM: string }) => `${c.codigoRM ?? "sem código"} · ${c.nomeRM}`;
const contaTexto = (c: { reduzido: string; descricao: string }) => `${c.reduzido} · ${c.descricao}`;

const CENTRO_SEL = { select: { id: true, codigoRM: true, nomeRM: true, departamento: true, atribuicao: true } } as const;
const CONTA_SEL = { select: { id: true, reduzido: true, descricao: true, linhaDRE: { select: { codigo: true, grupo: true, grupoSigla: true, descricao: true } } } } as const;

async function ler(id: string) {
  const r = await getPrismaClient().reclassificacaoContestacao.findUnique({ where: { id } });
  if (!r) throw new RegraReclassificacaoContestacaoError(404, "Reclassificação por contestação não encontrada.");
  return r;
}
/** Para a auditoria: os campos como a tela os mostra (os meses em "AAAA-MM"). */
const paraAuditoria = (r: Awaited<ReturnType<typeof ler>>) => ({
  contestacaoId: r.contestacaoId,
  fornecedor: r.fornecedor,
  centroAntigoId: r.centroAntigoId,
  centroNovoId: r.centroNovoId,
  contaAntigaId: r.contaAntigaId,
  contaNovaId: r.contaNovaId,
  vigenciaInicio: textoDoMes(r.vigenciaInicio),
  vigenciaFim: textoDoMes(r.vigenciaFim),
});

/**
 * Valida e normaliza o que veio do modal: o fornecedor; o centro antigo com o código do RM (o do balancete); o centro novo (outro centro:
 * ativo, de um departamento da DRE e com o código de três níveis, como o novo de uma contestação); a conta antiga analítica; a conta nova
 * (outra conta: analítica, ativa e com destino na DRE) do departamento do centro novo ou do Extra-Operacional; ao menos uma mudança; a
 * vigência; e nenhuma outra regra do mesmo fornecedor, centro antigo e conta antiga no mesmo período.
 */
async function preparar(d: DadosDaReclassificacaoContestacao, id: string | null) {
  const prisma = getPrismaClient();
  const fornecedor = d.fornecedor.trim();
  if (!fornecedor) throw new RegraReclassificacaoContestacaoError(400, "Informe o fornecedor.");
  if (fornecedor.length > 300) throw new RegraReclassificacaoContestacaoError(400, "O fornecedor passa de 300 caracteres.");
  const [centros, contas] = await Promise.all([
    prisma.centroCusto.findMany({ where: { id: { in: [d.centroAntigoId, d.centroNovoId] } }, select: { id: true, ativo: true, codigoRM: true, nomeRM: true, departamento: true, exercicio: true } }),
    prisma.contaResultado.findMany({
      where: { id: { in: [d.contaAntigaId, d.contaNovaId] } },
      select: { id: true, ativo: true, reduzido: true, descricao: true, tipoConta: true, linhaDREId: true, exercicio: true, linhaDRE: { select: { codigo: true, grupoSigla: true } } },
    }),
  ]);
  const centroAntigo = centros.find((c) => c.id === d.centroAntigoId);
  const centroNovo = centros.find((c) => c.id === d.centroNovoId);
  const contaAntiga = contas.find((c) => c.id === d.contaAntigaId);
  const contaNova = contas.find((c) => c.id === d.contaNovaId);
  if (!centroAntigo) throw new RegraReclassificacaoContestacaoError(400, "Escolha o centro de custo antigo.");
  if (!centroAntigo.codigoRM?.trim()) throw new RegraReclassificacaoContestacaoError(400, `O centro de custo antigo (${centroAntigo.nomeRM}) não tem o código do RM: a regra compara o centro do Cubo Contábil pelo código.`);
  if (!centroNovo) throw new RegraReclassificacaoContestacaoError(400, "Escolha o centro de custo novo.");
  if (!contaAntiga) throw new RegraReclassificacaoContestacaoError(400, "Escolha a conta de resultado antiga.");
  if (contaAntiga.tipoConta !== "ANALITICA") throw new RegraReclassificacaoContestacaoError(400, `A conta antiga ${contaAntiga.reduzido} não é uma conta analítica (a do Cubo Contábil).`);
  if (!contaNova) throw new RegraReclassificacaoContestacaoError(400, "Escolha a conta de resultado nova.");
  if (centroNovo.id === centroAntigo.id && contaNova.id === contaAntiga.id) {
    throw new RegraReclassificacaoContestacaoError(400, "O centro de custo novo e a conta de resultado nova são os antigos: a reclassificação não mudaria nada.");
  }
  if (centroNovo.id !== centroAntigo.id) {
    if (!centroNovo.ativo) throw new RegraReclassificacaoContestacaoError(400, `O centro de custo novo ${centroTexto(centroNovo)} está inativo no cadastro.`);
    const fora = centroForaDaContestacao(centroNovo.codigoRM);
    if (fora) throw new RegraReclassificacaoContestacaoError(400, `O centro de custo novo ${centroTexto(centroNovo)} ${fora}: escolha outro centro do departamento.`);
    if (!gestaoDoCentro(centroNovo.departamento)) throw new RegraReclassificacaoContestacaoError(400, `O centro de custo novo ${centroTexto(centroNovo)} não é de um departamento da DRE.`);
  }
  if (contaNova.id !== contaAntiga.id && (!contaNova.ativo || contaNova.tipoConta !== "ANALITICA" || !contaNova.linhaDREId)) {
    throw new RegraReclassificacaoContestacaoError(400, `A conta nova ${contaNova.reduzido} não é uma conta analítica ativa com destino na DRE.`);
  }
  // A conta nova cabe no centro novo (a mesma regra da contestação): a do departamento dele ou a do Extra-Operacional.
  const departamentoDoCentro = gestaoDoCentro(centroNovo.departamento);
  if (!contaCabeNoCentro(departamentoDoCentro, contaNova.linhaDRE ? departamentoDaLinha(contaNova.linhaDRE) : null)) {
    throw new RegraReclassificacaoContestacaoError(
      400,
      contaNova.id === contaAntiga.id
        ? `A conta antiga (${contaTexto(contaAntiga)}) não é do departamento do centro de custo novo (${ROTULO_DEPARTAMENTO[departamentoDoCentro!]}) nem do Extra-Operacional: escolha a conta de resultado nova.`
        : `A conta nova ${contaTexto(contaNova)} não é do departamento do centro de custo novo (${ROTULO_DEPARTAMENTO[departamentoDoCentro!]}) nem do Extra-Operacional.`,
    );
  }
  // A vigência por mês; sem o fim, sem data limite.
  const inicio = mesDe(d.vigenciaInicio, "A Vigência (De)");
  const fim = d.vigenciaFim ? mesDe(d.vigenciaFim, "A Vigência (Até)") : null;
  if (fim && fim < inicio) throw new RegraReclassificacaoContestacaoError(400, "A Vigência (Até) é anterior à Vigência (De).");
  // O exercício da regra (14/12/2026, os Exercícios): o dos cadastros do centro antigo (o da competência da contestação); os outros
  // três cadastros e os meses da vigência são do mesmo.
  const exercicio = centroAntigo.exercicio;
  if ([centroNovo, contaAntiga, contaNova].some((x) => x.exercicio !== exercicio))
    throw new RegraReclassificacaoContestacaoError(400, `O centro de custo e a conta de resultado novos precisam ser do exercício ${exercicio}, o do centro antigo.`);
  const foraDoExercicio = vigenciaForaDoExercicio(inicio, fim, exercicio);
  if (foraDoExercicio) throw new RegraReclassificacaoContestacaoError(400, foraDoExercicio);
  // Sem sobreposição: o mesmo fornecedor (sem espaços nas pontas e sem caixa), o mesmo centro antigo e a mesma conta antiga, no mesmo período.
  const outras = await prisma.reclassificacaoContestacao.findMany({
    where: { exercicio, centroAntigoId: centroAntigo.id, contaAntigaId: contaAntiga.id, ...(id ? { id: { not: id } } : {}) },
    select: { fornecedor: true, vigenciaInicio: true, vigenciaFim: true, contestacao: { select: { numero: true } } },
  });
  const conflito = outras.find((o) => chaveDoFornecedor(o.fornecedor) === chaveDoFornecedor(fornecedor) && o.vigenciaInicio <= (fim ?? SEM_FIM) && inicio <= (o.vigenciaFim ?? SEM_FIM));
  if (conflito) {
    throw new RegraReclassificacaoContestacaoError(
      409,
      `Já há uma reclassificação por contestação${conflito.contestacao ? ` (da contestação nº ${conflito.contestacao.numero})` : ""} do fornecedor ${conflito.fornecedor}, no centro de custo ${centroTexto(centroAntigo)} e na conta ${contaTexto(contaAntiga)}, com a vigência ${rotuloDaVigencia(conflito.vigenciaInicio, conflito.vigenciaFim)}: encerre a vigência dela (Cadastros Gerais › Contábil › Reclassificações por Contestação) ou mude o período.`,
    );
  }
  return { fornecedor, centroAntigoId: centroAntigo.id, centroNovoId: centroNovo.id, contaAntigaId: contaAntiga.id, contaNovaId: contaNova.id, vigenciaInicio: inicio, vigenciaFim: fim, exercicio };
}

/**
 * A contestação de origem: tem de existir e ser de um movimento inteiro (a de itens do movimento não cria a regra). Dá o fornecedor, o
 * centro antigo (o do balancete, pelo código RM; sem ele no cadastro, o que valia ao contestar) e a conta antiga (a do balancete), que o
 * modal mostra bloqueados (pedido do Adão, 14/12/2026): a regra os tira daqui, e não do que veio da tela.
 */
async function exigirContestacaoDoMovimentoInteiro(contestacaoId: string) {
  const prisma = getPrismaClient();
  const c = await prisma.contestacao.findUnique({
    where: { id: contestacaoId },
    select: { id: true, numero: true, cliForn: true, codigoCentroCusto: true, centroAntesId: true, contaBalanceteId: true, _count: { select: { movimentos: { where: { valorMovimento: { not: null } } } } } },
  });
  if (!c) throw new RegraReclassificacaoContestacaoError(404, "Contestação não encontrada.");
  if (c._count.movimentos) throw new RegraReclassificacaoContestacaoError(400, `A contestação nº ${c.numero} é de itens do movimento: a reclassificação se cria só da contestação de um movimento inteiro.`);
  if (!c.cliForn?.trim()) throw new RegraReclassificacaoContestacaoError(400, `O movimento da contestação nº ${c.numero} não tem fornecedor: a reclassificação é do fornecedor.`);
  const centroDoBalancete = c.codigoCentroCusto ? await prisma.centroCusto.findFirst({ where: { codigoRM: c.codigoCentroCusto }, select: { id: true } }) : null;
  const centroAntigoId = centroDoBalancete?.id ?? c.centroAntesId;
  if (!centroAntigoId) throw new RegraReclassificacaoContestacaoError(400, `O centro de custo do movimento da contestação nº ${c.numero} (${c.codigoCentroCusto ?? "sem código"}) não está no cadastro.`);
  return { id: c.id, numero: c.numero, fornecedor: c.cliForn, centroAntigoId, contaAntigaId: c.contaBalanceteId };
}

export const reclassificacoesContestacaoService = {
  /**
   * A lista da aba: a contestação de origem, o fornecedor, o centro e a conta antigos e os novos, a vigência, as competências em que a
   * regra já valeu, os movimentos e o valor reclassificados nelas.
   */
  async listar() {
    const prisma = getPrismaClient();
    const [rs, usos, competencias] = await Promise.all([
      prisma.reclassificacaoContestacao.findMany({
        orderBy: [{ vigenciaInicio: "desc" }, { criadoEm: "desc" }],
        include: { contestacao: { select: { numero: true } }, centroAntigo: CENTRO_SEL, centroNovo: CENTRO_SEL, contaAntiga: CONTA_SEL, contaNova: CONTA_SEL },
      }),
      prisma.lancamentoContabil.groupBy({
        by: ["reclassificacaoContestacaoId", "competenciaId"],
        where: { reclassificacaoContestacaoId: { not: null } },
        _count: { _all: true },
        _sum: { valorMovimento: true },
      }),
      prisma.competencia.findMany({ select: { id: true, ano: true, mes: true } }),
    ]);
    const comp = new Map(competencias.map((c) => [c.id, c]));
    const centro = (c: (typeof rs)[number]["centroAntigo"]) => ({ codigoRM: c.codigoRM, nomeRM: c.nomeRM, departamento: c.departamento, atribuicao: c.atribuicao });
    const conta = (c: (typeof rs)[number]["contaAntiga"]) => ({ reduzido: c.reduzido, descricao: c.descricao, linha: c.linhaDRE ? { grupo: c.linhaDRE.grupo, descricao: c.linhaDRE.descricao } : null });
    return rs.map((r) => {
      const meus = usos.filter((u) => u.reclassificacaoContestacaoId === r.id);
      const meses = [...new Set(meus.flatMap((u) => (comp.has(u.competenciaId) ? [rotulo(comp.get(u.competenciaId)!.ano, comp.get(u.competenciaId)!.mes)] : [])))].sort(ordemDoRotulo);
      return {
        id: r.id,
        contestacaoId: r.contestacaoId,
        /** O número da contestação de origem; nulo se ela saiu. */
        numeroDaContestacao: r.contestacao?.numero ?? null,
        fornecedor: r.fornecedor,
        centroAntigoId: r.centroAntigoId,
        centroNovoId: r.centroNovoId,
        contaAntigaId: r.contaAntigaId,
        contaNovaId: r.contaNovaId,
        centroAntigo: centro(r.centroAntigo),
        centroNovo: centro(r.centroNovo),
        contaAntiga: conta(r.contaAntiga),
        contaNova: conta(r.contaNova),
        vigenciaInicio: textoDoMes(r.vigenciaInicio)!,
        vigenciaFim: textoDoMes(r.vigenciaFim),
        competencias: meses,
        /** Os movimentos reclassificados e o valor deles, em todas as competências em que a regra valeu. */
        movimentos: meus.reduce((s, u) => s + u._count._all, 0),
        valor: Math.round(meus.reduce((s, u) => s + Number(u._sum.valorMovimento ?? 0), 0) * 100) / 100,
        criadoEm: r.criadoEm,
      };
    });
  },

  /**
   * As listas do modal: os centros de custo com o código do RM (os antigos; `podeSerNovo`, os que servem de centro novo: ativos, de um
   * departamento da DRE e com o código de três níveis) e as contas analíticas (as antigas; `podeSerNova`, as ativas com destino na DRE),
   * com o departamento do recorte (a conta nova cabe no departamento do centro novo ou é do Extra-Operacional).
   */
  async opcoes() {
    const prisma = getPrismaClient();
    const [centros, contas] = await Promise.all([
      prisma.centroCusto.findMany({
        where: { codigoRM: { not: null }, OR: [{ ativo: true }, { reclassificacoesContestacaoAntigo: { some: {} } }, { reclassificacoesContestacaoNovo: { some: {} } }] },
        orderBy: { codigoRM: "asc" },
        select: { id: true, ativo: true, codigoRM: true, nomeRM: true, departamento: true, atribuicao: true, balde: true },
      }),
      prisma.contaResultado.findMany({
        where: { tipoConta: "ANALITICA", OR: [{ ativo: true }, { reclassificacoesContestacaoAntiga: { some: {} } }, { reclassificacoesContestacaoNova: { some: {} } }] },
        orderBy: { reduzido: "asc" },
        select: { id: true, ativo: true, reduzido: true, descricao: true, departamento: true, atribuicao: true, balde: true, linhaDREId: true, linhaDRE: { select: { codigo: true, grupo: true, grupoSigla: true, descricao: true } } },
      }),
    ]);
    return {
      centros: centros.map((c) => {
        const departamentoDoRecorte = gestaoDoCentro(c.departamento);
        return { ...c, departamentoDoRecorte, podeSerNovo: c.ativo && !!departamentoDoRecorte && !centroForaDaContestacao(c.codigoRM) };
      }),
      contas: contas.map(({ linhaDRE, linhaDREId, ...c }) => ({
        ...c,
        departamentoDoRecorte: linhaDRE ? departamentoDaLinha(linhaDRE) : null,
        linha: linhaDRE ? { grupo: linhaDRE.grupo, descricao: linhaDRE.descricao } : null,
        podeSerNova: c.ativo && !!linhaDREId,
      })),
    };
  },

  async criar(d: DadosDaReclassificacaoContestacao, usuarioId: string) {
    const prisma = getPrismaClient();
    const origem = d.contestacaoId ? await exigirContestacaoDoMovimentoInteiro(d.contestacaoId) : null;
    // O fornecedor, o centro antigo e a conta antiga são os da contestação (bloqueados no modal).
    const regra = await preparar(origem ? { ...d, fornecedor: origem.fornecedor, centroAntigoId: origem.centroAntigoId, contaAntigaId: origem.contaAntigaId } : d, null);
    const criada = await prisma.reclassificacaoContestacao.create({ data: { ...regra, contestacaoId: origem?.id ?? null } });
    await auditar({ usuarioId, acao: "CRIACAO", entidade: "reclassificacao_contestacao", entidadeId: criada.id, depois: paraAuditoria(criada), metadados: { fornecedor: regra.fornecedor, contestacao: origem?.numero ?? null } });
    return { id: criada.id, ...(await aplicarNasCompetencias([{ inicio: regra.vigenciaInicio, fim: regra.vigenciaFim }])) };
  },

  async atualizar(id: string, d: DadosDaReclassificacaoContestacao, usuarioId: string) {
    const prisma = getPrismaClient();
    const anterior = await ler(id);
    // O fornecedor, o centro antigo e a conta antiga não mudam na edição (os da contestação de origem).
    const regra = await preparar({ ...d, fornecedor: anterior.fornecedor, centroAntigoId: anterior.centroAntigoId, contaAntigaId: anterior.contaAntigaId }, id);
    const depois = await prisma.reclassificacaoContestacao.update({ where: { id }, data: regra });
    await auditar({ usuarioId, acao: "ALTERACAO", entidade: "reclassificacao_contestacao", entidadeId: id, antes: paraAuditoria(anterior), depois: paraAuditoria(depois), metadados: { fornecedor: regra.fornecedor } });
    // A vigência de antes e a de agora: as competências que saíram e as que entraram se reclassificam.
    return { id, ...(await aplicarNasCompetencias([{ inicio: anterior.vigenciaInicio, fim: anterior.vigenciaFim }, { inicio: regra.vigenciaInicio, fim: regra.vigenciaFim }])) };
  },

  /** A exclusão: recusada se a reclassificação já valeu numa competência apurada ou fechada (encerre a vigência). */
  async excluir(id: string, usuarioId: string) {
    const prisma = getPrismaClient();
    const anterior = await ler(id);
    const usadas = await prisma.lancamentoContabil.findMany({
      where: { reclassificacaoContestacaoId: id, competencia: { OR: [{ status: "FECHADA" }, { apuradaEm: { not: null } }] } },
      distinct: ["competenciaId"],
      select: { competencia: { select: { ano: true, mes: true } } },
    });
    if (usadas.length) {
      const meses = usadas.map((u) => rotulo(u.competencia.ano, u.competencia.mes)).sort(ordemDoRotulo);
      throw new RegraReclassificacaoContestacaoError(409, `A reclassificação já valeu na apuração de ${meses.join(", ")}: encerre a vigência (a Vigência (Até)) em vez de excluir.`);
    }
    // Os movimentos das competências ainda não apuradas perdem a marca com a regra (a chave estrangeira os solta); a classificação os refaz.
    await prisma.reclassificacaoContestacao.delete({ where: { id } });
    await auditar({ usuarioId, acao: "EXCLUSAO", entidade: "reclassificacao_contestacao", entidadeId: id, antes: paraAuditoria(anterior), metadados: { fornecedor: anterior.fornecedor } });
    return aplicarNasCompetencias([{ inicio: anterior.vigenciaInicio, fim: anterior.vigenciaFim }]);
  },
};
