import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "../components/ListaCadastroContent";
import { BotaoCorrespondencia } from "./CorrespondenciaDialog";

export default function LinhasPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.linhas:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="linhas"
          rota="/cadastros/linhas"
          titulo="Linhas"
          apenasAtivas
          acoesExtras={<BotaoCorrespondencia />}
          comoUsar={
            <ul>
              <li>Use os filtros nos rótulos das colunas (por exemplo, a unidade).</li>
              <li>Use “Novo” para incluir uma linha, escolhendo a unidade; o lápis edita, e a exclusão fica dentro da edição.</li>
              <li>As linhas de produto ficam na Matriz ou na Filial, e as de obra em Serviços: uma linha não passa de produto para obra.</li>
              <li>A Und. de Medida diz em que se mede a linha (m³, m³ e pistas, kg, m, m², dia ou %); será usada nos Cenários Analíticos. Escolha na lista, no lápis.</li>
              <li>
                O Código nasce do nome, em maiúsculas, na inclusão e não muda: é a chave das regras da apuração, da receita prévia, do estoque e das
                premissas dos cenários. O nome muda a qualquer momento, também com movimentos. As listas importadas citam a linha pelo nome ou pelo
                Código (sem diferença de maiúsculas), e o nome de uma linha não pode ser o Código de outra.
              </li>
              <li>Marque “Apenas Ativas”, ao lado dos botões, para esconder os registros inativos.</li>
              <li>
                Uma linha inativa sai das listas de escolha e dos Cenários Analíticos, e os registros antigos ficam com ela. Se uma lista importada ainda a
                citar, o relatório da importação avisa quantos registros: corrija a linha na planilha e importe de novo.
              </li>
              <li>Com movimentos (lançamentos, valores apurados, registros das listas), a Unidade e a exclusão ficam bloqueadas: essas informações ligam o cadastro a outras telas. O motivo aparece na edição; os demais campos continuam editáveis.</li>
              <li>
                “Tarefas” abre a Correspondência Tarefa × Linha: cada tarefa das requisições e das notas fiscais com a linha de cada unidade e departamento do
                custo, nas colunas Produção (Matriz), Produção (Filial), DVV (Matriz), DVV (Filial), DVV (Serviços) e Serviços — cada coluna lista só as linhas
                da unidade dela; em branco, a tarefa não tem linha ali. A unidade e a conta do custo não mudam: a tarefa escolhe a linha dele na coluna do custo
                (os custos de produção na de Produção, as despesas variáveis de venda na de DVV e os custos de serviços, CSM e CSC, na de Serviços). Na tarefa
                nova, as colunas da Matriz já vêm com a Estrutura (a única linha dela). Inclua, troque a linha ou exclua e clique em “Gravar”; “Incluir Tarefa” rola a
                tabela até a tarefa nova, já com o cursor no nome dela (e limpa os filtros, para ela aparecer). Os rótulos da tabela filtram e ordenam, como no
                Excel, e ficam fixos ao rolar. Só os movimentos dos centros de custo das obras pedem tarefa (veja o Sobre esta Tela). Vale na próxima apuração
                (a etapa Linhas) e na próxima carga do resultado realizado de um cenário analítico. Se uma linha desativada ainda tiver tarefas, um aviso vermelho as lista no topo (a linha aparece como Desativada): troque a linha delas ou exclua-as, porque os custos delas não vão para a linha.
              </li>
              <li>Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais; trocar o nome de uma linha, não): até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a mensagem diz quais competências reapurar.</li>
            </ul>
          }
          descricao="As linhas de cada unidade: Estrutura na Matriz; Alveolares e Estacas na Filial; Montagem, Fundação, Capeamento, Metálica, Telhamento, Turn-Key, Vedação e Outros em Serviços. Em Serviços, a Montagem e a Vedação são as linhas de montagem (a receita de montagem e, nos Cenários Analíticos, os custos da CSM) e as demais, as complementares (a receita complementar e, nos Cenários Analíticos, os custos da CSC); nos Resultados por Linha e na referência realizada dos Cenários Analíticos, a Vedação fica com as medições dela, e a Montagem, com o resto da receita de montagem. As Listas Operacionais gravam cada registro com a linha e a unidade, e as outras telas e as importações acham a linha pelo Código ou pelo nome (o nome muda a qualquer momento; o Código, não); as linhas de faturamento das medições não aparecem aqui. A Metalúrgica está inativa: ela presta serviço às outras linhas (apoio), e o centro dela vai às linhas pelos kg que cada uma consome (a Regra de Rateio Metalurgia). A Correspondência Tarefa × Linha liga as tarefas das requisições e das notas fiscais às linhas, com uma linha por coluna (a unidade e o departamento do custo: Produção, DVV ou Serviços). Só os movimentos dos centros de custo das obras pedem tarefa. Os dos demais centros de custo vão às linhas pela Regra de Rateio de cada centro; nos centros de obra, os documentos com a tarefa vazia, os lançamentos sem documento e a tarefa sem linha na coluna do custo vão pelo Rateio sem Tarefa (Cadastros Gerais › Controladoria › Rateios sem Tarefa). Cada coluna lista só as linhas da unidade dela: a de Produção vale para os custos de produção, a de DVV para as despesas variáveis de venda e a de Serviços para os custos de serviços (CSM e CSC). Em branco, a tarefa não tem linha naquela coluna. Nos Resultados por Linha, o custo vai à linha da tarefa na coluna dele, e a tarefa sem linha na coluna segue o Rateio sem Tarefa (nos centros de obra) ou as Regras de Rateio; a referência realizada dos Cenários Analíticos divide os custos de cada conta entre as linhas na proporção dos documentos com a tarefa de cada uma, pela mesma coluna, e o que não tem tarefa, ou tem uma tarefa fora da lista, vai pelo volume das linhas (em Serviços, pelos dias de acompanhamento, como nos Resultados por Linha: a linha sem acompanhamentos, como a Vedação, fica só com a tarefa)."
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
