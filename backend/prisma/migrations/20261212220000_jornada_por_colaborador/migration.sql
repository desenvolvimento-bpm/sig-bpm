-- A Jornada por colaborador (12/12/2026, pedido do Adão): a aba Jornada do Quadro de Lotação passa de uma linha por centro de custo e
-- cargo (as Horas Extras e as Faltas) a uma por colaborador, pela matrícula, com a Assiduidade (Sim ou Não) e as Refeições (inteiro).
-- As linhas antigas não têm como passar a um colaborador: a migração para se a tabela tiver algum registro (a produção, o dev e a
-- teste tinham zero em 12/12/2026).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "colaboradores_jornada") THEN
    RAISE EXCEPTION 'colaboradores_jornada tem registros (Horas Extras e Faltas por centro e cargo): confira-os antes de trocar a Jornada para a Assiduidade e as Refeições por matrícula.';
  END IF;
END $$;

DROP INDEX "colaboradores_jornada_competencia_id_centro_custo_id_funcao_key";
ALTER TABLE "colaboradores_jornada" DROP CONSTRAINT "colaboradores_jornada_centro_custo_id_fkey";
ALTER TABLE "colaboradores_jornada" DROP CONSTRAINT "colaboradores_jornada_funcao_id_fkey";

ALTER TABLE "colaboradores_jornada"
  DROP COLUMN "centro_custo_id",
  DROP COLUMN "funcao_id",
  DROP COLUMN "horas_extras_minutos",
  DROP COLUMN "faltas_dias",
  ADD COLUMN "matricula" INTEGER NOT NULL,
  ADD COLUMN "assiduidade" BOOLEAN,
  ADD COLUMN "refeicoes" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "colaboradores_jornada_competencia_id_matricula_key" ON "colaboradores_jornada"("competencia_id", "matricula");
