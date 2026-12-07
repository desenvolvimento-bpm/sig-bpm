import type { Request, Response } from "express";
import { z } from "zod";

import { auditar } from "../../services/auditoriaService.js";
import { creditosImpostosService } from "../../services/impostos/creditosImpostosService.js";
import { exportacaoRelatoriosService } from "../../services/relatorios/exportacaoRelatoriosService.js";
import { RelatorioError } from "../../services/relatorios/resultadosService.js";
import { RegraLinhasError, resultadosLinhaService } from "../../services/resultadosLinha/resultadosLinhaService.js";

/** As unidades das linhas (Matriz, Filial e Serviços): a tela mostra todas a quem a lê; o recorte do perfil vale nos extratos. */
const UNIDADES_DAS_LINHAS = [1, 2, 3];

const anoSchema = z.coerce.number().int().min(2025).max(2100);
const ateSchema = z.coerce.number().int().min(1).max(12).optional();
const linhaSchema = z.string().trim().min(1).max(60).optional();

async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    if (error instanceof RelatorioError || error instanceof RegraLinhasError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

/** ?ano= e ?ate= (o último mês; sem ele, o último fechado). */
function periodo(request: Request, response: Response) {
  const ano = anoSchema.safeParse(request.query.ano);
  const ate = ateSchema.safeParse(request.query.ate || undefined);
  if (!ano.success || !ate.success) {
    response.status(400).json({ error: "Exercício ou mês inválido" });
    return null;
  }
  return { ano: ano.data, ate: ate.data };
}

/**
 * A tela Premissas do Realizado por Obra (07/12/2026, pedido do Adão), montada em /realizado-por-obra/premissas: a aba Rateios por Linha
 * (a DRE de cada linha só com o que ela divide entre as obras: os custos que não foram direto a uma obra pela tarefa dos centros de obra —
 * os dos centros de custo operacionais, os sem centro de custo e os sem tarefa —, sobre os volumes; antes, a aba Rateios das Linhas dos
 * Resultados Empresariais, fora da tela desde 27/10/2026) e a aba Créditos e Estornos (antes, a aba Impostos dos Resultados
 * Empresariais › Resultados). As competências fechadas do exercício, como nos Resultados Empresariais.
 */
export const premissasController = {
  /** GET /premissas/linhas: sem ?linha, a lista das linhas; com ela, o rateado da linha mês a mês. */
  linhas(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    const l = linhaSchema.safeParse(request.query.linha || undefined);
    if (!l.success) return response.status(400).json({ error: "Linha inválida" });
    return responder(response, () =>
      l.data
        ? resultadosLinhaService.linha(p.ano, p.ate, l.data, true, UNIDADES_DAS_LINHAS, false, request.user!.acesso)
        : resultadosLinhaService.listar(p.ano, p.ate, UNIDADES_DAS_LINHAS),
    );
  },

  /** GET /premissas/linhas/extrato?ano&mes&linha&codigo: os movimentos rateados de um valor (o item da DRE ou o total, pelos itens dele). */
  extrato(request: Request, response: Response) {
    const q = z
      .object({ ano: z.coerce.number().int().min(2000).max(2100), mes: z.coerce.number().int().min(1).max(12), linha: z.string().trim().min(1).max(60), codigo: z.string().trim().min(1).max(120) })
      .safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Extrato inválido." });
    return responder(response, () => resultadosLinhaService.extrato(q.data.ano, q.data.mes, q.data.linha, q.data.codigo, UNIDADES_DAS_LINHAS, request.user!.acesso, true));
  },

  /** GET /premissas/exportar?formato=xlsx|pdf&ano&ate e ?linha= (a da tela) ou ?escopo=linhas (todas): uma linha por aba ou por página. */
  async exportar(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    const formato = z.enum(["xlsx", "pdf"]).safeParse(request.query.formato);
    if (!formato.success) return response.status(400).json({ error: "Formato inválido: use xlsx ou pdf." });
    const l = linhaSchema.safeParse(request.query.linha || undefined);
    const todas = request.query.escopo === "linhas";
    if (!todas && (!l.success || !l.data)) return response.status(400).json({ error: "Linha inválida" });
    try {
      const r = await exportacaoRelatoriosService.resultados(
        p.ano,
        p.ate,
        todas ? { tipo: "linhas", rateios: true, unidades: UNIDADES_DAS_LINHAS } : { tipo: "linha", id: l.data!, rateios: true, unidades: UNIDADES_DAS_LINHAS },
        formato.data,
        request.user!.nome,
        request.user!.acesso,
      );
      await auditar({
        usuarioId: request.user!.sub,
        usuarioNome: request.user!.nome,
        acao: "EXPORTACAO",
        entidade: "relatorio",
        entidadeId: "realizado_obra_premissas",
        metadados: { formato: formato.data, ano: p.ano, ate: p.ate, visoes: r.visoes, arquivo: r.nomeArquivo },
      });
      response.setHeader("Content-Type", r.tipo);
      response.setHeader("Content-Disposition", `attachment; filename="${r.nomeArquivo.normalize("NFD").replace(/[^ -~]/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.nomeArquivo)}`);
      return response.send(Buffer.from(r.conteudo));
    } catch (error) {
      if (error instanceof RelatorioError || error instanceof RegraLinhasError) return response.status(error.status).json({ error: error.message });
      throw error;
    }
  },

  /** GET /premissas/creditos: os créditos e os estornos de impostos de cada mês fechado do exercício, até ?ate=. */
  creditos(request: Request, response: Response) {
    const p = periodo(request, response);
    if (!p) return;
    return responder(response, () => creditosImpostosService.impostos(p.ano, p.ate));
  },
};
