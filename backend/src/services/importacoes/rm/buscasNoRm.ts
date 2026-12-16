import { randomUUID } from "node:crypto";

import { getPrismaClient } from "../../../config/prisma.js";
import { env } from "../../../config/env.js";
import type { TipoImportacao } from "../../../generated/prisma/enums.js";
import { logger } from "../../../utils/logger.js";
import { realizarConsultaSql } from "../../totvs/consultaSql.js";
import { importacoesService, RegraImportacaoError } from "../importacoesService.js";
import { FONTES_RM, TIPOS_DO_RM, ehTipoDoRm, linhasDoResultado, type LinhaRm, type TipoDoRm } from "./fontesRm.js";
import { gravarRetrato, type ParteDoRetrato, type RetratoDoRm } from "./retratoDoRm.js";

/**
 * A busca no TOTVS RM do Fechamento Mensal (Fase 2 do SIG, 14/12/2026): roda a sentença de cada tipo no mês, guarda o
 * retrato das linhas que entram na importação (retratoDoRm.ts, como o arquivo enviado) e faz a prévia (analisarLote), com
 * as linhas do RM levadas direto aos registros do SIG (fontesRm.ts). Daí em diante é a importação de sempre: o usuário
 * confere a prévia e confirma (importarLote, pelo hash do retrato).
 *
 * Com um tipo (o Importar ou Reimportar da linha), só ele; sem tipo (o Importar Dados), todos os que vêm do RM e que o
 * usuário importa, num retrato só. Em competência fechada, só o balancete, para comparar.
 *
 * As listas levam de segundos a uns 2 minutos; o balancete, uma consulta por dia do mês (uns 6 minutos). A busca roda em
 * segundo plano e a tela acompanha pela situação. As buscas ficam na memória do servidor por 1 hora; um reinício as perde,
 * e basta buscar de novo.
 */

/** Até 15 minutos por consulta (a maior lista leva uns 2 minutos; um dia do cubo, uns 20 segundos). */
const TIMEOUT_CONSULTA_MS = 15 * 60_000;
const VALIDADE_MS = 60 * 60_000;

type Previa = Awaited<ReturnType<typeof importacoesService.analisarLote>>;

/** O que veio do RM em cada tipo: as linhas da sentença, as que entram na importação e o que ficou fora (ou o erro). */
export type ResumoDoRm = {
  tipo: TipoDoRm;
  rotulo: string;
  sentenca: string;
  /** As linhas que a sentença devolveu (no balancete, a soma dos dias). */
  linhas: number;
  /** As que entram na importação. */
  entram: number;
  fora: ParteDoRetrato["fora"];
  segundos: number;
  /** A sentença falhou: o tipo ficou fora da importação (os outros seguem). */
  erro?: string;
};

export type BuscaNoRm = {
  id: string;
  /** O tipo da busca; null no Importar Dados (todos os tipos do RM). */
  tipo: TipoImportacao | null;
  anoMes: string;
  situacao: "BUSCANDO" | "PRONTA" | "ERRO";
  /** O que está sendo buscado agora ("Balancete: dia 12 de 30"). */
  andamento?: string;
  /** Segundos desde o início (até o fim, na busca terminada). */
  segundos: number;
  mensagem?: string;
  previa?: Previa;
  rm?: ResumoDoRm[];
};

type Registro = BuscaNoRm & { iniciadaEm: number; terminadaEm?: number };
const buscas = new Map<string, Registro>();

function limparAntigas() {
  const agora = Date.now();
  for (const [id, b] of buscas) if (b.terminadaEm && agora - b.terminadaEm > VALIDADE_MS) buscas.delete(id);
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** O nome da importação: o tipo (ou "Dados do Mês"), a competência e o momento da busca (no horário de Brasília). */
function nomeDoArquivo(rotulo: string, ano: number, mes: number) {
  const agora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date());
  const p = (t: string) => agora.find((x) => x.type === t)?.value ?? "";
  return `TOTVS RM - ${rotulo} ${doisDigitos(mes)}-${ano} (${p("day")}-${p("month")}-${p("year")} ${p("hour")}h${p("minute")})`;
}

const situacao = (b: Registro): BuscaNoRm => {
  const { iniciadaEm, terminadaEm, ...resto } = b;
  return { ...resto, segundos: Math.round(((terminadaEm ?? Date.now()) - iniciadaEm) / 1000) };
};

/** Busca um tipo no RM (uma consulta, ou uma por dia): as linhas que entram na importação e o que ficou fora. */
async function buscarTipo(tipo: TipoDoRm, ano: number, mes: number, aoAndar: (texto: string) => void) {
  const fonte = FONTES_RM[tipo];
  const inicioDaBusca = Date.now();
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const inicio = `01/${doisDigitos(mes)}/${ano}`;
  const fim = `${doisDigitos(ultimoDia)}/${doisDigitos(mes)}/${ano}`;
  const periodos = fonte.porDia
    ? Array.from({ length: ultimoDia }, (_, i) => {
        const dia = `${doisDigitos(i + 1)}/${doisDigitos(mes)}/${ano}`;
        return [dia, dia] as const;
      })
    : [[inicio, fim] as const];

  const linhasRm: LinhaRm[] = [];
  const fora = new Map<string, number>();
  let lidas = 0;
  for (const [k, [de, ate]] of periodos.entries()) {
    aoAndar(fonte.porDia ? `${fonte.rotulo}: dia ${k + 1} de ${periodos.length}` : fonte.rotulo);
    const xml = await realizarConsultaSql(fonte.sentenca, {
      codSistema: fonte.codSistema,
      codColigada: fonte.codColigada,
      parametros: fonte.parametros(de, ate, env.TOTVS_CODCOLIGADA),
      timeoutMs: TIMEOUT_CONSULTA_MS,
    });
    for (const r of linhasDoResultado(xml)) {
      lidas++;
      const motivo = fonte.foraDaImportacao?.(r, inicio);
      if (motivo) fora.set(motivo, (fora.get(motivo) ?? 0) + 1);
      else linhasRm.push(r);
    }
  }
  const parte: ParteDoRetrato = {
    sentenca: fonte.sentenca,
    parametros: fonte.parametros(periodos[0][0], periodos[0][1], env.TOTVS_CODCOLIGADA),
    linhas: linhasRm,
    lidas,
    fora: [...fora].map(([motivo, linhas]) => ({ motivo, linhas })),
  };
  const resumo: ResumoDoRm = {
    tipo,
    rotulo: fonte.rotulo,
    sentenca: fonte.sentenca,
    linhas: lidas,
    entram: linhasRm.length,
    fora: parte.fora,
    segundos: Math.round((Date.now() - inicioDaBusca) / 1000),
  };
  return { parte, resumo };
}

export const buscasNoRm = {
  /** Os tipos que se buscam no RM e se o RM está configurado neste servidor (a URL, o usuário e a senha no .env). */
  disponiveis() {
    return {
      configurado: Boolean(env.TOTVS_CONSULTA_SQL_URL && env.TOTVS_USER && env.TOTVS_PASSWORD),
      tipos: TIPOS_DO_RM.map((tipo) => ({
        tipo,
        rotulo: FONTES_RM[tipo].rotulo,
        sentenca: FONTES_RM[tipo].sentenca,
        porDia: !!FONTES_RM[tipo].porDia,
        eventual: !!FONTES_RM[tipo].eventual,
      })),
    };
  },

  /**
   * Começa a busca no mês: de um tipo, ou, sem tipo, de todos os que vêm do RM e que o usuário importa (ou devolve a que já
   * está em andamento). A prévia sai em `situacao`.
   */
  async iniciar(input: { ano: number; mes: number; tipo?: TipoImportacao; alcanca: (tipo: TipoImportacao) => boolean }): Promise<BuscaNoRm> {
    limparAntigas();
    if (input.tipo && !ehTipoDoRm(input.tipo)) throw new RegraImportacaoError(400, "Este tipo de arquivo não se busca no TOTVS RM.");
    if (!this.disponiveis().configurado) throw new RegraImportacaoError(400, "O TOTVS RM não está configurado neste servidor.");
    const anoMes = `${input.ano}-${doisDigitos(input.mes)}`;
    const rotuloMes = `${doisDigitos(input.mes)}/${input.ano}`;
    const competencia = await getPrismaClient().competencia.findUnique({ where: { ano_mes: { ano: input.ano, mes: input.mes } }, select: { status: true } });
    if (!competencia) throw new RegraImportacaoError(404, `A competência ${rotuloMes} não existe. Abra-a antes de importar.`);
    const fechada = competencia.status === "FECHADA";
    // Competência fechada: só o balancete entra, para comparar com o gravado.
    if (fechada && input.tipo && input.tipo !== "BALANCETE") {
      throw new RegraImportacaoError(409, `A competência ${rotuloMes} está fechada. Importar nela exige reabri-la.`, "COMPETENCIA_FECHADA");
    }
    // No Importar Dados, os tipos de todo mês (o saldo inicial do estoque, eventual, só pela linha dele).
    const tipos = (input.tipo ? [input.tipo as TipoDoRm] : TIPOS_DO_RM.filter((t) => !FONTES_RM[t].eventual)).filter(
      (t) => input.alcanca(t) && (!fechada || t === "BALANCETE"),
    );
    if (tipos.length === 0) throw new RegraImportacaoError(400, "Nenhum dos tipos que vêm do TOTVS RM é de um setor seu.");

    const tipo = input.tipo ?? null;
    const emAndamento = [...buscas.values()].find((b) => b.anoMes === anoMes && b.tipo === tipo && b.situacao === "BUSCANDO");
    if (emAndamento) return situacao(emAndamento);

    const busca: Registro = { id: randomUUID(), tipo, anoMes, situacao: "BUSCANDO", segundos: 0, iniciadaEm: Date.now() };
    buscas.set(busca.id, busca);

    void (async () => {
      try {
        const retrato: RetratoDoRm = { formato: "SIG · TOTVS RM", versao: 1, competencia: anoMes, buscadoEm: new Date().toISOString(), tipos: {} };
        const resumos: ResumoDoRm[] = [];
        for (const t of tipos) {
          try {
            const { parte, resumo } = await buscarTipo(t, input.ano, input.mes, (texto) => (busca.andamento = texto));
            retrato.tipos[t] = parte;
            resumos.push(resumo);
            logger("info", "Busca no TOTVS RM", { tipo: t, anoMes, sentenca: resumo.sentenca, linhas: resumo.linhas, entram: resumo.entram, segundos: resumo.segundos });
          } catch (error) {
            // Com um tipo, a falha é da busca; no Importar Dados, o tipo fica fora e os outros seguem.
            if (tipos.length === 1) throw error;
            const motivo = error instanceof Error ? error.message : String(error);
            resumos.push({ tipo: t, rotulo: FONTES_RM[t].rotulo, sentenca: FONTES_RM[t].sentenca, linhas: 0, entram: 0, fora: [], segundos: 0, erro: motivo.replace(/^TOTVS RM: /, "") });
            logger("warn", "Falha na busca no TOTVS RM", { tipo: t, anoMes, sentenca: FONTES_RM[t].sentenca, motivo });
          }
        }
        if (Object.keys(retrato.tipos).length === 0) throw new Error(resumos.map((r) => `${r.rotulo}: ${r.erro}`).join("; "));
        busca.andamento = "Conferindo com o que está importado";
        const conteudo = gravarRetrato(retrato);
        busca.previa = await importacoesService.analisarLote({
          ano: input.ano,
          mes: input.mes,
          nomeArquivo: nomeDoArquivo(tipo ? FONTES_RM[tipo as TipoDoRm].rotulo : "Dados do Mês", input.ano, input.mes),
          conteudo,
          alcanca: input.alcanca,
          tipo: tipo ?? undefined,
        });
        busca.rm = resumos;
        busca.situacao = "PRONTA";
      } catch (error) {
        const motivo = error instanceof Error ? error.message : String(error);
        busca.situacao = "ERRO";
        busca.mensagem = error instanceof RegraImportacaoError ? motivo : `Não foi possível buscar no TOTVS RM. ${motivo.replace(/^TOTVS RM: /, "O RM respondeu: ")}`;
        logger("warn", "Falha na busca no TOTVS RM", { tipo, anoMes, motivo });
      } finally {
        busca.andamento = undefined;
        busca.terminadaEm = Date.now();
      }
    })();
    return situacao(busca);
  },

  /** A situação da busca (até 1 hora depois de terminada). */
  consultar(id: string, anoMes: string): BuscaNoRm {
    const busca = buscas.get(id);
    if (!busca || busca.anoMes !== anoMes) throw new RegraImportacaoError(404, "Busca não encontrada. Busque no RM de novo.");
    return situacao(busca);
  },
};
