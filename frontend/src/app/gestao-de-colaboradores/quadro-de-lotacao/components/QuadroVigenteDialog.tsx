"use client";

import { useMemo, useState } from "react";

import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";
import { normal } from "@/app/contestacoes-de-gastos/components/ContasDeResultadoDialog";

import type { ColaboradorVigente } from "../../services/quadroService";
import { ROTULO_DO_TIPO } from "../../services/tiposDoColaborador";
import { rotuloDoMes } from "./CabecalhoDoQuadro";

/** As colunas do Lançamento Inicial (Cadastros Auxiliares / Colaboradores): a Unidade, o Tipo, a Matrícula, o Cargo e o Centro de Custo. */
const COLUNAS: Coluna<ColaboradorVigente>[] = [
  { chave: "unidade", rotulo: "Unidade", valor: (c) => c.unidade },
  { chave: "vinculo", rotulo: "Tipo", valor: (c) => ROTULO_DO_TIPO[c.vinculo] },
  { chave: "matricula", rotulo: "Matrícula", valor: (c) => (c.matricula === null ? null : String(c.matricula)), classe: "w-28" },
  { chave: "funcao", rotulo: "Cargo", valor: (c) => c.funcao },
  { chave: "centroCusto", rotulo: "Centro de Custo", valor: (c) => c.centroCusto },
];

/**
 * O Quadro de Lotação vigente (10/12/2026, pedido do Adão: a lupa da Matrícula no modal Nova Movimentação): os colaboradores no fim da
 * competência — o Lançamento Inicial com as movimentações aprovadas —, com as colunas do Lançamento Inicial. Clicar num colaborador o
 * escolhe (a matrícula, que traz o centro de custo, o tipo e o cargo); o sem matrícula não se escolhe. A busca acha por qualquer termo;
 * os rótulos ordenam e filtram.
 */
export function QuadroVigenteDialog({
  anoMes,
  colaboradores,
  onEscolher,
  onFechar,
}: {
  anoMes: string;
  colaboradores: ColaboradorVigente[];
  onEscolher: (c: ColaboradorVigente) => void;
  onFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const termos = normal(busca).split(/\s+/).filter(Boolean);
  const achados = useMemo(
    () =>
      colaboradores.filter(
        (c) => !termos.length || termos.every((t) => normal(`${c.matricula ?? ""} ${c.unidade ?? ""} ${ROTULO_DO_TIPO[c.vinculo]} ${c.funcao} ${c.centroCusto}`).includes(t)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- os termos saem da busca.
    [colaboradores, busca],
  );
  const tabela = useTabelaFiltravel<ColaboradorVigente>(achados, COLUNAS);
  const escolher = (c: ColaboradorVigente) => (c.matricula !== null ? onEscolher(c) : undefined);
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] w-[min(72rem,calc(100%_-_2rem))] max-w-none flex-col overflow-hidden rounded-sm sm:max-w-none">
        <DialogHeader>
          <DialogTitle descricao="Os colaboradores no fim do mês: o Lançamento Inicial com as movimentações aprovadas. Clique num colaborador para escolher a matrícula dele; a busca acha por qualquer termo.">
            Quadro de Lotação Vigente
          </DialogTitle>
          <DialogDescription>Fim de {rotuloDoMes(anoMes)}</DialogDescription>
        </DialogHeader>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Matrícula, cargo ou centro de custo" className="h-8 w-80 rounded-sm border-gray-300" autoComplete="off" />
          <p className="text-sm text-gray-700">
            {tabela.total.toLocaleString("pt-BR")} {plural(tabela.total, "colaborador", "colaboradores")}
            {tabela.total !== colaboradores.length ? ` de ${colaboradores.length.toLocaleString("pt-BR")}` : ""}
          </p>
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
          <table className="tabela-sig w-full border-collapse text-xs">
            {tabela.cabecalho}
            <tbody>
              {tabela.visiveis.length === 0 ? (
                <SemResultado colunas={COLUNAS.length} onLimpar={tabela.limpar} />
              ) : (
                tabela.visiveis.map((c, k) => (
                  <tr
                    key={`${c.matricula ?? "sem"}-${k}`}
                    data-altera=""
                    tabIndex={c.matricula !== null ? 0 : -1}
                    onClick={() => escolher(c)}
                    onKeyDown={(e) => (e.key === "Enter" ? escolher(c) : undefined)}
                    title={c.matricula !== null ? "Escolher este colaborador" : "Sem matrícula: não se escolhe"}
                    className={`border-b border-gray-100 align-top ${c.matricula !== null ? "cursor-pointer hover:bg-gray-100 focus:bg-gray-100 focus:outline-none" : "text-gray-400"}`}
                  >
                    {COLUNAS.map((col) => (
                      <td key={col.chave} className="px-3 py-1.5">
                        {col.valor?.(c) ?? <span className="text-gray-400">—</span>}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <DialogFooter className="shrink-0">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
