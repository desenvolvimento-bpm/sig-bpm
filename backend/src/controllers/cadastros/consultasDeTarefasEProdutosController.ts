import type { Request, Response } from "express";

import { ConsultaDoCadastroError, produtosDoPlannix, tarefasDoRm } from "../../services/cadastros/consultasDeTarefasEProdutos.js";

/** As consultas das abas Tarefas (o TOTVS RM) e Produtos (o Plannix) de Cadastros Gerais › Controladoria (18/12/2026). */
async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    if (error instanceof ConsultaDoCadastroError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

export const consultasDeTarefasEProdutosController = {
  tarefasDoRm: (r: Request, response: Response) => responder(response, () => tarefasDoRm(String(r.query.mes ?? ""))),
  produtosDoPlannix: (r: Request, response: Response) => responder(response, () => produtosDoPlannix(String(r.query.mes ?? ""))),
};
