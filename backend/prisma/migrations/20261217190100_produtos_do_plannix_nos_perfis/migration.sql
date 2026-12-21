-- A aba Produtos (17/12/2026, pedido do Adão: Cadastros Gerais › Controladoria › Produtos, depois das Linhas) na matriz dos perfis:
-- quem tem a aba Linhas ganha a nova, com a mesma permissão (como os Rateios sem Tarefa, em 02/12/2026).
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'cadastro_controladoria.produtos', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'cadastro_controladoria.linhas'
ON CONFLICT DO NOTHING;
