"use client";

import { Check, Globe, Lock } from "lucide-react";

import { ETIQUETA_DO_SELETOR, SeletorNaBarra, TelasNaBarra } from "@/components/layout/BarraDoTopo";
import { EtiquetasDaBarra } from "@/components/layout/EtiquetasDaBarra";
import { processoDoMenu } from "@/lib/navigation-config";

import { CONFIGURACOES } from "@/app/analises-gerenciais/relatorios-executivos/components/ConfiguracoesDoRelatorio";
import { EtiquetaSituacao } from "@/app/analises-gerenciais/relatorios-executivos/components/EtiquetaSituacao";
import type { Relatorio } from "@/app/analises-gerenciais/relatorios-executivos/services/relatoriosExecutivosService";

import { ROTULO_DA_VISUALIZACAO, rotuloDaCompetencia } from "../services/paineisDeBordoService";

/**
 * As partes do painel de bordo na barra do topo (17/12/2026; antes, numa barra própria, como a dos Relatórios Executivos): o nome
 * do painel e a competência na primeira etiqueta (18/12/2026, sem a lista: outro painel, por Painéis e Apresentações, no início do
 * caminho; na competência automática, 03/11/2026, “Automática · Outubro/2026”); a tela aberta no caminho, com a lista das telas Configurações e Painel de Bordo (com o
 * check verde quando o painel está finalizado, 01/11/2026); e, nas etiquetas, a situação e a visualização (Privado ou Público).
 */
export function BarraDoPainel({ painel, chave, onMudar }: { painel: Relatorio; chave: string; onMudar: (chave: string) => void }) {
  const telas = [
    { chave: CONFIGURACOES, nome: "Configurações", dica: "Configurações do painel (o nome, a referência, a visualização, o compartilhamento e os comparativos)", finalizado: null },
    ...painel.abas.map((a) => ({ chave: a.chave, nome: a.nome, dica: a.nome, finalizado: a.situacao === "FINALIZADO" ? a : null })),
  ];
  const privado = painel.visualizacao === "PRIVADO";
  return (
    <>
      {/* O painel e a competência, na primeira etiqueta (18/12/2026, pedido do Adão: branca com borda cinza, como as outras, sem a lista; outro painel, por Painéis e Apresentações, no início do caminho). */}
      <SeletorNaBarra>
        <span className={ETIQUETA_DO_SELETOR} title={`${painel.nome} · ${rotuloDaCompetencia(painel)}`}>
          <span className="truncate">
            {painel.nome} · {rotuloDaCompetencia(painel)}
          </span>
        </span>
      </SeletorNaBarra>
      <TelasNaBarra
        rotulo="Telas do painel"
        processo={processoDoMenu("/analises-gerenciais/paineis-de-bordo")}
        atual={chave}
        telas={telas.map((t) => ({
          chave: t.chave,
          rotulo: t.nome,
          dica: t.dica,
          onClick: () => onMudar(t.chave),
          // O check das etapas feitas do Fechamento Mensal, como nos grupos dos relatórios (01/11/2026).
          sinal: t.finalizado ? <CheckDoFinalizado em={t.finalizado.finalizadoEm} por={t.finalizado.finalizadoPor} /> : undefined,
        }))}
      />
      {/* A situação e a visualização à direita da barra, como as etiquetas das outras barras (27/10/2026). */}
      <EtiquetasDaBarra>
        <EtiquetaSituacao situacao={painel.situacao} />
        <span
          title={
            privado
              ? "Só quem criou o painel, os editores convidados e os Administradores o veem."
              : painel.situacao === "FINALIZADO"
                ? "Todos os usuários com permissão em Painéis e Apresentações o veem."
                : "Aparece para todos os usuários com permissão em Painéis e Apresentações quando for finalizado."
          }
          className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-px text-xs font-medium whitespace-nowrap ${privado ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"}`}
        >
          {privado ? <Lock className="size-3" /> : <Globe className="size-3" />}
          {painel.visualizacao ? ROTULO_DA_VISUALIZACAO[painel.visualizacao] : null}
        </span>
      </EtiquetasDaBarra>
    </>
  );
}

/** O check verde do painel finalizado (a dica: quem o finalizou e quando). */
function CheckDoFinalizado({ em, por }: { em: string | null; por: string | null }) {
  return (
    <span title={`Finalizado${por ? ` por ${por}` : ""}${em ? ` em ${new Date(em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""}`}>
      <Check className="size-4 text-green-500" aria-label="Finalizado" />
    </span>
  );
}
