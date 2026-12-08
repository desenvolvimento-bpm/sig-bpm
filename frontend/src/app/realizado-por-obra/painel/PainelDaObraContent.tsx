"use client";

import { useQuery } from "@tanstack/react-query";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { ConfigurarGraficos } from "@/app/relatorios/components/ConfigurarGraficos";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";
import { AVISO_DO_PAINEL, ComoUsarDosCards, LegendaDoPainel, SecoesDosIndicadores, useCoresDoPainel } from "@/app/relatorios/painel/PainelContent";
import { mensagemDeErro, TIPOS_DE_INDICADOR } from "@/app/relatorios/services/relatoriosService";

import { SeletorVenda } from "../components/SeletorVenda";
import { realizadoObraService } from "../services/realizadoObraService";

const ROTULOS = { realizado: "Realizado", orcado: "Vendido" };

/**
 * O Painel de Bordo do Realizado por Obra (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: uma aba
 * por tipo de indicador (Resultados, Performance, Eficiência, Operação e Precificação), em cards, com a DRE da venda escolhida na lista
 * Venda (a mesma dos Resultados): o Atual (o último mês da obra), o Acumulado (o período da obra) e, no acumulado, o Vendido.
 */
export function PainelDaObraContent() {
  useRegistrarAcessoTela("/realizado-por-obra/painel");
  // As abas valem com a tela (todas as do tipo).
  const abas = TIPOS_DE_INDICADOR.map((t) => ({ chave: t.aba, rotulo: t.nome, tipo: t.tipo }));
  const [abaGuardada, setAba] = useAbaLembrada("aba", "resultados");
  const atual = abas.find((a) => a.chave === abaGuardada) ?? abas[0];
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const [cores] = useCoresDoPainel();
  const consulta = useQuery({ queryKey: ["realizado-obra", "painel", atual.tipo], queryFn: () => realizadoObraService.painel(atual.tipo) });
  const dados = consulta.data;
  const ultimo = dados?.meses[dados.meses.length - 1];

  return (
    <RotulosDoGrafico.Provider value={ROTULOS}>
      <div className="space-y-6">
        <CabecalhoDaTela
          titulo="Painel de Bordo"
          comoUsar={
            <ul>
              <li>Escolha a venda na lista Venda, à direita do título (a mesma dos Resultados: a escolha vale nas duas telas).</li>
              <li>As abas: uma por tipo de indicador — Resultados, Performance, Eficiência, Operação e Precificação.</li>
              <ComoUsarDosCards comparado="o Vendido (só no Acumulado: o Vendido não tem meses)" acumulado="o período da obra, do primeiro ao último mês dos Resultados" />
              <li>Em “Configurar Gráficos”, os Rótulos e o Tipo dos gráficos (guardados neste navegador).</li>
            </ul>
          }
          sobre={
            <>
              <p>
                Os indicadores do cadastro de Cadastros Gerais / Analítico, uma aba por tipo, calculados com a DRE da venda escolhida — a mesma da
                tela Resultados, mês a mês, nas competências fechadas com as obras gravadas. Os itens da DRE de cada unidade (Matriz, Filial e
                Serviços) são os das linhas da venda nessa unidade; o Consolidado, todas. Os indicadores que usam as Listas Operacionais, os
                valores registrados ou o Quadro de Lotação ficam sem valor na obra (—), e um item da DRE que a venda não tem vale zero.
              </p>
              <p>
                O Acumulado é o do período da obra, pelo Acumulado de cada indicador, contra o mesmo indicador calculado com o total vendido na
                versão escolhida.
              </p>
            </>
          }
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
              <LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={dados?.cenarioOrcado ?? null} />
              <ConfigurarGraficos>
                <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
              </ConfigurarGraficos>
              <SeletorVenda doPainel />
            </div>
          }
        />
        <Abas rotulo="Painel de Bordo" ativa={atual.chave} onMudar={setAba} abas={abas.map(({ chave, rotulo }) => ({ chave, rotulo }))} />
        {consulta.isError ? (
          <div className="rounded-sm border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores da obra.")}</p>
          </div>
        ) : !dados ? (
          <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
        ) : dados.semVenda || !dados.obra ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Escolha a venda na lista Venda, à direita do título.</p>
        ) : !ultimo ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">A venda não tem meses com o realizado gravado.</p>
        ) : (
          <div className="space-y-4">
            {dados.avisos.length ? (
              <div className={AVISO_DO_PAINEL}>
                <ul className="list-disc space-y-1 pl-5">
                  {dados.avisos.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <SecoesDosIndicadores dados={dados} rotuloMes={ultimo.rotulo} tipo={tipoGrafico} cores={cores} comRotulos={comRotulos} rotuloDoAcumulado={dados.rotuloDoAcumulado} />
          </div>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
