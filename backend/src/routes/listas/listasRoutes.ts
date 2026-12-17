import { Router } from "express";

import { estornosImpostosController as e } from "../../controllers/listas/estornosImpostosController.js";
import { listasController as c } from "../../controllers/listas/listasController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

const ler = verificarPermissao("listas_operacionais:ler");
const editar = verificarPermissao("listas_operacionais:editar");

/** Listas de uma competência: montado em /competencias/:anoMes/listas. */
export const listasDaCompetenciaRoutes = Router({ mergeParams: true });
listasDaCompetenciaRoutes.get("/indicadores/:setor", autenticacao, ler, asyncHandler(c.indicadores));
listasDaCompetenciaRoutes.post("/indicadores/:setor", autenticacao, editar, asyncHandler(c.digitarIndicador));
listasDaCompetenciaRoutes.get("/quadro-de-lotacao", autenticacao, ler, asyncHandler(c.lotacao));
// A aba Estornos de Impostos (16/12/2026): os créditos do mês buscados no TOTVS RM, os aproveitamentos e o De>Para (antes de /:tipo).
listasDaCompetenciaRoutes.get("/estornos-de-impostos", autenticacao, ler, asyncHandler(e.doMes));
listasDaCompetenciaRoutes.get("/estornos-de-impostos/pendencias", autenticacao, ler, asyncHandler(e.pendencias));
listasDaCompetenciaRoutes.post("/estornos-de-impostos/buscar", autenticacao, editar, asyncHandler(e.buscar));
listasDaCompetenciaRoutes.get("/estornos-de-impostos/buscar/:id", autenticacao, editar, asyncHandler(e.situacaoDaBusca));
listasDaCompetenciaRoutes.put("/estornos-de-impostos/aproveitamentos", autenticacao, editar, asyncHandler(e.gravarAproveitamentos));
listasDaCompetenciaRoutes.put("/estornos-de-impostos/de-para", autenticacao, editar, asyncHandler(e.gravarDePara));
listasDaCompetenciaRoutes.put("/estornos-de-impostos/sem-estorno", autenticacao, editar, asyncHandler(e.gravarSemEstorno));
listasDaCompetenciaRoutes.get("/:tipo", autenticacao, ler, asyncHandler(c.listar));
listasDaCompetenciaRoutes.post("/:tipo", autenticacao, editar, asyncHandler(c.criar));
listasDaCompetenciaRoutes.put("/:tipo/:id", autenticacao, editar, asyncHandler(c.atualizar));
listasDaCompetenciaRoutes.delete("/:tipo/:id", autenticacao, editar, asyncHandler(c.excluir));

/** Definição dos formulários: montado em /listas. */
export const listasRoutes = Router();
listasRoutes.get("/campos", autenticacao, ler, asyncHandler(c.campos));
