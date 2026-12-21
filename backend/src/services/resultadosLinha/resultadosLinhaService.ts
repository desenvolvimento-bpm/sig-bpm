import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { ACESSO_TOTAL, type Acesso } from "../acesso/acesso.js";
import { SEM_PARTES } from "../classificacao/partesDoMovimento.js";
import { podeVerLinhaNoCentro, podeVerMovimentos, podeVerSensiveis } from "../acesso/recorteDepartamento.js";
import { auditar } from "../auditoriaService.js";
import { codigoQueVale, ehCentroDeObra } from "../classificacao/centrosObra.js";
import { manualNoSinalDoBalancete, VOLUMES_DA_DRE } from "../dre/apuracaoUnidades.js";
import { avaliarExpressao, codigosDaExpressao } from "../dre/expressao.js";
import { mesesDoExercicio, montar, type LinhaEstrutura } from "../relatorios/resultadosService.js";
import { codigosDeOrigem } from "../relatorios/custosDeServicosAgrupados.js";
import {
  alocar,
  chaveDoGravado,
  colunaDoCusto,
  comOResto,
  fracoesDosDocumentos,
  ligacoesDasTarefas,
  numeroDaObra,
  passoDoResto,
  ROTULO_DO_NIVEL,
  semLinha,
  tarefaNormalizada,
  unidadeDaSemLinha,
  type Nivel,
  type Passo,
} from "./alocacaoNasLinhas.js";
import { linhasDoNegocio, pesosDaBase, receitaDoMes, volumeDaLinhaDRE, volumesDoMes, type Base, type ItemDaReceita, type LinhaDoNegocio, type Volume } from "./basesDasLinhas.js";
import { basesDoRateio, dividirPelasObras, pesosDasObras, ratearEntreObras, SEM_OBRA, somarNaObra, type BaseDaObra, type ValoresDasObras } from "./divisaoEntreObras.js";
import { carregarRegras, pesosDaRegra, regraDoBaldeNoMes, regraNoMes, semTarefaNoMes, type RegraCarregada } from "../rateios/regrasDeRateio.js";
import { nomeDaUnidade } from "../cadastros/nomesDasUnidades.js";
import { descricaoDeOrigem } from "../dre/descricaoDeOrigem.js";
import { LINHA_COM_O_RESTO_DA_MONTAGEM, LINHAS_DE_MONTAGEM } from "../../lib/linhas.js";
import { detalhamentoService } from "../dre/detalhamentoService.js";
import { RegraDREError } from "../dre/dreService.js";
import { sincronizarDivergenciasDasTarefas } from "./divergenciasDasTarefas.js";

/**
 * Os Resultados por Linha (26/10/2026, pedido do Adão): a DRE de cada linha de produto e de obra, da receita à Margem de
 * Contribuição. A etapa Linhas da apuração da competência, depois da DRE, parte da DRE apurada de cada unidade (Matriz,
 * Filial e Serviços), a divide entre as linhas dela e grava o resultado (ResultadoLinha), que fica congelado com o
 * fechamento. Resultados Empresariais (a aba Linhas), o Realizado por Obra (a aba Rateios por Linha das Premissas) e a etapa Linhas do mês leem o gravado. A
 * divisão:
 *
 * - a receita (bruta e líquida, por natureza), pela Receita Prévia das linhas; na de montagem de Serviços (30/11/2026), a
 *   Vedação com as medições dela e a Montagem com o resto (`LINHA_COM_O_RESTO_DA_MONTAGEM`);
 * - os custos e as despesas variáveis de venda, lançamento a lançamento: a composição gravada de cada valor (os pares
 *   diretos de balde e filial e os rateios com o percentual da unidade) diz quais lançamentos o formaram, e cada parte vai
 *   às linhas (02/12/2026, pedido do Adão: as Regras de Rateio unificadas, a ordem B) pela tarefa das requisições e das notas
 *   fiscais e, no resto, pela regra do centro de custo, pelo Rateio sem Tarefa da Origem (nos centros de obra), pela regra da
 *   conta e pelo volume da unidade, nesta ordem (regrasDeRateio.ts); o que nenhum passo leva fica Sem Linha. O que foi pelo
 *   Rateio sem Tarefa vai também para as Divergências, como Sem Tarefa (`CustoSemTarefa`, uma por unidade e conta);
 * - os volumes (as linhas P e S), pelas listas, na regra da aba Totais.
 *
 * A soma das linhas de cada unidade é a DRE da unidade (a Conferência). A parte da tarefa dos custos dos centros de obra é
 * direta nas obras; o resto é o rateio da linha, que a etapa também divide entre as obras dela pelos volumes delas na linha
 * (03/11/2026, o Realizado por Obra: `divisaoEntreObras.ts`; desde 02/12/2026, também o custo da obra sem tarefa: a obra sem
 * movimento na linha não recebe), e as obras de cada linha somam a linha.
 */

const Decimal = Prisma.Decimal;
const n = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();
const prefixo = (codigo: string) => codigo.split(".")[0];
/** As chaves de rateio (os lançamentos manuais delas entram como rateio, como na apuração). */
const CHAVES_DE_RATEIO = new Set(["PROJETO", "PRODUCAO", "METALURGIA", "ARMADURA", "ACOMPANHAMENTO", "LOGISTICA"]);
/** Os itens da DRE dos Resultados por Linha: os volumes, as receitas, os custos e as despesas variáveis de venda. */
const ITENS = new Set(["P", "S", "ROB", "ROL", "CPP", "CSM", "CSC", "DVV"]);
const SECOES = new Set(["PS", "P", "S"]);
const CUSTOS = new Set(["CPP", "CSM", "CSC", "DVV"]);
/** A aba Rateios das Linhas: só os custos (e os volumes, a base). */
const DOS_RATEIOS = new Set(["PS", "P", "S", "CPP", "CSM", "CSC", "CPV", "DVV"]);
/** A natureza da Receita Prévia de cada item da receita (pela sigla: RBPF, RLPF…). */
export const NATUREZA_DA_RECEITA: Record<string, string> = {
  RBPF: "PRE_FABRICADO", RLPF: "PRE_FABRICADO", RBF: "FRETE", RLF: "FRETE", RBM: "MONTAGEM", RLM: "MONTAGEM",
  RBC: "COMPLEMENTAR", RLC: "COMPLEMENTAR", RBDI: "DEVOLUCOES_INVENTARIOS", RLDI: "DEVOLUCOES_INVENTARIOS",
};
const MC = "MC.MARGEM_DE_CONTRIBUICAO_MC";

export type LinhaDRE = LinhaEstrutura & { expressao: string | null; unidades: number[] };
type Par = { balde: string; filial?: number };
type OrigemContabil = { linhaId: string; pares?: Par[]; baldes?: string[]; fator?: string };
type Composicao = { origem?: { contabil?: OrigemContabil; contabilPar?: OrigemContabil }; rateios?: Array<{ chave: string; destino?: string; percentual: string; linhaId?: string; competenciaId?: string }> };
/**
 * Um grupo de lançamentos (os contábeis e os manuais) com o mesmo contexto: a linha da DRE, o balde, a filial, o centro e a
 * conta — e, nos manuais de rateio com os percentuais de outra competência (30/10/2026), ela.
 */
/**
 * `codigoCentro`: o centro do balancete (o RM), que acha as tarefas das requisições e das notas fiscais; `codigoDaObra`: o
 * centro que vale (13/11/2026: o corrigido pela contestação, pela reclassificação por fornecedor ou o destino da
 * redistribuição), que diz se o custo é direto de uma obra.
 */
type Fonte = { linhaDREId: string; balde: string; filial: number; rateio: boolean; rateioDe: string | null; centroCustoId: string | null; codigoCentro: string | null; codigoDaObra: string | null; reduzido: string | null; valor: number };
type DadosDoMes = { volumes: Volume[]; receita: ItemDaReceita[] };

export async function estruturaDaDRE(): Promise<LinhaDRE[]> {
  const ls = await getPrismaClient().linhaDRE.findMany({
    where: { ativo: true },
    orderBy: { ordem: "asc" },
    select: { id: true, codigo: true, tipo: true, grupo: true, grupoSigla: true, atribuicaoSigla: true, descricao: true, expressao: true, unidades: { select: { unidadeNegocio: { select: { codigo: true } } } } },
  });
  return ls.map(({ unidades, ...l }) => ({ ...l, unidades: unidades.map((u) => u.unidadeNegocio.codigo) }));
}

/**
 * As linhas que o CPV e o DVV somam, até as contas, em qualquer grupo (21/12/2026, base teste 3600: as do CF, arrastadas de outro
 * grupo na Estrutura da DRE, como as da Logística, que ficam com o código DL…). Guardadas por estrutura.
 */
const regioes = new WeakMap<LinhaDRE[], Set<string>>();
function regiaoDosCustos(est: LinhaDRE[]) {
  const ja = regioes.get(est);
  if (ja) return ja;
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));
  const r = new Set<string>();
  const fila = est.filter((l) => l.tipo !== "ITEM" && (l.grupoSigla === "CPV" || l.grupoSigla === "DVV") && l.codigo.split(".").length === 2).map((l) => l.codigo);
  while (fila.length) {
    const l = porCodigo.get(fila.shift()!);
    if (!l?.expressao) continue;
    for (const c of codigosDaExpressao(l.expressao)) {
      if (r.has(c)) continue;
      r.add(c);
      fila.push(c);
    }
  }
  regioes.set(est, r);
  return r;
}
/** A conta é de custo: dos grupos de custo (CP, CSM, CSC e DVV, pela sigla do código) ou somada pelo CPV ou pelo DVV (regiaoDosCustos). */
const ehCusto = (codigo: string, est: LinhaDRE[]) => CUSTOS.has(prefixo(codigo)) || regiaoDosCustos(est).has(codigo);

/**
 * As linhas da DRE da tabela: os itens do escopo, as seções dos volumes e os totais feitos só deles (até a MC). Com o CPV ou o DVV no
 * escopo, também as contas e os subtotais que eles somam, em qualquer grupo (o CF).
 */
export function escopo(est: LinhaDRE[], prefixos: Set<string>) {
  const daRegiao = prefixos.has("CPV") || prefixos.has("DVV") ? regiaoDosCustos(est) : new Set<string>();
  const s = new Set(
    est
      .filter(
        (l) =>
          (l.tipo === "ITEM" && prefixos.has(prefixo(l.codigo)) && ITENS.has(prefixo(l.codigo))) ||
          (l.tipo === "ITEM" && daRegiao.has(l.codigo)) ||
          (l.tipo === "SECAO" && SECOES.has(prefixo(l.codigo)) && prefixos.has(prefixo(l.codigo))),
      )
      .map((l) => l.codigo),
  );
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (const l of est) {
      if (s.has(l.codigo) || l.tipo === "ITEM" || l.tipo === "SECAO" || !l.expressao || (!prefixos.has(prefixo(l.codigo)) && !daRegiao.has(l.codigo))) continue;
      if (codigosDaExpressao(l.expressao).every((c) => s.has(c))) {
        s.add(l.codigo);
        mudou = true;
      }
    }
  }
  return s;
}

/** Os lançamentos do mês, contábeis e manuais (fora dos baldes RN e LEBEN), agrupados pelo contexto, no sinal do balancete. */
async function fontesDoMes(competenciaId: string): Promise<Fonte[]> {
  const prisma = getPrismaClient();
  const [diretos, partes, manuais] = await Promise.all([
    prisma.lancamentoContabil.findMany({
      where: { competenciaId, ...SEM_PARTES, linhaDREId: { not: null } },
      select: { linhaDREId: true, balde: true, filial: true, alocacao: true, valorMovimento: true, centroCustoId: true, codigoCentroCusto: true, centroCusto: { select: { codigoRM: true } }, contaResultado: { select: { reduzido: true } } },
    }),
    // Os redistribuídos (13/11/2026) pelas partes: o centro (e o código dele) de cada destino; os reclassificados por item (12/12/2026),
    // pelas partes na conta de destino e na dele, no centro do movimento (o de obra, sem centro no cadastro, pelo código dele).
    prisma.lancamentoRedistribuido.findMany({
      where: { competenciaId },
      select: { linhaDREId: true, balde: true, filial: true, alocacao: true, valorMovimento: true, centroCustoId: true, centroCusto: { select: { codigoRM: true } }, lancamentoContabil: { select: { codigoCentroCusto: true, centroCustoId: true, centroCusto: { select: { codigoRM: true } }, contaResultado: { select: { reduzido: true } } } } },
    }),
    prisma.lancamentoManual.findMany({
      where: { competenciaId, linhaDREId: { not: null } },
      select: {
        linhaDREId: true,
        balde: true,
        filial: true,
        valor: true,
        competenciaMovimentoId: true,
        centroCustoId: true,
        centroCusto: { select: { codigoRM: true } },
        contaResultado: { select: { reduzido: true } },
        linhaDRE: { select: { grupoSigla: true } },
      },
    }),
  ]);
  const grupos = new Map<string, Fonte>();
  const somar = (f: Omit<Fonte, "valor">, v: number) => {
    const k = [f.linhaDREId, f.balde, f.filial, f.rateio ? 1 : 0, f.rateioDe ?? "", f.centroCustoId ?? "", f.codigoCentro ?? "", f.codigoDaObra ?? "", f.reduzido ?? ""].join("|");
    const g = grupos.get(k);
    if (g) g.valor += v;
    else grupos.set(k, { ...f, valor: v });
  };
  const contabeis = [
    ...diretos.map(({ centroCusto, ...l }) => ({ ...l, codigoDaObra: codigoQueVale({ ...l, centroCusto }) })),
    ...partes.map(({ centroCusto, lancamentoContabil, ...p }) => ({
      ...p,
      codigoCentroCusto: lancamentoContabil.codigoCentroCusto,
      codigoDaObra: centroCusto ? centroCusto.codigoRM : codigoQueVale(lancamentoContabil),
      contaResultado: lancamentoContabil.contaResultado,
    })),
  ];
  for (const l of contabeis) {
    somar(
      { linhaDREId: l.linhaDREId!, balde: l.balde ?? "", filial: l.filial, rateio: l.alocacao === "RATEIO", rateioDe: null, centroCustoId: l.centroCustoId, codigoCentro: l.codigoCentroCusto, codigoDaObra: l.codigoDaObra, reduzido: l.contaResultado.reduzido },
      Number(l.valorMovimento),
    );
  }
  for (const m of manuais) {
    if (n(m.balde) === "RN" || n(m.balde) === "LEBEN") continue;
    const rateio = CHAVES_DE_RATEIO.has(m.balde ?? "");
    somar(
      {
        linhaDREId: m.linhaDREId!,
        balde: m.balde ?? "",
        filial: m.filial,
        rateio,
        rateioDe: rateio && m.competenciaMovimentoId !== competenciaId ? m.competenciaMovimentoId : null,
        centroCustoId: m.centroCustoId,
        codigoCentro: m.centroCusto?.codigoRM ?? null,
        codigoDaObra: m.centroCusto?.codigoRM ?? null,
        reduzido: m.contaResultado?.reduzido ?? null,
      },
      Number(manualNoSinalDoBalancete(m.linhaDRE!.grupoSigla, m.valor)),
    );
  }
  return [...grupos.values()];
}

const chaveDoDocumento = (reduzido: string | null, centro: string | null, filial: number | null) => `${reduzido ?? ""}|${centro ?? ""}|${filial ?? ""}`;

/** Uma tarefa preenchida num grupo de documentos (01/12/2026): o nome, o valor e uma importação (a das divergências). */
export type TarefaDoGrupo = { tarefa: string; valor: number; importacaoId: string };

/**
 * As requisições e as notas fiscais do mês, por conta, centro e filial: o valor de cada tarefa preenchida e o da tarefa vazia, e as
 * linhas das tarefas por unidade (01/12/2026: uma linha por unidade; a linha de cada tarefa depende da unidade do custo).
 */
async function documentosDoMes(competenciaId: string, linhas: LinhaDoNegocio[]) {
  const prisma = getPrismaClient();
  const sel = { filial: true, codigoCentroCusto: true, nomeCentroCusto: true, contaContabil: true, nomeTarefa: true, valorTotal: true, importacaoId: true } as const;
  const [requisicoes, notas, correspondencias] = await Promise.all([
    prisma.requisicaoItem.findMany({ where: { competenciaId }, select: sel }),
    prisma.notaFiscalItem.findMany({ where: { competenciaId }, select: sel }),
    prisma.correspondenciaTarefa.findMany({ select: { coluna: true, tarefa: true, linhaId: true } }),
  ]);
  const ligacoes = ligacoesDasTarefas(correspondencias);
  const porChave = new Map<string, { filial: number | null; vazia: number; tarefas: Map<string, TarefaDoGrupo>; nomeCentro: string | null }>();
  for (const d of [...requisicoes, ...notas]) {
    const k = chaveDoDocumento(d.contaContabil, d.codigoCentroCusto, d.filial);
    const g = porChave.get(k) ?? { filial: d.filial, vazia: 0, tarefas: new Map<string, TarefaDoGrupo>(), nomeCentro: null };
    const v = Number(d.valorTotal);
    const t = tarefaNormalizada(d.nomeTarefa);
    if (t) {
      const x = g.tarefas.get(t) ?? { tarefa: t, valor: 0, importacaoId: d.importacaoId };
      x.valor += v;
      g.tarefas.set(t, x);
    } else g.vazia += v;
    g.nomeCentro ??= d.nomeCentroCusto ?? null;
    porChave.set(k, g);
  }
  return { porChave, ligacoes, requisicoes: requisicoes.length, notas: notas.length };
}

/** O resultado de um mês: o valor de cada linha (e da Sem Linha de cada unidade) em cada item, e a parte direta nas obras. */
type ResultadoDoMes = {
  valores: Map<string, Map<string, number>>;
  naObra: Map<string, Map<string, number>>;
  /** O valor de cada obra em cada linha e item (03/11/2026): o direto e a parte do rateio da linha. */
  obras: ValoresDasObras;
  niveis: Map<number, Map<Nivel, number>>;
  mcDaDRE: Map<number, number>;
  avisos: string[];
  documentos: { requisicoes: number; notas: number };
  /**
   * As tarefas preenchidas sem linha na unidade do custo e sem regra (01/12/2026): o custo de cada uma que foi pelo volume da
   * unidade ou ficou Sem Linha.
   */
  tarefasSemLinha: TarefaSemLinha[];
  /** O que foi pelo Rateio sem Tarefa em cada unidade (02/12/2026), por grupo de lançamentos: as divergências. */
  custosSemTarefa: CustoSemTarefa[];
  /** A origem de cada parte das linhas (02/12/2026, o extrato): unidade, linha, item, passo e grupo de lançamentos → o valor. */
  /** `naObra` (07/12/2026): a parte foi direto à obra (a tarefa de um centro de obra), fora do rateio da linha entre as obras. */
  origens: Map<string, { unidade: number; linhaId: string; codigo: string; nivel: Nivel; reduzido: string | null; codigoCentro: string | null; filial: number | null; tarefas: string | null; naObra: boolean; valor: number }>;
};

/**
 * Um grupo de lançamentos (a conta, o centro e a filial do balancete) de um centro de obra que, numa unidade, foi às linhas pelo
 * Rateio sem Tarefa (02/12/2026; antes, pela atividade da obra no exercício; a Sem Tarefa das Divergências): sem tarefa com linha
 * na unidade. `tarefas`: as tarefas dos documentos do grupo sem linha na unidade (com as linhas
 * delas nas outras unidades); `vazia`: o valor dos documentos com a tarefa vazia; `documentos`: o de todos os documentos do grupo;
 * `semDocumento`: o balancete do grupo passa dos documentos (ou não há documento); `linhas`: o valor que foi a cada linha.
 */
export type CustoSemTarefa = {
  unidade: number;
  filial: number | null;
  codigoCentro: string | null;
  nomeCentro: string | null;
  reduzido: string | null;
  tarefas: Array<{ tarefa: string; linhaIds: string[]; valor: number }>;
  vazia: number;
  documentos: number;
  semDocumento: boolean;
  /** O balancete do grupo (02/12/2026): a parte das tarefas sem linha na divergência é a dos documentos delas sobre ele. */
  balancete: number;
  /** A coluna da Correspondência Tarefa × Linha do custo (02/12/2026). */
  coluna: string | null;
  importacaoId: string | null;
  custo: number;
  linhas: Record<string, number>;
};

/**
 * Uma tarefa sem linha na unidade de um custo e sem regra, num grupo de documentos (a conta, o centro e a filial): a divergência.
 * `passo`: o que levou a parte dela, o volume da unidade ou nenhum (Sem Linha).
 */
export type TarefaSemLinha = {
  unidade: number;
  filial: number | null;
  codigoCentro: string | null;
  nomeCentro: string | null;
  reduzido: string | null;
  tarefa: string;
  /** As linhas da tarefa em outras unidades (vazia: sem correspondência). */
  linhaIds: string[];
  importacaoId: string;
  passo: "UNIDADE" | "SEM_LINHA";
  documentos: number;
  custo: number;
};

/**
 * As obras do Realizado por Obra (03/11/2026) para o rateio das linhas: a do centro de obra pelo número; a da Receita Prévia
 * pelo código (ou pelo número); as genéricas, que ficam fora da base do rateio.
 */
export function obrasDoRateio(obras: Array<{ id: string; codigo: string; generica: boolean }>) {
  const obraDoNumero = new Map<string, { id: string; codigo: string }>();
  for (const o of obras) if (!obraDoNumero.has(numeroDaObra(o.codigo))) obraDoNumero.set(numeroDaObra(o.codigo), o);
  const obraPorCodigo = new Map(obras.map((o) => [o.codigo.trim().toUpperCase(), o.id]));
  const obraDaReceita = (codigo: string | null) =>
    !codigo ? SEM_OBRA : (obraPorCodigo.get(codigo.trim().toUpperCase()) ?? obraDoNumero.get(numeroDaObra(codigo))?.id ?? SEM_OBRA);
  return { obraDoNumero, obraDaReceita, genericas: new Set(obras.filter((o) => o.generica).map((o) => o.id)) };
}

async function calcularMes(
  competencia: { id: string; ano: number; mes: number },
  linhas: LinhaDoNegocio[],
  est: LinhaDRE[],
  dadosDoMes: DadosDoMes,
  dadosDoAno: DadosDoMes,
): Promise<ResultadoDoMes> {
  const prisma = getPrismaClient();
  const [fontes, documentos, unidades, regras, obras, regraDosCentros, regraDasContas] = await Promise.all([
    fontesDoMes(competencia.id),
    documentosDoMes(competencia.id, linhas),
    prisma.resultadoApurado.findMany({
      where: { competenciaId: competencia.id, centroCustoId: null, unidadeNegocio: { codigo: { in: [1, 2, 3] } } },
      select: { valor: true, composicao: true, linhaDRE: { select: { codigo: true, tipo: true } }, unidadeNegocio: { select: { codigo: true } } },
    }),
    // As Regras de Rateio e os Rateios sem Tarefa (02/12/2026), com os itens.
    carregarRegras(),
    prisma.obra.findMany({ select: { id: true, codigo: true, generica: true } }),
    prisma.centroCusto.findMany({ where: { rateioId: { not: null } }, select: { id: true, rateioId: true } }),
    prisma.contaResultado.findMany({ where: { rateioId: { not: null } }, select: { reduzido: true, rateioId: true } }),
  ]);
  // A regra de cada centro e de cada conta (02/12/2026); a do mês, pela vigência (nas regras das chaves, a da chave no mês).
  const regraDoCentro = new Map(regraDosCentros.map((c) => [c.id, c.rateioId!]));
  const regraDaConta = new Map(regraDasContas.map((c) => [c.reduzido, c.rateioId!]));
  const unidadeDaLinha = new Map(linhas.map((l) => [l.id, l.unidade]));
  const { ano, mes } = competencia;
  const { obraDoNumero, obraDaReceita, genericas } = obrasDoRateio(obras);

  const fontesDaLinha = new Map<string, Fonte[]>();
  const doBalancete = new Map<string, number>();
  for (const f of fontes) {
    fontesDaLinha.set(f.linhaDREId, [...(fontesDaLinha.get(f.linhaDREId) ?? []), f]);
    const k = chaveDoDocumento(f.reduzido, f.codigoCentro, f.filial);
    doBalancete.set(k, (doBalancete.get(k) ?? 0) + f.valor);
  }
  // As frações dos documentos de cada grupo numa coluna (02/12/2026; antes, numa unidade): a linha da tarefa depende da coluna do custo
  // (a unidade e o departamento).
  const fracoes = new Map<string, ReturnType<typeof fracoesDosDocumentos>>();
  const fracoesNaColuna = (k: string, coluna: string) => {
    const ck = `${coluna}|${k}`;
    const ja = fracoes.get(ck);
    if (ja) return ja;
    const g = documentos.porChave.get(k);
    if (!g) return undefined;
    const porLinha = new Map<string, number>();
    let semLinhaNaUnidade = 0;
    for (const t of g.tarefas.values()) {
      const l = documentos.ligacoes.naColuna(t.tarefa, coluna);
      if (l) porLinha.set(l, (porLinha.get(l) ?? 0) + t.valor);
      else semLinhaNaUnidade += t.valor;
    }
    const f = fracoesDosDocumentos(doBalancete.get(k) ?? 0, porLinha, semLinhaNaUnidade + g.vazia);
    fracoes.set(ck, f);
    return f;
  };

  const linhasDa = (u: number) => new Set(linhas.filter((l) => l.unidade === u).map((l) => l.id));
  const porUnidade = new Map([1, 2, 3].map((u) => [u, linhasDa(u)]));
  const r: ResultadoDoMes = {
    valores: new Map(),
    naObra: new Map(),
    obras: new Map(),
    niveis: new Map(),
    mcDaDRE: new Map(),
    avisos: [],
    documentos: { requisicoes: documentos.requisicoes, notas: documentos.notas },
    tarefasSemLinha: [],
    custosSemTarefa: [],
    origens: new Map(),
  };
  // As tarefas preenchidas sem linha na unidade e sem regra (01/12/2026): unidade|grupo de documentos|tarefa|passo → a divergência.
  const semLinhaNaUnidade = new Map<string, TarefaSemLinha>();
  // O que foi pela obra no exercício (01/12/2026, a Sem Tarefa das Divergências): unidade|grupo de lançamentos → o custo e os motivos.
  const custosSemTarefa = new Map<string, CustoSemTarefa>();
  const somar = (alvo: Map<string, Map<string, number>>, linha: string, codigo: string, v: number) => {
    const m = alvo.get(linha) ?? new Map<string, number>();
    m.set(codigo, (m.get(codigo) ?? 0) + v);
    alvo.set(linha, m);
  };
  // A origem de cada parte (02/12/2026, o extrato das linhas): o grupo de lançamentos (ou a Receita Prévia) e o passo, somados.
  type DeOnde = { reduzido: string | null; codigoCentro: string | null; filial: number | null; tarefasDaLinha?: Map<string, string[]> };
  const registrar = (u: number, codigo: string, partes: Array<{ linhaId: string; nivel: Nivel; valor: number }>, naObra: boolean, de?: DeOnde) => {
    for (const p of partes) {
      const tarefas = p.nivel === "TAREFA" ? (de?.tarefasDaLinha?.get(p.linhaId)?.join(", ") ?? null) : null;
      // A parte direta na obra separada da que vai ao rateio da linha (07/12/2026: o extrato da aba Rateios por Linha das Premissas do Realizado por Obra).
      const ko = [u, p.linhaId, codigo, p.nivel, de?.reduzido ?? "", de?.codigoCentro ?? "", de?.filial ?? "", tarefas ?? "", naObra ? 1 : 0].join("|");
      const o = r.origens.get(ko) ?? { unidade: u, linhaId: p.linhaId, codigo, nivel: p.nivel, reduzido: de?.reduzido ?? null, codigoCentro: de?.codigoCentro ?? null, filial: de?.filial ?? null, tarefas, naObra, valor: 0 };
      o.valor += p.valor;
      r.origens.set(ko, o);
      somar(r.valores, p.linhaId, codigo, p.valor);
      if (naObra) somar(r.naObra, p.linhaId, codigo, p.valor);
      const niv = r.niveis.get(u) ?? new Map<Nivel, number>();
      niv.set(p.nivel, (niv.get(p.nivel) ?? 0) + p.valor);
      r.niveis.set(u, niv);
    }
  };

  /** Os pesos só das linhas da unidade (vazio: o passo não leva nada e vale o próximo). */
  const soAs = (pode: Set<string>, pesos: Map<string, number> | null) => (pesos ? new Map([...pesos].filter(([l]) => pode.has(l))) : null);
  const baseDaUnidade = (u: number): Base => (u === 3 ? "DIAS_ACOMPANHAMENTO" : "M3_PRODUZIDO");
  /** Os pesos de uma regra nas linhas da unidade (a parte de rateio de uma chave, pelo destino dela). */
  const pelaRegra = (regra: RegraCarregada | null, u: number, destino: string | undefined, pode: Set<string>) =>
    regra ? soAs(pode, pesosDaRegra(regra, u, destino, dadosDoMes, unidadeDaLinha)) : null;
  /** A Origem do Rateio sem Tarefa de um custo de obra: as despesas variáveis de venda; a produção (Matriz e Filial); os serviços. */
  const origemSemTarefa = (u: number, grupo: string) => (grupo === "DVV" ? "DESPESAS" : u === 3 ? "SERVICOS" : "PRODUCAO");

  const linhaDRE = new Map(est.map((l) => [l.codigo, l]));
  for (const row of unidades) {
    const u = row.unidadeNegocio!.codigo;
    const codigo = row.linhaDRE.codigo;
    const V = Number(row.valor);
    if (codigo === MC) r.mcDaDRE.set(u, V);
    if (row.linhaDRE.tipo !== "ITEM") continue;
    const grupo = prefixo(codigo);

    if (grupo === "ROB" || grupo === "ROL") {
      // A receita: pela Receita Prévia das linhas, na natureza da conta (bruta ou líquida).
      const natureza = NATUREZA_DA_RECEITA[codigo.split(".")[1]];
      const pesos = new Map<string, number>();
      for (const i of dadosDoMes.receita) {
        if (i.unidade !== u || i.natureza !== natureza) continue;
        const k = i.linhaId ?? semLinha(u);
        pesos.set(k, (pesos.get(k) ?? 0) + (grupo === "ROL" ? i.liquida : i.bruta));
      }
      // A receita sem linha na Receita Prévia (ou a conta sem itens no mês, como as devoluções contábeis) segue a receita
      // bruta das linhas da unidade; sem nenhuma, fica Sem Linha.
      const pelaReceita = (valor: number) => alocar(valor, new Map(), [{ nivel: "UNIDADE", pesos: () => pesosDaBase("RECEITA", u, dadosDoMes) }], semLinha(u));
      const soma = [...pesos.values()].reduce((s, v) => s + v, 0);
      // Na receita de montagem de Serviços (30/11/2026, pedido do Adão), as linhas de montagem além da Montagem (a Vedação)
      // ficam com a Receita Prévia delas (as medições), e a Montagem, com o resto: a receita de montagem da DRE é o balancete
      // menos as complementares, e a diferença entre o balancete e as medições fica na Montagem.
      const linhaDoResto = u === 3 && natureza === "MONTAGEM" ? linhas.find((l) => l.unidade === 3 && l.codigo === LINHA_COM_O_RESTO_DA_MONTAGEM)?.id : undefined;
      const partes = linhaDoResto
        ? comOResto(V, pesos, linhaDoResto, semLinha(u))
        : Math.abs(soma) < 0.005
          ? Math.abs(V) >= 0.005
            ? pelaReceita(V)
            : []
          : [...pesos].flatMap(([linhaId, p]) => (linhaId === semLinha(u) ? pelaReceita((V * p) / soma) : [{ linhaId, nivel: "RECEITA" as Nivel, valor: (V * p) / soma }]));
      registrar(u, codigo, partes, false);
      // Nas obras (03/11/2026), a receita de cada linha pela da obra na Receita Prévia: a da natureza da conta ou, na parte
      // que seguiu a receita bruta da unidade, a receita bruta da obra na linha.
      for (const p of partes) {
        const daObra = new Map<string, number>();
        for (const i of dadosDoMes.receita) {
          if (i.unidade !== u || i.linhaId !== p.linhaId) continue;
          if (p.nivel === "RECEITA" ? i.natureza !== natureza : p.nivel !== "UNIDADE" || i.natureza === "DEVOLUCOES_INVENTARIOS") continue;
          const k = obraDaReceita(i.obraCodigo);
          daObra.set(k, (daObra.get(k) ?? 0) + (p.nivel === "RECEITA" && grupo === "ROL" ? i.liquida : i.bruta));
        }
        for (const [obra, v] of dividirPelasObras(p.valor, daObra)) somarNaObra(r.obras, p.linhaId, obra, codigo, v, true);
      }
      const sem = partes.filter((p) => p.nivel === "SEM_LINHA").reduce((s, p) => s + p.valor, 0);
      if (Math.abs(sem) >= 1) r.avisos.push(`${nomeDaUnidade(u)}: ${linhaDRE.get(codigo)?.descricao ?? codigo} de ${sem.toFixed(2)} sem linha na Receita Prévia e sem receita na unidade: ficou Sem Linha.`);
      continue;
    }
    if (!ehCusto(codigo, est)) continue;

    // Os custos: os lançamentos que formaram o valor da unidade (os diretos e os rateios, pela composição gravada).
    const comp = row.composicao as Composicao | null;
    const partes: Array<{ f: Fonte | null; a: number; destino?: string }> = [];
    const casa = (o: OrigemContabil, f: Fonte) => (o.pares ? o.pares.some((p) => p.balde === f.balde && (p.filial === undefined || p.filial === f.filial)) : o.baldes ? o.baldes.includes(f.balde) : true);
    for (const o of [comp?.origem?.contabil, comp?.origem?.contabilPar]) {
      if (!o) continue;
      const fator = o.fator ? Number(o.fator) : 1;
      for (const f of fontesDaLinha.get(o.linhaId) ?? []) if (!f.rateio && casa(o, f)) partes.push({ f, a: fator * f.valor });
    }
    for (const x of comp?.rateios ?? []) {
      const linhaId = x.linhaId ?? comp?.origem?.contabil?.linhaId;
      const p = Number(x.percentual);
      for (const f of linhaId ? (fontesDaLinha.get(linhaId) ?? []) : []) if (f.rateio && f.balde === x.chave && f.rateioDe === (x.competenciaId ?? null)) partes.push({ f, a: p * f.valor, destino: x.destino });
    }
    const refeito = partes.reduce((s, p) => s + p.a, 0);
    if (Math.abs(V - refeito) >= 0.01) {
      partes.push({ f: null, a: V - refeito });
      if (Math.abs(V - refeito) >= 1)
        r.avisos.push(`${nomeDaUnidade(u)}: ${linhaDRE.get(codigo)?.descricao ?? codigo} — a DRE (${V.toFixed(2)}) difere dos lançamentos (${refeito.toFixed(2)}); a diferença foi pelo volume da unidade.`);
    }
    // As linhas da unidade do custo.
    const pode = porUnidade.get(u)!;
    for (const { f, a, destino } of partes) {
      if (Math.abs(a) < 1e-9) continue;
      const chaveDosDocumentos = f ? chaveDoDocumento(f.reduzido, f.codigoCentro, f.filial) : null;
      // A coluna do custo (02/12/2026): a unidade e o departamento (Produção, DVV ou Serviços) do item da DRE.
      const coluna = colunaDoCusto(u, grupo);
      const docs = chaveDosDocumentos && coluna ? fracoesNaColuna(chaveDosDocumentos, coluna) : undefined;
      const tarefa = new Map([...(docs?.linhas ?? [])].filter(([l]) => pode.has(l)));
      // A obra pelo centro que vale (13/11/2026): o movimento que saiu da obra (contestação, reclassificação por fornecedor ou
      // redistribuição) não é mais direto nela.
      const doCentroDeObra = !!f?.codigoDaObra && ehCentroDeObra(f.codigoDaObra);
      // A parte de rateio de uma chave vai às linhas do destino dela (Montagem ou Complementar, em Serviços).
      const doDestino = f?.rateio ? destino : undefined;
      // Os passos depois da tarefa (02/12/2026, pedido do Adão: as Regras de Rateio unificadas, na ordem B): a regra do centro; nos
      // centros de obra, o Rateio sem Tarefa da Origem; a regra da conta (sem ela, a do balde do lançamento: os manuais); e o volume
      // da unidade, para não sobrar nada Sem Linha.
      const passos: Passo[] = [
        { nivel: "REGRA_CENTRO", pesos: () => (f?.centroCustoId ? pelaRegra(regraNoMes(regras, regraDoCentro.get(f.centroCustoId), ano, mes), u, doDestino, pode) : null) },
        { nivel: "SEM_TAREFA", pesos: () => (doCentroDeObra ? pelaRegra(semTarefaNoMes(regras, origemSemTarefa(u, grupo), ano, mes), u, doDestino, pode) : null) },
        {
          nivel: "REGRA_CONTA",
          pesos: () =>
            f ? pelaRegra(regraNoMes(regras, f.reduzido ? regraDaConta.get(f.reduzido) : undefined, ano, mes) ?? regraDoBaldeNoMes(regras, f.balde, ano, mes), u, doDestino, pode) : null,
        },
        { nivel: "UNIDADE", pesos: () => soAs(pode, pesosDaBase(baseDaUnidade(u), u, dadosDoMes)) },
      ];
      const alocado = alocar(a, tarefa, passos, semLinha(u));
      // Na obra (02/12/2026, pedido do Adão), só a parte da tarefa é direta: o que foi pelas regras entra no rateio da linha, que vai
      // às obras pelos volumes delas na linha (a obra sem movimento na linha não recebe).
      // As tarefas que levaram o custo a cada linha (o extrato das linhas).
      const tarefasDaLinha = new Map<string, string[]>();
      const doGrupoDeDocs = chaveDosDocumentos ? documentos.porChave.get(chaveDosDocumentos) : undefined;
      for (const t of doGrupoDeDocs?.tarefas.values() ?? []) {
        const l = documentos.ligacoes.naColuna(t.tarefa, coluna);
        if (l && t.valor > 0) tarefasDaLinha.set(l, [...(tarefasDaLinha.get(l) ?? []), t.tarefa]);
      }
      const deOnde = { reduzido: f?.reduzido ?? null, codigoCentro: f?.codigoCentro ?? null, filial: f?.filial ?? null, tarefasDaLinha };
      registrar(u, codigo, alocado.filter((p) => p.nivel === "TAREFA"), doCentroDeObra, deOnde);
      registrar(u, codigo, alocado.filter((p) => p.nivel !== "TAREFA"), false, deOnde);
      // As divergências das tarefas sem regra (01/12/2026, pedido do Adão): a tarefa preenchida sem linha na unidade (sem
      // correspondência, ou ligada só a linhas de outras unidades) segue a ordem, como a vazia; quando nenhuma regra leva o resto —
      // ele vai pelo volume da unidade ou fica Sem Linha —, a parte dela vira uma divergência.
      const resto = passoDoResto(alocado);
      if ((resto === "UNIDADE" || resto === "SEM_LINHA") && docs && docs.base > 0 && chaveDosDocumentos) {
        const grupoDosDocs = documentos.porChave.get(chaveDosDocumentos)!;
        for (const t of grupoDosDocs.tarefas.values()) {
          if (!(t.valor > 0) || documentos.ligacoes.naColuna(t.tarefa, coluna)) continue;
          const k = `${u}|${chaveDosDocumentos}|${t.tarefa}|${resto}`;
          const x = semLinhaNaUnidade.get(k) ?? {
            unidade: u,
            filial: f!.filial,
            codigoCentro: f!.codigoCentro,
            nomeCentro: grupoDosDocs.nomeCentro,
            reduzido: f!.reduzido,
            tarefa: t.tarefa,
            linhaIds: documentos.ligacoes.todas(t.tarefa),
            importacaoId: t.importacaoId,
            passo: resto,
            documentos: t.valor,
            custo: 0,
          };
          x.custo += (a * t.valor) / docs.base;
          semLinhaNaUnidade.set(k, x);
        }
      }
      // O que foi pelo Rateio sem Tarefa (02/12/2026; antes, pela obra no exercício): o grupo de lançamentos, com os motivos (as
      // tarefas dos documentos sem linha na unidade, a tarefa vazia e o lançamento sem documento) e as linhas, para a Sem Tarefa das
      // Divergências.
      const noExercicio = alocado.filter((p) => p.nivel === "SEM_TAREFA");
      const paraSemTarefa = noExercicio.reduce((t, p) => t + p.valor, 0);
      if (f && Math.abs(paraSemTarefa) >= 1e-9) {
        const k = `${u}|${chaveDosDocumentos}`;
        const g = chaveDosDocumentos ? documentos.porChave.get(chaveDosDocumentos) : undefined;
        const comTarefa = g ? [...g.tarefas.values()].filter((t) => t.valor > 0) : [];
        const doGrupo = (g?.vazia ?? 0) + comTarefa.reduce((t, x) => t + x.valor, 0);
        const x = custosSemTarefa.get(k) ?? {
          unidade: u,
          filial: f.filial,
          codigoCentro: f.codigoCentro,
          nomeCentro: g?.nomeCentro ?? null,
          reduzido: f.reduzido,
          tarefas: g
            ? comTarefa
                .filter((t) => {
                  const l = documentos.ligacoes.naColuna(t.tarefa, coluna);
                  return !l || !pode.has(l);
                })
                .map((t) => ({ tarefa: t.tarefa, linhaIds: documentos.ligacoes.todas(t.tarefa), valor: t.valor }))
            : [],
          vazia: Math.max(g?.vazia ?? 0, 0),
          documentos: doGrupo,
          semDocumento: (chaveDosDocumentos ? (doBalancete.get(chaveDosDocumentos) ?? 0) : 0) > doGrupo + 0.005,
          balancete: chaveDosDocumentos ? (doBalancete.get(chaveDosDocumentos) ?? 0) : 0,
          coluna,
          importacaoId: comTarefa[0]?.importacaoId ?? null,
          custo: 0,
          linhas: {},
        };
        x.custo += paraSemTarefa;
        for (const p of noExercicio) x.linhas[p.linhaId] = (x.linhas[p.linhaId] ?? 0) + p.valor;
        custosSemTarefa.set(k, x);
      }
      // O lançamento do centro de obra é direto na obra (03/11/2026), na linha da tarefa (02/12/2026: o resto vai pelo rateio da linha).
      if (doCentroDeObra) {
        const obra = obraDoNumero.get(numeroDaObra(f!.codigoDaObra!))?.id ?? SEM_OBRA;
        for (const p of alocado) if (p.nivel === "TAREFA") somarNaObra(r.obras, p.linhaId, obra, codigo, p.valor, true);
      }
    }
  }

  // Os volumes de cada linha (as linhas P e S da DRE), pelas listas.
  for (const u of [1, 2, 3]) {
    for (const l of est) {
      if (l.tipo !== "ITEM" || !l.unidades.includes(u) || (prefixo(l.codigo) !== "P" && prefixo(l.codigo) !== "S")) continue;
      const totais = VOLUMES_DA_DRE[u]?.[descricaoDeOrigem(l.codigo)] ?? [];
      for (const [linhaId, v] of volumeDaLinhaDRE(totais, dadosDoMes.volumes)) if (porUnidade.get(u)!.has(linhaId)) somar(r.valores, linhaId, l.codigo, v);
      // E os de cada obra (03/11/2026).
      for (const v of dadosDoMes.volumes) if (totais.includes(v.total) && porUnidade.get(u)!.has(v.linhaId)) somarNaObra(r.obras, v.linhaId, v.obraId ?? SEM_OBRA, l.codigo, v.quantidade, true);
    }
  }

  // O rateio de cada linha entre as obras dela (03/11/2026): os custos que não vieram dos centros de obra, pelas bases da
  // etapa Linhas (no mês e, sem elas, no exercício até ele); o que nenhuma base leva, e o da Sem Linha, fica Sem Obra.
  r.tarefasSemLinha = [...semLinhaNaUnidade.values()].filter((x) => Math.abs(x.custo) >= 0.005);
  r.custosSemTarefa = [...custosSemTarefa.values()].filter((x) => Math.abs(x.custo) >= 0.005);
  const linhaPorId = new Map(linhas.map((l) => [l.id, l]));
  const cache = new Map<string, Map<string, number>>();
  const pesos = (base: BaseDaObra, linhaId: string, doAno: boolean) => {
    const k = `${base}|${linhaId}|${doAno ? 1 : 0}`;
    if (!cache.has(k)) cache.set(k, pesosDasObras(base, linhaId, doAno ? dadosDoAno : dadosDoMes, genericas, obraDaReceita));
    return cache.get(k)!;
  };
  for (const [chave, itens] of r.valores) {
    const linha = linhaPorId.get(chave);
    for (const [codigo, v] of itens) {
      const grupo = prefixo(codigo);
      if (!ehCusto(codigo, est)) continue;
      const rateado = v - (r.naObra.get(chave)?.get(codigo) ?? 0);
      if (Math.abs(rateado) < 1e-9) continue;
      const bases = linha ? basesDoRateio(grupo, linha.unidade, linha.codigo) : [];
      const divisao = ratearEntreObras(rateado, [...bases.map((b) => () => pesos(b, chave, false)), ...bases.map((b) => () => pesos(b, chave, true))]);
      for (const [obra, x] of divisao) somarNaObra(r.obras, chave, obra, codigo, x, false);
    }
  }
  return r;
}

/** Os totais da linha (as subtotais e os totais do escopo), pelas expressões da DRE; só os que têm algum item com valor. */
export function comTotais(itens: Map<string, number>, est: LinhaDRE[], noEscopo: Set<string>) {
  const valores = new Map(itens);
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));
  const avaliar = (codigo: string, pilha = new Set<string>()): number | undefined => {
    if (valores.has(codigo)) return valores.get(codigo);
    const l = porCodigo.get(codigo);
    if (!l || l.tipo === "ITEM" || l.tipo === "SECAO" || !l.expressao || !noEscopo.has(codigo) || pilha.has(codigo)) return undefined;
    pilha.add(codigo);
    let algum = false;
    const v = Number(
      avaliarExpressao(l.expressao, (c) => {
        const x = avaliar(c, pilha);
        if (x !== undefined) algum = true;
        return new Decimal(x ?? 0);
      }),
    );
    if (!algum) return undefined;
    valores.set(codigo, v);
    return v;
  };
  for (const l of est) if (noEscopo.has(l.codigo)) avaliar(l.codigo);
  return valores;
}


const arredonda = (x: number) => Math.round(x * 100) / 100;
/** O valor em reais nos avisos das obras ("R$ 27.420,46"). */
const reais = (x: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(x);
const rotulo = (ano: number, mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;
/** O mês no rótulo das colunas, como nos Resultados Empresariais ("SET/26"). */
const MESES_CURTOS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const ROL = "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL";
/** As linhas da DRE das abas Linhas (da receita à Margem de Contribuição) e Rateios das Linhas (os custos, sobre os volumes). */
export const DO_RESULTADO = new Set([...ITENS, ...SECOES, "RO", "IRB", "CPV", "MB", "MC"]);

export class RegraLinhasError extends Error {
  constructor(
    readonly status: 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** O resumo da etapa Linhas gravado na competência (Competencia.apuracaoLinhas), com as unidades pelo código. */
export type ApuracaoLinhas = {
  gravadaEm: string;
  /** De que passo da Alocação nas Linhas veio cada valor, por unidade. */
  niveis: Record<string, Partial<Record<Nivel, number>>>;
  /** A Margem de Contribuição da DRE apurada de cada unidade (a Conferência). */
  mcDaDRE: Record<string, number>;
  documentos: { requisicoes: number; notas: number };
  avisos: string[];
  /**
   * As obras (03/11/2026, o Realizado por Obra): quando foram gravadas, quantas, o que ficou Sem Obra nos custos e os avisos.
   * Sem elas, a competência foi apurada (ou gravada) antes.
   */
  obras?: { gravadasEm: string; obras: number; semObra: number; avisos: string[] };
};

/** Os valores gravados de uma competência: por chave da linha (o id, ou a Sem Linha da unidade) e por código da DRE. */
type Gravado = { valores: Map<string, Map<string, number>>; naObra: Map<string, Map<string, number>> };

async function gravados(competenciaIds: string[], onde: Prisma.ResultadoLinhaWhereInput = {}): Promise<Map<string, Gravado>> {
  const rows = await getPrismaClient().resultadoLinha.findMany({
    where: { competenciaId: { in: competenciaIds }, ...onde },
    select: { competenciaId: true, unidade: true, linhaId: true, valor: true, naObra: true, linhaDRE: { select: { codigo: true } } },
  });
  const r = new Map<string, Gravado>(competenciaIds.map((id) => [id, { valores: new Map(), naObra: new Map() }]));
  for (const x of rows) {
    const g = r.get(x.competenciaId)!;
    const chave = chaveDoGravado(x);
    for (const [alvo, v] of [
      [g.valores, Number(x.valor)],
      [g.naObra, Number(x.naObra)],
    ] as const) {
      const m = alvo.get(chave) ?? new Map<string, number>();
      m.set(x.linhaDRE.codigo, (m.get(x.linhaDRE.codigo) ?? 0) + v);
      alvo.set(chave, m);
    }
  }
  return r;
}

/** Os itens de uma linha num mês, no escopo e com os totais; `rateado`: nos custos, só a parte que não veio dos centros de obra. */
function itensDaLinha(g: Gravado, chave: string, est: LinhaDRE[], s: Set<string>, rateado = false) {
  const obra = g.naObra.get(chave) ?? new Map<string, number>();
  const itens = new Map<string, number>();
  for (const [codigo, v] of g.valores.get(chave) ?? []) {
    if (!s.has(codigo)) continue;
    itens.set(codigo, arredonda(rateado && ehCusto(codigo, est) ? v - (obra.get(codigo) ?? 0) : v));
  }
  return comTotais(itens, est, s);
}

/**
 * A DRE da aba Linhas de cada linha de negócio num mês (16/12/2026, o item [DREL] das fórmulas dos indicadores): os itens e os
 * totais da receita à Margem de Contribuição, por "código da linha|código da DRE", como a aba mostra. Null sem as linhas
 * gravadas na competência (a etapa Linhas da apuração); a Sem Linha das unidades fica fora.
 */
export async function dreDasLinhasDoMes(competenciaId: string): Promise<Map<string, number> | null> {
  const prisma = getPrismaClient();
  const c = await prisma.competencia.findUnique({ where: { id: competenciaId }, select: { apuracaoLinhas: true } });
  if (!c || c.apuracaoLinhas === null) return null;
  const [g, est, linhas] = await Promise.all([
    gravados([competenciaId]).then((m) => m.get(competenciaId)!),
    estruturaDaDRE(),
    prisma.linha.findMany({ where: { tipo: { in: ["PRODUTO", "OBRA"] } }, select: { id: true, codigo: true } }),
  ]);
  const codigoDaLinha = new Map(linhas.map((l) => [l.id, l.codigo]));
  const s = escopo(est, DO_RESULTADO);
  const r = new Map<string, number>();
  for (const chave of g.valores.keys()) {
    const linha = codigoDaLinha.get(chave);
    if (!linha) continue;
    for (const [codigo, v] of itensDaLinha(g, chave, est, s)) r.set(`${linha}|${codigo}`, (r.get(`${linha}|${codigo}`) ?? 0) + v);
  }
  return r;
}

/**
 * As competências fechadas do exercício até o mês. Só as que têm as linhas gravadas contam como apuradas; as fechadas
 * antes da etapa Linhas (26/10/2026) e ainda sem a gravação vão em `semLinhas`.
 */
/**
 * Os meses das abas: as competências fechadas do exercício até `ate` (Resultados Empresariais) ou, com `soOMes`
 * (27/10/2026: a etapa Linhas do Fechamento Mensal), só a competência `ate`, em qualquer situação, com as linhas da
 * última apuração.
 */
async function periodo(ano: number, ate?: number, soOMes = false) {
  if (soOMes && ate) {
    const c = await getPrismaClient().competencia.findUnique({ where: { ano_mes: { ano, mes: ate } }, select: { id: true, apuracaoLinhas: true } });
    if (!c) throw new RegraLinhasError(404, `A competência ${rotulo(ano, ate)} não existe.`);
    const gravada = c.apuracaoLinhas !== null;
    const rotuloDoMes = `${MESES_CURTOS[ate - 1]}/${String(ano).slice(2)}`;
    return { ultimo: ate, meses: [{ mes: ate, rotulo: rotuloDoMes, apurado: gravada, competenciaId: gravada ? c.id : null }], semLinhas: gravada ? [] : [rotuloDoMes] };
  }
  const { ultimo, meses } = await mesesDoExercicio(ano, ate, true);
  const ids = meses.flatMap((m) => (m.competenciaId ? [m.competenciaId] : []));
  const comps = await getPrismaClient().competencia.findMany({ where: { id: { in: ids } }, select: { id: true, apuracaoLinhas: true } });
  const comLinhas = new Set(comps.filter((c) => c.apuracaoLinhas !== null).map((c) => c.id));
  const gravada = (id: string | null) => id !== null && comLinhas.has(id);
  return {
    ultimo,
    meses: meses.map((m) => ({ mes: m.mes, rotulo: m.rotulo, apurado: gravada(m.competenciaId), competenciaId: gravada(m.competenciaId) ? m.competenciaId : null })),
    semLinhas: meses.filter((m) => m.competenciaId !== null && !gravada(m.competenciaId)).map((m) => m.rotulo),
  };
}

const descricaoDaLinha = (l: LinhaDoNegocio) => ({ id: l.id, codigo: l.codigo, nome: l.nome, unidade: l.unidade, nomeUnidade: nomeDaUnidade(l.unidade), ativo: l.ativo });

/**
 * Os itens de um total da DRE, com o fator de cada um na expressão dele (07/12/2026: o extrato de um total das linhas; antes, pelo começo do
 * código, que não é o dos itens, e o extrato de um total vinha vazio): os totais dentro do total se abrem até os itens; MB = ROL − CPV leva
 * os itens do CPV com −1. O item é ele mesmo, com 1; um total sem expressão, nenhum.
 */
export function itensDoTotal(codigo: string, porCodigo: Map<string, LinhaDRE>, pilha: Set<string> = new Set()): Map<string, number> {
  const l = porCodigo.get(codigo);
  const r = new Map<string, number>();
  if (!l || pilha.has(codigo)) return r;
  if (l.tipo === "ITEM") return r.set(codigo, 1);
  if (!l.expressao) return r;
  const dentro = new Set(pilha).add(codigo);
  const expressao = l.expressao;
  const zero = Number(avaliarExpressao(expressao, () => new Decimal(0)));
  for (const x of new Set(codigosDaExpressao(expressao))) {
    const fator = Number(avaliarExpressao(expressao, (c) => new Decimal(c === x ? 1 : 0))) - zero;
    if (!fator) continue;
    for (const [item, f] of itensDoTotal(x, porCodigo, dentro)) r.set(item, (r.get(item) ?? 0) + fator * f);
  }
  return r;
}

/**
 * Um item da DRE cujos movimentos o usuário consulta nos extratos das linhas (02/12/2026): sem o acesso às informações sensíveis, nenhum da
 * Mão de Obra Direta e Indireta; o Gestor, os dos departamentos dele; o Coordenador, os que ele consulta nos centros dele (o centro recorta).
 */
function itemNoRecorte(acesso: Acesso, item: { grupoSigla: string; codigo: string; atribuicaoSigla: string | null }) {
  if (!podeVerSensiveis(acesso, item)) return false;
  return podeVerMovimentos(acesso, item) || (acesso.recorteCentro && podeVerLinhaNoCentro(acesso, item));
}

/**
 * As receitas das linhas de Serviços no extrato da aba Linhas (08/12/2026, pedido do Adão), no lugar das linhas "Receita Prévia": numa
 * receita só de itens brutos (ROB) ou só de líquidos (ROL) — a Receita Bruta e a Líquida de Serviços e os totais delas —,
 *
 * - na Vedação e nas complementares, as naturezas da Receita Prévia que formaram o valor (MONTAGEM, COMPLEMENTAR), para a tela mostrar
 *   a tabela dos andamentos e das receitas das medições da linha (a memória de cálculo da Receita Prévia de Serviços);
 * - na Montagem (a linha com o resto da receita de montagem, `LINHA_COM_O_RESTO_DA_MONTAGEM`), o saldo: os lançamentos de serviços de
 *   montagem (os da Receita Bruta de Montagem da DRE de Serviços, no sinal da DRE), menos os impostos (na líquida: os lançamentos menos a
 *   receita das linhas de Serviços somadas), menos a Vedação e as complementares (o valor de cada uma no mesmo item).
 *
 * Nula quando não se aplica: outra unidade, um valor com custos, a parte que seguiu a receita da unidade (o passo Volume da Unidade, sem
 * medição da linha), os lançamentos que o perfil não consulta.
 */
type ReceitaDeServicos =
  | { tipo: "PREVIA"; componente: "BRUTA" | "LIQUIDA"; naturezas: string[]; linha: string }
  | {
      tipo: "SALDO";
      componente: "BRUTA" | "LIQUIDA";
      /** O item da DRE dos lançamentos (a Receita Bruta de Montagem), para o Balancete de cada um. */
      itemDosLancamentos: string;
      lancamentos: Array<Extract<Awaited<ReturnType<typeof detalhamentoService.detalhar>>["blocos"][number], { lancamentos: unknown }>["lancamentos"][number]>;
      totalDosLancamentos: number;
      impostos: number | null;
      vedacao: Array<{ nome: string; valor: number }>;
      complementares: Array<{ nome: string; valor: number }>;
      semLinha: number;
      saldo: number;
    };
async function receitaDasLinhasDeServicos(a: {
  ano: number;
  mes: number;
  competenciaId: string;
  linha: LinhaDoNegocio;
  itens: Array<{ id: string; codigo: string }>;
  fatorDo: (linhaDREId: string) => number;
  vistas: Array<{ nivel: string; linhaDREId: string }>;
  porCodigo: Map<string, LinhaDRE>;
  acesso: Acesso;
}): Promise<ReceitaDeServicos | null> {
  const grupos = new Set(a.itens.map((i) => prefixo(i.codigo)));
  if (a.linha.unidade !== 3 || grupos.size !== 1 || !a.vistas.length) return null;
  const componente = grupos.has("ROB") ? "BRUTA" : grupos.has("ROL") ? "LIQUIDA" : null;
  if (!componente) return null;
  if (a.linha.codigo !== LINHA_COM_O_RESTO_DA_MONTAGEM) {
    if (a.vistas.some((o) => o.nivel !== "RECEITA")) return null;
    const codigoDo = new Map(a.itens.map((i) => [i.id, i.codigo]));
    const naturezas = [...new Set(a.vistas.map((o) => NATUREZA_DA_RECEITA[(codigoDo.get(o.linhaDREId) ?? "").split(".")[1] ?? ""]).filter((x): x is string => !!x))];
    return naturezas.length ? { tipo: "PREVIA", componente, naturezas, linha: a.linha.codigo } : null;
  }
  // Os lançamentos de serviços de montagem: os da Receita Bruta de Montagem da DRE de Serviços (sem a Receita Prévia que ela tira).
  const rbm = [...a.porCodigo.values()].find((l) => l.tipo === "ITEM" && l.codigo.split(".")[1] === "RBM" && l.unidades.includes(3));
  if (!rbm) return null;
  let extrato: Awaited<ReturnType<typeof detalhamentoService.detalhar>>;
  try {
    extrato = await detalhamentoService.detalhar(a.ano, a.mes, rbm.codigo, { unidade: 3 }, a.acesso);
  } catch (e) {
    if (e instanceof RegraDREError) return null;
    throw e;
  }
  const blocos = extrato.blocos.flatMap((b) => (b.tipo === "PREVIA" ? [] : [b]));
  const totalDosLancamentos = blocos.reduce((t, b) => t + Number(b.total), 0);
  // O valor de cada linha de Serviços no item (as origens gravadas, com o fator de cada item num total).
  const [origens, linhas] = await Promise.all([
    getPrismaClient().resultadoLinhaOrigem.findMany({
      where: { competenciaId: a.competenciaId, unidade: 3, linhaDREId: { in: a.itens.map((i) => i.id) } },
      select: { linhaId: true, linhaDREId: true, valor: true },
    }),
    linhasDoNegocio(),
  ]);
  const porLinha = new Map<string | null, number>();
  for (const o of origens) porLinha.set(o.linhaId, (porLinha.get(o.linhaId) ?? 0) + a.fatorDo(o.linhaDREId) * Number(o.valor));
  const daLinha = new Map(linhas.map((l) => [l.id, l]));
  const vedacao: Array<{ nome: string; valor: number; ordem: number }> = [];
  const complementares: Array<{ nome: string; valor: number; ordem: number }> = [];
  let semLinha = 0;
  for (const [id, valor] of porLinha) {
    if (id === a.linha.id || Math.abs(valor) < 0.005) continue;
    const l = id ? daLinha.get(id) : undefined;
    if (!l) semLinha += valor;
    else (LINHAS_DE_MONTAGEM.has(l.codigo) ? vedacao : complementares).push({ nome: l.nome, valor, ordem: l.ordem });
  }
  const somaDasLinhas = [...porLinha.values()].reduce((t, v) => t + v, 0);
  const semOrdem = (xs: typeof vedacao) => xs.sort((x, y) => x.ordem - y.ordem).map(({ nome, valor }) => ({ nome, valor }));
  return {
    tipo: "SALDO",
    componente,
    itemDosLancamentos: rbm.codigo,
    lancamentos: blocos.flatMap((b) => b.lancamentos),
    totalDosLancamentos,
    // Na líquida, os impostos: os lançamentos (brutos) menos a receita líquida de todas as linhas de Serviços.
    impostos: componente === "LIQUIDA" ? totalDosLancamentos - somaDasLinhas : null,
    vedacao: semOrdem(vedacao),
    complementares: semOrdem(complementares),
    semLinha,
    saldo: porLinha.get(a.linha.id) ?? 0,
  };
}

export const resultadosLinhaService = {
  /**
   * A etapa Linhas da apuração (26/10/2026): divide a DRE apurada de cada unidade entre as linhas dela e grava o valor de
   * cada linha em cada item (ResultadoLinha), com o resumo na competência (os passos, os documentos e os avisos). A obra
   * sem produção no mês usa a do exercício até ele.
   */
  async apurar(competenciaId: string, soObras = false) {
    const prisma = getPrismaClient();
    const c = await prisma.competencia.findUniqueOrThrow({ where: { id: competenciaId }, select: { id: true, ano: true, mes: true, apuracaoLinhas: true } });
    const [linhas, est, codigos, doAno] = await Promise.all([
      linhasDoNegocio(),
      estruturaDaDRE(),
      prisma.linhaDRE.findMany({ select: { id: true, codigo: true } }),
      prisma.competencia.findMany({ where: { ano: c.ano, mes: { lte: c.mes } }, select: { id: true }, orderBy: { mes: "asc" } }),
    ]);
    const dadosDoAno: DadosDoMes = { volumes: [], receita: [] };
    let dadosDoMes: DadosDoMes = { volumes: [], receita: [] };
    for (const x of doAno) {
      const d = { volumes: await volumesDoMes(x.id, linhas), receita: await receitaDoMes(x.id, linhas) };
      dadosDoAno.volumes.push(...d.volumes);
      dadosDoAno.receita.push(...d.receita);
      if (x.id === c.id) dadosDoMes = d;
    }
    const r = await calcularMes(c, linhas, est, dadosDoMes, dadosDoAno);

    const idDoCodigo = new Map(codigos.map((l) => [l.codigo, l.id]));
    const unidadeDa = new Map(linhas.map((l) => [l.id, l.unidade]));
    const rows: Prisma.ResultadoLinhaCreateManyInput[] = [];
    for (const [chave, itens] of r.valores) {
      const sem = unidadeDaSemLinha(chave);
      const unidade = sem ?? unidadeDa.get(chave);
      if (!unidade) continue;
      for (const [codigo, valor] of itens) {
        const naObra = r.naObra.get(chave)?.get(codigo) ?? 0;
        const linhaDREId = idDoCodigo.get(codigo);
        if (!linhaDREId || (Math.abs(valor) < 1e-9 && Math.abs(naObra) < 1e-9)) continue;
        rows.push({ competenciaId: c.id, unidade, linhaId: sem ? null : chave, linhaDREId, valor: new Decimal(valor), naObra: new Decimal(naObra) });
      }
    }
    // As obras de cada linha (03/11/2026, o Realizado por Obra).
    const obras: Prisma.ResultadoObraCreateManyInput[] = [];
    // Os custos Sem Obra: os diretos (de centros de obra sem a obra no cadastro) e os do rateio (sem base).
    const semObra = { direto: 0, rateio: 0 };
    for (const [chave, porObra] of r.obras) {
      const sem = unidadeDaSemLinha(chave);
      const unidade = sem ?? unidadeDa.get(chave);
      if (!unidade) continue;
      for (const [obra, itens] of porObra) {
        for (const [codigo, { valor, direto }] of itens) {
          const linhaDREId = idDoCodigo.get(codigo);
          if (!linhaDREId || Math.abs(valor) < 1e-9) continue;
          if (obra === SEM_OBRA && ehCusto(codigo, est)) {
            semObra.direto += direto;
            semObra.rateio += valor - direto;
          }
          obras.push({
            competenciaId: c.id,
            unidade,
            linhaId: sem ? null : chave,
            obraId: obra === SEM_OBRA ? null : obra,
            linhaDREId,
            valor: new Decimal(valor),
            direto: new Decimal(direto),
          });
        }
      }
    }
    const avisosDasObras: string[] = [];
    if (Math.abs(semObra.direto) >= 1) avisosDasObras.push(`${reais(semObra.direto)} dos custos de centros de obra sem a obra no cadastro ficaram Sem Obra.`);
    if (Math.abs(semObra.rateio) >= 1)
      avisosDasObras.push(`${reais(semObra.rateio)} do rateio ficaram Sem Obra: o da Sem Linha e o das linhas sem base (volume ou receita das obras vendidas) no mês e no exercício.`);
    const anterior = c.apuracaoLinhas as ApuracaoLinhas | null;
    if (soObras) {
      // As linhas gravadas antes ficam: as obras saem do cálculo de hoje, e a diferença para elas vira aviso.
      const gravadas = await prisma.resultadoLinha.findMany({ where: { competenciaId: c.id }, select: { unidade: true, linhaId: true, valor: true, linhaDRE: { select: { codigo: true } } } });
      const codigoDoId = new Map(codigos.map((l) => [l.id, l.codigo]));
      const deHoje = new Map(rows.map((x) => [`${chaveDoGravado({ linhaId: x.linhaId ?? null, unidade: x.unidade })}|${codigoDoId.get(x.linhaDREId)}`, Number(x.valor)]));
      let maior = 0;
      for (const g of gravadas) {
        const k = `${chaveDoGravado(g)}|${g.linhaDRE.codigo}`;
        maior = Math.max(maior, Math.abs(Number(g.valor) - (deHoje.get(k) ?? 0)));
        deHoje.delete(k);
      }
      for (const v of deHoje.values()) maior = Math.max(maior, Math.abs(v));
      if (maior >= 1) avisosDasObras.push(`As obras saíram dos cadastros de hoje e diferem das linhas gravadas em até ${reais(maior)} num item.`);
    }
    const resumoDasObras = {
      gravadasEm: new Date().toISOString(),
      obras: new Set(obras.map((x) => x.obraId).filter(Boolean)).size,
      semObra: arredonda(semObra.direto + semObra.rateio),
      avisos: avisosDasObras,
    };
    const resumo: ApuracaoLinhas =
      soObras && anterior
        ? { ...anterior, obras: resumoDasObras }
        : {
            gravadaEm: new Date().toISOString(),
            niveis: Object.fromEntries([...r.niveis].map(([u, m]) => [String(u), Object.fromEntries(m)])),
            mcDaDRE: Object.fromEntries([...r.mcDaDRE].map(([u, v]) => [String(u), v])),
            documentos: r.documentos,
            avisos: r.avisos,
            obras: resumoDasObras,
          };
    // Em lotes: cada registro leva até oito parâmetros, e o PostgreSQL aceita até 65 535 por comando.
    const emLotes = <T,>(xs: T[], criar: (lote: T[]) => Prisma.PrismaPromise<unknown>) => Array.from({ length: Math.ceil(xs.length / 5000) }, (_, i) => criar(xs.slice(i * 5000, (i + 1) * 5000)));
    // A origem de cada valor das linhas (02/12/2026, o extrato das linhas): o grupo de lançamentos (ou a Receita Prévia) e o passo.
    const origens: Prisma.ResultadoLinhaOrigemCreateManyInput[] = [];
    for (const o of r.origens.values()) {
      const linhaDREId = idDoCodigo.get(o.codigo);
      if (!linhaDREId || Math.abs(o.valor) < 1e-9) continue;
      const sem = unidadeDaSemLinha(o.linhaId);
      origens.push({
        competenciaId: c.id,
        unidade: o.unidade,
        linhaId: sem === null ? o.linhaId : null,
        linhaDREId,
        nivel: o.nivel,
        reduzido: o.reduzido,
        codigoCentro: o.codigoCentro,
        filial: o.filial,
        tarefas: o.tarefas,
        naObra: o.naObra,
        valor: new Decimal(o.valor),
      });
    }
    await prisma.$transaction([
      ...(soObras ? [] : [prisma.resultadoLinha.deleteMany({ where: { competenciaId: c.id } }), ...emLotes(rows, (data) => prisma.resultadoLinha.createMany({ data }))]),
      ...(soObras ? [] : [prisma.resultadoLinhaOrigem.deleteMany({ where: { competenciaId: c.id } }), ...emLotes(origens, (data) => prisma.resultadoLinhaOrigem.createMany({ data }))]),
      prisma.resultadoObra.deleteMany({ where: { competenciaId: c.id } }),
      ...emLotes(obras, (data) => prisma.resultadoObra.createMany({ data })),
      prisma.competencia.update({ where: { id: c.id }, data: { apuracaoLinhas: resumo as unknown as Prisma.InputJsonValue } }),
    ]);
    // As divergências das tarefas sem linha e sem regra (01/12/2026): as da competência, refeitas com as linhas.
    const divergencias = soObras ? null : await sincronizarDivergenciasDasTarefas(c.id, r.tarefasSemLinha, linhas, r.custosSemTarefa);
    const nosCustos = (tipo: string) =>
      [...r.valores].filter(([k]) => k.startsWith(`${tipo}|`)).reduce((s, [, m]) => s + [...m].filter(([cod]) => ehCusto(cod, est) || prefixo(cod) === "ROB").reduce((t, [, v]) => t + v, 0), 0);
    return {
      registros: rows.length,
      linhas: new Set(rows.map((x) => x.linhaId).filter(Boolean)).size,
      semLinha: arredonda(nosCustos("SEM_LINHA")),
      semTarefa: arredonda(r.custosSemTarefa.reduce((t, x) => t + x.custo, 0)),
      divergencias,
      avisos: r.avisos,
      obras: resumoDasObras,
    };
  },

  /**
   * As linhas das unidades pedidas, para a lista das abas Linhas e Rateios das Linhas dos Resultados Empresariais: as ativas
   * e as inativas com valor nas competências fechadas do exercício até o mês.
   */
  async listar(ano: number, ate: number | undefined, unidades: number[], soOMes = false) {
    const p = await periodo(ano, ate, soOMes);
    const ids = p.meses.flatMap((m) => (m.competenciaId ? [m.competenciaId] : []));
    const comValor = new Set(
      (await getPrismaClient().resultadoLinha.groupBy({ by: ["linhaId"], where: { competenciaId: { in: ids }, linhaId: { not: null }, valor: { not: 0 } } })).map((x) => x.linhaId),
    );
    const linhas = (await linhasDoNegocio()).filter((l) => unidades.includes(l.unidade) && (l.ativo || comValor.has(l.id)));
    return { ano, ate: p.ultimo, linhas: linhas.map(descricaoDaLinha), semLinhas: p.semLinhas };
  },

  /**
   * A DRE de uma linha mês a mês, da receita à Margem de Contribuição (a aba Linhas), ou só os custos dela que não vieram
   * dos centros de obra, sobre os volumes (`rateios`: a aba Rateios das Linhas, o que os Resultados por Obra levam às obras). `outras`
   * (08/12/2026, a comparação da aba Linhas): as linhas da DRE que entram mesmo sem valor (as que só a comparação tem).
   */
  async linha(ano: number, ate: number | undefined, linhaId: string, rateios: boolean, unidades: number[], soOMes = false, acesso: Acesso = ACESSO_TOTAL, outras: Set<string> = new Set()) {
    const doCadastro = (await linhasDoNegocio()).find((x) => x.id === linhaId && unidades.includes(x.unidade));
    if (!doCadastro) throw new RegraLinhasError(404, "A linha não existe ou não é de uma unidade que o seu perfil lê.");
    const l = descricaoDaLinha(doCadastro);
    const [p, est] = await Promise.all([periodo(ano, ate, soOMes), estruturaDaDRE()]);
    const g = await gravados(p.meses.flatMap((m) => (m.competenciaId ? [m.competenciaId] : [])), { linhaId: l.id });
    const s = escopo(est, rateios ? DOS_RATEIOS : DO_RESULTADO);
    const valores = p.meses.map((m) => (m.competenciaId ? itensDaLinha(g.get(m.competenciaId)!, l.id, est, s, rateios) : new Map<string, number>()));
    // As bases do % e do R$/m³: a DRE da linha; nos rateios (07/12/2026), a DRE inteira dela, para o % ser sobre a receita da linha, como na aba Linhas.
    const doResultado = escopo(est, DO_RESULTADO);
    const bases = rateios ? p.meses.map((m) => (m.competenciaId ? itensDaLinha(g.get(m.competenciaId)!, l.id, est, doResultado) : new Map<string, number>())) : valores;
    // O que a linha recebeu pelos Rateios sem Tarefa no período (02/12/2026, pedido do Adão: o aviso da aba Linhas): os custos dos centros
    // de obra sem tarefa com linha na coluna (a tarefa vazia, o lançamento sem documento e a tarefa sem linha), pelas origens gravadas.
    const comps = p.meses.flatMap((m) => (m.competenciaId ? [m.competenciaId] : []));
    const prisma = getPrismaClient();
    const [semTarefa, comOrigem] = await Promise.all([
      prisma.resultadoLinhaOrigem.aggregate({ where: { competenciaId: { in: comps }, linhaId: l.id, nivel: "SEM_TAREFA" }, _sum: { valor: true } }),
      prisma.resultadoLinhaOrigem.groupBy({ by: ["competenciaId"], where: { competenciaId: { in: comps } } }),
    ]);
    const temOrigem = new Set(comOrigem.map((x) => x.competenciaId));
    return {
      ano,
      ate: p.ultimo,
      meses: p.meses.map(({ mes, rotulo, apurado }) => ({ mes, rotulo, apurado })),
      // O extrato de cada valor no recorte do usuário (02/12/2026, pedido do Adão: a aba visível a todos, os extratos recortados): o item que ele
      // consulta, como no Consolidado (o departamento dele; o Coordenador, nos centros dele; as informações sensíveis); os totais abrem com só os
      // movimentos do recorte. Os volumes não abrem.
      linhas: montar(est.filter((x) => s.has(x.codigo)), l.unidade as 1 | 2 | 3, p.meses.map((m) => m.apurado), valores, bases, ACESSO_TOTAL, outras).map((x) => {
        const e = est.find((y) => y.codigo === x.codigo);
        // Também nos rateios (07/12/2026: a aba Rateios por Linha das Premissas do Realizado por Obra, com o extrato só do rateado).
        return { ...x, podeDetalhar: !x.volume && (x.tipo !== "ITEM" || (!!e && itemNoRecorte(acesso, e))) };
      }),
      linha: l,
      semLinhas: p.semLinhas,
      rateioSemTarefa: Number(semTarefa._sum.valor ?? 0),
      // Os meses gravados antes das origens (02/12/2026): sem o extrato e fora do total, até a etapa Linhas deles ser gravada de novo.
      mesesSemExtrato: p.meses.filter((m) => m.competenciaId && !temOrigem.has(m.competenciaId)).map((m) => m.rotulo),
    };
  },

  /**
   * O extrato de um valor das linhas (02/12/2026, pedido do Adão): os grupos de lançamentos (a conta, o centro de custo e a filial do
   * balancete) ou a Receita Prévia que formaram o valor de um item da DRE — ou de um total, pelos itens dele — numa linha e num mês, com o
   * passo de cada um (a Tarefa, a Regra do Centro, o Rateio sem Tarefa, a Regra da Conta, o Volume da Unidade). São as origens gravadas
   * com as linhas, congeladas com o fechamento. `rateios` (07/12/2026: a aba Rateios por Linha das Premissas do Realizado por Obra): só o
   * que a linha divide entre as obras, sem a parte que foi direto a elas (a tarefa dos centros de obra), como o rateado da aba.
   */
  async extrato(ano: number, mes: number, linhaId: string, codigo: string, unidades: number[], acesso: Acesso = ACESSO_TOTAL, rateios = false) {
    const prisma = getPrismaClient();
    const doCadastro = (await linhasDoNegocio()).find((x) => x.id === linhaId && unidades.includes(x.unidade));
    if (!doCadastro) throw new RegraLinhasError(404, "A linha não existe ou não é de uma unidade que o seu perfil lê.");
    const c = await prisma.competencia.findUnique({ where: { ano_mes: { ano, mes } }, select: { id: true } });
    if (!c) throw new RegraLinhasError(404, `A competência ${rotulo(ano, mes)} não existe.`);
    // Uma linha agrupada dos Custos de Serviços (07/12/2026, pedido do Adão: o CS e as receitas de serviços): os itens das de origem
    // somados (cada movimento leva o item dele, para o Balancete).
    const procurados = codigosDeOrigem(codigo) ?? [codigo];
    // Os itens de um total pela expressão dele, com o fator de cada um (07/12/2026); o item, ele mesmo.
    const porCodigo = new Map((await estruturaDaDRE()).map((l) => [l.codigo, l]));
    const fatores = new Map<string, number>();
    for (const x of procurados) for (const [item, f] of itensDoTotal(x, porCodigo)) fatores.set(item, (fatores.get(item) ?? 0) + f);
    const itens = await prisma.linhaDRE.findMany({
      where: { tipo: "ITEM", OR: [...(fatores.size ? [{ codigo: { in: [...fatores.keys()] } }] : []), ...procurados.flatMap((x) => [{ codigo: x }, { codigo: { startsWith: `${x}.` } }])] },
      select: { id: true, codigo: true, descricao: true, grupoSigla: true, atribuicaoSigla: true },
    });
    const doItem = new Map(itens.map((i) => [i.id, i]));
    const fatorDo = (linhaDREId: string) => fatores.get(doItem.get(linhaDREId)?.codigo ?? "") ?? 1;
    const [todas, gravadoPorItem, temOrigem] = await Promise.all([
      prisma.resultadoLinhaOrigem.findMany({ where: { competenciaId: c.id, linhaId, linhaDREId: { in: itens.map((i) => i.id) } } }),
      prisma.resultadoLinha.groupBy({ by: ["linhaDREId"], where: { competenciaId: c.id, linhaId, linhaDREId: { in: itens.map((i) => i.id) } }, _sum: { valor: true, naObra: true } }),
      prisma.resultadoLinhaOrigem.count({ where: { competenciaId: c.id } }),
    ]);
    // O gravado na linha (nos rateios, sem a parte direta nas obras: o valor da aba Rateios por Linha), com o fator de cada item.
    const gravado = gravadoPorItem.reduce((t, g) => t + fatorDo(g.linhaDREId) * (Number(g._sum.valor ?? 0) - (rateios ? Number(g._sum.naObra ?? 0) : 0)), 0);
    // Nos rateios, sem as partes diretas nas obras: as marcadas (gravadas desde 07/12/2026) ou, nas gravadas antes, as da tarefa de um centro
    // de obra (pelo centro do balancete).
    const naObra = (o: (typeof todas)[number]) => o.naObra ?? (o.nivel === "TAREFA" && !!o.codigoCentro && ehCentroDeObra(o.codigoCentro));
    const origens = rateios ? todas.filter((o) => !naObra(o)) : todas;
    const reduzidos = [...new Set(origens.flatMap((o) => (o.reduzido ? [o.reduzido] : [])))];
    const codigos = [...new Set(origens.flatMap((o) => (o.codigoCentro ? [o.codigoCentro] : [])))];
    const [contas, centros, obras] = await Promise.all([
      prisma.contaResultado.findMany({ where: { reduzido: { in: reduzidos } }, select: { reduzido: true, descricao: true } }),
      prisma.centroCusto.findMany({ where: { codigoRM: { in: codigos } }, select: { codigoRM: true, nomeControladoria: true, nomeRM: true } }),
      prisma.obra.findMany({ select: { codigo: true, nome: true } }),
    ]);
    const conta = new Map(contas.map((x) => [x.reduzido, x.descricao]));
    const centro = new Map(centros.map((x) => [x.codigoRM, x.nomeControladoria ?? x.nomeRM]));
    const obraDoNumero = new Map(obras.map((o) => [numeroDaObra(o.codigo), o.nome]));
    const nomeDoCentro = (codigoCentro: string | null) => {
      if (!codigoCentro) return null;
      const nome = centro.get(codigoCentro) ?? (/^1\.9[89]\./.test(codigoCentro) ? obraDoNumero.get(numeroDaObra(codigoCentro)) : null);
      return nome ? `${codigoCentro} ${nome}` : codigoCentro;
    };
    // O recorte do usuário (02/12/2026, pedido do Adão): só os movimentos dos itens que ele consulta (o departamento dele, as informações
    // sensíveis) e, no recorte por centro de custo, só os dos centros dele.
    const comRecorte = acesso.recorteDepartamento || acesso.recorteCentro || !acesso.informacoesSensiveis;
    const centrosDele = acesso.recorteCentro
      ? new Set((await prisma.centroCusto.findMany({ where: { id: { in: acesso.centros } }, select: { codigoRM: true } })).flatMap((x) => (x.codigoRM ? [x.codigoRM] : [])))
      : null;
    const noRecorte = (o: (typeof origens)[number]) => {
      const item = doItem.get(o.linhaDREId);
      if (!item || !itemNoRecorte(acesso, item)) return false;
      return !centrosDele || podeVerMovimentos(acesso, item) || (!!o.codigoCentro && centrosDele.has(o.codigoCentro));
    };
    const vistas = comRecorte ? origens.filter(noRecorte) : origens;
    const linhas = vistas
      .map((o) => ({
        item: doItem.get(o.linhaDREId)?.descricao ?? "",
        // O que o Balancete do movimento pede (02/12/2026): o item da DRE, a conta do balancete, o centro e a filial.
        codigoDoItem: doItem.get(o.linhaDREId)?.codigo ?? codigo,
        reduzido: o.reduzido,
        descricaoDaConta: o.reduzido ? (conta.get(o.reduzido) ?? "") : null,
        codigoCentro: o.codigoCentro,
        nomeDoCentro: o.codigoCentro ? (centro.get(o.codigoCentro) ?? null) : null,
        passo: o.nivel,
        rotuloDoPasso: ROTULO_DO_NIVEL[o.nivel as Nivel] ?? o.nivel,
        conta: o.reduzido ? `${o.reduzido} ${conta.get(o.reduzido) ?? ""}`.trim() : o.nivel === "RECEITA" || o.nivel === "UNIDADE" ? "Receita Prévia" : null,
        centro: nomeDoCentro(o.codigoCentro),
        filial: o.filial,
        tarefas: o.tarefas,
        valor: fatorDo(o.linhaDREId) * Number(o.valor),
      }))
      .sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor));
    const total = linhas.reduce((t, x) => t + x.valor, 0);
    // As receitas das linhas de Serviços (08/12/2026, pedido do Adão): a memória das medições da Vedação e das complementares e o saldo da
    // Montagem, no lugar das linhas "Receita Prévia". Só com todos os movimentos à vista (sem o recorte) e fora dos rateios.
    const receitaDeServicos =
      !rateios && vistas.length === origens.length
        ? await receitaDasLinhasDeServicos({ ano, mes, competenciaId: c.id, linha: doCadastro, itens, fatorDo, vistas, porCodigo, acesso })
        : null;
    return {
      linha: descricaoDaLinha(doCadastro),
      competencia: rotulo(ano, mes),
      codigo,
      linhas,
      total,
      rateioSemTarefa: linhas.filter((x) => x.passo === "SEM_TAREFA").reduce((t, x) => t + x.valor, 0),
      gravado,
      // A competência gravada antes das origens (02/12/2026): sem o extrato até a etapa Linhas dela ser gravada de novo.
      semExtrato: temOrigem === 0,
      // Fora do recorte do usuário ficaram movimentos (o total é só o dos que ele vê).
      recortado: vistas.length < origens.length,
      unidade: doCadastro.unidade,
      receitaDeServicos,
    };
  },

  /**
   * A etapa Linhas do Fechamento Mensal: a conferência do mês gravado — a Margem de Contribuição da DRE de cada unidade
   * contra a soma das linhas, a Sem Linha, de que passo veio cada valor, os documentos e os avisos — e a receita líquida e
   * a margem de cada linha.
   */
  async doMes(ano: number, mes: number) {
    const prisma = getPrismaClient();
    const c = await prisma.competencia.findUnique({ where: { ano_mes: { ano, mes } }, select: { id: true, status: true, apuradaEm: true, apuracaoLinhas: true } });
    if (!c) throw new RegraLinhasError(404, `A competência ${rotulo(ano, mes)} não existe.`);
    const resumo = c.apuracaoLinhas as ApuracaoLinhas | null;
    // A competência fechada sem as linhas, ou com elas e sem as obras (03/11/2026), grava aqui o que falta.
    const situacao = {
      status: c.status,
      apurada: c.apuradaEm !== null,
      gravadaEm: resumo?.gravadaEm ?? null,
      obrasGravadasEm: resumo?.obras?.gravadasEm ?? null,
      podeGravar: c.status === "FECHADA" && !resumo?.obras,
    };
    if (!resumo) return { situacao, unidades: [], niveis: [], documentos: null, avisos: [], obras: null, linhas: [] };
    const [linhas, est, g] = await Promise.all([linhasDoNegocio(), estruturaDaDRE(), gravados([c.id])]);
    const gravado = g.get(c.id)!;
    const s = escopo(est, DO_RESULTADO);
    const totais = new Map([...gravado.valores.keys()].map((k) => [k, itensDaLinha(gravado, k, est, s)]));
    const soma = (xs: number[]) => arredonda(xs.reduce((a, b) => a + b, 0));
    return {
      situacao,
      unidades: [1, 2, 3].map((u) => ({
        unidade: u,
        nome: nomeDaUnidade(u),
        mcDaDRE: arredonda(resumo.mcDaDRE[u] ?? 0),
        mcDasLinhas: soma([...linhas.filter((l) => l.unidade === u).map((l) => l.id), semLinha(u)].map((k) => totais.get(k)?.get(MC) ?? 0)),
        semLinha: soma([...(gravado.valores.get(semLinha(u)) ?? [])].filter(([cod]) => ehCusto(cod, est) || prefixo(cod) === "ROB").map(([, v]) => v)),
      })),
      niveis: (Object.keys(ROTULO_DO_NIVEL) as Nivel[])
        .map((nivel) => ({ nivel, rotulo: ROTULO_DO_NIVEL[nivel], porUnidade: [1, 2, 3].map((u) => arredonda(resumo.niveis[u]?.[nivel] ?? 0)) }))
        .filter((x) => x.porUnidade.some((v) => Math.abs(v) >= 0.005)),
      documentos: resumo.documentos,
      avisos: resumo.avisos,
      obras: resumo.obras ?? null,
      linhas: linhas
        .filter((l) => l.ativo || totais.has(l.id))
        .map((l) => ({ ...descricaoDaLinha(l), receitaLiquida: totais.get(l.id)?.get(ROL) ?? null, mc: totais.get(l.id)?.get(MC) ?? null })),
    };
  },

  /**
   * Grava as linhas e as obras de uma competência fechada antes da etapa Linhas (26/10/2026), com a Alocação nas Linhas e as
   * tarefas de hoje; na fechada com as linhas e sem as obras (03/11/2026, o Realizado por Obra), só as obras, com as linhas
   * gravadas como estão. Uma vez só: depois, mudam como o resto do mês, reabrindo e reapurando.
   */
  async gravarFechada(ano: number, mes: number, usuarioId: string) {
    const c = await getPrismaClient().competencia.findUnique({ where: { ano_mes: { ano, mes } }, select: { id: true, status: true, apuracaoLinhas: true } });
    if (!c) throw new RegraLinhasError(404, `A competência ${rotulo(ano, mes)} não existe.`);
    if (c.status !== "FECHADA") throw new RegraLinhasError(409, `A competência ${rotulo(ano, mes)} está aberta: as linhas dela são gravadas na apuração.`);
    const anterior = c.apuracaoLinhas as ApuracaoLinhas | null;
    if (anterior?.obras) throw new RegraLinhasError(409, `As linhas e as obras de ${rotulo(ano, mes)} já estão gravadas: para refazê-las, reabra a competência e apure de novo.`);
    const soObras = anterior !== null;
    const r = await this.apurar(c.id, soObras);
    await auditar({
      usuarioId,
      acao: "APURACAO",
      entidade: "competencia",
      entidadeId: c.id,
      metadados: {
        competencia: rotulo(ano, mes),
        resultado: soObras ? "obras gravadas na competência fechada" : "linhas e obras gravadas na competência fechada",
        etapas: ["linhas"],
        ...(soObras ? {} : { registros: r.registros, semLinha: r.semLinha, semTarefa: r.semTarefa, divergencias: r.divergencias }),
        obras: r.obras.obras,
        semObra: r.obras.semObra,
      },
    });
    return this.doMes(ano, mes);
  },
};
