import type { Request, Response } from "express";
import { z } from "zod";

import { ExercicioError, exerciciosService as s } from "../../services/exercicios/exerciciosService.js";

/** Os Exercícios dos Cadastros Gerais (14/12/2026): a tela Exercícios, antes das telas Contábil, Controladoria e Analítico. */
async function responder(response: Response, fn: () => Promise<unknown>, status = 200) {
  try {
    return response.status(status).json({ data: await fn() });
  } catch (error) {
    if (error instanceof ExercicioError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const ano = z.number().int().min(2000).max(2999);
const novoSchema = z.object({ ano, baseadoEm: ano.nullable() });
const usuario = (r: Request) => ({ id: r.user!.sub, nome: r.user!.nome });

export const exerciciosController = {
  listar: (_r: Request, response: Response) => responder(response, () => s.listar()),
  anos: (_r: Request, response: Response) => responder(response, () => s.anos()),
  criar(r: Request, response: Response) {
    const b = novoSchema.safeParse(r.body);
    if (!b.success) return response.status(400).json({ error: "Informe o ano do exercício (quatro algarismos) e, se for o caso, o exercício de base." });
    return responder(response, () => s.criar(b.data, usuario(r)), 201);
  },
  excluir(r: Request, response: Response) {
    const a = ano.safeParse(Number(r.params.ano));
    if (!a.success) return response.status(400).json({ error: "Exercício inválido." });
    return responder(response, () => s.excluir(a.data, usuario(r)));
  },
};
