-- A Reclassificação por Contestação (14/12/2026, pedido do Adão; Cadastros Gerais › Contábil › Reclassificações por Contestação): a ação
-- Criar Reclassificação da tela Validações das Contestações de Gastos grava a regra (o fornecedor, o centro de custo e a conta de
-- resultado antigos e os novos, a vigência), e a classificação de cada competência da vigência a aplica nos movimentos do fornecedor no
-- centro e na conta antigos (marcados em lancamentos_contabeis.reclassificacao_contestacao_id).

-- AlterTable
ALTER TABLE "lancamentos_contabeis" ADD COLUMN     "reclassificacao_contestacao_id" TEXT;

-- CreateTable
CREATE TABLE "reclassificacoes_contestacao" (
    "id" TEXT NOT NULL,
    "contestacao_id" TEXT,
    "fornecedor" TEXT NOT NULL,
    "centro_antigo_id" TEXT NOT NULL,
    "centro_novo_id" TEXT NOT NULL,
    "conta_antiga_id" TEXT NOT NULL,
    "conta_nova_id" TEXT NOT NULL,
    "vigencia_inicio" TIMESTAMP(3) NOT NULL,
    "vigencia_fim" TIMESTAMP(3),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reclassificacoes_contestacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reclassificacoes_contestacao_contestacao_id_idx" ON "reclassificacoes_contestacao"("contestacao_id");

-- AddForeignKey
ALTER TABLE "lancamentos_contabeis" ADD CONSTRAINT "lancamentos_contabeis_reclassificacao_contestacao_id_fkey" FOREIGN KEY ("reclassificacao_contestacao_id") REFERENCES "reclassificacoes_contestacao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_contestacao" ADD CONSTRAINT "reclassificacoes_contestacao_contestacao_id_fkey" FOREIGN KEY ("contestacao_id") REFERENCES "contestacoes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_contestacao" ADD CONSTRAINT "reclassificacoes_contestacao_centro_antigo_id_fkey" FOREIGN KEY ("centro_antigo_id") REFERENCES "centros_custo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_contestacao" ADD CONSTRAINT "reclassificacoes_contestacao_centro_novo_id_fkey" FOREIGN KEY ("centro_novo_id") REFERENCES "centros_custo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_contestacao" ADD CONSTRAINT "reclassificacoes_contestacao_conta_antiga_id_fkey" FOREIGN KEY ("conta_antiga_id") REFERENCES "contas_resultado"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_contestacao" ADD CONSTRAINT "reclassificacoes_contestacao_conta_nova_id_fkey" FOREIGN KEY ("conta_nova_id") REFERENCES "contas_resultado"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- As permissões: a aba Reclassificações por Contestação da tela Contábil, com a mesma ação da aba Reclassificações por Fornecedor em cada
-- perfil.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'cadastro_contabil.reclassificacoes_contestacao', "acao"
FROM "perfil_permissoes_telas"
WHERE "chave" = 'cadastro_contabil.reclassificacoes_fornecedor'
ON CONFLICT DO NOTHING;
