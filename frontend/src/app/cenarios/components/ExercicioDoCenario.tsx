"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { exerciciosService } from "@/app/cadastros/services/exerciciosService";
import { plural } from "@/lib/texto";

import { cenariosService, type Cenario } from "../services/cenariosService";
import { botaoPrimario, Erro } from "./CenarioDialog";

const classeSelect = "h-9 rounded-sm border border-gray-300 bg-white px-3 text-sm";

/**
 * O exercício dos Cadastros Gerais do cenário (14/12/2026, pedido do Adão: o Exercício Escolhido, "só troca quando alguém muda esse
 * campo"), na aba Cenário das Configurações: o campo e, para quem altera as Configurações do cenário editável, o Trocar, com a prévia do
 * que muda (as contas sem par no exercício novo, cujos valores saem; as cópias que ficam só no cenário) antes de gravar.
 */
export function ExercicioDoCenario({ cenario, podeTrocar, motivo }: { cenario: Cenario; podeTrocar: boolean; motivo: string | null }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor="cfg-exercicio">Cadastros Gerais</Label>
      <div className="flex gap-1.5">
        <Input
          id="cfg-exercicio"
          value={`Exercício ${cenario.exercicio}`}
          readOnly
          title="O exercício dos Cadastros Gerais de onde vêm a Estrutura da DRE e as cópias das Configurações do cenário."
          className="rounded-sm bg-gray-50 text-gray-700"
        />
        <Button type="button" variant="outline" className="rounded-sm" disabled={!podeTrocar} title={motivo ?? "Trocar o exercício dos Cadastros Gerais do cenário"} onClick={() => setAberto(true)}>
          Trocar
        </Button>
      </div>
      {aberto ? <TrocarExercicioDialog cenario={cenario} onFechar={() => setAberto(false)} /> : null}
    </div>
  );
}

function TrocarExercicioDialog({ cenario, onFechar }: { cenario: Cenario; onFechar: () => void }) {
  const queryClient = useQueryClient();
  const anos = useQuery({ queryKey: ["exercicios", "anos"], queryFn: exerciciosService.anos });
  const outros = (anos.data ?? []).filter((a) => a !== cenario.exercicio);
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const para = escolhido ?? outros[0] ?? null;
  const previa = useQuery({ queryKey: ["cenarios", cenario.id, "exercicio", "previa", para], queryFn: () => cenariosService.previaDoExercicio(cenario.id, para!), enabled: para !== null });
  const trocar = useMutation({
    mutationFn: () => cenariosService.trocarExercicio(cenario.id, para!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      toast.success(`O cenário passou aos Cadastros Gerais do Exercício ${para}. Recalcule a DRE em Resultados.`);
      onFechar();
    },
  });
  const p = previa.data;
  const soNoCenario = p
    ? [
        [p.centrosSoNoCenario, "centro de custo", "centros de custo"],
        [p.departamentosSoNoCenario, "departamento", "departamentos"],
        [p.regrasSoNoCenario, "regra de rateio", "regras de rateio"],
        [p.redistribuicoesSoNoCenario, "redistribuição", "redistribuições"],
      ].filter(([n]) => (n as number) > 0)
    : [];
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Trocar o Exercício dos Cadastros Gerais</DialogTitle>
          <DialogDescription>
            O cenário passa a usar a Estrutura da DRE, as contas, as linhas e os indicadores do exercício escolhido, e as cópias das Configurações (Unidades,
            Departamentos, Centros de Custo, Regras de Rateio e Redistribuições de Gastos) passam a ter a origem nele. As edições do cenário ficam.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="troca-exercicio">Para o Exercício</Label>
          <select id="troca-exercicio" value={para ?? ""} onChange={(e) => setEscolhido(Number(e.target.value))} className={`${classeSelect} w-48`}>
            {outros.map((a) => (
              <option key={a} value={a}>
                Exercício {a}
              </option>
            ))}
          </select>
          {anos.data && !outros.length ? <p className="text-sm text-gray-600">Não há outro exercício nos Cadastros Gerais.</p> : null}
        </div>
        {previa.isPending && para !== null ? <p className="text-sm text-gray-500">Conferindo o que muda…</p> : null}
        {previa.isError ? <Erro erro={mensagemDeErro(previa.error, "Não foi possível conferir a troca.")} /> : null}
        {p ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
            {p.unidadesSemPar.length ? (
              <li className="text-red-700">
                O Exercício {p.para} não tem {plural(p.unidadesSemPar.length, "a unidade", "as unidades")} {p.unidadesSemPar.join(", ")} do cenário: inclua-as nos Cadastros
                Gerais de {p.para} antes de trocar.
              </li>
            ) : null}
            {p.contasQueSaem.length ? (
              <li>
                {plural(p.contasQueSaem.length, "A conta", "As contas")} da DRE {p.contasQueSaem.slice(0, 12).join(", ")}
                {p.contasQueSaem.length > 12 ? "…" : ""} não {plural(p.contasQueSaem.length, "existe", "existem")} no Exercício {p.para}: os {p.valoresQueSaem}{" "}
                {plural(p.valoresQueSaem, "valor dela sai", "valores delas saem")} do cenário.
              </li>
            ) : (
              <li>Todas as contas da DRE com valores no cenário existem no Exercício {p.para}: os valores ficam.</li>
            )}
            {soNoCenario.length ? (
              <li>
                Sem a origem no Exercício {p.para}, {soNoCenario.map(([n, um, varios]) => `${n} ${plural(n as number, um as string, varios as string)}`).join(", ")}{" "}
                {soNoCenario.length === 1 && soNoCenario[0][0] === 1 ? "fica" : "ficam"} só no cenário, com o que foi editado.
              </li>
            ) : null}
            {p.linhasQueSaemDasRegras ? (
              <li>
                {p.linhasQueSaemDasRegras} {plural(p.linhasQueSaemDasRegras, "linha sai", "linhas saem")} dos percentuais das regras de rateio (sem a linha no Exercício {p.para}).
              </li>
            ) : null}
            <li>A DRE do cenário fica pendente de recálculo (Resultados › Recalcular), e a troca fica no Histórico.</li>
          </ul>
        ) : null}
        <Erro erro={trocar.isError ? mensagemDeErro(trocar.error, "Não foi possível trocar o exercício.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!p || p.unidadesSemPar.length > 0 || trocar.isPending} onClick={() => trocar.mutate()}>
            {trocar.isPending ? "Trocando…" : "Trocar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
