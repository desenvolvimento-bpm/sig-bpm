"use client";

import { Fragment, useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Search } from "lucide-react";

import { CampoBusca } from "@/components/shared/Filtros";

/** Um item da lista da lupa: um centro de custo (ou grupo de centros) ou uma linha. */
export type ItemDaLupa = {
  chave: string;
  nome: string;
  /** O grupo do item (a unidade das linhas): o rótulo dele vem antes dos itens do grupo. */
  grupo?: string;
  /** À direita do nome, menor e em cinza (o total do exercício, "Inativa"). */
  detalhe?: ReactNode;
  /** O asterisco depois do nome (os grupos de centros com destinos diferentes na DRE). */
  alerta?: boolean;
  /** Em negrito (os agrupadores S/ Centro de Custo). */
  negrito?: boolean;
  /** A dica do item (sem ela, o nome). */
  dica?: string;
  /** O que a busca procura além do nome (os códigos e os nomes dos centros de um grupo). */
  textoDaBusca?: string;
};

/**
 * A lupa da lista de centros de custo ou de linhas (11/12/2026, pedido do Adão: "mude a lista suspensa de centros de custo e linhas para
 * antes do nome nas barras de ações"): no lugar da lista à esquerda da tabela, o botão antes do nome do escolhido abre, sobre a barra e a
 * tabela, a busca e a lista (com os grupos, quando há); escolher um item fecha a lista. Do tamanho dos botões dos níveis e dos meses.
 */
export function ListaNaLupa({
  itens,
  escolhido,
  onEscolher,
  rotulo,
  placeholder,
  vazio,
}: {
  itens: ItemDaLupa[];
  escolhido: string | null;
  onEscolher: (chave: string) => void;
  /** O nome do botão e da lista ("Pesquisar centro de custo", "Pesquisar linha"). */
  rotulo: string;
  placeholder: string;
  /** O texto da busca sem resultado. */
  vazio: string;
}) {
  const [aberta, setAberta] = useState(false);
  const [busca, setBusca] = useState("");
  const t = busca.trim().toLocaleLowerCase("pt-BR");
  const filtrados = itens.filter((i) => !t || `${i.nome} ${i.textoDaBusca ?? ""}`.toLocaleLowerCase("pt-BR").includes(t));
  return (
    <Popover.Root
      open={aberta}
      onOpenChange={(abrir) => {
        setAberta(abrir);
        if (abrir) setBusca("");
      }}
    >
      <Popover.Trigger
        aria-label={rotulo}
        title={rotulo}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-sm border border-black/30 bg-white text-gray-800 hover:bg-gray-100"
      >
        <Search className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={4} align="start" className="z-50">
          <Popover.Popup className="w-96 rounded-sm border border-gray-200 bg-white text-gray-900 normal-case shadow-lg outline-none">
            <div className="border-b border-gray-200 p-2">
              <CampoBusca rotulo={rotulo} valor={busca} onMudar={setBusca} placeholder={placeholder} largura="w-full" />
            </div>
            <ul className="max-h-[60vh] overflow-y-auto py-1 text-left font-normal tracking-normal" aria-label={rotulo}>
              {filtrados.map((i, k) => {
                const atual = i.chave === escolhido;
                const novoGrupo = i.grupo && i.grupo !== filtrados[k - 1]?.grupo;
                return (
                  <Fragment key={i.chave}>
                    {novoGrupo ? <li className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-gray-500 uppercase">{i.grupo}</li> : null}
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          onEscolher(i.chave);
                          setAberta(false);
                        }}
                        aria-current={atual ? "true" : undefined}
                        title={i.dica ?? i.nome}
                        className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left text-sm ${i.negrito ? "font-bold" : ""} ${atual ? "bg-black text-white" : "text-gray-800 hover:bg-gray-100"}`}
                      >
                        <span className="min-w-0 truncate">
                          {i.nome}
                          {i.alerta ? <span className={atual ? "text-yellow-300" : "text-red-700"}> *</span> : null}
                        </span>
                        {i.detalhe ? <span className={`shrink-0 text-xs ${atual ? "text-white/80" : "text-gray-500"}`}>{i.detalhe}</span> : null}
                      </button>
                    </li>
                  </Fragment>
                );
              })}
              {filtrados.length === 0 ? <li className="px-3 py-2 text-sm text-gray-500">{vazio}</li> : null}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A barra com a lupa e o nome do escolhido, enquanto a tabela dele carrega ou quando ela não abre (para trocar de item). */
export function BarraComLupa({ lupa, nome }: { lupa: ReactNode; nome: string }) {
  return (
    <div className="flex items-center gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm">
      {lupa}
      <span className="font-bold tracking-wide text-gray-900 uppercase">{nome}</span>
    </div>
  );
}
