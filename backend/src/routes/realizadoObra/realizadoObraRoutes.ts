import { Router } from "express";

import { premissasController as premissas } from "../../controllers/realizadoObra/premissasController.js";
import { realizadoObraController as c } from "../../controllers/realizadoObra/realizadoObraController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * O Realizado por Obra (03/11/2026): montado em /realizado-por-obra. A venda é de cada usuário: quem lê os Resultados escolhe
 * a sua na lista Venda. O Painel de Bordo saiu em 03/11/2026 (pedido do Adão), até os Resultados Vendidos e a busca no RM.
 */
export const realizadoObraRoutes = Router();

const resultados = verificarPermissao("realizado_obra_resultados:ler");
realizadoObraRoutes.get("/vendas", autenticacao, resultados, asyncHandler(c.vendas));
realizadoObraRoutes.put("/venda", autenticacao, resultados, asyncHandler(c.escolher));
realizadoObraRoutes.get("/resultados", autenticacao, resultados, asyncHandler(c.resultados));
realizadoObraRoutes.get("/memoria", autenticacao, resultados, asyncHandler(c.memoria));
// A aba Fichas Técnicas dos Resultados (18/12/2026, pedido do Adão): pedida à parte, só quando a aba abre (consulta o Plannix).
realizadoObraRoutes.get("/fichas-tecnicas", autenticacao, resultados, asyncHandler(c.fichasTecnicas));
// O Painel de Bordo (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: os indicadores da venda escolhida.
// A venda é a da lista Venda dos Resultados (/vendas e /venda, com a leitura do Painel de Bordo também).
const painel = verificarPermissao("realizado_obra_painel:ler");
realizadoObraRoutes.get("/painel", autenticacao, painel, asyncHandler(c.painel));
realizadoObraRoutes.get("/painel/vendas", autenticacao, painel, asyncHandler(c.vendas));
realizadoObraRoutes.put("/painel/venda", autenticacao, painel, asyncHandler(c.escolher));

// A tela Premissas (07/12/2026, pedido do Adão): as abas Rateios por Linha e Créditos e Estornos, com a leitura da tela.
const lerPremissas = verificarPermissao("realizado_obra_premissas:ler");
realizadoObraRoutes.get("/premissas/linhas", autenticacao, lerPremissas, asyncHandler(premissas.linhas));
realizadoObraRoutes.get("/premissas/linhas/extrato", autenticacao, lerPremissas, asyncHandler(premissas.extrato));
realizadoObraRoutes.get("/premissas/exportar", autenticacao, lerPremissas, asyncHandler(premissas.exportar));
realizadoObraRoutes.get("/premissas/creditos", autenticacao, lerPremissas, asyncHandler(premissas.creditos));
