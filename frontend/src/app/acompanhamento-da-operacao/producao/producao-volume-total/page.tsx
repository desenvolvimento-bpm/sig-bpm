import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Produção › Produção: Volume (Total) (21/12/2026, pedido do Adão: as aberturas por unidade). */
export default function ProducaoVolumeTotalPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_producao:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="producao-volume-total" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
