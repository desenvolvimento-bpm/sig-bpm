-- A Correspondência Tarefa × Linha por coluna (02/12/2026, pedido do Adão): no lugar da filial do documento, uma linha para cada unidade
-- e departamento do custo — Produção (Matriz), Produção (Filial), DVV (Matriz), DVV (Filial), DVV (Serviços) e Serviços. A tarefa leva o
-- custo à linha da coluna dele; a unidade e o item da DRE não mudam. E a origem de cada valor das linhas (o extrato das linhas).

CREATE TYPE "ColunaDaTarefa" AS ENUM ('PRODUCAO_MATRIZ', 'PRODUCAO_FILIAL', 'DVV_MATRIZ', 'DVV_FILIAL', 'DVV_SERVICOS', 'SERVICOS');

-- 1. As ligações de hoje nas duas colunas da unidade da linha (a de produção, ou Serviços, e a de DVV). A da filial do documento vale
--    antes da de Qualquer Filial (na mesma unidade, as linhas não diferem entre as filiais).
CREATE TEMP TABLE "_ligacoes" AS
SELECT DISTINCT ON (t."tarefa_n", c."coluna") t."tarefa_n" AS "tarefa", c."coluna", t."linha_id", t."criado_em"
FROM (
  SELECT ct.*, upper(regexp_replace(btrim(ct."tarefa"), '\s+', ' ', 'g')) AS "tarefa_n", u."codigo" AS "unidade"
  FROM "correspondencias_tarefas" ct
  JOIN "linhas" l ON l."id" = ct."linha_id"
  JOIN "unidades_negocio" u ON u."id" = l."unidade_negocio_id"
) t
JOIN (VALUES (1, 'PRODUCAO_MATRIZ'), (1, 'DVV_MATRIZ'), (2, 'PRODUCAO_FILIAL'), (2, 'DVV_FILIAL'), (3, 'SERVICOS'), (3, 'DVV_SERVICOS')) AS c("unidade", "coluna")
  ON c."unidade" = t."unidade"
ORDER BY t."tarefa_n", c."coluna", (t."filial" IS NULL), t."filial", t."criado_em";

DROP INDEX IF EXISTS "correspondencias_tarefas_filial_tarefa_linha_id_key";
DELETE FROM "correspondencias_tarefas";
ALTER TABLE "correspondencias_tarefas" DROP COLUMN "filial";
ALTER TABLE "correspondencias_tarefas" ADD COLUMN "coluna" "ColunaDaTarefa" NOT NULL;

INSERT INTO "correspondencias_tarefas" ("id", "coluna", "tarefa", "linha_id", "criado_em", "atualizado_em")
SELECT gen_random_uuid()::TEXT, "coluna"::"ColunaDaTarefa", "tarefa", "linha_id", "criado_em", (now() AT TIME ZONE 'UTC')
FROM "_ligacoes";

-- 2. Nas colunas da Matriz, a Estrutura (a única linha dela) para toda tarefa da lista que ainda não tem linha ali.
INSERT INTO "correspondencias_tarefas" ("id", "coluna", "tarefa", "linha_id", "criado_em", "atualizado_em")
SELECT gen_random_uuid()::TEXT, c."coluna"::"ColunaDaTarefa", t."tarefa", e."id", (now() AT TIME ZONE 'UTC'), (now() AT TIME ZONE 'UTC')
FROM (SELECT DISTINCT "tarefa" FROM "correspondencias_tarefas") t
CROSS JOIN (VALUES ('PRODUCAO_MATRIZ'), ('DVV_MATRIZ')) AS c("coluna")
JOIN "linhas" e ON e."codigo" = 'ESTRUTURA'
WHERE NOT EXISTS (SELECT 1 FROM "correspondencias_tarefas" x WHERE x."tarefa" = t."tarefa" AND x."coluna"::TEXT = c."coluna");

DROP TABLE "_ligacoes";
CREATE UNIQUE INDEX "correspondencias_tarefas_tarefa_coluna_key" ON "correspondencias_tarefas"("tarefa", "coluna");

-- 3. A origem de cada valor das linhas: o grupo de lançamentos (ou a Receita Prévia), o passo e o valor.
CREATE TABLE "resultados_linhas_origens" (
  "id" TEXT NOT NULL,
  "competencia_id" TEXT NOT NULL,
  "unidade" INTEGER NOT NULL,
  "linha_id" TEXT,
  "linha_dre_id" TEXT NOT NULL,
  "nivel" TEXT NOT NULL,
  "reduzido" TEXT,
  "codigo_centro" TEXT,
  "filial" INTEGER,
  "tarefas" TEXT,
  "valor" DECIMAL(65,30) NOT NULL,
  CONSTRAINT "resultados_linhas_origens_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "resultados_linhas_origens_competencia_id_linha_id_idx" ON "resultados_linhas_origens"("competencia_id", "linha_id");
ALTER TABLE "resultados_linhas_origens" ADD CONSTRAINT "resultados_linhas_origens_competencia_id_fkey" FOREIGN KEY ("competencia_id") REFERENCES "competencias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
