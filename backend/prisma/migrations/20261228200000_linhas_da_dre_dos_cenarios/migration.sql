-- As Linhas da DRE dos cenários analíticos (28/12/2026, pedido do Adão): as contas desmarcadas em Configurações / Linhas da DRE só se
-- editam nas Premissas por quem criou o cenário e pelo Administrador. Sem a coluna (nulo ou vazio), todas as contas são editáveis.
ALTER TABLE "cenarios" ADD COLUMN "contas_bloqueadas" JSON;

-- A aba Linhas da DRE: os perfis com a aba Cenário das Configurações dos analíticos a recebem, com as mesmas ações.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'cenarios_analiticos_configuracoes.linhas_dre', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'cenarios_analiticos_configuracoes.cenario'
ON CONFLICT DO NOTHING;
