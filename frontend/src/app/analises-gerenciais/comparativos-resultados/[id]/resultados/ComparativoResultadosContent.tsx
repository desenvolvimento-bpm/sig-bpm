"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { CampoBusca } from "@/components/shared/Filtros";
import { NotaCustosDeServicosAgrupados } from "@/components/shared/NotaCustosDeServicosAgrupados";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useNomesDasUnidades } from "@/hooks/useNomesDasUnidades";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { InfoAgrupamento } from "@/app/competencias/[anoMes]/dre/components/InfoAgrupamento";
import { ESTILOS_NA_TABELA } from "@/app/relatorios/components/cenariosDoProva";
import { ExportarRelatorio, type OpcaoExportar } from "@/app/relatorios/components/ExportarRelatorio";
import { MESES } from "@/app/competencias/[anoMes]/utils/formatacao";
import { Seletor } from "@/app/relatorios/components/SeletorPeriodo";
import { AvisoSemLinhas, PainelDeLinhas, TabelaResultados } from "@/app/relatorios/resultados/ResultadosContent";
import { mensagemDeErro, type LinhaResultado, type Resultados } from "@/app/relatorios/services/relatoriosService";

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
 * A aba Centros de Custo, como nos Resultados Empresariais: a lista à esquerda e a DRE do escolhido, sem os extratos, com as comparações
 * no mesmo grupo (08/12/2026, pedido do Adão: as regras das outras abas). Os agrupadores S/ Centro de Custo, só do realizado, ficam sem elas.
 */
function VisaoCentros({ id, ate, escolhido, onEscolher, umaSo }: { id: string; ate: number; escolhido: string | null; onEscolher: (g: string) => void; umaSo: boolean }) {
  const [busca, setBusca] = useState("");
  const { lista, itens, atual } = useCentroEscolhido(id, ate, true, escolhido);
  const grupo = atual?.grupo ?? null;
  const semCentro = atual?.semCentro ?? null;
  const centro = useQuery({ queryKey: ["comparativos-resultados", id, ate, "centros", grupo], queryFn: () => comparativosService.centro(id, grupo!, ate), enabled: grupo !== null });
  const doSemCentro = useQuery({ queryKey: ["comparativos-resultados", id, ate, "sem_centros", semCentro], queryFn: () => comparativosService.semCentro(id, semCentro!, ate), enabled: semCentro !== null });
  if (lista.isError) return <Erro erro={lista.error} padrao="Erro ao carregar os centros de custo." />;
  if (lista.isPending) return <Carregando />;
  if (itens.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhum centro de custo com valor no período.</p>;
  const t = busca.trim().toLowerCase();
  const filtrados = itens.filter((i) => !t || i.nome.toLowerCase().includes(t));
  const consulta = semCentro !== null ? doSemCentro : centro;
  const reajustado = semCentro === null && !!(centro.data as (Resultados & { reajustado?: boolean }) | undefined)?.reajustado;
  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
      <div className="rounded-sm border border-gray-200 bg-white">
        <div className="border-b border-gray-200 p-2">
          <CampoBusca rotulo="Buscar centro de custo" valor={busca} onMudar={setBusca} placeholder="Centro de Custo…" largura="w-full" />
        </div>
        <ul className="max-h-[60vh] overflow-y-auto py-1" aria-label="Centros de custo">
          {filtrados.map((i) => (
            <li key={i.chave}>
              <button
                type="button"
                onClick={() => onEscolher(i.chave)}
                aria-current={i.chave === atual?.chave ? "true" : undefined}
                className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left text-sm ${i.semCentro ? "font-bold" : ""} ${i.chave === atual?.chave ? "bg-black text-white" : "text-gray-800 hover:bg-gray-100"}`}
              >
                <span className="min-w-0 truncate" title={i.nome}>
                  {i.nome}
                </span>
              </button>
            </li>
          ))}
          {filtrados.length === 0 ? <li className="px-3 py-2 text-sm text-gray-500">Nenhum centro com esse nome.</li> : null}
        </ul>
      </div>
      <div className="min-w-0 space-y-3">
        {reajustado ? <Aviso>Os valores do grupo estão com os reajustes aplicados na DRE do cenário, como os totais do Consolidado dele.</Aviso> : null}
        {consulta.isError ? (
          <Erro erro={consulta.error} padrao="Erro ao carregar o centro de custo." />
        ) : consulta.isPending || !consulta.data || !atual ? (
          <Carregando />
        ) : semCentro !== null ? (
          <>
            <Aviso>Os agrupadores S/ Centro de Custo são só do realizado: as comparações não têm lançamentos sem centro de custo, e a tabela fica sem elas.</Aviso>
            <TabelaResultados key={atual.chave} dados={doSemCentro.data!} titulo={atual.nome} visao={{ semCentro }} nomeVisao={atual.nome} consultas={false} recolheTodosOsMeses />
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
export function ComparativoResultadosContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela(`/analises-gerenciais/comparativos-resultados/${id}/resultados`);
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
        comoUsar={
          <ul>
            <li>
              A barra do topo traz o comparativo, em amarelo-ouro (a lista troca de comparativo e fica na mesma tela), e as telas Resultados e
              Painel de Bordo; à direita, a visualização (Particular ou Pública).
            </li>
            <li>
              A tela é a de Resultados Empresariais › Resultados com os valores do comparativo: os Valores de Referência no lugar do realizado
              (os meses e o total) e os Valores para Comparação no lugar do orçado. A legenda, antes de Até o Mês, traz as cores das colunas: a
              referência no quadrado amarelo-ouro e cada comparação no quadrado da cor das colunas dela, com o rótulo das colunas (a marcação do
              cenário, Realizado ou o nome e a versão do cenário); com uma comparação, o nome dela no fim, “(vs. …)”; com duas a quatro, passe o
              mouse num rótulo para ver o nome do cenário. Uma comparação indisponível (o cenário foi excluído ou ficou particular de outro usuário) fica fora da tela, com um
              destaque que diz qual e por quê.
            </li>
            <li>
              Escolha o mês em Até o Mês (o exercício é o da referência; o Período do Configurar é o mesmo mês, e ele vale também no Painel de
              Bordo do comparativo, como os Rótulos e o Tipo dos gráficos). No realizado, só as competências fechadas aparecem; num cenário, os doze
              meses. Cada comparação traz o mesmo mês no exercício dela (num cenário de outro exercício, valem os mesmos meses dele) e o
              acumulado de janeiro até ele; no realizado como comparação, o mês ainda não fechado fica em branco, e o acumulado soma só os
              fechados (um destaque avisa).
            </li>
            <li>
              Com uma comparação, as colunas dela (rótulo preto) vêm depois do mês de referência e depois do total, com a Diferença (referência −
              comparação), o Atingimento (referência ÷ comparação − 100%, com o sinal: 106,5% aparece como +6,5%, e 92,5%, como -7,5%) e a
              Eficiência (% da referência − % da comparação, em pontos percentuais), no mesmo preto e cinza. Com duas a quatro, elas ficam lado a
              lado, cada uma na cor da posição dela (a primeira no preto e cinza, a segunda no cinza, a terceira no ouro forte e a quarta no ouro
              fraco), e o acumulado de cada uma vem seguido da Diferença e do Atingimento dela, na mesma cor, sem a Eficiência. Passe o mouse no
              rótulo para ver o nome inteiro. Aparecem as linhas com valor na referência e as que têm valor diferente de zero numa das
              comparações. Essas regras valem em todas as abas.
            </li>
            <li>
              Escolha a visão nas abas: Consolidado e cada unidade e, com a referência no realizado ou num cenário analítico, Departamentos,
              Centros de Custo (com a lista dos centros à esquerda; no realizado, começando pelos agrupadores S/ CENTRO DE CUSTO) e Linhas (com
              a lista das linhas à esquerda, por unidade). Um cenário sintético não tem centros de custo nem linhas. Em Departamentos e em
              Centros de Custo, os grupos de centros são os da referência, e os de cada comparação entram no grupo com os mesmos centros de custo,
              pelo Código RM (num cenário analítico, a DRE do grupo nele; no realizado, a do grupo nas competências fechadas); em Linhas, cada
              comparação traz a mesma linha (no cenário analítico, a DRE da linha nele; no realizado, a gravada na etapa Linhas), com o % sobre a
              receita da linha nela. Uma comparação num cenário sintético fica sem as linhas dos centros em Departamentos e fora da tabela em
              Centros de Custo e em Linhas, com um destaque que avisa; numa aba em que só uma das comparações tem centros ou linhas, as colunas
              continuam como nas outras abas (com duas a quatro comparações no comparativo, sem a Eficiência). Os agrupadores S/ CENTRO DE CUSTO
              são só do realizado e ficam sem as comparações (um destaque avisa).
            </li>
            <li>
              Os valores não abrem os lançamentos nem os extratos. O menu de níveis, as setas dos grupos, a rolagem lateral e as cores das linhas
              funcionam como em Resultados Empresariais. O botão de seta ao lado do menu de níveis recolhe (seta para a esquerda) todos os meses,
              também o escolhido: a tabela mostra só a descrição e, do total em diante, o acumulado da referência, o de cada comparação e as
              variações; a seta para a direita expande os meses de novo. A escolha fica guardada neste navegador.
            </li>
            <li>
              “Configurar”, em amarelo-ouro, antes do Exportar, abre o modal Configurar Comparativo: o Nome, os Valores de Referência, os Valores
              para Comparação e a Visualização (só quem criou o comparativo e os Administradores os alteram; para os outros, ficam só para
              leitura) e, no fim, os Gráficos — o Período (o mesmo mês do Até o Mês), os Rótulos e o Tipo dos gráficos do Painel de Bordo (os
              dois guardados neste navegador). “Gravar” grava o comparativo, quando algo dele mudou, e aplica os Gráficos; para quem só lê, o
              botão é “Aplicar”. Com os Valores de Referência indisponíveis, o Configurar aparece só para quem altera o comparativo, sem os
              Gráficos.
            </li>
            <li>
              “Exportar” baixa em Excel ou PDF o que está na tela (a Visão — também Departamentos —, o Centro de Custo ou a Linha Atual) e, de
              qualquer aba, todas as unidades e, com centros na referência, todos os centros de custo e todas as linhas (uma por aba ou por
              página). Em todas as abas (menos os agrupadores S/ CENTRO DE CUSTO), o arquivo traz depois do total o acumulado de cada comparação
              e, com uma só, a Diferença, o Atingimento e a Eficiência; com duas a quatro, a Diferença e o Atingimento depois de cada uma; no PDF,
              essas colunas vêm em páginas próprias, depois das da DRE. Em Imagem, a Tabela Atual baixa
              a tabela da tela num PNG, do jeito que está.
            </li>
          </ul>
        }
        sobre={
          <>
            <NotaCustosDeServicosAgrupados />
            <p>
              Um comparativo põe os Valores de Referência (o realizado de um exercício ou um cenário) diante de até quatro Valores para Comparação,
              na DRE de Resultados Empresariais: o valor e a participação (%) de cada mês, o total, e o valor unitário (R$/m³) no mês de
              referência e no total, com as mesmas bases e as mesmas regras. O realizado traz os valores apurados (congelados) das competências
              fechadas; os cenários, os valores gravados na DRE deles.
            </p>
            <p>
              Particular, o comparativo só aparece para quem o criou e para os Administradores; Público, para todos os que leem Comparativos de
              Resultados. Um comparativo Público usa só cenários públicos.
            </p>
          </>
        }
        acoes={
          c && pronto ? (
            <div className="flex flex-wrap items-center justify-end gap-4">
              <LegendaDasCores c={c} semSinais />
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
