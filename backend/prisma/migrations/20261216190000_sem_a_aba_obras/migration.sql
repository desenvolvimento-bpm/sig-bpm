-- A aba Obras sai da tela Resultados do Fechamento Mensal (16/12/2026, pedido do Adão: estava em desuso, porque o Realizado por
-- Obra cumpre esse papel). A permissão dela (`dre.obras`) sai dos perfis. As consultas de uma obra do Realizado por Obra (o extrato,
-- as listas e o Cubo Contábil do centro da obra) continuam, pela permissão do Realizado por Obra.
DELETE FROM "perfil_permissoes_telas" WHERE "chave" = 'dre.obras';
