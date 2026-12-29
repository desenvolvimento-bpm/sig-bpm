"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CopyPlus, Lock, LockOpen } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { cenariosService, rotuloVersao, type Cenario } from "../services/cenariosService";
import { useTipoDoCenario } from "./tipoDoCenario";
import { botaoPrimario, Erro } from "./CenarioDialog";

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

type Acao = "congelar" | "reabrir" | "revisao";
const TITULO: Record<Acao, string> = { congelar: "Congelar Versão", reabrir: "Reabrir Versão", revisao: "Criar Revisão" };

/**
 * O versionamento do cenário (13/10/2026), na aba Cenário das Configurações, logo depois de "Gravar Configurações" (27/11/2026,
 * pedido do Adão): Congelar Versão trava o cenário, como o fechamento de uma competência — a DRE, os indicadores manuais e a
 * referência não se editam mais; Reabrir Versão destrava a versão congelada, como a reabertura de uma competência; Criar Revisão
 * copia a versão congelada numa versão nova (VER01, VER02…), aberta para edição — um cenário novo, na lista, que abre nas
 * Configurações dele. A marcação não passa para a revisão: remarca-se à mão. A permissão é a de editar a tela Resultados.
 */
export function BotoesDeVersao({ cenario }: { cenario: Cenario }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [dialogo, setDialogo] = useState<Acao | null>(null);
  const t = useTipoDoCenario();
  const lista = useQuery({ queryKey: ["cenarios", t.tipo], queryFn: () => cenariosService.listar(t.tipo) });
  const familia = cenario.familiaId ?? cenario.id;
  const proxima = Math.max(cenario.versao, ...(lista.data ?? []).filter((c) => (c.familiaId ?? c.id) === familia).map((c) => c.versao)) + 1;
  const versao = rotuloVersao(cenario.versao);
  const congelada = !!cenario.versaoSalvaEm;
  const aoTerminar = (mensagem: string) => {
    queryClient.invalidateQueries({ queryKey: ["cenarios"] });
    toast.success(mensagem);
    setDialogo(null);
  };
  const congelar = useMutation({ mutationFn: () => cenariosService.congelarVersao(cenario.id), onSuccess: () => aoTerminar(`${versao} de ${cenario.nome} congelada.`) });
  const reabrir = useMutation({ mutationFn: () => cenariosService.reabrirVersao(cenario.id), onSuccess: () => aoTerminar(`${versao} de ${cenario.nome} reaberta para edição.`) });
  const revisar = useMutation({
    mutationFn: () => cenariosService.criarRevisao(cenario.id),
    onSuccess: (nova) => {
      aoTerminar(`${rotuloVersao(nova.versao)} de ${nova.nome} criada, aberta para edição.`);
      router.push(`${t.base}/${nova.id}/configuracoes`);
    },
  });
  const mutacao = dialogo === "congelar" ? congelar : dialogo === "reabrir" ? reabrir : revisar;
  // O modal abre sem o erro da tentativa anterior (11/12/2026, pedido do Adão: depois de resolver as Verificações, o Congelar Versão
  // ainda mostrava "Há N verificações pendentes", o erro guardado da tentativa de antes).
  const abrirDialogo = (acao: Acao | null) => {
    congelar.reset();
    reabrir.reset();
    revisar.reset();
    setDialogo(acao);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Congelada, a versão se reabre; aberta, se congela (13/10/2026). */}
      {congelada ? (
        <span title={`${versao} congelada em ${dataHora(cenario.versaoSalvaEm!)}${cenario.versaoSalvaPor ? ` por ${cenario.versaoSalvaPor}` : ""}`}>
          <Button type="button" className={botaoPrimario} onClick={() => abrirDialogo("reabrir")}>
            <LockOpen className="size-4" />
            Reabrir Versão
          </Button>
        </span>
      ) : (
        <Button type="button" className={botaoPrimario} onClick={() => abrirDialogo("congelar")}>
          <Lock className="size-4" />
          Congelar Versão
        </Button>
      )}
      <span title={congelada ? undefined : `Congele a ${versao} antes de criar uma revisão`}>
        <Button type="button" className={botaoPrimario} disabled={!congelada} onClick={() => abrirDialogo("revisao")}>
          <CopyPlus className="size-4" />
          Criar Revisão
        </Button>
      </span>

      {dialogo ? (
        <Dialog open onOpenChange={(o) => (!o ? abrirDialogo(null) : undefined)}>
          <DialogContent className="rounded-sm sm:max-w-md">
            <DialogHeader>
              <DialogTitle
                descricao={
                  dialogo === "congelar"
                    ? "A versão fica congelada, como uma competência fechada: a DRE, os Indicadores Manuais e a referência não se editam mais; o nome, a descrição, o comparativo e as justificativas, sim. Para mudar os valores, reabra a versão ou crie uma revisão."
                    : dialogo === "reabrir"
                      ? "A versão volta a ser editável, como a reabertura de uma competência: a DRE, os Indicadores Manuais e a referência. As revisões já criadas a partir dela continuam como estão."
                      : "Cria uma cópia da versão congelada (a DRE, os indicadores, o comparativo e as justificativas), aberta para edição: um cenário novo na lista de Cenários e Projeções. A versão de origem continua congelada."
                }
              >
                {TITULO[dialogo]}
              </DialogTitle>
              <DialogDescription>
                {cenario.nome} · {dialogo === "revisao" ? `${versao} → ${rotuloVersao(proxima)}` : versao}
              </DialogDescription>
            </DialogHeader>
            {/* Os avisos da marcação ficam à vista: dizem o que ainda falta fazer. */}
            {cenario.marcacao && dialogo === "reabrir" ? <p className="text-sm text-gray-700">O cenário continua marcado: para editar os dados, tire também a marcação.</p> : null}
            {cenario.marcacao && dialogo === "revisao" ? <p className="text-sm text-gray-700">A marcação fica na {versao}: para passá-la à revisão, remarque em Configurações / Cenário.</p> : null}
            <Erro erro={mutacao.isError ? mensagemDeErro(mutacao.error, `Não foi possível ${TITULO[dialogo].toLowerCase()}.`) : null} />
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => abrirDialogo(null)}>
                Cancelar
              </Button>
              <Button type="button" className={botaoPrimario} disabled={mutacao.isPending} onClick={() => mutacao.mutate()}>
                {mutacao.isPending
                  ? "Gravando…"
                  : dialogo === "congelar"
                    ? `Congelar ${versao}`
                    : dialogo === "reabrir"
                      ? `Reabrir ${versao}`
                      : `Criar ${rotuloVersao(proxima)}`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
