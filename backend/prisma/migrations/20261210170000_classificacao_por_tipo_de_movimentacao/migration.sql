-- As Classificações passam a ser do Tipo de Movimentação (Admissão, Demissão ou Atualização) e não de uma movimentação do
-- cadastro (10/12/2026, pedido do Adão): cada uma recebe o Tipo de Movimentação da sua movimentação.

-- AlterTable
ALTER TABLE "colaboradores_classificacoes" ADD COLUMN "natureza" "NaturezaMovimentacao";

UPDATE "colaboradores_classificacoes" c
SET "natureza" = t."natureza"
FROM "colaboradores_tipos_movimentacao" t
WHERE t."id" = c."tipo_movimentacao_id";

-- A de uma movimentação sem Tipo de Movimentação (as vagas) não tem para onde ir: a migração para, para decidir antes.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "colaboradores_classificacoes" WHERE "natureza" IS NULL) THEN
    RAISE EXCEPTION 'Há classificações de movimentações sem Tipo de Movimentação.';
  END IF;
END $$;

-- O mesmo nome em duas movimentações do mesmo Tipo de Movimentação vira uma classificação só (a mais antiga, ativa se alguma for).
WITH grupos AS (
  SELECT "id", first_value("id") OVER (PARTITION BY "natureza", "nome" ORDER BY "criado_em", "id") AS "fica"
  FROM "colaboradores_classificacoes"
)
UPDATE "colaboradores_movimentacoes" m
SET "classificacao_id" = g."fica"
FROM grupos g
WHERE m."classificacao_id" = g."id" AND g."id" <> g."fica";

UPDATE "colaboradores_classificacoes" c
SET "ativo" = true
WHERE NOT c."ativo" AND EXISTS (
  SELECT 1 FROM "colaboradores_classificacoes" o
  WHERE o."natureza" = c."natureza" AND o."nome" = c."nome" AND o."id" <> c."id" AND o."ativo"
);

DELETE FROM "colaboradores_classificacoes" c
USING (
  SELECT "id", first_value("id") OVER (PARTITION BY "natureza", "nome" ORDER BY "criado_em", "id") AS "fica"
  FROM "colaboradores_classificacoes"
) g
WHERE c."id" = g."id" AND g."id" <> g."fica";

ALTER TABLE "colaboradores_classificacoes" ALTER COLUMN "natureza" SET NOT NULL;

-- DropForeignKey
ALTER TABLE "colaboradores_classificacoes" DROP CONSTRAINT "colaboradores_classificacoes_tipo_movimentacao_id_fkey";

-- DropIndex
DROP INDEX "colaboradores_classificacoes_tipo_movimentacao_id_nome_key";

-- AlterTable
ALTER TABLE "colaboradores_classificacoes" DROP COLUMN "tipo_movimentacao_id";

-- CreateIndex
CREATE UNIQUE INDEX "colaboradores_classificacoes_natureza_nome_key" ON "colaboradores_classificacoes"("natureza", "nome");
