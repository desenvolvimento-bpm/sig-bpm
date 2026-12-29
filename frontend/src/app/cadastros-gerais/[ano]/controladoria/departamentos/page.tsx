import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";

/** Os Departamentos (11/11/2026, pedido do Adão; Cadastros Gerais / Controladoria): a ordem, a unidade e o departamento. */
export default function DepartamentosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.departamentos:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="departamentos"
          rota="/cadastros-gerais/controladoria/departamentos"
          titulo="Departamentos"
          tour={[
            {
              titulo: "Departamentos",
              texto: "Os departamentos de cada unidade de negócio, na ordem das listas, com os grupos da Estrutura da DRE que cada um reúne.",
            },
            etapaDasAbas("Controladoria"),
            etapaDaTabela(
              "Cada linha é um departamento: a Ordem, a Unidade e o nome, que não se repete na mesma unidade. Os Departamentos da DRE mostram, pelas siglas (CP, CSM, DL…), os grupos da DRE dele.",
            ),
            {
              titulo: "Conferência",
              texto:
                "Com Sim, a Classificação confere os grupos da DRE do departamento: o lançamento com o centro de custo e a conta de departamentos diferentes vira pendência, conforme o Tipo de Verificação de cada conta.",
            },
            etapaDoNovo(
              "Novo",
              "Inclui um departamento. No modal, marque os grupos da DRE dele: só os que têm linhas na unidade, e cada grupo num departamento só da mesma unidade.",
            ),
            etapaDoEditar("O lápis edita o departamento; a exclusão fica dentro da edição. Inativo, o departamento sai das listas."),
            {
              titulo: "Ao Gravar",
              texto: "As competências ainda não apuradas se reclassificam ao gravar; as apuradas, na próxima apuração.",
            },
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
