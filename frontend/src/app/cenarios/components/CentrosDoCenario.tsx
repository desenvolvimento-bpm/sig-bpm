"use client";

import { useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { CampoBusca } from "@/components/shared/Filtros";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { TabelaLarga } from "@/app/relatorios/components/TabelaLarga";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { cenariosService, type ContasDoCentro, type LinhaDaPremissa, type RateiosDoCenario as Rateios, type SerieDoCentro } from "../services/cenariosService";
import { Erro } from "./CenarioDialog";
import { FUNDO_CALCULADO, TabelaEditavel, type NiveisDaTabela } from "./TabelaPremissas";
import { BotaoContasDoBalancete } from "./ContasDoBalancete";
import { plural } from "@/lib/texto";

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const reais = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });

/**
 * A aba Centros de Custo das premissas de um cenário analítico (13/10/2026), como a de Resultados Empresariais: os grupos
 * da Controladoria à esquerda (com a busca e o total do exercício; sem os centros de estoque e de investimento) e, à
 * direita, a tabela Premissas do grupo (19/10/2026: uma tabela só, antes Quadro e Conta), mês a mês, para digitar: o
 * Quadro de Lotação (Colaboradores CLT e PJ e o Total de Colaboradores, de onde saem os quadros de lotação dos
 * indicadores), os Encargos e Benefícios (os percentuais e os Benefícios Adicionais) e as contas (mão de obra e gastos
 * gerais, por atribuição; a Encargos e Benefícios, calculada). O grupo com centros de baldes diferentes traz o aviso: o
 * valor vai pelo balde mais comum. Os colaboradores (Aprendizes, Estagiários, CLT e PJ), os Salários de cada um (12/11/2026)
 * e as Remunerações CLT e PJ vêm sempre da aba Quadro de Lotação (sem linhas do grupo lá, zero) e não se digitam — a única
 * exceção é a mão de obra das médias (22/11/2026: o Replicar Médias as leva direto, com os Encargos; o `calculada` do servidor
 * continua). Sem o aviso das linhas do grupo (12/11/2026, pedido do Adão; a explicação fica no Como Usar). O destaque do grupo (16/11/2026, pedido do
 * Adão) fica acima da lista e da tabela, a partir da esquerda da lista, e a lista começa na altura dos rótulos da tabela; ao
 * rolar, a cópia dele flutua sobre a tabela.
 */
export function CentrosDoCenario({ id, editavel, grupoInicial = null }: { id: string; editavel: boolean; /** O grupo que a aba abre (o da verificação clicada). */ grupoInicial?: string | null }) {
  const [busca, setBusca] = useState("");
  const [escolhido, setEscolhido] = useState<string | null>(grupoInicial);
  const lista = useQuery({ queryKey: ["cenarios", id, "centros"], queryFn: () => cenariosService.centros(id) });
  const grupos = [...(lista.data?.grupos ?? [])].sort((a, b) => a.grupo.localeCompare(b.grupo, "pt-BR"));
  const grupo = (escolhido && grupos.some((g) => g.grupo === escolhido) ? escolhido : grupos[0]?.grupo) ?? null;
  // Ao trocar de grupo, o anterior fica na tela até o novo chegar (o destaque e a lista não pulam).
  const contas = useQuery({ queryKey: ["cenarios", id, "centros", grupo], queryFn: () => cenariosService.centro(id, grupo!), enabled: grupo !== null, placeholderData: keepPreviousData });
  if (lista.isError) return <Erro erro={mensagemDeErro(lista.error, "Erro ao carregar os centros de custo.")} />;
  if (lista.isPending) return <Carregando />;
  const dados = lista.data;
  const t = busca.trim().toLowerCase();
  const filtrados = grupos.filter((g) => !t || `${g.grupo} ${g.centros.map((c) => `${c.codigo ?? ""} ${c.nome}`).join(" ")}`.toLowerCase().includes(t));
  const doGrupo = contas.data;
  const linhasDoGrupo = doGrupo ? linhasDoCentro(doGrupo) : [];
  const listaDosCentros = (
    <div className="rounded-sm border border-gray-200 bg-white">
      <div className="border-b border-gray-200 p-2">
        <CampoBusca rotulo="Buscar centro de custo" valor={busca} onMudar={setBusca} placeholder="Centro de Custo ou código…" largura="w-full" />
      </div>
      <ul className="max-h-[70vh] overflow-y-auto py-1" aria-label="Centros de custo">
        {filtrados.map((g) => (
          <li key={g.grupo}>
            <button
              type="button"
              onClick={() => setEscolhido(g.grupo)}
              aria-current={g.grupo === grupo ? "true" : undefined}
              title={`${g.grupo} · ${g.destino}${g.baldes.length > 1 ? " · centros com destinos diferentes na DRE" : ""}`}
              className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left text-sm ${g.grupo === grupo ? "bg-black text-white" : "text-gray-800 hover:bg-gray-100"}`}
            >
              <span className="min-w-0 truncate">
                {g.grupo}
                {g.baldes.length > 1 ? <span className={g.grupo === grupo ? "text-yellow-300" : "text-red-700"}> *</span> : null}
              </span>
              {g.total ? <span className={`shrink-0 text-xs ${g.grupo === grupo ? "text-white/80" : "text-gray-500"}`}>{reais(g.total)}</span> : null}
            </button>
          </li>
        ))}
        {filtrados.length === 0 ? <li className="px-3 py-2 text-sm text-gray-500">Nenhum centro com esse nome.</li> : null}
      </ul>
    </div>
  );
  // A lista à esquerda e, ao lado, a tabela do grupo: as duas começam na mesma altura (a dos rótulos da tabela).
  const grade = (aoLado: ReactNode) => (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      {listaDosCentros}
      <div className={`min-w-0 ${contas.isPlaceholderData ? "opacity-60" : ""}`}>{aoLado}</div>
    </div>
  );
  return (
    <div className="space-y-3">
      {doGrupo && doGrupo.grupo.baldes.length > 1 ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-2 text-sm text-gray-700">
          Os centros deste grupo têm Regras de Rateio com destinos diferentes na DRE ({doGrupo.grupo.regras.join(", ")}): o valor vai pelo destino
          mais comum, o da regra {doGrupo.grupo.regra ?? "—"}. Revise a Regra de Rateio dos centros em Configurações › Centros de Custo para que o
          grupo tenha um destino só.
        </p>
      ) : null}
      {/* 20/10/2026: sem o Exportar do grupo (repetia o Exportar Premissas, ao lado do título da tela). */}
      {contas.isError ? (
        grade(<Erro erro={mensagemDeErro(contas.error, "Erro ao carregar o centro de custo.")} />)
      ) : !doGrupo ? (
        <>
          <div className="h-14 animate-pulse rounded-sm bg-gray-100" />
          {grade(<Carregando />)}
        </>
      ) : (
        <TabelaEditavel
          chave={doGrupo.grupo.grupo}
          titulo={doGrupo.grupo.grupo}
          subtitulo={`${doGrupo.grupo.centros.map((c) => c.codigo ?? c.nome).join(", ")} · Regra de Rateio ${doGrupo.grupo.regra ?? "—"} · Vai para: ${doGrupo.grupo.destino}`}
          tituloNoDestaque
          // O destaque do grupo (o nome, os centros, o balde e para onde vai o valor e, à direita, a marcação e os botões) acima
          // da lista e da tabela, a partir da esquerda da lista (16/11/2026, pedido do Adão).
          envolver={({ destaque, tabela }) => (
            <div className="space-y-3">
              {destaque}
              {grade(tabela)}
            </div>
          )}
          meses={dados.meses}
          linhas={linhasDoGrupo}
          editavel={editavel && dados.editavel}
          item={["linha", "linhas"]}
          cabecalho="PREMISSAS"
          aoGravar={(alteracoes, origem) => cenariosService.gravarCentro(id, doGrupo.grupo.grupo, alteracoes, origem)}
          mensagem={(n) => `${n} ${plural(n, "valor", "valores")} do centro ${plural(n, "gravado", "gravados")}; os encargos do centro foram recalculados, e a DRE fica pendente de recálculo (Resultados / Recalcular).`}
          // As Contas do Balancete de cada conta (13/11/2026; não nas linhas do quadro de lotação, dos encargos e do total).
          acaoDaLinha={(l) => (doGrupo.contas.some((c) => c.codigo === l.chave) ? <BotaoContasDoBalancete id={id} linha={l.chave} descricao={l.rotulo} /> : null)}
          // Recolher e expandir as seções, e os níveis Totais, Atribuições e Contas (24/11/2026, pedido do Adão), como na DRE de Resultados.
          niveis={niveisDoCentro(doGrupo, linhasDoGrupo)}
          titulosFortes
        />
      )}
    </div>
  );
}

/**
 * As linhas da tabela Premissas do grupo (19/10/2026): o Quadro de Lotação (os Colaboradores Aprendizes, Estagiários, CLT e
 * PJ e o Total de Colaboradores, a soma — desde 12/11/2026, sempre calculados pela aba Quadro de Lotação, alimentada pela
 * Gestão de Colaboradores), os Encargos e Benefícios e as contas por atribuição (a Encargos e Benefícios, calculada), com o
 * total do centro no fim. Desde 17/11/2026 (pedido do Adão), a conta Encargos e Benefícios vem sem os Benefícios Adicionais
 * (a soma das duas linhas é o total da conta na DRE), e o Total das Premissas os soma.
 */
function linhasDoCentro(dados: ContasDoCentro): LinhaDaPremissa[] {
  const { aprendizes, estagiarios, clt, pj } = dados.lotacao;
  const series = [aprendizes, estagiarios, clt, pj].filter((x): x is NonNullable<typeof x> => !!x);
  const premissa = (chave: string, secao: string, rotulo: string, und: string, casas: number, x: Omit<SerieDoCentro, "valores"> & { valores: Array<number | null> }): LinhaDaPremissa => ({
    chave,
    secao,
    grupo: null,
    rotulo,
    und,
    tipo: "PREMISSA",
    casas,
    referencia: x.referencia,
    valores: x.valores,
    gravados: x.gravados,
  });
  const lotacao: LinhaDaPremissa[] = [
    ...(aprendizes ? [{ ...premissa("LOTACAO|APRENDIZES", "QUADRO DE LOTAÇÃO", "Colaboradores Aprendizes", "colab.", 0, aprendizes), tipo: "CALCULO" as const }] : []),
    ...(estagiarios ? [{ ...premissa("LOTACAO|ESTAGIARIOS", "QUADRO DE LOTAÇÃO", "Colaboradores Estagiários", "colab.", 0, estagiarios), tipo: "CALCULO" as const }] : []),
    // Os colaboradores não se digitam em nenhum grupo (12/11/2026, pedido do Adão: a Gestão de Colaboradores é a única fonte).
    { ...premissa("LOTACAO|CLT", "QUADRO DE LOTAÇÃO", "Colaboradores CLT", "colab.", 0, clt), tipo: "CALCULO" as const },
    { ...premissa("LOTACAO|PJ", "QUADRO DE LOTAÇÃO", "Colaboradores PJ", "colab.", 0, pj), tipo: "CALCULO" as const },
    {
      chave: "LOTACAO|TOTAL",
      secao: "QUADRO DE LOTAÇÃO",
      grupo: null,
      rotulo: "Total de Colaboradores",
      und: "colab.",
      tipo: "CALCULO",
      negrito: true,
      casas: 0,
      referencia: series.every((x) => x.referencia === null) ? null : series.reduce((s, x) => s + (x.referencia ?? 0), 0),
      valores: clt.valores.map((_, k) => series.reduce((s, x) => s + (x.valores[k] ?? 0), 0)),
      gravados: clt.valores.map(() => false),
    },
    // Os Salários de cada tipo de colaborador (12/11/2026, pedido do Adão; antes, os dos Aprendizes e dos Estagiários de cada
    // mão de obra), da aba Quadro de Lotação: as Remunerações saem deles, os dos Aprendizes têm o FGTS Aprendiz e os dos
    // Estagiários saem da base dos encargos.
    ...dados.salarios.map(
      (s): LinhaDaPremissa => ({
        chave: `SALARIOS|${s.tipo}`,
        secao: "QUADRO DE LOTAÇÃO",
        grupo: null,
        rotulo: s.rotulo,
        und: "R$",
        tipo: "CALCULO",
        negrito: false,
        casas: 2,
        referencia: null,
        valores: s.valores,
        gravados: s.valores.map(() => false),
      }),
    ),
  ];
  // Os Benefícios Padrão (21/11/2026): calculados pela aba Quadro de Lotação (os benefícios das linhas dos centros do grupo), não se digitam.
  // Antes deles (27/11/2026, pedido do Adão), os Encargos Trabalhistas e os Encargos por Folha e, depois dos Benefícios Adicionais, os
  // Benefícios por Colaborador, também calculados (na ordem do servidor), com o Total e a Média do ano nos dois que dividem.
  const encargos = dados.encargos.map((e) => ({
    ...premissa(`ENCARGOS|${e.item}`, "ENCARGOS E BENEFÍCIOS", e.rotulo, e.und, 2, e),
    ...(e.calculado ? { tipo: "CALCULO" as const, negrito: false } : {}),
    ...(e.total !== undefined ? { totalDoAno: e.total } : {}),
  }));
  const contas = dados.contas;
  const linhas: LinhaDaPremissa[] = contas.map((c) => ({
    chave: c.codigo,
    secao: c.atribuicao.toUpperCase(),
    grupo: null,
    rotulo: c.descricao,
    und: "R$",
    // A Encargos e Benefícios é calculada (19/10/2026; 20/10/2026: com a incidência sobre as provisões; encargosCenario.ts), e as
    // Remunerações dos grupos com linhas na aba Quadro de Lotação (09/11/2026).
    tipo: c.calculada ? "CALCULO" : "PREMISSA",
    negrito: false,
    casas: 2,
    // A Média de Referência da conta (15/10/2026).
    referencia: c.referencia,
    valores: c.valores,
    gravados: c.gravados,
  }));
  // Os Benefícios Adicionais (17/11/2026) e os Benefícios Padrão (21/11/2026): fora da conta Encargos e Benefícios, entram no Total das
  // Premissas (como na DRE).
  const beneficios = contas.some((c) => c.comBeneficios) ? dados.encargos.find((e) => e.item === "BENEFICIOS") : undefined;
  const padrao = contas.some((c) => c.comBeneficios) ? dados.encargos.find((e) => e.item === "BENEFICIOS_PADRAO") : undefined;
  const total = Array.from({ length: 12 }, (_, k) => contas.reduce((s, c) => s + (c.valores[k] ?? 0), 0) + (beneficios?.valores[k] ?? 0) + (padrao?.valores[k] ?? 0));
  const totalReferencia = contas.some((c) => c.referencia !== null) ? contas.reduce((s, c) => s + (c.referencia ?? 0), 0) + (beneficios?.referencia ?? 0) : null;
  // O Total das Premissas (24/11/2026, pedido do Adão; antes, a seção Total do Centro com a linha de mesmo nome): os valores ficam na
  // linha do título da seção (niveisDoCentro), sem a linha.
  return [...lotacao, ...encargos, ...linhas, { chave: "TOTAL", secao: TOTAL_DAS_PREMISSAS, grupo: null, rotulo: "Total das Premissas", und: "R$", tipo: "CALCULO", casas: 2, referencia: totalReferencia, valores: total, gravados: total.map(() => false) }];
}

const QUADRO = "QUADRO DE LOTAÇÃO";
const ENCARGOS = "ENCARGOS E BENEFÍCIOS";
const TOTAL_DAS_PREMISSAS = "TOTAL DAS PREMISSAS";

/**
 * Os níveis da tabela Premissas do grupo (24/11/2026, pedido do Adão): em Totais, só o Quadro de Lotação e o Total das Premissas; em
 * Atribuições, também os Encargos e Benefícios e as atribuições das contas; em Contas, tudo. Os valores nas linhas dos títulos: no
 * Quadro de Lotação, os do Total de Colaboradores; nos Encargos e Benefícios, os Benefícios Adicionais + os Padrão (em R$); em cada
 * atribuição, a soma das contas dela (na da conta Encargos e Benefícios, com os dois benefícios, como na DRE — as atribuições somam o
 * total); no Total das Premissas, o total (a seção é só o título).
 */
function niveisDoCentro(dados: ContasDoCentro, linhas: LinhaDaPremissa[]): NiveisDaTabela {
  const beneficios = dados.encargos.find((e) => e.item === "BENEFICIOS");
  const padrao = dados.encargos.find((e) => e.item === "BENEFICIOS_PADRAO");
  const meses = dados.lotacao.clt.valores.length;
  const soma = (series: Array<{ valores: Array<number | null> }>, extra?: (k: number) => number) => {
    const valores = Array.from({ length: meses }, (_, k) => series.reduce((s, x) => s + (x.valores[k] ?? 0), 0) + (extra ? extra(k) : 0));
    return { valores, gravados: valores.map(() => false) };
  };
  const titulo = (secao: string, rotulo: string, referencia: number | null, x: { valores: number[]; gravados: boolean[] }): LinhaDaPremissa => ({
    chave: `TITULO|${secao}`,
    secao,
    grupo: null,
    rotulo,
    und: "R$",
    tipo: "CALCULO",
    negrito: true,
    casas: 2,
    referencia,
    ...x,
  });
  const titulos = new Map<string, LinhaDaPremissa>();
  // O Quadro de Lotação: os valores do Total de Colaboradores.
  const colaboradores = linhas.find((l) => l.chave === "LOTACAO|TOTAL");
  if (colaboradores) titulos.set(QUADRO, { ...colaboradores, negrito: true });
  // Os Encargos e Benefícios: os Benefícios Adicionais + os Benefícios Padrão.
  const doisBeneficios = [beneficios, padrao].filter((x): x is NonNullable<typeof x> => !!x);
  if (doisBeneficios.length) {
    const referencia = doisBeneficios.some((e) => e.referencia !== null) ? doisBeneficios.reduce((s, e) => s + (e.referencia ?? 0), 0) : null;
    titulos.set(ENCARGOS, titulo(ENCARGOS, "Benefícios Adicionais + Padrão", referencia, soma(doisBeneficios)));
  }
  // As atribuições: a soma das contas (e os dois benefícios na da conta Encargos e Benefícios), como o Total das Premissas.
  const porAtribuicao = new Map<string, ContasDoCentro["contas"]>();
  for (const c of dados.contas) porAtribuicao.set(c.atribuicao.toUpperCase(), [...(porAtribuicao.get(c.atribuicao.toUpperCase()) ?? []), c]);
  for (const [secao, contas] of porAtribuicao) {
    const comBeneficios = contas.some((c) => c.comBeneficios);
    const referencia = contas.some((c) => c.referencia !== null) ? contas.reduce((s, c) => s + (c.referencia ?? 0), 0) + (comBeneficios ? (beneficios?.referencia ?? 0) : 0) : null;
    titulos.set(secao, titulo(secao, contas[0].atribuicao, referencia, soma(contas, (k) => (comBeneficios ? (beneficios?.valores[k] ?? 0) + (padrao?.valores[k] ?? 0) : 0))));
  }
  // O Total das Premissas: os valores e a unidade da linha do total.
  const total = linhas.find((l) => l.chave === "TOTAL");
  if (total) titulos.set(TOTAL_DAS_PREMISSAS, { ...total, negrito: true });
  return {
    chave: "sig.cenarios.premissas.centros.nivel",
    nivelDaSecao: (secao) => (secao === QUADRO || secao === TOTAL_DAS_PREMISSAS ? "TOTAL" : "ATRIBUICAO"),
    titulo: (secao) => titulos.get(secao) ?? null,
    soTitulo: (secao) => secao === TOTAL_DAS_PREMISSAS,
  };
}

/**
 * O aviso dos rateios sem base (13/10/2026): os grupos de rateio com valor num mês em que a chave não tem base nas
 * premissas — todo custo e despesa deve ir para algum lugar, e esses ficam fora da DRE do cenário. Some quando não há.
 */
export function AvisoRateiosSemBase({ id }: { id: string }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "rateios"], queryFn: () => cenariosService.rateios(id) });
  const sem = consulta.data?.semBase ?? [];
  if (!sem.length) return null;
  const porChave = new Map<string, typeof sem>();
  for (const x of sem) porChave.set(x.nome, [...(porChave.get(x.nome) ?? []), x]);
  return (
    <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
      <p className="font-medium text-gray-900">Rateio sem base nas premissas</p>
      <ul className="mt-1 list-disc pl-5">
        {[...porChave].map(([nome, xs]) => (
          <li key={nome}>
            {nome}: {xs.map((x) => `${x.rotuloMes} (${reais(x.valor)})`).join(", ")} — o valor dos centros de custo desse rateio não vai para nenhuma unidade.
            Preencha nas premissas a base da chave nesses meses (aba Rateios) ou revise o rateio do grupo.
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A aba Rateios das premissas de um cenário analítico (13/10/2026): por chave e destino, a base de cada mês (das
 * premissas) e o percentual, que leva o valor dos grupos de rateio às unidades. Só leitura: muda com as premissas.
 */
export function RateiosDoCenario({ id }: { id: string }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "rateios"], queryFn: () => cenariosService.rateios(id) });
  const linhas = useMemo(() => (consulta.data ? linhasDosRateios(consulta.data.rateios) : undefined), [consulta.data]);
  const colunas = useMemo(() => colunasDosRateios(consulta.data?.meses ?? []), [consulta.data]);
  // Os filtros padrão nos rótulos das colunas (20/11/2026, pedido do Adão), como nas outras tabelas do SIG.
  const tabela = useTabelaFiltravel(linhas, colunas);
  if (consulta.isError) return <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar os rateios.")} />;
  if (consulta.isPending) return <Carregando />;
  // Com o Acesso às Informações Por Recorte (12/11/2026), só os rateios dos grupos de centros (e dos destinos) do recorte.
  if (!consulta.data.rateios.length) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhum rateio no seu recorte.</p>;
  const meses = consulta.data.meses;
  // Sem o título e a explicação acima da tabela (11/11/2026, pedido do Adão: as bases estão no Como Usar da tela), sem a Média de
  // Referência e sem o Total e a Média (19/11/2026); os rótulos presos ao rolar, abaixo do título da tela.
  return (
    <TabelaLarga
      larguras={[170, 210, 110, 90, ...meses.map(() => 100)]}
      cabecalho={tabela.linhaDoCabecalho}
      corpo={
        tabela.visiveis.length === 0 ? (
          <SemResultado colunas={colunas.length} onLimpar={tabela.limpar} />
        ) : (
          tabela.visiveis.map((r) => (
            // As bases e os percentuais são todos calculados pelo SIG (das premissas e das Regras de Rateio): no amarelo claro (27/11/2026, pedido do Adão).
            <tr key={r.id} className={`border-t border-gray-100 ${FUNDO_CALCULADO}`}>
              <td className="truncate px-4 py-1.5 whitespace-nowrap text-gray-900" title={r.chave}>
                {r.chave}
              </td>
              <td className="truncate px-4 py-1.5 whitespace-nowrap" title={r.destino}>
                {r.destino}
              </td>
              <td className="truncate px-4 py-1.5 whitespace-nowrap">{r.linha}</td>
              <td className="truncate px-4 py-1.5 whitespace-nowrap text-gray-600">{r.und}</td>
              {r.valores.map((v, m) => (
                <td key={m} className="px-4 py-1.5 text-right whitespace-nowrap">
                  {numeroDoRateio(v)}
                </td>
              ))}
            </tr>
          ))
        )
      }
    />
  );
}

/** Uma linha da tabela dos rateios: a chave, o destino, a base ou o percentual, a unidade e os meses. */
type LinhaDoRateio = { id: string; chave: string; destino: string; linha: "Base" | "Percentual"; und: string; valores: number[] };

const numeroDoRateio = (v: number) => (Number.isFinite(v) ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—");

/** As colunas da tabela dos rateios, com os filtros e a ordenação nos rótulos. */
function colunasDosRateios(meses: Array<{ mes: number; rotulo: string }>): Coluna<LinhaDoRateio>[] {
  return [
    { chave: "chave", rotulo: "Chave", valor: (r) => r.chave },
    { chave: "destino", rotulo: "Destino", valor: (r) => r.destino },
    { chave: "linha", rotulo: "Linha", valor: (r) => r.linha },
    { chave: "und", rotulo: "Und.", valor: (r) => r.und },
    ...meses.map(
      (m, k): Coluna<LinhaDoRateio> => ({ chave: `m${m.mes}`, rotulo: m.rotulo, tipo: "numero", alinhamento: "direita", valor: (r) => r.valores[k], texto: (r) => numeroDoRateio(r.valores[k]) }),
    ),
  ];
}

/** Os rateios como linhas da tabela: por chave e destino, a base e o percentual. */
function linhasDosRateios(rateios: Rateios["rateios"]): LinhaDoRateio[] {
  return rateios.flatMap((r) => {
    const chave = r.rotulo.split(":")[0].trim();
    const destino = r.rotulo.split(": ")[1] ?? r.rotulo;
    return [
      { id: `${r.chave}|${r.destino}|BASE`, chave, destino, linha: "Base" as const, und: r.base, valores: r.bases },
      { id: `${r.chave}|${r.destino}`, chave, destino, linha: "Percentual" as const, und: "%", valores: r.percentuais.map((p) => p * 100) },
    ];
  });
}
