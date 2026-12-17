-- A aba Estornos de Impostos das Listas Operacionais (16/12/2026, pedido do Adão): o ICMS, o PIS e o COFINS creditados nas notas de
-- entrada do mês, buscados no TOTVS RM por unidade e conta contábil; o percentual de aproveitamento digitado por unidade e imposto; e o
-- De>Para de cada conta do RM para uma conta dos Créditos de Impostos (ou Fora dos Créditos), com a marcação Sem Estorno das contas
-- cujo crédito fica inteiro. Os valores finais vão para a tabela creditos_impostos.

-- CreateEnum
CREATE TYPE "ImpostoCreditado" AS ENUM ('ICMS', 'PIS', 'COFINS');

-- CreateTable
CREATE TABLE "estornos_impostos_contas" (
    "id" TEXT NOT NULL,
    "competencia_id" TEXT NOT NULL,
    "importacao_id" TEXT NOT NULL,
    "unidade" INTEGER NOT NULL,
    "conta_rm" TEXT NOT NULL,
    "descricao" TEXT,
    "icms" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "pis" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "cofins" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "itens" INTEGER NOT NULL DEFAULT 0,
    "linha_dre_id" TEXT,
    "fora" BOOLEAN NOT NULL DEFAULT false,
    "sem_estorno" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "estornos_impostos_contas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estornos_impostos_aproveitamentos" (
    "competencia_id" TEXT NOT NULL,
    "unidade" INTEGER NOT NULL,
    "imposto" "ImpostoCreditado" NOT NULL,
    "percentual" DECIMAL(65,30) NOT NULL,
    "alterado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estornos_impostos_aproveitamentos_pkey" PRIMARY KEY ("competencia_id","unidade","imposto")
);

-- CreateTable
CREATE TABLE "estornos_impostos_de_para" (
    "conta_rm" TEXT NOT NULL,
    "linha_dre_id" TEXT,
    "fora" BOOLEAN NOT NULL DEFAULT false,
    "sem_estorno" BOOLEAN NOT NULL DEFAULT false,
    "alterado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estornos_impostos_de_para_pkey" PRIMARY KEY ("conta_rm")
);

-- CreateIndex
CREATE INDEX "estornos_impostos_contas_importacao_id_idx" ON "estornos_impostos_contas"("importacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "estornos_impostos_contas_competencia_id_unidade_conta_rm_key" ON "estornos_impostos_contas"("competencia_id", "unidade", "conta_rm");

-- AddForeignKey
ALTER TABLE "estornos_impostos_contas" ADD CONSTRAINT "estornos_impostos_contas_competencia_id_fkey" FOREIGN KEY ("competencia_id") REFERENCES "competencias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estornos_impostos_contas" ADD CONSTRAINT "estornos_impostos_contas_importacao_id_fkey" FOREIGN KEY ("importacao_id") REFERENCES "importacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estornos_impostos_contas" ADD CONSTRAINT "estornos_impostos_contas_linha_dre_id_fkey" FOREIGN KEY ("linha_dre_id") REFERENCES "linhas_dre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estornos_impostos_aproveitamentos" ADD CONSTRAINT "estornos_impostos_aproveitamentos_competencia_id_fkey" FOREIGN KEY ("competencia_id") REFERENCES "competencias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estornos_impostos_de_para" ADD CONSTRAINT "estornos_impostos_de_para_linha_dre_id_fkey" FOREIGN KEY ("linha_dre_id") REFERENCES "linhas_dre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- O De>Para inicial, como a lista feita à mão em 10/2026 (o arquivo "estornos do mes 102026v2.xlsx" da Contabilidade e a aba Impostos
-- (Lista) do mês): as contas de estoque na conta delas; a 1123 (Materiais Intermediários) nos Acessórios e Ferramentas; a Locação de
-- Equipamentos (45089) nos Equipamentos Locados; os Fretes (50038) no Frete e Descarga; o Graute (122737) e a Devolução de Produtos
-- (2192) fora dos créditos; e as demais contas do arquivo (energia, combustíveis, gás natural, acessórios de fabricação, luvas, material
-- de consumo, manutenção, vigilância e outros custos) na Manutenção do Maquinário. Os Fretes ficam Sem Estorno: no arquivo, a linha
-- "Fretes - Exclusivo Não Cumulativo" não tem % de estorno em nenhum imposto. A conta da DRE vem pelo código, o primeiro que a
-- Estrutura tiver ativo (a Manutenção e a Locação do CP estão nos Gastos Gerais Variáveis ou nos Indiretos). Uma conta cujo destino a
-- Estrutura não tem fica de fora (sem De>Para), para o usuário escolher na aba.
WITH "lista" ("conta_rm", "codigos") AS (
    VALUES
        ('1165', ARRAY['CPP.MP.ACO_CA_E_CP']),
        ('1194', ARRAY['CPP.MP.CIMENTO']),
        ('1101', ARRAY['CPP.MP.AGREGADOS']),
        ('122721', ARRAY['CPP.MP.MATERIAIS_APLICADOS']),
        ('122743', ARRAY['CPP.MP.INSERTOS_METALICOS_E_FERRAGENS']),
        ('1123', ARRAY['CPP.GGV.ACESSORIOS_E_FERRAMENTAS']),
        ('45089', ARRAY['CPP.GGV.EQUIPAMENTOS_LOCADOS', 'CPP.GGI.EQUIPAMENTOS_LOCADOS']),
        ('50038', ARRAY['DVV.GGV.FRETE_E_DESCARGA']),
        ('122737', NULL),
        ('2192', NULL),
        ('1152', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('4044', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('4051', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('4067', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('5115', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('45758', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('50370', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('111113', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('114005', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('968054', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('45050', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('4481', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('111432', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('968058', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('45095', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('122789', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('968018', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('36162', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('44753', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('1130', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('4423', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('4593', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('111120', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('45741', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('45103', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('4624', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('111171', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO']),
        ('45178', ARRAY['CPP.GGV.MANUTENCAO_DO_MAQUINARIO', 'CPP.GGI.MANUTENCAO_DO_MAQUINARIO'])
),
"destinos" AS (
    SELECT "lista"."conta_rm", "lista"."codigos",
        (SELECT "l"."id" FROM "linhas_dre" "l"
          WHERE "l"."ativo" AND "l"."codigo" = ANY ("lista"."codigos")
          ORDER BY array_position("lista"."codigos", "l"."codigo") LIMIT 1) AS "linha_dre_id"
    FROM "lista"
)
INSERT INTO "estornos_impostos_de_para" ("conta_rm", "linha_dre_id", "fora", "sem_estorno")
SELECT "conta_rm", "linha_dre_id", "codigos" IS NULL, "conta_rm" = '50038' FROM "destinos"
WHERE "codigos" IS NULL OR "linha_dre_id" IS NOT NULL;
