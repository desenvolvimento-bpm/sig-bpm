-- O Saldo do Estoque do mês pelo TOTVS RM (15/12/2026, pedido do Adão, Fase 2 do SIG): a posição das peças acabadas no último dia
-- do mês (a ficha físico-financeira, sentença BPM.CONTR.015.1), com o volume e o valor de custo do RM, por obra e linha. É uma
-- importação do Fechamento Mensal; com ela em vigor, o saldo de estoque da competência é o do RM, e não o calculado pela produção
-- menos a expedição.

-- AlterEnum
ALTER TYPE "TipoImportacao" ADD VALUE 'ESTOQUE';
