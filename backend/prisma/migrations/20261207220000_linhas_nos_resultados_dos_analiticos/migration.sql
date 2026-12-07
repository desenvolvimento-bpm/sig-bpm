-- A aba Linhas da tela Resultados dos cenários analíticos (07/12/2026, pedido do Adão), depois de Centros de Custo: a DRE de cada
-- linha, da receita à Margem de Contribuição, pelos critérios da aba Linhas de Resultados Empresariais com as premissas e as regras do
-- cenário. Os perfis que leem a aba Centros de Custo da tela recebem a leitura dela.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT c."perfil_id", 'cenarios_analiticos_resultados.linhas', 'LER'
FROM "perfil_permissoes_telas" c
WHERE c."chave" = 'cenarios_analiticos_resultados.centros' AND c."acao" = 'LER'
ON CONFLICT DO NOTHING;
