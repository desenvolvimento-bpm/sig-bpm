-- Os itens do Acompanhamento dos Gastos (21/12/2026, pedido do Adão: ver e contestar os itens dos movimentos, como nos Resultados): as
-- requisições e as notas fiscais do mês, buscadas no RM com os gastos (as sentenças da importação), numa tabela própria.

-- AlterTable
ALTER TABLE "acompanhamento_gastos_buscas" ADD COLUMN "itens" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "acompanhamento_gastos_itens" (
    "id" TEXT NOT NULL,
    "ano_mes" CHAR(7) NOT NULL,
    "origem" "OrigemItemMovimento" NOT NULL,
    "identificador" TEXT,
    "tipo_movimento" TEXT,
    "nome_tipo_movimento" TEXT,
    "data_baixa" TIMESTAMP(3),
    "data_emissao" TIMESTAMP(3),
    "data_saida" TIMESTAMP(3),
    "numero" TEXT,
    "filial" INTEGER,
    "codigo_centro_custo" TEXT,
    "nome_centro_custo" TEXT,
    "projeto" TEXT,
    "tarefa" TEXT,
    "nome_tarefa" TEXT,
    "natureza_orcamentaria" TEXT,
    "conta_contabil" TEXT NOT NULL,
    "descricao_conta" TEXT,
    "codigo_produto" TEXT,
    "descricao_item" TEXT,
    "quantidade" DECIMAL(65,30),
    "conta_estoque" TEXT,
    "valor_unitario" DECIMAL(65,30),
    "subtotal" DECIMAL(65,30),
    "desconto" DECIMAL(65,30),
    "valor_total" DECIMAL(65,30) NOT NULL,
    "cfop" TEXT,
    "codigo_fornecedor" TEXT,
    "fornecedor" TEXT,
    "linha_arquivo" INTEGER NOT NULL,

    CONSTRAINT "acompanhamento_gastos_itens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "acomp_gastos_itens_mes_idx" ON "acompanhamento_gastos_itens"("ano_mes");

-- CreateIndex
CREATE INDEX "acomp_gastos_itens_identificador_idx" ON "acompanhamento_gastos_itens"("identificador");
