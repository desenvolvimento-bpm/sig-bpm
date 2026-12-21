import type { Request, Response } from "express";
import { z } from "zod";

import { semRecorte } from "../../services/acesso/acesso.js";
import { fichasTecnicasDaVenda } from "../../services/realizadoObra/fichasTecnicas.js";
import { RegraRealizadoObraError, realizadoObraService as s } from "../../services/realizadoObra/realizadoObraService.js";
import { linhasDoNegocio } from "../../services/resultadosLinha/basesDasLinhas.js";
import { ehTipoDeIndicador, TIPOS_DE_INDICADOR } from "../../services/relatorios/tiposDeIndicador.js";

async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    if (error instanceof RegraRealizadoObraError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

/** O Realizado por Obra (03/11/2026): montado em /realizado-por-obra. Cada usuário vê a venda que escolheu. */
export const realizadoObraController = {
  /** GET /vendas: as opções da lista Venda e a escolhida pelo usuário. */
  vendas(request: Request, response: Response) {
    return responder(response, () => s.vendas(request.user!.sub));
  },

  /** PUT /venda: grava a venda do usuário (a obra e a versão vendida). */
  escolher(request: Request, response: Response) {
    const corpo = z.object({ obraId: z.string().uuid(), versao: z.number().int().min(0).max(99) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Escolha a venda." });
    return responder(response, () => s.escolher(request.user!.sub, corpo.data.obraId, corpo.data.versao));
  },

  /** GET /resultados: a DRE da venda, por aba, contra o vendido; sem recorte (27/11/2026): quem lê a tela a vê inteira. */
  resultados(request: Request, response: Response) {
    return responder(response, () => s.resultados(request.user!.sub, semRecorte(request.user!.acesso)));
  },

  /**
   * GET /fichas-tecnicas: a aba Fichas Técnicas dos Resultados (18/12/2026, pedido do Adão; fichasTecnicas.ts), da venda escolhida: em
   * cada linha de produção da obra e na Montagem, o realizado de cada mês e do período e o vendido. A aba pede à parte, só quando abre
   * (a consulta ao Plannix leva alguns segundos).
   */
  fichasTecnicas(request: Request, response: Response) {
    return responder(response, async () => {
      const [r, linhas] = await Promise.all([s.resultados(request.user!.sub, semRecorte(request.user!.acesso)), linhasDoNegocio()]);
      return fichasTecnicasDaVenda(r, linhas);
    });
  },

  /** GET /painel?tipo=: os indicadores da venda (07/12/2026, o Painel de Bordo; as abas valem com a tela); sem ?tipo, todos. */
  painel(request: Request, response: Response) {
    const tipo = request.query.tipo;
    if (tipo !== undefined && !ehTipoDeIndicador(tipo)) return response.status(400).json({ error: "Tipo de indicador inválido." });
    return responder(response, () => s.painel(request.user!.sub, tipo ? [tipo] : [...TIPOS_DE_INDICADOR], semRecorte(request.user!.acesso)));
  },

  /** GET /memoria?mes=AAAAMM&aba=&codigo=: a memória de cálculo de um subtotal agrupado (a Mão de Obra e os Gastos Gerais). */
  memoria(request: Request, response: Response) {
    const q = z
      .object({ mes: z.coerce.number().int().min(202501).max(210012), aba: z.string().trim().min(1).max(60), codigo: z.string().trim().min(1).max(120) })
      .safeParse(request.query);
    if (!q.success || q.data.mes % 100 < 1 || q.data.mes % 100 > 12) return response.status(400).json({ error: "Mês, aba ou linha inválidos." });
    return responder(response, () => s.memoria(request.user!.sub, Math.floor(q.data.mes / 100), q.data.mes % 100, q.data.aba, q.data.codigo));
  },
};
