/**
 * Os exercícios que os modais Novo Cenário e Importar Cenário oferecem (14/12/2026, pedido do Adão: "Inclua 2024 na lista de
 * exercícios", para o cenário Resultados Realizados de 2024): de 2024 a dois anos depois do atual. Antes, do ano anterior ao
 * atual a dois anos depois. O backend aceita de 2020 a 2100.
 */
export const PRIMEIRO_EXERCICIO = 2024;

export function exerciciosDosCenarios(atual: number = new Date().getFullYear()): number[] {
  const ultimo = atual + 2;
  return Array.from({ length: Math.max(0, ultimo - PRIMEIRO_EXERCICIO + 1) }, (_, k) => PRIMEIRO_EXERCICIO + k);
}
