"use client";

import { useMemo, useState } from "react";
import { CircleCheck } from "lucide-react";
import { OpcaoDasAcoes } from "@/components/ui/lista-de-acoes";

export type ControleApenasAtivas = { marcado: boolean; onMudar: (marcado: boolean) => void };

/**
 * A caixa "Apenas Ativas" dos Cadastros Gerais (11/10/2026): marcada, a tabela esconde os registros
 * inativos (nos cadastros sem a situação, como a Tabela de Estacas, os de vigência encerrada). Começa desmarcada, com o cadastro inteiro.
 */
export function useApenasAtivas<T>(itens: T[] | undefined, ativo: (t: T) => boolean) {
  const [marcado, setMarcado] = useState(false);
  const visiveis = useMemo(() => (marcado && itens ? itens.filter(ativo) : itens), [itens, marcado, ativo]);
  return { itens: visiveis, controle: { marcado, onMudar: setMarcado } satisfies ControleApenasAtivas };
}

/** A opção, na lista das ações da tela (18/12/2026: a chave de ligar e desligar), logo antes dos botões. */
export function CaixaApenasAtivas({ marcado, onMudar }: ControleApenasAtivas) {
  return <OpcaoDasAcoes icone={CircleCheck} rotulo="Apenas Ativas" marcada={marcado} onMudar={onMudar} />;
}

/** O registro está ativo: o campo Ativo/Ativa; sem ele, a vigência (a Tabela de Estacas) ainda não encerrada. */
export function registroAtivo(r: Record<string, unknown>) {
  if ("ativo" in r) return r.ativo !== false;
  const fim = r.vigenciaFim;
  if (typeof fim === "string" && fim) return fim >= new Date().toISOString().slice(0, 10);
  return true;
}
