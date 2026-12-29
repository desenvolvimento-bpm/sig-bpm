import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { PainelDoMes } from "./PainelDoMes";

/** O Painel de Bordo do mês (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados. */
export default function PainelDoMesPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="totais:ler" fallback={<SemLeitura />}>
        <PainelDoMes />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
