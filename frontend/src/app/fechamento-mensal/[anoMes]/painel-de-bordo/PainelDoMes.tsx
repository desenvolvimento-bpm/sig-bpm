"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { usePermissions } from "@/context/PermissionContext";

import { ConfigurarGraficos } from "@/app/resultados-empresariais/components/ConfigurarGraficos";
import { ExportarRelatorio } from "@/app/resultados-empresariais/components/ExportarRelatorio";
import { SeletorComparaCom, useComparaCom } from "@/app/resultados-empresariais/components/ComparaCom";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import {
  AVISO_DO_PAINEL,
  LegendaDoPainel,
  rotuloDoMesDosCards,
  SecoesDosIndicadores,
  useAbasDosTipos,
  useCoresDoPainel,
} from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { ExportarVariacoes, VisaoVariacoes } from "@/app/resultados-empresariais/painel-de-bordo/VisaoVariacoes";
import { mensagemDeErro, relatoriosService } from "@/app/resultados-empresariais/services/relatoriosService";

import { lerAnoMes } from "../utils/formatacao";

/** As Variações do mês: os Resultados das unidades com o mês aberto (a aba da unidade na tela Resultados do mês). */
const DO_MES = { tipo: "mes" } as const;

/** O Sobre Esta Tela em tour, conforme a aba: as Variações ou os cards de um tipo de indicador. */
function tourDoPainel(naAbaVariacoes: boolean): EtapaDoTour[] {
  return [
    {
      titulo: "Painel de Bordo",
      texto:
        "Os indicadores do exercício, de janeiro até esta competência, calculados com a DRE apurada, as Listas Operacionais e os valores registrados e comparados com o cenário da Comparação. Num mês ainda não apurado, os indicadores da DRE ficam sem valor.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Variações e uma aba por tipo de indicador: Resultados, Operação, Performance, Eficiência e Precificação. Aparecem só as que o seu perfil lê.",
    },
    ...(naAbaVariacoes
      ? [
          {
            titulo: "Variações",
            alvo: '[data-tour="variacoes-do-mes"]',
            texto:
              "As maiores variações e, embaixo, cada unidade com os departamentos de custos e despesas: o Atual contra a média dos meses anteriores, o Atual contra o cenário da Comparação e o Acumulado contra ele. O Ordenar Por escolhe a medida das maiores variações.",
          },
        ]
      : [
          {
            titulo: "Cards dos Indicadores",
            alvo: '[data-tour="indicadores-do-mes"]',
            texto:
              "Um departamento por seção, com um card por indicador: o Atual e o Acumulado, o desvio contra o comparado e os gráficos dos meses. O ícone “i” do card abre a Metodologia; a seta antes do departamento recolhe e expande os cards.",
            semAlvo: "Os indicadores da aba ainda estão carregando.",
          },
          {
            titulo: "Cores dos Sinais",
            texto: "O verde (azul, com a Acessibilidade Daltonismo) fica do lado bom do comparado, o vermelho do lado ruim e o amarelo perto dele. Sem cenário marcado, o comparado é zero.",
          },
        ]),
    {
      titulo: "Comparação",
      acao: "Comparação",
      texto: "Escolhe o cenário comparado entre os marcados com a versão congelada. A escolha é a mesma de Resultados Empresariais e fica guardada neste navegador.",
    },
    { titulo: "Configurar Gráficos", acao: "Configurar Gráficos", texto: "Mostra ou esconde os valores escritos nos gráficos e troca entre barras e área." },
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: naAbaVariacoes ? "Leva as variações de todas as unidades a um arquivo Excel ou PDF." : "Leva os indicadores da aba a um arquivo Excel ou PDF.",
    },
  ];
}

/**
 * O Painel de Bordo do mês (07/12/2026, pedido do Adão: a Reformulação dos Indicadores; depois de Resultados): a aba Variações e uma
 * aba por tipo de indicador (Resultados, Operação, Performance, Eficiência e Precificação), em cards, como o Painel de Bordo dos
 * Resultados Empresariais, com o exercício até a competência (o mês aberto também) e a Comparação.
 */
export function PainelDoMes() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/fechamento-mensal/${anoMes}/painel-de-bordo`);
  const periodo = lerAnoMes(anoMes);
  const ano = periodo?.ano ?? null;
  const ate = periodo?.mes ?? null;
  const { hasPermission } = usePermissions();
  const comVariacoes = hasPermission("totais.variacoes:ler");
  const tipos = useAbasDosTipos("totais");
  const abas = [...(comVariacoes ? [{ chave: "variacoes", rotulo: "Variações" }] : []), ...tipos.map(({ chave, rotulo }) => ({ chave, rotulo }))];
  const [abaGuardada, setAba] = useAbaLembrada("aba", "resultados");
  const aba = abas.some((a) => a.chave === abaGuardada) ? abaGuardada : (abas[0]?.chave ?? "");
  const doTipo = tipos.find((t) => t.chave === aba);
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const comparacao = useComparaCom(ano);
  const { prova } = comparacao;
  const marcacoes = prova?.map((c) => c.marcacao);
  const consulta = useQuery({
    queryKey: ["relatorios", "indicadores", ano, ate, true, comparacao.comparaCom, marcacoes ?? null, doTipo?.tipo ?? null],
    queryFn: () => relatoriosService.indicadores(ano!, ate!, true, comparacao.comparaCom, marcacoes, doTipo!.tipo),
    enabled: !!ano && !!ate && comparacao.pronta && !!doTipo,
  });
  const dados = consulta.data;
  const comparados = prova?.map((c) => ({ rotulo: c.rotulo, cor: c.cor, dica: `${c.rotulo}: ${c.cenario}` }));
  const comparacaoDasVariacoes = { comparaCom: comparacao.comparaCom, prova: null };
  const naAbaVariacoes = aba === "variacoes";

  if (!ano || !ate) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">Competência inválida na URL.</p>
      </div>
    );
  }

  return (
    <RotulosDoGrafico.Provider value={{ realizado: "Realizado", orcado: dados?.rotuloComparado ?? "Orçado" }}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          tour={tourDoPainel(naAbaVariacoes)}
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
              <SeletorComparaCom comparacao={comparacao} />
              <ConfigurarGraficos>
                <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
              </ConfigurarGraficos>
              {naAbaVariacoes ? (
                comparacao.pronta ? (
                  <ExportarVariacoes ano={ano} ate={ate} comparacao={comparacaoDasVariacoes} fonte={DO_MES} />
                ) : null
              ) : doTipo ? (
                <ExportarRelatorio
                  caminho="indicadores"
                  padrao={`Indicadores de ${doTipo.rotulo} ${ano}-${String(ate).padStart(2, "0")}`}
                  opcoes={[{ chave: "todos", excel: `Indicadores de ${doTipo.rotulo}`, pdf: `Indicadores de ${doTipo.rotulo}`, params: { ano, ate, etapa: 1, tipo: doTipo.tipo } }]}
                />
              ) : null}
            </div>
          }
        />
        {abas.length === 0 ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
        ) : (
          <>
            <Abas rotulo="Painel de Bordo" ativa={aba} onMudar={setAba} abas={abas} />
            {naAbaVariacoes ? (
              comparacao.pronta ? (
                <div data-tour="variacoes-do-mes">
                  <VisaoVariacoes ano={ano} ate={ate} comparacao={comparacaoDasVariacoes} fonte={DO_MES} />
                </div>
              ) : (
                <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
              )
            ) : consulta.isError ? (
              <div className="rounded-sm border border-red-200 bg-red-50 p-4">
                <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores.")}</p>
              </div>
            ) : !dados ? (
              <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
            ) : (
              <div data-tour="indicadores-do-mes" className="space-y-4">
                {prova || dados.cenarioOrcado ? null : (
                  <div className={AVISO_DO_PAINEL}>
                    Nenhum cenário está marcado (Orçamento, Anterior, Vendido ou Forecast): o comparado aparece como zero. Marque um cenário em
                    Análises Gerenciais / Cenários e Projeções.
                  </div>
                )}
                <SecoesDosIndicadores dados={dados} rotuloMes={rotuloDoMesDosCards(dados.ano, dados.ate)} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} prova={prova} legenda={<LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={prova ? null : dados?.cenarioOrcado} comparados={comparados} />} />
              </div>
            )}
          </>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
