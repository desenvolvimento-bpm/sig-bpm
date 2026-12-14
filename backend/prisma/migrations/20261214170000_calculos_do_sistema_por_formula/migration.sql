-- Os outros 5 indicadores do Cálculo do Sistema na Metodologia (14/12/2026, pedido do Adão, depois dos Atingimentos da migração
-- 20261214160000), como em 23/10/2026 (a Reformulação dos Indicadores, de 07/12/2026, os recriou no Cálculo do Sistema). A mesma conta:
-- - Eficiência da Operação: MO Direta, Indireta e Geral Total: no mês, (a Receita Líquida do Pré-Fabricado da Matriz + a da Filial) ÷ o
--   Quadro de Lotação do total ÷ 1.000; o acumulado pela Fórmula do Acumulado: (a Eficiência da Matriz × a Receita Operacional Líquida:
--   Matriz + a da Filial × a da Filial) ÷ (as duas receitas), tudo no Acumulado no Ano — a média das eficiências da Matriz e da Filial
--   ponderada pela receita, como o cálculo do sistema;
-- - Média Móvel da Demanda Gerada: Demanda (Vol.): Total (Fabricação) ÷ Meta: Produção (Vol.): Total, média ponderada pela Venda: Total;
-- - Média Móvel da Demanda Expedida: Expedição (Vol.): Total ÷ Meta: Produção (Vol.): Total, média ponderada pela expedição.
-- Só os que ainda estão no Cálculo do Sistema e com os indicadores citados no cadastro.

-- Eficiência da Operação: MO Direta Total
UPDATE "indicadores_estrutura"
SET "formula" = '([DRE|1|ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO] + [DRE|2|ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO]) / [INDICADOR|291f313d-afbe-4163-ab62-490345cd9279] / 1000',
    "modo" = 'FORMULA',
    "peso" = '([INDICADOR|df0ef8ba-7437-4550-ab64-dc70972dacd5|ACUM] * [INDICADOR|2d0e9d42-0259-4423-8c14-28e4b1b0af9b|ACUM] + [INDICADOR|5f87f185-3213-4026-9913-adc326fecf2f|ACUM] * [INDICADOR|d7284a31-2661-48a1-b4e7-94c77ebf6153|ACUM]) / ([INDICADOR|2d0e9d42-0259-4423-8c14-28e4b1b0af9b|ACUM] + [INDICADOR|d7284a31-2661-48a1-b4e7-94c77ebf6153|ACUM])',
    "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = 'ff2f3d69-9dcc-4b24-8788-19f6805626f9' AND "modo" = 'SISTEMA'
  AND (SELECT count(*) FROM "indicadores_estrutura" WHERE "id" IN ('291f313d-afbe-4163-ab62-490345cd9279', 'df0ef8ba-7437-4550-ab64-dc70972dacd5', '5f87f185-3213-4026-9913-adc326fecf2f', '2d0e9d42-0259-4423-8c14-28e4b1b0af9b', 'd7284a31-2661-48a1-b4e7-94c77ebf6153')) = 5;

-- Eficiência da Operação: MO Indireta Total
UPDATE "indicadores_estrutura"
SET "formula" = '([DRE|1|ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO] + [DRE|2|ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO]) / [INDICADOR|4c294aa9-0933-4e18-b56a-1852ae80a9ef] / 1000',
    "modo" = 'FORMULA',
    "peso" = '([INDICADOR|f7baf57e-cbd3-4f74-b5a1-e96705a0528a|ACUM] * [INDICADOR|2d0e9d42-0259-4423-8c14-28e4b1b0af9b|ACUM] + [INDICADOR|c34c11c1-68ef-4f58-8bc9-46a243a67aaf|ACUM] * [INDICADOR|d7284a31-2661-48a1-b4e7-94c77ebf6153|ACUM]) / ([INDICADOR|2d0e9d42-0259-4423-8c14-28e4b1b0af9b|ACUM] + [INDICADOR|d7284a31-2661-48a1-b4e7-94c77ebf6153|ACUM])',
    "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = '78259c21-81c6-4502-a8de-cd1d59d3631d' AND "modo" = 'SISTEMA'
  AND (SELECT count(*) FROM "indicadores_estrutura" WHERE "id" IN ('4c294aa9-0933-4e18-b56a-1852ae80a9ef', 'f7baf57e-cbd3-4f74-b5a1-e96705a0528a', 'c34c11c1-68ef-4f58-8bc9-46a243a67aaf', '2d0e9d42-0259-4423-8c14-28e4b1b0af9b', 'd7284a31-2661-48a1-b4e7-94c77ebf6153')) = 5;

-- Eficiência da Operação: MO Geral Total
UPDATE "indicadores_estrutura"
SET "formula" = '([DRE|1|ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO] + [DRE|2|ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO]) / [INDICADOR|fb948998-8425-455c-ad27-bd7bad269d41] / 1000',
    "modo" = 'FORMULA',
    "peso" = '([INDICADOR|8c9ec898-f4d1-495d-a40b-9a1c4f580cec|ACUM] * [INDICADOR|2d0e9d42-0259-4423-8c14-28e4b1b0af9b|ACUM] + [INDICADOR|c5404bcc-0a74-4c7e-802c-8fe86193a9bc|ACUM] * [INDICADOR|d7284a31-2661-48a1-b4e7-94c77ebf6153|ACUM]) / ([INDICADOR|2d0e9d42-0259-4423-8c14-28e4b1b0af9b|ACUM] + [INDICADOR|d7284a31-2661-48a1-b4e7-94c77ebf6153|ACUM])',
    "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = '502e520c-ac1d-4cbf-8022-25b50b18bab8' AND "modo" = 'SISTEMA'
  AND (SELECT count(*) FROM "indicadores_estrutura" WHERE "id" IN ('fb948998-8425-455c-ad27-bd7bad269d41', '8c9ec898-f4d1-495d-a40b-9a1c4f580cec', 'c5404bcc-0a74-4c7e-802c-8fe86193a9bc', '2d0e9d42-0259-4423-8c14-28e4b1b0af9b', 'd7284a31-2661-48a1-b4e7-94c77ebf6153')) = 5;

-- Média Móvel da Demanda Gerada
UPDATE "indicadores_estrutura"
SET "formula" = '[INDICADOR|7e88050f-d2ff-49ae-9229-9c4e1c270b81] / [META|6752e1dd-5af4-44b2-b93f-5a7905a086de]',
    "modo" = 'MEDIA_PONDERADA',
    "peso" = '[INDICADOR|377ac419-c535-4bd0-9057-ab939dba584a]',
    "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = '24057f9d-b408-4a7b-850f-87f655dced2b' AND "modo" = 'SISTEMA'
  AND (SELECT count(*) FROM "indicadores_estrutura" WHERE "id" IN ('7e88050f-d2ff-49ae-9229-9c4e1c270b81', '6752e1dd-5af4-44b2-b93f-5a7905a086de', '377ac419-c535-4bd0-9057-ab939dba584a')) = 3;

-- Média Móvel da Demanda Expedida
UPDATE "indicadores_estrutura"
SET "formula" = '[INDICADOR|2ffdad23-227f-4011-85f2-11c3f19169a0] / [META|6752e1dd-5af4-44b2-b93f-5a7905a086de]',
    "modo" = 'MEDIA_PONDERADA',
    "peso" = '[INDICADOR|2ffdad23-227f-4011-85f2-11c3f19169a0]',
    "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = '1dbff0e2-1186-4a7a-b671-54715d3088ee' AND "modo" = 'SISTEMA'
  AND (SELECT count(*) FROM "indicadores_estrutura" WHERE "id" IN ('2ffdad23-227f-4011-85f2-11c3f19169a0', '6752e1dd-5af4-44b2-b93f-5a7905a086de')) = 2;
