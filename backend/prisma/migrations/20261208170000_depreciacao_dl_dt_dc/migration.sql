-- A Depreciação nas Despesas de Logística, Técnicas e Comerciais (08/12/2026, pedido do Adão: "Inclua as contas de Depreciação em
-- DL, DT e DC (Realizado e Cenários)"). A Estrutura da DRE ganha, no fim de cada um dos três departamentos, o subtotal Depreciação
-- (DL.D.DEPRECIACAO, DT.D.DEPRECIACAO e DC.D.DEPRECIACAO) com o item Depreciação do Patrimônio (…D.DEPRECIACAO_DO_PATRIMONIO), na
-- unidade Despesas, como a Depreciação das Despesas Administrativas. O total de cada departamento soma o subtotal novo; o LUCRO
-- OPERACIONAL (EBITDA) o devolve e a MARGEM LÍQUIDA (EBIT) o tira, como as depreciações de CPP, CSM e DA.
--
-- No realizado, as linhas novas começam sem conta contábil (Cadastros Gerais / Contábil / Contas de Resultado): os valores apurados
-- não mudam. Nos cenários analíticos, a depreciação de um investimento de Despesas vai para a conta do Departamento dele (Logística,
-- Técnico ou Comercial; Administrativo, Extra-Operacional ou em branco, a das Despesas Administrativas), no Recalcular; os cenários
-- editáveis com esses investimentos ficam com o Recalcular pendente. Idempotente.

DO $$
DECLARE
  d record;
  ultima integer;
  agora timestamp := now() AT TIME ZONE 'UTC';
BEGIN
  FOR d IN SELECT * FROM (VALUES ('DL', 'DL.DESPESAS_DE_LOGISTICA_DL'), ('DT', 'DT.DESPESAS_TECNICAS_DT'), ('DC', 'DC.DESPESAS_COMERCIAIS_DC')) AS x(sigla, total) LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM "linhas_dre" WHERE "codigo" = d.sigla || '.D.DEPRECIACAO');
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM "linhas_dre" WHERE "codigo" = d.total);
    -- As duas linhas depois da última do departamento; as de baixo descem duas posições.
    SELECT MAX("ordem") INTO ultima FROM "linhas_dre" WHERE "grupo_sigla" = d.sigla;
    UPDATE "linhas_dre" SET "ordem" = "ordem" + 2 WHERE "ordem" > ultima;
    INSERT INTO "linhas_dre" ("id", "codigo", "ordem", "grupo", "grupo_sigla", "atribuicao", "atribuicao_sigla", "descricao", "tipo", "expressao", "definicao", "ativo", "criado_em", "atualizado_em")
    SELECT gen_random_uuid()::text, d.sigla || '.D.DEPRECIACAO', ultima + 1, g."grupo", d.sigla, 'Depreciação', 'D', 'Depreciação', 'SUBTOTAL'::"TipoLinhaDRE",
           d.sigla || '.D.DEPRECIACAO_DO_PATRIMONIO', NULL, true, agora, agora
    FROM (SELECT "grupo" FROM "linhas_dre" WHERE "grupo_sigla" = d.sigla AND "tipo" = 'ITEM' ORDER BY "ordem" LIMIT 1) g;
    INSERT INTO "linhas_dre" ("id", "codigo", "ordem", "grupo", "grupo_sigla", "atribuicao", "atribuicao_sigla", "descricao", "tipo", "expressao", "definicao", "ativo", "criado_em", "atualizado_em")
    SELECT gen_random_uuid()::text, d.sigla || '.D.DEPRECIACAO_DO_PATRIMONIO', ultima + 2, g."grupo", d.sigla, 'Depreciação', 'D', 'Depreciação do Patrimônio', 'ITEM'::"TipoLinhaDRE",
           NULL, 'Depreciação de veículos, maquinário, equipamentos e mobília', true, agora, agora
    FROM (SELECT "grupo" FROM "linhas_dre" WHERE "grupo_sigla" = d.sigla AND "tipo" = 'ITEM' ORDER BY "ordem" LIMIT 1) g;
    -- Na unidade Despesas (4), como as linhas do departamento.
    INSERT INTO "linhas_dre_unidades" ("linha_dre_id", "unidade_negocio_id")
    SELECT l."id", u."id" FROM "linhas_dre" l, "unidades_negocio" u
    WHERE l."codigo" IN (d.sigla || '.D.DEPRECIACAO', d.sigla || '.D.DEPRECIACAO_DO_PATRIMONIO') AND u."codigo" = 4
    ON CONFLICT DO NOTHING;
    -- O total do departamento soma a Depreciação.
    UPDATE "linhas_dre" SET "expressao" = "expressao" || ' + ' || d.sigla || '.D.DEPRECIACAO', "atualizado_em" = agora
    WHERE "codigo" = d.total AND "expressao" NOT LIKE '%' || d.sigla || '.D.DEPRECIACAO%';
  END LOOP;

  -- O EBITDA devolve as depreciações novas e o EBIT as tira, como as de CPP, CSM e DA (só com a fórmula de hoje, que já cita a da DA).
  UPDATE "linhas_dre" SET "expressao" = "expressao" || '+DL.D.DEPRECIACAO+DT.D.DEPRECIACAO+DC.D.DEPRECIACAO', "atualizado_em" = agora
  WHERE "codigo" = 'EBITDA.LUCRO_OPERACIONAL_EBITDA' AND "expressao" LIKE '%+DA.D.DEPRECIACAO%' AND "expressao" NOT LIKE '%DL.D.DEPRECIACAO%'
    AND EXISTS (SELECT 1 FROM "linhas_dre" WHERE "codigo" = 'DC.D.DEPRECIACAO');
  UPDATE "linhas_dre" SET "expressao" = "expressao" || '-DL.D.DEPRECIACAO-DT.D.DEPRECIACAO-DC.D.DEPRECIACAO', "atualizado_em" = agora
  WHERE "codigo" = 'EBIT.MARGEM_LIQUIDA_EBIT' AND "expressao" LIKE '%-DA.D.DEPRECIACAO%' AND "expressao" NOT LIKE '%DL.D.DEPRECIACAO%'
    AND EXISTS (SELECT 1 FROM "linhas_dre" WHERE "codigo" = 'DC.D.DEPRECIACAO');

  -- Os cenários analíticos editáveis com investimentos de Despesas da Logística, do Técnico ou do Comercial: o Recalcular leva a
  -- depreciação deles para a conta do departamento (calcularAnalitico grava a conta de cada investimento pela regra de hoje).
  UPDATE "cenarios" c SET "recalculo_premissas" = c."recalculo_premissas" + 1
  WHERE c."tipo" = 'ANALITICO' AND c."versao_salva_em" IS NULL AND c."marcacao" IS NULL
    AND EXISTS (
      SELECT 1 FROM "cenarios_investimentos" i
      WHERE i."cenario_id" = c."id" AND i."unidade" = 4 AND i."departamento" IN ('LOGISTICA', 'TECNICO', 'COMERCIAL') AND i."conta" = 'DA.D.DEPRECIACAO_DO_PATRIMONIO'
    );
END $$;
