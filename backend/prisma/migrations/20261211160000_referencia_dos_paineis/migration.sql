-- A Referência dos Painéis e Apresentações (11/12/2026, pedido do Adão): nula, o realizado da competência do painel (como antes);
-- com um cenário, os valores dele no lugar do realizado (ano = o exercício do cenário; mes = o mês escolhido). Sem chave
-- estrangeira, como cenario_comparado_id. Os painéis que existem ficam com o realizado.
ALTER TABLE "paineis_de_bordo" ADD COLUMN "cenario_referencia_id" TEXT;
