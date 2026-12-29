"use client";

import { type ReactNode } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { corDaMarcacao, type CenarioDoProva } from "@/app/resultados-empresariais/components/cenariosDoProva";
import { ExportarRelatorio } from "@/app/resultados-empresariais/components/ExportarRelatorio";
import { RotulosDoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { etapasDosCards, rotuloDoMesDosCards, SecoesDosIndicadores, useCoresDoPainel } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { etapasDasVariacoes, ExportarVariacoes, VisaoVariacoes, type FonteDasVariacoes } from "@/app/resultados-empresariais/painel-de-bordo/VisaoVariacoes";
import { mensagemDeErro, TIPOS_DE_INDICADOR, TIPOS_NOS_PAINEIS } from "@/app/resultados-empresariais/services/relatoriosService";

import { ETAPA_DO_COMPARATIVO } from "../../components/BarraDoComparativo";
import { ConfigurarComparativo } from "../../components/ComparativoDialog";
import { AvisoDasComparacoesFora, LegendaDasCores, ReferenciaIndisponivel } from "../../components/LegendaDoComparativo";
import { useMesDoComparativo } from "../../components/mesDoComparativo";
import { comparativosService } from "../../services/comparativosService";

/** As abas, como as do Painel de Bordo de Resultados Empresariais: Variações e uma por tipo de indicador. */
const ABAS = [{ chave: "variacoes", rotulo: "Variações" }, ...TIPOS_NOS_PAINEIS.map((t) => ({ chave: t.aba, rotulo: t.nome }))];

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const Erro = ({ erro, padrao }: { erro: unknown; padrao: string }) => (
  <div className="rounded-sm border border-red-200 bg-red-50 p-4">
    <p className="text-sm text-red-700">{mensagemDeErro(erro, padrao)}</p>
  </div>
);
/** O destaque padrão (a borda esquerda amarelo-ouro), para os avisos dos dados, como na tela Resultados do comparativo. */
const Aviso = ({ children }: { children: ReactNode }) => <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">{children}</p>;

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): a barra
 * do comparativo, as abas, as partes da aba aberta e os botões da lista de ações.
 */
function tourDoPainelDoComparativo(naAbaVariacoes: boolean, doTipo: boolean): EtapaDoTour[] {
  return [
    {
      titulo: "Painel de Bordo",
      texto:
        "O Painel de Bordo de Resultados Empresariais com os valores do comparativo: os indicadores dos Valores de Referência contra cada um dos Valores para Comparação, no mês e no acumulado.",
    },
    ETAPA_DO_COMPARATIVO,
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Variações e uma aba por tipo de indicador: Resultados, Operação, Performance, Eficiência e Precificação.",
      semAlvo: "As abas aparecem com os Valores de Referência disponíveis.",
    },
    ...(naAbaVariacoes ? etapasDasVariacoes({ comLupa: false, contra: "as comparações" }) : doTipo ? etapasDosCards({ comparado: "cada comparação" }) : []),
    {
      titulo: "Configurar",
      acao: "Configurar",
      texto:
        "Abre o modal do comparativo: o Nome, os valores e a Visualização, que só quem o criou e os Administradores alteram, e os Gráficos (o Período, os Rótulos e o Tipo), que valem só para você.",
    },
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: naAbaVariacoes
        ? "Leva as variações de todas as unidades a um arquivo Excel ou PDF."
        : "Leva os indicadores da aba, com o mês e o acumulado de cada comparação, a um arquivo Excel ou PDF.",
    },
  ];
}

/**
 * O Painel de Bordo de um comparativo (08/12/2026, pedido do Adão: “Crie as telas Resultados e Painel de Bordo”), como o de Resultados
 * Empresariais, já com a Reformulação dos Indicadores: a aba Variações e uma aba por tipo de indicador (Resultados, Performance,
 * Eficiência, Operação e Precificação), em cards — os Valores de Referência no lugar do realizado e os Valores para Comparação no lugar
 * do orçado (com uma comparação, os cards da Comparação Padrão; com duas a quatro, os cards PROVA, cada comparação na cor da posição
 * dela, como nas colunas da tela Resultados). Sem a Comparação dos Resultados Empresariais e sem os extratos. O Configurar
 * (`ConfigurarComparativo`, 08/12/2026, pedido do Adão), no lugar do Configurar Gráficos, abre o modal do comparativo com os Gráficos
 * (o Período, os Rótulos e o Tipo) no fim, como na tela Resultados.
 */
export function ComparativoPainelContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela(`/comparativos-de-resultados/${id}/painel-de-bordo`);
  const consulta = useQuery({ queryKey: ["comparativos-resultados", "comparativo", id], queryFn: () => comparativosService.obter(id) });
  const c = consulta.data;
  const pedida = useSearchParams().get("aba");
  const [abaGuardada, setAba] = useAbaLembrada("aba", pedida ?? "resultados");
  const aba = ABAS.some((a) => a.chave === abaGuardada) ? abaGuardada : "resultados";
  const doTipo = TIPOS_DE_INDICADOR.find((t) => t.aba === aba);
  const naAbaVariacoes = aba === "variacoes";
  // O mês é o mesmo da tela Resultados do comparativo (08/12/2026, pedido do Adão).
  const [ateEscolhido, setAte] = useMesDoComparativo(id);
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const meses = c?.meses ?? [];
  const ate = ateEscolhido && meses.includes(ateEscolhido) ? ateEscolhido : meses[meses.length - 1];
  const pronto = !!c && !!c.referencia?.disponivel && !!ate;
  const indicadores = useQuery({
    queryKey: ["comparativos-resultados", id, ate, "indicadores", doTipo?.tipo ?? null],
    queryFn: () => comparativosService.indicadores(id, ate, doTipo!.tipo),
    enabled: pronto && !!doTipo,
  });
  const dados = indicadores.data;
  // As comparações disponíveis, na ordem: com duas a quatro, os cards PROVA, cada uma na cor da posição dela.
  const disponiveis = c?.comparacoes.filter((x) => x.disponivel) ?? [];
  const prova: CenarioDoProva[] | null =
    disponiveis.length > 1 ? disponiveis.map((x) => ({ marcacao: x.posicao, rotulo: x.rotulo, cenario: x.nome, cor: corDaMarcacao(x.posicao) })) : null;
  const comparacaoDasVariacoes = { comparaCom: disponiveis[0]?.posicao ?? ("ORCAMENTO_EMPRESARIAL" as const), prova };
  const rotuloDaReferencia = c?.referencia?.rotulo ?? "Referência";
  const fonte: FonteDasVariacoes = { tipo: "comparativo", id, referencia: rotuloDaReferencia };

  return (
    <RotulosDoGrafico.Provider value={{ realizado: rotuloDaReferencia, orcado: dados?.rotuloComparado ?? disponiveis[0]?.rotulo ?? "Comparado" }}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          tour={tourDoPainelDoComparativo(naAbaVariacoes, !!doTipo)}
          acoes={
            c && pronto ? (
              <div className="flex flex-wrap items-center justify-end gap-4">
                {/* Na aba Variações, nenhuma legenda: a dos sinais fica no destaque do Ordenar Por. */}
                <ConfigurarComparativo c={c} meses={meses} ate={ate} onAte={setAte} tipo={[tipoGrafico, setTipoGrafico]} rotulos={[comRotulos, setComRotulos]} />
                {naAbaVariacoes ? (
                  <ExportarVariacoes ano={c.ano!} ate={ate!} comparacao={comparacaoDasVariacoes} fonte={fonte} />
                ) : doTipo ? (
                  <ExportarRelatorio
                    endereco={`/proxy/comparativos-resultados/${id}/indicadores/exportar`}
                    padrao={`${c.nome} - Indicadores de ${doTipo.nome}`}
                    opcoes={[{ chave: "todos", excel: `Indicadores de ${doTipo.nome}`, pdf: `Indicadores de ${doTipo.nome}`, params: { ate: ate!, tipo: doTipo.tipo } }]}
                  />
                ) : null}
              </div>
            ) : c ? (
              <ConfigurarComparativo c={c} meses={meses} ate={ate} onAte={setAte} tipo={[tipoGrafico, setTipoGrafico]} rotulos={[comRotulos, setComRotulos]} />
            ) : null
          }
        />

        {consulta.isError ? (
          <Erro erro={consulta.error} padrao="Erro ao carregar o comparativo." />
        ) : consulta.isPending || !c ? (
          <Carregando />
        ) : !c.referencia?.disponivel ? (
          <ReferenciaIndisponivel c={c} />
        ) : !ate ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma competência fechada no exercício da referência.</p>
        ) : (
          <>
            <AvisoDasComparacoesFora c={c} soReferencia="os cards mostram só a referência" />
            <Abas rotulo="Painel de Bordo" ativa={aba} onMudar={setAba} abas={ABAS} />
            {naAbaVariacoes ? (
              <VisaoVariacoes ano={c.ano!} ate={ate} comparacao={comparacaoDasVariacoes} fonte={fonte} />
            ) : indicadores.isError ? (
              <Erro erro={indicadores.error} padrao="Erro ao carregar os indicadores." />
            ) : !dados ? (
              <Carregando />
            ) : (
              <div className="space-y-4">
                {dados.avisos.length ? (
                  <div className="space-y-2">
                    {dados.avisos.map((a) => (
                      <Aviso key={a}>{a}</Aviso>
                    ))}
                  </div>
                ) : null}
                <SecoesDosIndicadores dados={dados} rotuloMes={rotuloDoMesDosCards(dados.ano, dados.ate)} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} prova={prova} legenda={<LegendaDasCores c={c} tipo={tipoGrafico} />} />
              </div>
            )}
          </>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
