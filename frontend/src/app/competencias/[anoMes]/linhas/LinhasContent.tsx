"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePermissions } from "@/context/PermissionContext";
import { PainelDeLinhas } from "@/app/relatorios/resultados/ResultadosContent";

import { mensagemDeErro } from "../conferencia-planilha/services/conferenciaService";
import { dataHora, lerAnoMes, rotuloCompetencia } from "../utils/formatacao";
import { linhasService, type LinhasDoMes } from "./services/linhasService";

const botaoPrimario = "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm";
const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;

/**
 * As Linhas do mês: a aba Linhas da tela Resultados (07/12/2026, pedido do Adão), depois de Centros de Custo — a DRE de cada unidade
 * dividida entre as linhas, gravada na apuração (a etapa Linhas, a última dela) e congelada com o fechamento. O cabeçalho da tela
 * Resultados mostra o botão Gravar (BotaoGravarLinhas) com esta aba aberta; o corpo é a AbaLinhas.
 */
const useLinhasDoMes = (anoMes: string) => useQuery({ queryKey: ["linhas-do-mes", anoMes], queryFn: () => linhasService.doMes(anoMes), enabled: lerAnoMes(anoMes) !== null });

const Destaque = ({ children }: { children: ReactNode }) => (
  <div className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">{children}</div>
);

/** O que falta para o mês ter as linhas, ou quando foram gravadas. */
function Situacao({ dados }: { dados: LinhasDoMes }) {
  const s = dados.situacao;
  if (s.gravadaEm) {
    // As obras (o Realizado por Obra): gravadas com as linhas, ou depois, na competência fechada que já tinha as linhas.
    const obras = !s.obrasGravadasEm
      ? s.podeGravar
        ? " As obras ainda não foram gravadas: grave-as (botão Gravar), com os cadastros de hoje."
        : " As obras ainda não foram gravadas: reapure a competência (Reapurar Competência, no alto) para gravá-las."
      : s.obrasGravadasEm.slice(0, 16) === s.gravadaEm.slice(0, 16)
        ? " As obras foram gravadas junto."
        : ` Obras gravadas em ${dataHora(s.obrasGravadasEm)}.`;
    return (
      <Destaque>
        Linhas gravadas em {dataHora(s.gravadaEm)}
        {s.status === "FECHADA" ? ", congeladas com o fechamento." : ", na última apuração."}
        {obras}
      </Destaque>
    );
  }
  return (
    <Destaque>
      {s.podeGravar
        ? "A competência foi fechada sem as linhas gravadas: grave as linhas (botão Gravar), com as Regras de Rateio e as tarefas de hoje."
        : s.apurada
          ? "A competência foi apurada sem as linhas gravadas: reapure-a (Reapurar Competência, no alto) para gravar as linhas."
          : "A competência ainda não foi apurada: as linhas são gravadas na apuração (Apurar Competência, no alto)."}
    </Destaque>
  );
}

/**
 * A DRE de cada linha no mês: a lista à esquerda, por unidade, e a DRE da escolhida, da receita à Margem de Contribuição, como a aba
 * Linhas dos Resultados Empresariais, só com o mês da competência.
 */
function DREDasLinhas({ anoMes }: { anoMes: string }) {
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const lista = useQuery({ queryKey: ["linhas-do-mes", anoMes, "lista"], queryFn: () => linhasService.lista(anoMes) });
  const linhas = lista.data?.linhas ?? [];
  const id = (escolhida && linhas.some((l) => l.id === escolhida) ? escolhida : linhas[0]?.id) ?? null;
  const linha = useQuery({ queryKey: ["linhas-do-mes", anoMes, "linha", id], queryFn: () => linhasService.linha(anoMes, id!), enabled: id !== null });
  if (lista.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(lista.error, "Erro ao carregar as linhas.")}</p>
      </div>
    );
  }
  if (lista.isPending) return <Carregando />;
  if (linhas.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma linha das unidades que o seu perfil lê.</p>;
  return <PainelDeLinhas linhas={linhas} id={id} onEscolher={setEscolhida} linha={linha} soOMes />;
}

/** O corpo da aba Linhas: a situação das linhas do mês e, com elas gravadas, a DRE de cada linha. */
export function AbaLinhas({ anoMes }: { anoMes: string }) {
  const consulta = useLinhasDoMes(anoMes);
  const dados = consulta.data;
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar as linhas do mês.")}</p>
      </div>
    );
  }
  if (!dados) return <Carregando />;
  return (
    <div className="space-y-6">
      <Situacao dados={dados} />
      {dados.situacao.gravadaEm ? <DREDasLinhas anoMes={anoMes} /> : null}
    </div>
  );
}

/**
 * O Gravar das linhas, no cabeçalho da tela Resultados com a aba Linhas aberta: na competência fechada sem as linhas (ou sem as obras)
 * gravadas, para quem edita a aba Linhas. Com as linhas já gravadas, grava só as obras.
 */
export function BotaoGravarLinhas({ anoMes }: { anoMes: string }) {
  const periodo = lerAnoMes(anoMes);
  const { hasPermission } = usePermissions();
  const queryClient = useQueryClient();
  const [confirmar, setConfirmar] = useState(false);
  const consulta = useLinhasDoMes(anoMes);
  const soObras = !!consulta.data?.situacao.gravadaEm;
  const gravar = useMutation({
    mutationFn: () => linhasService.gravar(anoMes),
    onSuccess: (dados) => {
      queryClient.setQueryData(["linhas-do-mes", anoMes], dados);
      queryClient.invalidateQueries({ queryKey: ["linhas-do-mes", anoMes, "lista"] });
      queryClient.invalidateQueries({ queryKey: ["linhas-do-mes", anoMes, "linha"] });
      // Resultados Empresariais passam a mostrar o mês na aba Linhas, e o Realizado por Obra, nas obras.
      queryClient.invalidateQueries({ queryKey: ["relatorios", "resultados"] });
      queryClient.invalidateQueries({ queryKey: ["realizado-obra"] });
      toast.success(`${soObras ? "Obras" : "Linhas e obras"} de ${periodo ? rotuloCompetencia(periodo.ano, periodo.mes) : anoMes} gravadas.`);
      setConfirmar(false);
    },
  });
  if (!periodo || !consulta.data?.situacao.podeGravar || !hasPermission("dre.linhas:editar")) return null;
  const rotulo = rotuloCompetencia(periodo.ano, periodo.mes);
  return (
    <>
      <Button
        type="button"
        className={botaoPrimario}
        onClick={() => {
          gravar.reset();
          setConfirmar(true);
        }}
      >
        <Save className="size-4" />
        Gravar
      </Button>
      <Dialog open={confirmar} onOpenChange={(aberto) => !gravar.isPending && setConfirmar(aberto)}>
        <DialogContent className="rounded-sm sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{soObras ? `Gravar as Obras de ${rotulo}` : `Gravar as Linhas de ${rotulo}`}</DialogTitle>
            <DialogDescription>
              {soObras
                ? "As linhas da competência fechada ficam como estão. As obras de cada linha serão gravadas com as Regras de Rateio, as tarefas das linhas e o cadastro das obras de hoje, e ficam congeladas: para refazê-las, só reabrindo a competência e reapurando."
                : "A competência foi fechada sem as linhas gravadas. As linhas e as obras de cada uma serão gravadas com as Regras de Rateio, as tarefas das linhas e os documentos de hoje, e ficam congeladas: para refazê-las, só reabrindo a competência e reapurando."}
            </DialogDescription>
          </DialogHeader>
          {gravar.isError ? (
            <div className="flex items-center gap-2 rounded-sm border border-red-200 bg-red-50 p-3">
              <AlertCircle className="size-4 shrink-0 text-red-700" />
              <p className="text-sm text-red-700">{mensagemDeErro(gravar.error, "Não foi possível gravar as linhas.")}</p>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-sm" onClick={() => setConfirmar(false)} disabled={gravar.isPending}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => gravar.mutate()} disabled={gravar.isPending} className={botaoPrimario}>
              {gravar.isPending ? "Gravando…" : "Gravar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
