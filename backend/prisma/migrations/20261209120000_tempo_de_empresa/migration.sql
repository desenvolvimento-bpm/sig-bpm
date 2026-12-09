-- O tempo de empresa dos desligados e a aba Operação do Painel de Bordo da Gestão de Colaboradores (09/12/2026, pedido do Adão).

-- 1. Quadro de Lotação › Movimentações: o tempo de empresa do desligado, em meses completos da Data de Admissão à data da
-- movimentação (a mesma conta do registro: os meses entre as datas, menos um quando o dia da saída é anterior ao da admissão).
ALTER TABLE "colaboradores_movimentacoes" ADD COLUMN "tempo_empresa_meses" INTEGER;
UPDATE "colaboradores_movimentacoes"
SET "tempo_empresa_meses" = ((EXTRACT(YEAR FROM "data") - EXTRACT(YEAR FROM "data_admissao")) * 12
  + (EXTRACT(MONTH FROM "data") - EXTRACT(MONTH FROM "data_admissao"))
  - CASE WHEN EXTRACT(DAY FROM "data") < EXTRACT(DAY FROM "data_admissao") THEN 1 ELSE 0 END)::int
WHERE "data_admissao" IS NOT NULL;

-- 2. Painel de Bordo: a aba Indicadores sai e entra a aba Operação (os indicadores dos Movimentos do Quadro de Lotação, como
-- Admissões e Desligamentos). Os perfis que tinham a aba Indicadores ficam com a Operação, com a mesma ação.
UPDATE "perfil_permissoes_telas" SET "chave" = 'colaboradores_painel.operacao' WHERE "chave" = 'colaboradores_painel.indicadores';
