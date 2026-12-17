import { readFile } from "node:fs/promises";

import { getPrismaClient } from "../../../config/prisma.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { logger } from "../../../utils/logger.js";
import { dataDeCorte, gravarSaldosDoRm, saldosDaParte } from "../../estoque/estoqueDoRm.js";
import { caminhoDoArquivo } from "../arquivosImportados.js";
import { ehRetratoDoRm, lerRetrato, origemDoRetrato } from "../rm/retratoDoRm.js";
import { recusarImportacao, registrarProgresso } from "../statusImportacao.js";

class Recusa extends Error {}

/**
 * O Saldo do Estoque do mês pelo TOTVS RM (15/12/2026, Fase 2 do SIG; decisão do Adão: o volume do RM e o valor de custo do
 * RM): a posição das peças acabadas no último dia do mês (BPM.CONTR.015.1), do retrato da busca, por obra e linha. Com ele em
 * vigor, o saldo de estoque da competência (Prévias › Estoque) é o do RM, e o movimento do mês é a diferença para o saldo
 * anterior; sem ele, a apuração calcula o saldo pela produção e pela expedição. O saldo congelado pela apuração da competência
 * fica como está: reapurar a competência aplica a posição do RM.
 */
export async function processarEstoque(importacaoId: string): Promise<void> {
  const prisma = getPrismaClient();
  try {
    const importacao = await prisma.importacao.findUniqueOrThrow({
      where: { id: importacaoId },
      select: { hashArquivo: true, competenciaId: true, competencia: { select: { ano: true, mes: true } } },
    });
    const conteudo = await readFile(caminhoDoArquivo(importacao.hashArquivo));
    if (!ehRetratoDoRm(conteudo)) throw new Recusa("O Saldo do Estoque vem só do TOTVS RM (a origem TOTVS RM do Importar).");
    const parte = lerRetrato(conteudo, importacao.hashArquivo).tipos.ESTOQUE;
    if (!parte) throw new Recusa("A busca no TOTVS RM não trouxe o saldo do estoque.");
    const corte = dataDeCorte(parte);
    const saldos = await saldosDaParte(prisma, parte);
    if (saldos.length === 0) throw new Recusa(`O TOTVS RM não tem peças acabadas com saldo${corte ? ` em ${corte}` : ""}.`);
    await registrarProgresso(importacaoId, 50);

    const { competenciaId } = importacao;
    await prisma.$transaction(
      async (tx) => {
        const competencia = await tx.competencia.findUniqueOrThrow({ where: { id: competenciaId }, select: { id: true, ano: true, mes: true, status: true } });
        if (competencia.status === "FECHADA") throw new Recusa("A competência está fechada: o saldo do estoque não pode ser importado nela.");
        // O saldo congelado pela apuração fica como está; reapurar a competência aplica a posição do RM.
        const congelado = (await tx.estoqueSaldo.count({ where: { competenciaId, congelado: true } })) > 0;
        const gravado = congelado ? null : await gravarSaldosDoRm(tx, competencia, saldos);
        const anteriores = (
          await tx.importacao.findMany({ where: { competenciaId, tipo: "ESTOQUE", status: "CONCLUIDA", substituidaEm: null, id: { not: importacaoId } }, select: { id: true } })
        ).map((a) => a.id);
        if (anteriores.length) await tx.importacao.updateMany({ where: { id: { in: anteriores } }, data: { substituidaEm: new Date() } });
        const porLinha = new Map<string, { saldos: number; volume: Prisma.Decimal; valor: Prisma.Decimal }>();
        for (const s of saldos) {
          const t = porLinha.get(s.linha) ?? { saldos: 0, volume: new Prisma.Decimal(0), valor: new Prisma.Decimal(0) };
          porLinha.set(s.linha, { saldos: t.saldos + 1, volume: t.volume.plus(s.volume), valor: t.valor.plus(s.valor) });
        }
        await tx.importacao.update({
          where: { id: importacaoId },
          data: {
            status: "CONCLUIDA",
            progresso: 100,
            linhasLidas: parte.lidas,
            linhasAceitas: parte.linhas.length,
            linhasRejeitadas: 0,
            linhasIgnoradas: parte.lidas - parte.linhas.length,
            relatorioErros: [],
            resumo: {
              aba: origemDoRetrato(parte),
              dataDeCorte: corte,
              saldos: saldos.length,
              obrasCriadas: gravado?.obrasCriadas ?? 0,
              aplicado: !congelado,
              fora: parte.fora,
              porLinha: [...porLinha].map(([linha, t]) => ({ linha, saldos: t.saldos, volume: t.volume.toFixed(3), valor: t.valor.toFixed(2) })),
            },
          },
        });
      },
      { timeout: 120_000 },
    );
    logger("info", "Saldo do estoque importado do TOTVS RM", { importacaoId, saldos: saldos.length });
  } catch (error) {
    if (error instanceof Recusa) {
      await recusarImportacao(importacaoId, error.message);
      return;
    }
    logger("error", "Falha ao processar o saldo do estoque", { importacaoId, error: error instanceof Error ? error.message : String(error) });
    await recusarImportacao(importacaoId, "Erro inesperado no processamento. Nada foi gravado. Se persistir, encaminhe o caso ao responsável pelo sistema.");
  }
}
