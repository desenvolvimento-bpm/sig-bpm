/**
 * As regras das linhas da DRE nas exportações (22/10/2026), as mesmas das telas (frontend: NiveisDRE.tsx).
 *
 * Os dois totais da ROL da estrutura: o primeiro (no topo) sai quando o segundo (depois da receita bruta e dos impostos)
 * está nas linhas; nas visões com um só (Despesas, Extra-Operacional, RN e Leben), ele fica.
 */
const PRIMEIRO_TOTAL_DA_ROL = "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL";
const TOTAL_DA_ROL = "ROL.RECEITA_OPERACIONAL_LIQUIDA_ROL";

export const semPrimeiroTotalDaRol = <L extends { codigo: string }>(linhas: L[]) =>
  linhas.some((l) => l.codigo === TOTAL_DA_ROL) ? linhas.filter((l) => l.codigo !== PRIMEIRO_TOTAL_DA_ROL) : linhas;

/** As linhas de resultado (a ROL, CPV, MB, MC, DFO, EBITDA, EBIT, NOPAT, RF, DF e RL): o fundo mais forte. */
const LINHAS_DE_RESULTADO = new Set([
  PRIMEIRO_TOTAL_DA_ROL,
  TOTAL_DA_ROL,
  "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV",
  "MB.MARGEM_BRUTA_MB",
  "MC.MARGEM_DE_CONTRIBUICAO_MC",
  "DFO.DESPESA_FIXA_OPERACIONAL_DFO",
  "EBITDA.LUCRO_OPERACIONAL_EBITDA",
  "EBIT.MARGEM_LIQUIDA_EBIT",
  "NOPAT.LUCRO_OPERACIONAL_LIQUIDO_NOPAT",
  "NOPAT.RECEITAS_FINANCEIRAS_RF",
  "NOPAT.DESPESAS_FINANCEIRAS_DF",
  "RL.RESULTADO_LIQUIDO_RL",
]);

/**
 * O fundo da linha (02/12/2026, pedido do Adão: um tom acima, como nas telas): as contas sem fundo, as atribuições no amarelo claro, os
 * totais dos grupos (PS, ROB, IRB, CPP, CSM, CSC, DVV, DL, DT, DC, DA, DML, RFC, RFNC, DFC e DFNC) no amarelo de antes das linhas de
 * resultado e as linhas de resultado num amarelo mais forte, mais claro que o dos rótulos.
 */
export type FundoDaDRE = "item" | "atribuicao" | "total" | "resultado";

/**
 * O fundo de cada linha das `linhas` (a tabela inteira): o total de um grupo é o nível 0 da estrutura, como nas telas (NiveisDRE.tsx,
 * `estrutura`) — o código de duas partes ("CPP.CUSTOS_…") ou o de três partes sem o total de duas do mesmo grupo
 * ("DFNC.DFNC.DESPESAS_…"); o de três partes de um grupo com total é atribuição ("CPP.MOD.MAO_…").
 */
export function fundosDaDRE(linhas: Array<{ codigo: string; tipo: string }>) {
  const partes = (c: string) => c.split(".");
  const grupos = new Set(linhas.filter((l) => l.tipo !== "ITEM" && partes(l.codigo).length === 2).map((l) => partes(l.codigo)[0]));
  return (l: { codigo: string; tipo: string }): FundoDaDRE => {
    if (l.tipo === "ITEM") return "item";
    if (LINHAS_DE_RESULTADO.has(l.codigo)) return "resultado";
    const p = partes(l.codigo);
    return p.length > 2 && grupos.has(p[0]) ? "atribuicao" : "total";
  };
}
