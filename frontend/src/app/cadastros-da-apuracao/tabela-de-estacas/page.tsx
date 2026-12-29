import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";

export default function TabelaEstacasPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_tabela_estacas:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="tabela-estacas"
          rota="/cadastros-da-apuracao/tabela-de-estacas"
          titulo="Tabela de Estacas"
          tour={[
            { titulo: "Tabela de Estacas", texto: "Os preços das estacas por seção e grupo, com vigência. Eles valoram a variação do estoque de estacas." },
            etapaDaTabela("Cada linha tem a seção, o grupo, os preços bruto e líquido por m³, em R$, e a vigência."),
            etapaDoNovo("Novo", "Inclui um preço. Para mudar um preço a partir de uma data, inclua um registro com a nova vigência."),
            etapaDoEditar(),
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
