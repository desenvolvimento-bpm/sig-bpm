-- As divergências dos itens do mês fora dos Cadastros Gerais (18/12/2026, pedido do Adão: "Nos fechamentos mensais, inclua
-- Divergências para Centros de Custo, Tarefas e Produtos sem classificação no SIG"): o centro de custo do Cubo Contábil fora do
-- cadastro Centros de Custo, a tarefa dos centros de obra fora da aba Tarefas e o produto do Plannix fora da aba Produtos.

-- AlterEnum
ALTER TYPE "TipoDivergencia" ADD VALUE 'CENTRO_SEM_CLASSIFICACAO';
ALTER TYPE "TipoDivergencia" ADD VALUE 'TAREFA_SEM_CLASSIFICACAO';
ALTER TYPE "TipoDivergencia" ADD VALUE 'PRODUTO_SEM_CLASSIFICACAO';
