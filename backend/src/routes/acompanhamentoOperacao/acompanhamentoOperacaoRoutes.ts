import { Router } from "express";

import { acompanhamentoOperacaoController as c } from "../../controllers/acompanhamentoOperacao/acompanhamentoOperacaoController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarAlgumaPermissao, verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * O Acompanhamento da Operação (18/12/2026, pedido do Adão; Apuração dos Resultados): as telas Produção, Serviços e Comercial. A aba e o
 * Exportar conferem a leitura da tela pedida; o Inserir Dados (as pistas) pede a edição da Produção.
 */
export const acompanhamentoOperacaoRoutes = Router();

const algumaTela = verificarAlgumaPermissao("acompanhamento_producao:ler", "acompanhamento_servicos:ler", "acompanhamento_comercial:ler");

acompanhamentoOperacaoRoutes.get("/aba", autenticacao, algumaTela, asyncHandler(c.aba));
acompanhamentoOperacaoRoutes.put("/pistas", autenticacao, verificarPermissao("acompanhamento_producao:editar"), asyncHandler(c.gravarPistas));
acompanhamentoOperacaoRoutes.get("/comparacao", autenticacao, algumaTela, asyncHandler(c.comparacao));
acompanhamentoOperacaoRoutes.get("/exportar", autenticacao, algumaTela, asyncHandler(c.exportar));
