"use client";

import { useState } from "react";
import { History } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * De onde veio a correção: o cadastro de reclassificações, uma contestação validada, uma redistribuição ou (14/12/2026) uma Reclassificação
 * por Contestação (o número da contestação de origem; nulo se ela saiu).
 */
export type OrigemDaCorrecao =
  | { tipo: "reclassificacao" }
  | { tipo: "contestacao"; numero: number }
  | { tipo: "redistribuicao" }
  | { tipo: "reclassificacaoContestacao"; numero: number | null };

/**
 * O ícone ao lado do centro de custo ou da conta corrigidos (27/10/2026, pedido do Adão): nos modais dos movimentos das
 * contas (o extrato e o balancete), o valor mostrado é o que vale; o ícone abre um pequeno modal com o original (o do
 * balancete do RM) e o corrigido — pela reclassificação do cadastro, por uma contestação validada ou por uma Reclassificação por
 * Contestação.
 */
export function IconeDaCorrecao({ campo, original, atual, origem }: { campo: "centro" | "conta"; original: string; atual: string; origem: OrigemDaCorrecao }) {
  const [aberto, setAberto] = useState(false);
  const nome = campo === "centro" ? "Centro de Custo" : "Conta";
  const por =
    origem.tipo === "contestacao"
      ? `Contestação nº ${origem.numero}`
      : origem.tipo === "redistribuicao"
        ? "Redistribuição"
        : origem.tipo === "reclassificacaoContestacao"
          ? "Reclassificação por Contestação"
          : "Reclassificação";
  // A origem da correção, à mostra; o que ela faz, no balão do título (28/12/2026: as descrições em balões).
  const origemVisivel =
    origem.tipo === "contestacao"
      ? `Contestação nº ${origem.numero}`
      : origem.tipo === "redistribuicao"
        ? "Redistribuição de Gastos"
        : origem.tipo === "reclassificacaoContestacao"
          ? `Reclassificação por Contestação${origem.numero ? ` · Contestação nº ${origem.numero}` : ""}`
          : "Reclassificação do Cadastro";
  const doOriginal = campo === "centro" ? "O centro de custo original, do balancete do RM, e o que vale no SIG" : "A conta original, do balancete do RM, e a que vale no SIG";
  const explicacao = `${doOriginal}, ${
    origem.tipo === "contestacao"
      ? `${campo === "centro" ? "corrigido" : "corrigida"} por uma contestação das Contestações de Gastos, validada pela Controladoria.`
      : origem.tipo === "redistribuicao"
        ? "pela redistribuição de gastos (Cadastros Gerais › Controladoria › Redistribuições de Gastos), que divide o movimento entre os centros da regra; este é um deles."
        : origem.tipo === "reclassificacaoContestacao"
          ? "pela reclassificação por contestação (Cadastros Gerais › Contábil › Reclassificações por Contestação), que leva os movimentos do fornecedor no centro de custo e na conta antigos para os novos."
          : campo === "centro"
            ? "pela reclassificação do cadastro (Cadastros Gerais › Contábil): o centro de custo imperativo do fornecedor (Reclassificações por Fornecedor) ou o Centro de Custo Reclassificado (Reclassificações por Conta)."
            : "pela reclassificação do cadastro (Cadastros Gerais › Contábil › Reclassificações por Conta)."
  }`;
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setAberto(true);
        }}
        title={`${nome} ${campo === "centro" ? "corrigido" : "corrigida"} (${por}): clique para ver ${campo === "centro" ? "o original" : "a original"}`}
        aria-label={`Ver ${campo === "centro" ? "o centro de custo" : "a conta"} original`}
        className="ml-1 inline-flex size-4 shrink-0 items-center justify-center rounded-sm align-text-bottom text-amber-700 hover:bg-amber-50"
      >
        <History className="size-3.5" />
      </button>
      {aberto ? (
        <Dialog open onOpenChange={(o) => (!o ? setAberto(false) : undefined)}>
          <DialogContent className="rounded-sm sm:max-w-md">
            <DialogHeader>
              <DialogTitle descricao={explicacao}>{campo === "centro" ? "Centro de Custo Corrigido" : "Conta Corrigida"}</DialogTitle>
              <DialogDescription>{origemVisivel}</DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="font-medium text-gray-600">Original</dt>
              <dd className="text-gray-900">{original}</dd>
              {/* No gênero do campo (15/12/2026): o centro de custo corrigido, a conta corrigida. */}
              <dt className="font-medium text-gray-600">
                {(origem.tipo === "contestacao" ? "Corrigid" : origem.tipo === "redistribuicao" ? "Redistribuíd" : "Reclassificad") + (campo === "centro" ? "o" : "a")}
              </dt>
              <dd className="font-semibold text-gray-900">{atual}</dd>
            </dl>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
