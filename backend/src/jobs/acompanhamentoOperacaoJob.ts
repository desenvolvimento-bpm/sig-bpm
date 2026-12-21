import { env } from "../config/env.js";
import {
  consultaDeHojeFeita,
  consultarMesNoPlannix,
  mesesDaConsulta,
  plannixConfigurado,
} from "../services/acompanhamentoOperacao/acompanhamentoService.js";
import { diaEmBrasilia } from "../services/acompanhamentoOperacao/definicoes.js";
import { logger } from "../utils/logger.js";

/**
 * A consulta diária do Acompanhamento da Operação (18/12/2026, pedido do Adão: "todo dia às 4h"): às 4h de Brasília (07:00 UTC; o
 * Brasil não tem horário de verão desde 2019), o mês de ontem no Plannix (as quatro rotas das Listas Operacionais, uma de cada vez) e,
 * no dia 1º, também o mês que começa. Se o servidor estava parado às 4h (uma publicação, um reinício), a consulta do dia roda 1 minuto
 * depois de ele subir. Sem a chave do Plannix, ou com ACOMPANHAMENTO_CONSULTA_DAS_4H=desligada (a teste, 21/12/2026), desligada; as abas
 * consultam o Plannix ao serem abertas (consultarAoAbrir), com ou sem ela.
 */

const HORA_UTC = 4 + 3;
let timer: NodeJS.Timeout | undefined;
let rodando = false;

/** A próxima execução: hoje às 4h de Brasília, se ainda não passou; senão, amanhã. */
export function proximaExecucao(agora: Date): Date {
  const hoje = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), HORA_UTC));
  return hoje.getTime() > agora.getTime() ? hoje : new Date(hoje.getTime() + 24 * 3600_000);
}

/** Já passou das 4h de hoje, em Brasília. */
export function depoisDasQuatro(agora: Date): boolean {
  const hoje = diaEmBrasilia(agora);
  return agora.getTime() >= Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia, HORA_UTC);
}

export async function executarConsultaDoAcompanhamento(agora = new Date()): Promise<void> {
  if (rodando) return;
  rodando = true;
  try {
    for (const { ano, mes } of mesesDaConsulta(agora)) {
      const inicio = Date.now();
      const r = await consultarMesNoPlannix(ano, mes);
      const erros = r.filter((x) => x.erro);
      logger(erros.length ? "warn" : "info", `Acompanhamento da Operação: ${String(mes).padStart(2, "0")}/${ano} consultado no Plannix`, {
        pecas: Object.fromEntries(r.map((x) => [x.indicador, x.pecas])),
        ...(erros.length ? { erros: Object.fromEntries(erros.map((x) => [x.indicador, x.erro])) } : {}),
        duracaoMs: Date.now() - inicio,
      });
    }
  } catch (error) {
    logger("error", "Falha na consulta do Acompanhamento da Operação", { error: error instanceof Error ? error.message : String(error) });
  } finally {
    rodando = false;
  }
}

function agendar() {
  const ms = proximaExecucao(new Date()).getTime() - Date.now();
  timer = setTimeout(async () => {
    await executarConsultaDoAcompanhamento();
    agendar();
  }, ms);
  timer.unref();
}

/** Liga a consulta diária ao subir o servidor (fora dos testes). */
export function iniciarAcompanhamentoDaOperacao(atrasoDaRecuperacaoMs = 60_000): void {
  if (env.NODE_ENV === "test") return;
  if (!plannixConfigurado()) {
    logger("info", "Acompanhamento da Operação: sem a chave do Plannix, a consulta das 4h fica desligada");
    return;
  }
  if (env.ACOMPANHAMENTO_CONSULTA_DAS_4H === "desligada") {
    logger("info", "Acompanhamento da Operação: a consulta das 4h está desligada (ACOMPANHAMENTO_CONSULTA_DAS_4H); as abas consultam ao abrir");
    return;
  }
  agendar();
  // A consulta perdida (o servidor parado às 4h): depois das 4h, sem a de hoje, roda uma vez.
  const recuperar = setTimeout(async () => {
    try {
      const agora = new Date();
      if (depoisDasQuatro(agora) && plannixConfigurado() && !(await consultaDeHojeFeita(agora))) {
        await executarConsultaDoAcompanhamento(agora);
      }
    } catch (error) {
      logger("error", "Falha ao recuperar a consulta do Acompanhamento da Operação", { error: error instanceof Error ? error.message : String(error) });
    }
  }, atrasoDaRecuperacaoMs);
  recuperar.unref();
}

export function pararAcompanhamentoDaOperacao(): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
}
