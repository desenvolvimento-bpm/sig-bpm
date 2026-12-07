-- Os Cargos (07/12/2026, pedido do Adão): o cadastro das funções da Gestão de Colaboradores passa a se chamar Cargos e ganha a
-- descrição do cargo — o CBO, o Superior Imediato (outro cargo), a Data de Elaboração / Revisão e a Revisão (gravadas pelo
-- sistema: ao criar, o dia e a Revisão 00; o Gravar como Revisão soma um à Revisão e grava o dia), a Missão do Cargo, as
-- Competências Comportamentais e a Matriz de Diferenciação por Senioridade (cinco campos para Júnior, Pleno e Sênior). As
-- Competências passam a se chamar Principais Atribuições (a mesma coluna). A tabela e as colunas de ligação (funcao_id) ficam.

ALTER TABLE "colaboradores_funcoes"
  ADD COLUMN "cbo" TEXT,
  ADD COLUMN "superior_imediato_id" TEXT,
  ADD COLUMN "data_elaboracao" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "revisao" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "missao" TEXT,
  ADD COLUMN "competencias_comportamentais" TEXT,
  ADD COLUMN "experiencia_junior" TEXT,
  ADD COLUMN "experiencia_pleno" TEXT,
  ADD COLUMN "experiencia_senior" TEXT,
  ADD COLUMN "formacao_junior" TEXT,
  ADD COLUMN "formacao_pleno" TEXT,
  ADD COLUMN "formacao_senior" TEXT,
  ADD COLUMN "autonomia_junior" TEXT,
  ADD COLUMN "autonomia_pleno" TEXT,
  ADD COLUMN "autonomia_senior" TEXT,
  ADD COLUMN "supervisao_junior" TEXT,
  ADD COLUMN "supervisao_pleno" TEXT,
  ADD COLUMN "supervisao_senior" TEXT,
  ADD COLUMN "atividades_exclusivas_junior" TEXT,
  ADD COLUMN "atividades_exclusivas_pleno" TEXT,
  ADD COLUMN "atividades_exclusivas_senior" TEXT;

-- O cargo do Superior Imediato: excluído, o subordinado fica sem (a tela só exclui o cargo que não é superior de outro).
ALTER TABLE "colaboradores_funcoes"
  ADD CONSTRAINT "colaboradores_funcoes_superior_imediato_id_fkey" FOREIGN KEY ("superior_imediato_id")
  REFERENCES "colaboradores_funcoes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "colaboradores_funcoes_superior_imediato_id_idx" ON "colaboradores_funcoes"("superior_imediato_id");

-- Os cargos já cadastrados: elaborados no dia da criação, na Revisão 00.
UPDATE "colaboradores_funcoes" SET "data_elaboracao" = ("criado_em" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date;

-- As Principais Atribuições com o marcador (▪) no início de cada parágrafo com texto: os espaços do início e um "•", "▪", "■", ou
-- um "-" ou "*" seguido de espaço, saem; o marcador entra.
UPDATE "colaboradores_funcoes"
   SET "competencias" = regexp_replace(
         regexp_replace(replace("competencias", E'\r\n', E'\n'), E'^[ \t]*(?:[•▪■][ \t]*|[-*][ \t]+)?', '', 'gn'),
         '^(\S)', '▪ \1', 'gn')
 WHERE "competencias" IS NOT NULL AND btrim("competencias") <> '';
