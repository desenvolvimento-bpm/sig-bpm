import { Prisma } from "../../../generated/prisma/client.js";
import type { TipoImportacao } from "../../../generated/prisma/enums.js";
import { volumeAdotado } from "../listas/definicoesListas.js";
import { contabilizar, rejeitar, type CodigoUnidade, type LeituraLista, type Resultado } from "../listas/leituraListas.js";

const Decimal = Prisma.Decimal;

/**
 * As listas do Fechamento Mensal que também vêm da API do Plannix (17/12/2026, pedido do Adão): os Projetos, a Produção, a
 * Expedição e a Montagem. De cada tipo, a rota do Plannix (por período, uma consulta por mês), o que fica fora da importação
 * e a conversão das linhas direto nos registros do SIG, peça a peça (com o Código Controle, a peça física no Plannix), sem
 * passar por uma aba. O arquivo Excel continua valendo: o modal de Importar / Reimportar oferece as duas origens.
 *
 * As regras são as da planilha LISTAS REALIZADO (OPERAÇÃO) (decisão do Adão, 17/12/2026), conferidas em 09, 10 e 11/2026 com o
 * que o SIG tinha importado dela (as diferenças que sobraram são do Plannix: peças recusadas, devolvidas ou lançadas depois da
 * exportação da planilha):
 * - Produção = os registros da concretagem liberados (a armação e as concretagens recusadas ficam fora);
 * - Expedição = as peças EXPEDIDAS das cargas do mês (as devolvidas ficam fora), com o volume adotado, como a aba Expedição (Lista);
 * - Montagem = as peças montadas das obras de venda global (sigla com G); as das obras mercantis (sigla com L) ficam fora, como
 *   na aba Montagem (Lista) (10/2026: igual por obra e linha);
 * - Projetos = todas as peças projetadas no mês (também as recusadas depois), cada linha uma peça física (o volume dela, sem
 *   multiplicar pela quantidade, que é o número de peças do tipo); as das obras mercantis entram na lista, e o rateio de projeto
 *   só conta as de venda global (totaisOperacao.ts), como a coluna Venda da aba Projetos (Resumo).
 * Uma peça repetida no mês (a mesma concretagem, carga ou montagem duas vezes) entra uma vez, a da data mais recente (guia do
 * Davi, 16/12/2026; não houve nenhuma em 09 a 11/2026).
 *
 * A linha de cada peça é a do produto dela em cada lista, no cadastro Produtos (Cadastros Gerais › Controladoria › Produtos;
 * 17/12/2026, pedido do Adão: "ao invés de deixar regras chumbadas no código, vamos parametrizar em tela"), e a unidade, a da linha.
 * O produto sem linha numa lista fica fora dela (a SAPATA, moldada na obra, fora da Produção); o produto fora do cadastro é recusado,
 * com o nome, para ser incluído. A linha e a unidade vão no retrato com a peça, no momento da busca: a prévia, o processamento e as
 * comparações seguintes leem a mesma classificação, mesmo que o cadastro mude depois.
 *
 * As linhas guardadas no retrato têm só os campos que o SIG usa: ficam fora o CPF e o CNPJ, o motorista, a CNH, as placas e o
 * preço de venda (o guia pede que não se gravem).
 */

export type TipoDoPlannix = Extract<TipoImportacao, "PROJETO" | "PRODUCAO" | "EXPEDICAO" | "MONTAGEM">;
export const TIPOS_DO_PLANNIX: TipoDoPlannix[] = ["PROJETO", "PRODUCAO", "EXPEDICAO", "MONTAGEM"];
export const ehTipoDoPlannix = (tipo: string): tipo is TipoDoPlannix => (TIPOS_DO_PLANNIX as string[]).includes(tipo);

/** Uma linha do Plannix no retrato: os campos que o SIG usa, em texto (os números como o Plannix os mandou). */
export type LinhaPlannix = Record<string, string>;

/**
 * A linha de um produto numa lista: o código da linha, a unidade e o tipo dela (18/12/2026, pedido do Adão: todas as linhas vigentes,
 * também as de Serviços, que são do tipo OBRA); nula, o produto fica fora da lista.
 */
export type LinhaDoProduto = { codigo: string; unidade: CodigoUnidade; tipo: "PRODUTO" | "OBRA" } | null;
/**
 * O cadastro Produtos no momento da busca: pela chave do nome do produto (chaveDoProduto), o nome e a linha em cada lista do Plannix.
 */
export type ClassificacaoDosProdutos = Map<string, { nome: string; linhas: Record<TipoDoPlannix, LinhaDoProduto> }>;

/** A chave do nome de um produto: sem diferença de maiúsculas, acentos e espaços. */
export const chaveDoProduto = (nome: string | null | undefined) =>
  (nome ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

type Separacao = { linhas: LinhaPlannix[]; lidas: number; fora: Map<string, number> };

export type FontePlannix = {
  /** O nome do tipo nas mensagens. */
  rotulo: string;
  /** A rota /bi do Plannix, consultada pelo período do mês (dataInicial e dataFinal, aaaa-mm-dd). */
  rota: string;
  /** O que entra na importação, em uma frase (a aba Plannix da tela Externo). */
  regra: string;
  /**
   * As linhas da resposta que entram na importação (achatadas, só os campos que o SIG usa, com a linha e a unidade do produto) e o
   * que ficou fora, com o motivo.
   */
  separar: (resposta: unknown, anoMes: string, produtos: ClassificacaoDosProdutos) => Separacao;
};

type Objeto = Record<string, unknown>;
const lista = (x: unknown): Objeto[] => (Array.isArray(x) ? x.filter((o): o is Objeto => !!o && typeof o === "object") : []);
const textoDe = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const maiusculo = (v: unknown) => textoDe(v).toUpperCase();

/** Os campos da linha em texto, sem os vazios. */
function campos(origem: Objeto, nomes: Record<string, string>): LinhaPlannix {
  const l: LinhaPlannix = {};
  for (const [daqui, doPlannix] of Object.entries(nomes)) {
    const v = textoDe(origem[doPlannix]);
    if (v) l[daqui] = v;
  }
  return l;
}

/** Conta o motivo de uma linha que fica fora. */
const contar = (fora: Map<string, number>, motivo: string) => fora.set(motivo, (fora.get(motivo) ?? 0) + 1);

/** Uma peça por Código Controle: a de data mais recente; as outras ficam fora, com o motivo. */
function umaPorPeca(linhas: LinhaPlannix[], fora: Map<string, number>, motivo: string): LinhaPlannix[] {
  const porPeca = new Map<string, LinhaPlannix>();
  const semCodigo: LinhaPlannix[] = [];
  for (const l of linhas) {
    const k = l.codigoControle;
    if (!k) {
      semCodigo.push(l);
      continue;
    }
    const outra = porPeca.get(k);
    if (!outra) porPeca.set(k, l);
    else {
      contar(fora, motivo);
      if ((l.data ?? "") > (outra.data ?? "")) porPeca.set(k, l);
    }
  }
  return [...porPeca.values(), ...semCodigo];
}

const doMes = (data: string | undefined, anoMes: string) => (data ?? "").slice(0, 7) === anoMes;

/** O nome da lista nos motivos (o produto fora dela). */
const NOME_DA_LISTA: Record<TipoDoPlannix, string> = { PROJETO: "dos Projetos", PRODUCAO: "da Produção", EXPEDICAO: "da Expedição", MONTAGEM: "da Montagem" };

/**
 * A linha da peça pelo produto (o cadastro Produtos): com a linha, a peça a leva (o código e a unidade); o produto sem linha na lista
 * fica fora (falso), com o motivo; o produto fora do cadastro segue sem a linha, e a leitura o recusa com o nome.
 */
function classificar(l: LinhaPlannix, tipo: TipoDoPlannix, produtos: ClassificacaoDosProdutos, fora: Map<string, number>): boolean {
  const produto = produtos.get(chaveDoProduto(l.produto));
  if (!produto) return true;
  const linha = produto.linhas[tipo];
  if (!linha) {
    contar(fora, `${produto.nome}: produto fora ${NOME_DA_LISTA[tipo]} (Cadastros Gerais › Controladoria › Produtos)`);
    return false;
  }
  l.linha = linha.codigo;
  l.unidadeDaLinha = String(linha.unidade);
  // As linhas de Serviços (18/12/2026) levam o tipo; sem ele (os retratos de antes), a linha é de produto.
  if (linha.tipo === "OBRA") l.tipoDaLinha = "OBRA";
  return true;
}

export const FONTES_PLANNIX: Record<TipoDoPlannix, FontePlannix> = {
  PROJETO: {
    rotulo: "Projetos liberados",
    rota: "pecasProjetadas",
    regra: "Todas as peças projetadas no mês, cada uma com o volume dela, na linha do produto (o rateio de projeto conta só as obras de venda global, sigla com G).",
    separar(resposta, anoMes, produtos) {
      const fora = new Map<string, number>();
      const linhas: LinhaPlannix[] = [];
      const todas = lista(resposta);
      for (const r of todas) {
        const l = campos(r, {
          siglaObra: "siglaObra", nomeObra: "nomeObra", unidade: "Unidade", data: "Data", codigoControle: "codigoControle",
          nomePeca: "nomePeca", codPeca: "codPeca", produto: "produto", grupo: "grupo", secao: "secao", comprimento: "comprimento",
          volume: "volume", peso: "pesoTotalPeca", status: "status",
        });
        if (!doMes(l.data, anoMes)) contar(fora, "Peças projetadas em outro mês");
        else if (classificar(l, "PROJETO", produtos, fora)) linhas.push(l);
      }
      return { linhas: umaPorPeca(linhas, fora, "Peças repetidas no mês (vale a de data mais recente)"), lidas: todas.length, fora };
    },
  },
  PRODUCAO: {
    rotulo: "Produção (m³)",
    rota: "producao",
    regra: "As concretagens liberadas do mês, na linha do produto; a armação, as concretagens recusadas e os produtos sem linha na Produção ficam fora.",
    separar(resposta, anoMes, produtos) {
      const fora = new Map<string, number>();
      const linhas: LinhaPlannix[] = [];
      const todas = lista(resposta);
      for (const r of todas) {
        const fase = maiusculo(r.FaseProducao);
        if (fase !== "CONCRETAGEM") {
          contar(fora, fase === "ARMAÇÃO" ? "Registros da armação (a produção conta a concretagem)" : `Registros da fase ${fase || "sem fase"}`);
          continue;
        }
        if (maiusculo(r.status) !== "LIBERADO") {
          contar(fora, "Concretagens recusadas");
          continue;
        }
        const l = campos(r, {
          siglaObra: "siglaObra", nomeObra: "nomeObra", unidade: "Unidade", data: "Data", codigoControle: "codigoControle",
          nomePeca: "nomePeca", produto: "produto", grupo: "grupo", secao: "secao", comprimento: "comprimento", volume: "volume",
        });
        if (!doMes(l.data, anoMes)) contar(fora, "Concretagens de outro mês");
        else if (classificar(l, "PRODUCAO", produtos, fora)) linhas.push(l);
      }
      return { linhas: umaPorPeca(linhas, fora, "Concretagens repetidas da mesma peça (vale a mais recente)"), lidas: todas.length, fora };
    },
  },
  EXPEDICAO: {
    rotulo: "Expedição",
    rota: "cargasexpedidas",
    regra: "As peças expedidas nas cargas do mês, com o volume adotado, na linha do produto; as devolvidas e os produtos sem linha na Expedição ficam fora.",
    separar(resposta, anoMes, produtos) {
      const fora = new Map<string, number>();
      const linhas: LinhaPlannix[] = [];
      let lidas = 0;
      for (const carga of lista(resposta)) {
        const daCarga = campos(carga, { siglaObra: "siglaObra", nomeObra: "nomeObra", numeroCarga: "numCarga", data: "Data" });
        for (const p of lista(carga.pecas)) {
          lidas++;
          if (maiusculo(p.StatusPeca) !== "EXPEDIDA") {
            contar(fora, maiusculo(p.StatusPeca) === "DEVOLVIDA" ? "Peças devolvidas" : `Peças na situação ${textoDe(p.StatusPeca) || "sem situação"}`);
            continue;
          }
          if (!doMes(daCarga.data, anoMes)) {
            contar(fora, "Peças de cargas de outro mês");
            continue;
          }
          const l = {
            ...daCarga,
            ...campos(p, { codigoControle: "CodigoControle", nomePeca: "NomePeca", volume: "Volume", peso: "Peso", produto: "produto", grupo: "grupo", secao: "secao" }),
          };
          if (classificar(l, "EXPEDICAO", produtos, fora)) linhas.push(l);
        }
      }
      return { linhas: umaPorPeca(linhas, fora, "Peças repetidas em outra carga do mês (vale a mais recente)"), lidas, fora };
    },
  },
  MONTAGEM: {
    rotulo: "Montagem",
    rota: "pecasMontadas",
    regra: "As peças montadas no mês nas obras de venda global (sigla com G), na linha do produto; as das obras mercantis e os produtos sem linha na Montagem ficam fora.",
    separar(resposta, anoMes, produtos) {
      const fora = new Map<string, number>();
      const linhas: LinhaPlannix[] = [];
      const todas = lista(resposta);
      for (const r of todas) {
        const l = campos(r, {
          siglaObra: "siglaObra", nomeObra: "nomeObra", data: "Data", codigoControle: "codigoControle", nomePeca: "nomePeca",
          produto: "produto", grupo: "grupo", secao: "secao", volume: "volume",
        });
        if (!maiusculo(l.siglaObra).startsWith("G")) contar(fora, "Peças das obras de venda mercantil (sigla sem G)");
        else if (!doMes(l.data, anoMes)) contar(fora, "Peças montadas em outro mês");
        else if (classificar(l, "MONTAGEM", produtos, fora)) linhas.push(l);
      }
      return { linhas: umaPorPeca(linhas, fora, "Peças montadas mais de uma vez no mês (vale a mais recente)"), lidas: todas.length, fora };
    },
  },
};

// ---------------------------------------------------------------------------
// As linhas do retrato nos registros do SIG.

/** A data do Plannix (aaaa-mm-ddThh:mm:ss, no horário de Brasília), só o dia, como as datas das planilhas. */
function dataDe(v: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? "");
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

/** O número do Plannix (em texto, com ponto decimal), exato. */
function decimal(v: string | undefined): Prisma.Decimal | null {
  if (v === undefined || v === "") return new Decimal(0);
  try {
    const d = new Decimal(v);
    return d.isFinite() ? d : null;
  } catch {
    return null;
  }
}

const obraDa = (l: LinhaPlannix) => (l.siglaObra ? { codigo: l.siglaObra, nome: l.nomeObra ?? null } : null);
const ou = (v: string | undefined) => v || null;
const daPeca = (l: LinhaPlannix) => `peça ${l.codigoControle ?? l.nomePeca ?? "sem código"}`;

/** Uma linha do retrato no registro do SIG, ou a recusa. `n` é a posição dela no retrato. */
function registroDe(tipo: TipoDoPlannix, l: LinhaPlannix, n: number, ano: number, mes: number): Resultado {
  const d = dataDe(l.data);
  if (!d) return rejeitar(n, "DATA_INVALIDA", `Data "${l.data ?? ""}" inválida (${daPeca(l)}).`);
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() + 1 !== mes) return { tipo: "outroMes" };
  const unidade = Number(l.unidadeDaLinha);
  if (!l.linha || ![1, 2, 3].includes(unidade)) {
    const r = rejeitar(
      n,
      "LINHA_INVALIDA",
      `O produto "${l.produto || "sem produto"}" não está em Cadastros Gerais › Controladoria › Produtos (${daPeca(l)}): inclua-o com as linhas e busque no Plannix de novo.`,
    );
    // O produto e o volume da peça (18/12/2026): a divergência Produto sem Classificação os lê do relatório da importação.
    if (r.tipo === "rejeitada") Object.assign(r.rejeicao, { produto: l.produto || "", quantidade: l.volume ?? "" });
    return r;
  }
  const volume = decimal(l.volume);
  if (!volume) return rejeitar(n, "QUANTIDADE_INVALIDA", `Volume "${l.volume}" não é número (${daPeca(l)}).`);
  const tipoDaLinha: "PRODUTO" | "OBRA" = l.tipoDaLinha === "OBRA" ? "OBRA" : "PRODUTO";
  const base = { linhaArquivo: n, obra: obraDa(l), unidade: unidade as CodigoUnidade, linha: { tipo: tipoDaLinha, codigo: l.linha } };

  if (tipo === "PROJETO" || tipo === "PRODUCAO") {
    const comuns = { data: d, produto: ou(l.produto), nomePeca: ou(l.nomePeca), grupo: ou(l.grupo), secao: ou(l.secao), comprimento: l.comprimento ? decimal(l.comprimento) : null };
    return {
      tipo: "registros",
      registros: [{
        ...base,
        quantidade: volume,
        campos:
          tipo === "PROJETO"
            ? { ...comuns, codigoPeca: ou(l.codPeca), pesoKg: l.peso ? decimal(l.peso) : null }
            : { ...comuns, codigoControle: ou(l.codigoControle), quantidadePecas: 1 },
      }],
    };
  }

  if (tipo === "EXPEDICAO") {
    const peso = decimal(l.peso) ?? new Decimal(0);
    const peca = ou(l.nomePeca);
    return {
      tipo: "registros",
      registros: [{
        ...base,
        quantidade: volumeAdotado(volume, peca, peso),
        campos: { data: d, numeroCarga: ou(l.numeroCarga), nomePeca: peca, codigoControle: ou(l.codigoControle), pesoKg: peso, volumeInformado: volume },
      }],
    };
  }

  return {
    tipo: "registros",
    registros: [{ ...base, quantidade: volume, campos: { data: d, grupo: ou(l.grupo), secao: ou(l.secao), quantidadePecas: new Decimal(1) } }],
  };
}

/** A lista do mês com as linhas do retrato do Plannix: uma peça por registro, na linha e na unidade que a busca deu a ela. */
export function lerListaDoPlannix(tipo: TipoDoPlannix, linhas: LinhaPlannix[], ano: number, mes: number): LeituraLista {
  return contabilizar(linhas.map((l, i) => registroDe(tipo, l, i + 1, ano, mes)));
}
