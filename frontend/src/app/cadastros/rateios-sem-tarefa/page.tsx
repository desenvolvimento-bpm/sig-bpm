import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { RegrasRateioContent } from "../regras-rateio/RegrasRateioContent";

/** A aba Rateios sem Tarefa (02/12/2026, pedido do Adão): depois de Regras de Rateio, com o mesmo modal e a Origem. */
export default function RateiosSemTarefaPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.rateios_sem_tarefa:ler" fallback={<SemLeitura />}>
        <RegrasRateioContent
          entidade="rateios-sem-tarefa"
          rota="/cadastros/rateios-sem-tarefa"
          titulo="Rateios sem Tarefa"
          permissao="cadastro_controladoria.rateios_sem_tarefa"
          comoUsar={
            <ul>
              <li>Use os filtros nos rótulos das colunas. Marque “Apenas Ativas”, ao lado dos botões, para ver só os rateios ativos.</li>
              <li>
                Valem para os movimentos dos centros de custo de obra sem tarefa com linha na coluna do custo (a tarefa vazia, o lançamento sem documento e a
                tarefa sem linha na coluna, em Cadastros Gerais › Controladoria › Tarefas), nos Resultados por Linha (etapa Linhas da apuração): depois da tarefa e
                da regra do centro de custo, antes da regra da conta, só entre as linhas da unidade do custo. Quanto cada linha recebeu por eles aparece em
                destaque em Resultados Empresariais › Resultados › Linhas, e o extrato de cada valor mostra esses movimentos.
              </li>
              <li>
                A Origem diz quais movimentos cada rateio leva: Produção (os custos da Matriz e da Filial), Serviços (os custos de Serviços) ou Despesas (as
                despesas variáveis de venda). Vale o primeiro rateio ativo de cada Origem, na ordem da lista, em todos os meses do exercício aberto (o da barra
                do topo; cada exercício tem os seus rateios).
              </li>
              <li>
                “Novo Rateio” abre o modal: o Rótulo, a Origem, o Tipo e a tabela do tipo, como nas Regras de Rateio: Paramétrico
                (Unidade, Chave e Destino: as linhas pelo volume da chave), Resultados (a Receita Bruta ou a Líquida de cada linha) ou Fixo (os
                percentuais das unidades e das linhas). O lápis abre o rateio para editar, e a exclusão fica dentro do modal.
              </li>
              <li>
                A unidade do custo continua a da conta (a DRE não muda): o rateio só divide entre as linhas dessa unidade, pelas linhas da tabela que são
                dela. No Realizado por Obra, esse custo vai às obras da linha pelos volumes delas (a obra sem movimento na linha não recebe).
              </li>
              <li>O que vai por estes rateios aparece na etapa Divergências, como Sem Tarefa: um aviso por unidade e conta, com os centros de obra e os motivos.</li>
              <li>Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais).</li>
            </ul>
          }
          descricao="Os rateios dos movimentos dos centros de obra sem tarefa, pela Origem (Produção, Serviços ou Despesas): Paramétrico, Resultados ou Fixo, no exercício aberto. Dividem o custo entre as linhas da unidade dele."
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
