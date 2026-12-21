import { createHash } from "node:crypto";

import { getPrismaClient } from "../../config/prisma.js";
import { exercicioAtual } from "../../lib/exercicio.js";
import { comNomesNasFormulas, indicadoresParaReferencias, mapasDosIndicadores, movimentacoesParaReferencias } from "../relatorios/referenciasDosIndicadores.js";

/**
 * A assinatura dos Cadastros Gerais (17/10/2026; antes, só a do Painel de Bordo): uma por cadastro, guardada
 * na apuração da competência (Competencia.cadastrosAssinatura). Se algum cadastro muda com a competência apurada e
 * ainda aberta, a situação pede reapurar e o fechamento fica bloqueado até lá. As datas de criação e de alteração ficam
 * de fora: gravar sem mudar nada não pede reapurar.
 */

/**
 * O exercício e a identidade (14/12/2026, os Exercícios) também ficam de fora: a assinatura é a dos cadastros do exercício da competência
 * (o da vez), e com eles fora ela continua igual à das apurações de antes.
 */
const sem = { criadoEm: true, atualizadoEm: true, exercicio: true, identidade: true } as const;
/**
 * O Nome das unidades e das linhas também fica de fora (25/11/2026, pedido do Adão: os nomes dos cadastros mudam a qualquer
 * momento): as regras da apuração usam o código delas, e trocar o nome não pede reapurar.
 */
const semNome = { ...sem, nome: true } as const;
/** Os cards do Painel de Bordo (de todos os exercícios, sem a coluna do exercício): só as datas ficam de fora. */
const semDatas = { criadoEm: true, atualizadoEm: true } as const;
const hash = (dados: unknown) => createHash("sha1").update(JSON.stringify(dados)).digest("hex");
/**
 * A assinatura de antes de 25/11/2026 (com o Nome), na chave do cadastro com este sufixo: a das apurações gravadas antes
 * continua valendo enquanto o nome não muda (`cadastrosMudados`). Não se grava (`assinaturaParaGravar`).
 */
const COM_O_NOME = ":comONome";
/**
 * A assinatura das Linhas de 25/11 a 17/12/2026, com as correspondências das tarefas, na chave das Linhas com este sufixo: a das
 * apurações gravadas nesse tempo continua valendo enquanto as linhas e as tarefas não mudam (`cadastrosMudados`). As tarefas têm a
 * assinatura delas desde 18/12/2026 (a aba Tarefas). Não se grava (`assinaturaParaGravar`).
 */
const COM_AS_TAREFAS = ":comAsTarefas";

/**
 * Os cadastros, na ordem das telas (Contábil, Controladoria e Analítico), com o nome da aba. `comONome`: os dados como
 * eram assinados antes de 25/11/2026.
 */
const CADASTROS: Array<{ chave: string; nome: string; dados: () => Promise<unknown>; comONome?: () => Promise<unknown>; comAsTarefas?: () => Promise<unknown> }> = [
  {
    chave: "unidades",
    nome: "Unidades",
    dados: () => getPrismaClient().unidadeNegocio.findMany({ omit: semNome, orderBy: { id: "asc" } }),
    comONome: () => getPrismaClient().unidadeNegocio.findMany({ omit: sem, orderBy: { id: "asc" } }),
  },
  // Sem a Regra de Rateio do centro e da conta (01/12 e 02/12/2026): o destino deles na DRE já está no balde, e as linhas, nas
  // Regras de Rateio (abaixo).
  { chave: "centros", nome: "Centros de Custo", dados: () => getPrismaClient().centroCusto.findMany({ omit: { ...sem, rateioId: true }, orderBy: { id: "asc" } }) },
  { chave: "contas", nome: "Contas de Resultado", dados: () => getPrismaClient().contaResultado.findMany({ omit: { ...sem, rateioId: true }, orderBy: { id: "asc" } }) },
  {
    chave: "linhas",
    nome: "Linhas",
    dados: async () => [await getPrismaClient().linha.findMany({ omit: semNome, orderBy: { id: "asc" } })],
    // As de antes, com as correspondências das tarefas (até 17/12/2026, quando elas eram um modal da aba Linhas).
    comONome: async () => [await getPrismaClient().linha.findMany({ omit: sem, orderBy: { id: "asc" } }), await correspondencias()],
    comAsTarefas: async () => [await getPrismaClient().linha.findMany({ omit: semNome, orderBy: { id: "asc" } }), await correspondencias()],
  },
  // As Tarefas (18/12/2026, a aba delas, depois de Produtos): as correspondências são gravadas de novo a cada vez (ids novos) e entram
  // pelo conteúdo. A apuração gravada antes não tem esta chave: a mudança nas tarefas aparece nela como das Linhas.
  { chave: "tarefas", nome: "Tarefas", dados: () => correspondencias() },
  {
    chave: "estruturaDre",
    nome: "Estrutura da DRE",
    // Sem a Descrição e o "O que a linha significa" (25/11/2026: as regras acham a linha pelo código): trocar o nome de uma
    // conta não pede reapurar.
    dados: async () => [
      await getPrismaClient().linhaDRE.findMany({ omit: { ...sem, descricao: true, definicao: true }, orderBy: { id: "asc" } }),
      await unidadesDasLinhas(),
    ],
    comONome: async () => [await getPrismaClient().linhaDRE.findMany({ omit: sem, orderBy: { id: "asc" } }), await unidadesDasLinhas()],
  },
  {
    chave: "regras",
    nome: "Regras de Rateio",
    // Com os percentuais por linha dos rateios fixos (26/10/2026); sem nenhum, a assinatura é a de antes (as apurações
    // gravadas não pedem reapurar só por eles existirem).
    dados: async () => {
      // Sem a regra (02/12/2026) de que cada uma é item: a divisão entre as unidades é a mesma.
      const regras = await getPrismaClient().regraRateio.findMany({ omit: { ...sem, rateioId: true }, orderBy: { id: "asc" } });
      const linhas = await getPrismaClient().regraRateioLinha.findMany({ where: { regraRateio: { exercicio: await exercicioAtual() } }, orderBy: [{ regraRateioId: "asc" }, { linhaId: "asc" }] });
      return linhas.length ? [regras, linhas] : regras;
    },
  },
  // As Regras de Rateio e os Rateios sem Tarefa (02/12/2026; antes, os Rateios de 01/12): as regras sem o Rótulo, os itens e a
  // regra de cada centro e de cada conta (como chegam às linhas). As apurações de antes não as têm: não pedem reapurar.
  {
    chave: "rateios",
    nome: "Regras de Rateio",
    dados: async () => [
      await getPrismaClient().rateio.findMany({ omit: { ...sem, nome: true }, orderBy: { id: "asc" } }),
      await getPrismaClient().rateioItem.findMany({ where: { rateio: { exercicio: await exercicioAtual() } }, orderBy: { id: "asc" } }),
      await getPrismaClient().centroCusto.findMany({ where: { rateioId: { not: null } }, select: { id: true, rateioId: true }, orderBy: { id: "asc" } }),
      await getPrismaClient().contaResultado.findMany({ where: { rateioId: { not: null } }, select: { id: true, rateioId: true }, orderBy: { id: "asc" } }),
    ],
  },
  // Os indicadores e os cards (25/11/2026: as fórmulas pelo ID dos indicadores): sem o nome e a descrição dos indicadores e
  // sem o nome, a abreviação e o quadro dos cards — trocar o nome não pede reapurar. A assinatura de antes tinha os nomes,
  // também nas fórmulas.
  {
    chave: "indicadores",
    nome: "Indicadores",
    dados: () => getPrismaClient().indicadorEstrutura.findMany({ omit: { ...sem, nome: true, descricao: true }, orderBy: { id: "asc" } }),
    comONome: async () => {
      const linhas = await getPrismaClient().indicadorEstrutura.findMany({ omit: sem, orderBy: { id: "asc" } });
      const { nomePorId, movimentacaoPorId } = mapasDosIndicadores(linhas, await movimentacoesParaReferencias(getPrismaClient()));
      return linhas.map((l) => comNomesNasFormulas(l, nomePorId, movimentacaoPorId));
    },
  },
  {
    chave: "painel",
    nome: "Painel de Bordo",
    dados: () => getPrismaClient().painelItem.findMany({ omit: { ...semDatas, nome: true, sigla: true, quadro: true }, orderBy: { id: "asc" } }),
    comONome: async () => {
      const { nomePorId } = await indicadoresParaReferencias(getPrismaClient());
      return (await getPrismaClient().painelItem.findMany({ omit: semDatas, orderBy: { id: "asc" } })).map((c) => comNomesNasFormulas(c, nomePorId));
    },
  },
];

/** As unidades de cada linha da DRE na assinatura da Estrutura da DRE (as das linhas do exercício da vez). */
const unidadesDasLinhas = async () =>
  getPrismaClient().linhaDREUnidade.findMany({ where: { linhaDRE: { exercicio: await exercicioAtual() } }, orderBy: [{ linhaDREId: "asc" }, { unidadeNegocioId: "asc" }] });

/** As correspondências das tarefas: a assinatura das Tarefas (e a das Linhas de antes de 18/12/2026). */
const correspondencias = () =>
  getPrismaClient().correspondenciaTarefa.findMany({
    // Por coluna (02/12/2026; antes, pela filial do documento): a tarefa e a coluna identificam a ligação.
    select: { coluna: true, tarefa: true, linhaId: true },
    orderBy: [{ tarefa: "asc" }, { coluna: "asc" }],
  });

export type AssinaturaCadastros = Record<string, string>;

// A lista de competências confere várias de uma vez: a assinatura vale por um instante.
let guardada: { em: number; ano: number; valor: Promise<AssinaturaCadastros> } | null = null;

/**
 * A chave que marca a assinatura gravada desde os Exercícios (14/12/2026): o exercício dela. As Regras de Rateio perderam a vigência
 * nesse dia (as linhas mudaram de forma), e a assinatura delas de antes não se compara com a de agora (`cadastrosMudados`).
 */
const EXERCICIO = "exercicio";
/** Os cadastros cuja assinatura mudou de forma com os Exercícios (as Regras de Rateio sem a vigência). */
const MUDARAM_COM_OS_EXERCICIOS = new Set(["regras", "rateios"]);

/** A assinatura atual de cada cadastro, no exercício da vez (`fresca`: sem usar a guardada, como na apuração). */
export async function assinaturaDosCadastros(fresca = false): Promise<AssinaturaCadastros> {
  const ano = await exercicioAtual();
  if (!fresca && guardada && guardada.ano === ano && Date.now() - guardada.em < 2000) return guardada.valor;
  const valor = Promise.all(
    CADASTROS.flatMap((c) => [
      (async () => [c.chave, hash(await c.dados())] as const)(),
      ...(c.comONome ? [(async () => [c.chave + COM_O_NOME, hash(await c.comONome!())] as const)()] : []),
      ...(c.comAsTarefas ? [(async () => [c.chave + COM_AS_TAREFAS, hash(await c.comAsTarefas!())] as const)()] : []),
    ]),
  ).then((r) => ({ ...Object.fromEntries(r), [EXERCICIO]: String(ano) }));
  guardada = { em: Date.now(), ano, valor };
  valor.catch(() => (guardada = null));
  return valor;
}

/**
 * Os cadastros (pelo nome da aba) que mudaram desde a apuração. Sem a assinatura (apurada antes de 17/10/2026), nada:
 * não há com o que comparar.
 */
export function cadastrosMudados(naApuracao: string | null, atual: AssinaturaCadastros): string[] {
  if (!naApuracao) return [];
  let antes: AssinaturaCadastros;
  try {
    antes = JSON.parse(naApuracao) as AssinaturaCadastros;
  } catch {
    return [];
  }
  if (!antes || typeof antes !== "object") return [];
  // A assinatura gravada antes de 25/11/2026 tem o Nome: vale também a atual com ele. A de antes dos Exercícios (14/12/2026, sem a
  // chave do exercício) não compara as Regras de Rateio, que perderam a vigência.
  const deAntesDosExercicios = antes[EXERCICIO] === undefined;
  return CADASTROS.filter(
    (c) =>
      !(deAntesDosExercicios && MUDARAM_COM_OS_EXERCICIOS.has(c.chave)) &&
      antes[c.chave] !== undefined &&
      antes[c.chave] !== atual[c.chave] &&
      antes[c.chave] !== atual[c.chave + COM_O_NOME] &&
      antes[c.chave] !== atual[c.chave + COM_AS_TAREFAS],
  ).map((c) => c.nome);
}

/** A assinatura que a apuração grava: sem as de antes (de antes de 25/11/2026 e de antes de 18/12/2026). */
export function assinaturaParaGravar(a: AssinaturaCadastros): string {
  return JSON.stringify(Object.fromEntries(Object.entries(a).filter(([k]) => !k.endsWith(COM_O_NOME) && !k.endsWith(COM_AS_TAREFAS))));
}

/** A frase da situação da competência com os cadastros que mudaram. */
export function fraseDosCadastros(nomes: string[]): string {
  const lista = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  return `${nomes.length === 1 ? "O cadastro" : "Os cadastros"} ${lista} (Cadastros Gerais) ${nomes.length === 1 ? "mudou" : "mudaram"} depois da apuração.`;
}
