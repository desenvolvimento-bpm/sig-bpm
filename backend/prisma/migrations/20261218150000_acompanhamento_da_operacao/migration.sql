-- O Acompanhamento da Operação (18/12/2026, pedido do Adão; Apuração dos Resultados, acima dos Cadastros da Apuração):
-- - os valores de cada dia dos indicadores diários (os volumes do Plannix, consultado todo dia às 4h, e as pistas concretadas digitadas);
-- - a última consulta de cada mês de cada indicador do Plannix (quando deu certo e o erro da que falhou);
-- - a leitura da aba Painel da planilha do Comercial, por ano.
-- As telas (Produção, Serviços e Comercial) entram na matriz dos Perfis sem nenhuma permissão: o Administrador as libera.

-- CreateTable
CREATE TABLE "acompanhamento_dias" (
    "indicador" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "valor" DECIMAL(18,4) NOT NULL,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "atualizado_por_id" TEXT,

    CONSTRAINT "acompanhamento_dias_pkey" PRIMARY KEY ("indicador","data")
);

-- CreateTable
CREATE TABLE "acompanhamento_consultas" (
    "indicador" TEXT NOT NULL,
    "ano_mes" CHAR(7) NOT NULL,
    "consultado_em" TIMESTAMP(3),
    "pecas" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT,
    "erro_em" TIMESTAMP(3),

    CONSTRAINT "acompanhamento_consultas_pkey" PRIMARY KEY ("indicador","ano_mes")
);

-- CreateTable
CREATE TABLE "acompanhamento_comercial" (
    "ano" INTEGER NOT NULL,
    "blocos" JSONB NOT NULL,
    "arquivo_em" TIMESTAMP(3) NOT NULL,
    "lido_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "acompanhamento_comercial_pkey" PRIMARY KEY ("ano")
);
