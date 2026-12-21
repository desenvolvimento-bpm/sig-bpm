-- A tela Projetos do Acompanhamento da Operação (21/12/2026, pedido do Adão: a Liberação de Projetos de Matriz, Filial e Total, antes de
-- Produção) nos perfis: a leitura em todos os perfis, como as outras três telas do processo (migração 20261218190000).
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."id", 'acompanhamento_projetos', 'LER'::"AcaoPermissao"
FROM "perfis" p
ON CONFLICT DO NOTHING;
