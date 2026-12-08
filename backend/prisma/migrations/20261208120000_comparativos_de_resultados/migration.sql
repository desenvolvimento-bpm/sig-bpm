-- Os Comparativos de Resultados (08/12/2026, pedido do Adão): um processo das Análises Gerenciais, acima dos Cenários Analíticos, com a
-- lista dos comparativos (o nome, os Valores de Referência, até quatro Valores para Comparação e a visualização Particular ou Pública) e
-- a tela de cada um, uma cópia dos Resultados Empresariais com esses valores. Cada perfil recebe na tela nova a ação que tem nos Painéis
-- e Apresentações (Ler vê os comparativos; Editar também cria e altera ou exclui os seus).

CREATE TABLE "comparativos_resultados" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "referencia" JSON NOT NULL,
    "comparacoes" JSON NOT NULL,
    "visualizacao" "VisualizacaoCenario" NOT NULL DEFAULT 'PARTICULAR',
    "criado_por_id" TEXT NOT NULL,
    "criado_por_nome" TEXT NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_por" TEXT,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comparativos_resultados_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "comparativos_resultados_criado_por_id_idx" ON "comparativos_resultados"("criado_por_id");

INSERT INTO "perfil_permissoes_telas" ("perfil_id", "chave", "acao")
SELECT p."perfil_id", 'comparativos_resultados', p."acao"
FROM "perfil_permissoes_telas" p
WHERE p."chave" = 'paineis_de_bordo'
ON CONFLICT DO NOTHING;
