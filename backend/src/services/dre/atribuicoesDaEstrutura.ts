import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { plural } from "../../utils/plural.js";
import { atribuicaoDaLinha, descricaoDeOrigem } from "./descricaoDeOrigem.js";

/**
 * As mudanças de atribuição das contas da DRE (10/12/2026, pedido do Adão: "Seria possível fazer as telas de DRE e premissas de
 * cenários analítico se atualizarem automaticamente ao se mudar uma alocação de conta na DRE?"). As regras seguem a Atribuição da
 * Estrutura da DRE (atribuicaoDaLinha), e não o código, que fica com a de nascimento. Trocar a Atribuição de uma conta (item) pela
 * tela, mesmo com movimentos:
 *  - move a conta entre os subtotais (a expressão do de antes perde o código; a do novo ganha, antes de Outros Custos/Despesas) e
 *    para o fim do bloco novo (antes de Outros Custos/Despesas), se a Ordem não foi trocada junto;
 *  - atualiza a atribuição copiada nas contas contábeis (o Tipo de Verificação de cada uma diz se a Classificação a confere);
 *  - registra a mudança, para os passos guiados (Cadastros Gerais › Estrutura da DRE › Pendências): nenhuma competência fechada é
 *    reapurada sem ser reaberta (decisão do Adão), e cada cenário com valores na conta é atualizado, tem só os subtotais refeitos
 *    ou fica como está, pela escolha de quem o conduz.
 */

type Tx = Prisma.TransactionClient;
type Db = ReturnType<typeof getPrismaClient> | Tx;

export class RegraMudancaError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** Uma expressão de subtotal que é só a soma de códigos ("A + B + C"): só ela se ajusta sozinha. */
const SO_SOMA = /^[A-Za-z0-9_.]+( \+ [A-Za-z0-9_.]+)*$/;
export const termos = (e: string) => e.split(" + ");
const OUTROS = "OUTROS_CUSTOS_DESPESAS";

export type LinhaDaMudanca = { id: string; codigo: string; tipo: string; grupo: string; grupoSigla: string; atribuicao: string | null; atribuicaoSigla: string | null; ordem: number; expressao: string | null };
export const SELECAO = { id: true, codigo: true, tipo: true, grupo: true, grupoSigla: true, atribuicao: true, atribuicaoSigla: true, ordem: true, expressao: true } as const;

/** O exercício da linha: a Estrutura da DRE é de cada exercício, e a mudança fica nas linhas dele. */
async function exercicioDaLinha(db: Db, linhaId: string) {
  const l = await db.linhaDRE.findUnique({ where: { id: linhaId }, select: { exercicio: true } });
  if (!l) throw new RegraMudancaError(404, "Linha da DRE inexistente ou inativa.");
  return l.exercicio;
}

/** As atribuições do grupo da DRE: o nome e a sigla de cada uma, pelas linhas (itens e subtotais) dele (no exercício, se dado). */
export async function atribuicoesDoGrupo(db: Db, grupo: string, exercicio?: number) {
  const ls = await db.linhaDRE.findMany({ where: { grupo, atribuicao: { not: null }, ...(exercicio === undefined ? {} : { exercicio }) }, select: { atribuicao: true, atribuicaoSigla: true, codigo: true, tipo: true } });
  const porNome = new Map<string, string>();
  for (const l of ls) {
    const sigla = l.codigo.split(".").length >= 3 ? (l.atribuicaoSigla ?? "") : "";
    if (!porNome.has(l.atribuicao!) || (l.tipo === "SUBTOTAL" && sigla)) porNome.set(l.atribuicao!, sigla);
  }
  return porNome;
}

/** O subtotal da atribuição no grupo da linha (o de 3 partes no código, com a mesma sigla). */
export const subtotalDa = (ls: LinhaDaMudanca[], grupoDoCodigo: string, sigla: string) =>
  ls.find((t) => t.tipo === "SUBTOTAL" && t.codigo.split(".").length === 3 && t.codigo.split(".")[0] === grupoDoCodigo && atribuicaoDaLinha(t) === sigla);

export type PlanoDaMudanca = {
  linhaId: string;
  codigo: string;
  de: { nome: string; sigla: string };
  para: { nome: string; sigla: string };
  subtotalDe: { id: string; codigo: string; expressao: string } | null;
  subtotalPara: { id: string; codigo: string; expressao: string };
  /** O código da linha antes do qual ela vai (Outros Custos/Despesas do bloco novo), ou o último item do bloco (vai depois). */
  posicao: { antesDe: string } | { depoisDe: string };
};

/**
 * Confere a troca da Atribuição de uma conta e devolve o plano dela (ou a mensagem do que impede): só itens; a atribuição nova é do
 * grupo e tem subtotal; os subtotais (o de antes, se houver, e o novo) são somas simples de códigos.
 */
export async function planoDaMudanca(db: Db, linhaId: string, para: string): Promise<PlanoDaMudanca> {
  const exercicio = await exercicioDaLinha(db, linhaId);
  const ls = (await db.linhaDRE.findMany({ where: { ativo: true, exercicio }, orderBy: { ordem: "asc" }, select: SELECAO })) as LinhaDaMudanca[];
  const linha = ls.find((l) => l.id === linhaId);
  if (!linha) throw new RegraMudancaError(404, "Linha da DRE inexistente ou inativa.");
  if (linha.tipo !== "ITEM") throw new RegraMudancaError(400, "Só a Atribuição das contas (itens) muda; a dos subtotais, das seções e dos totais fica.");
  if (linha.codigo.split(".").length < 3) throw new RegraMudancaError(400, "Esta linha não tem atribuição no código (volumes e indicadores): a Atribuição dela não muda.");
  const siglas = await atribuicoesDoGrupo(db, linha.grupo, exercicio);
  const paraSigla = siglas.get(para);
  if (!paraSigla) throw new RegraMudancaError(400, `O grupo ${linha.grupo} não tem a atribuição ${para}.`);
  const grupoDoCodigo = linha.codigo.split(".")[0];
  const subtotalPara = subtotalDa(ls, grupoDoCodigo, paraSigla);
  if (!subtotalPara?.expressao) throw new RegraMudancaError(400, `O grupo ${linha.grupo} não tem o subtotal da atribuição ${para}: inclua-o antes.`);
  if (!SO_SOMA.test(subtotalPara.expressao)) throw new RegraMudancaError(400, `A Expressão de ${subtotalPara.codigo} não é só uma soma de contas (${subtotalPara.expressao}): ajuste-a à mão.`);
  // O subtotal de antes: o que soma a conta hoje.
  const subtotalDe = ls.find((t) => t.tipo === "SUBTOTAL" && t.expressao && termos(t.expressao).includes(linha.codigo)) ?? null;
  if (subtotalDe && !SO_SOMA.test(subtotalDe.expressao!)) throw new RegraMudancaError(400, `A Expressão de ${subtotalDe.codigo} não é só uma soma de contas (${subtotalDe.expressao}): ajuste-a à mão.`);
  if (subtotalDe?.id === subtotalPara.id) throw new RegraMudancaError(400, `A conta já está no subtotal ${subtotalPara.codigo}.`);
  if (subtotalDe && termos(subtotalDe.expressao!).every((t) => t === linha.codigo)) throw new RegraMudancaError(400, `O subtotal ${subtotalDe.codigo} ficaria sem contas: inclua outra conta nele antes.`);
  // O lugar no bloco novo: antes de Outros Custos/Despesas; sem ele, depois do último item do bloco (ou do subtotal).
  const doBloco = ls.filter((l) => l.tipo === "ITEM" && l.id !== linha.id && l.codigo.split(".")[0] === grupoDoCodigo && l.codigo.split(".").length >= 3 && atribuicaoDaLinha(l) === paraSigla);
  const outros = doBloco.find((l) => descricaoDeOrigem(l.codigo) === OUTROS);
  const posicao = outros ? { antesDe: outros.codigo } : { depoisDe: (doBloco.at(-1) ?? subtotalPara).codigo };
  return {
    linhaId,
    codigo: linha.codigo,
    de: { nome: linha.atribuicao ?? "", sigla: atribuicaoDaLinha(linha) },
    para: { nome: para, sigla: paraSigla },
    subtotalDe: subtotalDe ? { id: subtotalDe.id, codigo: subtotalDe.codigo, expressao: subtotalDe.expressao! } : null,
    subtotalPara: { id: subtotalPara.id, codigo: subtotalPara.codigo, expressao: subtotalPara.expressao },
    posicao,
  };
}

/** O termo na soma: antes de Outros Custos/Despesas do mesmo grupo e atribuição, se houver; senão, no fim. */
function comOTermo(expressao: string, codigo: string) {
  const ts = termos(expressao).filter((t) => t !== codigo);
  const i = ts.findIndex((t) => descricaoDeOrigem(t) === OUTROS);
  if (i >= 0) ts.splice(i, 0, codigo);
  else ts.push(codigo);
  return ts.join(" + ");
}

/** Põe a linha na posição (antes ou depois de outra), renumerando só as ordens que mudam. */
async function reposicionar(tx: Tx, linhaId: string, posicao: PlanoDaMudanca["posicao"]) {
  const exercicio = await exercicioDaLinha(tx, linhaId);
  const ls = await tx.linhaDRE.findMany({ where: { exercicio }, orderBy: [{ ordem: "asc" }, { codigo: "asc" }], select: { id: true, codigo: true, ordem: true } });
  const linha = ls.find((l) => l.id === linhaId)!;
  const resto = ls.filter((l) => l.id !== linhaId);
  const alvo = "antesDe" in posicao ? posicao.antesDe : posicao.depoisDe;
  const i = resto.findIndex((l) => l.codigo === alvo);
  resto.splice(i < 0 ? resto.length : "antesDe" in posicao ? i : i + 1, 0, linha);
  const base = Math.min(...ls.map((l) => l.ordem));
  for (const [k, l] of resto.entries()) if (l.ordem !== base + k) await tx.linhaDRE.update({ where: { id: l.id }, data: { ordem: base + k } });
}

/**
 * A linha na ordem pedida (10/12/2026: ao criar uma linha, ou ao trocar a Ordem dela, numa posição ocupada): as de baixo descem uma
 * posição, sem ordem repetida.
 */
export async function porNaOrdem(tx: Tx, linhaId: string, ordem: number) {
  const exercicio = await exercicioDaLinha(tx, linhaId);
  const ocupada = await tx.linhaDRE.count({ where: { ordem, exercicio, id: { not: linhaId } } });
  if (!ocupada) return;
  const ls = await tx.linhaDRE.findMany({ where: { exercicio }, orderBy: [{ ordem: "asc" }, { codigo: "asc" }], select: { id: true, ordem: true } });
  const linha = ls.find((l) => l.id === linhaId)!;
  const resto = ls.filter((l) => l.id !== linhaId);
  const i = resto.findIndex((l) => l.ordem >= ordem);
  resto.splice(i < 0 ? resto.length : i, 0, linha);
  const base = Math.min(...ls.map((l) => l.ordem));
  for (const [k, l] of resto.entries()) if (l.ordem !== base + k) await tx.linhaDRE.update({ where: { id: l.id }, data: { ordem: base + k } });
}

/**
 * Aplica o plano (na transação da gravação da linha, que já trocou a atribuição dela): os subtotais, a posição (se `mover`), a
 * atribuição das contas contábeis e o registro da mudança. Devolve o texto para o aviso da tela.
 */
export async function aplicarMudanca(tx: Tx, plano: PlanoDaMudanca, mover: boolean, usuarioId: string | undefined) {
  if (plano.subtotalDe) {
    const expressao = termos(plano.subtotalDe.expressao).filter((t) => t !== plano.codigo).join(" + ");
    if (!expressao) throw new RegraMudancaError(400, `O subtotal ${plano.subtotalDe.codigo} ficaria sem contas: inclua outra conta nele antes.`);
    await tx.linhaDRE.update({ where: { id: plano.subtotalDe.id }, data: { expressao } });
  }
  await tx.linhaDRE.update({ where: { id: plano.subtotalPara.id }, data: { expressao: comOTermo(plano.subtotalPara.expressao, plano.codigo) } });
  if (mover) await reposicionar(tx, plano.linhaId, plano.posicao);
  const contas = await tx.contaResultado.updateMany({ where: { linhaDREId: plano.linhaId }, data: { atribuicao: plano.para.nome } });
  await tx.mudancaAtribuicao.create({ data: { linhaDREId: plano.linhaId, de: plano.de.nome, deSigla: plano.de.sigla, para: plano.para.nome, paraSigla: plano.para.sigla, usuarioId: usuarioId ?? null } });
  return (
    `A conta passou de ${plano.de.nome} para ${plano.para.nome}: ${plano.subtotalDe ? `saiu de ${plano.subtotalDe.codigo} e ` : ""}entrou em ${plano.subtotalPara.codigo}` +
    `${contas.count ? `; ${contas.count} ${plural(contas.count, "conta contábil teve", "contas contábeis tiveram")} a atribuição atualizada (o Tipo de Verificação de cada uma diz se a Classificação a confere)` : ""}. ` +
    "As competências apuradas e os cenários com valores nela estão em Pendências, no alto da tela."
  );
}

/** Na criação de uma conta (item) com atribuição: o subtotal dela a soma, se for uma soma simples e ainda não a tiver. Devolve o código do subtotal. */
export async function incluirNoSubtotal(tx: Tx, linhaId: string) {
  const exercicio = await exercicioDaLinha(tx, linhaId);
  const ls = (await tx.linhaDRE.findMany({ where: { ativo: true, exercicio }, select: SELECAO })) as LinhaDaMudanca[];
  const linha = ls.find((l) => l.id === linhaId);
  if (!linha || linha.tipo !== "ITEM" || linha.codigo.split(".").length < 3) return null;
  if (ls.some((t) => t.tipo === "SUBTOTAL" && t.expressao && termos(t.expressao).includes(linha.codigo))) return null;
  const sub = subtotalDa(ls, linha.codigo.split(".")[0], atribuicaoDaLinha(linha));
  if (!sub?.expressao || !SO_SOMA.test(sub.expressao)) return null;
  await tx.linhaDRE.update({ where: { id: sub.id }, data: { expressao: comOTermo(sub.expressao, linha.codigo) } });
  return sub.codigo;
}
