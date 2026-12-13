import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { gruposDoCenario } from "./centrosCenario.js";
import {
  calcularInvestimentosEExtra,
  CONTAS_DA_DEPRECIACAO,
  CONTAS_DEPRECIACAO,
  contaDeDepreciacao,
  depreciacaoNosMeses,
  VENDA_BASE,
  VENDA_EXTRA,
  type Investimento,
} from "./investimentosCenario.js";

/**
 * A Depreciação do Patrimônio nos grupos de centros de custo dos cenários analíticos (07/12/2026, pedido do Adão: "Inclua o grupo
 * Depreciação > Depreciação do Patrimônio nos resultados por Centro de Custo").
 *
 * No realizado, a depreciação das Despesas Administrativas chega pelos lançamentos do balancete, com o centro de custo (em 2026, o
 * FINANCEIRO e a TECNOLOGIA DA INFORMAÇÃO), e a DRE de cada centro já a mostra. No cenário, ela é uma premissa da unidade Despesas
 * (a Depreciação Base da aba Investimentos, mais a dos investimentos de Despesas), sem centro: a DRE do cenário a tem, mas nenhum
 * grupo de centros. Nos Resultados (as abas Centros de Custo e Departamentos, e o orçado analítico da aba Departamentos de
 * Resultados Empresariais), cada grupo recebe a parte dele na conta, mês a mês: o valor da conta na DRE gravada do cenário (o
 * Consolidado, com os reajustes quando a DRE os aplica) × a participação do grupo na mesma conta do realizado da Referência do
 * cenário (Configurações / Referência; a de outro cenário segue até a realizada; sem ela, todo o realizado apurado). Os centros do
 * realizado se ligam aos grupos do cenário pelo centro de origem das cópias; a parte dos centros fora dos grupos se reparte entre os
 * outros, para a soma dos grupos dar a conta da DRE. As Premissas (a aba Centros de Custo e o Exportar dos centros) não mudam.
 *
 * Os investimentos com Centro de Custo (07/12/2026, pedido do Adão: "Sim, inclua a depreciação nos resultados dos centros de
 * custo"): a depreciação de cada um vai inteira para o grupo do Centro de Custo dele, na conta de depreciação da unidade dele —
 * também a do maquinário (a Matriz e a Filial na Depreciação do Maquinário de Produção, Serviços na de Serviços). Na Depreciação do
 * Patrimônio, só o resto (a Depreciação Base e os investimentos sem centro) se reparte pela participação; no maquinário, o resto
 * fica fora dos grupos, como antes. A parte do investimento acompanha a DRE gravada: a depreciação dele × a DRE gravada da conta na
 * unidade ÷ a depreciação calculada da conta (a base e os investimentos), mês a mês — com os reajustes, quando a DRE os aplica.
 *
 * Os investimentos de Despesas da Logística, do Técnico e do Comercial (08/12/2026, pedido do Adão: as contas de Depreciação em DL, DT
 * e DC): a depreciação deles fica na Depreciação do Patrimônio do Departamento deles (a conta gravada do investimento, que o Recalcular
 * acerta: contaDoInvestimento), e o grupo do Centro de Custo a recebe nessa conta. Só a da DA se reparte pela participação; nas
 * outras, o investimento sem Centro de Custo fica fora dos grupos.
 */

type Db = Pick<
  Prisma.TransactionClient,
  "cenario" | "competencia" | "linhaDRE" | "resultadoApurado" | "cenarioResultado" | "cenarioPremissa" | "cenarioCentroCusto" | "cenarioInvestimento" | "lancamentoContabil" | "lancamentoRedistribuido"
>;

/** A conta da Depreciação do Patrimônio (a da unidade Despesas): DA.D.DEPRECIACAO_DO_PATRIMONIO. */
export const CONTA_DO_PATRIMONIO = contaDeDepreciacao(4)!.conta;

/**
 * A participação de cada grupo (de 0 a 1) no valor dos centros: cada centro do realizado no grupo do cenário a que ele está ligado;
 * os centros sem grupo ficam fora, e as partes se dividem pela soma dos ligados. Sem valor nos ligados, vazio.
 */
export function participacoesDosGrupos(valores: Array<{ centroCustoId: string; valor: number }>, grupoDoCentro: Map<string, string>) {
  const porGrupo = new Map<string, number>();
  for (const v of valores) {
    const g = grupoDoCentro.get(v.centroCustoId);
    if (g) porGrupo.set(g, (porGrupo.get(g) ?? 0) + v.valor);
  }
  const total = [...porGrupo.values()].reduce((s, v) => s + v, 0);
  if (Math.abs(total) < 0.005) return new Map<string, number>();
  return new Map([...porGrupo].filter(([, v]) => Math.abs(v) >= 0.005).map(([g, v]) => [g, v / total]));
}

/** Os valores (por período) repartidos pelos grupos, na participação de cada um. */
export function repartir(valores: number[], participacoes: Map<string, number>) {
  return new Map([...participacoes].map(([g, p]) => [g, valores.map((v) => v * p)]));
}

/** Os meses da Referência realizada do cenário: a dele ou, com a de outro cenário, a daquele (até a realizada); null sem ela. */
async function referenciaRealizada(db: Db, cenarioId: string) {
  let id: string | null = cenarioId;
  for (let n = 0; id && n < 10; n++) {
    const c: { referenciaDetalhe: unknown } | null = await db.cenario.findUnique({ where: { id }, select: { referenciaDetalhe: true } });
    const d = c?.referenciaDetalhe as { tipo?: string; ano?: number; meses?: number[]; cenarioId?: string } | null;
    if (d?.tipo === "REALIZADO" && typeof d.ano === "number" && Array.isArray(d.meses) && d.meses.length) return { ano: d.ano, meses: d.meses };
    id = d?.tipo === "CENARIO" && d.cenarioId && d.cenarioId !== id ? d.cenarioId : null;
  }
  return null;
}

type Grupos = Awaited<ReturnType<typeof gruposDoCenario>>;

/** A participação de cada grupo do cenário na Depreciação do Patrimônio do realizado da Referência dele (sem ela, de todo o realizado). */
export async function participacoesNaDepreciacao(db: Db, cenarioId: string, doCenario?: Grupos) {
  const [conta, referencia, grupos] = await Promise.all([
    db.linhaDRE.findFirst({ where: { codigo: CONTA_DO_PATRIMONIO }, select: { id: true } }),
    referenciaRealizada(db, cenarioId),
    doCenario ?? gruposDoCenario(cenarioId, db),
  ]);
  if (!conta) return new Map<string, number>();
  const competencias = referencia
    ? (await db.competencia.findMany({ where: { ano: referencia.ano, mes: { in: referencia.meses } }, select: { id: true } })).map((c) => c.id)
    : null;
  const apurados = await db.resultadoApurado.groupBy({
    by: ["centroCustoId"],
    where: { linhaDREId: conta.id, centroCustoId: { not: null }, ...(competencias ? { competenciaId: { in: competencias } } : {}) },
    _sum: { valor: true },
  });
  const grupoDoCentro = new Map(grupos.flatMap((g) => g.centros.flatMap((c) => (c.origemId ? [[c.origemId, g.grupo] as const] : []))));
  return participacoesDosGrupos(
    apurados.map((a) => ({ centroCustoId: a.centroCustoId!, valor: Number(a._sum.valor ?? 0) })),
    grupoDoCentro,
  );
}

export type InvestimentoDoGrupo = Investimento & { centroCusto: string | null; nomeReferencia?: string };

/**
 * Uma parte da depreciação de um grupo (13/12/2026, a Composição do Valor das abas Departamentos e Centros de Custo dos Resultados): a de
 * um investimento com o Centro de Custo no grupo ou a parte do grupo no resto da Depreciação do Patrimônio, na unidade e na conta dela.
 */
export type ParteDaDepreciacao = { grupo: string; unidade: number; conta: string; origem: string; investimento: boolean; valores: number[] };

const zeros = () => Array<number>(12).fill(0);
const pctDaParticipacao = (p: number) => `${(p * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/**
 * A depreciação de cada grupo, por conta, nos doze meses (07/12/2026): a dos investimentos com Centro de Custo no grupo dele (a
 * depreciação do investimento × a DRE gravada da conta na unidade ÷ a calculada) e o resto da Depreciação do Patrimônio do
 * Consolidado pela participação. `gravados`: "visão|conta" → a DRE gravada (a visão 0 é o Consolidado; as outras, as unidades);
 * `calculados`: "unidade|conta" → a depreciação base e a dos investimentos, sem os reajustes (calcularInvestimentosEExtra); o
 * Centro de Custo fora de `grupos` conta como sem centro. Grupo → conta → os doze meses. `partes` (13/12/2026): recebe cada parte (a de cada
 * investimento e a da participação), para a Composição do Valor.
 */
export function repartirDepreciacao(
  entrada: {
    gravados: Map<string, number[]>;
    calculados: Map<string, number[]>;
    investimentos: InvestimentoDoGrupo[];
    grupos: Set<string>;
    participacoes: Map<string, number>;
  },
  partes?: ParteDaDepreciacao[],
) {
  const r = new Map<string, Map<string, number[]>>();
  const somar = (grupo: string, conta: string, lista: number[]) => {
    if (lista.every((v) => Math.abs(v) < 0.00005)) return;
    const contas = r.get(grupo) ?? new Map<string, number[]>();
    const soma = contas.get(conta);
    contas.set(conta, soma ? soma.map((v, m) => v + lista[m]) : [...lista]);
    r.set(grupo, contas);
  };
  // A parte dos investimentos com centro na Depreciação do Patrimônio, que sai do que se reparte.
  const comCentro = zeros();
  for (const i of entrada.investimentos) {
    if (!i.centroCusto || !entrada.grupos.has(i.centroCusto)) continue;
    const chave = `${i.unidade}|${i.conta}`;
    const gravado = entrada.gravados.get(chave) ?? zeros();
    const calculado = entrada.calculados.get(chave) ?? zeros();
    const parte = depreciacaoNosMeses(i).map((v, m) => (Math.abs(calculado[m]) >= 0.005 ? (v * gravado[m]) / calculado[m] : 0));
    somar(i.centroCusto, i.conta, parte);
    partes?.push({ grupo: i.centroCusto, unidade: i.unidade, conta: i.conta, origem: `Investimento: ${i.nomeReferencia ?? "Sem Nome"}`, investimento: true, valores: parte });
    if (i.conta === CONTA_DO_PATRIMONIO) parte.forEach((v, m) => (comCentro[m] += v));
  }
  const patrimonio = entrada.gravados.get(`0|${CONTA_DO_PATRIMONIO}`) ?? zeros();
  for (const [grupo, lista] of repartir(
    patrimonio.map((v, m) => v - comCentro[m]),
    entrada.participacoes,
  )) {
    somar(grupo, CONTA_DO_PATRIMONIO, lista);
    const p = entrada.participacoes.get(grupo) ?? 0;
    partes?.push({ grupo, unidade: 4, conta: CONTA_DO_PATRIMONIO, origem: `Participação na Depreciação do Patrimônio (${pctDaParticipacao(p)})`, investimento: false, valores: lista });
  }
  return r;
}

/**
 * A depreciação de cada grupo do cenário nos doze meses, por conta (repartirDepreciacao): a dos investimentos com Centro de Custo
 * no grupo dele e o resto da Depreciação do Patrimônio do Consolidado pela participação do grupo. Só os grupos com alguma parte.
 */
export async function depreciacaoDosGrupos(db: Db = getPrismaClient(), cenarioId: string, partes?: ParteDaDepreciacao[]) {
  // Também as dos departamentos de Despesas (08/12/2026): a DL, a DT e a DC.
  const contas = [...new Set(CONTAS_DA_DEPRECIACAO.map((c) => c.conta))];
  const grupos = await gruposDoCenario(cenarioId, db);
  const [participacoes, gravados, premissas, investimentos] = await Promise.all([
    participacoesNaDepreciacao(db, cenarioId, grupos),
    db.cenarioResultado.findMany({
      where: { cenarioId, visao: { in: [0, ...CONTAS_DEPRECIACAO.map((c) => c.unidade)] }, mes: { gte: 1, lte: 12 }, linhaDRE: { codigo: { in: contas } } },
      select: { visao: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } },
    }),
    db.cenarioPremissa.findMany({
      where: { cenarioId, venda: { in: [VENDA_BASE, VENDA_EXTRA] }, mes: { gte: 1, lte: 12 }, chave: { in: CONTAS_DEPRECIACAO.map((c) => `${c.unidade}|${c.conta}`) } },
      select: { unidade: true, venda: true, chave: true, mes: true, valor: true },
    }),
    db.cenarioInvestimento.findMany({
      where: { cenarioId },
      select: { unidade: true, conta: true, inicio: true, valorTotal: true, valorPosUso: true, vidaUtil: true, centroCusto: true, nomeReferencia: true },
    }),
  ]);
  const porVisao = new Map<string, number[]>();
  for (const x of gravados) {
    const chave = `${x.visao}|${x.linhaDRE.codigo}`;
    const lista = porVisao.get(chave) ?? zeros();
    lista[x.mes - 1] += Number(x.valor);
    porVisao.set(chave, lista);
  }
  const dosInvestimentos = investimentos.map((i) => ({ ...i, valorTotal: Number(i.valorTotal), valorPosUso: Number(i.valorPosUso) }));
  return repartirDepreciacao(
    {
      gravados: porVisao,
      calculados: calcularInvestimentosEExtra(premissas, dosInvestimentos),
      investimentos: dosInvestimentos,
      grupos: new Set(grupos.map((g) => g.grupo)),
      participacoes,
    },
    partes,
  );
}

/**
 * A Média de Referência da Depreciação do Patrimônio de cada grupo × 12 (o comparativo da aba Centros de Custo com um comparado
 * sintético): o mês 0 da Depreciação Base de Despesas (a média do realizado que a Referência carregou) × 12 × a participação.
 */
export async function referenciaDaDepreciacaoDosGrupos(db: Db = getPrismaClient(), cenarioId: string) {
  const [participacoes, media] = await Promise.all([
    participacoesNaDepreciacao(db, cenarioId),
    db.cenarioPremissa.findFirst({ where: { cenarioId, unidade: 4, venda: VENDA_BASE, chave: `4|${CONTA_DO_PATRIMONIO}`, mes: 0 }, select: { valor: true } }),
  ]);
  return repartir([Number(media?.valor ?? 0) * 12], participacoes);
}
