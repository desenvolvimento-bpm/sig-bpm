-- As linhas por percentual (10/12/2026, pedido do Adão): Outros (Serviços) e Estacas (Filial) ficam só com o Volume no Mês, em %,
-- que se digita ou se importa (sem a Demanda Diária × os dias úteis; nas Estacas, também sem o Volume por Pista, a Expedição Diária,
-- a armadura e a metalurgia). As premissas dos cenários analíticos editáveis (nem congelados nem marcados) se convertem sem mudar o
-- valor em R$ de nenhuma conta (a mesma conversão de converterPremissasDeAntes, em premissasCenario.ts):
--
-- 1. Outros: o Volume no Mês de cada mês é a Demanda Diária × os dias úteis do mês (os gravados na Jornada; sem eles, os do
--    calendário do SIG, calendario.ts). Os valores por unidade e a Média de Referência deles não mudam (eram por unidade do volume).
-- 2. Estacas: o mês com produção, expedição ou estoque fica com o Volume no Mês 100%, e cada valor por unidade passa a ser o valor
--    do mês da conta ÷ 100 (o valor por m³ × a base dele ÷ 100: a produção nas receitas e nos custos; a Expedição Diária gravada ×
--    os dias úteis no frete; a produção menos a expedição na Variação do Estoque). Os impostos e as comissões (% da receita bruta)
--    não mudam. A Média de Referência (o mês 0) dos valores por m³ sai (em R$/m³, ela não vale para o ponto percentual), e a
--    Armadura e a Metalúrgica (Interno) Unit. das Estacas também (pedido do Adão: as Estacas não as têm mais).
-- 3. Saem a Demanda Diária de Outros e a Demanda Diária, o Volume por Pista e a Expedição Diária das Estacas (todos os meses); a
--    justificativa da Demanda Diária de Outros vai para o Volume no Mês, e a DRE dos cenários convertidos fica pendente de recálculo
--    (o volume físico e o kg das Estacas saem da produção, da expedição e das bases dos rateios).
--
-- Os cenários congelados ou marcados ficam como estão e se calculam como antes, até ficarem editáveis (o Reabrir Versão e o tirar a
-- marcação convertem as premissas deles, como as cópias para um cenário aberto).

CREATE TEMP TABLE "_dias_do_calendario" ("ano" INTEGER, "mes" INTEGER, "dias" INTEGER);
INSERT INTO "_dias_do_calendario" VALUES
    (2024, 1, 22), (2024, 2, 21), (2024, 3, 20), (2024, 4, 22), (2024, 5, 22), (2024, 6, 20), (2024, 7, 23), (2024, 8, 22), (2024, 9, 21), (2024, 10, 23), (2024, 11, 19), (2024, 12, 21),
    (2025, 1, 22), (2025, 2, 20), (2025, 3, 21), (2025, 4, 20), (2025, 5, 21), (2025, 6, 21), (2025, 7, 23), (2025, 8, 21), (2025, 9, 22), (2025, 10, 23), (2025, 11, 19), (2025, 12, 22),
    (2026, 1, 21), (2026, 2, 20), (2026, 3, 22), (2026, 4, 20), (2026, 5, 20), (2026, 6, 22), (2026, 7, 23), (2026, 8, 21), (2026, 9, 21), (2026, 10, 21), (2026, 11, 19), (2026, 12, 22),
    (2027, 1, 20), (2027, 2, 20), (2027, 3, 22), (2027, 4, 21), (2027, 5, 21), (2027, 6, 22), (2027, 7, 22), (2027, 8, 22), (2027, 9, 21), (2027, 10, 20), (2027, 11, 20), (2027, 12, 23),
    (2028, 1, 21), (2028, 2, 21), (2028, 3, 23), (2028, 4, 18), (2028, 5, 22), (2028, 6, 22), (2028, 7, 21), (2028, 8, 23), (2028, 9, 20), (2028, 10, 21), (2028, 11, 19), (2028, 12, 20),
    (2029, 1, 22), (2029, 2, 20), (2029, 3, 21), (2029, 4, 21), (2029, 5, 22), (2029, 6, 21), (2029, 7, 22), (2029, 8, 23), (2029, 9, 19), (2029, 10, 22), (2029, 11, 19), (2029, 12, 20),
    (2030, 1, 22), (2030, 2, 20), (2030, 3, 21), (2030, 4, 21), (2030, 5, 22), (2030, 6, 20), (2030, 7, 23), (2030, 8, 22), (2030, 9, 21), (2030, 10, 23), (2030, 11, 19), (2030, 12, 21),
    (2031, 1, 22), (2031, 2, 20), (2031, 3, 21), (2031, 4, 20), (2031, 5, 21), (2031, 6, 21), (2031, 7, 23), (2031, 8, 21), (2031, 9, 22), (2031, 10, 23), (2031, 11, 19), (2031, 12, 22),
    (2032, 1, 21), (2032, 2, 20), (2032, 3, 22), (2032, 4, 21), (2032, 5, 21), (2032, 6, 22), (2032, 7, 22), (2032, 8, 22), (2032, 9, 21), (2032, 10, 20), (2032, 11, 20), (2032, 12, 23);

-- Os cenários a converter: os analíticos editáveis com as premissas de antes em Outros ou nas Estacas.
CREATE TEMP TABLE "_convertidos" AS
SELECT c."id",
  EXISTS (SELECT 1 FROM "cenarios_premissas" p WHERE p."cenario_id" = c."id" AND p."unidade" = 3 AND p."chave" = 'DEMANDA:OUTROS') AS "outros",
  EXISTS (SELECT 1 FROM "cenarios_premissas" p WHERE p."cenario_id" = c."id" AND p."unidade" = 2 AND p."chave" IN ('DEMANDA:ESTACAS', 'M3_PISTA:ESTACAS', 'EXPEDICAO:ESTACAS')) AS "estacas"
FROM "cenarios" c
WHERE c."tipo" = 'ANALITICO' AND c."versao_salva_em" IS NULL AND c."marcacao" IS NULL;
DELETE FROM "_convertidos" WHERE NOT "outros" AND NOT "estacas";

-- Os dias úteis de cada cenário, unidade, venda e mês: os da Jornada gravada; sem ela, os do calendário.
CREATE TEMP TABLE "_dias" AS
SELECT b."cenario_id", b."unidade", b."venda", b."mes", COALESCE(j."valor", d."dias"::DECIMAL) AS "dias"
FROM (
  SELECT DISTINCT p."cenario_id", p."unidade", p."venda", m."mes"
  FROM "cenarios_premissas" p
  JOIN "_convertidos" x ON x."id" = p."cenario_id"
  CROSS JOIN generate_series(1, 12) AS m("mes")
  WHERE (x."outros" AND p."unidade" = 3 AND p."chave" = 'DEMANDA:OUTROS') OR (x."estacas" AND p."unidade" = 2 AND p."chave" LIKE '%:ESTACAS%')
) b
JOIN "cenarios" c ON c."id" = b."cenario_id"
LEFT JOIN "_dias_do_calendario" d ON d."ano" = c."ano" AND d."mes" = b."mes"
LEFT JOIN "cenarios_premissas" j
  ON j."cenario_id" = b."cenario_id" AND j."unidade" = b."unidade" AND j."venda" = b."venda" AND j."chave" = 'DIAS_UTEIS' AND j."mes" = b."mes";

-- 1. Outros: o Volume no Mês = a Demanda Diária × os dias úteis.
INSERT INTO "cenarios_premissas" ("cenario_id", "unidade", "venda", "chave", "mes", "valor")
SELECT p."cenario_id", p."unidade", p."venda", 'VOLUME:OUTROS', p."mes", p."valor" * d."dias"
FROM "cenarios_premissas" p
JOIN "_convertidos" x ON x."id" = p."cenario_id" AND x."outros"
JOIN "_dias" d ON d."cenario_id" = p."cenario_id" AND d."unidade" = p."unidade" AND d."venda" = p."venda" AND d."mes" = p."mes"
WHERE p."unidade" = 3 AND p."chave" = 'DEMANDA:OUTROS' AND p."mes" BETWEEN 1 AND 12
ON CONFLICT ("cenario_id", "unidade", "venda", "chave", "mes") DO UPDATE SET "valor" = EXCLUDED."valor";

-- 2. Estacas: as bases de cada mês, pelas premissas de antes (como o cálculo de antes: a produção = as pistas por dia × os dias
-- úteis × o m³ por pista; sem a Expedição Diária gravada no mês, a expedição é a produção e o frete fica sem base).
CREATE TEMP TABLE "_estacas" AS
SELECT d."cenario_id", d."venda", d."mes",
  COALESCE(dem."valor", 0) * d."dias" * COALESCE(pis."valor", 0) AS "producao",
  CASE WHEN exp."valor" IS NULL THEN 0 ELSE exp."valor" * d."dias" END AS "frete",
  CASE WHEN exp."valor" IS NULL THEN 0 ELSE COALESCE(dem."valor", 0) * d."dias" * COALESCE(pis."valor", 0) - exp."valor" * d."dias" END AS "estoque"
FROM "_dias" d
LEFT JOIN "cenarios_premissas" dem ON dem."cenario_id" = d."cenario_id" AND dem."unidade" = 2 AND dem."venda" = d."venda" AND dem."chave" = 'DEMANDA:ESTACAS' AND dem."mes" = d."mes"
LEFT JOIN "cenarios_premissas" pis ON pis."cenario_id" = d."cenario_id" AND pis."unidade" = 2 AND pis."venda" = d."venda" AND pis."chave" = 'M3_PISTA:ESTACAS' AND pis."mes" = d."mes"
LEFT JOIN "cenarios_premissas" exp ON exp."cenario_id" = d."cenario_id" AND exp."unidade" = 2 AND exp."venda" = d."venda" AND exp."chave" = 'EXPEDICAO:ESTACAS' AND exp."mes" = d."mes"
WHERE d."unidade" = 2;

-- Os valores por unidade: × a base da conta ÷ 100.
UPDATE "cenarios_premissas" p
SET "valor" = p."valor" * (
  CASE
    WHEN p."chave" IN ('RB:ESTACAS:ROB.RBF.RECEITA_BRUTA_DE_FRETE', 'CUSTO:ESTACAS:DVV.GGV.FRETE_E_DESCARGA') THEN e."frete"
    WHEN p."chave" = 'CUSTO:ESTACAS:CPP.E.VARIACAO_DO_ESTOQUE' THEN e."estoque"
    ELSE e."producao"
  END
) / 100
FROM "_estacas" e
WHERE p."cenario_id" = e."cenario_id" AND p."unidade" = 2 AND p."venda" = e."venda" AND p."mes" = e."mes"
  AND (p."chave" LIKE 'RB:ESTACAS:%' OR p."chave" LIKE 'CUSTO:ESTACAS:%');

-- O Volume no Mês: 100% nos meses com produção, frete ou estoque.
INSERT INTO "cenarios_premissas" ("cenario_id", "unidade", "venda", "chave", "mes", "valor")
SELECT e."cenario_id", 2, e."venda", 'VOLUME:ESTACAS', e."mes", 100
FROM "_estacas" e
WHERE e."producao" <> 0 OR e."frete" <> 0 OR e."estoque" <> 0
ON CONFLICT ("cenario_id", "unidade", "venda", "chave", "mes") DO UPDATE SET "valor" = EXCLUDED."valor";

-- A Média de Referência dos valores por m³ das Estacas, a armadura e a metalurgia delas saem.
DELETE FROM "cenarios_premissas" p
USING "_convertidos" x
WHERE x."id" = p."cenario_id" AND x."estacas" AND p."unidade" = 2
  AND ((p."mes" = 0 AND (p."chave" LIKE 'RB:ESTACAS:%' OR p."chave" LIKE 'CUSTO:ESTACAS:%')) OR p."chave" IN ('ARMADURA:ESTACAS', 'METALURGIA:ESTACAS'));

-- 3. As premissas que saíram das tabelas.
DELETE FROM "cenarios_premissas" p USING "_convertidos" x
WHERE x."id" = p."cenario_id" AND x."outros" AND p."unidade" = 3 AND p."chave" = 'DEMANDA:OUTROS';
DELETE FROM "cenarios_premissas" p USING "_convertidos" x
WHERE x."id" = p."cenario_id" AND x."estacas" AND p."unidade" = 2 AND p."chave" IN ('DEMANDA:ESTACAS', 'M3_PISTA:ESTACAS', 'EXPEDICAO:ESTACAS');

-- A justificativa da Demanda Diária de Outros vai para o Volume no Mês (sem a que ele já tenha).
UPDATE "cenarios_premissas_justificativas" j
SET "chave" = replace(j."chave", '|DEMANDA:OUTROS', '|VOLUME:OUTROS')
FROM "_convertidos" x
WHERE x."id" = j."cenario_id" AND x."outros" AND j."chave" LIKE 'P|3|%|DEMANDA:OUTROS'
  AND NOT EXISTS (
    SELECT 1 FROM "cenarios_premissas_justificativas" y
    WHERE y."cenario_id" = j."cenario_id" AND y."chave" = replace(j."chave", '|DEMANDA:OUTROS', '|VOLUME:OUTROS')
  );

-- A DRE dos cenários convertidos fica pendente de recálculo.
UPDATE "cenarios" c SET "recalculo_premissas" = c."recalculo_premissas" + 1 FROM "_convertidos" x WHERE x."id" = c."id";

DROP TABLE "_estacas";
DROP TABLE "_dias";
DROP TABLE "_convertidos";
DROP TABLE "_dias_do_calendario";
