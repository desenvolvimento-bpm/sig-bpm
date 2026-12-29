import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";

export default function TiposMovimentoPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_tipos_movimento:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="tipos-movimento"
          rota="/cadastros-da-apuracao/tipos-de-movimento"
          titulo="Tipos de Movimento"
          tour={[
            {
              titulo: "Tipos de Movimento",
              texto: "Os tipos de movimento de venda que a apuração considera: uma devolução só vira receita quando o tipo de movimento dela está neste cadastro.",
            },
            etapaDaTabela("Cada linha é um tipo de movimento de venda."),
            etapaDoNovo("Novo", "Inclui um tipo de movimento."),
            etapaDoEditar(),
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
