-- Os Atingimentos do FCOL e da MC Acumulados (os GME 8; 14/12/2026, pedido do Adão: "Elaborar melhor estes indicadores (cálculo do
-- sistema significa o quê, exatamente?)"): saem do Cálculo do Sistema (a conta no código) para a Metodologia, que a tela mostra por
-- extenso — o realizado acumulado de janeiro até o mês ÷ o orçado acumulado do mesmo período — e o Acumulado do último mês. A mesma
-- conta de antes: [INDICADOR|id|ACUM] é o acumulado do indicador de origem (Fluxo de Caixa Operacional Líquido, Margem de
-- Contribuição (MC): Total; os dois somam os meses) e [META|id|ACUM], o orçado acumulado dele. Só os que ainda estão no Cálculo do
-- Sistema mudam (quem já os editou fica como está).

UPDATE "indicadores_estrutura"
SET "formula" = '[INDICADOR|7a57a72b-9847-4ce6-821a-623c14282646|ACUM] / [META|7a57a72b-9847-4ce6-821a-623c14282646|ACUM]',
    "modo" = 'ULTIMO',
    "peso" = NULL,
    "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = '0ea5fb27-2ff2-4841-8cec-d61aed350bc3' AND "modo" = 'SISTEMA'
  AND EXISTS (SELECT 1 FROM "indicadores_estrutura" WHERE "id" = '7a57a72b-9847-4ce6-821a-623c14282646');

UPDATE "indicadores_estrutura"
SET "formula" = '[INDICADOR|47028dd4-4f68-4b5d-9a7e-f8ac4fa1b843|ACUM] / [META|47028dd4-4f68-4b5d-9a7e-f8ac4fa1b843|ACUM]',
    "modo" = 'ULTIMO',
    "peso" = NULL,
    "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = '84aa093c-1541-4e9a-97b7-9ba6ef07973d' AND "modo" = 'SISTEMA'
  AND EXISTS (SELECT 1 FROM "indicadores_estrutura" WHERE "id" = '47028dd4-4f68-4b5d-9a7e-f8ac4fa1b843');
