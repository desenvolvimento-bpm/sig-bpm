import { env } from "../../config/env.js";
import { getPrismaClient } from "../../config/prisma.js";
import { parseXml } from "../../lib/xml.js";
import { ehCentroDeObra } from "../classificacao/centrosObra.js";
import { realizarConsultaSql } from "../totvs/consultaSql.js";

/**
 * O Consultar RM dos Cadastros Gerais (15/12/2026, pedido do Adão): as diferenças entre os Centros de Custo e as Contas de
 * Resultado do SIG (do exercício da tela) e os cadastros do TOTVS RM, uma linha por registro, com os valores do RM nos campos
 * do formulário de edição (`sugeridos`), que a tela abre destacados para conferir e gravar. Só lê o RM: nada é gravado aqui.
 *
 * As sentenças trazem o cadastro inteiro: GCCUSTO (`SELECT * FROM GCCUSTO`, todas as coligadas) e BPM.CONTR.009 (o plano de
 * contas, no Saldus). As BPM.TI.RetCC e BPM.TI.CConta, da sincronização do TI, só trazem as mudanças dos últimos dias.
 */
// O plano de contas inteiro tem 13 mil contas (4 MB): o RM chega a levar mais de um minuto.
export const SENTENCA_CENTROS_DO_RM = { sentenca: "GCCUSTO", codSistema: "T", timeoutMs: 60_000 } as const;
export const SENTENCA_CONTAS_DO_RM = { sentenca: "BPM.CONTR.009", codSistema: "C", timeoutMs: 120_000 } as const;

/** A recusa do Consultar RM: o cadastro sem a consulta (404) ou o RM que não respondeu (502). */
export class ConsultaRmError extends Error {
  constructor(
    readonly status: 404 | 502,
    message: string,
  ) {
    super(message);
  }
}

export type TipoDaDiferenca = "FORA_DO_SIG" | "SEM_CODIGO" | "DIFERENTE" | "FORA_DO_RM";

/** Um campo que difere: o rótulo, o valor no SIG e o do RM, como a tela os mostra. */
export type CampoDiferente = { campo: string; rotulo: string; sig: string; rm: string };

export type DiferencaDoRm = {
  /** O Código RM do centro ou o Reduzido da conta (no SIG, ou no RM quando falta no SIG). */
  chave: string;
  /** O nome do centro (Nome no RM) ou a descrição da conta: a do SIG, ou a do RM quando falta no SIG. */
  nome: string;
  tipo: TipoDaDiferenca;
  campos: CampoDiferente[];
  /** O registro do SIG a editar; nulo: o Novo. */
  id: string | null;
  /** Os campos do formulário com os valores do RM (vazio em FORA_DO_RM: não há o que trazer). */
  sugeridos: Record<string, unknown>;
};

export type ConsultaDoRm = {
  entidade: "centros-custo" | "contas-resultado";
  sentenca: string;
  consultadoEm: string;
  /** Quantos registros o RM trouxe e quantos foram comparados (os centros da coligada, sem os de obra; as contas do grupo 3). */
  lidosNoRm: number;
  comparadosDoRm: number;
  noSig: number;
  diferencas: DiferencaDoRm[];
};

/** O texto para comparar: sem os espaços repetidos (também o não separável) e em maiúsculas. */
const normal = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toUpperCase();
/** O texto como o RM o manda, sem os espaços nas pontas; vazio vira nulo. */
const limpo = (v: unknown) => {
  const t = typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  return t === "" ? null : t;
};
const simNao = (b: boolean) => (b ? "Sim" : "Não");

async function linhasDoRm(xml: string): Promise<Array<Record<string, unknown>>> {
  const doc = await parseXml<{ NewDataSet?: { Resultado?: unknown } }>(xml);
  const bruto = doc?.NewDataSet?.Resultado;
  return (bruto === undefined ? [] : Array.isArray(bruto) ? bruto : [bruto]) as Array<Record<string, unknown>>;
}

// ------------------------------------------------------------------ centros
export type CentroDoRm = { coligada: number; codigo: string; nome: string; ativo: boolean };
export type CentroDoSig = { id: string; codigoRM: string | null; nomeRM: string; coligada: number | null; ativo: boolean };

export function centrosDoRm(linhas: Array<Record<string, unknown>>): CentroDoRm[] {
  const saida: CentroDoRm[] = [];
  for (const l of linhas) {
    const codigo = limpo(l.CODCCUSTO);
    if (!codigo) continue;
    const ativo = limpo(l.ATIVO);
    saida.push({ coligada: Number(limpo(l.CODCOLIGADA) ?? 0), codigo, nome: limpo(l.NOME) ?? "", ativo: ativo === "T" || ativo === "1" });
  }
  return saida;
}

/**
 * As diferenças dos centros. Do RM, só os da coligada do SIG e sem os de obra (1.98 e 1.99, que o cadastro não tem). Ligados pelo
 * Código RM; o centro do SIG sem código se liga ao do RM de mesmo nome que nenhum centro do SIG tem (o código vem do RM). O centro
 * do SIG sem código e sem nome igual no RM é só da controladoria: não é diferença.
 */
export function compararCentros(sig: CentroDoSig[], rm: CentroDoRm[], coligada: number): { comparados: number; diferencas: DiferencaDoRm[] } {
  const doRm = rm.filter((c) => c.coligada === coligada && !ehCentroDeObra(c.codigo));
  const porCodigo = new Map(doRm.map((c) => [c.codigo, c]));
  const ligados = new Set<string>();
  const diferencas: DiferencaDoRm[] = [];

  for (const s of sig) {
    if (!s.codigoRM) continue;
    const r = porCodigo.get(s.codigoRM);
    if (!r) {
      // O código de obra no cadastro (não deveria haver) não é comparado.
      if (!ehCentroDeObra(s.codigoRM)) diferencas.push({ chave: s.codigoRM, nome: s.nomeRM, tipo: "FORA_DO_RM", campos: [], id: s.id, sugeridos: {} });
      continue;
    }
    ligados.add(r.codigo);
    const campos: CampoDiferente[] = [];
    const sugeridos: Record<string, unknown> = {};
    if (normal(s.nomeRM) !== normal(r.nome)) {
      campos.push({ campo: "nomeRM", rotulo: "Nome no RM", sig: s.nomeRM, rm: r.nome });
      sugeridos.nomeRM = r.nome;
    }
    if (s.coligada !== r.coligada) {
      campos.push({ campo: "coligada", rotulo: "Coligada", sig: s.coligada === null ? "—" : String(s.coligada), rm: String(r.coligada) });
      sugeridos.coligada = r.coligada;
    }
    if (s.ativo !== r.ativo) {
      campos.push({ campo: "ativo", rotulo: "Ativo", sig: simNao(s.ativo), rm: simNao(r.ativo) });
      sugeridos.ativo = r.ativo;
    }
    if (campos.length) diferencas.push({ chave: s.codigoRM, nome: s.nomeRM, tipo: "DIFERENTE", campos, id: s.id, sugeridos });
  }

  // O centro do SIG sem código: o do RM de mesmo nome, ainda sem centro no SIG (um só: com dois de mesmo nome, nenhum).
  const semLigacao = doRm.filter((r) => !ligados.has(r.codigo));
  for (const s of sig) {
    if (s.codigoRM) continue;
    const iguais = semLigacao.filter((r) => normal(r.nome) === normal(s.nomeRM) && !ligados.has(r.codigo));
    if (iguais.length !== 1) continue;
    const r = iguais[0];
    ligados.add(r.codigo);
    const campos: CampoDiferente[] = [{ campo: "codigoRM", rotulo: "Código RM", sig: "—", rm: r.codigo }];
    const sugeridos: Record<string, unknown> = { codigoRM: r.codigo };
    if (s.coligada !== r.coligada) {
      campos.push({ campo: "coligada", rotulo: "Coligada", sig: s.coligada === null ? "—" : String(s.coligada), rm: String(r.coligada) });
      sugeridos.coligada = r.coligada;
    }
    if (s.ativo !== r.ativo) {
      campos.push({ campo: "ativo", rotulo: "Ativo", sig: simNao(s.ativo), rm: simNao(r.ativo) });
      sugeridos.ativo = r.ativo;
    }
    diferencas.push({ chave: r.codigo, nome: s.nomeRM, tipo: "SEM_CODIGO", campos, id: s.id, sugeridos });
  }

  // Os do RM sem centro no SIG: só os ativos (o inativo que o SIG não tem não pede nada).
  for (const r of doRm) {
    if (ligados.has(r.codigo) || !r.ativo) continue;
    diferencas.push({
      chave: r.codigo,
      nome: r.nome,
      tipo: "FORA_DO_SIG",
      campos: [
        { campo: "codigoRM", rotulo: "Código RM", sig: "—", rm: r.codigo },
        { campo: "nomeRM", rotulo: "Nome no RM", sig: "—", rm: r.nome },
      ],
      id: null,
      sugeridos: { codigoRM: r.codigo, nomeRM: r.nome, coligada: r.coligada, ativo: true },
    });
  }
  return { comparados: doRm.length, diferencas: ordenar(diferencas) };
}

// ------------------------------------------------------------------- contas
export type ContaDoRm = { reduzido: string; conta: string; descricao: string; tipoConta: "ANALITICA" | "SINTETICA" };
export type ContaDoSig = { id: string; reduzido: string; conta: string; descricao: string; tipoConta: string };

export function contasDoRm(linhas: Array<Record<string, unknown>>): ContaDoRm[] {
  const saida: ContaDoRm[] = [];
  for (const l of linhas) {
    const reduzido = limpo(l.CD_REDUZIDO);
    const conta = limpo(l.CD_CONTA);
    if (!reduzido || !conta) continue;
    saida.push({ reduzido, conta, descricao: limpo(l.DESCRICAO) ?? "", tipoConta: normal(limpo(l.TIPO)).startsWith("SINT") ? "SINTETICA" : "ANALITICA" });
  }
  return saida;
}

const rotuloDoTipo = (t: string) => (t === "SINTETICA" ? "Sintética" : "Analítica");
/** O grupo 3 do plano (a DRE): o que o balancete traz. */
const doResultado = (conta: string) => conta === "3" || conta.startsWith("3.");

/**
 * As diferenças das contas, pelo Reduzido. A conta do SIG que está no RM compara a Conta, a Descrição e o Tipo (a descrição pode
 * ser um nome da controladoria, de propósito: a tela deixa a escolha a quem confere). Do RM sem conta no SIG, só as do grupo 3.
 */
export function compararContas(sig: ContaDoSig[], rm: ContaDoRm[]): { comparados: number; diferencas: DiferencaDoRm[] } {
  const porReduzido = new Map(rm.map((c) => [c.reduzido, c]));
  const noSig = new Set(sig.map((c) => c.reduzido));
  const diferencas: DiferencaDoRm[] = [];
  for (const s of sig) {
    const r = porReduzido.get(s.reduzido);
    if (!r) {
      diferencas.push({ chave: s.reduzido, nome: s.descricao, tipo: "FORA_DO_RM", campos: [], id: s.id, sugeridos: {} });
      continue;
    }
    const campos: CampoDiferente[] = [];
    const sugeridos: Record<string, unknown> = {};
    if (s.conta !== r.conta) {
      campos.push({ campo: "conta", rotulo: "Conta", sig: s.conta, rm: r.conta });
      sugeridos.conta = r.conta;
    }
    if (normal(s.descricao) !== normal(r.descricao)) {
      campos.push({ campo: "descricao", rotulo: "Descrição", sig: s.descricao, rm: r.descricao });
      sugeridos.descricao = r.descricao;
    }
    if (s.tipoConta !== r.tipoConta) {
      campos.push({ campo: "tipoConta", rotulo: "Tipo", sig: rotuloDoTipo(s.tipoConta), rm: rotuloDoTipo(r.tipoConta) });
      sugeridos.tipoConta = r.tipoConta;
    }
    if (campos.length) diferencas.push({ chave: s.reduzido, nome: s.descricao, tipo: "DIFERENTE", campos, id: s.id, sugeridos });
  }
  const doGrupo = rm.filter((r) => doResultado(r.conta));
  for (const r of doGrupo) {
    if (noSig.has(r.reduzido)) continue;
    diferencas.push({
      chave: r.reduzido,
      nome: r.descricao,
      tipo: "FORA_DO_SIG",
      campos: [
        { campo: "conta", rotulo: "Conta", sig: "—", rm: r.conta },
        { campo: "descricao", rotulo: "Descrição", sig: "—", rm: r.descricao },
        { campo: "tipoConta", rotulo: "Tipo", sig: "—", rm: rotuloDoTipo(r.tipoConta) },
      ],
      id: null,
      sugeridos: { reduzido: r.reduzido, conta: r.conta, descricao: r.descricao, tipoConta: r.tipoConta },
    });
  }
  return { comparados: doGrupo.length, diferencas: ordenar(diferencas) };
}

const ORDEM_DO_TIPO: Record<TipoDaDiferenca, number> = { FORA_DO_SIG: 0, SEM_CODIGO: 1, DIFERENTE: 2, FORA_DO_RM: 3 };
const ordenar = (ds: DiferencaDoRm[]) => ds.sort((a, b) => ORDEM_DO_TIPO[a.tipo] - ORDEM_DO_TIPO[b.tipo] || a.chave.localeCompare(b.chave, "pt-BR", { numeric: true }));

// ------------------------------------------------------------------ consulta
/** Consulta o RM e compara com o cadastro do exercício da tela (o filtro do exercício vem da requisição). */
export async function consultarRm(entidade: string): Promise<ConsultaDoRm> {
  if (entidade !== "centros-custo" && entidade !== "contas-resultado") throw new ConsultaRmError(404, "O Consultar RM é só dos Centros de Custo e das Contas de Resultado.");
  const db = getPrismaClient();
  const fonte = entidade === "centros-custo" ? SENTENCA_CENTROS_DO_RM : SENTENCA_CONTAS_DO_RM;
  let linhas: Array<Record<string, unknown>>;
  try {
    linhas = await linhasDoRm(await realizarConsultaSql(fonte.sentenca, { codSistema: fonte.codSistema, codColigada: env.TOTVS_CODCOLIGADA, timeoutMs: fonte.timeoutMs }));
  } catch (error) {
    throw new ConsultaRmError(502, `Não foi possível consultar o TOTVS RM (sentença ${fonte.sentenca}): ${error instanceof Error ? error.message : "erro desconhecido"}.`);
  }
  const consultadoEm = new Date().toISOString();
  if (entidade === "centros-custo") {
    const rm = centrosDoRm(linhas);
    const sig = await db.centroCusto.findMany({ select: { id: true, codigoRM: true, nomeRM: true, coligada: true, ativo: true } });
    const { comparados, diferencas } = compararCentros(sig, rm, env.TOTVS_CODCOLIGADA);
    return { entidade, sentenca: fonte.sentenca, consultadoEm, lidosNoRm: rm.length, comparadosDoRm: comparados, noSig: sig.length, diferencas };
  }
  const rm = contasDoRm(linhas);
  const sig = await db.contaResultado.findMany({ select: { id: true, reduzido: true, conta: true, descricao: true, tipoConta: true } });
  const { comparados, diferencas } = compararContas(sig, rm);
  return { entidade, sentenca: fonte.sentenca, consultadoEm, lidosNoRm: rm.length, comparadosDoRm: comparados, noSig: sig.length, diferencas };
}
