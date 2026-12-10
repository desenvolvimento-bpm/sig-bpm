/**
 * A unidade de uma movimentação ou de um centro (09/12/2026): a mais comum dos colaboradores do Lançamento Inicial no centro e no cargo
 * ou, sem eles, só no centro (a regra da aba Realizado); sem nenhum, a do cadastro do centro (que a produção quase não preenche). Usada
 * pelos filtros do Painel de Bordo e (10/12/2026) pelo Quadro de Lotação vigente por colaborador (colaboradoresVigentes.ts).
 */
export function unidadesDoQuadro(
  carga: Array<{ centroCustoId: string; funcaoId: string; unidadeNegocioId: string }>,
  doCadastro: ReadonlyMap<string, string | null>,
): (centro: string, funcao?: string) => string | null {
  const contagem = new Map<string, Map<string, number>>();
  for (const i of carga) {
    for (const chave of [`${i.centroCustoId}|${i.funcaoId}`, i.centroCustoId]) {
      const m = contagem.get(chave) ?? new Map<string, number>();
      m.set(i.unidadeNegocioId, (m.get(i.unidadeNegocioId) ?? 0) + 1);
      contagem.set(chave, m);
    }
  }
  const maisComum = (chave: string) => {
    const m = contagem.get(chave);
    return m ? [...m].sort((a, b) => b[1] - a[1])[0][0] : null;
  };
  return (centro, funcao) => (funcao ? maisComum(`${centro}|${funcao}`) : null) ?? maisComum(centro) ?? doCadastro.get(centro) ?? null;
}
