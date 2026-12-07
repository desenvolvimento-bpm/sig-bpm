import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { PremissasContent } from "./PremissasContent";

/** O Realizado por Obra (07/12/2026), Premissas: os Rateios por Linha e os Créditos e Estornos. */
export default function PremissasDoRealizadoPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="realizado_obra_premissas:ler" fallback={<SemLeitura />}>
        <PremissasContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
