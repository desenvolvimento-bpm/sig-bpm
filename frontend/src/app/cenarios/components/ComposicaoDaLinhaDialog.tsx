"use client";

import { useQuery } from "@tanstack/react-query";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExportarDoModal, type TabelaDoModal } from "@/components/shared/ExportarDoModal";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { cenariosService, type ComposicaoDaLinha } from "../services/cenariosService";

const reais = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const numero = (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

/** A tabela da composição no Exportar do modal: as colunas da tela e a linha do total. */
function tabelaDaComposicao(d: ComposicaoDaLinha, varios: boolean): TabelaDoModal {
  const texto = (t: string | null) => ({ texto: t ?? "—", numero: null });
  return {
    nome: "Composição",
    colunas: [
      { rotulo: "Passo", tipo: "texto" },
      ...(varios ? [{ rotulo: "Item", tipo: "texto" as const }] : []),
      { rotulo: "Origem", tipo: "texto" },
      { rotulo: "Regra ou Base", tipo: "texto" },
      { rotulo: "Valor (R$)", tipo: "moeda" },
    ],
    linhas: d.linhas.map((x) => [texto(x.rotuloDoPasso), ...(varios ? [texto(x.item)] : []), texto(x.origem), texto(x.regra), { texto: "", numero: x.valor }]),
    total: [{ texto: "Total", numero: null }, ...(varios ? [texto("")] : []), texto(""), texto(""), { texto: "", numero: d.total }],
  };
}

/**
 * A Composição do Valor (07/12/2026, pedido do Adão): no clique num valor da aba Linhas dos Resultados dos cenários analíticos, as partes que
 * o formaram — a premissa da linha, cada grupo de centros de custo e investimento (com a regra que o dividiu entre as linhas: a do centro
 * de custo, a da conta, a receita das linhas ou o volume da unidade) e o ajuste à DRE gravada (os reajustes e as alterações ainda sem
 * Recalcular). Num total, as partes dos itens dele, com o sinal de cada um. O Exportar, no canto de baixo, à direita, baixa a tabela.
 */
export function ComposicaoDaLinhaDialog({
  id,
  linhaId,
  nomeDaLinha,
  mes,
  rotuloDoMes,
  codigo,
  descricao,
  onFechar,
}: {
  id: string;
  linhaId: string;
  nomeDaLinha: string;
  mes: number;
  rotuloDoMes: string;
  codigo: string;
  descricao: string;
  onFechar: () => void;
}) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "resultados", "linhas", linhaId, "composicao", mes, codigo], queryFn: () => cenariosService.composicaoDaLinha(id, linhaId, mes, codigo) });
  const d = consulta.data;
  const varios = !!d && new Set(d.linhas.map((x) => x.codigoDoItem)).size > 1;
  const titulo = `Composição do Valor: ${nomeDaLinha} · ${descricao} · ${rotuloDoMes}`;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            As partes que formaram o valor: o que as Premissas dão à linha, cada grupo de centros de custo e investimento, com a regra que o
            dividiu entre as linhas da unidade (a do centro de custo, a da conta, a receita das linhas ou o volume da unidade), e o ajuste à DRE
            gravada do cenário.{varios ? " Num total, as partes dos itens dele, com o sinal de cada um." : ""}
          </DialogDescription>
        </DialogHeader>
        {consulta.isError ? (
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar a composição.")}</p>
        ) : consulta.isPending || !d ? (
          <div className="h-48 animate-pulse rounded-sm bg-gray-100" />
        ) : (
          <>
            <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-gray-700">
              <span>
                Total: <span className="font-semibold text-gray-900">{reais(d.total)}</span>
              </span>
              {Math.abs(d.total - d.valor) >= 0.05 ? <span>O valor da tabela é {reais(d.valor)}, com cada item arredondado nos centavos.</span> : null}
            </div>
            <div className="max-h-[60vh] overflow-auto rounded-sm border border-gray-200 bg-white [--topo-tabela:0px]">
              <table className="tabela-sig w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="px-3 text-left text-xs font-bold">Passo</th>
                    {varios ? <th className="px-3 text-left text-xs font-bold">Item</th> : null}
                    <th className="px-3 text-left text-xs font-bold">Origem</th>
                    <th className="px-3 text-left text-xs font-bold">Regra ou Base</th>
                    <th className="px-3 text-right text-xs font-bold">Valor (R$)</th>
                  </tr>
                </thead>
                <tbody>
                  {d.linhas.map((x, k) => (
                    <tr key={k} className="border-t border-gray-100">
                      <td className={`px-3 py-1.5 whitespace-nowrap ${x.passo === "SEM_LINHA" ? "border-l-4 border-l-red-600 font-semibold text-gray-900" : "text-gray-700"}`}>{x.rotuloDoPasso}</td>
                      {varios ? <td className="px-3 py-1.5 text-gray-700">{x.item}</td> : null}
                      <td className="px-3 py-1.5 text-gray-700">{x.origem}</td>
                      <td className="px-3 py-1.5 text-gray-700">{x.regra ?? "—"}</td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{numero(x.valor)}</td>
                    </tr>
                  ))}
                  {d.linhas.length === 0 ? (
                    <tr>
                      <td colSpan={varios ? 5 : 4} className="px-3 py-4 text-center text-gray-500">
                        Nenhuma parte neste valor.
                      </td>
                    </tr>
                  ) : (
                    <tr className="border-t border-gray-300 font-semibold text-gray-900">
                      <td className="px-3 py-1.5" colSpan={varios ? 4 : 3}>
                        Total
                      </td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">{numero(d.total)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
        {/* O Exportar dos modais com extratos, no canto de baixo, à direita: a tabela inteira, com o total. */}
        <DialogFooter className="shrink-0">
          <ExportarDoModal
            titulo={titulo}
            subtitulo={d ? `A composição do valor na aba Linhas dos Resultados do cenário (${d.linha.nomeUnidade}).` : null}
            linhas={d?.linhas.length ?? 0}
            tabelas={() => (d ? [tabelaDaComposicao(d, varios)] : [])}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
