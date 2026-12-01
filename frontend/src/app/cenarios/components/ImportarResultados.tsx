"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { externoService, type SimulacaoDaFerramenta } from "@/app/central-de-conectividade/services/conectividadeService";

import { botaoPrimario, Erro } from "./CenarioDialog";

const quando = (x: string | null | undefined) => (x ? new Date(x).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

/** O motivo de uma simulação não servir ao cenário (sem as premissas do ano dele); null: serve. */
const motivoDa = (s: SimulacaoDaFerramenta, ano: number) =>
  !s.temFoto || !s.anos.length ? "Sem as premissas do SIG: abra e salve a simulação na Ferramenta." : !s.anos.includes(ano) ? `Sem as premissas de ${ano} (tem ${s.anos.join(", ")}).` : null;

/**
 * O modal Importar Resultados Vendidos, do botão Do Planejamento do Importar Valores (Cenários Analíticos / Premissas; pedido
 * do Adão, 01/12/2026): lista as simulações do Resultado Vendido da Ferramenta de Planejamento (pela API dela, com a chave de
 * API do servidor; Central de Conectividade / Externo), lidas a cada abertura do modal — a lista não fica guardada no
 * navegador (`gcTime: 0`), e nada consulta a Ferramenta antes do clique. “Escolher” devolve a simulação ao Importar Valores,
 * que lê as premissas do SIG dela no ano do cenário como um arquivo da lista (`analisarResultadosVendidos`). Cada análise traz
 * a `origem` (a simulação e a versão lida), que vai com a gravação: o servidor confere de novo a simulação e cada valor na
 * Ferramenta antes de gravar (regras do TI, 30/11/2026). Pede a permissão Externo › Ferramenta de Planejamento; a leitura e a
 * gravação ficam na Auditoria, e a gravação, no Histórico e na tabela das importações externas.
 */
export function ImportarResultadosDialog({ ano, onFechar, onEscolher }: { ano: number; onFechar: () => void; onEscolher: (simulacao: SimulacaoDaFerramenta) => void }) {
  const situacao = useQuery({ queryKey: ["conectividade", "externo", "situacao"], queryFn: externoService.situacao });
  const configurada = !!situacao.data?.configurada;
  // As simulações, sempre da Ferramenta, ao abrir o modal (o clique em Do Planejamento): sem a lista de uma abertura anterior.
  const simulacoes = useQuery({
    queryKey: ["planejamento", "simulacoes", "importar-valores"],
    queryFn: externoService.simulacoes,
    enabled: configurada,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const lista = simulacoes.data?.data ?? [];
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const simulacao = lista.find((s) => s.id === escolhida && !motivoDa(s, ano));
  const servem = lista.filter((s) => !motivoDa(s, ano)).length;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] flex-col rounded-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Importar Resultados Vendidos</DialogTitle>
          <DialogDescription>
            As simulações do Resultado Vendido da Ferramenta de Planejamento. Escolha uma e clique em “Escolher”: as premissas do SIG dela de {ano} (o ano
            do cenário: Matriz, Filial, Serviços e Indicadores Manuais) entram na lista do Importar Valores, como um arquivo, para você escolher o que
            importar.
          </DialogDescription>
        </DialogHeader>
        {situacao.isError ? (
          <Erro erro={mensagemDeErro(situacao.error, "Erro ao carregar a situação da Ferramenta de Planejamento.")} />
        ) : situacao.isPending ? (
          <div className="h-40 animate-pulse rounded-sm bg-gray-100" />
        ) : !configurada ? (
          <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
            A Ferramenta de Planejamento não está configurada neste servidor: falta a chave de API do SIG (a variável PLANEJAMENTO_API_KEY, no .env do
            backend). O TI configura; a situação fica em Central de Conectividade / Externo.
          </p>
        ) : (
          <>
            <p className="text-sm text-gray-700">
              {simulacoes.data
                ? `${lista.length} ${plural(lista.length, "simulação", "simulações")} na Ferramenta, ${servem} com as premissas de ${ano}.`
                : simulacoes.isPending
                  ? "Lendo as simulações…"
                  : null}
            </p>
            <Erro erro={simulacoes.isError ? mensagemDeErro(simulacoes.error, "Não foi possível ler as simulações da Ferramenta.") : null} />
            <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-gray-200">
              <table className="tabela-sig w-full border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-gray-200 text-left">
                    <th className="w-10 px-3 py-2" />
                    {["Simulação", "Atualizada Em", "Atualizada Por", "Premissas do SIG", "Calculadas Em"].map((t) => (
                      <th key={t} className="px-3 py-2 text-xs font-bold whitespace-nowrap">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {simulacoes.isPending ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                        Lendo as simulações…
                      </td>
                    </tr>
                  ) : !lista.length ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                        Nenhuma simulação salva na Ferramenta.
                      </td>
                    </tr>
                  ) : (
                    lista.map((s) => {
                      const motivo = motivoDa(s, ano);
                      return (
                        <tr
                          key={s.id}
                          className={`border-b border-gray-100 align-top last:border-b-0 ${motivo ? "text-gray-400" : "cursor-pointer hover:bg-gray-50"} ${escolhida === s.id ? "bg-gray-50" : ""}`}
                          onClick={() => (!motivo ? setEscolhida(s.id) : undefined)}
                        >
                          <td className="px-3 py-2">
                            <input
                              type="radio"
                              name="simulacao-da-ferramenta"
                              className="accent-black"
                              aria-label={`Escolher ${s.nome}`}
                              disabled={!!motivo}
                              checked={escolhida === s.id}
                              onChange={() => setEscolhida(s.id)}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <span className={motivo ? "" : "text-gray-900"}>{s.nome}</span>
                            {s.descricao ? <p className="text-xs text-gray-500">{s.descricao}</p> : null}
                            {motivo ? <p className="text-xs">{motivo}</p> : null}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{quando(s.atualizadoEm)}</td>
                          <td className="px-3 py-2">{s.atualizadoPor}</td>
                          <td className="px-3 py-2">{s.temFoto && s.anos.length ? s.anos.join(", ") : "—"}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{quando(s.calculadoEm)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
        <DialogFooter className="items-center">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!configurada || !simulacao} onClick={() => simulacao && onEscolher(simulacao)}>
            Escolher
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
