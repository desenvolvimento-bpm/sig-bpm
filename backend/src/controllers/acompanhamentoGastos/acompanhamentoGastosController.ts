import type { Request, Response } from "express";
import { z } from "zod";

import { temPermissao } from "../../middlewares/verificarPermissao.js";
import { auditar } from "../../services/auditoriaService.js";
import { RegraDREError } from "../../services/dre/dreService.js";
import { ehGrupoSemCentro, veSemCentros, type GrupoSemCentro } from "../../services/dre/semCentroService.js";
import { centroComparado } from "../../services/relatorios/comparacaoDasAbas.js";
import { RelatorioError, resultadosService } from "../../services/relatorios/resultadosService.js";
import {
  AcompanhamentoGastosError,
  exportar,
  mesesBuscados,
  noMesDoAcompanhamento,
  type AlvoDoExtrato,
  type DadosDaAba,
} from "../../services/acompanhamentoGastos/acompanhamentoGastosService.js";
import { cubo, detalhe, exportarExtrato, itens, type FiltroDoCubo } from "../../services/acompanhamentoGastos/extratoDoAcompanhamento.js";
import { comparaComDe, provaDe } from "../relatorios/relatoriosController.js";
import type { Acesso } from "../../services/acesso/acesso.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";

/**
 * O Acompanhamento dos Gastos (21/12/2026, pedido do Adão): a tela Acompanhamento dos Gastos, com as abas Departamentos e Centros de
 * Custo dos Resultados Empresariais calculadas no mês buscado no RM (a chave do mês no lugar da competência), o extrato de um valor e o
 * Exportar. Cada aba pede a leitura dela; o recorte do usuário vale como nos Resultados.
 */

const periodoSchema = z.object({ ano: z.coerce.number().int().min(2000).max(2100), mes: z.coerce.number().int().min(1).max(12) });
const grupoSchema = z.string().trim().min(1).max(200).optional();

async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    if (error instanceof AcompanhamentoGastosError || error instanceof RelatorioError || error instanceof RegraDREError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const leDepartamentos = (request: Request) => temPermissao(request, "acompanhamento_gastos.departamentos:ler");
const leCentros = (request: Request) => temPermissao(request, "acompanhamento_gastos.centros:ler");

type Visao = { tipo: "departamentos" } | { tipo: "centros" } | { tipo: "centro"; grupo: string } | { tipo: "semCentros" } | { tipo: "semCentro"; grupo: GrupoSemCentro };

/** Responde o erro e devolve nulo (a visão recusada). */
function recusar(response: Response, status: number, error: string): null {
  response.status(status).json({ error });
  return null;
}

/** A visão pedida (?visao= departamentos, centros ou sem_centros; ?grupo=), com a leitura da aba dela; senão, a resposta de erro já foi dada. */
function visaoDe(request: Request, response: Response): Visao | null {
  const visao = String(request.query.visao ?? "");
  const g = grupoSchema.safeParse(request.query.grupo || undefined);
  if (!g.success) return recusar(response, 400, "Grupo inválido.");
  const acesso = request.user!.acesso;
  if (visao === "departamentos") {
    if (!leDepartamentos(request)) return recusar(response, 403, "Sem permissão para ler a aba Departamentos.");
    return { tipo: "departamentos" };
  }
  if (visao !== "centros" && visao !== "sem_centros") return recusar(response, 400, "Visão inválida: use departamentos, centros ou sem_centros.");
  if (!leCentros(request)) return recusar(response, 403, "Sem permissão para ler a aba Centros de Custo.");
  if (visao === "sem_centros") {
    if (!veSemCentros(acesso)) return recusar(response, 403, "Os movimentos sem centro de custo não são do seu recorte.");
    if (!g.data) return { tipo: "semCentros" };
    if (!ehGrupoSemCentro(g.data)) return recusar(response, 400, "Grupo inválido.");
    return { tipo: "semCentro", grupo: g.data };
  }
  return g.data ? { tipo: "centro", grupo: g.data } : { tipo: "centros" };
}

/** Os dados de uma visão no mês do acompanhamento: os mesmos cálculos dos Resultados Empresariais (com o mês como `ate`). */
function dadosDaVisao(v: Visao, ano: number, mes: number, acesso: Acesso, comparacao: { comparaCom: MarcacaoCenario; prova: MarcacaoCenario[] }, comparar: boolean) {
  return noMesDoAcompanhamento(ano, mes, async () => {
    if (v.tipo === "departamentos") return resultadosService.departamentos(ano, mes, acesso, true, comparacao.comparaCom, comparacao.prova);
    if (v.tipo === "semCentros") return resultadosService.listarSemCentros(ano, mes, acesso, true);
    if (v.tipo === "semCentro") return resultadosService.semCentro(ano, v.grupo, mes, acesso, true);
    if (v.tipo === "centros") return resultadosService.listarCentros(ano, mes, acesso, true);
    return comparar ? centroComparado(ano, v.grupo, mes, acesso, comparacao) : resultadosService.centros(ano, v.grupo, mes, acesso, true);
  });
}

/** O alvo do extrato pela query (?grupo e ?doCentro=1, ?semCentro ou ?todos=1) e a linha; senão, a resposta de erro já foi dada. */
function extratoDe(request: Request, response: Response): { ano: number; mes: number; linha: string; alvo: AlvoDoExtrato } | null {
  const q = periodoSchema.extend({ linha: z.string().trim().min(1).max(120), grupo: grupoSchema, semCentro: grupoSchema }).safeParse(request.query);
  const todos = request.query.todos === "1";
  if (!q.success || (!q.data.grupo && !q.data.semCentro && !todos)) return recusar(response, 400, "Extrato inválido.");
  const { ano, mes, linha, grupo, semCentro } = q.data;
  if (!leCentros(request) && !leDepartamentos(request)) return recusar(response, 403, "Sem permissão para ler o Acompanhamento dos Gastos.");
  if (semCentro && !ehGrupoSemCentro(semCentro)) return recusar(response, 400, "Grupo inválido.");
  const alvo: AlvoDoExtrato = semCentro ? { semCentro: semCentro as GrupoSemCentro } : grupo ? { grupo, soDoCentro: request.query.doCentro === "1" } : { todos: true };
  return { ano, mes, linha, alvo };
}

/** O recorte do Cubo Contábil (o do lançamento do extrato): a linha, a conta do RM, o centro, a filial, a conta que vale e o sem centro. */
const filtroDoCuboSchema = periodoSchema.extend({
  linha: z.string().trim().min(1).max(200),
  conta: z.string().trim().min(1).max(50),
  centro: z.string().trim().max(50).optional(),
  filial: z.coerce.number().int().min(1).max(99).optional(),
  adotada: z.string().trim().max(50).optional(),
  semCentro: z.enum(["1", "true"]).optional(),
});
const filtroDoCubo = (q: z.infer<typeof filtroDoCuboSchema>): FiltroDoCubo => ({
  linha: q.linha,
  conta: q.conta,
  centro: q.centro || null,
  filial: q.filial ?? null,
  adotada: q.adotada || null,
  semCentro: !!q.semCentro,
});

/** Manda o arquivo do Exportar. */
function enviarArquivo(response: Response, r: { conteudo: Uint8Array | ArrayBuffer; nomeArquivo: string; tipo: string }) {
  response.setHeader("Content-Type", r.tipo);
  response.setHeader("Content-Disposition", `attachment; filename="${r.nomeArquivo.normalize("NFD").replace(/[^ -~]/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.nomeArquivo)}`);
  return response.send(Buffer.from(r.conteudo as ArrayBuffer));
}

export const acompanhamentoGastosController = {
  /** Os meses buscados no RM (a Competência da tela), do mais recente ao mais antigo. */
  async meses(_request: Request, response: Response) {
    return responder(response, () => mesesBuscados());
  },

  /**
   * ?ano, ?mes e ?visao=departamentos (a aba Departamentos), centros (sem ?grupo, a lista dos grupos; com ele, o grupo) ou sem_centros
   * (os agrupadores sem centro); com ?comparar=1, o grupo com a comparação da tela (?comparaCom= ou ?prova=), como nos Resultados.
   */
  async resultados(request: Request, response: Response) {
    const p = periodoSchema.safeParse(request.query);
    if (!p.success) return response.status(400).json({ error: "Exercício e competência inválidos." });
    const v = visaoDe(request, response);
    if (!v) return;
    const comparaCom = comparaComDe(request);
    const prova = provaDe(request);
    if (comparaCom === false || prova === false) return response.status(400).json({ error: "Comparação inválida." });
    return responder(response, () => dadosDaVisao(v, p.data.ano, p.data.mes, request.user!.acesso, { comparaCom, prova }, request.query.comparar === "1"));
  },

  /**
   * O extrato de um valor: ?ano, ?mes, ?linha (o código da DRE) e ?grupo (um grupo de centros; com ?doCentro=1, só as atribuições dos
   * centros, a linha do grupo na aba Departamentos), ?semCentro (um agrupador) ou ?todos=1 (um total da aba Departamentos).
   */
  async extrato(request: Request, response: Response) {
    const e = extratoDe(request, response);
    if (!e) return;
    return responder(response, () => detalhe(e.ano, e.mes, e.alvo, e.linha, request.user!.acesso));
  },

  /**
   * O extrato em Excel (21/12/2026): os parâmetros do extrato e, do Cubo Contábil, ?conta= (o reduzido do RM), ?centro=, ?filial= e
   * ?semCentro= (só a conta, no recorte da caixa).
   */
  async exportarExtrato(request: Request, response: Response) {
    const e = extratoDe(request, response);
    if (!e) return;
    const r = z
      .object({ conta: z.string().trim().min(1).max(50).optional(), centro: z.string().trim().max(50).optional(), filial: z.coerce.number().int().min(1).max(99).optional(), semCentro: z.enum(["1", "true"]).optional() })
      .safeParse(request.query);
    if (!r.success) return response.status(400).json({ error: "Conta, centro de custo ou filial inválidos." });
    const recorte = r.data.conta ? { conta: r.data.conta, centro: r.data.centro || null, filial: r.data.filial ?? null, semCentro: !!r.data.semCentro } : undefined;
    try {
      const x = await exportarExtrato(e.ano, e.mes, e.alvo, e.linha, request.user!.acesso, request.user!.nome, recorte);
      await auditar({
        usuarioId: request.user!.sub,
        usuarioNome: request.user!.nome,
        acao: "EXPORTACAO",
        entidade: "acompanhamento_gastos",
        entidadeId: `${e.ano}-${String(e.mes).padStart(2, "0")}`,
        metadados: { extrato: e.linha, alvo: e.alvo, ...(recorte ? { conta: recorte } : {}), arquivo: x.nomeArquivo },
      });
      return enviarArquivo(response, x);
    } catch (error) {
      if (error instanceof AcompanhamentoGastosError || error instanceof RegraDREError) return response.status(error.status).json({ error: error.message });
      throw error;
    }
  },

  /** O Cubo Contábil de uma conta no mês (21/12/2026): ?ano, ?mes, ?linha, ?conta (o reduzido do RM), ?centro, ?filial, ?adotada e ?semCentro. */
  async cubo(request: Request, response: Response) {
    const q = filtroDoCuboSchema.safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Dados inválidos." });
    if (!leCentros(request) && !leDepartamentos(request)) return response.status(403).json({ error: "Sem permissão para ler o Acompanhamento dos Gastos." });
    return responder(response, () => cubo(q.data.ano, q.data.mes, filtroDoCubo(q.data), request.user!.acesso));
  },

  /** Os itens de um movimento do Cubo Contábil (21/12/2026): o recorte do Cubo Contábil e ?movimento= (o id do movimento). */
  async itens(request: Request, response: Response) {
    const q = filtroDoCuboSchema.extend({ movimento: z.string().uuid() }).safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Dados inválidos." });
    if (!leCentros(request) && !leDepartamentos(request)) return response.status(403).json({ error: "Sem permissão para ler o Acompanhamento dos Gastos." });
    return responder(response, () => itens(q.data.ano, q.data.mes, filtroDoCubo(q.data), q.data.movimento, request.user!.acesso));
  },

  /**
   * O Exportar (Excel): ?ano, ?mes, a aba da tela (?visao= e ?grupo=, com a comparação dela) com ?tabela=1 e os movimentos do mês com
   * ?movimentos=1.
   */
  async exportar(request: Request, response: Response) {
    const p = periodoSchema.safeParse(request.query);
    if (!p.success) return response.status(400).json({ error: "Exercício e competência inválidos." });
    const { ano, mes } = p.data;
    const comTabela = request.query.tabela === "1";
    const comMovimentos = request.query.movimentos === "1";
    let tabela: { nome: string; titulo: string; dados: DadosDaAba } | null = null;
    const acesso = request.user!.acesso;
    try {
      if (comTabela) {
        const v = visaoDe(request, response);
        if (!v) return;
        if (v.tipo === "centros" || v.tipo === "semCentros") return response.status(400).json({ error: "Escolha o centro de custo da tabela." });
        const comparaCom = comparaComDe(request);
        const prova = provaDe(request);
        if (comparaCom === false || prova === false) return response.status(400).json({ error: "Comparação inválida." });
        const dados = (await dadosDaVisao(v, ano, mes, acesso, { comparaCom, prova }, true)) as unknown as DadosDaAba & { grupo?: string | { nome: string } };
        const titulo = v.tipo === "departamentos" ? "Departamentos" : v.tipo === "semCentro" ? `S/ Centro de Custo · ${typeof dados.grupo === "object" ? dados.grupo.nome : (dados.grupo ?? v.grupo)}` : v.grupo;
        tabela = { nome: v.tipo === "departamentos" ? "Departamentos" : "Centro de Custo", titulo, dados };
      }
      const r = await exportar(ano, mes, tabela, comMovimentos, request.user!.nome, acesso);
      await auditar({
        usuarioId: request.user!.sub,
        usuarioNome: request.user!.nome,
        acao: "EXPORTACAO",
        entidade: "acompanhamento_gastos",
        entidadeId: `${ano}-${String(mes).padStart(2, "0")}`,
        metadados: { tabela: tabela?.titulo ?? null, movimentos: comMovimentos, arquivo: r.nomeArquivo },
      });
      return enviarArquivo(response, r);
    } catch (error) {
      if (error instanceof AcompanhamentoGastosError || error instanceof RelatorioError || error instanceof RegraDREError) return response.status(error.status).json({ error: error.message });
      throw error;
    }
  },
};
