import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Comercial › Demanda Vendida (Montagem) (20/12/2026, pedido do Adão: as demandas em três abas). */
export default function DemandaVendidaMontagemPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_comercial:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="demanda-vendida-montagem" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
