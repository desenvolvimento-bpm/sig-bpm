import { Router } from "express";

import { rateiosController as c } from "../../controllers/rateios/rateiosController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Volumes e percentuais de rateio de uma competência: montado em /competencias/:anoMes/rateios. */
export const rateiosRoutes = Router({ mergeParams: true });
// A aba Rateios da tela Resultados do Fechamento Mensal (07/12/2026; antes, na tela Totais).
rateiosRoutes.get("/", autenticacao, verificarPermissao("dre.rateios:ler"), asyncHandler(c.consultar));
rateiosRoutes.post("/apurar", autenticacao, verificarPermissao("dre.rateios:editar"), asyncHandler(c.apurar));
