/**
 * A divisão de um valor da DRE entre as linhas, nos Resultados por Linha (26/10/2026): a tarefa das requisições e das
 * notas fiscais leva a parte que os documentos explicam; o resto vai, inteiro, para o primeiro passo que tiver pesos — a
 * regra do centro, a obra, os percentuais por linha do rateio fixo (26/10/2026), a regra do rateio e o volume da
 * unidade, nesta ordem (a Alocação nas Linhas) —, e o que nenhum passo leva fica Sem Linha. A obra vale pela atividade dela nas
 * linhas no mês; sem ela, o custo vai para a Sem Tarefa da unidade (01/12/2026, pedido do Adão), em vez da atividade da obra no
 * exercício. Cada parte guarda o passo, para a Conferência.
 */

export type Nivel = "RECEITA" | "TAREFA" | "CENTRO" | "OBRA" | "SEM_TAREFA" | "FIXO" | "RATEIO" | "UNIDADE" | "SEM_LINHA";

export const ROTULO_DO_NIVEL: Record<Nivel, string> = {
  RECEITA: "Receita Prévia",
  TAREFA: "Tarefa",
  CENTRO: "Regra do Centro",
  OBRA: "Obra",
  SEM_TAREFA: "Sem Tarefa",
  FIXO: "Percentual Fixo",
  RATEIO: "Regra do Rateio",
  UNIDADE: "Volume da Unidade",
  SEM_LINHA: "Sem Linha",
};

/** A chave da linha Sem Linha de uma unidade (o que nenhum passo levou a uma linha). */
export const semLinha = (unidade: number) => `SEM_LINHA|${unidade}`;

/**
 * A chave da linha Sem Tarefa de uma unidade (01/12/2026, pedido do Adão): o custo de um centro de obra sem tarefa com linha na
 * unidade (a tarefa vazia, a sem linha ou sem documento no mês) cuja obra não teve atividade nas linhas do custo no mês — antes,
 * ia pela atividade da obra no exercício. Ela aparece nas Divergências da competência.
 */
export const semTarefa = (unidade: number) => `SEM_TAREFA|${unidade}`;

/** Uma chave fora do cadastro de linhas (a Sem Linha ou a Sem Tarefa): a unidade e se é a Sem Tarefa; nula numa linha do cadastro. */
export function chaveForaDasLinhas(chave: string): { unidade: number; semTarefa: boolean } | null {
  const [tipo, u] = chave.split("|");
  return tipo === "SEM_LINHA" || tipo === "SEM_TAREFA" ? { unidade: Number(u), semTarefa: tipo === "SEM_TAREFA" } : null;
}

/** A chave de um registro gravado (a linha, ou a Sem Linha ou a Sem Tarefa da unidade). */
export const chaveDoGravado = (x: { linhaId: string | null; unidade: number; semTarefa?: boolean }) => x.linhaId ?? (x.semTarefa ? semTarefa(x.unidade) : semLinha(x.unidade));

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

/**
 * As linhas das tarefas por unidade (01/12/2026, pedido do Adão: uma linha por unidade). A mesma tarefa, na mesma filial, pode
 * ir a uma linha de cada unidade (PRÉ-FABRICADO à Estrutura na Matriz e à Montagem em Serviços). `naUnidade`: a correspondência
 * da filial do documento com uma linha da unidade; sem ela, a de qualquer filial; nula sem nenhuma. `todas`: as linhas da tarefa
 * em todas as unidades (as divergências citam as de outras unidades).
 */
export function ligacoesDasTarefas(correspondencias: Array<{ filial: number | null; tarefa: string; linhaId: string }>, unidadeDaLinha: Map<string, number>) {
  const porTarefa = new Map<string, Array<{ filial: number | null; linhaId: string; unidade: number }>>();
  for (const c of correspondencias) {
    const unidade = unidadeDaLinha.get(c.linhaId);
    if (unidade === undefined) continue;
    const t = tarefaNormalizada(c.tarefa);
    porTarefa.set(t, [...(porTarefa.get(t) ?? []), { filial: c.filial, linhaId: c.linhaId, unidade }]);
  }
  const naUnidade = (filial: number | null, tarefa: string | null, unidade: number): string | null => {
    const xs = (porTarefa.get(tarefaNormalizada(tarefa)) ?? []).filter((x) => x.unidade === unidade);
    return (xs.find((x) => x.filial !== null && x.filial === filial) ?? xs.find((x) => x.filial === null))?.linhaId ?? null;
  };
  const todas = (filial: number | null, tarefa: string | null): string[] => {
    const unidades = [...new Set((porTarefa.get(tarefaNormalizada(tarefa)) ?? []).map((x) => x.unidade))].sort((x, y) => x - y);
    return unidades.map((u) => naUnidade(filial, tarefa, u)).filter((l): l is string => l !== null);
  };
  return { naUnidade, todas };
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
