import type { Request, Response } from "express";
import { z } from "zod";

import { aplicarReagrupamento, planoDoReagrupamento, RegraReagrupamentoError } from "../../services/dre/reagrupamentoDaEstrutura.js";

/**
 * O arrastar que reagrupa a Estrutura da DRE (20/12/2026, base teste 3600): o plano (o que muda, para o modal) e a gravação. Os erros
 * das regras voltam com o status e a mensagem deles.
 */
async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    if (error instanceof RegraReagrupamentoError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const pedidoSchema = z.object({
  linhaId: z.string().min(1),
  alvoId: z.string().min(1),
  posicao: z.enum(["ANTES", "DEPOIS", "DENTRO"]),
});
const aplicarSchema = pedidoSchema.extend({
  atualizarClassificacoes: z.boolean().default(true),
  vazio: z.enum(["INATIVAR", "EXCLUIR"]).nullable().default(null),
});

export const reagrupamentoController = {
  async plano(r: Request, response: Response) {
    const b = pedidoSchema.safeParse(r.body);
    if (!b.success) return response.status(400).json({ error: "Dados inválidos" });
    return responder(response, () => planoDoReagrupamento(b.data));
  },

  async aplicar(r: Request, response: Response) {
    const b = aplicarSchema.safeParse(r.body);
    if (!b.success) return response.status(400).json({ error: "Dados inválidos" });
    const { atualizarClassificacoes, vazio, ...pedido } = b.data;
    return responder(response, () => aplicarReagrupamento(pedido, { atualizarClassificacoes, vazio }, r.user!.sub));
  },
};
