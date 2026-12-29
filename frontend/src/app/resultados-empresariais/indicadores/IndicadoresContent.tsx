"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartColumn } from "lucide-react";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { ConfigurarGraficos } from "../components/ConfigurarGraficos";
import { ExportarRelatorio } from "../components/ExportarRelatorio";
import { LegendaRealizadoOrcado, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "../components/GraficoRealizadoOrcado";
import { Seletor, useExercicios } from "../components/SeletorPeriodo";
import { MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";
import { mensagemDeErro, relatoriosService, type Indicador } from "../services/relatoriosService";
import { GraficoIndicadorDialog } from "./GraficoIndicadorDialog";
import { TabelaIndicadores, valor, valorCurto } from "./TabelaIndicadores";

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): a tabela
 * dos indicadores e os botões da lista de ações.
 */
function tourDosIndicadores(periodoFixo: boolean): EtapaDoTour[] {
  return [
    {
      titulo: "Indicadores",
      texto: periodoFixo
        ? "Os indicadores gerenciais do mês da competência, na ordem e com os nomes do cadastro (Cadastros Gerais / Analítico / Indicadores)."
        : "Os indicadores gerenciais do exercício, mês a mês e acumulados, das competências fechadas, na ordem e com os nomes do cadastro (Cadastros Gerais / Analítico / Indicadores).",
    },
    {
      titulo: "Tabela dos Indicadores",
      alvo: '[data-tour="tabela-indicadores"]',
      texto: periodoFixo
        ? "Um indicador por linha, nos grupos do cadastro. A seta antes do rótulo Indicador escolhe um grupo."
        : "Um indicador por linha, com o orçado do cenário da Comparação. A seta antes do rótulo Indicador escolhe um grupo, e o clique num indicador abre o gráfico dele.",
      semAlvo: "A tabela aparece com uma competência fechada.",
    },
    ...(periodoFixo
      ? []
      : [
          {
            titulo: "Configurar Gráficos",
            acao: "Configurar Gráficos",
            texto: "Escolhe o Exercício, o mês até onde ver, os Rótulos dos valores e o Tipo do gráfico (Barras ou Área).",
          },
        ]),
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: "Leva todos os indicadores a um arquivo Excel ou PDF.",
    },
  ];
}

/**
 * A tela Indicadores (Resultados Empresariais), com o exercício e o mês
 * escolhidos no topo; ou, com `periodoFixo`, a etapa Indicadores do
 * Fechamento Mensal: só os valores do mês da competência, que se troca na
 * barra de etapas.
 */
export function IndicadoresContent({ periodoFixo }: { periodoFixo?: { ano: number; mes: number } } = {}) {
  useRegistrarAcessoTela(
    periodoFixo ? `/fechamento-mensal/${periodoFixo.ano}-${String(periodoFixo.mes).padStart(2, "0")}/painel-de-bordo` : "/resultados-empresariais/painel-de-bordo?aba=indicadores",
  );
  const exercicios = useExercicios(!periodoFixo);
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [ateEscolhido, setAte] = useState<number | null>(null);
  const ano = periodoFixo?.ano ?? anoEscolhido ?? exercicios.anos[0];
  const meses = ano ? exercicios.mesesDe(ano) : [];
  const ate = periodoFixo ? periodoFixo.mes : ateEscolhido && meses.includes(ateEscolhido) ? ateEscolhido : meses[meses.length - 1];
  const consulta = useQuery({
    queryKey: ["relatorios", "indicadores", ano, ate],
    queryFn: () => relatoriosService.indicadores(ano!, ate, !!periodoFixo),
    enabled: !!ano && !!ate,
  });
  const dados = consulta.data;
  // O indicador com o gráfico aberto (só em Resultados Empresariais; a etapa do Fechamento Mensal mostra um mês só).
  const [comGrafico, setComGrafico] = useState<Indicador | null>(null);
  const abreGrafico = !periodoFixo;
  // O tipo do gráfico do indicador (Barras ou Área), o mesmo do Painel de Bordo.
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  // Os rótulos dos valores no gráfico (Com ou Sem, 13/10/2026), os mesmos do Painel de Bordo.
  const [comRotulos, setComRotulos] = useRotulosDosValores();

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Indicadores"
        tour={tourDosIndicadores(!!periodoFixo)}
        acoes={
          ano && ate ? (
            <div className="flex flex-wrap items-center justify-end gap-4">
              {/* A legenda e o botão Configurar Gráficos, com as listas no modal (14/10/2026; antes, as listas na linha do título). */}
              {abreGrafico ? (
                <>
                  <ConfigurarGraficos>
                    <Seletor
                      rotulo="Exercício"
                      valor={String(ano)}
                      onMudar={(v) => {
                        setAno(Number(v));
                        setAte(null);
                      }}
                      largura="w-36"
                      opcoes={exercicios.anos.map((a) => ({ valor: String(a), rotulo: String(a) }))}
                    />
                    <Seletor rotulo="Até o Mês" valor={String(ate)} onMudar={(v) => setAte(Number(v))} largura="w-36" opcoes={meses.map((m) => ({ valor: String(m), rotulo: MESES[m - 1] }))} />
                    <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                    <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
                  </ConfigurarGraficos>
                </>
              ) : null}
              <ExportarRelatorio
                caminho="indicadores"
                padrao={periodoFixo ? `Indicadores ${ano}-${String(ate).padStart(2, "0")}` : `Indicadores ${ano}`}
                opcoes={[
                  {
                    chave: "todos",
                    excel: "Todos os Indicadores",
                    pdf: "Todos os Indicadores",
                    params: periodoFixo ? { ano, ate, escopo: "mes", etapa: 1 } : { ano, ate },
                  },
                ]}
              />
            </div>
          ) : null
        }
      />

      {!periodoFixo && exercicios.carregando ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : !ano || !ate ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">{periodoFixo ? "Nenhuma competência apurada ainda." : "Nenhuma competência fechada ainda."}</p>
      ) : consulta.isError ? (
        <div className="rounded-sm border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores.")}</p>
        </div>
      ) : !dados ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : (
        <>
          <TabelaIndicadores
            meses={dados.meses}
            indicadores={dados.indicadores}
            soUltimoMes={!!periodoFixo}
            onClicar={abreGrafico ? setComGrafico : undefined}
            dicaDoClique="Ver o gráfico do indicador"
            iconeDoClique={abreGrafico ? ChartColumn : undefined}
            comOrcado={!periodoFixo}
            rotuloDoOrcado={dados.rotuloComparado}
          />
          {comGrafico ? (
            <GraficoIndicadorDialog
              indicador={comGrafico}
              meses={dados.meses}
              formatar={(v) => valor(comGrafico, v)}
              formatarCurto={(v) => valorCurto(comGrafico, v)}
              tipo={tipoGrafico}
              comRotulos={comRotulos}
              onFechar={() => setComGrafico(null)}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
