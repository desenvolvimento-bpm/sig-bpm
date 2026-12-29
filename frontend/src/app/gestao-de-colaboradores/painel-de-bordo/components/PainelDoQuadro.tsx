"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { Carregando, ErroCarga, Vazio } from "@/components/shared/Estados";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { ConfigurarGraficos } from "@/app/resultados-empresariais/components/ConfigurarGraficos";
import { valor as valorDoIndicador, valorCurto as valorCurtoDoIndicador } from "@/app/resultados-empresariais/indicadores/TabelaIndicadores";
import { blocoComparado, CardDoPainel, LegendaDoPainel, useCoresDoPainel, type FormatacaoDoCard } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { fatorDaEscalaDa, type ItemPainel } from "@/app/resultados-empresariais/services/relatoriosService";

import { INDICADORES_DO_QUADRO, SeletorDaComparacao, useComparacaoDoQuadro } from "../../components/ComparacaoDoQuadro";
import { quadroService, SEM_FILTROS, temFiltro, type IndicadorDaOperacao, type IndicadoresDoMes } from "../../services/quadroService";
import { AvisoDosFiltros, FiltrarResultados, useFiltrosDoPainel } from "./FiltrarResultados";

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
type MesDoPainel = IndicadoresDoMes & { mes: number };
type Indicador = (typeof INDICADORES_DO_QUADRO)[number];

/**
 * O card padrão de um indicador da aba Resultados (12/11/2026, pedido do Adão; antes, um card próprio): o do Painel de Bordo de
 * Resultados Empresariais — o Atual (o mês da competência) e o Acumulado (os meses do ano com competência até ela), cada um com o
 * desvio contra o cenário da Comparação (vs. a marcação), e o gráfico dos meses e do acumulado (o realizado e o cenário). O
 * comportamento (↑, ↓ ou acompanhamento) é o do indicador no cadastro dos indicadores.
 */
function itemDoCard(ind: Indicador, meses: MesDoPainel[], mes: number, cenario: Array<number | null> | null, sentido: string): ItemPainel {
  const ate = meses.filter((m) => m.mes <= mes);
  const atual = meses.find((m) => m.mes === mes);
  const real = atual ? ind.valor(atual) : null;
  const acumulado = ind.acumulado(ate.map((m) => ind.valor(m)));
  const cenarioNoMes = cenario ? cenario[mes - 1] : null;
  const acumuladoCenario = cenario ? ind.acumulado(ate.map((m) => cenario[m.mes - 1])) : null;
  return {
    titulo: ind.nome,
    sigla: ind.chave,
    metodologia: ind.metodologia,
    sentido: sentido as ItemPainel["sentido"],
    formato: "PCT",
    formatoAcumulado: "PCT",
    base: null,
    separar: false,
    mes: blocoComparado(real, cenarioNoMes, sentido, !!cenario),
    acumulado: blocoComparado(acumulado, acumuladoCenario, sentido, !!cenario),
    serie: ate.map((m) => ({ mes: MESES[m.mes - 1].toUpperCase(), realizado: ind.valor(m), orcado: cenario ? cenario[m.mes - 1] : null })),
  };
}
const formatacaoDo = (ind: Indicador): FormatacaoDoCard => ({ unidade: ind.unidade, formatar: ind.formatar, formatarCurto: ind.formatarCurto, fatorDaEscala: ind.fatorDaEscala });

/**
 * O card de um indicador da aba Operação (09/12/2026): o do cadastro dos indicadores, com o valor e o acumulado de cada mês que o
 * servidor calcula pela Metodologia (com os filtros) e, com a Comparação, o indicador de mesmo nome no cenário — o acumulado dele pelo
 * mesmo modo (o do último mês ou o dos meses somados).
 */
function itemDaOperacao(o: IndicadorDaOperacao, mes: number, cenario: Array<number | null> | null): ItemPainel {
  const ate = o.meses.filter((m) => m.mes <= mes);
  const atual = o.meses.find((m) => m.mes === mes);
  const doCenario = cenario ? ate.map((m) => cenario[m.mes - 1]).filter((v): v is number => v !== null) : [];
  const acumuladoCenario = !cenario || !doCenario.length ? null : o.acumuladoPor === "ATUAL" ? doCenario[doCenario.length - 1] : doCenario.reduce((a, v) => a + v, 0);
  return {
    titulo: o.nome,
    sigla: o.id,
    metodologia: o.metodologia,
    sentido: o.sentido as ItemPainel["sentido"],
    formato: "PCT",
    formatoAcumulado: "PCT",
    base: null,
    separar: false,
    mes: blocoComparado(atual?.valor ?? null, cenario ? cenario[mes - 1] : null, o.sentido, !!cenario),
    acumulado: blocoComparado(atual?.acumulado ?? null, acumuladoCenario, o.sentido, !!cenario),
    serie: ate.map((m) => ({ mes: MESES[m.mes - 1].toUpperCase(), realizado: m.valor, orcado: cenario ? cenario[m.mes - 1] : null })),
  };
}
const formatacaoDaOperacao = (o: IndicadorDaOperacao): FormatacaoDoCard => ({
  unidade: o.unidade,
  formatar: (v) => valorDoIndicador(o, v),
  formatarCurto: (v) => valorCurtoDoIndicador(o, v),
  fatorDaEscala: fatorDaEscalaDa(o.unidade),
});

/**
 * O tour do Painel de Bordo (28/12/2026, o Sobre Esta Tela em tour): o conceito, as abas, os cards da aba aberta, o aviso dos filtros e as
 * ações (Comparação, Filtrar Resultados e Configurar Gráficos).
 */
function tourDoPainel(aba: "resultados" | "operacao"): EtapaDoTour[] {
  return [
    {
      titulo: "Painel de Bordo",
      texto:
        "Os indicadores da Gestão de Colaboradores, mês a mês, a partir das competências do Quadro de Lotação. O painel mostra sempre a competência mais recente, a em edição ou a última fechada.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto:
        "Resultados traz o Quadro de Lotação, o Turnover e a Abertura de Vagas x Contratações; Operação, os indicadores do cadastro com os Movimentos do Quadro de Lotação na Metodologia, como Admissões e Desligamentos.",
    },
    {
      titulo: "Cards",
      alvo: '[data-tour="cards-do-painel"]',
      texto:
        aba === "resultados"
          ? "Um card por indicador ativo no cadastro dos indicadores: o Atual (o mês da competência) e o Acumulado do ano, com o desvio contra o cenário da Comparação, e o gráfico dos meses. O ícone “i” abre a Metodologia."
          : "Um card por indicador ativo com os Movimentos do Quadro de Lotação na Metodologia: o Atual, o Acumulado do ano e o gráfico dos meses. Para um indicador novo aparecer, crie-o no cadastro dos indicadores (Cadastros Gerais › Analítico).",
      semAlvo: aba === "resultados" ? "Nenhum indicador ativo nesta aba." : "Nenhum indicador de Operação ativo no cadastro dos indicadores.",
    },
    {
      titulo: "Filtros em Vigor",
      alvo: '[data-tour="aviso-dos-filtros"]',
      texto: "O aviso diz o que está filtrado. Com filtros, a Comparação some, porque o cenário não tem esse recorte; Limpar Filtros volta aos números da empresa toda.",
      semAlvo: "Nenhum filtro em vigor: os números são os da empresa toda.",
    },
    {
      titulo: "Comparação",
      acao: "Comparação",
      texto:
        "Escolhe o cenário marcado com a versão congelada (Forecast, Orçamento, Anterior ou Vendido). Os cards mostram o desvio contra ele, e os gráficos, o cenário ao lado do realizado. A escolha vale também no Quadro de Lotação.",
      semAlvo: "A Comparação não aparece com filtros em vigor nem sem cenários marcados com a versão congelada.",
    },
    {
      titulo: "Filtrar Resultados",
      acao: "Filtrar Resultados",
      texto:
        "Recorta os números por Unidade, Centro de Custo, Classificação (só as movimentações) e Tempo de Empresa (só os desligamentos). Os filtros valem nas duas abas e ficam guardados neste navegador.",
    },
    {
      titulo: "Configurar Gráficos",
      acao: "Configurar Gráficos",
      texto: "Mostra ou esconde os valores escritos nos gráficos e troca entre barras e área. As escolhas valem também nos outros painéis.",
    },
  ];
}

/**
 * O Painel de Bordo da Gestão de Colaboradores (06/11/2026, etapa 2; 09/12/2026, pedido do Adão: a aba Indicadores saiu e entrou a
 * Operação, e o Filtrar Resultados): na aba Resultados, os cards padrão do Quadro de Lotação, do Turnover e da Abertura de Vagas x
 * Contratações, só os ativos no cadastro dos indicadores; na aba Operação, os cards dos indicadores ativos com os Movimentos do Quadro
 * de Lotação na Metodologia (como Admissões e Desligamentos). Os valores vêm das competências do Quadro de Lotação, sempre no ano e no
 * mês da competência mais recente. Com a Comparação (09/11/2026), o cenário marcado escolhido, menos com os filtros.
 */
export function PainelDoQuadro({ aba }: { aba: "resultados" | "operacao" }) {
  useRegistrarAcessoTela(`/gestao-de-colaboradores/painel-de-bordo/${aba}`);
  const comparacao = useComparacaoDoQuadro();
  const [filtros, setFiltros] = useFiltrosDoPainel();
  const filtrado = temFiltro(filtros);
  const painel = useQuery({ queryKey: ["quadro", "painel", "recente", filtros], queryFn: () => quadroService.painel(filtros), placeholderData: keepPreviousData });
  const meses = painel.data?.meses ?? [];
  const ano = painel.data?.ano ?? new Date().getFullYear();
  const mes = meses.at(-1)?.mes ?? null;
  // Com os filtros, sem a Comparação (09/12/2026): o cenário não tem esse recorte.
  const cenario = filtrado ? null : comparacao.comparado;
  // Sem o cenário (Sem Comparação ou com os filtros), o rótulo neutro nos cards: "vs. Cenário".
  const marcacao = cenario ? (comparacao.atual?.rotulo ?? "Cenário") : "Cenário";
  // O Tipo e os Rótulos do Configurar Gráficos (12/11/2026), guardados neste navegador: os mesmos dos outros painéis.
  const [tipo, setTipo] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();

  // Os títulos com os nomes atuais dos indicadores no cadastro (19/11/2026: os nomes se editam); só os ativos (09/12/2026).
  const indicadores = INDICADORES_DO_QUADRO.filter((ind) => painel.data?.ativos?.[ind.chave] ?? true).map((ind) => ({ ...ind, nome: painel.data?.nomes?.[ind.chave] ?? ind.nome }));
  const daOperacao = painel.data?.operacao ?? [];
  const rotuloMes = mes ? `${MESES[mes - 1].toUpperCase()}/${ano}` : "";

  return (
    // O rótulo do comparado (vs. a marcação) nos cards e na legenda (12/11/2026).
    <RotulosDoGrafico.Provider value={{ realizado: "Realizado", orcado: marcacao }}>
      <div className="space-y-4">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          tour={tourDoPainel(aba)}
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
              {filtrado ? null : <SeletorDaComparacao comparacao={comparacao} />}
              <FiltrarResultados filtros={filtros} onAplicar={setFiltros} />
              {/* O Configurar Gráficos (12/11/2026, pedido do Adão), como no Painel de Bordo de Resultados Empresariais: só os Rótulos e
                  o Tipo (a competência é sempre a mais recente). */}
              <ConfigurarGraficos>
                <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                <SeletorTipoGrafico tipo={tipo} onMudar={setTipo} />
              </ConfigurarGraficos>
            </div>
          }
        />
        <AvisoDosFiltros filtros={filtros} onLimpar={() => setFiltros(SEM_FILTROS)} />
        {painel.isPending ? (
          <Carregando linhas={4} />
        ) : painel.isError ? (
          <ErroCarga mensagem="Erro ao carregar os indicadores." />
        ) : meses.length === 0 || mes === null ? (
          <Vazio titulo="Nenhuma competência do Quadro de Lotação" dica="Abra as competências na tela Quadro de Lotação." />
        ) : aba === "resultados" ? (
          indicadores.length === 0 ? (
            <Vazio titulo="Nenhum indicador ativo" dica="Quadro de Lotação, Turnover e Abertura de Vagas x Contratações estão inativos no cadastro dos indicadores." />
          ) : (
            // Os cards padrão (12/11/2026), um embaixo do outro; a legenda à direita, logo acima deles (18/12/2026, pedido do Adão; antes,
            // na linha do título).
            <div data-tour="cards-do-painel" className="space-y-3">
              {cenario ? (
                <div className="flex justify-end">
                  <LegendaDoPainel tipo={tipo} cores={cores} comparado={cenario.cenario.nome} />
                </div>
              ) : null}
              {indicadores.map((ind) => (
                <CardDoPainel
                  key={ind.chave}
                  i={itemDoCard(ind, meses, mes, cenario?.indicadores[ind.chave] ?? null, painel.data?.sentidos[ind.chave] ?? "=")}
                  rotuloMes={rotuloMes}
                  tipo={tipo}
                  cores={cores}
                  comGrafico
                  comRotulos={comRotulos}
                  formatacao={{ mes: formatacaoDo(ind), acumulado: formatacaoDo(ind) }}
                />
              ))}
            </div>
          )
        ) : daOperacao.length === 0 ? (
          <Vazio
            titulo="Nenhum indicador de Operação ativo"
            dica="Os indicadores ativos com os Movimentos do Quadro de Lotação na Metodologia (Cadastros Gerais / Analítico) aparecem nesta aba."
          />
        ) : (
          <div data-tour="cards-do-painel" className="space-y-3">
            {daOperacao.map((o) => {
              const f = formatacaoDaOperacao(o);
              return (
                <CardDoPainel
                  key={o.id}
                  i={itemDaOperacao(o, mes, cenario?.operacao?.[o.id] ?? null)}
                  rotuloMes={rotuloMes}
                  tipo={tipo}
                  cores={cores}
                  comGrafico
                  comRotulos={comRotulos}
                  formatacao={{ mes: f, acumulado: f }}
                />
              );
            })}
          </div>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
