import type { Request, Response } from "express";
import { z } from "zod";

import { RegraReclassificacaoContestacaoError, reclassificacoesContestacaoService as s } from "../../services/reclassificacoesContestacao/reclassificacoesContestacaoService.js";

/** As Reclassificações por Contestação (14/12/2026): Cadastros Gerais › Contábil › Reclassificações por Contestação. */
async function responder(response: Response, fn: () => Promise<unknown>, status = 200) {
  try {
    return response.status(status).json({ data: await fn() });
  } catch (error) {
    if (error instanceof RegraReclassificacaoContestacaoError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const mes = z.string().regex(/^\d{4}-\d{2}$/);
const id = z.string().min(1).max(100);
const dadosSchema = z.object({
  fornecedor: z.string().max(300),
  centroAntigoId: id,
  centroNovoId: id,
  contaAntigaId: id,
  contaNovaId: id,
  vigenciaInicio: mes,
  vigenciaFim: mes.nullable(),
});
/** Ao criar (a ação Criar Reclassificação da tela Validações), também a contestação de origem. */
const criarSchema = dadosSchema.extend({ contestacaoId: id.nullable() });

export const reclassificacoesContestacaoController = {
  listar: (_r: Request, response: Response) => responder(response, () => s.listar()),
  opcoes: (_r: Request, response: Response) => responder(response, () => s.opcoes()),
  criar(r: Request, response: Response) {
    const b = criarSchema.safeParse(r.body);
    if (!b.success) return response.status(400).json({ error: "Dados inválidos", details: b.error.issues });
    return responder(response, () => s.criar(b.data, r.user!.sub), 201);
  },
  atualizar(r: Request, response: Response) {
    const b = dadosSchema.safeParse(r.body);
    if (!b.success) return response.status(400).json({ error: "Dados inválidos", details: b.error.issues });
    return responder(response, () => s.atualizar(String(r.params.id), b.data, r.user!.sub));
  },
  excluir: (r: Request, response: Response) => responder(response, () => s.excluir(String(r.params.id), r.user!.sub)),
};
