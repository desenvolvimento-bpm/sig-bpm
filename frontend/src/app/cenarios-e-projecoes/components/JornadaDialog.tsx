"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { cenariosService, type PremissasDaUnidade, type TabelaDePremissas } from "../services/cenariosService";
import { botaoPrimario, Erro } from "./CenarioDialog";

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES_POR_EXTENSO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Os dias de uma lista, em ordem e sem repetir. */
const ordenados = (dias: Iterable<number>) => [...new Set(dias)].sort((a, b) => a - b);
const iguais = (a: number[], b: number[]) => a.length === b.length && a.every((d, k) => d === b[k]);

/**
 * A Jornada no calendário (28/12/2026, pedido do Adão: "ao invés de simplesmente imputar os dias, mostrar o calendário do mês, já
 * previamente preenchido com os dias úteis (válidos), em substituição ao modal atual de edição (mas apenas em Jornada)"): o mês da linha
 * da Jornada clicada, com os dias da Jornada gravada marcados (sem ela, os dias úteis do calendário: de segunda a sexta, menos os feriados
 * nacionais). Clicar num dia marca ou desmarca. A chave “Aplicar Padrão” (28/12/2026, pedido do Adão: uma chave, como a dos meses
 * posteriores; antes, um botão) marca todos os dias úteis do mês, e só eles, e, desligada, volta aos dias de antes; a chave “Aplicar Padrão
 * aos meses posteriores” faz o mesmo nos meses seguintes, ao gravar. A Jornada do mês é a quantidade de dias marcados.
 */
export function JornadaDialog({
  id,
  dados,
  tabela,
  indice,
  onFechar,
}: {
  id: string;
  dados: PremissasDaUnidade;
  tabela: TabelaDePremissas;
  /** O mês clicado (0 a 11). */
  indice: number;
  onFechar: () => void;
}) {
  const queryClient = useQueryClient();
  const mes = dados.meses[indice]?.mes ?? indice + 1;
  const calendario = dados.calendario[mes - 1] ?? { uteis: [], feriados: [] };
  const inicial = ordenados(tabela.jornada[mes - 1] ?? calendario.uteis);
  const [dias, setDias] = useState<number[]>(inicial);
  const padraoDoMes = ordenados(calendario.uteis);
  // A chave Aplicar Padrão: ligada, os dias úteis do mês; desligada, os dias de antes dela (os de `antes`).
  const [padrao, setPadrao] = useState(() => iguais(inicial, padraoDoMes));
  const [antes, setAntes] = useState<number[]>(inicial);
  const [posteriores, setPosteriores] = useState(false);
  const ultimo = new Date(Date.UTC(dados.ano, mes, 0)).getUTCDate();
  const primeiraSemana = new Date(Date.UTC(dados.ano, mes - 1, 1)).getUTCDay();
  const seguintes = dados.meses.filter((m) => m.mes > mes);
  const comVenda = dados.tabelas.length > 1;
  const nome = [dados.nome, comVenda ? tabela.titulo : null].filter(Boolean).join(" · ");
  const uteis = new Set(calendario.uteis);
  const feriados = new Set(calendario.feriados);
  const marcados = new Set(dias);
  const mudou = !iguais(dias, inicial) || posteriores;
  // Marcar ou desmarcar um dia desliga a chave Aplicar Padrão (o mês deixa de ser o padrão).
  const alternar = (d: number) => {
    setPadrao(false);
    setDias((atual) => (atual.includes(d) ? atual.filter((x) => x !== d) : ordenados([...atual, d])));
  };
  const mudarPadrao = () => {
    if (padrao) {
      setPadrao(false);
      setDias(antes);
    } else {
      setAntes(dias);
      setDias(padraoDoMes);
      setPadrao(true);
    }
  };
  const gravar = useMutation({
    mutationFn: () =>
      cenariosService.gravarJornada(id, dados.unidade, tabela.venda, [
        { mes, dias },
        // A chave dos meses posteriores: os dias úteis de cada um (o padrão).
        ...(posteriores ? seguintes.map((m) => ({ mes: m.mes, dias: ordenados(dados.calendario[m.mes - 1]?.uteis ?? []) })) : []),
      ]),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      queryClient.invalidateQueries({ queryKey: ["relatorios"] });
      queryClient.invalidateQueries({ queryKey: ["acompanhamento"] });
      toast.success(
        `Jornada gravada em ${r.alteradas} ${plural(r.alteradas, "mês", "meses")}${r.recalculo ? "; a DRE fica pendente de recálculo (Resultados / Recalcular)" : " (a quantidade de dias não mudou: a DRE fica como está)"}.`,
      );
      onFechar();
    },
  });
  // As casas do calendário: as vazias antes do dia 1 e os dias do mês.
  const casas: Array<number | null> = [...Array<null>(primeiraSemana).fill(null), ...Array.from({ length: ultimo }, (_, i) => i + 1)];
  return (
    <Dialog open onOpenChange={(o) => (!o && !gravar.isPending ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-md" avisoAoSair>
        <DialogHeader>
          <DialogTitle
            descricao={`Os dias trabalhados no mês, os mesmos em todas as linhas ${comVenda ? "da venda" : "da unidade"}. Clique num dia para marcar ou desmarcar: a Jornada é a quantidade de dias marcados.`}
          >
            Jornada
          </DialogTitle>
          <DialogDescription>
            {nome} · {MESES_POR_EXTENSO[mes - 1]}/{dados.ano}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div role="group" aria-label={`Calendário de ${MESES_POR_EXTENSO[mes - 1]}/${dados.ano}`} className="grid grid-cols-7 gap-1 text-center text-sm">
            {SEMANA.map((s, k) => (
              <div key={s} className={`py-1 text-xs font-bold ${k === 0 || k === 6 ? "text-gray-500" : "text-gray-700"}`}>
                {s}
              </div>
            ))}
            {casas.map((d, k) =>
              d === null ? (
                <div key={`v${k}`} aria-hidden />
              ) : (
                <button
                  key={d}
                  type="button"
                  aria-pressed={marcados.has(d)}
                  aria-label={`${d} de ${MESES_POR_EXTENSO[mes - 1]}${feriados.has(d) ? " (feriado nacional)" : uteis.has(d) ? "" : " (fim de semana)"}${marcados.has(d) ? ", na Jornada" : ""}`}
                  title={feriados.has(d) ? "Feriado nacional" : uteis.has(d) ? "Dia útil" : "Fim de semana"}
                  disabled={gravar.isPending}
                  onClick={() => alternar(d)}
                  className={`h-9 rounded-sm border text-sm font-medium transition-colors ${
                    marcados.has(d)
                      ? "border-gray-900 bg-gray-900 text-white hover:bg-gray-700"
                      : uteis.has(d)
                        ? "border-gray-300 bg-white text-gray-900 hover:bg-gray-100"
                        : "border-gray-200 bg-gray-100 text-gray-500 hover:bg-gray-200"
                  } ${feriados.has(d) && !marcados.has(d) ? "text-red-700" : ""}`}
                >
                  {d}
                </button>
              ),
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
            <span>
              <span className="font-bold text-gray-900">{dias.length}</span> {plural(dias.length, "dia", "dias")} na Jornada · {calendario.uteis.length}{" "}
              {plural(calendario.uteis.length, "dia útil", "dias úteis")} no calendário
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block size-3 rounded-sm bg-gray-900" /> Na Jornada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block size-3 rounded-sm border border-gray-200 bg-gray-100" /> Fim de semana
            </span>
            {calendario.feriados.length ? <span className="text-red-700">Feriado nacional em vermelho</span> : null}
          </div>
          <div className="space-y-3 border-t border-gray-200 pt-3">
            <Chave
              ligada={padrao}
              desabilitada={gravar.isPending}
              onMudar={mudarPadrao}
              rotulo="Aplicar Padrão"
              descricao={`Marca só os dias úteis de ${MESES_POR_EXTENSO[mes - 1]} (de segunda a sexta, menos os feriados nacionais): ${padraoDoMes.length} ${plural(padraoDoMes.length, "dia", "dias")}. Desligada, voltam os dias de antes.`}
            />
            {seguintes.length ? (
              <Chave
                ligada={posteriores}
                desabilitada={gravar.isPending}
                onMudar={() => setPosteriores((p) => !p)}
                rotulo="Aplicar Padrão aos meses posteriores"
                descricao={`Ao gravar, ${seguintes.length === 1 ? seguintes[0].rotulo : `${seguintes[0].rotulo} a ${seguintes[seguintes.length - 1].rotulo}`} ${plural(seguintes.length, "fica", "ficam")} com os dias úteis do calendário.`}
              />
            ) : null}
          </div>
        </div>
        <Erro erro={gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar a Jornada.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar} disabled={gravar.isPending}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!mudou || gravar.isPending} onClick={() => gravar.mutate()}>
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Uma chave deslizante do modal, com o nome e a explicação no balão dele (28/12/2026, pedido do Adão: as descrições em balões). */
function Chave({ ligada, desabilitada, onMudar, rotulo, descricao }: { ligada: boolean; desabilitada: boolean; onMudar: () => void; rotulo: string; descricao: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm text-gray-900">
      <button
        type="button"
        role="switch"
        aria-checked={ligada}
        disabled={desabilitada}
        onClick={onMudar}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${ligada ? "bg-black" : "bg-gray-300"}`}
      >
        <span className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${ligada ? "translate-x-4" : "translate-x-0.5"}`} />
      </button>
      <span data-balao={descricao} className="cursor-help">
        {rotulo}
      </span>
    </label>
  );
}
