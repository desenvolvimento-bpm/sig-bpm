import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "./ListaCadastroContent";

/**
 * Uma aba de Cadastros Gerais / Analítico (07/12/2026, pedido do Adão: a Reformulação dos Indicadores): os indicadores de um tipo —
 * Resultados, Operação, Performance, Eficiência ou Precificação (a ordem das abas, desde 17/12/2026) —, cada aba com o mesmo cadastro (a entidade do tipo, o modal, o
 * Testar e o arrastar das linhas para reordenar dentro do departamento).
 */
export type AbaDoIndicador = "resultados" | "performance" | "eficiencia" | "operacao" | "precificacao";

/** O nome da aba e o que os indicadores dela medem (o texto da tela). */
const DO_TIPO: Record<AbaDoIndicador, { nome: string; mede: string }> = {
  resultados: {
    nome: "Resultados",
    mede: "os resultados da empresa e de cada departamento: receitas, custos sobre a receita, margens, EBITDA, Resultado Financeiro e Resultado Líquido",
  },
  performance: {
    nome: "Performance",
    mede: "o desempenho de cada departamento: os volumes, a receita, os custos e a margem por m³, as despesas variáveis de venda e as vendas",
  },
  eficiencia: {
    nome: "Eficiência",
    mede: "a produção, a montagem e a receita líquida (a Eficiência da Operação) por colaborador, pelo Quadro de Lotação",
  },
  operacao: {
    nome: "Operação",
    mede: "a operação de cada departamento: os volumes, as liberações de projetos, os quadros de lotação e os indicadores do Comercial e do Administrativo",
  },
  precificacao: {
    nome: "Precificação",
    mede: "os custos de produção e de serviços que formam o preço: por dia de trabalho (R$/dia, o custo do mês ÷ 20 dias) e por m³ (R$/m³)",
  },
};

export function IndicadoresDoTipo({ aba }: { aba: AbaDoIndicador }) {
  const { nome, mede } = DO_TIPO[aba];
  return (
    <ProtectedLayout>
      <PermissionGuard permission={`cadastro_analitico.${aba}:ler`} fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade={`indicadores-${aba}`}
          rota={`/cadastros/indicadores-${aba}`}
          titulo={`Indicadores de ${nome}`}
          apenasAtivas
          comoUsar={
            <ul>
              <li>
                A tabela mostra os indicadores de {nome} por Departamento (o Consolidado primeiro, depois os departamentos na ordem do cadastro
                Departamentos) e, dentro de cada um, pela Ordem. Use os filtros nos rótulos das colunas (o Departamento, por exemplo).
              </li>
              <li>Use “Novo” para incluir um indicador; o lápis edita, e a exclusão fica dentro da edição.</li>
              <li>
                O Departamento vem antes da Ordem: um dos departamentos vigentes ou o Consolidado (a empresa toda, como os totais). A Ordem é a
                posição do indicador entre os do mesmo departamento (1, 2, 3…): gravado com uma Ordem, ele vai para essa posição e os demais do
                departamento se renumeram; com a Ordem vazia, fica depois do último.
              </li>
              <li>
                Para mudar a ordem, arraste a linha pela alça no início dela, para cima ou para baixo, e solte sobre outra linha do mesmo departamento
                (a linha marcada mostra se ela vai antes ou depois): a ordem grava na hora, e os demais indicadores do departamento se renumeram. Sobre
                a linha de outro departamento, o cursor mostra o símbolo de proibido com a legenda “Departamento Diferente.”: para levar o indicador
                a outro departamento, troque o Departamento na edição (o lápis). O
                arrastar vale com a tabela na ordem do cadastro: com um filtro ou com a ordem de uma coluna, limpe-os antes.
              </li>
              <li>
                Na Metodologia, monte a fórmula do indicador: escolha o tipo do item — a DRE (Unidades), uma linha da DRE de uma unidade; a DRE
                (Linhas), uma linha da DRE de uma linha de negócio, como a aba Linhas dos Resultados do mês (da receita à Margem de Contribuição; a
                linha de negócio na lista ao lado); a DRE (Centros de Custo), uma linha da DRE de um agrupamento de centros de custo, como a aba
                Centros de Custo dos Resultados do mês (na lista ao lado, primeiro os agrupadores S/ Centro de Custo — Matriz, Filial, DVV Matriz,
                DVV Filial, Serviços, Logística, Técnico, Comercial e Administrativo, só do realizado —, depois os agrupamentos de centros); as Listas Operacionais (os
                totalizadores das listas de rateio, as listas das abas Comercial e Administrativo e os totais da aba Quadro de Lotação); uma Meta do
                Orçamento (o cenário marcado); Outro Indicador (de qualquer aba de Cadastros Gerais / Analítico, com o tipo e o departamento antes
                do nome); o Quadro de Lotação e os Movimentos do QL (a Gestão de Colaboradores); ou o Valor Registrado (o valor do mês com o nome do
                indicador: importado pelas abas Indicadores (Admin.) e Indicadores (Comercial), digitado nas Listas ou apurado no Quadro de
                Lotação). Escolha o tipo e, ao lado, o subtipo (a unidade, a linha de negócio, o agrupamento, o nível do Quadro de Lotação ou o período), depois o
                item na lista abaixo, e clique em “Inserir Item”. Nas metas e em Outro Indicador, o Período escolhe o valor do mês (No Mês) ou
                o de janeiro até o mês (Acumulado no Ano). Entre os itens, use os operadores (+ − × ÷), os parênteses e o número digitado com
                “Inserir” (÷ 20, por exemplo, para o valor por dia). “Apagar” desfaz o último pedaço, e “Limpar” apaga a fórmula inteira.
              </li>
              <li>
                Nas três DREs, os Custos de Serviços aparecem como nos DREs dos Resultados: as linhas CS (CUSTOS DE SERVIÇOS (CS)) somam as de
                Montagem (CSM) e as de Complementares (CSC) com a mesma descrição, e o total do CS soma os dois totais. As receitas de montagem e
                complementar continuam separadas.
              </li>
              <li>
                Nas linhas do CP e do CS, a sigla da atribuição vem entre o grupo e a descrição (CP › MOD › Remunerações CLT): MOD, MOI e MOT, a
                mão de obra direta, indireta e terceirizada; MP, as matérias primas; GGV, GGD e GGI, os gastos gerais variáveis, diretos e
                indiretos; E, o estoque; D, a depreciação.
              </li>
              <li>
                Unidade de Medida: R$ em Milhões (M) e R$ em Milhares (K) mostram o valor em reais em milhões ou em milhares, com uma casa, nos
                cards e nas tabelas (a fórmula continua em reais, sem dividir por 1000); R$/dia, R$/m³ e R$/kg, o valor por dia de trabalho, por m³
                e por kg; m³ e kg, o volume e o peso, com duas casas.
              </li>
              <li>
                Acumulado: Soma dos Meses (a fórmula sobre a soma de cada item nos meses com os itens, também aqueles em que a conta do mês não se faz,
                como a receita zerada num mês com custo; nas razões, a soma dos numeradores sobre a dos denominadores),
                Média Ponderada (pelo Peso da Média, montado como a Metodologia; com o peso 1, a média simples dos meses), Último Mês (os de
                posição, como o quadro de lotação) ou Fórmula do Acumulado (uma segunda fórmula, o acumulado de janeiro até o mês, montada com
                os itens com o Período “Acumulado no Ano”). O Cálculo do Sistema (a conta escrita no código, que a Metodologia não expressa) vale só para os indicadores que já o têm: neles, a coluna Metodologia descreve a conta do mês e a do acumulado.
              </li>
              <li>
                Percentual sob o Valor (opcional): uma fórmula montada como a Metodologia, que o card mostra sob o valor do Atual e do Acumulado,
                com o rótulo (/RL) — como a margem bruta sobre a receita líquida. No Acumulado, a fórmula sobre a soma de cada item nos meses. Em
                Casas do Percentual, 1 casa (48,4%) ou 2 casas (4,84%).
              </li>
              <li>
                Na lista de itens da Metodologia, ao lado de cada um, o valor acumulado de janeiro até a competência fechada mais recente em
                Resultados Empresariais (#.##0,00, ou 0,00% nos indicadores e metas em %; no Quadro de Lotação, a posição do mês). “Testar”, antes
                de “Gravar”, mostra o Realizado (Atual) do indicador nessa competência e o Acumulado, com a fórmula do formulário, sem gravar.
              </li>
              <li>A Descrição é o texto que o botão Metodologia do card mostra.</li>
              <li>Marque “Apenas Ativas”, ao lado dos botões, para esconder os indicadores inativos (que saem dos Painéis de Bordo).</li>
              <li>
                Um indicador não pode usar a si mesmo, nem por outro (A usa B, que usa A): o cadastro recusa o ciclo. Nos cenários, o indicador
                que usa outros é calculado com os valores deles no cenário.
              </li>
              <li>
                O Nome é único entre os indicadores de todas as abas e se edita a qualquer momento: as fórmulas, os cards dos Relatórios
                Executivos e dos Painéis e Apresentações, os valores importados e digitados, as metas e os valores dos cenários citam o indicador
                pelo ID e mostram o nome novo. O nome não pode ter | [ ou ], nem ser o de outro indicador (nem com diferença só de maiúsculas,
                acentos ou espaços).
              </li>
              <li>
                As importações recusam o nome antigo de um indicador renomeado (as abas Indicadores (Admin.) e Indicadores (Comercial), a aba das
                metas da planilha dos cenários e o Importar Valores das Premissas): mude o nome nas planilhas antes de importar.
              </li>
              <li>
                Um indicador com valores importados ou digitados, ou usado na Metodologia de outro indicador, não se exclui: inative-o. As metas
                dos cenários não impedem a exclusão: a confirmação diz quantas são, e elas saem dos cenários do exercício junto com o indicador,
                também dos congelados.
              </li>
              <li>
                Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais; trocar o
                nome, a Descrição ou a ordem, não): até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a mensagem diz
                quais competências reapurar.
              </li>
            </ul>
          }
          descricao={`Os indicadores de ${nome}: ${mede}. Cada um com a fórmula (Metodologia) que o calcula — linhas da DRE apurada por unidade, Listas Operacionais, metas do Orçamento e outros indicadores — e o departamento. Eles formam a aba ${nome} dos Painéis de Bordo do Fechamento Mensal, dos Resultados Empresariais, do Realizado por Obra e dos Cenários, e entram nos Cards Padrão e PROVA dos Relatórios Executivos e dos Painéis e Apresentações.`}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
