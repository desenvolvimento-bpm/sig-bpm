-- As divergências das tarefas sem linha e sem regra (01/12/2026, pedido do Adão), detectadas na etapa Linhas: a tarefa preenchida
-- sem linha na unidade do custo cujo custo foi pelo volume da unidade ou ficou Sem Linha.
ALTER TYPE "TipoDivergencia" ADD VALUE IF NOT EXISTS 'TAREFA';
