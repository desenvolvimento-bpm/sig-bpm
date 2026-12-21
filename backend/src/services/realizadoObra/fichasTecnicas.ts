import { readFile } from "node:fs/promises";

import { getPrismaClient } from "../../config/prisma.js";
import { ArquivoInvalidoError, lerAba, type LinhaPlanilha, type ValorCelula } from "../../lib/xlsx.js";
import { diasUteis } from "../cenarios/calendario.js";
import { caminhoDoArquivo } from "../importacoes/arquivosImportados.js";
import { classificacaoDosProdutos } from "../importacoes/plannix/buscasNoPlannix.js";
import { chaveDoProduto, type ClassificacaoDosProdutos } from "../importacoes/plannix/fontesPlannix.js";
import { consultarPlannix, plannixConfigurado } from "../plannix/clientePlannix.js";
import type { LinhaDoNegocio } from "../resultadosLinha/basesDasLinhas.js";
import { logger } from "../../utils/logger.js";
import { fonteDoVendido } from "./dreVendida.js";

/**
 * A aba Fichas Técnicas dos Resultados do Realizado por Obra (18/12/2026, pedido do Adão: "incluir a aba 'Fichas Técnicas' (ao final),
 * com uma tabela por linha de produção da obra (e Montagem, se tiver), com os seguintes valores mensais vendidos (CRM) e realizados
 * (Plannix)"). Em cada linha de produção da obra (as de m³ da Matriz e da Filial), a Capacidade de Produção, o Volume Médio e o Aço CA e
 * CP; na Montagem, a Capacidade de Montagem. Mês a mês, o realizado; depois, o Realizado (o do período) e o Vendido. Cada linha volta
 * como uma `TabelaDaFicha`, e a tela as mostra numa tabela só, uma subdivisão por linha (20/12/2026, pedido do Adão).
 *
 * - O Vendido: a aba Demandas do CONTROLE DAS VENDAS (o arquivo da DRE do Comercial que dá o vendido dos Resultados, `fonteDoVendido`), na
 *   versão escolhida. Cada produto da demanda vai à linha da Produção dele no cadastro Produtos (Cadastros Gerais › Controladoria ›
 *   Produtos, pelo nome); na Montagem, os produtos com a linha da Montagem nele. As médias são ponderadas pelo volume de cada produto: a
 *   CAP. PROD. (m³/d), o AÇO CA e o AÇO CP (kg/m³) e, na Montagem, o ACOMP. (m³/d) (a EXEC. (und/d) vezes o m³ por peça). O Volume Médio é
 *   o volume ÷ a quantidade (QTD.).
 * - O Realizado da Capacidade de Produção e da de Montagem: a produção (P.PRODUCAO_DO_PRE_FABRICADO_M) ou a montagem
 *   (S.MONTAGEM_DO_PRE_FABRICADO_M) da linha inteira no mês, a de Resultados Empresariais (a gravada pela etapa Linhas), ÷ os dias úteis
 *   do mês (de segunda a sexta, menos os feriados nacionais), nos meses em que a obra produziu (ou montou) na linha; no período, a média
 *   ponderada pelo volume da obra em cada mês.
 * - O Realizado do Volume Médio e do Aço: as peças da obra concretadas no mês no Plannix (a concretagem mais recente de cada peça,
 *   liberada; a rota producaoSigla), com a ficha técnica de cada uma (informacaoGlobalPeca: o volume teórico; o aço frouxo é o CA, o
 *   protendido, o CP), na linha da Produção do produto no cadastro Produtos. Volume Médio = o volume ÷ as peças; Aço = os kg ÷ o volume.
 *   As peças sem volume na ficha (como as armações das estacas moldadas na obra) ficam fora.
 * - Uma tabela sem nenhum valor (nem realizado nem vendido) fica fora da aba.
 */

const VOLUME_PRODUZIDO = "P.PRODUCAO_DO_PRE_FABRICADO_M";
const VOLUME_MONTADO = "S.MONTAGEM_DO_PRE_FABRICADO_M";
/** Arredondado, sem o zero negativo. */
const arredonda = (x: number, casas = 4) => Math.round(x * 10 ** casas) / 10 ** casas || 0;
const finito = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

// ---------------------------------------------------------------------------------------------------------------------------------
// O Vendido: a aba Demandas do CONTROLE DAS VENDAS.

export const ABA_DEMANDAS = "DEMANDAS";

/** Um produto vendido de uma obra (uma linha da aba Demandas). */
export type DemandaVendida = {
  versao: number;
  produto: string;
  volume: number;
  quantidade: number;
  acoCA: number | null;
  acoCP: number | null;
  /** CAP. PROD. (m³/d). */
  capacidade: number | null;
  /** ACOMP. (m³/d): o ritmo da montagem do produto. */
  montagem: number | null;
};

/** O rótulo de uma coluna, sem as quebras de linha e os espaços repetidos ("VOLUME \n(m³)" → "VOLUME (M³)"). */
const rotuloDaColuna = (v: ValorCelula | undefined) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
const COLUNAS_DAS_DEMANDAS = {
  obra: "CÓD.",
  versao: "VERSÃO (N)",
  produto: "PRODUTO / SERVIÇO",
  volume: "VOLUME (M³)",
  quantidade: "QTD. (UND)",
  acoCA: "AÇO CA (KG/M³)",
  acoCP: "AÇO CP (KG/M³)",
  capacidade: "CAP. PROD. (M³/D)",
  montagem: "ACOMP. (M³/D)",
} as const;
const OBRIGATORIAS_DAS_DEMANDAS = ["obra", "versao", "produto", "volume", "quantidade"] as const;

/** Um número da planilha; o traço, o vazio e o texto que não é número, nulo. */
function numeroDa(v: ValorCelula | undefined): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t === "-") return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * A aba Demandas inteira: os produtos de cada obra (pelo CÓD., em maiúsculas), de todas as versões. O cabeçalho é a linha, entre as dez
 * primeiras, com as colunas obrigatórias; das colunas repetidas (VOLUME, QTD.…, depois do PERÍODO), vale a primeira.
 */
export function lerDemandas(linhas: LinhaPlanilha[]): { ok: false; motivo: string } | { ok: true; porObra: Map<string, DemandaVendida[]> } {
  const cabecalho = linhas.slice(0, 10).find((l) => {
    const nomes = l.celulas.map(rotuloDaColuna);
    return OBRIGATORIAS_DAS_DEMANDAS.every((k) => nomes.includes(COLUNAS_DAS_DEMANDAS[k]));
  });
  if (!cabecalho) {
    return { ok: false, motivo: `A aba Demandas não tem as colunas ${OBRIGATORIAS_DAS_DEMANDAS.map((k) => COLUNAS_DAS_DEMANDAS[k]).join(", ")}.` };
  }
  const nomes = cabecalho.celulas.map(rotuloDaColuna);
  const col = Object.fromEntries(Object.entries(COLUNAS_DAS_DEMANDAS).map(([k, n]) => [k, nomes.indexOf(n)])) as Record<keyof typeof COLUNAS_DAS_DEMANDAS, number>;
  const celula = (l: LinhaPlanilha, k: keyof typeof COLUNAS_DAS_DEMANDAS) => (col[k] < 0 ? null : (l.celulas[col[k]] ?? null));
  const porObra = new Map<string, DemandaVendida[]>();
  for (const l of linhas) {
    if (l.numero <= cabecalho.numero) continue;
    const obra = String(celula(l, "obra") ?? "").trim().toUpperCase();
    const produto = String(celula(l, "produto") ?? "").trim();
    const versao = numeroDa(celula(l, "versao"));
    if (!obra || obra === "-" || !produto || versao === null) continue;
    const d: DemandaVendida = {
      versao,
      produto,
      volume: numeroDa(celula(l, "volume")) ?? 0,
      quantidade: numeroDa(celula(l, "quantidade")) ?? 0,
      acoCA: numeroDa(celula(l, "acoCA")),
      acoCP: numeroDa(celula(l, "acoCP")),
      capacidade: numeroDa(celula(l, "capacidade")),
      montagem: numeroDa(celula(l, "montagem")),
    };
    porObra.set(obra, [...(porObra.get(obra) ?? []), d]);
  }
  return { ok: true, porObra };
}

/** As Demandas lidas, pelo hash do arquivo (o arquivo de uma importação não muda): as duas últimas. */
const demandasLidas = new Map<string, Promise<Map<string, DemandaVendida[]>>>();

export class DemandasIndisponiveisError extends Error {}

/** As Demandas do arquivo guardado da DRE do Comercial, por obra. */
function demandasDoArquivo(hash: string): Promise<Map<string, DemandaVendida[]>> {
  let p = demandasLidas.get(hash);
  if (!p) {
    p = (async () => {
      let conteudo: Buffer;
      try {
        conteudo = await readFile(caminhoDoArquivo(hash));
      } catch {
        throw new DemandasIndisponiveisError("o arquivo da DRE do Comercial importada não está guardado no servidor.");
      }
      let leitura;
      try {
        leitura = lerDemandas(lerAba(conteudo, (abas) => abas.find((a) => a.trim().toUpperCase() === ABA_DEMANDAS) ?? null).linhas);
      } catch (error) {
        if (error instanceof ArquivoInvalidoError) throw new DemandasIndisponiveisError("o arquivo da DRE do Comercial importada não tem a aba Demandas.");
        throw error;
      }
      if (!leitura.ok) throw new DemandasIndisponiveisError(leitura.motivo);
      return leitura.porObra;
    })();
    p.catch(() => demandasLidas.delete(hash));
    demandasLidas.set(hash, p);
    while (demandasLidas.size > 2) demandasLidas.delete(demandasLidas.keys().next().value!);
  }
  return p;
}

/** Uma média ponderada em construção: a soma dos valores vezes os pesos e a dos pesos. */
type Media = { soma: number; peso: number };
const novaMedia = (): Media => ({ soma: 0, peso: 0 });
const somarNa = (m: Media, valor: number, peso: number) => {
  m.soma += valor * peso;
  m.peso += peso;
};
const daMedia = (m: Media) => (m.peso > 0 ? arredonda(m.soma / m.peso) : null);

/** A ficha de uma linha: a Capacidade de Produção (m³/dia), o Volume Médio (m³/pç) e o Aço CA e CP (kg/m³). */
export type FichaDaLinha = { capacidade: number | null; volumeMedio: number | null; acoCA: number | null; acoCP: number | null };

/**
 * Para onde vai um produto (pelo nome): a linha da Produção dele (o id; nula, fora da Produção) e se ele tem a linha da Montagem. Sem o
 * produto no cadastro, indefinido.
 */
export type DestinoDoProduto = { producao: string | null; montagem: boolean };

/**
 * A ficha vendida: em cada linha de produção, as médias dos produtos dela ponderadas pelo volume (o Volume Médio, o volume ÷ a
 * quantidade); a Capacidade de Montagem, a média do ACOMP. (m³/d) dos produtos com a linha da Montagem, também pelo volume. Só os
 * produtos com volume; os fora do cadastro (`fora`, com o volume) ficam fora das médias.
 */
export function fichaVendida(demandas: DemandaVendida[], destino: (produto: string) => DestinoDoProduto | undefined) {
  type Somas = { capacidade: Media; acoCA: Media; acoCP: Media; volume: number; quantidade: number };
  const porLinha = new Map<string, Somas>();
  const montagem = novaMedia();
  const fora = new Map<string, number>();
  for (const d of demandas) {
    if (!(d.volume > 0)) continue;
    const para = destino(d.produto);
    if (!para) {
      fora.set(d.produto, (fora.get(d.produto) ?? 0) + d.volume);
      continue;
    }
    if (para.montagem && finito(d.montagem) && d.montagem > 0) somarNa(montagem, d.montagem, d.volume);
    if (!para.producao) continue;
    const s = porLinha.get(para.producao) ?? { capacidade: novaMedia(), acoCA: novaMedia(), acoCP: novaMedia(), volume: 0, quantidade: 0 };
    porLinha.set(para.producao, s);
    if (finito(d.capacidade) && d.capacidade > 0) somarNa(s.capacidade, d.capacidade, d.volume);
    if (finito(d.acoCA)) somarNa(s.acoCA, d.acoCA, d.volume);
    if (finito(d.acoCP)) somarNa(s.acoCP, d.acoCP, d.volume);
    if (d.quantidade > 0) {
      s.volume += d.volume;
      s.quantidade += d.quantidade;
    }
  }
  const linhas = new Map<string, FichaDaLinha>(
    [...porLinha].map(([id, s]) => [
      id,
      { capacidade: daMedia(s.capacidade), volumeMedio: s.quantidade > 0 ? arredonda(s.volume / s.quantidade) : null, acoCA: daMedia(s.acoCA), acoCP: daMedia(s.acoCP) },
    ]),
  );
  return { linhas, montagem: daMedia(montagem), fora: [...fora].map(([produto, volume]) => ({ produto, volume })) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// O Realizado do Plannix: as peças concretadas da obra, com a ficha técnica de cada uma.

/** Uma peça concretada (liberada): o mês da concretagem (AAAAMM), o produto, o volume e o aço da ficha (kg). */
export type PecaConcretada = { codigo: string; mes: number; produto: string; volume: number; acoCA: number; acoCP: number };

type Registro = Record<string, unknown>;
const lista = (v: unknown): Registro[] => (Array.isArray(v) ? v.filter((x): x is Registro => !!x && typeof x === "object") : []);
const textoDe = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const numeroDe = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(textoDe(v).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const maiusculo = (v: unknown) => textoDe(v).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
/** O mês (AAAAMM) de uma data do Plannix: "2026-04-24T19:13:00" ou "24/04/2026 19:13:00". */
function mesDaData(v: unknown): number | null {
  const t = textoDe(v);
  const iso = /^(\d{4})-(\d{2})/.exec(t);
  if (iso) return Number(iso[1]) * 100 + Number(iso[2]);
  const br = /^\d{2}\/(\d{2})\/(\d{4})/.exec(t);
  return br ? Number(br[2]) * 100 + Number(br[1]) : null;
}
/** Uma data do Plannix para comparar (a ISO como vem; a dd/mm/aaaa, virada para aaaa-mm-dd). */
const ordemDaData = (v: unknown) => {
  const t = textoDe(v);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})(.*)$/.exec(t);
  return br ? `${br[3]}-${br[2]}-${br[1]}${br[4]}` : t;
};

/**
 * As peças concretadas de uma obra: dos registros da produção (producaoSigla), a concretagem mais recente de cada peça (pelo
 * codigoControle), só a liberada (a recusada fica fora; o registro da produção vale mais que a situação da ficha, pelo guia do
 * Planejamento); da ficha (informacaoGlobalPeca), o produto, o volume (o teórico) e o aço frouxo (CA) e protendido (CP). `semFicha`: as
 * peças sem a ficha.
 */
export function pecasConcretadas(producao: unknown, fichas: unknown): { pecas: PecaConcretada[]; semFicha: number } {
  const ultima = new Map<string, Registro>();
  for (const r of lista(producao)) {
    if (maiusculo(r.FaseProducao) !== "CONCRETAGEM") continue;
    const codigo = textoDe(r.codigoControle);
    if (!codigo) continue;
    const u = ultima.get(codigo);
    if (!u || ordemDaData(r.Data) > ordemDaData(u.Data)) ultima.set(codigo, r);
  }
  const fichaDe = new Map(lista(fichas).map((f) => [textoDe(f.codigoControle), f]));
  const pecas: PecaConcretada[] = [];
  let semFicha = 0;
  for (const [codigo, r] of ultima) {
    if (maiusculo(r.status) !== "LIBERADO") continue;
    const mes = mesDaData(r.Data);
    if (mes === null) continue;
    const f = fichaDe.get(codigo);
    if (!f) {
      semFicha++;
      continue;
    }
    pecas.push({ codigo, mes, produto: textoDe(f.produto ?? r.produto), volume: numeroDe(f.volumeTeorico), acoCA: numeroDe(f.pesoAcoFrouxo), acoCP: numeroDe(f.pesoAcoProtendido) });
  }
  return { pecas, semFicha };
}

/** As somas das peças de uma linha num mês: quantas, o volume e os kg de aço CA e CP. */
export type PecasDoMes = { pecas: number; volume: number; acoCA: number; acoCP: number };

/**
 * As peças de cada linha em cada mês da tabela (`meses`, AAAAMM), pela linha da Produção do produto (`destino`); as peças sem volume
 * ficam fora. `semCadastro`: os produtos fora do cadastro, com as peças de cada um.
 */
export function pecasPorLinha(pecas: PecaConcretada[], meses: number[], destino: (produto: string) => DestinoDoProduto | undefined) {
  const indice = new Map(meses.map((m, i) => [m, i]));
  const porLinha = new Map<string, PecasDoMes[]>();
  const semCadastro = new Map<string, number>();
  for (const p of pecas) {
    const i = indice.get(p.mes);
    if (i === undefined || !(p.volume > 0)) continue;
    const para = destino(p.produto);
    if (!para) {
      const nome = p.produto || "(sem produto)";
      semCadastro.set(nome, (semCadastro.get(nome) ?? 0) + 1);
      continue;
    }
    if (!para.producao) continue;
    const xs = porLinha.get(para.producao) ?? meses.map(() => ({ pecas: 0, volume: 0, acoCA: 0, acoCP: 0 }));
    porLinha.set(para.producao, xs);
    xs[i].pecas += 1;
    xs[i].volume += p.volume;
    xs[i].acoCA += p.acoCA;
    xs[i].acoCP += p.acoCP;
  }
  return { porLinha, semCadastro };
}

/** O Volume Médio e o Aço CA e CP de uma soma de peças (sem peças, nulos). */
const daSoma = (s: PecasDoMes | undefined) =>
  s && s.pecas > 0 && s.volume > 0
    ? { volumeMedio: arredonda(s.volume / s.pecas), acoCA: arredonda(s.acoCA / s.volume), acoCP: arredonda(s.acoCP / s.volume) }
    : { volumeMedio: null, acoCA: null, acoCP: null };

/** As peças da obra no Plannix guardadas por 15 minutos (a ficha de uma obra chega a 20 MB; o limite do Plannix é da BPM inteira). */
const GUARDA_DO_PLANNIX = 15 * 60 * 1000;
const doPlannix = new Map<string, { em: number; p: Promise<{ pecas: PecaConcretada[]; semFicha: number }> }>();

async function pecasDoPlannix(sigla: string) {
  const guardada = doPlannix.get(sigla);
  if (guardada && Date.now() - guardada.em < GUARDA_DO_PLANNIX) return guardada.p;
  const p = (async () => {
    const producao = await consultarPlannix("producaoSigla", { sigla });
    const fichas = await consultarPlannix("informacaoGlobalPeca", { siglaObra: sigla, somenteAtivas: "false" });
    return pecasConcretadas(producao, fichas);
  })();
  p.catch(() => doPlannix.delete(sigla));
  doPlannix.set(sigla, { em: Date.now(), p });
  while (doPlannix.size > 20) doPlannix.delete(doPlannix.keys().next().value!);
  return p;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// A Capacidade realizada: a da linha inteira, nos meses em que a obra produziu (ou montou) nela.

/**
 * A capacidade realizada de uma linha: em cada mês, o volume da linha inteira ÷ os dias úteis, só nos meses com o volume da obra na linha
 * (e com o da linha); no período, a média dos meses ponderada pelo volume da obra.
 */
export function capacidadeRealizada(daLinha: Array<number | null>, daObra: Array<number | null>, dias: number[]) {
  const total = novaMedia();
  const meses = daLinha.map((v, i) => {
    const obra = daObra[i];
    if (!finito(v) || !finito(obra) || obra <= 0 || !(dias[i] > 0)) return null;
    const c = v / dias[i];
    somarNa(total, c, obra);
    return arredonda(c);
  });
  return { meses, total: daMedia(total) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// A aba inteira.

/** Uma linha de uma tabela da aba: o valor realizado de cada mês, o do período e o vendido. */
export type IndicadorDaFicha = { chave: string; descricao: string; meses: Array<number | null>; realizado: number | null; vendido: number | null };
/** Uma tabela da aba: uma linha de produção da obra ou a Montagem. */
export type TabelaDaFicha = { chave: string; nome: string; unidade: number; indicadores: IndicadorDaFicha[] };
export type FichasTecnicas = {
  meses: Array<{ mes: number; rotulo: string; apurado: boolean }>;
  versao: number;
  comVendido: boolean;
  tabelas: TabelaDaFicha[];
  avisos: string[];
};

/** O que a aba usa dos Resultados da venda: o código, a versão, os meses e, em cada aba de linha, os volumes da obra. */
export type ResultadosParaAsFichas = {
  obra: { codigo: string } | null;
  versao: number;
  abas: Array<{ chave: string; codigo?: string | null; unidade: number | null; dados: { ano: number; meses: Array<{ mes: number; rotulo: string; apurado: boolean }>; linhas: Array<{ codigo: string; meses: Array<{ valor: number | null }> }> } }>;
};

const nf = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const juntar = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/** A Capacidade de Produção, o Volume Médio e o Aço CA e CP (as linhas da tabela de uma linha de produção). */
const DA_PRODUCAO = [
  { chave: "capacidade", descricao: "Capacidade de Produção (m³/dia)" },
  { chave: "volumeMedio", descricao: "Volume Médio (m³/pç)" },
  { chave: "acoCA", descricao: "Aço CA (kg/m³)" },
  { chave: "acoCP", descricao: "Aço CP (kg/m³)" },
] as const;

/**
 * As Fichas Técnicas de uma venda, a partir dos Resultados dela (os meses, as abas das linhas e os volumes da obra em cada uma). As linhas
 * de produção são as de m³ da Matriz e da Filial com o realizado, o vendido ou peças no Plannix; a Montagem, com o realizado ou o vendido.
 */
export async function fichasTecnicasDaVenda(r: ResultadosParaAsFichas, linhas: LinhaDoNegocio[]): Promise<FichasTecnicas> {
  const consolidado = r.abas[0];
  const meses = consolidado?.dados.meses ?? [];
  const vazia: FichasTecnicas = { meses, versao: r.versao, comVendido: false, tabelas: [], avisos: [] };
  if (!r.obra) return vazia;
  const prisma = getPrismaClient();
  const avisos: string[] = [];
  const ano = consolidado?.dados.ano ?? new Date().getFullYear();

  // O cadastro Produtos do exercício do último mês: a linha da Produção e da Montagem de cada produto (pelo código e pela unidade).
  let produtos: ClassificacaoDosProdutos = new Map();
  try {
    produtos = await classificacaoDosProdutos(ano);
  } catch (error) {
    logger("warn", "Fichas Técnicas: o cadastro Produtos não foi lido", { ano, erro: error instanceof Error ? error.message : String(error) });
    avisos.push(`Sem o cadastro Produtos de ${ano} (Cadastros Gerais › Controladoria › Produtos): os produtos ficam sem linha.`);
  }
  const idDaLinha = (codigo: string, unidade: number) => linhas.find((l) => l.codigo === codigo && l.unidade === unidade)?.id ?? null;
  const destino = (produto: string): DestinoDoProduto | undefined => {
    const p = produtos.get(chaveDoProduto(produto));
    if (!p) return undefined;
    const producao = p.linhas.PRODUCAO;
    return { producao: producao ? idDaLinha(producao.codigo, producao.unidade) : null, montagem: !!p.linhas.MONTAGEM };
  };

  // O Vendido: as Demandas da obra na versão escolhida.
  let vendido: ReturnType<typeof fichaVendida> | null = null;
  const fonte = await fonteDoVendido();
  if (!fonte) avisos.push("Sem o vendido: nenhuma competência fechada tem a DRE do Comercial importada.");
  else {
    try {
      const daObra = (await demandasDoArquivo(fonte.hash)).get(r.obra.codigo.toUpperCase()) ?? [];
      const daVersao = daObra.filter((d) => d.versao === r.versao);
      if (!daObra.length) avisos.push("A obra não está na aba Demandas do CONTROLE DAS VENDAS: sem o vendido.");
      else if (!daVersao.length) avisos.push(`A aba Demandas do CONTROLE DAS VENDAS não tem a VER${String(r.versao).padStart(2, "0")} da obra: sem o vendido.`);
      else {
        vendido = fichaVendida(daVersao, destino);
        if (vendido.fora.length) {
          avisos.push(
            `Produtos das Demandas fora das fichas, sem o cadastro em Cadastros Gerais › Controladoria › Produtos: ${juntar(vendido.fora.map((f) => `${f.produto} (${nf.format(f.volume)} m³)`))}.`,
          );
        }
      }
    } catch (error) {
      if (!(error instanceof DemandasIndisponiveisError)) throw error;
      avisos.push(`Sem o vendido: ${error.message}`);
    }
  }

  // O Realizado do Plannix: as peças concretadas da obra nos meses da tabela.
  const anoMeses = meses.map((m) => m.mes);
  let pecas: ReturnType<typeof pecasPorLinha> | null = null;
  if (!plannixConfigurado()) avisos.push("Sem a chave do Plannix neste servidor: o Volume Médio e o Aço realizados ficam sem valor.");
  else if (anoMeses.length) {
    try {
      const doPlannix = await pecasDoPlannix(r.obra.codigo.toUpperCase());
      pecas = pecasPorLinha(doPlannix.pecas, anoMeses, destino);
      if (pecas.semCadastro.size) {
        avisos.push(
          `Peças do Plannix fora das fichas, sem o produto em Cadastros Gerais › Controladoria › Produtos: ${juntar([...pecas.semCadastro].map(([p, n]) => `${p} (${n} ${n === 1 ? "peça" : "peças"})`))}.`,
        );
      }
      if (doPlannix.semFicha) avisos.push(`${doPlannix.semFicha} ${doPlannix.semFicha === 1 ? "peça concretada ficou" : "peças concretadas ficaram"} fora, sem a ficha no Plannix.`);
    } catch (error) {
      avisos.push(`O Plannix não respondeu (${error instanceof Error ? error.message : String(error)}): o Volume Médio e o Aço realizados ficam sem valor.`);
    }
  }

  // As linhas da aba: as de produção (de m³, da Matriz e da Filial) e a Montagem.
  const daAba = new Map(r.abas.filter((a) => a.chave !== "consolidado").map((a) => [a.chave, a]));
  const candidatas = new Set([...daAba.keys(), ...(vendido?.linhas.keys() ?? []), ...(pecas?.porLinha.keys() ?? [])]);
  const cadastro = await prisma.linha.findMany({ where: { id: { in: [...candidatas] } }, select: { id: true, tipo: true, unidadeMedida: true } });
  const deProducao = new Set(cadastro.filter((l) => l.tipo === "PRODUTO" && /m³/i.test(l.unidadeMedida ?? "")).map((l) => l.id));
  const montagem = linhas.find((l) => l.unidade === 3 && l.codigo === "MONTAGEM");
  const comMontagem = !!montagem && (daAba.has(montagem.id) || vendido?.montagem != null);
  const daTabela = linhas.filter((l) => (l.unidade === 1 || l.unidade === 2) && candidatas.has(l.id) && deProducao.has(l.id));

  // O volume da linha inteira em cada mês (Resultados Empresariais, a etapa Linhas) e os dias úteis.
  const doMes = await prisma.competencia.findMany({
    where: { status: "FECHADA", OR: meses.map((m) => ({ ano: Math.floor(m.mes / 100), mes: m.mes % 100 })) },
    select: { id: true, ano: true, mes: true },
  });
  const competencia = new Map(doMes.map((c) => [c.ano * 100 + c.mes, c.id]));
  const ids = [...competencia.values()];
  const daEmpresa = ids.length
    ? await prisma.resultadoLinha.findMany({
        where: { competenciaId: { in: ids }, linhaId: { in: [...daTabela.map((l) => l.id), ...(comMontagem ? [montagem!.id] : [])] }, linhaDRE: { codigo: { in: [VOLUME_PRODUZIDO, VOLUME_MONTADO] } } },
        select: { competenciaId: true, linhaId: true, valor: true, linhaDRE: { select: { codigo: true } } },
      })
    : [];
  const volumeDaLinha = (linhaId: string, codigo: string) =>
    meses.map((m) => {
      const id = competencia.get(m.mes);
      if (!id || !m.apurado) return null;
      return daEmpresa.filter((x) => x.competenciaId === id && x.linhaId === linhaId && x.linhaDRE.codigo === codigo).reduce((s, x) => s + Number(x.valor), 0);
    });
  const volumeDaObra = (linhaId: string, codigo: string) => daAba.get(linhaId)?.dados.linhas.find((l) => l.codigo === codigo)?.meses.map((c) => c.valor) ?? meses.map(() => null);
  const dias = meses.map((m) => diasUteis(Math.floor(m.mes / 100), m.mes % 100));

  const tabelas: TabelaDaFicha[] = daTabela.map((l) => {
    const capacidade = capacidadeRealizada(volumeDaLinha(l.id, VOLUME_PRODUZIDO), volumeDaObra(l.id, VOLUME_PRODUZIDO), dias);
    const porMes = pecas?.porLinha.get(l.id);
    const doMesDaPeca = meses.map((_, i) => daSoma(porMes?.[i]));
    const doPeriodo = daSoma(
      porMes?.reduce((s, x) => ({ pecas: s.pecas + x.pecas, volume: s.volume + x.volume, acoCA: s.acoCA + x.acoCA, acoCP: s.acoCP + x.acoCP }), { pecas: 0, volume: 0, acoCA: 0, acoCP: 0 }),
    );
    const v = vendido?.linhas.get(l.id);
    return {
      chave: l.id,
      nome: l.nome,
      unidade: l.unidade,
      indicadores: DA_PRODUCAO.map((d) =>
        d.chave === "capacidade"
          ? { ...d, meses: capacidade.meses, realizado: capacidade.total, vendido: v?.capacidade ?? null }
          : { ...d, meses: doMesDaPeca.map((x) => x[d.chave]), realizado: doPeriodo[d.chave], vendido: v?.[d.chave] ?? null },
      ),
    };
  });
  if (comMontagem) {
    const capacidade = capacidadeRealizada(volumeDaLinha(montagem!.id, VOLUME_MONTADO), volumeDaObra(montagem!.id, VOLUME_MONTADO), dias);
    tabelas.push({
      chave: montagem!.id,
      nome: montagem!.nome,
      unidade: 3,
      indicadores: [{ chave: "capacidadeMontagem", descricao: "Capacidade de Montagem (m³/dia)", meses: capacidade.meses, realizado: capacidade.total, vendido: vendido?.montagem ?? null }],
    });
  }
  const comValor = (t: TabelaDaFicha) => t.indicadores.some((i) => i.realizado !== null || i.vendido !== null || i.meses.some((v) => v !== null));
  return { meses, versao: r.versao, comVendido: !!vendido, tabelas: tabelas.filter(comValor), avisos };
}
