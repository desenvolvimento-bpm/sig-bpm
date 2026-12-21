import type { BlocoComercial, IndicadorDiario, TelaDoAcompanhamento } from "../services/acompanhamentoService";

/**
 * As abas do Acompanhamento da Operação (18/12/2026, pedido do Adão): o endereço (o último trecho, o mesmo que o servidor usa), a tela,
 * o nome e o que mostram — o indicador diário (com a unidade) ou os blocos da aba Painel do Comercial.
 */
export type AbaDiaria = {
  chave: string;
  tela: "projetos" | "producao" | "servicos";
  nome: string;
  indicador: IndicadorDiario;
  unidade: string;
  fonte: "PLANNIX" | "DIGITADA";
};
export type AbaComercial = {
  chave: string;
  tela: "comercial";
  nome: string;
  blocos: BlocoComercial[];
};
export type AbaDoAcompanhamento = AbaDiaria | AbaComercial;

export const BASE = "/acompanhamento-da-operacao";

export const ABAS: AbaDoAcompanhamento[] = [
  {
    chave: "liberacao-de-projetos-matriz",
    tela: "projetos",
    nome: "Liberação de Projetos (Matriz)",
    indicador: "PROJETOS_MATRIZ",
    unidade: "m³",
    fonte: "PLANNIX",
  },
  {
    chave: "liberacao-de-projetos-filial",
    tela: "projetos",
    nome: "Liberação de Projetos (Filial)",
    indicador: "PROJETOS_FILIAL",
    unidade: "m³",
    fonte: "PLANNIX",
  },
  {
    chave: "liberacao-de-projetos-total",
    tela: "projetos",
    nome: "Liberação de Projetos (Total)",
    indicador: "PROJETOS_TOTAL",
    unidade: "m³",
    fonte: "PLANNIX",
  },
  { chave: "producao-volume-matriz", tela: "producao", nome: "Produção: Volume (Matriz)", indicador: "PRODUCAO_MATRIZ", unidade: "m³", fonte: "PLANNIX" },
  { chave: "producao-volume-filial", tela: "producao", nome: "Produção: Volume (Filial)", indicador: "PRODUCAO_FILIAL", unidade: "m³", fonte: "PLANNIX" },
  { chave: "producao-volume-total", tela: "producao", nome: "Produção: Volume (Total)", indicador: "PRODUCAO_TOTAL", unidade: "m³", fonte: "PLANNIX" },
  { chave: "producao-pistas", tela: "producao", nome: "Produção: Pistas (Filial)", indicador: "PRODUCAO_PISTAS", unidade: "pistas", fonte: "DIGITADA" },
  { chave: "expedicao-matriz", tela: "servicos", nome: "Expedição (Matriz)", indicador: "EXPEDICAO_MATRIZ", unidade: "m³", fonte: "PLANNIX" },
  { chave: "expedicao-filial", tela: "servicos", nome: "Expedição (Filial)", indicador: "EXPEDICAO_FILIAL", unidade: "m³", fonte: "PLANNIX" },
  { chave: "expedicao-total", tela: "servicos", nome: "Expedição (Total)", indicador: "EXPEDICAO_TOTAL", unidade: "m³", fonte: "PLANNIX" },
  { chave: "montagem", tela: "servicos", nome: "Montagem", indicador: "MONTAGEM", unidade: "m³", fonte: "PLANNIX" },
  {
    chave: "vendas-efetivadas",
    tela: "comercial",
    nome: "Vendas Efetivadas",
    blocos: ["VENDA"],
  },
  {
    chave: "receita-liquida-vendida",
    tela: "comercial",
    nome: "Receita Líquida Vendida",
    blocos: ["RECEITA"],
  },
  {
    chave: "margem-de-contribuicao-vendida",
    tela: "comercial",
    nome: "Margem de Contribuição Vendida",
    blocos: ["MARGEM"],
  },
  {
    chave: "demanda-vendida-matriz",
    tela: "comercial",
    nome: "Demanda Vendida (Matriz)",
    blocos: ["DEMANDA"],
  },
  {
    chave: "demanda-vendida-filial",
    tela: "comercial",
    nome: "Demanda Vendida (Filial)",
    blocos: ["DEMANDA"],
  },
  {
    chave: "demanda-vendida-montagem",
    tela: "comercial",
    nome: "Demanda Vendida (Montagem)",
    blocos: ["DEMANDA"],
  },
];

export const NOME_DA_TELA: Record<TelaDoAcompanhamento, string> = {
  projetos: "Projetos",
  producao: "Produção",
  servicos: "Serviços",
  comercial: "Comercial",
};
export const PERMISSAO_DA_TELA: Record<TelaDoAcompanhamento, string> = {
  projetos: "acompanhamento_projetos",
  producao: "acompanhamento_producao",
  servicos: "acompanhamento_servicos",
  comercial: "acompanhamento_comercial",
};

export const hrefDaAba = (a: AbaDoAcompanhamento) => `${BASE}/${a.tela}/${a.chave}`;
export const abaPelaChave = (chave: string) => ABAS.find((a) => a.chave === chave)!;
export const abasDaTela = (tela: TelaDoAcompanhamento) => ABAS.filter((a) => a.tela === tela);

export const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const numero = (v: number, min: number, max: number) =>
  v.toLocaleString("pt-BR", {
    minimumFractionDigits: min,
    maximumFractionDigits: max,
  });

/** O valor na unidade: m³ e R$ com duas casas; R$ M em milhões, com uma; pistas sem as casas vazias (até duas); % com duas casas. */
export function formatar(v: number | null | undefined, unidade: string): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  if (unidade === "R$") return `R$ ${numero(v, 2, 2)}`;
  // Em milhões, com uma casa, como nos cards dos Painéis de Bordo (a unidade, R$ M, vai no rótulo).
  if (unidade === "R$ M") return numero(v / 1e6, 1, 1);
  if (unidade === "%") return `${numero(v * 100, 2, 2)}%`;
  if (unidade === "pistas") return numero(v, 0, 2);
  return numero(v, 2, 2);
}

/** O Atingimento com sinal: realizado ÷ comparado − 100% (sem um dos dois, ou com o comparado zero, nulo). */
export const atingimento = (realizado: number | null, comparado: number | null) =>
  realizado === null || comparado === null || comparado === 0 ? null : realizado / comparado - 1;

export const formatarAtingimento = (a: number) => `${a > 0 ? "+" : a < 0 ? "−" : ""}${numero(Math.abs(a) * 100, 1, 1)}%`;
