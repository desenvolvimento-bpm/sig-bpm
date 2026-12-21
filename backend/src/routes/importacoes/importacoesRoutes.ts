import express, { Router } from "express";

import { env } from "../../config/env.js";
import { importacoesController } from "../../controllers/importacoes/importacoesController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Importações de uma competência: montado em /competencias/:anoMes/importacoes. */
export const importacoesDaCompetenciaRoutes = Router({ mergeParams: true });

importacoesDaCompetenciaRoutes.get(
  "/",
  autenticacao,
  verificarPermissao("importacao:ler"),
  asyncHandler(importacoesController.listar),
);

importacoesDaCompetenciaRoutes.post(
  "/",
  autenticacao,
  verificarPermissao("importacao:editar"),
  // Corpo cru: o arquivo inteiro, em qualquer content-type.
  express.raw({ type: () => true, limit: `${env.UPLOAD_MAX_MB}mb` }),
  asyncHandler(importacoesController.receber),
);

// Importação em lote: a prévia (o arquivo cru) e, confirmada, a importação (o hash do arquivo analisado).
importacoesDaCompetenciaRoutes.post(
  "/lote/analise",
  autenticacao,
  verificarPermissao("importacao:editar"),
  express.raw({ type: () => true, limit: `${env.UPLOAD_MAX_MB}mb` }),
  asyncHandler(importacoesController.analisarLote),
);
importacoesDaCompetenciaRoutes.post(
  "/lote/importar",
  autenticacao,
  verificarPermissao("importacao:editar"),
  express.json(),
  asyncHandler(importacoesController.importarLote),
);

// A busca no TOTVS RM (Fase 2, 14/12/2026): os tipos que se buscam, o início da busca e a situação dela (com a prévia).
importacoesDaCompetenciaRoutes.get(
  "/rm",
  autenticacao,
  verificarPermissao("importacao:editar"),
  asyncHandler(importacoesController.rmDisponivel),
);
importacoesDaCompetenciaRoutes.post(
  "/rm",
  autenticacao,
  verificarPermissao("importacao:editar"),
  express.json(),
  asyncHandler(importacoesController.buscarNoRm),
);
importacoesDaCompetenciaRoutes.get(
  "/rm/:id",
  autenticacao,
  verificarPermissao("importacao:editar"),
  asyncHandler(importacoesController.situacaoDaBuscaNoRm),
);

// A busca no Plannix (17/12/2026): os tipos que se buscam (Projetos, Produção, Expedição e Montagem), o início e a situação.
importacoesDaCompetenciaRoutes.get(
  "/plannix",
  autenticacao,
  verificarPermissao("importacao:editar"),
  asyncHandler(importacoesController.plannixDisponivel),
);
importacoesDaCompetenciaRoutes.post(
  "/plannix",
  autenticacao,
  verificarPermissao("importacao:editar"),
  express.json(),
  asyncHandler(importacoesController.buscarNoPlannix),
);
importacoesDaCompetenciaRoutes.get(
  "/plannix/:id",
  autenticacao,
  verificarPermissao("importacao:editar"),
  asyncHandler(importacoesController.situacaoDaBuscaNoPlannix),
);

/** Uma importação pelo id: montado em /importacoes. */
export const importacoesRoutes = Router();

importacoesRoutes.get(
  "/:id",
  autenticacao,
  verificarPermissao("importacao:ler"),
  asyncHandler(importacoesController.detalhar),
);
