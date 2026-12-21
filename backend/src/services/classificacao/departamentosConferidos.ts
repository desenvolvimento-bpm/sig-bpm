import type { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { DEPARTAMENTOS_VERIFICADOS } from "./regrasClassificacao.js";

type Db = ReturnType<typeof getPrismaClient> | Prisma.TransactionClient;

/**
 * Os grupos da DRE que a Classificação confere (21/12/2026, base teste 3600, pedido do Adão: "E se o código procurar pelos
 * departamentos cadastrados? Daria para incluir nos Departamentos uma coluna 'Conferência' (Sim/Não)?"): os nomes dos grupos dos
 * departamentos ativos com Conferência Sim (Cadastros Gerais › Controladoria › Departamentos, coluna Departamentos da DRE), pelas
 * linhas da Estrutura da DRE. Um grupo em mais de um departamento (o CP na Produção da Matriz e na da Filial) é conferido quando
 * algum deles está com Sim. No exercício sem nenhum departamento cadastrado, a lista fixa de antes (DEPARTAMENTOS_VERIFICADOS).
 * Lê no exercício do contexto (o da competência que se classifica).
 */
export async function departamentosConferidos(db: Db): Promise<ReadonlySet<string>> {
  const departamentos = await db.departamento.findMany({ select: { ativo: true, conferencia: true, gruposDRE: true } });
  if (!departamentos.length) return DEPARTAMENTOS_VERIFICADOS;
  const siglas = [...new Set(departamentos.filter((d) => d.ativo && d.conferencia).flatMap((d) => d.gruposDRE))];
  if (!siglas.length) return new Set();
  const linhas = await db.linhaDRE.findMany({ where: { grupoSigla: { in: siglas } }, select: { grupo: true }, distinct: ["grupo"] });
  // Os nomes como os centros e as contas os guardam (com a sigla entre parênteses; os subtotais de duas partes têm só a sigla).
  return new Set(linhas.map((l) => l.grupo).filter((g) => /\(/.test(g)));
}
