import type { Request, Response } from "express";
import { z } from "zod";

import { alcancaLista } from "../../services/acesso/acesso.js";
import {
  importacoesService,
  RegraImportacaoError,
} from "../../services/importacoes/importacoesService.js";
import { buscasNoRm } from "../../services/importacoes/rm/buscasNoRm.js";
import { buscasNoPlannix } from "../../services/importacoes/plannix/buscasNoPlannix.js";
import {
  anoMesSchema,
  receberImportacaoSchema,
} from "../../schemas/importacoes/importacaoSchemas.js";

function responderRegra(response: Response, error: unknown) {
  if (error instanceof RegraImportacaoError) {
    return response.status(error.status).json({
      error: error.message,
      codigo: error.codigo,
      detalhes: error.detalhes,
    });
  }
  throw error;
}

export const importacoesController = {
  async receber(request: Request, response: Response) {
    const competencia = anoMesSchema.safeParse(request.params.anoMes);
    const parametros = receberImportacaoSchema.safeParse(request.query);
    if (!competencia.success || !parametros.success) {
      return response.status(400).json({
        error: "Dados inválidos",
        details: [
          ...(competencia.error?.issues ?? []),
          ...(parametros.error?.issues ?? []),
        ],
      });
    }
    // Recorte por setor (Passo 22): quem tem setores só importa as listas deles.
    if (!alcancaLista(request.user!.acesso, parametros.data.tipo)) {
      return response.status(403).json({ error: "Este tipo de arquivo não é de um setor seu." });
    }
    if (!Buffer.isBuffer(request.body)) {
      return response
        .status(400)
        .json({ error: "Envie o arquivo no corpo da requisição." });
    }

    try {
      const data = await importacoesService.receber({
        ...competencia.data,
        ...parametros.data,
        conteudo: request.body,
        usuarioId: request.user!.sub,
      });
      // 202: o arquivo foi aceito para processamento, que segue em segundo plano.
      return response.status(202).json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** Importação em lote, passo 1: a prévia das abas do arquivo (ou, com `tipo`, só a dele), sem importar. */
  async analisarLote(request: Request, response: Response) {
    const competencia = anoMesSchema.safeParse(request.params.anoMes);
    const nome = z.string().trim().min(1).max(255).safeParse(request.query.nomeArquivo);
    const tipo = receberImportacaoSchema.shape.tipo.optional().safeParse(request.query.tipo);
    if (!competencia.success || !nome.success || !tipo.success) return response.status(400).json({ error: "Informe a competência e o nome do arquivo." });
    if (!Buffer.isBuffer(request.body)) return response.status(400).json({ error: "Envie o arquivo no corpo da requisição." });
    try {
      const data = await importacoesService.analisarLote({
        ...competencia.data,
        nomeArquivo: nome.data,
        tipo: tipo.data,
        conteudo: request.body,
        alcanca: (tipo) => alcancaLista(request.user!.acesso, tipo),
      });
      return response.json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** Importação em lote, passo 2: importa, mês a mês, o que a prévia indicou. */
  async importarLote(request: Request, response: Response) {
    const competencia = anoMesSchema.safeParse(request.params.anoMes);
    const corpo = z
      .object({
        hash: z.string().regex(/^[0-9a-f]{64}$/),
        nomeArquivo: z.string().trim().min(1).max(255),
        reimportar: z.boolean().optional(),
        tipo: receberImportacaoSchema.shape.tipo.optional(),
      })
      .safeParse(request.body);
    if (!competencia.success || !corpo.success) return response.status(400).json({ error: "Dados inválidos." });
    try {
      const data = await importacoesService.importarLote({
        ...competencia.data,
        ...corpo.data,
        usuarioId: request.user!.sub,
        alcanca: (tipo) => alcancaLista(request.user!.acesso, tipo),
      });
      return response.status(202).json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** Os tipos que também se buscam no TOTVS RM (Fase 2, 14/12/2026) e se o RM está configurado neste servidor. */
  async rmDisponivel(_request: Request, response: Response) {
    return response.json({ data: buscasNoRm.disponiveis() });
  },

  /** Começa a busca no RM, em segundo plano, de um tipo ou (sem tipo, o Importar Dados) de todos: a prévia sai na situação da busca. */
  async buscarNoRm(request: Request, response: Response) {
    const competencia = anoMesSchema.safeParse(request.params.anoMes);
    const tipo = z.object({ tipo: receberImportacaoSchema.shape.tipo.optional() }).safeParse(request.body ?? {});
    if (!competencia.success || !tipo.success) return response.status(400).json({ error: "Informe a competência." });
    if (tipo.data.tipo && !alcancaLista(request.user!.acesso, tipo.data.tipo)) return response.status(403).json({ error: "Este tipo de arquivo não é de um setor seu." });
    try {
      const data = await buscasNoRm.iniciar({
        ...competencia.data,
        tipo: tipo.data.tipo,
        alcanca: (t) => alcancaLista(request.user!.acesso, t),
      });
      return response.status(202).json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  async situacaoDaBuscaNoRm(request: Request, response: Response) {
    try {
      const data = buscasNoRm.consultar(String(request.params.id), String(request.params.anoMes));
      if (data.tipo && !alcancaLista(request.user!.acesso, data.tipo)) return response.status(403).json({ error: "Este tipo de arquivo não é de um setor seu." });
      return response.json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** Os tipos que também se buscam no Plannix (17/12/2026: Projetos, Produção, Expedição e Montagem) e se ele está configurado. */
  async plannixDisponivel(_request: Request, response: Response) {
    return response.json({ data: buscasNoPlannix.disponiveis() });
  },

  /** Começa a busca no Plannix, em segundo plano, de um tipo ou (sem tipo, o Importar Dados) dos quatro: a prévia sai na situação. */
  async buscarNoPlannix(request: Request, response: Response) {
    const competencia = anoMesSchema.safeParse(request.params.anoMes);
    const tipo = z.object({ tipo: receberImportacaoSchema.shape.tipo.optional() }).safeParse(request.body ?? {});
    if (!competencia.success || !tipo.success) return response.status(400).json({ error: "Informe a competência." });
    if (tipo.data.tipo && !alcancaLista(request.user!.acesso, tipo.data.tipo)) return response.status(403).json({ error: "Este tipo de arquivo não é de um setor seu." });
    try {
      const data = await buscasNoPlannix.iniciar({
        ...competencia.data,
        tipo: tipo.data.tipo,
        alcanca: (t) => alcancaLista(request.user!.acesso, t),
      });
      return response.status(202).json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  async situacaoDaBuscaNoPlannix(request: Request, response: Response) {
    try {
      const data = buscasNoPlannix.consultar(String(request.params.id), String(request.params.anoMes));
      if (data.tipo && !alcancaLista(request.user!.acesso, data.tipo)) return response.status(403).json({ error: "Este tipo de arquivo não é de um setor seu." });
      return response.json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  async listar(request: Request, response: Response) {
    const competencia = anoMesSchema.safeParse(request.params.anoMes);
    if (!competencia.success) {
      return response.status(400).json({ error: "Competência inválida" });
    }
    try {
      const data = await importacoesService.listar(
        competencia.data.ano,
        competencia.data.mes,
      );
      return response.json({ data: { ...data, itens: data.itens.filter((i) => alcancaLista(request.user!.acesso, i.tipo)) } });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  async detalhar(request: Request, response: Response) {
    try {
      const data = await importacoesService.detalhar(String(request.params.id));
      if (!alcancaLista(request.user!.acesso, data.tipo)) return response.status(403).json({ error: "Esta importação não é de um setor seu." });
      return response.json({ data });
    } catch (error) {
      return responderRegra(response, error);
    }
  },
};
