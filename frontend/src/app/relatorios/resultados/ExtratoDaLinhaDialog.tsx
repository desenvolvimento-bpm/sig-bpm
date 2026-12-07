"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ListTree } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { BalanceteDialog } from "../../competencias/[anoMes]/dre/components/BalanceteDialog";
import { mensagemDeErro, relatoriosService, type ExtratoDaLinha } from "../services/relatoriosService";

const reais = (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

/**
 * O extrato de um valor da aba Linhas (02/12/2026, pedido do Adão): os grupos de lançamentos (a conta, o centro de custo e a filial do
 * balancete) ou a Receita Prévia que formaram o valor de um item da DRE (ou de um total, pelos itens dele) da linha no mês, com o passo da
 * etapa Linhas de cada um. São os valores gravados com as linhas, congelados com o fechamento. Com `destacaSemTarefa` (a etapa Linhas do
 * Fechamento Mensal), os que vieram pelo Rateio sem Tarefa ficam destacados (a borda vermelha à esquerda), com o total deles; a aba Linhas
 * dos Resultados Empresariais ficou sem o destaque em 07/12/2026 (pedido do Adão). Com `rateios` (07/12/2026: a aba Rateios por Linha das
 * Premissas do Realizado por Obra, que busca pelo `buscar` dela), só os movimentos rateados entre as obras da linha.
 *
 * O Balancete de cada grupo (02/12/2026, pedido do Adão): os movimentos do balancete da conta, no centro e na filial do grupo, no modal
 * Balancete dos extratos da DRE — com os Itens e o Contestar, pelas regras das Contestações de Gastos. O servidor recorta o extrato: só os
 * movimentos que o usuário consulta (o departamento dele, os centros dele, as informações sensíveis).
 */
export function ExtratoDaLinhaDialog({
  ano,
  mes,
  rotuloDoMes,
  linhaId,
  nomeDaLinha,
  codigo,
  descricao,
  destacaSemTarefa = false,
  rateios = false,
  buscar = relatoriosService.extratoDaLinha,
  onFechar,
}: {
  ano: number;
  mes: number;
  rotuloDoMes: string;
  linhaId: string;
  nomeDaLinha: string;
  codigo: string;
  descricao: string;
  destacaSemTarefa?: boolean;
  rateios?: boolean;
  buscar?: (ano: number, mes: number, linha: string, codigo: string) => Promise<ExtratoDaLinha>;
  onFechar: () => void;
}) {
  const consulta = useQuery({ queryKey: ["relatorios", "linhas", "extrato", rateios, ano, mes, linhaId, codigo], queryFn: () => buscar(ano, mes, linhaId, codigo) });
  const d = consulta.data;
  const varios = d ? new Set(d.linhas.map((x) => x.item)).size > 1 : false;
  const [balancete, setBalancete] = useState<ExtratoDaLinha["linhas"][number] | null>(null);
  // Só os grupos de uma conta do balancete abrem o Balancete (a Receita Prévia, não).
  const comBalancete = (x: ExtratoDaLinha["linhas"][number]) => !!x.reduzido && x.passo !== "RECEITA" && x.passo !== "UNIDADE";
  if (balancete && d) {
    return (
      <BalanceteDialog
        anoMes={`${ano}-${String(mes).padStart(2, "0")}`}
        linha={balancete.codigoDoItem}
        visao={{ unidade: d.unidade }}
        rotuloMes={rotuloDoMes}
        lancamento={{
          id: "",
          filial: balancete.filial ?? 0,
          centro: balancete.codigoCentro ? { codigoRM: balancete.codigoCentro, nome: balancete.nomeDoCentro } : null,
          conta: { reduzido: balancete.reduzido!, descricao: balancete.descricaoDaConta ?? "" },
          contaAdotada: null,
          balde: null,
          alocacao: null,
          valor: String(balancete.valor),
          parcela: String(balancete.valor),
        }}
        onVoltar={() => setBalancete(null)}
      />
    );
  }
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>
            {rateios ? "Extrato do Rateio" : "Extrato da Linha"}: {nomeDaLinha} · {descricao} · {rotuloDoMes}
          </DialogTitle>
          <DialogDescription>
            {rateios
              ? "Os movimentos rateados entre as obras da linha (sem a parte que foi direto às obras pela tarefa dos centros de obra), por conta, centro de custo e filial, com o passo da etapa Linhas de cada um."
              : "Os movimentos que formaram o valor, por conta, centro de custo e filial, com o passo da etapa Linhas de cada um."}
            {destacaSemTarefa ? " Os que vieram pelo Rateio sem Tarefa (os custos dos centros de obra sem tarefa com linha na coluna) estão destacados." : ""} “Balancete” abre os
            movimentos de cada um.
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
              {destacaSemTarefa ? (
                <span>
                  Pelo Rateio sem Tarefa: <span className="font-semibold text-gray-900">{reais(d.rateioSemTarefa)}</span>
                </span>
              ) : null}
              {!d.recortado && Math.abs(d.total - d.gravado) >= 0.01 ? <span>O valor gravado na linha é {reais(d.gravado)}.</span> : null}
            </div>
            {d.recortado ? (
              <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
                Só os movimentos do seu recorte (os seus departamentos ou centros de custo, e as informações sensíveis que o seu perfil vê): o total
                deles é {reais(d.total)}, e o valor gravado na linha, {reais(d.gravado)}.
              </p>
            ) : null}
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
                    <th className="px-3 text-right text-xs font-bold">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {d.linhas.map((x, k) => {
                    const semTarefa = destacaSemTarefa && x.passo === "SEM_TAREFA";
                    return (
                      <tr key={k} className="border-t border-gray-100">
                        <td className={`px-3 py-1.5 whitespace-nowrap ${semTarefa ? "border-l-4 border-l-red-600 font-semibold text-gray-900" : "text-gray-700"}`}>{x.rotuloDoPasso}</td>
                        {varios ? <td className="px-3 py-1.5 text-gray-700">{x.item}</td> : null}
                        <td className="px-3 py-1.5 text-gray-700">{x.conta ?? "—"}</td>
                        <td className="px-3 py-1.5 text-gray-700">{x.centro ?? "—"}</td>
                        <td className="px-3 py-1.5 text-gray-700">{x.filial ?? "—"}</td>
                        <td className="px-3 py-1.5 text-gray-700">{x.tarefas ?? ""}</td>
                        <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{reais(x.valor)}</td>
                        <td className="px-3 py-1 text-right whitespace-nowrap">
                          {comBalancete(x) ? (
                            <button
                              type="button"
                              onClick={() => setBalancete(x)}
                              title="Os movimentos do balancete da conta, no centro de custo e na filial"
                              className="inline-flex items-center gap-1 rounded-sm border border-gray-300 px-2 py-0.5 text-xs text-gray-800 hover:bg-gray-100"
                            >
                              <ListTree className="size-3.5" />
                              Balancete
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                  {d.linhas.length === 0 ? (
                    <tr>
                      <td colSpan={varios ? 8 : 7} className="px-3 py-4 text-center text-gray-500">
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
