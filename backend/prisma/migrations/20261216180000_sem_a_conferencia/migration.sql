-- A tela Conferência com a Planilha do Fechamento Mensal sai (16/12/2026, pedido do Adão: não estava mais em uso). As permissões dela
-- saem dos perfis: a da tela (`conferencia`) e as das abas (`conferencia.<aba>`). A tabela conferencias_planilha, com os envios das
-- planilhas, fica como está.
DELETE FROM "perfil_permissoes_telas" WHERE "chave" = 'conferencia' OR "chave" LIKE 'conferencia.%';
