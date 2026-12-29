"use client";

import { useEffect, type ReactNode } from "react";

import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { usePermissions } from "@/context/PermissionContext";

import { guardarCompetenciaAberta, trechoDaAba } from "./SituacaoDaCompetenciaDoQuadro";

export type AbaDoQuadro = "movimentacoes" | "controle" | "realizado" | "jornada";
const ABAS: Array<{ chave: AbaDoQuadro; rotulo: string }> = [
  { chave: "movimentacoes", rotulo: "Movimentações" },
  // A aba Aprovações (13/11/2026, pedido do Adão; antes, Controle): a chave e a permissão continuam "controle"; o endereço, "aprovacoes"
  // (29/12/2026, trechoDaAba).
  { chave: "controle", rotulo: "Aprovações" },
  { chave: "realizado", rotulo: "Realizado" },
  // A Jornada (13/11/2026): as horas extras e as faltas das linhas do quadro realizado.
  { chave: "jornada", rotulo: "Jornada" },
];

/** "2026-11" → "11/2026". */
export const rotuloDoMes = (anoMes: string) => `${anoMes.slice(5, 7)}/${anoMes.slice(0, 4)}`;

/** O seletor do menu Ações de uma linha das tabelas de movimentações (Movimentações e Aprovações), para o tour. */
export const MENU_DA_MOVIMENTACAO = 'main table tbody [aria-label^="Ações da movimentação"]';

/**
 * O tour de uma aba do Quadro de Lotação (28/12/2026, o Sobre Esta Tela em tour): o conceito da tela, as abas e a competência (as
 * etiquetas da barra do topo) e, depois, as etapas da aba.
 */
export function tourDoQuadro(daAba: EtapaDoTour[]): EtapaDoTour[] {
  return [
    {
      titulo: "Quadro de Lotação",
      texto:
        "Os colaboradores de cada competência, por centro de custo e cargo. O quadro do início do mês muda com as movimentações aprovadas: admissões, desligamentos, aberturas de vaga…",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto:
        "Movimentações registra as entradas e as saídas do mês; Aprovações decide as de aprovação Manual; Realizado mostra o quadro por centro de custo e cargo; e Jornada, a assiduidade e as refeições de cada colaborador.",
    },
    {
      titulo: "Competência",
      alvo: '[data-tour="etiquetas-da-barra"]',
      texto: "O mês e a situação da competência (Aberta ou Fechada). Com ela fechada, nada se altera: reabra-a na lista das competências, em Gestão de Colaboradores.",
    },
    ...daAba,
  ];
}

/**
 * O cabeçalho de uma competência do Quadro de Lotação (06/11/2026): o título, as ações e as abas Movimentações, Aprovações e
 * Realizado que o perfil alcança (cada uma com o endereço dela). Desde 12/11/2026 (pedido do Adão), sem o mês e o estado ao
 * lado do título: o mês fica no caminho do topo e o estado, à direita da barra das telas. Devolve o título e as abas sem
 * envoltório, para o título ficar fixo ao rolar (filho direto do contêiner da página) e a tabela parar logo abaixo dele.
 */
export function CabecalhoDoQuadro({
  anoMes,
  aba,
  tour,
  acoes,
  exportar,
}: {
  anoMes: string;
  aba: AbaDoQuadro;
  /** As etapas próprias da aba no tour do Sobre Esta Tela, depois das comuns (`tourDoQuadro`). */
  tour: EtapaDoTour[];
  acoes?: ReactNode;
  exportar?: ReactNode;
}) {
  const { hasPermission } = usePermissions();
  const abas = ABAS.filter((a) => hasPermission(`colaboradores_quadro.${a.chave}:ler`)).map((a) => ({
    ...a,
    href: `/gestao-de-colaboradores/quadro-de-lotacao/${anoMes}/${trechoDaAba(a.chave)}`,
  }));
  // A competência e a aba abertas (12/11/2026): o Quadro de Lotação da barra volta a elas.
  useEffect(() => guardarCompetenciaAberta(`/gestao-de-colaboradores/quadro-de-lotacao/${anoMes}/${trechoDaAba(aba)}`), [anoMes, aba]);
  return (
    <>
      <CabecalhoDaTela titulo="Quadro de Lotação" tour={tourDoQuadro(tour)} acoes={acoes} exportar={exportar} />
      <Abas rotulo="Abas da competência" ativa={aba} abas={abas} />
    </>
  );
}
