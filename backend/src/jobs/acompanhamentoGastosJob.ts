import { env } from "../config/env.js";
import { getPrismaClient } from "../config/prisma.js";
import { anoMesDe, buscarGastosDoMes, rmConfigurado } from "../services/acompanhamentoGastos/buscaDosGastos.js";
import { diaEmBrasilia } from "../services/acompanhamentoOperacao/definicoes.js";
import { logger } from "../utils/logger.js";

/**
 * A busca diária do Acompanhamento dos Gastos (21/12/2026, pedido do Adão: "buscando diretamente do RM toda manhã"): na hora de
 * ACOMPANHAMENTO_GASTOS_HORA (Brasília; o padrão, 5h), o mês de ontem no RM, do dia 1 a ontem (os lançamentos de dias passados
 * chegam ao longo do mês, então o mês inteiro se busca de novo). No dia 1º, o mês que terminou, inteiro. Se o servidor estava parado
 * na hora (uma publicação, um reinício), a busca do dia roda 2 minutos depois de ele subir. Sem o RM configurado no .env, ou com
 * "desligada", não roda.
 */

let timer: NodeJS.Timeout | undefined;
let rodando = false;

/** A hora da busca em UTC (o Brasil não tem horário de verão desde 2019), ou nula com a busca desligada. */
export function horaUtcDaBusca(valor = env.ACOMPANHAMENTO_GASTOS_HORA): number | null {
  return valor === "desligada" ? null : (Number(valor) + 3) % 24;
}

/** A próxima execução: hoje na hora da busca, se ainda não passou; senão, amanhã. */
export function proximaBusca(agora: Date, horaUtc: number): Date {
  const hoje = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), horaUtc));
  return hoje.getTime() > agora.getTime() ? hoje : new Date(hoje.getTime() + 24 * 3600_000);
}

/** A hora da busca de hoje já passou: a próxima é amanhã (em UTC, como proximaBusca). */
export const jaPassouAHora = (agora: Date, horaUtc: number) => proximaBusca(agora, horaUtc).getUTCDate() !== agora.getUTCDate();

/** O mês da busca e o último dia dela: o mês de ontem (em Brasília), até ontem. */
export function mesDaBusca(agora: Date): { ano: number; mes: number; ateDia: number } {
  const ontem = diaEmBrasilia(new Date(agora.getTime() - 24 * 3600_000));
  return { ano: ontem.ano, mes: ontem.mes, ateDia: ontem.dia };
}

export async function executarBuscaDosGastos(agora = new Date()): Promise<void> {
  if (rodando) return;
  rodando = true;
  try {
    const { ano, mes, ateDia } = mesDaBusca(agora);
    const r = await buscarGastosDoMes(ano, mes, ateDia);
    logger("info", `Acompanhamento dos Gastos: ${String(mes).padStart(2, "0")}/${ano} buscado no RM (dias 1 a ${ateDia})`, {
      movimentos: r.movimentos,
      lidas: r.lidas,
      duracaoMs: r.duracaoMs,
    });
  } catch {
    // O erro já ficou gravado na busca do mês (e no log) por buscarGastosDoMes.
  } finally {
    rodando = false;
  }
}

/** A busca de hoje já foi feita: a do mês de ontem depois da hora da busca de hoje. */
async function buscaDeHojeFeita(agora: Date, horaUtc: number) {
  const { ano, mes } = mesDaBusca(agora);
  const hoje = diaEmBrasilia(agora);
  const hora = new Date(Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia, horaUtc));
  const b = await getPrismaClient().acompanhamentoGastoBusca.findUnique({ where: { anoMes: anoMesDe(ano, mes) }, select: { buscadoEm: true } });
  return !!b?.buscadoEm && b.buscadoEm.getTime() >= Math.min(hora.getTime(), agora.getTime());
}

function agendar(horaUtc: number) {
  const ms = proximaBusca(new Date(), horaUtc).getTime() - Date.now();
  timer = setTimeout(async () => {
    await executarBuscaDosGastos();
    agendar(horaUtc);
  }, ms);
  timer.unref();
}

/** Liga a busca diária ao subir o servidor (fora dos testes). */
export function iniciarAcompanhamentoDosGastos(atrasoDaRecuperacaoMs = 120_000): void {
  if (env.NODE_ENV === "test") return;
  const horaUtc = horaUtcDaBusca();
  if (horaUtc === null) {
    logger("info", "Acompanhamento dos Gastos: a busca diária no RM está desligada (ACOMPANHAMENTO_GASTOS_HORA)");
    return;
  }
  if (!rmConfigurado()) {
    logger("info", "Acompanhamento dos Gastos: sem o RM configurado no .env, a busca diária fica desligada");
    return;
  }
  agendar(horaUtc);
  // A busca perdida (o servidor parado na hora): depois da hora de hoje, sem a busca de hoje, roda uma vez.
  const recuperar = setTimeout(async () => {
    try {
      const agora = new Date();
      if (jaPassouAHora(agora, horaUtc) && !(await buscaDeHojeFeita(agora, horaUtc))) {
        await executarBuscaDosGastos(agora);
      }
    } catch (error) {
      logger("error", "Falha ao recuperar a busca do Acompanhamento dos Gastos", { error: error instanceof Error ? error.message : String(error) });
    }
  }, atrasoDaRecuperacaoMs);
  recuperar.unref();
}

export function pararAcompanhamentoDosGastos(): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
}
