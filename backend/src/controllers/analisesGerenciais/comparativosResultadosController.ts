import type { Request, Response } from "express";
import { z } from "zod";

import { temPermissao } from "../../middlewares/verificarPermissao.js";
import { CODIGO_ADMINISTRADOR } from "../../services/acesso/acesso.js";
import { auditar } from "../../services/auditoriaService.js";
import {
  ComparativoError,
  comparativosResultadosService as s,
  grupoSemCentroValido,
  MAXIMO_DE_COMPARACOES,
  type EscopoDoComparativo,
  type UsuarioDoComparativo,
} from "../../services/analisesGerenciais/comparativosResultadosService.js";
import { CenarioError } from "../../services/cenarios/cenariosService.js";
import { RelatorioError } from "../../services/relatorios/resultadosService.js";
import { TIPOS_DE_INDICADOR } from "../../services/relatorios/tiposDeIndicador.js";
import { RegraLinhasError } from "../../services/resultadosLinha/resultadosLinhaService.js";

/** O usuário da tela: a edição dela no perfil, o acesso (o recorte do realizado) e o recorte dos centros de custo dos analíticos. */
const usuario = (request: Request): UsuarioDoComparativo => {
  const a = request.user!.acesso;
  return {
    id: request.user!.sub,
    nome: request.user!.nome,
    admin: request.user!.perfil.codigo === CODIGO_ADMINISTRADOR,
    edita: temPermissao(request, "comparativos_resultados:editar"),
    acesso: a,
    recorte: a.recorteCentro ? { centros: a.centros, departamentos: null } : a.recorteDepartamento ? { departamentos: a.departamentos, centros: null } : null,
  };
};

const ehErroConhecido = (e: unknown): e is { status: number; message: string } =>
  e instanceof ComparativoError || e instanceof RelatorioError || e instanceof RegraLinhasError || e instanceof CenarioError;

async function responder(response: Response, fn: () => Promise<unknown>, status = 200) {
  try {
    return response.status(status).json({ data: await fn() });
  } catch (error) {
    if (ehErroConhecido(error)) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const idSchema = z.string().uuid();
function idDe(request: Request, response: Response) {
  const r = idSchema.safeParse(request.params.id);
  if (!r.success) {
    response.status(400).json({ error: "Comparativo inválido." });
    return null;
  }
  return r.data;
}

const fonteSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("REALIZADO"), ano: z.number().int().min(2000).max(2100) }),
  z.object({ tipo: z.literal("CENARIO"), cenarioId: z.string().uuid() }),
]);
const corpoSchema = z.object({
  nome: z.string().trim().min(1).max(80),
  referencia: fonteSchema,
  comparacoes: z.array(fonteSchema).min(1).max(MAXIMO_DE_COMPARACOES),
  visualizacao: z.enum(["PARTICULAR", "PUBLICA"]),
});
const MENSAGEM_DO_CORPO = `Dê um nome ao comparativo (até 80 caracteres) e escolha os Valores de Referência, de 1 a ${MAXIMO_DE_COMPARACOES} Valores para Comparação e a visualização.`;

const ateSchema = z.coerce.number().int().min(1).max(12).optional();
const visaoSchema = z.union([z.literal("departamentos"), z.literal("centros"), z.literal("sem_centros"), z.literal("linhas"), z.coerce.number().int().min(0).max(7)]);
const textoSchema = z.string().trim().min(1).max(200).optional();
const tipoSchema = z.enum(TIPOS_DE_INDICADOR).optional();
type Visao = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Os Comparativos de Resultados (08/12/2026, Análises Gerenciais): montado em /comparativos-resultados. */
export const comparativosResultadosController = {
  listar(request: Request, response: Response) {
    return responder(response, () => s.listar(usuario(request)));
  },

  // ?comparativo= (08/12/2026, o Editar Comparativo): os cenários já gravados nele ficam nas opções mesmo sem estarem congelados.
  opcoes(request: Request, response: Response) {
    const comparativo = idSchema.safeParse(request.query.comparativo);
    return responder(response, () => s.opcoes(usuario(request), comparativo.success ? comparativo.data : undefined));
  },

  criar(request: Request, response: Response) {
    const corpo = corpoSchema.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: MENSAGEM_DO_CORPO });
    return responder(response, () => s.criar(corpo.data, usuario(request)), 201);
  },

  obter(request: Request, response: Response) {
    const id = idDe(request, response);
    return id ? responder(response, () => s.obter(id, usuario(request))) : undefined;
  },

  alterar(request: Request, response: Response) {
    const id = idDe(request, response);
    if (!id) return;
    const corpo = corpoSchema.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: MENSAGEM_DO_CORPO });
    return responder(response, () => s.alterar(id, corpo.data, usuario(request)));
  },

  excluir(request: Request, response: Response) {
    const id = idDe(request, response);
    return id ? responder(response, () => s.excluir(id, usuario(request))) : undefined;
  },

  /**
   * Os valores de uma aba, até o mês ?ate= (sem ele, o último da referência): ?visao=0..7 (as unidades), departamentos, centros (sem
   * ?grupo, a lista; com ele, o grupo), sem_centros (com ?grupo, o agrupador) ou linhas (sem ?linha, a lista; com ela, a linha).
   */
  resultados(request: Request, response: Response) {
    const id = idDe(request, response);
    if (!id) return;
    const ate = ateSchema.safeParse(request.query.ate || undefined);
    const v = visaoSchema.safeParse(request.query.visao ?? 0);
    const grupo = textoSchema.safeParse(request.query.grupo || undefined);
    const linha = textoSchema.safeParse(request.query.linha || undefined);
    if (!ate.success || !v.success || !grupo.success || !linha.success) return response.status(400).json({ error: "Visão ou mês inválido." });
    const u = usuario(request);
    if (v.data === "departamentos") return responder(response, () => s.departamentos(id, ate.data, u));
    if (v.data === "centros") return responder(response, () => (grupo.data ? s.centro(id, ate.data, { nome: grupo.data }, u) : s.centros(id, ate.data, u)));
    if (v.data === "sem_centros") {
      if (!grupo.data || !grupoSemCentroValido(grupo.data)) return response.status(400).json({ error: "Grupo inválido." });
      const g = grupo.data;
      return responder(response, () => s.centro(id, ate.data, { semCentro: g }, u));
    }
    if (v.data === "linhas") return responder(response, () => (linha.data ? s.linha(id, linha.data, ate.data, u) : s.linhas(id, ate.data, u)));
    return responder(response, () => s.visao(id, v.data as Visao, ate.data, u));
  },

  /** Os indicadores do Painel de Bordo (08/12/2026), até o mês ?ate= (sem ele, o último da referência); ?tipo=: só os de um tipo (a aba). */
  indicadores(request: Request, response: Response) {
    const id = idDe(request, response);
    if (!id) return;
    const ate = ateSchema.safeParse(request.query.ate || undefined);
    const tipo = tipoSchema.safeParse(request.query.tipo || undefined);
    if (!ate.success || !tipo.success) return response.status(400).json({ error: "Mês ou tipo de indicador inválido." });
    return responder(response, () => s.indicadores(id, ate.data, tipo.data ? [tipo.data] : undefined, usuario(request)));
  },

  /** O Exportar do Painel de Bordo (08/12/2026): ?formato=xlsx|pdf, ?ate= e ?tipo= (os indicadores da aba). */
  async exportarIndicadores(request: Request, response: Response) {
    const id = idDe(request, response);
    if (!id) return;
    const formato = z.enum(["xlsx", "pdf"]).safeParse(request.query.formato);
    const ate = ateSchema.safeParse(request.query.ate || undefined);
    const tipo = tipoSchema.safeParse(request.query.tipo || undefined);
    if (!formato.success) return response.status(400).json({ error: "Formato inválido: use xlsx ou pdf." });
    if (!ate.success || !tipo.success) return response.status(400).json({ error: "Mês ou tipo de indicador inválido." });
    const u = usuario(request);
    try {
      const r = await s.exportarIndicadores(id, ate.data, tipo.data, formato.data, u);
      await auditar({
        usuarioId: u.id,
        usuarioNome: u.nome,
        acao: "EXPORTACAO",
        entidade: "comparativo_resultados",
        entidadeId: id,
        metadados: { formato: formato.data, escopo: "indicadores", tipo: tipo.data ?? null, ate: ate.data ?? null, visoes: r.visoes, arquivo: r.nomeArquivo },
      });
      response.setHeader("Content-Type", r.tipo);
      response.setHeader("Content-Disposition", `attachment; filename="${r.nomeArquivo.normalize("NFD").replace(/[^ -~]/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.nomeArquivo)}`);
      return response.send(Buffer.from(r.conteudo));
    } catch (error) {
      if (ehErroConhecido(error)) return response.status(error.status).json({ error: error.message });
      throw error;
    }
  },

  /**
   * ?formato=xlsx|pdf e ?escopo=atual (a aba da tela: ?visao=0..7 ou departamentos; ?visao=centros e ?grupo=; ?visao=sem_centros e
   * ?grupo=; ?visao=linhas e ?linha=), unidades, centros ou linhas.
   */
  async exportar(request: Request, response: Response) {
    const id = idDe(request, response);
    if (!id) return;
    const formato = z.enum(["xlsx", "pdf"]).safeParse(request.query.formato);
    const ate = ateSchema.safeParse(request.query.ate || undefined);
    const v = visaoSchema.safeParse(request.query.visao ?? 0);
    const grupo = textoSchema.safeParse(request.query.grupo || undefined);
    const linha = textoSchema.safeParse(request.query.linha || undefined);
    if (!formato.success) return response.status(400).json({ error: "Formato inválido: use xlsx ou pdf." });
    if (!ate.success || !v.success || !grupo.success || !linha.success) return response.status(400).json({ error: "Visão ou mês inválido." });
    const escopo = String(request.query.escopo ?? "atual");
    let e: EscopoDoComparativo;
    if (escopo === "unidades") e = { tipo: "unidades" };
    else if (escopo === "centros") e = { tipo: "centros" };
    else if (escopo === "linhas") e = { tipo: "linhas" };
    else if (v.data === "departamentos") e = { tipo: "departamentos" };
    else if (v.data === "centros" && grupo.data) e = { tipo: "centro", grupo: grupo.data };
    else if (v.data === "sem_centros" && grupo.data && grupoSemCentroValido(grupo.data)) e = { tipo: "semCentro", grupo: grupo.data };
    else if (v.data === "linhas" && linha.data) e = { tipo: "linha", id: linha.data };
    else if (typeof v.data === "number") e = { tipo: "visao", visao: v.data as Visao };
    else return response.status(400).json({ error: "Escolha o que exportar." });
    const u = usuario(request);
    try {
      const r = await s.exportar(id, e, ate.data, formato.data, u);
      await auditar({
        usuarioId: u.id,
        usuarioNome: u.nome,
        acao: "EXPORTACAO",
        entidade: "comparativo_resultados",
        entidadeId: id,
        metadados: { formato: formato.data, escopo, ate: ate.data ?? null, visoes: r.visoes, arquivo: r.nomeArquivo },
      });
      response.setHeader("Content-Type", r.tipo);
      response.setHeader("Content-Disposition", `attachment; filename="${r.nomeArquivo.normalize("NFD").replace(/[^ -~]/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.nomeArquivo)}`);
      return response.send(Buffer.from(r.conteudo));
    } catch (error) {
      if (ehErroConhecido(error)) return response.status(error.status).json({ error: error.message });
      throw error;
    }
  },
};
