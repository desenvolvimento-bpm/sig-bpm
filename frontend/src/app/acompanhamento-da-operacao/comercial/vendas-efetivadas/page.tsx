import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Comercial › Vendas Efetivadas (18/12/2026, pedido do Adão). */
export default function VendasEfetivadasPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_comercial:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="vendas-efetivadas" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
