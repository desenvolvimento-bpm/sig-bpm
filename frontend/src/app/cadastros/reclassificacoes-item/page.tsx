import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ReclassificacoesItemContent } from "./ReclassificacoesItemContent";

/** As Reclassificações por Item (12/12/2026, pedido do Adão; Cadastros Gerais › Contábil). */
export default function ReclassificacoesItemPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_contabil.reclassificacoes_item:ler" fallback={<SemLeitura />}>
        <ReclassificacoesItemContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
