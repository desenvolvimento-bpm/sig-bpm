import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { nomeDaUnidade } from "../cadastros/nomesDasUnidades.js";
import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { estrutura } from "../dre/dreService.js";
import { NOME_DA_CHAVE } from "../volumes/rateiosService.js";
import { percentuaisPelasRegras } from "../volumes/vigenciaDosRateios.js";
import { alocarCentros, gruposDoCenario, type GrupoDoCenario, type Percentuais } from "./centrosCenario.js";
import { depreciacaoDosGrupos, type ParteDaDepreciacao } from "./depreciacaoDosGrupos.js";
import { depreciacaoNosMeses, UNIDADES_EXTRA, VENDA_BASE, VENDA_EXTRA } from "./investimentosCenario.js";
import { rateioDoBalde } from "./linhasDoCenario.js";
import { calcularPremissas, linhasDoCadastro, pendenciasDoRecalculo, rateioEReajusteDoCenario } from "./premissasCenario.js";
import { basesDosProjetos, ondeEstaoOsProjetos } from "./projetosCenario.js";
import { regrasDoCenario } from "./regrasDoCenario.js";

type Tx = Prisma.TransactionClient;

/**
 * A Composição do Valor nas abas dos Resultados dos cenários analíticos além de Linhas (13/12/2026, pedido do Adão: "Inclua nas demais abas
 * de Resultados"): o clique num valor do Consolidado, de uma unidade, da aba Departamentos ou da aba Centros de Custo abre as partes que o
 * formaram, em seções como as dos extratos do realizado — as Alocações Diretas, uma Alocações Indiretas por rateio e o Ajuste à DRE Gravada.
 *
 * Nas unidades (e no Consolidado, a soma delas), as partes são as do cálculo da DRE (premissasCenario.calcularAnalitico): as premissas de
 * cada linha e o resto das da unidade; cada grupo de centros de custo levado às unidades pelo balde e pelos rateios (alocarCentros: a
 * alocação é a chave do rateio, ou direta); a depreciação de cada investimento, a Depreciação Base e as tabelas do Extra-Operacional, do RN
 * e da Leben (diretas); e o acerto com a DRE gravada (os reajustes e as alterações ainda sem Recalcular).
 *
 * Num grupo de centros (a linha dele na aba Departamentos, o valor de uma conta na aba Centros de Custo), as partes são os destinos: o valor
 * gravado do grupo em cada unidade e conta da DRE (alocarCentros), com o reajuste da conta de destino quando a DRE os aplica, a depreciação
 * do grupo (depreciacaoDosGrupos) e, na aba Centros de Custo, o que o rateio não leva a nenhuma unidade (Fora da DRE).
 */

export type PassoDaDRE = "PREMISSA" | "CENTRO" | "INVESTIMENTO" | "DEPRECIACAO" | "EXTRA" | "FORA" | "AJUSTE";
export const ROTULO_DO_PASSO_DA_DRE: Record<PassoDaDRE, string> = {
  PREMISSA: "Premissas",
  CENTRO: "Centro de Custo",
  INVESTIMENTO: "Investimento",
  DEPRECIACAO: "Depreciação",
  EXTRA: "Extra-Operacional",
  FORA: "Fora da DRE",
  AJUSTE: "Ajuste à DRE Gravada",
};
export const ORDEM_DOS_PASSOS = Object.keys(ROTULO_DO_PASSO_DA_DRE) as PassoDaDRE[];

/**
 * Uma parte de um valor da DRE de uma unidade (mes de 0 a 11): o passo, a origem, a regra ou a base, o valor, a alocação ("DIRETA", a
 * chave do rateio ou "AJUSTE") e o grupo de centros (o recorte do perfil). `contaDoGrupo`: nas partes de um grupo, a conta dele (a da aba
 * Centros de Custo), que o rateio pode levar a outra (a equivalente da CSM ou da CSC, em Serviços).
 */
export type ParteDaDRE = {
  unidade: number;
  conta: string;
  mes: number;
  passo: PassoDaDRE;
  origem: string;
  regra: string | null;
  valor: number;
  alocacao: string;
  grupo: string | null;
  contaDoGrupo?: string;
};

const zeros = () => Array<number>(12).fill(0);
const prefixo = (codigo: string) => codigo.split(".")[0];
const pct = (p: number) => `${(p * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const fatorEmTexto = (f: number) => f.toFixed(4).replace(".", ",");

/** O destino de uma conta numa unidade nas chaves de rateio (a Matriz, a Filial e, em Serviços, a Montagem ou a Complementar). */
export const destinoNaUnidade = (u: number, conta: string) =>
  u === 1 ? "MATRIZ" : u === 2 ? "FILIAL" : u === 3 ? ({ CSM: "MONTAGEM", CSC: "COMPLEMENTAR" } as Record<string, string>)[prefixo(conta)] : undefined;

/** O nome de um destino: a unidade e, em Serviços, a Montagem ou a Complementar. */
export const nomeDoDestino = (u: number, conta: string) => {
  const d = destinoNaUnidade(u, conta);
  return d === "MONTAGEM" ? `${nomeDaUnidade(3)}: Montagem` : d === "COMPLEMENTAR" ? `${nomeDaUnidade(3)}: Complementar` : nomeDaUnidade(u);
};

/**
 * A regra de uma parte de um grupo de centros numa unidade e num mês: no rateio, a chave, o destino e o percentual dele no mês
 * ("Metalurgia · Matriz 48,90%"); no balde direto, a unidade a que o valor vai inteiro ("Direto: Matriz").
 */
export function regraDoGrupo(g: Pick<GrupoDoCenario, "balde">, u: number, conta: string, m: number, percentuais: Percentuais[]) {
  const chave = rateioDoBalde(g.balde);
  if (!chave) return `Direto: ${nomeDoDestino(u, conta)}`;
  const destino = destinoNaUnidade(u, conta);
  const p = destino ? percentuais[m]?.get(`${chave}|${destino}`) : undefined;
  return `${NOME_DA_CHAVE[chave] ?? chave} · ${nomeDoDestino(u, conta)}${p !== undefined ? ` ${pct(p)}` : ""}`;
}

export type EntradaDasUnidades = {
  est: LinhaEstrutura[];
  grupos: GrupoDoCenario[];
  /** Os valores gravados dos grupos de centros (os meses de 1 a 12). */
  centros: Array<{ grupo: string; codigo: string; mes: number; valor: number }>;
  percentuais: Percentuais[];
  /** As premissas de cada unidade ("u|conta" → os doze meses: calcularPremissas.somas). */
  premissas: Map<string, number[]>;
  /** As premissas de cada linha, com a unidade e o nome dela (calcularPremissas.contasDasLinhas). */
  porLinha: Array<{ unidade: number; nome: string; contas: Map<string, number[]> }>;
  investimentos: Array<{ unidade: number; conta: string; nome: string; centroCusto: string | null; inicio: number; valorTotal: number; valorPosUso: number; vidaUtil: number }>;
  /** As premissas mensais da Depreciação Base (BASE) e do extra-operacional (EXTRA): a chave é "unidade|conta". */
  mensais: Array<{ venda: string; chave: string; mes: number; valor: number }>;
};

/**
 * As partes da DRE de cada unidade (a parte pura, testada à parte), antes do acerto com a DRE gravada: as premissas (por linha e o resto da
 * unidade), os grupos de centros (alocarCentros), os investimentos e as premissas mensais. Só as contas que a DRE da unidade tem (como o
 * cálculo, que deixa as outras de fora).
 */
export function partesDasUnidades(e: EntradaDasUnidades): ParteDaDRE[] {
  const porCodigo = new Map(e.est.map((l) => [l.codigo, l]));
  const naDRE = (u: number, conta: string) => {
    const l = porCodigo.get(conta);
    return !!l && l.tipo === "ITEM" && l.unidades.includes(u);
  };
  const r: ParteDaDRE[] = [];
  const incluir = (
    unidade: number,
    conta: string,
    valores: number[],
    passo: PassoDaDRE,
    origem: string,
    regra: (m: number) => string | null,
    alocacao: string,
    grupo: string | null = null,
  ) => {
    if (!naDRE(unidade, conta)) return;
    valores.forEach((valor, m) => {
      if (Math.abs(valor) >= 0.0000005) r.push({ unidade, conta, mes: m, passo, origem, regra: regra(m), valor, alocacao, grupo });
    });
  };
  const semRegra = () => null;

  // As premissas: as de cada linha e o resto da unidade (o que a tabela dá sem linha).
  const dasLinhas = new Map<string, number[]>();
  for (const l of e.porLinha) {
    for (const [conta, lista] of l.contas) {
      incluir(l.unidade, conta, lista, "PREMISSA", `Linha: ${l.nome}`, semRegra, "DIRETA");
      const k = `${l.unidade}|${conta}`;
      const soma = dasLinhas.get(k) ?? zeros();
      lista.forEach((v, m) => (soma[m] += v));
      dasLinhas.set(k, soma);
    }
  }
  for (const [k, lista] of e.premissas) {
    const u = Number(k.slice(0, k.indexOf("|")));
    const conta = k.slice(k.indexOf("|") + 1);
    const daLinha = dasLinhas.get(k) ?? zeros();
    const resto = lista.map((v, m) => v - daLinha[m]);
    if (resto.some((v) => Math.abs(v) >= 0.005)) incluir(u, conta, resto, "PREMISSA", "Premissas da Unidade", semRegra, "DIRETA");
  }

  // Os grupos de centros de custo, pelo balde e pelos rateios de cada mês.
  const porGrupo = new Map<string, Array<{ grupo: string; codigo: string; mes: number; valor: number }>>();
  for (const x of e.centros) if (x.valor) porGrupo.set(x.grupo, [...(porGrupo.get(x.grupo) ?? []), x]);
  for (const g of e.grupos) {
    const valores = porGrupo.get(g.grupo);
    if (!valores) continue;
    const alocacao = rateioDoBalde(g.balde) ?? "DIRETA";
    for (const [k, lista] of alocarCentros(e.est, [g], valores, e.percentuais)) {
      const u = Number(k.slice(0, k.indexOf("|")));
      const conta = k.slice(k.indexOf("|") + 1);
      incluir(u, conta, lista, "CENTRO", `Centro de Custo: ${g.grupo}`, (m) => regraDoGrupo(g, u, conta, m, e.percentuais), alocacao, g.grupo);
    }
  }

  // A depreciação de cada investimento: inteira na unidade e na conta dele.
  for (const i of e.investimentos) {
    incluir(i.unidade, i.conta, depreciacaoNosMeses(i), "INVESTIMENTO", `Investimento: ${i.nome}${i.centroCusto ? ` (${i.centroCusto})` : ""}`, semRegra, "DIRETA");
  }

  // A Depreciação Base (aba Investimentos) e as tabelas do extra-operacional (aba Extra-Operacional), mês a mês.
  const mensais = new Map<string, number[]>();
  for (const p of e.mensais) {
    if ((p.venda !== VENDA_BASE && p.venda !== VENDA_EXTRA) || p.mes < 1 || p.mes > 12 || !p.valor) continue;
    const k = `${p.venda}|${p.chave}`;
    const lista = mensais.get(k) ?? zeros();
    lista[p.mes - 1] += p.valor;
    mensais.set(k, lista);
  }
  for (const [k, lista] of mensais) {
    const [venda, us, ...resto] = k.split("|");
    const u = Number(us);
    const conta = resto.join("|");
    const tabela = UNIDADES_EXTRA.find((x) => x.unidade === u)?.nome ?? nomeDaUnidade(u);
    if (venda === VENDA_BASE) incluir(u, conta, lista, "DEPRECIACAO", "Depreciação Base (Premissas, Aba Investimentos)", semRegra, "DIRETA");
    else incluir(u, conta, lista, "EXTRA", `Tabela ${tabela} (Premissas, Aba Extra-Operacional)`, semRegra, "DIRETA");
  }
  return r;
}

/**
 * O acerto das partes com a DRE gravada de cada unidade (os itens, "u" → conta → doze meses): o que a soma das partes não explica numa
 * conta e num mês entra como Ajuste à DRE Gravada — os reajustes (Aplicar ao Recalcular) e as alterações ainda sem Recalcular —, com o
 * fator quando a diferença é só a proporção (os reajustes, sobre o mesmo sinal).
 */
export function comOAcerto(partes: ParteDaDRE[], dre: Map<number, Map<string, number[]>>, origem: string): ParteDaDRE[] {
  const somas = new Map<string, number[]>();
  for (const p of partes) {
    const k = `${p.unidade}|${p.conta}`;
    const lista = somas.get(k) ?? zeros();
    lista[p.mes] += p.valor;
    somas.set(k, lista);
  }
  const chaves = new Set(somas.keys());
  for (const [u, contas] of dre) for (const conta of contas.keys()) chaves.add(`${u}|${conta}`);
  const acertos: ParteDaDRE[] = [];
  for (const k of chaves) {
    const u = Number(k.slice(0, k.indexOf("|")));
    const conta = k.slice(k.indexOf("|") + 1);
    const gravado = dre.get(u)?.get(conta) ?? zeros();
    const calculado = somas.get(k) ?? zeros();
    for (let m = 0; m < 12; m++) {
      const diferenca = (gravado[m] ?? 0) - calculado[m];
      if (Math.abs(diferenca) < 0.005) continue;
      const razao = Math.abs(calculado[m]) >= 1 ? (gravado[m] ?? 0) / calculado[m] : NaN;
      const regra = razao > 0.5 && razao < 2 ? `Proporcional (× ${fatorEmTexto(razao)})` : null;
      acertos.push({ unidade: u, conta, mes: m, passo: "AJUSTE", origem, regra, valor: diferenca, alocacao: "AJUSTE", grupo: null });
    }
  }
  return [...partes, ...acertos];
}

/** O texto da origem do acerto, pelo estado do cenário: os reajustes da DRE e as alterações ainda sem Recalcular. */
export function origemDoAcerto(reajustado: boolean, pendente: boolean) {
  if (reajustado && pendente) return "Reajustes e alterações ainda sem Recalcular";
  if (reajustado) return "Reajustes da DRE (Aplicar ao Recalcular)";
  if (pendente) return "Alterações ainda sem Recalcular";
  return "Diferença para a DRE gravada";
}

/**
 * As partes da DRE gravada de cada unidade de um cenário analítico (as de 1 a 7), com o acerto, e a DRE gravada de todas as visões (a 0 é o
 * Consolidado), com os totais: "visão" → código → doze meses.
 */
export async function partesDaDREDoCenario(cenarioId: string, db: Tx | ReturnType<typeof getPrismaClient> = getPrismaClient()) {
  const cenario = await db.cenario.findUniqueOrThrow({
    where: { id: cenarioId },
    select: { ano: true, reajustesCalculados: true, reajustesAplicados: true, recalculoConfiguracoes: true, recalculoPremissas: true, recalculoReajustes: true },
  });
  const [est, cadastro, gravadas, grupos, centros, investimentos, regras, projetos, resultados] = await Promise.all([
    estrutura(),
    linhasDoCadastro(),
    db.cenarioPremissa.findMany({ where: { cenarioId } }),
    gruposDoCenario(cenarioId, db),
    db.cenarioCentro.findMany({ where: { cenarioId, mes: { gte: 1, lte: 12 } }, select: { grupo: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
    db.cenarioInvestimento.findMany({ where: { cenarioId } }),
    regrasDoCenario(db, cenarioId),
    db.cenarioIndicador.findMany({ where: ondeEstaoOsProjetos(cenarioId), select: { indicador: true, mes: true, valor: true } }),
    db.cenarioResultado.findMany({ where: { cenarioId }, select: { visao: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
  ]);
  const p = calcularPremissas(est, cadastro, cenario.ano, gravadas);
  for (const [chave, lista] of basesDosProjetos(projetos)) p.bases.set(chave, lista);
  const porLinha = cadastro.flatMap((l) => {
    const contas = p.contasDasLinhas.get(`${l.unidade}|${l.codigo}`);
    return contas ? [{ unidade: Number(l.unidade), nome: l.nome, contas }] : [];
  });
  const gravado = new Map<number, Map<string, number[]>>();
  for (const x of resultados) {
    const contas = gravado.get(x.visao) ?? new Map<string, number[]>();
    const lista = contas.get(x.linhaDRE.codigo) ?? zeros();
    lista[x.mes - 1] += Number(x.valor);
    contas.set(x.linhaDRE.codigo, lista);
    gravado.set(x.visao, contas);
  }
  // O acerto só nos itens de cada unidade (os totais e o Consolidado saem deles pela Estrutura da DRE).
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));
  const itens = new Map<number, Map<string, number[]>>();
  for (const [u, contas] of gravado) {
    if (u < 1 || u > 7) continue;
    itens.set(u, new Map([...contas].filter(([c]) => porCodigo.get(c)?.tipo === "ITEM" && porCodigo.get(c)!.unidades.includes(u))));
  }
  const partes = partesDasUnidades({
    est,
    grupos,
    centros: centros.map((x) => ({ grupo: x.grupo, codigo: x.linhaDRE.codigo, mes: x.mes, valor: Number(x.valor) })),
    percentuais: percentuaisPelasRegras(regras, cenario.ano, p.bases),
    premissas: p.somas,
    porLinha,
    investimentos: investimentos.map((i) => ({
      unidade: i.unidade,
      conta: i.conta,
      nome: i.nomeReferencia,
      centroCusto: i.centroCusto,
      inicio: i.inicio,
      valorTotal: Number(i.valorTotal),
      valorPosUso: Number(i.valorPosUso),
      vidaUtil: i.vidaUtil,
    })),
    mensais: gravadas.map((x) => ({ venda: x.venda, chave: x.chave, mes: x.mes, valor: Number(x.valor) })),
  });
  const pendente = pendenciasDoRecalculo(cenario).total > 0;
  return { est, grupos, gravado, partes: comOAcerto(partes, itens, origemDoAcerto(cenario.reajustesCalculados, pendente)) };
}

/**
 * As partes de um grupo de centros de custo na DRE do cenário (a linha dele na aba Departamentos e as contas dele na aba Centros de
 * Custo): o valor gravado de cada conta do grupo levado a cada unidade e conta de destino (alocarCentros), com o reajuste da conta de destino
 * (com a DRE calculada com os reajustes) num Ajuste à parte; o que o rateio não leva a nenhuma unidade (Fora da DRE: a chave sem base no
 * mês, a conta sem equivalente no destino); e a depreciação do grupo (a dos investimentos com o Centro de Custo nele e a participação na
 * Depreciação do Patrimônio). Em cada parte, `contaDoGrupo` é a conta de origem (a da aba Centros de Custo) e `conta`, a de destino.
 */
export async function partesDoGrupo(cenarioId: string, g: GrupoDoCenario, db: Tx | ReturnType<typeof getPrismaClient> = getPrismaClient()): Promise<ParteDaDRE[]> {
  const [est, gravados, rateio] = await Promise.all([
    estrutura(),
    db.cenarioCentro.findMany({ where: { cenarioId, grupo: g.grupo, mes: { gte: 1, lte: 12 } }, select: { mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
    rateioEReajusteDoCenario(db as Tx, cenarioId),
  ]);
  const alocacao = rateioDoBalde(g.balde) ?? "DIRETA";
  const r: ParteDaDRE[] = [];
  const porConta = new Map<string, number[]>();
  for (const x of gravados) {
    const lista = porConta.get(x.linhaDRE.codigo) ?? zeros();
    lista[x.mes - 1] += Number(x.valor);
    porConta.set(x.linhaDRE.codigo, lista);
  }
  for (const [contaDoGrupo, meses] of porConta) {
    const valores = meses.flatMap((valor, k) => (valor ? [{ grupo: g.grupo, codigo: contaDoGrupo, mes: k + 1, valor }] : []));
    const alocado = zeros();
    for (const [k, lista] of alocarCentros(est, [g], valores, rateio.percentuais)) {
      const u = Number(k.slice(0, k.indexOf("|")));
      const conta = k.slice(k.indexOf("|") + 1);
      lista.forEach((x, m) => {
        if (!x) return;
        alocado[m] += x;
        const regra = regraDoGrupo(g, u, conta, m, rateio.percentuais);
        r.push({ unidade: u, conta, contaDoGrupo, mes: m, passo: "CENTRO", origem: "Premissas do Centro de Custo", regra, valor: x, alocacao, grupo: g.grupo });
        const f = rateio.reajustado ? rateio.fator(u, conta, m) : 1;
        if (Math.abs(x * (f - 1)) >= 0.0000005)
          r.push({ unidade: u, conta, contaDoGrupo, mes: m, passo: "AJUSTE", origem: "Reajustes da DRE (Aplicar ao Recalcular)", regra: `Índice de Reajuste (× ${fatorEmTexto(f)})`, valor: x * (f - 1), alocacao: "AJUSTE", grupo: g.grupo });
      });
    }
    // O que o rateio não leva a nenhuma unidade (sem base no mês, ou sem a conta equivalente no destino): na conta do grupo, fora da DRE.
    meses.forEach((v, m) => {
      const fora = v - alocado[m];
      if (Math.abs(fora) < 0.005) return;
      const chave = rateioDoBalde(g.balde);
      const semBase = !!chave && ![...(rateio.percentuais[m] ?? new Map<string, number>())].some(([k, p]) => k.startsWith(`${chave}|`) && p > 0);
      r.push({
        unidade: 0,
        conta: contaDoGrupo,
        contaDoGrupo,
        mes: m,
        passo: "FORA",
        origem: "Premissas do Centro de Custo",
        regra: semBase ? `Rateio ${NOME_DA_CHAVE[chave!] ?? chave} sem base no mês` : "Sem conta equivalente no destino",
        valor: fora,
        alocacao,
        grupo: g.grupo,
      });
    });
  }
  // A depreciação do grupo (já com os reajustes, quando a DRE os aplica: depreciacaoDosGrupos acompanha a DRE gravada).
  const depreciacao: ParteDaDepreciacao[] = [];
  await depreciacaoDosGrupos(db as Tx, cenarioId, depreciacao);
  for (const d of depreciacao) {
    if (d.grupo !== g.grupo) continue;
    d.valores.forEach((v, m) => {
      if (Math.abs(v) >= 0.0000005)
        r.push({ unidade: d.unidade, conta: d.conta, contaDoGrupo: d.conta, mes: m, passo: d.investimento ? "INVESTIMENTO" : "DEPRECIACAO", origem: d.origem, regra: null, valor: v, alocacao: "DIRETA", grupo: g.grupo });
    });
  }
  return r;
}
