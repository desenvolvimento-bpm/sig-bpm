-- Os Rateios (01/12/2026, pedido do Adão): os Baldes e a Alocação nas Linhas numa lista só, na aba Regras de Rateio. Cada Rateio
-- tem o destino na DRE (o balde) e o caminho até as linhas: 100% a uma linha, ou a base por linha. O centro de custo aponta o dele.
CREATE TABLE "rateios" (
  "id" TEXT NOT NULL,
  "nome" TEXT NOT NULL,
  "balde" "BaldeAlocacao" NOT NULL,
  "linha_id" TEXT,
  "base_linhas" TEXT,
  "padrao" BOOLEAN NOT NULL DEFAULT false,
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "ordem" INTEGER NOT NULL DEFAULT 0,
  "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rateios_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "rateios_nome_key" ON "rateios"("nome");
CREATE INDEX "rateios_balde_idx" ON "rateios"("balde");
ALTER TABLE "rateios" ADD CONSTRAINT "rateios_linha_id_fkey" FOREIGN KEY ("linha_id") REFERENCES "linhas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "centros_custo" ADD COLUMN "rateio_id" TEXT;
CREATE INDEX "centros_custo_rateio_id_idx" ON "centros_custo"("rateio_id");
ALTER TABLE "centros_custo" ADD CONSTRAINT "centros_custo_rateio_id_fkey" FOREIGN KEY ("rateio_id") REFERENCES "rateios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Os 14 padrão, um por balde, com a base por linha da regra de rateio da Alocação nas Linhas (a sem fim; senão, a mais recente).
INSERT INTO "rateios" ("id", "nome", "balde", "base_linhas", "padrao", "ordem", "atualizado_em")
SELECT gen_random_uuid()::text, p.nome, p.balde::"BaldeAlocacao",
  (SELECT a."base" FROM "alocacoes_linhas" a
    WHERE a."origem" = 'RATEIO' AND a."balde" = p.balde::"BaldeAlocacao" AND a."destino" = 'BASE'
    ORDER BY (a."vigencia_fim" IS NULL) DESC, a."vigencia_inicio" DESC LIMIT 1),
  true, p.ordem, CURRENT_TIMESTAMP
FROM (VALUES ('Projeto', 'PROJETO', 1), ('Produção', 'PRODUCAO', 2), ('Metalurgia', 'METALURGIA', 3), ('Armadura', 'ARMADURA', 4),
             ('Acompanhamento', 'ACOMPANHAMENTO', 5), ('Unidade', 'UNIDADE', 6), ('Matriz', 'MATRIZ', 7), ('Filial', 'FILIAL', 8),
             ('Obras', 'OBRAS', 9), ('Complementar', 'COMPLEMENTAR', 10), ('Despesas', 'DESPESAS', 11), ('Extra', 'EXTRA', 12),
             ('RN', 'RN', 13), ('Leben', 'LEBEN', 14)) AS p(nome, balde, ordem);

-- Os Rateios por linha, das regras de centro da Alocação nas Linhas (um centro → uma linha): um por linha e balde do centro.
WITH pares AS (
  SELECT DISTINCT a."linha_id", c."balde"
  FROM "alocacoes_linhas" a JOIN "centros_custo" c ON c."id" = a."centro_custo_id"
  WHERE a."origem" = 'CENTRO' AND a."destino" = 'LINHA' AND a."linha_id" IS NOT NULL AND c."balde" IS NOT NULL
    AND (a."vigencia_fim" IS NULL OR a."vigencia_fim" >= CURRENT_DATE)
), nomeados AS (
  SELECT p."linha_id", p."balde", l."nome" AS linha_nome, count(*) OVER (PARTITION BY p."linha_id") AS n
  FROM pares p JOIN "linhas" l ON l."id" = p."linha_id"
)
INSERT INTO "rateios" ("id", "nome", "balde", "linha_id", "padrao", "ordem", "atualizado_em")
SELECT gen_random_uuid()::text, CASE WHEN n > 1 THEN linha_nome || ' (' || "balde"::text || ')' ELSE linha_nome END, "balde", "linha_id", false,
  100 + row_number() OVER (ORDER BY linha_nome), CURRENT_TIMESTAMP
FROM nomeados;

-- O Rateio de cada centro: o por linha da regra dele; senão, o padrão do balde dele.
UPDATE "centros_custo" c SET "rateio_id" = r."id"
FROM "alocacoes_linhas" a, "rateios" r
WHERE a."centro_custo_id" = c."id" AND a."origem" = 'CENTRO' AND a."destino" = 'LINHA'
  AND (a."vigencia_fim" IS NULL OR a."vigencia_fim" >= CURRENT_DATE)
  AND r."linha_id" = a."linha_id" AND r."balde" = c."balde" AND NOT r."padrao";
UPDATE "centros_custo" c SET "rateio_id" = r."id"
FROM "rateios" r
WHERE c."rateio_id" IS NULL AND r."padrao" AND r."balde" = c."balde";
