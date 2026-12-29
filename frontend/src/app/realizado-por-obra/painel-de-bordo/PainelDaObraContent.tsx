"use client";

import { useQuery } from "@tanstack/react-query";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { ConfigurarGraficos } from "@/app/resultados-empresariais/components/ConfigurarGraficos";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { AVISO_DO_PAINEL, etapasDosCards, LegendaDoPainel, SecoesDosIndicadores, useCoresDoPainel } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { mensagemDeErro, TIPOS_NOS_PAINEIS } from "@/app/resultados-empresariais/services/relatoriosService";

import { SeletorVenda } from "../components/SeletorVenda";
import { realizadoObraService } from "../services/realizadoObraService";

const ROTULOS = { realizado: "Realizado", orcado: "Vendido" };

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): as abas,
 * os cards dos indicadores (só com o Acumulado) e os botões da lista de ações.
 */
const TOUR_DO_PAINEL_DA_OBRA: EtapaDoTour[] = [
  {
    titulo: "Painel de Bordo",
    texto:
      "Os indicadores de Cadastros Gerais / Analítico calculados com a DRE da venda escolhida, no período da obra, contra o Vendido. Os que usam o que a DRE da obra não tem, como as despesas e os centros de custo, ficam sem valor (—).",
  },
  {
    titulo: "Abas",
    alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
    texto: "Uma aba por tipo de indicador: Resultados, Operação, Performance, Eficiência e Precificação.",
  },
  ...etapasDosCards({ comparado: "o Vendido", soAcumulado: true }),
  {
    titulo: "Venda",
    acao: "Venda",
    texto: "Escolhe a venda (o código, o nome e a versão do vendido). A escolha vale também na tela Resultados do Realizado por Obra.",
  },
  {
    titulo: "Configurar Gráficos",
    acao: "Configurar Gráficos",
    texto: "Mostra ou esconde os valores escritos nos gráficos e troca entre barras e área.",
  },
];

/**
 * O Painel de Bordo do Realizado por Obra (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: uma aba
 * por tipo de indicador (Resultados, Operação, Performance, Eficiência e Precificação), em cards, com a DRE da venda escolhida na lista
 * Venda (a mesma dos Resultados): o Acumulado (o período da obra) contra o Vendido. Sem o Atual (18/12/2026, pedido do Adão: "não faz
 * sentido o valor Atual dos cards (apenas o acumulado)"); o gráfico mostra os meses da obra. As taxas por período, como o custo por dia,
 * são as da empresa nos meses da obra (painelDaObra.ts).
 */
export function PainelDaObraContent() {
  useRegistrarAcessoTela("/realizado-por-obra/painel-de-bordo");
  // As abas valem com a tela (todas as do tipo).
  const abas = TIPOS_NOS_PAINEIS.map((t) => ({ chave: t.aba, rotulo: t.nome, tipo: t.tipo }));
  const [abaGuardada, setAba] = useAbaLembrada("aba", "resultados");
  const atual = abas.find((a) => a.chave === abaGuardada) ?? abas[0];
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const consulta = useQuery({ queryKey: ["realizado-obra", "painel", atual.tipo], queryFn: () => realizadoObraService.painel(atual.tipo) });
  const dados = consulta.data;
  const ultimo = dados?.meses[dados.meses.length - 1];

  return (
    <RotulosDoGrafico.Provider value={ROTULOS}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          tour={TOUR_DO_PAINEL_DA_OBRA}
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
              <ConfigurarGraficos>
                <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
              </ConfigurarGraficos>
              <SeletorVenda doPainel />
            </div>
          }
        />
        <Abas rotulo="Painel de Bordo" ativa={atual.chave} onMudar={setAba} abas={abas.map(({ chave, rotulo }) => ({ chave, rotulo }))} />
        {consulta.isError ? (
          <div className="rounded-sm border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores da obra.")}</p>
          </div>
        ) : !dados ? (
          <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
        ) : dados.semVenda || !dados.obra ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Escolha a venda no campo Venda, na lista de ações (o botão Ações, as três barras em amarelo-ouro no fim da barra do topo).</p>
        ) : !ultimo ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">A venda não tem meses com o realizado gravado.</p>
        ) : (
          <div className="space-y-4">
            {dados.avisos.length ? (
              <div className={AVISO_DO_PAINEL}>
                <ul className="list-disc space-y-1 pl-5">
                  {dados.avisos.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {/* O período da obra no nome de cada departamento (18/12/2026: os cards só com o Acumulado). */}
            <SecoesDosIndicadores
              dados={dados}
              rotuloMes={dados.rotuloDoAcumulado || ultimo.rotulo}
              tipo={tipoGrafico}
              cores={cores}
              comRotulos={comRotulos}
              rotuloDoAcumulado={dados.rotuloDoAcumulado}
              soAcumulado
              legenda={<LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={dados?.cenarioOrcado ?? null} />}
            />
          </div>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
