-- O Tipo de Verificação Por Unidade das Contas de Resultado (14/12/2026, pedido do Adão; o plano de contas de 2027): a classificação
-- confere se a unidade de destino da Regra de Rateio do centro de custo é a da Regra de Rateio da conta; a diferença é a pendência
-- ERRO_UNIDADE (<UNI.!>). O tipo TOTAL continua o mesmo valor, com o rótulo Departamento e Atribuição na tela.

-- AlterEnum
ALTER TYPE "TipoVerificacao" ADD VALUE 'POR_UNIDADE';

-- AlterEnum
ALTER TYPE "ValidacaoLancamento" ADD VALUE 'ERRO_UNIDADE' AFTER 'ERRO_ATRIBUICAO';
