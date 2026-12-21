-- Os Produtos do Plannix (17/12/2026, pedido do Adão: Cadastros Gerais › Controladoria › Produtos, depois das Linhas; "ao invés de
-- deixar regras chumbadas no código, vamos parametrizar em tela"): para cada produto do Plannix, a linha das peças dele em cada Lista
-- Operacional da origem Plannix (Projetos, Produção, Expedição e Montagem); sem a linha, o produto fica fora da lista. Um Cadastro
-- Geral, por exercício.
--
-- A carga inicial reproduz as regras da planilha LISTAS REALIZADO (OPERAÇÃO), conferidas com o Plannix de 08 a 12/2026 e com as abas
-- (Lista) de 2026: os 43 produtos que aparecem nelas, em todos os exercícios, com as linhas de produto do exercício (pelo código). A
-- SAPATA fica sem linha na Produção (decisão do Adão, 17/12/2026: as sapatas in loco fora da Produção).

-- CreateTable
CREATE TABLE "produtos_plannix" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "linha_projeto_id" TEXT,
    "linha_producao_id" TEXT,
    "linha_expedicao_id" TEXT,
    "linha_montagem_id" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "exercicio" INTEGER NOT NULL,

    CONSTRAINT "produtos_plannix_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "produtos_plannix_exercicio_nome_key" ON "produtos_plannix"("exercicio", "nome");

-- AddForeignKey
ALTER TABLE "produtos_plannix" ADD CONSTRAINT "produtos_plannix_linha_projeto_id_fkey" FOREIGN KEY ("linha_projeto_id") REFERENCES "linhas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos_plannix" ADD CONSTRAINT "produtos_plannix_linha_producao_id_fkey" FOREIGN KEY ("linha_producao_id") REFERENCES "linhas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos_plannix" ADD CONSTRAINT "produtos_plannix_linha_expedicao_id_fkey" FOREIGN KEY ("linha_expedicao_id") REFERENCES "linhas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos_plannix" ADD CONSTRAINT "produtos_plannix_linha_montagem_id_fkey" FOREIGN KEY ("linha_montagem_id") REFERENCES "linhas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos_plannix" ADD CONSTRAINT "produtos_plannix_exercicio_fkey" FOREIGN KEY ("exercicio") REFERENCES "exercicios"("ano") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A carga inicial, em cada exercício (a linha pelo código, entre as linhas de produto do exercício).
INSERT INTO "produtos_plannix" ("id", "nome", "linha_projeto_id", "linha_producao_id", "linha_expedicao_id", "linha_montagem_id", "atualizado_em", "exercicio")
SELECT gen_random_uuid()::text, p.nome,
  (SELECT l."id" FROM "linhas" l WHERE l."exercicio" = e."ano" AND l."tipo" = 'PRODUTO' AND l."codigo" = p.projeto),
  (SELECT l."id" FROM "linhas" l WHERE l."exercicio" = e."ano" AND l."tipo" = 'PRODUTO' AND l."codigo" = p.producao),
  (SELECT l."id" FROM "linhas" l WHERE l."exercicio" = e."ano" AND l."tipo" = 'PRODUTO' AND l."codigo" = p.expedicao),
  (SELECT l."id" FROM "linhas" l WHERE l."exercicio" = e."ano" AND l."tipo" = 'PRODUTO' AND l."codigo" = p.montagem),
  CURRENT_TIMESTAMP, e."ano"
FROM "exercicios" e
CROSS JOIN (VALUES
  ('ALPENDRE', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('BASE DE ESCADA ROLANTE', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('BLOCO', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CALHA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CANTONEIRA ACABAMENTO', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CANTONEIRA EMENDA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CINTA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CONTRAVENTO ALPENDRES', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CORRENTE FLEXIVEL', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CORRENTE RIGIDA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('CORTINA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('ESCADA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('ESTACA', 'ESTRUTURA', 'ESTACAS', 'ESTACAS', 'ESTACAS'),
  ('GANCHO PARA CALHA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('INSERTO (CAN)', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('INSERTO (CHP)', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('INSERTO (FE)', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('INSERTO (INS)', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('INSERTO (LV)', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('LAJE', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES'),
  ('LAJE ALVEOLAR', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES'),
  ('LAJE MACIÇA', 'ESTRUTURA', 'ESTRUTURA', 'ALVEOLARES', 'ESTRUTURA'),
  ('NIVELADORA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('PAINEL ALVEOLAR', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES'),
  ('PAINEL ALVEOLAR DE CONTENÇÃO', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES'),
  ('PAINEL MACIÇO', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('PAREDE', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('PERFIL COMPLEMENTO TERÇA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('PERFIL METALICO', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('PILAR', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('PLACA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('SAPATA', 'ESTRUTURA', NULL, 'ESTRUTURA', 'ESTRUTURA'),
  ('SUPORTE DE LAJE', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('SUPORTE METALICO', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('TERÇA TUBULAR', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES', 'ALVEOLARES'),
  ('TERÇAS METALICAS', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('TESOURA METALICA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('VIGA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('VIGA METALICA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('VIGA METALICA FECHAMENTO', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('VIGA VI', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('VIGA VL', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA'),
  ('VIGA VLV', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA', 'ESTRUTURA')
) AS p(nome, projeto, producao, expedicao, montagem);
