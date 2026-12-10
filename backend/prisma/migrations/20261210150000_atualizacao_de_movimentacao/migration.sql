-- A Atualização nas Movimentações (10/12/2026, pedido do Adão).

-- 1. Cadastros Auxiliares › Colaboradores › Movimentações: o Tipo de Movimentação ganha a Atualização (além de Admissão e Demissão).
ALTER TYPE "NaturezaMovimentacao" ADD VALUE 'ATUALIZACAO';

-- 2. Gestão de Colaboradores › Quadro de Lotação › Movimentações: a Atualização guarda o centro de custo, o tipo e o cargo do
-- colaborador antes dela (os do Quadro de Lotação vigente pela matrícula); os novos ficam nas colunas de sempre.
ALTER TABLE "colaboradores_movimentacoes" ADD COLUMN "centro_custo_anterior_id" TEXT,
ADD COLUMN "funcao_anterior_id" TEXT,
ADD COLUMN "vinculo_anterior" "VinculoColaborador";

ALTER TABLE "colaboradores_movimentacoes" ADD CONSTRAINT "colaboradores_movimentacoes_centro_custo_anterior_id_fkey" FOREIGN KEY ("centro_custo_anterior_id") REFERENCES "centros_custo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "colaboradores_movimentacoes" ADD CONSTRAINT "colaboradores_movimentacoes_funcao_anterior_id_fkey" FOREIGN KEY ("funcao_anterior_id") REFERENCES "colaboradores_funcoes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
