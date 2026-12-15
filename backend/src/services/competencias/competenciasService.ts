import { getPrismaClient } from "../../config/prisma.js";
import type { AbrirCompetenciaInput } from "../../schemas/competencias/abrirCompetenciaSchema.js";
import { auditar } from "../auditoriaService.js";
import { apuracaoService } from "../apuracao/apuracaoService.js";
import { TIPOS_FORA_DA_APURACAO } from "../importacoes/indicadores/leituraIndicadores.js";
import { bloqueioPorRateios, chavesSemRegra, regrasDeRateio } from "../volumes/vigenciaDosRateios.js";
import { NOME_DA_CHAVE } from "../volumes/rateiosService.js";
import { anosDosExercicios, comExercicio } from "../../lib/exercicio.js";

/** Erro de regra de negócio — vira 409 no controller, não 500. */
export class RegraCompetenciaError extends Error {}

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export const competenciasService = {
  /** Com `andamento`, cada competência traz também o andamento das etapas (tela de competências). */
  async listar(ano?: number, andamento = false) {
    const prisma = getPrismaClient();

    const competencias = await prisma.competencia.findMany({
      where: ano ? { ano } : {},
      orderBy: [{ ano: "desc" }, { mes: "desc" }],
      select: {
        id: true,
        ano: true,
        mes: true,
        status: true,
        abertaEm: true,
        apuradaEm: true,
        apuracoes: true,
        fechadaEm: true,
        usuarioAbertura: { select: { nome: true } },
        usuarioApuracao: { select: { nome: true } },
        usuarioFechamento: { select: { nome: true } },
        _count: {
          select: {
            importacoes: true,
            divergencias: { where: { status: "ABERTA" } },
            historicoReaberturas: true,
          },
        },
      },
    });

    const etapas = andamento ? await apuracaoService.andamento(competencias) : null;
    // Bola verde: o mês pede reapuração — entradas alteradas depois da apuração (a bola da etapa DRE), ou o mês
    // anterior reapurado depois dele —, ou recebeu dados importados a partir de outro mês (lote) e ainda não foi
    // apurado depois disso (também o que nunca foi apurado).
    const atrasadas = await apuracaoService.desatualizadas(competencias);
    const recebidas = await prisma.importacao.groupBy({
      by: ["competenciaId"],
      where: {
        competenciaId: { in: competencias.map((c) => c.id) },
        enviadaDe: { not: null },
        status: "CONCLUIDA",
        substituidaEm: null,
        tipo: { notIn: TIPOS_FORA_DA_APURACAO },
      },
      _max: { importadoEm: true },
    });
    const ultimaRecebida = new Map(recebidas.map((r) => [r.competenciaId, r._max.importadoEm]));
    const dadosNovos = (c: (typeof competencias)[number]) => {
      const em = ultimaRecebida.get(c.id);
      return atrasadas.has(c.id) || (!!em && (!c.apuradaEm || em > c.apuradaEm));
    };
    // Os rateios sem regra nas competências em andamento (14/10/2026; desde 14/12/2026, as regras ativas do exercício do ano de cada
    // uma): o aviso da tela. Sem o exercício do ano, o aviso diz isso.
    const anos = await anosDosExercicios();
    const regrasDoAno = new Map<number, Awaited<ReturnType<typeof regrasDeRateio>>>();
    for (const ano of new Set(competencias.filter((c) => c.status !== "FECHADA").map((c) => c.ano)))
      if (anos.includes(ano)) regrasDoAno.set(ano, await comExercicio(ano, () => regrasDeRateio()));
    const avisoDosRateios = (c: (typeof competencias)[number]) => {
      if (c.status === "FECHADA") return null;
      const regras = regrasDoAno.get(c.ano);
      if (!regras) return `sem o Exercício ${c.ano} nos Cadastros Gerais.`;
      const sem = chavesSemRegra(regras, c.ano, c.mes).map((k) => NOME_DA_CHAVE[k] ?? k);
      return sem.length ? `${sem.join(", ")} sem regra ativa no Exercício ${c.ano}.` : null;
    };
    return competencias.map((c) => ({
      ...c,
      nomeMes: MESES[c.mes - 1],
      dadosNovos: dadosNovos(c),
      avisoDosRateios: avisoDosRateios(c),
      ...(etapas ? { andamento: etapas.get(c.id) } : {}),
    }));
  },

  async anosDisponiveis() {
    const prisma = getPrismaClient();
    const anos = await prisma.competencia.groupBy({
      by: ["ano"],
      orderBy: { ano: "desc" },
    });
    return anos.map((a) => a.ano);
  },

  async abrir(input: AbrirCompetenciaInput, usuarioId: string) {
    const prisma = getPrismaClient();

    const existente = await prisma.competencia.findUnique({
      where: { ano_mes: { ano: input.ano, mes: input.mes } },
    });
    if (existente) {
      throw new RegraCompetenciaError(
        `A competência ${String(input.mes).padStart(2, "0")}/${input.ano} já existe.`,
      );
    }

    // O exercício do ano nos Cadastros Gerais (14/12/2026, os Exercícios): a competência usa os cadastros dele.
    if (!(await anosDosExercicios()).includes(input.ano))
      throw new RegraCompetenciaError(`O Exercício ${input.ano} não existe nos Cadastros Gerais: crie-o em Cadastros Gerais › Exercícios (Novo Exercício) antes de abrir a competência.`);
    // Os rateios sem regra ativa no exercício bloqueiam a abertura (14/10/2026; antes de 14/12/2026, sem regra vigente no mês).
    const bloqueio = bloqueioPorRateios(await comExercicio(input.ano, () => regrasDeRateio()), [{ ano: input.ano, mes: input.mes }], `abrir a competência ${String(input.mes).padStart(2, "0")}/${input.ano}`);
    if (bloqueio) throw new RegraCompetenciaError(bloqueio);

    const criada = await prisma.competencia.create({
      data: { ano: input.ano, mes: input.mes, abertaPor: usuarioId },
      select: { id: true, ano: true, mes: true, status: true, abertaEm: true },
    });

    await auditar({ usuarioId, acao: "ABERTURA", entidade: "competencia", entidadeId: criada.id, depois: criada, metadados: { competencia: `${String(criada.mes).padStart(2, "0")}/${criada.ano}` } });
    return { ...criada, nomeMes: MESES[criada.mes - 1] };
  },
};
