-- O Acompanhamento dos Gastos nos perfis (21/12/2026): a tela é uma cópia das abas Departamentos e Centros de Custo dos Resultados
-- Empresariais, com os gastos do mês buscados no RM. Os perfis que leem a tela Resultados dos Resultados Empresariais passam a ler a
-- tela Acompanhamento dos Gastos (com as duas abas, pela leitura da tela); o recorte de cada usuário vale como nos Resultados.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'acompanhamento_gastos', 'LER'::"AcaoPermissao"
FROM "perfil_permissoes_telas" p
WHERE p."chave" = 'relatorio_resultados'
ON CONFLICT DO NOTHING;
