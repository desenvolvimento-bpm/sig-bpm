import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, writeFile } from "node:fs/promises";

import { env } from "../../../config/env.js";
import { getPrismaClient } from "../../../config/prisma.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import { logger } from "../../../utils/logger.js";
import { auditar } from "../../auditoriaService.js";
import { nomeDaUnidade } from "../../cadastros/nomesDasUnidades.js";
import { contasDosCreditos } from "../../impostos/creditosImpostosService.js";
import { caminhoDoArquivo, diretorioUploads } from "../../importacoes/arquivosImportados.js";
import { gravarCreditosDoMes, type CreditoDaConta } from "../../importacoes/impostos/processarCreditos.js";
import { FONTES_RM, linhasDoResultado } from "../../importacoes/rm/fontesRm.js";
import { gravarRetrato } from "../../importacoes/rm/retratoDoRm.js";
import { realizarConsultaSql } from "../../totvs/consultaSql.js";
import { creditosDasNotas, IMPOSTOS, type ImpostoDaNota } from "./creditosDasNotas.js";
import { rmConfigurado } from "./creditosPelaPlanilha.js";
import {
  chaveDoAproveitamento,
  completo,
  creditadoDaConta,
  estornadoDaConta,
  pendenciasDoMes,
  valoresFinais,
  type ContaDoMes,
  type Pendencias,
} from "./valoresFinais.js";

/**
 * A aba Estornos de Impostos das Listas Operacionais (16/12/2026, pedido do Adão), no lugar do arquivo "estornos do mes" da Contabilidade
 * e da importação Créditos de Impostos: busca no TOTVS RM o ICMS, o PIS e o COFINS creditados nas notas de entrada do mês, por unidade e
 * conta contábil (creditosDasNotas.ts); aplica o percentual de aproveitamento digitado na barra da tabela de cada unidade — o
 * "% Aproveitamento", o mesmo no PIS e no COFINS, e o "% ICMS" (Estornado = Creditado × (1 − aproveitamento), menos nas contas Sem
 * Estorno, que ficam com o crédito inteiro); e leva cada conta a uma conta dos Créditos de Impostos pela Conta da DRE (o De>Para,
 * guardado por conta com o Sem Estorno, nas duas unidades e nos meses seguintes). Os valores finais (valoresFinais.ts) vão para
 * `creditos_impostos` sempre que ficam completos — depois da busca, de um aproveitamento ou de uma Conta da DRE —, e o Realizado por
 * Obra, a aba Impostos dos Resultados e as Premissas os usam. Os percentuais ficam guardados por unidade e imposto (a barra grava o
 * mesmo no PIS e no COFINS).
 *
 * A busca é uma importação do tipo CREDITOS_IMPOSTOS (origem ESTORNOS_IMPOSTOS), com o retrato das linhas do RM que entram guardado como
 * o arquivo. Ela roda em segundo plano (a sentença leva perto de um minuto) e fica na memória do servidor por 1 hora.
 */

export class RegraEstornosImpostosError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** A origem no resumo das importações feitas pela aba. */
export const ORIGEM_ESTORNOS_IMPOSTOS = "ESTORNOS_IMPOSTOS";
/** O setor da aba no recorte do Alimentador: o tipo da importação dos créditos. */
export const SETOR_ESTORNOS_IMPOSTOS = "CREDITOS_IMPOSTOS";

const SENTENCA_DAS_CONTAS = { sentenca: "BPM.CONTR.009", codSistema: "C" } as const;
const TIMEOUT_DAS_NOTAS_MS = 15 * 60_000;
const TIMEOUT_DAS_CONTAS_MS = 2 * 60_000;
const VALIDADE_MS = 60 * 60_000;

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const rotulo = (ano: number, mes: number) => `${doisDigitos(mes)}/${ano}`;
const centavos = (x: number) => Math.round(x * 100) / 100;

async function competenciaDe(ano: number, mes: number) {
  const c = await getPrismaClient().competencia.findUnique({ where: { ano_mes: { ano, mes } }, select: { id: true, ano: true, mes: true, status: true } });
  if (!c) throw new RegraEstornosImpostosError(404, `A competência ${rotulo(ano, mes)} não existe.`);
  return c;
}

function exigirAberta(c: { ano: number; mes: number; status: string }) {
  if (c.status === "FECHADA") throw new RegraEstornosImpostosError(409, `A competência ${rotulo(c.ano, c.mes)} está fechada. Alterar os estornos exige reabri-la.`);
}

// ---------------------------------------------------------------------------------------------------------------- a gravação

type ContaGravada = ContaDoMes & { id: string; importacaoId: string };

const paraConta = (r: {
  id: string;
  importacaoId: string;
  unidade: number;
  contaRm: string;
  icms: unknown;
  pis: unknown;
  cofins: unknown;
  linhaDREId: string | null;
  fora: boolean;
  semEstorno: boolean;
}): ContaGravada => ({
  id: r.id,
  importacaoId: r.importacaoId,
  unidade: r.unidade,
  contaRm: r.contaRm,
  icms: Number(r.icms),
  pis: Number(r.pis),
  cofins: Number(r.cofins),
  linhaDREId: r.linhaDREId,
  fora: r.fora,
  semEstorno: r.semEstorno,
});

async function aproveitamentosDoMes(db: Prisma.TransactionClient, competenciaId: string) {
  const ps = await db.estornoImpostoAproveitamento.findMany({ where: { competenciaId }, select: { unidade: true, imposto: true, percentual: true } });
  return new Map(ps.map((p) => [chaveDoAproveitamento(p.unidade, p.imposto), Number(p.percentual)]));
}

/**
 * Grava os valores finais do mês em `creditos_impostos` quando estão completos (as importações anteriores dos créditos ficam
 * substituídas); senão, os créditos gravados ficam como estão. Devolve as pendências e se gravou.
 */
async function regravar(tx: Prisma.TransactionClient, competenciaId: string): Promise<{ gravou: boolean; pendencias: Pendencias }> {
  const contas = (await tx.estornoImpostoConta.findMany({ where: { competenciaId } })).map(paraConta);
  const aproveitamentos = await aproveitamentosDoMes(tx, competenciaId);
  const pendencias = pendenciasDoMes(contas, aproveitamentos);
  if (contas.length === 0 || !completo(pendencias)) return { gravou: false, pendencias };
  const importacaoId = contas[0].importacaoId;
  const finais = valoresFinais(contas, aproveitamentos);
  // O CreditoDaConta da importação da aba Impostos (Lista): a atribuição e a conta só valiam na leitura dela.
  const creditos: CreditoDaConta[] = finais.map((f, i) => ({ ...f, unidade: f.unidade as 1 | 2, atribuicao: "", conta: "", linhaArquivo: i + 1 }));
  await gravarCreditosDoMes(tx, competenciaId, importacaoId, creditos);
  await tx.importacao.update({ where: { id: importacaoId }, data: { linhasAceitas: creditos.length } });
  return { gravou: true, pendencias };
}

// -------------------------------------------------------------------------------------------------------------------- a busca

export type BuscaDosEstornos = {
  id: string;
  anoMes: string;
  situacao: "BUSCANDO" | "PRONTA" | "ERRO";
  andamento?: string;
  segundos: number;
  mensagem?: string;
  /** O resultado da busca pronta: as contas, as somas e se os valores finais foram gravados. */
  resultado?: { contas: number; icms: number; pis: number; cofins: number; gravou: boolean; pendencias: Pendencias };
};
type Registro = BuscaDosEstornos & { iniciadaEm: number; terminadaEm?: number };
const buscas = new Map<string, Registro>();

function limparAntigas() {
  const agora = Date.now();
  for (const [id, b] of buscas) if (b.terminadaEm && agora - b.terminadaEm > VALIDADE_MS) buscas.delete(id);
}

const situacao = (b: Registro): BuscaDosEstornos => {
  const { iniciadaEm, terminadaEm, ...resto } = b;
  return { ...resto, segundos: Math.round(((terminadaEm ?? Date.now()) - iniciadaEm) / 1000) };
};

/** O nome da importação: "TOTVS RM - Estornos de Impostos 11-2026 (16-12-2026 15h20)", no horário de Brasília. */
function nomeDaBusca(ano: number, mes: number) {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date());
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `TOTVS RM - Estornos de Impostos ${doisDigitos(mes)}-${ano} (${p("day")}-${p("month")}-${p("year")} ${p("hour")}h${p("minute")})`;
}

/** Os nomes das contas no plano de contas do RM (pelo código reduzido); sem a resposta do RM, os das Contas de Resultado do SIG. */
async function nomesDasContas(codigos: string[]): Promise<Map<string, string>> {
  const nomes = new Map<string, string>();
  try {
    const xml = await realizarConsultaSql(SENTENCA_DAS_CONTAS.sentenca, { codSistema: SENTENCA_DAS_CONTAS.codSistema, timeoutMs: TIMEOUT_DAS_CONTAS_MS });
    const procuradas = new Set(codigos);
    for (const l of linhasDoResultado(xml)) if (l.CD_REDUZIDO && procuradas.has(l.CD_REDUZIDO) && l.DESCRICAO) nomes.set(l.CD_REDUZIDO, l.DESCRICAO);
  } catch (error) {
    logger("warn", "Estornos de Impostos: o plano de contas do RM não respondeu", { motivo: error instanceof Error ? error.message : String(error) });
  }
  const faltam = codigos.filter((c) => !nomes.has(c));
  if (faltam.length) {
    const doSig = await getPrismaClient().contaResultado.findMany({ where: { reduzido: { in: faltam } }, select: { reduzido: true, descricao: true } });
    for (const c of doSig) if (c.reduzido && !nomes.has(c.reduzido)) nomes.set(c.reduzido, c.descricao);
  }
  return nomes;
}

/** Guarda o conteúdo pelo hash na pasta das importações (como o arquivo enviado). */
async function guardar(conteudo: Buffer) {
  const hash = createHash("sha256").update(conteudo).digest("hex");
  await mkdir(diretorioUploads(), { recursive: true });
  const caminho = caminhoDoArquivo(hash);
  try {
    await access(caminho);
  } catch {
    await writeFile(caminho, conteudo);
  }
  return hash;
}

async function executarBusca(busca: Registro, c: { id: string; ano: number; mes: number }, usuarioId: string) {
  const fonte = FONTES_RM.NOTAS_FISCAIS;
  const ultimoDia = new Date(Date.UTC(c.ano, c.mes, 0)).getUTCDate();
  const inicio = `01/${doisDigitos(c.mes)}/${c.ano}`;
  const fim = `${doisDigitos(ultimoDia)}/${doisDigitos(c.mes)}/${c.ano}`;
  const parametros = fonte.parametros(inicio, fim, env.TOTVS_CODCOLIGADA);
  busca.andamento = `Notas fiscais de entrada (${fonte.sentenca})`;
  const xml = await realizarConsultaSql(fonte.sentenca, { codSistema: fonte.codSistema, parametros, timeoutMs: TIMEOUT_DAS_NOTAS_MS });
  const notas = creditosDasNotas(linhasDoResultado(xml));
  if (notas.contas.length === 0) {
    throw new RegraEstornosImpostosError(400, `O TOTVS RM não trouxe nenhuma nota de entrada com ICMS, PIS ou COFINS creditado em ${rotulo(c.ano, c.mes)} (${notas.lidas} linhas lidas). Nada foi gravado.`);
  }
  busca.andamento = `Nomes das contas (${SENTENCA_DAS_CONTAS.sentenca})`;
  const nomes = await nomesDasContas([...new Set(notas.contas.map((x) => x.conta))]);

  busca.andamento = "Gravando";
  const hash = await guardar(
    gravarRetrato({
      formato: "SIG · TOTVS RM",
      versao: 1,
      competencia: `${c.ano}-${doisDigitos(c.mes)}`,
      buscadoEm: new Date().toISOString(),
      tipos: { NOTAS_FISCAIS: { sentenca: fonte.sentenca, parametros, linhas: notas.linhas, lidas: notas.lidas, fora: notas.fora } },
    }),
  );
  const somas = {
    icms: centavos(notas.contas.reduce((s, x) => s + x.icms, 0)),
    pis: centavos(notas.contas.reduce((s, x) => s + x.pis, 0)),
    cofins: centavos(notas.contas.reduce((s, x) => s + x.cofins, 0)),
  };
  const dePara = new Map(
    (await getPrismaClient().estornoImpostoDePara.findMany({ select: { contaRm: true, linhaDREId: true, fora: true, semEstorno: true } })).map((d) => [d.contaRm, d]),
  );
  const gravacao = await getPrismaClient().$transaction(
    async (tx) => {
      const atual = await tx.competencia.findUniqueOrThrow({ where: { id: c.id }, select: { status: true } });
      if (atual.status === "FECHADA") throw new RegraEstornosImpostosError(409, `A competência ${rotulo(c.ano, c.mes)} foi fechada durante a busca. Nada foi gravado.`);
      const importacao = await tx.importacao.create({
        data: {
          competenciaId: c.id,
          tipo: "CREDITOS_IMPOSTOS",
          nomeArquivo: nomeDaBusca(c.ano, c.mes),
          hashArquivo: hash,
          importadoPor: usuarioId,
          status: "CONCLUIDA",
          progresso: 100,
          linhasLidas: notas.lidas,
          linhasAceitas: 0,
          linhasRejeitadas: 0,
          linhasIgnoradas: notas.lidas - notas.linhas.length,
          relatorioErros: [],
          resumo: { origem: ORIGEM_ESTORNOS_IMPOSTOS, sentenca: fonte.sentenca, contasDoRm: notas.contas.length, itens: notas.linhas.length, ...somas, fora: notas.fora },
        },
        select: { id: true },
      });
      await tx.estornoImpostoConta.deleteMany({ where: { competenciaId: c.id } });
      await tx.estornoImpostoConta.createMany({
        data: notas.contas.map((x) => {
          const destino = dePara.get(x.conta);
          return {
            competenciaId: c.id,
            importacaoId: importacao.id,
            unidade: x.unidade,
            contaRm: x.conta,
            descricao: nomes.get(x.conta) ?? null,
            icms: x.icms,
            pis: x.pis,
            cofins: x.cofins,
            itens: x.itens,
            // Sem De>Para (a conta nova), fica pendente até o usuário escolher.
            linhaDREId: destino?.linhaDREId ?? null,
            fora: destino?.fora ?? false,
            semEstorno: destino?.semEstorno ?? false,
          };
        }),
      });
      return { importacaoId: importacao.id, ...(await regravar(tx, c.id)) };
    },
    { timeout: 120_000 },
  );
  await auditar({
    usuarioId,
    acao: "CRIACAO",
    entidade: "lista_operacional",
    entidadeId: gravacao.importacaoId,
    depois: { aba: "Estornos de Impostos", contas: notas.contas.length, ...somas, valoresFinaisGravados: gravacao.gravou },
    metadados: { competencia: rotulo(c.ano, c.mes), sentenca: fonte.sentenca },
  });
  logger("info", "Estornos de Impostos buscados no TOTVS RM", { anoMes: busca.anoMes, contas: notas.contas.length, gravou: gravacao.gravou });
  busca.resultado = { contas: notas.contas.length, ...somas, gravou: gravacao.gravou, pendencias: gravacao.pendencias };
}

// ------------------------------------------------------------------------------------------------------------------ a tela

/** Uma conta dos Créditos de Impostos, para o De>Para e a tabela dos valores gravados. */
async function destinos() {
  return (await contasDosCreditos()).map((d) => ({ id: d.id, codigo: d.codigo, descricao: d.descricao, atribuicao: d.atribuicaoDoGrupo ?? d.atribuicao }));
}

/** A importação dos créditos vigente no mês: a busca desta aba, a de um arquivo ou a carga retroativa. */
async function creditosVigentes(competenciaId: string) {
  const i = await getPrismaClient().importacao.findFirst({
    where: { competenciaId, tipo: "CREDITOS_IMPOSTOS", status: "CONCLUIDA", substituidaEm: null, creditosImpostos: { some: {} } },
    orderBy: { importadoEm: "desc" },
    select: { id: true, nomeArquivo: true, importadoEm: true, resumo: true, usuario: { select: { nome: true } } },
  });
  if (!i) return null;
  const resumo = (i.resumo ?? {}) as { origem?: string; modo?: string };
  const origem = resumo.origem === ORIGEM_ESTORNOS_IMPOSTOS ? "ESTORNOS_IMPOSTOS" : resumo.modo === "CARGA_RETROATIVA" ? "CARGA_RETROATIVA" : "IMPORTACOES";
  return { id: i.id, nomeArquivo: i.nomeArquivo, importadoEm: i.importadoEm, usuario: i.usuario?.nome ?? null, origem };
}

export const estornosImpostosService = {
  /** A aba do mês: as contas do RM da última busca, os aproveitamentos, as pendências e os créditos gravados. */
  async doMes(ano: number, mes: number) {
    const db = getPrismaClient();
    const c = await competenciaDe(ano, mes);
    const [linhas, aproveitamentos, listaDeDestinos, vigentes, gravados] = await Promise.all([
      db.estornoImpostoConta.findMany({
        where: { competenciaId: c.id },
        include: { importacao: { select: { id: true, nomeArquivo: true, importadoEm: true, usuario: { select: { nome: true } } } } },
      }),
      aproveitamentosDoMes(db, c.id),
      destinos(),
      creditosVigentes(c.id),
      db.creditoImposto.findMany({ where: { competenciaId: c.id }, select: { unidade: true, linhaDREId: true, creditado: true, estornado: true } }),
    ]);
    const contas = linhas.map(paraConta);
    const porDestino = new Map(listaDeDestinos.map((d, i) => [d.id, { ...d, ordem: i }]));
    const pendencias = pendenciasDoMes(contas, aproveitamentos);
    const busca = linhas[0]?.importacao ?? null;
    const itensGravados = gravados
      .map((g) => {
        const d = porDestino.get(g.linhaDREId);
        return {
          unidade: g.unidade,
          unidadeNome: nomeDaUnidade(g.unidade),
          linhaDREId: g.linhaDREId,
          atribuicao: d?.atribuicao ?? null,
          conta: d?.descricao ?? "",
          ordem: d?.ordem ?? 999,
          creditado: Number(g.creditado),
          estornado: Number(g.estornado),
        };
      })
      .sort((a, b) => a.unidade - b.unidade || a.ordem - b.ordem)
      .map(({ ordem: _o, ...g }) => g);
    return {
      competencia: { ano: c.ano, mes: c.mes, status: c.status },
      rmConfigurado: rmConfigurado(),
      busca: busca ? { importacaoId: busca.id, nomeArquivo: busca.nomeArquivo, buscadoEm: busca.importadoEm, usuario: busca.usuario?.nome ?? null } : null,
      contas: linhas
        .map((l, i) => {
          const conta = contas[i];
          return {
            id: l.id,
            unidade: l.unidade,
            unidadeNome: nomeDaUnidade(l.unidade),
            contaRm: l.contaRm,
            descricao: l.descricao,
            icms: conta.icms,
            pis: conta.pis,
            cofins: conta.cofins,
            creditado: creditadoDaConta(conta),
            estornado: conta.fora ? null : estornadoDaConta(conta, aproveitamentos),
            itens: l.itens,
            linhaDREId: l.linhaDREId,
            fora: l.fora,
            semEstorno: l.semEstorno,
          };
        })
        .sort((a, b) => a.unidade - b.unidade || b.creditado - a.creditado),
      aproveitamentos: [...aproveitamentos].map(([k, percentual]) => {
        const [u, imposto] = k.split("|");
        return { unidade: Number(u), imposto: imposto as ImpostoDaNota, percentual };
      }),
      pendencias,
      destinos: listaDeDestinos,
      gravados: {
        importacao: vigentes,
        /** Os gravados são os desta busca (a última gravação dos valores finais foi feita com as contas da aba). */
        daBusca: !!busca && vigentes?.id === busca.id,
        itens: itensGravados,
        total: {
          creditado: centavos(itensGravados.reduce((s, g) => s + g.creditado, 0)),
          estornado: centavos(itensGravados.reduce((s, g) => s + g.estornado, 0)),
        },
      },
    };
  },

  /**
   * As unidades com o aproveitamento por gravar no mês (16/12/2026, pedido do Adão: "as pendências (uma por tabela) devem aparecer em
   * Listas, como as pendências de Classificação"): o número amarelo da etapa Listas na barra do mês. Na competência fechada, nenhuma.
   */
  async pendencias(ano: number, mes: number) {
    const db = getPrismaClient();
    const c = await competenciaDe(ano, mes);
    if (c.status === "FECHADA") return { semAproveitamento: [] as number[] };
    const contas = (await db.estornoImpostoConta.findMany({ where: { competenciaId: c.id } })).map(paraConta);
    const p = pendenciasDoMes(contas, await aproveitamentosDoMes(db, c.id));
    return { semAproveitamento: [...new Set(p.semAproveitamento.map((a) => a.unidade))].sort((a, b) => a - b) };
  },

  /** Começa a busca no RM do mês (ou devolve a que está em andamento). */
  async buscar(ano: number, mes: number, usuarioId: string): Promise<BuscaDosEstornos> {
    limparAntigas();
    if (!rmConfigurado()) throw new RegraEstornosImpostosError(400, "O TOTVS RM não está configurado neste servidor.");
    const c = await competenciaDe(ano, mes);
    exigirAberta(c);
    const anoMes = `${ano}-${doisDigitos(mes)}`;
    const emAndamento = [...buscas.values()].find((b) => b.anoMes === anoMes && b.situacao === "BUSCANDO");
    if (emAndamento) return situacao(emAndamento);
    const busca: Registro = { id: randomUUID(), anoMes, situacao: "BUSCANDO", segundos: 0, iniciadaEm: Date.now() };
    buscas.set(busca.id, busca);
    void (async () => {
      try {
        await executarBusca(busca, c, usuarioId);
        busca.situacao = "PRONTA";
      } catch (error) {
        const motivo = error instanceof Error ? error.message : String(error);
        busca.situacao = "ERRO";
        busca.mensagem = error instanceof RegraEstornosImpostosError ? motivo : `Não foi possível buscar no TOTVS RM. ${motivo.replace(/^TOTVS RM: /, "O RM respondeu: ")}`;
        logger("warn", "Falha na busca dos Estornos de Impostos no TOTVS RM", { anoMes, motivo });
      } finally {
        busca.andamento = undefined;
        busca.terminadaEm = Date.now();
      }
    })();
    return situacao(busca);
  },

  /** A situação da busca (até 1 hora depois de terminada). */
  situacaoDaBusca(id: string, anoMes: string): BuscaDosEstornos {
    const busca = buscas.get(id);
    if (!busca || busca.anoMes !== anoMes) throw new RegraEstornosImpostosError(404, "Busca não encontrada. Busque no RM de novo.");
    return situacao(busca);
  },

  /**
   * Grava os percentuais de aproveitamento do mês (frações; null apaga) e, completos os valores, os valores finais. Devolve as
   * pendências e se gravou.
   */
  async gravarAproveitamentos(ano: number, mes: number, itens: Array<{ unidade: number; imposto: ImpostoDaNota; percentual: number | null }>, usuarioId: string) {
    const c = await competenciaDe(ano, mes);
    exigirAberta(c);
    for (const i of itens) {
      if (i.unidade !== 1 && i.unidade !== 2) throw new RegraEstornosImpostosError(400, "A unidade do aproveitamento é a Matriz ou a Filial.");
      if (!IMPOSTOS.includes(i.imposto)) throw new RegraEstornosImpostosError(400, "O imposto do aproveitamento é o ICMS, o PIS ou o COFINS.");
      if (i.percentual !== null && (i.percentual < 0 || i.percentual > 1)) throw new RegraEstornosImpostosError(400, "O aproveitamento vai de 0% a 100%.");
    }
    const db = getPrismaClient();
    const antes = [...(await aproveitamentosDoMes(db, c.id))];
    const resultado = await db.$transaction(async (tx) => {
      for (const i of itens) {
        const chave = { competenciaId_unidade_imposto: { competenciaId: c.id, unidade: i.unidade, imposto: i.imposto } };
        if (i.percentual === null) await tx.estornoImpostoAproveitamento.deleteMany({ where: { competenciaId: c.id, unidade: i.unidade, imposto: i.imposto } });
        else await tx.estornoImpostoAproveitamento.upsert({ where: chave, create: { competenciaId: c.id, unidade: i.unidade, imposto: i.imposto, percentual: i.percentual }, update: { percentual: i.percentual } });
      }
      return regravar(tx, c.id);
    });
    await auditar({
      usuarioId,
      acao: "ALTERACAO",
      entidade: "lista_operacional",
      antes: { aproveitamentos: Object.fromEntries(antes) },
      depois: { aproveitamentos: Object.fromEntries(itens.map((i) => [chaveDoAproveitamento(i.unidade, i.imposto), i.percentual])), valoresFinaisGravados: resultado.gravou },
      metadados: { aba: "Estornos de Impostos", competencia: rotulo(c.ano, c.mes) },
    });
    return resultado;
  },

  /**
   * Muda a Conta da DRE (o De>Para) de uma conta do RM: no cadastro do De>Para (vale para as duas unidades e as buscas seguintes) e
   * nas contas do mês. `linhaDREId` null: Fora dos Créditos.
   */
  async gravarDePara(ano: number, mes: number, contaRm: string, linhaDREId: string | null, usuarioId: string) {
    const c = await competenciaDe(ano, mes);
    exigirAberta(c);
    const contas = await destinos();
    const nome = (id: string | null | undefined) => (id === null ? "Fora dos Créditos" : (contas.find((d) => d.id === id)?.descricao ?? id));
    if (linhaDREId && !contas.some((d) => d.id === linhaDREId)) {
      throw new RegraEstornosImpostosError(400, "A Conta da DRE é uma conta dos Créditos de Impostos (Matérias Primas, Gastos Gerais Variáveis ou Frete e Descarga) ou Fora dos Créditos.");
    }
    const db = getPrismaClient();
    const doMes = await db.estornoImpostoConta.count({ where: { competenciaId: c.id, contaRm } });
    if (doMes === 0) throw new RegraEstornosImpostosError(404, `A conta ${contaRm} não está nos créditos buscados em ${rotulo(c.ano, c.mes)}.`);
    const antes = await db.estornoImpostoDePara.findUnique({ where: { contaRm }, select: { linhaDREId: true, fora: true } });
    const fora = linhaDREId === null;
    const semEstorno = (await db.estornoImpostoConta.findFirst({ where: { competenciaId: c.id, contaRm }, select: { semEstorno: true } }))?.semEstorno ?? false;
    const resultado = await db.$transaction(async (tx) => {
      await tx.estornoImpostoDePara.upsert({ where: { contaRm }, create: { contaRm, linhaDREId, fora, semEstorno }, update: { linhaDREId, fora } });
      await tx.estornoImpostoConta.updateMany({ where: { competenciaId: c.id, contaRm }, data: { linhaDREId, fora } });
      return regravar(tx, c.id);
    });
    await auditar({
      usuarioId,
      acao: "ALTERACAO",
      entidade: "lista_operacional",
      entidadeId: contaRm,
      antes: { dePara: antes && (antes.fora || antes.linhaDREId) ? nome(antes.fora ? null : antes.linhaDREId) : null },
      depois: { dePara: nome(linhaDREId), valoresFinaisGravados: resultado.gravou },
      metadados: { aba: "Estornos de Impostos", competencia: rotulo(c.ano, c.mes), contaRm },
    });
    return resultado;
  },

  /**
   * Marca ou desmarca o Sem Estorno de uma conta do RM (o crédito fica inteiro): no cadastro do De>Para (as duas unidades e as buscas
   * seguintes) e nas contas do mês.
   */
  async gravarSemEstorno(ano: number, mes: number, contaRm: string, semEstorno: boolean, usuarioId: string) {
    const c = await competenciaDe(ano, mes);
    exigirAberta(c);
    const db = getPrismaClient();
    const doMes = await db.estornoImpostoConta.findFirst({ where: { competenciaId: c.id, contaRm }, select: { linhaDREId: true, fora: true } });
    if (!doMes) throw new RegraEstornosImpostosError(404, `A conta ${contaRm} não está nos créditos buscados em ${rotulo(c.ano, c.mes)}.`);
    const resultado = await db.$transaction(async (tx) => {
      await tx.estornoImpostoDePara.upsert({ where: { contaRm }, create: { contaRm, linhaDREId: doMes.linhaDREId, fora: doMes.fora, semEstorno }, update: { semEstorno } });
      await tx.estornoImpostoConta.updateMany({ where: { competenciaId: c.id, contaRm }, data: { semEstorno } });
      return regravar(tx, c.id);
    });
    await auditar({
      usuarioId,
      acao: "ALTERACAO",
      entidade: "lista_operacional",
      entidadeId: contaRm,
      antes: { semEstorno: !semEstorno },
      depois: { semEstorno, valoresFinaisGravados: resultado.gravou },
      metadados: { aba: "Estornos de Impostos", competencia: rotulo(c.ano, c.mes), contaRm },
    });
    return resultado;
  },
};
