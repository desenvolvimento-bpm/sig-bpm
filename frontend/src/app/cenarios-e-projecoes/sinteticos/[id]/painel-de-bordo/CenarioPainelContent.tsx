"use client";

import { useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { Seletor } from "@/app/resultados-empresariais/components/SeletorPeriodo";
import { AVISO_DO_PAINEL, LegendaDoPainel, rotuloDoMesDosCards, SecoesDosIndicadores, useCoresDoPainel } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { ExportarVariacoes, VisaoVariacoes, type FonteDasVariacoes } from "@/app/resultados-empresariais/painel-de-bordo/VisaoVariacoes";
import { ConfigurarGraficos } from "@/app/resultados-empresariais/components/ConfigurarGraficos";
import { mensagemDeErro, TIPOS_DE_INDICADOR, type Indicadores } from "@/app/resultados-empresariais/services/relatoriosService";

import { cenariosService } from "../../../services/cenariosService";
import { useAbasDosIndicadoresDoCenario } from "../indicadores/CenarioIndicadoresContent";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";

const ROTULOS = { realizado: "Cenário", orcado: "Comparado" };

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): o que é o
 * painel, as abas, o conteúdo da aba aberta e os botões da lista de ações.
 */
function tourDoPainel(analitico: boolean, naAbaVariacoes: boolean): EtapaDoTour[] {
  const comparativo = analitico ? "Configurações / Comparativo e Reajustes" : "Configurações / Comparativo";
  return [
    {
      titulo: "Painel de Bordo",
      texto: "Os indicadores do cenário em cards, calculados com a DRE, os Indicadores Manuais e os importados, comparados com os mesmos indicadores do cenário comparado.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Variações e uma aba por tipo de indicador: Resultados, Operação, Performance, Eficiência e Precificação. Aparecem só as abas que o seu perfil lê.",
    },
    ...(naAbaVariacoes
      ? [
          {
            titulo: "Variações",
            alvo: '[data-tour="conteudo-da-aba"]',
            texto:
              "Em cada unidade, os departamentos de custos e despesas com as contas que mais mudaram: dezembro contra a média dos meses anteriores e o ano todo contra o cenário comparado. O Ordenar Por escolhe a medida das maiores variações.",
          },
          { titulo: "Exportar", acao: "Exportar", texto: "Leva as variações de todas as unidades a um arquivo Excel ou PDF." },
        ]
      : [
          {
            titulo: "Cards",
            alvo: '[data-tour="conteudo-da-aba"]',
            texto:
              "Cada card compara o indicador do cenário com o do comparado, no mês e no acumulado do ano. A cor diz se o cenário está do lado bom ou do lado ruim do comparado, conforme o comportamento do indicador.",
          },
          {
            titulo: "Indicadores",
            texto: `Os indicadores são os ativos de Cadastros Gerais / Analítico no exercício do cenário, lidos a cada abertura da tela. Os Indicadores Manuais se digitam ${analitico ? "nas Premissas" : "na tela Resultados"}.`,
          },
          {
            titulo: "Cenário Comparado",
            texto: `O comparado é o cenário escolhido em ${comparativo}. Sem ele, o comparado e o desvio dos cards ficam vazios.`,
          },
          {
            titulo: "Configurar Gráficos",
            acao: "Configurar Gráficos",
            texto: "Escolhe o Período (o mês de referência; o acumulado vai de janeiro até ele), os rótulos dos valores e o tipo dos gráficos.",
          },
        ]),
  ];
}

/**
 * O Painel de Bordo de um cenário (sintético ou analítico; 07/12/2026, pedido do Adão: a Reformulação dos Indicadores): a aba
 * Variações e uma aba por tipo de indicador (Resultados, Operação, Performance, Eficiência e Precificação), em cards, como os Painéis de
 * Bordo dos Resultados Empresariais — o cenário no lugar do realizado e o cenário comparado (Configurações / Comparativo) no lugar do
 * orçado, com o Período (o mês de referência; o acumulado vai de janeiro até ele).
 */
export function CenarioPainelContent() {
  const { id } = useParams<{ id: string }>();
  const t = useTipoDoCenario();
  useRegistrarAcessoTela(`${t.base}/${id}/painel-de-bordo`);
  const { hasPermission } = usePermissions();
  const analitico = t.tipo === "ANALITICO";
  // A base das permissões do tipo do cenário (cenarios ou cenarios_analiticos).
  const base = analitico ? "cenarios_analiticos" : "cenarios";
  const comVariacoes = hasPermission(t.perm("painel", "ler", "variacoes"));
  const abasDosTipos = useAbasDosIndicadoresDoCenario();
  const abas = [...(comVariacoes ? [{ chave: "variacoes", rotulo: "Variações" }] : []), ...abasDosTipos];
  const pedida = useSearchParams().get("aba");
  const [abaGuardada, setAba] = useAbaLembrada("aba", pedida ?? "resultados");
  const aba = abas.some((a) => a.chave === abaGuardada) ? abaGuardada : (abas[0]?.chave ?? "");
  const tipoDaAba = TIPOS_DE_INDICADOR.find((x) => x.aba === aba)?.tipo;
  const router = useRouter();
  const [ate, setAte] = useState(12);
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id) });
  // Os indicadores do cenário até o Período (os das abas que o perfil lê), com o comparado.
  const consulta = useQuery({
    queryKey: ["cenarios", id, "indicadores", "painel", ate],
    queryFn: () => cenariosService.indicadores(id, undefined, ate),
    enabled: abasDosTipos.length > 0,
  });
  const comparado = consulta.data?.comparado ?? null;
  // Os indicadores da aba, no formato dos cards dos Painéis de Bordo.
  const dados: Indicadores | null =
    consulta.data && tipoDaAba
      ? {
          ano: consulta.data.ano,
          ate: consulta.data.ate,
          meses: consulta.data.meses,
          cenarioOrcado: comparado?.nome ?? null,
          rotuloComparado: "Comparado",
          indicadores: consulta.data.indicadores.filter((i) => i.tipo === tipoDaAba),
        }
      : null;
  const naAbaVariacoes = aba === "variacoes";
  // As Variações do cenário: os Resultados de cada unidade dele (o ano todo) contra o total do cenário comparado.
  const fonte: FonteDasVariacoes = { tipo: "cenario", id, base };
  const comparacaoDasVariacoes = { comparaCom: "ORCAMENTO_EMPRESARIAL" as const, prova: null };
  const ano = cenario.data?.ano;

  return (
    <RotulosDoGrafico.Provider value={ROTULOS}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          tour={tourDoPainel(analitico, naAbaVariacoes)}
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
              {naAbaVariacoes ? null : (
                <ConfigurarGraficos>
                  <Seletor rotulo="Período" valor={String(ate)} onMudar={(v) => setAte(Number(v))} largura="w-36" opcoes={MESES.map((m, k) => ({ valor: String(k + 1), rotulo: m }))} />
                  <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                  <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
                </ConfigurarGraficos>
              )}
              {naAbaVariacoes && ano ? <ExportarVariacoes ano={ano} ate={12} comparacao={comparacaoDasVariacoes} fonte={fonte} /> : null}
            </div>
          }
        />
        {abas.length === 0 ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
        ) : (
          <>
            <Abas rotulo="Painel de Bordo" ativa={aba} onMudar={setAba} abas={abas} />
            <div data-tour="conteudo-da-aba">
              {naAbaVariacoes ? (
                ano ? (
                  <VisaoVariacoes ano={ano} ate={12} comparacao={comparacaoDasVariacoes} fonte={fonte} />
                ) : (
                  <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
                )
              ) : consulta.isError ? (
                <div className="rounded-sm border border-red-200 bg-red-50 p-4">
                  <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores do cenário.")}</p>
                </div>
              ) : !dados ? (
                <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
              ) : (
                <div className="space-y-4">
                  {comparado ? null : (
                    <div className={`${AVISO_DO_PAINEL} flex flex-wrap items-center justify-between gap-3`}>
                      <span>O cenário não tem comparativo: o comparado e o desvio ficam vazios.</span>
                      {hasPermission(t.perm("configuracoes", "editar", "comparativo")) ? (
                        <Button type="button" variant="outline" className="rounded-sm" onClick={() => router.push(`${t.base}/${id}/configuracoes?aba=comparativo`)}>
                          Adicionar Comparativo
                        </Button>
                      ) : (
                        <span className="text-gray-500">Peça a quem altera as Configurações do cenário para escolher um comparado em Configurações / {analitico ? "Comparativo e Reajustes" : "Comparativo"}.</span>
                      )}
                    </div>
                  )}
                  <SecoesDosIndicadores dados={dados} rotuloMes={rotuloDoMesDosCards(dados.ano, dados.ate)} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} legenda={<LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={comparado?.nome ?? null} />} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
