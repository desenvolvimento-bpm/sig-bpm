-- O subtotal dos custos de produção com o nome novo (03/12/2026, pedido do Adão: "mude CUSTOS DE PRODUÇÃO: PRÉ-FABRICADOS (CPP) para
-- CUSTOS DE PRODUÇÃO (CP)"), como o grupo das contas dele já se chama. O código não muda (CPP.CUSTOS_DE_PRODUCAO_PRE_FABRICADOS_CPP):
-- as regras e as importações acham a linha por ele (a descrição de origem). Só troca a descrição de antes (a já renomeada fica).
-- A data em UTC: o banco da produção está em outro fuso, e a coluna não tem fuso.
UPDATE "linhas_dre"
SET "descricao" = 'CUSTOS DE PRODUÇÃO (CP)', "atualizado_em" = (now() AT TIME ZONE 'UTC')
WHERE "codigo" = 'CPP.CUSTOS_DE_PRODUCAO_PRE_FABRICADOS_CPP' AND "descricao" = 'CUSTOS DE PRODUÇÃO: PRÉ-FABRICADOS (CPP)';
