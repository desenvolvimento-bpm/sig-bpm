import type { Request, Response } from "express";
import { z } from "zod";

import { CODIGO_ADMINISTRADOR } from "../../services/acesso/acesso.js";
import { atualizarCenario, manterCenario, pendencias, reapurarCompetencia, refazerSubtotais } from "../../services/dre/mudancasDeAtribuicao.js";

/**
 * As Pendências das mudanças de atribuição (10/12/2026, Cadastros Gerais › Estrutura da DRE): a lista e os passos guiados — a
 * reapuração de uma competência (a fechada é reaberta e fechada de novo) e, nos cenários, o Atualizar, o Refazer Subtotais e o Manter.
 * Os erros das regras (da apuração, dos cenários e das mudanças) voltam com o status e a mensagem deles.
 */
async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    const status = (error as { status?: unknown }).status;
    if (error instanceof Error && typeof status === "number" && status >= 400 && status < 500) return response.status(status).json({ error: error.message });
    throw error;
  }
}

const usuario = (request: Request) => ({ id: request.user!.sub, nome: request.user!.nome, admin: request.user!.perfil.codigo === CODIGO_ADMINISTRADOR });

const competenciaSchema = z.object({ justificativa: z.string().trim().min(15, "A justificativa da reabertura precisa explicar o motivo (ao menos 15 caracteres).").max(500) });
const cenarioSchema = z.object({ acao: z.enum(["ATUALIZAR", "SUBTOTAIS", "MANTER"]), aplicarPadrao: z.boolean().optional() });

export const mudancasDeAtribuicaoController = {
  pendencias: (_r: Request, response: Response) => responder(response, () => pendencias()),

  async reapurarCompetencia(r: Request, response: Response) {
    const ano = Number(r.params.ano);
    const mes = Number(r.params.mes);
    const b = competenciaSchema.safeParse(r.body);
    if (!Number.isInteger(ano) || !Number.isInteger(mes) || mes < 1 || mes > 12) return response.status(400).json({ error: "Competência inválida." });
    if (!b.success) return response.status(400).json({ error: b.error.issues[0]?.message ?? "Dados inválidos" });
    return responder(response, () => reapurarCompetencia(ano, mes, b.data.justificativa, r.user!.sub));
  },

  async conduzirCenario(r: Request, response: Response) {
    const b = cenarioSchema.safeParse(r.body);
    if (!b.success) return response.status(400).json({ error: "Dados inválidos" });
    const id = String(r.params.id);
    const u = usuario(r);
    return responder(response, () =>
      b.data.acao === "ATUALIZAR" ? atualizarCenario(id, u, { aplicarPadrao: b.data.aplicarPadrao ?? true }) : b.data.acao === "SUBTOTAIS" ? refazerSubtotais(id, u) : manterCenario(id, u),
    );
  },
};
