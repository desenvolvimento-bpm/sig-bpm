"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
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
import { SeletorPeriodo } from "@/app/relatorios/components/SeletorPeriodo";
import { AvisoSemLinhas, PainelDeLinhas, TabelaResultados } from "@/app/relatorios/resultados/ResultadosContent";
import { mensagemDeErro, type LinhaResultado, type Resultados } from "@/app/relatorios/services/relatoriosService";

import { ComparativoDialog } from "../../components/ComparativoDialog";
import { LegendaDoComparativo } from "../../components/LegendaDoComparativo";
import { comparativosService, type ResultadosDoComparativo } from "../../services/comparativosService";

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

/** As comparações de uma aba nas colunas da tabela: o rótulo do mês e do acumulado, a cor da posição e as células de cada linha. */
const comparadosDaAba = (d: ResultadosDoComparativo) =>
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
function VisaoUnidade({ id, ate, visao, nome }: { id: string; ate: number; visao: number; nome: string }) {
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
        variacoesComUmComparado
      />
    </div>
  );
}

/** A aba Departamentos: o Consolidado com cada departamento de CPP a DA aberto pelos grupos de centros de custo da referência. */
function VisaoDepartamentos({ id, ate }: { id: string; ate: number }) {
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
        variacoesComUmComparado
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

/** A aba Centros de Custo (só a referência, como nos Resultados Empresariais): a lista à esquerda e a DRE do escolhido, sem os extratos. */
function VisaoCentros({ id, ate, escolhido, onEscolher }: { id: string; ate: number; escolhido: string | null; onEscolher: (g: string) => void }) {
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
          <TabelaResultados key={atual.chave} dados={doSemCentro.data!} titulo={atual.nome} visao={{ semCentro }} nomeVisao={atual.nome} consultas={false} />
        ) : (
          <TabelaResultados
            key={atual.chave}
            dados={centro.data!}
            titulo={grupo ?? ""}
            visao={{ grupo: grupo! }}
            nomeVisao={grupo ?? ""}
            consultas={false}
            aoLadoDoTitulo={<InfoAgrupamento grupo={grupo ?? ""} centros={centro.data!.centros ?? []} periodo="no período" />}
          />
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

/** A aba Linhas (só a referência, como nos Resultados Empresariais): a lista por unidade e a DRE da escolhida, da receita à Margem de Contribuição. */
function VisaoLinhas({ id, ate, escolhida, onEscolher }: { id: string; ate: number; escolhida: string | null; onEscolher: (l: string) => void }) {
  const { lista, id: linhaId } = useLinhaEscolhida(id, ate, true, escolhida);
  const linhas = lista.data?.linhas ?? [];
  const linha = useQuery({ queryKey: ["comparativos-resultados", id, ate, "linhas", linhaId], queryFn: () => comparativosService.linha(id, linhaId!, ate), enabled: linhaId !== null });
  if (lista.isError) return <Erro erro={lista.error} padrao="Erro ao carregar as linhas." />;
  if (lista.isPending) return <Carregando />;
  if (linhas.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma linha de produto ou de obra.</p>;
  return (
    <div className="space-y-4">
      <AvisoSemLinhas semLinhas={lista.data?.semLinhas ?? []} />
      <PainelDeLinhas linhas={linhas} id={linhaId} onEscolher={onEscolher} linha={linha} comExtrato={false} />
    </div>
  );
}

/**
 * A tela Resultados de um comparativo (08/12/2026, Análises Gerenciais; pedido do Adão): uma cópia da tela Resultados Empresariais ›
 * Resultados com os Valores de Referência no lugar do realizado e os Valores para Comparação no lugar do orçado — as mesmas abas, os
 * níveis, os meses recolhidos, as cores e o Exportar, sem a Comparação, o Pesquisar e os extratos (nada abre os lançamentos). A outra
 * tela do comparativo, na barra do topo, é o Painel de Bordo.
 */
export function ComparativoResultadosContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela(`/analises-gerenciais/comparativos-resultados/${id}/resultados`);
  const { nomeDaVisao } = useNomesDasUnidades();
  const consulta = useQuery({ queryKey: ["comparativos-resultados", "comparativo", id], queryFn: () => comparativosService.obter(id) });
  const c = consulta.data;
  const [ateEscolhido, setAte] = useState<number | null>(null);
  const [editando, setEditando] = useState(false);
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
  const disponiveis = c?.comparacoes.filter((x) => x.disponivel) ?? [];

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
              (os meses e o total) e os Valores para Comparação no lugar do orçado. A legenda, logo antes das abas, mostra a referência (com
              o quadrado amarelo-ouro) e cada comparação (com o quadrado da cor das colunas dela, na ordem das comparações), só pelo nome: o
              cenário com a versão, o exercício e a etiqueta da marcação (Anterior, Vendido, Orçado, Forecast…), quando houver; o realizado
              com o exercício. Passe o mouse num nome para ver se ele é a referência ou qual comparação; numa comparação riscada, por que ela
              ficou fora (o cenário foi excluído ou ficou particular de outro usuário).
            </li>
            <li>
              Escolha o mês em Até o Mês: o exercício é o da referência. No realizado, só as competências fechadas aparecem; num cenário, os doze
              meses. Cada comparação traz o mesmo mês no exercício dela (num cenário de outro exercício, valem os mesmos meses dele) e o
              acumulado de janeiro até ele; no realizado como comparação, o mês ainda não fechado fica em branco, e o acumulado soma só os
              fechados (um destaque avisa).
            </li>
            <li>
              Com uma comparação, as colunas dela (rótulo preto) vêm depois do mês de referência e depois do total, com a Diferença (referência −
              comparação), o Atingimento (referência ÷ comparação − 100%, com o sinal: 106,5% aparece como +6,5%, e 92,5%, como -7,5%) e a
              Eficiência (% da referência − % da comparação, em pontos percentuais). Com duas a quatro, elas ficam lado a lado, cada uma na cor da
              posição dela (a primeira no preto e cinza, a segunda no cinza, a terceira no ouro forte e a quarta no ouro fraco), sem as
              variações. Passe o mouse no rótulo para ver o nome inteiro. Aparecem as linhas com valor na referência e as que têm valor
              diferente de zero numa das comparações.
            </li>
            <li>
              Escolha a visão nas abas: Consolidado e cada unidade e, com a referência no realizado ou num cenário analítico, Departamentos,
              Centros de Custo (com a lista dos centros à esquerda; no realizado, começando pelos agrupadores S/ CENTRO DE CUSTO) e Linhas (com
              a lista das linhas à esquerda, por unidade). Um cenário sintético não tem centros de custo nem linhas. Em Departamentos, os grupos
              de centros são os da referência, e os de cada comparação entram no grupo com os mesmos centros de custo, pelo Código RM; uma
              comparação num cenário sintético fica sem as linhas dos centros. Os Centros de Custo e as Linhas mostram só a referência, como em
              Resultados Empresariais.
            </li>
            <li>
              Os valores não abrem os lançamentos nem os extratos. O menu de níveis, o botão de seta dos meses anteriores, as setas dos grupos,
              a rolagem lateral e as cores das linhas funcionam como em Resultados Empresariais.
            </li>
            {c?.podeAlterar ? <li>“Editar” abre o modal Editar Comparativo: o nome, os valores e a visualização.</li> : null}
            <li>
              “Exportar” baixa em Excel ou PDF o que está na tela (a Visão — também Departamentos —, o Centro de Custo ou a Linha Atual) e, de
              qualquer aba, todas as unidades e, com centros na referência, todos os centros de custo e todas as linhas (uma por aba ou por
              página). Nas visões e em Departamentos, o arquivo traz depois do total o acumulado de cada comparação e, com uma só, a Diferença,
              o Atingimento e a Eficiência; no PDF, essas colunas vêm em páginas próprias, depois das da DRE. Em Imagem, a Tabela Atual baixa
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
            <div className="flex flex-wrap items-center justify-end gap-3">
              <SeletorPeriodo ano={c.ano!} ate={ate!} anos={[c.ano!]} meses={meses} onAno={() => undefined} onAte={setAte} />
              {c.podeAlterar ? (
                <Button type="button" variant="outline" className="rounded-sm" onClick={() => setEditando(true)}>
                  <Pencil className="size-4" />
                  Editar
                </Button>
              ) : null}
              <ExportarRelatorio
                endereco={`/proxy/comparativos-resultados/${id}/exportar`}
                opcoes={opcoesExportar}
                padrao={`${c.nome} - ${nomeDaAba}`}
                imagem={{ nome: `${c.nome} - ${nomeDaAba}` }}
              />
            </div>
          ) : c?.podeAlterar ? (
            <Button type="button" variant="outline" className="rounded-sm" onClick={() => setEditando(true)}>
              <Pencil className="size-4" />
              Editar
            </Button>
          ) : null
        }
      />

      {consulta.isError ? (
        <Erro erro={consulta.error} padrao="Erro ao carregar o comparativo." />
      ) : consulta.isPending || !c ? (
        <Carregando />
      ) : !c.referencia?.disponivel ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
          Os Valores de Referência ({c.referencia?.nome ?? "nenhum"}) não estão disponíveis{c.referencia?.motivo ? `: ${c.referencia.motivo}` : ""}.{" "}
          {c.podeAlterar ? "Use Editar para escolher outros." : "Quem criou o comparativo pode escolher outros."}
        </p>
      ) : !ate ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma competência fechada no exercício da referência.</p>
      ) : (
        <>
          <LegendaDoComparativo c={c} />
          {disponiveis.length === 0 ? <Aviso>Nenhum dos Valores para Comparação está disponível: a tabela mostra só a referência.</Aviso> : null}
          <Abas rotulo="Visão do comparativo" ativa={visao} onMudar={setVisao} abas={visoes.map((v) => ({ chave: v.chave, rotulo: v.nome }))} />
          {visao === "departamentos" ? (
            <VisaoDepartamentos id={id} ate={ate} />
          ) : visao === "centros" ? (
            <VisaoCentros id={id} ate={ate} escolhido={escolhido} onEscolher={setEscolhido} />
          ) : visao === "linhas" ? (
            <VisaoLinhas id={id} ate={ate} escolhida={linha} onEscolher={setLinha} />
          ) : (
            <VisaoUnidade id={id} ate={ate} visao={Number(visao)} nome={nomeDaAba} />
          )}
        </>
      )}
      {editando && c ? <ComparativoDialog key={c.atualizadoEm} comparativo={c} onFechar={() => setEditando(false)} /> : null}
    </div>
  );
}
