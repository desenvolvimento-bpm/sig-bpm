-- O Tipo de Verificação das Contas de Resultado (09/12/2026, pedido do Adão): o que a classificação dos fechamentos confere
-- entre o centro de custo e a conta. Todas as contas começam em Total (o departamento e a atribuição, a verificação de antes).
CREATE TYPE "TipoVerificacao" AS ENUM ('TOTAL', 'SO_DEPARTAMENTO', 'SO_ATRIBUICAO');

ALTER TABLE "contas_resultado" ADD COLUMN "tipo_verificacao" "TipoVerificacao" NOT NULL DEFAULT 'TOTAL';
