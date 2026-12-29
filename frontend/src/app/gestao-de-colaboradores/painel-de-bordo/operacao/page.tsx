import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { PainelDoQuadro } from "../components/PainelDoQuadro";

/** Gestão de Colaboradores › Painel de Bordo › Operação (09/12/2026): os indicadores dos Movimentos do Quadro de Lotação. */
export default function PainelOperacaoPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="colaboradores_painel.operacao:ler" fallback={<SemLeitura />}>
        <PainelDoQuadro aba="operacao" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
