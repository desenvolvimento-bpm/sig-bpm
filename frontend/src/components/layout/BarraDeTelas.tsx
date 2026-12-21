"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import { usePermissions } from "@/context/PermissionContext";
import { comOExercicio, exercicioDaRota } from "@/lib/exercicioDaRota";
import { itemPermitido, type NavItem } from "@/lib/navigation-config";

import { TelasNaBarra } from "./BarraDoTopo";
import { EtiquetasDaBarra } from "./EtiquetasDaBarra";

/** `etiquetas` (12/11/2026): a situação da competência aberta (o Quadro de Lotação), à direita da barra. */
type Props = { grupo: NavItem; atual: string; etiquetas?: ReactNode };

/**
 * As telas de um grupo (Cadastros Gerais, Controle de Usuários…) na barra do topo (17/12/2026; antes, numa barra própria, no
 * formato da barra de etapas do mês): o nome do grupo, o processo (18/12/2026, pedido do Adão: no início do caminho, no lugar do
 * seletor em amarelo-ouro), e a tela aberta, com a lista das telas que o perfil alcança. Com a tela inicial do processo (12/11/2026: a
 * lista das competências da Gestão de Colaboradores; os exercícios dos Cadastros Gerais), o nome dele leva a ela; a tela com nome curto
 * mostra o curto (o completo na dica).
 */
export function BarraDeTelas({ grupo, atual, etiquetas }: Props) {
  const { hasPermission } = usePermissions();
  // Dentro de um exercício dos Cadastros Gerais (14/12/2026), as telas levam o ano dele.
  const ano = exercicioDaRota(usePathname());
  const permitido = itemPermitido(grupo, hasPermission);
  if (!permitido?.telas) return null;
  return (
    <>
      <TelasNaBarra
        rotulo={`Telas de ${grupo.title}`}
        processo={{ nome: grupo.title, href: permitido.href }}
        atual={permitido.telas.find((t) => t.title === atual)?.href ?? ""}
        telas={permitido.telas.map((t) => ({ chave: t.href, rotulo: t.curto ?? t.title, dica: t.curto ? t.title : undefined, href: comOExercicio(t.href, ano) }))}
      />
      {etiquetas ? <EtiquetasDaBarra>{etiquetas}</EtiquetasDaBarra> : null}
    </>
  );
}
