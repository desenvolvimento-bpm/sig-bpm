import { getPrismaClient } from "../../config/prisma.js";
import { chaveDoMesDoAcompanhamento, contestacaoDaParte, ehDosItensContestados, noAcompanhamentoDosGastos } from "../../lib/acompanhamentoDosGastos.js";
import { comExercicio } from "../../lib/exercicio.js";
import { ESTILO, gerarXlsx, type AbaEscrita, type Celula } from "../../lib/xlsxEscrita.js";
import type { Acesso } from "../acesso/acesso.js";
import { MENSAGEM_SENSIVEL, podeVerCentro, podeVerLinhaNoCentro, podeVerMovimentos, podeVerSensiveis } from "../acesso/recorteDepartamento.js";
import { estrutura, grupoDoCentro } from "../dre/dreService.js";
import { atribuicoesDoCentro, prefixoDaAtribuicao } from "../dre/recorteCentros.js";
import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { deveriaTerCentro, grupoSemCentro, nomeDoGrupoSemCentro, veSemCentros, type GrupoSemCentro } from "../dre/semCentroService.js";
import { anoMesDe } from "./buscaDosGastos.js";

/**
 * O Acompanhamento dos Gastos (21/12/2026, pedido do Adão): os meses buscados no RM e o Exportar (o extrato de um valor, o Cubo Contábil e
 * os itens: extratoDoAcompanhamento). As abas (Departamentos e Centros de Custo) são as dos
 * Resultados Empresariais, calculadas no mês do acompanhamento (noMesDoAcompanhamento).
 */

export class AcompanhamentoGastosError extends Error {
  constructor(
    readonly status: 400 | 403 | 404,
    message: string,
  ) {
    super(message);
  }
}

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const doisDigitos = (n: number) => String(n).padStart(2, "0");
const dataHora = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const data = (d: Date | null) => (d ? `${doisDigitos(d.getUTCDate())}/${doisDigitos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}` : "");

export function validarPeriodo(ano: number, mes: number) {
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) throw new AcompanhamentoGastosError(400, "Exercício inválido.");
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new AcompanhamentoGastosError(400, "Competência inválida.");
}

/** Os meses buscados no RM, do mais recente ao mais antigo: o último dia coberto, os movimentos e o erro da última busca que falhou. */
export async function mesesBuscados() {
  const bs = await getPrismaClient().acompanhamentoGastoBusca.findMany({ orderBy: { anoMes: "desc" } });
  return bs.map((b) => ({
    ano: Number(b.anoMes.slice(0, 4)),
    mes: Number(b.anoMes.slice(5, 7)),
    buscadoEm: b.buscadoEm?.toISOString() ?? null,
    ateDia: b.ateDia,
    movimentos: b.movimentos,
    erro: b.erro,
    erroEm: b.erroEm?.toISOString() ?? null,
  }));
}

/** Roda `fn` no mês do acompanhamento (a chave do mês no lugar da competência) e no exercício dele; recusa o mês ainda não buscado. */
export async function noMesDoAcompanhamento<T>(ano: number, mes: number, fn: () => Promise<T>): Promise<T> {
  validarPeriodo(ano, mes);
  const b = await getPrismaClient().acompanhamentoGastoBusca.findUnique({ where: { anoMes: anoMesDe(ano, mes) }, select: { buscadoEm: true } });
  if (!b?.buscadoEm) throw new AcompanhamentoGastosError(404, `${MESES[mes - 1]}/${ano} ainda não foi buscado no RM.`);
  return noAcompanhamentoDosGastos(ano, mes, () => comExercicio(ano, fn));
}

// ------------------------------------------------------------------------------------------------------------------ Extrato

/**
 * O alvo do extrato: um grupo de centros (o Nome da Controladoria; `soDoCentro`: só as atribuições que os centros mostram, como a linha
 * do grupo na aba Departamentos), um agrupador sem centro ou todos os movimentos (um total da aba Departamentos).
 */
export type AlvoDoExtrato = { grupo: string; soDoCentro?: boolean } | { semCentro: GrupoSemCentro } | { todos: true };

type Movimento = {
  id: string;
  filial: number;
  centroCustoId: string | null;
  contaResultadoId: string;
  linhaDREId: string | null;
  valorMovimento: { toString(): string };
  codigoCentroCusto: string | null;
  nomeCentroCusto: string | null;
  cliForn: string | null;
  emissao: Date | null;
  historico: string | null;
  idMovimento: string | null;
  validacao: string;
};

/** Os movimentos do mês (os diretos e as partes) com a linha, o centro e a conta, para o extrato e o Exportar. */
async function movimentosDoMes(ano: number, mes: number) {
  const prisma = getPrismaClient();
  const competenciaId = chaveDoMesDoAcompanhamento(ano, mes);
  const selecao = {
    id: true,
    filial: true,
    centroCustoId: true,
    contaResultadoId: true,
    linhaDREId: true,
    valorMovimento: true,
    codigoCentroCusto: true,
    nomeCentroCusto: true,
    cliForn: true,
    emissao: true,
    historico: true,
    idMovimento: true,
    validacao: true,
    redistribuicaoId: true,
    reclassificacaoItemId: true,
    reclassificacaoContestacaoId: true,
  } as const;
  const [movimentos, partes, linhas] = await Promise.all([
    prisma.acompanhamentoGastoMovimento.findMany({ where: { competenciaId }, select: selecao }),
    prisma.acompanhamentoGastoParte.findMany({ where: { competenciaId } }),
    estrutura(),
  ]);
  const porId = new Map(movimentos.map((m) => [m.id, m]));
  // Os divididos pelas partes (cada uma na linha e no centro dela); os outros, como estão.
  const todos: Array<Movimento & { parte: string | null; contestavel: boolean; deUmaParte: boolean }> = [
    ...movimentos
      .filter((m) => !m.redistribuicaoId && !m.reclassificacaoItemId)
      .map((m) => ({ ...m, parte: null, contestavel: !m.reclassificacaoContestacaoId, deUmaParte: false })),
    ...partes.flatMap((p) => {
      const m = porId.get(p.lancamentoContabilId);
      if (!m) return [];
      const pct = `${(Number(p.percentual) * (Number(p.percentual) <= 1 ? 100 : 1)).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
      return [
        {
          ...m,
          centroCustoId: p.centroCustoId,
          linhaDREId: p.linhaDREId,
          valorMovimento: p.valorMovimento,
          parte: `${p.redistribuicaoId ? "Redistribuição" : ehDosItensContestados(p.reclassificacaoItemId) ? (contestacaoDaParte(p.reclassificacaoItemId) ? "Itens contestados" : "Resto dos itens contestados") : "Reclassificação por Item"}: ${pct}`,
          contestavel: false,
          deUmaParte: true,
        },
      ];
    }),
  ];
  const [centros, contas] = await Promise.all([
    prisma.centroCusto.findMany({
      where: { id: { in: [...new Set(todos.flatMap((m) => (m.centroCustoId ? [m.centroCustoId] : [])))] } },
      select: { id: true, codigoRM: true, nomeRM: true, nomeControladoria: true, departamento: true },
    }),
    prisma.contaResultado.findMany({ where: { id: { in: [...new Set(todos.map((m) => m.contaResultadoId))] } }, select: { id: true, reduzido: true, descricao: true } }),
  ]);
  return { todos, linhas, centroPorId: new Map(centros.map((c) => [c.id, c])), contaPorId: new Map(contas.map((c) => [c.id, c])) };
}

// ------------------------------------------------------------------------------------------------------------------ Exportar

/** Uma linha de uma aba (o formato dos Resultados): o valor do mês e, com a comparação, o do cenário no mês. */
type LinhaDaAba = {
  codigo: string;
  tipo: string;
  descricao: string;
  meses: Array<{ valor: number | null }>;
  orcado?: { mes: { valor: number | null } } | null;
  prova?: Record<string, { mes: { valor: number | null } }>;
};
export type DadosDaAba = { linhas: LinhaDaAba[]; rotuloComparado?: string | null; prova?: Array<{ marcacao: string; rotulo: string; cenario: string }> };

const atingimento = (r: number | null, c: number | null) => (r === null || c === null || c === 0 ? null : r / c - 1);

/** A aba da tabela da tela no Excel: a descrição, o mês e, com a comparação, o comparado, a diferença e o atingimento (ou os cenários da PROVA). */
function abaDaTabela(nome: string, titulo: string, dados: DadosDaAba, periodo: string, geracao: string): AbaEscrita {
  const prova = dados.prova ?? [];
  const comPadrao = !prova.length && dados.linhas.some((l) => l.orcado);
  const cabecalho: Celula[] = [
    { valor: "Descrição", estilo: ESTILO.cabecalho },
    { valor: periodo, estilo: ESTILO.cabecalhoDireita },
    ...(comPadrao
      ? [
          { valor: dados.rotuloComparado ?? "Comparado", estilo: ESTILO.cabecalhoDireita },
          { valor: "Diferença", estilo: ESTILO.cabecalhoDireita },
          { valor: "Atingimento", estilo: ESTILO.cabecalhoDireita },
        ]
      : prova.map((c) => ({ valor: `${c.rotulo} (${c.cenario})`, estilo: ESTILO.cabecalhoDireita }))),
  ];
  const linhas: Celula[][] = [[{ valor: titulo, estilo: ESTILO.titulo }], [{ valor: geracao, estilo: ESTILO.informacao }], [], cabecalho];
  for (const l of dados.linhas) {
    if (l.tipo === "SECAO") continue;
    const total = l.tipo !== "ITEM";
    const moeda = total ? ESTILO.destaqueMoeda : ESTILO.itemMoeda;
    const valor = l.meses[0]?.valor ?? null;
    const comparado = l.orcado?.mes?.valor ?? null;
    linhas.push([
      { valor: l.descricao, estilo: total ? ESTILO.destaque : ESTILO.item },
      { valor, estilo: moeda },
      ...(comPadrao
        ? [
            { valor: comparado, estilo: moeda },
            { valor: valor === null || comparado === null ? null : valor - comparado, estilo: moeda },
            { valor: atingimento(valor, comparado), estilo: total ? ESTILO.destaquePercentual : ESTILO.itemPercentualDuasCasas },
          ]
        : prova.map((c) => ({ valor: l.prova?.[c.marcacao]?.mes?.valor ?? null, estilo: moeda }))),
    ]);
  }
  return { nome, larguras: [60, 18, ...(comPadrao ? [18, 18, 14] : prova.map(() => 22))], linhas, linhaCabecalho: 4, congelarPrimeiraColuna: true };
}

/** A aba dos movimentos do mês no recorte do usuário (sem as contas sensíveis, sem o acesso a elas). */
async function abaDosMovimentos(ano: number, mes: number, acesso: Acesso, geracao: string): Promise<AbaEscrita> {
  const { todos, linhas, centroPorId, contaPorId } = await movimentosDoMes(ano, mes);
  const porId = new Map(linhas.map((l) => [l.id, l]));
  const visiveis = todos.filter((m) => {
    const l = m.linhaDREId ? porId.get(m.linhaDREId) : undefined;
    if (l && !podeVerSensiveis(acesso, l)) return false;
    if (m.centroCustoId) {
      const c = centroPorId.get(m.centroCustoId);
      return !!c && podeVerCentro(acesso, c) && (!l || podeVerLinhaNoCentro(acesso, l));
    }
    return veSemCentros(acesso) && (!l || podeVerMovimentos(acesso, l));
  });
  const cabecalho = ["Filial", "ID", "Emissão", "Cliente ou Fornecedor", "Histórico", "Conta", "Descrição da Conta", "Código do Centro", "Centro de Custo", "Agrupamento", "Linha da DRE", "Valor", "Situação", "Parte"];
  const linhasDaAba: Celula[][] = [
    [{ valor: `Acompanhamento dos Gastos · Movimentos de ${MESES[mes - 1]}/${ano}`, estilo: ESTILO.titulo }],
    [{ valor: geracao, estilo: ESTILO.informacao }],
    [],
    cabecalho.map((c) => ({ valor: c, estilo: c === "Valor" ? ESTILO.cabecalhoDireita : ESTILO.cabecalho })),
  ];
  const ordenados = [...visiveis].sort((a, b) => (a.codigoCentroCusto ?? "").localeCompare(b.codigoCentroCusto ?? "") || (a.idMovimento ?? "").localeCompare(b.idMovimento ?? ""));
  for (const m of ordenados) {
    const c = m.centroCustoId ? centroPorId.get(m.centroCustoId) : undefined;
    const conta = contaPorId.get(m.contaResultadoId);
    const l = m.linhaDREId ? porId.get(m.linhaDREId) : undefined;
    linhasDaAba.push([
      { valor: m.filial, estilo: ESTILO.item },
      { valor: m.idMovimento ?? "", estilo: ESTILO.item },
      { valor: data(m.emissao), estilo: ESTILO.item },
      { valor: m.cliForn ?? "", estilo: ESTILO.item },
      { valor: m.historico ?? "", estilo: ESTILO.item },
      { valor: conta?.reduzido ?? "", estilo: ESTILO.item },
      { valor: conta?.descricao ?? "", estilo: ESTILO.item },
      { valor: c?.codigoRM ?? m.codigoCentroCusto ?? "", estilo: ESTILO.item },
      { valor: c?.nomeRM ?? m.nomeCentroCusto ?? "", estilo: ESTILO.item },
      { valor: c ? grupoDoCentro(c) : l ? `S/ Centro de Custo · ${nomeDoGrupoSemCentro(grupoSemCentro(l.codigo, m.filial) ?? "")}` : "", estilo: ESTILO.item },
      { valor: l?.descricao ?? "", estilo: ESTILO.item },
      { valor: Number(m.valorMovimento.toString()), estilo: ESTILO.itemMoeda },
      { valor: m.validacao === "OK" ? "" : m.validacao, estilo: ESTILO.item },
      { valor: m.parte ?? "", estilo: ESTILO.item },
    ]);
  }
  return { nome: "Movimentos do Mês", larguras: [8, 12, 12, 36, 48, 10, 36, 16, 36, 32, 40, 16, 22, 30], linhas: linhasDaAba, linhaCabecalho: 4, paisagem: true };
}

/**
 * O Exportar (Excel): a aba da tela (`tabela`: o nome, o título e os dados que a tela mostra, calculados pelo controlador no mês do
 * acompanhamento) e, com `movimentos`, os movimentos do mês no recorte do usuário.
 */
export async function exportar(ano: number, mes: number, tabela: { nome: string; titulo: string; dados: DadosDaAba } | null, movimentos: boolean, usuarioNome: string, acesso: Acesso) {
  return noMesDoAcompanhamento(ano, mes, async () => {
    const b = await getPrismaClient().acompanhamentoGastoBusca.findUniqueOrThrow({ where: { anoMes: anoMesDe(ano, mes) } });
    const periodo = `${MESES[mes - 1]}/${ano}`;
    const geracao = `Gerado em ${dataHora(new Date())} por ${usuarioNome} · SIG BPM · os gastos do RM de 01 a ${doisDigitos(b.ateDia ?? 1)}/${doisDigitos(mes)}/${ano}, buscados em ${b.buscadoEm ? dataHora(b.buscadoEm) : "—"}`;
    const abas: AbaEscrita[] = [];
    if (tabela) abas.push(abaDaTabela(tabela.nome.slice(0, 31), `Acompanhamento dos Gastos · ${tabela.titulo} · ${periodo}`, tabela.dados, periodo, geracao));
    if (movimentos) abas.push(await abaDosMovimentos(ano, mes, acesso, geracao));
    if (!abas.length) throw new AcompanhamentoGastosError(400, "Escolha o que exportar.");
    const nomeArquivo = `Acompanhamento dos Gastos ${ano}-${doisDigitos(mes)}${tabela ? ` - ${tabela.titulo}` : " - Movimentos"}.xlsx`.replace(/[\\/:*?"<>|]/g, "-");
    return { conteudo: gerarXlsx(abas, "Acompanhamento dos Gastos"), nomeArquivo, tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  });
}
