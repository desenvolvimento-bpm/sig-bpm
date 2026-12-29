"use client";

import { useMemo, useState } from "react";

import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { normal } from "@/app/contestacoes-de-gastos/components/ContasDeResultadoDialog";
import type { FornecedorDaCombinacao } from "@/app/cadastros-gerais/services/redistribuicoesService";

/** Um fornecedor da combinação, com a marca de selecionado na redistribuição. */
export type LinhaDoFornecedor = FornecedorDaCombinacao & { marcado: boolean };

export const moeda = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** As colunas dos fornecedores (a lupa e a tabela dos selecionados do modal Redistribuição de Gastos). */
export const COLUNAS_DO_FORNECEDOR: Coluna<LinhaDoFornecedor>[] = [
  { chave: "fornecedor", rotulo: "Fornecedor", valor: (f) => f.fornecedor },
  { chave: "movimentos", rotulo: "Movimentos", valor: (f) => f.movimentos, tipo: "numero", alinhamento: "direita" },
  { chave: "valor", rotulo: "Valor", valor: (f) => f.valor, texto: (f) => moeda(f.valor), tipo: "numero", alinhamento: "direita" },
  { chave: "competencias", rotulo: "Competências", valor: (f) => f.competencias || null },
];
const COLUNAS: Coluna<LinhaDoFornecedor>[] = [{ chave: "marcar", rotulo: "", semFiltro: true, classe: "w-10" }, ...COLUNAS_DO_FORNECEDOR];

/**
 * A linha do Total Realizado de uma tabela de fornecedores (11/12/2026, pedido do Adão): os movimentos e o valor das linhas com os
 * filtros, presa embaixo ao rolar; com filtro, quantos de quantos. `antes`: as colunas antes do Fornecedor (a caixa de marcar);
 * `depois`: as depois das Competências (o X de tirar).
 */
export function TotalRealizado({ linhas, de, antes = 0, depois = 0 }: { linhas: LinhaDoFornecedor[]; de: number; antes?: number; depois?: number }) {
  if (!linhas.length) return null;
  const celula = "sticky bottom-0 border-t border-gray-300 bg-gray-50 px-3 py-1.5";
  return (
    <tfoot>
      <tr className="font-bold text-gray-900">
        <td colSpan={antes + 1} className={celula}>
          Total Realizado{linhas.length !== de ? ` (${linhas.length.toLocaleString("pt-BR")} de ${de.toLocaleString("pt-BR")})` : ""}
        </td>
        <td className={`${celula} text-right`}>{linhas.reduce((s, f) => s + f.movimentos, 0).toLocaleString("pt-BR")}</td>
        <td className={`${celula} text-right whitespace-nowrap`}>{moeda(linhas.reduce((s, f) => s + f.valor, 0))}</td>
        <td colSpan={1 + depois} className={celula} />
      </tr>
    </tfoot>
  );
}

/**
 * A lupa dos Fornecedores do modal Redistribuição de Gastos (11/12/2026, pedido do Adão; como a das Contas da DRE): os fornecedores
 * com movimentos em qualquer das contas escolhidas, com os filtros nos rótulos, a busca e o Total Realizado. Marque um ou mais (a
 * caixa ou a linha; a caixa do rótulo marca todos os da tabela) e "Incluir Marcados"; os já selecionados aparecem em cinza.
 */
export function FornecedoresDialog({ linhas, onIncluir, onFechar }: { linhas: LinhaDoFornecedor[]; onIncluir: (fornecedores: string[]) => void; onFechar: () => void }) {
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set());
  const termos = normal(busca).split(/\s+/).filter(Boolean);
  const achados = useMemo(
    () => linhas.filter((f) => !termos.length || termos.every((t) => normal(f.fornecedor).includes(t))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- os termos saem da busca.
    [linhas, busca],
  );
  const tabela = useTabelaFiltravel(achados, COLUNAS);
  const marcaveis = tabela.filtradas.filter((f) => !f.marcado);
  const todosMarcados = marcaveis.length > 0 && marcaveis.every((f) => marcados.has(f.fornecedor));
  const alternar = (f: string) =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (novo.has(f)) novo.delete(f);
      else novo.add(f);
      return novo;
    });
  const alternarTodos = () =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      for (const f of marcaveis) {
        if (todosMarcados) novo.delete(f.fornecedor);
        else novo.add(f.fornecedor);
      }
      return novo;
    });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] w-[min(72rem,calc(100%_-_2rem))] max-w-none flex-col overflow-hidden rounded-sm sm:max-w-none">
        <DialogHeader>
          <DialogTitle descricao="Os fornecedores com movimentos em qualquer das Contas da DRE escolhidas, nos departamentos marcados, em competências fechadas ou abertas. Marque os fornecedores (a caixa ou a linha; a caixa do rótulo marca todos os da tabela) e clique em Incluir Marcados; os já selecionados aparecem em cinza.">
            Fornecedores
          </DialogTitle>
        </DialogHeader>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome do fornecedor" className="h-8 w-80 rounded-sm border-gray-300" autoComplete="off" />
          <p className="text-sm text-gray-700">
            {tabela.total.toLocaleString("pt-BR")} {plural(tabela.total, "fornecedor", "fornecedores")}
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
                  aria-label="Marcar todos os fornecedores da tabela"
                  title="Marcar ou desmarcar todos os fornecedores da tabela (com os filtros) que podem ser incluídos"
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
                tabela.visiveis.map((f) => {
                  const marcar = () => !f.marcado && alternar(f.fornecedor);
                  return (
                    <tr
                      key={f.fornecedor}
                      data-altera={f.marcado ? undefined : ""}
                      tabIndex={f.marcado ? undefined : 0}
                      onClick={marcar}
                      onKeyDown={(e) => (e.key === "Enter" ? marcar() : undefined)}
                      title={f.marcado ? "Este fornecedor já está entre os selecionados" : "Marcar ou desmarcar este fornecedor"}
                      className={`border-b border-gray-100 align-top ${f.marcado ? "text-gray-400" : "cursor-pointer hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"}`}
                    >
                      <td className="w-10 px-3 py-1.5">
                        <input
                          type="checkbox"
                          aria-label={`Marcar ${f.fornecedor}`}
                          checked={f.marcado || marcados.has(f.fornecedor)}
                          disabled={f.marcado}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => alternar(f.fornecedor)}
                          className="size-4 accent-black"
                        />
                      </td>
                      <td className="px-3 py-1.5">{f.fornecedor}</td>
                      <td className="px-3 py-1.5 text-right">{f.movimentos.toLocaleString("pt-BR")}</td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">{moeda(f.valor)}</td>
                      <td className="px-3 py-1.5">{f.competencias || "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <TotalRealizado linhas={tabela.filtradas} de={linhas.length} antes={1} />
          </table>
        </div>
        <DialogFooter className="shrink-0">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Fechar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!marcados.size} onClick={() => onIncluir(linhas.filter((f) => marcados.has(f.fornecedor)).map((f) => f.fornecedor))}>
            Incluir Marcados
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
