import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { ETAPA_DO_REAPURAR, etapaApenasAtivas, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";

export default function UnidadesPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_contabil.unidades:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="unidades"
          rota="/cadastros-gerais/contabil/unidades"
          titulo="Unidades de Negócio"
          apenasAtivas
          tour={[
            {
              titulo: "Unidades de Negócio",
              texto:
                "As unidades de negócio da DRE. O Código é dado na inclusão e não muda: a apuração, a carga da Estrutura da DRE e as outras telas acham a unidade por ele.",
            },
            etapaDasAbas("Contábil"),
            etapaDaTabela("Cada linha tem o Código, a Ordem, o nome e a situação da unidade."),
            etapaDoNovo(
              "Novo",
              "Inclui uma unidade com o próximo código. A apuração, os Resultados e os cenários calculam só as unidades com regra própria: a nova fica fora da DRE até ganhar a dela.",
            ),
            etapaDoEditar("O lápis edita o nome, a ordem e a situação. A unidade não se exclui: desmarque Ativa para tirá-la de uso."),
            etapaApenasAtivas(),
            {
              titulo: "Nome",
              texto: "O nome muda a qualquer momento, também com movimentos: as telas, os relatórios e as exportações mostram o nome novo. Os cenários ficam com os nomes deles.",
            },
            { ...ETAPA_DO_REAPURAR, texto: `${ETAPA_DO_REAPURAR.texto} Trocar o nome não pede reapurar.` },
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
