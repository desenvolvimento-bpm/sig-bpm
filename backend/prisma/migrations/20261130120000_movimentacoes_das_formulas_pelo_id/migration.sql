-- As movimentações do Quadro de Lotação nas fórmulas dos indicadores pelo ID (30/11/2026, pedido do Adão: o nome de um tipo de
-- movimentação muda a qualquer momento, em Cadastros Auxiliares / Gestão de Colaboradores / Movimentações). Só dados.
--
-- Na Metodologia (formula) e no Peso da Média ou na Fórmula do Acumulado (peso), o item [MQL|nome] de um tipo do cadastro passa
-- a [MQL|id]. [MQL|#POSITIVA] e [MQL|#NEGATIVA] não são tipos e ficam como estão; sem nenhum item pelo nome, nada muda.

DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN SELECT "id", "nome" FROM "colaboradores_tipos_movimentacao" LOOP
    UPDATE "indicadores_estrutura"
       SET "formula" = replace("formula", '[MQL|' || t."nome" || ']', '[MQL|' || t."id" || ']')
     WHERE position('[MQL|' || t."nome" || ']' IN "formula") > 0;
    UPDATE "indicadores_estrutura"
       SET "peso" = replace("peso", '[MQL|' || t."nome" || ']', '[MQL|' || t."id" || ']')
     WHERE position('[MQL|' || t."nome" || ']' IN "peso") > 0;
  END LOOP;
END $$;
