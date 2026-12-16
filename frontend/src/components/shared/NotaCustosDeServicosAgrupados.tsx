import { AGRUPA_CUSTOS_DE_SERVICOS } from "@/lib/custosDeServicosAgrupados";

/**
 * O parágrafo do Sobre das telas com as DREs agrupadas (01/12/2026, pedido do Adão; em todas as bases desde 03/12/2026): o CSM e o
 * CSC somados no CS e as receitas de montagem e complementar nas de serviços (lib/custosDeServicosAgrupados). `exportar`: a tela tem o
 * Exportar em Excel e PDF, que sai agrupado como a tela (03/12/2026, pedido do Adão; nos Relatórios Executivos e nos Painéis de Bordo,
 * sem a frase: o PDF é a imagem das páginas, já com as agrupadas). O extrato de uma linha agrupada soma os lançamentos das de origem
 * (07/12/2026, pedido do Adão).
 */
export function NotaCustosDeServicosAgrupados({ exportar = true }: { exportar?: boolean }) {
  if (!AGRUPA_CUSTOS_DE_SERVICOS) return null;
  return (
    <p>
      As DREs do Consolidado e de Serviços (as abas Consolidado, Serviços e Departamentos, as tabelas de Resultados dessas abas e todas as abas do
      Realizado por Obra), as dos grupos de centros de custo (a aba Centros de Custo dos Resultados Empresariais e dos cenários, sem os
      agrupadores S/ Centro de Custo) e as das linhas de Serviços (a aba Linhas) mostram os Custos de Serviços: Montagem (CSM) e os Custos de
      Serviços: Complementares (CSC) somados num só departamento, CUSTOS DE SERVIÇOS (CS), e as receitas de montagem e complementar numa linha
      só: a Receita Bruta de Serviços e a Receita Líquida de Serviços. Cada conta do CS soma as dos dois departamentos com a mesma atribuição e
      descrição, e o mesmo grupo de centros de custo soma numa linha. O % do CS é sobre a Receita Líquida de Serviços (nos centros de custo, a
      do Consolidado; na obra, que só tem as receitas brutas por natureza, sobre a Receita Bruta de Serviços; sem ela, o % fica em traço); o
      das receitas de serviços, sobre a mesma base das receitas de origem; em Serviços, o do Frete e Descarga também é sobre a Receita Líquida
      de Serviços. O R$/m³ de todas as linhas do CS, onde a tabela tem a coluna R$/m³, é sobre a Montagem (m³). Os cadastros, as regras, as
      alocações e a apuração continuam com o CSM, o CSC e as duas receitas
      {exportar ? "; os arquivos do Exportar (Excel e PDF) saem agrupados, como a tela, e só a aba Detalhes, que traz os lançamentos, fica com as linhas de origem" : ""}
      . O valor de uma linha agrupada abre o extrato com os lançamentos das linhas de origem somados, sem dizer de qual delas é cada um; o
      Cubo Contábil e o Contestar de cada lançamento funcionam como nas outras linhas, e, nos cenários, as Contas do Cubo Contábil mostram as contas
      das duas linhas de origem. Na edição da DRE de Serviços dos cenários sintéticos, as linhas agrupadas se editam como as outras, e o valor
      gravado vai às contas de origem.
    </p>
  );
}
