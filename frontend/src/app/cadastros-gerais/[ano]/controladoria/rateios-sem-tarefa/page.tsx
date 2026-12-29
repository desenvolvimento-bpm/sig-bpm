import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ETAPA_DO_REAPURAR, etapaApenasAtivas, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { RegrasRateioContent } from "@/app/cadastros-gerais/[ano]/controladoria/regras-de-rateio/RegrasRateioContent";

/** A aba Rateios sem Tarefa (02/12/2026, pedido do Adão): depois de Regras de Rateio, com o mesmo modal e a Origem. */
export default function RateiosSemTarefaPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.rateios_sem_tarefa:ler" fallback={<SemLeitura />}>
        <RegrasRateioContent
          entidade="rateios-sem-tarefa"
          rota="/cadastros-gerais/controladoria/rateios-sem-tarefa"
          titulo="Rateios sem Tarefa"
          permissao="cadastro_controladoria.rateios_sem_tarefa"
          tour={[
            {
              titulo: "Rateios sem Tarefa",
              texto:
                "Os rateios dos movimentos dos centros de custo de obra sem tarefa com linha. Eles dividem o custo entre as linhas da unidade dele, no exercício aberto; a unidade e a conta do custo não mudam.",
            },
            etapaDasAbas("Controladoria"),
            etapaDaTabela("Cada rateio com o Rótulo, a Origem e o Tipo."),
            {
              titulo: "Origem",
              texto:
                "A Origem diz quais movimentos o rateio leva: Produção (os custos da Matriz e da Filial), Serviços (os custos de Serviços) ou Despesas (as despesas variáveis de venda). Vale o primeiro rateio ativo de cada Origem, na ordem da lista.",
            },
            etapaDoNovo("Novo Rateio", "Abre o modal do rateio: o Rótulo, a Origem, o Tipo (Paramétrico, Resultados ou Fixo) e a tabela do tipo."),
            etapaDoEditar("O lápis abre o rateio para editar; a exclusão fica dentro do modal."),
            {
              titulo: "Onde Aparecem",
              texto:
                "O que vai por estes rateios aparece na etapa Divergências do Fechamento Mensal, como Sem Tarefa, e em destaque em Resultados Empresariais › Resultados › Linhas.",
            },
            etapaApenasAtivas("Ligada, a tabela mostra só os rateios ativos."),
            ETAPA_DO_REAPURAR,
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
