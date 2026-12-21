import type { Request, Response } from "express";
import { z } from "zod";

import { temPermissao } from "../../middlewares/verificarPermissao.js";
import { auditar } from "../../services/auditoriaService.js";
import {
  AcompanhamentoError,
  abaDiaria,
  comercial,
  comparacao,
  exportar,
  gravarPistas,
} from "../../services/acompanhamentoOperacao/acompanhamentoService.js";
import { ABAS, CHAVE_DA_TELA, TELAS, type TelaDoAcompanhamento } from "../../services/acompanhamentoOperacao/definicoes.js";
import { marcacoesParaManter } from "../relatorios/relatoriosController.js";

/**
 * O Acompanhamento da Operação (18/12/2026, pedido do Adão): as abas (o valor de cada dia, ou os cards do Comercial), o Inserir Dados
 * das pistas, a Comparação e o Exportar. Cada aba pede a leitura da tela dela (Produção, Serviços ou Comercial).
 */

async function responder(response: Response, fn: () => Promise<unknown>) {
  try {
    return response.json({ data: await fn() });
  } catch (error) {
    if (error instanceof AcompanhamentoError) return response.status(error.status).json({ error: error.message });
    throw error;
  }
}

const periodo = (request: Request) => ({ ano: Number(request.query.ano ?? request.body?.ano), mes: Number(request.query.mes ?? request.body?.mes) });

/** A aba do endereço (?aba=), se o usuário lê a tela dela; senão, a resposta de erro já foi dada. */
function abaPermitida(request: Request, response: Response) {
  const chave = String(request.query.aba ?? "");
  const aba = ABAS[chave];
  if (!aba) {
    response.status(400).json({ error: "Aba inválida." });
    return null;
  }
  if (!temPermissao(request, `${CHAVE_DA_TELA[aba.tela]}:ler`)) {
    response.status(403).json({ error: "Sem permissão para ler esta tela." });
    return null;
  }
  return aba;
}

const corpoDasPistas = z.object({
  ano: z.number().int(),
  mes: z.number().int(),
  dias: z.array(z.object({ dia: z.number().int(), valor: z.number().nullable() })).max(31),
});

export const acompanhamentoOperacaoController = {
  /** Uma aba: ?aba= (o endereço dela), ?ano= e ?mes=. A do Plannix consulta a rota dela antes (consultarAoAbrir). */
  async aba(request: Request, response: Response) {
    const aba = abaPermitida(request, response);
    if (!aba) return;
    const { ano, mes } = periodo(request);
    return responder(response, () => (aba.tela === "comercial" ? comercial(aba.cards, ano, mes) : abaDiaria(aba.indicador, ano, mes)));
  },

  /** O Inserir Dados da aba Produção (Pistas): as pistas concretadas de cada dia (em branco, sem valor). */
  async gravarPistas(request: Request, response: Response) {
    const corpo = corpoDasPistas.safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Dados inválidos: o exercício, a competência e as pistas de cada dia." });
    const { ano, mes, dias } = corpo.data;
    return responder(response, async () => {
      const r = await gravarPistas(ano, mes, dias, request.user!.sub);
      await auditar({
        usuarioId: request.user!.sub,
        usuarioNome: request.user!.nome,
        acao: "ALTERACAO",
        entidade: "acompanhamento_pistas",
        entidadeId: `${ano}-${String(mes).padStart(2, "0")}`,
        metadados: { dias: dias.length, acumulado: r.acumulado },
      });
      return r;
    });
  },

  /** A Comparação: ?marcacoes= (a da Padrão, ou as da PROVA), com o cenário de cada uma e os indicadores das abas, mês a mês. */
  async comparacao(request: Request, response: Response) {
    return responder(response, () => comparacao(marcacoesParaManter(request.query.marcacoes)));
  },

  /** O Exportar (Excel): ?tela=, ?ano=, ?mes= e, só com a aba aberta, ?aba=; com ?comparaCom=, a Comparação Padrão. */
  async exportar(request: Request, response: Response) {
    const tela = z.enum(TELAS).safeParse(request.query.tela);
    if (!tela.success) return response.status(400).json({ error: "Tela inválida." });
    if (!temPermissao(request, `${CHAVE_DA_TELA[tela.data as TelaDoAcompanhamento]}:ler`)) return response.status(403).json({ error: "Sem permissão para ler esta tela." });
    const aba = request.query.aba ? String(request.query.aba) : undefined;
    const [comparaCom] = marcacoesParaManter(request.query.comparaCom);
    const { ano, mes } = periodo(request);
    try {
      const r = await exportar(tela.data, ano, mes, aba, request.user!.nome, comparaCom);
      await auditar({
        usuarioId: request.user!.sub,
        usuarioNome: request.user!.nome,
        acao: "EXPORTACAO",
        entidade: "acompanhamento_operacao",
        entidadeId: tela.data,
        metadados: { ano, mes, aba: aba ?? null, comparaCom: comparaCom ?? null, arquivo: r.nomeArquivo },
      });
      response.setHeader("Content-Type", r.tipo);
      response.setHeader("Content-Disposition", `attachment; filename="${r.nomeArquivo.normalize("NFD").replace(/[^ -~]/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.nomeArquivo)}`);
      return response.send(Buffer.from(r.conteudo));
    } catch (error) {
      if (error instanceof AcompanhamentoError) return response.status(error.status).json({ error: error.message });
      throw error;
    }
  },
};
