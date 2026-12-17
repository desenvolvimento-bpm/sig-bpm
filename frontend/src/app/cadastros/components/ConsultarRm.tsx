"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { DatabaseZap, Pencil, Plus, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable } from "@/components/shared/DataTable";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { exercicioDaRota } from "@/lib/exercicioDaRota";
import { plural } from "@/lib/texto";

import { edicaoService, mensagemDeErro, type DiferencaDoRm, type TipoDaDiferenca } from "../services/edicaoService";
import { EditarRegistroDialog } from "./EditarRegistroDialog";

/** O que cada tipo de diferença diz na tabela. */
const ROTULO_DO_TIPO: Record<TipoDaDiferenca, string> = {
  FORA_DO_SIG: "Falta no SIG",
  SEM_CODIGO: "Sem Código",
  DIFERENTE: "Diferente",
  FORA_DO_RM: "Falta no RM",
};

type Entidade = "centros-custo" | "contas-resultado";

const TEXTOS: Record<Entidade, { cadastro: string; chave: string; nome: string; registros: [string, string]; comparados: [string, string] }> = {
  "centros-custo": { cadastro: "Centros de Custo", chave: "Código RM", nome: "Nome", registros: ["centro", "centros"], comparados: ["comparado", "comparados"] },
  "contas-resultado": { cadastro: "Contas de Resultado", chave: "Reduzido", nome: "Descrição", registros: ["conta", "contas"], comparados: ["comparada", "comparadas"] },
};

const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * O Consultar RM (15/12/2026, pedido do Adão): nas abas Centros de Custo e Contas de Resultado dos Cadastros Gerais, o botão
 * abre o modal com as diferenças entre o cadastro do exercício e o do TOTVS RM, uma linha por registro; o lápis (ou o + do que falta
 * no SIG) abre a edição com os valores do RM destacados, para conferir e gravar. Depois de gravar, a consulta se refaz.
 */
export function ConsultarRm({ entidade }: { entidade: Entidade }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className="rounded-sm" onClick={() => setAberto(true)}>
        <DatabaseZap className="size-4" />
        Consultar RM
      </Button>
      {aberto ? <DiferencasDoRm entidade={entidade} onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function DiferencasDoRm({ entidade, onFechar }: { entidade: Entidade; onFechar: () => void }) {
  const t = TEXTOS[entidade];
  const exercicio = exercicioDaRota(usePathname());
  // Sem guardar entre as aberturas: cada Consultar RM lê o RM de novo (gcTime 0); gravar uma edição (que invalida tudo) também.
  const consulta = useQuery({
    queryKey: ["consulta-rm", entidade, exercicio],
    queryFn: () => edicaoService.consultarRm(entidade),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const [editando, setEditando] = useState<DiferencaDoRm | null>(null);

  const colunas = useMemo<Coluna<DiferencaDoRm>[]>(
    () => [
      { chave: "chave", rotulo: t.chave, valor: (d) => d.chave },
      { chave: "nome", rotulo: t.nome, valor: (d) => d.nome },
      { chave: "tipo", rotulo: "Diferença", valor: (d) => ROTULO_DO_TIPO[d.tipo] },
      { chave: "campo", rotulo: "Campo", valor: (d) => d.campos.map((c) => c.rotulo).join(", ") || "—" },
      { chave: "sig", rotulo: "No SIG", valor: (d) => d.campos.map((c) => c.sig).join(" · ") || "—" },
      { chave: "rm", rotulo: "No RM", valor: (d) => d.campos.map((c) => c.rm).join(" · ") || "—" },
      { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" },
    ],
    [t],
  );
  const tabela = useTabelaFiltravel(consulta.data?.diferencas, colunas);
  const d = consulta.data;

  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-7xl">
        <DialogHeader>
          <DialogTitle>Diferenças entre o SIG e o RM: {t.cadastro}</DialogTitle>
          <DialogDescription>
            O cadastro do {exercicio ? `Exercício ${exercicio}` : "exercício"} comparado com o do TOTVS RM, que é só lido. O{" "}
            <Pencil className="inline size-3.5" /> (ou o{" "}
            <Plus className="inline size-3.5" />, no que falta no SIG) abre a edição com os valores do RM destacados, para conferir e gravar.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-700">
          <p>
            {consulta.isFetching
              ? `Consultando o TOTVS RM… (${entidade === "centros-custo" ? "alguns segundos" : "o plano de contas inteiro: até um minuto"})`
              : d
                ? `Consulta de ${hora(d.consultadoEm)} (sentença ${d.sentenca}): ${d.comparadosDoRm} ${plural(d.comparadosDoRm, t.registros[0], t.registros[1])} do RM ${plural(d.comparadosDoRm, t.comparados[0], t.comparados[1])}${
                    entidade === "centros-custo" ? " (os da coligada do SIG, sem os de obra)" : " (as do grupo 3)"
                  } com ${d.noSig} do SIG; ${d.diferencas.length} ${plural(d.diferencas.length, "diferença", "diferenças")}.`
                : null}
          </p>
          <Button type="button" variant="outline" size="sm" className="rounded-sm" disabled={consulta.isFetching} onClick={() => void consulta.refetch()}>
            <RefreshCw className={`size-4 ${consulta.isFetching ? "animate-spin" : ""}`} />
            Consultar de Novo
          </Button>
        </div>

        {consulta.isError ? (
          <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-2.5 text-sm text-gray-700">
            <p className="font-medium text-gray-900">A consulta ao RM falhou.</p>
            <p>{mensagemDeErro(consulta.error, "Não foi possível consultar o TOTVS RM.")}</p>
          </div>
        ) : (
          <DataTable<DiferencaDoRm>
            data={tabela.visiveis}
            cabecalho={tabela.cabecalho}
            filtrosAtivos={tabela.ativos}
            onLimparFiltros={tabela.limpar}
            isLoading={consulta.isPending}
            emptyMessage={`Nenhuma diferença: os ${t.cadastro} do SIG e do RM estão iguais.`}
            emptyHint="Os registros de obra (centros 1.98 e 1.99) e os só da controladoria não se comparam."
            columns={[t.chave, t.nome, "Diferença", "Campo", "No SIG", "No RM", ""]}
            renderRow={(item) => (
              <tr key={`${item.tipo}|${item.chave}|${item.id ?? ""}`} className="border-b border-gray-100 align-top hover:bg-gray-50">
                <td className="px-3 py-2.5 text-sm font-medium whitespace-nowrap text-gray-900">{item.chave}</td>
                <td className="px-3 py-2.5 text-sm text-gray-900">
                  <div className="break-words" title={item.nome}>
                    {item.nome}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-sm whitespace-nowrap text-gray-600">{ROTULO_DO_TIPO[item.tipo]}</td>
                <td className="px-3 py-2.5 text-sm whitespace-nowrap text-gray-600">{linhas(item, (c) => c.rotulo)}</td>
                <td className="px-3 py-2.5 text-sm text-gray-600">{linhas(item, (c) => c.sig)}</td>
                <td className="px-3 py-2.5 text-sm text-gray-900">{linhas(item, (c) => c.rm)}</td>
                <td className="w-12 px-2 py-2.5">
                  <button
                    type="button"
                    onClick={() => setEditando(item)}
                    title={item.id ? (item.tipo === "FORA_DO_RM" ? "Editar" : "Editar com os dados do RM") : "Incluir com os dados do RM"}
                    className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900"
                  >
                    {item.id ? <Pencil className="size-4" /> : <Plus className="size-4" />}
                  </button>
                </td>
              </tr>
            )}
          />
        )}

        {editando ? (
          <EditarRegistroDialog
            entidade={entidade}
            id={editando.id}
            sugeridos={editando.sugeridos}
            origemDosSugeridos={d ? `consulta de ${hora(d.consultadoEm)}` : undefined}
            onFechar={() => setEditando(null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Os campos da diferença, um por linha (sem campos, o traço). Inteiros e numa linha só, sem corte: as colunas Campo, No SIG e No RM
 * ficam alinhadas campo a campo (um valor quebrado desalinharia as linhas das outras colunas).
 */
function linhas(item: DiferencaDoRm, valor: (c: DiferencaDoRm["campos"][number]) => string) {
  if (!item.campos.length) return <span className="text-gray-400">—</span>;
  return (
    <div className="space-y-0.5">
      {item.campos.map((c) => (
        <div key={c.campo} className="whitespace-nowrap" title={valor(c)}>
          {valor(c)}
        </div>
      ))}
    </div>
  );
}
