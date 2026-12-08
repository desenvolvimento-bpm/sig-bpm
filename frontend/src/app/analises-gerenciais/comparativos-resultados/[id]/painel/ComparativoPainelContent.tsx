"use client";

import { useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { MESES } from "@/app/competencias/[anoMes]/utils/formatacao";
import { corDaMarcacao, type CenarioDoProva } from "@/app/relatorios/components/cenariosDoProva";
import { ConfigurarGraficos } from "@/app/relatorios/components/ConfigurarGraficos";
import { ExportarRelatorio } from "@/app/relatorios/components/ExportarRelatorio";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";
import { Seletor } from "@/app/relatorios/components/SeletorPeriodo";
import { ComoUsarDosCards, LegendaDoPainel, rotuloDoMesDosCards, SecoesDosIndicadores, useCoresDoPainel } from "@/app/relatorios/painel/PainelContent";
import { ExportarVariacoes, VisaoVariacoes, type FonteDasVariacoes } from "@/app/relatorios/painel/VisaoVariacoes";
import { mensagemDeErro, TIPOS_DE_INDICADOR } from "@/app/relatorios/services/relatoriosService";

import { ComparativoDialog } from "../../components/ComparativoDialog";
import { LegendaDoComparativo } from "../../components/LegendaDoComparativo";
import { comparativosService } from "../../services/comparativosService";

/** As abas, como as do Painel de Bordo de Resultados Empresariais: Variações e uma por tipo de indicador. */
const ABAS = [{ chave: "variacoes", rotulo: "Variações" }, ...TIPOS_DE_INDICADOR.map((t) => ({ chave: t.aba, rotulo: t.nome }))];

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const Erro = ({ erro, padrao }: { erro: unknown; padrao: string }) => (
  <div className="rounded-sm border border-red-200 bg-red-50 p-4">
    <p className="text-sm text-red-700">{mensagemDeErro(erro, padrao)}</p>
  </div>
);
/** O destaque padrão (a borda esquerda amarelo-ouro), para os avisos dos dados, como na tela Resultados do comparativo. */
const Aviso = ({ children }: { children: ReactNode }) => <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">{children}</p>;

/**
 * O Painel de Bordo de um comparativo (08/12/2026, pedido do Adão: “Crie as telas Resultados e Painel de Bordo”), como o de Resultados
 * Empresariais, já com a Reformulação dos Indicadores: a aba Variações e uma aba por tipo de indicador (Resultados, Performance,
 * Eficiência, Operação e Precificação), em cards — os Valores de Referência no lugar do realizado e os Valores para Comparação no lugar
 * do orçado (com uma comparação, os cards da Comparação Padrão; com duas a quatro, os cards PROVA, cada comparação na cor da posição
 * dela, como nas colunas da tela Resultados). Sem a Comparação dos Resultados Empresariais e sem os extratos.
 */
export function ComparativoPainelContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela(`/analises-gerenciais/comparativos-resultados/${id}/painel`);
  const consulta = useQuery({ queryKey: ["comparativos-resultados", "comparativo", id], queryFn: () => comparativosService.obter(id) });
  const c = consulta.data;
  const pedida = useSearchParams().get("aba");
  const [abaGuardada, setAba] = useAbaLembrada("aba", pedida ?? "resultados");
  const aba = ABAS.some((a) => a.chave === abaGuardada) ? abaGuardada : "resultados";
  const doTipo = TIPOS_DE_INDICADOR.find((t) => t.aba === aba);
  const naAbaVariacoes = aba === "variacoes";
  const [ateEscolhido, setAte] = useState<number | null>(null);
  const [editando, setEditando] = useState(false);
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
  const comparados = prova?.map((x) => ({ rotulo: x.rotulo, cor: x.cor, dica: `${x.rotulo}: ${x.cenario}` }));
  const comparacaoDasVariacoes = { comparaCom: disponiveis[0]?.posicao ?? ("ORCAMENTO_EMPRESARIAL" as const), prova };
  const rotuloDaReferencia = c?.referencia?.rotulo ?? "Referência";
  const fonte: FonteDasVariacoes = { tipo: "comparativo", id, referencia: rotuloDaReferencia };

  return (
    <RotulosDoGrafico.Provider value={{ realizado: rotuloDaReferencia, orcado: dados?.rotuloComparado ?? disponiveis[0]?.rotulo ?? "Comparado" }}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          comoUsar={
            <ul>
              <li>
                A barra do topo traz o comparativo, em amarelo-ouro (a lista troca de comparativo e fica na mesma tela), e as telas Resultados e
                Painel de Bordo; à direita, a visualização (Particular ou Pública).
              </li>
              <li>
                A tela é o Painel de Bordo de Resultados Empresariais com os valores do comparativo: os Valores de Referência no lugar do
                realizado e os Valores para Comparação no lugar do orçado. A legenda, logo antes das abas, mostra a referência (com o quadrado
                amarelo-ouro) e cada comparação (com o quadrado da cor dela nos cards e nos gráficos), só pelo nome e pela etiqueta da marcação;
                passe o mouse num nome para ver se ele é a referência ou qual comparação.
              </li>
              <li>
                Em “Configurar Gráficos”, à direita do título, escolha o Período (o mês de referência, também o da aba Variações: no realizado,
                entre as competências fechadas; num cenário, os doze meses; o acumulado vai de janeiro até ele), os Rótulos e o Tipo dos gráficos
                (os dois guardados neste navegador). As legendas (as cores das séries e os sinais) ficam antes do botão.
              </li>
              <li>As abas: Variações e uma por tipo de indicador — Resultados, Performance, Eficiência, Operação e Precificação.</li>
              <ComoUsarDosCards comparado="a comparação" />
              <li>
                Com uma comparação, cada card traz o destaque do desvio contra ela, com o nome dela no fim da legenda, “(vs. …)”. Com duas a
                quatro, os cards PROVA: uma linha e uma série do gráfico por comparação, cada uma na cor da posição dela (a primeira no preto e
                cinza, a segunda no cinza, a terceira no ouro forte e a quarta no ouro fraco), como nas colunas da tela Resultados.
              </li>
              <li>
                Cada comparação traz o mesmo mês no exercício dela e o acumulado de janeiro até ele; no realizado como comparação, o mês ainda não
                fechado fica sem valor, e o acumulado vai só pelos meses fechados (um destaque avisa).
              </li>
              <li>
                Na aba Variações, o “Ordenar Por” (em destaque, flutuante ao rolar a tela) escolhe a medida das três maiores variações:
                Diferença, Atingimento ou Eficiência. Embaixo, cada unidade da tela Resultados, com os departamentos de custos e despesas e três
                cards cada: o Atual contra a média dos meses anteriores da referência, o Atual contra as comparações e o Acumulado contra elas.
                Uma comparação sem nenhum valor no período (o realizado no mês ainda não fechado) fica fora do card. Os valores não abrem os
                extratos.
              </li>
              {c?.podeAlterar ? <li>“Editar” abre o modal Editar Comparativo: o nome, os valores e a visualização.</li> : null}
              <li>
                “Exportar”, o último botão, baixa os indicadores da aba em Excel ou PDF: os meses e o acumulado da referência e, depois, o mês e
                o acumulado de cada comparação (no PDF, em páginas próprias, depois das dos meses). Na aba Variações, as variações de todas as
                unidades.
              </li>
            </ul>
          }
          sobre={
            <>
              <p>
                Os indicadores do cadastro de Cadastros Gerais / Analítico, uma aba por tipo, com os Valores de Referência contra cada um dos
                Valores para Comparação, no mês e no acumulado. O realizado sai da Metodologia de cada indicador sobre as competências fechadas,
                como no Painel de Bordo de Resultados Empresariais; um cenário, do cálculo dele (a DRE do cenário, os Indicadores Manuais e os
                importados), como no Painel de Bordo do cenário. O acumulado segue o Acumulado do indicador (a soma dos meses, a média ponderada, o
                último mês ou a fórmula do acumulado). Sem o valor num cenário, o card fica sem esse comparado.
              </p>
              <p>
                Os indicadores do realizado que usam a meta de um cenário (das Metas Estratégicas: as Médias Móveis da Demanda Gerada e Expedida,
                sobre a capacidade, e os Atingimentos do FCOL e da MC Acumulados; e o item [META] das fórmulas) usam a referência, quando ela é um
                cenário, ou o primeiro cenário das comparações, como a Comparação dos Resultados Empresariais; sem cenário no comparativo, o
                cenário marcado como Orçamento.
              </p>
              <p>
                O desvio é a referência sobre a comparação, menos 1 (com a comparação negativa, o sinal se inverte). A faixa e o ícone ficam verdes
                (azuis, com a Acessibilidade Daltonismo) quando a referência está do lado bom da comparação, vermelhos do lado ruim e amarelos com
                até 5% de desvio; o lado bom segue o comportamento do indicador (↑ quanto maior, melhor; ↓ quanto menor, melhor).
              </p>
              <p>Na aba Variações, os valores são os das abas das unidades da tela Resultados do comparativo.</p>
            </>
          }
          acoes={
            c && pronto ? (
              <div className="flex flex-wrap items-center justify-end gap-4">
                {/* Na aba Variações, nenhuma legenda: a dos sinais fica no destaque do Ordenar Por. */}
                {naAbaVariacoes ? null : <LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={prova ? null : (dados?.cenarioOrcado ?? null)} comparados={comparados} />}
                <ConfigurarGraficos>
                  <Seletor rotulo="Período" valor={String(ate)} onMudar={(v) => setAte(Number(v))} largura="w-36" opcoes={meses.map((m) => ({ valor: String(m), rotulo: MESES[m - 1] }))} />
                  <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                  <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
                </ConfigurarGraficos>
                {c.podeAlterar ? (
                  <Button type="button" variant="outline" className="rounded-sm" onClick={() => setEditando(true)}>
                    <Pencil className="size-4" />
                    Editar
                  </Button>
                ) : null}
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
            {disponiveis.length === 0 ? <Aviso>Nenhum dos Valores para Comparação está disponível: os cards mostram só a referência.</Aviso> : null}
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
                <SecoesDosIndicadores dados={dados} rotuloMes={rotuloDoMesDosCards(dados.ano, dados.ate)} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} prova={prova} />
              </div>
            )}
          </>
        )}
        {editando && c ? <ComparativoDialog key={c.atualizadoEm} comparativo={c} onFechar={() => setEditando(false)} /> : null}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
