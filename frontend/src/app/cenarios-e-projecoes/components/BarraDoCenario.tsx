"use client";

import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";

import { usePermissions } from "@/context/PermissionContext";
import { processoDoMenu } from "@/lib/navigation-config";
import { ETIQUETA_DO_SELETOR, SeletorNaBarra, TelasNaBarra } from "@/components/layout/BarraDoTopo";
import { EtiquetasDaBarra } from "@/components/layout/EtiquetasDaBarra";

import { cenariosService, PROCESSO_DOS_CENARIOS, rotuloVersao } from "../services/cenariosService";
import { EtiquetaMarcacao, EtiquetaTipo, EtiquetaVigente } from "./EtiquetasCenario";

const ETIQUETA = "rounded-sm border border-gray-300 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-gray-700";
import { useTipoDoCenario } from "./tipoDoCenario";

/** As telas de um cenário (sintético ou analítico), como as abas de Resultados Empresariais. */
export const TELAS_DO_CENARIO: Array<{
  /** O trecho do endereço (29/12/2026: pelo nome da tela). */
  caminho: string;
  /** O nome da tela nas permissões (cenarios_painel, cenarios_analiticos_reajustes…), quando é outro. */
  permissao?: string;
  rotulo: string;
  soAnaliticos?: boolean;
  /** O nome e o trecho do endereço nos analíticos, quando são outros. */
  rotuloAnalitico?: string;
  caminhoAnalitico?: string;
}> = [
  // As configurações do cenário (12/10/2026). Cada tela aparece com a permissão dela (14/10/2026; antes, as Configurações
  // só para quem editava os cenários).
  { caminho: "configuracoes", rotulo: "Configurações" },
  // As premissas dos analíticos (13/10/2026), de onde a DRE deles se calcula.
  { caminho: "premissas", rotulo: "Premissas", soAnaliticos: true },
  { caminho: "resultados", rotulo: "Resultados" },
  // Os Indicadores são uma aba do Painel de Bordo desde 19/10/2026.
  // O Painel de Bordo do cenário (13/10/2026): o cenário × o comparado, como o de Resultados Empresariais.
  { caminho: "painel-de-bordo", permissao: "painel", rotulo: "Painel de Bordo" },
  // O histórico de reajustes do cenário (12/10/2026).
  // Nos analíticos, "Histórico" (19/10/2026).
  { caminho: "reajustes", rotulo: "Reajustes", rotuloAnalitico: "Histórico", caminhoAnalitico: "historico" },
];

/** A rota de uma tela de cenário (sintético ou analítico, 13/10/2026): o id e a tela. */
export function lerRotaDoCenario(pathname: string): { id: string; tela: string } | null {
  const m = pathname.match(/^\/cenarios-e-projecoes\/(?:sinteticos|analiticos)\/([0-9a-f-]{36})(?:\/([^/]+))?/);
  return m ? { id: m[1], tela: m[2] ?? "resultados" } : null;
}

/**
 * As partes de um cenário na barra do topo (17/12/2026; antes, numa barra própria, no formato da barra de etapas do mês): o cenário
 * na primeira etiqueta (18/12/2026, sem a lista: outro cenário, pela lista de Cenários e Projeções, no início do caminho); o processo e a tela aberta no caminho, com a lista das telas
 * Configurações, Resultados, Painel de Bordo (com a aba Indicadores) e Reajustes (Histórico, nos analíticos) — cada uma com a
 * permissão dela no perfil —; e o tipo (28/12/2026), a versão e a marcação nas etiquetas.
 */
export function BarraDoCenario({ id, tela }: { id: string; tela: string }) {
  const { hasPermission } = usePermissions();
  // O cenário aberto, pela lista do tipo dele (a rota diz o tipo).
  const t = useTipoDoCenario();
  const lista = useQuery({ queryKey: ["cenarios", t.tipo], queryFn: () => cenariosService.listar(t.tipo) });
  const atual = lista.data?.find((c) => c.id === id);
  return (
    <>
      {/* O cenário, na primeira etiqueta (18/12/2026, pedido do Adão: branca com borda cinza, como as outras, sem a lista; outro cenário, pela lista do tipo dele, no início do caminho). */}
      <SeletorNaBarra>
        <span className={ETIQUETA_DO_SELETOR} title={atual?.nome}>
          <span className="truncate">{atual?.nome ?? "Cenário"}</span>
          {atual ? <span className="text-gray-500">{atual.ano}</span> : null}
        </span>
      </SeletorNaBarra>
      <TelasNaBarra
        rotulo="Telas do cenário"
        // O processo Cenários e Projeções (28/12/2026): o caminho leva à lista dos dois tipos.
        processo={processoDoMenu(PROCESSO_DOS_CENARIOS.lista)}
        atual={tela}
        telas={TELAS_DO_CENARIO.filter((x) => hasPermission(t.perm(x.permissao ?? x.caminho)) && (!x.soAnaliticos || t.tipo === "ANALITICO")).map((x) => ({
          chave: t.tipo === "ANALITICO" && x.caminhoAnalitico ? x.caminhoAnalitico : x.caminho,
          rotulo: t.tipo === "ANALITICO" && x.rotuloAnalitico ? x.rotuloAnalitico : x.rotulo,
          href: `${t.base}/${id}/${t.tipo === "ANALITICO" && x.caminhoAnalitico ? x.caminhoAnalitico : x.caminho}`,
        }))}
      />
      {/* As etiquetas da versão e da marcação à direita da barra (13/10/2026; o padrão das barras desde 27/10/2026, EtiquetasDaBarra). */}
      <EtiquetasDaBarra>
        {/* O tipo do cenário (28/12/2026: os dois tipos no mesmo processo), antes da versão. */}
        <EtiquetaTipo tipo={t.tipo} classe={ETIQUETA} />
        {atual ? (
          // Do tamanho das outras etiquetas (25/11/2026, pedido do Adão): o cadeado diz que está congelada (a dica explica), como na lista.
          <span
            className={`inline-flex items-center gap-1 ${ETIQUETA}`}
            title={atual.versaoSalvaEm ? "Versão congelada: os dados não se editam (reabra a versão ou crie uma revisão)" : "Versão aberta para edição"}
          >
            {atual.versaoSalvaEm ? <Lock className="size-3 shrink-0" aria-label="Congelada" /> : null}
            {rotuloVersao(atual.versao)}
          </span>
        ) : null}
        {/* Depois da versão, a etiqueta Vigente e a da marcação, com os símbolos (14/10/2026). */}
        {atual?.vigente ? <EtiquetaVigente classe={ETIQUETA} /> : null}
        <EtiquetaMarcacao marcacao={atual?.marcacao ?? null} classe={ETIQUETA} />
        {/* Os Reajustes aplicados na DRE (11/11/2026): a caixa Aplicar ao Recalcular (27/11/2026, Configurações / Comparativo e Reajustes) os marca, e o Recalcular os aplica. */}
        {t.tipo === "ANALITICO" && atual?.reajustesAplicados ? (
          <span className={ETIQUETA} title="A caixa Aplicar ao Recalcular (Configurações / Comparativo e Reajustes) está marcada: cada Recalcular aplica os reajustes sobre as premissas na DRE">
            Reajustes Aplicados
          </span>
        ) : null}
      </EtiquetasDaBarra>
    </>
  );
}
