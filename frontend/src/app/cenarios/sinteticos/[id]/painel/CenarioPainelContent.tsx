"use client";

import { useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { MESES } from "@/app/competencias/[anoMes]/utils/formatacao";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";
import { Seletor } from "@/app/relatorios/components/SeletorPeriodo";
import { AVISO_DO_PAINEL, ComoUsarDosCards, LegendaDoPainel, rotuloDoMesDosCards, SecoesDosIndicadores, useCoresDoPainel } from "@/app/relatorios/painel/PainelContent";
import { ExportarVariacoes, VisaoVariacoes, type FonteDasVariacoes } from "@/app/relatorios/painel/VisaoVariacoes";
import { ConfigurarGraficos } from "@/app/relatorios/components/ConfigurarGraficos";
import { mensagemDeErro, TIPOS_DE_INDICADOR, type Indicadores } from "@/app/relatorios/services/relatoriosService";

import { cenariosService } from "../../../services/cenariosService";
import { useAbasDosIndicadoresDoCenario } from "../indicadores/CenarioIndicadoresContent";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";

const ROTULOS = { realizado: "Cenário", orcado: "Comparado" };

/**
 * O Painel de Bordo de um cenário (sintético ou analítico; 07/12/2026, pedido do Adão: a Reformulação dos Indicadores): a aba
 * Variações e uma aba por tipo de indicador (Resultados, Operação, Performance, Eficiência e Precificação), em cards, como os Painéis de
 * Bordo dos Resultados Empresariais — o cenário no lugar do realizado e o cenário comparado (Configurações / Comparativo) no lugar do
 * orçado, com o Período (o mês de referência; o acumulado vai de janeiro até ele).
 */
export function CenarioPainelContent() {
  const { id } = useParams<{ id: string }>();
  const t = useTipoDoCenario();
  useRegistrarAcessoTela(`${t.base}/${id}/painel`);
  const { hasPermission } = usePermissions();
  const analitico = t.tipo === "ANALITICO";
  // A base das permissões do tipo do cenário (cenarios ou cenarios_analiticos).
  const base = analitico ? "cenarios_analiticos" : "cenarios";
  const comVariacoes = hasPermission(t.perm("painel", "ler", "variacoes"));
  const abasDosTipos = useAbasDosIndicadoresDoCenario();
  const abas = [...(comVariacoes ? [{ chave: "variacoes", rotulo: "Variações" }] : []), ...abasDosTipos];
  const pedida = useSearchParams().get("aba");
  const [abaGuardada, setAba] = useAbaLembrada("aba", pedida ?? "resultados");
  const aba = abas.some((a) => a.chave === abaGuardada) ? abaGuardada : (abas[0]?.chave ?? "");
  const tipoDaAba = TIPOS_DE_INDICADOR.find((x) => x.aba === aba)?.tipo;
  const router = useRouter();
  const [ate, setAte] = useState(12);
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id) });
  // Os indicadores do cenário até o Período (os das abas que o perfil lê), com o comparado.
  const consulta = useQuery({
    queryKey: ["cenarios", id, "indicadores", "painel", ate],
    queryFn: () => cenariosService.indicadores(id, undefined, ate),
    enabled: abasDosTipos.length > 0,
  });
  const comparado = consulta.data?.comparado ?? null;
  // Os indicadores da aba, no formato dos cards dos Painéis de Bordo.
  const dados: Indicadores | null =
    consulta.data && tipoDaAba
      ? {
          ano: consulta.data.ano,
          ate: consulta.data.ate,
          meses: consulta.data.meses,
          cenarioOrcado: comparado?.nome ?? null,
          rotuloComparado: "Comparado",
          indicadores: consulta.data.indicadores.filter((i) => i.tipo === tipoDaAba),
        }
      : null;
  const naAbaVariacoes = aba === "variacoes";
  // As Variações do cenário: os Resultados de cada unidade dele (o ano todo) contra o total do cenário comparado.
  const fonte: FonteDasVariacoes = { tipo: "cenario", id, base };
  const comparacaoDasVariacoes = { comparaCom: "ORCAMENTO_EMPRESARIAL" as const, prova: null };
  const ano = cenario.data?.ano;

  return (
    <RotulosDoGrafico.Provider value={ROTULOS}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          comoUsar={
            <ul>
              <li>
                As abas: Variações e uma por tipo de indicador — Resultados, Operação, Performance, Eficiência e Precificação. Aparecem só as que
                o seu perfil lê (Controle de Usuários / Perfis).
              </li>
              <li>
                Os indicadores são os ativos de Cadastros Gerais / Analítico do exercício do cenário, lidos a cada abertura da tela, também com
                a versão congelada: um indicador novo já aparece, e o inativado ou excluído sai.
              </li>
              <li>
                Em “Configurar Gráficos”, à direita do título, escolha o Período (o mês de referência; o acumulado vai de janeiro até ele), os
                Rótulos e o Tipo dos gráficos (os dois guardados neste navegador). As legendas (as cores das séries e os sinais) ficam antes do
                botão.
              </li>
              <ComoUsarDosCards comparado="o cenário comparado" />
              <li>
                Os indicadores do cenário saem da DRE do cenário (na tela Resultados), dos Indicadores Manuais (
                {analitico ? "na tela Premissas, aba Indicadores Manuais" : "na tela Resultados, aba Indicadores Manuais"}), das eficiências
                calculadas e dos importados.
              </li>
              <li>
                Na aba Variações, o “Ordenar Por” escolhe a medida das três maiores variações (Diferença, Atingimento ou Eficiência); embaixo,
                cada unidade que o seu perfil lê nos Resultados do cenário, com os departamentos de custos e despesas e dois cards cada: dezembro
                contra a média dos meses anteriores do cenário e o ano todo contra o cenário comparado. “Exportar”, o último botão, baixa as
                variações de todas as unidades em Excel ou PDF.
              </li>
              <li>
                O comparado é o cenário escolhido em Configurações / {analitico ? "Comparativo e Reajustes" : "Comparativo"}; sem ele, essa parte
                fica vazia, e o aviso traz o botão “Adicionar Comparativo” (para quem edita o cenário comparado nas Configurações).
              </li>
            </ul>
          }
          sobre={
            <>
              <p>
                Os indicadores do cadastro de Cadastros Gerais / Analítico, uma aba por tipo, calculados com a DRE do cenário, os Indicadores
                Manuais e os importados, no lugar do realizado, contra os mesmos indicadores do cenário comparado, no lugar do orçado.
              </p>
              <p>
                O desvio é o valor do cenário sobre o do comparado, menos 1. A faixa e o ícone ficam verdes (azuis, com a Acessibilidade
                Daltonismo) quando o cenário está do lado bom do comparado, vermelhos do lado ruim e amarelos com até 5% de desvio; o lado bom
                segue o comportamento do indicador (↑ quanto maior, melhor; ↓ quanto menor, melhor).
              </p>
              <p>
                Na aba Variações, os valores são os dos Resultados do cenário: em cada departamento de custos e despesas, as contas que mais
                mudaram, contra a média dos meses anteriores e contra o total do cenário comparado.
              </p>
            </>
          }
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
              {naAbaVariacoes ? null : <LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={comparado?.nome ?? null} />}
              {naAbaVariacoes ? null : (
                <ConfigurarGraficos>
                  <Seletor rotulo="Período" valor={String(ate)} onMudar={(v) => setAte(Number(v))} largura="w-36" opcoes={MESES.map((m, k) => ({ valor: String(k + 1), rotulo: m }))} />
                  <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                  <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
                </ConfigurarGraficos>
              )}
              {naAbaVariacoes && ano ? <ExportarVariacoes ano={ano} ate={12} comparacao={comparacaoDasVariacoes} fonte={fonte} /> : null}
            </div>
          }
        />
        {abas.length === 0 ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
        ) : (
          <>
            <Abas rotulo="Painel de Bordo" ativa={aba} onMudar={setAba} abas={abas} />
            {naAbaVariacoes ? (
              ano ? (
                <VisaoVariacoes ano={ano} ate={12} comparacao={comparacaoDasVariacoes} fonte={fonte} />
              ) : (
                <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
              )
            ) : consulta.isError ? (
              <div className="rounded-sm border border-red-200 bg-red-50 p-4">
                <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores do cenário.")}</p>
              </div>
            ) : !dados ? (
              <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
            ) : (
              <div className="space-y-4">
                {comparado ? null : (
                  <div className={`${AVISO_DO_PAINEL} flex flex-wrap items-center justify-between gap-3`}>
                    <span>O cenário não tem comparativo: o comparado e o desvio ficam vazios.</span>
                    {hasPermission(t.perm("configuracoes", "editar", "comparativo")) ? (
                      <Button type="button" variant="outline" className="rounded-sm" onClick={() => router.push(`${t.base}/${id}/configuracoes?aba=comparativo`)}>
                        Adicionar Comparativo
                      </Button>
                    ) : (
                      <span className="text-gray-500">Peça a quem edita o cenário comparado para escolher um em Configurações / {analitico ? "Comparativo e Reajustes" : "Comparativo"}.</span>
                    )}
                  </div>
                )}
                <SecoesDosIndicadores dados={dados} rotuloMes={rotuloDoMesDosCards(dados.ano, dados.ate)} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} />
              </div>
            )}
          </>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
