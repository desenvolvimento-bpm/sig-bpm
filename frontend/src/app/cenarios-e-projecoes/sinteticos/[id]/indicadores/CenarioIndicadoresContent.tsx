"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartColumn } from "lucide-react";

import { usePermissions } from "@/context/PermissionContext";

import { TabelaIndicadores, valor, valorCurto } from "@/app/resultados-empresariais/indicadores/TabelaIndicadores";
import { GraficoIndicadorDialog } from "@/app/resultados-empresariais/indicadores/GraficoIndicadorDialog";
import { RotulosDoGrafico, type TipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { mensagemDeErro, TIPOS_DE_INDICADOR, TIPOS_NOS_PAINEIS } from "@/app/resultados-empresariais/services/relatoriosService";

import { EditarIndicadorDialog, type MesEmEdicao } from "../../../components/IndicadoresManuais";
import { AvisoMarcado, estaTravado } from "../../../components/AvisoMarcado";
import { cenariosService, type IndicadorDoCenario } from "../../../services/cenariosService";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";

/**
 * A aba dos indicadores no Painel de Bordo do cenário, depois de Performance (19/10/2026): Indicadores (antes, Metas; a
 * chave da aba no perfil continua `metas`), o compilado de todos os indicadores. Os Indicadores Manuais ficam na tela
 * Resultados (sintéticos) ou nas Premissas (analíticos).
 */
// Desde 07/12/2026 (a Reformulação dos Indicadores): uma aba por tipo de indicador (desde 17/12/2026, na ordem dos
// painéis: Resultados, Operação, Performance, Eficiência e Precificação), cada uma com os indicadores do tipo, no lugar da aba Indicadores (metas).
const ABAS = TIPOS_NOS_PAINEIS.map((t) => ({ chave: t.aba, rotulo: t.nome }));
const DA_ABA: Record<string, (i: IndicadorDoCenario) => boolean> = {
  manuais: (i) => i.classe === "MANUAL",
  ...Object.fromEntries(TIPOS_DE_INDICADOR.map((t) => [t.aba, (i: IndicadorDoCenario) => i.tipo === t.tipo])),
};

/** As abas dos indicadores que o perfil lê (no Painel de Bordo do cenário). */
export function useAbasDosIndicadoresDoCenario() {
  const t = useTipoDoCenario();
  const { hasPermission } = usePermissions();
  return ABAS.filter((a) => hasPermission(t.perm("painel", "ler", a.chave)));
}

/**
 * Os indicadores de um cenário (19/10/2026; antes, a tela Indicadores): a aba Indicadores do Painel de Bordo (`metas`,
 * todos) ou a aba Indicadores Manuais da tela Resultados dos sintéticos (`manuais`, onde se digitam) — a tabela e o
 * gráfico de cada indicador, com o Tipo e os Rótulos do Configurar Gráficos do Painel de Bordo.
 */
export function IndicadoresDoCenario({ id, aba, tipo, comRotulos }: { id: string; aba: string; tipo: TipoGrafico; comRotulos: boolean }) {
  const t = useTipoDoCenario();
  const { hasPermission } = usePermissions();
  // O cenário marcado não se edita (12/10/2026): os Indicadores Manuais ficam só para leitura, com o aviso.
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id) });
  // Também a versão congelada (13/10/2026) trava os Indicadores Manuais.
  const travado = !!cenario.data && estaTravado(cenario.data);
  // No analítico (14/10/2026), os Indicadores Manuais se editam na tela Premissas; aqui ficam só para leitura.
  const analitico = t.tipo === "ANALITICO";
  // Os Indicadores Manuais são uma aba da tela Resultados (12/11/2026): vale a permissão de editar a aba, como na DRE.
  const editaAba = hasPermission(t.perm("resultados", "editar", "manuais"));
  const podeEditar = editaAba && !!cenario.data && !travado && !analitico;
  const [editando, setEditando] = useState<MesEmEdicao | null>(null);
  // O gráfico do indicador (16/10/2026), como em Resultados Empresariais: o cenário × o comparado.
  const [comGrafico, setComGrafico] = useState<IndicadorDoCenario | null>(null);
  const consulta = useQuery({ queryKey: ["cenarios", id, "indicadores"], queryFn: () => cenariosService.indicadores(id) });
  const dados = consulta.data;
  // Na ordem dos Painéis de Bordo (07/12/2026): o departamento e a ordem dentro dele (as faixas da tabela são os departamentos).
  const daAba = DA_ABA[aba]
    ? (dados?.indicadores.filter(DA_ABA[aba]) ?? []).sort((a, b) => (a.ordemDoDepartamento ?? 0) - (b.ordemDoDepartamento ?? 0) || (a.ordem ?? 0) - (b.ordem ?? 0))
    : [];
  const manuais = aba === "manuais";
  // Nos Indicadores Manuais que se editam, o clique no valor de um mês abre o modal Editar Valor (16/11/2026), como nas demais
  // tabelas dos cenários; o clique no indicador abre o gráfico.
  const digita = manuais && podeEditar;

  return (
    <div className="space-y-6">

      {manuais && cenario.data && travado && editaAba ? <AvisoMarcado cenario={cenario.data} oQue="os Indicadores Manuais" varios /> : null}
      {manuais && analitico ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm text-gray-600">
          No cenário analítico, os Indicadores Manuais se digitam na tela Premissas, aba Indicadores Manuais.
        </p>
      ) : null}
      {consulta.isError ? (
        <div className="rounded-sm border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os indicadores do cenário.")}</p>
        </div>
      ) : !dados ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : (
        <TabelaIndicadores
          key={aba}
          meses={dados.meses}
          indicadores={daAba}
          comparado={dados.comparado}
          onClicar={setComGrafico}
          dicaDoClique="Ver o gráfico do indicador"
          iconeDoClique={ChartColumn}
          onCelula={digita ? (indicador, mes) => setEditando({ indicador, mes }) : undefined}
          destacar={manuais ? (i, k) => i.digitados[k] : undefined}
          dicaDoDestaque="Valor digitado"
        />
      )}
      {editando && dados ? <EditarIndicadorDialog id={id} edicao={editando} meses={dados.meses} onFechar={() => setEditando(null)} /> : null}
      {comGrafico && dados ? (
        <RotulosDoGrafico.Provider value={{ realizado: "Cenário", orcado: dados.comparado ? `Comparado (${dados.comparado.nome})` : "Comparado" }}>
          <GraficoIndicadorDialog
            indicador={comGrafico}
            meses={dados.meses}
            formatar={(v) => valor(comGrafico, v)}
            formatarCurto={(v) => valorCurto(comGrafico, v)}
            tipo={tipo}
            comRotulos={comRotulos}
            onFechar={() => setComGrafico(null)}
          />
        </RotulosDoGrafico.Provider>
      ) : null}
    </div>
  );
}
