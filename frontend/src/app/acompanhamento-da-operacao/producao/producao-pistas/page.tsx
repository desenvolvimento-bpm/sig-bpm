import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Produção › Produção: Pistas (Filial) (18/12/2026, pedido do Adão). */
export default function ProducaoPistasPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_producao:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="producao-pistas" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
