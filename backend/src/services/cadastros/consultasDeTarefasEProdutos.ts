import { env } from "../../config/env.js";
import { ehCentroDeObra } from "../classificacao/centrosObra.js";
import { FONTES_RM, linhasDoResultado, type LinhaRm } from "../importacoes/rm/fontesRm.js";
import { chaveDoProduto, FONTES_PLANNIX, TIPOS_DO_PLANNIX, type TipoDoPlannix } from "../importacoes/plannix/fontesPlannix.js";
import { consultarPlannix, PlannixError, plannixConfigurado } from "../plannix/clientePlannix.js";
import { realizarConsultaSql } from "../totvs/consultaSql.js";
import { nomeDaTarefa } from "./edicao/definicoesTarefasEProdutos.js";

/**
 * As consultas das abas Tarefas e Produtos de Cadastros Gerais › Controladoria (18/12/2026, pedido do Adão: "Na aba Tarefas, inclua a
 * consulta ao RM para buscar tarefas novas. Em Produtos, inclua a consulta ao Plannix"). Só leem: o que é novo a tela compara com o
 * cadastro, e o "+" abre a inclusão com o nome. Um mês por consulta, com as mesmas fontes e regras das importações do Fechamento
 * Mensal, para listar o que a importação daquele mês leria:
 * - Tarefas: as requisições (BPM.CONTR.004) e as notas fiscais (BPM.CONTR.002) do RM, nos tipos de movimento da importação, só as dos
 *   centros de custo de obra (os únicos movimentos que pedem tarefa), uma por nome de tarefa (sem diferença de maiúsculas e espaços);
 * - Produtos: as quatro rotas do Plannix (Projetos, Produção, Expedição e Montagem), com as regras da importação (as concretagens
 *   liberadas, as peças expedidas, as montagens das obras de venda global), um por produto (sem diferença de maiúsculas e acentos).
 */

export class ConsultaDoCadastroError extends Error {
  constructor(
    readonly status: 400 | 409 | 422 | 429 | 502 | 503 | 504,
    message: string,
  ) {
    super(message);
  }
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** O mês da consulta (aaaa-mm): o ano, o mês e o último dia. */
function mesDaConsulta(mes: string) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes);
  if (!m) throw new ConsultaDoCadastroError(400, "Escolha o mês da consulta (aaaa-mm).");
  const ano = Number(m[1]);
  const numero = Number(m[2]);
  return { ano, mes: numero, ultimoDia: new Date(Date.UTC(ano, numero, 0)).getUTCDate() };
}

// ------------------------------------------------------------------------------------------------------------------ tarefas
/** O RM leva de segundos a um minuto por sentença num mês; a consulta da tela espera até três. */
const TIMEOUT_DA_SENTENCA_MS = 180_000;

export type TarefaDoRm = { tarefa: string; requisicoes: number; notas: number; valor: number; centros: number };
export type TarefasDoRm = {
  mes: string;
  consultadoEm: string;
  sentencas: string[];
  /** As linhas que o RM trouxe, as dos tipos da importação nos centros de obra e as delas sem a tarefa. */
  lidas: number;
  deObra: number;
  semTarefa: number;
  tarefas: TarefaDoRm[];
};

/** As tarefas das linhas do RM: só as dos centros de obra, uma por nome. Pura, para os testes. */
export function tarefasDasLinhas(linhas: Array<{ tipo: "REQUISICOES" | "NOTAS_FISCAIS"; linha: LinhaRm }>) {
  const porNome = new Map<string, { tarefa: string; requisicoes: number; notas: number; valor: number; centros: Set<string> }>();
  let deObra = 0;
  let semTarefa = 0;
  for (const { tipo, linha } of linhas) {
    const centro = (linha.CENTRO_CUSTO ?? "").trim();
    if (!centro || !ehCentroDeObra(centro)) continue;
    deObra++;
    const tarefa = nomeDaTarefa(linha.NOME_TAREFA ?? "");
    if (!tarefa) {
      semTarefa++;
      continue;
    }
    const t = porNome.get(tarefa) ?? { tarefa, requisicoes: 0, notas: 0, valor: 0, centros: new Set<string>() };
    if (tipo === "REQUISICOES") t.requisicoes++;
    else t.notas++;
    const valor = Number(String(linha.VLR_TOTAL ?? "").replace(",", "."));
    if (Number.isFinite(valor)) t.valor += valor;
    t.centros.add(centro);
    porNome.set(tarefa, t);
  }
  const tarefas = [...porNome.values()]
    .map(({ centros, ...t }) => ({ ...t, valor: Math.round(t.valor * 100) / 100, centros: centros.size }))
    .sort((a, b) => b.valor - a.valor || a.tarefa.localeCompare(b.tarefa));
  return { deObra, semTarefa, tarefas };
}

export async function tarefasDoRm(mesTexto: string): Promise<TarefasDoRm> {
  const { ano, mes, ultimoDia } = mesDaConsulta(mesTexto);
  const inicio = `01/${doisDigitos(mes)}/${ano}`;
  const fim = `${doisDigitos(ultimoDia)}/${doisDigitos(mes)}/${ano}`;
  const linhas: Array<{ tipo: "REQUISICOES" | "NOTAS_FISCAIS"; linha: LinhaRm }> = [];
  let lidas = 0;
  // Uma sentença de cada vez (as consultas ao RM ficam poucas e em sequência).
  for (const tipo of ["REQUISICOES", "NOTAS_FISCAIS"] as const) {
    const fonte = FONTES_RM[tipo];
    let xml: string;
    try {
      xml = await realizarConsultaSql(fonte.sentenca, {
        codSistema: fonte.codSistema,
        codColigada: fonte.codColigada,
        parametros: fonte.parametros(inicio, fim, env.TOTVS_CODCOLIGADA),
        timeoutMs: TIMEOUT_DA_SENTENCA_MS,
      });
    } catch (error) {
      throw new ConsultaDoCadastroError(502, `Não foi possível consultar o TOTVS RM (${fonte.rotulo}, sentença ${fonte.sentenca}): ${error instanceof Error ? error.message : "erro desconhecido"}.`);
    }
    for (const linha of linhasDoResultado(xml)) {
      lidas++;
      if (!fonte.foraDaImportacao?.(linha, inicio)) linhas.push({ tipo, linha });
    }
  }
  return { mes: mesTexto, consultadoEm: new Date().toISOString(), sentencas: [FONTES_RM.REQUISICOES.sentenca, FONTES_RM.NOTAS_FISCAIS.sentenca], lidas, ...tarefasDasLinhas(linhas) };
}

// ----------------------------------------------------------------------------------------------------------------- produtos
export type ProdutoDoPlannix = { produto: string; pecas: Record<TipoDoPlannix, number>; volume: number; unidades: string[] };
export type ProdutosDoPlannix = { mes: string; consultadoEm: string; rotas: string[]; pecas: number; semProduto: number; produtos: ProdutoDoPlannix[] };

/** Os produtos das peças que a importação leria, um por nome. Pura, para os testes. */
export function produtosDasPecas(pecas: Array<{ tipo: TipoDoPlannix; linha: Record<string, string> }>) {
  const porChave = new Map<string, { produto: string; pecas: Record<TipoDoPlannix, number>; volume: number; unidades: Set<string> }>();
  let semProduto = 0;
  for (const { tipo, linha } of pecas) {
    const chave = chaveDoProduto(linha.produto);
    if (!chave) {
      semProduto++;
      continue;
    }
    const p = porChave.get(chave) ?? { produto: (linha.produto ?? "").trim().replace(/\s+/g, " ").toUpperCase(), pecas: { PROJETO: 0, PRODUCAO: 0, EXPEDICAO: 0, MONTAGEM: 0 }, volume: 0, unidades: new Set<string>() };
    p.pecas[tipo]++;
    const volume = Number(linha.volume);
    if (Number.isFinite(volume)) p.volume += volume;
    if (linha.unidade) p.unidades.add(linha.unidade);
    porChave.set(chave, p);
  }
  const produtos = [...porChave.values()]
    .map(({ unidades, ...p }) => ({ ...p, volume: Math.round(p.volume * 1000) / 1000, unidades: [...unidades].sort() }))
    .sort((a, b) => a.produto.localeCompare(b.produto));
  return { semProduto, produtos };
}

export async function produtosDoPlannix(mesTexto: string): Promise<ProdutosDoPlannix> {
  const { ano, mes, ultimoDia } = mesDaConsulta(mesTexto);
  if (!plannixConfigurado()) throw new ConsultaDoCadastroError(503, "A chave do Plannix não está configurada neste servidor (PLANNIX_API_KEY no .env).");
  const parametros = { dataInicial: `${ano}-${doisDigitos(mes)}-01`, dataFinal: `${ano}-${doisDigitos(mes)}-${doisDigitos(ultimoDia)}` };
  const pecas: Array<{ tipo: TipoDoPlannix; linha: Record<string, string> }> = [];
  // As rotas uma de cada vez (o cliente do Plannix já põe as chamadas em fila: o limite é de duas ao mesmo tempo para a BPM).
  for (const tipo of TIPOS_DO_PLANNIX) {
    const fonte = FONTES_PLANNIX[tipo];
    let resposta: unknown;
    try {
      resposta = await consultarPlannix(fonte.rota, parametros);
    } catch (error) {
      if (error instanceof PlannixError) throw new ConsultaDoCadastroError(error.status, `Plannix (${fonte.rotulo}): ${error.message}`);
      throw error;
    }
    if (!Array.isArray(resposta)) throw new ConsultaDoCadastroError(502, `O Plannix não devolveu uma lista na rota ${fonte.rota}.`);
    // Sem o cadastro (um mapa vazio): todas as peças seguem, cada uma com o produto, depois das regras da importação.
    for (const linha of fonte.separar(resposta, mesTexto, new Map()).linhas) pecas.push({ tipo, linha });
  }
  return { mes: mesTexto, consultadoEm: new Date().toISOString(), rotas: TIPOS_DO_PLANNIX.map((t) => FONTES_PLANNIX[t].rota), pecas: pecas.length, ...produtosDasPecas(pecas) };
}
