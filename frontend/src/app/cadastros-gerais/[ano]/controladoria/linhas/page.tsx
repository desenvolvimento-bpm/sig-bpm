import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { ETAPA_DO_REAPURAR, etapaApenasAtivas, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";

export default function LinhasPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.linhas:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="linhas"
          rota="/cadastros-gerais/controladoria/linhas"
          titulo="Linhas"
          apenasAtivas
          tour={[
            {
              titulo: "Linhas",
              texto:
                "As linhas de negócio de cada unidade: a Estrutura na Matriz, os Alveolares e as Estacas na Filial e, em Serviços, as de montagem (Montagem e Vedação) e as complementares. As Listas Operacionais, a apuração e os cenários registram os valores por linha.",
            },
            etapaDasAbas("Controladoria"),
            etapaDaTabela(
              "Cada linha tem a Unidade, o Código, o nome e a Und. de Medida (m³, kg, dia, %…), usada nos cenários analíticos. As linhas de produto ficam na Matriz ou na Filial, e as de obra em Serviços.",
            ),
            {
              titulo: "Código e Nome",
              texto:
                "O Código nasce do nome, em maiúsculas, e não muda: as regras da apuração e as listas importadas acham a linha por ele. O nome muda a qualquer momento, também com movimentos.",
            },
            etapaDoNovo("Novo", "Inclui uma linha na unidade escolhida."),
            etapaDoEditar(
              "O lápis edita a linha; a exclusão fica dentro da edição. Com movimentos, a Unidade e a exclusão ficam bloqueadas, e a edição diz o motivo.",
            ),
            etapaApenasAtivas("Ligada, a tabela esconde as linhas inativas. A linha inativa sai das listas de escolha e dos cenários analíticos."),
            {
              titulo: "Tarefas e Produtos",
              texto: "A linha de cada tarefa das requisições e das notas fiscais fica na aba Tarefas; a de cada produto do Plannix, na aba Produtos.",
            },
            { ...ETAPA_DO_REAPURAR, texto: `${ETAPA_DO_REAPURAR.texto} Trocar o nome de uma linha não pede reapurar.` },
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
