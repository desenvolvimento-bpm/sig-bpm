-- A correspondência tarefa × linha com uma linha por unidade (01/12/2026, pedido do Adão): a mesma tarefa, na mesma filial,
-- pode ir a uma linha de cada unidade. O serviço confere que não há duas linhas da mesma unidade.
DROP INDEX IF EXISTS "correspondencias_tarefas_filial_tarefa_key";
CREATE UNIQUE INDEX "correspondencias_tarefas_filial_tarefa_linha_id_key" ON "correspondencias_tarefas"("filial", "tarefa", "linha_id");
