"use client";

import type { ReactNode } from "react";
import { CalendarCheck, Layers } from "lucide-react";

import { Label } from "@/components/ui/label";
import { classeSelect } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { EtiquetaTipo } from "@/app/cenarios-e-projecoes/components/EtiquetasCenario";
import { rotuloMarcacao, type MarcacaoCenario } from "@/app/cenarios-e-projecoes/services/cenariosService";
import type { CenarioDaReferencia } from "@/app/apresentacoes-de-resultados/_slides/services/relatoriosExecutivosService";

/** A Referência de uma apresentação (11/12/2026): o realizado (a competência) ou um cenário. */
export type TipoDaReferencia = "REALIZADO" | "CENARIOS";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** O nome do cenário com a versão (Orçamento Empresarial VER01). */
export const nomeDoCenario = (c: Pick<CenarioDaReferencia, "nome" | "versao">) => `${c.nome} VER${String(c.versao).padStart(2, "0")}`;

/**
 * O rótulo que o cenário escolhido ocupa nos cards, no lugar do "Realizado" (como o backend, rotuloDaComparacao): Orçado, Vendido,
 * Forecast ou Anterior, pela marcação; sem marcação, o nome com a versão.
 */
export function rotuloNosCards(c: Pick<CenarioDaReferencia, "nome" | "versao" | "marcacao">) {
  const porMarcacao: Record<MarcacaoCenario, string> = { ORCAMENTO_EMPRESARIAL: "Orçado", RESULTADOS_VENDIDOS: "Vendido", PREVISAO: "Forecast", RESULTADOS_ANTERIORES: "Anterior" };
  return c.marcacao ? porMarcacao[c.marcacao] : nomeDoCenario(c);
}

const OPCOES: Array<{ v: TipoDaReferencia; rotulo: string; detalhe: string; Icone: typeof Layers }> = [
  { v: "REALIZADO", rotulo: "Realizado", detalhe: "Os valores realizados de uma competência fechada.", Icone: CalendarCheck },
  { v: "CENARIOS", rotulo: "Cenários", detalhe: "Os valores de um cenário no lugar do realizado, até o mês escolhido.", Icone: Layers },
];

function Etiqueta({ classe, children }: { classe: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-sm border px-1.5 py-px text-xs font-medium whitespace-nowrap ${classe}`}>{children}</span>;
}

/**
 * A Referência de uma apresentação (11/12/2026, pedido do Adão: "Em Apresentações de Resultados, no modal de criação, inclua a opção 'Referência',
 * onde o usuário pode escolher entre Realizado ou Cenários. Ao escolher Realizado, o campo 'Competência' deve aparecer. Ao escolher
 * Cenários, o modal deve mostrar a Lista de Cenários"): as duas opções lado a lado; no Realizado, o campo da competência (`competencia`,
 * de quem usa); em Cenários, a Lista de Cenários — os públicos com a versão congelada (e o já escolhido), com o ano, o tipo e a marcação —,
 * o clique na linha escolhe; e o Mês do cenário (de janeiro até ele, o Acumulado; ele, o Atual), de início dezembro. No Nova Apresentação e nas
 * Configurações / Geral.
 */
export function CampoDaReferencia({
  tipo,
  onTipo,
  competencia,
  cenarios,
  cenarioId,
  onCenario,
  mes,
  onMes,
  desabilitado = false,
}: {
  tipo: TipoDaReferencia;
  onTipo: (t: TipoDaReferencia) => void;
  /** O campo Competência, que aparece no Realizado. */
  competencia: ReactNode;
  cenarios: CenarioDaReferencia[];
  cenarioId: string | null;
  onCenario: (c: CenarioDaReferencia) => void;
  mes: number;
  onMes: (m: number) => void;
  desabilitado?: boolean;
}) {
  const escolhido = cenarios.find((c) => c.id === cenarioId) ?? null;
  return (
    <div className="space-y-3">
      <fieldset className="space-y-1.5" disabled={desabilitado}>
        <legend className="text-sm leading-none font-medium">Referência</legend>
        <div className="grid gap-2 pt-1.5 sm:grid-cols-2">
          {OPCOES.map(({ v, rotulo, detalhe, Icone }) => (
            <label key={v} className={`flex cursor-pointer items-start gap-2 rounded-sm border px-3 py-2 text-sm hover:bg-gray-50 ${tipo === v ? "border-gray-900 bg-gray-50" : "border-gray-200"}`}>
              <input type="radio" name="referencia-do-painel" className="mt-1 accent-black" checked={tipo === v} onChange={() => onTipo(v)} />
              <span className="min-w-0">
                <span className="inline-flex items-center gap-1.5 font-medium text-gray-900">
                  <Icone className="size-3.5" />
                  {rotulo}
                </span>
                <span className="block text-xs text-gray-600">{detalhe}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {tipo === "REALIZADO" ? (
        competencia
      ) : (
        <>
          <fieldset className="space-y-1.5" disabled={desabilitado}>
            <legend className="text-sm leading-none font-medium">Lista de Cenários</legend>
            <div className="mt-1.5 max-h-60 overflow-y-auto rounded-sm border border-gray-200">
              <table className="w-full border-collapse text-sm" data-sem-larguras>
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-bold tracking-wide text-gray-700 uppercase">
                    <th className="w-9 px-3 py-2" />
                    <th className="px-3 py-2">Cenário</th>
                    <th className="w-16 px-3 py-2">Ano</th>
                    <th className="w-24 px-3 py-2">Tipo</th>
                    <th className="px-3 py-2">Marcação</th>
                  </tr>
                </thead>
                <tbody>
                  {cenarios.length ? (
                    cenarios.map((c) => {
                      const marcada = c.id === cenarioId;
                      return (
                        // O clique em qualquer lugar da linha a escolhe; a escolhida, em destaque.
                        <tr key={c.id} className={`cursor-pointer border-b border-gray-100 last:border-b-0 ${marcada ? "bg-yellow-50" : "hover:bg-gray-50"}`} onClick={desabilitado ? undefined : () => onCenario(c)}>
                          <td className="px-3 py-2">
                            <input type="radio" name="cenario-da-referencia" aria-label={`Escolher ${nomeDoCenario(c)}`} className="accent-black" checked={marcada} onChange={() => onCenario(c)} />
                          </td>
                          <td className="px-3 py-2 font-medium text-gray-900">
                            {nomeDoCenario(c)}
                            {!c.congelado ? <span className="block text-xs font-normal text-gray-500">Versão não congelada (já escolhida)</span> : null}
                          </td>
                          <td className="px-3 py-2 text-gray-700">{c.ano}</td>
                          <td className="px-3 py-2">
                            <EtiquetaTipo tipo={c.tipo === "ANALITICO" ? "ANALITICO" : "SINTETICO"} />
                          </td>
                          <td className="px-3 py-2">{c.marcacao ? <Etiqueta classe="border-bpm-primary bg-bpm-primary text-black">{rotuloMarcacao(c.marcacao)}</Etiqueta> : null}</td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-3 py-3 text-sm text-gray-500">
                        Nenhum cenário público com a versão congelada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <Label
              htmlFor="referencia-mes"
              descricao={`Os cards mostram o mês escolhido (Atual) e o acumulado de janeiro até ele${escolhido ? `, com “${rotuloNosCards(escolhido)}” no lugar do Realizado` : ""}.`}
            >
              Mês
            </Label>
            <select id="referencia-mes" value={mes} disabled={desabilitado} onChange={(e) => onMes(Number(e.target.value))} className={classeSelect}>
              {MESES.map((m, k) => (
                <option key={m} value={k + 1}>
                  {escolhido ? `${m}/${escolhido.ano}` : m}
                </option>
              ))}
            </select>
            {escolhido ? null : <p className="text-xs text-gray-500">Escolha um cenário na Lista de Cenários.</p>}
          </div>
        </>
      )}
    </div>
  );
}
