-- O Acompanhamento dos Gastos (21/12/2026, pedido do Adão; Apuração dos Resultados, depois do Acompanhamento da Operação): os gastos do
-- mês buscados no RM toda manhã (o Cubo Contábil, dia a dia), numa base própria, fora do Fechamento Mensal:
-- - a busca de cada mês (a última que deu certo e o erro da última que falhou);
-- - os movimentos do mês, classificados pelas mesmas regras do Fechamento Mensal (competencia_id = "acompanhamento-dos-gastos:aaaa-mm");
-- - as partes dos movimentos (a redistribuição e a Reclassificação por Item).

-- CreateTable
CREATE TABLE "acompanhamento_gastos_buscas" (
    "ano_mes" CHAR(7) NOT NULL,
    "buscado_em" TIMESTAMP(3),
    "ate_dia" INTEGER,
    "movimentos" INTEGER NOT NULL DEFAULT 0,
    "lidas" INTEGER NOT NULL DEFAULT 0,
    "fora" JSONB,
    "duracao_ms" INTEGER,
    "erro" TEXT,
    "erro_em" TIMESTAMP(3),

    CONSTRAINT "acompanhamento_gastos_buscas_pkey" PRIMARY KEY ("ano_mes")
);

-- CreateTable
CREATE TABLE "acompanhamento_gastos_movimentos" (
    "id" TEXT NOT NULL,
    "competencia_id" TEXT NOT NULL,
    "filial" INTEGER NOT NULL,
    "centro_custo_id" TEXT,
    "conta_resultado_id" TEXT NOT NULL,
    "valor_movimento" DECIMAL(65,30) NOT NULL,
    "codigo_centro_custo" TEXT,
    "nome_centro_custo" TEXT,
    "cli_forn" TEXT,
    "emissao" TIMESTAMP(3),
    "historico" TEXT,
    "id_movimento" TEXT,
    "conta_adotada_id" TEXT,
    "classificado_em" TIMESTAMP(3),
    "departamento" TEXT,
    "atribuicao" TEXT,
    "linha_dre_id" TEXT,
    "balde" "BaldeAlocacao",
    "alocacao" "TipoAlocacao",
    "etiqueta" TEXT,
    "validacao" "ValidacaoLancamento" NOT NULL DEFAULT 'OK',
    "contestacao_id" TEXT,
    "redistribuicao_id" TEXT,
    "reclassificacao_item_id" TEXT,
    "reclassificacao_contestacao_id" TEXT,

    CONSTRAINT "acompanhamento_gastos_movimentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acompanhamento_gastos_partes" (
    "id" TEXT NOT NULL,
    "competencia_id" TEXT NOT NULL,
    "movimento_id" TEXT NOT NULL,
    "redistribuicao_id" TEXT,
    "reclassificacao_item_id" TEXT,
    "filial" INTEGER NOT NULL,
    "linha_dre_id" TEXT NOT NULL,
    "centro_custo_id" TEXT,
    "percentual" DECIMAL(65,30) NOT NULL,
    "valor_movimento" DECIMAL(65,30) NOT NULL,
    "balde" "BaldeAlocacao",
    "alocacao" "TipoAlocacao" NOT NULL,
    "etiqueta" TEXT NOT NULL,

    CONSTRAINT "acompanhamento_gastos_partes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "acomp_gastos_mov_comp_linha_idx" ON "acompanhamento_gastos_movimentos"("competencia_id", "linha_dre_id");

-- CreateIndex
CREATE INDEX "acomp_gastos_mov_comp_centro_idx" ON "acompanhamento_gastos_movimentos"("competencia_id", "centro_custo_id");

-- CreateIndex
CREATE INDEX "acomp_gastos_partes_comp_linha_idx" ON "acompanhamento_gastos_partes"("competencia_id", "linha_dre_id");

-- CreateIndex
CREATE INDEX "acomp_gastos_partes_movimento_idx" ON "acompanhamento_gastos_partes"("movimento_id");
