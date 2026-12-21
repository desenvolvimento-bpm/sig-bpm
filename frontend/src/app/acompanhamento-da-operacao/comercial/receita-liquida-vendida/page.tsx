import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Comercial › Receita Líquida Vendida (18/12/2026, pedido do Adão). */
export default function ReceitaLiquidaVendidaPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_comercial:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="receita-liquida-vendida" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
