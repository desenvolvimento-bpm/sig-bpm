"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";

/**
 * A navegação entre as competências nos modais dos extratos (08/12/2026, pedido do Adão): no centro do rodapé, "< Maio" abre o mesmo
 * extrato no mês anterior que abre, e "Julho >", no seguinte. Os meses sem valor (ou que não abrem) ficam de fora; sem um deles, o botão
 * some, e o outro fica no mesmo lugar.
 */

/** Um mês de uma tabela de resultados: o mês (1 a 12, ou AAAAMM no Realizado por Obra, cujos meses passam do exercício) e o rótulo (JUN/26). */
type MesDaTabela = { mes: number; rotulo: string };
/** Um dos botões: o nome do mês e o que ele abre (`dica`: o rótulo do mês, no title). */
export type PassoDoMes = { nome: string; dica: string; ir: () => void };
export type NavegacaoDosMeses = { anterior: PassoDoMes | null; proximo: PassoDoMes | null };

const NOMES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const anoDo = (m: MesDaTabela) => m.rotulo.split("/")[1] ?? "";

/** O nome do mês no botão ("Maio"); noutro ano que o do mês aberto, com o ano ("Dezembro/25"). */
function nomeDoMes(m: MesDaTabela, aberto: MesDaTabela) {
  const nome = NOMES[(m.mes > 12 ? m.mes % 100 : m.mes) - 1] ?? m.rotulo;
  return anoDo(m) && anoDo(m) !== anoDo(aberto) ? `${nome}/${anoDo(m)}` : nome;
}

/**
 * A navegação a partir do mês aberto: o mês anterior e o seguinte, na lista, que abrem (`abre`, pelo índice na lista). Sem o mês aberto
 * na lista, nenhuma.
 */
export function navegacaoEntre<M extends MesDaTabela>(meses: M[], aberto: M, abre: (i: number) => boolean, ir: (m: M) => void): NavegacaoDosMeses {
  const k = meses.findIndex((m) => m.mes === aberto.mes);
  if (k < 0) return { anterior: null, proximo: null };
  const passo = (i: number): PassoDoMes | null => (i < 0 ? null : { nome: nomeDoMes(meses[i], aberto), dica: meses[i].rotulo, ir: () => ir(meses[i]) });
  let antes = -1;
  for (let i = k - 1; i >= 0 && antes < 0; i--) if (abre(i)) antes = i;
  let depois = -1;
  for (let i = k + 1; i < meses.length && depois < 0; i++) if (abre(i)) depois = i;
  return { anterior: passo(antes), proximo: passo(depois) };
}

/** Os dois botões, no centro do rodapé; o que falta deixa o lugar dele vazio. */
export function BotoesDosMeses({ navegacao, rotulo = "o extrato" }: { navegacao?: NavegacaoDosMeses | null; rotulo?: string }) {
  if (!navegacao || (!navegacao.anterior && !navegacao.proximo)) return <span aria-hidden />;
  const { anterior, proximo } = navegacao;
  return (
    <div className="flex items-center justify-center gap-2">
      <Button
        type="button"
        variant="outline"
        className={`rounded-sm ${anterior ? "" : "invisible"}`}
        onClick={anterior?.ir}
        disabled={!anterior}
        title={anterior ? `Abrir ${rotulo} de ${anterior.dica}` : undefined}
      >
        <ChevronLeft />
        {anterior?.nome ?? "—"}
      </Button>
      <Button
        type="button"
        variant="outline"
        className={`rounded-sm ${proximo ? "" : "invisible"}`}
        onClick={proximo?.ir}
        disabled={!proximo}
        title={proximo ? `Abrir ${rotulo} de ${proximo.dica}` : undefined}
      >
        {proximo?.nome ?? "—"}
        <ChevronRight />
      </Button>
    </div>
  );
}

/**
 * O rodapé de um modal de extrato, preso embaixo (o DialogFooter): à esquerda e à direita, os botões do modal (o Exportar à direita, por
 * último), e a navegação dos meses no centro.
 */
export function RodapeComMeses({ esquerda, direita, navegacao, rotulo }: { esquerda?: ReactNode; direita?: ReactNode; navegacao?: NavegacaoDosMeses | null; rotulo?: string }) {
  return (
    <DialogFooter className="shrink-0 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center">
      <div className="flex justify-start">{esquerda}</div>
      <BotoesDosMeses navegacao={navegacao} rotulo={rotulo} />
      <div className="flex justify-end">{direita}</div>
    </DialogFooter>
  );
}
