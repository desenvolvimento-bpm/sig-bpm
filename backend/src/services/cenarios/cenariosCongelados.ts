import type { MarcacaoCenario } from "../../generated/prisma/enums.js";

/**
 * Só os cenários congelados nas listas de escolha (08/12/2026, pedido do Adão: “Apenas cenários congelados devem aparecer nas listas
 * que mostram cenários disponíveis”). As listas em que se escolhe um cenário como referência ou comparação trazem só os cenários com a
 * versão congelada (Congelar Versão, em Configurações / Cenário: `versaoSalvaEm` preenchido):
 *
 * - a Referência e o Escolher Cenário Comparado das Configurações dos cenários;
 * - a Comparação Padrão e a Comparação PROVA dos Relatórios Executivos e dos Painéis e Apresentações;
 * - a Referência em Cenários dos Painéis e Apresentações (11/12/2026), só com os públicos;
 * - a Comparação de Resultados Empresariais (Resultados, Painel de Bordo e o Painel do mês) e a do Quadro de Lotação;
 * - os Valores de Referência e os Valores para Comparação dos Comparativos de Resultados;
 * - o Copiar de do Novo Cenário (08/12/2026, decisão do Adão).
 *
 * As escolhas já gravadas continuam valendo: o cenário não congelado que já está escolhido segue na lista, como escolhido, e a regravação
 * dele passa; a escolha nova de um cenário não congelado o servidor recusa. Ficam com todos os cenários as listas principais (Cenários
 * Sintéticos e Analíticos), o seletor da barra do cenário e o Marcar Cenário, que não é de referência nem de comparação.
 */
export const estaCongelado = (c: { versaoSalvaEm: Date | null }) => c.versaoSalvaEm !== null;

/** Os cenários de uma lista de escolha: os congelados e os já escolhidos (`escolhidos`, os ids), na ordem em que vieram. */
export function cenariosParaEscolha<T extends { id: string; versaoSalvaEm: Date | null }>(cenarios: T[], escolhidos: Iterable<string | null | undefined> = []): T[] {
  const ficam = new Set<string>();
  for (const id of escolhidos) if (id) ficam.add(id);
  return cenarios.filter((c) => estaCongelado(c) || ficam.has(c.id));
}

/** Os cenários marcados de uma lista de escolha pela marcação: os congelados e os das marcações já escolhidas, na ordem em que vieram. */
export function marcadosParaEscolha<T extends { marcacao: MarcacaoCenario | null; versaoSalvaEm: Date | null }>(cenarios: T[], escolhidas: Iterable<MarcacaoCenario | null | undefined> = []): T[] {
  const ficam = new Set<MarcacaoCenario>();
  for (const m of escolhidas) if (m) ficam.add(m);
  return cenarios.filter((c) => estaCongelado(c) || (c.marcacao !== null && ficam.has(c.marcacao)));
}

/** A recusa da escolha nova de um cenário não congelado; null: o cenário está congelado (a escolha passa). */
export function recusaDoNaoCongelado(c: { nome: string; versao: number; versaoSalvaEm: Date | null }): string | null {
  if (estaCongelado(c)) return null;
  const versao = `VER${String(c.versao).padStart(2, "0")}`;
  return `A ${versao} do cenário ${c.nome} não está congelada: as listas de escolha trazem só os cenários congelados (Congelar Versão, em Configurações / Cenário). Congele a versão ou escolha outro cenário.`;
}
