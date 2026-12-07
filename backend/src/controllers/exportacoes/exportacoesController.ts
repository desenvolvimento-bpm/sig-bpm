import type { Request, Response } from "express";
import { z } from "zod";

import { auditar } from "../../services/auditoriaService.js";
import { exportarTabela, exportarTabelasDoModal } from "../../services/exportacoes/exportacaoTabelaService.js";

/** O Exportar das tabelas das telas (30/10/2026): a tabela que a tela mostra, em Excel ou PDF. */

const colunasSchema = z
  .array(z.object({ rotulo: z.string().trim().min(1).max(120), tipo: z.enum(["texto", "numero", "moeda"]) }))
  .min(1)
  .max(80);
const celulaSchema = z.object({ texto: z.string().max(4000), numero: z.number().finite().nullable() });
const tabelaSchema = z.object({
  titulo: z.string().trim().min(1).max(200),
  subtitulo: z.string().trim().max(400).nullable().default(null),
  /** A tela de onde veio (para a auditoria). */
  tela: z.string().trim().max(200).nullable().default(null),
  colunas: colunasSchema,
  linhas: z.array(z.array(celulaSchema)).max(100_000),
});
/** As tabelas de um modal com extratos (07/12/2026): cada uma com o nome (o da aba), as colunas, as linhas e a linha do total. */
const tabelasSchema = z.object({
  titulo: z.string().trim().min(1).max(200),
  subtitulo: z.string().trim().max(600).nullable().default(null),
  tela: z.string().trim().max(200).nullable().default(null),
  tabelas: z
    .array(
      z.object({
        nome: z.string().trim().min(1).max(120),
        colunas: colunasSchema,
        linhas: z.array(z.array(celulaSchema)).max(100_000),
        total: z.array(celulaSchema).nullable().default(null),
      }),
    )
    .min(1)
    .max(30),
});

export const exportacoesController = {
  async tabela(request: Request, response: Response) {
    const formato = request.query.formato === "pdf" ? "pdf" : "xlsx";
    const b = tabelaSchema.safeParse(request.body);
    if (!b.success) return response.status(400).json({ error: b.error.issues[0]?.message ?? "Tabela inválida" });
    const x = exportarTabela(b.data, formato, request.user!.nome);
    await auditar({
      usuarioId: request.user!.sub,
      usuarioNome: request.user!.nome,
      acao: "EXPORTACAO",
      entidade: "tela",
      entidadeId: b.data.tela,
      metadados: { tela: b.data.tela, titulo: b.data.titulo, formato, linhas: b.data.linhas.length, arquivo: x.nomeArquivo },
    });
    response.setHeader("Content-Type", x.tipo);
    response.setHeader("Content-Disposition", `attachment; filename="${x.nomeArquivo.normalize("NFD").replace(/[^\x20-\x7e]/g, "")}"; filename*=UTF-8''${encodeURIComponent(x.nomeArquivo)}`);
    return response.send(Buffer.from(x.conteudo));
  },

  /** As tabelas de um modal com extratos (07/12/2026, pedido do Adão), num Excel com uma aba por tabela. */
  async tabelas(request: Request, response: Response) {
    const b = tabelasSchema.safeParse(request.body);
    if (!b.success) return response.status(400).json({ error: b.error.issues[0]?.message ?? "Tabelas inválidas" });
    const x = exportarTabelasDoModal(b.data, request.user!.nome);
    await auditar({
      usuarioId: request.user!.sub,
      usuarioNome: request.user!.nome,
      acao: "EXPORTACAO",
      entidade: "tela",
      entidadeId: b.data.tela,
      metadados: { tela: b.data.tela, titulo: b.data.titulo, formato: "xlsx", tabelas: b.data.tabelas.map((t) => ({ nome: t.nome, linhas: t.linhas.length })), arquivo: x.nomeArquivo },
    });
    response.setHeader("Content-Type", x.tipo);
    response.setHeader("Content-Disposition", `attachment; filename="${x.nomeArquivo.normalize("NFD").replace(/[^\x20-\x7e]/g, "")}"; filename*=UTF-8''${encodeURIComponent(x.nomeArquivo)}`);
    return response.send(Buffer.from(x.conteudo));
  },
};
