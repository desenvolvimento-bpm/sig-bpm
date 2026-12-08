import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ComparativoResultadosContent } from "./ComparativoResultadosContent";

/** A tela Resultados de um comparativo (08/12/2026): os Resultados Empresariais com os Valores de Referência e os de Comparação. */
export default function ComparativoResultadosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="comparativos_resultados:ler" fallback={<SemLeitura />}>
        <ComparativoResultadosContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
