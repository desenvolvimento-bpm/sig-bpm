-- As mudanças de atribuição das contas da DRE (10/12/2026, pedido do Adão): cada troca da Atribuição de uma conta pela Estrutura da
-- DRE e o passo guiado de cada cenário nela (Cadastros Gerais › Estrutura da DRE › Pendências). Começam vazias.
CREATE TABLE "mudancas_atribuicao" (
    "id" TEXT NOT NULL,
    "linha_dre_id" TEXT NOT NULL,
    "de" TEXT NOT NULL,
    "de_sigla" TEXT NOT NULL,
    "para" TEXT NOT NULL,
    "para_sigla" TEXT NOT NULL,
    "usuario_id" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mudancas_atribuicao_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "mudancas_atribuicao_cenarios" (
    "mudanca_id" TEXT NOT NULL,
    "cenario_id" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "feito_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "feito_por" TEXT,

    CONSTRAINT "mudancas_atribuicao_cenarios_pkey" PRIMARY KEY ("mudanca_id","cenario_id")
);

CREATE INDEX "mudancas_atribuicao_linha_dre_id_idx" ON "mudancas_atribuicao"("linha_dre_id");
CREATE INDEX "mudancas_atribuicao_cenarios_cenario_id_idx" ON "mudancas_atribuicao_cenarios"("cenario_id");

ALTER TABLE "mudancas_atribuicao" ADD CONSTRAINT "mudancas_atribuicao_linha_dre_id_fkey" FOREIGN KEY ("linha_dre_id") REFERENCES "linhas_dre"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mudancas_atribuicao_cenarios" ADD CONSTRAINT "mudancas_atribuicao_cenarios_mudanca_id_fkey" FOREIGN KEY ("mudanca_id") REFERENCES "mudancas_atribuicao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mudancas_atribuicao_cenarios" ADD CONSTRAINT "mudancas_atribuicao_cenarios_cenario_id_fkey" FOREIGN KEY ("cenario_id") REFERENCES "cenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
