"use client";

import { useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { MESES } from "@/app/competencias/[anoMes]/utils/formatacao";
import { LegendaRealizadoOrcado, RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";
import { Seletor } from "@/app/relatorios/components/SeletorPeriodo";
import { AVISO_DO_PAINEL, CorpoDoPainel, EtiquetaDoComparado, LegendaDoPainel, useCoresDoPainel } from "@/app/relatorios/painel/PainelContent";
import { ConfigurarGraficos } from "@/app/relatorios/components/ConfigurarGraficos";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { ExportarCustosOperacionais, TabelaCustosOperacionais } from "@/app/relatorios/resultados/CustosOperacionais";

import { cenariosService } from "../../../services/cenariosService";
import { IndicadoresDoCenario, useAbasDosIndicadoresDoCenario } from "../indicadores/CenarioIndicadoresContent";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";

const ROTULOS = { realizado: "Cenário", orcado: "Comparado" };

/** Os Custos Operacionais do cenário de janeiro até o Período do painel (26/11/2026; no Painel de Bordo desde 02/12/2026). */
const useCustosOperacionais = (id: string, ate: number) =>
  useQuery({ queryKey: ["cenarios", id, "painel", "custos_operacionais", ate], queryFn: () => cenariosService.custosOperacionais(id, ate) });

/**
 * A aba Custos Operacionais do Painel de Bordo de um cenário (26/11/2026, pedido do Adão; sintéticos e analíticos; 02/12/2026: saiu
 * dos Resultados, depois de Indicadores), como a de Resultados Empresariais: os custos de produção (Matriz e Filial) e de serviços em
 * R$/dia (÷ 20 dias por mês) e em R$/m³ (÷ a Demanda do cenário), com a unidade numa coluna, a média de cada trimestre e a Média
 * Mensal de janeiro até o Período e, com um cenário comparado, a Média Mensal dele (a Média Orçada, Prevista… pela marcação dele), a
 * Diferença e o Atingimento. O cenário não tem a Comparação PROVA: vale só o comparado dele.
 */
function VisaoCustosOperacionais({ id, ate, analitico }: { id: string; ate: number; analitico: boolean }) {
  const consulta = useCustosOperacionais(id, ate);
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os custos operacionais do cenário.")}</p>
      </div>
    );
  }
  if (consulta.isPending) return <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
  if (!consulta.data.mesesDaMedia.length) {
    return (
      <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
        {analitico
          ? "O cenário ainda não tem a DRE de Matriz, Filial e Serviços de janeiro até o Período: ela é calculada a partir das premissas do cenário."
          : "O cenário não tem a DRE de Matriz, Filial e Serviços de janeiro até o Período. Importe um arquivo com as abas delas em Configurações / Referência."}
      </p>
    );
  }
  return <TabelaCustosOperacionais dados={consulta.data} titulo="Painel de Bordo · Custos Operacionais" />;
}

/** O Exportar da aba Custos Operacionais, com os dados da tela. */
function ExportarCustosDoCenario({ id, ate, nome }: { id: string; ate: number; nome: string }) {
  const { data } = useCustosOperacionais(id, ate);
  return <ExportarCustosOperacionais dados={data} titulo={`${nome} · Custos Operacionais`} />;
}

/**
 * O Painel de Bordo de um cenário sintético (13/10/2026), como o de Resultados Empresariais: as abas Resultados e
 * Performance, com o cenário no lugar do realizado e o cenário comparado (Configurações / Comparativo) no lugar do
 * orçado. O mês de referência começa em dezembro (o cenário se olha nos 12 meses).
 */
export function CenarioPainelContent() {
  const { id } = useParams<{ id: string }>();
  const t = useTipoDoCenario();
  useRegistrarAcessoTela(`${t.base}/${id}/painel`);
  const { hasPermission } = usePermissions();
  const [ate, setAte] = useState(12);
  // A aba Indicadores, depois de Performance (19/10/2026; antes, a tela Indicadores), se o perfil a lê.
  const abasDosIndicadores = useAbasDosIndicadoresDoCenario();
  // A aba pedida no endereço (?aba=indicadores, o endereço antigo da tela Indicadores: a primeira delas).
  const pedida = useSearchParams().get("aba");
  const [aba, setAba] = useAbaLembrada("aba", pedida === "indicadores" ? (abasDosIndicadores[0]?.chave ?? "resultados") : (pedida ?? "resultados"));
  const analitico = t.tipo === "ANALITICO";
  const router = useRouter();
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const consulta = useQuery({ queryKey: ["cenarios", id, "painel", ate], queryFn: () => cenariosService.painel(id, ate) });
  const dados = consulta.data;
  // A aba Custos Operacionais (02/12/2026, pedido do Adão; antes, nos Resultados), depois de Indicadores, com o Período do painel.
  const leCustos = hasPermission(t.perm("painel", "ler", "custos_operacionais"));
  // O nome do cenário no arquivo do Exportar da aba Custos Operacionais (a mesma consulta da barra do cenário).
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id), enabled: leCustos });
  const extras = [
    ...abasDosIndicadores.map((a) => ({
      chave: a.chave,
      rotulo: a.rotulo,
      conteudo: <IndicadoresDoCenario key={a.chave} id={id} aba={a.chave} tipo={tipoGrafico} comRotulos={comRotulos} />,
    })),
    ...(leCustos ? [{ chave: "custos_operacionais", rotulo: "Custos Operacionais", conteudo: <VisaoCustosOperacionais id={id} ate={ate} analitico={analitico} /> }] : []),
  ];
  // A aba de fora dos cards na tela (como no CorpoDoPainel): a escolhida ou, sem as abas dos cards, a primeira delas.
  const extraNaTela = extras.find((e) => e.chave === aba) ?? (dados && dados.abas.length === 0 ? extras[0] : undefined);
  const nosCustos = extraNaTela?.chave === "custos_operacionais";
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Painel de Bordo"
        comoUsar={
          <ul>
            <li>
              Em “Configurar Gráficos”, à direita do título, escolha o Período (o mês de referência; o acumulado vai de janeiro até ele), os Rótulos
              (Com: os valores de cada mês escritos nos gráficos, o cenário por cima do comparado) e o Tipo dos gráficos (guardados neste navegador,
              os mesmos do Painel de Bordo de Resultados Empresariais); o Período vale também na aba Custos Operacionais. As legendas (as cores das
              séries e os sinais) ficam antes do botão.
            </li>
            <li>
              Troque entre as abas Resultados e Performance (os unitários), Indicadores e Custos Operacionais. Aparecem só as abas que o seu
              perfil lê (Controle de Usuários / Perfis).
            </li>
            <li>
              Na aba Indicadores, todos os indicadores do cenário mês a mês e acumulados, com a coluna Comparado Acum. (o acumulado do cenário
              comparado): os que saem da DRE do cenário e os Indicadores Manuais (os quadros de lotação e os do Comercial e do Administrativo, que
              se digitam {analitico ? "na tela Premissas, aba Indicadores Manuais" : "na tela Resultados, aba Indicadores Manuais"}), com as
              eficiências calculadas e os importados. É o orçado de Resultados Empresariais quando o cenário é o marcado como Orçamento. As faixas
              com os nomes dos grupos (Produção, Serviços, Logística, Técnico, Comercial, Administrativo, Geral e Metas Estratégicas (GME)) ficam no
              amarelo das linhas de resultado das DREs (ROL, CPV, MB…) e, na coluna do comparado, no cinza delas. Clique num
              indicador para ver o gráfico dele (o cenário e o comparado), no Tipo e com os Rótulos do Configurar Gráficos daqui.
            </li>
            <li>
              Na aba Custos Operacionais, como no Painel de Bordo de Resultados Empresariais: os custos de produção (Matriz e Filial) e de serviços
              do cenário, um por linha, com a unidade na coluna Unidade (R$/dia ou R$/m³) — em R$/dia, a soma do custo nos meses ÷ 20 dias por mês
              (o trimestre, ÷ 60); em R$/m³, a soma do custo ÷ a soma da Produção do Pré-Fabricado (nos de produção) ou da Montagem do
              Pré-Fabricado (nos de montagem) dos mesmos meses, a Demanda do cenário. Depois da Unidade, a média de cada trimestre e a Média
              Mensal, de janeiro até o Período (passe o mouse no rótulo para ver os meses). Com um cenário comparado, depois da Média Mensal, a
              Média Mensal dele nos mesmos meses, no rótulo preto, com o nome pela marcação dele — Média Orçada (Orçamento), Média Prevista
              (Forecast), Média Anterior, Média Vendida ou, sem marcação, Média Comparada; passe o mouse no rótulo para ver o cenário —, e, contra
              ela, a Diferença (a Média Mensal menos a do comparado) e o Atingimento (a Média Mensal ÷ a do comparado − 100%, com o sinal). Os
              Outros Gastos Gerais Variáveis são os Gastos Gerais Variáveis sem as Madeiras e Madeirites, que têm linha própria na Matriz e na
              Montagem. Em Serviços, a mão de obra e os gastos gerais diretos e indiretos somam a Montagem e a Complementar; os materiais
              aplicados, as madeiras, os outros gastos gerais variáveis e a depreciação são só os da Montagem. Nesta aba, o “Exportar” baixa a
              tabela em Excel ou PDF, com as mesmas colunas.
            </li>
            <li>Os itens (os cards), os quadros e a ordem deles vêm do cadastro Cadastros Gerais / Analítico / Painel de Bordo: nome, comportamento, grupo, quadro, Metodologia e formato.</li>
            <li>
              Cada card traz o nome e, à direita dele, o botão Metodologia (o ícone “i”; o mês de referência fica ao lado do nome do grupo); embaixo, o Atual, do mês de referência, e o Acumulado, com a unidade no rótulo (Atual (R$ M)…),
              cada um com o valor em destaque e, à direita, o destaque do desvio — a
              variação, “vs. Comparado” e o valor do cenário comparado, num quadro cinza com uma faixa na cor do sinal à direita; e os gráficos dos meses e do acumulado (o cenário em amarelo-ouro, o comparado em preto).
            </li>
            <li>
              O botão Metodologia de cada card abre o modal Metodologia do card: a Metodologia (a fórmula do item, com os indicadores pelo nome), o
              percentual sob o valor (quando há, como o /RL) e o comportamento (↑ quanto maior, melhor; ↓ quanto menor, melhor); embaixo, os valores
              usados no Atual (o mês de referência) e no Acumulado — os do card (o cenário, o comparado, a variação e o percentual), com os números do
              card, e os de cada termo da Metodologia (cada indicador da fórmula, na unidade dele: o do cenário e o do comparado). O botão não sai no
              Copiar como Imagem.
            </li>
            <li>
              Com os Rótulos, o valor do cenário fica à esquerda do centro de cada mês (e do acumulado) e o do comparado à direita, e os gráficos
              ficam sem as linhas da escala (só a do zero). As cores dos sinais seguem a Acessibilidade, no menu do usuário: Padrão (verde,
              amarelo e vermelho) ou Daltonismo (azul no lugar do verde, para quem não distingue o verde do vermelho).
            </li>
            <li>
              O botão ao lado do nome de cada grupo copia o grupo inteiro (o nome e os cards) como imagem, para colar num e-mail ou numa
              apresentação; o botão seguinte (o mesmo ícone, com um asterisco: “Copiar o grupo como imagem (sem gráficos)”) copia
              só os valores dos cards, com a borda
              de cada um. Se o navegador não deixar copiar, a imagem é baixada.
            </li>
            <li>
              O comparado é o cenário escolhido em Configurações / {analitico ? "Comparativo e Reajustes" : "Comparativo"}; sem ele, essa parte fica
              vazia (—), e o aviso traz o botão “Adicionar Comparativo” (para quem edita o cenário comparado nas Configurações).
            </li>
            <li>Sem os Rótulos, a escala à esquerda de cada gráfico usa marcas práticas, sem casas decimais: múltiplos de 1, 2, 5, 10, 25, 50, 100, 250, 500, 1.000… (ou 0,1, 0,2, 0,5 quando os valores são pequenos), na unidade do card (milhões, milhares, %, m³…).</li>
          </ul>
        }
        sobre={
          <>
            <p>
              O Painel de Bordo do cenário: os mesmos quadros do Painel de Bordo de Resultados Empresariais, com os indicadores do cenário (os da aba
              Indicadores: os que saem da DRE do cenário, os lançamentos manuais e os importados) no lugar do realizado, e os do cenário comparado
              no lugar do orçado.
            </p>
            <p>
              O desvio (vs. Comparado) é o valor do cenário sobre o do comparado, menos 1. A faixa à direita do destaque e o ícone ficam verdes (azuis, com a
              Acessibilidade Daltonismo) quando o cenário está do lado bom do comparado; vermelhos, do lado ruim; e amarelos quando o desvio é de
              até 5% (na legenda, um quadrado de cada cor); o lado bom depende do sentido do indicador (↑ ou ↓). A forma do ícone é a do valor,
              qualquer que seja o comportamento do card: triângulo para cima com o cenário maior que o comparado, para baixo com ele menor e
              quadrado quando são iguais.
            </p>
            <p>
              Na aba Custos Operacionais, os custos de produção e de serviços do cenário por dia de trabalho (20 dias por mês) ou por m³ (a Demanda
              do cenário), com a unidade numa coluna própria, a média de cada trimestre e a Média Mensal até o Período, comparada à Média Mensal
              do cenário comparado nos mesmos meses (a Média Orçada, Prevista, Anterior ou Vendida, pela marcação dele; sem marcação, a Média
              Comparada).
            </p>
          </>
        }
        acoes={
          // As legendas e o botão Configurar Gráficos, com as listas no modal (14/10/2026).
          <div className="flex flex-wrap items-center justify-end gap-4">
            <RotulosDoGrafico.Provider value={ROTULOS}>
              {/* Nas abas dos indicadores, só as cores das séries (os sinais são dos cards); na Custos Operacionais, só a etiqueta do comparado. */}
              {nosCustos ? (
                <EtiquetaDoComparado nome={dados?.comparado?.nome} />
              ) : abasDosIndicadores.some((x) => x.chave === aba) ? (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-gray-600">
                  <LegendaRealizadoOrcado tipo={tipoGrafico} />
                  <EtiquetaDoComparado nome={dados?.comparado?.nome} />
                </div>
              ) : (
                <LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={dados?.comparado?.nome} />
              )}
            </RotulosDoGrafico.Provider>
            <ConfigurarGraficos>
              <Seletor rotulo="Período" valor={String(ate)} onMudar={(v) => setAte(Number(v))} largura="w-36" opcoes={MESES.map((m, k) => ({ valor: String(k + 1), rotulo: m }))} />
              <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
              <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
            </ConfigurarGraficos>
            {/* Na aba Custos Operacionais (02/12/2026), o Exportar da tabela, por último. */}
            {nosCustos ? <ExportarCustosDoCenario id={id} ate={ate} nome={cenario.data?.nome ?? "Cenário"} /> : null}
          </div>
        }
      />
      {consulta.isError ? (
        <div className="rounded-sm border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar o painel do cenário.")}</p>
        </div>
      ) : !dados ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : (
        <RotulosDoGrafico.Provider value={ROTULOS}>
          <CorpoDoPainel
            dados={dados}
            aba={aba}
            onAba={setAba}
            tipo={tipoGrafico}
            cores={cores}
            comRotulos={comRotulos}
            extras={extras}
            aviso={
              // Sem comparativo (13/10/2026): o quadro comum, com o destaque vermelho à esquerda e o botão Adicionar Comparativo.
              dados.comparado ? null : (
                <div className={`${AVISO_DO_PAINEL} flex flex-wrap items-center justify-between gap-3`}>
                  <span>O cenário não tem comparativo: o comparado e o desvio ficam vazios.</span>
                  {hasPermission(t.perm("configuracoes", "editar", "comparativo")) ? (
                    <Button type="button" variant="outline" className="rounded-sm" onClick={() => router.push(`${t.base}/${id}/configuracoes?aba=comparativo`)}>
                      Adicionar Comparativo
                    </Button>
                  ) : (
                    <span className="text-gray-500">
                      Peça a quem edita o cenário comparado para escolher um em Configurações / {t.tipo === "ANALITICO" ? "Comparativo e Reajustes" : "Comparativo"}.
                    </span>
                  )}
                </div>
              )
            }
          />
        </RotulosDoGrafico.Provider>
      )}
    </div>
  );
}
