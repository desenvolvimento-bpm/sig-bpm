"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Globe, Lock } from "lucide-react";

import { EtiquetasDaBarra } from "@/components/layout/EtiquetasDaBarra";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { podeSair } from "@/lib/alteracoesPendentes";

import { comparativosService, ROTULO_DA_VISUALIZACAO } from "../services/comparativosService";

const BASE = "/analises-gerenciais/comparativos-resultados";
const ETIQUETA = "rounded-sm border border-gray-300 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-gray-700";

/**
 * As telas de um comparativo (08/12/2026, pedidos do Adão), as de Resultados Empresariais: Resultados e Painel de Bordo (as duas com o
 * Configurar, antes do Exportar).
 */
export const TELAS_DO_COMPARATIVO = [
  { caminho: "resultados", rotulo: "Resultados" },
  { caminho: "painel", rotulo: "Painel de Bordo" },
] as const;

/** A rota de uma tela de comparativo: o id e a tela. */
export function lerRotaDoComparativo(pathname: string): { id: string; tela: string } | null {
  const m = pathname.match(/^\/analises-gerenciais\/comparativos-resultados\/([0-9a-f-]{36})(?:\/([^/]+))?/);
  return m ? { id: m[1], tela: m[2] ?? "resultados" } : null;
}

/**
 * A barra de um comparativo, como a de um cenário: o comparativo em amarelo-ouro no início (com a troca de comparativo, que mantém a
 * tela), as telas Resultados e Painel de Bordo, com a atual em destaque, e, à direita, a visualização (Particular ou Pública).
 */
export function BarraDoComparativo({ id, tela }: { id: string; tela: string }) {
  const router = useRouter();
  const lista = useQuery({ queryKey: ["comparativos-resultados", "lista"], queryFn: () => comparativosService.listar() });
  const atual = lista.data?.find((c) => c.id === id);
  return (
    <nav aria-label="Telas do comparativo" className="flex min-w-0 flex-col gap-1 rounded-sm border border-gray-200 bg-white px-2 py-1.5 xl:flex-row xl:items-center">
      <div className="flex shrink-0 items-center gap-2 px-1">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button type="button" className="bg-bpm-primary hover:bg-bpm-primary-hover inline-flex max-w-96 items-center gap-1 rounded-sm px-2.5 py-1 text-sm font-bold text-black">
                <span className="truncate">{atual?.nome ?? "Comparativo"}</span>
                <ChevronDown className="size-3.5 shrink-0 text-black/70" />
              </button>
            }
          />
          <DropdownMenuContent align="start" className="max-h-80 w-auto max-w-[min(40rem,calc(100vw-2rem))] min-w-72 overflow-y-auto">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Comparativos de Resultados</DropdownMenuLabel>
              {(lista.data ?? []).map((c) => (
                <DropdownMenuItem key={c.id} onClick={() => podeSair() && router.push(`${BASE}/${c.id}/${tela}`)} className={`whitespace-nowrap ${c.id === id ? "font-bold" : ""}`}>
                  {c.nome}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ol className="flex min-w-0 flex-wrap items-center gap-y-1 xl:ml-2">
        {TELAS_DO_COMPARATIVO.map((x) => {
          const ativa = x.caminho === tela;
          return (
            <li key={x.caminho} className="flex shrink-0 items-center">
              <Link
                href={`${BASE}/${id}/${x.caminho}`}
                aria-current={ativa ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-sm whitespace-nowrap ${ativa ? "bg-black font-bold text-white" : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"}`}
              >
                {x.rotulo}
              </Link>
            </li>
          );
        })}
      </ol>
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
    </nav>
  );
}
