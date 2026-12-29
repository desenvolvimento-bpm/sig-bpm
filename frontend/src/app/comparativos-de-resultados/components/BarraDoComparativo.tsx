"use client";

import { useQuery } from "@tanstack/react-query";
import { Globe, Lock } from "lucide-react";

import { ETIQUETA_DO_SELETOR, SeletorNaBarra, TelasNaBarra } from "@/components/layout/BarraDoTopo";
import { EtiquetasDaBarra } from "@/components/layout/EtiquetasDaBarra";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { processoDoMenu } from "@/lib/navigation-config";

import { comparativosService, ROTULO_DA_VISUALIZACAO } from "../services/comparativosService";

const BASE = "/comparativos-de-resultados";

/**
 * A etapa da barra do topo de um comparativo nos tours das telas dele (28/12/2026, pedido do Adão: o Sobre em tour): o caminho, com as
 * telas, e as etiquetas.
 */
export const ETAPA_DO_COMPARATIVO: EtapaDoTour = {
  titulo: "Comparativo",
  alvo: '[data-tour="caminho-da-tela"]',
  texto:
    "Comparativos de Resultados, no início do caminho, volta à lista; a tela aberta troca entre Resultados e Painel de Bordo. As etiquetas mostram o nome do comparativo e a visualização.",
};

const ETIQUETA = "rounded-sm border border-gray-300 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-gray-700";

/**
 * As telas de um comparativo (08/12/2026, pedidos do Adão), as de Resultados Empresariais: Resultados e Painel de Bordo (as duas com o
 * Configurar, antes do Exportar).
 */
export const TELAS_DO_COMPARATIVO = [
  { caminho: "resultados", rotulo: "Resultados" },
  { caminho: "painel-de-bordo", rotulo: "Painel de Bordo" },
] as const;

/** A rota de uma tela de comparativo: o id e a tela. */
export function lerRotaDoComparativo(pathname: string): { id: string; tela: string } | null {
  const m = pathname.match(/^\/comparativos-de-resultados\/([0-9a-f-]{36})(?:\/([^/]+))?/);
  return m ? { id: m[1], tela: m[2] ?? "resultados" } : null;
}

/**
 * As partes de um comparativo na barra do topo (17/12/2026), como as de um cenário: o comparativo na primeira etiqueta (18/12/2026, sem a
 * lista: outro comparativo, por Comparativos de Resultados, no início do caminho), o processo e a tela aberta no caminho (Resultados ou Painel de Bordo, com a lista delas) e, nas
 * etiquetas, a visualização (Particular ou Pública).
 */
export function BarraDoComparativo({ id, tela }: { id: string; tela: string }) {
  const lista = useQuery({ queryKey: ["comparativos-resultados", "lista"], queryFn: () => comparativosService.listar() });
  const atual = lista.data?.find((c) => c.id === id);
  return (
    <>
      {/* O comparativo, na primeira etiqueta (18/12/2026, pedido do Adão: branca com borda cinza, como as outras, sem a lista; outro comparativo, por Comparativos de Resultados, no início do caminho). */}
      <SeletorNaBarra>
        <span className={ETIQUETA_DO_SELETOR} title={atual?.nome}>
          <span className="truncate">{atual?.nome ?? "Comparativo"}</span>
        </span>
      </SeletorNaBarra>
      <TelasNaBarra
        rotulo="Telas do comparativo"
        processo={processoDoMenu(BASE)}
        atual={tela}
        telas={TELAS_DO_COMPARATIVO.map((x) => ({ chave: x.caminho, rotulo: x.rotulo, href: `${BASE}/${id}/${x.caminho}` }))}
      />
      {/* A visualização à direita da barra (o padrão das barras, EtiquetasDaBarra), com o ícone da lista. */}
      <EtiquetasDaBarra>
        {atual ? (
          <span
            className={`inline-flex items-center gap-1 ${ETIQUETA}`}
            title={atual.visualizacao === "PARTICULAR" ? "Só quem criou o comparativo e os Administradores o veem" : "Todos os que leem Comparativos de Resultados o veem"}
          >
            {atual.visualizacao === "PARTICULAR" ? <Lock className="size-3 shrink-0" /> : <Globe className="size-3 shrink-0" />}
            {ROTULO_DA_VISUALIZACAO[atual.visualizacao]}
          </span>
        ) : null}
      </EtiquetasDaBarra>
    </>
  );
}
