import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Serviços › Montagem (18/12/2026, pedido do Adão). */
export default function MontagemPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_servicos:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="montagem" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
