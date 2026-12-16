import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ExternoContent } from "./ExternoContent";

/** A tela Externo (27/11/2026, pedido do Adão), na Central de Conectividade, logo depois de Acessos. */
export default function ExternoPage() {
  return (
    <ProtectedLayout>
      {/* A tela abre com qualquer aba permitida (14/12/2026: a Ferramenta de Planejamento ou o TOTVS RM). */}
      <PermissionGuard permission="conectividade_externo:ler" fallback={<SemLeitura />}>
        <ExternoContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
