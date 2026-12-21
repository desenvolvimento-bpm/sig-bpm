import type { Request, Response } from "express";
import { z } from "zod";

import { auditar } from "../../services/auditoriaService.js";
import { ABAS_DA_FERRAMENTA, ExternoError, ferramentaPlanejamento, type AbaDaFerramenta } from "../../services/conectividade/ferramentaPlanejamento.js";
import { enderecoDe } from "./conectividadeController.js";
import { totvsRm, TotvsRmError } from "../../services/conectividade/totvsRm.js";
import { plannix } from "../../services/conectividade/plannix.js";
import { PlannixError } from "../../services/plannix/clientePlannix.js";

/**
 * A tela Externo da Central de Conectividade (27/11/2026, pedido do Adão), aba Ferramenta de Planejamento: a situação da
 * integração, o Testar Chave e as APIs do Resultado Vendido — as mesmas chamadas que o Importar Resultados dos Cenários
 * Analíticos / Premissas usa. A chave de API fica no .env do servidor (regra do TI, 30/11/2026): a tela só diz se ela está
 * configurada. Os erros da Ferramenta nunca saem como 401 (no SIG, ele desconecta o usuário).
 */

const idSchema = z.string().trim().min(1).max(100);
const premissasSchema = z.object({
  ano: z.coerce.number().int().min(2000).max(2100),
  aba: z.enum(Object.keys(ABAS_DA_FERRAMENTA) as [AbaDaFerramenta, ...AbaDaFerramenta[]]).optional(),
});

/** A resposta de uma chamada à Ferramenta, com o erro dela (ExternoError) no formato do SIG. */
async function responder(response: Response, fn: () => Promise<unknown>) {
  const inicio = Date.now();
  try {
    return response.json({ data: await fn(), meta: { ms: Date.now() - inicio } });
  } catch (e) {
    if (e instanceof ExternoError) return response.status(e.status).json({ error: e.message, codigo: e.codigo });
    throw e;
  }
}

export const externoController = {
  /** GET /conectividade/externo/totvs-rm: a conexão com o TOTVS RM (sem a senha) e as sentenças que o SIG usa (14/12/2026). */
  situacaoRm(_request: Request, response: Response) {
    return response.json({ data: totvsRm.situacao() });
  },

  /** GET /conectividade/externo/totvs-rm/teste: o Testar Conexão (uma sentença leve, só leitura). */
  async testarRm(_request: Request, response: Response) {
    try {
      return response.json({ data: await totvsRm.testarConexao() });
    } catch (e) {
      if (e instanceof TotvsRmError) return response.status(e.status).json({ error: e.message });
      throw e;
    }
  },

  /** GET /conectividade/externo/plannix: o endereço, se a chave está configurada (sim/não) e as rotas das importações (17/12/2026). */
  situacaoPlannix(_request: Request, response: Response) {
    return response.json({ data: plannix.situacao() });
  },

  /** GET /conectividade/externo/plannix/teste: o Testar Chave (o GET /test do Plannix, fora do limite das consultas /bi). */
  async testarPlannix(_request: Request, response: Response) {
    try {
      return response.json({ data: await plannix.testarChave() });
    } catch (e) {
      if (e instanceof PlannixError) return response.status(e.status).json({ error: e.message, codigo: e.codigo });
      throw e;
    }
  },

  /** GET /conectividade/externo/planejamento: o endereço, se a chave está configurada (sim/não) e o X-Origem. */
  situacao(_request: Request, response: Response) {
    return response.json({ data: ferramentaPlanejamento.situacao() });
  },

  /** GET /conectividade/externo/planejamento/chave: o Testar Chave (um GET na lista das simulações, com a chave). */
  async testarChave(_request: Request, response: Response) {
    return responder(response, () => ferramentaPlanejamento.testarChave());
  },

  /** GET /conectividade/externo/planejamento/simulacoes: a lista das simulações do Resultado Vendido (rv-simulacoes). */
  async simulacoes(_request: Request, response: Response) {
    return responder(response, () => ferramentaPlanejamento.simulacoes());
  },

  /** GET /conectividade/externo/planejamento/simulacoes/:id: uma simulação (rv-simulacao). */
  async simulacao(request: Request, response: Response) {
    const id = idSchema.safeParse(request.params.id);
    if (!id.success) return response.status(400).json({ error: "Simulação inválida." });
    return responder(response, () => ferramentaPlanejamento.simulacao(id.data));
  },

  /**
   * GET /conectividade/externo/planejamento/simulacoes/:id/premissas-sig?ano=&aba=: as premissas do SIG (rv-premissas-sig). Na
   * Auditoria, quem leu (a chave é a do SIG, de todos), a simulação, o ano e o calculadoEm.
   */
  async premissasSig(request: Request, response: Response) {
    const id = idSchema.safeParse(request.params.id);
    const q = premissasSchema.safeParse(request.query);
    if (!id.success || !q.success) return response.status(400).json({ error: "Informe a simulação e o ano (e, se quiser, a aba: matriz, filial, servicos ou indicadores)." });
    return responder(response, async () => {
      const p = await ferramentaPlanejamento.premissasSig(id.data, q.data.ano, q.data.aba);
      void auditar({
        usuarioId: request.user!.sub,
        usuarioNome: request.user!.nome,
        acao: "LEITURA_EXTERNA",
        entidade: "sistema_externo",
        entidadeId: "ferramenta-planejamento",
        ip: enderecoDe(request),
        userAgent: request.get("user-agent") ?? null,
        metadados: { sistema: "Ferramenta de Planejamento", api: "rv-premissas-sig", origem: "Teste da tela Externo", simulacao: p.simulacao, ano: p.ano, aba: q.data.aba ?? null, calculadoEm: p.calculadoEm },
      });
      return p;
    });
  },
};
