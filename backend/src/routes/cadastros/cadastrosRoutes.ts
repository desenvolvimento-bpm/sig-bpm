import express, { Router } from "express";

import { env } from "../../config/env.js";
import { verificarAlgumaPermissao, verificarPermissao, verificarTodasAsPermissoes } from "../../middlewares/verificarPermissao.js";

import { cadastrosController } from "../../controllers/cadastros/cadastrosController.js";
import { cenariosController } from "../../controllers/cenarios/cenariosController.js";
import { exerciciosController } from "../../controllers/cadastros/exerciciosController.js";
import { percentuaisFixosController } from "../../controllers/cadastros/percentuaisFixosController.js";
import { consultasDeTarefasEProdutosController } from "../../controllers/cadastros/consultasDeTarefasEProdutosController.js";
import { redistribuicoesController } from "../../controllers/cadastros/redistribuicoesController.js";
import { reclassificacoesContestacaoController } from "../../controllers/cadastros/reclassificacoesContestacaoController.js";
import { reclassificacoesItemController } from "../../controllers/cadastros/reclassificacoesItemController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { nomesDasUnidades } from "../../services/cadastros/nomesDasUnidades.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const cadastrosRoutes = Router();

// Os Exercícios (14/12/2026, pedido do Adão): a tela Exercícios dos Cadastros Gerais (a lista, o Novo Exercício e a exclusão) e os anos,
// para as listas de escolha (o Novo Cenário, o exercício de um cenário), a qualquer usuário.
cadastrosRoutes.get("/exercicios/anos", autenticacao, asyncHandler(exerciciosController.anos));
cadastrosRoutes.get("/exercicios", autenticacao, verificarPermissao("cadastro_exercicios:ler"), asyncHandler(exerciciosController.listar));
cadastrosRoutes.post("/exercicios", autenticacao, verificarPermissao("cadastro_exercicios:editar"), asyncHandler(exerciciosController.criar));
cadastrosRoutes.delete("/exercicios/:ano", autenticacao, verificarPermissao("cadastro_exercicios:editar"), asyncHandler(exerciciosController.excluir));

// Os nomes das unidades (25/11/2026: mudam a qualquer momento), para as abas e os títulos das telas: qualquer usuário.
cadastrosRoutes.get("/unidades/nomes", autenticacao, (_req, res) => {
  res.json(nomesDasUnidades());
});

// Consulta, e a recarga a partir da planilha durante o paralelo. A edição
// registro a registro entra no Passo 25.
cadastrosRoutes.get(
  "/resumo",
  autenticacao,
  verificarAlgumaPermissao("cadastros_apuracao:ler", "cadastros_controladoria:ler"),
  asyncHandler(cadastrosController.resumo),
);

// Recarga a partir da planilha, para o período de paralelo (nas telas dos Cadastros Gerais).
cadastrosRoutes.post(
  "/recarga/previa",
  autenticacao,
  verificarTodasAsPermissoes("cadastro_contabil.centros_custo:editar", "cadastro_contabil.contas_resultado:editar", "cadastro_controladoria.estrutura_dre:editar"),
  express.raw({ type: () => true, limit: `${env.UPLOAD_MAX_MB}mb` }),
  asyncHandler(cadastrosController.recargaPrevia),
);

cadastrosRoutes.post(
  "/recarga/confirmar",
  autenticacao,
  verificarTodasAsPermissoes("cadastro_contabil.centros_custo:editar", "cadastro_contabil.contas_resultado:editar", "cadastro_controladoria.estrutura_dre:editar"),
  asyncHandler(cadastrosController.recargaConfirmar),
);

cadastrosRoutes.get(
  "/centros-custo",
  autenticacao,
  verificarPermissao("cadastros_controladoria:ler"),
  asyncHandler(cadastrosController.listarCentrosCusto),
);

cadastrosRoutes.get(
  "/contas-resultado",
  autenticacao,
  verificarPermissao("cadastros_controladoria:ler"),
  asyncHandler(cadastrosController.listarContasResultado),
);

// As Reclassificações por Conta (08/12/2026: uma aba da tela Contábil dos Cadastros Gerais).
cadastrosRoutes.get(
  "/reclassificacoes",
  autenticacao,
  verificarPermissao("cadastro_contabil.reclassificacoes_conta:ler"),
  asyncHandler(cadastrosController.listarReclassificacoes),
);

// As listas do modal das Reclassificações por Conta (08/12/2026): os centros de custo e as contas, com o que as lupas mostram.
cadastrosRoutes.get(
  "/reclassificacoes/opcoes",
  autenticacao,
  verificarPermissao("cadastro_contabil.reclassificacoes_conta:editar"),
  asyncHandler(cadastrosController.opcoesDasReclassificacoes),
);

// As reclassificações por fornecedor (13/11/2026; desde 08/12/2026, a aba Reclassificações por Fornecedor da tela Contábil).
cadastrosRoutes.get(
  "/reclassificacoes-fornecedor",
  autenticacao,
  verificarPermissao("cadastro_contabil.reclassificacoes_fornecedor:ler"),
  asyncHandler(cadastrosController.listarReclassificacoesFornecedor),
);

// As Reclassificações por Item (12/12/2026, pedido do Adão; a aba Reclassificações por Item da tela Contábil).
const reclassificacoesItemLer = verificarPermissao("cadastro_contabil.reclassificacoes_item:ler");
const reclassificacoesItemEditar = verificarPermissao("cadastro_contabil.reclassificacoes_item:editar");
cadastrosRoutes.get("/reclassificacoes-item", autenticacao, reclassificacoesItemLer, asyncHandler(reclassificacoesItemController.listar));
cadastrosRoutes.get("/reclassificacoes-item/opcoes", autenticacao, reclassificacoesItemLer, asyncHandler(reclassificacoesItemController.opcoes));
cadastrosRoutes.get("/reclassificacoes-item/produtos", autenticacao, reclassificacoesItemLer, asyncHandler(reclassificacoesItemController.produtos));
cadastrosRoutes.post("/reclassificacoes-item", autenticacao, reclassificacoesItemEditar, express.json({ limit: "2mb" }), asyncHandler(reclassificacoesItemController.criar));
cadastrosRoutes.put("/reclassificacoes-item/:id", autenticacao, reclassificacoesItemEditar, express.json({ limit: "2mb" }), asyncHandler(reclassificacoesItemController.atualizar));
cadastrosRoutes.delete("/reclassificacoes-item/:id", autenticacao, reclassificacoesItemEditar, asyncHandler(reclassificacoesItemController.excluir));

// As Reclassificações por Contestação (14/12/2026, pedido do Adão; a aba Reclassificações por Contestação da tela Contábil). O criar vem da
// ação Criar Reclassificação da tela Validações das Contestações de Gastos.
const reclassificacoesContestacaoLer = verificarPermissao("cadastro_contabil.reclassificacoes_contestacao:ler");
const reclassificacoesContestacaoEditar = verificarPermissao("cadastro_contabil.reclassificacoes_contestacao:editar");
cadastrosRoutes.get("/reclassificacoes-contestacao", autenticacao, reclassificacoesContestacaoLer, asyncHandler(reclassificacoesContestacaoController.listar));
cadastrosRoutes.get("/reclassificacoes-contestacao/opcoes", autenticacao, reclassificacoesContestacaoLer, asyncHandler(reclassificacoesContestacaoController.opcoes));
cadastrosRoutes.post("/reclassificacoes-contestacao", autenticacao, reclassificacoesContestacaoEditar, express.json(), asyncHandler(reclassificacoesContestacaoController.criar));
cadastrosRoutes.put("/reclassificacoes-contestacao/:id", autenticacao, reclassificacoesContestacaoEditar, express.json(), asyncHandler(reclassificacoesContestacaoController.atualizar));
cadastrosRoutes.delete("/reclassificacoes-contestacao/:id", autenticacao, reclassificacoesContestacaoEditar, asyncHandler(reclassificacoesContestacaoController.excluir));

cadastrosRoutes.get(
  "/precos-contrato",
  autenticacao,
  verificarPermissao("cadastros_apuracao:ler"),
  asyncHandler(cadastrosController.listarPrecosContrato),
);

cadastrosRoutes.get(
  "/linhas-dre",
  autenticacao,
  verificarPermissao("cadastros_controladoria:ler"),
  asyncHandler(cadastrosController.listarLinhasDRE),
);

// As consultas das abas Tarefas e Produtos (18/12/2026; as abas se editam pela edição genérica, /cadastros/edicao/tarefas e
// /cadastros/edicao/produtos): as tarefas das requisições e das notas fiscais do TOTVS RM num mês, e os produtos das peças do
// Plannix num mês. Só leem, para quem edita a aba.
cadastrosRoutes.get("/tarefas/consulta-rm", autenticacao, verificarPermissao("cadastro_controladoria.tarefas:editar"), asyncHandler(consultasDeTarefasEProdutosController.tarefasDoRm));
cadastrosRoutes.get("/produtos/consulta-plannix", autenticacao, verificarPermissao("cadastro_controladoria.produtos:editar"), asyncHandler(consultasDeTarefasEProdutosController.produtosDoPlannix));

// As Redistribuições de Gastos (13/11/2026; Cadastros Gerais / Controladoria): a lista, as listas do modal, os
// fornecedores da combinação (departamento e conta da DRE) e a gravação.
const redistribuicoesLer = verificarPermissao("cadastro_controladoria.redistribuicoes:ler");
const redistribuicoesEditar = verificarPermissao("cadastro_controladoria.redistribuicoes:editar");
cadastrosRoutes.get("/redistribuicoes", autenticacao, redistribuicoesLer, asyncHandler(redistribuicoesController.listar));
cadastrosRoutes.get("/redistribuicoes/opcoes", autenticacao, redistribuicoesLer, asyncHandler(redistribuicoesController.opcoes));
cadastrosRoutes.get("/redistribuicoes/fornecedores", autenticacao, redistribuicoesLer, asyncHandler(redistribuicoesController.fornecedores));
cadastrosRoutes.post("/redistribuicoes", autenticacao, redistribuicoesEditar, express.json(), asyncHandler(redistribuicoesController.criar));
cadastrosRoutes.put("/redistribuicoes/:id", autenticacao, redistribuicoesEditar, express.json(), asyncHandler(redistribuicoesController.atualizar));
cadastrosRoutes.delete("/redistribuicoes/:id", autenticacao, redistribuicoesEditar, asyncHandler(redistribuicoesController.excluir));

// A verificação das vigências (14/10/2026; na tela Regras de Rateio). Os percentuais fixos se gravam no modal da Regra de Rateio
// (02/12/2026: o tipo Fixo), pelas rotas do cadastro.
cadastrosRoutes.get("/regras-rateio/verificacao", autenticacao, verificarPermissao("cadastro_controladoria.regras_rateio:ler"), asyncHandler(percentuaisFixosController.verificacao));
