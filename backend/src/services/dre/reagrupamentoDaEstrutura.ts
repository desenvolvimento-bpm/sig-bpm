import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { plural } from "../../utils/plural.js";
import { auditar } from "../auditoriaService.js";
import { classificacaoService } from "../classificacao/classificacaoService.js";
import { descricaoDeOrigem, slugDaDRE } from "./descricaoDeOrigem.js";

/**
 * O arrastar que reagrupa a Estrutura da DRE (20/12/2026, base teste 3600, pedido do Adão: "fazer estas alterações de maneira mais
 * visual, apenas arrastando e soltando dentro da estrutura"). Soltar uma linha dentro de outra muda também a soma: a linha passa a
 * fazer parte do Total, do Subtotal ou do Grupo onde foi solta. Os níveis (os campos do SIG entre parênteses):
 *  - Total (linha Total que soma Subtotais: CPV, DFO);
 *  - Subtotal (o Grupo do SIG: CPP, CF, DL…; também o Total que soma Grupos direto, como o DVV);
 *  - Grupo (a Atribuição do SIG: MOD, GGI, D…);
 *  - Conta (linha Item).
 * As regras (decisões do Adão, 18/12/2026):
 *  - a Conta vai a outro Grupo (do mesmo Subtotal ou de outro) ou a um Subtotal: neste, ao Grupo da atribuição dela, que o SIG
 *    cria quando o Subtotal não o tem; o Grupo vai a outro Subtotal; o Subtotal, a outro Total. Antes ou depois de uma linha do mesmo
 *    nível, fica ao lado dela, na soma de quem a soma; três níveis abaixo do Total (sem Subtotal dentro de Subtotal);
 *  - os Totais, os resultados (MB, MC, EBITDA…), as receitas e os impostos sobre elas, o resultado financeiro, o IR/CS e os volumes
 *    ficam fixos: só os custos e as despesas operacionais (CPV, DVV, DFO e o que está dentro deles) se reagrupam;
 *  - a linha leva junto as de dentro dela (o bloco: as que ela soma, até as contas);
 *  - um Grupo ou uma Conta de mesmo nome no destino: o SIG recusa (juntar os dois seria difícil de desfazer);
 *  - o destino ganha as Unidades das linhas que recebe (e os totais acima dele também);
 *  - o Subtotal ou o Grupo que fica vazio: Inativar ou Excluir, pela escolha do modal (ou Cancelar, sem mudar nada);
 *  - as classificações das Contas de Resultado (o Departamento e a Atribuição das contas contábeis das linhas movidas e o Departamento
 *    do centro de custo que fica sem contas no grupo de antes) mudam junto, se o modal pedir.
 * O Código das linhas não muda (é a referência das expressões, das regras e dos relatórios): a linha fica com o de nascimento, e a
 * posição e os campos Grupo e Atribuição dizem onde ela está.
 */

type Tx = Prisma.TransactionClient;
type Db = ReturnType<typeof getPrismaClient> | Tx;

export class RegraReagrupamentoError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export type Posicao = "ANTES" | "DEPOIS" | "DENTRO";
export type Papel = "CONTA" | "GRUPO" | "SUBTOTAL" | "TOTAL" | "FIXA";
export type Vazio = "INATIVAR" | "EXCLUIR";

export type LinhaR = {
  id: string;
  codigo: string;
  tipo: string;
  grupo: string;
  grupoSigla: string;
  atribuicao: string | null;
  atribuicaoSigla: string | null;
  descricao: string;
  expressao: string | null;
  ordem: number;
  ativo: boolean;
  /** Os códigos das unidades (1 Matriz, 2 Filial…). */
  unidades: number[];
};

/** Os blocos fixos, pela sigla do grupo: os volumes, as receitas e os impostos sobre elas, os resultados, o financeiro e o IR/CS. */
export const GRUPOS_FIXOS = new Set(["PS", "P", "S", "RO", "ROB", "IRB", "ROL", "MB", "MC", "EBITDA", "EBIT", "DML", "NOPAT", "RFC", "RFNC", "DFC", "DFNC", "RL"]);

const NOME_DO_PAPEL: Record<Papel, string> = { CONTA: "a conta", GRUPO: "o grupo", SUBTOTAL: "o subtotal", TOTAL: "o total", FIXA: "a linha" };
const UM: Record<Papel, string> = { CONTA: "uma conta", GRUPO: "um grupo", SUBTOTAL: "um subtotal", TOTAL: "um total", FIXA: "uma linha fixa" };
const OUTRO: Record<Papel, string> = { CONTA: "outra conta", GRUPO: "outro grupo", SUBTOTAL: "outro subtotal", TOTAL: "outro total", FIXA: "outra linha" };
/** O nível que recebe cada um (soltar dentro). */
const RECEBE: Record<string, Papel[]> = { CONTA: ["GRUPO", "SUBTOTAL"], GRUPO: ["SUBTOTAL"], SUBTOTAL: ["TOTAL"] };

/** Os termos de uma expressão que é só uma soma ("A + B", "A+B" ou "SUM(A,B)"); vazia: nenhum; nulo: tem outra conta (−, ×, parênteses). */
export function termosDaSoma(expressao: string | null | undefined): string[] | null {
  const e = (expressao ?? "").trim();
  if (!e) return [];
  const sum = /^SUM\((.*)\)$/i.exec(e);
  const corpo = sum ? sum[1] : e;
  const termos = corpo.split(sum ? "," : "+").map((t) => t.trim());
  return termos.every((t) => /^[A-Za-z0-9_.]+$/.test(t)) ? termos : null;
}

/** A expressão com os termos, na forma da de antes (SUM(a,b) ou a + b); sem termos, nula. */
export function comTermos(antes: string | null, termos: string[]): string | null {
  if (!termos.length) return null;
  return /^\s*SUM\(/i.test(antes ?? "") ? `SUM(${termos.join(",")})` : termos.join(" + ");
}

const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toUpperCase();

/** A estrutura do exercício: o papel de cada linha, quem soma quem e o bloco de cada uma. */
export function montarEstrutura(linhas: LinhaR[]) {
  const ativas = linhas.filter((l) => l.ativo);
  const porCodigo = new Map(ativas.map((l) => [l.codigo, l]));
  const termos = new Map(ativas.map((l) => [l.id, l.tipo === "ITEM" || l.tipo === "SECAO" ? null : termosDaSoma(l.expressao)]));
  const filhos = (l: LinhaR) => (termos.get(l.id) ?? []).map((c) => porCodigo.get(c)).filter((x): x is LinhaR => !!x);
  const pais = new Map<string, LinhaR[]>();
  for (const p of ativas) for (const f of filhos(p)) pais.set(f.id, [...(pais.get(f.id) ?? []), p]);
  const papeis = new Map<string, Papel>();
  const papel = (l: LinhaR): Papel => {
    const ja = papeis.get(l.id);
    if (ja) return ja;
    let p: Papel;
    if (!l.ativo || l.tipo === "SECAO" || GRUPOS_FIXOS.has(l.grupoSigla)) p = "FIXA";
    else if (l.tipo === "ITEM") p = "CONTA";
    else if (termos.get(l.id) === null) p = "FIXA";
    else if (l.atribuicao) p = "GRUPO";
    else if (l.tipo === "TOTAL" && !filhos(l).some((f) => f.tipo === "ITEM" || !!f.atribuicao)) p = "TOTAL";
    else p = "SUBTOTAL";
    papeis.set(l.id, p);
    return p;
  };
  /** A linha e as que ela soma, até as contas, na ordem da DRE. */
  const bloco = (l: LinhaR) => {
    const vistos = new Map<string, LinhaR>([[l.id, l]]);
    const fila = [l];
    while (fila.length) {
      for (const f of filhos(fila.shift()!)) {
        if (vistos.has(f.id)) continue;
        vistos.set(f.id, f);
        fila.push(f);
      }
    }
    return [...vistos.values()].sort((a, b) => a.ordem - b.ordem);
  };
  /** A linha e as que a somam, até o topo (só as somas simples). */
  const acima = (l: LinhaR) => {
    const vistos = new Map<string, LinhaR>([[l.id, l]]);
    const fila = [l];
    while (fila.length) {
      for (const p of pais.get(fila.shift()!.id) ?? []) {
        if (vistos.has(p.id)) continue;
        vistos.set(p.id, p);
        fila.push(p);
      }
    }
    return [...vistos.values()];
  };
  return { ativas, porCodigo, termos, filhos, pais: (l: LinhaR) => pais.get(l.id) ?? [], papel, bloco, acima };
}
export type Estrutura = ReturnType<typeof montarEstrutura>;

export type Pedido = { linhaId: string; alvoId: string; posicao: Posicao };

type Ref = { id: string; codigo: string; descricao: string };
const ref = (l: LinhaR): Ref => ({ id: l.id, codigo: l.codigo, descricao: l.descricao });

export type NovoGrupo = { codigo: string; descricao: string; grupo: string; grupoSigla: string; atribuicao: string; atribuicaoSigla: string; tipo: string; unidades: number[] };

export type Plano = {
  tipo: "REORDENAR" | "REAGRUPAR";
  linha: Ref & { papel: Papel };
  /** As linhas que vão juntas (a linha e as de dentro dela), na ordem. */
  bloco: string[];
  /** Quem somava a linha antes e quem a soma depois. */
  de: Ref[];
  para: Ref | null;
  /** O Grupo que o SIG cria no Subtotal (a conta solta num Subtotal sem o Grupo da atribuição dela). */
  novoGrupo: NovoGrupo | null;
  /** Onde o bloco entra: logo depois (ou antes) da linha dada; `depoisDoNovo`: logo depois do Grupo criado. */
  ancora: { antesDe: string } | { depoisDe: string };
  campos: Array<Ref & { de: { grupo: string; grupoSigla: string; atribuicao: string | null; atribuicaoSigla: string | null }; para: { grupo: string; grupoSigla: string; atribuicao: string | null; atribuicaoSigla: string | null } }>;
  expressoes: Array<Ref & { de: string | null; para: string | null }>;
  unidades: Array<Ref & { ganha: number[] }>;
  /** O Subtotal ou o Grupo que fica sem nenhuma linha na soma, e as somas de que ele sai se for inativado ou excluído. */
  vazio: (Ref & { papel: Papel; expressoesSemEle: Array<Ref & { de: string | null; para: string | null }> }) | null;
  /** A troca da Atribuição de uma conta dentro do mesmo grupo (as Pendências dos passos guiados). */
  mudancaDeAtribuicao: { de: { nome: string; sigla: string }; para: { nome: string; sigla: string } } | null;
};

/** O texto do papel com a linha ("o grupo Mão de Obra Indireta (DL.MOI.MAO_DE_OBRA_INDIRETA)"). */
const nome = (e: Estrutura, l: LinhaR) => `${NOME_DO_PAPEL[e.papel(l)]} ${l.descricao}`;

/**
 * O plano de um arrastar (sem gravar): confere as regras e diz o que muda. Recusa com a mensagem do motivo (RegraReagrupamentoError).
 */
export function planejar(linhas: LinhaR[], pedido: Pedido): Plano {
  const e = montarEstrutura(linhas);
  const x = linhas.find((l) => l.id === pedido.linhaId);
  const t = linhas.find((l) => l.id === pedido.alvoId);
  if (!x || !t) throw new RegraReagrupamentoError(404, "Linha da DRE inexistente.");
  if (x.id === t.id) throw new RegraReagrupamentoError(400, "Solte a linha sobre outra linha.");
  if (!x.ativo || !t.ativo) throw new RegraReagrupamentoError(400, "Linhas inativas não se arrastam nem recebem linhas: ative-as antes.");
  const px = e.papel(x);
  const pt = e.papel(t);
  const blocoX = e.bloco(x);
  if (blocoX.some((l) => l.id === t.id)) throw new RegraReagrupamentoError(400, `A linha ${t.descricao} está dentro de ${x.descricao}: solte fora dela.`);
  const paisX = e.pais(x);

  // As linhas fixas (e os Totais) só mudam de posição ao lado de outra da mesma soma.
  const movel = px === "CONTA" || px === "GRUPO" || px === "SUBTOTAL";
  let para: LinhaR;
  let irmao: LinhaR | null = null;
  if (pedido.posicao === "DENTRO") {
    if (!movel) throw new RegraReagrupamentoError(400, fixa(x, px));
    if (!RECEBE[px].includes(pt)) throw new RegraReagrupamentoError(400, recusaDentro(e, x, t, px, pt));
    para = t;
  } else {
    irmao = t;
    const paisT = e.pais(t);
    const doMesmoPai = paisT.length === 1 && paisX.length === 1 && paisT[0].id === paisX[0].id;
    if (!movel && !doMesmoPai) throw new RegraReagrupamentoError(400, fixa(x, px));
    if (movel && pt !== px) {
      throw new RegraReagrupamentoError(400, `Antes ou depois de uma linha, ${NOME_DO_PAPEL[px]} ${x.descricao} vai ao lado de ${OUTRO[px]}, e ${t.descricao} é ${UM[pt]}. Para mudar de soma, solte dentro de ${quemRecebe(px)}.`);
    }
    if (!paisT.length) throw new RegraReagrupamentoError(400, `${t.descricao} não está na soma de nenhuma linha: solte ${NOME_DO_PAPEL[px]} dentro de ${quemRecebe(px)}.`);
    if (paisT.length > 1) throw new RegraReagrupamentoError(409, `${t.descricao} está na soma de mais de uma linha (${paisT.map((p) => p.codigo).join(", ")}): corrija a Metodologia delas antes.`);
    para = paisT[0];
    if (movel && e.papel(para) === "FIXA") throw new RegraReagrupamentoError(400, `${para.descricao} fica fixo: só os custos e as despesas operacionais se reagrupam.`);
  }

  // A conta solta num Subtotal: o Grupo da atribuição dela nele, ou um novo.
  let novoGrupo: NovoGrupo | null = null;
  let subtotalDoNovo: LinhaR | null = null;
  if (px === "CONTA" && e.papel(para) === "SUBTOTAL") {
    if (!x.atribuicao || !x.atribuicaoSigla) throw new RegraReagrupamentoError(400, `A conta ${x.descricao} não tem Atribuição: escolha-a na edição, ou solte-a dentro de um Grupo.`);
    const doSubtotal = e.filhos(para).find((g) => e.papel(g) === "GRUPO" && (g.atribuicaoSigla === x.atribuicaoSigla || g.atribuicao === x.atribuicao));
    if (doSubtotal) para = doSubtotal;
    else {
      const modelo = e.ativas.find((g) => e.papel(g) === "GRUPO" && g.atribuicaoSigla === x.atribuicaoSigla && g.codigo.split(".").length === 3);
      const fim = modelo ? descricaoDeOrigem(modelo.codigo) : slugDaDRE(x.atribuicao);
      const codigo = `${para.grupoSigla}.${x.atribuicaoSigla}.${fim}`;
      if (linhas.some((l) => l.codigo === codigo)) throw new RegraReagrupamentoError(409, `Já existe a linha ${codigo} (inativa ou fora da soma de ${para.descricao}): ative-a ou inclua-a na Metodologia dele, e solte a conta dentro dela.`);
      novoGrupo = { codigo, descricao: modelo?.descricao ?? x.atribuicao, grupo: para.grupo, grupoSigla: para.grupoSigla, atribuicao: x.atribuicao, atribuicaoSigla: x.atribuicaoSigla, tipo: "SUBTOTAL", unidades: [...x.unidades] };
      subtotalDoNovo = para;
    }
  }

  // O mesmo nome no destino: recusa.
  const destinoDasIrmas = novoGrupo ? [] : e.filhos(para).filter((f) => f.id !== x.id);
  if (px === "CONTA") {
    const igual = destinoDasIrmas.find((f) => f.tipo === "ITEM" && (descricaoDeOrigem(f.codigo) === descricaoDeOrigem(x.codigo) || normal(f.descricao) === normal(x.descricao)));
    if (igual && !paisX.some((p) => p.id === para.id)) throw new RegraReagrupamentoError(409, `${para.descricao} já tem a conta ${igual.descricao}: o SIG não junta duas contas. Para ter as duas, mude antes a Descrição de uma delas.`);
  } else if (px === "GRUPO") {
    const igual = destinoDasIrmas.find((f) => e.papel(f) === "GRUPO" && (f.atribuicaoSigla === x.atribuicaoSigla || f.atribuicao === x.atribuicao));
    if (igual && !paisX.some((p) => p.id === para.id)) throw new RegraReagrupamentoError(409, `${para.descricao} já tem o grupo ${igual.descricao}: o SIG não junta dois grupos. Mova as contas de um para o outro, uma a uma, se quiser juntá-los.`);
  } else if (px === "SUBTOTAL") {
    const igual = destinoDasIrmas.find((f) => e.papel(f) === "SUBTOTAL" && f.grupoSigla === x.grupoSigla);
    if (igual && !paisX.some((p) => p.id === para.id)) throw new RegraReagrupamentoError(409, `${para.descricao} já tem o subtotal ${igual.descricao}.`);
  }

  // Só a posição: a mesma soma, sem grupo novo.
  const mesmaSoma = !novoGrupo && paisX.length === 1 && paisX[0].id === para.id;
  const ancora = ancoraDoBloco(e, x, blocoX, pedido.posicao === "DENTRO" ? null : irmao, novoGrupo ? subtotalDoNovo! : para, pedido.posicao);
  const base = {
    linha: { ...ref(x), papel: px },
    bloco: blocoX.map((l) => l.id),
    de: paisX.map(ref),
    novoGrupo,
    ancora,
  };
  if (mesmaSoma) {
    return { tipo: "REORDENAR", ...base, para: ref(para), campos: [], expressoes: [], unidades: [], vazio: null, mudancaDeAtribuicao: null };
  }
  if (!movel) throw new RegraReagrupamentoError(400, fixa(x, px));

  // Os campos: a conta fica com o grupo e a atribuição do destino; o grupo (e as contas dele), com o grupo do Subtotal.
  const campos: Plano["campos"] = [];
  const dosCampos = (l: LinhaR) => ({ grupo: l.grupo, grupoSigla: l.grupoSigla, atribuicao: l.atribuicao, atribuicaoSigla: l.atribuicaoSigla });
  const destinoDosCampos = novoGrupo ?? para;
  if (px === "CONTA") {
    const novo = { grupo: destinoDosCampos.grupo, grupoSigla: destinoDosCampos.grupoSigla, atribuicao: destinoDosCampos.atribuicao, atribuicaoSigla: destinoDosCampos.atribuicaoSigla };
    if (JSON.stringify(novo) !== JSON.stringify(dosCampos(x))) campos.push({ ...ref(x), de: dosCampos(x), para: novo });
  } else if (px === "GRUPO") {
    for (const l of blocoX) if (l.grupoSigla !== para.grupoSigla || l.grupo !== para.grupo) campos.push({ ...ref(l), de: dosCampos(l), para: { ...dosCampos(l), grupo: para.grupo, grupoSigla: para.grupoSigla } });
  }
  const mudancaDeAtribuicao =
    px === "CONTA" && x.grupoSigla === destinoDosCampos.grupoSigla && x.atribuicao && destinoDosCampos.atribuicao && x.atribuicao !== destinoDosCampos.atribuicao
      ? { de: { nome: x.atribuicao, sigla: x.atribuicaoSigla ?? "" }, para: { nome: destinoDosCampos.atribuicao, sigla: destinoDosCampos.atribuicaoSigla ?? "" } }
      : null;

  // As somas: sai de todas as de antes; entra na nova (ao lado do irmão, ou no fim), e o grupo novo entra no Subtotal.
  const expressoes: Plano["expressoes"] = [];
  const semX = new Map<string, string[]>();
  for (const p of paisX) {
    if (p.id === para.id) continue;
    const ts = (e.termos.get(p.id) ?? []).filter((c) => c !== x.codigo);
    semX.set(p.id, ts);
    expressoes.push({ ...ref(p), de: p.expressao, para: comTermos(p.expressao, ts) });
  }
  if (novoGrupo) {
    // A conta sai do Subtotal, se ele a somava direto: passa a contar só pelo grupo novo.
    const ts = [...(e.termos.get(subtotalDoNovo!.id) ?? []).filter((c) => c !== x.codigo), novoGrupo.codigo];
    expressoes.push({ ...ref(subtotalDoNovo!), de: subtotalDoNovo!.expressao, para: comTermos(subtotalDoNovo!.expressao, ts) });
  } else {
    const ts = (e.termos.get(para.id) ?? []).filter((c) => c !== x.codigo);
    const k = irmao ? ts.indexOf(irmao.codigo) : -1;
    if (k >= 0) ts.splice(pedido.posicao === "ANTES" ? k : k + 1, 0, x.codigo);
    else ts.push(x.codigo);
    expressoes.push({ ...ref(para), de: para.expressao, para: comTermos(para.expressao, ts) });
  }

  // As Unidades: o destino (e as somas acima dele) ganham as das linhas do bloco.
  const doBloco = new Set(blocoX.flatMap((l) => l.unidades));
  const unidades: Plano["unidades"] = [];
  for (const a of e.acima(novoGrupo ? subtotalDoNovo! : para)) {
    if (!a.unidades.length) continue;
    const ganha = [...doBloco].filter((u) => !a.unidades.includes(u)).sort((a1, b1) => a1 - b1);
    if (ganha.length) unidades.push({ ...ref(a), ganha });
  }

  // O que fica vazio: a soma de antes sem nenhum termo.
  let vazio: Plano["vazio"] = null;
  for (const p of paisX) {
    if (p.id === para.id || (semX.get(p.id) ?? [null]).length) continue;
    const expressoesSemEle = e.pais(p).map((avo) => {
      const ts = (e.termos.get(avo.id) ?? []).filter((c) => c !== p.codigo);
      // A soma de cima já mudou neste plano (o próprio destino, ou outra soma de antes)?
      const ja = expressoes.find((x1) => x1.id === avo.id);
      const termosDeAgora = ja ? (termosDaSoma(ja.para) ?? []).filter((c) => c !== p.codigo) : ts;
      return { ...ref(avo), de: ja ? ja.para : avo.expressao, para: comTermos(avo.expressao, termosDeAgora) };
    });
    vazio = { ...ref(p), papel: e.papel(p), expressoesSemEle };
    break;
  }

  return { tipo: "REAGRUPAR", ...base, para: ref(novoGrupo ? subtotalDoNovo! : para), campos, expressoes, unidades, vazio, mudancaDeAtribuicao };
}

const quemRecebe = (p: Papel) => (p === "CONTA" ? "um Grupo ou de um Subtotal" : p === "GRUPO" ? "um Subtotal" : "um Total");
const fixa = (x: LinhaR, p: Papel) =>
  p === "TOTAL"
    ? `Os totais ficam fixos: ${x.descricao} não se arrasta. Arraste os subtotais, os grupos e as contas dele.`
    : `${x.descricao} fica fixa (os resultados, as receitas e os impostos sobre elas, o resultado financeiro, o IR/CS e os volumes): só muda de posição ao lado de outra linha da mesma soma.`;
function recusaDentro(e: Estrutura, x: LinhaR, t: LinhaR, px: Papel, pt: Papel) {
  if (pt === "FIXA") return `${t.descricao} fica fixa: só os custos e as despesas operacionais recebem linhas.`;
  const regra = px === "CONTA" ? "A conta vai dentro de um Grupo ou de um Subtotal" : px === "GRUPO" ? "O grupo vai dentro de um Subtotal" : "O subtotal vai dentro de um Total";
  return `${regra}, e ${t.descricao} é ${UM[pt]}. Para pôr ${nome(e, x)} ao lado de ${OUTRO[px]}, solte na metade de cima ou de baixo dela.`;
}

/**
 * Onde o bloco entra: antes do irmão; depois do bloco do irmão; ou no fim do bloco do destino (dentro). As linhas do próprio bloco não
 * contam (ele sai do lugar antes).
 */
function ancoraDoBloco(e: Estrutura, x: LinhaR, blocoX: LinhaR[], irmao: LinhaR | null, destino: LinhaR, posicao: Posicao): Plano["ancora"] {
  const fora = new Set(blocoX.map((l) => l.id));
  if (irmao && posicao === "ANTES") return { antesDe: irmao.id };
  const doBloco = e.bloco(irmao ?? destino).filter((l) => !fora.has(l.id));
  return { depoisDe: (doBloco.at(-1) ?? irmao ?? destino).id };
}

// ------------------------------------------------------------------ a leitura e a gravação

const SELECAO = {
  id: true,
  codigo: true,
  tipo: true,
  grupo: true,
  grupoSigla: true,
  atribuicao: true,
  atribuicaoSigla: true,
  descricao: true,
  expressao: true,
  ordem: true,
  ativo: true,
  unidades: { select: { unidadeNegocio: { select: { codigo: true } } } },
} as const;

/** As linhas do exercício da linha arrastada (todas, também as inativas), na ordem. */
async function linhasDoExercicio(db: Db, linhaId: string) {
  const l = await db.linhaDRE.findUnique({ where: { id: linhaId }, select: { exercicio: true } });
  if (!l) throw new RegraReagrupamentoError(404, "Linha da DRE inexistente.");
  const ls = await db.linhaDRE.findMany({ where: { exercicio: l.exercicio }, orderBy: [{ ordem: "asc" }, { codigo: "asc" }], select: SELECAO });
  return { exercicio: l.exercicio, linhas: ls.map(({ unidades, ...x }) => ({ ...x, unidades: unidades.map((u) => u.unidadeNegocio.codigo) })) as LinhaR[] };
}

/** Os usos que impedem excluir a linha (os mesmos da exclusão pela edição), sem as somas de que ela sai junto. */
async function impedimentoDaExclusao(db: Db, l: Ref, somasQueSaem: Set<string>, exercicio: number) {
  const [contas, resultados, manuais, lancamentos, outras, indicadores] = await Promise.all([
    db.contaResultado.count({ where: { linhaDREId: l.id, exercicio } }),
    db.resultadoApurado.count({ where: { linhaDREId: l.id } }),
    db.lancamentoManual.count({ where: { linhaDREId: l.id } }),
    db.lancamentoContabil.count({ where: { linhaDREId: l.id } }),
    db.linhaDRE.findMany({ where: { exercicio, ativo: true, expressao: { contains: l.codigo } }, select: { id: true, codigo: true } }),
    indicadoresQueCitam(db, l.codigo, exercicio),
  ]);
  const referencias = outras.filter((o) => !somasQueSaem.has(o.id) && o.id !== l.id).map((o) => o.codigo);
  const usos = [
    contas ? `${contas} ${plural(contas, "conta contábil", "contas contábeis")}` : "",
    lancamentos + manuais ? `${lancamentos + manuais} ${plural(lancamentos + manuais, "lançamento", "lançamentos")}` : "",
    resultados ? `${resultados} ${plural(resultados, "valor apurado", "valores apurados")}` : "",
    referencias.length ? `as Metodologias de ${referencias.join(", ")}` : "",
    indicadores.length ? `as fórmulas de ${indicadores.length} ${plural(indicadores.length, "indicador", "indicadores")}` : "",
  ].filter(Boolean);
  return usos.length ? `${l.descricao} tem uso (${usos.join(", ")}): só pode ser inativado.` : null;
}

/** Os indicadores do exercício que citam a linha (na fórmula ou no peso): a linha inativa ou excluída deixa de ter valor neles. */
async function indicadoresQueCitam(db: Db, codigo: string, exercicio: number) {
  const is = await db.indicadorEstrutura.findMany({ where: { exercicio, OR: [{ formula: { contains: codigo } }, { peso: { contains: codigo } }] }, select: { nome: true } });
  return is.map((i) => i.nome).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** As contas contábeis e os centros de custo que a mudança atualiza (o Departamento e a Atribuição das linhas movidas). */
type DepartamentoQueMuda = { id: string; nome: string; unidade: string; de: string[]; para: string[] };
async function classificacoesDoPlano(db: Db, plano: Plano, exercicio: number, linhas: LinhaR[]) {
  const itens = plano.campos.filter((c) => c.de.grupo !== c.para.grupo || c.de.atribuicao !== c.para.atribuicao);
  if (!itens.length) return { contas: [] as Array<{ id: string; departamento: string; atribuicao: string | null }>, centros: [] as Array<{ id: string; nome: string; departamento: string; departamentoSigla: string }>, departamentos: [] as DepartamentoQueMuda[] };
  const porLinha = new Map(itens.map((c) => [c.id, c.para]));
  const contas = await db.contaResultado.findMany({ where: { exercicio, linhaDREId: { in: [...porLinha.keys()] } }, select: { id: true, linhaDREId: true, departamento: true, atribuicao: true } });
  const novas = contas
    .map((c) => ({ id: c.id, departamento: porLinha.get(c.linhaDREId!)!.grupo, atribuicao: porLinha.get(c.linhaDREId!)!.atribuicao, antes: c }))
    .filter((c) => c.antes.departamento !== c.departamento || c.antes.atribuicao !== c.atribuicao);
  // O centro de custo do grupo de antes passa ao novo quando nenhuma conta contábil fica no grupo de antes.
  const centros: Array<{ id: string; nome: string; departamento: string; departamentoSigla: string }> = [];
  const gruposDeAntes = new Map<string, { grupo: string; grupoSigla: string }>();
  for (const c of itens) if (c.de.grupo !== c.para.grupo) gruposDeAntes.set(c.de.grupo, { grupo: c.para.grupo, grupoSigla: c.para.grupoSigla });
  for (const [antes, depois] of gruposDeAntes) {
    const ficam = await db.contaResultado.count({ where: { exercicio, ativo: true, departamento: antes, id: { notIn: novas.map((c) => c.id) } } });
    if (ficam) continue;
    const cs = await db.centroCusto.findMany({ where: { exercicio, departamento: antes }, select: { id: true, codigoRM: true, nomeControladoria: true, nomeRM: true } });
    for (const c of cs) centros.push({ id: c.id, nome: `${c.codigoRM ?? ""} ${c.nomeControladoria ?? c.nomeRM}`.trim(), departamento: depois.grupo, departamentoSigla: depois.grupoSigla });
  }
  return { contas: novas.map(({ antes: _a, ...c }) => c), centros, departamentos: await departamentosDoPlano(db, plano, exercicio, linhas) };
}

/**
 * Os Departamentos que mudam (21/12/2026, decisão do Adão: "ao arrastar, também deve mudar o Departamento"): o grupo novo que ainda
 * não é de nenhum departamento ativo (como o CF) entra nos departamentos do grupo de antes, nas unidades das linhas movidas; o grupo
 * de antes sai deles quando fica sem contas ativas. Um grupo que já é de um departamento fica como está (as linhas movidas passam a
 * ser dele).
 */
async function departamentosDoPlano(db: Db, plano: Plano, exercicio: number, linhas: LinhaR[]): Promise<DepartamentoQueMuda[]> {
  const trocas = new Map<string, string>();
  for (const c of plano.campos) if (c.de.grupoSigla !== c.para.grupoSigla) trocas.set(c.de.grupoSigla, c.para.grupoSigla);
  if (!trocas.size) return [];
  const ds = await db.departamento.findMany({
    where: { exercicio },
    orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    select: { id: true, nome: true, ativo: true, gruposDRE: true, unidadeNegocio: { select: { codigo: true, nome: true } } },
  });
  const movidas = new Set(plano.campos.map((c) => c.id));
  const porId = new Map(linhas.map((l) => [l.id, l]));
  const unidadesMovidas = new Set(plano.campos.flatMap((c) => porId.get(c.id)?.unidades ?? []));
  const novos = new Map(ds.map((d) => [d.id, [...d.gruposDRE]]));
  for (const [antes, depois] of trocas) {
    if (!ds.some((d) => d.ativo && d.gruposDRE.includes(depois))) {
      for (const d of ds) if (d.gruposDRE.includes(antes) && unidadesMovidas.has(d.unidadeNegocio.codigo) && !novos.get(d.id)!.includes(depois)) novos.get(d.id)!.push(depois);
    }
    const restam = linhas.some((l) => l.ativo && l.tipo === "ITEM" && l.grupoSigla === antes && !movidas.has(l.id));
    if (!restam) for (const d of ds) novos.set(d.id, novos.get(d.id)!.filter((g) => g !== antes));
  }
  return ds
    .filter((d) => novos.get(d.id)!.join("|") !== d.gruposDRE.join("|"))
    .map((d) => ({ id: d.id, nome: d.nome, unidade: d.unidadeNegocio.nome, de: d.gruposDRE, para: novos.get(d.id)! }));
}

/** O plano para o modal: o que muda, as classificações e se o vazio pode ser excluído. */
export async function planoDoReagrupamento(pedido: Pedido) {
  const db = getPrismaClient();
  const { exercicio, linhas } = await linhasDoExercicio(db, pedido.linhaId);
  const plano = planejar(linhas, pedido);
  const classificacoes = await classificacoesDoPlano(db, plano, exercicio, linhas);
  const exclusao = plano.vazio ? await impedimentoDaExclusao(db, plano.vazio, new Set(plano.vazio.expressoesSemEle.map((x) => x.id)), exercicio) : null;
  const unidades = await db.unidadeNegocio.findMany({ where: { exercicio }, select: { codigo: true, nome: true } });
  return {
    ...plano,
    nomesDasUnidades: Object.fromEntries(unidades.map((u) => [u.codigo, u.nome])) as Record<number, string>,
    classificacoes: {
      contas: classificacoes.contas.length,
      centros: classificacoes.centros.map((c) => c.nome),
      departamentos: classificacoes.departamentos.map((d) => `${d.nome} (${d.unidade}): ${d.de.join(", ") || "—"} → ${d.para.join(", ") || "—"}`),
    },
    vazioPodeExcluir: plano.vazio ? !exclusao : false,
    vazioMotivo: exclusao,
    vazioNosIndicadores: plano.vazio ? await indicadoresQueCitam(db, plano.vazio.codigo, exercicio) : [],
  };
}

/** Insere o bloco na posição (as demais linhas na ordem de antes) e renumera de 1 em diante, só as que mudam. */
async function reposicionar(tx: Tx, linhas: LinhaR[], bloco: string[], ancora: Plano["ancora"], novoId: string | null) {
  const noBloco = new Set(bloco);
  const resto = linhas.filter((l) => !noBloco.has(l.id)).map((l) => l.id);
  const movidas = [...(novoId ? [novoId] : []), ...linhas.filter((l) => noBloco.has(l.id)).map((l) => l.id)];
  const alvo = "antesDe" in ancora ? ancora.antesDe : ancora.depoisDe;
  const k = resto.indexOf(alvo);
  resto.splice(k < 0 ? resto.length : "antesDe" in ancora ? k : k + 1, 0, ...movidas);
  const ordemDe = new Map(linhas.map((l) => [l.id, l.ordem]));
  for (const [i, id] of resto.entries()) if (ordemDe.get(id) !== i + 1) await tx.linhaDRE.update({ where: { id }, data: { ordem: i + 1 } });
}

export type OpcoesDoReagrupamento = { atualizarClassificacoes: boolean; vazio: Vazio | null };

/**
 * Grava o arrastar: confere o plano de novo (com os dados de agora), cria o grupo novo, troca os campos, as somas e as Unidades,
 * inativa ou exclui o que ficou vazio, põe o bloco na posição, atualiza as classificações (se pedido) e registra na Auditoria.
 * Depois, reclassifica as competências ainda não apuradas e diz quais apuradas pedem reapurar.
 */
export async function aplicarReagrupamento(pedido: Pedido, opcoes: OpcoesDoReagrupamento, usuarioId: string) {
  const prisma = getPrismaClient();
  const resultado = await prisma.$transaction(
    async (tx) => {
      const { exercicio, linhas } = await linhasDoExercicio(tx, pedido.linhaId);
      const plano = planejar(linhas, pedido);
      if (plano.vazio && !opcoes.vazio) throw new RegraReagrupamentoError(409, `${plano.vazio.descricao} fica sem nenhuma linha na soma: escolha Inativar ou Excluir.`);
      const unidadesDoExercicio = new Map((await tx.unidadeNegocio.findMany({ where: { exercicio }, select: { id: true, codigo: true } })).map((u) => [u.codigo, u.id]));
      let novoId: string | null = null;
      if (plano.novoGrupo) {
        const g = plano.novoGrupo;
        const criado = await tx.linhaDRE.create({
          data: { codigo: g.codigo, descricao: g.descricao, tipo: g.tipo as Prisma.LinhaDREUncheckedCreateInput["tipo"], grupo: g.grupo, grupoSigla: g.grupoSigla, atribuicao: g.atribuicao, atribuicaoSigla: g.atribuicaoSigla, expressao: plano.linha.codigo, ordem: linhas.length + 1, ativo: true, exercicio },
          select: { id: true },
        });
        novoId = criado.id;
        const ids = g.unidades.map((u) => unidadesDoExercicio.get(u)).filter((u): u is string => !!u);
        if (ids.length) await tx.linhaDREUnidade.createMany({ data: ids.map((unidadeNegocioId) => ({ linhaDREId: criado.id, unidadeNegocioId })) });
      }
      for (const c of plano.campos) await tx.linhaDRE.update({ where: { id: c.id }, data: c.para });
      for (const x of plano.expressoes) await tx.linhaDRE.update({ where: { id: x.id }, data: { expressao: x.para } });
      for (const u of plano.unidades) {
        const ids = u.ganha.map((c) => unidadesDoExercicio.get(c)).filter((v): v is string => !!v);
        if (ids.length) await tx.linhaDREUnidade.createMany({ data: ids.map((unidadeNegocioId) => ({ linhaDREId: u.id, unidadeNegocioId })), skipDuplicates: true });
      }
      if (plano.vazio) {
        for (const x of plano.vazio.expressoesSemEle) await tx.linhaDRE.update({ where: { id: x.id }, data: { expressao: x.para } });
        if (opcoes.vazio === "EXCLUIR") {
          const impedimento = await impedimentoDaExclusao(tx, plano.vazio, new Set(plano.vazio.expressoesSemEle.map((x) => x.id)), exercicio);
          if (impedimento) throw new RegraReagrupamentoError(409, impedimento);
          await tx.linhaDRE.delete({ where: { id: plano.vazio.id } });
        } else await tx.linhaDRE.update({ where: { id: plano.vazio.id }, data: { ativo: false, expressao: null } });
      }
      const restantes = plano.vazio && opcoes.vazio === "EXCLUIR" ? linhas.filter((l) => l.id !== plano.vazio!.id) : linhas;
      await reposicionar(tx, restantes, plano.bloco, plano.ancora, novoId);
      // A troca da Atribuição dentro do mesmo grupo: o registro das Pendências (os passos guiados das competências e dos cenários).
      if (plano.mudancaDeAtribuicao) {
        await tx.mudancaAtribuicao.create({
          data: { linhaDREId: plano.linha.id, de: plano.mudancaDeAtribuicao.de.nome, deSigla: plano.mudancaDeAtribuicao.de.sigla, para: plano.mudancaDeAtribuicao.para.nome, paraSigla: plano.mudancaDeAtribuicao.para.sigla, usuarioId },
        });
      }
      const classificacoes = opcoes.atualizarClassificacoes ? await classificacoesDoPlano(tx, plano, exercicio, linhas) : { contas: [], centros: [], departamentos: [] as DepartamentoQueMuda[] };
      for (const c of classificacoes.contas) await tx.contaResultado.update({ where: { id: c.id }, data: { departamento: c.departamento, atribuicao: c.atribuicao } });
      for (const c of classificacoes.centros) await tx.centroCusto.update({ where: { id: c.id }, data: { departamento: c.departamento, departamentoSigla: c.departamentoSigla } });
      for (const d of classificacoes.departamentos) await tx.departamento.update({ where: { id: d.id }, data: { gruposDRE: d.para } });
      await auditar({
        usuarioId,
        acao: "ALTERACAO",
        entidade: "linha_dre",
        entidadeId: plano.linha.id,
        metadados: {
          reagrupamento: true,
          tipo: plano.tipo,
          linha: plano.linha.codigo,
          de: plano.de.map((d) => d.codigo),
          para: plano.para?.codigo ?? null,
          novoGrupo: plano.novoGrupo?.codigo ?? null,
          campos: plano.campos.map((c) => `${c.codigo}: ${c.de.grupoSigla}${c.de.atribuicaoSigla ? `·${c.de.atribuicaoSigla}` : ""} → ${c.para.grupoSigla}${c.para.atribuicaoSigla ? `·${c.para.atribuicaoSigla}` : ""}`),
          expressoes: [...plano.expressoes, ...(plano.vazio?.expressoesSemEle ?? [])].map((x) => `${x.codigo}: ${x.de ?? "—"} → ${x.para ?? "—"}`),
          unidades: plano.unidades.map((u) => `${u.codigo}: + ${u.ganha.join(", ")}`),
          vazio: plano.vazio ? `${plano.vazio.codigo}: ${opcoes.vazio === "EXCLUIR" ? "excluído" : "inativado"}` : null,
          classificacoes: {
            contas: classificacoes.contas.length,
            centros: classificacoes.centros.map((c) => c.nome),
            departamentos: classificacoes.departamentos.map((d) => `${d.nome} (${d.unidade}): ${d.de.join(", ")} → ${d.para.join(", ")}`),
          },
        },
      });
      return { plano, classificacoes };
    },
    { timeout: 120_000 },
  );

  // Depois de gravar: as competências ainda não apuradas se reclassificam (as contas e os centros mudaram); as apuradas e abertas pedem
  // reapurar (a assinatura dos Cadastros Gerais mudou).
  const abertas = await prisma.competencia.findMany({ where: { status: { not: "FECHADA" } }, select: { id: true, ano: true, mes: true, apuradaEm: true }, orderBy: [{ ano: "asc" }, { mes: "asc" }] });
  const rotulo = (c: { ano: number; mes: number }) => `${String(c.mes).padStart(2, "0")}/${c.ano}`;
  const reclassificadas: string[] = [];
  if (resultado.classificacoes.contas.length || resultado.classificacoes.centros.length || resultado.classificacoes.departamentos.length) {
    for (const c of abertas.filter((x) => !x.apuradaEm)) {
      await classificacaoService.classificarCompetencia(c.id);
      reclassificadas.push(rotulo(c));
    }
  }
  return { aviso: avisoDoReagrupamento(resultado.plano, resultado.classificacoes, opcoes), reclassificadas, apuradasPorReapurar: abertas.filter((x) => x.apuradaEm).map(rotulo) };
}

function avisoDoReagrupamento(plano: Plano, cl: { contas: unknown[]; centros: Array<{ nome: string }>; departamentos: DepartamentoQueMuda[] }, opcoes: OpcoesDoReagrupamento) {
  if (plano.tipo === "REORDENAR") return "Ordem gravada.";
  const partes = [`${plano.linha.descricao} passou para ${plano.para?.descricao ?? "—"}${plano.novoGrupo ? ` (no grupo novo ${plano.novoGrupo.descricao}, ${plano.novoGrupo.codigo})` : ""}.`];
  if (plano.unidades.length) partes.push(`${plural(plano.unidades.length, "Uma linha ganhou", `${plano.unidades.length} linhas ganharam`)} Unidades.`);
  if (plano.vazio) partes.push(`${plano.vazio.descricao} ficou vazio e foi ${opcoes.vazio === "EXCLUIR" ? "excluído" : "inativado"}.`);
  if (cl.contas.length) partes.push(`${cl.contas.length} ${plural(cl.contas.length, "conta contábil teve", "contas contábeis tiveram")} o Departamento ou a Atribuição atualizados.`);
  if (cl.departamentos.length) partes.push(`${plural(cl.departamentos.length, "O departamento", "Os departamentos")} ${cl.departamentos.map((d) => `${d.nome} (${d.unidade})`).join(", ")} ${plural(cl.departamentos.length, "ficou", "ficaram")} com os grupos ${cl.departamentos.map((d) => d.para.join(", ") || "—").join("; ")}.`);
  if (cl.centros.length) partes.push(`${plural(cl.centros.length, "O centro de custo", "Os centros de custo")} ${cl.centros.map((c) => c.nome).join(", ")} ${plural(cl.centros.length, "passou", "passaram")} ao departamento novo.`);
  return partes.join(" ");
}

// ------------------------------------------------------------------ as Unidades da regra de rateio de um centro e de uma conta

/** A unidade de cada destino de uma regra de chave e a de cada balde direto (o UNIDADE: a Matriz e a Filial, pela filial). */
const UNIDADE_DO_DESTINO: Record<string, number> = { MATRIZ: 1, FILIAL: 2, MONTAGEM: 3, COMPLEMENTAR: 3 };
const UNIDADES_DO_BALDE: Record<string, number[]> = { MATRIZ: [1], FILIAL: [2], UNIDADE: [1, 2], OBRAS: [3], COMPLEMENTAR: [3], DESPESAS: [4], RN: [5], EXTRA: [6], LEBEN: [7] };

/** As unidades a que uma regra de rateio leva: numa chave, as dos destinos com percentual; num balde direto, a dele. */
export async function unidadesDaRegra(db: Db, rateioId: string | null | undefined): Promise<number[]> {
  if (!rateioId) return [];
  const r = await db.rateio.findUnique({ where: { id: rateioId }, select: { chave: true, balde: true, regras: { select: { destino: true, percentualFixo: true } } } });
  if (!r) return [];
  if (r.chave) return [...new Set(r.regras.filter((x) => x.percentualFixo === null || Number(x.percentualFixo) > 0).map((x) => UNIDADE_DO_DESTINO[x.destino]).filter((u): u is number => !!u))];
  return UNIDADES_DO_BALDE[r.balde ?? ""] ?? [];
}

/**
 * As linhas dadas (só as contas dos custos e das despesas operacionais, sem os blocos fixos) ganham as unidades que ainda não têm, e as
 * somas acima delas também (o destino ganha as Unidades das linhas, como no arrastar). Devolve o que mudou (linha → unidades).
 */
async function ganharUnidades(db: Db, exercicio: number, linhaIds: string[], daRegra: number[]) {
  const ls = await db.linhaDRE.findMany({ where: { exercicio }, orderBy: [{ ordem: "asc" }, { codigo: "asc" }], select: SELECAO });
  const linhas = ls.map(({ unidades, ...x }) => ({ ...x, unidades: unidades.map((u) => u.unidadeNegocio.codigo) })) as LinhaR[];
  const e = montarEstrutura(linhas);
  const ganham = new Map<string, { l: LinhaR; unidades: Set<number> }>();
  for (const id of new Set(linhaIds)) {
    const l = linhas.find((x) => x.id === id);
    if (!l || l.tipo !== "ITEM" || e.papel(l) !== "CONTA") continue;
    const faltam = daRegra.filter((u) => !l.unidades.includes(u));
    if (!faltam.length) continue;
    for (const a of e.acima(l)) {
      if (a.id !== l.id && !a.unidades.length) continue;
      const falta = faltam.filter((u) => !a.unidades.includes(u));
      if (!falta.length) continue;
      const g = ganham.get(a.id) ?? { l: a, unidades: new Set<number>() };
      for (const u of falta) g.unidades.add(u);
      ganham.set(a.id, g);
    }
  }
  if (!ganham.size) return ganham;
  const idDa = new Map((await db.unidadeNegocio.findMany({ where: { exercicio }, select: { id: true, codigo: true } })).map((u) => [u.codigo, u.id]));
  for (const { l, unidades: us } of ganham.values()) {
    const ids = [...us].map((u) => idDa.get(u)).filter((u): u is string => !!u);
    if (ids.length) await db.linhaDREUnidade.createMany({ data: ids.map((unidadeNegocioId) => ({ linhaDREId: l.id, unidadeNegocioId })), skipDuplicates: true });
  }
  return ganham;
}

/** O texto do aviso e o registro na Auditoria das unidades que as linhas ganharam pela regra de um centro ou de uma conta. */
async function avisoDasUnidades(db: Db, exercicio: number, ganham: Awaited<ReturnType<typeof ganharUnidades>>, daRegra: number[], regra: string, quem: string, usuarioId: string | null | undefined) {
  if (!ganham.size) return null;
  const nomeDa = new Map((await db.unidadeNegocio.findMany({ where: { exercicio }, select: { codigo: true, nome: true } })).map((u) => [u.codigo, u.nome]));
  const contas = [...ganham.values()].filter((g) => g.l.tipo === "ITEM").length;
  const nomes = daRegra.map((u) => nomeDa.get(u) ?? String(u));
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0];
  await auditar({
    usuarioId: usuarioId ?? null,
    acao: "ALTERACAO",
    entidade: "linha_dre",
    entidadeId: [...ganham.keys()][0],
    metadados: { unidadesDaRegra: true, origem: quem, regra, linhas: [...ganham.values()].map((g) => `${g.l.codigo}: + ${[...g.unidades].sort().join(", ")}`) },
  });
  const somas = ganham.size - contas;
  const linhas = `${contas} ${plural(contas, "conta da DRE", "contas da DRE")}${somas ? ` e ${somas} ${plural(somas, "soma acima delas", "somas acima delas")}` : ""}`;
  return `A regra ${regra} leva os lançamentos ${quem} a ${lista}: ${linhas} ${plural(ganham.size, "passou", "passaram")} a aparecer ${plural(nomes.length, "nessa unidade", "nessas unidades")} (Estrutura da DRE, coluna Unidades).`;
}

/**
 * As Unidades da regra de rateio de um centro de custo nas linhas da DRE (20/12/2026, base teste 3600: a chave Logística leva os custos
 * da Logística à Matriz e à Filial): as linhas em que os lançamentos do centro caem no exercício dele ganham as unidades da regra.
 * Sem isso, os lançamentos rateados ficariam sem aba de resultado. Devolve o texto do aviso (nulo quando nada muda).
 */
export async function unidadesDaRegraNasLinhas(db: Db, centroId: string, usuarioId: string | null | undefined) {
  const c = await db.centroCusto.findUnique({ where: { id: centroId }, select: { exercicio: true, codigoRM: true, nomeRM: true, nomeControladoria: true, balde: true, rateioId: true, rateio: { select: { nome: true } } } });
  if (!c?.balde) return null;
  const daRegra = await unidadesDaRegra(db, c.rateioId);
  if (!daRegra.length) return null;
  const usadas = await db.lancamentoContabil.findMany({ where: { centroCustoId: centroId, competencia: { ano: c.exercicio }, linhaDREId: { not: null } }, distinct: ["linhaDREId"], select: { linhaDREId: true } });
  if (!usadas.length) return null;
  const ganham = await ganharUnidades(db, c.exercicio, usadas.map((u) => u.linhaDREId!), daRegra);
  const centro = `${c.codigoRM ?? ""} ${c.nomeControladoria ?? c.nomeRM}`.trim();
  return avisoDasUnidades(db, c.exercicio, ganham, daRegra, c.rateio?.nome ?? c.balde, `do centro ${centro}`, usuarioId);
}

/**
 * As Unidades da regra de rateio de uma conta de resultado na linha da DRE dela (21/12/2026, base teste 3600, como a do centro): os
 * lançamentos que seguem a regra da conta (de obras, de centros fora do cadastro e sem centro) caem nas unidades dela.
 */
export async function unidadesDaRegraNaLinhaDaConta(db: Db, contaId: string, usuarioId: string | null | undefined) {
  const c = await db.contaResultado.findUnique({ where: { id: contaId }, select: { exercicio: true, reduzido: true, descricao: true, linhaDREId: true, rateioId: true, balde: true, rateio: { select: { nome: true } } } });
  if (!c?.linhaDREId || !c.balde) return null;
  const daRegra = await unidadesDaRegra(db, c.rateioId);
  if (!daRegra.length) return null;
  const ganham = await ganharUnidades(db, c.exercicio, [c.linhaDREId], daRegra);
  return avisoDasUnidades(db, c.exercicio, ganham, daRegra, c.rateio?.nome ?? c.balde, `sem centro de custo da conta ${c.reduzido} ${c.descricao}`, usuarioId);
}
