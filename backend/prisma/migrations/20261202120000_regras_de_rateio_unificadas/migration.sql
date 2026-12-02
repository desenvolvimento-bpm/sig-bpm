-- As Regras de Rateio unificadas (02/12/2026, pedido do Adão): os Rateios de 01/12 e as Regras de Rateio numa lista só, cada
-- regra com o Rótulo, o Tipo (Paramétrico, Resultados, Fixo ou Unidade), a vigência e os itens; e a aba Rateios sem Tarefa (as
-- regras dos movimentos dos centros de obra sem tarefa, pela Origem). Os centros e as contas apontam a regra deles; o balde
-- (o destino na DRE) é o da regra. As regras das cinco chaves guardam os itens em regras_rateio (a mesma DRE de antes).

CREATE TYPE "TipoRateio" AS ENUM ('PARAMETRICO', 'RESULTADOS', 'FIXO', 'UNIDADE');
CREATE TYPE "EscopoRateio" AS ENUM ('GERAL', 'SEM_TAREFA');
CREATE TYPE "OrigemRateio" AS ENUM ('PRODUCAO', 'SERVICOS', 'DESPESAS');
CREATE TYPE "ResultadoRateio" AS ENUM ('RECEITA_BRUTA', 'RECEITA_LIQUIDA');

ALTER TABLE "rateios"
  ADD COLUMN "escopo" "EscopoRateio" NOT NULL DEFAULT 'GERAL',
  ADD COLUMN "tipo" "TipoRateio" NOT NULL DEFAULT 'PARAMETRICO',
  ADD COLUMN "origem" "OrigemRateio",
  ADD COLUMN "resultado" "ResultadoRateio",
  ADD COLUMN "chave" "BaldeAlocacao",
  ADD COLUMN "vigencia_inicio" TIMESTAMP(3) NOT NULL DEFAULT '2026-01-01 00:00:00',
  ADD COLUMN "vigencia_fim" TIMESTAMP(3);
ALTER TABLE "rateios" ALTER COLUMN "balde" DROP NOT NULL;
-- O Rótulo passa a ser único em cada aba (os Rateios sem Tarefa têm uma "Produção", como as Regras de Rateio).
DROP INDEX "rateios_nome_key";

CREATE TABLE "rateios_itens" (
  "id" TEXT NOT NULL,
  "rateio_id" TEXT NOT NULL,
  "unidade_negocio_id" TEXT NOT NULL,
  "chave" "BaldeAlocacao",
  "origem_do_volume" TEXT,
  "linha_id" TEXT,
  "percentual" DECIMAL(65,30),
  "ordem" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "rateios_itens_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "rateios_itens_rateio_id_idx" ON "rateios_itens"("rateio_id");
CREATE INDEX "rateios_itens_linha_id_idx" ON "rateios_itens"("linha_id");
ALTER TABLE "rateios_itens" ADD CONSTRAINT "rateios_itens_rateio_id_fkey" FOREIGN KEY ("rateio_id") REFERENCES "rateios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rateios_itens" ADD CONSTRAINT "rateios_itens_unidade_negocio_id_fkey" FOREIGN KEY ("unidade_negocio_id") REFERENCES "unidades_negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rateios_itens" ADD CONSTRAINT "rateios_itens_linha_id_fkey" FOREIGN KEY ("linha_id") REFERENCES "linhas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "regras_rateio" ADD COLUMN "rateio_id" TEXT;
ALTER TABLE "contas_resultado" ADD COLUMN "rateio_id" TEXT;

-- 1. As regras das chaves: cada conjunto de regras_rateio da chave (a vigência e o tipo) vira uma regra; o mais antigo fica com o
--    Rateio padrão da chave (o que os centros já apontam), e os demais ganham uma regra nova ("Produção 01/2027").
CREATE TEMP TABLE "_grupos_rateio" AS
SELECT g."chave", g."inicio", g."fim", g."fixo",
       row_number() OVER (PARTITION BY g."chave" ORDER BY g."inicio", g."fim" NULLS LAST) AS "n",
       NULL::TEXT AS "rateio_id"
FROM (SELECT DISTINCT "chave", "vigencia_inicio" AS "inicio", "vigencia_fim" AS "fim", ("percentual_fixo" IS NOT NULL) AS "fixo" FROM "regras_rateio") g;

UPDATE "_grupos_rateio" g SET "rateio_id" = r."id" FROM "rateios" r WHERE r."padrao" AND r."balde" = g."chave" AND g."n" = 1;
UPDATE "_grupos_rateio" SET "rateio_id" = gen_random_uuid()::TEXT WHERE "rateio_id" IS NULL;

UPDATE "rateios" r SET "chave" = g."chave", "tipo" = (CASE WHEN g."fixo" THEN 'FIXO' ELSE 'PARAMETRICO' END)::"TipoRateio",
  "vigencia_inicio" = g."inicio", "vigencia_fim" = g."fim"
FROM "_grupos_rateio" g WHERE g."rateio_id" = r."id";

INSERT INTO "rateios" ("id", "nome", "balde", "chave", "tipo", "vigencia_inicio", "vigencia_fim", "padrao", "ativo", "ordem", "atualizado_em")
SELECT g."rateio_id", p."nome" || ' ' || to_char(g."inicio", 'MM/YYYY'), g."chave", g."chave",
  (CASE WHEN g."fixo" THEN 'FIXO' ELSE 'PARAMETRICO' END)::"TipoRateio", g."inicio", g."fim", false, true, p."ordem" * 10 + g."n"::INTEGER, CURRENT_TIMESTAMP
FROM "_grupos_rateio" g JOIN "rateios" p ON p."padrao" AND p."balde" = g."chave"
WHERE g."n" > 1;

UPDATE "rateios" SET "chave" = "balde"
WHERE "padrao" AND "balde" IN ('PROJETO', 'PRODUCAO', 'METALURGIA', 'ARMADURA', 'ACOMPANHAMENTO') AND "chave" IS NULL;

UPDATE "regras_rateio" x SET "rateio_id" = g."rateio_id"
FROM "_grupos_rateio" g
WHERE x."chave" = g."chave" AND x."vigencia_inicio" = g."inicio" AND x."vigencia_fim" IS NOT DISTINCT FROM g."fim" AND (x."percentual_fixo" IS NOT NULL) = g."fixo"
  AND EXISTS (SELECT 1 FROM "rateios" r WHERE r."id" = g."rateio_id");

DROP TABLE "_grupos_rateio";

-- 2. Os destinos diretos de uma unidade (Matriz, Filial, Obras e Complementar): Paramétrico de um item, a chave e o destino pela
--    base por linha de hoje (sem ela, ou com a Receita, a produção na Matriz e na Filial e os dias de acompanhamento em Serviços).
INSERT INTO "rateios_itens" ("id", "rateio_id", "unidade_negocio_id", "chave", "origem_do_volume", "ordem")
SELECT gen_random_uuid()::TEXT, r."id", u."id", m."chave"::"BaldeAlocacao", m."origem", 1
FROM "rateios" r
JOIN (VALUES
  ('MATRIZ', 'M3_PRODUZIDO', 1, 'PRODUCAO', 'PREFABRICADO_MATRIZ'),
  ('MATRIZ', 'M3_PROJETOS', 1, 'PROJETO', 'PROJETOS_MATRIZ'),
  ('MATRIZ', 'KG_METALURGIA', 1, 'METALURGIA', 'METALURGIA_MATRIZ'),
  ('MATRIZ', 'KG_ARMADURA', 1, 'ARMADURA', 'ARMADURA_MATRIZ'),
  ('FILIAL', 'M3_PRODUZIDO', 2, 'PRODUCAO', 'PREFABRICADO_FILIAL'),
  ('FILIAL', 'M3_PROJETOS', 2, 'PROJETO', 'PROJETOS_FILIAL'),
  ('FILIAL', 'KG_METALURGIA', 2, 'METALURGIA', 'METALURGIA_FILIAL'),
  ('FILIAL', 'KG_ARMADURA', 2, 'ARMADURA', 'ARMADURA_FILIAL'),
  ('OBRAS', 'DIAS_ACOMPANHAMENTO', 3, 'ACOMPANHAMENTO', 'ACOMPANHAMENTO_MONTAGEM'),
  ('OBRAS', 'KG_METALURGIA', 3, 'METALURGIA', 'METALURGIA_MONTAGEM'),
  ('OBRAS', 'KG_ARMADURA', 3, 'ARMADURA', 'ARMADURA_MONTAGEM'),
  ('COMPLEMENTAR', 'DIAS_ACOMPANHAMENTO', 3, 'ACOMPANHAMENTO', 'ACOMPANHAMENTO_COMPLEMENTAR'),
  ('COMPLEMENTAR', 'KG_METALURGIA', 3, 'METALURGIA', 'METALURGIA_COMPLEMENTAR'),
  ('COMPLEMENTAR', 'KG_ARMADURA', 3, 'ARMADURA', 'ARMADURA_COMPLEMENTAR')
) AS m("balde", "base", "unidade", "chave", "origem")
  ON m."balde" = r."balde"::TEXT
 AND m."base" = (CASE
       WHEN r."base_linhas" IN ('M3_PRODUZIDO', 'M3_PROJETOS', 'KG_METALURGIA', 'KG_ARMADURA', 'DIAS_ACOMPANHAMENTO')
         AND NOT (r."balde" IN ('OBRAS', 'COMPLEMENTAR') AND r."base_linhas" IN ('M3_PRODUZIDO', 'M3_PROJETOS'))
         AND NOT (r."balde" IN ('MATRIZ', 'FILIAL') AND r."base_linhas" = 'DIAS_ACOMPANHAMENTO') THEN r."base_linhas"
       WHEN r."balde" IN ('OBRAS', 'COMPLEMENTAR') THEN 'DIAS_ACOMPANHAMENTO'
       ELSE 'M3_PRODUZIDO' END)
JOIN "unidades_negocio" u ON u."codigo" = m."unidade"
WHERE r."padrao";

-- 3. O destino pela filial do movimento: o tipo Unidade.
UPDATE "rateios" SET "tipo" = 'UNIDADE' WHERE "padrao" AND "balde" = 'UNIDADE';

-- 4. Despesas, Extra-Operacional, RN e Leben: Fixo, 100% na unidade.
UPDATE "rateios" SET "tipo" = 'FIXO' WHERE "padrao" AND "balde" IN ('DESPESAS', 'EXTRA', 'RN', 'LEBEN');
INSERT INTO "rateios_itens" ("id", "rateio_id", "unidade_negocio_id", "percentual", "ordem")
SELECT gen_random_uuid()::TEXT, r."id", u."id", 1, 1
FROM "rateios" r
JOIN (VALUES ('DESPESAS', 4), ('EXTRA', 6), ('RN', 5), ('LEBEN', 7)) AS m("balde", "unidade") ON m."balde" = r."balde"::TEXT
JOIN "unidades_negocio" u ON u."codigo" = m."unidade"
WHERE r."padrao";

-- 5. Os Rateios por linha (Estrutura, Alveolares, Estacas, Montagem): Fixo, 100% na unidade da linha e 100% na linha.
UPDATE "rateios" SET "tipo" = 'FIXO' WHERE "linha_id" IS NOT NULL;
INSERT INTO "rateios_itens" ("id", "rateio_id", "unidade_negocio_id", "percentual", "ordem")
SELECT gen_random_uuid()::TEXT, r."id", l."unidade_negocio_id", 1, 1
FROM "rateios" r JOIN "linhas" l ON l."id" = r."linha_id"
WHERE r."linha_id" IS NOT NULL AND l."unidade_negocio_id" IS NOT NULL;
INSERT INTO "rateios_itens" ("id", "rateio_id", "unidade_negocio_id", "linha_id", "percentual", "ordem")
SELECT gen_random_uuid()::TEXT, r."id", l."unidade_negocio_id", l."id", 1, 2
FROM "rateios" r JOIN "linhas" l ON l."id" = r."linha_id"
WHERE r."linha_id" IS NOT NULL AND l."unidade_negocio_id" IS NOT NULL;

-- 6. A regra de cada conta: a do balde dela (o Rateio padrão; nas chaves, a regra mais antiga da chave).
UPDATE "contas_resultado" c SET "rateio_id" = r."id" FROM "rateios" r WHERE r."padrao" AND r."balde" = c."balde";

-- 7. Os Rateios sem Tarefa iniciais (como as bases de hoje): Produção pela produção do pré-fabricado da Matriz e da Filial; Serviços
--    pelos dias de acompanhamento (montagem e complementar); Despesas pela Receita Bruta.
INSERT INTO "rateios" ("id", "nome", "escopo", "tipo", "origem", "resultado", "vigencia_inicio", "padrao", "ativo", "ordem", "atualizado_em")
VALUES
  (gen_random_uuid()::TEXT, 'Produção', 'SEM_TAREFA', 'PARAMETRICO', 'PRODUCAO', NULL, '2026-01-01 00:00:00', false, true, 1, CURRENT_TIMESTAMP),
  (gen_random_uuid()::TEXT, 'Serviços', 'SEM_TAREFA', 'PARAMETRICO', 'SERVICOS', NULL, '2026-01-01 00:00:00', false, true, 2, CURRENT_TIMESTAMP),
  (gen_random_uuid()::TEXT, 'Despesas', 'SEM_TAREFA', 'RESULTADOS', 'DESPESAS', 'RECEITA_BRUTA', '2026-01-01 00:00:00', false, true, 3, CURRENT_TIMESTAMP);
INSERT INTO "rateios_itens" ("id", "rateio_id", "unidade_negocio_id", "chave", "origem_do_volume", "ordem")
SELECT gen_random_uuid()::TEXT, r."id", u."id", m."chave"::"BaldeAlocacao", m."destino", m."ordem"
FROM "rateios" r
JOIN (VALUES
  ('PRODUCAO', 1, 'PRODUCAO', 'PREFABRICADO_MATRIZ', 1),
  ('PRODUCAO', 2, 'PRODUCAO', 'PREFABRICADO_FILIAL', 2),
  ('SERVICOS', 3, 'ACOMPANHAMENTO', 'ACOMPANHAMENTO_MONTAGEM', 1),
  ('SERVICOS', 3, 'ACOMPANHAMENTO', 'ACOMPANHAMENTO_COMPLEMENTAR', 2)
) AS m("origem", "unidade", "chave", "destino", "ordem") ON m."origem" = r."origem"::TEXT
JOIN "unidades_negocio" u ON u."codigo" = m."unidade"
WHERE r."escopo" = 'SEM_TAREFA';

-- 8. A estrutura final: sem as colunas de 01/12 (a linha, a base por linha e o padrão), o Rótulo único em cada aba.
ALTER TABLE "rateios" DROP CONSTRAINT "rateios_linha_id_fkey";
DROP INDEX "rateios_balde_idx";
ALTER TABLE "rateios" DROP COLUMN "linha_id", DROP COLUMN "base_linhas", DROP COLUMN "padrao";
ALTER TABLE "rateios" ALTER COLUMN "vigencia_inicio" DROP DEFAULT;
CREATE UNIQUE INDEX "rateios_escopo_nome_key" ON "rateios"("escopo", "nome");
CREATE INDEX "rateios_chave_idx" ON "rateios"("chave");

ALTER TABLE "regras_rateio" ADD CONSTRAINT "regras_rateio_rateio_id_fkey" FOREIGN KEY ("rateio_id") REFERENCES "rateios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "contas_resultado" ADD CONSTRAINT "contas_resultado_rateio_id_fkey" FOREIGN KEY ("rateio_id") REFERENCES "rateios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 9. A aba Rateios sem Tarefa na matriz dos perfis: quem tem a aba Regras de Rateio ganha a nova, com a mesma permissão.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'cadastro_controladoria.rateios_sem_tarefa', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'cadastro_controladoria.regras_rateio'
ON CONFLICT DO NOTHING;
