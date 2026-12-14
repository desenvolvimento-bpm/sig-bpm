import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ReclassificacoesContestacaoContent } from "./ReclassificacoesContestacaoContent";

/** As Reclassificações por Contestação (14/12/2026, pedido do Adão; Cadastros Gerais › Contábil). */
export default function ReclassificacoesContestacaoPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_contabil.reclassificacoes_contestacao:ler" fallback={<SemLeitura />}>
        <ReclassificacoesContestacaoContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
