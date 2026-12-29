import { api } from "@/lib/api";

import type { MarcacaoComparavel } from "@/app/resultados-empresariais/services/relatoriosService";

/**
 * O Acompanhamento da Operação (18/12/2026, pedido do Adão; Apuração dos Resultados): as telas Projetos, Produção, Serviços e Comercial.
 * As abas de Projetos, Produção e Serviços têm o valor de cada dia do mês (o Plannix, consultado ao abrir a aba e todo dia às 4h, e as pistas digitadas) e o acumulado; as
 * do Comercial, os cards da carga da aba Painel da planilha CONTROLE DAS VENDAS - COMERCIAL (o mês e o acumulado do ano).
 */

export type TelaDoAcompanhamento = "projetos" | "producao" | "servicos" | "comercial";
/** Os indicadores diários (21/12/2026: Projetos, Produção e Expedição por unidade — Matriz, Filial e Total). */
export type IndicadorDiario =
  | "PROJETOS_MATRIZ"
  | "PROJETOS_FILIAL"
  | "PROJETOS_TOTAL"
  | "PRODUCAO_MATRIZ"
  | "PRODUCAO_FILIAL"
  | "PRODUCAO_TOTAL"
  | "PRODUCAO_PISTAS"
  | "EXPEDICAO_MATRIZ"
  | "EXPEDICAO_FILIAL"
  | "EXPEDICAO_TOTAL"
  | "MONTAGEM";
export type BlocoComercial = "VENDA" | "RECEITA" | "MARGEM" | "DEMANDA" | "DEMANDA_PISTAS";
export type ChaveDaComparacao =
  | IndicadorDiario
  | "VENDA_GLOBAL"
  | "VENDA_MERCANTIL"
  | "VENDA_GERAL"
  | "RECEITA_GLOBAL"
  | "RECEITA_MERCANTIL"
  | "RECEITA_GERAL"
  | "MARGEM_GLOBAL"
  | "MARGEM_MERCANTIL"
  | "MARGEM_GERAL"
  | "DEMANDA_MATRIZ"
  | "DEMANDA_FILIAL"
  | "DEMANDA_SERVICOS"
  | "DEMANDA_PISTAS_FILIAL";

export type DiarioDaAba = {
  indicador: IndicadorDiario;
  ano: number;
  mes: number;
  /** O valor de cada dia (o índice 0 é o dia 1); nulo, sem valor ainda. */
  dias: Array<number | null>;
  acumulado: number;
  consulta: {
    consultadoEm: string | null;
    erro: string | null;
    erroEm: string | null;
  } | null;
  hoje: string;
  /** Os dias úteis (de segunda a sexta, menos os feriados nacionais): os da meta diária da Comparação. */
  uteis: boolean[];
  /**
   * A consulta ao Plannix ao abrir a aba (21/12/2026): consultada agora; recente (há menos de 5 minutos, sem chamar); limite (o Plannix
   * recusou pelo limite de consultas da BPM) e demorou (mais de 15 s; segue no servidor): os valores da última consulta; falhou (o erro
   * em `consulta`); nula nas pistas, sem a chave do Plannix e num mês que não começou.
   */
  aoAbrir: "consultada" | "recente" | "limite" | "demorou" | "falhou" | null;
};

/**
 * Um card de uma aba do Comercial (18/12/2026: só os totais pedidos): o nome na tela, a linha e o bloco da aba Painel, a unidade, o mês,
 * o acumulado do ano até ele, os doze meses (o gráfico) e o indicador da Comparação.
 */
export type CardComercial = {
  titulo: string;
  nome: string;
  bloco: BlocoComercial;
  blocoTitulo: string;
  unidade: string;
  total: boolean;
  mes: number | null;
  acumulado: number | null;
  meses: Array<number | null>;
  comparacao: ChaveDaComparacao | null;
};
export type ComercialDaAba = {
  ano: number;
  mes: number;
  cards: CardComercial[];
  leitura: { ano: number; lidoEm: string; arquivoEm: string } | null;
  aviso: string | null;
};

export type SerieDaComparacao = {
  meses: Array<number | null>;
  acumulados: Array<number | null>;
  /**
   * Nos indicadores diários (28/12/2026, pedido do Adão), a meta de cada dia de cada mês: a do mês ÷ os dias da Jornada do cenário, só
   * nos dias dela (nos totais, a soma das metas do dia da Matriz e da Filial, na proporção da meta do total).
   */
  dias?: Array<Array<number | null>>;
};
export type CenarioDaComparacao = {
  marcacao: MarcacaoComparavel;
  rotulo: string;
  cenario: { id: string; nome: string; ano: number };
  indicadores: Partial<Record<ChaveDaComparacao, SerieDaComparacao>>;
};

export const acompanhamentoService = {
  diario: async (aba: string, ano: number, mes: number) =>
    (await api.get<{ data: DiarioDaAba }>("/proxy/acompanhamento-operacao/aba", { params: { aba, ano, mes } })).data.data,
  comercial: async (aba: string, ano: number, mes: number) =>
    (await api.get<{ data: ComercialDaAba }>("/proxy/acompanhamento-operacao/aba", { params: { aba, ano, mes } })).data.data,
  gravarPistas: async (ano: number, mes: number, dias: Array<{ dia: number; valor: number | null }>) =>
    (await api.put<{ data: DiarioDaAba }>("/proxy/acompanhamento-operacao/pistas", { ano, mes, dias })).data.data,
  comparacao: async (marcacoes: MarcacaoComparavel[]) =>
    (await api.get<{ data: CenarioDaComparacao[] }>("/proxy/acompanhamento-operacao/comparacao", { params: { marcacoes: marcacoes.join(",") } })).data.data,
};
