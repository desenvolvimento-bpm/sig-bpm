-- O Contestar no Acompanhamento dos Gastos (21/12/2026, pedido do Adão): a contestação nasce no movimento do RM do mês do
-- acompanhamento, sem competência (o mês ainda não foi importado no Fechamento Mensal); a importação do mês a liga ao lançamento
-- e à competência pela identidade (o religar). Quando o movimento muda de valor ou sai do RM antes disso, ela fica pendente, com a
-- revisão, e o solicitante a confirma ou cancela (Contestações de Gastos › Solicitadas).

-- AlterTable
ALTER TABLE "contestacoes" ALTER COLUMN "competencia_id" DROP NOT NULL,
ADD COLUMN "mes_do_acompanhamento" CHAR(7),
ADD COLUMN "id_movimento" TEXT,
ADD COLUMN "revisao" TEXT,
ADD COLUMN "revisao_em" TIMESTAMP(3),
ADD COLUMN "valor_no_rm" DECIMAL(65,30),
ADD COLUMN "sem_movimento_confirmada_em" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "contestacoes_movimentos" ALTER COLUMN "competencia_id" DROP NOT NULL,
ADD COLUMN "mes_do_acompanhamento" CHAR(7),
ADD COLUMN "id_movimento" TEXT;

-- CreateIndex
CREATE INDEX "contestacoes_mes_do_acompanhamento_idx" ON "contestacoes"("mes_do_acompanhamento");
