-- A Reformulação dos Indicadores (07/12/2026, pedido do Adão; feita na base teste Reformulação dos Indicadores, porta 3500).
--
-- 1. O cadastro dos indicadores ganha o tipo (Resultados, Performance, Eficiência, Operação ou Precificação: uma aba de Cadastros
--    Gerais / Analítico e dos Painéis de Bordo) e o departamento (no lugar do Grupo; nulo, o Consolidado). A ordem passa a valer
--    dentro do tipo e do departamento. Os indicadores se distribuem pelos tipos no script da reformulação
--    (tmp-teste/reformulacao/gravar.mjs), que também leva os itens do antigo cadastro do Painel de Bordo e os Custos Operacionais
--    para os tipos novos.
ALTER TABLE "indicadores_estrutura" ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'OPERACAO';
ALTER TABLE "indicadores_estrutura" ADD COLUMN "departamento_id" TEXT;
ALTER TABLE "indicadores_estrutura" ADD CONSTRAINT "indicadores_estrutura_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "indicadores_estrutura_tipo_departamento_id_ordem_idx" ON "indicadores_estrutura"("tipo", "departamento_id", "ordem");

-- 2. As permissões. Cada aba nova herda a(s) de antes, com a mesma ação; as chaves que saem, saem.

-- Cadastros Gerais / Analítico: as abas Resultados, Performance, Eficiência, Operação e Precificação, no lugar de Painel de Bordo e
-- Indicadores (as cinco de quem tinha Indicadores; Resultados e Performance também de quem tinha Painel de Bordo).
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'cadastro_analitico.' || t, p."acao"
FROM "perfil_permissoes_telas" p, unnest(ARRAY['resultados', 'performance', 'eficiencia', 'operacao', 'precificacao']) AS t
WHERE p."chave" = 'cadastro_analitico.estrutura_indicadores'
ON CONFLICT DO NOTHING;
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'cadastro_analitico.' || t, p."acao"
FROM "perfil_permissoes_telas" p, unnest(ARRAY['resultados', 'performance']) AS t
WHERE p."chave" = 'cadastro_analitico.painel_bordo'
ON CONFLICT DO NOTHING;
DELETE FROM "perfil_permissoes_telas" WHERE "chave" IN ('cadastro_analitico.painel_bordo', 'cadastro_analitico.estrutura_indicadores');

-- Resultados Empresariais / Painel de Bordo: Variações e uma aba por tipo. Eficiência, Operação e Precificação de quem lia os
-- Indicadores; Precificação também de quem lia os Custos Operacionais.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'relatorio_painel.' || t, p."acao"
FROM "perfil_permissoes_telas" p, unnest(ARRAY['eficiencia', 'operacao', 'precificacao']) AS t
WHERE p."chave" = 'relatorio_painel.indicadores'
ON CONFLICT DO NOTHING;
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'relatorio_painel.precificacao', p."acao"
FROM "perfil_permissoes_telas" p
WHERE p."chave" = 'relatorio_painel.custos_operacionais'
ON CONFLICT DO NOTHING;
DELETE FROM "perfil_permissoes_telas" WHERE "chave" IN ('relatorio_painel.indicadores', 'relatorio_painel.custos_operacionais');

-- O Painel de Bordo dos cenários (sintéticos e analíticos): a aba Variações (nova) de quem lia Resultados; Eficiência, Operação e
-- Precificação de quem lia os Indicadores (a chave metas); Precificação também de quem lia os Custos Operacionais.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", split_part(p."chave", '.', 1) || '.variacoes', p."acao"
FROM "perfil_permissoes_telas" p
WHERE p."chave" IN ('cenarios_painel.resultados', 'cenarios_analiticos_painel.resultados')
ON CONFLICT DO NOTHING;
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", split_part(p."chave", '.', 1) || '.' || t, p."acao"
FROM "perfil_permissoes_telas" p, unnest(ARRAY['eficiencia', 'operacao', 'precificacao']) AS t
WHERE p."chave" IN ('cenarios_painel.metas', 'cenarios_analiticos_painel.metas')
ON CONFLICT DO NOTHING;
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", split_part(p."chave", '.', 1) || '.precificacao', p."acao"
FROM "perfil_permissoes_telas" p
WHERE p."chave" IN ('cenarios_painel.custos_operacionais', 'cenarios_analiticos_painel.custos_operacionais')
ON CONFLICT DO NOTHING;
DELETE FROM "perfil_permissoes_telas"
WHERE "chave" IN ('cenarios_painel.metas', 'cenarios_analiticos_painel.metas', 'cenarios_painel.custos_operacionais', 'cenarios_analiticos_painel.custos_operacionais');

-- Fechamento Mensal: a tela Totais vira o Painel de Bordo (a chave totais continua), com Variações e uma aba por tipo, de quem lia
-- os Indicadores dela; os Rateios vão para a tela Resultados (dre.rateios) e a etapa Linhas vira a aba Linhas de Resultados
-- (dre.linhas), com a mesma ação. Quem lia os Rateios ou as Linhas sem ler a tela Resultados passa a lê-la (só com essas abas).
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'totais.' || t, p."acao"
FROM "perfil_permissoes_telas" p, unnest(ARRAY['variacoes', 'resultados', 'performance', 'eficiencia', 'operacao', 'precificacao']) AS t
WHERE p."chave" = 'totais.indicadores'
ON CONFLICT DO NOTHING;
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'dre.rateios', p."acao" FROM "perfil_permissoes_telas" p WHERE p."chave" = 'totais.rateios'
ON CONFLICT DO NOTHING;
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'dre.linhas', p."acao" FROM "perfil_permissoes_telas" p WHERE p."chave" = 'linhas_mes'
ON CONFLICT DO NOTHING;
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT DISTINCT p."perfil_id", 'dre', 'LER'::"AcaoPermissao"
FROM "perfil_permissoes_telas" p
WHERE p."chave" IN ('totais.rateios', 'linhas_mes')
ON CONFLICT DO NOTHING;
DELETE FROM "perfil_permissoes_telas" WHERE "chave" IN ('totais.indicadores', 'totais.rateios', 'linhas_mes');

-- Realizado por Obra: a tela Painel de Bordo (nova, depois de Resultados), de quem lê os Resultados, com a mesma ação.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'realizado_obra_painel', p."acao" FROM "perfil_permissoes_telas" p WHERE p."chave" = 'realizado_obra_resultados'
ON CONFLICT DO NOTHING;
