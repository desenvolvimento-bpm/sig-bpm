-- Os três indicadores dos custos de produção com a sigla nova (07/12/2026, pedido do Adão: "Custos de Produção: Matriz/Filial/Total
-- (CPP)" passam a "(CP)", como o subtotal CUSTOS DE PRODUÇÃO (CP)). Os valores, as metas, os cenários, as fórmulas e os cards citam os
-- indicadores pelo ID (25/11/2026), e as regras do código, pelo nome original (indicadoresDoSistema.ts): só o nome do cadastro muda,
-- como na troca pela tela. Só troca o nome de antes, e só quando o nome novo não é de outro indicador (o nome é único).
-- A data em UTC: o banco da produção está em outro fuso, e a coluna não tem fuso.
UPDATE "indicadores_estrutura" AS i
SET "nome" = replace(i."nome", '(CPP)', '(CP)'), "atualizado_em" = (now() AT TIME ZONE 'UTC')
WHERE i."nome" IN ('Custos de Produção: Matriz (CPP)', 'Custos de Produção: Filial (CPP)', 'Custos de Produção: Total (CPP)')
  AND NOT EXISTS (SELECT 1 FROM "indicadores_estrutura" AS o WHERE o."nome" = replace(i."nome", '(CPP)', '(CP)'));
