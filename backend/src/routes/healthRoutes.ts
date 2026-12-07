import { Router } from "express";

import { VERSAO_DO_SIG } from "../config/versao.js";
import { emPublicacao } from "../middlewares/publicacao.js";
import { totvsService } from "../services/totvsService.js";

export const healthRoutes = Router();

healthRoutes.get("/", async (_request, response) => {
  const totvs = await totvsService.healthCheck();
  return response.json({
    data: {
      status: "ok",
      // A versão do SIG (o versao.json da raiz): a conferência depois de cada publicação.
      versao: VERSAO_DO_SIG,
      // O modo de publicação (21/10/2026): a faixa das telas lê daqui.
      publicacao: emPublicacao(),
      totvs,
    },
  });
});
