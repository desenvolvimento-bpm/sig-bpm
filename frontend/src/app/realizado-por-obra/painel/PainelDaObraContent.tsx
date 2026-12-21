"use client";

import { useQuery } from "@tanstack/react-query";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { ConfigurarGraficos } from "@/app/relatorios/components/ConfigurarGraficos";
import { RotulosDoGrafico, SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";
import { AVISO_DO_PAINEL, ComoUsarDosCards, LegendaDoPainel, SecoesDosIndicadores, useCoresDoPainel } from "@/app/relatorios/painel/PainelContent";
import { mensagemDeErro, TIPOS_NOS_PAINEIS } from "@/app/relatorios/services/relatoriosService";

import { SeletorVenda } from "../components/SeletorVenda";
import { realizadoObraService } from "../services/realizadoObraService";

const ROTULOS = { realizado: "Realizado", orcado: "Vendido" };

/**
 * O Painel de Bordo do Realizado por Obra (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: uma aba
 * por tipo de indicador (Resultados, Operação, Performance, Eficiência e Precificação), em cards, com a DRE da venda escolhida na lista
 * Venda (a mesma dos Resultados): o Acumulado (o período da obra) contra o Vendido. Sem o Atual (18/12/2026, pedido do Adão: "não faz
 * sentido o valor Atual dos cards (apenas o acumulado)"); o gráfico mostra os meses da obra. As taxas por período, como o custo por dia,
 * são as da empresa nos meses da obra (painelDaObra.ts).
 */
export function PainelDaObraContent() {
  useRegistrarAcessoTela("/realizado-por-obra/painel");
  // As abas valem com a tela (todas as do tipo).
  const abas = TIPOS_NOS_PAINEIS.map((t) => ({ chave: t.aba, rotulo: t.nome, tipo: t.tipo }));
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
              <li>Escolha a venda no campo Venda, na lista de ações (a mesma dos Resultados: a escolha vale nas duas telas).</li>
              <li>As abas: uma por tipo de indicador — Resultados, Operação, Performance, Eficiência e Precificação.</li>
              <ComoUsarDosCards comparado="o Vendido" acumulado="o período da obra, do primeiro ao último mês dos Resultados" soAcumulado />
              <li>Em “Configurar Gráficos”, os Rótulos e o Tipo dos gráficos (guardados neste navegador).</li>
            </ul>
          }
          sobre={
            <>
              <p>
                Os indicadores do cadastro de Cadastros Gerais / Analítico, uma aba por tipo, calculados com a DRE da venda escolhida — a mesma da
                tela Resultados, mês a mês, nas competências fechadas com as obras gravadas. Os itens da DRE de cada unidade (Matriz, Filial e
                Serviços) são os das linhas da venda nessa unidade; o Consolidado, todas; os de uma Linha de Negócio, os da aba dela. Um item da
                DRE que a venda não tem vale zero.
              </p>
              <p>
                Ficam sem valor na obra (—) os indicadores que usam o que a DRE da obra não tem: as despesas, o EBITDA e os resultados depois da
                Margem de Contribuição, os centros de custo, as Listas Operacionais, os valores registrados e o Quadro de Lotação. A receita líquida de
                cada natureza (do pré-fabricado, de frete, de montagem…) é a da tela Resultados.
              </p>
              <p>
                O card mostra só o Acumulado, o do período da obra, pelo Acumulado de cada indicador, contra o mesmo indicador calculado com o
                total vendido na versão escolhida; o gráfico, cada mês da obra.
              </p>
              <p>
                As taxas por período, como o custo por dia (a Mão de Obra Direta ÷ 20), são as da empresa: a obra tem a mesma participação no
                custo e no volume. Em cada mês, o valor é o de Resultados Empresariais (sem o item na obra, sem valor); o Acumulado, a média deles
                pesada pela participação da obra em cada mês (o custo da obra pelos dias que ela usou); o Vendido, o custo vendido pelos mesmos
                dias.
              </p>
            </>
          }
          acoes={
            <div className="flex flex-wrap items-center justify-end gap-4">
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
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Escolha a venda no campo Venda, na lista de ações (o botão Ações, no fim da barra do topo).</p>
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
            {/* O período da obra no nome de cada departamento (18/12/2026: os cards só com o Acumulado). */}
            <SecoesDosIndicadores
              dados={dados}
              rotuloMes={dados.rotuloDoAcumulado || ultimo.rotulo}
              tipo={tipoGrafico}
              cores={cores}
              comRotulos={comRotulos}
              rotuloDoAcumulado={dados.rotuloDoAcumulado}
              soAcumulado
              legenda={<LegendaDoPainel tipo={tipoGrafico} cores={cores} comparado={dados?.cenarioOrcado ?? null} />}
            />
          </div>
        )}
      </div>
    </RotulosDoGrafico.Provider>
  );
}
