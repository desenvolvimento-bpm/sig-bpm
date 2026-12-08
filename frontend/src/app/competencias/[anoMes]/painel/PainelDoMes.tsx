"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { usePermissions } from "@/context/PermissionContext";

import { ConfigurarGraficos } from "@/app/relatorios/components/ConfigurarGraficos";
import { ExportarRelatorio } from "@/app/relatorios/components/ExportarRelatorio";
import { SeletorComparaCom, useComparaCom } from "@/app/relatorios/components/ComparaCom";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";
import {
  AVISO_DO_PAINEL,
  ComoUsarDosCards,
  LegendaDoPainel,
  rotuloDoMesDosCards,
  SecoesDosIndicadores,
  useAbasDosTipos,
  useCoresDoPainel,
} from "@/app/relatorios/painel/PainelContent";
import { ExportarVariacoes, VisaoVariacoes } from "@/app/relatorios/painel/VisaoVariacoes";
import { mensagemDeErro, relatoriosService } from "@/app/relatorios/services/relatoriosService";

import { lerAnoMes } from "../utils/formatacao";

/** As Variações do mês: os Resultados das unidades com o mês aberto (a aba da unidade na tela Resultados do mês). */
const DO_MES = { tipo: "mes" } as const;

/**
 * O Painel de Bordo do mês (07/12/2026, pedido do Adão: a Reformulação dos Indicadores; depois de Resultados): a aba Variações e uma
 * aba por tipo de indicador (Resultados, Performance, Eficiência, Operação e Precificação), em cards, como o Painel de Bordo dos
 * Resultados Empresariais, com o exercício até a competência (o mês aberto também) e a Comparação.
 */
export function PainelDoMes() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/competencias/${anoMes}/painel`);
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
          comoUsar={
            <ul>
              <li>
                As abas: Variações e uma por tipo de indicador — Resultados, Performance, Eficiência, Operação e Precificação —, com o exercício
                de janeiro até esta competência (aberta ou fechada). Aparecem só as que o seu perfil lê (Controle de Usuários / Perfis).
              </li>
              <ComoUsarDosCards />
              <li>
                Na aba Variações, o “Ordenar Por” escolhe a medida das três maiores variações (Diferença, Atingimento ou Eficiência); embaixo,
                cada unidade que o seu perfil lê na tela Resultados do mês, com os departamentos de custos e despesas e três cards cada: o Atual
                contra a média dos meses anteriores do exercício, o Atual contra o cenário da Comparação e o Acumulado contra ele.
              </li>
              <li>
                “Comparação” escolhe o cenário comparado entre os marcados com a versão congelada (a escolha é a mesma de Resultados Empresariais e
                fica guardada neste navegador; as já escolhidas continuam na lista mesmo sem estarem congeladas); na
                Comparação PROVA, os cards PROVA, com uma linha e uma série por cenário. Em “Configurar Gráficos”, os Rótulos e o Tipo dos gráficos.
              </li>
              <li>“Exportar”, o último botão, baixa os indicadores da aba em Excel ou PDF (na aba Variações, as variações de todas as unidades).</li>
            </ul>
          }
          sobre={
            <>
              <p>
                Os indicadores do cadastro de Cadastros Gerais / Analítico, uma aba por tipo, calculados com os valores do exercício até esta
                competência: a DRE apurada (só nos meses apurados), as Listas Operacionais e os valores registrados. Num mês ainda não apurado,
                os indicadores da DRE ficam sem valor até a apuração.
              </p>
              <p>
                O comparado sai do cenário da Comparação, com as mesmas contas; sem cenário marcado, ou sem o valor nele, o comparado é zero. O
                desvio e as cores dos sinais seguem as dos Painéis de Bordo: verde (azul, com a Acessibilidade Daltonismo) do lado bom do
                comparado, vermelho do lado ruim e amarelo até 5%.
              </p>
            </>
          }
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
              {naAbaVariacoes ? null : <LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={prova ? null : dados?.cenarioOrcado} comparados={comparados} />}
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
                <VisaoVariacoes ano={ano} ate={ate} comparacao={comparacaoDasVariacoes} fonte={DO_MES} />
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
              <div className="space-y-4">
                {prova || dados.cenarioOrcado ? null : (
                  <div className={AVISO_DO_PAINEL}>
                    Nenhum cenário está marcado (Orçamento, Anterior, Vendido ou Forecast): o comparado aparece como zero. Marque um cenário em
                    Análises Gerenciais / Cenários Sintéticos.
                  </div>
                )}
                <SecoesDosIndicadores dados={dados} rotuloMes={rotuloDoMesDosCards(dados.ano, dados.ate)} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} prova={prova} />
              </div>
            )}
          </>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
