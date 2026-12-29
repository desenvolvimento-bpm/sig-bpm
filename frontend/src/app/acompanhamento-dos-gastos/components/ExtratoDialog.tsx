"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RodapeComMeses } from "@/components/shared/NavegacaoDosMeses";
import { plural } from "@/lib/texto";
import { TabelaLancamentos } from "@/app/fechamento-mensal/[anoMes]/resultados/components/DetalheDialog";
import {
  mensagemDeErro,
  type LancamentoDetalhe,
} from "@/app/fechamento-mensal/[anoMes]/resultados/services/dreService";
import { MESES, moeda } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";

import {
  acompanhamentoGastosService,
  type AlvoDoExtrato,
  type ExtratoDoAcompanhamento,
} from "../services/acompanhamentoGastosService";
import { CuboContabilDialog } from "./CuboContabilDialog";
import { ExportarDoExtrato } from "./ExportarDoExtrato";

type Bloco = ExtratoDoAcompanhamento["blocos"][number];

/** Um bloco do extrato: o título (a linha da DRE, no extrato de um total), o filtro, quantos lançamentos e o total, com a tabela deles. */
function Bloco({
  b,
  onDocumentos,
}: {
  b: Bloco;
  onDocumentos: (l: LancamentoDetalhe) => void;
}) {
  return (
    <div className="space-y-2 rounded-sm border border-gray-200 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-gray-900">{b.titulo}</p>
          <p className="text-xs text-gray-500">
            {b.filtro} · {b.lancamentos.length}{" "}
            {plural(b.lancamentos.length, "lançamento", "lançamentos")}
          </p>
        </div>
        <p className="text-sm font-bold">{moeda(b.total)}</p>
      </div>
      <TabelaLancamentos
        lancamentos={b.lancamentos}
        multiplica={false}
        onDocumentos={onDocumentos}
      />
    </div>
  );
}

/**
 * O extrato de um valor do Acompanhamento dos Gastos (21/12/2026, pedido do Adão: "igual ao de Resultados Realizados, incluindo a
 * possibilidade de ver / contestar os itens dos movimentos"): o modal do extrato dos Resultados com os movimentos do mês buscados no RM.
 * Os lançamentos somados por filial, centro de custo, conta e rateio, num bloco por linha da DRE (no total, um por conta que ele soma),
 * com os filtros nos rótulos das colunas. A conta de um lançamento abre o Cubo Contábil dela no mês (os movimentos, com os Itens e o
 * Contestar). No pé, o Exportar (as Movimentações e os Detalhes). Sem as Regras de Rateio dos Resultados: o mês do acompanhamento não tem
 * a apuração (os volumes do mês) e os valores são os de antes do rateio.
 */
export function ExtratoDialog({
  ano,
  mes,
  linha,
  alvo,
  onFechar,
}: {
  ano: number;
  mes: number;
  linha: string;
  descricao: string;
  alvo: AlvoDoExtrato;
  nomeDoAlvo: string;
  onFechar: () => void;
}) {
  const consulta = useQuery({
    queryKey: ["acompanhamento-gastos", "extrato", ano, mes, linha, alvo],
    queryFn: () => acompanhamentoGastosService.extrato(ano, mes, linha, alvo),
  });
  const data = consulta.data;
  // O lançamento cuja conta abre o Cubo Contábil do mês (o extrato volta ao fechar).
  const [documentos, setDocumentos] = useState<LancamentoDetalhe | null>(null);
  const rotuloMes = `${MESES[mes - 1].slice(0, 3).toUpperCase()}/${String(ano).slice(2)}`;
  const fecha =
    data?.somaOrigens !== null &&
    data?.somaOrigens !== undefined &&
    Math.abs(Number(data.somaOrigens) - Number(data.valor ?? 0)) <= 0.05;
  // O período buscado no RM, da regra do extrato ("de 01 a 20/12/2026").
  const periodo =
    data?.regra?.match(/de 01 a \d{2}\/\d{2}\/\d{4}/)?.[0] ?? "toda manhã";

  if (documentos) {
    return (
      <CuboContabilDialog
        ano={ano}
        mes={mes}
        alvo={alvo}
        linhaDoExtrato={linha}
        linha={documentos.linha ?? linha}
        lancamento={documentos}
        rotuloMes={rotuloMes}
        periodo={periodo}
        onVoltar={() => setDocumentos(null)}
      />
    );
  }
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle descricao="Os lançamentos do mês que formam o valor, somados por filial, centro de custo, conta e rateio, com os filtros nos rótulos das colunas. Clique na conta de um lançamento para ver o Cubo Contábil dela no mês.">
            {data
              ? `${data.visao} · ${data.linha.descricao} · ${rotuloMes}`
              : "Detalhamento"}
            {data?.valor ? (
              <span className="ml-2 text-gray-600">{moeda(data.valor)}</span>
            ) : null}
          </DialogTitle>
          {/* O recorte e o período do extrato (os dados que o identificam). */}
          {data?.regra ? (
            <DialogDescription>{data.regra}</DialogDescription>
          ) : null}
        </DialogHeader>
        {consulta.isError ? (
          <p className="text-sm text-red-700">
            {mensagemDeErro(consulta.error, "Erro ao carregar o extrato.")}
          </p>
        ) : null}
        {consulta.isPending ? (
          <div className="h-40 animate-pulse rounded-sm bg-gray-100" />
        ) : null}
        {data ? (
          <div className="space-y-3">
            {data.observacao ? (
              <p className="rounded-sm border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">
                {data.observacao}
              </p>
            ) : null}
            {data.blocos.map((b, i) => (
              <Bloco key={i} b={b} onDocumentos={setDocumentos} />
            ))}
            {data.somaOrigens !== null ? (
              <div
                className={`flex items-center gap-2 rounded-sm border p-3 text-sm ${fecha ? "border-green-200 bg-green-50 text-green-800" : "border-yellow-200 bg-yellow-50 text-yellow-800"}`}
              >
                {fecha ? (
                  <CheckCircle2 className="size-4 shrink-0" />
                ) : (
                  <AlertTriangle className="size-4 shrink-0" />
                )}
                Soma das origens: {moeda(data.somaOrigens)} · valor da linha:{" "}
                {moeda(data.valor ?? "0")}
              </div>
            ) : null}
          </div>
        ) : null}
        {data ? (
          <RodapeComMeses
            direita={
              <ExportarDoExtrato
                ano={ano}
                mes={mes}
                linha={linha}
                alvo={alvo}
              />
            }
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
