"use client";

import { useMemo, useState } from "react";

import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { botaoPrimario } from "@/app/cenarios/components/CenarioDialog";
import { normal } from "@/app/contestacoes-de-gastos/components/ContasDeResultadoDialog";
import type { ProdutoDasContas } from "../services/reclassificacoesItemService";

/** Um produto das contas de origem, com a marca de selecionado na reclassificação. */
export type LinhaDoProduto = ProdutoDasContas & { marcado: boolean };

export const moeda = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** As colunas dos produtos (a lupa e a tabela dos selecionados do modal Reclassificação por Item). */
export const COLUNAS_DO_PRODUTO: Coluna<LinhaDoProduto>[] = [
  { chave: "codigo", rotulo: "Código", valor: (p) => p.codigo },
  { chave: "descricao", rotulo: "Descrição", valor: (p) => p.descricao || null },
  { chave: "itens", rotulo: "Itens", valor: (p) => p.itens, tipo: "numero", alinhamento: "direita" },
  { chave: "valor", rotulo: "Valor", valor: (p) => p.valor, texto: (p) => moeda(p.valor), tipo: "numero", alinhamento: "direita" },
  { chave: "competencias", rotulo: "Competências", valor: (p) => p.competencias || null },
  { chave: "origem", rotulo: "Lista", valor: (p) => p.origem || null },
];
const COLUNAS: Coluna<LinhaDoProduto>[] = [{ chave: "marcar", rotulo: "", semFiltro: true, classe: "w-10" }, ...COLUNAS_DO_PRODUTO];

/**
 * A linha do Total de uma tabela de produtos: os itens e o valor das linhas com os filtros, presa embaixo ao rolar; com filtro, quantos
 * de quantos. `antes`: as colunas antes do Código (a caixa de marcar); `depois`: as depois da Lista (o X de tirar).
 */
export function TotalDosProdutos({ linhas, de, antes = 0, depois = 0 }: { linhas: LinhaDoProduto[]; de: number; antes?: number; depois?: number }) {
  if (!linhas.length) return null;
  const celula = "sticky bottom-0 border-t border-gray-300 bg-gray-50 px-3 py-1.5";
  return (
    <tfoot>
      <tr className="font-bold text-gray-900">
        <td colSpan={antes + 2} className={celula}>
          Total{linhas.length !== de ? ` (${linhas.length.toLocaleString("pt-BR")} de ${de.toLocaleString("pt-BR")})` : ""}
        </td>
        <td className={`${celula} text-right`}>{linhas.reduce((s, p) => s + p.itens, 0).toLocaleString("pt-BR")}</td>
        <td className={`${celula} text-right whitespace-nowrap`}>{moeda(linhas.reduce((s, p) => s + p.valor, 0))}</td>
        <td colSpan={2 + depois} className={celula} />
      </tr>
    </tfoot>
  );
}

/**
 * A lupa dos Produtos do modal Reclassificação por Item (12/12/2026): os produtos dos itens das requisições e das notas fiscais
 * importadas nas contas contábeis das Contas da DRE de origem, com os itens, o valor, as competências e a lista de que vêm, os filtros
 * nos rótulos, a busca e o Total. Marque um ou mais (a caixa ou a linha; a caixa do rótulo marca todos os da tabela) e "Incluir
 * Marcados"; os já selecionados aparecem em cinza.
 */
export function ProdutosDialog({ linhas, onIncluir, onFechar }: { linhas: LinhaDoProduto[]; onIncluir: (codigos: string[]) => void; onFechar: () => void }) {
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set());
  const termos = normal(busca).split(/\s+/).filter(Boolean);
  const achados = useMemo(
    () => linhas.filter((p) => !termos.length || termos.every((t) => normal(`${p.codigo} ${p.descricao}`).includes(t))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- os termos saem da busca.
    [linhas, busca],
  );
  const tabela = useTabelaFiltravel(achados, COLUNAS);
  const marcaveis = tabela.filtradas.filter((p) => !p.marcado);
  const todosMarcados = marcaveis.length > 0 && marcaveis.every((p) => marcados.has(p.codigo));
  const alternar = (codigo: string) =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (novo.has(codigo)) novo.delete(codigo);
      else novo.add(codigo);
      return novo;
    });
  const alternarTodos = () =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      for (const p of marcaveis) {
        if (todosMarcados) novo.delete(p.codigo);
        else novo.add(p.codigo);
      }
      return novo;
    });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] w-[min(76rem,calc(100%_-_2rem))] max-w-none flex-col overflow-hidden rounded-sm sm:max-w-none">
        <DialogHeader>
          <DialogTitle>Produtos</DialogTitle>
          <DialogDescription>
            Marque os produtos (a caixa ou a linha; a caixa do rótulo marca todos os da tabela) e clique em “Incluir Marcados”. São os produtos dos
            itens das requisições e das notas fiscais importadas, de competências fechadas ou abertas, nas contas contábeis das Contas da DRE de origem.
          </DialogDescription>
        </DialogHeader>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Código ou descrição do produto" className="h-8 w-80 rounded-sm border-gray-300" autoComplete="off" />
          <p className="text-sm text-gray-700">
            {tabela.total.toLocaleString("pt-BR")} {plural(tabela.total, "produto", "produtos")}
            {tabela.total !== linhas.length ? ` de ${linhas.length.toLocaleString("pt-BR")}` : ""}
            {marcados.size ? ` · ${marcados.size.toLocaleString("pt-BR")} ${plural(marcados.size, "marcado", "marcados")}` : ""}
          </p>
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
          <table className="tabela-sig w-full border-collapse text-xs">
            {tabela.cabecalhoCom({
              marcar: (
                <input
                  type="checkbox"
                  aria-label="Marcar todos os produtos da tabela"
                  title="Marcar ou desmarcar todos os produtos da tabela (com os filtros) que podem ser incluídos"
                  checked={todosMarcados}
                  disabled={!marcaveis.length}
                  onChange={alternarTodos}
                  className="size-4 accent-black"
                />
              ),
            })}
            <tbody>
              {tabela.visiveis.length === 0 ? (
                <SemResultado colunas={COLUNAS.length} onLimpar={tabela.limpar} />
              ) : (
                tabela.visiveis.map((p) => {
                  const marcar = () => !p.marcado && alternar(p.codigo);
                  return (
                    <tr
                      key={p.codigo}
                      data-altera={p.marcado ? undefined : ""}
                      tabIndex={p.marcado ? undefined : 0}
                      onClick={marcar}
                      onKeyDown={(e) => (e.key === "Enter" ? marcar() : undefined)}
                      title={p.marcado ? "Este produto já está entre os selecionados" : "Marcar ou desmarcar este produto"}
                      className={`border-b border-gray-100 align-top ${p.marcado ? "text-gray-400" : "cursor-pointer hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"}`}
                    >
                      <td className="w-10 px-3 py-1.5">
                        <input
                          type="checkbox"
                          aria-label={`Marcar ${p.codigo}`}
                          checked={p.marcado || marcados.has(p.codigo)}
                          disabled={p.marcado}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => alternar(p.codigo)}
                          className="size-4 accent-black"
                        />
                      </td>
                      <td className="px-3 py-1.5 font-medium whitespace-nowrap">{p.codigo}</td>
                      <td className="px-3 py-1.5">{p.descricao || "—"}</td>
                      <td className="px-3 py-1.5 text-right">{p.itens.toLocaleString("pt-BR")}</td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">{moeda(p.valor)}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{p.competencias || "—"}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{p.origem || "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <TotalDosProdutos linhas={tabela.filtradas} de={linhas.length} antes={1} />
          </table>
        </div>
        <DialogFooter className="shrink-0">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Fechar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!marcados.size} onClick={() => onIncluir(linhas.filter((p) => marcados.has(p.codigo)).map((p) => p.codigo))}>
            Incluir Marcados
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
