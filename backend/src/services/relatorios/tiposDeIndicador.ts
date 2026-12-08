/**
 * Os tipos de indicador (07/12/2026, pedido do Adão: a Reformulação dos Indicadores). Cada indicador do cadastro tem um tipo — uma
 * aba de Cadastros Gerais / Analítico e dos Painéis de Bordo (Fechamento Mensal, Resultados Empresariais, Realizado por Obra e
 * Cenários) — e um departamento (o do cadastro Departamentos; sem ele, o Consolidado), no lugar dos antigos cadastros do Painel de
 * Bordo (os cards de Resultados e Performance) e dos Indicadores (por grupo). A ordem vale dentro do tipo e do departamento.
 */
export const TIPOS_DE_INDICADOR = ["RESULTADOS", "PERFORMANCE", "EFICIENCIA", "OPERACAO", "PRECIFICACAO"] as const;
export type TipoDeIndicador = (typeof TIPOS_DE_INDICADOR)[number];

export const ROTULO_DO_TIPO: Record<TipoDeIndicador, string> = {
  RESULTADOS: "Resultados",
  PERFORMANCE: "Performance",
  EFICIENCIA: "Eficiência",
  OPERACAO: "Operação",
  PRECIFICACAO: "Precificação",
};

/** O código da aba do tipo (nas chaves das permissões: `relatorio_painel.eficiencia`, `cadastro_analitico.operacao`…). */
export const ABA_DO_TIPO: Record<TipoDeIndicador, string> = {
  RESULTADOS: "resultados",
  PERFORMANCE: "performance",
  EFICIENCIA: "eficiencia",
  OPERACAO: "operacao",
  PRECIFICACAO: "precificacao",
};

export const ehTipoDeIndicador = (t: unknown): t is TipoDeIndicador => typeof t === "string" && (TIPOS_DE_INDICADOR as readonly string[]).includes(t);

/** O tipo da aba ("eficiencia" → EFICIENCIA), ou null. */
export const tipoDaAba = (aba: string): TipoDeIndicador | null => TIPOS_DE_INDICADOR.find((t) => ABA_DO_TIPO[t] === aba) ?? null;

/** A entidade do cadastro do tipo (Cadastros Gerais / Analítico): "indicadores-resultados"… */
export const ENTIDADE_DO_TIPO: Record<TipoDeIndicador, string> = Object.fromEntries(TIPOS_DE_INDICADOR.map((t) => [t, `indicadores-${ABA_DO_TIPO[t]}`])) as Record<
  TipoDeIndicador,
  string
>;
export const tipoDaEntidade = (entidade: string): TipoDeIndicador | null => TIPOS_DE_INDICADOR.find((t) => ENTIDADE_DO_TIPO[t] === entidade) ?? null;

/** O departamento dos indicadores sem departamento: a empresa toda. */
export const CONSOLIDADO = "Consolidado";

type DepartamentoComUnidade = { id: string; nome: string; ordem: number; ativo: boolean; unidadeNegocio: { nome: string } };

/**
 * Os departamentos com o nome que os indicadores mostram: o nome, ou, quando dois têm o mesmo (a Produção da Matriz e a da
 * Filial), o nome com a unidade entre parênteses — "Produção (Matriz)".
 */
export function rotulosDosDepartamentos<T extends DepartamentoComUnidade>(ds: T[]): Array<T & { rotulo: string }> {
  const contagem = new Map<string, number>();
  for (const d of ds) contagem.set(d.nome, (contagem.get(d.nome) ?? 0) + 1);
  return ds.map((d) => ({ ...d, rotulo: (contagem.get(d.nome) ?? 0) > 1 ? `${d.nome} (${d.unidadeNegocio.nome})` : d.nome }));
}

/** Os departamentos do cadastro, na ordem, com o nome dos indicadores (`rotulo`). */
export async function departamentosDosIndicadores(db: {
  departamento: { findMany: (a: { orderBy: { ordem: "asc" }; select: Record<string, unknown> }) => Promise<unknown[]> };
}): Promise<Array<DepartamentoComUnidade & { rotulo: string }>> {
  const ds = (await db.departamento.findMany({
    orderBy: { ordem: "asc" },
    select: { id: true, nome: true, ordem: true, ativo: true, unidadeNegocio: { select: { nome: true } } },
  })) as DepartamentoComUnidade[];
  return rotulosDosDepartamentos(ds);
}
