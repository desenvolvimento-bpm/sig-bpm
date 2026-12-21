import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { RegrasRateioContent } from "./RegrasRateioContent";

export default function RegrasRateioPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.regras_rateio:ler" fallback={<SemLeitura />}>
        <RegrasRateioContent
          entidade="regras-rateio"
          rota="/cadastros/regras-rateio"
          titulo="Regras de Rateio"
          permissao="cadastro_controladoria.regras_rateio"
          comoUsar={
            <ul>
              <li>Use os filtros nos rótulos das colunas. Marque “Apenas Ativas”, ao lado dos botões, para ver só as regras ativas.</li>
              <li>
                “Nova Regra” abre o modal: o Rótulo e, ao lado, o Tipo; e a tabela do tipo. O lápis abre a regra para editar, e a
                exclusão fica dentro do modal. As colunas Centros e Contas dizem quantos centros de custo e quantas contas escolheram a regra.
              </li>
              <li>
                Paramétrico: cada linha da tabela tem a Unidade, a Chave e o Destino (um dos totais destacados nas Listas Operacionais, só os da Chave na
                Unidade). Cada unidade fica com o volume dos destinos dela no mês sobre o de todos os destinos da tabela; dentro da unidade, cada linha fica
                com o volume dela nesses destinos (os projetos liberados, a produção do pré-fabricado, a expedição, os dias de acompanhamento…). “Adicionar Destino”
                inclui uma linha na tabela; o X tira.
              </li>
              <li>
                Resultados: a Receita Bruta ou a Líquida. Cada unidade e cada linha (Matriz, Filial e Serviços, com as linhas delas) ficam com a parte
                delas no total do mês; Despesas, RN, Extra-Operacional e Leben não recebem.
              </li>
              <li>
                Fixo: a Unidade e o Percentual, com as unidades somando 100%. Nas unidades com linhas (Matriz, Filial e Serviços), a tabela das linhas
                abre logo abaixo, com o percentual de cada linha, somando 100% na unidade: a linha recebe o percentual da unidade × o dela (numa unidade
                com 20%, a linha com 50% recebe 10% do total). A unidade com uma linha só já vem com ela a 100%.
              </li>
              <li>
                Unidade: cada movimento vai à unidade da filial dele (a filial 1 à Matriz, a filial 2 à Filial) e, nas linhas, pela tarefa das
                requisições e das notas fiscais; o que a tarefa não leva segue o próximo passo.
              </li>
              <li>
                Os centros de custo e as contas escolhem a regra deles no cadastro (Cadastros Gerais › Contábil › Centros de Custo e Contas de
                Resultado). A regra diz o destino na DRE e, nos Resultados por Linha (etapa Linhas da apuração), como o custo chega às linhas: primeiro a
                tarefa; no resto, a regra do centro de custo; nos centros de obra, o Rateio sem Tarefa da Origem (aba Rateios sem Tarefa); depois, a
                regra da conta; por último, o volume da unidade.
              </li>
              <li>
                Os centros de custo e as contas só escolhem as regras que a DRE divide entre as unidades: as de uma unidade só, as do tipo Unidade e as
                das chaves de sempre (Projeto, Produção, Metalurgia, Armadura, Acompanhamento e Logística). As de várias unidades sem chave e as de
                Resultados valem nas linhas; o modal avisa quando a regra é uma delas.
              </li>
              <li>
                A Logística reparte entre a Matriz e a Filial pela expedição do pré-fabricado no mês (m³): os destinos Expedição: Matriz e Expedição:
                Filial das Listas Operacionais. Ao escolher uma regra num centro de custo, as linhas da DRE em que os lançamentos dele caem passam a
                aparecer nas unidades da regra (Cadastros Gerais › Controladoria › Estrutura da DRE, coluna Unidades), e os subtotais e os totais
                acima delas também; numa conta de resultado, a Linha do DRE dela. Isso vale para as contas dos custos e das despesas operacionais
                (não para as receitas, os impostos, o financeiro e os volumes).
              </li>
              <li>
                As regras não têm vigência: valem no exercício aberto (o da barra do topo), em todos os meses dele. Cada exercício tem as suas regras
                (Cadastros Gerais › Exercícios), e mudar uma regra aqui não muda a de outro exercício.
              </li>
              <li>
                Nas regras das chaves de sempre, o Tipo e a Chave não mudam, e os centros e as contas seguem a regra ativa da chave no exercício: cada chave
                tem uma regra ativa. Para trocar, marque Ativa na outra regra da chave e grave: a de antes fica inativa, e os centros e as contas dela
                passam à nova. O destino usado em apurações não sai: crie outra regra da chave e ative-a.
              </li>
              <li>
                O quadro vermelho acima da tabela avisa as chaves sem regra ativa no exercício, as regras fixas que não somam 100% e as sem os
                percentuais por linha. Sem a regra ativa de uma chave, os lançamentos de rateio dela não vão para nenhuma unidade, e as competências do
                ano do exercício não se abrem nem se fecham (Fechamento Mensal).
              </li>
              <li>
                Os cenários analíticos têm a cópia das regras deles (Configurações › Regras de Rateio): editar uma regra aqui não muda os cenários; o Trazer
                Novos do cenário traz as regras novas do exercício dele.
              </li>
              <li>Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais): até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a mensagem diz quais competências reapurar.</li>
            </ul>
          }
          descricao="As regras com que os custos dos centros de custo e das contas vão às unidades e às linhas: Paramétrico (pelo volume da chave nos destinos), Resultados (pela receita), Fixo (pelos percentuais digitados) ou Unidade (pela filial do movimento e pela tarefa). As regras valem no exercício aberto, em todos os meses dele."
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
