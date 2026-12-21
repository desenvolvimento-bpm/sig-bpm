import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoGastosContent } from "../components/AcompanhamentoGastosContent";

/** Acompanhamento dos Gastos › Centros de Custo (21/12/2026, pedido do Adão). */
export default function CentrosDeCustoPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_gastos.centros:ler" fallback={<SemLeitura />}>
        <AcompanhamentoGastosContent aba="centros" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
