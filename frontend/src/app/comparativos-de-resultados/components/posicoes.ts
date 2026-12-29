import type { MarcacaoComparavel } from "@/app/resultados-empresariais/services/relatoriosService";

/**
 * As posições dos Valores para Comparação (08/12/2026, os Comparativos de Resultados; as mesmas do servidor,
 * comparativosResultadosService.ts): cada uma com as cores de um dos cenários da Comparação PROVA dos Resultados Empresariais — a
 * primeira no preto e cinza do orçado, a segunda no cinza do Forecast, a terceira no ouro forte do Vendido e a quarta no ouro fraco do
 * Anterior. A marcação é só a chave da posição (a cor e o campo `prova` das linhas), e não a do cenário escolhido.
 */
export const POSICOES: MarcacaoComparavel[] = ["ORCAMENTO_EMPRESARIAL", "PREVISAO", "RESULTADOS_VENDIDOS", "RESULTADOS_ANTERIORES"];
