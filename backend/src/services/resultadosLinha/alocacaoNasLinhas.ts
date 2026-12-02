/**
 * A divisão de um valor da DRE entre as linhas, nos Resultados por Linha (26/10/2026): a tarefa das requisições e das
 * notas fiscais leva a parte que os documentos explicam; o resto vai, inteiro, para o primeiro passo que tiver pesos e o que
 * nenhum passo leva fica Sem Linha. Desde 02/12/2026 (pedido do Adão, as Regras de Rateio unificadas), os passos são a regra do
 * centro de custo, o Rateio sem Tarefa (nos centros de obra, pela Origem), a regra da conta e o volume da unidade, nesta ordem
 * (regrasDeRateio.ts). Cada parte guarda o passo, para a Conferência; os passos de antes (Rateio por Linha, Obra, Obra no
 * Exercício, Percentual Fixo, Base do Rateio) ficam nos meses gravados com eles.
 */

export type Nivel = "RECEITA" | "TAREFA" | "REGRA_CENTRO" | "SEM_TAREFA" | "REGRA_CONTA" | "CENTRO" | "OBRA" | "OBRA_ANO" | "FIXO" | "RATEIO" | "UNIDADE" | "SEM_LINHA";

export const ROTULO_DO_NIVEL: Record<Nivel, string> = {
  RECEITA: "Receita Prévia",
  TAREFA: "Tarefa",
  REGRA_CENTRO: "Regra do Centro",
  SEM_TAREFA: "Rateio sem Tarefa",
  REGRA_CONTA: "Regra da Conta",
  CENTRO: "Rateio por Linha",
  OBRA: "Obra",
  OBRA_ANO: "Obra no Exercício",
  FIXO: "Percentual Fixo",
  RATEIO: "Base do Rateio",
  UNIDADE: "Volume da Unidade",
  SEM_LINHA: "Sem Linha",
};

/** A chave da linha Sem Linha de uma unidade (o que nenhum passo levou a uma linha). */
export const semLinha = (unidade: number) => `SEM_LINHA|${unidade}`;

/** A unidade de uma chave da Sem Linha; nula numa linha do cadastro. */
export function unidadeDaSemLinha(chave: string): number | null {
  const [tipo, u] = chave.split("|");
  return tipo === "SEM_LINHA" ? Number(u) : null;
}

/** A chave de um registro gravado (a linha, ou a Sem Linha da unidade). */
export const chaveDoGravado = (x: { linhaId: string | null; unidade: number }) => x.linhaId ?? semLinha(x.unidade);

export type Parte = { linhaId: string; nivel: Nivel; valor: number };

/** Um passo: o nível e os pesos das linhas (vazio ou nulo, o passo não leva nada e vale o próximo). */
export type Passo = { nivel: Nivel; pesos: () => Map<string, number> | null };

/** O valor dividido pelos pesos, na proporção (os pesos somados não podem ser zero). */
export function porPesos(valor: number, pesos: Map<string, number>): Array<[string, number]> {
  const soma = [...pesos.values()].reduce((s, p) => s + p, 0);
  if (!soma) return [];
  return [...pesos].map(([l, p]) => [l, (valor * p) / soma]);
}

/**
 * As frações da tarefa num grupo de documentos (a mesma conta, centro e filial do balancete): cada linha fica com os
 * documentos da tarefa dela sobre o maior entre o valor do balancete e o dos documentos — os documentos explicam só a
 * parte deles, e o resto segue a ordem. Sem valor positivo no balancete ou nos documentos com tarefa, nenhuma.
 */
export function fracoesDaTarefa(totalDoBalancete: number, comTarefa: Map<string, number>, semTarefa: number): Map<string, number> {
  const positivos = [...comTarefa].filter(([, v]) => v > 0);
  const soma = positivos.reduce((s, [, v]) => s + v, 0);
  if (!(totalDoBalancete > 0) || !(soma > 0)) return new Map();
  const base = Math.max(totalDoBalancete, soma + Math.max(semTarefa, 0));
  return new Map(positivos.map(([l, v]) => [l, v / base]));
}

/**
 * As frações dos documentos num grupo, numa unidade (01/12/2026): as da tarefa de cada linha, como em `fracoesDaTarefa` (os
 * documentos sem linha na unidade — a tarefa vazia, a sem correspondência e a ligada só a linhas de outras unidades — seguem a
 * ordem), e a base delas, o maior entre o balancete e os documentos (a parte de cada tarefa nas divergências). Sem valor positivo
 * no balancete ou nos documentos, base zero.
 */
export function fracoesDosDocumentos(totalDoBalancete: number, comTarefa: Map<string, number>, semLinha: number): { linhas: Map<string, number>; base: number } {
  const soma = [...comTarefa.values()].filter((v) => v > 0).reduce((s, v) => s + v, 0);
  const documentos = soma + Math.max(semLinha, 0);
  const base = totalDoBalancete > 0 && documentos > 0 ? Math.max(totalDoBalancete, documentos) : 0;
  return { linhas: fracoesDaTarefa(totalDoBalancete, comTarefa, semLinha), base };
}

/**
 * O passo que levou o resto de um valor (01/12/2026, as divergências das tarefas): o da primeira parte fora da tarefa; nulo se a
 * tarefa levou tudo.
 */
export const passoDoResto = (partes: Parte[]): Nivel | null => partes.find((p) => p.nivel !== "TAREFA")?.nivel ?? null;

/** O nome da tarefa como se compara: sem espaços sobrando, em maiúsculas. */
export const tarefaNormalizada = (t: string | null | undefined) => (t ?? "").trim().replace(/\s+/g, " ").toUpperCase();

/** As colunas da Correspondência Tarefa × Linha (02/12/2026, pedido do Adão): a unidade e o departamento do custo, com o rótulo do modal. */
export const COLUNAS_DA_TAREFA = [
  { coluna: "PRODUCAO_MATRIZ", rotulo: "Produção (Matriz)", unidade: 1 },
  { coluna: "PRODUCAO_FILIAL", rotulo: "Produção (Filial)", unidade: 2 },
  { coluna: "DVV_MATRIZ", rotulo: "DVV (Matriz)", unidade: 1 },
  { coluna: "DVV_FILIAL", rotulo: "DVV (Filial)", unidade: 2 },
  { coluna: "DVV_SERVICOS", rotulo: "DVV (Serviços)", unidade: 3 },
  { coluna: "SERVICOS", rotulo: "Serviços", unidade: 3 },
] as const;
export type ColunaDaTarefa = (typeof COLUNAS_DA_TAREFA)[number]["coluna"];

/**
 * A coluna de um custo (02/12/2026): as despesas variáveis de venda na DVV da unidade; o resto, na Produção da Matriz ou da Filial ou
 * em Serviços (a CSM e a CSC). A unidade e o item da DRE do custo não mudam: a tarefa só escolhe a linha da unidade.
 */
export function colunaDoCusto(unidade: number, grupo: string): ColunaDaTarefa | null {
  if (unidade !== 1 && unidade !== 2 && unidade !== 3) return null;
  if (grupo === "DVV") return unidade === 1 ? "DVV_MATRIZ" : unidade === 2 ? "DVV_FILIAL" : "DVV_SERVICOS";
  return unidade === 1 ? "PRODUCAO_MATRIZ" : unidade === 2 ? "PRODUCAO_FILIAL" : "SERVICOS";
}

/**
 * As linhas das tarefas por coluna (02/12/2026, pedido do Adão; antes, pela filial do documento e uma linha por unidade). `naColuna`: a
 * linha da tarefa na coluna do custo, nula sem ela. `todas`: as linhas da tarefa nas outras colunas (as divergências citam).
 */
export function ligacoesDasTarefas(correspondencias: Array<{ coluna: string; tarefa: string; linhaId: string }>) {
  const porTarefa = new Map<string, Map<string, string>>();
  for (const c of correspondencias) {
    const t = tarefaNormalizada(c.tarefa);
    if (!t) continue;
    const m = porTarefa.get(t) ?? new Map<string, string>();
    m.set(c.coluna, c.linhaId);
    porTarefa.set(t, m);
  }
  const naColuna = (tarefa: string | null, coluna: string | null): string | null => (coluna ? (porTarefa.get(tarefaNormalizada(tarefa))?.get(coluna) ?? null) : null);
  const todas = (tarefa: string | null): string[] => [...new Set(porTarefa.get(tarefaNormalizada(tarefa))?.values() ?? [])];
  return { naColuna, todas };
}

/** Divide o valor: as frações da tarefa e, para o resto, o primeiro passo com pesos; sem nenhum, Sem Linha. */
export function alocar(valor: number, tarefa: Map<string, number>, passos: Passo[], chaveSemLinha: string): Parte[] {
  const partes: Parte[] = [];
  let resto = valor;
  for (const [linhaId, f] of tarefa) {
    const v = valor * f;
    partes.push({ linhaId, nivel: "TAREFA", valor: v });
    resto -= v;
  }
  if (Math.abs(resto) < 1e-9) return partes;
  for (const p of passos) {
    const pesos = p.pesos();
    const divisao = pesos?.size ? porPesos(resto, pesos) : [];
    if (divisao.length) {
      for (const [linhaId, v] of divisao) partes.push({ linhaId, nivel: p.nivel, valor: v });
      return partes;
    }
  }
  partes.push({ linhaId: chaveSemLinha, nivel: "SEM_LINHA", valor: resto });
  return partes;
}

/**
 * A receita com uma linha do resto (30/11/2026, a receita de montagem de Serviços): cada linha fica com o valor dela (a Receita
 * Prévia), e a linha do resto, com o que falta para o total da DRE (também a parte sem linha).
 */
export function comOResto(total: number, porLinha: Map<string, number>, linhaDoResto: string, chaveSemLinha: string): Parte[] {
  const exatas = [...porLinha].filter(([l]) => l !== linhaDoResto && l !== chaveSemLinha);
  const resto = total - exatas.reduce((s, [, v]) => s + v, 0);
  return [...exatas, [linhaDoResto, resto] as [string, number]]
    .filter(([, v]) => Math.abs(v) >= 1e-9)
    .map(([linhaId, valor]) => ({ linhaId, nivel: "RECEITA" as Nivel, valor }));
}

/** O número de uma obra (do código dela, G829003, ou do centro de obra, 1.98.00829003): os dígitos, sem os zeros à esquerda. */
export const numeroDaObra = (codigo: string | null | undefined) => (codigo ?? "").split(".").pop()!.replace(/\D/g, "").replace(/^0+/, "");
