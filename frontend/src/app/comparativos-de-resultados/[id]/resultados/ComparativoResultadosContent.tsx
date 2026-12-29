"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { BarraComLupa, ListaNaLupa } from "@/components/shared/ListaNaLupa";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useNomesDasUnidades } from "@/hooks/useNomesDasUnidades";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { InfoAgrupamento } from "@/app/fechamento-mensal/[anoMes]/resultados/components/InfoAgrupamento";
import { ESTILOS_NA_TABELA } from "@/app/resultados-empresariais/components/cenariosDoProva";
import { ExportarRelatorio, type OpcaoExportar } from "@/app/resultados-empresariais/components/ExportarRelatorio";
import { MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";
import { Seletor } from "@/app/resultados-empresariais/components/SeletorPeriodo";
import {
  AvisoSemLinhas,
  ETAPA_DAS_TABELAS_DA_DRE,
  ETAPA_DOS_NIVEIS_E_MESES,
  ETAPAS_DOS_CUSTOS_DE_SERVICOS,
  PainelDeLinhas,
  TabelaResultados,
} from "@/app/resultados-empresariais/resultados/ResultadosContent";
import { mensagemDeErro, type LinhaResultado, type Resultados } from "@/app/resultados-empresariais/services/relatoriosService";

import { ETAPA_DO_COMPARATIVO } from "../../components/BarraDoComparativo";
import { ConfigurarComparativo } from "../../components/ComparativoDialog";
import { AvisoDasComparacoesFora, LegendaDasCores, ReferenciaIndisponivel } from "../../components/LegendaDoComparativo";
import { useMesDoComparativo } from "../../components/mesDoComparativo";
import { comparativosService, type ComparacaoNaAba } from "../../services/comparativosService";

/** As visões da DRE, como as abas de Resultados Empresariais › Resultados; Departamentos, Centros de Custo e Linhas só com centros na referência. */
const TODAS_AS_VISOES: Array<{ chave: string; nome: string; aba?: "departamentos" | "centros" | "linhas" }> = [
  { chave: "0", nome: "Consolidado" },
  { chave: "1", nome: "Matriz" },
  { chave: "2", nome: "Filial" },
  { chave: "3", nome: "Serviços" },
  { chave: "4", nome: "Despesas" },
  { chave: "6", nome: "Extra-Operacional" },
  { chave: "5", nome: "RN" },
  { chave: "7", nome: "Leben" },
  { chave: "departamentos", nome: "Departamentos", aba: "departamentos" },
  { chave: "centros", nome: "Centros de Custo", aba: "centros" },
  { chave: "linhas", nome: "Linhas", aba: "linhas" },
];

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const Erro = ({ erro, padrao }: { erro: unknown; padrao: string }) => (
  <div className="rounded-sm border border-red-200 bg-red-50 p-4">
    <p className="text-sm text-red-700">{mensagemDeErro(erro, padrao)}</p>
  </div>
);
/** Os nomes em lista: "A", "A e B", "A, B e C". */
const emLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));
/** O destaque padrão (a borda esquerda amarelo-ouro), para os avisos dos dados. */
const Aviso = ({ children }: { children: React.ReactNode }) => <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">{children}</p>;

/**
 * A comparação nas tabelas (08/12/2026, pedidos do Adão): com uma comparação no comparativo, a Diferença, o Atingimento e a Eficiência
 * depois dela (a Comparação Padrão); com duas a quatro, lado a lado, com a Diferença e o Atingimento depois do total de cada uma (a
 * PROVA), também numa aba em que só uma delas tem a dimensão. O botão de seta recolhe todos os meses, também o escolhido: a tabela mostra
 * do total em diante.
 */
const opcoesDaTabela = (umaSo: boolean) => ({ variacoesComUmComparado: umaSo, variacoesNaProva: !umaSo, recolheTodosOsMeses: true });

/** As comparações de uma aba nas colunas da tabela: o rótulo do mês e do acumulado, a cor da posição e as células de cada linha. */
const comparadosDaAba = (d: { comparacoes: ComparacaoNaAba[] }) =>
  d.comparacoes.length
    ? d.comparacoes.map((c) => ({
        chave: c.chave,
        rotulo: c.rotulo,
        dica: c.nome,
        estilo: ESTILOS_NA_TABELA[c.chave],
        celulas: (l: LinhaResultado) => l.prova?.[c.chave],
        rotuloDoMes: c.rotuloDoMes,
        rotuloDoTotal: c.rotuloDoTotal,
      }))
    : undefined;

/** Os avisos de uma aba: as comparações no realizado com meses ainda não fechados. */
const AvisosDaAba = ({ avisos }: { avisos: string[] }) => (avisos.length ? <div className="space-y-2">{avisos.map((a) => <Aviso key={a}>{a}</Aviso>)}</div> : null);

/** Uma visão (o Consolidado ou uma unidade): a referência mês a mês e as comparações, como a de Resultados Empresariais. */
function VisaoUnidade({ id, ate, visao, nome, umaSo }: { id: string; ate: number; visao: number; nome: string; umaSo: boolean }) {
  const consulta = useQuery({ queryKey: ["comparativos-resultados", id, ate, "visao", visao], queryFn: () => comparativosService.visao(id, visao, ate) });
  if (consulta.isError) return <Erro erro={consulta.error} padrao="Erro ao carregar os resultados." />;
  if (consulta.isPending) return <Carregando />;
  return (
    <div className="space-y-3">
      <AvisosDaAba avisos={consulta.data.avisos} />
      <TabelaResultados
        key={visao}
        dados={consulta.data}
        titulo={`Resultados · ${nome}`}
        visao={visao === 0 ? { consolidado: true } : { unidade: visao }}
        nomeVisao={nome}
        consultas={false}
        comparados={comparadosDaAba(consulta.data)}
        {...opcoesDaTabela(umaSo)}
      />
    </div>
  );
}

/** A aba Departamentos: o Consolidado com cada departamento de CPP a DA aberto pelos grupos de centros de custo da referência. */
function VisaoDepartamentos({ id, ate, umaSo }: { id: string; ate: number; umaSo: boolean }) {
  const consulta = useQuery({ queryKey: ["comparativos-resultados", id, ate, "departamentos"], queryFn: () => comparativosService.departamentos(id, ate) });
  if (consulta.isError) return <Erro erro={consulta.error} padrao="Erro ao carregar os departamentos." />;
  if (consulta.isPending) return <Carregando />;
  const semCentros = consulta.data.semCentros ?? [];
  return (
    <div className="space-y-3">
      <AvisosDaAba avisos={consulta.data.avisos} />
      {semCentros.length ? (
        <Aviso>
          {semCentros.length === 1 ? `A comparação ${semCentros[0]} é um cenário sintético` : `As comparações ${emLista(semCentros)} são cenários sintéticos`} e não
          {semCentros.length === 1 ? " tem" : " têm"} centros de custo: as linhas dos centros ficam sem {semCentros.length === 1 ? "ela" : "elas"}.
        </Aviso>
      ) : null}
      <TabelaResultados
        dados={consulta.data}
        titulo="Resultados · Departamentos"
        visao={{ consolidado: true }}
        nomeVisao="Departamentos"
        consultas={false}
        comparados={comparadosDaAba(consulta.data)}
        {...opcoesDaTabela(umaSo)}
      />
    </div>
  );
}

/** Os agrupadores sem centro de custo na lista dos centros (só no realizado), como nos Resultados Empresariais: a chave com o prefixo. */
const PREFIXO_SEM_CENTRO = "sem:";
const SUFIXO_SEM_CENTRO: Record<string, string> = {
  PRODUCAO_MATRIZ: "MATRIZ",
  PRODUCAO_FILIAL: "FILIAL",
  DVV_MATRIZ: "DVV MATRIZ",
  DVV_FILIAL: "DVV FILIAL",
  SERVICOS: "SERVIÇOS",
  LOGISTICA: "LOGÍSTICA",
  TECNICO: "TÉCNICO",
  COMERCIAL: "COMERCIAL",
  ADMINISTRATIVO: "ADMINISTRATIVO",
};
const nomeSemCentro = (g: { codigo: string; nome: string }) => `S/ CENTRO DE CUSTO (${SUFIXO_SEM_CENTRO[g.codigo] ?? g.nome.toUpperCase()})`;
type ItemDosCentros = { chave: string; nome: string; grupo: string | null; semCentro: string | null };

/** A lista dos centros da referência e o escolhido (o primeiro, sem escolha): também para o Exportar. */
function useCentroEscolhido(id: string, ate: number, ativo: boolean, escolhido: string | null) {
  const lista = useQuery({ queryKey: ["comparativos-resultados", id, ate, "centros"], queryFn: () => comparativosService.centros(id, ate), enabled: ativo });
  const itens: ItemDosCentros[] = [
    ...(lista.data?.semCentros ?? []).map((g) => ({ chave: `${PREFIXO_SEM_CENTRO}${g.codigo}`, nome: nomeSemCentro(g), grupo: null, semCentro: g.codigo })),
    ...(lista.data?.grupos ?? []).map((g) => ({ chave: g.grupo, nome: g.grupo, grupo: g.grupo, semCentro: null })),
  ];
  const atual = (escolhido ? itens.find((i) => i.chave === escolhido) : undefined) ?? itens[0] ?? null;
  return { lista, itens, atual };
}

/**
 * O aviso das comparações sem a dimensão da aba (08/12/2026): um cenário sintético não tem centros de custo nem linhas e fica fora da
 * tabela (sem colunas vazias).
 */
function AvisoSemADimensao({ nomes, oQue }: { nomes: string[]; oQue: string }) {
  if (!nomes.length) return null;
  const um = nomes.length === 1;
  return (
    <Aviso>
      {um ? `A comparação ${nomes[0]} é um cenário sintético` : `As comparações ${emLista(nomes)} são cenários sintéticos`} e não {um ? "tem" : "têm"} {oQue}: a tabela fica
      sem {um ? "ela" : "elas"}.
    </Aviso>
  );
}

/**
 * A aba Centros de Custo, como nos Resultados Empresariais: a lista (desde 11/12/2026, na lupa antes do nome) e a DRE do escolhido, sem os extratos, com as comparações
 * no mesmo grupo (08/12/2026, pedido do Adão: as regras das outras abas). Os agrupadores S/ Centro de Custo, só do realizado, ficam sem elas.
 */
function VisaoCentros({ id, ate, escolhido, onEscolher, umaSo }: { id: string; ate: number; escolhido: string | null; onEscolher: (g: string) => void; umaSo: boolean }) {
  const { lista, itens, atual } = useCentroEscolhido(id, ate, true, escolhido);
  const grupo = atual?.grupo ?? null;
  const semCentro = atual?.semCentro ?? null;
  const centro = useQuery({ queryKey: ["comparativos-resultados", id, ate, "centros", grupo], queryFn: () => comparativosService.centro(id, grupo!, ate), enabled: grupo !== null });
  const doSemCentro = useQuery({ queryKey: ["comparativos-resultados", id, ate, "sem_centros", semCentro], queryFn: () => comparativosService.semCentro(id, semCentro!, ate), enabled: semCentro !== null });
  if (lista.isError) return <Erro erro={lista.error} padrao="Erro ao carregar os centros de custo." />;
  if (lista.isPending) return <Carregando />;
  if (itens.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhum centro de custo com valor no período.</p>;
  const consulta = semCentro !== null ? doSemCentro : centro;
  const reajustado = semCentro === null && !!(centro.data as (Resultados & { reajustado?: boolean }) | undefined)?.reajustado;
  // A lista dos centros na lupa antes do nome, no rótulo da tabela (11/12/2026, pedido do Adão), no lugar da lista à esquerda.
  const lupa = (
    <ListaNaLupa
      itens={itens.map((i) => ({ chave: i.chave, nome: i.nome, negrito: !!i.semCentro }))}
      escolhido={atual?.chave ?? null}
      onEscolher={onEscolher}
      rotulo="Pesquisar centro de custo"
      placeholder="Centro de Custo…"
      vazio="Nenhum centro com esse nome."
    />
  );
  return (
    <div>
      <div className="min-w-0 space-y-3">
        {reajustado ? <Aviso>Os valores do grupo estão com os reajustes aplicados na DRE do cenário, como os totais do Consolidado dele.</Aviso> : null}
        {consulta.isError ? (
          <>
            <BarraComLupa lupa={lupa} nome={atual?.nome ?? ""} />
            <Erro erro={consulta.error} padrao="Erro ao carregar o centro de custo." />
          </>
        ) : consulta.isPending || !consulta.data || !atual ? (
          <Carregando />
        ) : semCentro !== null ? (
          <>
            <Aviso>Os agrupadores S/ Centro de Custo são só do realizado: as comparações não têm lançamentos sem centro de custo, e a tabela fica sem elas.</Aviso>
            <TabelaResultados key={atual.chave} dados={doSemCentro.data!} titulo={atual.nome} visao={{ semCentro }} nomeVisao={atual.nome} consultas={false} recolheTodosOsMeses antesDoTitulo={lupa} />
          </>
        ) : (
          <>
            <AvisosDaAba avisos={centro.data!.avisos ?? []} />
            <AvisoSemADimensao nomes={centro.data!.semCentros ?? []} oQue="centros de custo" />
            <TabelaResultados
              key={atual.chave}
              dados={centro.data!}
              titulo={grupo ?? ""}
              visao={{ grupo: grupo! }}
              nomeVisao={grupo ?? ""}
              consultas={false}
              antesDoTitulo={lupa}
              aoLadoDoTitulo={<InfoAgrupamento grupo={grupo ?? ""} centros={centro.data!.centros ?? []} periodo="no período" />}
              comparados={comparadosDaAba({ comparacoes: centro.data!.comparacoes ?? [] })}
              {...opcoesDaTabela(umaSo)}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** A lista das linhas da referência e a escolhida (a primeira, sem escolha): também para o Exportar. */
function useLinhaEscolhida(id: string, ate: number, ativo: boolean, escolhida: string | null) {
  const lista = useQuery({ queryKey: ["comparativos-resultados", id, ate, "linhas"], queryFn: () => comparativosService.linhas(id, ate), enabled: ativo });
  const linhas = lista.data?.linhas ?? [];
  const atual = (escolhida && linhas.some((l) => l.id === escolhida) ? escolhida : linhas[0]?.id) ?? null;
  return { lista, id: atual };
}

/**
 * A aba Linhas, como nos Resultados Empresariais: a lista por unidade e a DRE da escolhida, da receita à Margem de Contribuição, com as
 * comparações na mesma linha (08/12/2026, pedido do Adão: as regras das outras abas).
 */
function VisaoLinhas({ id, ate, escolhida, onEscolher, umaSo }: { id: string; ate: number; escolhida: string | null; onEscolher: (l: string) => void; umaSo: boolean }) {
  const { lista, id: linhaId } = useLinhaEscolhida(id, ate, true, escolhida);
  const linhas = lista.data?.linhas ?? [];
  const linha = useQuery({ queryKey: ["comparativos-resultados", id, ate, "linhas", linhaId], queryFn: () => comparativosService.linha(id, linhaId!, ate), enabled: linhaId !== null });
  if (lista.isError) return <Erro erro={lista.error} padrao="Erro ao carregar as linhas." />;
  if (lista.isPending) return <Carregando />;
  if (linhas.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma linha de produto ou de obra.</p>;
  return (
    <div className="space-y-4">
      <AvisoSemLinhas semLinhas={lista.data?.semLinhas ?? []} />
      {linha.data ? <AvisosDaAba avisos={linha.data.avisos ?? []} /> : null}
      {linha.data ? <AvisoSemADimensao nomes={linha.data.comparacoesSemLinhas ?? []} oQue="linhas" /> : null}
      <PainelDeLinhas
        linhas={linhas}
        id={linhaId}
        onEscolher={onEscolher}
        linha={linha}
        comExtrato={false}
        recolheTodosOsMeses
        comparacao={(d) => ({ comparados: comparadosDaAba({ comparacoes: (d as { comparacoes?: ComparacaoNaAba[] }).comparacoes ?? [] }), ...opcoesDaTabela(umaSo) })}
      />
    </div>
  );
}

/**
 * A tela Resultados de um comparativo (08/12/2026, Análises Gerenciais; pedido do Adão): uma cópia da tela Resultados Empresariais ›
 * Resultados com os Valores de Referência no lugar do realizado e os Valores para Comparação no lugar do orçado — as mesmas abas, os
 * níveis, os meses recolhidos, as cores e o Exportar, sem a Comparação, o Pesquisar e os extratos (nada abre os lançamentos); no topo,
 * a legenda das séries do Painel de Bordo (sem os sinais, que a tabela não pinta), o Até o Mês (sem o Exercício, que é o da referência)
 * e o Configurar (`ConfigurarComparativo`), em amarelo-ouro, antes do Exportar — o modal do comparativo com os Gráficos no fim; o
 * Período dele é o Até o Mês (08/12/2026, pedidos do Adão). A outra tela do comparativo, na barra do topo, é o Painel de Bordo.
 */
/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): a barra
 * do comparativo, as abas, a tabela da aba aberta e os botões da lista de ações.
 */
function tourDosResultadosDoComparativo(visao: string): EtapaDoTour[] {
  const comLupa = visao === "centros" || visao === "linhas";
  return [
    {
      titulo: "Resultados",
      texto:
        "A DRE de Resultados Empresariais com os valores do comparativo: os Valores de Referência no lugar do realizado e até quatro Valores para Comparação no lugar do orçado.",
    },
    ETAPA_DO_COMPARATIVO,
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto:
        "Consolidado e cada unidade e, com a referência no realizado ou num cenário analítico, Departamentos, Centros de Custo e Linhas. Um cenário sintético não tem centros de custo nem linhas.",
      semAlvo: "As abas aparecem com os Valores de Referência disponíveis.",
    },
    ...(comLupa
      ? [
          {
            titulo: visao === "linhas" ? "Linha" : "Centro de Custo",
            alvo: '[data-tour="lupa-da-tabela"]',
            texto: visao === "linhas" ? "A lupa antes do nome abre a lista das linhas de cada unidade, com a busca." : "A lupa antes do nome abre a lista dos centros de custo, com a busca.",
          },
        ]
      : []),
    {
      titulo: "Legenda",
      alvo: '[data-tour="legenda-do-comparativo"]',
      texto: "As cores das colunas: a referência no amarelo-ouro e cada comparação na cor da posição dela. Pare o mouse num rótulo para ver o nome do cenário.",
    },
    {
      titulo: "Tabela da DRE",
      alvo: '[data-tour="tabela-resultados"]',
      texto:
        "Depois do mês de referência e do total, as colunas de cada comparação, com a Diferença e o Atingimento; com uma comparação só, também a Eficiência. Os valores não abrem os lançamentos.",
      semAlvo: "A tabela aparece com os Valores de Referência disponíveis.",
    },
    {
      ...ETAPA_DOS_NIVEIS_E_MESES,
      texto: "O menu de níveis mostra os Totais, as Atribuições ou as Contas. A seta ao lado recolhe todos os meses: a tabela mostra só os acumulados e as variações.",
    },
    ...ETAPAS_DOS_CUSTOS_DE_SERVICOS,
    ETAPA_DAS_TABELAS_DA_DRE,
    {
      titulo: "Até o Mês",
      acao: "Até o Mês",
      texto: "Escolhe o mês de referência, também no Painel de Bordo do comparativo. Cada comparação traz o mesmo mês no exercício dela e o acumulado de janeiro até ele.",
    },
    {
      titulo: "Configurar",
      acao: "Configurar",
      texto:
        "Abre o modal do comparativo: o Nome, os valores e a Visualização, que só quem o criou e os Administradores alteram, e os Gráficos do Painel de Bordo, que valem só para você.",
    },
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: "Leva a aba aberta, ou todas as unidades, os centros de custo ou as linhas, a um arquivo Excel ou PDF, com as colunas das comparações; em Imagem, a tabela da tela.",
    },
  ];
}

export function ComparativoResultadosContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela(`/comparativos-de-resultados/${id}/resultados`);
  const { nomeDaVisao } = useNomesDasUnidades();
  const consulta = useQuery({ queryKey: ["comparativos-resultados", "comparativo", id], queryFn: () => comparativosService.obter(id) });
  const c = consulta.data;
  // O mês é o mesmo do Painel de Bordo do comparativo (08/12/2026, pedido do Adão).
  const [ateEscolhido, setAte] = useMesDoComparativo(id);
  const meses = c?.meses ?? [];
  const ate = ateEscolhido && meses.includes(ateEscolhido) ? ateEscolhido : meses[meses.length - 1];
  const VISOES = TODAS_AS_VISOES.map((v) => (/^[0-7]$/.test(v.chave) ? { ...v, nome: nomeDaVisao(v.chave) } : v));
  const visoes = VISOES.filter((v) => !v.aba || c?.abas[v.aba]);
  const [visaoEscolhida, setVisao] = useAbaLembrada("visao", "0");
  const visao = visoes.some((v) => v.chave === visaoEscolhida) ? visaoEscolhida : "0";
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [linha, setLinha] = useState<string | null>(null);
  const pronto = !!c && !!c.referencia?.disponivel && !!ate;
  const { atual: centroAtual } = useCentroEscolhido(id, ate ?? 0, pronto && visao === "centros", escolhido);
  const { id: linhaEscolhida } = useLinhaEscolhida(id, ate ?? 0, pronto && visao === "linhas", linha);
  const nomeDaAba = VISOES.find((v) => v.chave === visao)?.nome ?? "";
  // As comparações disponíveis: com uma, a Comparação Padrão nas tabelas; com duas a quatro, a PROVA.
  const umaSo = (c?.comparacoes ?? []).filter((x) => x.disponivel).length === 1;
  // O Exportar, como o dos Resultados Empresariais: o que está na tela e os "todos" de cada aba.
  const doMes = { ate: ate ?? 0 };
  const atual: OpcaoExportar | null =
    visao === "centros"
      ? centroAtual?.semCentro
        ? { chave: "atual", excel: "Centro de Custo Atual", pdf: "Centro de Custo Atual", params: { ...doMes, visao: "sem_centros", grupo: centroAtual.semCentro } }
        : centroAtual?.grupo
          ? { chave: "atual", excel: "Centro de Custo Atual", pdf: "Centro de Custo Atual", params: { ...doMes, visao: "centros", grupo: centroAtual.grupo } }
          : null
      : visao === "linhas"
        ? linhaEscolhida
          ? { chave: "atual", excel: "Linha Atual", pdf: "Linha Atual", params: { ...doMes, visao: "linhas", linha: linhaEscolhida } }
          : null
        : { chave: "atual", excel: "Visão Atual", pdf: "Visão Atual", params: { ...doMes, visao } };
  const opcoesExportar: OpcaoExportar[] = [
    ...(atual ? [atual] : []),
    { chave: "unidades", excel: "Todas as Unidades (uma por aba)", pdf: "Todas as Unidades (uma por página)", params: { ...doMes, escopo: "unidades" } },
    ...(c?.abas.centros ? [{ chave: "centros", excel: "Todos os Centros de Custo (um por aba)", pdf: "Todos os Centros de Custo (um por página)", params: { ...doMes, escopo: "centros" } }] : []),
    ...(c?.abas.linhas ? [{ chave: "linhas", excel: "Todas as Linhas (uma por aba)", pdf: "Todas as Linhas (uma por página)", params: { ...doMes, escopo: "linhas" } }] : []),
  ];

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Resultados"
        tour={tourDosResultadosDoComparativo(visao)}
        acoes={
          c && pronto ? (
            <div className="flex flex-wrap items-center justify-end gap-4">
              <Seletor rotulo="Até o Mês" valor={String(ate)} onMudar={(v) => setAte(Number(v))} largura="w-36" opcoes={meses.map((m) => ({ valor: String(m), rotulo: MESES[m - 1] }))} />
              <ConfigurarComparativo c={c} meses={meses} ate={ate} onAte={setAte} />
              <ExportarRelatorio
                endereco={`/proxy/comparativos-resultados/${id}/exportar`}
                opcoes={opcoesExportar}
                padrao={`${c.nome} - ${nomeDaAba}`}
                imagem={{ nome: `${c.nome} - ${nomeDaAba}` }}
              />
            </div>
          ) : c ? (
            <ConfigurarComparativo c={c} meses={meses} ate={ate} onAte={setAte} />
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
          <AvisoDasComparacoesFora c={c} soReferencia="a tabela mostra só a referência" />
          <Abas rotulo="Visão do comparativo" ativa={visao} onMudar={setVisao} abas={visoes.map((v) => ({ chave: v.chave, rotulo: v.nome }))} />
          {/* A legenda das cores das colunas, à direita, logo acima da tabela (18/12/2026, pedido do Adão; antes, na linha do título). */}
          <div data-tour="legenda-do-comparativo" className="flex justify-end">
            <LegendaDasCores c={c} semSinais />
          </div>
          {/* Uma comparação disponível no comparativo: a Comparação Padrão em todas as abas; duas a quatro: a PROVA (08/12/2026). */}
          {visao === "departamentos" ? (
            <VisaoDepartamentos id={id} ate={ate} umaSo={umaSo} />
          ) : visao === "centros" ? (
            <VisaoCentros id={id} ate={ate} escolhido={escolhido} onEscolher={setEscolhido} umaSo={umaSo} />
          ) : visao === "linhas" ? (
            <VisaoLinhas id={id} ate={ate} escolhida={linha} onEscolher={setLinha} umaSo={umaSo} />
          ) : (
            <VisaoUnidade id={id} ate={ate} visao={Number(visao)} nome={nomeDaAba} umaSo={umaSo} />
          )}
        </>
      )}
    </div>
  );
}
