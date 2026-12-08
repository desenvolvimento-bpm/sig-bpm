-- As Reclassificações em Cadastros Gerais › Contábil (08/12/2026, pedido do Adão): as abas Por Conta e Por Fornecedor da tela
-- Reclassificações dos Cadastros da Apuração passam a ser as abas Reclassificações por Conta e Reclassificações por Fornecedor da
-- tela Contábil, depois de Contas de Resultado. Os endereços (/cadastros/reclassificacoes e /cadastros/reclassificacoes-fornecedor)
-- continuam.

-- 1. O Centro de Custo Reclassificado da reclassificação por conta: o lançamento do centro original na conta original vale no centro
-- reclassificado e na conta reclassificada. As reclassificações de antes ficam com o centro reclassificado igual ao original (nada
-- muda na classificação delas).
ALTER TABLE "reclassificacoes_conta" ADD COLUMN "codigo_centro_custo_destino" TEXT;
UPDATE "reclassificacoes_conta" SET "codigo_centro_custo_destino" = "codigo_centro_custo";
ALTER TABLE "reclassificacoes_conta" ALTER COLUMN "codigo_centro_custo_destino" SET NOT NULL;

-- 2. As permissões. Cada aba nova herda a ação da aba de antes, nos perfis que liam a tela Reclassificações (a aba só valia com a tela
-- lida); esses perfis passam a ler a tela Contábil (a aba marcada dá a leitura da tela, como na matriz dos Perfis). As chaves de antes
-- saem.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT DISTINCT a."perfil_id", 'cadastro_contabil', 'LER'::"AcaoPermissao"
FROM "perfil_permissoes_telas" a
WHERE a."chave" IN ('cadastro_reclassificacoes.por_conta', 'cadastro_reclassificacoes.por_fornecedor')
  AND EXISTS (SELECT 1 FROM "perfil_permissoes_telas" t WHERE t."perfil_id" = a."perfil_id" AND t."chave" = 'cadastro_reclassificacoes')
ON CONFLICT DO NOTHING;

INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT a."perfil_id", 'cadastro_contabil.reclassificacoes_conta', a."acao"
FROM "perfil_permissoes_telas" a
WHERE a."chave" = 'cadastro_reclassificacoes.por_conta'
  AND EXISTS (SELECT 1 FROM "perfil_permissoes_telas" t WHERE t."perfil_id" = a."perfil_id" AND t."chave" = 'cadastro_reclassificacoes')
ON CONFLICT DO NOTHING;

INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT a."perfil_id", 'cadastro_contabil.reclassificacoes_fornecedor', a."acao"
FROM "perfil_permissoes_telas" a
WHERE a."chave" = 'cadastro_reclassificacoes.por_fornecedor'
  AND EXISTS (SELECT 1 FROM "perfil_permissoes_telas" t WHERE t."perfil_id" = a."perfil_id" AND t."chave" = 'cadastro_reclassificacoes')
ON CONFLICT DO NOTHING;

DELETE FROM "perfil_permissoes_telas"
WHERE "chave" IN ('cadastro_reclassificacoes', 'cadastro_reclassificacoes.por_conta', 'cadastro_reclassificacoes.por_fornecedor');
