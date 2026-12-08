-- A Matrícula e a Reposição na Gestão de Colaboradores (08/12/2026, pedido do Adão).

-- 1. Cadastros Auxiliares › Colaboradores › Lançamento Inicial: a Matrícula do colaborador (inteiro, opcional; os registros de
-- antes ficam sem ela).
ALTER TABLE "colaboradores_carga_inicial" ADD COLUMN "matricula" INTEGER;

-- 2. Gestão de Colaboradores › Quadro de Lotação › Movimentações: a Reposição (Sim ou Não, em qualquer tipo de movimentação), a
-- Matrícula (inteiro, opcional) e, nos desligamentos, a Data de Admissão. As movimentações de antes ficam sem elas.
ALTER TABLE "colaboradores_movimentacoes" ADD COLUMN "reposicao" BOOLEAN;
ALTER TABLE "colaboradores_movimentacoes" ADD COLUMN "matricula" INTEGER;
ALTER TABLE "colaboradores_movimentacoes" ADD COLUMN "data_admissao" DATE;
