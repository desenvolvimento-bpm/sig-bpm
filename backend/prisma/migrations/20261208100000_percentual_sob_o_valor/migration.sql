-- O Percentual sob o Valor dos indicadores (07/12/2026, pedido do Adão; a Reformulação dos Indicadores): a fórmula do percentual que o
-- card mostra sob o valor, como o (/RL), e as casas dele (1 ou 2), como no antigo cadastro do Painel de Bordo. O script da
-- reformulação (tmp-teste/reformulacao) leva o dos itens do Painel de Bordo aos indicadores deles.
ALTER TABLE "indicadores_estrutura" ADD COLUMN "percentual" TEXT;
ALTER TABLE "indicadores_estrutura" ADD COLUMN "casas_percentual" INTEGER NOT NULL DEFAULT 1;
