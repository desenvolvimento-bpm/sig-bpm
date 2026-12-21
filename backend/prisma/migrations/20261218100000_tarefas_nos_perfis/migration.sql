-- A aba Tarefas (18/12/2026, pedido do Adão: a Correspondência Tarefa × Linha, que era um modal da aba Linhas, numa aba de
-- Cadastros Gerais › Controladoria, depois de Produtos) na matriz dos perfis: quem tem a aba Linhas ganha a nova, com a mesma
-- permissão (a de antes, que o modal seguia).
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'cadastro_controladoria.tarefas', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'cadastro_controladoria.linhas'
ON CONFLICT DO NOTHING;
