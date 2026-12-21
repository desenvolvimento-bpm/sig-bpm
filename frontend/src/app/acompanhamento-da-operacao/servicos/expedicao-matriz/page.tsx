import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Serviços › Expedição (Matriz) (21/12/2026, pedido do Adão: as aberturas por unidade). */
export default function ExpedicaoMatrizPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_servicos:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="expedicao-matriz" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
