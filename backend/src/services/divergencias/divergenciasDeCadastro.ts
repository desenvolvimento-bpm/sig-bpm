import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { comExercicio } from "../../lib/exercicio.js";
import { plural } from "../../utils/plural.js";
import { nomeDaTarefa } from "../cadastros/edicao/definicoesTarefasEProdutos.js";
import { ehCentroDeObra } from "../classificacao/centrosObra.js";
import { chaveDoProduto } from "../importacoes/plannix/fontesPlannix.js";
import type { RejeicaoLista } from "../importacoes/listas/leituraListas.js";

/**
 * As divergências dos itens do mês fora dos Cadastros Gerais (18/12/2026, pedido do Adão: "Nos fechamentos mensais, inclua Divergências
 * para Centros de Custo, Tarefas e Produtos sem classificação no SIG"), na etapa Divergências da competência:
 * - Centro sem Classificação: o centro de custo dos lançamentos do Cubo Contábil que não está em Cadastros Gerais › Contábil › Centros de
 *   Custo (a validação CENTRO_NAO_CADASTRADO da classificação; os centros de obra, 1.98 e 1.99, não são do cadastro). Um por centro, com
 *   a soma dos lançamentos;
 * - Tarefa sem Classificação: a tarefa das requisições e das notas fiscais dos centros de obra (os únicos movimentos que pedem tarefa)
 *   que não está em Cadastros Gerais › Controladoria › Tarefas do exercício da competência. Uma por tarefa (sem diferença de maiúsculas
 *   e espaços), com o valor dos documentos;
 * - Produto sem Classificação: o produto das peças que a busca do Plannix recusou por estar fora de Cadastros Gerais › Controladoria ›
 *   Produtos (as listas Projetos, Produção, Expedição e Montagem em vigor). Um por produto, com o volume das peças recusadas (m³).
 * São refeitas a cada classificação (a importação do Cubo, a reclassificação e o início da apuração) e ao fim de cada importação das
 * requisições, das notas fiscais e das listas: a aberta que não aparece mais (o item entrou no cadastro e foi reclassificado ou
 * reapurado, ou a importação foi refeita) fica resolvida; a de valor novo é atualizada; a justificada com o mesmo valor não se repete.
 * A competência fechada não muda.
 */

export const TIPOS_SEM_CLASSIFICACAO = ["CENTRO_SEM_CLASSIFICACAO", "TAREFA_SEM_CLASSIFICACAO", "PRODUTO_SEM_CLASSIFICACAO"] as const;
type TipoSemClassificacao = (typeof TIPOS_SEM_CLASSIFICACAO)[number];

const Decimal = Prisma.Decimal;
/** Menos que isto não muda o valor (centavos, ou o milésimo de m³). */
const MINIMO = 0.0005;
const LISTAS_DO_PLANNIX = ["PROJETO", "PRODUCAO", "EXPEDICAO", "MONTAGEM"] as const;
const NOME_DA_LISTA: Record<(typeof LISTAS_DO_PLANNIX)[number], string> = { PROJETO: "Projetos", PRODUCAO: "Produção", EXPEDICAO: "Expedição", MONTAGEM: "Montagem" };
const RECUSA_DO_PRODUTO = /^O produto "(.*)" não está em Cadastros Gerais › Controladoria › Produtos/;
const inteiro = (n: number) => n.toLocaleString("pt-BR");
const m3 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** Uma divergência do mês, como a sincronização a compara: a chave (o tipo e o item) e o que se grava. */
export type ItemSemClassificacao = {
  tipo: TipoSemClassificacao;
  /** O item: o código do centro, o nome da tarefa ou a chave do produto. */
  item: string;
  importacaoId: string;
  descricao: string;
  valor: number;
  codigoCentroCusto?: string | null;
  filial?: number | null;
};

/** O item de uma divergência gravada: o centro pelo código; a tarefa e o produto pelo início da descrição. */
export function itemDaDivergencia(d: { tipo: string; codigoCentroCusto: string | null; descricao: string | null }): string {
  if (d.tipo === "CENTRO_SEM_CLASSIFICACAO") return d.codigoCentroCusto ?? "";
  if (d.tipo === "TAREFA_SEM_CLASSIFICACAO") return /^Tarefa (.+?) fora de Cadastros Gerais/.exec(d.descricao ?? "")?.[1] ?? "";
  return chaveDoProduto(/^Produto (.+?) fora de Cadastros Gerais/.exec(d.descricao ?? "")?.[1] ?? "");
}

// ------------------------------------------------------------------------------------------------------------- os itens
/** Os centros dos lançamentos fora do cadastro, um por código, com a soma. Pura, para os testes. */
export function centrosSemClassificacao(lancamentos: Array<{ codigoCentroCusto: string | null; nomeCentroCusto: string | null; filial: number; valorMovimento: number; importacaoId: string }>): ItemSemClassificacao[] {
  const porCentro = new Map<string, { nome: string | null; filiais: Set<number>; valor: number; n: number; importacaoId: string }>();
  for (const l of lancamentos) {
    const codigo = (l.codigoCentroCusto ?? "").trim();
    if (!codigo || ehCentroDeObra(codigo)) continue;
    const c = porCentro.get(codigo) ?? { nome: l.nomeCentroCusto?.trim() || null, filiais: new Set<number>(), valor: 0, n: 0, importacaoId: l.importacaoId };
    c.filiais.add(l.filial);
    c.valor += l.valorMovimento;
    c.n++;
    porCentro.set(codigo, c);
  }
  return [...porCentro].map(([codigo, c]) => ({
    tipo: "CENTRO_SEM_CLASSIFICACAO",
    item: codigo,
    importacaoId: c.importacaoId,
    codigoCentroCusto: codigo,
    filial: c.filiais.size === 1 ? [...c.filiais][0] : null,
    descricao: `Centro de custo ${codigo}${c.nome ? ` ${c.nome}` : ""} fora de Cadastros Gerais › Contábil › Centros de Custo: ${inteiro(c.n)} ${plural(c.n, "lançamento", "lançamentos")} do Cubo Contábil sem classificação${c.filiais.size === 1 ? ` · Filial ${[...c.filiais][0]}` : ""}`,
    valor: c.valor,
  }));
}

/** As tarefas dos documentos dos centros de obra fora da aba Tarefas, uma por nome, com o valor. Pura, para os testes. */
export function tarefasSemClassificacao(
  documentos: Array<{ tipo: "REQUISICAO" | "NOTA"; codigoCentroCusto: string | null; nomeTarefa: string | null; valorTotal: number; importacaoId: string }>,
  cadastradas: ReadonlySet<string>,
): ItemSemClassificacao[] {
  const porTarefa = new Map<string, { requisicoes: number; notas: number; centros: Set<string>; valor: number; importacaoId: string }>();
  for (const d of documentos) {
    const centro = (d.codigoCentroCusto ?? "").trim();
    const tarefa = nomeDaTarefa(d.nomeTarefa ?? "");
    if (!tarefa || !centro || !ehCentroDeObra(centro) || cadastradas.has(tarefa)) continue;
    const t = porTarefa.get(tarefa) ?? { requisicoes: 0, notas: 0, centros: new Set<string>(), valor: 0, importacaoId: d.importacaoId };
    if (d.tipo === "REQUISICAO") t.requisicoes++;
    else t.notas++;
    t.centros.add(centro);
    t.valor += d.valorTotal;
    porTarefa.set(tarefa, t);
  }
  return [...porTarefa].map(([tarefa, t]) => {
    const docs = [t.requisicoes ? `${inteiro(t.requisicoes)} ${plural(t.requisicoes, "requisição", "requisições")}` : null, t.notas ? `${inteiro(t.notas)} ${plural(t.notas, "nota fiscal", "notas fiscais")}` : null].filter(Boolean).join(" e ");
    return {
      tipo: "TAREFA_SEM_CLASSIFICACAO" as const,
      item: tarefa,
      importacaoId: t.importacaoId,
      descricao: `Tarefa ${tarefa} fora de Cadastros Gerais › Controladoria › Tarefas: ${docs} em ${inteiro(t.centros.size)} ${plural(t.centros.size, "centro de obra", "centros de obra")}`,
      valor: t.valor,
    };
  });
}

/** Os produtos das peças recusadas nas importações do Plannix, um por produto, com o volume. Pura, para os testes. */
export function produtosSemClassificacao(importacoes: Array<{ id: string; tipo: string; rejeicoes: RejeicaoLista[] }>): ItemSemClassificacao[] {
  const porProduto = new Map<string, { nome: string; pecas: Map<string, number>; volume: number; importacaoId: string }>();
  for (const imp of importacoes) {
    for (const r of imp.rejeicoes) {
      if (r.codigo !== "LINHA_INVALIDA") continue;
      const nome = (r.produto ?? RECUSA_DO_PRODUTO.exec(r.mensagem ?? "")?.[1] ?? "").trim().replace(/\s+/g, " ").toUpperCase();
      if (r.produto === undefined && !RECUSA_DO_PRODUTO.test(r.mensagem ?? "")) continue;
      const chave = chaveDoProduto(nome) || "(SEM PRODUTO)";
      const p = porProduto.get(chave) ?? { nome: nome || "(sem produto)", pecas: new Map<string, number>(), volume: 0, importacaoId: imp.id };
      p.pecas.set(imp.tipo, (p.pecas.get(imp.tipo) ?? 0) + 1);
      const volume = Number(r.quantidade);
      if (Number.isFinite(volume)) p.volume += volume;
      porProduto.set(chave, p);
    }
  }
  return [...porProduto].map(([chave, p]) => {
    const n = [...p.pecas.values()].reduce((a, b) => a + b, 0);
    const porLista = LISTAS_DO_PLANNIX.filter((t) => p.pecas.has(t)).map((t) => `${NOME_DA_LISTA[t]} ${inteiro(p.pecas.get(t)!)}`).join(", ");
    return {
      tipo: "PRODUTO_SEM_CLASSIFICACAO" as const,
      item: chave,
      importacaoId: p.importacaoId,
      descricao: `Produto ${p.nome} fora de Cadastros Gerais › Controladoria › Produtos na busca do Plannix: ${inteiro(n)} ${plural(n, "peça recusada", "peças recusadas")} (${porLista}), ${m3(p.volume)} m³`,
      valor: p.volume,
    };
  });
}

// ------------------------------------------------------------------------------------------------------------ a sincronização
const RESOLUCAO: Record<TipoSemClassificacao, string> = {
  CENTRO_SEM_CLASSIFICACAO: "O centro de custo entrou no cadastro Centros de Custo, e a competência foi reclassificada (ou os lançamentos saíram).",
  TAREFA_SEM_CLASSIFICACAO: "A tarefa entrou em Cadastros Gerais › Controladoria › Tarefas (ou os documentos saíram).",
  PRODUTO_SEM_CLASSIFICACAO: "A busca do Plannix foi refeita sem as peças recusadas deste produto.",
};

/** Os itens de hoje da competência, no exercício dela. */
async function itensDoMes(competenciaId: string, ano: number): Promise<ItemSemClassificacao[]> {
  const prisma = getPrismaClient();
  const emVigor = { substituidaEm: null, comparacao: false } as const;
  const [lancamentos, requisicoes, notas, tarefas, plannix] = await Promise.all([
    prisma.lancamentoContabil.findMany({
      where: { competenciaId, validacao: "CENTRO_NAO_CADASTRADO" },
      select: { codigoCentroCusto: true, nomeCentroCusto: true, filial: true, valorMovimento: true, importacaoId: true },
    }),
    prisma.requisicaoItem.findMany({ where: { competenciaId, nomeTarefa: { not: null }, importacao: emVigor }, select: { codigoCentroCusto: true, nomeTarefa: true, valorTotal: true, importacaoId: true } }),
    prisma.notaFiscalItem.findMany({ where: { competenciaId, nomeTarefa: { not: null }, importacao: emVigor }, select: { codigoCentroCusto: true, nomeTarefa: true, valorTotal: true, importacaoId: true } }),
    comExercicio(ano, () => prisma.correspondenciaTarefa.findMany({ select: { tarefa: true }, distinct: ["tarefa"] })),
    prisma.importacao.findMany({ where: { competenciaId, tipo: { in: [...LISTAS_DO_PLANNIX] }, status: "CONCLUIDA", ...emVigor, linhasRejeitadas: { gt: 0 } }, select: { id: true, tipo: true, relatorioErros: true } }),
  ]);
  const cadastradas = new Set(tarefas.map((t) => nomeDaTarefa(t.tarefa)));
  return [
    ...centrosSemClassificacao(lancamentos.map((l) => ({ ...l, valorMovimento: Number(l.valorMovimento) }))),
    ...tarefasSemClassificacao(
      [...requisicoes.map((d) => ({ ...d, tipo: "REQUISICAO" as const, valorTotal: Number(d.valorTotal) })), ...notas.map((d) => ({ ...d, tipo: "NOTA" as const, valorTotal: Number(d.valorTotal) }))],
      cadastradas,
    ),
    ...produtosSemClassificacao(plannix.map((i) => ({ id: i.id, tipo: i.tipo, rejeicoes: Array.isArray(i.relatorioErros) ? (i.relatorioErros as unknown as RejeicaoLista[]) : [] }))),
  ];
}

/** O valor como se grava: os reais com duas casas; o volume do produto, em m³, com três. */
const valorGravado = (i: ItemSemClassificacao) => new Decimal(i.valor.toFixed(i.tipo === "PRODUTO_SEM_CLASSIFICACAO" ? 3 : 2));

/** Refaz as divergências dos itens sem classificação da competência (a fechada não muda). */
export async function sincronizarDivergenciasDeCadastro(competenciaId: string) {
  const prisma = getPrismaClient();
  const c = await prisma.competencia.findUnique({ where: { id: competenciaId }, select: { ano: true, status: true } });
  if (!c || c.status === "FECHADA") return { novas: 0, atualizadas: 0, resolvidas: 0 };
  const hoje = new Map((await itensDoMes(competenciaId, c.ano)).map((i) => [`${i.tipo}|${i.item}`, i]));
  const existentes = await prisma.divergencia.findMany({
    where: { competenciaId, tipo: { in: [...TIPOS_SEM_CLASSIFICACAO] } },
    select: { id: true, tipo: true, status: true, codigoCentroCusto: true, descricao: true, valorRecebido: true },
  });
  const agora = new Date();
  const operacoes: Prisma.PrismaPromise<unknown>[] = [];
  const tratadas = new Set<string>();
  let atualizadas = 0;
  let resolvidas = 0;
  for (const e of existentes) {
    const k = `${e.tipo}|${itemDaDivergencia(e)}`;
    const i = hoje.get(k);
    if (e.status === "ABERTA") {
      if (!i || tratadas.has(k)) {
        operacoes.push(prisma.divergencia.update({ where: { id: e.id }, data: { status: "RESOLVIDA_POR_REAPURACAO", justificativa: RESOLUCAO[e.tipo as TipoSemClassificacao], tratadaEm: agora } }));
        resolvidas++;
        continue;
      }
      if (Math.abs(Number(valorGravado(i)) - Number(e.valorRecebido)) >= MINIMO || i.descricao !== e.descricao) {
        const valor = valorGravado(i);
        operacoes.push(prisma.divergencia.update({ where: { id: e.id }, data: { valorRecebido: valor, diferenca: valor, descricao: i.descricao, importacaoId: i.importacaoId, detectadaEm: agora } }));
        atualizadas++;
      }
      tratadas.add(k);
    } else if (e.status === "JUSTIFICADA" && i && Math.abs(Number(valorGravado(i)) - Number(e.valorRecebido)) < MINIMO) {
      // Justificada com o mesmo valor: não se repete.
      tratadas.add(k);
    }
  }
  const novas = [...hoje].filter(([k]) => !tratadas.has(k)).map(([, i]) => i);
  if (novas.length) {
    operacoes.push(
      prisma.divergencia.createMany({
        data: novas.map((i) => ({
          competenciaId,
          tipo: i.tipo,
          importacaoId: i.importacaoId,
          codigoCentroCusto: i.codigoCentroCusto ?? null,
          filial: i.filial ?? null,
          descricao: i.descricao,
          valorGravado: new Decimal(0),
          valorRecebido: valorGravado(i),
          diferenca: valorGravado(i),
        })),
      }),
    );
  }
  if (operacoes.length) await prisma.$transaction(operacoes);
  return { novas: novas.length, atualizadas, resolvidas };
}

/** A sincronização sem derrubar quem a chama (a importação, a classificação): o erro vira log. */
export async function sincronizarSemFalhar(competenciaId: string) {
  try {
    return await sincronizarDivergenciasDeCadastro(competenciaId);
  } catch (error) {
    console.error(`[divergências sem classificação] competência ${competenciaId}:`, error instanceof Error ? error.message : error);
    return null;
  }
}
