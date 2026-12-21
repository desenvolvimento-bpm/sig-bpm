-- A Conferência dos Departamentos (21/12/2026, base teste 3600, pedido do Adão: "E se o código procurar pelos departamentos
-- cadastrados? Daria para incluir nos Departamentos uma coluna 'Conferência' (Sim/Não)?"): a Classificação confere o departamento
-- do centro de custo e o da conta contábil nos grupos da DRE dos departamentos com Sim, no lugar da lista fixa. Começa com Sim nos
-- departamentos dos sete grupos da lista de antes (CP, CSM, CSC, DL, DT, DC e DA): a mesma conferência de hoje.
ALTER TABLE "departamentos" ADD COLUMN "conferencia" BOOLEAN NOT NULL DEFAULT false;
UPDATE "departamentos" SET "conferencia" = true WHERE "grupos_dre" && ARRAY['CPP', 'CSM', 'CSC', 'DL', 'DT', 'DC', 'DA']::text[];
