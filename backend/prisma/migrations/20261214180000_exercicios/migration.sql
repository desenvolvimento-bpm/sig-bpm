-- Os Exercícios dos Cadastros Gerais (14/12/2026, pedido do Adão: "Em Cadastros Gerais, criar uma tela anterior de Exercícios (como as
-- Competências dos Fechamentos Mensais), e alocar todos os cadastros atuais em 2026. Ao criar um Novo Exercício, deve ser possível abrir
-- com base num anterior (copia todos os cadastros gerais). Isso substitui as vigências dos rateios."):
--
-- * a tabela exercicios, com o 2026;
-- * a coluna exercicio (2026 em tudo o que existe) e a identidade (a mesma linha nos outros exercícios; nula na primeira) nos 14
--   cadastros das telas Contábil, Controladoria e Analítico, com as chaves únicas por exercício;
-- * a coluna exercicio dos cenários (o Exercício Escolhido, decisão do Adão): 2026 em todos;
-- * as Regras de Rateio sem vigência: cada exercício tem a sua regra ativa por chave. A regra que não valia em 2026 (a "Produção 2027",
--   a partir de 01/2027) fica no 2026 inativa (decisão do Adão); quem criar o Exercício 2027 a ativa lá e inativa a "Produção";
-- * a permissão da tela Exercícios, com a mesma ação da tela Controladoria em cada perfil.

-- CreateTable
CREATE TABLE "exercicios" (
    "ano" INTEGER NOT NULL,
    "baseado_em" INTEGER,
    "criado_por" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exercicios_pkey" PRIMARY KEY ("ano")
);

INSERT INTO "exercicios" ("ano", "baseado_em", "criado_por", "criado_em", "atualizado_em") VALUES (2026, NULL, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- As regras que não valiam em nenhum mês de 2026 ficam inativas (antes de a vigência sair).
UPDATE "rateios" SET "ativo" = false, "atualizado_em" = CURRENT_TIMESTAMP
WHERE "ativo" AND ("vigencia_inicio" >= TIMESTAMP '2027-01-01' OR ("vigencia_fim" IS NOT NULL AND "vigencia_fim" < TIMESTAMP '2026-01-01'));

-- Uma linha por destino em cada regra de chave (a chave única nova): sem a vigência, duas linhas do mesmo destino na mesma regra
-- seriam a mesma.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "regras_rateio" GROUP BY "rateio_id", "destino" HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Há regras de rateio com duas linhas do mesmo destino (vigências diferentes na mesma regra): separe-as antes.';
  END IF;
  IF EXISTS (SELECT 1 FROM "regras_rateio" WHERE "rateio_id" IS NULL) THEN
    RAISE EXCEPTION 'Há linhas de regras de rateio sem a regra (rateio_id nulo).';
  END IF;
END $$;

-- DropIndex
DROP INDEX "linhas_tipo_codigo_key";
DROP INDEX "unidades_negocio_codigo_key";
DROP INDEX "centros_custo_codigo_rm_key";
DROP INDEX "contas_resultado_reduzido_key";
DROP INDEX "linhas_dre_codigo_key";
DROP INDEX "regras_rateio_chave_destino_vigencia_inicio_key";
DROP INDEX "indicadores_estrutura_nome_key";
DROP INDEX "reclassificacoes_fornecedor_fornecedor_key";
DROP INDEX "rateios_escopo_nome_key";

-- AlterTable: o exercício (2026 em tudo o que existe) e a identidade.
ALTER TABLE "linhas" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "unidades_negocio" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "departamentos" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "centros_custo" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "contas_resultado" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "linhas_dre" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "regras_rateio" DROP COLUMN "vigencia_fim", DROP COLUMN "vigencia_inicio", ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "indicadores_estrutura" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "reclassificacoes_conta" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "reclassificacoes_fornecedor" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "reclassificacoes_item" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "reclassificacoes_contestacao" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "redistribuicoes_gastos" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;
ALTER TABLE "cenarios" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "rateios" DROP COLUMN "vigencia_fim", DROP COLUMN "vigencia_inicio", ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026, ADD COLUMN "identidade" TEXT;

-- Sem o padrão: o que nasce depois diz o exercício.
ALTER TABLE "linhas" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "unidades_negocio" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "departamentos" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "centros_custo" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "contas_resultado" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "linhas_dre" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "regras_rateio" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "indicadores_estrutura" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "reclassificacoes_conta" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "reclassificacoes_fornecedor" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "reclassificacoes_item" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "reclassificacoes_contestacao" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "redistribuicoes_gastos" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "cenarios" ALTER COLUMN "exercicio" DROP DEFAULT;
ALTER TABLE "rateios" ALTER COLUMN "exercicio" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "linhas_exercicio_tipo_codigo_key" ON "linhas"("exercicio", "tipo", "codigo");
CREATE UNIQUE INDEX "unidades_negocio_exercicio_codigo_key" ON "unidades_negocio"("exercicio", "codigo");
CREATE INDEX "departamentos_exercicio_idx" ON "departamentos"("exercicio");
CREATE UNIQUE INDEX "centros_custo_exercicio_codigo_rm_key" ON "centros_custo"("exercicio", "codigo_rm");
CREATE UNIQUE INDEX "contas_resultado_exercicio_reduzido_key" ON "contas_resultado"("exercicio", "reduzido");
CREATE UNIQUE INDEX "linhas_dre_exercicio_codigo_key" ON "linhas_dre"("exercicio", "codigo");
CREATE INDEX "regras_rateio_exercicio_idx" ON "regras_rateio"("exercicio");
CREATE UNIQUE INDEX "regras_rateio_rateio_id_destino_key" ON "regras_rateio"("rateio_id", "destino");
CREATE UNIQUE INDEX "indicadores_estrutura_exercicio_nome_key" ON "indicadores_estrutura"("exercicio", "nome");
CREATE INDEX "reclassificacoes_conta_exercicio_idx" ON "reclassificacoes_conta"("exercicio");
CREATE UNIQUE INDEX "reclassificacoes_fornecedor_exercicio_fornecedor_key" ON "reclassificacoes_fornecedor"("exercicio", "fornecedor");
CREATE INDEX "reclassificacoes_item_exercicio_idx" ON "reclassificacoes_item"("exercicio");
CREATE INDEX "reclassificacoes_contestacao_exercicio_idx" ON "reclassificacoes_contestacao"("exercicio");
CREATE INDEX "redistribuicoes_gastos_exercicio_idx" ON "redistribuicoes_gastos"("exercicio");
CREATE UNIQUE INDEX "rateios_exercicio_escopo_nome_key" ON "rateios"("exercicio", "escopo", "nome");

-- AddForeignKey
ALTER TABLE "linhas" ADD CONSTRAINT "linhas_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "unidades_negocio" ADD CONSTRAINT "unidades_negocio_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "departamentos" ADD CONSTRAINT "departamentos_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "centros_custo" ADD CONSTRAINT "centros_custo_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "contas_resultado" ADD CONSTRAINT "contas_resultado_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "linhas_dre" ADD CONSTRAINT "linhas_dre_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "regras_rateio" ADD CONSTRAINT "regras_rateio_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "indicadores_estrutura" ADD CONSTRAINT "indicadores_estrutura_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reclassificacoes_conta" ADD CONSTRAINT "reclassificacoes_conta_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reclassificacoes_fornecedor" ADD CONSTRAINT "reclassificacoes_fornecedor_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reclassificacoes_item" ADD CONSTRAINT "reclassificacoes_item_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reclassificacoes_contestacao" ADD CONSTRAINT "reclassificacoes_contestacao_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "redistribuicoes_gastos" ADD CONSTRAINT "redistribuicoes_gastos_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cenarios" ADD CONSTRAINT "cenarios_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rateios" ADD CONSTRAINT "rateios_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A tela Exercícios (a primeira dos Cadastros Gerais): a mesma ação da tela Controladoria em cada perfil.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'cadastro_exercicios', "acao"
FROM "perfil_permissoes_telas"
WHERE "chave" = 'cadastro_controladoria'
ON CONFLICT DO NOTHING;

-- As cópias das Regras de Rateio nos cenários analíticos também saem da vigência: a regra que não valia em nenhum mês do ano do cenário
-- fica inativa nele (nos cenários de 2027, a "Produção" de 01/2026 a 12/2026 fica inativa, e a "Produção 2027" continua ativa). As linhas
-- de uma chave sem a regra (não há desde 02/12/2026) que não valiam no ano do cenário saem.
UPDATE "cenarios_rateios" r SET "ativo" = false, "atualizado_em" = CURRENT_TIMESTAMP
FROM "cenarios" c
WHERE c."id" = r."cenario_id" AND r."ativo"
  AND (r."vigencia_inicio" >= make_timestamp(c."ano" + 1, 1, 1, 0, 0, 0) OR (r."vigencia_fim" IS NOT NULL AND r."vigencia_fim" < make_timestamp(c."ano", 1, 1, 0, 0, 0)));
DELETE FROM "cenarios_regras_rateio" l
USING "cenarios" c
WHERE c."id" = l."cenario_id" AND l."cenario_rateio_id" IS NULL
  AND (l."vigencia_inicio" >= make_timestamp(c."ano" + 1, 1, 1, 0, 0, 0) OR (l."vigencia_fim" IS NOT NULL AND l."vigencia_fim" < make_timestamp(c."ano", 1, 1, 0, 0, 0)));
ALTER TABLE "cenarios_rateios" DROP COLUMN "vigencia_fim", DROP COLUMN "vigencia_inicio";
ALTER TABLE "cenarios_regras_rateio" DROP COLUMN "vigencia_fim", DROP COLUMN "vigencia_inicio";

-- Os indicadores (a aba Analítico) têm o mesmo id em todos os exercícios: a chave primária passa a ser o id e o exercício. Os valores
-- (importados, digitados, as metas e os dos cenários), as fórmulas e os cards citam o indicador pelo id, sem chave estrangeira.
ALTER TABLE "indicadores_estrutura" DROP CONSTRAINT "indicadores_estrutura_pkey";
ALTER TABLE "indicadores_estrutura" ADD CONSTRAINT "indicadores_estrutura_pkey" PRIMARY KEY ("id", "exercicio");

-- As Correspondências das Tarefas (Cadastros Gerais › Controladoria › Linhas › Tarefas) também são do exercício: o das linhas delas.
DROP INDEX "correspondencias_tarefas_tarefa_coluna_key";
ALTER TABLE "correspondencias_tarefas" ADD COLUMN "exercicio" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "correspondencias_tarefas" ALTER COLUMN "exercicio" DROP DEFAULT;
CREATE UNIQUE INDEX "correspondencias_tarefas_exercicio_tarefa_coluna_key" ON "correspondencias_tarefas"("exercicio", "tarefa", "coluna");
ALTER TABLE "correspondencias_tarefas" ADD CONSTRAINT "correspondencias_tarefas_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;
