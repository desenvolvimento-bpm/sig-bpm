"use client";

import type { ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ErroCarga } from "@/components/shared/Estados";
import { LegendaRealizadoOrcado, RotulosDoGrafico, type MesDoGrafico, type TipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { MiniGrafico } from "@/app/resultados-empresariais/components/MiniGrafico";
import {
  blocoComparado,
  CardDoPainel,
  rotuloDoMesDosCards,
  useCoresDoPainel,
  type ComparacaoDoCard,
  type FormatacaoDoCard,
} from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { corDaMarcacao } from "@/app/resultados-empresariais/components/cenariosDoProva";
import type { Comparacao } from "@/app/resultados-empresariais/components/ComparaCom";
import { dataHora, MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";
import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";

import {
  acompanhamentoService,
  type CardComercial,
  type CenarioDaComparacao,
  type ChaveDaComparacao,
  type SerieDaComparacao,
} from "../services/acompanhamentoService";
import { formatar, type AbaComercial, type AbaDiaria, type AbaDoAcompanhamento } from "./definicoes";
import { BlocoDoAcumulado } from "./BlocoDoAcumulado";

/** Os cenários da Comparação já com os valores: na Padrão, um (com o Atingimento); na PROVA, dois a quatro, cada um na cor dele. */
export type CenariosComparados = {
  prova: boolean;
  cenarios: Array<CenarioDaComparacao & { cor: string }>;
};

/** Os valores dos cenários da Comparação escolhida (a de Resultados Empresariais, guardada neste navegador). */
export function useCenariosComparados(comparacao: Comparacao): CenariosComparados {
  const marcacoes = !comparacao.pronta || !comparacao.opcoes.length ? [] : comparacao.prova ? comparacao.prova.map((c) => c.marcacao) : [comparacao.comparaCom];
  const dados = useQuery({
    queryKey: ["acompanhamento", "comparacao", marcacoes.join(",")],
    queryFn: () => acompanhamentoService.comparacao(marcacoes),
    enabled: marcacoes.length > 0,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
  const cenarios = marcacoes.length ? (dados.data ?? []).filter((c) => marcacoes.includes(c.marcacao)) : [];
  return {
    prova: !!comparacao.prova,
    cenarios: cenarios.map((c) => ({ ...c, cor: corDaMarcacao(c.marcacao) })),
  };
}

const serieDe = (c: CenarioDaComparacao, chave: ChaveDaComparacao | null): SerieDaComparacao | undefined => (chave ? c.indicadores[chave] : undefined);

/**
 * O aviso acima do card, só nas exceções (18/12/2026, pedido do Adão: sem as linhas de informação da fonte), no destaque vermelho: a
 * consulta ao Plannix que falhou, o mês ainda não consultado e o exercício sem os números do Comercial.
 */
function Aviso({ children }: { children: ReactNode }) {
  return <p className="shrink-0 rounded-sm border border-gray-200 border-l-4 border-l-red-600 bg-white px-3 py-1.5 text-xs text-gray-800">{children}</p>;
}

// ------------------------------------------------------------------------------------------------------------------ Diárias

/**
 * O card de uma aba (18/12/2026, os pedidos do Adão: "a barra de variação abaixo do acumulado" e o gráfico dos cards dos Painéis de Bordo),
 * o mesmo nas abas diárias e no Comercial: à esquerda, o nome e o bloco do acumulado (o valor e, embaixo, o destaque do desvio); à direita,
 * a legenda e o gráfico (MiniGrafico: os dias, nas diárias; os meses, no Comercial), na altura do card.
 */
function CardDaAba({
  titulo,
  rotulo,
  bloco,
  dados,
  unidade,
  fatorDaEscala = 1,
  formatarValor,
  comparados,
  rotuloDoCenario,
  grafico,
}: {
  titulo: string;
  rotulo: string;
  bloco: ReactNode;
  dados: MesDoGrafico[];
  unidade: string;
  fatorDaEscala?: number;
  /** O valor na unidade, sem ela (sem: o formatar da unidade). */
  formatarValor?: (v: number | null) => string;
  comparados: CenariosComparados;
  rotuloDoCenario: string;
  grafico: OpcoesDoGrafico;
}) {
  const curto = formatarValor ?? ((v: number | null) => formatar(v, unidade));
  return (
    <article
      aria-label={rotulo}
      data-tour="card-da-aba"
      className="grid min-h-[12rem] flex-1 grid-cols-[minmax(17rem,1fr)_minmax(0,4fr)] gap-x-4 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 shadow-sm"
    >
      <div data-tour="acumulado-da-aba" className="flex min-h-0 min-w-0 flex-col gap-5 border-r border-gray-100 pr-4">
        <h2 className="text-xl leading-snug font-bold text-gray-900">{titulo}</h2>
        {bloco}
      </div>
      <RotulosDoGrafico.Provider value={{ realizado: "Realizado", orcado: rotuloDoCenario }}>
        <div data-tour="grafico-da-aba" className="flex min-h-0 min-w-0 flex-col gap-1">
          {comparados.cenarios.length ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-gray-700">
              <LegendaRealizadoOrcado
                tipo={grafico.tipo}
                comparados={
                  comparados.prova
                    ? comparados.cenarios.map((c) => ({ rotulo: c.rotulo, cor: c.cor, dica: `${c.cenario.nome} (${c.cenario.ano})` }))
                    : undefined
                }
              />
            </div>
          ) : null}
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0">
              <MiniGrafico
                dados={dados}
                formatar={(v) => (v === null ? "—" : `${curto(v)} ${unidade}`)}
                formatarCurto={(v) => (v === null ? "—" : curto(v))}
                tipo={grafico.tipo}
                comRotulos={grafico.comRotulos}
                comEscala={!grafico.comRotulos}
                fatorDaEscala={fatorDaEscala}
                comparados={comparados.prova ? comparados.cenarios.map((c) => ({ rotulo: c.rotulo, cor: c.cor })) : undefined}
              />
            </div>
          </div>
        </div>
      </RotulosDoGrafico.Provider>
    </article>
  );
}

function CardsDiarios({
  aba,
  ano,
  mes,
  comparados,
  grafico,
  atualizarACada,
}: {
  aba: AbaDiaria;
  ano: number;
  mes: number;
  comparados: CenariosComparados;
  grafico: OpcoesDoGrafico;
  atualizarACada?: number;
}) {
  const consulta = useQuery({
    queryKey: ["acompanhamento", "aba", aba.chave, ano, mes],
    queryFn: () => acompanhamentoService.diario(aba.chave, ano, mes),
    placeholderData: keepPreviousData,
    // A consulta ao Plannix que demorou segue no servidor: a aba pergunta de novo em 20 s; no limite de consultas, depois dos 2 minutos dele.
    refetchInterval: (q) => (q.state.data?.aoAbrir === "demorou" ? 20_000 : q.state.data?.aoAbrir === "limite" ? 130_000 : (atualizarACada ?? false)),
  });
  if (consulta.isError) return <ErroCarga mensagem={mensagemDeErro(consulta.error, "Erro ao carregar os dias.")} />;
  const d = consulta.data;
  const n = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const doMes = d && d.ano === ano && d.mes === mes ? d : null;
  const dias = doMes ? doMes.dias : Array.from({ length: n }, () => null);
  const uteis = doMes?.uteis ?? Array.from({ length: n }, () => true);
  const nUteis = uteis.filter(Boolean).length;
  const metaDoMes = (c: CenarioDaComparacao) => c.indicadores[aba.indicador]?.meses[mes - 1] ?? null;
  // A meta do dia (28/12/2026, pedido do Adão: só nos dias da Jornada do cenário): a do servidor (SerieDaComparacao.dias); sem ela, a do
  // mês ÷ os dias úteis (de segunda a sexta, menos os feriados nacionais).
  const metaDoDia = (c: CenarioDaComparacao, i: number) => {
    const doServidor = c.indicadores[aba.indicador]?.dias?.[mes - 1];
    if (doServidor) return doServidor[i] ?? null;
    const m = metaDoMes(c);
    return uteis[i] && m !== null && nUteis ? m / nUteis : null;
  };
  // O gráfico dos cards dos Painéis de Bordo (MiniGrafico), com os dias no lugar dos meses: o realizado e, na Comparação Padrão, a meta do
  // dia do cenário (em preto, como o orçado); na PROVA, a de cada cenário, na cor dele.
  const padrao = !comparados.prova ? comparados.cenarios[0] : undefined;
  const dados: MesDoGrafico[] = dias.map((v, i) => ({
    mes: String(i + 1).padStart(2, "0"),
    realizado: v,
    orcado: padrao ? metaDoDia(padrao, i) : null,
    ...(comparados.prova ? { comparados: comparados.cenarios.map((c) => metaDoDia(c, i)) } : {}),
  }));
  const daUltima = doMes?.consulta?.consultadoEm ? `os valores são os da última consulta, de ${dataHora(doMes.consulta.consultadoEm)}` : null;
  const aviso =
    aba.fonte === "DIGITADA" || !doMes ? null : doMes.aoAbrir === "limite" ? (
      <Aviso>
        O Plannix está no limite de consultas da BPM: {daUltima ?? `${MESES[mes - 1]}/${ano} ainda não foi consultado`}. A aba consulta de novo em 2 minutos.
      </Aviso>
    ) : doMes.aoAbrir === "demorou" ? (
      <Aviso>
        O Plannix está demorando a responder: {daUltima ?? `${MESES[mes - 1]}/${ano} ainda não foi consultado`}. A aba se atualiza quando a consulta terminar.
      </Aviso>
    ) : d?.consulta?.erro ? (
      <Aviso>
        A última consulta ao Plannix falhou{d.consulta.erroEm ? ` (${dataHora(d.consulta.erroEm)})` : ""}: {d.consulta.erro} Os valores são os da consulta
        anterior.
      </Aviso>
    ) : !doMes.consulta?.consultadoEm && `${ano}-${String(mes).padStart(2, "0")}` <= doMes.hoje.slice(0, 7) ? (
      <Aviso>
        O Plannix ainda não foi consultado para {MESES[mes - 1]}/{ano}.
      </Aviso>
    ) : null;
  // O comparado do Acumulado, como nos Painéis de Bordo (os mesmos períodos): a soma das metas dos dias que já têm valor (depois do fim do
  // mês, a do mês inteiro).
  const comValor = dias.map((v) => v !== null);
  const ultimoComValor = comValor.lastIndexOf(true);
  // Sem nenhum dia com valor, o Acumulado e a meta dele ficam sem valor ("—").
  const metaAcumulada = (c: CenarioDaComparacao) => {
    if (ultimoComValor < 0) return null;
    const metas = dias.map((v, i) => (v === null ? null : metaDoDia(c, i))).filter((v): v is number => v !== null);
    return metas.length ? metas.reduce((a, v) => a + v, 0) : metaDoMes(c) === null ? null : 0;
  };
  const periodo = !doMes
    ? aba.fonte === "DIGITADA"
      ? "Carregando…"
      : "Consultando o Plannix…"
    : ultimoComValor < 0
      ? `Sem valores em ${MESES[mes - 1]}/${ano}`
      : `${ultimoComValor === 0 ? "" : "01 a "}${String(ultimoComValor + 1).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${ano}`;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {aviso}
      {/* O card da aba (como os dos Painéis de Bordo): o nome e o Acumulado do Mês antes do gráfico dos dias. */}
      <CardDaAba
        titulo={aba.nome}
        rotulo={`${aba.nome}: ${MESES[mes - 1]}/${ano}`}
        bloco={
          <BlocoDoAcumulado
            rotulo="Acumulado do Mês"
            periodo={periodo}
            unidade={aba.unidade}
            realizado={ultimoComValor < 0 ? null : (d?.acumulado ?? null)}
            prova={comparados.prova}
            comparados={comparados.cenarios.map((c) => ({
              rotulo: c.rotulo,
              cor: c.cor,
              dica: `${c.rotulo} (${c.cenario.nome}, ${c.cenario.ano})`,
              valor: metaAcumulada(c),
            }))}
          />
        }
        dados={dados}
        unidade={aba.unidade}
        comparados={comparados}
        rotuloDoCenario={padrao ? `Meta (${padrao.rotulo})` : "Meta"}
        grafico={grafico}
      />
    </div>
  );
}

// ------------------------------------------------------------------------------------------------------------------ Comercial

const MESES_DO_CARD = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/**
 * Um card do Comercial (18/12/2026, pedidos do Adão: "Atualize os gráficos da tela Comercial também" e "com a mesma aparência dos gráficos
 * das outras telas"): o card das abas diárias, com o Acumulado do Ano (de janeiro ao mês da Competência; na Margem, ponderado pela Receita
 * Líquida) e o destaque do desvio embaixo dele, e o gráfico dos meses até a Competência (a planilha só tem o mês de cada venda: os valores
 * por dia vêm com a consulta ao CRM novo). R$ em milhões (R$ M), como nos Painéis de Bordo.
 */
function CardDoComercial({
  card,
  ano,
  mes,
  comparados,
  grafico,
}: {
  card: CardComercial;
  ano: number;
  mes: number;
  comparados: CenariosComparados;
  grafico: OpcoesDoGrafico;
}) {
  const serieDoCenario = (c: CenarioDaComparacao) => serieDe(c, card.comparacao);
  const padrao = !comparados.prova ? comparados.cenarios[0] : undefined;
  const sp = padrao ? serieDoCenario(padrao) : undefined;
  // Só os cenários que têm o indicador do card.
  const doCard: CenariosComparados = { ...comparados, cenarios: comparados.cenarios.filter((c) => serieDoCenario(c)) };
  const unidade = card.unidade === "R$" ? "R$ M" : card.unidade;
  const dados: MesDoGrafico[] = Array.from({ length: mes }, (_, k) => ({
    mes: MESES_DO_CARD[k],
    realizado: card.meses[k] ?? null,
    orcado: sp ? (sp.meses[k] ?? null) : null,
    ...(comparados.prova ? { comparados: doCard.cenarios.map((c) => serieDoCenario(c)?.meses[k] ?? null) } : {}),
  }));
  return (
    <CardDaAba
      titulo={card.titulo}
      rotulo={`${card.titulo}: ${MESES[mes - 1]}/${ano}`}
      bloco={
        <BlocoDoAcumulado
          rotulo="Acumulado do Ano"
          periodo={`${mes === 1 ? "" : "Janeiro a "}${MESES[mes - 1]} de ${ano}`}
          unidade={unidade}
          realizado={card.acumulado}
          prova={comparados.prova}
          comparados={doCard.cenarios.map((c) => ({
            rotulo: c.rotulo,
            cor: c.cor,
            dica: `${c.rotulo} (${c.cenario.nome}, ${c.cenario.ano})`,
            valor: serieDoCenario(c)?.acumulados[mes - 1] ?? null,
          }))}
        />
      }
      dados={dados}
      unidade={unidade}
      fatorDaEscala={unidade === "R$ M" ? 1e-6 : unidade === "%" ? 100 : 1}
      comparados={doCard}
      rotuloDoCenario={padrao && sp ? padrao.rotulo : "Cenário"}
      grafico={grafico}
    />
  );
}

function CardsComerciais({
  aba,
  ano,
  mes,
  comparados,
  grafico,
  atualizarACada,
}: {
  aba: AbaComercial;
  ano: number;
  mes: number;
  comparados: CenariosComparados;
  grafico: OpcoesDoGrafico;
  atualizarACada?: number;
}) {
  const consulta = useQuery({
    queryKey: ["acompanhamento", "aba", aba.chave, ano, mes],
    queryFn: () => acompanhamentoService.comercial(aba.chave, ano, mes),
    placeholderData: keepPreviousData,
    refetchInterval: atualizarACada,
  });
  if (consulta.isError) return <ErroCarga mensagem={mensagemDeErro(consulta.error, "Erro ao carregar os números do Comercial.")} />;
  const c = consulta.data;
  if (!c) return null;
  // Os cards um embaixo do outro, dividindo a altura (a Demanda: Matriz, Filial e Montagem).
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {c.aviso ? <Aviso>{c.aviso}</Aviso> : null}
      <div className="flex flex-1 flex-col gap-3">
        {c.cards.map((card) => (
          <div key={card.titulo} className="flex flex-1 flex-col">
            <CardDoComercial card={card} ano={ano} mes={mes} comparados={comparados} grafico={grafico} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** O Tipo (Barras ou Área) e os Rótulos do Configurar Gráficos: os dos Painéis de Bordo (useTipoGrafico e useRotulosDosValores). */
export type OpcoesDoGrafico = { tipo: TipoGrafico; comRotulos: boolean };

/** O conteúdo de uma aba (na tela e na apresentação): os cards, na altura do contêiner. */
export function ConteudoDaAba({
  aba,
  ano,
  mes,
  comparados,
  grafico,
  atualizarACada,
}: {
  aba: AbaDoAcompanhamento;
  ano: number;
  mes: number;
  comparados: CenariosComparados;
  grafico: OpcoesDoGrafico;
  atualizarACada?: number;
}) {
  return aba.tela === "comercial" ? (
    <CardsComerciais aba={aba} ano={ano} mes={mes} comparados={comparados} grafico={grafico} atualizarACada={atualizarACada} />
  ) : (
    <CardsDiarios aba={aba} ano={ano} mes={mes} comparados={comparados} grafico={grafico} atualizarACada={atualizarACada} />
  );
}
