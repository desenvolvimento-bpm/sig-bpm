import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ExternoContent } from "./ExternoContent";

/** A tela Externo (27/11/2026, pedido do Adão), na Central de Conectividade, logo depois de Acessos. */
export default function ExternoPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="conectividade_externo.planejamento:ler" fallback={<SemLeitura />}>
        <ExternoContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
