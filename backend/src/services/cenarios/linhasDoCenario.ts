import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { LINHAS_DE_MONTAGEM } from "../../lib/linhas.js";
import { estrutura } from "../dre/dreService.js";
import { pesosDaBase, type Base, type ItemDaReceita, type Volume } from "../resultadosLinha/basesDasLinhas.js";
import { NATUREZA_DA_RECEITA } from "../resultadosLinha/resultadosLinhaService.js";
import { pesosDaRegra, regraNoMes, type RegraCarregada } from "../rateios/regrasDeRateio.js";
import { percentuaisPelasRegras } from "../volumes/vigenciaDosRateios.js";
import { CHAVES_DE_RATEIO } from "../volumes/rateiosService.js";
import type { CodigoTotais } from "../volumes/totaisOperacao.js";
import { alocarCentros, gruposDoCenario } from "./centrosCenario.js";
import { calcularInvestimentosEExtra, depreciacaoNosMeses } from "./investimentosCenario.js";
import { calcularPremissas, LIQUIDA_DA_BRUTA, linhasDoCadastro, type VolumesDaLinha } from "./premissasCenario.js";
import { basesDosProjetos, ondeEstaoOsProjetos } from "./projetosCenario.js";
import { carregarRegrasDoCenario, regrasDoCenario } from "./regrasDoCenario.js";

type Tx = Prisma.TransactionClient;

/**
 * A aba Linhas dos Resultados dos cenários analíticos (07/12/2026, pedido do Adão: "calculada com os mesmos critérios da aba Linhas dos
 * Resultados Empresariais, mas levando em conta as configurações e premissas do próprio cenário"). A DRE gravada de cada unidade com
 * linhas (Matriz, Filial e Serviços) se divide entre as linhas dela, da receita à Margem de Contribuição:
 *
 * - o que as premissas já dão por linha (os volumes, a receita bruta e a líquida, os custos variáveis, a DVV e as comissões) vai à
 *   própria linha — no realizado, a Receita Prévia e a tarefa das requisições e das notas fiscais;
 * - os grupos de centros de custo (mão de obra, gastos gerais, a parte dos rateios) vão às linhas da unidade pela Regra de Rateio do
 *   grupo no cenário (Configurações / Centros de Custo e Regras de Rateio); sem ela, pela regra da conta (a dos Cadastros Gerais, pela
 *   cópia dela no cenário); sem nenhuma, pelo volume da unidade (o m³ produzido na Matriz e na Filial, os dias de acompanhamento em
 *   Serviços) — a ordem dos Resultados Empresariais, sem a tarefa e sem o Rateio sem Tarefa, que o cenário não tem;
 * - a depreciação dos investimentos com Centro de Custo, pela regra do grupo dele; a dos demais e a depreciação base, pela regra da
 *   conta e pelo volume da unidade.
 *
 * As bases das regras são as das premissas, linha a linha: o volume de cada linha nos destinos do Paramétrico (a produção, as pistas, a
 * expedição, a metalurgia, a armadura, a montagem e os acompanhamentos; a Liberação de Projetos, sem linha no cenário, pela produção), os
 * percentuais por linha do Fixo e a receita de cada linha (Resultados). A soma das linhas de cada unidade é a DRE gravada dela: o que a
 * divisão não explica (os reajustes e o que mudou depois do último Recalcular) segue a divisão de cada conta; o que nenhum passo leva
 * fica Sem Linha, com o aviso.
 */

/** As seções da DRE das linhas: os volumes, as receitas, os custos e as despesas variáveis de venda (como nos Resultados Empresariais). */
const SECOES_DAS_LINHAS = new Set(["P", "S", "ROB", "ROL", "CPP", "CSM", "CSC", "DVV"]);
const RECEITAS = new Set(["ROB", "ROL"]);
export const SEM_LINHA = "SEM_LINHA";
const prefixo = (codigo: string) => codigo.split(".")[0];

/**
 * Uma parte de valor a dividir entre as linhas de uma unidade, com a regra que vale para ela (a do grupo ou a do investimento) e a origem
 * (o texto da composição: o grupo de centros, o investimento ou as premissas da depreciação base e do extra-operacional).
 */
export type ParteDaUnidade = {
  unidade: number;
  conta: string;
  valores: number[];
  regra: string | null;
  origem: string;
  /**
   * A chave de rateio pela qual a parte chegou à unidade (13/12/2026, pedido do Adão: as Alocações Indiretas da composição, uma por
   * rateio): o balde do grupo de centros quando é uma chave (Produção, Projeto, Metalurgia, Armadura, Acompanhamento); sem ela, direta.
   */
  rateio?: string | null;
  /** O grupo de centros da parte (13/12/2026: a composição mostra só os do recorte do perfil; os demais, somados). */
  grupo?: string | null;
};
export type EntradaDasLinhas = {
  ano: number;
  /** As linhas do cadastro de cada unidade com linhas (o id do cadastro e a unidade). */
  linhas: Array<{ id: string; unidade: number }>;
  /** Os itens da DRE que entram (o código e as unidades de cada um). */
  itens: Array<{ codigo: string; unidades: number[] }>;
  /** O que as premissas dão a cada linha: linhaId → conta → doze meses. */
  diretos: Map<string, Map<string, number[]>>;
  /** As bases de cada mês (os volumes e a receita das linhas), para as regras e o volume da unidade. */
  dados: Array<{ volumes: Volume[]; receita: ItemDaReceita[] }>;
  /** As partes dos grupos de centros e dos investimentos (com a regra deles) e as demais (sem regra). */
  partes: ParteDaUnidade[];
  regras: RegraCarregada[];
  /** A regra de cada conta da DRE (a cópia no cenário da regra das contas contábeis dela), pelo id. */
  regraDaConta: Map<string, string>;
  /** A DRE gravada de cada unidade: unidade → conta → doze meses. */
  dre: Map<number, Map<string, number[]>>;
};

/** O passo que levou cada parte à linha (a composição dos valores). */
export type PassoDaLinha = "PREMISSA" | "REGRA" | "REGRA_CONTA" | "RECEITA" | "UNIDADE" | "SEM_LINHA" | "AJUSTE";
export const ROTULO_DO_PASSO: Record<PassoDaLinha, string> = {
  PREMISSA: "Premissa da Linha",
  REGRA: "Regra do Centro de Custo",
  REGRA_CONTA: "Regra da Conta",
  RECEITA: "Receita das Linhas",
  UNIDADE: "Volume da Unidade",
  SEM_LINHA: "Sem Linha",
  AJUSTE: "Ajuste à DRE Gravada",
};
/**
 * Uma parte de um valor de uma linha (mes de 0 a 11): o passo, a origem, a regra ou a base que dividiu, o valor e a alocação (13/12/2026):
 * "DIRETA" (as premissas da linha e as partes que chegam direto à unidade), a chave do rateio pelo qual a parte chegou à unidade
 * (PRODUCAO, PROJETO, METALURGIA, ARMADURA, ACOMPANHAMENTO) ou "AJUSTE" (o acerto com a DRE gravada).
 */
export type ParteDaComposicao = { linhaId: string; conta: string; mes: number; passo: PassoDaLinha; origem: string; regra: string | null; valor: number; alocacao: string; grupo?: string | null };

/** A chave de rateio de um balde de grupo de centros; nula nos baldes diretos (Matriz, Filial, Unidade, Obras, Complementar…). */
export const rateioDoBalde = (balde: string | null | undefined) => (balde && (CHAVES_DE_RATEIO as readonly string[]).includes(balde) ? balde : null);
export type DivisaoNasLinhas = {
  /** linhaId (ou "SEM_LINHA|u") → conta → doze meses. */
  valores: Map<string, Map<string, number[]>>;
  /** O que ficou Sem Linha em cada unidade (nenhum passo levou às linhas: sem regra, sem volume e sem receita no mês). */
  semLinha: Array<{ unidade: number; valor: number }>;
  /** A composição de cada valor, com `comComposicao`. */
  composicao: ParteDaComposicao[];
};

const baseDaUnidade = (u: number): Base => (u === 3 ? "DIAS_ACOMPANHAMENTO" : "M3_PRODUZIDO");
const NOME_DA_BASE: Record<string, string> = { DIAS_ACOMPANHAMENTO: "Dias de Acompanhamento", M3_PRODUZIDO: "m³ Produzido" };
/** O destino de uma conta numa unidade, para as partes de rateio das chaves (Montagem e Complementar, em Serviços). */
const destinoDaConta = (u: number, conta: string) => (u === 1 ? "MATRIZ" : u === 2 ? "FILIAL" : prefixo(conta) === "CSM" ? "MONTAGEM" : prefixo(conta) === "CSC" ? "COMPLEMENTAR" : undefined);
export const semLinha = (u: number) => `${SEM_LINHA}|${u}`;

type Pesos = { pesos: Map<string, number> | null; passo: PassoDaLinha; regra: string | null };

/**
 * A divisão (a parte pura, testada à parte): para cada unidade, conta e mês, as partes de cada linha antes dos reajustes e, por fim, o
 * acerto com a DRE gravada (a escala das partes quando a diferença é só a proporção — os reajustes —, ou a diferença pelos passos da conta).
 * Com `comComposicao`, também de onde veio cada parte (a composição dos valores da aba).
 */
export function dividirNasLinhas(e: EntradaDasLinhas, comComposicao = false): DivisaoNasLinhas {
  const unidadeDaLinha = new Map(e.linhas.map((l) => [l.id, l.unidade]));
  const daUnidade = new Map<number, Set<string>>();
  for (const l of e.linhas) daUnidade.set(l.unidade, (daUnidade.get(l.unidade) ?? new Set()).add(l.id));
  const regraPeloNome = new Map(e.regras.map((r) => [r.nome, r.id]));
  const valores = new Map<string, Map<string, number[]>>();
  const semLinhaDasUnidades: Array<{ unidade: number; valor: number }> = [];
  const composicao: ParteDaComposicao[] = [];
  const somar = (linha: string, conta: string, mes: number, v: number) => {
    if (!v) return;
    const contas = valores.get(linha) ?? new Map<string, number[]>();
    const lista = contas.get(conta) ?? Array<number>(12).fill(0);
    lista[mes] += v;
    contas.set(conta, lista);
    valores.set(linha, contas);
  };
  /** Os pesos de um passo só nas linhas da unidade (vazio: o passo não leva nada e vale o próximo). */
  const soAs = (u: number, pesos: Map<string, number> | null) => {
    if (!pesos) return null;
    const pode = daUnidade.get(u) ?? new Set<string>();
    const r = new Map([...pesos].filter(([l, v]) => pode.has(l) && v > 0));
    return r.size ? r : null;
  };
  const pelaRegra = (id: string | null | undefined, u: number, conta: string, mes: number, passo: PassoDaLinha): Pesos | null => {
    const r = regraNoMes(e.regras, id, e.ano, mes + 1);
    const pesos = r ? soAs(u, pesosDaRegra(r, u, destinoDaConta(u, conta), e.dados[mes], unidadeDaLinha)) : null;
    return pesos ? { pesos, passo, regra: r!.nome } : null;
  };
  /** Os passos depois do que vai direto: a regra (a do grupo ou a do investimento), a regra da conta, a receita (nas receitas) e o volume. */
  const pesosDosPassos = (regra: string | null, u: number, conta: string, mes: number): Pesos => {
    const receita = RECEITAS.has(prefixo(conta)) ? soAs(u, pesosDaBase("RECEITA", u, e.dados[mes])) : null;
    const volume = soAs(u, pesosDaBase(baseDaUnidade(u), u, e.dados[mes]));
    return (
      (regra ? pelaRegra(regraPeloNome.get(regra) ?? regra, u, conta, mes, "REGRA") : null) ??
      pelaRegra(e.regraDaConta.get(conta), u, conta, mes, "REGRA_CONTA") ??
      (receita ? { pesos: receita, passo: "RECEITA" as const, regra: "Receita Bruta das Linhas" } : null) ??
      (volume ? { pesos: volume, passo: "UNIDADE" as const, regra: NOME_DA_BASE[baseDaUnidade(u)] } : null) ?? { pesos: null, passo: "SEM_LINHA", regra: null }
    );
  };

  const partesPorChave = new Map<string, ParteDaUnidade[]>();
  for (const p of e.partes) partesPorChave.set(`${p.unidade}|${p.conta}`, [...(partesPorChave.get(`${p.unidade}|${p.conta}`) ?? []), p]);
  for (const [u, linhasDaUnidade] of daUnidade) {
    const contas = new Set<string>();
    for (const i of e.itens) if (i.unidades.includes(u) && SECOES_DAS_LINHAS.has(prefixo(i.codigo))) contas.add(i.codigo);
    const doDRE = e.dre.get(u) ?? new Map<string, number[]>();
    for (const conta of contas) {
      const partes = partesPorChave.get(`${u}|${conta}`) ?? [];
      const gravado = doDRE.get(conta) ?? Array<number>(12).fill(0);
      for (let m = 0; m < 12; m++) {
        const naLinha = new Map<string, number>();
        const doMes: ParteDaComposicao[] = [];
        const registrar = (linhaId: string, valor: number, passo: PassoDaLinha, origem: string, regra: string | null, alocacao: string, grupo: string | null = null) => {
          naLinha.set(linhaId, (naLinha.get(linhaId) ?? 0) + valor);
          if (comComposicao) doMes.push({ linhaId, conta, mes: m, passo, origem, regra, valor, alocacao, grupo });
        };
        const espalhar = (r: Pesos, valor: number, origem: string, alocacao: string, grupo: string | null = null) => {
          const soma = r.pesos ? [...r.pesos.values()].reduce((s, v) => s + v, 0) : 0;
          if (!r.pesos || !(soma > 0)) return registrar(semLinha(u), valor, "SEM_LINHA", origem, null, alocacao, grupo);
          for (const [l, p] of r.pesos) registrar(l, (valor * p) / soma, r.passo, origem, r.regra, alocacao, grupo);
        };
        for (const l of linhasDaUnidade) {
          const v = e.diretos.get(l)?.get(conta)?.[m] ?? 0;
          if (v) registrar(l, v, "PREMISSA", "Premissas da Linha", null, "DIRETA");
        }
        for (const p of partes) if (p.valores[m]) espalhar(pesosDosPassos(p.regra, u, conta, m), p.valores[m], p.origem, p.rateio ?? "DIRETA", p.grupo ?? null);
        const calculado = [...naLinha.values()].reduce((s, v) => s + v, 0);
        const V = gravado[m] ?? 0;
        const diferenca = V - calculado;
        // O acerto com a DRE gravada: sem diferença, como está; a diferença só de proporção (os reajustes, sobre o mesmo sinal), pela
        // escala de cada parte; a demais (o que mudou depois do último Recalcular), pelos passos da conta.
        if (Math.abs(diferenca) >= 0.005) {
          const razao = Math.abs(calculado) >= 1 ? V / calculado : NaN;
          if (razao > 0.5 && razao < 2) {
            for (const [l, v] of [...naLinha]) registrar(l, v * (razao - 1), "AJUSTE", "Reajustes e alterações ainda sem Recalcular", `Proporcional (× ${razao.toFixed(4).replace(".", ",")})`, "AJUSTE");
          } else espalhar(pesosDosPassos(null, u, conta, m), diferenca, "Diferença para a DRE gravada (alterações ainda sem Recalcular)", "AJUSTE");
        }
        for (const [l, v] of naLinha) somar(l, conta, m, v);
        composicao.push(...doMes);
      }
    }
    const sem = valores.get(semLinha(u));
    if (sem) {
      const total = [...sem.values()].flat().reduce((s, v) => s + v, 0);
      if (Math.abs(total) >= 1) semLinhaDasUnidades.push({ unidade: u, valor: total });
    }
  }
  return { valores, semLinha: semLinhaDasUnidades, composicao };
}

/** Os volumes de uma linha das premissas nas linhas dos Totais (as bases do Paramétrico), num mês. */
function volumesDaLinhaNoMes(linhaId: string, unidade: number, codigo: string, v: VolumesDaLinha, mes: number): Volume[] {
  const r: Volume[] = [];
  const incluir = (total: string, quantidade: number | undefined) => {
    if (quantidade && quantidade > 0) r.push({ total: total as CodigoTotais, linhaId, obraId: null, quantidade });
  };
  const lado = unidade === 1 ? "MATRIZ" : "FILIAL";
  if (unidade !== 3 && (v.medida === "m³" || v.pistas)) {
    incluir(`PREFABRICADO_${lado}`, v.volume[mes]);
    // A Liberação de Projetos não tem linha no cenário (os Indicadores Manuais são por unidade): entre as linhas, a produção.
    incluir(`PROJETOS_${lado}`, v.volume[mes]);
    incluir(`EXPEDICAO_${lado}`, v.expedicao[mes]);
    if (v.pistas) incluir("PREFABRICADO_PISTAS", v.pistas[mes]);
  }
  if (unidade === 3 && LINHAS_DE_MONTAGEM.has(codigo) && v.medida === "m³") incluir("MONTAGEM", v.volume[mes]);
  incluir(`METALURGIA_${v.destino}`, v.metalurgia[mes]);
  incluir(`ARMADURA_${v.destino}`, v.armadura[mes]);
  if (v.acompanhamentos) incluir(`ACOMPANHAMENTO_${v.destino}`, v.acompanhamentos[mes]);
  return r;
}

/**
 * A divisão de um cenário analítico nas linhas, com os dados gravados dele: as premissas, os centros (com o Quadro de Lotação e os
 * encargos do último cálculo), os investimentos, as regras da cópia do cenário e a DRE gravada das unidades.
 */
export async function linhasDoCenario(cenarioId: string, db: Tx | ReturnType<typeof getPrismaClient> = getPrismaClient(), comComposicao = false) {
  const cenario = await db.cenario.findUniqueOrThrow({ where: { id: cenarioId }, select: { ano: true } });
  const [est, cadastro, gravadas, grupos, centros, investimentos, regrasDoCalculo, regras, projetos, contas, dre, negocio] = await Promise.all([
    estrutura(),
    linhasDoCadastro(),
    db.cenarioPremissa.findMany({ where: { cenarioId } }),
    gruposDoCenario(cenarioId, db),
    db.cenarioCentro.findMany({ where: { cenarioId, mes: { gte: 1, lte: 12 } }, select: { grupo: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
    db.cenarioInvestimento.findMany({ where: { cenarioId } }),
    regrasDoCenario(db, cenarioId),
    carregarRegrasDoCenario(db, cenarioId),
    db.cenarioIndicador.findMany({ where: ondeEstaoOsProjetos(cenarioId), select: { indicador: true, mes: true, valor: true } }),
    db.contaResultado.findMany({ where: { linhaDREId: { not: null }, rateioId: { not: null } }, select: { rateioId: true, linhaDRE: { select: { codigo: true } } } }),
    db.cenarioResultado.findMany({ where: { cenarioId, visao: { in: [1, 2, 3] } }, select: { visao: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
    db.linha.findMany({ where: { tipo: { in: ["PRODUTO", "OBRA"] } }, select: { id: true, codigo: true, unidadeNegocio: { select: { codigo: true } } } }),
  ]);
  const idDaLinha = new Map(negocio.filter((l) => l.unidadeNegocio).map((l) => [`${l.unidadeNegocio!.codigo}|${l.codigo}`, l.id]));
  const p = calcularPremissas(est, cadastro, cenario.ano, gravadas);
  for (const [chave, lista] of basesDosProjetos(projetos)) p.bases.set(chave, lista);

  // As linhas das premissas (as ativas do cadastro nas unidades com linhas), o que elas dão e as bases de cada mês.
  const linhas: Array<{ id: string; unidade: number; codigo: string }> = [];
  const diretos = new Map<string, Map<string, number[]>>();
  const dados = Array.from({ length: 12 }, () => ({ volumes: [] as Volume[], receita: [] as ItemDaReceita[] }));
  for (const l of cadastro) {
    const id = idDaLinha.get(`${l.unidade}|${l.codigo}`);
    if (!id) continue;
    linhas.push({ id, unidade: l.unidade, codigo: l.codigo });
    const contasDaLinha = p.contasDasLinhas.get(`${l.unidade}|${l.codigo}`) ?? new Map<string, number[]>();
    diretos.set(id, contasDaLinha);
    const vl = p.volumesDasLinhas.get(`${l.unidade}|${l.codigo}`);
    for (let m = 0; m < 12; m++) {
      if (vl) dados[m].volumes.push(...volumesDaLinhaNoMes(id, l.unidade, l.codigo, vl, m));
      for (const [conta, lista] of contasDaLinha) {
        if (prefixo(conta) !== "ROB" || !lista[m]) continue;
        const natureza = NATUREZA_DA_RECEITA[conta.split(".")[1]];
        const liquida = contasDaLinha.get(LIQUIDA_DA_BRUTA[conta])?.[m] ?? 0;
        if (natureza) dados[m].receita.push({ natureza, unidade: l.unidade, linhaId: id, obraCodigo: null, bruta: lista[m], liquida });
      }
    }
  }

  // Os grupos de centros nas unidades (como no cálculo: alocarCentros, pelos percentuais das regras do mês), cada um com a regra dele.
  const percentuais = percentuaisPelasRegras(regrasDoCalculo, cenario.ano, p.bases);
  const partes: ParteDaUnidade[] = [];
  const porGrupo = new Map<string, Array<{ grupo: string; codigo: string; mes: number; valor: number }>>();
  for (const x of centros) {
    const valor = Number(x.valor);
    if (valor) porGrupo.set(x.grupo, [...(porGrupo.get(x.grupo) ?? []), { grupo: x.grupo, codigo: x.linhaDRE.codigo, mes: x.mes, valor }]);
  }
  for (const g of grupos) {
    const valores = porGrupo.get(g.grupo);
    if (!valores) continue;
    for (const [k, lista] of alocarCentros(est, [g], valores, percentuais)) {
      const u = Number(k.slice(0, k.indexOf("|")));
      if (u >= 1 && u <= 3)
        partes.push({ unidade: u, conta: k.slice(k.indexOf("|") + 1), valores: lista, regra: g.regra, origem: `Centro de Custo: ${g.grupo}`, rateio: rateioDoBalde(g.balde), grupo: g.grupo });
    }
  }
  // A depreciação dos investimentos (com o Centro de Custo, pela regra do grupo dele) e a depreciação base e o extra-operacional. A
  // depreciação de um investimento vai inteira à unidade dele (a do investimento, nas Premissas): uma alocação direta, qualquer que seja o
  // rateio do grupo do Centro de Custo (13/12/2026).
  const regraDoGrupo = new Map(grupos.map((g) => [g.grupo.toUpperCase(), g.regra]));
  const comNumeros = investimentos.map((i) => ({ ...i, valorTotal: Number(i.valorTotal), valorPosUso: Number(i.valorPosUso) }));
  const outros = calcularInvestimentosEExtra(gravadas, comNumeros);
  for (const i of comNumeros) {
    if (i.unidade < 1 || i.unidade > 3) continue;
    const lista = depreciacaoNosMeses(i);
    const k = `${i.unidade}|${i.conta}`;
    const resto = outros.get(k);
    if (resto) outros.set(k, resto.map((v, m) => v - lista[m]));
    partes.push({
      unidade: i.unidade,
      conta: i.conta,
      valores: lista,
      regra: i.centroCusto ? (regraDoGrupo.get(i.centroCusto.toUpperCase()) ?? null) : null,
      origem: `Investimento: ${i.nomeReferencia}${i.centroCusto ? ` (${i.centroCusto})` : ""}`,
      rateio: null,
    });
  }
  for (const [k, lista] of outros) {
    const u = Number(k.slice(0, k.indexOf("|")));
    if (u >= 1 && u <= 3 && lista.some((v) => Math.abs(v) >= 0.005)) partes.push({ unidade: u, conta: k.slice(k.indexOf("|") + 1), valores: lista, regra: null, origem: "Depreciação Base e Extra-Operacional (Premissas)" });
  }

  // A regra de cada conta da DRE: a das contas contábeis dela (a mais comum), pela cópia no cenário.
  const copiaDaGeral = new Map(regras.filter((r) => r.origemId).map((r) => [r.origemId!, r.id]));
  const porConta = new Map<string, Map<string, number>>();
  for (const c of contas) {
    if (!c.linhaDRE || !c.rateioId) continue;
    const m = porConta.get(c.linhaDRE.codigo) ?? new Map<string, number>();
    m.set(c.rateioId, (m.get(c.rateioId) ?? 0) + 1);
    porConta.set(c.linhaDRE.codigo, m);
  }
  const regraDaConta = new Map<string, string>();
  for (const [conta, m] of porConta) {
    const geral = [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
    const copia = geral ? copiaDaGeral.get(geral) : undefined;
    if (copia) regraDaConta.set(conta, copia);
  }

  const doDRE = new Map<number, Map<string, number[]>>();
  for (const r of dre) {
    const contasDaUnidade = doDRE.get(r.visao) ?? new Map<string, number[]>();
    const lista = contasDaUnidade.get(r.linhaDRE.codigo) ?? Array<number>(12).fill(0);
    lista[r.mes - 1] += Number(r.valor);
    contasDaUnidade.set(r.linhaDRE.codigo, lista);
    doDRE.set(r.visao, contasDaUnidade);
  }
  const divisao = dividirNasLinhas({
    ano: cenario.ano,
    linhas,
    itens: est.filter((l) => l.tipo === "ITEM").map((l) => ({ codigo: l.codigo, unidades: l.unidades })),
    diretos,
    dados,
    partes,
    regras,
    regraDaConta,
    dre: doDRE,
  }, comComposicao);
  return { ano: cenario.ano, linhas, ...divisao, temDRE: dre.length > 0 };
}
