import { Suspense } from "react";

import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { CenarioPainelContent } from "@/app/cenarios-e-projecoes/sinteticos/[id]/painel-de-bordo/CenarioPainelContent";

/** O Painel de Bordo de um cenário analítico (13/10/2026): a mesma tela dos sintéticos, com a permissão dos Cenários Analíticos. */
export default function CenarioPainelAnaliticoPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cenarios_analiticos_painel:ler" fallback={<SemLeitura />}>
        {/* A aba pedida no endereço (?aba=indicadores) se lê com useSearchParams, dentro do Suspense. */}
        <Suspense fallback={<div className="h-64 animate-pulse rounded-sm bg-gray-100" />}>
          <CenarioPainelContent />
        </Suspense>
      </PermissionGuard>
    </ProtectedLayout>
  );
}
