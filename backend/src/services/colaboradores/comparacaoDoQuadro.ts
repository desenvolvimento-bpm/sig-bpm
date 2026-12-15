import { identidadesDe } from "../../lib/identidades.js";
import { getPrismaClient } from "../../config/prisma.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { calcularCenario, cenariosMarcados } from "../cenarios/indicadoresDoCenario.js";
import { mesesDaLinha } from "../cenarios/quadroDoCenario.js";
import { IND, nomeDo } from "../relatorios/indicadoresDoSistema.js";
import { indicadoresDaOperacao } from "./indicadoresDaOperacao.js";

/**
 * A Comparação do Quadro de Lotação com um cenário (09/11/2026, etapa 4 da Gestão de Colaboradores): os cenários marcados
 * (Forecast, Orçamento, Anterior e Vendido, de qualquer exercício, como a Comparação de Resultados Empresariais; num de outro
 * exercício, valem os mesmos meses). Do cenário escolhido:
 *
 * - os indicadores do Painel de Bordo, mês a mês, pelo nome no cadastro dos indicadores (os mesmos do Apurar): Quadro de
 *   Lotação Total, Turnover e Abertura de Vagas x Contratações;
 * - nos analíticos com linhas na aba Quadro de Lotação, os colaboradores de cada centro de custo em cada mês (a aba
 *   Realizado compara centro a centro).
 */
/** Os indicadores da comparação, pelo ID (19/11/2026): os nomes atuais do cadastro. */
export const NOMES_DOS_INDICADORES = {
  get quadroDeLotacao() {
    return nomeDo(IND.QUADRO_TOTAL);
  },
  get turnover() {
    return nomeDo(IND.TURNOVER);
  },
  get contratacoes() {
    return nomeDo(IND.CONTRATACOES);
  },
};
export const MARCACOES_COMPARAVEIS: MarcacaoCenario[] = ["PREVISAO", "ORCAMENTO_EMPRESARIAL", "RESULTADOS_ANTERIORES", "RESULTADOS_VENDIDOS"];

/** O cenário de uma marcação (null: nenhum marcado com ela). */
async function cenarioDaMarcacao(marcacao: MarcacaoCenario) {
  return getPrismaClient().cenario.findFirst({ where: { marcacao }, select: { id: true, nome: true, ano: true, tipo: true } });
}

/** Os colaboradores de cada centro em cada mês, na aba Quadro de Lotação do analítico; null sem linhas (ou num sintético). */
export async function colaboradoresPorCentro(cenario: { id: string; tipo: string }, porFuncao = false) {
  if (cenario.tipo !== "ANALITICO") return null;
  const linhas = await getPrismaClient().cenarioLotacao.findMany({ where: { cenarioId: cenario.id }, select: { centroCustoId: true, funcaoId: true, meses: true, centroCusto: { select: { origemId: true } } } });
  if (!linhas.length) return null;
  // O centro de cada linha no Quadro de Lotação (14/12/2026): a identidade do centro de origem da cópia do cenário (os Exercícios: o
  // Quadro grava a identidade); a cópia sem origem fica com o id dela, fora dos centros do Quadro.
  const identidade = await identidadesDe("centroCusto", linhas.flatMap((l) => (l.centroCusto.origemId ? [l.centroCusto.origemId] : [])));
  const centroDa = (l: (typeof linhas)[number]) => (l.centroCusto.origemId ? (identidade.get(l.centroCusto.origemId) ?? l.centroCusto.origemId) : l.centroCustoId);
  // Por centro ("centroId") ou, com `porFuncao` (16/11/2026: a aba Realizado por função), por centro e função ("centroId|funcaoId").
  const porCentro = new Map<string, number[]>();
  for (const l of linhas) {
    const chave = porFuncao ? `${centroDa(l)}|${l.funcaoId}` : centroDa(l);
    const s = porCentro.get(chave) ?? Array<number>(12).fill(0);
    mesesDaLinha(l.meses).forEach((m, k) => (s[k] += m.colaboradores));
    porCentro.set(chave, s);
  }
  return porCentro;
}

export const comparacaoDoQuadroService = {
  /**
   * Os cenários marcados: as opções da Comparação. Só os congelados (08/12/2026, pedido do Adão) e os das marcações de `manter` (as
   * escolhas guardadas no navegador), como na Comparação de Resultados Empresariais.
   */
  opcoes: (manter: MarcacaoCenario[] = []) => cenariosMarcados(manter),

  /** O cenário de uma marcação e os indicadores dele mês a mês (null: nenhum cenário com a marcação). */
  async doCenario(marcacao: MarcacaoCenario) {
    const c = await cenarioDaMarcacao(marcacao);
    if (!c) return null;
    const [calc, porCentro, operacao] = await Promise.all([calcularCenario(c.id), colaboradoresPorCentro(c), indicadoresDaOperacao()]);
    const serie = (nome: string) => {
      const i = calc.indicadores.find((x) => x.indicador.nome === nome);
      return Array.from({ length: 12 }, (_, k) => {
        const v = i?.partes[k]?.valor;
        return v === null || v === undefined || !Number.isFinite(v) ? null : v;
      });
    };
    return {
      cenario: { id: c.id, nome: c.nome, ano: c.ano, analitico: c.tipo === "ANALITICO", porCentro: porCentro !== null },
      indicadores: {
        quadroDeLotacao: serie(NOMES_DOS_INDICADORES.quadroDeLotacao),
        turnover: serie(NOMES_DOS_INDICADORES.turnover),
        contratacoes: serie(NOMES_DOS_INDICADORES.contratacoes),
      },
      // Os da aba Operação do Painel de Bordo (09/12/2026), pelo ID do indicador: o de mesmo nome no cenário.
      operacao: Object.fromEntries(operacao.map((o) => [o.id, serie(o.nome)])),
    };
  },

  cenarioDaMarcacao,
};
