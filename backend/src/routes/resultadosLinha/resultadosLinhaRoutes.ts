import { Router } from "express";

import { resultadosLinhaController } from "../../controllers/resultadosLinha/resultadosLinhaController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * A etapa Linhas do Fechamento Mensal (26/10/2026): montado em /competencias/:anoMes/linhas. Ler vê a conferência do mês;
 * Editar grava as linhas de uma competência fechada antes da etapa (as demais gravam na apuração).
 */
export const resultadosLinhaRoutes = Router({ mergeParams: true });

// A aba Linhas da tela Resultados do Fechamento Mensal (07/12/2026; antes, a etapa Linhas, linhas_mes).
resultadosLinhaRoutes.get("/", autenticacao, verificarPermissao("dre.linhas:ler"), asyncHandler(resultadosLinhaController.doMes));
// A lista das linhas e a DRE de uma no mês (27/10/2026), como a aba Linhas dos Resultados Empresariais.
resultadosLinhaRoutes.get("/lista", autenticacao, verificarPermissao("dre.linhas:ler"), asyncHandler(resultadosLinhaController.lista));
resultadosLinhaRoutes.get("/linha/:linhaId", autenticacao, verificarPermissao("dre.linhas:ler"), asyncHandler(resultadosLinhaController.linha));
resultadosLinhaRoutes.post("/gravar", autenticacao, verificarPermissao("dre.linhas:editar"), asyncHandler(resultadosLinhaController.gravar));
