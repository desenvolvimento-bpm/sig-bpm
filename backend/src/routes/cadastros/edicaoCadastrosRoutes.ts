import { Router } from "express";

import { consultaRm } from "../../controllers/cadastros/consultaRmController.js";
import { edicaoCadastrosController as c } from "../../controllers/cadastros/edicaoCadastrosController.js";
import { mudancasDeAtribuicaoController as m } from "../../controllers/cadastros/mudancasDeAtribuicaoController.js";
import { reagrupamentoController as g } from "../../controllers/cadastros/reagrupamentoController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { AREA_DO_CADASTRO, verificarPermissao, verificarPermissaoDoCadastro } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

// Cada cadastro segue o grupo do menu dele: Cadastros da Apuração ou da Controladoria.
const ler = verificarPermissaoDoCadastro("ler");
const editar = verificarPermissaoDoCadastro("editar");

/**
 * Edição dos cadastros (Passo 25): montado em /cadastros/edicao. A entidade é
 * centros-custo, contas-resultado, reclassificacoes, estrutura-dre, unidades,
 * regras-rateio, tipos-movimento ou tabela-estacas.
 */
export const edicaoCadastrosRoutes = Router();
// As Pendências das mudanças de atribuição da Estrutura da DRE (10/12/2026), antes das rotas genéricas: a lista (quem lê a Estrutura);
// a reapuração de uma competência (quem edita a Estrutura, reabre e fecha competências e apura); e o passo de um cenário (quem edita
// a Estrutura; o serviço confere quem criou o cenário ou o Administrador).
const ESTRUTURA = AREA_DO_CADASTRO["estrutura-dre"];
edicaoCadastrosRoutes.get("/estrutura-dre/pendencias", autenticacao, verificarPermissao(`${ESTRUTURA}:ler`), asyncHandler(m.pendencias));
edicaoCadastrosRoutes.post(
  "/estrutura-dre/pendencias/competencias/:ano/:mes",
  autenticacao,
  verificarPermissao(`${ESTRUTURA}:editar`),
  verificarPermissao("competencias:editar"),
  verificarPermissao("dre:editar"),
  asyncHandler(m.reapurarCompetencia),
);
edicaoCadastrosRoutes.post("/estrutura-dre/pendencias/cenarios/:id", autenticacao, verificarPermissao(`${ESTRUTURA}:editar`), asyncHandler(m.conduzirCenario));
// O arrastar que reagrupa (20/12/2026, base teste 3600): o plano para o modal e a gravação (quem edita a Estrutura).
edicaoCadastrosRoutes.post("/estrutura-dre/reagrupar/plano", autenticacao, verificarPermissao(`${ESTRUTURA}:editar`), asyncHandler(g.plano));
edicaoCadastrosRoutes.post("/estrutura-dre/reagrupar", autenticacao, verificarPermissao(`${ESTRUTURA}:editar`), asyncHandler(g.aplicar));
edicaoCadastrosRoutes.get("/:entidade/definicao", autenticacao, ler, asyncHandler(c.definicao));
edicaoCadastrosRoutes.get("/:entidade", autenticacao, ler, asyncHandler(c.listar));
// Os valores dos itens da Metodologia e o Testar (11/11/2026): só leem (a competência fechada mais recente).
edicaoCadastrosRoutes.get("/:entidade/valores-da-metodologia", autenticacao, ler, asyncHandler(c.valoresDosItens));
edicaoCadastrosRoutes.post("/:entidade/testar", autenticacao, ler, asyncHandler(c.testar));
// O Reordenar (07/12/2026: os Indicadores, arrastando as linhas da tabela): a ordem nova dos IDs de um departamento.
edicaoCadastrosRoutes.post("/:entidade/reordenar", autenticacao, editar, asyncHandler(c.reordenar));
// O Consultar RM (15/12/2026: os Centros de Custo e as Contas de Resultado): só lê o RM, para quem edita o cadastro; antes do /:id.
edicaoCadastrosRoutes.get("/:entidade/consulta-rm", autenticacao, editar, asyncHandler(consultaRm));
edicaoCadastrosRoutes.get("/:entidade/:id", autenticacao, ler, asyncHandler(c.ler));
edicaoCadastrosRoutes.post("/:entidade", autenticacao, editar, asyncHandler(c.criar));
edicaoCadastrosRoutes.put("/:entidade/:id", autenticacao, editar, asyncHandler(c.atualizar));
edicaoCadastrosRoutes.delete("/:entidade/:id", autenticacao, editar, asyncHandler(c.excluir));
