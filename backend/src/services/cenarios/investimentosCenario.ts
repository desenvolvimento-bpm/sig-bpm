import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";

/**
 * Os investimentos e o extra-operacional dos cenários analíticos (13/10/2026, etapa 4), nas abas Investimentos e
 * Extra-Operacional da tela Premissas:
 *
 * - a Depreciação Base de cada unidade, mês a mês (digitada, ou da referência), na conta de depreciação dela: o
 *   maquinário de produção na Matriz e na Filial (CPP), o de serviços em Serviços (CSM) e o patrimônio em Despesas e
 *   Extra (DA); gravada nas premissas com a venda BASE e a chave "unidade|conta";
 * - os investimentos: cada um deprecia, a partir do mês de início e pela vida útil, (valor total − valor pós uso) ÷ vida
 *   útil por mês, somado à depreciação base da conta (19/10/2026: sem o ROI, o Ganho Previsto e a Receita Bruta Prevista);
 * - o extra-operacional, mês a mês, como os Lançamentos Manuais do fechamento: o imposto de renda e a contribuição
 *   social e as receitas e despesas financeiras, no Extra-Operacional (antes de 27/11/2026, Despesas e Extra) e no RN (no RN,
 *   também as Assessorias e Consultorias da DA, 26/11/2026); gravado nas premissas com a venda EXTRA e a chave "unidade|conta".
 */

export const VENDA_BASE = "BASE";
export const VENDA_EXTRA = "EXTRA";

/** As contas de depreciação de cada unidade (a Matriz e a Filial usam a mesma). */
export const CONTAS_DEPRECIACAO: Array<{ unidade: 1 | 2 | 3 | 4; nomeUnidade: string; conta: string; rotulo: string }> = [
  { unidade: 1, nomeUnidade: "Matriz", conta: "CPP.D.DEPRECIACAO_DO_MAQUINARIO", rotulo: "Depreciação do Maquinário de Produção" },
  { unidade: 2, nomeUnidade: "Filial", conta: "CPP.D.DEPRECIACAO_DO_MAQUINARIO", rotulo: "Depreciação do Maquinário de Produção" },
  { unidade: 3, nomeUnidade: "Serviços", conta: "CSM.D.DEPRECIACAO_DO_MAQUINARIO", rotulo: "Depreciação do Maquinário de Serviços" },
  { unidade: 4, nomeUnidade: "Despesas", conta: "DA.D.DEPRECIACAO_DO_PATRIMONIO", rotulo: "Depreciação do Patrimônio" },
];
export const contaDeDepreciacao = (unidade: number) => CONTAS_DEPRECIACAO.find((c) => c.unidade === unidade);

/**
 * A Depreciação do Patrimônio dos outros departamentos de Despesas (08/12/2026, pedido do Adão: "Inclua as contas de Depreciação em
 * DL, DT e DC"): a de um investimento de Despesas vai para a conta do Departamento dele; o Administrativo, o Extra-Operacional e o
 * investimento sem Departamento ficam na das Despesas Administrativas (a da unidade, que também tem a Depreciação Base).
 */
export const CONTAS_DO_PATRIMONIO_POR_DEPARTAMENTO: Record<string, string> = {
  LOGISTICA: "DL.D.DEPRECIACAO_DO_PATRIMONIO",
  TECNICO: "DT.D.DEPRECIACAO_DO_PATRIMONIO",
  COMERCIAL: "DC.D.DEPRECIACAO_DO_PATRIMONIO",
};

/** A conta de depreciação de um investimento: a da unidade e, em Despesas, a do Departamento dele (08/12/2026). */
export const contaDoInvestimento = (unidade: number, departamento: string | null | undefined) =>
  (unidade === 4 && departamento ? CONTAS_DO_PATRIMONIO_POR_DEPARTAMENTO[departamento] : undefined) ?? contaDeDepreciacao(unidade)?.conta ?? null;

/** Todas as contas em que a depreciação entra, com a unidade (a DRE gravada as tem nela): as das unidades e as dos departamentos de Despesas. */
export const CONTAS_DA_DEPRECIACAO: Array<{ unidade: 1 | 2 | 3 | 4; conta: string }> = [
  ...CONTAS_DEPRECIACAO.map((c) => ({ unidade: c.unidade, conta: c.conta })),
  ...Object.values(CONTAS_DO_PATRIMONIO_POR_DEPARTAMENTO).map((conta) => ({ unidade: 4 as const, conta })),
];

/**
 * As unidades do extra-operacional: o Extra-Operacional (27/11/2026, o teste da separação; antes, a 4, Despesas e Extra), o RN e,
 * depois dele, a Leben (27/11/2026, pedido do Adão; uma cópia do RN).
 */
export const UNIDADES_EXTRA: Array<{ unidade: 5 | 6 | 7; nome: string }> = [
  { unidade: 6, nome: "Extra-Operacional" },
  { unidade: 5, nome: "RN" },
  { unidade: 7, nome: "Leben" },
];
const GRUPOS_EXTRA = new Set(["DML", "RFC", "RFNC", "DFC", "DFNC"]);

/**
 * As contas do extra-operacional de uma unidade: o IR e a CS e as receitas e despesas financeiras dela. No RN, todas as contas
 * dele (26/11/2026: também as Assessorias e Consultorias da DA), que só têm valor por aqui, como os lançamentos manuais do balde RN
 * no fechamento; na Leben (27/11/2026), as mesmas do RN, como os do balde LEBEN.
 */
export const contasExtra = (est: LinhaEstrutura[], unidade: number) =>
  est.filter((l) => l.tipo === "ITEM" && l.unidades.includes(unidade) && (unidade === 5 || unidade === 6 || unidade === 7 || GRUPOS_EXTRA.has(l.grupoSigla)));

export type Investimento = { unidade: number; conta: string; inicio: number; valorTotal: number; valorPosUso: number; vidaUtil: number };

/** A depreciação mensal do investimento: (valor total − valor pós uso) ÷ vida útil. */
export const depreciacaoMensal = (i: Pick<Investimento, "valorTotal" | "valorPosUso" | "vidaUtil">) => (i.vidaUtil > 0 ? (i.valorTotal - i.valorPosUso) / i.vidaUtil : 0);

/** A depreciação do investimento nos doze meses: do mês de início, pela vida útil. */
export function depreciacaoNosMeses(i: Investimento): number[] {
  const m = depreciacaoMensal(i);
  return Array.from({ length: 12 }, (_, k) => (k + 1 >= i.inicio && k + 1 < i.inicio + i.vidaUtil ? m : 0));
}

/**
 * As contas da DRE que a depreciação base, os investimentos e o extra-operacional dão ("u|conta" → os doze meses).
 * `gravadas`: as premissas do cenário (só as de venda BASE e EXTRA contam aqui).
 */
export function calcularInvestimentosEExtra(gravadas: Array<{ unidade: number; venda: string; chave: string; mes: number; valor: unknown }>, investimentos: Investimento[]) {
  const r = new Map<string, number[]>();
  const somar = (k: string, mes: number, v: number) => {
    if (!v) return;
    const lista = r.get(k) ?? Array<number>(12).fill(0);
    lista[mes - 1] += v;
    r.set(k, lista);
  };
  for (const p of gravadas) {
    if ((p.venda !== VENDA_BASE && p.venda !== VENDA_EXTRA) || p.mes < 1 || p.mes > 12) continue;
    // A chave é "unidade|conta".
    somar(p.chave, p.mes, Number(p.valor));
  }
  for (const i of investimentos) depreciacaoNosMeses(i).forEach((v, k) => somar(`${i.unidade}|${i.conta}`, k + 1, v));
  return r;
}
