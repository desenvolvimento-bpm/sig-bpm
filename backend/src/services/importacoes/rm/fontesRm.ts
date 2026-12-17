import { Prisma } from "../../../generated/prisma/client.js";
import type { TipoImportacao } from "../../../generated/prisma/enums.js";
import type { ParametrosSentenca } from "../../totvs/consultaSql.js";
import type { LeituraBalancete, LinhaBalancete, Rejeicao } from "../balancete/leiauteBalancete.js";
import type { ItemNotaFiscal, ItemRequisicao, LeituraDocumentos, RejeicaoDocumento } from "../documentos/leituraDocumentos.js";
import { registroDaDevolucao, registroDaSaida, type CamposDaNota } from "../listas/definicoesListasReceita.js";
import { contabilizar, type LeituraLista } from "../listas/leituraListas.js";

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

/**
 * As importações do Fechamento Mensal que também vêm do TOTVS RM (Fase 2 do SIG, 14/12/2026): de cada tipo, a sentença do
 * RM, o que fica fora da importação e a conversão das linhas do RM direto nos registros do SIG (os mesmos que a leitura da
 * planilha produz), sem passar por uma aba. As regras que valem para as duas origens (a linha da devolução, os créditos, a
 * conta obrigatória…) ficam numa função só, usada pelas duas. O arquivo Excel continua valendo: o modal de Importar /
 * Reimportar oferece as duas origens (decisão do Adão, 14/12/2026).
 *
 * As sentenças são as de onde as abas da planilha saíam. Conferência de 14/12/2026:
 * - Balancete = CUBO.0001 (a sentença global, coligada 0), uma consulta por dia, as contas de resultado do mês, na
 *   granularidade da tabela dinâmica do cubo contábil (09/2026: as 13.580 combinações de filial, ID, conta e centro iguais à
 *   aba Balancete (Lista), menos o ID 84513, que não está mais no RM);
 * - Requisições = BPM.CONTR.004 nos tipos 1.1.02 e 1.1.03 (09/2026: os 4.322 movimentos iguais à aba);
 * - Notas Fiscais = BPM.CONTR.002 nos 19 tipos da aba, com a CONTA_DEBITO quando falta a CONTA_CONTABIL (09/2026: as 1.863
 *   combinações de movimento, conta e centro de custo iguais até o centavo);
 * - Devoluções = BPM.CONTR.005 (09/2026: as 24 linhas iguais); Saídas = BPM.CONTR.001.X (08 e 09/2026 iguais à aba Resumo).
 */

export type LinhaRm = Record<string, string>;

export type TipoDoRm = Extract<TipoImportacao, "BALANCETE" | "REQUISICOES" | "NOTAS_FISCAIS" | "DEVOLUCAO" | "SAIDA" | "ESTOQUE" | "ESTOQUE_INICIAL">;

export type FonteRm = {
  /** O nome do tipo nas mensagens. */
  rotulo: string;
  sentenca: string;
  /** O módulo do RM da sentença (T: Gestão de Estoque, Compras e Faturamento; C: Contabilidade). */
  codSistema: string;
  /** A coligada da chave da sentença: 0 na sentença global (a CUBO.0001). Sem ela, a do .env (TOTVS_CODCOLIGADA). */
  codColigada?: number;
  /** Os parâmetros da sentença para o período (as datas em dd/mm/aaaa) e a coligada dos dados. */
  parametros: (inicio: string, fim: string, coligada: number) => ParametrosSentenca;
  /**
   * Uma consulta por dia do mês, com o início igual ao fim (a CUBO.0001: o filtro dela compara as datas como texto, e só
   * com as duas iguais a comparação é exata; o TI orientou consultar em períodos menores, 14/12/2026).
   */
  porDia?: boolean;
  /** Por que a linha do RM fica fora da importação (null: entra). `inicio`: o primeiro dia do mês, dd/mm/aaaa. */
  foraDaImportacao?: (r: LinhaRm, inicio: string) => string | null;
  /** Só na linha do tipo, e não no Importar Dados (o saldo inicial do estoque, do primeiro mês da ferramenta). */
  eventual?: boolean;
};

/** O tipo de movimento fora da lista que a planilha usava: "1.1.11 Baixa de PA por Recusa - Plannix". */
const foraDosTipos = (tipos: ReadonlySet<string>) => (r: LinhaRm) =>
  tipos.has(r.TIPO_MOV ?? "") ? null : [r.TIPO_MOV || "(sem tipo)", r.NM_TIPO_MOV].filter(Boolean).join(" ");

/** As datas do mês na forma da sentença. */
const doPeriodo = (prefixo: string) => (inicio: string, fim: string) => ({ [`${prefixo}_INICIAL`]: inicio, [`${prefixo}_FINAL`]: fim });

/**
 * A linha das peças acabadas pela família, o 3º segmento do código do produto ("03.<obra>.<família>.<sequência>"): as estacas
 * (009), os alveolares (006 lajes e 007 painéis) e a estrutura (as demais famílias das peças, nas contas SEF - Estruturas,
 * Pré-Moldados e Paredes). Conferido em 31/12/2025 com a aba Estoque (2025): Estrutura 1.478,99 m³ no RM × 1.479,00 na
 * planilha, Alveolares 1.112,99 × 1.108,33, Estacas 1.969,34 × 1.978,44.
 */
export const LINHA_DA_FAMILIA: Record<string, "ESTRUTURA" | "ALVEOLARES" | "ESTACAS"> = {
  "001": "ESTRUTURA",
  "002": "ESTRUTURA",
  "003": "ESTRUTURA",
  "004": "ESTRUTURA",
  "005": "ESTRUTURA",
  "016": "ESTRUTURA",
  // As lajes maciças (LMP, LMA) e as peças NPM, famílias de 2026 (15/12/2026; como nas Devoluções, LMP é Estrutura).
  "017": "ESTRUTURA",
  "018": "ESTRUTURA",
  "019": "ESTRUTURA",
  "020": "ESTRUTURA",
  "006": "ALVEOLARES",
  "007": "ALVEOLARES",
  "009": "ESTACAS",
};

/** A peça acabada ("03.") com saldo e de uma família com linha; o resto do estoque fica fora, com o motivo. */
const foraDoEstoque = (r: LinhaRm) => {
  const codigo = r.CD_PRODUTO ?? "";
  if (!codigo.startsWith("03.")) return "Produtos que não são peças acabadas (o almoxarifado)";
  if (!numeroDoRm(r.QTDE_SALDO_TOTAL)) return "Peças sem saldo";
  const familia = codigo.split(".")[2] ?? "";
  if (familia === "010") return "Luvas metálicas (sem volume)";
  if (!LINHA_DA_FAMILIA[familia]) return `Peças da família ${familia || "sem código"} (sem linha)`;
  return null;
};

/** O último dia do mês anterior ao de `inicio` (dd/mm/aaaa): a véspera do primeiro mês, para o saldo inicial. */
const vespera = (inicio: string) => {
  const [, mm, aaaa] = inicio.split("/").map(Number);
  const d = new Date(Date.UTC(aaaa, mm - 1, 0));
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
};

export const FONTES_RM: Record<TipoDoRm, FonteRm> = {
  BALANCETE: {
    rotulo: "Cubo Contábil",
    sentenca: "CUBO.0001",
    codSistema: "C",
    // A sentença global (cadastrada na coligada 0); a coligada dos dados vai no parâmetro CODCOLIGADA.
    codColigada: 0,
    parametros: (inicio, fim, coligada) => ({ CODCOLIGADA: coligada, DATA_INICIAL: inicio, DATA_FINAL: fim }),
    porDia: true,
    // Como o cubo contábil: só a competência buscada e as contas de resultado (grupo 3).
    foraDaImportacao: (r, inicio) => {
      if (r.COMP !== inicio.slice(3)) return `Lançamentos de outra competência (${r.COMP || "sem competência"})`;
      const grupo = (r.SUB_COD_CONTA_4 ?? "").charAt(0);
      if (!grupo) return "Linhas sem conta contábil";
      if (grupo !== "3") return `Contas do grupo ${grupo} (patrimoniais)`;
      if (!Number.isFinite(Number(r.VALOR))) return "Valores que não são número";
      return null;
    },
  },
  REQUISICOES: {
    rotulo: "Requisições",
    sentenca: "BPM.CONTR.004",
    codSistema: "T",
    parametros: doPeriodo("P_DT_ENTRADA"),
    // Só as baixas do almoxarifado e do Plannix, como na planilha: ficam fora a 1.1.11 (Baixa de PA por Recusa - Plannix) e
    // a 1.1.16 (Baixa de Material do Estoque - Complementar Plannix) — decisão do Adão, 14/12/2026.
    foraDaImportacao: foraDosTipos(new Set(["1.1.02", "1.1.03"])),
  },
  NOTAS_FISCAIS: {
    rotulo: "Notas Fiscais",
    sentenca: "BPM.CONTR.002",
    codSistema: "T",
    parametros: (inicio, fim) => ({ ...doPeriodo("P_DT_ENTRADA")(inicio, fim), IDENTIFICADOR: 0 }),
    // Os tipos que a planilha usava (01 a 10/2026). Ficam fora, como nela, as entradas de PA do Plannix (4.1.05, 4.1.08,
    // 4.1.20…), os adiantamentos (1.2.11, 1.2.12), as devoluções (1.2.18, 1.2.20…, que têm a importação delas), o
    // imobilizado (1.2.05), a compra com IPI (1.2.98) e as notas sem financeiro (1.2.25, 1.2.36), entre outros.
    foraDaImportacao: foraDosTipos(
      new Set([
        "1.2.01", "1.2.02", "1.2.04", "1.2.07", "1.2.08", "1.2.09", "1.2.10", "1.2.13", "1.2.17", "1.2.19",
        "1.2.22", "1.2.28", "1.2.29", "1.2.92", "1.2.94", "1.2.96", "1.2.97", "1.2.99", "4.1.07",
      ]),
    ),
  },
  DEVOLUCAO: {
    rotulo: "Devoluções",
    sentenca: "BPM.CONTR.005",
    codSistema: "T",
    parametros: (inicio, fim) => ({ ...doPeriodo("P_DT_EMI")(inicio, fim), IDENTIFICADOR: 0 }),
  },
  SAIDA: {
    rotulo: "Saídas",
    sentenca: "BPM.CONTR.001.X",
    codSistema: "T",
    parametros: doPeriodo("P_DT_EMI"),
  },
  // A posição das peças acabadas no último dia do mês (decisão do Adão, 15/12/2026: o volume do RM e o valor de custo do RM).
  ESTOQUE: {
    rotulo: "Saldo do Estoque",
    sentenca: "BPM.CONTR.015.1",
    codSistema: "T",
    parametros: (_inicio, fim) => ({ P_CODFILIAL: 0, P_DT_FIM: fim }),
    foraDaImportacao: foraDoEstoque,
  },
  // O saldo inicial: a mesma posição, na véspera do primeiro mês da ferramenta (a aba Estoque (2025) era ela em 31/12/2025).
  ESTOQUE_INICIAL: {
    rotulo: "Saldo Inicial do Estoque",
    sentenca: "BPM.CONTR.015.1",
    codSistema: "T",
    parametros: (inicio) => ({ P_CODFILIAL: 0, P_DT_FIM: vespera(inicio) }),
    foraDaImportacao: foraDoEstoque,
    eventual: true,
  },
};

export const TIPOS_DO_RM = Object.keys(FONTES_RM) as TipoDoRm[];
export const ehTipoDoRm = (tipo: string): tipo is TipoDoRm => tipo in FONTES_RM;

// ---------------------------------------------------------------------------
// O resultado da sentença

const decodificar = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

/**
 * As linhas do NewDataSet da sentença: um <Resultado> por linha, um elemento por coluna. A coluna vazia no RM não vem no
 * XML (fica ausente na linha).
 */
export function linhasDoResultado(xml: string): LinhaRm[] {
  const linhas: LinhaRm[] = [];
  for (const m of xml.matchAll(/<Resultado>([\s\S]*?)<\/Resultado>/g)) {
    const linha: LinhaRm = {};
    for (const c of m[1].matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)) linha[c[1]] = decodificar(c[2]).trim();
    linhas.push(linha);
  }
  return linhas;
}

// ---------------------------------------------------------------------------
// Os valores do RM

const texto = (v: string | undefined) => (v === undefined || v === "" ? null : v);

/** A data do RM ("2026-11-03T00:00:00"), à meia-noite UTC, como as datas lidas da planilha. */
const dataDoRm = (v: string | undefined) => {
  const m = (v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
};

/** A data do RM em dd/mm/aaaa, a forma que as regras das notas (as mesmas da planilha) leem. */
const dataEmTexto = (v: string | undefined) => {
  const m = (v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : null;
};

/** O número do RM, com ponto ou vírgula decimal ("11.48", o volume "1,225"); vazio ou inválido, zero. */
function numeroDoRm(v: string | undefined): number {
  const n = Number((v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/** O número do RM ("11.48"): vazio é null; o que não é número, undefined (recusa). */
const decimalDoRm = (v: string | undefined): Decimal | null | undefined => {
  if (v === undefined || v === "") return null;
  return /^-?\d+(\.\d+)?$/.test(v) ? new Decimal(v) : undefined;
};

// ---------------------------------------------------------------------------
// As requisições e as notas fiscais

/** Os itens do mês das requisições ou das notas fiscais, com as mesmas recusas da leitura da planilha. */
export function lerDocumentosDoRm(tipo: "REQUISICOES", linhas: LinhaRm[]): LeituraDocumentos<ItemRequisicao>;
export function lerDocumentosDoRm(tipo: "NOTAS_FISCAIS", linhas: LinhaRm[]): LeituraDocumentos<ItemNotaFiscal>;
export function lerDocumentosDoRm(tipo: "REQUISICOES" | "NOTAS_FISCAIS", linhas: LinhaRm[]): LeituraDocumentos<ItemRequisicao | ItemNotaFiscal> {
  const itens: Array<ItemRequisicao | ItemNotaFiscal> = [];
  const rejeicoes: RejeicaoDocumento[] = [];
  linhas.forEach((r, i) => {
    const linha = i + 1;
    // Nas notas sem a conta de resultado (as de estoque), a conta debitada: a regra da planilha.
    const conta = tipo === "NOTAS_FISCAIS" ? r.CONTA_CONTABIL || r.CONTA_DEBITO : r.CONTA_CONTABIL;
    if (!conta) {
      // A mesma mensagem da leitura da planilha: a prévia compara as duas origens pelo conteúdo.
      rejeicoes.push({ linha, codigo: "SEM_CONTA", mensagem: "Linha sem CONTA_CONTABIL." });
      return;
    }
    const valor = decimalDoRm(r.VLR_TOTAL);
    if (valor === undefined) {
      rejeicoes.push({ linha, codigo: "VALOR_INVALIDO", mensagem: `VLR_TOTAL não é um número: ${r.VLR_TOTAL}.` });
      return;
    }
    const filial = Number(r.FILIAL);
    const comum = {
      linhaArquivo: linha,
      identificador: texto(r.IDENTIFICADOR),
      filial: Number.isInteger(filial) && filial > 0 ? filial : null,
      codigoCentroCusto: texto(r.CENTRO_CUSTO),
      nomeCentroCusto: texto(r.NOME_CENTRO_CUSTO),
      projeto: texto(r.PROJETO),
      tarefa: texto(r.TAREFA),
      nomeTarefa: texto(r.NOME_TAREFA),
      naturezaOrcamentaria: texto(r.NAT_ORCAMENTARIA),
      contaContabil: conta,
      codigoProduto: texto(r.CD_PRODUTO),
      descricaoItem: texto(r.DESCRICAO_ITEM),
      quantidade: decimalDoRm(r.QTD) ?? null,
      // Vazio conta como zero, como na planilha.
      valorTotal: valor ?? new Decimal(0),
      tipoMovimento: texto(r.TIPO_MOV),
      nomeTipoMovimento: texto(r.NM_TIPO_MOV),
    };
    itens.push(
      tipo === "REQUISICOES"
        ? { ...comum, dataBaixa: dataDoRm(r.DATA_BAIXA), descricaoConta: texto(r.DESC_CONTA_CONTABIL), contaEstoque: texto(r.CONTA_ESTOQUE), valorUnitario: decimalDoRm(r.VLR_UNITARIO) ?? null }
        : {
            ...comum,
            dataEmissao: dataDoRm(r.DATA_EMISSAO),
            dataSaida: dataDoRm(r.DATA_SAIDA),
            numero: texto(r.NF),
            codigoFornecedor: texto(r.CD_FORNECEDOR),
            fornecedor: texto(r.FANTASIA),
            subtotal: decimalDoRm(r.SUBTOTAL) ?? null,
            desconto: decimalDoRm(r.DESCONTO) ?? null,
            cfop: texto(r.CFOP),
          },
    );
  });
  // A sentença já é do mês: nada fora dele.
  return { ok: true, itens, rejeicoes, lidas: linhas.length, foraDoMes: 0 };
}

// ---------------------------------------------------------------------------
// As devoluções e as saídas

/** Os campos da nota no RM (as mesmas colunas nas duas sentenças), para as regras comuns com a planilha. */
const camposDaNota = (r: LinhaRm): CamposDaNota => ({
  dataEmissao: dataEmTexto(r.DATA_EMISSAO),
  notaFiscal: texto(r.NF),
  projeto: texto(r.PROJETO),
  filial: texto(r.FILIAL),
  codigoProduto: texto(r.CD_PRODUTO),
  descricao: texto(r.DESCRICAO_ITEM),
  quantidade: texto(r.QTD),
  total: texto(r.VLR_TOTAL),
  movimento: texto(r.TIPO_MOV),
  nomeMovimento: texto(r.NM_TIPO_MOV),
  icms: texto(r.ICMS_VLR),
  pis: texto(r.PIS_VLR),
  cofins: texto(r.COFINS_VLR),
});

/** Os registros do mês das devoluções ou das saídas, pelas regras da planilha (registroDaDevolucao / registroDaSaida). */
export function lerListaDoRm(tipo: "DEVOLUCAO" | "SAIDA", linhas: LinhaRm[], ano: number, mes: number): LeituraLista {
  const regra = tipo === "DEVOLUCAO" ? registroDaDevolucao : registroDaSaida;
  return contabilizar(linhas.map((r, i) => regra(camposDaNota(r), i + 1, ano, mes)));
}

// ---------------------------------------------------------------------------
// O balancete

/** As colunas de agrupamento da tabela dinâmica do cubo contábil: um lançamento por combinação delas. */
const DIMENSOES_DO_BALANCETE = ["FILIAL", "ID", "COD_CUSTO", "C_CUSTO", "SUB_COD_CONTA_4", "REDUZIDO_CONTA", "CONTA", "CLI_FORN", "EMISSAO", "HISTORICO"] as const;

/**
 * Os lançamentos do mês com as linhas da CUBO.0001 (as contas de resultado do mês): um por filial, ID, centro, conta,
 * cliente ou fornecedor, emissão e histórico, com a soma do VALOR — a granularidade da tabela dinâmica do cubo contábil,
 * a mesma do balancete detalhado da planilha. As recusas são as da leitura da planilha (conta ausente, filial inválida).
 */
export function lerBalanceteDoRm(linhas: LinhaRm[]): LeituraBalancete {
  const somas = new Map<string, { r: LinhaRm; soma: number }>();
  for (const r of linhas) {
    const chave = DIMENSOES_DO_BALANCETE.map((d) => (d === "EMISSAO" ? (r.EMISSAO ?? "").slice(0, 10) : (r[d] ?? ""))).join("\u0001");
    const s = somas.get(chave) ?? { r, soma: 0 };
    s.soma += Number(r.VALOR);
    somas.set(chave, s);
  }
  const ordem = (r: LinhaRm) => [r.FILIAL ?? "", r.COD_CUSTO ?? "", r.REDUZIDO_CONTA ?? "", (r.ID ?? "").padStart(12, "0"), r.EMISSAO ?? ""].join("|");
  const agrupadas = [...somas.values()]
    .map((s) => ({ r: s.r, centavos: Math.round(s.soma * 100) }))
    .sort((a, b) => ordem(a.r).localeCompare(ordem(b.r)));

  const lancamentos: LinhaBalancete[] = [];
  const rejeicoes: Rejeicao[] = [];
  let semMovimento = 0;
  let somaArquivo = new Decimal(0);
  agrupadas.forEach(({ r, centavos }, i) => {
    const linha = i + 1;
    const valor = new Decimal(centavos).dividedBy(100);
    if (centavos === 0) {
      semMovimento++;
      return;
    }
    somaArquivo = somaArquivo.plus(valor);
    const reduzido = texto(r.REDUZIDO_CONTA);
    const filial = Number(r.FILIAL);
    const base = { linha, filial: r.FILIAL ?? "", codigoCentroCusto: texto(r.COD_CUSTO), reduzido, valor: valor.toFixed(2) };
    if (!reduzido) {
      rejeicoes.push({ ...base, codigo: "CONTA_AUSENTE", mensagem: "Lançamento com movimentação e sem conta (REDUZIDO_CONTA vazio)." });
      return;
    }
    if (!Number.isInteger(filial) || filial <= 0) {
      rejeicoes.push({ ...base, codigo: "FILIAL_INVALIDA", mensagem: `Filial "${r.FILIAL ?? ""}" não é um código de filial.` });
      return;
    }
    lancamentos.push({
      linhaArquivo: linha,
      filial,
      codigoCentroCusto: texto(r.COD_CUSTO),
      nomeCentroCusto: texto(r.C_CUSTO),
      reduzido,
      descricaoConta: texto(r.CONTA),
      valorMovimento: valor,
      cliForn: texto(r.CLI_FORN),
      emissao: dataDoRm(r.EMISSAO),
      historico: texto(r.HISTORICO),
      idMovimento: texto(r.ID),
    });
  });
  // Sem a Total Geral da planilha: a soma é a do próprio RM, e não há o que conferir contra ela.
  return { ok: true, linhasLidas: agrupadas.length, lancamentos, rejeicoes, ignoradas: { subtotais: 0, semMovimento }, somaArquivo, totalGeral: null, tabelasDoMes: 1 };
}

// ---------------------------------------------------------------------------
// O estoque

/** O saldo de uma obra e linha no RM: a obra pelo número (o 2º segmento do código da peça) e o projeto do RM. */
export type SaldoDoRm = {
  /** O número da obra (as estacas, todas no depósito M9999, como no cálculo do SIG). */
  numero: number;
  /** O código do projeto no RM (a letra pode ser outra que a da obra no SIG: M488603 × L488603). */
  projeto: string | null;
  linha: "ESTRUTURA" | "ALVEOLARES" | "ESTACAS";
  pecas: number;
  volume: Decimal;
  valor: Decimal;
};

/**
 * Os saldos por obra e linha da ficha físico-financeira (BPM.CONTR.015.1) das peças acabadas: o volume (a quantidade × o volume
 * da peça) e o valor de custo do RM (o total da ficha). As estacas ficam todas no depósito M9999, como no cálculo do SIG.
 */
export function lerEstoqueDoRm(linhas: LinhaRm[]): SaldoDoRm[] {
  const saldos = new Map<string, SaldoDoRm>();
  for (const r of linhas) {
    const partes = (r.CD_PRODUTO ?? "").split(".");
    const linha = LINHA_DA_FAMILIA[partes[2] ?? ""];
    if (!linha) continue;
    const estaca = linha === "ESTACAS";
    const numero = estaca ? 9999 : Number(partes[1]);
    const chave = `${numero}|${linha}`;
    const s = saldos.get(chave) ?? { numero, projeto: estaca ? "M9999" : null, linha, pecas: 0, volume: new Decimal(0), valor: new Decimal(0) };
    if (!s.projeto && r.PROJETO) s.projeto = r.PROJETO;
    const quantidade = numeroDoRm(r.QTDE_SALDO_TOTAL);
    s.pecas += quantidade;
    s.volume = s.volume.plus(new Decimal(quantidade).times(numeroDoRm(r.VOLUME)));
    s.valor = s.valor.plus(numeroDoRm(r.TOTAL_SALDO_TOTAL));
    saldos.set(chave, s);
  }
  return [...saldos.values()]
    .map((s) => ({ ...s, volume: s.volume.toDecimalPlaces(3), valor: s.valor.toDecimalPlaces(2) }))
    .sort((a, b) => a.linha.localeCompare(b.linha) || a.numero - b.numero);
}
