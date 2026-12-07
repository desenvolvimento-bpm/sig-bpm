-- O Centro de Custo dos investimentos dos cenários analíticos (07/12/2026, pedido do Adão): o nome de um grupo de centros do
-- cenário. Os investimentos que já existem ficam sem ele (em branco), para editar depois.
ALTER TABLE "cenarios_investimentos" ADD COLUMN "centro_custo" TEXT;
