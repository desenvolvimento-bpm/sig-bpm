"use client";

import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { ArrowUp, CalendarCheck, Eraser, type LucideIcon } from "lucide-react";

import { COM_VOLTAR_AO_TOPO, useTelaRolada, voltarAoTopo } from "@/components/layout/VoltarAoTopo";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { BarraDeIcones } from "@/components/ui/barra-de-icones";

/** Um botão da barra: só o ícone, com o nome na dica. */
export type AcaoDaBarra = { icone: LucideIcon; nome: string; dica?: string; desabilitado?: boolean; onClicar: () => void };

const BOTAO =
  "inline-flex size-7 items-center justify-center rounded-sm text-gray-700 hover:bg-gray-100 hover:text-gray-900 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-transparent";
const SEPARADOR = <span aria-hidden className="mx-1 h-5 w-px bg-gray-200" />;

/**
 * O contorno das barras suspensas das tabelas (18/12/2026, pedido do Adão: "no mesmo modelo visual das barras suspensas dos REs e
 * Apresentações"): uma barra branca, no centro, acima da tabela e flutuando sobre ela ao rolar (DestaqueFlutuante `centralizada`), com
 * o Voltar ao Topo como um botão a mais no fim, com a tela rolada (o flutuante some: COM_VOLTAR_AO_TOPO).
 */
function BarraSuspensa({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const rolada = useTelaRolada();
  return (
    <div role="toolbar" aria-label={rotulo} {...{ [COM_VOLTAR_AO_TOPO]: "" }} className="mx-auto flex w-fit max-w-full flex-wrap items-center gap-0.5 rounded-sm border border-gray-200 bg-white px-2 py-1 text-sm shadow-sm">
      {children}
      {rolada ? (
        <>
          {SEPARADOR}
          <button type="button" className={BOTAO} title="Voltar ao topo da tela" aria-label="Voltar ao topo" onClick={voltarAoTopo}>
            <ArrowUp className="size-4" />
          </button>
        </>
      ) : null}
    </div>
  );
}

/**
 * A barra da marcação das tabelas (18/12/2026, pedido do Adão; antes, um card de destaque com o nome da tabela e os botões com nome):
 * o texto dos valores marcados ("0 valores marcados · 1 premissa × 0 meses"), um separador, Marcar Todos os Meses e Limpar Seleção e,
 * em cada grupo seguinte, depois de outro separador, os botões da tabela (Reajustar Marcados, Replicar Referências…), só com os
 * ícones, como os do menu da edição dos slides. O nome da tabela vai para o rótulo dela.
 */
export function BarraDaMarcacao({
  texto,
  todosOsMeses,
  onMeses,
  temMarcacao,
  onLimpar,
  grupos = [],
}: {
  texto: ReactNode;
  todosOsMeses: boolean;
  onMeses: () => void;
  /** Alguma linha ou algum mês marcado: o Limpar Seleção vale. */
  temMarcacao: boolean;
  onLimpar: () => void;
  grupos?: AcaoDaBarra[][];
}) {
  return (
    <BarraSuspensa rotulo="Marcação da tabela">
      <span className="px-1 whitespace-nowrap text-gray-700">{texto}</span>
      {SEPARADOR}
      <button
        type="button"
        className={`${BOTAO} ${todosOsMeses ? "bg-gray-200 text-gray-900" : ""}`}
        aria-pressed={todosOsMeses}
        title={todosOsMeses ? "Desmarcar os Meses" : "Marcar Todos os Meses"}
        aria-label={todosOsMeses ? "Desmarcar os Meses" : "Marcar Todos os Meses"}
        onClick={onMeses}
      >
        <CalendarCheck className="size-4" />
      </button>
      <button type="button" className={BOTAO} disabled={!temMarcacao} title="Limpar Seleção" aria-label="Limpar Seleção" onClick={onLimpar}>
        <Eraser className="size-4" />
      </button>
      {grupos
        .filter((g) => g.length)
        .map((g, k) => (
          <Fragment key={k}>
            {SEPARADOR}
            {g.map((a) => (
              <button key={a.nome} type="button" className={BOTAO} disabled={a.desabilitado} title={a.dica ? `${a.nome}: ${a.dica}` : a.nome} aria-label={a.nome} onClick={a.onClicar}>
                <a.icone className="size-4" />
              </button>
            ))}
          </Fragment>
        ))}
    </BarraSuspensa>
  );
}

/**
 * A barra de uma tabela (18/12/2026, pedido do Adão: os cards de destaque sobre as tabelas no modelo da barra da marcação): o texto (a
 * contagem das linhas), um separador e as funções da tabela só com os ícones (os botões ganham o modo da barra, BarraDeIcones, com o
 * nome na dica), o Exportar por último, depois de outro separador. O nome da tabela vai para o rótulo dela (NomeDaTabela).
 */
export function BarraDaTabela({ texto, children, rotulo = "Funções da tabela" }: { texto?: ReactNode; children?: ReactNode; rotulo?: string }) {
  const itens = Children.toArray(children);
  return (
    <BarraSuspensa rotulo={rotulo}>
      {texto ? <span className="px-1 whitespace-nowrap text-gray-700">{texto}</span> : null}
      {texto && itens.length ? SEPARADOR : null}
      <BarraDeIcones.Provider value={true}>
        {itens.map((item, k) => (
          <Fragment key={k}>
            {k > 0 && isValidElement(item) && item.type === ExportarTabela ? SEPARADOR : null}
            {item}
          </Fragment>
        ))}
      </BarraDeIcones.Provider>
    </BarraSuspensa>
  );
}
