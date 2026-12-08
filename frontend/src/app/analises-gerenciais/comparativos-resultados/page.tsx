import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ComparativosContent } from "./ComparativosContent";

/** Comparativos de Resultados (08/12/2026, Análises Gerenciais): a lista dos comparativos. */
export default function ComparativosDeResultadosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="comparativos_resultados:ler" fallback={<SemLeitura />}>
        <ComparativosContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
