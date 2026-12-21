-- A regra da chave Logística em cada exercício (20/12/2026, base teste 3600): Paramétrico, ativa, com os destinos Expedição: Matriz e
-- Expedição: Filial das Listas Operacionais (o volume expedido do pré-fabricado no mês, em m³). Como as das outras chaves, os itens
-- ficam em regras_rateio; sem a regra ativa de uma chave, as competências do exercício não se abrem nem se fecham.
INSERT INTO "rateios" ("id", "nome", "balde", "ativo", "ordem", "atualizado_em", "escopo", "tipo", "chave", "exercicio")
SELECT gen_random_uuid()::text, 'Logística', 'LOGISTICA', true,
       (SELECT COALESCE(MAX(r2."ordem"), 0) + 1 FROM "rateios" r2 WHERE r2."exercicio" = e."ano"),
       CURRENT_TIMESTAMP, 'GERAL', 'PARAMETRICO', 'LOGISTICA', e."ano"
FROM "exercicios" e
WHERE NOT EXISTS (SELECT 1 FROM "rateios" r WHERE r."exercicio" = e."ano" AND r."chave" = 'LOGISTICA');

INSERT INTO "regras_rateio" ("id", "chave", "destino", "unidade_destino_id", "rotulo", "base_fisica", "origem_do_volume", "percentual_fixo", "ordem", "atualizado_em", "rateio_id", "exercicio")
SELECT gen_random_uuid()::text, 'LOGISTICA', d."destino"::"DestinoRateio", u."id", d."rotulo", 'M3', d."origem", NULL,
       (SELECT COALESCE(MAX(x."ordem"), 0) FROM "regras_rateio" x WHERE x."exercicio" = r."exercicio") + d."k",
       CURRENT_TIMESTAMP, r."id", r."exercicio"
FROM "rateios" r
CROSS JOIN (VALUES ('MATRIZ', 1, '(S) Expedição: Matriz', 'EXPEDICAO_MATRIZ', 1),
                   ('FILIAL', 2, '(S) Expedição: Filial', 'EXPEDICAO_FILIAL', 2)) AS d("destino", "codigo", "rotulo", "origem", "k")
JOIN "unidades_negocio" u ON u."codigo" = d."codigo" AND u."exercicio" = r."exercicio"
WHERE r."chave" = 'LOGISTICA' AND r."escopo" = 'GERAL'
  AND NOT EXISTS (SELECT 1 FROM "regras_rateio" x WHERE x."rateio_id" = r."id");
