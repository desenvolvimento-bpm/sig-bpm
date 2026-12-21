"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * A lista suspensa das ações (18/12/2026, pedido do Adão: "os botões de Ação devem ficar numa lista suspensa"), aberta pelo botão
 * Ações, no fim da barra do topo, no modelo do menu do usuário: a mesma largura, a mesma fonte em todos os itens, um ícone em cada
 * item, os campos de escolha com a mesma largura (na metade direita, como a Tela Inicial e o Tema) e as listas abrindo à esquerda do
 * item que as abre. Dentro dela, os botões viram itens da lista e as caixas de marcar, chaves deslizantes de ligado e desligado.
 * Os modais e os painéis abertos a partir dela voltam ao normal (DialogContent e SheetContent desligam o contexto).
 */
export const ListaDeAcoes = createContext(false);
export const useNaListaDeAcoes = () => useContext(ListaDeAcoes);

/** O item da lista, como os do menu do usuário: o que o botão (`Button`) ganha dentro dela, por cima das cores e do tamanho dele. */
export const ITEM_DA_LISTA =
  "h-auto min-h-7 w-full justify-start gap-1.5 rounded-md border-transparent bg-transparent px-1.5 py-1 text-left text-sm font-normal whitespace-normal text-popover-foreground shadow-none hover:bg-accent hover:text-accent-foreground [&>svg.lucide-chevron-down]:ml-auto [&>svg.lucide-chevron-down]:-rotate-90";

/** A caixa de um campo de escolha na lista (a lista, o botão que abre um modal, a data): na metade direita, todas com a mesma largura. */
export const CAIXA_DO_CAMPO =
  "flex h-6 w-full min-w-0 items-center justify-between gap-0.5 rounded-sm border border-gray-300 bg-white py-0 pr-1 pl-1.5 text-xs text-gray-700 shadow-none";

/**
 * Um campo de escolha na lista (o Exercício, o Até o Mês, a Comparação, a Venda, as datas da Auditoria), como as listas do menu do
 * usuário: o ícone e o nome à esquerda e o campo na metade direita.
 */
export function CampoDaLista({ icone: Icone, rotulo, dica, children }: { icone: LucideIcon; rotulo: string; dica?: string; children: ReactNode }) {
  return (
    <label title={dica} className="grid w-full grid-cols-2 items-center rounded-md px-1.5 py-1 text-sm font-normal text-popover-foreground">
      <span className="flex min-w-0 items-center gap-1.5 pr-2">
        <Icone className="size-4 shrink-0" />
        <span className="truncate">{rotulo}</span>
      </span>
      {children}
    </label>
  );
}

/**
 * A chave deslizante (18/12/2026), a do SIG (como a do Replicar aos Meses Posteriores): ligada, preta, com a bolinha à direita;
 * desligada, cinza, com a bolinha à esquerda — a posição diz o estado, não só a cor.
 */
export function ChaveLigaDesliga({
  ligada,
  onMudar,
  rotulo,
  desabilitada,
}: {
  ligada: boolean;
  onMudar: (ligada: boolean) => void;
  rotulo: string;
  desabilitada?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligada}
      aria-label={rotulo}
      title={`${rotulo}: ${ligada ? "ligado" : "desligado"}`}
      disabled={desabilitada}
      onClick={() => onMudar(!ligada)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-default disabled:opacity-50 ${ligada ? "bg-black" : "bg-gray-300"}`}
    >
      <span className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${ligada ? "translate-x-4" : "translate-x-0.5"}`} />
    </button>
  );
}

/**
 * Uma opção de ligar e desligar das ações da tela (18/12/2026, pedido do Adão: "os Check box também devem ir para a lista suspensa,
 * mas com chaves deslizantes de ligado / desligado"): na lista, o ícone e o nome à esquerda e a chave à direita, na largura do item;
 * fora dela, a caixa de marcar com o nome ao lado.
 */
export function OpcaoDasAcoes({
  icone: Icone,
  marcada,
  onMudar,
  rotulo,
  dica,
  desabilitada,
}: {
  icone: LucideIcon;
  marcada: boolean;
  onMudar: (marcada: boolean) => void;
  rotulo: string;
  dica?: string;
  desabilitada?: boolean;
}) {
  const naLista = useNaListaDeAcoes();
  // O rótulo envolve a chave: um clique no nome também a liga ou desliga.
  if (naLista)
    return (
      <label
        title={dica}
        className={`flex min-h-7 w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-popover-foreground hover:bg-accent hover:text-accent-foreground ${desabilitada ? "" : "cursor-pointer"}`}
      >
        <Icone className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{rotulo}</span>
        <ChaveLigaDesliga ligada={marcada} onMudar={onMudar} rotulo={rotulo} desabilitada={desabilitada} />
      </label>
    );
  return (
    <label title={dica} className={`flex items-center gap-2 text-sm text-gray-700 ${desabilitada ? "opacity-50" : "cursor-pointer"}`}>
      <input type="checkbox" checked={marcada} disabled={desabilitada} onChange={(e) => onMudar(e.target.checked)} className="size-4 accent-black" />
      {rotulo}
    </label>
  );
}
