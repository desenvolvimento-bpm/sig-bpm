-- As Regras de Rateio dos cenários analíticos no modelo novo (03/12/2026, pedido do Adão: Etapa 3 da reformulação dos rateios): a
-- aba Regras de Rateio das Configurações passa a ser a cópia da aba Regras de Rateio dos Cadastros Gerais (02/12/2026), com o
-- Rótulo, o Tipo, a vigência e os itens de cada regra. As regras das cinco chaves continuam com os itens em
-- cenarios_regras_rateio (o cálculo do cenário lê só delas: os valores não mudam), agora ligados à regra; as demais guardam os
-- itens em cenarios_rateios_itens. Os centros do cenário apontam a regra deles (o balde do centro é o da regra). O escopo Rateios
-- sem Tarefa não vai aos cenários (eles não têm tarefas nem documentos).

CREATE TABLE "cenarios_rateios" (
    "id" TEXT NOT NULL,
    "cenario_id" TEXT NOT NULL,
    "origem_id" TEXT,
    "nome" TEXT NOT NULL,
    "tipo" "TipoRateio" NOT NULL DEFAULT 'PARAMETRICO',
    "resultado" "ResultadoRateio",
    "chave" "BaldeAlocacao",
    "balde" "BaldeAlocacao",
    "vigencia_inicio" TIMESTAMP(3) NOT NULL,
    "vigencia_fim" TIMESTAMP(3),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cenarios_rateios_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cenarios_rateios_cenario_id_nome_key" ON "cenarios_rateios"("cenario_id", "nome");
CREATE INDEX "cenarios_rateios_cenario_id_idx" ON "cenarios_rateios"("cenario_id");
ALTER TABLE "cenarios_rateios" ADD CONSTRAINT "cenarios_rateios_cenario_id_fkey" FOREIGN KEY ("cenario_id") REFERENCES "cenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cenarios_rateios" ADD CONSTRAINT "cenarios_rateios_origem_id_fkey" FOREIGN KEY ("origem_id") REFERENCES "rateios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "cenarios_rateios_itens" (
    "id" TEXT NOT NULL,
    "cenario_rateio_id" TEXT NOT NULL,
    "unidade_negocio_id" TEXT NOT NULL,
    "chave" "BaldeAlocacao",
    "origem_do_volume" TEXT,
    "linha_id" TEXT,
    "percentual" DECIMAL(65,30),
    "ordem" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "cenarios_rateios_itens_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "cenarios_rateios_itens_cenario_rateio_id_idx" ON "cenarios_rateios_itens"("cenario_rateio_id");
CREATE INDEX "cenarios_rateios_itens_linha_id_idx" ON "cenarios_rateios_itens"("linha_id");
ALTER TABLE "cenarios_rateios_itens" ADD CONSTRAINT "cenarios_rateios_itens_cenario_rateio_id_fkey" FOREIGN KEY ("cenario_rateio_id") REFERENCES "cenarios_rateios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cenarios_rateios_itens" ADD CONSTRAINT "cenarios_rateios_itens_unidade_negocio_id_fkey" FOREIGN KEY ("unidade_negocio_id") REFERENCES "unidades_negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cenarios_rateios_itens" ADD CONSTRAINT "cenarios_rateios_itens_linha_id_fkey" FOREIGN KEY ("linha_id") REFERENCES "linhas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cenarios_regras_rateio" ADD COLUMN "cenario_rateio_id" TEXT;
CREATE INDEX "cenarios_regras_rateio_cenario_rateio_id_idx" ON "cenarios_regras_rateio"("cenario_rateio_id");
ALTER TABLE "cenarios_regras_rateio" ADD CONSTRAINT "cenarios_regras_rateio_cenario_rateio_id_fkey" FOREIGN KEY ("cenario_rateio_id") REFERENCES "cenarios_rateios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "cenarios_regras_rateio_linhas" (
    "id" TEXT NOT NULL,
    "cenario_regra_rateio_id" TEXT NOT NULL,
    "linha_id" TEXT NOT NULL,
    "percentual" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "cenarios_regras_rateio_linhas_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cenarios_regras_rateio_linhas_cenario_regra_rateio_id_linha_key" ON "cenarios_regras_rateio_linhas"("cenario_regra_rateio_id", "linha_id");
CREATE INDEX "cenarios_regras_rateio_linhas_linha_id_idx" ON "cenarios_regras_rateio_linhas"("linha_id");
ALTER TABLE "cenarios_regras_rateio_linhas" ADD CONSTRAINT "cenarios_regras_rateio_linhas_cenario_regra_rateio_id_fkey" FOREIGN KEY ("cenario_regra_rateio_id") REFERENCES "cenarios_regras_rateio"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cenarios_regras_rateio_linhas" ADD CONSTRAINT "cenarios_regras_rateio_linhas_linha_id_fkey" FOREIGN KEY ("linha_id") REFERENCES "linhas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cenarios_centros_custo" ADD COLUMN "cenario_rateio_id" TEXT;
CREATE INDEX "cenarios_centros_custo_cenario_rateio_id_idx" ON "cenarios_centros_custo"("cenario_rateio_id");
ALTER TABLE "cenarios_centros_custo" ADD CONSTRAINT "cenarios_centros_custo_cenario_rateio_id_fkey" FOREIGN KEY ("cenario_rateio_id") REFERENCES "cenarios_rateios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 1. As regras das chaves: as cenarios_regras_rateio de cada analítico agrupadas pela chave, pela vigência e pelo tipo (Fixo ou
--    Paramétrico), como a migração 20261202120000 fez com regras_rateio. Cada grupo vira uma regra do cenário.
CREATE TEMP TABLE "_grupos_cenario" AS
SELECT g."cenario_id", g."chave", g."inicio", g."fim", g."fixo",
       gen_random_uuid()::TEXT AS "id", NULL::TEXT AS "origem_id", NULL::TEXT AS "nome", 0 AS "ordem", true AS "ativo"
FROM (SELECT DISTINCT r."cenario_id", r."chave", r."vigencia_inicio" AS "inicio", r."vigencia_fim" AS "fim", (r."percentual_fixo" IS NOT NULL) AS "fixo"
      FROM "cenarios_regras_rateio" r JOIN "cenarios" c ON c."id" = r."cenario_id"
      WHERE c."tipo" = 'ANALITICO' AND r."cenario_rateio_id" IS NULL) g;

--    A origem: quando todas as regras do grupo vieram dos Cadastros Gerais (origem_id) e as de origem são itens de uma regra só
--    (regras_rateio.rateio_id), a cópia é dessa regra, com o Rótulo, a ordem e a situação dela.
UPDATE "_grupos_cenario" g SET "origem_id" = s."rateio_id"
FROM (SELECT r."cenario_id", r."chave", r."vigencia_inicio", r."vigencia_fim", (r."percentual_fixo" IS NOT NULL) AS "fixo",
             min(o."rateio_id") AS "rateio_id", count(DISTINCT o."rateio_id") AS "rateios", bool_and(o."rateio_id" IS NOT NULL) AS "todas"
      FROM "cenarios_regras_rateio" r LEFT JOIN "regras_rateio" o ON o."id" = r."origem_id"
      WHERE r."cenario_rateio_id" IS NULL
      GROUP BY r."cenario_id", r."chave", r."vigencia_inicio", r."vigencia_fim", (r."percentual_fixo" IS NOT NULL)) s
WHERE s."cenario_id" = g."cenario_id" AND s."chave" = g."chave" AND s."vigencia_inicio" = g."inicio"
  AND s."vigencia_fim" IS NOT DISTINCT FROM g."fim" AND s."fixo" = g."fixo" AND s."todas" AND s."rateios" = 1;

--    Uma regra dos Cadastros Gerais tem uma cópia só em cada cenário: se a cópia dela ficou em mais de um grupo (a vigência de um
--    destino mudada só no cenário), o primeiro grupo fica com ela e os outros ficam sem origem.
UPDATE "_grupos_cenario" g SET "origem_id" = NULL
FROM (SELECT "id", row_number() OVER (PARTITION BY "cenario_id", "origem_id" ORDER BY "inicio", "fim" NULLS LAST, "fixo") AS "n"
      FROM "_grupos_cenario" WHERE "origem_id" IS NOT NULL) d
WHERE d."id" = g."id" AND d."n" > 1;

UPDATE "_grupos_cenario" g SET "nome" = r."nome", "ordem" = r."ordem", "ativo" = r."ativo"
FROM "rateios" r WHERE r."id" = g."origem_id";

--    Sem origem (as regras incluídas só no cenário): o nome da chave e o início ("Produção 01/2027"), depois das outras.
UPDATE "_grupos_cenario" g
SET "nome" = (CASE g."chave" WHEN 'PROJETO' THEN 'Projeto' WHEN 'PRODUCAO' THEN 'Produção' WHEN 'METALURGIA' THEN 'Metalurgia'
                             WHEN 'ARMADURA' THEN 'Armadura' WHEN 'ACOMPANHAMENTO' THEN 'Acompanhamento' ELSE g."chave"::TEXT END)
             || ' ' || to_char(g."inicio", 'MM/YYYY'),
    "ordem" = 100 + d."n"::INTEGER
FROM (SELECT "id", row_number() OVER (PARTITION BY "cenario_id" ORDER BY "chave", "inicio", "fim" NULLS LAST) AS "n"
      FROM "_grupos_cenario" WHERE "origem_id" IS NULL) d
WHERE d."id" = g."id";

-- 2. As regras sem chave (Unidade, Matriz, Filial, Obras, Complementar, Despesas, Extra, RN, Leben, as das linhas e as criadas
--    depois): a cópia de cada regra da aba Regras de Rateio dos Cadastros Gerais, com os itens.
CREATE TEMP TABLE "_sem_chave" AS
SELECT gen_random_uuid()::TEXT AS "id", c."id" AS "cenario_id", r."id" AS "origem_id"
FROM "cenarios" c CROSS JOIN "rateios" r
WHERE c."tipo" = 'ANALITICO' AND r."escopo" = 'GERAL' AND r."chave" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "cenarios_rateios" x WHERE x."cenario_id" = c."id" AND x."origem_id" = r."id");

-- 3. As regras do cenário: o Rótulo único no cenário (o repetido ganha " (2)", " (3)"…; as cópias com origem primeiro).
INSERT INTO "cenarios_rateios" ("id", "cenario_id", "origem_id", "nome", "tipo", "resultado", "chave", "balde", "vigencia_inicio", "vigencia_fim", "ativo", "ordem", "criado_em", "atualizado_em")
SELECT x."id", x."cenario_id", x."origem_id", CASE WHEN x."n" > 1 THEN x."nome" || ' (' || x."n" || ')' ELSE x."nome" END,
       x."tipo", x."resultado", x."chave", x."balde", x."inicio", x."fim", x."ativo", x."ordem", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (SELECT t.*, row_number() OVER (PARTITION BY t."cenario_id", lower(t."nome") ORDER BY t."sem_origem", t."inicio", t."ordem") AS "n"
      FROM (SELECT g."id", g."cenario_id", g."origem_id", g."nome",
                   (CASE WHEN g."fixo" THEN 'FIXO' ELSE 'PARAMETRICO' END)::"TipoRateio" AS "tipo", NULL::"ResultadoRateio" AS "resultado",
                   g."chave", g."chave" AS "balde", g."inicio", g."fim", g."ativo", g."ordem", (g."origem_id" IS NULL) AS "sem_origem"
            FROM "_grupos_cenario" g
            UNION ALL
            SELECT s."id", s."cenario_id", r."id", r."nome", r."tipo", r."resultado", NULL::"BaldeAlocacao", r."balde",
                   r."vigencia_inicio", r."vigencia_fim", r."ativo", r."ordem", false
            FROM "_sem_chave" s JOIN "rateios" r ON r."id" = s."origem_id") t) x;

--    As regras das chaves ligadas à regra do grupo delas (a data de alteração delas não muda: a assinatura das regras do cálculo
--    continua a mesma).
UPDATE "cenarios_regras_rateio" r SET "cenario_rateio_id" = g."id"
FROM "_grupos_cenario" g
WHERE r."cenario_id" = g."cenario_id" AND r."chave" = g."chave" AND r."vigencia_inicio" = g."inicio"
  AND r."vigencia_fim" IS NOT DISTINCT FROM g."fim" AND (r."percentual_fixo" IS NOT NULL) = g."fixo" AND r."cenario_rateio_id" IS NULL;

--    Os percentuais por linha dos Fixos das chaves: os da regra de origem, quando o percentual do destino é o mesmo dela.
INSERT INTO "cenarios_regras_rateio_linhas" ("id", "cenario_regra_rateio_id", "linha_id", "percentual")
SELECT gen_random_uuid()::TEXT, r."id", l."linha_id", l."percentual"
FROM "cenarios_regras_rateio" r
JOIN "regras_rateio" o ON o."id" = r."origem_id"
JOIN "regras_rateio_linhas" l ON l."regra_rateio_id" = o."id"
WHERE r."percentual_fixo" IS NOT NULL AND o."percentual_fixo" = r."percentual_fixo"
  AND NOT EXISTS (SELECT 1 FROM "cenarios_regras_rateio_linhas" x WHERE x."cenario_regra_rateio_id" = r."id");

--    Os itens das regras sem chave.
INSERT INTO "cenarios_rateios_itens" ("id", "cenario_rateio_id", "unidade_negocio_id", "chave", "origem_do_volume", "linha_id", "percentual", "ordem")
SELECT gen_random_uuid()::TEXT, s."id", i."unidade_negocio_id", i."chave", i."origem_do_volume", i."linha_id", i."percentual", i."ordem"
FROM "_sem_chave" s JOIN "rateios_itens" i ON i."rateio_id" = s."origem_id";

-- 4. A regra de cada centro do cenário: a cópia (no mesmo cenário) da regra do centro de origem, quando o balde dela é o do centro
--    no cenário; senão (ou sem origem), pelo balde: numa chave, a regra da chave com a vigência mais antiga; nos demais, a primeira
--    regra ativa (na ordem) sem chave com esse balde. Sem balde, sem regra. O balde do centro não muda (o cálculo dá o mesmo).
UPDATE "cenarios_centros_custo" k SET "cenario_rateio_id" = x."id"
FROM "centros_custo" cc, "cenarios_rateios" x
WHERE cc."id" = k."origem_id" AND x."cenario_id" = k."cenario_id" AND x."origem_id" = cc."rateio_id"
  AND k."balde" IS NOT NULL AND x."balde" = k."balde" AND k."cenario_rateio_id" IS NULL;

UPDATE "cenarios_centros_custo" k SET "cenario_rateio_id" = (
  SELECT x."id" FROM "cenarios_rateios" x
  WHERE x."cenario_id" = k."cenario_id" AND x."chave" = k."balde"
  ORDER BY x."vigencia_inicio", x."vigencia_fim" NULLS LAST, x."ordem", x."nome" LIMIT 1)
WHERE k."cenario_rateio_id" IS NULL AND k."balde" IN ('PROJETO', 'PRODUCAO', 'METALURGIA', 'ARMADURA', 'ACOMPANHAMENTO');

UPDATE "cenarios_centros_custo" k SET "cenario_rateio_id" = (
  SELECT x."id" FROM "cenarios_rateios" x
  WHERE x."cenario_id" = k."cenario_id" AND x."chave" IS NULL AND x."ativo" AND x."balde" = k."balde"
  ORDER BY x."ordem", x."nome" LIMIT 1)
WHERE k."cenario_rateio_id" IS NULL AND k."balde" IS NOT NULL AND k."balde" NOT IN ('PROJETO', 'PRODUCAO', 'METALURGIA', 'ARMADURA', 'ACOMPANHAMENTO');

DROP TABLE "_grupos_cenario";
DROP TABLE "_sem_chave";
