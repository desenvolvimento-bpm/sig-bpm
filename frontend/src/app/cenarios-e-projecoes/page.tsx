import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { CenariosContent } from "./sinteticos/CenariosContent";

/** A lista do processo Cenários e Projeções (28/12/2026): os cenários sintéticos e os analíticos juntos, com a leitura da lista de um dos tipos. */
export default function CenariosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cenarios_lista:ler|cenarios_analiticos_lista:ler" fallback={<SemLeitura />}>
        <CenariosContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
