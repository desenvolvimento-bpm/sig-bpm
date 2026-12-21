import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "../components/ListaCadastroContent";

export default function LinhasPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.linhas:ler" fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade="linhas"
          rota="/cadastros/linhas"
          titulo="Linhas"
          apenasAtivas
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
                A linha de cada tarefa das requisições e das notas fiscais, por unidade e departamento do custo, fica na aba Tarefas; a de cada produto do
                Plannix, em cada Lista Operacional, na aba Produtos.
              </li>
              <li>Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais; trocar o nome de uma linha, não): até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a mensagem diz quais competências reapurar.</li>
            </ul>
          }
          descricao="As linhas de cada unidade: Estrutura na Matriz; Alveolares e Estacas na Filial; Montagem, Fundação, Capeamento, Metálica, Telhamento, Turn-Key, Vedação e Outros em Serviços. Em Serviços, a Montagem e a Vedação são as linhas de montagem (a receita de montagem e, nos Cenários Analíticos, os custos da CSM) e as demais, as complementares (a receita complementar e, nos Cenários Analíticos, os custos da CSC); nos Resultados por Linha e na referência realizada dos Cenários Analíticos, a Vedação fica com as medições dela, e a Montagem, com o resto da receita de montagem. As Listas Operacionais gravam cada registro com a linha e a unidade, e as outras telas e as importações acham a linha pelo Código ou pelo nome (o nome muda a qualquer momento; o Código, não); as linhas de faturamento das medições não aparecem aqui. A Metalúrgica está inativa: ela presta serviço às outras linhas (apoio), e o centro dela vai às linhas pelos kg que cada uma consome (a Regra de Rateio Metalurgia). A linha de cada tarefa das requisições e das notas fiscais fica na aba Tarefas, e a de cada produto do Plannix, na aba Produtos."
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
