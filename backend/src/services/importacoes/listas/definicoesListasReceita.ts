import { Prisma } from "../../../generated/prisma/client.js";
import type { TipoImportacao } from "../../../generated/prisma/enums.js";
import type { LinhaPlanilha, ValorCelula } from "../../../lib/xlsx.js";
import {
  codigoDaLinhaDeObra,
  data,
  localizarCabecalho,
  mesmoMes,
  normalizar,
  numero,
  obraDe,
  percorrer,
  rejeitar,
  texto,
  vazia,
  type CodigoUnidade,
  type Resultado,
  type LeituraLista,
  type RegistroLista,
} from "./leituraListas.js";
import { devolucoesDoResumo, saidasDoResumo } from "./leituraResumos.js";
import { nomeDaUnidade } from "../../cadastros/nomesDasUnidades.js";

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

/**
 * Leiaute das listas que alimentam só a receita prévia (Passo 12b), das abas
 * do SIG BPM 2026 - LISTAS REALIZADO (OPERAÇÃO): devoluções, saídas e medições.
 * (Obras encerradas e faturamentos só alimentavam a aba Fechamentos
 * (Faturamento), que ficou fora da ferramenta.)
 *
 * Como nas listas dos rateios, as colunas calculadas da planilha (Período,
 * Linha, Créditos, Etiqueta) são refeitas aqui a partir das colunas de origem,
 * com a regra das fórmulas. As linhas que essas fórmulas deixam de fora (sem
 * projeto, ou com linha "-") não são erro: contam como "sem efeito".
 */

export type TipoListaReceita = Extract<TipoImportacao, "DEVOLUCAO" | "SAIDA" | "MEDICAO">;

/** Total de um campo da lista, por unidade, para o resumo da importação. */
export type TotalLista = { codigo: string; rotulo: string; medida: string; quantidade: string };

export type DefinicaoListaReceita = {
  tipo: TipoListaReceita;
  rotulo: string;
  abas: string[];
  interpretar: (linhas: LinhaPlanilha[], ano: number, mes: number) => LeituraLista;
  /** Totais para conferência com as abas de resumo da planilha. */
  totalizar: (registros: RegistroLista[]) => TotalLista[];
};

const comeca = (s: string, ...prefixos: string[]) => prefixos.some((p) => s.startsWith(p));
const ehGlobal = (projeto: string | null) => normalizar(projeto).startsWith("G");
const soma = (...v: Array<Decimal | undefined>) => v.reduce<Decimal>((a, x) => a.plus(x ?? 0), new Decimal(0));

/**
 * Linha da devolução pela descrição do produto e pela filial — a coluna Linha
 * da `Devoluções (Lista)`. A ordem importa: "LUV" começa com L, mas é luva de
 * estaca; e toda peça da Filial 1 é ESTRUTURA.
 */
export function linhaDaDevolucao(descricao: string | null, filial: number | null): string | null {
  const d = normalizar(descricao);
  if (comeca(d, "LMP", "ESC") || filial === 1) return "ESTRUTURA";
  if (comeca(d, "LUV", "ESD", "ES", "E")) return "ESTACAS";
  if (comeca(d, "L", "PA", "TB")) return "ALVEOLARES";
  return null;
}

/**
 * Linha da saída — a coluna Linha da `Saídas (Lista)`: luva de estaca é
 * ESTACAS; sucata é da metalurgia (linha METALÚRGICA, na Matriz); o resto não
 * entra na receita.
 */
export function linhaDaSaida(descricao: string | null): string | null {
  const d = normalizar(descricao);
  if (d.startsWith("LUV")) return "ESTACAS";
  if (d.includes("SUCATA")) return "METALÚRGICA";
  return null;
}

/** Soma por unidade de um campo dos registros: o formato do resumo. */
function totalPorUnidade(
  registros: RegistroLista[],
  campo: (r: RegistroLista) => Decimal | null | undefined,
  rotulo: string,
  medida: string,
): TotalLista[] {
  const porUnidade = new Map<CodigoUnidade | null, Decimal>();
  for (const r of registros) porUnidade.set(r.unidade, (porUnidade.get(r.unidade) ?? new Decimal(0)).plus(campo(r) ?? 0));
  return [...porUnidade]
    .sort(([a], [b]) => (a ?? 9) - (b ?? 9))
    .map(([u, v]) => ({ codigo: `${rotulo}|${u}`, rotulo: `${rotulo} — ${u ? nomeDaUnidade(u) : "sem unidade"}`, medida, quantidade: v.toFixed(2) }));
}

const valor = (r: RegistroLista) => r.campos.valor as Decimal | null;
const creditos = (r: RegistroLista) => r.campos.creditos as Decimal | null;

/**
 * Os campos de uma nota de devolução ou de saída, item a item: os da aba (Lista) da planilha ou, desde 14/12/2026, os do
 * TOTVS RM (BPM.CONTR.005 e BPM.CONTR.001.X), que vão direto para os registros pelas mesmas regras.
 */
export type CamposDaNota = Record<
  "dataEmissao" | "notaFiscal" | "projeto" | "filial" | "codigoProduto" | "descricao" | "quantidade" | "total" | "movimento" | "nomeMovimento" | "icms" | "pis" | "cofins",
  ValorCelula | undefined
>;

/** A devolução do item: a Linha pela descrição e pela filial e os Créditos (R$), como as colunas calculadas da planilha. */
export function registroDaDevolucao(n: CamposDaNota, linhaArquivo: number, ano: number, mes: number): Resultado {
  if (vazia(n.dataEmissao ?? null)) return { tipo: "vazia" };
  const projeto = texto(n.projeto);
  // Período: sem projeto, a linha fica de fora (coluna Período vazia).
  if (!projeto) return { tipo: "semEfeito" };
  const d = data(n.dataEmissao);
  if (!d) return rejeitar(linhaArquivo, "DATA_INVALIDA", `Data de emissão "${n.dataEmissao}" inválida.`);
  if (!mesmoMes(d, ano, mes)) return { tipo: "outroMes" };
  const filial = numero(n.filial);
  const descricao = texto(n.descricao);
  const linha = linhaDaDevolucao(descricao, filial ? filial.toNumber() : null);
  if (!linha) return { tipo: "semEfeito" };
  const [qtd, total, icms, pis, cofins] = [n.quantidade, n.total, n.icms, n.pis, n.cofins].map((v) => numero(v));
  if (!qtd || !total || !icms || !pis || !cofins) return rejeitar(linhaArquivo, "VALOR_INVALIDO", "Quantidade, valor ou imposto não é número.");
  return {
    tipo: "registros",
    registros: [{
      linhaArquivo,
      obra: obraDe(projeto, null),
      unidade: linha === "ESTRUTURA" ? 1 : 2,
      linha: { tipo: "PRODUTO", codigo: linha },
      quantidade: qtd,
      campos: {
        data: d,
        notaFiscal: texto(n.notaFiscal),
        filial: filial ? filial.toNumber() : null,
        codigoProduto: texto(n.codigoProduto),
        descricao,
        movimento: texto(n.movimento),
        nomeMovimento: texto(n.nomeMovimento),
        valor: total,
        // Créditos (R$): em obra de venda global, zero.
        creditos: ehGlobal(projeto) ? new Decimal(0) : soma(icms, pis, cofins),
        unidadeMedida: "UND",
      },
    }],
  };
}

/** A saída do item: luva de estaca e sucata entram na receita; os Créditos (R$), zero em obra global e sem projeto. */
export function registroDaSaida(n: CamposDaNota, linhaArquivo: number, ano: number, mes: number): Resultado {
  if (vazia(n.dataEmissao ?? null)) return { tipo: "vazia" };
  const projeto = texto(n.projeto);
  const descricao = texto(n.descricao);
  const sucata = normalizar(descricao).includes("SUCATA");
  // Período: a sucata entra mesmo sem projeto; o resto, só com projeto.
  if (!sucata && !projeto) return { tipo: "semEfeito" };
  const d = data(n.dataEmissao);
  if (!d) return rejeitar(linhaArquivo, "DATA_INVALIDA", `Data de emissão "${n.dataEmissao}" inválida.`);
  if (!mesmoMes(d, ano, mes)) return { tipo: "outroMes" };
  const linha = linhaDaSaida(descricao);
  if (!linha) return { tipo: "semEfeito" };
  const [qtd, total, icms, pis, cofins] = [n.quantidade, n.total, n.icms, n.pis, n.cofins].map((v) => numero(v));
  if (!qtd || !total || !icms || !pis || !cofins) return rejeitar(linhaArquivo, "VALOR_INVALIDO", "Quantidade, valor ou imposto não é número.");
  const filial = numero(n.filial);
  return {
    tipo: "registros",
    registros: [{
      linhaArquivo,
      obra: obraDe(projeto, null),
      // A sucata é da metalurgia, na Matriz; a luva de estaca, da Filial.
      unidade: linha === "METALÚRGICA" ? 1 : 2,
      linha: { tipo: "PRODUTO", codigo: linha },
      quantidade: qtd,
      campos: {
        data: d,
        notaFiscal: texto(n.notaFiscal),
        filial: filial ? filial.toNumber() : null,
        codigoProduto: texto(n.codigoProduto),
        descricao,
        movimento: texto(n.movimento),
        nomeMovimento: texto(n.nomeMovimento),
        valor: total,
        // Créditos (R$): zero em obra global e sem projeto.
        creditos: !projeto || ehGlobal(projeto) ? new Decimal(0) : soma(icms, pis, cofins),
        unidadeMedida: "UND",
      },
    }],
  };
}

// ---------------------------------------------------------------------------

const devolucoes: DefinicaoListaReceita = {
  tipo: "DEVOLUCAO",
  rotulo: "Devoluções",
  abas: ["Devoluções (Resumo)"],
  interpretar(linhas, ano, mes) {
    // Desde 09/10/2026, a aba Devoluções (Resumo); o leiaute da lista continua aceito.
    const resumo = devolucoesDoResumo(linhas, ano, mes);
    if (resumo) return resumo;
    const cab = localizarCabecalho(
      linhas,
      ["DATA EMISSÃO", "NOTA FISCAL", "PROJETO", "FILIAL", "DESCRIÇÃO", "QUANTIDADE", "VLR. TOTAL", "MOVIMENTO", "VLR. ICMS", "VLR. PIS", "VLR. COFINS"],
      ["CÓD. PRODUTO", "CLIENTE", "TIPO MOVIMENTO"],
    );
    if ("erro" in cab) return { ok: false, motivo: cab.erro };
    const k = cab.col;
    return percorrer(linhas, cab.numero, (l, c) =>
      registroDaDevolucao(
        {
          dataEmissao: c(k["DATA EMISSÃO"]),
          notaFiscal: c(k["NOTA FISCAL"]),
          projeto: c(k.PROJETO),
          filial: c(k.FILIAL),
          codigoProduto: c(k["CÓD. PRODUTO"]),
          descricao: c(k["DESCRIÇÃO"]),
          quantidade: c(k.QUANTIDADE),
          total: c(k["VLR. TOTAL"]),
          movimento: c(k.MOVIMENTO),
          nomeMovimento: c(k["TIPO MOVIMENTO"]),
          icms: c(k["VLR. ICMS"]),
          pis: c(k["VLR. PIS"]),
          cofins: c(k["VLR. COFINS"]),
        },
        l.numero,
        ano,
        mes,
      ),
    );
  },
  totalizar: (r) => [...totalPorUnidade(r, valor, "Valor", "R$"), ...totalPorUnidade(r, creditos, "Deduções", "R$")],
};

const saidas: DefinicaoListaReceita = {
  tipo: "SAIDA",
  rotulo: "Saídas",
  abas: ["Saídas (Resumo)"],
  interpretar(linhas, ano, mes) {
    // Desde 09/10/2026, a aba Saídas (Resumo); o leiaute da lista continua aceito.
    const resumo = saidasDoResumo(linhas, ano, mes);
    if (resumo) return resumo;
    const cab = localizarCabecalho(
      linhas,
      ["DATA_EMISSAO", "NF", "PROJETO", "FILIAL", "DESCRICAO_ITEM", "QTD", "VLR_TOTAL", "MOVIMENTO", "ICMS_VLR", "PIS_VLR", "COFINS_VLR"],
      ["CD_PRODUTO", "NM_TIPO_MOV"],
    );
    if ("erro" in cab) return { ok: false, motivo: cab.erro };
    const k = cab.col;
    return percorrer(linhas, cab.numero, (l, c) =>
      registroDaSaida(
        {
          dataEmissao: c(k.DATA_EMISSAO),
          notaFiscal: c(k.NF),
          projeto: c(k.PROJETO),
          filial: c(k.FILIAL),
          codigoProduto: c(k.CD_PRODUTO),
          descricao: c(k.DESCRICAO_ITEM),
          quantidade: c(k.QTD),
          total: c(k.VLR_TOTAL),
          movimento: c(k.MOVIMENTO),
          nomeMovimento: c(k.NM_TIPO_MOV),
          icms: c(k.ICMS_VLR),
          pis: c(k.PIS_VLR),
          cofins: c(k.COFINS_VLR),
        },
        l.numero,
        ano,
        mes,
      ),
    );
  },
  totalizar: (r) => [...totalPorUnidade(r, valor, "Valor", "R$"), ...totalPorUnidade(r, creditos, "Deduções", "R$")],
};

const medicoes: DefinicaoListaReceita = {
  tipo: "MEDICAO",
  rotulo: "Medições",
  abas: ["Medições"],
  interpretar(linhas, ano, mes) {
    const cab = localizarCabecalho(
      linhas,
      ["PERÍODO", "PROJETO", "LINHA", "TIPO DE FATURAMENTO", "FAT. BPM (R$)", "EXEC. (ANT.)", "EXEC. (ATUAL)"],
      ["CLIENTE", "OBRA", "LANÇAMENTO"],
    );
    if ("erro" in cab) return { ok: false, motivo: cab.erro };
    const k = cab.col;
    return percorrer(linhas, cab.numero, (l, c) => {
      if (vazia(c(k["PERÍODO"]))) return { tipo: "vazia" };
      const d = data(c(k["PERÍODO"]));
      if (!d) return rejeitar(l.numero, "DATA_INVALIDA", `Período "${c(k["PERÍODO"])}" inválido.`);
      if (!mesmoMes(d, ano, mes)) return { tipo: "outroMes" };
      const [fat, ant, atual] = ["FAT. BPM (R$)", "EXEC. (ANT.)", "EXEC. (ATUAL)"].map((n) => numero(c(k[n])));
      if (!fat || !ant || !atual) return rejeitar(l.numero, "VALOR_INVALIDO", "Faturamento ou percentual de execução não é número.");
      const diferenca = atual.minus(ant);
      const linha = codigoDaLinhaDeObra(c(k.LINHA));
      return {
        tipo: "registros",
        registros: [{
          linhaArquivo: l.numero,
          obra: obraDe(c(k.PROJETO), c(k.OBRA)),
          unidade: 3,
          linha: linha ? { tipo: "OBRA", codigo: linha } : null,
          // Exec. (Dif.) e, multiplicada pelo Fat. BPM, a ROB Serviços (R$).
          quantidade: diferenca,
          campos: {
            tipoLancamento: texto(c(k["LANÇAMENTO"])),
            cliente: texto(c(k.CLIENTE)),
            tipoFaturamento: texto(c(k["TIPO DE FATURAMENTO"])),
            valorFaturamento: fat,
            execucaoAnterior: ant,
            execucaoAtual: atual,
            valorMedido: diferenca.times(fat),
            unidadeMedida: "UND",
          },
        }],
      };
    });
  },
  totalizar: (r) => totalPorUnidade(r, (x) => x.campos.valorMedido as Decimal, "ROB Serviços", "R$"),
};

export const DEFINICOES_LISTAS_RECEITA: Record<TipoListaReceita, DefinicaoListaReceita> = {
  DEVOLUCAO: devolucoes,
  SAIDA: saidas,
  MEDICAO: medicoes,
};

export function ehListaReceita(tipo: TipoImportacao): tipo is TipoListaReceita {
  return tipo in DEFINICOES_LISTAS_RECEITA;
}
