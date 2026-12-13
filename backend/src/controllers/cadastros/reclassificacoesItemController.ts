import type { Request, Response } from "express";
import { z } from "zod";

import { RegraReclassificacaoItemError, reclassificacoesItemService as s } from "../../services/reclassificacoesItem/reclassificacoesItemService.js";
import { idsDaConsulta } from "./redistribuicoesController.js";

/** As Reclassificações por Item (12/12/2026): Cadastros Gerais › Contábil › Reclassificações por Item. */
async function responder(response: Response, fn: () => Promise<unknown>, status = 200) {
  try {
    return response.status(status).json({ data: await fn() });
  } catch (error) {
    if (error instanceof RegraReclassificacaoItemError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const mes = z.string().regex(/^\d{4}-\d{2}$/);
const dadosSchema = z.object({
  nome: z.string().max(300),
  linhasDREIds: z.array(z.string().min(1)).min(1).max(200),
  linhaDREDestinoId: z.string().max(100),
  produtos: z.array(z.string().max(100)).max(5000),
  vigenciaInicio: mes,
  vigenciaFim: mes.nullable(),
  motivo: z.string().max(500).nullable(),
  ativo: z.boolean(),
});
/** As contas da DRE de origem (uma ou mais) vêm separadas por vírgula. */
const produtosSchema = z.object({ linhasDREIds: z.string().min(1).max(10000) });

export const reclassificacoesItemController = {
  listar: (_r: Request, response: Response) => responder(response, () => s.listar()),
  opcoes: (_r: Request, response: Response) => responder(response, () => s.opcoes()),
  produtos(r: Request, response: Response) {
    const q = produtosSchema.safeParse({ ...r.query });
    if (!q.success) return response.status(400).json({ error: "Escolha ao menos uma Conta da DRE de origem." });
    return responder(response, () => s.produtos(idsDaConsulta(q.data.linhasDREIds)));
  },
  criar(r: Request, response: Response) {
    const b = dadosSchema.safeParse(r.body);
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
