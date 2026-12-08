import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { PainelDaObraContent } from "./PainelDaObraContent";

/** O Realizado por Obra, Painel de Bordo (07/12/2026, pedido do Adão: a Reformulação dos Indicadores): os indicadores da venda, em cards. */
export default function PainelDaObraPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="realizado_obra_painel:ler" fallback={<SemLeitura />}>
        <PainelDaObraContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
