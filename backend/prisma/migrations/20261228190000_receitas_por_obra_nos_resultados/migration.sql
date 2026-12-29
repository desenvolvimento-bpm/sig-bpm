-- A aba Receitas por Obra sai dos Painéis de Bordo e vai para a tela Resultados (28/12/2026, pedido do Adão): no Fechamento Mensal, os
-- perfis com a tela Resultados (dre) recebem a aba, com as mesmas ações; em Resultados Empresariais, as abas valem com a leitura da tela.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'dre.receitas_obras', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'dre'
ON CONFLICT DO NOTHING;

DELETE FROM "perfil_permissoes_telas" WHERE "chave" IN ('relatorio_painel.receitas_obras', 'totais.receitas_obras');
