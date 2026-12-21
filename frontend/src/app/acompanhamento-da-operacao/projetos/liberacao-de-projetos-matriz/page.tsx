import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { AcompanhamentoContent } from "../../components/AcompanhamentoContent";

/** Acompanhamento da Operação › Projetos › Liberação de Projetos (Matriz) (21/12/2026, pedido do Adão: as aberturas por unidade). */
export default function LiberacaoDeProjetosMatrizPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="acompanhamento_projetos:ler" fallback={<SemLeitura />}>
        <AcompanhamentoContent chave="liberacao-de-projetos-matriz" />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
