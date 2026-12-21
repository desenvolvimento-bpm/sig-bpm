-- As telas do Acompanhamento da Operação nos perfis (18/12/2026, pedido do Adão: "Nas permissões, libere as três telas para os perfis"):
-- a leitura de Produção, Serviços e Comercial em todos os perfis. A edição da Produção (o Inserir Dados das pistas) fica com quem o
-- Administrador marcar nos Perfis.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."id", t."chave", 'LER'::"AcaoPermissao"
FROM "perfis" p
CROSS JOIN (VALUES ('acompanhamento_producao'), ('acompanhamento_servicos'), ('acompanhamento_comercial')) AS t("chave")
ON CONFLICT DO NOTHING;
