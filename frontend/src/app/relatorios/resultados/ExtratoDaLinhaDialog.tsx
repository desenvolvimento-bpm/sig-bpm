"use client";

import { useQuery } from "@tanstack/react-query";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { mensagemDeErro, relatoriosService } from "../services/relatoriosService";

const reais = (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

/**
 * O extrato de um valor da aba Linhas (02/12/2026, pedido do Adão): os grupos de lançamentos (a conta, o centro de custo e a filial do
 * balancete) ou a Receita Prévia que formaram o valor de um item da DRE (ou de um total, pelos itens dele) da linha no mês, com o passo da
 * etapa Linhas de cada um. Os que vieram pelo Rateio sem Tarefa ficam destacados (a borda vermelha à esquerda). São os valores gravados
 * com as linhas, congelados com o fechamento.
 */
export function ExtratoDaLinhaDialog({
  ano,
  mes,
  rotuloDoMes,
  linhaId,
  nomeDaLinha,
  codigo,
  descricao,
  onFechar,
}: {
  ano: number;
  mes: number;
  rotuloDoMes: string;
  linhaId: string;
  nomeDaLinha: string;
  codigo: string;
  descricao: string;
  onFechar: () => void;
}) {
  const consulta = useQuery({ queryKey: ["relatorios", "linhas", "extrato", ano, mes, linhaId, codigo], queryFn: () => relatoriosService.extratoDaLinha(ano, mes, linhaId, codigo) });
  const d = consulta.data;
  const varios = d ? new Set(d.linhas.map((x) => x.item)).size > 1 : false;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>
            Extrato da Linha: {nomeDaLinha} · {descricao} · {rotuloDoMes}
          </DialogTitle>
          <DialogDescription>
            Os movimentos que formaram o valor, por conta, centro de custo e filial, com o passo da etapa Linhas de cada um. Os que vieram pelo Rateio sem
            Tarefa (os custos dos centros de obra sem tarefa com linha na coluna) estão destacados.
          </DialogDescription>
        </DialogHeader>
        {consulta.isError ? (
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar o extrato.")}</p>
        ) : consulta.isPending || !d ? (
          <div className="h-48 animate-pulse rounded-sm bg-gray-100" />
        ) : d.semExtrato ? (
          <p className="rounded-sm border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
            As linhas de {d.competencia} foram gravadas antes do extrato: ele aparece depois que a etapa Linhas da competência for gravada de novo.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-gray-700">
              <span>
                Total: <span className="font-semibold text-gray-900">{reais(d.total)}</span>
              </span>
              <span>
                Pelo Rateio sem Tarefa: <span className="font-semibold text-gray-900">{reais(d.rateioSemTarefa)}</span>
              </span>
              {Math.abs(d.total - d.gravado) >= 0.01 ? <span>O valor gravado na linha é {reais(d.gravado)}.</span> : null}
            </div>
            <div className="max-h-[60vh] overflow-auto rounded-sm border border-gray-200 bg-white [--topo-tabela:0px]">
              <table className="tabela-sig w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="px-3 text-left text-xs font-bold">Passo</th>
                    {varios ? <th className="px-3 text-left text-xs font-bold">Item</th> : null}
                    <th className="px-3 text-left text-xs font-bold">Conta</th>
                    <th className="px-3 text-left text-xs font-bold">Centro de Custo</th>
                    <th className="px-3 text-left text-xs font-bold">Filial</th>
                    <th className="px-3 text-left text-xs font-bold">Tarefas</th>
                    <th className="px-3 text-right text-xs font-bold">Valor (R$)</th>
                  </tr>
                </thead>
                <tbody>
                  {d.linhas.map((x, k) => {
                    const semTarefa = x.passo === "SEM_TAREFA";
                    return (
                      <tr key={k} className="border-t border-gray-100">
                        <td className={`px-3 py-1.5 whitespace-nowrap ${semTarefa ? "border-l-4 border-l-red-600 font-semibold text-gray-900" : "text-gray-700"}`}>{x.rotuloDoPasso}</td>
                        {varios ? <td className="px-3 py-1.5 text-gray-700">{x.item}</td> : null}
                        <td className="px-3 py-1.5 text-gray-700">{x.conta ?? "—"}</td>
                        <td className="px-3 py-1.5 text-gray-700">{x.centro ?? "—"}</td>
                        <td className="px-3 py-1.5 text-gray-700">{x.filial ?? "—"}</td>
                        <td className="px-3 py-1.5 text-gray-700">{x.tarefas ?? ""}</td>
                        <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{reais(x.valor)}</td>
                      </tr>
                    );
                  })}
                  {d.linhas.length === 0 ? (
                    <tr>
                      <td colSpan={varios ? 7 : 6} className="px-3 py-4 text-center text-gray-500">
                        Nenhum movimento neste valor.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
