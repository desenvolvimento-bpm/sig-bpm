import type { TipoDoPlannix } from "../importacoes/plannix/fontesPlannix.js";

/**
 * O Acompanhamento da Operação (18/12/2026, pedido do Adão): um processo da Apuração dos Resultados, acima dos Cadastros da Apuração,
 * com as telas Projetos (Liberação de Projetos de Matriz, Filial e Total), Produção (Produção: Volume de Matriz, Filial e Total e Produção:
 * Pistas (Filial)), Serviços (Expedição de Matriz, Filial e Total e Montagem) e Comercial (Vendas Efetivadas, Receita Líquida Vendida,
 * Margem de Contribuição Vendida e Demanda Vendida de Matriz, Filial e Montagem). A tela Projetos e as aberturas por unidade: 21/12/2026,
 * pedido do Adão.
 *
 * As abas de Projetos, Produção e Serviços mostram o valor de cada dia do mês e o acumulado: os volumes vêm das mesmas consultas ao Plannix
 * das Listas Operacionais do Fechamento Mensal (ao abrir a aba e todo dia às 4h), e as pistas concretadas são digitadas no Inserir Dados (nenhum
 * sistema as tem). As abas do Comercial leem a carga da aba "Painel" da planilha CONTROLE DAS VENDAS - COMERCIAL (até o novo CRM).
 */

export const TELAS = ["projetos", "producao", "servicos", "comercial"] as const;
export type TelaDoAcompanhamento = (typeof TELAS)[number];

/** A permissão de leitura (e de edição) de cada tela, no catálogo dos Perfis (telas.ts). */
export const CHAVE_DA_TELA: Record<TelaDoAcompanhamento, string> = {
  projetos: "acompanhamento_projetos",
  producao: "acompanhamento_producao",
  servicos: "acompanhamento_servicos",
  comercial: "acompanhamento_comercial",
};

export const NOME_DA_TELA: Record<TelaDoAcompanhamento, string> = { projetos: "Projetos", producao: "Produção", servicos: "Serviços", comercial: "Comercial" };

/**
 * Os indicadores diários do Plannix: a rota (a da Lista Operacional do mesmo nome, fontesPlannix.ts) e as unidades das linhas das peças
 * que entram (a do produto no cadastro Produtos, como nas Listas): 1, a Matriz; 2, a Filial; o Total, a Matriz e a Filial (como os
 * indicadores do cadastro). Na Montagem, todas as peças montadas (nulo).
 */
export const INDICADORES_DO_PLANNIX = {
  PROJETOS_MATRIZ: { tipo: "PROJETO", unidades: [1] },
  PROJETOS_FILIAL: { tipo: "PROJETO", unidades: [2] },
  PROJETOS_TOTAL: { tipo: "PROJETO", unidades: [1, 2] },
  PRODUCAO_MATRIZ: { tipo: "PRODUCAO", unidades: [1] },
  PRODUCAO_FILIAL: { tipo: "PRODUCAO", unidades: [2] },
  PRODUCAO_TOTAL: { tipo: "PRODUCAO", unidades: [1, 2] },
  EXPEDICAO_MATRIZ: { tipo: "EXPEDICAO", unidades: [1] },
  EXPEDICAO_FILIAL: { tipo: "EXPEDICAO", unidades: [2] },
  EXPEDICAO_TOTAL: { tipo: "EXPEDICAO", unidades: [1, 2] },
  MONTAGEM: { tipo: "MONTAGEM", unidades: null },
} as const satisfies Record<string, { tipo: TipoDoPlannix; unidades: readonly number[] | null }>;
export type IndicadorDoPlannix = keyof typeof INDICADORES_DO_PLANNIX;
export const LISTA_DO_PLANNIX = Object.keys(INDICADORES_DO_PLANNIX) as IndicadorDoPlannix[];
export type IndicadorDiario = IndicadorDoPlannix | "PRODUCAO_PISTAS";
export const INDICADORES_DIARIOS: IndicadorDiario[] = [...LISTA_DO_PLANNIX, "PRODUCAO_PISTAS"];

export const BLOCOS_COMERCIAIS = ["VENDA", "RECEITA", "MARGEM", "DEMANDA", "DEMANDA_PISTAS"] as const;
export type BlocoComercial = (typeof BLOCOS_COMERCIAIS)[number];

type AbaDiaria = { tela: "projetos" | "producao" | "servicos"; nome: string; indicador: IndicadorDiario; unidade: string; decimais: number };
/**
 * Um card de uma aba do Comercial: a linha de um bloco da aba Painel (18/12/2026, pedido do Adão: "Mostre apenas Venda Total, RL Total e MC
 * Total. Nas demandas, separe em Matriz, Filial e Montagem") e o nome dele na tela.
 */
export type CardDaAbaComercial = { bloco: BlocoComercial; linha: string; titulo: string };
type AbaComercial = { tela: "comercial"; nome: string; cards: CardDaAbaComercial[] };
export type AbaDoAcompanhamento = AbaDiaria | AbaComercial;

const diaria = (tela: AbaDiaria["tela"], nome: string, indicador: IndicadorDiario, unidade = "m³"): AbaDiaria => ({ tela, nome, indicador, unidade, decimais: 2 });

/** As abas, pelo endereço (o último trecho da rota da aba), na ordem do menu. */
export const ABAS: Record<string, AbaDoAcompanhamento> = {
  "liberacao-de-projetos-matriz": diaria("projetos", "Liberação de Projetos (Matriz)", "PROJETOS_MATRIZ"),
  "liberacao-de-projetos-filial": diaria("projetos", "Liberação de Projetos (Filial)", "PROJETOS_FILIAL"),
  "liberacao-de-projetos-total": diaria("projetos", "Liberação de Projetos (Total)", "PROJETOS_TOTAL"),
  "producao-volume-matriz": diaria("producao", "Produção: Volume (Matriz)", "PRODUCAO_MATRIZ"),
  "producao-volume-filial": diaria("producao", "Produção: Volume (Filial)", "PRODUCAO_FILIAL"),
  "producao-volume-total": diaria("producao", "Produção: Volume (Total)", "PRODUCAO_TOTAL"),
  "producao-pistas": diaria("producao", "Produção: Pistas (Filial)", "PRODUCAO_PISTAS", "pistas"),
  "expedicao-matriz": diaria("servicos", "Expedição (Matriz)", "EXPEDICAO_MATRIZ"),
  "expedicao-filial": diaria("servicos", "Expedição (Filial)", "EXPEDICAO_FILIAL"),
  "expedicao-total": diaria("servicos", "Expedição (Total)", "EXPEDICAO_TOTAL"),
  montagem: diaria("servicos", "Montagem", "MONTAGEM"),
  "vendas-efetivadas": { tela: "comercial", nome: "Vendas Efetivadas", cards: [{ bloco: "VENDA", linha: "TOTAL (GERAL)", titulo: "Venda Total" }] },
  "receita-liquida-vendida": { tela: "comercial", nome: "Receita Líquida Vendida", cards: [{ bloco: "RECEITA", linha: "TOTAL (GERAL)", titulo: "Receita Líquida Total" }] },
  "margem-de-contribuicao-vendida": {
    tela: "comercial",
    nome: "Margem de Contribuição Vendida",
    cards: [{ bloco: "MARGEM", linha: "TOTAL (GERAL)", titulo: "Margem de Contribuição Total" }],
  },
  // A Demanda em três abas (20/12/2026, pedido do Adão: "Separe as demandas em três abas"); a Montagem é o total de Serviços do bloco
  // DEMANDA (m³), igual à linha Montagem dele. A Filial em pistas (21/12/2026, pedido do Adão: o total de Filial do bloco DEMANDA (pistas)).
  "demanda-vendida-matriz": { tela: "comercial", nome: "Demanda Vendida (Matriz)", cards: [{ bloco: "DEMANDA", linha: "TOTAL (MATRIZ)", titulo: "Demanda Matriz" }] },
  "demanda-vendida-filial": {
    tela: "comercial",
    nome: "Demanda Vendida (Filial)",
    cards: [{ bloco: "DEMANDA_PISTAS", linha: "TOTAL (FILIAL)", titulo: "Demanda Filial" }],
  },
  "demanda-vendida-montagem": {
    tela: "comercial",
    nome: "Demanda Vendida (Montagem)",
    cards: [{ bloco: "DEMANDA", linha: "TOTAL (SERVIÇOS)", titulo: "Demanda Montagem" }],
  },
};

/**
 * A Jornada que dá os dias da meta de cada indicador diário (28/12/2026, pedido do Adão: as metas diárias só nos dias da Jornada do
 * cenário): a da unidade das premissas (1, a Matriz; 2, a Filial; 3, Serviços) e, nos totais, as das partes (a Matriz e a Filial).
 */
export const JORNADA_DO_INDICADOR: Record<IndicadorDiario, { unidade: 1 | 2 | 3 } | { partes: [IndicadorDiario, IndicadorDiario] }> = {
  PROJETOS_MATRIZ: { unidade: 1 },
  PROJETOS_FILIAL: { unidade: 2 },
  PROJETOS_TOTAL: { partes: ["PROJETOS_MATRIZ", "PROJETOS_FILIAL"] },
  PRODUCAO_MATRIZ: { unidade: 1 },
  PRODUCAO_FILIAL: { unidade: 2 },
  PRODUCAO_TOTAL: { partes: ["PRODUCAO_MATRIZ", "PRODUCAO_FILIAL"] },
  PRODUCAO_PISTAS: { unidade: 2 },
  EXPEDICAO_MATRIZ: { unidade: 1 },
  EXPEDICAO_FILIAL: { unidade: 2 },
  EXPEDICAO_TOTAL: { partes: ["EXPEDICAO_MATRIZ", "EXPEDICAO_FILIAL"] },
  MONTAGEM: { unidade: 3 },
};
export const abasDaTela = (tela: TelaDoAcompanhamento) => Object.entries(ABAS).filter(([, a]) => a.tela === tela);
export const abaDoIndicador = (indicador: IndicadorDiario) => Object.values(ABAS).find((a): a is AbaDiaria => a.tela !== "comercial" && a.indicador === indicador)!;

/**
 * A Comparação (18/12/2026, pedido do Adão: "a seleção do cenário de comparação nas Ações, como nos Resultados Empresariais"): o
 * indicador do cadastro (Cadastros Gerais › Analítico) com o valor de cada mês nos cenários, pelo ID (o mesmo em todos os exercícios)
 * e, sem ele no exercício do cenário, pelo nome. Nas abas diárias, o da unidade da aba (Matriz, Filial ou Total); no Comercial, o dos totais
 * Global, Mercantil e Geral e, na Demanda, os de Matriz, Filial (em pistas) e Montagem (Serviços).
 */
export const INDICADORES_DA_COMPARACAO = {
  PROJETOS_MATRIZ: { id: "f1af14a7-bf94-4bc1-8d8f-7b27abc91153", nome: "Liberação de Projetos: Matriz" },
  PROJETOS_FILIAL: { id: "89497a05-3b8c-42fd-8406-fff694f699a9", nome: "Liberação de Projetos: Filial" },
  PROJETOS_TOTAL: { id: "76763048-be22-4765-a354-c60018bec159", nome: "Liberação de Projetos: Total" },
  PRODUCAO_MATRIZ: { id: "5f1c6a20-537d-44f0-a39a-c72a76290dc7", nome: "Produção (Vol.): Matriz" },
  PRODUCAO_FILIAL: { id: "c1c77ad7-a23a-4c92-8a74-5d918c2b4e9c", nome: "Produção (Vol.): Filial" },
  PRODUCAO_TOTAL: { id: "6752e1dd-5af4-44b2-b93f-5a7905a086de", nome: "Produção (Vol.): Total" },
  PRODUCAO_PISTAS: { id: "c851c72c-c280-49a4-8762-c710c9047b1b", nome: "Produção (Pistas): Filial" },
  EXPEDICAO_MATRIZ: { id: "8f73ae1b-efa9-4950-becd-7cee94179b0d", nome: "Expedição (Vol.): Matriz" },
  EXPEDICAO_FILIAL: { id: "9532dc01-d66d-46bd-aebe-286dfadd5803", nome: "Expedição (Vol.): Filial" },
  EXPEDICAO_TOTAL: { id: "2ffdad23-227f-4011-85f2-11c3f19169a0", nome: "Expedição (Vol.): Total" },
  MONTAGEM: { id: "ab898a87-384f-4d6d-b288-5d59a0e40baf", nome: "Rendimento: Montagem" },
  VENDA_GLOBAL: { id: "903cf420-e7f2-4f92-aef5-1c0b92d02983", nome: "Venda: Global" },
  VENDA_MERCANTIL: { id: "b1e551b5-7bb9-4e07-a4e1-8c96ee451719", nome: "Venda: Mercantil" },
  VENDA_GERAL: { id: "377ac419-c535-4bd0-9057-ab939dba584a", nome: "Venda: Total" },
  RECEITA_GLOBAL: { id: "af8f98a9-698c-4a44-a0be-4025a1822709", nome: "Receita Líquida Vendida: Global" },
  RECEITA_MERCANTIL: { id: "77d4431f-da9d-4869-b79d-1340a90920fc", nome: "Receita Líquida Vendida: Mercantil" },
  RECEITA_GERAL: { id: "7a96ecf4-6e5e-452c-94d1-c1deaa4d5b17", nome: "Receita Líquida Vendida: Total" },
  MARGEM_GLOBAL: { id: "8604f555-e4e3-472b-93a4-fc0ba33ecaa2", nome: "Margem de Contribuição: Global" },
  MARGEM_MERCANTIL: { id: "d75aa85e-ece7-4ae0-9118-8ba41a0bd0d2", nome: "Margem de Contribuição: Mercantil" },
  MARGEM_GERAL: { id: "d666f93f-7f05-4154-b460-2f0b4c95a44c", nome: "Margem de Contribuição: Total" },
  DEMANDA_MATRIZ: { id: "f11c18a2-42c4-4d36-9136-e3d141d32e5b", nome: "Demanda (Vol.): Matriz" },
  DEMANDA_FILIAL: { id: "2b8f3bb2-1a26-434e-a9cd-fb63a6a67c0f", nome: "Demanda (Vol.): Filial" },
  DEMANDA_SERVICOS: { id: "98acd7be-2500-466d-be5c-5cce17caed10", nome: "Demanda (Vol.): Montagem" },
  DEMANDA_PISTAS_FILIAL: { id: "3cf3a00c-2738-40ca-9520-ee8f717fd1a2", nome: "Demanda (Pistas.): Filial" },
} as const;
export type ChaveDaComparacao = keyof typeof INDICADORES_DA_COMPARACAO;

/** O indicador da Comparação de um card do Comercial: pelo bloco e pelo total da linha da aba Painel; nulo, sem comparação. */
export function comparacaoDoCard(bloco: BlocoComercial, linha: string): ChaveDaComparacao | null {
  const t = linha
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
  const total = /^TOTAL \((.+)\)$/.exec(t)?.[1];
  if (!total) return null;
  if (bloco === "VENDA" || bloco === "RECEITA" || bloco === "MARGEM") {
    const sufixo = total === "GLOBAL" ? "GLOBAL" : total === "MERCANTIL" ? "MERCANTIL" : total === "GERAL" ? "GERAL" : null;
    return sufixo ? (`${bloco}_${sufixo}` as ChaveDaComparacao) : null;
  }
  if (bloco === "DEMANDA") return total === "MATRIZ" ? "DEMANDA_MATRIZ" : total === "FILIAL" ? "DEMANDA_FILIAL" : total === "SERVICOS" ? "DEMANDA_SERVICOS" : null;
  return total === "FILIAL" ? "DEMANDA_PISTAS_FILIAL" : null;
}

export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const doisDigitos = (n: number) => String(n).padStart(2, "0");
export const anoMesDe = (ano: number, mes: number) => `${ano}-${doisDigitos(mes)}`;
export const ultimoDiaDo = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/**
 * O dia em Brasília (UTC−3, sem horário de verão desde 2019): o servidor da produção roda em UTC, e o "hoje" do acompanhamento é o
 * da fábrica.
 */
export function diaEmBrasilia(agora: Date): { ano: number; mes: number; dia: number } {
  const d = new Date(agora.getTime() - 3 * 3600_000);
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}

/** A data e a hora em Brasília, dd/mm/aaaa, hh:mm. */
export function dataHoraEmBrasilia(d: Date): string {
  const b = new Date(d.getTime() - 3 * 3600_000);
  return `${doisDigitos(b.getUTCDate())}/${doisDigitos(b.getUTCMonth() + 1)}/${b.getUTCFullYear()}, ${doisDigitos(b.getUTCHours())}:${doisDigitos(b.getUTCMinutes())}`;
}
