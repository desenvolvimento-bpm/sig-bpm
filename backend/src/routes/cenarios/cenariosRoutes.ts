import express, { Router } from "express";

import { env } from "../../config/env.js";
import { cenariosController as c } from "../../controllers/cenarios/cenariosController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import type { Request } from "express";

import { abaDaVisao, verificarAlgumaPermissao, verificarIndicadoresDoCenario, verificarManuaisDoCenario, verificarPermissaoDoCenario } from "../../middlewares/verificarPermissao.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * Criação de Cenários (os sintéticos e os analíticos): montado em /cenarios. A permissão é a do tipo do cenário
 * (13/10/2026): Cenários Sintéticos (cenarios:*) ou Cenários Analíticos (cenarios_analiticos:*) — pelo cenário da rota,
 * ou, na lista e na criação, pelo tipo pedido.
 */
export const cenariosRoutes = Router();
/** A leitura do grupo do tipo (a lista na barra, o cenário aberto); as telas e as abas, cada rota com a sua (14/10/2026). */
const ler = verificarPermissaoDoCenario("ler");
const tela = (t: string, acao: "ler" | "editar" = "ler", aba?: string | ((r: Request) => string | null)) => verificarPermissaoDoCenario(acao, t, aba);
const abaDaVisaoDoCorpo = (r: Request) => abaDaVisao((r.body as { visao?: unknown } | undefined)?.visao);
const abaDaUnidade = (u: unknown) => ({ 1: "matriz", 2: "filial", 3: "servicos" })[Number(u)] ?? null;
const abaDosMensais = (r: Request) => ({ BASE: "investimentos", EXTRA: "extra" })[String((r.body as { tipo?: unknown } | undefined)?.tipo)] ?? null;
// A importação de arquivo é só dos sintéticos: um cenário novo (a lista) ou a referência de um cenário.
const editarSinteticos = verificarAlgumaPermissao("cenarios_lista:editar", "cenarios_configuracoes.referencia:editar");
cenariosRoutes.get("/", autenticacao, ler, asyncHandler(c.listar));
cenariosRoutes.post("/", autenticacao, express.json(), tela("lista", "editar"), asyncHandler(c.criar));
cenariosRoutes.post("/importar/analise", autenticacao, editarSinteticos, express.raw({ type: () => true, limit: `${env.UPLOAD_MAX_MB}mb` }), asyncHandler(c.analisar));
cenariosRoutes.post("/importar", autenticacao, editarSinteticos, express.json(), asyncHandler(c.importar));
cenariosRoutes.get("/:id", autenticacao, ler, asyncHandler(c.obter));
// As Contas do Balancete de uma conta da DRE (13/11/2026): de quem lê o cenário (Premissas / Centros de Custo e Resultados).
cenariosRoutes.get("/:id/contas-do-balancete", autenticacao, ler, asyncHandler(c.contasDoBalancete));
cenariosRoutes.patch("/:id", autenticacao, tela("configuracoes", "editar", "cenario"), express.json(), asyncHandler(c.atualizar));
// O exercício dos Cadastros Gerais do cenário (14/12/2026, o Exercício Escolhido): a prévia da troca e a troca.
cenariosRoutes.get("/:id/exercicio/previa", autenticacao, tela("configuracoes", "editar", "cenario"), asyncHandler(c.previaDoExercicio));
cenariosRoutes.put("/:id/exercicio", autenticacao, tela("configuracoes", "editar", "cenario"), express.json(), asyncHandler(c.trocarExercicio));
cenariosRoutes.delete("/:id", autenticacao, tela("configuracoes", "editar", "cenario"), asyncHandler(c.excluir));
cenariosRoutes.put("/:id/marcacao", autenticacao, tela("configuracoes", "editar", "cenario"), express.json(), asyncHandler(c.marcar));
// O Compartilhar do cenário particular (21/11/2026): os convidados a ver o cenário (quem criou ou o Administrador convida e remove).
cenariosRoutes.get("/:id/compartilhamento", autenticacao, tela("configuracoes", "ler", "cenario"), asyncHandler(c.compartilhamento));
cenariosRoutes.post("/:id/compartilhamento", autenticacao, tela("configuracoes", "editar", "cenario"), express.json(), asyncHandler(c.compartilhar));
cenariosRoutes.delete("/:id/compartilhamento/:usuarioId", autenticacao, tela("configuracoes", "editar", "cenario"), asyncHandler(c.removerCompartilhamento));
// A exportação (14/10/2026): a DRE (a aba de cada visão, conferida no controller) e os centros dos analíticos.
cenariosRoutes.get("/:id/exportar", autenticacao, tela("resultados", "ler"), asyncHandler(c.exportar));
cenariosRoutes.get("/:id/centros/exportar", autenticacao, tela("premissas", "ler", "centros"), asyncHandler(c.exportarCentros));
cenariosRoutes.get("/:id/resultados", autenticacao, tela("resultados", "ler", (r: Request) => abaDaVisao(r.query.visao ?? 0)), asyncHandler(c.resultados));
// A aba Centros de Custo dos Resultados dos analíticos (19/11/2026): os grupos e a DRE de um grupo.
// A aba Departamentos dos Resultados dos analíticos (23/11/2026), com a permissão dela.
cenariosRoutes.get("/:id/resultados/departamentos", autenticacao, tela("resultados", "ler", "departamentos"), asyncHandler(c.departamentosDosResultados));
cenariosRoutes.get("/:id/resultados/centros", autenticacao, tela("resultados", "ler", "centros"), asyncHandler(c.centrosDosResultados));
// A aba Linhas dos analíticos (07/12/2026, pedido do Adão), depois de Centros de Custo.
cenariosRoutes.get("/:id/resultados/linhas", autenticacao, tela("resultados", "ler", "linhas"), asyncHandler(c.linhasDosResultados));
cenariosRoutes.get("/:id/resultados/linhas/:linhaId", autenticacao, tela("resultados", "ler", "linhas"), asyncHandler(c.linhaDosResultados));
cenariosRoutes.get("/:id/resultados/linhas/:linhaId/composicao", autenticacao, tela("resultados", "ler", "linhas"), asyncHandler(c.composicaoDaLinha));
// A Composição do Valor nas demais abas dos Resultados (13/12/2026): a permissão da aba (a visão, departamentos ou centros).
cenariosRoutes.get("/:id/resultados/composicao", autenticacao, tela("resultados", "ler", (r: Request) => abaDaVisao(r.query.visao ?? 0)), asyncHandler(c.composicaoDoValor));
// As Regras de Rateio do cenário num mês (13/12/2026): o botão do modal Composição do Valor, em todas as abas dos Resultados.
cenariosRoutes.get("/:id/resultados/rateios", autenticacao, tela("resultados", "ler"), asyncHandler(c.regrasDeRateioDoMes));
cenariosRoutes.get("/:id/resultados/centro", autenticacao, tela("resultados", "ler", "centros"), asyncHandler(c.resultadosDoCentro));
// Os indicadores: a aba Indicadores do Painel de Bordo (o controlador deixa só as abas permitidas) ou a aba Indicadores
// Manuais (a da tela Resultados, nos sintéticos; a das Premissas, nos analíticos).
cenariosRoutes.get("/:id/indicadores", autenticacao, verificarIndicadoresDoCenario, asyncHandler(c.indicadores));
// O /painel (os cards do antigo cadastro do Painel de Bordo) e os Custos Operacionais saíram em 07/12/2026 (a Reformulação dos
// Indicadores): as abas dos tipos do Painel de Bordo leem o /indicadores, com ?tipo=; os Custos Operacionais são os indicadores de
// Precificação.
// A edição da DRE do cenário pela ferramenta (12/10/2026).
cenariosRoutes.get("/:id/edicao", autenticacao, tela("resultados", "editar", (r: Request) => abaDaVisao(r.query.visao ?? 0)), asyncHandler(c.edicao));
cenariosRoutes.put("/:id/edicao/valores", autenticacao, express.json({ limit: "2mb" }), tela("resultados", "editar", abaDaVisaoDoCorpo), asyncHandler(c.gravarValores));
cenariosRoutes.get("/:id/reajustes", autenticacao, tela("reajustes", "ler", "historico"), asyncHandler(c.reajustes));
cenariosRoutes.post("/:id/referencia/realizado", autenticacao, tela("configuracoes", "editar", "referencia"), express.json(), asyncHandler(c.referenciaRealizado));
// As realocações das movimentações fora dos padrões, na aba Referência (14/10/2026).
cenariosRoutes.put("/:id/realocacoes", autenticacao, tela("configuracoes", "editar", "referencia"), express.json(), asyncHandler(c.gravarRealocacoes));
// A referência dos sintéticos por cenários e realizados (15/10/2026).
cenariosRoutes.post("/:id/referencia/composta", autenticacao, tela("configuracoes", "editar", "referencia"), express.json(), asyncHandler(c.referenciaComposta));
// A tabela das referências dos sintéticos (18/12/2026, em Configurações / Cenário): Incluir Referência, Recarregar e Excluir.
cenariosRoutes.post("/:id/referencia/partes", autenticacao, tela("configuracoes", "editar", "referencia"), express.json(), asyncHandler(c.incluirReferencia));
cenariosRoutes.post("/:id/referencia/partes/:indice/recarregar", autenticacao, tela("configuracoes", "editar", "referencia"), asyncHandler(c.recarregarReferencia));
cenariosRoutes.delete("/:id/referencia/partes/:indice", autenticacao, tela("configuracoes", "editar", "referencia"), asyncHandler(c.excluirReferencia));
cenariosRoutes.post("/:id/referencia/cenario", autenticacao, tela("configuracoes", "editar", "referencia"), express.json(), asyncHandler(c.referenciaCenario));
// O versionamento (13/10/2026): Congelar Versão, Reabrir Versão e Criar Revisão.
// O Recalcular dos Resultados dos analíticos (14/10/2026): depois de editar uma regra de rateio (os reajustes ficam como estão).
cenariosRoutes.post("/:id/recalcular", autenticacao, tela("resultados", "editar"), asyncHandler(c.recalcular));
cenariosRoutes.post("/:id/versao", autenticacao, tela("resultados", "editar"), asyncHandler(c.congelarVersao));
cenariosRoutes.post("/:id/versao/reabrir", autenticacao, tela("resultados", "editar"), asyncHandler(c.reabrirVersao));
cenariosRoutes.post("/:id/revisao", autenticacao, tela("resultados", "editar"), asyncHandler(c.criarRevisao));
// As Linhas da DRE dos analíticos (28/12/2026): as contas que todos editam nas Premissas.
cenariosRoutes.get("/:id/linhas-dre", autenticacao, tela("configuracoes", "ler", "linhas_dre"), asyncHandler(c.linhasDaDRE));
cenariosRoutes.put("/:id/linhas-dre", autenticacao, tela("configuracoes", "editar", "linhas_dre"), express.json({ limit: "1mb" }), asyncHandler(c.gravarLinhasDaDRE));
// O comparativo com outro cenário e as justificativas (12/10/2026).
cenariosRoutes.get("/:id/comparativo", autenticacao, tela("configuracoes", "ler", "comparativo"), asyncHandler(c.comparativo));
cenariosRoutes.put("/:id/comparativo", autenticacao, tela("configuracoes", "editar", "comparativo"), express.json(), asyncHandler(c.gravarComparativo));
// Os Índices de Reajuste dos analíticos (19/10/2026): a aba Índices das Configurações; o Comparativo também os lê.
cenariosRoutes.get("/:id/indices", autenticacao, tela("configuracoes"), asyncHandler(c.indices));
cenariosRoutes.put("/:id/indices", autenticacao, tela("configuracoes", "editar", "indices"), express.json(), asyncHandler(c.gravarIndices));
cenariosRoutes.get("/:id/justificativas", autenticacao, tela("reajustes", "ler", "justificativas"), asyncHandler(c.justificativas));
cenariosRoutes.put("/:id/justificativas", autenticacao, tela("reajustes", "editar", "justificativas"), express.json(), asyncHandler(c.gravarJustificativa));
// As premissas dos cenários analíticos (13/10/2026).
cenariosRoutes.get("/:id/premissas", autenticacao, tela("premissas", "ler", (r) => abaDaUnidade(r.query.unidade)), asyncHandler(c.premissas));
// A planilha das premissas (15/10/2026): Replicar Médias / Apagar Valores, Exportar Premissas e Importar Valores; as abas, no controller.
cenariosRoutes.post("/:id/premissas/medias", autenticacao, ler, express.json(), asyncHandler(c.replicarMedias));
cenariosRoutes.get("/:id/premissas/exportar", autenticacao, ler, asyncHandler(c.exportarPremissas));
cenariosRoutes.post("/:id/premissas/importar/analise", autenticacao, ler, express.raw({ type: () => true, limit: `${env.UPLOAD_MAX_MB}mb` }), asyncHandler(c.analisarPremissas));
cenariosRoutes.post("/:id/premissas/importar", autenticacao, ler, express.json({ limit: "50mb" }), asyncHandler(c.importarPremissas));
// O Importar Resultados (27/11/2026): as premissas de uma simulação do Resultado Vendido da Ferramenta de Planejamento, pela API dela.
cenariosRoutes.post("/:id/premissas/importar/resultados-vendidos", autenticacao, ler, express.json(), asyncHandler(c.analisarResultadosVendidos));
// A Jornada pelo calendário (28/12/2026), com a permissão de editar a aba da unidade.
cenariosRoutes.put("/:id/premissas/jornada", autenticacao, express.json(), tela("premissas", "editar", (r) => abaDaUnidade((r.body as { unidade?: unknown } | undefined)?.unidade)), asyncHandler(c.gravarJornada));
cenariosRoutes.put("/:id/premissas", autenticacao, express.json({ limit: "2mb" }), tela("premissas", "editar", (r) => abaDaUnidade((r.body as { unidade?: unknown } | undefined)?.unidade)), asyncHandler(c.gravarPremissas));
// Os centros de custo dos cenários analíticos (13/10/2026).
cenariosRoutes.get("/:id/centros", autenticacao, tela("premissas", "ler", "centros"), asyncHandler(c.centros));
cenariosRoutes.get("/:id/centros/contas", autenticacao, tela("premissas", "ler", "centros"), asyncHandler(c.centro));
cenariosRoutes.put("/:id/centros", autenticacao, tela("premissas", "editar", "centros"), express.json({ limit: "2mb" }), asyncHandler(c.gravarCentro));
// Os rateios: a aba Rateios das Premissas; o aviso dos rateios sem base também aparece nas outras abas e nos Resultados.
cenariosRoutes.get("/:id/rateios", autenticacao, verificarPermissaoDoCenario("ler", "premissas"), asyncHandler(c.rateios));
// As Verificações das Premissas (20/11/2026): a lista e o De Acordo (Editar na aba).
cenariosRoutes.get("/:id/verificacoes", autenticacao, tela("premissas", "ler", "verificacoes"), asyncHandler(c.verificacoes));
cenariosRoutes.post("/:id/verificacoes/acordos", autenticacao, tela("premissas", "editar", "verificacoes"), express.json({ limit: "2mb" }), asyncHandler(c.acordarVerificacoes));
// A aba Quadro de Lotação dos cenários analíticos (09/11/2026, etapa 4 da Gestão de Colaboradores).
cenariosRoutes.get("/:id/quadro", autenticacao, tela("premissas", "ler", "quadro"), asyncHandler(c.quadro));
cenariosRoutes.put("/:id/quadro/meses", autenticacao, tela("premissas", "editar", "quadro"), express.json({ limit: "4mb" }), asyncHandler(c.gravarMesesDoQuadro));
cenariosRoutes.post("/:id/quadro/excluir", autenticacao, tela("premissas", "editar", "quadro"), express.json(), asyncHandler(c.excluirLinhasDoQuadro));
// O botão Benefícios da aba Quadro de Lotação (21/11/2026): os Benefícios Padrão das linhas e dos meses marcados.
cenariosRoutes.put("/:id/quadro/beneficios", autenticacao, tela("premissas", "editar", "quadro"), express.json({ limit: "2mb" }), asyncHandler(c.aplicarBeneficiosNoQuadro));
cenariosRoutes.post("/:id/quadro", autenticacao, tela("premissas", "editar", "quadro"), express.json(), asyncHandler(c.gravarLinhaDoQuadro));
cenariosRoutes.put("/:id/quadro/:linhaId", autenticacao, tela("premissas", "editar", "quadro"), express.json(), asyncHandler(c.gravarLinhaDoQuadro));
cenariosRoutes.delete("/:id/quadro/:linhaId", autenticacao, tela("premissas", "editar", "quadro"), asyncHandler(c.gravarLinhaDoQuadro));
// Cadastros por cenário (20/11/2026, etapa 1): as abas Unidades e Centros de Custo das Configurações dos analíticos.
cenariosRoutes.get("/:id/cadastros/unidades", autenticacao, tela("configuracoes", "ler", "unidades"), asyncHandler(c.unidadesDoCenario));
cenariosRoutes.post("/:id/cadastros/unidades", autenticacao, tela("configuracoes", "editar", "unidades"), express.json(), asyncHandler(c.gravarUnidadeDoCenario));
cenariosRoutes.put("/:id/cadastros/unidades/:unidadeId", autenticacao, tela("configuracoes", "editar", "unidades"), express.json(), asyncHandler(c.gravarUnidadeDoCenario));
cenariosRoutes.delete("/:id/cadastros/unidades/:unidadeId", autenticacao, tela("configuracoes", "editar", "unidades"), asyncHandler(c.excluirUnidadeDoCenario));
// A aba Benefícios Padrão (21/11/2026): o cadastro dos benefícios do cenário (o Valor Mensal por colaborador).
cenariosRoutes.get("/:id/cadastros/beneficios", autenticacao, tela("configuracoes", "ler", "beneficios"), asyncHandler(c.beneficiosDoCenario));
cenariosRoutes.post("/:id/cadastros/beneficios", autenticacao, tela("configuracoes", "editar", "beneficios"), express.json(), asyncHandler(c.gravarBeneficioDoCenario));
cenariosRoutes.put("/:id/cadastros/beneficios/:beneficioId", autenticacao, tela("configuracoes", "editar", "beneficios"), express.json(), asyncHandler(c.gravarBeneficioDoCenario));
cenariosRoutes.delete("/:id/cadastros/beneficios/:beneficioId", autenticacao, tela("configuracoes", "editar", "beneficios"), asyncHandler(c.excluirBeneficioDoCenario));
// A aba Regras de Rateio (21/11/2026): a cópia das regras de rateio com que o cenário calcula; desde 03/12/2026, no modelo das
// Regras de Rateio unificadas (o modal da aba dos Cadastros Gerais: a regra lida em GET /:regraId).
cenariosRoutes.get("/:id/cadastros/regras", autenticacao, tela("configuracoes", "ler", "regras_rateio"), asyncHandler(c.regrasDoCenario));
cenariosRoutes.get("/:id/cadastros/regras/:regraId", autenticacao, tela("configuracoes", "ler", "regras_rateio"), asyncHandler(c.regraDoCenario));
cenariosRoutes.post("/:id/cadastros/regras", autenticacao, tela("configuracoes", "editar", "regras_rateio"), express.json({ limit: "1mb" }), asyncHandler(c.gravarRegraDoCenario));
cenariosRoutes.put("/:id/cadastros/regras/:regraId", autenticacao, tela("configuracoes", "editar", "regras_rateio"), express.json({ limit: "1mb" }), asyncHandler(c.gravarRegraDoCenario));
cenariosRoutes.delete("/:id/cadastros/regras/:regraId", autenticacao, tela("configuracoes", "editar", "regras_rateio"), asyncHandler(c.excluirRegraDoCenario));
cenariosRoutes.get("/:id/cadastros/centros", autenticacao, tela("configuracoes", "ler", "centros_custo"), asyncHandler(c.centrosDoCadastroDoCenario));
cenariosRoutes.post("/:id/cadastros/centros", autenticacao, tela("configuracoes", "editar", "centros_custo"), express.json(), asyncHandler(c.gravarCentroDoCadastroDoCenario));
cenariosRoutes.post("/:id/cadastros/centros/renomear-grupo", autenticacao, tela("configuracoes", "editar", "centros_custo"), express.json(), asyncHandler(c.renomearGrupoDoCenario));
cenariosRoutes.put("/:id/cadastros/centros/:centroId", autenticacao, tela("configuracoes", "editar", "centros_custo"), express.json(), asyncHandler(c.gravarCentroDoCadastroDoCenario));
cenariosRoutes.delete("/:id/cadastros/centros/:centroId", autenticacao, tela("configuracoes", "editar", "centros_custo"), asyncHandler(c.excluirCentroDoCadastroDoCenario));
cenariosRoutes.post("/:id/cadastros/trazer-novos", autenticacao, tela("configuracoes", "editar", "centros_custo"), asyncHandler(c.trazerNovosDosCadastrosDoCenario));
// Cadastros por cenário, etapa 2 (20/11/2026): Departamentos e Redistribuições de Gastos.
cenariosRoutes.get("/:id/cadastros/departamentos", autenticacao, tela("configuracoes", "ler", "departamentos"), asyncHandler(c.departamentosDoCenario));
cenariosRoutes.post("/:id/cadastros/departamentos", autenticacao, tela("configuracoes", "editar", "departamentos"), express.json(), asyncHandler(c.gravarDepartamentoDoCenario));
cenariosRoutes.put("/:id/cadastros/departamentos/:departamentoId", autenticacao, tela("configuracoes", "editar", "departamentos"), express.json(), asyncHandler(c.gravarDepartamentoDoCenario));
cenariosRoutes.delete("/:id/cadastros/departamentos/:departamentoId", autenticacao, tela("configuracoes", "editar", "departamentos"), asyncHandler(c.excluirDepartamentoDoCenario));
cenariosRoutes.get("/:id/cadastros/redistribuicoes", autenticacao, tela("configuracoes", "ler", "redistribuicoes"), asyncHandler(c.redistribuicoesDoCenario));
cenariosRoutes.get("/:id/cadastros/redistribuicoes/fornecedores", autenticacao, tela("configuracoes", "ler", "redistribuicoes"), asyncHandler(c.fornecedoresDaRedistribuicaoDoCenario));
cenariosRoutes.post("/:id/cadastros/redistribuicoes", autenticacao, tela("configuracoes", "editar", "redistribuicoes"), express.json({ limit: "2mb" }), asyncHandler(c.gravarRedistribuicaoDoCenario));
cenariosRoutes.put("/:id/cadastros/redistribuicoes/:redistribuicaoId", autenticacao, tela("configuracoes", "editar", "redistribuicoes"), express.json({ limit: "2mb" }), asyncHandler(c.gravarRedistribuicaoDoCenario));
cenariosRoutes.delete("/:id/cadastros/redistribuicoes/:redistribuicaoId", autenticacao, tela("configuracoes", "editar", "redistribuicoes"), asyncHandler(c.excluirRedistribuicaoDoCenario));
// Os Índices de Reajuste dos analíticos (11/11/2026; 21/11/2026: com as combinações, na aba Comparativo e Reajustes das Configurações).
cenariosRoutes.get("/:id/premissas/reajustes", autenticacao, tela("configuracoes", "ler", "reajustes"), asyncHandler(c.reajustesDasPremissas));
cenariosRoutes.put("/:id/premissas/reajustes/indices", autenticacao, tela("configuracoes", "editar", "reajustes"), express.json(), asyncHandler(c.gravarIndicesDosReajustes));
// A caixa Aplicar ao Recalcular (27/11/2026: em Configurações / Comparativo e Reajustes, com a permissão dos Índices de Reajuste).
cenariosRoutes.put("/:id/premissas/reajustes/aplicados", autenticacao, tela("configuracoes", "editar", "reajustes"), express.json(), asyncHandler(c.aplicarReajustes));
// Os investimentos e o extra-operacional dos cenários analíticos (13/10/2026).
cenariosRoutes.get("/:id/investimentos", autenticacao, tela("premissas", "ler", "investimentos"), asyncHandler(c.investimentos));
cenariosRoutes.post("/:id/investimentos/excluir", autenticacao, tela("premissas", "editar", "investimentos"), express.json(), asyncHandler(c.excluirInvestimentos));
cenariosRoutes.post("/:id/investimentos", autenticacao, tela("premissas", "editar", "investimentos"), express.json(), asyncHandler(c.gravarInvestimento));
cenariosRoutes.put("/:id/investimentos/:investimentoId", autenticacao, tela("premissas", "editar", "investimentos"), express.json(), asyncHandler(c.gravarInvestimento));
cenariosRoutes.delete("/:id/investimentos/:investimentoId", autenticacao, tela("premissas", "editar", "investimentos"), asyncHandler(c.gravarInvestimento));
cenariosRoutes.get("/:id/extra-operacional", autenticacao, tela("premissas", "ler", "extra"), asyncHandler(c.extraOperacional));
cenariosRoutes.put("/:id/mensais", autenticacao, express.json({ limit: "2mb" }), tela("premissas", "editar", abaDosMensais), asyncHandler(c.gravarMensais));
// Os Indicadores Manuais: no sintético, a aba da tela Indicadores; no analítico, a das Premissas.
cenariosRoutes.put("/:id/indicadores/manuais", autenticacao, verificarManuaisDoCenario, express.json(), asyncHandler(c.salvarManual));
