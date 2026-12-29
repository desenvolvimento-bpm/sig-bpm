import type { Request, Response } from "express";
import { z } from "zod";

import { auditar } from "../../services/auditoriaService.js";
import { exportacaoRelatoriosService, type EscopoResultados } from "../../services/relatorios/exportacaoRelatoriosService.js";
import { indicadoresService } from "../../services/relatorios/indicadoresService.js";
import { orcamentosDoProva } from "../../services/relatorios/orcamento.js";

import { pesquisaDosResultados } from "../../services/relatorios/pesquisaDosResultados.js";
import { receitasPorObra } from "../../services/relatorios/receitasPorObra.js";
import { RelatorioError, resultadosService } from "../../services/relatorios/resultadosService.js";
import { centroComparado, linhaComparada } from "../../services/relatorios/comparacaoDasAbas.js";
import { ABA_DO_TIPO, ehTipoDeIndicador, TIPOS_DE_INDICADOR, type TipoDeIndicador } from "../../services/relatorios/tiposDeIndicador.js";
import { cenariosMarcados } from "../../services/cenarios/indicadoresDoCenario.js";
import { ehGrupoSemCentro, veSemCentros, type GrupoSemCentro } from "../../services/dre/semCentroService.js";
import { RegraLinhasError, resultadosLinhaService } from "../../services/resultadosLinha/resultadosLinhaService.js";
import { ABA_DA_VISAO } from "../../services/acesso/telas.js";

const anoSchema = z.coerce.number().int().min(2025).max(2100);
const ateSchema = z.coerce.number().int().min(1).max(12).optional();
const visaoSchema = z.union([z.literal("departamentos"), z.literal("centros"), z.literal("sem_centros"), z.literal("linhas"), z.literal("rateios_linhas"), z.coerce.number().int().min(0).max(7)]);
const grupoSchema = z.string().trim().min(1).max(200).optional();
const linhaSchema = z.string().trim().min(1).max(60).optional();

async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    if (error instanceof RelatorioError || error instanceof RegraLinhasError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const formatoSchema = z.enum(["xlsx", "pdf"]);

/** Envia o arquivo gerado, com o nome em UTF-8, e registra a exportação na auditoria. */
async function enviarArquivo(request: Request, response: Response, relatorio: string, gerar: () => Promise<{ nomeArquivo: string; tipo: string; conteudo: Uint8Array; visoes: string[] }>) {
  try {
    const r = await gerar();
    await auditar({
      usuarioId: request.user!.sub,
      usuarioNome: request.user!.nome,
      acao: "EXPORTACAO",
      entidade: "relatorio",
      entidadeId: relatorio,
      metadados: { formato: request.query.formato, ano: request.query.ano, ate: request.query.ate, visoes: r.visoes, arquivo: r.nomeArquivo, ...(request.query.detalhes === "1" ? { detalhes: true } : {}) },
    });
    response.setHeader("Content-Type", r.tipo);
    response.setHeader("Content-Disposition", `attachment; filename="${r.nomeArquivo.normalize("NFD").replace(/[^ -~]/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.nomeArquivo)}`);
    return response.send(Buffer.from(r.conteudo));
  } catch (error) {
    if (error instanceof RelatorioError || error instanceof RegraLinhasError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

/**
 * Resultados Empresariais mostra só as competências fechadas (11/10/2026). A etapa Indicadores do Fechamento Mensal usa
 * as mesmas rotas com ?etapa=1 e vê o mês aberto, se o usuário tem a tela dela (indicadores_mes, 14/10/2026).
 */
const tem = (request: Request, p: string) => request.user!.permissions.includes(p);
/**
 * Os tipos de indicador que o pedido alcança (07/12/2026, a Reformulação dos Indicadores): os das abas do Painel de Bordo dos
 * Resultados Empresariais que o usuário lê ou, com ?etapa=1, os das abas do Painel de Bordo do Fechamento Mensal (a chave totais).
 * Com ?tipo=, só esse.
 */
const tiposDoPedido = (request: Request): TipoDeIndicador[] => {
  const pedido = request.query.tipo;
  return TIPOS_DE_INDICADOR.filter(
    (t) =>
      (pedido === undefined || (ehTipoDeIndicador(pedido) && pedido === t)) &&
      (tem(request, `relatorio_painel.${ABA_DO_TIPO[t]}:ler`) || (request.query.etapa === "1" && tem(request, `totais.${ABA_DO_TIPO[t]}:ler`))),
  );
};
/** O Painel de Bordo do Fechamento Mensal (?etapa=1) com alguma aba lida: o mês aberto também. */
const doFechamento = (request: Request) => request.query.etapa === "1" && TIPOS_DE_INDICADOR.some((t) => tem(request, `totais.${ABA_DO_TIPO[t]}:ler`));
const somenteFechadas = (request: Request) => !doFechamento(request);
/** Os indicadores: as abas dos tipos no Painel de Bordo dos Resultados Empresariais ou no do Fechamento Mensal (?etapa=1). */
const podeIndicadores = (request: Request) => tiposDoPedido(request).length > 0;
/**
 * As Variações do Painel de Bordo do Fechamento Mensal (07/12/2026; ?etapa=1): os Resultados de cada unidade com o mês aberto, para
 * quem lê a aba Variações dele (a rota confere a aba da unidade na tela Resultados do mês).
 */
const variacoesDoFechamento = (request: Request) => request.query.etapa === "1" && tem(request, "totais.variacoes:ler");

/** As unidades das linhas que o perfil vê (26/10/2026): as das abas Matriz, Filial e Serviços que ele lê. */
const unidadesDasLinhas = (request: Request) => [1, 2, 3].filter((u) => tem(request, `relatorio_resultados.${ABA_DA_VISAO[u]}:ler`));

/** ?ano= e ?ate= (o último mês; sem ele, o último apurado). */
function periodo(request: Request, response: Response) {
  const ano = anoSchema.safeParse(request.query.ano);
  const ate = ateSchema.safeParse(request.query.ate || undefined);
  if (!ano.success || !ate.success) {
    response.status(400).json({ error: "Exercício ou mês inválido" });
    return null;
  }
  return { ano: ano.data, ate: ate.data };
}

/** O Compara Com (21/10/2026): ?comparaCom= a marcação do cenário comparado; sem ele, o Orçamento Empresarial; inválido, false. */
const comparaComSchema = z.enum(["ORCAMENTO_EMPRESARIAL", "RESULTADOS_ANTERIORES", "RESULTADOS_VENDIDOS", "PREVISAO"]);
export function comparaComDe(request: Request) {
  if (request.query.comparaCom === undefined || request.query.comparaCom === "") return "ORCAMENTO_EMPRESARIAL" as const;
  const r = comparaComSchema.safeParse(request.query.comparaCom);
  return r.success ? r.data : false;
}

/**
 * A Comparação PROVA (31/10/2026): ?prova= as marcações dos cenários, separadas por vírgula (até quatro), na ordem em que
 * vêm; sem ela, nenhuma (a Comparação Padrão); inválida, false.
 */
const provaSchema = z.array(comparaComSchema).min(1).max(4);
export function provaDe(request: Request) {
  if (request.query.prova === undefined || request.query.prova === "") return [];
  const r = provaSchema.safeParse(String(request.query.prova).split(","));
  return r.success ? [...new Set(r.data)] : false;
}

/**
 * As marcações guardadas no navegador (08/12/2026): ?manter= as marcações separadas por vírgula, que ficam nas opções da Comparação
 * mesmo com o cenário não congelado; as que não forem marcação ficam de fora.
 */
export const marcacoesParaManter = (valor: unknown) =>
  String(valor ?? "")
    .split(",")
    .flatMap((m) => {
      const r = comparaComSchema.safeParse(m.trim());
      return r.success ? [r.data] : [];
    });

export const relatoriosController = {
  /**
   * Os cenários marcados (21/10/2026; desde 22/10/2026, de qualquer exercício): as opções da Comparação. Desde 08/12/2026, só os
   * congelados e os das marcações de ?manter= (as escolhas guardadas no navegador).
   */
  async comparaveis(request: Request, response: Response) {
    return responder(response, () => cenariosMarcados(marcacoesParaManter(request.query.manter)));
  },

  /**
   * A aba Receitas por Obra da tela Resultados (28/12/2026; de Resultados Empresariais e do Fechamento Mensal): ?ano=&mes=, as obras com
   * movimento no mês e a receita líquida de cada natureza de cada uma (receitasPorObra.ts).
   */
  async receitasPorObra(request: Request, response: Response) {
    const ano = anoSchema.safeParse(request.query.ano);
    const mes = ateSchema.safeParse(request.query.mes);
    if (!ano.success || !mes.success || mes.data === undefined) return response.status(400).json({ error: "Exercício ou mês inválido" });
    return responder(response, () => receitasPorObra(ano.data, mes.data!));
  },

  /**
   * O Pesquisar (11/11/2026): ?tipo=fornecedor|conta&termo=, nos meses fechados do exercício até ?ate=, no recorte do
   * usuário. O fornecedor pede ao menos três letras.
   */
  async pesquisar(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    const tipo = z.enum(["fornecedor", "conta"]).safeParse(request.query.tipo);
    // O termo como veio: o nome do fornecedor ou cliente escolhido na lista vale pelo nome exato (18/11/2026).
    const termo = z.string().min(1).max(300).safeParse(request.query.termo);
    if (!tipo.success || !termo.success) return response.status(400).json({ error: "Pesquisa inválida" });
    return responder(response, () => pesquisaDosResultados.pesquisar(p.ano, p.ate, tipo.data, termo.data, request.user!.acesso));
  },
  /** As contas de resultado da lista do Pesquisar (o plano de contas). */
  async contasDaPesquisa(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    return responder(response, () => pesquisaDosResultados.contas(p.ano, p.ate, request.user!.acesso));
  },
  /** Os fornecedores e clientes da lista do Pesquisar (18/11/2026): os dos movimentos do período que o usuário vê. */
  async fornecedoresDaPesquisa(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    return responder(response, () => pesquisaDosResultados.fornecedores(p.ano, p.ate, request.user!.acesso));
  },

  /**
   * A aba Custos Operacionais do Painel de Bordo (26/11/2026; de início, em Resultados; 02/12/2026: no Painel de Bordo): os custos
   * de produção e de serviços em R$/dia e R$/m³ dos meses fechados do exercício até ?ate=, com a Média Mensal do cenário da
   * Comparação Padrão (?comparaCom=) para a Diferença e o Atingimento e, na Comparação PROVA (?prova=), a de cada cenário dela.
   */

  /**
   * ?visao=0..6 (0 Consolidado) ou ?visao=centros: sem ?grupo, a lista dos agrupamentos; com ele, o agrupamento. Ou
   * ?visao=linhas e ?visao=rateios_linhas (26/10/2026): sem ?linha, a lista das linhas; com ela, a DRE da linha ou o rateado dela.
   */
  async resultados(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    const v = visaoSchema.safeParse(request.query.visao ?? 0);
    const g = grupoSchema.safeParse(request.query.grupo);
    if (!v.success || !g.success) return response.status(400).json({ error: "Visão inválida" });
    const acesso = request.user!.acesso;
    // Os movimentos sem centro de custo (14/10/2026): sem ?grupo, a lista dos grupos; com ele, o grupo.
    if (v.data === "sem_centros") {
      if (!veSemCentros(acesso)) return response.status(403).json({ error: "Os movimentos sem centro de custo não são do seu recorte." });
      if (g.data && !ehGrupoSemCentro(g.data)) return response.status(400).json({ error: "Grupo inválido" });
      return responder(response, () => (g.data ? resultadosService.semCentro(p.ano, g.data as GrupoSemCentro, p.ate, acesso, true) : resultadosService.listarSemCentros(p.ano, p.ate, acesso, true)));
    }
    // A comparação da tela nas abas Centros de Custo e Linhas (08/12/2026, pedido do Adão: as regras das outras abas), com ?comparar=1: o
    // cenário da Comparação Padrão (?comparaCom=) ou os da PROVA (?prova=), como nas visões (comparacaoDasAbas.ts).
    const comparar = request.query.comparar === "1";
    const comparaCom = comparaComDe(request);
    if (comparaCom === false) return response.status(400).json({ error: "Compara Com inválido" });
    const prova = provaDe(request);
    if (prova === false) return response.status(400).json({ error: "Comparação PROVA inválida" });
    if (v.data === "centros") {
      if (!g.data) return responder(response, () => resultadosService.listarCentros(p.ano, p.ate, acesso, true));
      const grupo = g.data;
      return responder(response, () => (comparar ? centroComparado(p.ano, grupo, p.ate, acesso, { comparaCom, prova }) : resultadosService.centros(p.ano, grupo, p.ate, acesso, true)));
    }
    // A aba Departamentos (23/11/2026): o Consolidado com os departamentos abertos pelos centros de custo, com o orçado da Comparação
    // Padrão e (08/12/2026) os cenários da PROVA.
    if (v.data === "departamentos") return responder(response, () => resultadosService.departamentos(p.ano, p.ate, acesso, true, comparaCom, prova));
    // As linhas (26/10/2026), gravadas na etapa Linhas da apuração: as das unidades que o perfil lê.
    if (v.data === "linhas" || v.data === "rateios_linhas") {
      const l = linhaSchema.safeParse(request.query.linha || undefined);
      if (!l.success) return response.status(400).json({ error: "Linha inválida" });
      const unidades = unidadesDasLinhas(request);
      const rateios = v.data === "rateios_linhas";
      const linha = l.data;
      if (!linha) return responder(response, () => resultadosLinhaService.listar(p.ano, p.ate, unidades));
      return responder(response, () =>
        comparar && !rateios ? linhaComparada(p.ano, linha, p.ate, unidades, acesso, { comparaCom, prova }) : resultadosLinhaService.linha(p.ano, p.ate, linha, rateios, unidades, false, acesso),
      );
    }
    const visao = v.data as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
    // As Variações do Painel de Bordo do Fechamento Mensal (07/12/2026): com o mês aberto.
    return responder(response, () => resultadosService.unidade(p.ano, visao, p.ate, acesso, !variacoesDoFechamento(request), comparaCom, prova));
  },

  /**
   * O extrato de um valor da aba Linhas (02/12/2026, pedido do Adão): ?ano, ?mes, ?linha e ?codigo (o item da DRE ou o total, pelos
   * itens dele), com o passo de cada grupo de lançamentos e os Rateios sem Tarefa.
   */
  extratoDaLinha(request: Request, response: Response) {
    const q = z
      .object({ ano: z.coerce.number().int().min(2000).max(2100), mes: z.coerce.number().int().min(1).max(12), linha: z.string().trim().min(1).max(60), codigo: z.string().trim().min(1).max(120) })
      .safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Extrato inválido." });
    return responder(response, () => resultadosLinhaService.extrato(q.data.ano, q.data.mes, q.data.linha, q.data.codigo, unidadesDasLinhas(request), request.user!.acesso));
  },

  /**
   * ?formato=xlsx|pdf e ?escopo=atual (a visão de ?visao=0..6, ou o centro de ?grupo=), unidades (as sete visões) ou
   * centros (todos os agrupamentos que o usuário alcança): uma visão por aba (Excel) ou por página (PDF).
   */
  async exportarResultados(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    const formato = formatoSchema.safeParse(request.query.formato);
    if (!formato.success) return response.status(400).json({ error: "Formato inválido: use xlsx ou pdf." });
    const g = grupoSchema.safeParse(request.query.grupo);
    const v = visaoSchema.safeParse(request.query.visao ?? 0);
    const escopo = String(request.query.escopo ?? "atual");
    let e: EscopoResultados;
    const acesso = request.user!.acesso;
    if (escopo === "unidades") e = { tipo: "unidades" };
    else if (escopo === "centros") e = { tipo: "centros" };
    else if (escopo === "centros_arquivos") e = { tipo: "centrosArquivos" };
    // Os movimentos sem centro de custo (14/10/2026).
    else if (escopo === "sem_centros" || (v.success && v.data === "sem_centros")) {
      if (!veSemCentros(acesso)) return response.status(403).json({ error: "Os movimentos sem centro de custo não são do seu recorte." });
      if (escopo === "sem_centros") e = { tipo: "semCentros" };
      else if (g.success && g.data && ehGrupoSemCentro(g.data)) e = { tipo: "semCentro", grupo: g.data };
      else return response.status(400).json({ error: "Grupo inválido" });
    }
    // As linhas (26/10/2026): a da tela ou todas, na aba Linhas ou na Rateios das Linhas.
    else if (escopo === "linhas" || escopo === "rateios_linhas" || (v.success && (v.data === "linhas" || v.data === "rateios_linhas"))) {
      const rateios = escopo === "rateios_linhas" || (v.success && v.data === "rateios_linhas");
      const unidades = unidadesDasLinhas(request);
      const l = linhaSchema.safeParse(request.query.linha || undefined);
      if (escopo === "linhas" || escopo === "rateios_linhas") e = { tipo: "linhas", rateios, unidades };
      else if (l.success && l.data) e = { tipo: "linha", id: l.data, rateios, unidades };
      else return response.status(400).json({ error: "Linha inválida" });
    }
    else if (g.success && g.data) e = { tipo: "centro", grupo: g.data };
    else if (v.success && v.data === "departamentos") e = { tipo: "departamentos" };
    else if (v.success && typeof v.data === "number") e = { tipo: "visao", visao: v.data as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 };
    else return response.status(400).json({ error: "Visão inválida: use ?visao=0..6, ?grupo= ou ?escopo=unidades|centros." });
    // ?detalhes=1 (27/10/2026): no Excel, a aba Detalhes no fim, com os movimentos do balancete de cada aba.
    const detalhes = request.query.detalhes === "1";
    // A comparação da tela (16/11/2026): nas visões das unidades, as linhas que entram pelo orçado são as do cenário que a
    // tela compara (a Padrão ou a PROVA), para o arquivo trazer as mesmas linhas da tela.
    const comparaCom = comparaComDe(request);
    if (comparaCom === false) return response.status(400).json({ error: "Compara Com inválido" });
    const prova = provaDe(request);
    if (prova === false) return response.status(400).json({ error: "Comparação PROVA inválida" });
    return enviarArquivo(request, response, "resultados", () =>
      exportacaoRelatoriosService.resultados(p.ano, p.ate, e, formato.data, request.user!.nome, acesso, detalhes, { comparaCom, prova }),
    );
  },

  async exportarIndicadores(request: Request, response: Response) {
    if (!podeIndicadores(request)) return response.status(403).json({ error: "Sem permissão para esta ação" });
    const p = periodo(request, response);
    if (!p) return;
    const formato = formatoSchema.safeParse(request.query.formato);
    if (!formato.success) return response.status(400).json({ error: "Formato inválido: use xlsx ou pdf." });
    // ?escopo=mes: só o mês ?ate= (a etapa Indicadores do Fechamento Mensal).
    const apenasMes = request.query.escopo === "mes";
    return enviarArquivo(request, response, "indicadores", () =>
      exportacaoRelatoriosService.indicadores(p.ano, p.ate, formato.data, request.user!.nome, apenasMes, somenteFechadas(request), tiposDoPedido(request)),
    );
  },

  async indicadores(request: Request, response: Response) {
    if (!podeIndicadores(request)) return response.status(403).json({ error: "Sem permissão para esta ação" });
    const p = periodo(request, response);
    if (!p) return;
    const comparaCom = comparaComDe(request);
    if (comparaCom === false) return response.status(400).json({ error: "Compara Com inválido" });
    const prova = provaDe(request);
    if (prova === false) return response.status(400).json({ error: "Comparação PROVA inválida" });
    // Só os tipos das abas que o usuário lê (07/12/2026, a Reformulação dos Indicadores).
    return responder(response, () => indicadoresService.listar(p.ano, p.ate, somenteFechadas(request), comparaCom, orcamentosDoProva(prova), tiposDoPedido(request)));
  },
};
