"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Calculator } from "lucide-react";
import { toast } from "sonner";

import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { Button } from "@/components/ui/button";

import { AvisoCongelado } from "../../components/AvisoCongelado";
import { dataHora } from "../utils/formatacao";
import { MEDIDA_BASE, mensagemDeErro, rateiosService, ROTULO_CHAVE } from "./services/rateiosService";

// Volumes com duas casas (pedido de 09/10/2026), como os percentuais; os dias de acompanhamento, sem casas.
const quant = (v: string, base?: string) => {
  const casas = base === "DIA" ? 0 : 2;
  return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
};
const pct = (v: string) => `${(Number(v) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/**
 * Os Rateios do mês: a aba Rateios da tela Resultados (07/12/2026, pedido do Adão), antes de Impostos — os percentuais de cada chave de
 * rateio, pelos volumes das listas do mês. O cabeçalho da tela Resultados mostra o selo dos valores congelados (SeloDosRateios) e o
 * botão Apurar Rateios (AcoesDosRateios) com esta aba aberta; o corpo é a AbaRateios.
 */
const useRateios = (anoMes: string) => useQuery({ queryKey: ["rateios", anoMes], queryFn: () => rateiosService.consultar(anoMes) });

/** A competência fechada ou os rateios congelados pela apuração: nada se apura aqui. */
const bloqueados = (dados: Awaited<ReturnType<typeof rateiosService.consultar>> | undefined) => dados?.competencia.status === "FECHADA" || !!dados?.congelado;

/** O selo dos valores congelados, no cabeçalho da tela Resultados com a aba Rateios aberta. */
export function SeloDosRateios({ anoMes }: { anoMes: string }) {
  const { data: dados } = useRateios(anoMes);
  return bloqueados(dados) ? <AvisoCongelado anoMes={anoMes} fechada={dados?.competencia.status === "FECHADA"} oQue="do rateio" /> : null;
}

/** O Apurar Rateios (ou Reapurar Rateios), no cabeçalho da tela Resultados com a aba Rateios aberta: só com a aba editável e os rateios abertos. */
export function AcoesDosRateios({ anoMes }: { anoMes: string }) {
  const queryClient = useQueryClient();
  const { data: dados } = useRateios(anoMes);
  const apurar = useMutation({
    mutationFn: () => rateiosService.apurar(anoMes),
    onSuccess: (r) => {
      toast.success("Rateios apurados.");
      queryClient.setQueryData(["rateios", anoMes], r);
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível apurar.")),
  });
  if (!dados || bloqueados(dados)) return null;
  return (
    <PermissionGuard permission="dre.rateios:editar">
      <Button
        type="button"
        onClick={() => apurar.mutate()}
        disabled={apurar.isPending}
        className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm"
      >
        <Calculator className="size-4" />
        {apurar.isPending ? "Apurando…" : dados.apuradoEm ? "Reapurar Rateios" : "Apurar Rateios"}
      </Button>
    </PermissionGuard>
  );
}

/**
 * Para o tour da tela Resultados, com a aba Rateios aberta (`ativo`; a mesma consulta da aba, sem outra busca): quando os rateios foram
 * apurados, o nome do botão Apurar Rateios (nulo sem ele) e o selo dos valores congelados.
 */
export function useRateiosNoTour(anoMes: string, ativo: boolean) {
  const { data: dados } = useQuery({ queryKey: ["rateios", anoMes], queryFn: () => rateiosService.consultar(anoMes), enabled: ativo });
  if (!ativo || !dados) return { apuradoEm: null, botao: null, congelado: null };
  const bloqueada = bloqueados(dados);
  return {
    apuradoEm: dados.apuradoEm ? dataHora(dados.apuradoEm) : null,
    botao: bloqueada ? null : dados.apuradoEm ? "Reapurar Rateios" : "Apurar Rateios",
    congelado: bloqueada ? (dados.competencia.status === "FECHADA" ? ("fechada" as const) : ("apurada" as const)) : null,
  };
}

/** O corpo da aba Rateios: os avisos e uma seção por chave de rateio, com um card por destino. */
export function AbaRateios({ anoMes }: { anoMes: string }) {
  const rateios = useRateios(anoMes);
  const dados = rateios.data;
  const bloqueada = bloqueados(dados);
  const desatualizado = dados?.chaves.some((k) => k.destinos.some((d) => d.quantidadeAtual !== null));

  return (
    <div data-tour="aba-rateios" className="space-y-6">
      {/*
        O rateio sem volume no mês (13/10/2026): todo custo e despesa vai para algum lugar; uma chave sem volume e com
        lançamentos de rateio deixa esses lançamentos fora de todas as unidades.
      */}
      {dados?.chaves.some((k) => k.semVolume) ? (
        <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
          <p className="font-medium text-gray-900">Rateio sem volume no mês</p>
          <ul className="mt-1 list-disc pl-5">
            {dados.chaves
              .filter((k) => k.semVolume)
              .map((k) => (
                <li key={k.chave}>
                  {ROTULO_CHAVE[k.chave] ?? k.chave}: {Number(k.semVolume).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} em lançamentos de rateio não vão para nenhuma unidade, porque a chave não teve volume
                  no mês. Confira as listas do mês (os volumes de onde a chave vem) ou o rateio dos centros de custo.
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {/* A legenda da nota "hoje" (E8 do levantamento de layout). */}
      {desatualizado ? (
        <div className="flex items-start gap-2 rounded-sm border border-yellow-200 bg-yellow-50 p-4">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-yellow-800" />
          <p className="text-sm text-yellow-800">
            As listas mudaram depois da apuração. Em amarelo, sob o destino, está o volume de hoje, diferente do apurado; os percentuais
            ainda usam o apurado. {bloqueada ? "Reapure a competência (Reapurar Competência, no alto) para usar os volumes de hoje." : "Reapure os rateios para usá-los."}
          </p>
        </div>
      ) : null}

      {rateios.isError ? (
        <div className="rounded-sm border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{mensagemDeErro(rateios.error, "Erro ao carregar os rateios.")}</p>
        </div>
      ) : rateios.isPending ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : dados && dados.chaves.length > 0 ? (
        <div className="space-y-3">
          {dados.chaves.map((k) => (
            // Cada chave em cards, como os totais do Estoque: um por destino, com o percentual em destaque, e o do total.
            <section key={k.chave}>
              <h2 className="mb-1 text-sm font-bold tracking-wide text-gray-900 uppercase">
                {/* O total da chave junto do título. */}
                {ROTULO_CHAVE[k.chave] ?? k.chave}{" "}
                <span className="font-normal tracking-normal text-gray-500 normal-case">
                  ({quant(k.total, k.baseFisica)} {MEDIDA_BASE[k.baseFisica] ?? k.baseFisica})
                </span>
              </h2>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {k.destinos.map((d) => (
                  <div key={d.destino} className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2">
                    <p className="text-xs font-bold text-gray-600" title={d.rotulo}>
                      {/* Só o destino ("Matriz"): a chave já está no título da seção. */}
                      {d.rotulo.replace(/^\([PS]\)\s*/, "").replace(/^.*:\s*/, "")}
                    </p>
                    {/* O percentual e o volume na mesma linha, para todas as chaves caberem na tela. */}
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xl font-extrabold text-gray-900">{pct(d.percentual)}</p>
                      <p className="text-sm whitespace-nowrap text-gray-700">
                        {quant(d.quantidade, k.baseFisica)} <span className="text-xs text-gray-500">{MEDIDA_BASE[k.baseFisica] ?? ""}</span>
                      </p>
                    </div>
                    {d.quantidadeAtual !== null ? (
                      <p className="mt-0.5 text-xs text-yellow-800" title="Volume de hoje, diferente do apurado: reapure para usar.">
                        Hoje: {quant(d.quantidadeAtual, k.baseFisica)}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
          Nenhuma apuração dos rateios ainda. Importe ou digite as listas do mês e apure.
        </div>
      )}
    </div>
  );
}
