import { type NextFunction, type Request, type Response, Router } from "express";

import { relatoriosController as c } from "../../controllers/relatorios/relatoriosController.js";
import { autenticacao } from "../../middlewares/autenticacao.js";
import { abaDaVisao, verificarAba, verificarAlgumaPermissao, verificarPermissao } from "../../middlewares/verificarPermissao.js";
import { ABA_DA_VISAO } from "../../services/acesso/telas.js";
import { ABA_DO_TIPO, TIPOS_DE_INDICADOR } from "../../services/relatorios/tiposDeIndicador.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Relatórios do exercício (Resultados, Indicadores e Painel de Bordo): montado em /relatorios. */
export const relatoriosRoutes = Router();
// As telas dos Resultados Empresariais por tela e por aba (14/10/2026): a da visão pedida; a exportação, as das visões dela.
// As Variações do Painel de Bordo do Fechamento Mensal (07/12/2026, ?etapa=1): a aba Variações dele e a da unidade na tela Resultados do
// mês (dre.<unidade>), no lugar da aba dos Resultados Empresariais.
const daVisao = (r: Request) => {
  const a = abaDaVisao(r.query.visao ?? 0);
  return a ? [a] : null;
};
const daResultadosOuDasVariacoesDoMes = (r: Request, s: Response, n: NextFunction) => {
  const abas = daVisao(r);
  const tem = (p: string) => r.user!.permissions.includes(p);
  if (r.query.etapa === "1" && abas && (ABA_DA_VISAO as readonly string[]).includes(abas[0]) && tem("totais.variacoes:ler") && tem(`dre.${abas[0]}:ler`)) return n();
  return verificarAba("relatorio_resultados", "ler", daVisao)(r, s, n);
};
relatoriosRoutes.get("/resultados", autenticacao, daResultadosOuDasVariacoesDoMes, asyncHandler(c.resultados));
// O extrato de um valor da aba Linhas (02/12/2026): a permissão da aba Linhas.
relatoriosRoutes.get("/resultados/linhas/extrato", autenticacao, verificarAba("relatorio_resultados", "ler", () => ["linhas"]), asyncHandler(c.extratoDaLinha));
relatoriosRoutes.get("/resultados/exportar", autenticacao, verificarAba("relatorio_resultados", "ler", (r) => {
  const escopo = String(r.query.escopo ?? "atual");
  if (escopo === "unidades") return [...ABA_DA_VISAO];
  // Os movimentos sem centro de custo (14/10/2026): a aba deles, de um ou de todos.
  if (escopo === "sem_centros" || r.query.visao === "sem_centros") return ["sem_centros"];
  // As linhas (26/10/2026): a aba Linhas ou a Rateios das Linhas.
  if (escopo === "linhas" || r.query.visao === "linhas") return ["linhas"];
  if (escopo === "rateios_linhas" || r.query.visao === "rateios_linhas") return ["rateios_linhas"];
  if (escopo === "centros" || escopo === "centros_arquivos" || r.query.grupo !== undefined) return ["centros"];
  const a = abaDaVisao(r.query.visao ?? 0);
  return a ? [a] : null;
}), asyncHandler(c.exportarResultados));
// O Pesquisar (11/11/2026, pedido do Adão): os movimentos de um fornecedor ou de uma conta, no recorte do usuário.
relatoriosRoutes.get("/resultados/pesquisa", autenticacao, verificarPermissao("relatorio_resultados:ler"), asyncHandler(c.pesquisar));
relatoriosRoutes.get("/resultados/pesquisa/contas", autenticacao, verificarPermissao("relatorio_resultados:ler"), asyncHandler(c.contasDaPesquisa));
relatoriosRoutes.get("/resultados/pesquisa/fornecedores", autenticacao, verificarPermissao("relatorio_resultados:ler"), asyncHandler(c.fornecedoresDaPesquisa));
// A aba Impostos (Créditos de Impostos, 03/11/2026) é a aba Créditos e Estornos das Premissas do Realizado por Obra desde 07/12/2026
// (pedido do Adão): a rota está em /realizado-por-obra/premissas/creditos.
// Os indicadores: a tela Indicadores dos Resultados Empresariais ou, na etapa do Fechamento Mensal (?etapa=1), a dela.
// Desde 07/12/2026 (a Reformulação dos Indicadores): as abas dos tipos de indicador do Painel de Bordo (Resultados Empresariais ou, com
// ?etapa=1, o do Fechamento Mensal); o controlador filtra os tipos pelas abas lidas. O /painel (o antigo cadastro do Painel de Bordo) e
// os Custos Operacionais (agora os indicadores de Precificação) saíram.
const ABAS_DOS_INDICADORES = TIPOS_DE_INDICADOR.flatMap((t) => [`relatorio_painel.${ABA_DO_TIPO[t]}:ler`, `totais.${ABA_DO_TIPO[t]}:ler`]);
relatoriosRoutes.get("/indicadores/exportar", autenticacao, verificarAlgumaPermissao(...ABAS_DOS_INDICADORES), asyncHandler(c.exportarIndicadores));
relatoriosRoutes.get("/indicadores", autenticacao, verificarAlgumaPermissao(...ABAS_DOS_INDICADORES), asyncHandler(c.indicadores));
// O Compara Com (21/10/2026): os cenários marcados do exercício.
// As opções da Comparação também nas telas do Acompanhamento da Operação (18/12/2026, pedido do Adão: "como nos Resultados Empresariais").
// A aba Receitas por Obra (28/12/2026) da tela Resultados de Resultados Empresariais e do Fechamento Mensal.
relatoriosRoutes.get("/receitas-por-obra", autenticacao, verificarAlgumaPermissao("relatorio_resultados.receitas_obras:ler", "dre.receitas_obras:ler"), asyncHandler(c.receitasPorObra));
relatoriosRoutes.get("/comparaveis", autenticacao, verificarAlgumaPermissao("relatorio_resultados:ler", "relatorio_painel:ler", "acompanhamento_projetos:ler", "acompanhamento_producao:ler", "acompanhamento_servicos:ler", "acompanhamento_comercial:ler", "acompanhamento_gastos:ler"), asyncHandler(c.comparaveis));
