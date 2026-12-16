import type { Request, Response } from "express";

import { ConsultaRmError, consultarRm } from "../../services/cadastros/consultaRm.js";

/** O Consultar RM dos Centros de Custo e das Contas de Resultado (15/12/2026): as diferenças entre o SIG e o TOTVS RM. */
export async function consultaRm(request: Request, response: Response) {
  try {
    return response.json({ data: await consultarRm(String(request.params.entidade)) });
  } catch (error) {
    if (error instanceof ConsultaRmError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}
