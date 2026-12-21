import { TODOS_OS_EXERCICIOS } from "../../lib/exercicio.js";
import { colunaDoCusto } from "../resultadosLinha/alocacaoNasLinhas.js";
import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { LINHA_COM_O_RESTO_DA_MONTAGEM } from "../../lib/linhas.js";
import { estrutura } from "../dre/dreService.js";
import { diasUteis } from "./calendario.js";
import { ATRIBUICOES_DOS_CENTROS, contasDoGrupo, ehContaDeCentro, gruposDoCadastro, type GrupoDoCenario } from "./centrosCenario.js";
import { atribuicaoDaLinha, semOGrupoDaLinha } from "../dre/descricaoDeOrigem.js";
import { CONTAS_DEPRECIACAO, contasExtra, UNIDADES_EXTRA, VENDA_BASE, VENDA_EXTRA } from "./investimentosCenario.js";
import { centroPadrao, grupoDoCentroRM, type MovimentacaoForaDoPadrao } from "./realocacoesCenario.js";
import { redistribuirMovimentos, type RegraDoCenario } from "./redistribuicoesDoCenario.js";
import { SEM_PARTES } from "../classificacao/partesDoMovimento.js";
import {
  C,
  CONTAS_PELA_EXPEDICAO,
  contasDaLinha,
  LINHAS_COM_ESTOQUE,
  LIQUIDA_DA_BRUTA,
  linhasDoCadastro,
  porPercentual,
  temArmadura,
  temMetalurgia,
  UNIDADES_PREMISSAS,
  VENDAS_DA_UNIDADE,
  type LinhaDoCadastro,
  type UnidadePremissa,
  type Venda,
} from "./premissasCenario.js";

/**
 * A referência realizada dos cenários analíticos (14/10/2026, etapa 5): do realizado das competências de um período,
 *
 * - as Médias de Referência das premissas (Matriz, Filial e Serviços, por linha e venda), que também viram os doze
 *   meses: a demanda diária (o volume do período ÷ os dias úteis dele), a armadura e a metalurgia por unidade da linha,
 *   a receita bruta média (com as devoluções e os inventários) e os impostos, e os custos (com a mão de obra
 *   terceirizada) e as despesas variáveis de venda em R$ por unidade da linha;
 * - os valores dos grupos de centros de custo, a depreciação de cada unidade e o extra-operacional, mês a mês.
 *
 * Os volumes saem das listas (a produção — em m³, com as pistas nas linhas de pistas —, a expedição em m³ — a Expedição
 * Diária da Matriz e da Filial, 20/11/2026 —, a metalurgia em kg, a montagem em m³, a armadura e os acompanhamentos), na venda da obra (o tipo de venda dela; sem ele, G… é Global e o resto
 * Mercantil; sem obra, pela receita da linha em cada venda). Em Serviços, a linha sem volume nas listas (Vedação,
 * Fundação, Capeamento, Telhamento…) vai por dia útil: os valores médios são por dia, e a Demanda Diária fica sem Média
 * de Referência (19/11/2026, pedido do Adão; antes, 1): os meses levam a demanda das vendas, na unidade da linha, e os
 * botões de replicar não a sobrescrevem com o dia útil.
 *
 * A receita de cada conta (Pré-Fabricado, Frete, Montagem e Complementar) é a da DRE realizada da unidade, dividida
 * entre as linhas e as vendas pela receita prévia (os itens trazem a linha e a venda); os impostos, os dos itens. Os
 * custos (Matérias Primas, Gastos Gerais Variáveis e Estoque) e as despesas variáveis de venda de cada conta e mês são
 * os da DRE realizada da unidade, divididos entre as linhas na proporção das requisições e das notas fiscais com a
 * tarefa de cada linha (a correspondência tarefa × linha); a parte sem tarefa (ou com uma tarefa sem correspondência)
 * vai pelo volume das linhas (o m³; nas despesas variáveis de venda, pela receita). Em Serviços (26/11/2026), pela Alocação
 * nas Linhas, como nos Resultados por Linha: cada linha fica com a tarefa dela (só a parte que o valor da conta explica) e o
 * resto vai pelos dias de acompanhamento das linhas da conta (nas despesas variáveis de venda, pela receita) — a Vedação,
 * sem acompanhamentos, fica só com a tarefa. Os valores por unidade são o valor ÷ o volume produzido da linha; os do frete (a
 * Receita Bruta de Frete e o Frete e Descarga; 30/11/2026, pedido do Adão), na Matriz e na Filial o valor ÷ o m³ expedido (a mesma
 * base do total do mês nas premissas, a Expedição no Mês × o unitário) e em Serviços o valor ÷ a demanda executada (o volume) da
 * linha; sem expedição (ou, em Serviços, sem demanda executada — as linhas por dia útil, como a Fundação), a referência do frete
 * fica zerada, com um aviso (`divisorDoFrete`). A Variação do Estoque
 * (20/11/2026, pedido do Adão) vai só para as linhas que movimentam o estoque (as Estacas), e o custo unitário dela é a
 * variação ÷ o Volume de Estoque do período (a produção menos a expedição).
 *
 * Nas linhas por percentual (10/12/2026, pedido do Adão: Outros e Estacas; LINHAS_POR_PERCENTUAL), o realizado não tem o
 * percentual das obras: o mês médio do período vale 100%. O Volume no Mês fica com a Média de Referência de 100% (nas Estacas,
 * dividido entre a Global e a Mercantil pelo m³ produzido de cada venda; sem ele, pela receita), e os valores por unidade são
 * por ponto percentual: o valor do período ÷ (100 × os meses do período) — na receita, o da venda ÷ a parte dela —, também o
 * frete e a Variação do Estoque (sem expedição nem Volume de Estoque nas premissas); a armadura e a metalurgia, não (as linhas por
 * percentual não as têm). O m³ e a expedição das Estacas nas listas
 * continuam dividindo o realizado entre as linhas (a parte sem tarefa dos custos e a Variação do Estoque).
 */

/**
 * O que divide o frete na Média de Referência (30/11/2026, pedido do Adão: "Na Matriz e Filial, a referência do frete deve sempre
 * ser a expedição… Em Serviços, … a demanda diária da linha"): na Matriz e na Filial, o m³ expedido; em Serviços, o volume da linha
 * (a demanda executada), nunca os dias úteis. Sem ele, null: a referência do frete fica zerada.
 */
export const divisorDoFrete = (unidade: number, expedido: number, volume: number, porDiaUtil: boolean): number | null =>
  unidade === 3 ? (porDiaUtil || volume <= 1e-9 ? null : volume) : expedido > 1e-9 ? expedido : null;

const RECEITA_DA_NATUREZA: Record<string, string> = { PRE_FABRICADO: C.RBPF, FRETE: C.RBF, MONTAGEM: C.RBM, COMPLEMENTAR: C.RBC, DEVOLUCOES_INVENTARIOS: C.RBDI };
const RECEITAS = [C.RBPF, C.RBF, C.RBM, C.RBC, C.RBDI];
const PISTAS = "m³ e pistas";
const emM3 = (l: LinhaDoCadastro) => l.medida === "m³" || l.medida === PISTAS;
/** A linha tem o m³ nas listas do realizado (10/12/2026: pela medida do cadastro; as Estacas são "%" nas premissas). */
const fisicaEmM3 = (l: LinhaDoCadastro) => [l.medidaFisica ?? l.medida].some((m) => m === "m³" || m === PISTAS);
/** O nome da base do Volume no Mês das linhas por percentual (10/12/2026): o mês médio do período é 100%. */
const MESES_DO_PERIODO = "Meses do Período (100% cada)";

export const normalizarTarefa = (t: string | null | undefined) => (t ?? "").trim().replace(/\s+/g, " ").toUpperCase();

export type Correspondencia = { coluna: string; tarefa: string; unidade: number; linha: string };

/**
 * A linha da tarefa (`u|código`) na coluna do custo (02/12/2026, pedido do Adão: a unidade e o departamento; antes, pela filial do
 * documento), como nos Resultados por Linha; nula sem ela.
 */
export function linhaDaTarefa(correspondencias: Correspondencia[], coluna: string | null, tarefa: string | null) {
  const t = normalizarTarefa(tarefa);
  if (!t || !coluna) return null;
  const c = correspondencias.find((x) => x.coluna === coluna && normalizarTarefa(x.tarefa) === t);
  return c ? `${c.unidade}|${c.linha}` : null;
}

/**
 * Divide o valor de uma conta entre as linhas (as chaves de `pesos`): cada linha fica com a parte dos documentos com a
 * tarefa dela, e a dos documentos sem tarefa se divide pelos pesos (o volume ou a receita das linhas). Sem documentos,
 * tudo vai pelos pesos; sem pesos, em partes iguais.
 */
export function dividirPorLinhas(total: number, tarefados: Map<string, number>, semTarefa: number, pesos: Map<string, number>) {
  const linhas = [...pesos.keys()];
  const r = new Map<string, number>();
  if (!linhas.length) return r;
  const somaPesos = linhas.reduce((s, l) => s + (pesos.get(l) ?? 0), 0);
  const peso = (l: string) => (somaPesos ? (pesos.get(l) ?? 0) / somaPesos : 1 / linhas.length);
  const doc = (l: string) => tarefados.get(l) ?? 0;
  const documentos = linhas.reduce((s, l) => s + doc(l), 0) + semTarefa;
  for (const l of linhas) r.set(l, total * (documentos ? (doc(l) + semTarefa * peso(l)) / documentos : peso(l)));
  return r;
}

/**
 * Divide o valor de uma conta de Serviços entre as linhas (as chaves de `pesos`) pela Alocação nas Linhas (26/11/2026, pedido
 * do Adão: a Vedação só com a tarefa dela), como nos Resultados por Linha: cada linha fica com os documentos da tarefa dela,
 * só a parte que o valor explica (sobre o maior entre o valor e os documentos, com tarefa — de todas as linhas — e sem
 * tarefa); o resto vai pelos `pesos` (a base da regra), sem eles pela `reserva` e, sem ela, em partes iguais. Valor negativo
 * (ou sem documentos com tarefa): tudo pela base.
 */
export function dividirPelaAlocacao(total: number, tarefados: Map<string, number>, semTarefa: number, pesos: Map<string, number>, reserva: Map<string, number> = new Map()) {
  const linhas = [...pesos.keys()];
  const r = new Map<string, number>();
  if (!linhas.length) return r;
  const comTarefa = [...tarefados].filter(([, v]) => v > 0).reduce((s, [, v]) => s + v, 0);
  const explicado = Math.max(total, comTarefa + Math.max(semTarefa, 0));
  let resto = total;
  if (total > 0 && comTarefa > 0)
    for (const l of linhas) {
      const v = tarefados.get(l) ?? 0;
      if (v <= 0) continue;
      r.set(l, (total * v) / explicado);
      resto -= (total * v) / explicado;
    }
  const positivo = (m: Map<string, number>) => linhas.some((l) => (m.get(l) ?? 0) > 0);
  const base = positivo(pesos) ? pesos : positivo(reserva) ? reserva : new Map(linhas.map((l) => [l, 1]));
  const soma = linhas.reduce((s, l) => s + Math.max(base.get(l) ?? 0, 0), 0);
  for (const l of linhas) r.set(l, (r.get(l) ?? 0) + (resto * Math.max(base.get(l) ?? 0, 0)) / soma);
  return r;
}

/** A venda da obra: o tipo de venda dela; sem ele, pelo código (G… é Global); sem obra, nula. */
export const vendaDaObra = (obra: { codigo: string; tipoVenda: string | null } | null | undefined): Venda | null =>
  !obra ? null : obra.tipoVenda === "GLOBAL" || obra.tipoVenda === "MERCANTIL" ? obra.tipoVenda : obra.codigo.trim().toUpperCase().startsWith("G") ? "GLOBAL" : "MERCANTIL";

export type ReferenciaRealizada = {
  /** As Médias de Referência (por unidade, venda e chave da premissa). */
  premissas: Array<{ unidade: UnidadePremissa; venda: Venda; chave: string; valor: number }>;
  /**
   * O peso de cada Média de Referência das premissas (02/12/2026, pedido do Adão: a Média de Referência do Exportar Premissas em
   * fórmula, a opção A): o denominador da média no período — os dias úteis, o volume, a expedição, as pistas ou a receita bruta —,
   * também quando o valor é zero, e o nome dele (`base`). A média de vários meses é a soma de cada um × o seu peso ÷ a soma dos pesos.
   */
  pesos: Array<{ unidade: UnidadePremissa; venda: Venda; chave: string; peso: number; base: string }>;
  /** Os grupos de centros de custo, por conta e mês. */
  centros: Array<{ grupo: string; codigo: string; mes: number; valor: number }>;
  /** Os mesmos, sem as realocações aplicadas (a Média de Referência dos centros sai deles: a soma ÷ os meses do período). */
  centrosProprios: Array<{ grupo: string; codigo: string; mes: number; valor: number }>;
  /** A depreciação (BASE) e o extra-operacional (EXTRA) das unidades, mês a mês ("u|conta"). */
  mensais: Array<{ venda: typeof VENDA_BASE | typeof VENDA_EXTRA; unidade: number; chave: string; mes: number; valor: number }>;
  /** O que não coube (receita sem volume, custos sem linha…). */
  avisos: string[];
  /**
   * As movimentações fora dos padrões das premissas (14/10/2026): a mão de obra e os gastos gerais que não caem num
   * grupo de centros do cenário, por conta, com os valores de cada mês (1 a 12) — no lugar dos avisos de antes.
   */
  movimentacoes: Array<Omit<MovimentacaoForaDoPadrao, "valores"> & { meses: number[] }>;
  /** As decisões que entraram nos centros desta carga (a conta → o grupo e a conta de destino). */
  aplicadas: Map<string, { grupo: string; conta: string }>;
};

/**
 * A Média de Referência dos centros de custo (o mês 0): a soma de cada grupo e conta no período ÷ `meses`, os meses da
 * referência — também os meses sem valor (17/11/2026, pedido do Adão: a conta com valor num mês só, num período de 9 meses,
 * fica com o valor ÷ 9; de 14/10 a 17/11/2026, ÷ só os meses com movimentação). A conta sem movimentação no período fica de fora.
 */
export function mediaNoPeriodo<T extends { mes: number; valor: number }>(xs: T[], chave: (x: T) => string, meses: number): T[] {
  const somas = new Map<string, { x: T; soma: number; comValor: boolean }>();
  for (const x of xs) {
    const s = somas.get(chave(x)) ?? { x, soma: 0, comValor: false };
    s.soma += x.valor;
    if (Math.abs(x.valor) >= 0.005) s.comValor = true;
    somas.set(chave(x), s);
  }
  return [...somas.values()].flatMap(({ x, soma, comValor }) => (comValor && meses > 0 ? [{ ...x, mes: 0, valor: soma / meses }] : []));
}

/** A Média de Referência de uma movimentação fora dos padrões: a soma dos meses ÷ `meses`, os da referência (17/11/2026). */
export function mediaDoPeriodo(valores: number[], meses: number): number {
  return meses > 0 ? valores.reduce((s, v) => s + v, 0) / meses : 0;
}

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/**
 * A referência realizada dos meses `meses` do exercício `ano` (os das competências pedidas). `gruposDoCenario` (20/11/2026,
 * Cadastros por cenário): os grupos de centros da cópia do cenário — o realizado de cada centro dos Cadastros Gerais vai para o
 * grupo da cópia dele no cenário (pelo centro de origem); sem eles, os grupos dos Cadastros Gerais. `redistribuicoes` (20/11/2026,
 * etapa 2): as Redistribuições de Gastos da cópia do cenário — nas contas dos centros, as partes que a classificação gravou pelas
 * regras dos Cadastros Gerais saem, o movimento volta ao centro dele e as regras do cenário o dividem entre os centros da cópia.
 */
export async function referenciaDoRealizado(
  ano: number,
  meses: number[],
  decisoes: Record<string, string | null> = {},
  gruposDoCenario?: GrupoDoCenario[],
  redistribuicoes?: RegraDoCenario[],
): Promise<ReferenciaRealizada> {
  const prisma = getPrismaClient();
  const comps = await prisma.competencia.findMany({ where: { ano, mes: { in: meses } }, select: { id: true, mes: true } });
  const ids = comps.map((c) => c.id);
  const mesDe = new Map(comps.map((c) => [c.id, c.mes]));
  const naComp = { competenciaId: { in: ids } };
  const obra = { select: { codigo: true, tipoVenda: true } } as const;
  const linhaSel = { select: { codigo: true } } as const;
  const unidadeSel = { select: { codigo: true } } as const;
  const [est, linhas, grupos, corr, unidades, centros, lancamentosDiretos, producoes, pistas, metalurgias, armaduras, montagens, acompanhamentos, expedicoes, itens, requisicoes, notas, contas] = await Promise.all([
    estrutura(),
    linhasDoCadastro(),
    gruposDoCenario ?? gruposDoCadastro(),
    prisma.correspondenciaTarefa.findMany({ include: { linha: { select: { codigo: true, unidadeNegocio: unidadeSel } } } }),
    prisma.resultadoApurado.findMany({
      where: { ...naComp, centroCustoId: null, unidadeNegocioId: { not: null } },
      select: { competenciaId: true, valor: true, linhaDRE: linhaSel, unidadeNegocio: unidadeSel },
      orderBy: [{ unidadeNegocio: { codigo: "asc" } }, { linhaDRE: { ordem: "asc" } }],
    }),
    prisma.resultadoApurado.findMany({
      where: { ...naComp, centroCustoId: { not: null } },
      select: { competenciaId: true, valor: true, centroCustoId: true, linhaDRE: { select: { codigo: true, tipo: true } } },
    }),
    // Os lançamentos das contas de centros (14/10/2026): os que não caem num grupo do cenário são as movimentações fora
    // dos padrões, que o usuário realoca.
    // Com as redistribuições do cenário (20/11/2026), também os redistribuídos pelos Cadastros Gerais (o movimento inteiro). Sem elas,
    // os redistribuídos e os reclassificados por item (12/12/2026) vêm pelas partes (abaixo).
    prisma.lancamentoContabil.findMany({
      where: { ...naComp, ...(redistribuicoes ? {} : SEM_PARTES), linhaDRE: { atribuicaoSigla: { in: [...ATRIBUICOES_DOS_CENTROS] } } },
      orderBy: [{ competencia: { mes: "asc" } }, { linhaArquivo: "asc" }],
      select: {
        competenciaId: true,
        filial: true,
        valorMovimento: true,
        codigoCentroCusto: true,
        nomeCentroCusto: true,
        centroCustoId: true,
        redistribuicaoId: true,
        // As partes do reclassificado por item (12/12/2026), que valem no lugar dele também com as redistribuições do cenário.
        reclassificacaoItemId: true,
        partesRedistribuidas: { where: { reclassificacaoItemId: { not: null } }, select: { linhaDREId: true, valorMovimento: true, linhaDRE: { select: { codigo: true, tipo: true, grupoSigla: true } } } },
        cliForn: true,
        linhaDREId: true,
        linhaDRE: { select: { codigo: true, tipo: true, grupoSigla: true } },
        contaResultado: { select: { reduzido: true, descricao: true } },
        centroCusto: { select: { codigoRM: true, nomeRM: true } },
      },
    }),
    prisma.producao.findMany({ where: naComp, select: { quantidade: true, linha: linhaSel, obra, unidadeNegocio: unidadeSel } }),
    prisma.producaoPista.findMany({ where: naComp, select: { quantidade: true, linha: linhaSel, unidadeNegocio: unidadeSel } }),
    prisma.producaoMetalurgia.findMany({ where: naComp, select: { quantidade: true, linha: linhaSel, unidadeNegocio: unidadeSel } }),
    prisma.producaoArmadura.findMany({ where: naComp, select: { quantidade: true, linha: linhaSel, obra, unidadeNegocio: unidadeSel } }),
    prisma.montagem.findMany({ where: naComp, select: { quantidade: true } }),
    prisma.acompanhamento.findMany({ where: naComp, select: { competenciaId: true, quantidade: true, linha: linhaSel } }),
    // A expedição (20/11/2026): a Expedição Diária e o Volume de Estoque (a produção menos a expedição) das linhas de m³.
    prisma.expedicao.findMany({ where: { ...naComp, unidadeMedida: "M3" }, select: { quantidade: true, linha: linhaSel, obra, unidadeNegocio: unidadeSel } }),
    prisma.receitaPreviaItem.findMany({
      where: { receitaPrevia: naComp },
      select: { linha: true, venda: true, obraCodigo: true, receitaBruta: true, receitaLiquida: true, receitaPrevia: { select: { natureza: true, unidadeNegocio: unidadeSel } } },
    }),
    prisma.requisicaoItem.findMany({ where: naComp, select: { competenciaId: true, filial: true, nomeTarefa: true, contaContabil: true, valorTotal: true } }),
    prisma.notaFiscalItem.findMany({ where: naComp, select: { competenciaId: true, filial: true, nomeTarefa: true, contaContabil: true, valorTotal: true } }),
    prisma.contaResultado.findMany({ where: { linhaDREId: { not: null } }, select: { reduzido: true, linhaDRE: linhaSel } }),
  ]);
  const avisos: string[] = [];
  const somar = (m: Map<string, number>, k: string, v: number) => v && m.set(k, (m.get(k) ?? 0) + v);
  const dias = meses.reduce((s, m) => s + diasUteis(ano, m), 0);

  // O realizado de cada unidade e conta, mês a mês.
  const real = new Map<string, number[]>();
  for (const r of unidades) {
    const k = `${r.unidadeNegocio!.codigo}|${r.linhaDRE.codigo}`;
    const lista = real.get(k) ?? Array<number>(12).fill(0);
    lista[mesDe.get(r.competenciaId)! - 1] += Number(r.valor);
    real.set(k, lista);
  }
  const doPeriodo = (k: string) => (real.get(k) ?? []).reduce((s, v) => s + v, 0);

  const daUnidade = (u: number) => linhas.filter((l) => l.unidade === u);
  const linha = (u: number | undefined, codigo: string | null | undefined) => linhas.find((l) => l.unidade === u && l.codigo === codigo);
  const chave = (l: LinhaDoCadastro) => `${l.unidade}|${l.codigo}`;

  // Os volumes do período por linha e venda ("?": sem obra, para dividir pela receita).
  const m3 = new Map<string, number>();
  const outros = new Map<string, number>();
  const qtdPistas = new Map<string, number>();
  const armadura = new Map<string, number>();
  const metalurgia = new Map<string, number>();
  const acomp = new Map<string, number>();
  for (const p of producoes) {
    const l = linha(p.unidadeNegocio?.codigo, p.linha?.codigo);
    if (l && l.unidade !== 3 && fisicaEmM3(l)) somar(m3, `${chave(l)}|${vendaDaObra(p.obra) ?? "?"}`, Number(p.quantidade));
  }
  for (const p of pistas) {
    const l = linha(p.unidadeNegocio?.codigo, p.linha?.codigo);
    if (l) somar(qtdPistas, chave(l), Number(p.quantidade));
  }
  // A metalurgia (14/10/2026): a consumida por linha (a da lista); a da linha em kg de Serviços (a Metálica) também é o
  // volume dela. A Metalúrgica presta serviço às outras linhas (apoio; inativa no cadastro desde 26/10/2026).
  const kgServicos = daUnidade(3).find((l) => l.medida === "kg");
  for (const p of metalurgias) {
    const consumidora = linha(p.unidadeNegocio?.codigo, p.linha?.codigo);
    if (!consumidora) continue;
    somar(metalurgia, chave(consumidora), Number(p.quantidade));
    if (consumidora === kgServicos) somar(outros, `${chave(kgServicos)}|GLOBAL`, Number(p.quantidade));
  }
  const montagem = daUnidade(3).find((l) => l.codigo === "MONTAGEM" && l.medida === "m³");
  if (montagem) for (const p of montagens) somar(outros, `${chave(montagem)}|GLOBAL`, Number(p.quantidade));
  for (const p of armaduras) {
    const l = linha(p.unidadeNegocio?.codigo, p.linha?.codigo);
    if (l) somar(armadura, `${chave(l)}|${l.unidade === 3 ? "GLOBAL" : (vendaDaObra(p.obra) ?? "?")}`, Number(p.quantidade));
  }
  // Os dias de acompanhamento também mês a mês (26/11/2026): a base dos custos de Serviços sem tarefa.
  const acompNoMes = new Map<string, number>();
  for (const p of acompanhamentos) {
    const l = linha(3, p.linha?.codigo);
    if (!l) continue;
    somar(acomp, chave(l), Number(p.quantidade));
    somar(acompNoMes, `${mesDe.get(p.competenciaId)}|${chave(l)}`, Number(p.quantidade));
  }
  // A expedição em m³ (20/11/2026), por linha e venda, como a produção ("?": sem obra, dividida pela receita); sem a unidade
  // no registro, a linha de mesmo código da Matriz ou da Filial.
  const expedido = new Map<string, number>();
  for (const p of expedicoes) {
    const l = linha(p.unidadeNegocio?.codigo, p.linha?.codigo) ?? linhas.find((x) => x.unidade !== 3 && x.codigo === p.linha?.codigo);
    if (l && l.unidade !== 3 && fisicaEmM3(l)) somar(expedido, `${chave(l)}|${vendaDaObra(p.obra) ?? "?"}`, Number(p.quantidade));
  }

  // A receita: a de cada conta da DRE realizada da unidade, dividida entre as linhas e as vendas pelos itens.
  const rbItens = new Map<string, number>();
  const rlItens = new Map<string, number>();
  for (const i of itens) {
    const u = i.receitaPrevia.unidadeNegocio.codigo;
    const conta = RECEITA_DA_NATUREZA[i.receitaPrevia.natureza];
    const l = linha(u, i.linha);
    if (!conta || !l) continue;
    const venda: Venda = u === 3 ? "GLOBAL" : ((i.venda as Venda | null) ?? vendaDaObra(i.obraCodigo ? { codigo: i.obraCodigo, tipoVenda: null } : null) ?? "GLOBAL");
    somar(rbItens, `${chave(l)}|${venda}|${conta}`, Number(i.receitaBruta));
    somar(rlItens, `${chave(l)}|${venda}|${conta}`, Number(i.receitaLiquida));
  }
  const receita = new Map<string, number>();
  for (const u of UNIDADES_PREMISSAS) {
    for (const conta of RECEITAS) {
      const total = doPeriodo(`${u}|${conta}`);
      const daConta = [...rbItens].filter(([k]) => k.startsWith(`${u}|`) && k.endsWith(`|${conta}`));
      if (conta === C.RBDI && u === 3) continue;
      const soma = daConta.reduce((s, [, v]) => s + v, 0);
      if (!soma) {
        if (Math.abs(total) >= 1) avisos.push(`${nomeDaConta(est, conta)} (${NOME_DA_UNIDADE[u]}): ${reais(total)} sem itens na receita prévia por linha, fora das premissas.`);
        continue;
      }
      // Na receita de montagem de Serviços (30/11/2026, pedido do Adão), como nos Resultados por Linha: as linhas de montagem além
      // da Montagem (a Vedação) com a receita prévia delas no período (as medições), e a Montagem com o resto da conta.
      const linhaDoResto = u === 3 && conta === C.RBM ? daUnidade(3).find((l) => l.codigo === LINHA_COM_O_RESTO_DA_MONTAGEM) : undefined;
      if (linhaDoResto) {
        const doResto = `${chave(linhaDoResto)}|GLOBAL|${conta}`;
        const exatas = daConta.filter(([k]) => k !== doResto);
        for (const [k, v] of exatas) somar(receita, k, v);
        somar(receita, doResto, total - exatas.reduce((s, [, v]) => s + v, 0));
        continue;
      }
      for (const [k, v] of daConta) somar(receita, k, (total * v) / soma);
    }
  }
  // A receita da linha (sem as devoluções, negativas), para dividir os volumes sem obra e os custos pela receita.
  const receitaDaLinha = (l: LinhaDoCadastro, venda?: Venda) =>
    [...receita].filter(([k]) => k.startsWith(`${chave(l)}|${venda ?? ""}`) && !k.endsWith(`|${C.RBDI}`)).reduce((s, [, v]) => s + v, 0);

  // Os volumes por venda: o "?" (sem obra) pela receita da linha em cada venda; em Serviços, tudo Global.
  const parteGlobal = (l: LinhaDoCadastro) => {
    if (l.unidade === 3) return 1;
    const g = receitaDaLinha(l, "GLOBAL");
    const m = receitaDaLinha(l, "MERCANTIL");
    return g + m ? g / (g + m) : 1;
  };
  const porVenda = (m: Map<string, number>, l: LinhaDoCadastro, venda: Venda) => {
    const sem = m.get(`${chave(l)}|?`) ?? 0;
    return (m.get(`${chave(l)}|${venda}`) ?? 0) + sem * (venda === "GLOBAL" ? parteGlobal(l) : 1 - parteGlobal(l));
  };
  // O volume físico da linha na venda (o m³ das listas; em Serviços, o kg da Metálica e o m³ da Montagem): o que divide o realizado
  // entre as linhas, também nas linhas por percentual (10/12/2026: o m³ das Estacas).
  const volumeFisico = (l: LinhaDoCadastro, venda: Venda) => (fisicaEmM3(l) && l.unidade !== 3 ? porVenda(m3, l, venda) : porVenda(outros, l, venda));
  const volumeFisicoTotal = (l: LinhaDoCadastro) => VENDAS_DA_UNIDADE[l.unidade].reduce((s, v) => s + volumeFisico(l, v), 0);
  // A parte da venda no 100% de cada mês das linhas por percentual (10/12/2026): pelo volume físico; sem ele, pela receita (em
  // Serviços, tudo Global).
  const parteDaVenda = (l: LinhaDoCadastro, venda: Venda) => {
    const total = volumeFisicoTotal(l);
    const global = total ? volumeFisico(l, "GLOBAL") / total : parteGlobal(l);
    return venda === "GLOBAL" ? global : 1 - global;
  };
  // O volume das premissas na venda: o físico; nas linhas por percentual, 100% em cada mês do período, na parte da venda.
  const volume = (l: LinhaDoCadastro, venda: Venda) => (porPercentual(l) ? 100 * meses.length * parteDaVenda(l, venda) : volumeFisico(l, venda));
  const volumeTotal = (l: LinhaDoCadastro) => VENDAS_DA_UNIDADE[l.unidade].reduce((s, v) => s + volume(l, v), 0);
  // Em Serviços, a linha sem volume nas listas vai por dia útil.
  const porDia = (l: LinhaDoCadastro) => l.unidade === 3 && !volumeTotal(l);
  const base = (l: LinhaDoCadastro, venda: Venda) => (porDia(l) ? (venda === "GLOBAL" ? dias : 0) : volume(l, venda));
  const baseTotal = (l: LinhaDoCadastro) => (porDia(l) ? dias : volumeTotal(l));
  // A expedição da linha na venda e o Volume de Estoque do período (20/11/2026): a produção menos a expedição, nas duas vendas.
  const expedicao = (l: LinhaDoCadastro, venda: Venda) => porVenda(expedido, l, venda);
  const volumeDeEstoque = (l: LinhaDoCadastro) => VENDAS_DA_UNIDADE[l.unidade].reduce((s, v) => s + volumeFisico(l, v) - expedicao(l, v), 0);
  // A base do frete (30/11/2026): na Matriz e na Filial, o m³ expedido da linha na venda (só as de m³ têm expedição); em Serviços, o
  // volume da linha. A do Frete e Descarga, o mesmo nas duas vendas, é a soma delas. Null: a referência do frete fica zerada. Nas
  // linhas por percentual (10/12/2026), sem expedição nas premissas, o volume (o ponto percentual), como as outras contas.
  const doVolume = (v: number) => (v > 1e-9 ? v : null);
  const baseDoFrete = (l: LinhaDoCadastro, venda: Venda) =>
    porPercentual(l) ? doVolume(volume(l, venda)) : divisorDoFrete(l.unidade, expedicao(l, venda), volume(l, venda), porDia(l));
  const baseTotalDoFrete = (l: LinhaDoCadastro) =>
    porPercentual(l) ? doVolume(volumeTotal(l)) : divisorDoFrete(l.unidade, VENDAS_DA_UNIDADE[l.unidade].reduce((s, v) => s + expedicao(l, v), 0), volumeTotal(l), porDia(l));
  const semBaseDoFrete = (l: LinhaDoCadastro) => (porPercentual(l) ? "sem volume na venda" : l.unidade === 3 ? "sem demanda executada" : "sem expedição");
  // Os custos e as despesas variáveis de venda: a DRE realizada de cada conta e mês, pelas linhas.
  const reduzidos = new Map(contas.map((c) => [c.reduzido, c.linhaDRE!.codigo]));
  const correspondencias: Correspondencia[] = corr.map((c) => ({ coluna: c.coluna, tarefa: c.tarefa, unidade: c.linha.unidadeNegocio?.codigo ?? 0, linha: c.linha.codigo }));
  const tarefados = new Map<string, Map<string, number>>();
  const semTarefa = new Map<string, number>();
  for (const d of [...requisicoes, ...notas]) {
    const codigo = reduzidos.get(d.contaContabil);
    const mes = mesDe.get(d.competenciaId);
    if (!codigo || !mes) continue;
    const u = /^CS[MC]\./.test(codigo) ? 3 : d.filial === 2 ? 2 : 1;
    const l = linhaDaTarefa(correspondencias, colunaDoCusto(u, codigo.split(".")[0]), d.nomeTarefa);
    if (l) {
      const k = `${mes}|${codigo}`;
      const m = tarefados.get(k) ?? new Map<string, number>();
      somar(m, l, Number(d.valorTotal));
      tarefados.set(k, m);
    } else somar(semTarefa, `${mes}|${codigo}|${u}`, Number(d.valorTotal));
  }
  const custos = new Map<string, number>();
  for (const u of UNIDADES_PREMISSAS) {
    const doCodigo = new Map<string, LinhaDoCadastro[]>();
    for (const l of daUnidade(u)) {
      const cs = contasDaLinha(est, l);
      for (const c of [...cs.custos, ...cs.dvv]) doCodigo.set(c.codigo, [...(doCodigo.get(c.codigo) ?? []), l]);
    }
    for (const [codigo, ls] of doCodigo) {
      // A Variação do Estoque (20/11/2026, pedido do Adão): só as linhas que movimentam o estoque (as Estacas) a recebem, pelo
      // Volume de Estoque delas; sem elas na unidade, fica de fora das premissas (com aviso).
      if (codigo === C.VARIACAO_ESTOQUE) {
        const comEstoque = ls.filter((l) => LINHAS_COM_ESTOQUE.has(l.codigo));
        const pesos = new Map(comEstoque.map((l) => [chave(l), Math.abs(volumeDeEstoque(l))]));
        let fora = 0;
        for (const mes of meses) {
          const total = real.get(`${u}|${codigo}`)?.[mes - 1] ?? 0;
          if (!total) continue;
          if (!comEstoque.length) fora += total;
          else for (const [l, v] of dividirPorLinhas(total, new Map(), 0, pesos)) somar(custos, `${l}|${codigo}`, v);
        }
        if (Math.abs(fora) >= 1) avisos.push(`Variação do Estoque (${NOME_DA_UNIDADE[u]}): ${reais(fora)} sem linha que movimente o estoque (só as Estacas), fora das premissas.`);
        continue;
      }
      // Serviços (26/11/2026, pedido do Adão: a Vedação só com a tarefa dela), pela Alocação nas Linhas, como nos Resultados
      // por Linha: a tarefa primeiro; o resto pelos dias de acompanhamento das linhas da conta no mês (sem eles, no período),
      // como as regras de rateio de Serviços; nas despesas variáveis de venda, pela receita (a regra Despesas). Sem base, pela
      // receita das linhas.
      if (u === 3) {
        const receitas = new Map(ls.map((l) => [chave(l), receitaDaLinha(l)]));
        const noPeriodo = new Map(ls.map((l) => [chave(l), acomp.get(chave(l)) ?? 0]));
        for (const mes of meses) {
          const total = real.get(`${u}|${codigo}`)?.[mes - 1] ?? 0;
          if (!total) continue;
          const noMes = new Map(ls.map((l) => [chave(l), acompNoMes.get(`${mes}|${chave(l)}`) ?? 0]));
          const base = codigo.startsWith("DVV.") ? receitas : [...noMes.values()].some((v) => v > 0) ? noMes : noPeriodo;
          const partes = dividirPelaAlocacao(total, tarefados.get(`${mes}|${codigo}`) ?? new Map(), semTarefa.get(`${mes}|${codigo}|${u}`) ?? 0, base, receitas);
          for (const [l, v] of partes) somar(custos, `${l}|${codigo}`, v);
        }
        continue;
      }
      // Os pesos da parte sem tarefa: o m³ das linhas (sem ele, o volume delas); nas despesas variáveis de venda, a receita.
      const pelaReceita = codigo.startsWith("DVV.");
      let pesos = new Map(ls.map((l) => [chave(l), pelaReceita ? receitaDaLinha(l) : fisicaEmM3(l) ? volumeFisicoTotal(l) : 0]));
      if (![...pesos.values()].some(Boolean)) pesos = new Map(ls.map((l) => [chave(l), baseTotal(l)]));
      for (const mes of meses) {
        const total = real.get(`${u}|${codigo}`)?.[mes - 1] ?? 0;
        if (!total) continue;
        const partes = dividirPorLinhas(total, tarefados.get(`${mes}|${codigo}`) ?? new Map(), semTarefa.get(`${mes}|${codigo}|${u}`) ?? 0, pesos);
        for (const [l, v] of partes) somar(custos, `${l}|${codigo}`, v);
      }
    }
  }

  // Os impostos de cada linha e venda são os dos itens (a bruta menos a líquida, sobre a bruta), ajustados para que os da
  // unidade sejam os da DRE realizada (a receita bruta das contas menos a líquida delas).
  const pctDosItens = (k: string) => {
    let rb = 0;
    let rl = 0;
    for (const [x, v] of rbItens) if (x.startsWith(k)) rb += v;
    for (const [x, v] of rlItens) if (x.startsWith(k)) rl += v;
    return rb > 0 ? (rb - rl) / rb : 0;
  };
  const ajusteDosImpostos = new Map<number, number>();
  for (const u of UNIDADES_PREMISSAS) {
    let realizados = 0;
    let calculados = 0;
    for (const conta of RECEITAS) realizados += doPeriodo(`${u}|${conta}`) - doPeriodo(`${u}|${LIQUIDA_DA_BRUTA[conta]}`);
    for (const l of daUnidade(u))
      for (const venda of VENDAS_DA_UNIDADE[u]) {
        const comDevolucoes = [...receita].filter(([k]) => k.startsWith(`${chave(l)}|${venda}|`)).reduce((s, [, v]) => s + v, 0);
        calculados += comDevolucoes * pctDosItens(`${chave(l)}|${venda}|`);
      }
    if (calculados > 0 && realizados > 0) ajusteDosImpostos.set(u, realizados / calculados);
  }

  // As comissões (15/10/2026), em % da receita bruta, por venda (Global ou Mercantil): as da unidade, divididas entre as
  // vendas pela receita bruta de cada uma, sobre a receita bruta da venda. O realizado não separa as comissões por venda.
  const robDaUnidade = (u: number, venda?: Venda) =>
    [...receita].filter(([k]) => k.startsWith(`${u}|`) && (!venda || k.split("|")[2] === venda)).reduce((s, [, v]) => s + v, 0);
  const comissoesPorVenda = (u: number, venda: Venda) => {
    const rob = robDaUnidade(u, venda);
    const total = robDaUnidade(u);
    return rob && total ? ((doPeriodo(`${u}|${C.COMISSOES}`) * (rob / total)) / rob) * 100 : 0;
  };

  // As Médias de Referência, por linha e venda, e o peso de cada uma (02/12/2026): o denominador, também com o valor zero.
  const premissas: ReferenciaRealizada["premissas"] = [];
  const pesos: ReferenciaRealizada["pesos"] = [];
  const add = (unidade: UnidadePremissa, venda: Venda, k: string, valor: number, peso?: number, nomeDoPeso?: string) => {
    if (Number.isFinite(valor) && Math.abs(valor) >= 1e-9) premissas.push({ unidade, venda, chave: k, valor: Number(valor.toFixed(6)) });
    if (peso !== undefined && nomeDoPeso && Number.isFinite(peso) && Math.abs(peso) >= 1e-9) pesos.push({ unidade, venda, chave: k, peso: Number(peso.toFixed(6)), base: nomeDoPeso });
  };
  const DIAS = "Dias Úteis";
  // A linha com receita ou custos no período (o Volume no Mês das linhas por percentual, 10/12/2026).
  const comMovimento = (l: LinhaDoCadastro) => receitaDaLinha(l) !== 0 || [...custos].some(([k, v]) => k.startsWith(`${chave(l)}|`) && Math.abs(v) >= 0.005);
  // A base dos custos, da armadura e da metalurgia por unidade da linha: o volume (as duas vendas) ou, por dia, os dias úteis.
  const nomeDaBase = (l: LinhaDoCadastro) => (porDia(l) ? DIAS : `Volume da Linha (${emM3(l) ? "m³" : l.medida})`);
  const nomeDoVolume = (l: LinhaDoCadastro) => (porDia(l) ? DIAS : `Volume da Venda (${emM3(l) ? "m³" : l.medida})`);
  // Nas linhas por percentual (10/12/2026), o volume: o da venda na receita de frete, o da linha (as duas vendas) no Frete e Descarga.
  const nomeDoFrete = (l: LinhaDoCadastro, daLinha = false) =>
    porPercentual(l) ? (daLinha ? nomeDaBase(l) : nomeDoVolume(l)) : l.unidade === 3 ? (porDia(l) ? DIAS : `Demanda Executada (${emM3(l) ? "m³" : l.medida})`) : "Expedição (m³)";
  for (const u of UNIDADES_PREMISSAS) {
    for (const l of daUnidade(u)) {
      const pistasDaLinha = qtdPistas.get(chave(l)) ?? 0;
      for (const venda of VENDAS_DA_UNIDADE[u]) {
        const b = base(l, venda);
        // Nas linhas por percentual (10/12/2026), o Volume no Mês: 100% no mês médio do período, na parte da venda (só na linha com
        // receita ou custos no período).
        if (porPercentual(l)) {
          if (comMovimento(l)) add(u, venda, `VOLUME:${l.codigo}`, b / meses.length, meses.length, MESES_DO_PERIODO);
        } else if (!porDia(l)) {
          // Por dia útil, a Demanda Diária fica sem Média de Referência (19/11/2026; antes, 1): ela não se replica.
          if (l.medida === PISTAS && pistasDaLinha) {
            // As pistas da venda na proporção do m³ dela.
            add(u, venda, `DEMANDA:${l.codigo}`, (pistasDaLinha * (volumeTotal(l) ? b / volumeTotal(l) : 0)) / dias, dias, DIAS);
            add(u, venda, `M3_PISTA:${l.codigo}`, volumeTotal(l) / pistasDaLinha, pistasDaLinha, "Pistas");
          } else add(u, venda, `DEMANDA:${l.codigo}`, b / dias, dias, DIAS);
        }
        // A Expedição Diária (20/11/2026): o m³ expedido na venda ÷ os dias úteis do período.
        if (u !== 3 && emM3(l)) add(u, venda, `EXPEDICAO:${l.codigo}`, expedicao(l, venda) / dias, dias, DIAS);
        // A armadura e a metalurgia por unidade da linha: o kg do período ÷ o volume dele.
        const bt0 = baseTotal(l);
        if (temArmadura(l) && bt0) add(u, venda, `ARMADURA:${l.codigo}`, VENDAS_DA_UNIDADE[u].reduce((s, v) => s + porVenda(armadura, l, v), 0) / bt0, bt0, nomeDaBase(l));
        if (temMetalurgia(l) && bt0) add(u, venda, `METALURGIA:${l.codigo}`, (metalurgia.get(chave(l)) ?? 0) / bt0, bt0, nomeDaBase(l));
        if (u === 3 && venda === "GLOBAL") add(u, venda, `ACOMPANHAMENTO:${l.codigo}`, (acomp.get(chave(l)) ?? 0) / dias, dias, DIAS);
        // A receita bruta média de cada conta e os impostos (dos itens: a bruta menos a líquida, sobre a bruta).
        let rb = 0;
        let rl = 0;
        for (const conta of contasDaLinha(est, l).receitas) {
          const v = receita.get(`${chave(l)}|${venda}|${conta}`) ?? 0;
          // A Receita Bruta de Frete (30/11/2026): por m³ expedido na Matriz e na Filial, pela demanda executada em Serviços; sem ela,
          // a referência fica zerada. As demais, pelo volume produzido.
          const naVenda = `${l.nome} (${NOME_DA_UNIDADE[u]}, ${venda === "GLOBAL" ? "Global" : "Mercantil"})`;
          if (CONTAS_PELA_EXPEDICAO.has(conta)) {
            const divisor = baseDoFrete(l, venda);
            if (v && !divisor) avisos.push(`${naVenda}: ${reais(v)} de receita de frete ${semBaseDoFrete(l)} no período: a Média de Referência dela fica zerada.`);
            else if (divisor) add(u, venda, `RB:${l.codigo}:${conta}`, v / divisor, divisor, nomeDoFrete(l));
          } else if (v && !b) avisos.push(`${naVenda}: ${reais(v)} de receita sem volume no período, fora das premissas.`);
          else if (b) add(u, venda, `RB:${l.codigo}:${conta}`, v / b, b, nomeDoVolume(l));
          rb += rbItens.get(`${chave(l)}|${venda}|${conta}`) ?? 0;
          rl += rlItens.get(`${chave(l)}|${venda}|${conta}`) ?? 0;
        }
        if (rb > 0) add(u, venda, `IMPOSTOS:${l.codigo}`, ((rb - rl) / rb) * 100 * (ajusteDosImpostos.get(u) ?? 1), rb, "Receita Bruta (R$)");
        if (receitaDaLinha(l, venda) && contasDaLinha(est, l).dvv.some((c) => c.codigo === C.COMISSOES))
          add(u, venda, `COMISSOES:${l.codigo}`, comissoesPorVenda(u, venda), robDaUnidade(u), "Receita Bruta da Unidade (R$)");
        // Os custos por unidade da linha: o mesmo nas duas vendas.
        const bt = baseTotal(l);
        for (const c of [...contasDaLinha(est, l).custos, ...contasDaLinha(est, l).dvv]) {
          // A conta das comissões se calcula do percentual (acima).
          if (c.codigo === C.COMISSOES) continue;
          const v = custos.get(`${chave(l)}|${c.codigo}`) ?? 0;
          // A Variação do Estoque (20/11/2026, pedido do Adão): o custo unitário é a variação ÷ o Volume de Estoque do período
          // (a produção menos a expedição; o sinal vem junto — a variação de custo com o estoque caindo dá o unitário negativo).
          // Nas linhas por percentual (10/12/2026), sem Volume de Estoque nas premissas: por ponto percentual, como os outros custos.
          if (c.codigo === C.VARIACAO_ESTOQUE && !porPercentual(l)) {
            const ve = volumeDeEstoque(l);
            // Com a base, também o custo zero (02/12/2026): o peso do mês entra na média do período.
            if (Math.abs(ve) >= 1e-6) add(u, venda, `CUSTO:${l.codigo}:${c.codigo}`, v / ve, ve, "Volume de Estoque (m³)");
            else if (v && venda === VENDAS_DA_UNIDADE[u][0]) avisos.push(`${l.nome} (${NOME_DA_UNIDADE[u]}): ${reais(v)} de ${c.descricao} sem Volume de Estoque (produção menos expedição) no período, fora das premissas.`);
            continue;
          }
          // O Frete e Descarga (30/11/2026): por m³ expedido na Matriz e na Filial, pela demanda executada em Serviços; sem ela, a
          // referência fica zerada. Os demais custos, pelo volume produzido.
          if (CONTAS_PELA_EXPEDICAO.has(c.codigo)) {
            const divisor = baseTotalDoFrete(l);
            if (divisor) add(u, venda, `CUSTO:${l.codigo}:${c.codigo}`, v / divisor, divisor, nomeDoFrete(l, true));
            else if (v && venda === VENDAS_DA_UNIDADE[u][0]) avisos.push(`${l.nome} (${NOME_DA_UNIDADE[u]}): ${reais(v)} de ${c.descricao} ${semBaseDoFrete(l)} no período: a Média de Referência dele fica zerada.`);
            continue;
          }
          if (bt) add(u, venda, `CUSTO:${l.codigo}:${c.codigo}`, v / bt, bt, nomeDaBase(l));
          else if (v && venda === VENDAS_DA_UNIDADE[u][0]) avisos.push(`${l.nome} (${NOME_DA_UNIDADE[u]}): ${reais(v)} de ${c.descricao} sem volume no período, fora das premissas.`);
        }
      }
    }
  }

  // Os grupos de centros de custo: as contas do grupo no cenário; o resto (os centros de estoque e de investimento e
  // as contas que o cenário não usa nos centros) fica de fora.
  const porGrupo = new Map(grupos.map((g) => [g.grupo, new Set(contasDoGrupo(est, g).map((l) => l.codigo))]));
  // O grupo de cada centro dos Cadastros Gerais (20/11/2026): o da cópia dele no cenário (pelo centro de origem). Pela identidade do
  // centro (14/12/2026, os Exercícios): o realizado de um ano entra no cenário de outro exercício pelo mesmo centro.
  const raizDoCentro = new Map(
    (await getPrismaClient().centroCusto.findMany({ where: TODOS_OS_EXERCICIOS, select: { id: true, identidade: true } })).map((c) => [c.id, c.identidade ?? c.id]),
  );
  const raiz = (id: string) => raizDoCentro.get(id) ?? id;
  const grupoDaOrigem = new Map(grupos.flatMap((g) => g.centros.flatMap((c) => (c.origemId ? [[raiz(c.origemId), g.grupo] as const] : []))));
  const grupoDoCentro = (centroCustoId: string | null) => (centroCustoId ? (grupoDaOrigem.get(raiz(centroCustoId)) ?? null) : null);
  const somaCentros = new Map<string, number>();
  // O que não cai num grupo do cenário vira movimentação fora dos padrões (abaixo, pelos lançamentos).
  const noGrupo = (grupo: string | null, codigo: string, competenciaId: string, v: number) => {
    if (!grupo || !porGrupo.get(grupo)?.has(codigo)) return;
    somar(somaCentros, `${grupo}|${codigo}|${mesDe.get(competenciaId)}`, v);
  };
  // As outras contas dos centros (a receita, as matérias primas, a depreciação…) vêm das premissas, dos investimentos e
  // do extra-operacional.
  // As contas dos centros pela atribuição do cadastro (10/12/2026: ela muda pela Estrutura da DRE; o código fica com a de nascimento).
  const daEstrutura = new Map(est.map((l) => [l.codigo, l]));
  for (const r of centros) if (r.linhaDRE.tipo === "ITEM" && ehContaDeCentro(daEstrutura.get(r.linhaDRE.codigo) ?? r.linhaDRE.codigo)) noGrupo(grupoDoCentro(r.centroCustoId), r.linhaDRE.codigo, r.competenciaId, Number(r.valor));
  // As movimentações fora dos padrões (14/10/2026; antes, dois avisos com os totais): os lançamentos das contas de
  // centros sem centro de custo, em centros fora do cenário ou em contas fora do grupo do centro, por conta contábil e
  // conta da DRE. Cada uma pode ir a um grupo que tenha a mesma atribuição e conta no grupo da DRE dele.
  const foraDoPadrao = new Map<string, Omit<MovimentacaoForaDoPadrao, "valores"> & { meses: number[] }>();
  const porFilial = new Map<string, Map<number, number>>();
  // Os redistribuídos (13/11/2026) pelas partes, nos centros dos destinos.
  const partesGravadas = await getPrismaClient().lancamentoRedistribuido.findMany({
    where: { ...naComp, linhaDRE: { atribuicaoSigla: { in: [...ATRIBUICOES_DOS_CENTROS] } } },
    select: {
      competenciaId: true,
      filial: true,
      valorMovimento: true,
      centroCustoId: true,
      redistribuicaoId: true,
      linhaDRE: { select: { codigo: true, tipo: true } },
      centroCusto: { select: { codigoRM: true, nomeRM: true } },
      lancamentoContabil: { select: { codigoCentroCusto: true, nomeCentroCusto: true, contaResultado: { select: { reduzido: true, descricao: true } } } },
    },
  });
  // Cada lançamento das contas dos centros, com o grupo do cenário em que cai (nulo: fora do cenário).
  type DeCentro = {
    competenciaId: string;
    filial: number;
    valorMovimento: number | Prisma.Decimal;
    codigoCentroCusto: string | null;
    nomeCentroCusto: string | null;
    centroCusto: { codigoRM: string | null; nomeRM: string } | null;
    linhaDRE: { codigo: string; tipo: string } | null;
    contaResultado: { reduzido: string; descricao: string };
    grupo: string | null;
  };
  // A parte de um reclassificado por item (12/12/2026) fica no centro dele (sem centro no cadastro, o de obra: o código do balancete).
  const dasPartes = partesGravadas.map(({ lancamentoContabil, ...p }) => ({
    ...p,
    codigoCentroCusto: p.centroCusto ? p.centroCusto.codigoRM : lancamentoContabil.codigoCentroCusto,
    nomeCentroCusto: p.centroCusto ? p.centroCusto.nomeRM : lancamentoContabil.nomeCentroCusto,
    contaResultado: lancamentoContabil.contaResultado,
    grupo: grupoDoCentro(p.centroCustoId),
  }));
  let lancamentosDeCentros: DeCentro[];
  if (!redistribuicoes) {
    lancamentosDeCentros = [...lancamentosDiretos.map((l) => ({ ...l, grupo: grupoDoCentro(l.centroCustoId) })), ...dasPartes];
  } else {
    // As Redistribuições de Gastos do cenário (20/11/2026, etapa 2): as partes gravadas pela classificação saem dos centros dos
    // destinos e o movimento redistribuído volta ao centro dele; depois, as regras do cenário dividem os movimentos entre os
    // centros da cópia. O ajuste vai sobre os valores apurados dos centros (acima), conta a conta e mês a mês.
    const contaDeCentro = (l: { linhaDRE: { codigo: string; tipo: string } | null }) => !!l.linhaDRE && l.linhaDRE.tipo === "ITEM" && ehContaDeCentro(daEstrutura.get(l.linhaDRE.codigo) ?? l.linhaDRE.codigo);
    // Só as das redistribuições (12/12/2026): as partes dos reclassificados por item ficam nos centros deles, e o movimento vai às
    // regras do cenário pelas partes (abaixo).
    for (const p of dasPartes) if (p.redistribuicaoId && contaDeCentro(p)) noGrupo(p.grupo, p.linhaDRE.codigo, p.competenciaId, -Number(p.valorMovimento));
    for (const l of lancamentosDiretos) if (l.redistribuicaoId && contaDeCentro(l)) noGrupo(grupoDoCentro(l.centroCustoId), l.linhaDRE!.codigo, l.competenciaId, Number(l.valorMovimento));
    const grupoDaCopia = new Map(grupos.flatMap((g) => g.centros.map((c) => [c.id, g.grupo] as const)));
    const doMes = (competenciaId: string) => new Date(Date.UTC(ano, (mesDe.get(competenciaId) ?? 1) - 1, 1));
    // O reclassificado por item (12/12/2026) vai às regras do cenário pelas partes: a conta da DRE e o valor de cada uma.
    const pelasPartes = lancamentosDiretos.flatMap((l) =>
      l.reclassificacaoItemId && l.partesRedistribuidas.length ? l.partesRedistribuidas.map((p) => ({ ...l, linhaDREId: p.linhaDREId, linhaDRE: p.linhaDRE, valorMovimento: p.valorMovimento })) : [l],
    );
    const { mantidos, redistribuidos } = redistribuirMovimentos(
      pelasPartes.map((l) => ({ ...l, grupoSigla: l.linhaDRE?.grupoSigla ?? null })),
      redistribuicoes,
      (l) => doMes(l.competenciaId),
    );
    lancamentosDeCentros = mantidos.map((l) => ({ ...l, grupo: grupoDoCentro(l.centroCustoId) }));
    for (const { movimento: l, partes } of redistribuidos) {
      if (contaDeCentro(l)) noGrupo(grupoDoCentro(l.centroCustoId), l.linhaDRE!.codigo, l.competenciaId, -Number(l.valorMovimento));
      for (const p of partes) {
        const grupo = grupoDaCopia.get(p.centro.id) ?? null;
        // Cada parte na conta do destino (23/11/2026: uma conta do departamento do centro); sem ela, na do movimento.
        const linhaDRE = p.linha ?? l.linhaDRE;
        if (contaDeCentro({ linhaDRE })) noGrupo(grupo, linhaDRE!.codigo, l.competenciaId, p.valor);
        lancamentosDeCentros.push({
          ...l,
          linhaDRE,
          valorMovimento: p.valor,
          codigoCentroCusto: p.centro.codigoRM,
          nomeCentroCusto: p.centro.nomeRM,
          centroCusto: { codigoRM: p.centro.codigoRM, nomeRM: p.centro.nomeRM },
          grupo,
        });
      }
    }
  }
  for (const l of lancamentosDeCentros) {
    const codigo = l.linhaDRE?.codigo;
    if (!codigo || l.linhaDRE?.tipo !== "ITEM" || !ehContaDeCentro(daEstrutura.get(codigo) ?? codigo)) continue;
    const grupo = l.grupo;
    if (grupo && porGrupo.get(grupo)?.has(codigo)) continue;
    const chaveM = `${l.contaResultado.reduzido}|${codigo}`;
    let m = foraDoPadrao.get(chaveM);
    if (!m) {
      const e = daEstrutura.get(codigo);
      const [, atrib, conta] = codigo.split(".");
      m = {
        chave: chaveM,
        conta: { reduzido: l.contaResultado.reduzido, descricao: l.contaResultado.descricao },
        linha: { codigo, departamento: e?.grupo ?? codigo.split(".")[0], atribuicao: e?.atribuicao ?? atrib, descricao: e?.descricao ?? conta },
        origens: [],
        total: 0,
        meses: Array<number>(12).fill(0),
        // A conta de mesma atribuição e nome no grupo da DRE de cada grupo (10/12/2026: a atribuição do cadastro, semOGrupoDaLinha).
        destinos: grupos.flatMap((g) => {
          const alvo = e ? semOGrupoDaLinha(e) : `${atrib}.${conta}`;
          // O grupo da conta pela Estrutura da DRE (21/12/2026, base teste 3600); sem ela, pelo código.
          const destino = [...(porGrupo.get(g.grupo) ?? [])].find((c) => (daEstrutura.get(c)?.grupoSigla ?? c.split(".")[0]) === g.grupoDRE && semOGrupoDaLinha(daEstrutura.get(c) ?? { codigo: c }) === alvo);
          return destino ? [{ grupo: g.grupo, conta: destino, departamento: daEstrutura.get(destino)?.grupo ?? g.grupoDRE }] : [];
        }),
      };
      foraDoPadrao.set(chaveM, m);
    }
    const origem = l.centroCusto
      ? `${[l.centroCusto.codigoRM, grupo ?? l.centroCusto.nomeRM].filter(Boolean).join(" ")}${grupo && porGrupo.has(grupo) ? " (conta fora do grupo)" : " (centro fora do cenário)"}`
      : l.codigoCentroCusto
        ? `${l.codigoCentroCusto} ${l.nomeCentroCusto ?? ""} (fora do cadastro)`.replace(/\s+/g, " ")
        : "Sem centro de custo";
    if (!m.origens.includes(origem)) m.origens.push(origem);
    const v = Number(l.valorMovimento);
    const f = porFilial.get(chaveM) ?? new Map<number, number>();
    f.set(l.filial, (f.get(l.filial) ?? 0) + v);
    porFilial.set(chaveM, f);
    m.total += v;
    m.meses[(mesDe.get(l.competenciaId) ?? 1) - 1] += v;
  }
  const movimentacoes = [...foraDoPadrao.values()].filter((m) => m.meses.some((v) => Math.abs(v) >= 0.005)).sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
  // O padrão de cada conta (14/10/2026): o centro do RM pela filial predominante, se o grupo dele puder recebê-la.
  for (const m of movimentacoes) {
    m.filial = [...(porFilial.get(m.chave) ?? new Map<number, number>())].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]?.[0] ?? 1;
    const nomeRM = centroPadrao(m.linha.codigo, m.filial, atribuicaoDaLinha(daEstrutura.get(m.linha.codigo) ?? { codigo: m.linha.codigo }));
    const grupo = nomeRM ? grupoDoCentroRM(grupos, nomeRM) : null;
    m.padrao = grupo && m.destinos.some((d) => d.grupo === grupo) ? grupo : null;
  }
  const proprios = new Map(somaCentros);
  // As decisões gravadas (mantidas entre as cargas) entram nos grupos escolhidos.
  const aplicadas = new Map<string, { grupo: string; conta: string }>();
  for (const m of movimentacoes) {
    const grupo = decisoes[m.chave];
    const alvo = grupo ? m.destinos.find((d) => d.grupo === grupo) : undefined;
    if (!alvo) continue;
    m.meses.forEach((v, k) => v && somar(somaCentros, `${alvo.grupo}|${alvo.conta}|${k + 1}`, v));
    aplicadas.set(m.chave, alvo);
  }
  const paraLista = (m: Map<string, number>) =>
    [...m].map(([k, valor]) => {
      const [grupo, codigo, mes] = k.split("|");
      return { grupo, codigo, mes: Number(mes), valor };
    });
  const centrosDoCenario = paraLista(somaCentros);

  // A depreciação de cada unidade e o extra-operacional.
  const mensais: ReferenciaRealizada["mensais"] = [];
  const mensal = (venda: typeof VENDA_BASE | typeof VENDA_EXTRA, unidade: number, conta: string) =>
    (real.get(`${unidade}|${conta}`) ?? []).forEach((valor, k) => valor && mensais.push({ venda, unidade, chave: `${unidade}|${conta}`, mes: k + 1, valor }));
  for (const d of CONTAS_DEPRECIACAO) mensal(VENDA_BASE, d.unidade, d.conta);
  for (const u of UNIDADES_EXTRA) for (const l of contasExtra(est, u.unidade)) mensal(VENDA_EXTRA, u.unidade, l.codigo);

  const diarias = daUnidade(3).filter((l) => porDia(l) && (receitaDaLinha(l) !== 0 || [...custos].some(([k]) => k.startsWith(`${chave(l)}|`))));
  if (diarias.length)
    avisos.push(
      `${diarias.map((l) => l.nome).join(", ")} (Serviços): sem volume nas listas, os valores médios são por dia útil e a Demanda Diária fica sem Média de Referência (os botões de replicar não a levam). Digite a demanda e os valores dos meses na mesma unidade.`,
    );

  // As contas do realizado que o cenário não tem (fora das premissas, dos centros, da depreciação e do extra).
  const cobertas = new Set<string>();
  for (const u of UNIDADES_PREMISSAS)
    for (const l of daUnidade(u)) {
      const cs = contasDaLinha(est, l);
      for (const c of cs.receitas) cobertas.add(`${u}|${c}`).add(`${u}|${LIQUIDA_DA_BRUTA[c]}`);
      for (const c of [...cs.custos, ...cs.dvv]) cobertas.add(`${u}|${c.codigo}`);
    }
  for (const d of CONTAS_DEPRECIACAO) cobertas.add(`${d.unidade}|${d.conta}`);
  for (const u of UNIDADES_EXTRA) for (const l of contasExtra(est, u.unidade)) cobertas.add(`${u.unidade}|${l.codigo}`);
  const contasItem = new Map(est.filter((l) => l.tipo === "ITEM").map((l) => [l.codigo, l]));
  const fora: string[] = [];
  for (const [k] of real) {
    const [u, codigo] = k.split("|");
    const l = contasItem.get(codigo);
    const v = doPeriodo(k);
    if (!l || Math.abs(v) < 1000 || cobertas.has(k) || ehContaDeCentro(l) || /^(P|S|IRB)\./.test(codigo)) continue;
    fora.push(`${l.descricao} (${NOME_DA_UNIDADE_TODAS[Number(u)] ?? u}): ${reais(v)}`);
  }
  if (fora.length) avisos.push(`Contas do realizado que o cenário não tem (ficam fora da DRE dele): ${fora.join("; ")}.`);

  return { premissas, pesos, centros: centrosDoCenario, centrosProprios: paraLista(proprios), mensais, avisos, movimentacoes, aplicadas };
}

const NOME_DA_UNIDADE: Record<number, string> = { 1: "Matriz", 2: "Filial", 3: "Serviços" };
const NOME_DA_UNIDADE_TODAS: Record<number, string> = { ...NOME_DA_UNIDADE, 4: "Despesas", 5: "RN", 6: "Extra-Operacional", 7: "Leben" };
const nomeDaConta = (est: Array<{ codigo: string; descricao: string }>, codigo: string) => est.find((l) => l.codigo === codigo)?.descricao ?? codigo;
