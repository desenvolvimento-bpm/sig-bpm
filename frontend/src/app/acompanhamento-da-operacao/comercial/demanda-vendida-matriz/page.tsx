import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Comercial › Demanda Vendida (Matriz) (20/12/2026, pedido do Adão: as demandas em três abas). */
export default function DemandaVendidaMatrizPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_comercial:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="demanda-vendida-matriz" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
