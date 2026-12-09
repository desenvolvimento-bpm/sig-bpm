-- O Tipo de Movimentação no cadastro das Movimentações e sem a Reposição no registro (09/12/2026, pedido do Adão).

-- 1. Cadastros Auxiliares › Colaboradores › Movimentações: o Tipo de Movimentação (Admissão ou Demissão; nenhum nas demais, como as
-- vagas). A Demissão libera a Origem e a Data de Admissão no registro da movimentação (antes, a contagem Negativa). Os tipos já
-- cadastrados recebem o Tipo pelo nome (Desligamento… ou Demissão… = Demissão; Admissão… = Admissão: o "Desligamento (Nova Vaga)"
-- da produção tem a contagem Nula) e, sem ele, pela contagem (Positiva = Admissão, Negativa = Demissão, Nula = nenhum).
CREATE TYPE "NaturezaMovimentacao" AS ENUM ('ADMISSAO', 'DEMISSAO');
ALTER TABLE "colaboradores_tipos_movimentacao" ADD COLUMN "natureza" "NaturezaMovimentacao";
UPDATE "colaboradores_tipos_movimentacao"
SET "natureza" = CASE
  WHEN lower("nome") LIKE 'deslig%' OR lower("nome") LIKE 'demiss%' THEN 'DEMISSAO'::"NaturezaMovimentacao"
  WHEN lower("nome") LIKE 'admiss%' THEN 'ADMISSAO'::"NaturezaMovimentacao"
  WHEN "contagem" = 'NEGATIVA' THEN 'DEMISSAO'::"NaturezaMovimentacao"
  WHEN "contagem" = 'POSITIVA' THEN 'ADMISSAO'::"NaturezaMovimentacao"
END;

-- 2. Gestão de Colaboradores › Quadro de Lotação › Movimentações: sai a Reposição (a Matrícula fica no lugar dela no modal).
ALTER TABLE "colaboradores_movimentacoes" DROP COLUMN "reposicao";
