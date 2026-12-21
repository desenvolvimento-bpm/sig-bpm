import { Router } from "express";

import { acompanhamentoGastosController as c } from "../../controllers/acompanhamentoGastos/acompanhamentoGastosController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * O Acompanhamento dos Gastos (21/12/2026, pedido do Adão; Apuração dos Resultados): a tela Acompanhamento dos Gastos, com as abas
 * Departamentos e Centros de Custo. Tudo pede a leitura da tela; cada aba confere a leitura dela no controlador.
 */
export const acompanhamentoGastosRoutes = Router();

const leTela = verificarPermissao("acompanhamento_gastos:ler");

acompanhamentoGastosRoutes.get("/meses", autenticacao, leTela, asyncHandler(c.meses));
acompanhamentoGastosRoutes.get("/resultados", autenticacao, leTela, asyncHandler(c.resultados));
acompanhamentoGastosRoutes.get("/extrato", autenticacao, leTela, asyncHandler(c.extrato));
acompanhamentoGastosRoutes.get("/extrato/exportar", autenticacao, leTela, asyncHandler(c.exportarExtrato));
// O Cubo Contábil de uma conta e os itens de um movimento (21/12/2026), do extrato.
acompanhamentoGastosRoutes.get("/cubo", autenticacao, leTela, asyncHandler(c.cubo));
acompanhamentoGastosRoutes.get("/cubo/itens", autenticacao, leTela, asyncHandler(c.itens));
acompanhamentoGastosRoutes.get("/exportar", autenticacao, leTela, asyncHandler(c.exportar));
