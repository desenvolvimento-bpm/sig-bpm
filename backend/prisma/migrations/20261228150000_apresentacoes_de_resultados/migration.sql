-- As Apresentações de Resultados (28/12/2026, pedido do Adão: os Relatórios Executivos e os Painéis e Apresentações num processo só).

-- A marca do Relatório Executivo convertido em apresentação (a conversão roda ao subir o servidor: conversaoDosRelatorios.ts).
ALTER TABLE "relatorios_executivos" ADD COLUMN "convertido_em" TIMESTAMP(3);

-- A permissão da tela das apresentações: cada perfil fica com a que tinha nos Relatórios Executivos também nela (a maior das duas).
INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT "perfil_id", 'paineis_de_bordo', "acao" FROM "perfil_permissoes_telas" WHERE "chave" = 'relatorios_executivos'
ON CONFLICT DO NOTHING;

-- Os arquivos dos Arquivos Gerais do processo Relatórios Executivos passam ao das Apresentações de Resultados.
UPDATE "arquivos_gerais" SET "processo" = 'PAINEIS_DE_BORDO' WHERE "processo" = 'RELATORIOS_EXECUTIVOS';
