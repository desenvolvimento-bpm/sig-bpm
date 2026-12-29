"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CloudCheck, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import { Abas } from "@/components/shared/Abas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { classeSelect, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { ConfiguracoesDoRelatorio } from "@/app/apresentacoes-de-resultados/_slides/components/ConfiguracoesDoRelatorio";
import { useProcesso } from "@/app/apresentacoes-de-resultados/_slides/components/processo";
import type { MudancaDasConfiguracoes } from "@/app/apresentacoes-de-resultados/_slides/services/relatoriosExecutivosService";

import { AUTOMATICA, TEXTO_DA_AUTOMATICA } from "../services/paineisDeBordoService";
import { CompartilharPainel } from "./CompartilharPainel";
import { CampoDaReferencia, type TipoDaReferencia } from "./ReferenciaDoPainel";
import { CampoVisualizacaoDoPainel } from "./VisualizacaoDoPainel";

/** O destaque das Configurações dos cenários (01/11/2026, pedido do Adão): a faixa amarelo-ouro à esquerda. */
const DESTAQUE = "rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white";

type AbaDasConfiguracoes = "geral" | "comparativos";

/**
 * As Configurações da apresentação (01/11/2026, pedido do Adão: em duas abas, como as dos cenários, e em destaques). A
 * aba **Geral**: o grupo Painel (o nome, a competência e a visualização), o Compartilhar (os editores convidados) e o
 * Excluir Apresentação — quem criou a apresentação (ou o Administrador) e, desde 03/11/2026, com a apresentação em elaboração, os editores
 * convidados mudam o Painel e o Compartilhar; o Excluir fica com quem a criou. A aba **Comparativos**: a Comparação Padrão e a
 * Comparação PROVA (as dos Relatórios Executivos), que quem edita a apresentação (também os editores convidados) muda.
 */
export function ConfiguracoesDoPainel({ painelId, excluir }: { painelId: string; excluir: React.ReactNode }) {
  const [aba, setAba] = useAbaLembrada<AbaDasConfiguracoes>("configuracoes", "geral", ["geral", "comparativos"]);
  return (
    <div className="space-y-6">
      <Abas
        rotulo="Configurações da apresentação"
        ativa={aba}
        onMudar={(a) => setAba(a as AbaDasConfiguracoes)}
        abas={[
          { chave: "geral", rotulo: "Geral" },
          { chave: "comparativos", rotulo: "Comparativos" },
        ]}
      />
      {aba === "geral" ? (
        <>
          <GeralDoPainel painelId={painelId} excluir={excluir} />
          <CompartilharPainel painelId={painelId} />
        </>
      ) : (
        <ConfiguracoesDoRelatorio relatorioId={painelId} destaque />
      )}
    </div>
  );
}

/**
 * O grupo Painel da aba Geral (31/10/2026): o nome, a visualização (Privada ou Pública, como nos cenários) e a competência
 * — só mais um campo, entre as fechadas (vários apresentações por competência), ou, desde 03/11/2026, a Automática (a última
 * fechada, sempre; com o aviso de que os textos não mudam com ela). Cada mudança se salva na hora; quem criou a apresentação (ou o
 * Administrador) muda e, com a apresentação em elaboração, também os editores convidados (03/11/2026). O Excluir Apresentação (`excluir`)
 * fica no canto de baixo, à direita, do grupo (03/11/2026, pedido do Adão; antes, embaixo do Compartilhar). Desde 11/12/2026 (pedido do
 * Adão), a Referência, como no Nova Apresentação: Realizado (a competência) ou Cenários (a Lista de Cenários e o Mês); a escolha do cenário,
 * do mês dele e da competência se salva; a troca só da opção, não (sem um cenário ou uma competência escolhidos, fica como estava).
 */
function GeralDoPainel({ painelId, excluir }: { painelId: string; excluir: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { rota, servico } = useProcesso();
  const chave = [rota, "configuracoes", painelId];
  const consulta = useQuery({ queryKey: chave, queryFn: () => servico.configuracoes(painelId) });
  // O nome em edição; undefined: o gravado.
  const [nome, setNome] = useState<string | undefined>(undefined);
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  // A opção da Referência em edição (11/12/2026); null: a gravada. E o mês do cenário antes de escolhê-lo.
  const [tipoEmEdicao, setTipoEmEdicao] = useState<TipoDaReferencia | null>(null);
  const [mesAntes, setMesAntes] = useState(12);
  const gravar = useMutation({
    mutationFn: (m: MudancaDasConfiguracoes) => servico.gravarConfiguracoes(painelId, m),
    onError: () => setNome(undefined),
    onSuccess: (c, m) => {
      queryClient.setQueryData(chave, c);
      // A barra, o título dos slides e a lista mostram o nome, a visualização e a competência.
      queryClient.invalidateQueries({ queryKey: [rota, "relatorio", painelId] });
      queryClient.invalidateQueries({ queryKey: [rota], exact: true });
      // Os cards e as tabelas mudam de mês (e, na automática, de comparação).
      if ("ano" in m || "automatica" in m || "mes" in m || "cenarioReferenciaId" in m) {
        queryClient.invalidateQueries({ queryKey: [rota, "dados", painelId] });
        queryClient.invalidateQueries({ queryKey: [rota, "resultados", painelId] });
      }
      setNome(undefined);
      setTipoEmEdicao(null);
      setSalvoEm(new Date());
      toast.success(
        "nome" in m
          ? "Nome da apresentação salvo."
          : "visualizacao" in m
            ? "Visualização da apresentação salva."
            : "automatica" in m
              ? "Competência automática salva: a apresentação mostra sempre a última competência fechada."
              : "cenarioReferenciaId" in m
                ? "Referência da apresentação salva: os cards e as tabelas trazem os valores do cenário."
                : "ano" in m
                  ? "Competência da apresentação salva: os cards e as tabelas vão até ela."
                  : "Mês do cenário salvo: os cards e as tabelas vão até ele.",
      );
    },
  });
  if (consulta.isError) return <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar as configurações da apresentação.")} />;
  if (!consulta.data) return <div className="h-48 animate-pulse rounded-sm bg-gray-100" />;
  const c = consulta.data;
  const pode = !!c.podeEditarGeral;
  const travado = !pode || gravar.isPending;
  const tipo: TipoDaReferencia = tipoEmEdicao ?? (c.referencia ? "CENARIOS" : "REALIZADO");
  const gravarNome = () => {
    const n = (nome ?? c.nome ?? "").trim();
    if (nome === undefined || n === c.nome) return setNome(undefined);
    if (!n) {
      toast.error("Dê um nome à apresentação.");
      return setNome(undefined);
    }
    gravar.mutate({ nome: n });
  };
  return (
    <section className={`space-y-4 p-5 ${DESTAQUE}`} data-tour="grupo-apresentacao">
      <div>
        <h2
          data-balao="O nome, a referência e a visualização da apresentação. No Realizado, os cards e as tabelas trazem as competências fechadas até a escolhida; num cenário, os valores dele até o mês escolhido, com a descrição dele no lugar do Realizado."
          className="w-fit cursor-help text-base font-bold text-gray-900"
        >
          Apresentação
        </h2>
        <p className="mt-1 text-sm text-gray-600">Criada por {c.criadoPor}.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="nome-do-painel" descricao="O nome da apresentação, na barra do topo e nos slides.">
            Nome
          </Label>
          <Input
            id="nome-do-painel"
            value={nome ?? c.nome ?? ""}
            maxLength={80}
            disabled={travado}
            onChange={(e) => setNome(e.target.value)}
            onBlur={gravarNome}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setNome(undefined);
            }}
            className="rounded-sm disabled:bg-gray-50 disabled:text-gray-700 disabled:opacity-100"
          />
        </div>
      </div>
      <CampoDaReferencia
        tipo={tipo}
        onTipo={(t) => setTipoEmEdicao(t === (c.referencia ? "CENARIOS" : "REALIZADO") ? null : t)}
        competencia={
          <div className="space-y-1.5 sm:max-w-[calc(50%-0.5rem)]">
            <Label htmlFor="competencia-do-painel">Competência</Label>
            <select
              id="competencia-do-painel"
              value={c.referencia ? "" : c.automatica ? AUTOMATICA : `${c.ano}|${c.mes}`}
              disabled={travado}
              onChange={(e) => {
                if (e.target.value === AUTOMATICA) return gravar.mutate({ automatica: true });
                const [ano, mes] = e.target.value.split("|").map(Number);
                gravar.mutate({ ano, mes });
              }}
              className={classeSelect}
            >
              {/* Na referência num cenário (11/12/2026), a escolha da competência volta ao realizado. */}
              {c.referencia ? (
                <option value="" disabled>
                  Escolha a competência
                </option>
              ) : null}
              {c.ultimaFechada ? <option value={AUTOMATICA}>Automática (a última fechada: {c.ultimaFechada})</option> : null}
              {(c.competencias ?? []).map((x) => (
                <option key={`${x.ano}|${x.mes}`} value={`${x.ano}|${x.mes}`}>
                  {x.rotulo}
                </option>
              ))}
            </select>
          </div>
        }
        cenarios={c.cenariosDaReferencia ?? []}
        cenarioId={c.referencia?.cenarioId ?? null}
        onCenario={(x) => (x.id !== c.referencia?.cenarioId ? gravar.mutate({ cenarioReferenciaId: x.id, ...(c.referencia ? {} : { mes: mesAntes }) }) : undefined)}
        mes={c.referencia ? (c.mes ?? 12) : mesAntes}
        onMes={(m) => (c.referencia ? gravar.mutate({ mes: m }) : setMesAntes(m))}
        desabilitado={travado}
      />
      {/* O aviso da competência automática (03/11/2026): os números mudam sozinhos; os textos, não. */}
      {c.automatica ? <p className="rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">{TEXTO_DA_AUTOMATICA}</p> : null}
      <CampoVisualizacaoDoPainel valor={c.visualizacao ?? "PRIVADO"} onMudar={(v) => (v !== c.visualizacao ? gravar.mutate({ visualizacao: v }) : undefined)} emLinhas desabilitado={travado} />
      <Erro erro={gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível salvar as configurações da apresentação.") : null} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        {pode ? (
          <p className="flex items-center justify-end gap-1.5 text-sm text-gray-500" role="status">
            {gravar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <CloudCheck className="size-4" />}
            {gravar.isPending ? "Salvando…" : salvoEm ? `Salvo às ${salvoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "As mudanças se salvam sozinhas."}
          </p>
        ) : (
          <p className="min-w-0 flex-1 text-sm text-gray-600">
            Quem criou a apresentação ({c.criadoPor}), o Administrador e, com a apresentação em elaboração, os editores convidados mudam o nome, a referência e a
            visualização.
          </p>
        )}
        {excluir}
      </div>
    </section>
  );
}
