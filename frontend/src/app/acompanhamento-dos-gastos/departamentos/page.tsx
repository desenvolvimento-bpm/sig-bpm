import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoGastosContent } from "../components/AcompanhamentoGastosContent";

/** Acompanhamento dos Gastos › Departamentos (21/12/2026, pedido do Adão). */
export default function DepartamentosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_gastos.departamentos:ler" fallback={<SemLeitura />}>
        <AcompanhamentoGastosContent aba="departamentos" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
