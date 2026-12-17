import { getPrismaClient } from "../../config/prisma.js";
import { plural } from "../../utils/plural.js";

/**
 * As linhas recusadas do Cubo Contábil em vigor que agora entram (16/12/2026, pedido do Adão): a importação recusa a linha de
 * uma conta que não está no cadastro de contas de resultado (CONTA_NAO_CADASTRADA); cadastrada a conta depois, a linha só entra
 * com uma nova importação, e o arquivo é o mesmo. A prévia da importação marca o mês para importar, e o Apurar e o Fechar avisam.
 * As outras recusas do Cubo Contábil são do próprio arquivo (filial, valor, total, linha repetida) e não mudam com o cadastro.
 */
export type ContaQueAgoraEntra = { reduzido: string; descricao: string; linhas: number; valor: number };
export type RecusasQueAgoraEntram = { linhas: number; valor: number; contas: ContaQueAgoraEntra[] };

type Recusa = { codigo?: unknown; reduzido?: unknown; valor?: unknown };

/** As recusas por conta sem cadastro cujas contas estão no cadastro de agora (o do exercício da vez); null sem nenhuma. */
export function recusasQueEntramPeloCadastro(recusas: unknown, cadastradas: Map<string, string>): RecusasQueAgoraEntram | null {
  if (!Array.isArray(recusas)) return null;
  const porConta = new Map<string, ContaQueAgoraEntra>();
  for (const r of recusas as Recusa[]) {
    if (r?.codigo !== "CONTA_NAO_CADASTRADA" || typeof r.reduzido !== "string") continue;
    const descricao = cadastradas.get(r.reduzido);
    if (descricao === undefined) continue;
    const conta = porConta.get(r.reduzido) ?? { reduzido: r.reduzido, descricao, linhas: 0, valor: 0 };
    conta.linhas++;
    conta.valor += Number(r.valor) || 0;
    porConta.set(r.reduzido, conta);
  }
  if (porConta.size === 0) return null;
  const contas = [...porConta.values()].sort((a, b) => a.reduzido.localeCompare(b.reduzido));
  return {
    linhas: contas.reduce((t, c) => t + c.linhas, 0),
    valor: Math.round(contas.reduce((t, c) => t + c.valor, 0) * 100) / 100,
    contas,
  };
}

/** As recusas que agora entram do Cubo Contábil em vigor na competência (no cadastro do exercício da vez); null sem nenhuma. */
export async function recusasQueAgoraEntram(competenciaId: string): Promise<RecusasQueAgoraEntram | null> {
  const prisma = getPrismaClient();
  const vigente = await prisma.importacao.findFirst({
    where: { competenciaId, tipo: "BALANCETE", status: "CONCLUIDA", comparacao: false, substituidaEm: null, linhasRejeitadas: { gt: 0 } },
    orderBy: { importadoEm: "desc" },
    select: { relatorioErros: true },
  });
  if (!vigente || !Array.isArray(vigente.relatorioErros)) return null;
  const reduzidos = [
    ...new Set(
      (vigente.relatorioErros as Recusa[]).filter((r) => r?.codigo === "CONTA_NAO_CADASTRADA" && typeof r.reduzido === "string").map((r) => r.reduzido as string),
    ),
  ];
  if (reduzidos.length === 0) return null;
  const contas = await prisma.contaResultado.findMany({ where: { reduzido: { in: reduzidos } }, select: { reduzido: true, descricao: true } });
  return recusasQueEntramPeloCadastro(vigente.relatorioErros, new Map(contas.map((c) => [c.reduzido, c.descricao])));
}

const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "a conta 968991 (DEPRECIACAO …)" ou "as contas 968990 (…) e 968991 (…)" ("da conta", "das contas" com `de`), até 5 e "e mais N". */
function asContas(contas: ContaQueAgoraEntra[], de = false) {
  const nomes = contas.slice(0, 5).map((c) => `${c.reduzido} (${c.descricao})`);
  const resto = contas.length - nomes.length;
  if (contas.length === 1) return `${de ? "da" : "a"} conta ${nomes[0]}`;
  const lista = resto > 0 ? `${nomes.join(", ")} e mais ${resto}` : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  return `${de ? "das" : "as"} contas ${lista}`;
}

/**
 * O aviso: na prévia da importação (o mês volta a importar; na competência fechada, só depois de reabri-la) e no Apurar e no Fechar
 * (a linha não está nos resultados até a nova importação).
 */
export function textoDasRecusas(r: RecusasQueAgoraEntram, onde: "previa" | "previaFechada" | "apuracao") {
  const linhas = `${r.linhas} ${plural(r.linhas, "linha recusada", "linhas recusadas")}`;
  const contas = asContas(r.contas);
  const cadastradas = r.contas.length === 1 ? "já está cadastrada" : "já estão cadastradas";
  if (onde === "apuracao") {
    return (
      `O Cubo Contábil em vigor tem ${linhas} (${reais(r.valor)}) ${asContas(r.contas, true)}, que ${cadastradas}: ${plural(r.linhas, "ela não está", "elas não estão")} nos ` +
      `resultados. Importe o Cubo Contábil de novo (Importações) e reapure.`
    );
  }
  const entram = plural(r.linhas, "entra", "entram");
  return `${linhas} no Cubo Contábil em vigor agora ${entram} (${reais(r.valor)}): ${contas} ${cadastradas}.${onde === "previaFechada" ? ` Reabra a competência para ${plural(r.linhas, "importá-la", "importá-las")}.` : ""}`;
}
