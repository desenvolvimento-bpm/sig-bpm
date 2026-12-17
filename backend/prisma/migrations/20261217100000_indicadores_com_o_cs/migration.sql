-- As linhas do CS nas fórmulas dos indicadores (17/12/2026, pedido do Adão: "agrupe as linhas de CSM e CSC em linhas de CS, como nos
-- DREs"; o montador das fórmulas de Cadastros Gerais / Analítico só oferece as linhas do CS, a soma das do CSM e do CSC com a mesma
-- atribuição e descrição). Só dados: nenhuma tabela ou coluna muda.
--
-- Nos itens [DRE|u|…], [DREL|linha|…] e [DREC|agrupamento|…] da Metodologia, do Peso da Média (ou da Fórmula do Acumulado) e do
-- Percentual sob o Valor, em todos os exercícios:
-- 1) a soma das duas linhas de origem entre parênteses ou como a fórmula inteira ([…|CSM.X] + […|CSC.X], nas duas ordens; e os dois
--    totais) vira o item do CS, sem mudar o valor (os indicadores "de Serviços", que já somavam o CSM e o CSC);
-- 2) as demais linhas do CSM e do CSC passam à do CS: o valor passa a ter a outra parte (os indicadores de Montagem e de
--    Complementares; a lista está no PENDENCIAS.md, para o Adão corrigir).
-- A data em UTC: o banco da produção está em outro fuso, e a coluna não tem fuso.

CREATE FUNCTION pg_temp.com_o_cs(f text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(f,
    -- Os totais dos dois departamentos com o fim do total do CS (CSM.CUSTOS_DE_SERVICOS_CS e CSC.CUSTOS_DE_SERVICOS_CS), para a soma
    -- dos dois se juntar como a das demais linhas;
    '(\[(?:DRE\|[0-7]|DREL\|[^]|]+|DREC\|[^]|]+)\|CSM\.)CUSTOS_DE_SERVICOS_MONTAGEM_CSM\]', '\1CUSTOS_DE_SERVICOS_CS]', 'g'),
    '(\[(?:DRE\|[0-7]|DREL\|[^]|]+|DREC\|[^]|]+)\|CSC\.)CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC\]', '\1CUSTOS_DE_SERVICOS_CS]', 'g'),
    -- 1) as somas das duas de origem, nas duas ordens: entre parênteses...
    '\(\s*\[(DRE\|[0-7]|DREL\|[^]|]+|DREC\|[^]|]+)\|CSM\.([^]]+)\]\s*\+\s*\[\1\|CSC\.\2\]\s*\)', '([\1|CS.\2])', 'g'),
    '\(\s*\[(DRE\|[0-7]|DREL\|[^]|]+|DREC\|[^]|]+)\|CSC\.([^]]+)\]\s*\+\s*\[\1\|CSM\.\2\]\s*\)', '([\1|CS.\2])', 'g'),
    -- ...ou como a fórmula inteira;
    '^\s*\[(DRE\|[0-7]|DREL\|[^]|]+|DREC\|[^]|]+)\|CSM\.([^]]+)\]\s*\+\s*\[\1\|CSC\.\2\]\s*$', '[\1|CS.\2]'),
    '^\s*\[(DRE\|[0-7]|DREL\|[^]|]+|DREC\|[^]|]+)\|CSC\.([^]]+)\]\s*\+\s*\[\1\|CSM\.\2\]\s*$', '[\1|CS.\2]'),
    -- 2) as demais linhas do CSM e do CSC: a do CS com a mesma atribuição e descrição (os totais, o total do CS).
    '(\[(?:DRE\|[0-7]|DREL\|[^]|]+|DREC\|[^]|]+)\|)CS[MC]\.', '\1CS.', 'g')
$$;

UPDATE "indicadores_estrutura"
SET "formula" = pg_temp.com_o_cs("formula"),
    "peso" = pg_temp.com_o_cs("peso"),
    "percentual" = pg_temp.com_o_cs("percentual"),
    "atualizado_em" = (now() AT TIME ZONE 'UTC')
WHERE coalesce("formula", '') ~ '\|CS[MC]\.' OR coalesce("peso", '') ~ '\|CS[MC]\.' OR coalesce("percentual", '') ~ '\|CS[MC]\.';
