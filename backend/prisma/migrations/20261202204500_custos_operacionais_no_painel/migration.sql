-- A aba Custos Operacionais sai da tela Resultados e vai para o Painel de Bordo, depois de Indicadores (02/12/2026, pedido do
-- Adão), em Resultados Empresariais e nos Cenários Sintéticos e Analíticos. Os perfis que liam a aba em Resultados passam a lê-la
-- no Painel de Bordo, com a mesma ação; a aba só vale com a tela lida, e quem ainda não lia o Painel de Bordo recebe a leitura dela
-- (as abas Resultados, Performance e Indicadores do painel continuam com as permissões de cada uma). A chave da aba em Resultados sai.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", t."painel" || '.custos_operacionais', p."acao"
FROM (VALUES ('relatorio_resultados', 'relatorio_painel'), ('cenarios_resultados', 'cenarios_painel'), ('cenarios_analiticos_resultados', 'cenarios_analiticos_painel')) AS t("resultados", "painel")
JOIN "perfil_permissoes_telas" p ON p."chave" = t."resultados" || '.custos_operacionais'
ON CONFLICT DO NOTHING;

INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", t."painel", 'LER'
FROM (VALUES ('relatorio_resultados', 'relatorio_painel'), ('cenarios_resultados', 'cenarios_painel'), ('cenarios_analiticos_resultados', 'cenarios_analiticos_painel')) AS t("resultados", "painel")
JOIN "perfil_permissoes_telas" p ON p."chave" = t."resultados" || '.custos_operacionais' AND p."acao" = 'LER'
ON CONFLICT DO NOTHING;

DELETE FROM "perfil_permissoes_telas"
WHERE "chave" IN ('relatorio_resultados.custos_operacionais', 'cenarios_resultados.custos_operacionais', 'cenarios_analiticos_resultados.custos_operacionais');
