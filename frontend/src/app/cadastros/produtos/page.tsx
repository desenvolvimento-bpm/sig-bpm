import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ProdutosContent } from "./ProdutosContent";

/**
 * Os Produtos do Plannix (17/12/2026, pedido do Adão; Cadastros Gerais / Controladoria, depois das Linhas): a linha de cada produto do
 * Plannix em cada Lista Operacional da origem Plannix das importações do Fechamento Mensal, no lugar das regras fixas no código.
 */
export default function ProdutosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.produtos:ler" fallback={<SemLeitura />}>
        <ProdutosContent />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
