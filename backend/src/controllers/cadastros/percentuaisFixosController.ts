import type { Request, Response } from "express";

import { percentuaisFixosService } from "../../services/volumes/percentuaisFixosService.js";

/** A Verificação das Regras de Rateio das chaves no exercício aberto (14/10/2026; sem vigência desde 14/12/2026, os Exercícios). */
export const percentuaisFixosController = {
  async verificacao(_request: Request, response: Response) {
    return response.json({ data: await percentuaisFixosService.verificacao() });
  },
};
