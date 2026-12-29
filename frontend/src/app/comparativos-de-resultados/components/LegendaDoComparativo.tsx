"use client";

import { corDaMarcacao } from "@/app/resultados-empresariais/components/cenariosDoProva";
import { RotulosDoGrafico, type TipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { LegendaDoPainel, useCoresDoPainel } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";

import type { Comparativo } from "../services/comparativosService";

/**
 * A legenda das cores das telas Resultados e Painel de Bordo do comparativo (08/12/2026, pedido do Adão: “deixe a legenda (melhor, até
 * 5%, pior, orçamento, realizado...) em Resultados também”), a do Painel de Bordo de Resultados Empresariais: os sinais (Melhor, Até 5%
 * Var. e Pior, nas cores da Acessibilidade) e as séries — a referência no quadrado amarelo-ouro do realizado, com o rótulo dela, e as
 * comparações disponíveis: com uma, no preto do orçado, com o nome dela no fim (“(vs. …)”); com duas a quatro, cada uma na cor da posição
 * dela, com o nome do cenário na dica. `tipo`: o dos gráficos do Painel de Bordo (na área, a linha no lugar do quadrado). `semSinais`
 * (08/12/2026, pedido do Adão): na tela Resultados, só as séries — a tabela não pinta os sinais.
 */
export function LegendaDasCores({ c, tipo = "barras", semSinais = false }: { c: Comparativo; tipo?: TipoGrafico; semSinais?: boolean }) {
  const [cores] = useCoresDoPainel();
  const disponiveis = c.comparacoes.filter((x) => x.disponivel);
  const comparados = disponiveis.length > 1 ? disponiveis.map((x) => ({ rotulo: x.rotulo, cor: corDaMarcacao(x.posicao), dica: `${x.rotulo}: ${x.nome}` })) : undefined;
  return (
    <RotulosDoGrafico.Provider value={{ realizado: c.referencia?.rotulo ?? "Referência", orcado: disponiveis[0]?.rotulo ?? "Comparado" }}>
      <LegendaDoPainel tipo={tipo} cores={cores} comparado={disponiveis.length === 1 ? disponiveis[0].nome : null} comparados={comparados} semSinais={semSinais} />
    </RotulosDoGrafico.Provider>
  );
}

/**
 * Os Valores de Referência indisponíveis (o cenário excluído ou particular de outro usuário): a tela fica bloqueada, no destaque
 * vermelho, até alguém escolher outros no Configurar (à direita do título, nas duas telas).
 */
export function ReferenciaIndisponivel({ c }: { c: Comparativo }) {
  return (
    <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
      Os Valores de Referência ({c.referencia?.nome ?? "nenhum"}) não estão disponíveis{c.referencia?.motivo ? `: ${c.referencia.motivo}` : ""}.{" "}
      {c.podeAlterar ? "Use Configurar, na lista de ações, para escolher outros." : "Quem criou o comparativo pode escolher outros."}
    </p>
  );
}

/**
 * O aviso das comparações fora da tela (o cenário excluído ou particular de outro usuário), no destaque padrão, com o motivo de cada
 * uma; com nenhuma disponível, `soReferencia` (“a tabela mostra só a referência”). Quem altera o comparativo escolhe outras no
 * Configurar.
 */
export function AvisoDasComparacoesFora({ c, soReferencia }: { c: Comparativo; soReferencia: string }) {
  const fora = c.comparacoes.filter((x) => !x.disponivel);
  if (!fora.length) return null;
  const lista = fora.map((x) => `${x.nome} (${x.motivo})`).join("; ");
  return (
    <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
      {fora.length === c.comparacoes.length
        ? `Nenhum dos Valores para Comparação está disponível (${lista}): ${soReferencia}.`
        : `Ficam fora da tela os Valores para Comparação indisponíveis: ${lista}.`}
      {c.podeAlterar ? " Para escolher outros, use Configurar." : ""}
    </p>
  );
}
