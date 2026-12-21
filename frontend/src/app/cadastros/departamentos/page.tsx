import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "../components/ListaCadastroContent";

/** Os Departamentos (11/11/2026, pedido do Adão; Cadastros Gerais / Controladoria): a ordem, a unidade e o departamento. */
export default function DepartamentosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.departamentos:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="departamentos"
          rota="/cadastros/departamentos"
          titulo="Departamentos"
          comoUsar={
            <ul>
              <li>Cada linha é um departamento: a Ordem (a sequência das listas), a Unidade (de negócio, do cadastro Unidades, na aba Contábil) e o nome do Departamento, que não se repete na mesma unidade.</li>
              <li>
                Os Departamentos da DRE ligam o departamento aos grupos da Estrutura da DRE (na tabela, pelas siglas: CP, CSM, DL…). No modal, marque os
                grupos do departamento: só os que têm linhas na unidade dele, e cada grupo num departamento só da mesma unidade (a Produção da Matriz e a da
                Filial têm, cada uma, o CP da sua unidade). O Extra-Operacional reúne os grupos fora da operação (DML, RFC, RFNC, DFC e DFNC).
              </li>
              <li>
                A Conferência diz se a Classificação confere os grupos da DRE do departamento: com Sim, o lançamento cujo centro de custo e conta
                contábil são de departamentos diferentes (ou de atribuições que não combinam) vira pendência de departamento (ou de atribuição),
                conforme o Tipo de Verificação de cada conta (Contas de Resultado). Um grupo em mais de um departamento é conferido quando algum
                deles está com Sim. Ao gravar, as competências ainda não apuradas se reclassificam; as apuradas, na próxima apuração.
              </li>
              <li>
                Ao arrastar na Estrutura da DRE um grupo ou uma conta para um grupo que ainda não é de nenhum departamento (como o CF), o grupo
                novo entra nos departamentos do grupo de antes; o grupo de antes sai deles quando fica sem contas (com a caixa das
                classificações marcada no modal do arrastar).
              </li>
              <li>Use os filtros nos rótulos das colunas.</li>
              <li>Use “Novo” para incluir; o lápis edita, e a exclusão fica dentro da edição. Inativo, o departamento sai das listas.</li>
            </ul>
          }
          descricao="Os departamentos de cada unidade de negócio, na ordem das listas."
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
