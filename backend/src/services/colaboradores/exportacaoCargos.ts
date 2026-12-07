import { getPrismaClient } from "../../config/prisma.js";
import { limparNome } from "../../lib/arquivosExportados.js";
import { A4, type Cor, DocumentoPDF, type Fonte, largura } from "../../lib/pdfEscrita.js";
import { type AbaEscrita, type Celula, coluna, ESTILO, gerarXlsx } from "../../lib/xlsxEscrita.js";
import { COLUNAS_DOS_CARGOS, GRUPO_DA_MATRIZ, LINHAS_DA_MATRIZ, MARCADOR, NIVEIS_DA_MATRIZ, textoDaRevisao } from "./camposDosCargos.js";

/**
 * O Exportar dos Cargos (07/12/2026, pedido do Adão), montado do banco, com os cargos da tabela da tela (os filtros e a ordem dela):
 * - Excel: uma coluna por campo do modal (COLUNAS_DOS_CARGOS, a mesma lista que a importação lê), com os valores como se gravam
 *   (o Superior Imediato pelo nome, o Ativo em Sim ou Não, os parágrafos em linhas da célula): preenchido, volta pelo Importar.
 * - PDF: uma ficha por cargo (A4 em pé), com todos os campos — uma tabela com 26 colunas não cabe na página.
 */

export const TITULO_DOS_CARGOS = "Gestão de Colaboradores · Cargos";

/** O cargo como o Exportar lê do banco. */
export type CargoExportado = {
  id: string;
  nome: string;
  ativo: boolean;
  revisao: number;
  dataElaboracao: Date;
  superiorImediato: { nome: string } | null;
} & Record<string, unknown>;

const dataBr = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");

/** O valor de cada coluna da planilha, como texto (vazio sem valor). */
export function valoresDoCargo(c: CargoExportado): Record<string, string> {
  return Object.fromEntries(
    COLUNAS_DOS_CARGOS.map((col) => {
      const v =
        col.chave === "funcao"
          ? c.nome
          : col.chave === "superior"
            ? (c.superiorImediato?.nome ?? "")
            : col.chave === "dataElaboracao"
              ? dataBr(c.dataElaboracao)
              : col.chave === "revisao"
                ? textoDaRevisao(c.revisao)
                : col.chave === "ativo"
                  ? c.ativo
                    ? "Sim"
                    : "Não"
                  : String(c[col.chave] ?? "");
      return [col.chave, v];
    }),
  );
}

/** A explicação no alto da planilha: como preencher e importar. */
const COMO_IMPORTAR =
  "Para importar: altere as células, inclua cargos nas linhas de baixo ou apague as linhas dos que saem, e importe o arquivo em Cadastros Auxiliares / " +
  "Gestão de Colaboradores / Cargos / Importar. A importação substitui o cadastro inteiro: os cargos que não estão no arquivo são excluídos (a prévia mostra " +
  "quais) — exporte sem filtros e sem Apenas Ativas para trazer todos. O Superior Imediato é o nome de outro cargo do arquivo; o Ativo, Sim ou Não. Nas " +
  "Principais Atribuições e nas Competências Comportamentais, cada linha da célula (Alt+Enter) é um parágrafo, que ganha o marcador ▪. A Data de " +
  "Elaboração / Revisão e a Revisão (em amarelo) são do sistema e não se importam.";

/** As linhas da planilha antes do cabeçalho; o cabeçalho fica na linha seguinte (a 5ª). */
export function abaDosCargos(cargos: CargoExportado[], geracao: string): AbaEscrita {
  const linhas: Celula[][] = [
    [{ valor: TITULO_DOS_CARGOS, estilo: ESTILO.titulo }],
    [{ valor: geracao, estilo: ESTILO.informacao }],
    [{ valor: COMO_IMPORTAR, estilo: ESTILO.informacao }],
    [],
    COLUNAS_DOS_CARGOS.map((c) => ({ valor: c.rotulo, estilo: ESTILO.cabecalhoQuebra })),
  ];
  const linhaCabecalho = linhas.length;
  for (const cargo of cargos) {
    const v = valoresDoCargo(cargo);
    linhas.push(COLUNAS_DOS_CARGOS.map((c) => ({ valor: v[c.chave] || null, estilo: c.importa ? ESTILO.itemQuebra : ESTILO.itemCalculadoTexto })));
  }
  const iAtivo = COLUNAS_DOS_CARGOS.findIndex((c) => c.chave === "ativo");
  // A lista Sim/Não no Ativo, também nas linhas de baixo (os cargos novos).
  const ultima = linhaCabecalho + cargos.length + 200;
  return {
    nome: "Cargos",
    larguras: COLUNAS_DOS_CARGOS.map((c) => c.largura),
    linhas,
    linhaCabecalho,
    rodape: TITULO_DOS_CARGOS,
    paisagem: true,
    congelarPrimeiraColuna: true,
    validacoes: [{ celulas: `${coluna(iAtivo)}${linhaCabecalho + 1}:${coluna(iAtivo)}${ultima}`, lista: ["Sim", "Não"] }],
  };
}

// ---- PDF: a ficha de cada cargo ------------------------------------------------------------------------------------

const M = 40;
const LARGURA = A4.largura - 2 * M;
const CINZA: Cor = [75, 85, 99];
const CLARO: Cor = [156, 163, 175];
const FUNDO: Cor = [243, 244, 246];
const LINHA: Cor = [229, 231, 235];
const ESCURO: Cor = [17, 24, 39];
const RODAPE = 40;

/** O texto em linhas que cabem na largura (as palavras longas demais, cortadas); os parágrafos vazios, linhas vazias. */
export function quebrar(texto: string, fonte: Fonte, tamanho: number, maximo: number): string[] {
  const linhas: string[] = [];
  for (const paragrafo of texto.replace(/\r\n?/g, "\n").split("\n")) {
    let atual = "";
    for (const palavra of paragrafo.split(/\s+/).filter(Boolean)) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (largura(tentativa, fonte, tamanho) <= maximo) {
        atual = tentativa;
        continue;
      }
      if (atual) linhas.push(atual);
      let p = palavra;
      while (largura(p, fonte, tamanho) > maximo && p.length > 1) {
        let n = p.length - 1;
        while (n > 1 && largura(p.slice(0, n), fonte, tamanho) > maximo) n--;
        linhas.push(p.slice(0, n));
        p = p.slice(n);
      }
      atual = p;
    }
    linhas.push(atual);
  }
  return linhas;
}

class Ficha {
  private y = 0;
  constructor(
    private readonly doc: DocumentoPDF,
    private readonly nome: string,
  ) {}

  /** Uma página nova da ficha: na primeira, o nome do cargo em destaque; nas outras, "(continuação)". */
  pagina(primeira: boolean) {
    this.doc.novaPagina();
    this.y = A4.altura - 50;
    if (primeira) {
      for (const l of quebrar(this.nome, "negrito", 15, LARGURA)) {
        this.doc.texto(M, this.y, l, { fonte: "negrito", tamanho: 15 });
        this.y -= 18;
      }
      this.doc.texto(M, this.y, TITULO_DOS_CARGOS, { tamanho: 8, cor: CINZA });
      this.y -= 16;
    } else {
      this.doc.texto(M, this.y, `${this.nome} (continuação)`, { fonte: "negrito", tamanho: 9, cor: CINZA });
      this.y -= 18;
    }
  }

  /** Garante a altura na página; sem ela, passa para a seguinte. */
  caber(altura: number) {
    if (this.y - altura < RODAPE + 10) this.pagina(false);
  }

  /** Os pares rótulo e valor numa linha, em colunas (x relativo à margem). */
  pares(itens: Array<{ rotulo: string; valor: string; x: number; largura: number }>) {
    const alturas = itens.map((i) => quebrar(i.valor || "—", "normal", 9, i.largura).length);
    this.caber(12 + 11 * Math.max(...alturas));
    for (const i of itens) {
      this.doc.texto(M + i.x, this.y, i.rotulo, { fonte: "negrito", tamanho: 7.5, cor: CINZA });
      quebrar(i.valor || "—", "normal", 9, i.largura).forEach((l, k) => this.doc.texto(M + i.x, this.y - 11 - 11 * k, l, { tamanho: 9, cor: i.valor ? ESCURO : CLARO }));
    }
    this.y -= 12 + 11 * Math.max(...alturas) + 6;
  }

  traco() {
    this.doc.linha(M, this.y + 4, M + LARGURA, this.y + 4, LINHA, 0.6);
    this.y -= 8;
  }

  /** Uma seção: o título e o texto; com marcadores, cada parágrafo com o marcador desenhado (um quadrado) e o texto recuado. */
  secao(titulo: string, texto: string | null, comMarcadores = false) {
    this.caber(14 + 12);
    this.doc.texto(M, this.y, titulo, { fonte: "negrito", tamanho: 10 });
    this.y -= 14;
    if (!texto?.trim()) {
      this.doc.texto(M, this.y, "—", { tamanho: 9, cor: CLARO });
      this.y -= 18;
      return;
    }
    const algumMarcador = comMarcadores && texto.split("\n").some((l) => l.trimStart().startsWith(MARCADOR));
    const recuo = algumMarcador ? 11 : 0;
    for (const paragrafo of texto.replace(/\r\n?/g, "\n").split("\n")) {
      const marcado = algumMarcador && paragrafo.trimStart().startsWith(MARCADOR);
      const corpo = marcado ? paragrafo.trimStart().slice(MARCADOR.length).trim() : paragrafo;
      const linhas = quebrar(corpo, "normal", 9, LARGURA - recuo);
      linhas.forEach((l, k) => {
        this.caber(12);
        if (marcado && k === 0) this.doc.retangulo(M + 2, this.y + 1.5, 3.2, 3.2, ESCURO);
        if (l) this.doc.texto(M + recuo, this.y, l, { tamanho: 9 });
        this.y -= 12;
      });
    }
    this.y -= 8;
  }

  /** A Matriz de Diferenciação por Senioridade: os campos nas linhas, Júnior, Pleno e Sênior nas colunas. */
  matriz(cargo: CargoExportado) {
    const primeira = 120;
    const largo = (LARGURA - primeira) / NIVEIS_DA_MATRIZ.length;
    const xs = [0, ...NIVEIS_DA_MATRIZ.map((_, k) => primeira + k * largo)];
    const ws = [primeira, ...NIVEIS_DA_MATRIZ.map(() => largo)];
    const cabecalho = () => {
      this.doc.retangulo(M, this.y - 4, LARGURA, 14, FUNDO);
      NIVEIS_DA_MATRIZ.forEach(([, nivel], k) => this.doc.texto(M + xs[k + 1] + 4, this.y, nivel, { fonte: "negrito", tamanho: 8 }));
      this.y -= 16;
    };
    this.caber(14 + 16 + 24);
    this.doc.texto(M, this.y, GRUPO_DA_MATRIZ, { fonte: "negrito", tamanho: 10 });
    this.y -= 16;
    cabecalho();
    for (const l of LINHAS_DA_MATRIZ) {
      const celulas = [
        quebrar(l.rotulo, "negrito", 8, ws[0] - 8),
        ...NIVEIS_DA_MATRIZ.map(([sufixo]) => quebrar(String(cargo[`${l.campo}${sufixo}`] ?? "") || "—", "normal", 8, ws[1] - 8)),
      ];
      const altura = 10 * Math.max(...celulas.map((c) => c.length)) + 6;
      if (this.y - altura < RODAPE + 10) {
        this.pagina(false);
        cabecalho();
      }
      celulas.forEach((ls, k) => {
        const vazio = k > 0 && !String(cargo[`${l.campo}${NIVEIS_DA_MATRIZ[k - 1][0]}`] ?? "").trim();
        ls.forEach((t, i) => this.doc.texto(M + xs[k] + 4, this.y - 10 * i, t, { fonte: k === 0 ? "negrito" : "normal", tamanho: 8, cor: vazio ? CLARO : ESCURO }));
      });
      this.y -= altura;
      this.doc.linha(M, this.y + 8, M + LARGURA, this.y + 8, LINHA, 0.4);
    }
    this.y -= 10;
  }
}

/** O PDF: uma ficha por cargo, cada uma começando numa página. */
export function pdfDosCargos(cargos: CargoExportado[], geracao: string) {
  const doc = new DocumentoPDF(A4);
  for (const c of cargos) {
    const v = valoresDoCargo(c);
    const f = new Ficha(doc, c.nome);
    f.pagina(true);
    const meia = LARGURA / 2;
    f.pares([
      { rotulo: "CBO", valor: v.cbo, x: 0, largura: meia - 10 },
      { rotulo: "Superior Imediato", valor: v.superior, x: meia, largura: meia },
    ]);
    f.pares([
      { rotulo: "Data de Elaboração / Revisão", valor: v.dataElaboracao, x: 0, largura: meia - 10 },
      { rotulo: "Revisão", valor: v.revisao, x: meia, largura: 80 },
      { rotulo: "Ativo", valor: v.ativo, x: meia + 100, largura: 80 },
    ]);
    f.traco();
    f.secao("Descrição", c.descricao as string | null);
    f.secao("Missão do Cargo", c.missao as string | null);
    f.secao("Principais Atribuições", c.competencias as string | null, true);
    f.secao("Atividades", c.atividades as string | null);
    f.matriz(c);
    f.secao("Competências Comportamentais", c.competenciasComportamentais as string | null, true);
  }
  for (let p = 1; p <= doc.total; p++) {
    doc.texto(M, 22, geracao, { tamanho: 6.5, cor: CINZA, pagina: p });
    doc.texto(A4.largura - M, 22, `Página ${p} de ${doc.total}`, { tamanho: 6.5, cor: CINZA, alinhar: "direita", pagina: p });
  }
  return doc.gerar(TITULO_DOS_CARGOS);
}

const dataHora = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d).replace(",", "");

/**
 * O arquivo dos cargos: os de `ids`, nessa ordem (a da tabela, com os filtros dela), ou todos, por nome. Os campos da Matriz e os
 * textos vêm do banco como estão gravados.
 */
export async function exportarCargos(ids: string[] | null, formato: "xlsx" | "pdf", usuarioNome: string) {
  const db = getPrismaClient();
  const todos = (await db.colaboradorFuncao.findMany({ orderBy: { nome: "asc" }, include: { superiorImediato: { select: { nome: true } } } })) as unknown as CargoExportado[];
  const porId = new Map(todos.map((c) => [c.id, c]));
  const cargos = ids ? ids.map((id) => porId.get(id)).filter((c): c is CargoExportado => !!c) : todos;
  const geracao = `Gerado em ${dataHora(new Date())} por ${usuarioNome} · SIG BPM`;
  const nomeArquivo = `${limparNome(TITULO_DOS_CARGOS)}.${formato}`;
  if (formato === "xlsx") {
    return { nomeArquivo, tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", conteudo: gerarXlsx([abaDosCargos(cargos, geracao)], TITULO_DOS_CARGOS), linhas: cargos.length };
  }
  return { nomeArquivo, tipo: "application/pdf", conteudo: pdfDosCargos(cargos, geracao), linhas: cargos.length };
}
