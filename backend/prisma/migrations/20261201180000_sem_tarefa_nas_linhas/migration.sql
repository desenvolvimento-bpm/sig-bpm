-- A Sem Tarefa de cada unidade nos Resultados por Linha e no Realizado por Obra (01/12/2026, pedido do Adão): com a linha nula,
-- verdadeiro é a Sem Tarefa (o custo de um centro de obra sem tarefa com linha na unidade cuja obra não teve atividade nas linhas
-- no mês), falso é a Sem Linha. Só aditiva: os registros gravados ficam como Sem Linha (falso).
ALTER TABLE "resultados_linhas" ADD COLUMN IF NOT EXISTS "sem_tarefa" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "resultados_obras" ADD COLUMN IF NOT EXISTS "sem_tarefa" BOOLEAN NOT NULL DEFAULT false;
-- E o tipo de divergência da Sem Tarefa (cada grupo de lançamentos, a conta, o centro e a filial, que foi para ela).
ALTER TYPE "TipoDivergencia" ADD VALUE IF NOT EXISTS 'SEM_TAREFA';
