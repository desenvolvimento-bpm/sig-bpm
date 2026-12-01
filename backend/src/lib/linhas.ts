/**
 * A forma com que as telas e as importações comparam uma linha do cadastro Linhas com o texto das planilhas: em
 * maiúsculas, com hífen no lugar dos espaços ("Turn-Key" e "TURN KEY" dão TURN-KEY).
 *
 * Desde 25/11/2026, o Código da linha nasce do Nome, nessa forma, na criação e não muda mais: é a chave das regras da
 * apuração (ESTACAS, MONTAGEM…), da receita prévia, do estoque e das premissas dos cenários. O Nome fica livre (as telas
 * mostram o Nome; as planilhas acham a linha pelo Código ou pelo Nome atual, `linhasPorChave`).
 */
export function chaveDaLinha(texto: string | number | boolean | null | undefined): string {
  return texto === null || texto === undefined ? "" : String(texto).trim().toUpperCase().replace(/\s*-\s*|\s+/g, "-");
}

/**
 * As linhas pelas chaves com que o texto de uma planilha as cita (25/11/2026): o Código e o Nome atual, os dois na forma
 * de chaveDaLinha. O Código vale antes do Nome; entre duas linhas com a mesma chave, a que vem depois em `linhas`
 * (as linhas de produto depois das de obra, na DRE do Comercial). `prefixo`: uma parte a mais da chave (o tipo da linha).
 */
export function linhasPorChave<T extends { codigo: string; nome: string }>(linhas: T[], prefixo: (l: T) => string = () => ""): Map<string, T> {
  const porChave = new Map<string, T>();
  for (const l of linhas) porChave.set(prefixo(l) + chaveDaLinha(l.nome), l);
  for (const l of linhas) porChave.set(prefixo(l) + chaveDaLinha(l.codigo), l);
  return porChave;
}

/**
 * Em Serviços, as linhas de montagem (pelo Código): as da receita de montagem (como as medições: Montagem e Vedação), com os
 * custos na CSM; as demais são complementares (a receita complementar e os custos na CSC). Vale nos Cenários Analíticos (as
 * contas de cada linha) e nos Resultados por Linha (30/11/2026: cada departamento de custos só às linhas dele).
 */
export const LINHAS_DE_MONTAGEM: ReadonlySet<string> = new Set(["MONTAGEM", "VEDAÇÃO"]);

/**
 * Em Serviços, a linha de montagem com o resto da receita de montagem (30/11/2026, pedido do Adão): nos Resultados por Linha e na
 * referência realizada dos Cenários Analíticos, as outras linhas de montagem (a Vedação) ficam com a Receita Prévia delas (as
 * medições), e esta, com o resto — a receita de montagem da DRE é o balancete menos as complementares, e a diferença entre o
 * balancete e as medições fica nela.
 */
export const LINHA_COM_O_RESTO_DA_MONTAGEM = "MONTAGEM";

/** Os departamentos de custos de Serviços que vão só às linhas deles: a CSM às de montagem, a CSC às complementares. */
const DEPARTAMENTOS_DAS_LINHAS = new Set(["CSM", "CSC"]);

/**
 * As linhas que podem receber um custo, pelo departamento dele (o prefixo do código da DRE: CPP, CSM, CSC, DVV), entre as da
 * unidade (30/11/2026, pedido do Adão): em Serviços, a CSM só às linhas de montagem e a CSC só às complementares, para que as
 * linhas de cada natureza somem o departamento dela; o resto (as despesas variáveis de venda e as outras unidades), a todas.
 */
export function linhasDoDepartamento<T extends { id: string; codigo: string }>(linhasDaUnidade: T[], unidade: number, departamento: string): Set<string> {
  const deMontagem = (l: T) => LINHAS_DE_MONTAGEM.has(l.codigo);
  const linhas = unidade === 3 && DEPARTAMENTOS_DAS_LINHAS.has(departamento) ? linhasDaUnidade.filter((l) => deMontagem(l) === (departamento === "CSM")) : linhasDaUnidade;
  return new Set(linhas.map((l) => l.id));
}
