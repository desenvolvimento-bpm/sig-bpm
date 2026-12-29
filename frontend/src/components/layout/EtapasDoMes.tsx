"use client";


import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/context/PermissionContext";
import { chaveDaEtapa, etapasDoMes, rotuloDoMes } from "@/lib/etapasDoMes";
import { processoDoMenu } from "@/lib/navigation-config";

import { estornosImpostosService, LISTA_ESTORNOS } from "@/app/fechamento-mensal/[anoMes]/listas/services/estornosImpostosService";
import { apuracaoService } from "@/app/fechamento-mensal/services/apuracaoService";
import { competenciasService } from "@/app/fechamento-mensal/services/competenciasService";
import { StatusCompetenciaBadge } from "@/app/fechamento-mensal/components/StatusCompetenciaBadge";
import { SinalDadosNovos } from "@/components/shared/SinalDadosNovos";
import { ETIQUETA_DO_SELETOR, SeletorNaBarra, TelasNaBarra } from "./BarraDoTopo";
import { EtiquetasDaBarra } from "./EtiquetasDaBarra";

type Props = { anoMes: string; chave: string | null };

/**
 * As etapas do mês (decisão D1 do levantamento de layout), na barra do topo (17/12/2026; antes, numa barra própria): o mês na primeira
 * etiqueta (18/12/2026, sem a lista: outro mês, pelo Fechamento Mensal, no início do caminho); a etapa aberta no caminho, com a lista das etapas na ordem
 * em que se trabalha e os sinais que pedem atenção (pendências de classificação, tabelas dos Estornos de Impostos sem o
 * aproveitamento, entradas alteradas depois da apuração); e a situação da competência nas etiquetas.
 */
export function EtapasDoMes({ anoMes, chave }: Props) {
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const etapas = etapasDoMes(hasPermission, user?.acesso);
  const veSituacao = ["dre:ler", "classificacao:ler", "previas.receita:ler"].some(hasPermission);
  // A etapa acesa: nas etapas com abas (Totais e Prévias), a de qualquer aba delas.
  const etapaAtual = chaveDaEtapa(chave);

  const competencias = useQuery({ queryKey: ["competencias", "todos"], queryFn: () => competenciasService.listar() });
  const situacao = useQuery({ queryKey: ["apuracao", anoMes], queryFn: () => apuracaoService.situacao(anoMes), enabled: veSituacao });
  // As tabelas dos Estornos de Impostos sem o aproveitamento gravado (16/12/2026, pedido do Adão: "as pendências (uma por tabela)
  // devem aparecer em Listas, como as pendências de Classificação"), para quem alcança a aba.
  const veEstornos = hasPermission("listas_operacionais:ler") && (!user?.acesso.recorteSetor || user.acesso.setores.includes(LISTA_ESTORNOS.tipo));
  const estornos = useQuery({
    queryKey: ["listas", anoMes, LISTA_ESTORNOS.slug, "pendencias"],
    queryFn: () => estornosImpostosService.pendencias(anoMes),
    enabled: veEstornos,
  });
  const atual = competencias.data?.itens.find((c) => `${c.ano}-${String(c.mes).padStart(2, "0")}` === anoMes);
  const s = situacao.data;

  const semAproveitamento = estornos.data?.semAproveitamento.length ?? 0;
  const sinal = (k: string) => {
    if (k === "listas" && semAproveitamento > 0) {
      return (
        <span className="bg-bpm-primary rounded-sm px-1.5 text-xs font-bold text-black" title="Tabelas dos Estornos de Impostos sem o aproveitamento gravado">
          {semAproveitamento}
        </span>
      );
    }
    if (!s) return null;
    if (k === "classificacao" && s.pendenciasClassificacao > 0) {
      return <span className="bg-bpm-primary rounded-sm px-1.5 text-xs font-bold text-black" title="Lançamentos com pendência de classificação">{s.pendenciasClassificacao}</span>;
    }
    if (k === "resultados" && s.mudancas.length > 0) {
      return <span className="size-2 rounded-full bg-yellow-600" title="Entradas alteradas depois da apuração: reapure" />;
    }
    if (k === "resultados" && s.competencia.status === "FECHADA") return <Lock className="size-3 text-gray-500" aria-label="Fechada" />;
    return null;
  };
  // As divergências abertas do mês, no número em amarelo (como as pendências da classificação).
  const abertas = atual?._count.divergencias ?? 0;
  // Os sinais que pedem atenção (o cadeado da competência fechada, não): acendem o ponto amarelo no caminho da barra do topo.
  const avisoDe = (k: string) =>
    (k === "listas" && semAproveitamento > 0) ||
    (k === "divergencias" && abertas > 0) ||
    (!!s && ((k === "classificacao" && s.pendenciasClassificacao > 0) || (k === "resultados" && s.mudancas.length > 0)));
  const sinalDe = (k: string) =>
    k === "divergencias" && abertas > 0 ? (
      <span className="bg-bpm-primary rounded-sm px-1.5 text-xs font-bold text-black" title="Divergências abertas">
        {abertas}
      </span>
    ) : (
      sinal(k)
    );

  return (
    <>
      {/* O mês aberto, na primeira etiqueta (18/12/2026, pedido do Adão: branca com borda cinza, como as outras, sem a lista; outro mês, pelo Fechamento Mensal, no início do caminho). */}
      <SeletorNaBarra>
        <span className={ETIQUETA_DO_SELETOR}>
          {rotuloDoMes(anoMes)}
          <span className="text-gray-500">{atual?.nomeMes}</span>
          {atual?.dadosNovos ? <SinalDadosNovos /> : null}
        </span>
      </SeletorNaBarra>
      <TelasNaBarra
        rotulo="Etapas do mês"
        processo={processoDoMenu("/fechamento-mensal")}
        atual={etapaAtual ?? ""}
        telas={etapas.map((e) => ({ chave: e.chave, rotulo: e.rotulo, href: `/fechamento-mensal/${anoMes}/${e.caminho}`, sinal: sinalDe(e.chave), aviso: avisoDe(e.chave) }))}
      />
      {/* A situação da competência à direita da barra (27/10/2026; antes, ao lado do mês), como nas barras dos cenários e dos relatórios. */}
      {atual ? (
        <EtiquetasDaBarra>
          <StatusCompetenciaBadge status={atual.status} />
        </EtiquetasDaBarra>
      ) : null}
    </>
  );
}
