import type { Request, Response } from "express";
import { z } from "zod";

import { anoMesSchema } from "../../schemas/importacoes/importacaoSchemas.js";
import { alcancaLista } from "../../services/acesso/acesso.js";
import { estornosImpostosService, RegraEstornosImpostosError, SETOR_ESTORNOS_IMPOSTOS } from "../../services/listas/estornosImpostos/estornosImpostosService.js";

const aproveitamentosSchema = z.object({
  itens: z
    .array(z.object({ unidade: z.number().int(), imposto: z.enum(["ICMS", "PIS", "COFINS"]), percentual: z.number().finite().min(0).max(1).nullable() }))
    .min(1)
    .max(6),
});
const deParaSchema = z.object({ contaRm: z.string().trim().min(1).max(40), linhaDREId: z.string().uuid().nullable() });
const semEstornoSchema = z.object({ contaRm: z.string().trim().min(1).max(40), semEstorno: z.boolean() });

/** A competência da URL e o recorte por setor (o Alimentador só alcança as listas dos seus setores); null: já respondeu. */
function competencia(request: Request, response: Response) {
  const c = anoMesSchema.safeParse(request.params.anoMes);
  if (!c.success) {
    response.status(400).json({ error: "Competência inválida" });
    return null;
  }
  if (!alcancaLista(request.user!.acesso, SETOR_ESTORNOS_IMPOSTOS)) {
    response.status(403).json({ error: "Esta lista não é de um setor seu." });
    return null;
  }
  return c.data;
}

function responderRegra(response: Response, error: unknown) {
  if (error instanceof RegraEstornosImpostosError) return response.status(error.status).json({ error: error.message });
  throw error;
}

/** A aba Estornos de Impostos das Listas (16/12/2026): o mês, a busca no RM, os aproveitamentos, a Conta da DRE e as pendências. */
export const estornosImpostosController = {
  /** GET /competencias/:anoMes/listas/estornos-de-impostos */
  async doMes(request: Request, response: Response) {
    const c = competencia(request, response);
    if (!c) return;
    try {
      return response.json({ data: await estornosImpostosService.doMes(c.ano, c.mes) });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** GET …/estornos-de-impostos/pendencias: as unidades com o aproveitamento por gravar (o número da etapa Listas). */
  async pendencias(request: Request, response: Response) {
    const c = competencia(request, response);
    if (!c) return;
    try {
      return response.json({ data: await estornosImpostosService.pendencias(c.ano, c.mes) });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** POST …/estornos-de-impostos/buscar: começa a busca no TOTVS RM (em segundo plano). */
  async buscar(request: Request, response: Response) {
    const c = competencia(request, response);
    if (!c) return;
    try {
      return response.status(202).json({ data: await estornosImpostosService.buscar(c.ano, c.mes, request.user!.sub) });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** GET …/estornos-de-impostos/buscar/:id: a situação da busca. */
  async situacaoDaBusca(request: Request, response: Response) {
    const c = competencia(request, response);
    if (!c) return;
    try {
      return response.json({ data: estornosImpostosService.situacaoDaBusca(String(request.params.id), String(request.params.anoMes)) });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** PUT …/estornos-de-impostos/aproveitamentos ({ itens: [{ unidade, imposto, percentual }] }, percentual em fração; null apaga). */
  async gravarAproveitamentos(request: Request, response: Response) {
    const c = competencia(request, response);
    if (!c) return;
    const corpo = aproveitamentosSchema.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Aproveitamentos inválidos: a unidade, o imposto e o percentual de 0% a 100%." });
    try {
      return response.json({ data: await estornosImpostosService.gravarAproveitamentos(c.ano, c.mes, corpo.data.itens, request.user!.sub) });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** PUT …/estornos-de-impostos/de-para ({ contaRm, linhaDREId }; linhaDREId null: Fora dos Créditos). */
  async gravarDePara(request: Request, response: Response) {
    const c = competencia(request, response);
    if (!c) return;
    const corpo = deParaSchema.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Informe a conta do RM e a Conta da DRE (ou Fora dos Créditos)." });
    try {
      return response.json({ data: await estornosImpostosService.gravarDePara(c.ano, c.mes, corpo.data.contaRm, corpo.data.linhaDREId, request.user!.sub) });
    } catch (error) {
      return responderRegra(response, error);
    }
  },

  /** PUT …/estornos-de-impostos/sem-estorno ({ contaRm, semEstorno }). */
  async gravarSemEstorno(request: Request, response: Response) {
    const c = competencia(request, response);
    if (!c) return;
    const corpo = semEstornoSchema.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Informe a conta do RM e se ela fica Sem Estorno." });
    try {
      return response.json({ data: await estornosImpostosService.gravarSemEstorno(c.ano, c.mes, corpo.data.contaRm, corpo.data.semEstorno, request.user!.sub) });
    } catch (error) {
      return responderRegra(response, error);
    }
  },
};
