import { Router } from "express";

import { comparativosResultadosController as c } from "../../controllers/analisesGerenciais/comparativosResultadosController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * Os Comparativos de Resultados (08/12/2026, pedido do Adão; Análises Gerenciais): montado em /comparativos-resultados. Ler a tela vê
 * os seus comparativos e os públicos (o Administrador, todos) e abre cada um; editar também cria comparativos e altera ou exclui os
 * seus (o serviço confere quem criou; o Administrador altera todos).
 */
export const comparativosResultadosRoutes = Router();
const ler = verificarPermissao("comparativos_resultados:ler");
const editar = verificarPermissao("comparativos_resultados:editar");
comparativosResultadosRoutes.get("/", autenticacao, ler, asyncHandler(c.listar));
comparativosResultadosRoutes.get("/opcoes", autenticacao, editar, asyncHandler(c.opcoes));
comparativosResultadosRoutes.post("/", autenticacao, editar, asyncHandler(c.criar));
comparativosResultadosRoutes.get("/:id", autenticacao, ler, asyncHandler(c.obter));
comparativosResultadosRoutes.put("/:id", autenticacao, editar, asyncHandler(c.alterar));
comparativosResultadosRoutes.delete("/:id", autenticacao, editar, asyncHandler(c.excluir));
comparativosResultadosRoutes.get("/:id/resultados", autenticacao, ler, asyncHandler(c.resultados));
comparativosResultadosRoutes.get("/:id/exportar", autenticacao, ler, asyncHandler(c.exportar));
// O Painel de Bordo (08/12/2026): os indicadores, uma aba por tipo, e o Exportar deles.
comparativosResultadosRoutes.get("/:id/indicadores/exportar", autenticacao, ler, asyncHandler(c.exportarIndicadores));
comparativosResultadosRoutes.get("/:id/indicadores", autenticacao, ler, asyncHandler(c.indicadores));
