-- A tela Premissas do Realizado por Obra, depois de Resultados (07/12/2026, pedido do Adão): as abas Rateios por Linha (o que cada linha
-- divide entre as obras) e Créditos e Estornos (antes, a aba Impostos de Resultados Empresariais › Resultados). Os perfis que leem a tela
-- Resultados do Realizado por Obra passam a ler as Premissas, com a mesma ação; as abas valem com a tela. A chave da aba Impostos de
-- Resultados Empresariais sai.
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'realizado_obra_premissas', p."acao"
FROM "perfil_permissoes_telas" p
WHERE p."chave" = 'realizado_obra_resultados'
ON CONFLICT DO NOTHING;

DELETE FROM "perfil_permissoes_telas" WHERE "chave" = 'relatorio_resultados.impostos';

-- A parte de cada origem das linhas que foi direto à obra (a tarefa de um centro de obra), fora do rateio da linha entre as obras: o
-- extrato da aba Rateios por Linha. Nula nas origens gravadas antes (o extrato as separa pelo centro do balancete).
ALTER TABLE "resultados_linhas_origens" ADD COLUMN "na_obra" BOOLEAN;
