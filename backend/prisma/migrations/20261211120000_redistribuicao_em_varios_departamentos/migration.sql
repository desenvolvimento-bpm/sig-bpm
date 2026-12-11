-- As Redistribuições de Gastos em um ou mais departamentos da DRE (11/12/2026, pedido do Adão): o departamento passa da coluna
-- departamento_id (um só, nulo = Todos) para as tabelas de ligação, no cadastro e nas cópias dos cenários. Cada redistribuição
-- com departamento fica com ele; a sem departamento continua valendo em todos (nenhuma linha na ligação).

-- CreateTable
CREATE TABLE "redistribuicoes_gastos_departamentos" (
    "redistribuicao_id" TEXT NOT NULL,
    "departamento_id" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "redistribuicoes_gastos_departamentos_pkey" PRIMARY KEY ("redistribuicao_id","departamento_id")
);

-- CreateTable
CREATE TABLE "cenarios_redistribuicoes_departamentos" (
    "redistribuicao_id" TEXT NOT NULL,
    "departamento_id" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "cenarios_redistribuicoes_departamentos_pkey" PRIMARY KEY ("redistribuicao_id","departamento_id")
);

-- Os departamentos de hoje.
INSERT INTO "redistribuicoes_gastos_departamentos" ("redistribuicao_id", "departamento_id", "ordem")
SELECT "id", "departamento_id", 1 FROM "redistribuicoes_gastos" WHERE "departamento_id" IS NOT NULL;

INSERT INTO "cenarios_redistribuicoes_departamentos" ("redistribuicao_id", "departamento_id", "ordem")
SELECT "id", "departamento_id", 1 FROM "cenarios_redistribuicoes" WHERE "departamento_id" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "redistribuicoes_gastos" DROP CONSTRAINT "redistribuicoes_gastos_departamento_id_fkey";

-- DropForeignKey
ALTER TABLE "cenarios_redistribuicoes" DROP CONSTRAINT "cenarios_redistribuicoes_departamento_id_fkey";

-- AlterTable
ALTER TABLE "redistribuicoes_gastos" DROP COLUMN "departamento_id";

-- AlterTable
ALTER TABLE "cenarios_redistribuicoes" DROP COLUMN "departamento_id";

-- CreateIndex
CREATE INDEX "redistribuicoes_gastos_departamentos_departamento_id_idx" ON "redistribuicoes_gastos_departamentos"("departamento_id");

-- CreateIndex
CREATE INDEX "cenarios_redistribuicoes_departamentos_departamento_id_idx" ON "cenarios_redistribuicoes_departamentos"("departamento_id");

-- AddForeignKey
ALTER TABLE "redistribuicoes_gastos_departamentos" ADD CONSTRAINT "redistribuicoes_gastos_departamentos_redistribuicao_id_fkey" FOREIGN KEY ("redistribuicao_id") REFERENCES "redistribuicoes_gastos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "redistribuicoes_gastos_departamentos" ADD CONSTRAINT "redistribuicoes_gastos_departamentos_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cenarios_redistribuicoes_departamentos" ADD CONSTRAINT "cenarios_redistribuicoes_departamentos_redistribuicao_id_fkey" FOREIGN KEY ("redistribuicao_id") REFERENCES "cenarios_redistribuicoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cenarios_redistribuicoes_departamentos" ADD CONSTRAINT "cenarios_redistribuicoes_departamentos_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "cenarios_departamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
