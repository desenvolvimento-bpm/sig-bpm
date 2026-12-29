import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { contasDoGrupo, type GrupoDoCenario } from "./centrosCenario.js";
import { totaisDaDRE } from "./comparativoCenario.js";
import { CONTAS_DEPRECIACAO, contasExtra, UNIDADES_EXTRA } from "./investimentosCenario.js";
import { C, linhasDaTabela, UNIDADES_PREMISSAS, type LinhaDoCadastro } from "./premissasCenario.js";

/**
 * As Linhas da DRE dos cenários analíticos (28/12/2026, pedido do Adão: "crie a aba Linhas da DRE, que lista as contas por Departamento e
 * Grupo, com check box... As contas com check box ativo ficarão disponíveis para edição nas Premissas por parte dos usuários. As contas
 * desmarcadas só poderão ser editadas pelo criador do cenário (ou por usuários do tipo Administrador)"). O cenário guarda as contas
 * desmarcadas (`contasBloqueadas`); sem nenhuma, todas são editáveis.
 *
 * As contas da aba são as que as Premissas editam (`contasDasPremissas`): as receitas, os custos e as comissões das linhas da Matriz, da
 * Filial e de Serviços, as contas dos grupos de centros de custo, a Depreciação Base e o Extra-Operacional. As premissas sem conta da DRE
 * (a Jornada, as demandas, os volumes, os impostos e os percentuais dos encargos, o Quadro de Lotação, os indicadores manuais, os rateios e
 * os investimentos) seguem editáveis por todos os que editam a aba delas.
 */

/** A conta da DRE de uma premissa das unidades: a da receita (RB:linha:conta), a do custo (CUSTO:linha:conta) ou a das comissões. */
export const contaDaPremissa = (chave: string) => (/^(RB|CUSTO):/.test(chave) ? (chave.split(":")[2] ?? null) : chave.startsWith("COMISSOES:") ? C.COMISSOES : null);

/** As contas bloqueadas gravadas no cenário. */
export function contasBloqueadasDe(c: { contasBloqueadas?: unknown }): Set<string> {
  return new Set(Array.isArray(c.contasBloqueadas) ? c.contasBloqueadas.filter((x): x is string => typeof x === "string") : []);
}

/** Quem edita as contas bloqueadas e a aba Linhas da DRE: quem criou o cenário e o Administrador. */
export const editaContasBloqueadas = (c: { criadoPorId: string | null }, u: { id: string; admin?: boolean }) => !!u.admin || (!!c.criadoPorId && c.criadoPorId === u.id);

/** As contas que o usuário não edita nas Premissas: as bloqueadas, para quem não criou o cenário nem é Administrador. */
export function bloqueiosDoUsuario(c: { criadoPorId: string | null; contasBloqueadas?: unknown }, u: { id: string; admin?: boolean }): Set<string> {
  return editaContasBloqueadas(c, u) ? new Set() : contasBloqueadasDe(c);
}

/** A recusa da gravação de contas bloqueadas (nula quando nenhuma das contas está bloqueada para o usuário). */
export function recusaDasBloqueadas(bloqueios: ReadonlySet<string>, contas: Iterable<string | null>, est: LinhaEstrutura[]): string | null {
  const tocadas = [...new Set([...contas].filter((x): x is string => !!x && bloqueios.has(x)))];
  if (!tocadas.length) return null;
  const nome = new Map(est.map((l) => [l.codigo, l.descricao]));
  const nomes = tocadas.slice(0, 3).map((x) => nome.get(x) ?? x);
  const mais = tocadas.length > 3 ? ` e mais ${tocadas.length - 3}` : "";
  return `${tocadas.length === 1 ? "A conta" : "As contas"} ${nomes.join(", ")}${mais} ${tocadas.length === 1 ? "está bloqueada" : "estão bloqueadas"} (Configurações / Linhas da DRE): só quem criou o cenário (ou o Administrador) ${tocadas.length === 1 ? "a edita" : "as edita"}.`;
}

/** As contas da DRE que as Premissas editam: as das linhas das unidades, as dos grupos de centros, a Depreciação Base e o Extra-Operacional. */
export function contasDasPremissas(est: LinhaEstrutura[], linhas: LinhaDoCadastro[], grupos: GrupoDoCenario[]): Set<string> {
  const contas = new Set<string>();
  for (const u of UNIDADES_PREMISSAS)
    for (const l of linhasDaTabela(est, linhas, u)) {
      const conta = l.tipo === "PREMISSA" ? contaDaPremissa(l.chave) : null;
      if (conta) contas.add(conta);
    }
  for (const g of grupos) for (const l of contasDoGrupo(est, g)) contas.add(l.codigo);
  for (const d of CONTAS_DEPRECIACAO) contas.add(d.conta);
  for (const u of UNIDADES_EXTRA) for (const l of contasExtra(est, u.unidade)) contas.add(l.codigo);
  const daEstrutura = new Set(est.filter((l) => l.tipo === "ITEM").map((l) => l.codigo));
  return new Set([...contas].filter((x) => daEstrutura.has(x)));
}

/** Uma linha da aba Linhas da DRE: um Departamento (nível 0), um Grupo (nível 1) ou uma conta, com os de cima dela. */
export type LinhaDaDREDoCenario = { codigo: string; descricao: string; tipo: LinhaEstrutura["tipo"]; conta: boolean; acima: string[] };

/**
 * A árvore da aba, como a Variação Máxima do Comparativo dos sintéticos (totaisDaDRE): os Departamentos da DRE (os totais e os subtotais
 * de duas partes: Custos de Produção, Despesas de Logística…), os Grupos (as atribuições: Mão de Obra Direta, Gastos Gerais Indiretos…) e as
 * contas, só com as `contas` dadas e os Departamentos e Grupos acima delas.
 */
export function linhasDaDREDasPremissas(est: LinhaEstrutura[], contas: ReadonlySet<string>): LinhaDaDREDoCenario[] {
  const { linhas } = totaisDaDRE(est);
  const ehConta = (l: (typeof linhas)[number]) => l.linha.tipo === "ITEM" && contas.has(l.linha.codigo);
  const comContas = new Set(linhas.filter(ehConta).flatMap((l) => l.acima));
  return linhas
    .filter((l) => ehConta(l) || (l.linha.tipo !== "ITEM" && comContas.has(l.linha.codigo)))
    .map((l) => ({ codigo: l.linha.codigo, descricao: l.linha.descricao, tipo: l.linha.tipo, conta: l.linha.tipo === "ITEM", acima: l.acima }));
}
