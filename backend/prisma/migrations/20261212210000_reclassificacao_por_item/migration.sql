-- A Reclassificação por Item (12/12/2026, pedido do Adão; Cadastros Gerais › Contábil › Reclassificações por Item): nos movimentos das
-- Contas da DRE de origem, a parte dos itens dos produtos marcados (pelas Requisições (Lista) e pelas Notas Fiscais (Lista) do
-- movimento) vai à Conta da DRE de destino. A classificação grava as partes do movimento na tabela das partes das Redistribuições de
-- Gastos (lancamentos_redistribuidos), que passa a aceitar a parte sem redistribuição (a da reclassificação por item) e sem centro de
-- custo (a de um centro de obra, que não está no cadastro, como no lançamento).

-- AlterTable
ALTER TABLE "lancamentos_contabeis" ADD COLUMN     "reclassificacao_item_id" TEXT;

-- AlterTable
ALTER TABLE "lancamentos_redistribuidos" ADD COLUMN     "reclassificacao_item_id" TEXT,
ALTER COLUMN "redistribuicao_id" DROP NOT NULL,
ALTER COLUMN "centro_custo_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "reclassificacoes_item" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "produtos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "linha_dre_destino_id" TEXT NOT NULL,
    "vigencia_inicio" TIMESTAMP(3) NOT NULL,
    "vigencia_fim" TIMESTAMP(3),
    "motivo" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reclassificacoes_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reclassificacoes_item_contas" (
    "reclassificacao_item_id" TEXT NOT NULL,
    "linha_dre_id" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "reclassificacoes_item_contas_pkey" PRIMARY KEY ("reclassificacao_item_id","linha_dre_id")
);

-- CreateIndex
CREATE INDEX "reclassificacoes_item_contas_linha_dre_id_idx" ON "reclassificacoes_item_contas"("linha_dre_id");

-- AddForeignKey
ALTER TABLE "lancamentos_contabeis" ADD CONSTRAINT "lancamentos_contabeis_reclassificacao_item_id_fkey" FOREIGN KEY ("reclassificacao_item_id") REFERENCES "reclassificacoes_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_item" ADD CONSTRAINT "reclassificacoes_item_linha_dre_destino_id_fkey" FOREIGN KEY ("linha_dre_destino_id") REFERENCES "linhas_dre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_item_contas" ADD CONSTRAINT "reclassificacoes_item_contas_reclassificacao_item_id_fkey" FOREIGN KEY ("reclassificacao_item_id") REFERENCES "reclassificacoes_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reclassificacoes_item_contas" ADD CONSTRAINT "reclassificacoes_item_contas_linha_dre_id_fkey" FOREIGN KEY ("linha_dre_id") REFERENCES "linhas_dre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lancamentos_redistribuidos" ADD CONSTRAINT "lancamentos_redistribuidos_reclassificacao_item_id_fkey" FOREIGN KEY ("reclassificacao_item_id") REFERENCES "reclassificacoes_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- As permissões: a aba Reclassificações por Item da tela Contábil, com a mesma ação da aba Reclassificações por Fornecedor em cada
-- perfil.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'cadastro_contabil.reclassificacoes_item', "acao"
FROM "perfil_permissoes_telas"
WHERE "chave" = 'cadastro_contabil.reclassificacoes_fornecedor'
ON CONFLICT DO NOTHING;
