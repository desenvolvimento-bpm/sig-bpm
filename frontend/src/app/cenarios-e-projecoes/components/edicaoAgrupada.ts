import { agrupaNaVisao, agruparResultados, codigoAgrupado } from "@/lib/custosDeServicosAgrupados";
import type { LinhaResultado, Resultados } from "@/app/resultados-empresariais/services/relatoriosService";

import { reajustar } from "./EdicaoDialogs";

/**
 * A edição da DRE dos cenários sintéticos com as linhas agrupadas (03/12/2026, pedido do Adão: "o CS deve somar as referências de CSM e
 * CSC, antes de devolver para tela para ser editado pelo usuário"). Na aba Serviços, a tabela mostra o CUSTOS DE SERVIÇOS (CS) e as
 * receitas de serviços (lib/custosDeServicosAgrupados), e elas se editam como as outras linhas; o que se grava vai às contas de origem
 * (o CSM e o CSC; a Receita Bruta de Montagem e a Complementar; a Líquida de Montagem e a Complementar), antes de ir ao servidor, que
 * continua só com as contas de origem:
 * - o reajuste percentual dos marcados: o mesmo % em cada conta de origem;
 * - o valor digitado (ou recalculado) de uma célula e o reajuste absoluto dos marcados: o valor novo da linha agrupada dividido entre as
 *   contas de origem na proporção dos valores delas naquele mês, antes da edição; com as duas em zero no mês, na proporção do total do
 *   exercício delas (os sintéticos não têm a referência de cada conta); com ele também em zero, tudo na conta do CSM (ou na receita de
 *   montagem).
 */

type Alteracao = { linha: string; mes: number; valor: number };

const arredondar = (v: number) => Math.round(v * 100) / 100;
const somar = (vs: number[]) => vs.reduce((s, v) => s + v, 0);

/**
 * Os pesos de cada conta de origem pelos valores dela: a proporção do valor na soma; com a soma em zero e valores com sinais opostos
 * (100 e -100), a proporção do valor absoluto; com todos em zero, nenhum (null).
 */
function pesos(valores: number[]): number[] | null {
  const soma = somar(valores);
  if (Math.abs(soma) >= 0.005) return valores.map((v) => v / soma);
  const absolutos = valores.map(Math.abs);
  const somaAbsoluta = somar(absolutos);
  return somaAbsoluta >= 0.005 ? absolutos.map((v) => v / somaAbsoluta) : null;
}

/**
 * O valor novo de uma linha agrupada dividido entre as contas de origem (a primeira é a do CSM ou a receita de montagem): a diferença
 * para a soma atual vai a cada uma pelo peso dela no mês (`atuais`); sem valores no mês, pelo total do exercício (`totais`); sem ele,
 * tudo na primeira. Em duas casas, com o resto do arredondamento na de maior peso: as contas somam o valor novo.
 */
export function dividirEntreAsOrigens(novo: number, atuais: number[], totais: number[]): number[] {
  const p = pesos(atuais) ?? pesos(totais) ?? atuais.map((_, k) => (k === 0 ? 1 : 0));
  const diferenca = novo - somar(atuais);
  const valores = atuais.map((v, k) => arredondar(v + diferenca * p[k]));
  const resto = arredondar(novo - somar(valores));
  if (resto !== 0) {
    const maior = p.reduce((m, x, k) => (Math.abs(x) > Math.abs(p[m]) ? k : m), 0);
    valores[maior] = arredondar(valores[maior] + resto);
  }
  return valores;
}

/** A primeira origem: a do CSM ou a receita de montagem (a que fica com tudo quando as duas estão em zero). */
const primeiro = (codigo: string) => codigo.startsWith("CSM.") || codigo === "ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM" || codigo === "ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM";

export type EdicaoAgrupada = {
  /** As linhas da tela, pelo código: com o agrupamento, as agrupadas no lugar das de origem. */
  linhas: Map<string, LinhaResultado>;
  /** A linha da tela se edita: uma conta editável ou uma agrupada com as contas de origem editáveis. */
  editavel: (codigo: string) => boolean;
  /** A linha da tela é agrupada (as alterações dela vão às contas de origem). */
  agrupada: (codigo: string) => boolean;
  /** A regra de uma linha agrupada para os modais: para onde vai o valor ("O valor vai ao CSM e ao CSC, na proporção…"). */
  regraNoTexto: (codigo: string) => string;
  /**
   * As alterações das linhas da tela levadas às contas de origem: com `percentual` (o reajuste percentual dos marcados), o mesmo % em
   * cada uma; sem ele, o valor novo dividido pela regra de `dividirEntreAsOrigens`. As contas que não mudam ficam de fora (se nenhuma
   * muda, vai a primeira, como na gravação das outras linhas).
   */
  paraAsOrigens: (alteracoes: Alteracao[], percentual?: number | null) => Alteracao[];
};

/** A edição de uma visão da DRE do cenário: com o agrupamento (o Consolidado e Serviços), as linhas agrupadas e as origens delas. */
export function edicaoAgrupada(dados: Resultados, editaveis: Set<string>, visao: number): EdicaoAgrupada {
  const agrupa = agrupaNaVisao(visao === 0 ? { consolidado: true } : { unidade: visao });
  const naTela = agrupa ? agruparResultados(dados) : dados;
  const linhas = new Map(naTela.linhas.map((l) => [l.codigo, l]));
  // As contas de origem de cada linha agrupada, com a do CSM (ou a receita de montagem) primeiro.
  const origens = new Map<string, LinhaResultado[]>();
  if (agrupa) {
    for (const l of dados.linhas) {
      const alvo = codigoAgrupado(l.codigo);
      if (alvo) origens.set(alvo, [...(origens.get(alvo) ?? []), l]);
    }
    for (const os of origens.values()) os.sort((a, b) => Number(primeiro(b.codigo)) - Number(primeiro(a.codigo)));
  }
  const indiceDoMes = new Map(dados.meses.map((m, i) => [m.mes, i]));
  const editavel = (codigo: string) => {
    const os = origens.get(codigo);
    return os ? os.every((o) => editaveis.has(o.codigo)) : editaveis.has(codigo);
  };
  const regraNoTexto = (codigo: string) => {
    const os = origens.get(codigo) ?? [];
    // Os departamentos pela sigla (o CSM, o CSC); as receitas pelo nome (a Receita Bruta de Montagem…).
    const doCS = os.some((o) => /^CS[MC]\./.test(o.codigo));
    const nomes = os.map((o) => (doCS ? o.grupoSigla : o.descricao));
    const a = doCS ? "ao" : "à";
    if (nomes.length < 2) return nomes.length ? `O valor vai ${a} ${nomes[0]}.` : "";
    const destino = nomes.map((n) => `${a} ${n}`).join(" e ");
    return doCS
      ? `O valor vai ${destino}, na proporção dos valores deles no mês (com os dois em zero, na do total do exercício; com ele também em zero, tudo no ${nomes[0]}).`
      : `O valor vai ${destino}, na proporção dos valores delas no mês (com as duas em zero, na do total do exercício; com ele também em zero, tudo na ${nomes[0]}).`;
  };
  const paraAsOrigens = (alteracoes: Alteracao[], percentual?: number | null) =>
    alteracoes.flatMap((a) => {
      const os = origens.get(a.linha);
      const i = indiceDoMes.get(a.mes);
      if (!os || i === undefined) return [a];
      const atuais = os.map((o) => o.meses[i]?.valor ?? 0);
      const novos =
        typeof percentual === "number"
          ? atuais.map((v) => reajustar(v, "PERCENTUAL", percentual))
          : dividirEntreAsOrigens(a.valor, atuais, os.map((o) => o.total.valor ?? 0));
      const mudam = os.map((o, k) => ({ linha: o.codigo, mes: a.mes, valor: novos[k] })).filter((x, k) => Math.abs(x.valor - atuais[k]) >= 0.005);
      return mudam.length ? mudam : [{ linha: os[0].codigo, mes: a.mes, valor: novos[0] }];
    });
  return { linhas, editavel, agrupada: (codigo) => origens.has(codigo), regraNoTexto, paraAsOrigens };
}
