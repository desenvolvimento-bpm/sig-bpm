import { getPrismaClient } from "../../config/prisma.js";
import { codigosDeOrigem, descricaoAgrupada, NOME_DO_CS } from "../relatorios/custosDeServicosAgrupados.js";
import { CenarioError } from "./cenariosService.js";

/**
 * As Contas do Balancete de uma conta da DRE (13/11/2026, pedido do Adão: o botão das contas em Premissas / Centros de
 * Custo e em Resultados dos Cenários Analíticos): as contas do RM (Contas de Resultado) cuja Linha da DRE é a linha
 * clicada, as ativas primeiro, pela conta. Numa linha agrupada dos Custos de Serviços (07/12/2026: o CS e as receitas de
 * serviços), as contas das linhas de origem juntas.
 */
export async function contasDoBalancete(codigo: string) {
  const db = getPrismaClient();
  const origens = codigosDeOrigem(codigo);
  const linhas = await db.linhaDRE.findMany({
    where: { codigo: { in: origens ?? [codigo] } },
    select: { id: true, codigo: true, descricao: true, grupo: true, grupoSigla: true, atribuicao: true },
  });
  if (!linhas.length) throw new CenarioError(404, `A conta ${codigo} não está na Estrutura da DRE.`);
  const contas = await db.contaResultado.findMany({
    where: { linhaDREId: { in: linhas.map((l) => l.id) } },
    orderBy: [{ ativo: "desc" }, { conta: "asc" }, { reduzido: "asc" }],
    select: { reduzido: true, conta: true, descricao: true, departamento: true, balde: true, ativo: true },
  });
  const { id: _id, ...daLinha } = linhas[0];
  if (!origens) return { linha: daLinha, contas };
  const doCS = codigo.startsWith("CS.");
  return {
    linha: { ...daLinha, codigo, descricao: descricaoAgrupada(codigo, daLinha.descricao), ...(doCS ? { grupo: NOME_DO_CS, grupoSigla: "CS" } : {}) },
    contas,
  };
}
