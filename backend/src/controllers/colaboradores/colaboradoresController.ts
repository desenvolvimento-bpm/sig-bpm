import type { Request, Response } from "express";
import { z } from "zod";

import {
  ImportacaoColaboradoresError,
  importacaoColaboradoresService,
  TIPOS_IMPORTACAO_COLABORADORES,
  type TipoImportacaoColaboradores,
} from "../../services/colaboradores/importacaoCadastros.js";
import { QuadroError, quadroService } from "../../services/colaboradores/quadroService.js";
import { apuracaoDoQuadroService, type TipoApurado } from "../../services/colaboradores/apuracaoDoQuadro.js";
import { comparacaoDoQuadroService, MARCACOES_COMPARAVEIS } from "../../services/colaboradores/comparacaoDoQuadro.js";
import { painelDoQuadroService } from "../../services/colaboradores/painelDoQuadro.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { auditar } from "../../services/auditoriaService.js";
import { exportarCargos } from "../../services/colaboradores/exportacaoCargos.js";

const TIPOS_APURADOS: TipoApurado[] = ["INDICADORES_ADMIN", "QUADRO_LOTACAO"];
const tipoApurado = (request: Request) => {
  const t = String(request.params.tipo) as TipoApurado;
  return TIPOS_APURADOS.includes(t) ? t : null;
};

const quem = (request: Request) => ({ id: request.user!.sub, nome: request.user!.nome ?? null });
/** O erro de regra do Quadro de Lotação vira a resposta; os demais seguem para o tratamento geral. */
const responder = async (response: Response, fazer: () => Promise<unknown>, status = 200) => {
  try {
    const data = await fazer();
    return response.status(status).json({ data: data ?? null });
  } catch (error) {
    if (error instanceof QuadroError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
};
const anoMes = (request: Request) => String(request.params.anoMes);
/** A marcação do cenário da Comparação (09/11/2026; ?comparacao=): undefined sem ela ou inválida. */
const marcacao = (request: Request) => {
  const m = String(request.query.comparacao ?? "") as MarcacaoCenario;
  return MARCACOES_COMPARAVEIS.includes(m) ? m : undefined;
};
const novaMovimentacao = z.object({
  tipoMovimentacaoId: z.string().min(1),
  classificacaoId: z.string().nullish(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  // Vazios quando a matrícula os traz (10/12/2026): o serviço confere (fora da Atualização, valem os do Quadro de Lotação vigente).
  centroCustoId: z.string().max(100),
  vinculo: z.enum(["CLT", "PJ", "APRENDIZ", "ESTAGIARIO"]),
  funcaoId: z.string().max(100),
  motivo: z.string().max(1000).nullish(),
  origem: z.enum(["INICIATIVA_EMPRESA", "PEDIDO_COLABORADOR"]).nullish(),
  // A Matrícula e a Data de Admissão do Tipo Demissão (08/12/2026, pedido do Adão); a Matrícula se confere no serviço.
  matricula: z.union([z.number(), z.string().max(20)]).nullish(),
  dataAdmissao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
});

/** A Gestão de Colaboradores (06/11/2026): as importações dos Cadastros, o Quadro de Lotação e o Painel de Bordo. */
export const colaboradoresController = {
  competencias: (_request: Request, response: Response) => responder(response, () => quadroService.competencias()),
  abrirCompetencia: (request: Request, response: Response) => {
    const corpo = z.object({ ano: z.number().int(), mes: z.number().int() }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Informe o mês e o ano." });
    return responder(response, () => quadroService.abrir(corpo.data.ano, corpo.data.mes, quem(request)), 201);
  },
  fecharCompetencia: (request: Request, response: Response) => responder(response, () => quadroService.fechar(anoMes(request), quem(request))),
  reabrirCompetencia: (request: Request, response: Response) => responder(response, () => quadroService.reabrir(anoMes(request), quem(request))),
  excluirCompetencia: (request: Request, response: Response) => responder(response, () => quadroService.excluir(anoMes(request), quem(request))),
  opcoes: (_request: Request, response: Response) => responder(response, () => quadroService.opcoes()),
  movimentacoes: (request: Request, response: Response) => responder(response, () => quadroService.movimentacoes(anoMes(request))),
  // O Quadro de Lotação vigente por colaborador (10/12/2026): a lupa da Matrícula do modal Nova Movimentação.
  vigentes: (request: Request, response: Response) =>
    // ?sem=<id> (15/12/2026): sem a movimentação em edição, para o modal Editar Movimentação.
    responder(response, () => quadroService.vigentes(anoMes(request), typeof request.query.sem === "string" && request.query.sem ? request.query.sem : undefined)),
  registrar: (request: Request, response: Response) => {
    const corpo = novaMovimentacao.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Preencha a movimentação: tipo, data, centro de custo, tipo (CLT, PJ, Aprendiz ou Estagiário) e cargo." });
    return responder(response, () => quadroService.registrar(anoMes(request), corpo.data, quem(request)), 201);
  },
  // O Editar (15/12/2026, pedido do Adão): os campos da Nova Movimentação.
  editarMovimentacao: (request: Request, response: Response) => {
    const corpo = novaMovimentacao.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Preencha a movimentação: tipo, data, centro de custo, tipo (CLT, PJ, Aprendiz ou Estagiário) e cargo." });
    return responder(response, () => quadroService.editarMovimentacao(String(request.params.id), corpo.data, quem(request)));
  },
  excluirMovimentacao: (request: Request, response: Response) => responder(response, () => quadroService.excluirMovimentacao(String(request.params.id), quem(request))),
  // A Jornada (13/11/2026; por colaborador desde 12/12/2026): a Assiduidade e as Refeições de cada matrícula do mês.
  jornada: (request: Request, response: Response) => responder(response, () => quadroService.jornada(anoMes(request))),
  gravarJornada: (request: Request, response: Response) => {
    const corpo = z
      .object({ matricula: z.number().int().positive().max(2_147_483_647), assiduidade: z.boolean(), refeicoes: z.number().int().min(0).max(9999) })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Informe a matrícula, a Assiduidade (Sim ou Não) e as Refeições (um número inteiro, de 0 a 9999)." });
    return responder(response, () => quadroService.gravarJornada(anoMes(request), corpo.data, quem(request)));
  },
  controle: (request: Request, response: Response) => responder(response, () => quadroService.controle(anoMes(request), request.user!.acesso)),
  decidir: (request: Request, response: Response) => {
    const corpo = z.object({ aprovar: z.boolean(), justificativa: z.string().max(1000).nullish() }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Informe a decisão." });
    return responder(response, () => quadroService.decidir(String(request.params.id), corpo.data.aprovar, corpo.data.justificativa ?? null, quem(request), request.user!.acesso));
  },
  realizado: (request: Request, response: Response) => responder(response, () => quadroService.realizado(anoMes(request), marcacao(request))),
  // A Comparação (09/11/2026, etapa 4): os cenários marcados e, com ?comparacao=, os indicadores do cenário mês a mês. Nas opções
  // (08/12/2026), os congelados e as marcações guardadas no navegador (?manter=, separadas por vírgula, e a de ?comparacao=).
  comparacao: (request: Request, response: Response) =>
    responder(response, async () => {
      const m = marcacao(request);
      const manter = [...String(request.query.manter ?? "").split(",").map((x) => x.trim() as MarcacaoCenario).filter((x) => MARCACOES_COMPARAVEIS.includes(x)), ...(m ? [m] : [])];
      return { opcoes: await comparacaoDoQuadroService.opcoes(manter), comparado: m ? await comparacaoDoQuadroService.doCenario(m) : null };
    }),
  // O Apurar das Importações (06/11/2026, etapa 3): a prévia, a gravação e a lupa de um indicador apurado.
  previaApuracao: (request: Request, response: Response) => {
    const tipo = tipoApurado(request);
    if (!tipo) return response.status(400).json({ error: "Tipo sem apuração." });
    return responder(response, () => apuracaoDoQuadroService.previa(anoMes(request), tipo));
  },
  gravarApuracao: (request: Request, response: Response) => {
    const tipo = tipoApurado(request);
    if (!tipo) return response.status(400).json({ error: "Tipo sem apuração." });
    return responder(response, () => apuracaoDoQuadroService.gravar(anoMes(request), tipo, quem(request)));
  },
  movimentosDoMes: (request: Request, response: Response) => responder(response, () => apuracaoDoQuadroService.movimentos(anoMes(request))),
  painel: (request: Request, response: Response) => {
    // Sem o ano (12/11/2026), o da competência mais recente do Quadro de Lotação.
    const ano = Number(request.query.ano) || undefined;
    return responder(response, () => painelDoQuadroService.painel(ano));
  },
  /**
   * O Painel de Bordo com os filtros do Filtrar Resultados (09/12/2026), no corpo (as listas de IDs não cabem no endereço): as
   * unidades, os centros de custo, as classificações e o tempo de empresa mínimo e máximo, em meses.
   */
  painelFiltrado: (request: Request, response: Response) => {
    const ids = z.array(z.string().min(1).max(100)).max(5000).default([]);
    const meses = z.number().int().min(0).max(1200).nullish();
    const corpo = z
      .object({ ano: z.number().int().min(2000).max(2100).nullish(), unidades: ids, centros: ids, classificacoes: ids, tempoMinimo: meses, tempoMaximo: meses })
      .safeParse(request.body ?? {});
    if (!corpo.success) return response.status(400).json({ error: "Filtros inválidos: o tempo de empresa vai em meses inteiros, a partir de zero." });
    const { ano, tempoMinimo, tempoMaximo, ...listas } = corpo.data;
    if (tempoMinimo != null && tempoMaximo != null && tempoMinimo > tempoMaximo) return response.status(400).json({ error: "O tempo de empresa mínimo passa do máximo." });
    return responder(response, () => painelDoQuadroService.painel(ano ?? undefined, { ...listas, tempoMinimo: tempoMinimo ?? null, tempoMaximo: tempoMaximo ?? null }));
  },
  /** As listas do Filtrar Resultados (09/12/2026): as unidades, os centros de custo do Quadro de Lotação e as classificações. */
  filtrosDoPainel: (_request: Request, response: Response) => responder(response, () => painelDoQuadroService.opcoesDosFiltros()),

  /** A importação da planilha de Cargos ou do Lançamento Inicial: a prévia, ou (gravar=1) a importação. */
  async importar(request: Request, response: Response) {
    const tipo = String(request.params.tipo) as TipoImportacaoColaboradores;
    const query = z
      .object({ nomeArquivo: z.string().trim().min(1).max(255), competencia: z.string().optional(), gravar: z.enum(["0", "1"]).optional() })
      .safeParse(request.query);
    if (!TIPOS_IMPORTACAO_COLABORADORES.includes(tipo) || !query.success) return response.status(400).json({ error: "Informe o nome do arquivo." });
    if (!Buffer.isBuffer(request.body)) return response.status(400).json({ error: "Envie o arquivo no corpo da requisição." });
    try {
      const data = await importacaoColaboradoresService.importar({
        tipo,
        nomeArquivo: query.data.nomeArquivo,
        competencia: query.data.competencia,
        conteudo: request.body,
        gravar: query.data.gravar === "1",
        usuarioId: request.user!.sub,
      });
      return response.json({ data });
    } catch (error) {
      if (error instanceof ImportacaoColaboradoresError) return response.status(error.status).json({ error: error.message });
      throw error;
    }
  },

  /**
   * O Exportar dos Cargos (07/12/2026, pedido do Adão): os cargos da tabela da tela (`ids`, na ordem dela; sem eles, todos) em Excel
   * (com as colunas do modal, para preencher e importar de volta) ou em PDF (uma ficha por cargo).
   */
  async exportarCargos(request: Request, response: Response) {
    const formato = request.query.formato === "pdf" ? "pdf" : "xlsx";
    const b = z.object({ ids: z.array(z.string().min(1).max(100)).max(5000).nullish() }).safeParse(request.body ?? {});
    if (!b.success) return response.status(400).json({ error: "Lista de cargos inválida." });
    const x = await exportarCargos(b.data.ids ?? null, formato, request.user!.nome);
    await auditar({
      usuarioId: request.user!.sub,
      usuarioNome: request.user!.nome,
      acao: "EXPORTACAO",
      entidade: "tela",
      entidadeId: "/cadastros-auxiliares/gestao-de-colaboradores/cargos",
      metadados: { tela: "/cadastros-auxiliares/gestao-de-colaboradores/cargos", titulo: "Gestão de Colaboradores · Cargos", formato, linhas: x.linhas, arquivo: x.nomeArquivo },
    });
    response.setHeader("Content-Type", x.tipo);
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="${x.nomeArquivo.normalize("NFD").replace(/[^\x20-\x7e]/g, "")}"; filename*=UTF-8''${encodeURIComponent(x.nomeArquivo)}`,
    );
    return response.send(Buffer.from(x.conteudo));
  },
};
