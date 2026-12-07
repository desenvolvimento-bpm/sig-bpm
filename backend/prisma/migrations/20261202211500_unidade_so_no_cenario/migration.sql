-- A unidade incluída só no cenário analítico (02/12/2026, pedido do Adão: o botão Nova Unidade da aba Unidades das Configurações):
-- sem a unidade dos Cadastros Gerais (unidade_negocio_id nulo), como o centro de custo e o departamento incluídos só no cenário.
ALTER TABLE "cenarios_unidades" ALTER COLUMN "unidade_negocio_id" DROP NOT NULL;
