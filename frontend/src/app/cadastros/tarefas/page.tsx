import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { TarefasContent } from "./TarefasContent";

/** A aba Tarefas (18/12/2026, pedido do Adão): Cadastros Gerais › Controladoria, depois de Produtos. */
export default function TarefasPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.tarefas:ler" fallback={<SemLeitura />}>
        <TarefasContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
