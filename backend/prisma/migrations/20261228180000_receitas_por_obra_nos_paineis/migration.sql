-- A aba Receitas por Obra dos Painéis de Bordo (28/12/2026, pedido do Adão): os perfis com a tela Painel de Bordo de Resultados
-- Empresariais (relatorio_painel) e do Fechamento Mensal (totais) recebem a aba, com as mesmas ações.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'relatorio_painel.receitas_obras', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'relatorio_painel'
ON CONFLICT DO NOTHING;

INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'totais.receitas_obras', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'totais'
ON CONFLICT DO NOTHING;
