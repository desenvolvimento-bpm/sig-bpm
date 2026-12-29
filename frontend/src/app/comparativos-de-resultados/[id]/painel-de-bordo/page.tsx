import { Suspense } from "react";

import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ComparativoPainelContent } from "./ComparativoPainelContent";

/** O Painel de Bordo de um comparativo (08/12/2026): os indicadores da referência contra os das comparações, uma aba por tipo. */
export default function ComparativoPainelPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="comparativos_resultados:ler" fallback={<SemLeitura />}>
        {/* A aba pedida no endereço (?aba=eficiencia) se lê com useSearchParams, dentro do Suspense. */}
        <Suspense fallback={<div className="h-64 animate-pulse rounded-sm bg-gray-100" />}>
          <ComparativoPainelContent />
        </Suspense>
      </PermissionGuard>
    </ProtectedLayout>
  );
}
