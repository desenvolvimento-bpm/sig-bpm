-- As importações de sistemas externos nos cenários analíticos (30/11/2026, regras do TI): de qual simulação do Resultado Vendido
-- da Ferramenta de Planejamento vieram os valores do Importar Resultados, quem importou e quando, e a linha do Histórico. Só
-- aditiva: uma tabela nova, sem mudar as outras.
CREATE TABLE "cenarios_importacoes_externas" (
    "id" TEXT NOT NULL,
    "cenario_id" TEXT NOT NULL,
    "historico_id" TEXT,
    "sistema" TEXT NOT NULL,
    "simulacao_id" TEXT NOT NULL,
    "simulacao_nome" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "calculado_em" TIMESTAMP(3),
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "valores" INTEGER NOT NULL,
    "abas" TEXT[],
    "usuario_id" TEXT,
    "usuario_nome" TEXT NOT NULL,
    "importado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cenarios_importacoes_externas_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cenarios_importacoes_externas_cenario_id_importado_em_idx" ON "cenarios_importacoes_externas"("cenario_id", "importado_em");
CREATE INDEX "cenarios_importacoes_externas_simulacao_id_ano_idx" ON "cenarios_importacoes_externas"("simulacao_id", "ano");
ALTER TABLE "cenarios_importacoes_externas" ADD CONSTRAINT "cenarios_importacoes_externas_cenario_id_fkey" FOREIGN KEY ("cenario_id") REFERENCES "cenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cenarios_importacoes_externas" ADD CONSTRAINT "cenarios_importacoes_externas_historico_id_fkey" FOREIGN KEY ("historico_id") REFERENCES "cenarios_reajustes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
