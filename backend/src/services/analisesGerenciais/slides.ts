import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";

import { getPrismaClient } from "../../config/prisma.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { diretorioUploads } from "../importacoes/arquivosImportados.js";
import { indicadoresService, posicaoDosIndicadores } from "../relatorios/indicadoresService.js";

import { resultadosService } from "../relatorios/resultadosService.js";
import { ACESSO_TOTAL } from "../acesso/acesso.js";
import { calcularCenario, cenarioDaComparacao, cenarioMarcado, rotuloDaComparacao, type Comparacao } from "../cenarios/indicadoresDoCenario.js";
import { cenariosParaEscolha, marcadosParaEscolha, recusaDoNaoCongelado } from "../cenarios/cenariosCongelados.js";
import { orcamentoDoExercicio } from "../relatorios/orcamento.js";

/**
 * O que os Relatórios Executivos e os Painéis de Bordo têm em comum (31/10/2026, pedido do Adão: os painéis feitos a partir
 * dos relatórios, com as mesmas melhorias e correções): os blocos e as páginas dos slides, as imagens e os vídeos (cada
 * documento na pasta dele), os dados dos cards e das tabelas e as comparações das Configurações (a Padrão e a PROVA).
 */

export class SlidesError extends Error {
  constructor(
    public status: number,
    message: string,
    /** O código do erro (23/10/2026: CONFLITO, o grupo gravado por outro depois de aberto) e os detalhes para a tela. */
    public codigo?: string,
    public detalhes?: Record<string, unknown>,
  ) {
    super(message);
  }
}

/** Os processos com slides (31/10/2026): o nome é também a rota da API e a pasta dos arquivos nos uploads. */
export const PROCESSOS_DOS_SLIDES = ["relatorios-executivos", "paineis-de-bordo"] as const;
export type ProcessoDosSlides = (typeof PROCESSOS_DOS_SLIDES)[number];

/** O usuário: se edita a tela, os departamentos do recorte (null: sem recorte, todos) e os processos com slides que ele lê. */
export type UsuarioDosSlides = {
  id: string;
  nome: string;
  admin: boolean;
  edita: boolean;
  departamentos: Array<string> | null;
  /** Os processos que ele lê (31/10/2026): de onde ele pode colar imagens e vídeos. */
  le: Record<ProcessoDosSlides, boolean>;
};

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const rotuloMes = (ano: number, mes: number) => `${MESES[mes - 1]}/${ano}`;

/** As fontes dos textos (20/10/2026: as cinco da barra de formatação; 22/10/2026, mais cinco abertas). */
export const FONTES_DO_TEXTO = ["ARIAL", "CALIBRI", "SEGOE", "VERDANA", "GEORGIA", "ROBOTO", "OPEN_SANS", "MONTSERRAT", "LATO", "POPPINS"] as const;
export type FonteDoTexto = (typeof FONTES_DO_TEXTO)[number];
/** A formatação de um nível do Sumário (20/10/2026): o tamanho em px, a cor (#rrggbb) e a fonte. */
export type EstiloDoSumario = { negrito?: boolean; italico?: boolean; sublinhado?: boolean; tamanho?: number; cor?: string; fonte?: FonteDoTexto };

/**
 * Os cenários dos cards PROVA (31/10/2026, pedido do Adão), na ordem deles: Forecast, Orçado (o Orçamento Empresarial),
 * Vendido e Anterior — o realizado contra até os quatro cenários marcados.
 */
export const MARCACOES_DO_PROVA: MarcacaoCenario[] = ["PREVISAO", "ORCAMENTO_EMPRESARIAL", "RESULTADOS_VENDIDOS", "RESULTADOS_ANTERIORES"];

/** Um bloco da grade: a posição e o tamanho (em colunas e linhas) e o conteúdo. */
export type BlocoDoRelatorio = { id: string; x: number; y: number; w: number; h: number } & (
  | { tipo: "PAINEL"; /** O ID do card no cadastro do Painel de Bordo (25/11/2026: a tela acha o card por ele; sem ele, pela aba, o quadro, o título e a sigla). */ cardId?: string; aba: "resultados" | "performance"; quadro: string; titulo: string; sigla: string; comGrafico: boolean; /** As opções do gráfico do card (16/10/2026), como no Configurar Gráficos do Painel; sem elas, as do navegador. */ tipoGrafico?: "barras" | "area"; comRotulos?: boolean; cores?: "padrao" | "daltonismo"; /** O Zoom do card (30/10/2026): de 1,25 a 3; sem ele, 1. */ zoom?: number; /** Os dados antes do gráfico (12/11/2026): só o Atual ou só o Acumulado; sem ele, os dois. */ periodos?: "ATUAL" | "ACUMULADO"; /** O card PROVA (31/10/2026): os cenários são os da Comparação PROVA do relatório (a lista de marcações é de antes dela e vale o mesmo); sem ele, o card padrão. */ prova?: true | MarcacaoCenario[] }
  | { tipo: "INDICADOR"; /** O ID do indicador no cadastro (25/11/2026: a tela acha o indicador por ele; sem ele, pelo nome). */ indicadorId?: string; nome: string; grafico?: "MESES" | "ACUMULADO"; /** As opções do gráfico, como nos cards do Painel (22/10/2026). */ tipoGrafico?: "barras" | "area"; comRotulos?: boolean; /** O Zoom do card (30/10/2026). */ zoom?: number; /** O card PROVA (31/10/2026). */ prova?: true | MarcacaoCenario[] }
  | { tipo: "ANOTACAO"; /** O tamanho do texto, em px (23/11/2026: os blocos novos com 20); sem ele, 14 (os de antes). */ tamanho?: number; nota: "POSITIVO" | "NEGATIVO" | "ATENCAO"; texto: string; /** O título (16/10/2026; sem ele, o nome da nota). */ titulo?: string; /** O texto formatado (17/10/2026), em HTML (limpo na tela, ao mostrar). */ html?: string; tamanhoTitulo?: number; /** A fonte do título e o espaçamento entre as linhas (20/10/2026). */ fonteTitulo?: FonteDoTexto; espacamento?: number }
  /** Uma foto (16/10/2026): o arquivo (na pasta do relatório; vazio, o quadro esperando a imagem), a legenda e a proporção (largura ÷ altura). */
  | { tipo: "FOTO"; /** O tamanho do texto, em px (23/11/2026: os blocos novos com 20); sem ele, 14 (os de antes). */ tamanho?: number; arquivo: string; legenda: string; proporcao: number; /** A legenda formatada (17/10/2026), em HTML. */ legendaHtml?: string; /** A Imagem Livre (21/10/2026): só a imagem, sem o fundo, a moldura e a legenda. */ livre?: boolean; /** Os ajustes da imagem (21/10/2026). */ ajustes?: AjustesDeImagem; /** O corte (27/10/2026): a imagem cobre o quadro, que tem o tamanho escolhido, com o zoom e a posição; sem ele, o quadro tem a proporção da imagem. */ recorte?: RecorteDaImagem }
  /**
   * Um vídeo (20/10/2026): um arquivo do computador (na pasta do relatório, até 200 MB) ou um link do YouTube, Instagram,
   * Facebook ou LinkedIn (`url`, o endereço colado; a tela monta o player incorporado), com a legenda e a proporção. Vazio
   * (sem arquivo e sem link), o quadro esperando o vídeo.
   */
  | { tipo: "VIDEO"; /** O tamanho do texto, em px (23/11/2026: os blocos novos com 20); sem ele, 14 (os de antes). */ tamanho?: number; origem: "ARQUIVO" | "LINK"; arquivo: string; url: string; legenda: string; proporcao: number; legendaHtml?: string; /** As Configurações do Vídeo (13/11/2026). */ reproducaoAutomatica?: boolean; recomecarAoTerminar?: boolean }
  /** O Texto Livre (20/10/2026): o texto formatado das anotações, sem o destaque, o título, o ícone e o fundo. */
  | { tipo: "TEXTO"; /** O tamanho do texto, em px (23/11/2026: os blocos novos com 20); sem ele, 14 (os de antes). */ tamanho?: number; texto: string; html?: string; espacamento?: number; /** As Bordas (12/11/2026). */ borda?: { lados: string[]; tipo: string; espessura: number; cor: string } }
  /**
   * O Sumário (20/10/2026): a lista das telas (as abas, da Introdução em diante; num painel, a tela Painel de Bordo) marcadas,
   * com o número do primeiro slide de cada uma, e, em "TELAS_E_SLIDES", também os slides delas; a tela monta a lista e os
   * números a cada vez. O sublinhado entre o nome e o número e a formatação das telas e dos slides (20/10/2026).
   */
  | { tipo: "SUMARIO"; listar: "TELAS" | "TELAS_E_SLIDES"; telas: string[]; linha?: "PONTOS" | "TRACOS" | "LINHA" | "NENHUM"; estilos?: { telas?: EstiloDoSumario; slides?: EstiloDoSumario } }
  /**
   * A tabela de Resultados (22/10/2026): a visão da DRE (0 Consolidado, 1 a 5 as unidades), as linhas escolhidas (os
   * códigos; sem elas, todas), o nível (1 Totais, 2 Atribuições, 3 Contas), os meses anteriores recolhidos ou não e as
   * colunas opcionais (30/10/2026: o R$/m³, a Diferença, o Atingimento e a Eficiência; sem elas, todas).
   */
  | { tipo: "TABELA"; visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; nivel: 1 | 2 | 3; linhas?: string[]; recolhido?: boolean; /** Apenas o Acumulado (12/12/2026): nenhum mês, só os totais. */ soAcumulado?: boolean; colunas?: { unitario: boolean; diferenca: boolean; atingimento: boolean; eficiencia: boolean }; /** A Tabela PROVA (31/10/2026): os cenários da Comparação PROVA lado a lado, no lugar do comparado; sem ela, a Tabela Padrão. */ prova?: true | MarcacaoCenario[] }
  /**
   * O Gráfico (14/12/2026): Barras, Área com Linhas, Radar, Pizza/Rosca ou Atingimento, com os dados do SIG (as séries montadas como
   * a Metodologia, nas fontes escolhidas: o Realizado e os cenários marcados) ou colados do Excel (a tabela), o formato dos números e
   * as opções de cada tipo. A validação de cada campo fica no corpo da gravação (controllers/analisesGerenciais/slides.ts).
   */
  | { tipo: "GRAFICO"; modelo: "BARRAS" | "AREA" | "RADAR" | "PIZZA" | "ATINGIMENTO"; dados: Record<string, unknown>; formato: Record<string, unknown>; opcoes: Record<string, unknown>; zoom?: number }
);

/** Os ajustes de uma imagem (21/10/2026): brilho e saturação em % (100 = como veio), matiz em graus, desfoque em px e transparência em %; sem um deles, o padrão. */
export type AjustesDeImagem = { brilho?: number; matiz?: number; saturacao?: number; desfoque?: number; transparencia?: number };
/**
 * A Imagem de Fundo de uma página (20/10/2026): a foto (na pasta do relatório) cobre o slide inteiro, por cima do
 * cabeçalho, atrás dos blocos. `zoom` (1 a 4) aumenta a imagem a partir do tamanho que cobre a tela, e `x` e `y` (0 a 1)
 * a posicionam (0: encostada à esquerda ou em cima; 1: à direita ou embaixo).
 */
export type FundoDaPagina = { arquivo: string; proporcao: number; zoom: number; x: number; y: number; ajustes?: AjustesDeImagem };
/** O corte de uma imagem (27/10/2026): ela cobre o quadro, com o zoom (1 a 4) e a posição (0 a 1), como a Imagem de Fundo. */
export type RecorteDaImagem = { zoom: number; x: number; y: number };
/** A transição dos slides de um grupo (27/10/2026), guardada em cada página dele. */
export type TransicaoDoGrupo = "ESMAECER" | "ROLAR_VERTICAL" | "ROLAR_HORIZONTAL";

/**
 * As páginas de uma aba (16/10/2026): cada departamento tem uma ou mais páginas, cada uma com a sua grade de blocos. Ficam
 * na coluna `blocos` da aba; a lista antiga (só os blocos, de antes das páginas) vira uma página. O nome da página
 * (16/10/2026) é o do slide na apresentação; sem ele, "Página N".
 */
export type PaginaDoRelatorio = { id: string; nome?: string; blocos: BlocoDoRelatorio[]; fundo?: FundoDaPagina; transicao?: TransicaoDoGrupo; /** Avançar Após (30/10/2026), em segundos. */ avancarApos?: number; /** Recomeçar ao Terminar (11/11/2026, os painéis). */ recomecarAoTerminar?: boolean; /** Ocultar Página (12/11/2026): fora dos slides. */ oculta?: boolean } & SituacaoDaPagina;

/**
 * A situação do slide (28/12/2026, pedido do Adão: "O botão finalizar deve [...] valer apenas para o slide em edição"): finalizado, ele
 * fica só para leitura, com quem o finalizou e quando; sem `situacao`, em elaboração. A apresentação fica finalizada quando todos os
 * slides que aparecem (os não ocultos) estão (situacaoDasPaginas).
 */
export type SituacaoDaPagina = { situacao?: "FINALIZADO"; finalizadoPor?: string; finalizadoEm?: string };
export const paginaFinalizada = (p: Pick<PaginaDoRelatorio, "situacao">) => p.situacao === "FINALIZADO";
/** A página sem a situação (a cópia de um slide começa em elaboração). */
export function semASituacao<P extends SituacaoDaPagina>(p: P): Omit<P, keyof SituacaoDaPagina> {
  const { situacao: _s, finalizadoPor: _p, finalizadoEm: _e, ...resto } = p;
  return resto;
}
/**
 * A situação da apresentação pelos slides (28/12/2026): finalizada quando há algum slide que aparece (não oculto) e todos os que
 * aparecem estão finalizados, com quem finalizou o último e quando; senão, em elaboração.
 */
export function situacaoDasPaginas(paginas: PaginaDoRelatorio[]): { situacao: "EM_ELABORACAO" | "FINALIZADO"; finalizadoPor: string | null; finalizadoEm: Date | null } {
  const visiveis = paginas.filter((p) => !p.oculta);
  if (!visiveis.length || !visiveis.every(paginaFinalizada)) return { situacao: "EM_ELABORACAO", finalizadoPor: null, finalizadoEm: null };
  const ultima = [...visiveis].sort((a, b) => (b.finalizadoEm ?? "").localeCompare(a.finalizadoEm ?? ""))[0];
  return { situacao: "FINALIZADO", finalizadoPor: ultima.finalizadoPor ?? null, finalizadoEm: ultima.finalizadoEm ? new Date(ultima.finalizadoEm) : null };
}
/** O texto de um valor com as chaves em ordem (para comparar o slide finalizado com o que chegou, sem depender da ordem das chaves). */
export function textoEstavel(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(textoEstavel).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${textoEstavel((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v ?? null);
}
export function paginasDe(json: unknown): PaginaDoRelatorio[] {
  const lista = Array.isArray(json) ? json : [];
  if (!lista.length) return [{ id: "p1", blocos: [] }];
  if (lista.some((x) => x && typeof x === "object" && "tipo" in x)) return [{ id: "p1", blocos: lista as BlocoDoRelatorio[] }];
  return lista as PaginaDoRelatorio[];
}

/**
 * As páginas copiadas de outro documento (o Importar de dos relatórios, 16/10/2026; o Copiar de dos painéis, 31/10/2026).
 * Sem "Manter Imagens e Anotações" (17/10/2026), as anotações vêm em branco (o tipo da nota e o título ficam) e as fotos e
 * os vídeos, sem a imagem e sem a legenda (o quadro cinza, esperando a imagem); os cards e as Imagens de Fundo vêm iguais
 * (a Imagem de Fundo vem sempre: 27/10/2026, pedido do Adão). Com `manterFotos` (16/12/2026, pedido do Adão: a Capa e o
 * Encerramento dos relatórios), as fotos vêm iguais, com a imagem e a legenda.
 */
export function paginasCopiadas(paginas: PaginaDoRelatorio[], manter: boolean, { manterFotos = false }: { manterFotos?: boolean } = {}): PaginaDoRelatorio[] {
  // A cópia começa em elaboração (28/12/2026: a situação é de cada slide).
  if (manter) return paginas.map((p) => semASituacao(p));
  const esvaziar = (b: BlocoDoRelatorio): BlocoDoRelatorio =>
    b.tipo === "ANOTACAO"
      ? { ...b, texto: "", html: undefined }
      : b.tipo === "FOTO" && !manterFotos
        ? { ...b, arquivo: "", legenda: "", legendaHtml: undefined }
        : // O vídeo (20/10/2026), como a foto: o quadro vazio, esperando o vídeo.
          b.tipo === "VIDEO"
          ? { ...b, arquivo: "", url: "", legenda: "", legendaHtml: undefined }
          : b;
  return paginas.map((p) => ({ ...semASituacao(p), blocos: p.blocos.map(esvaziar) }));
}

/** As fotos (16/10/2026): na pasta do documento, dentro dos uploads, com um nome sorteado. */
export const NOME_DA_FOTO = /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;
const EXTENSOES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const TIPOS: Record<string, string> = Object.fromEntries(Object.entries(EXTENSOES).map(([t, e]) => [e, t]));
const MAXIMO_DA_FOTO = 10 * 1024 * 1024;

/** Os vídeos (20/10/2026): na mesma pasta das fotos, com um nome sorteado; até 200 MB. */
export const NOME_DO_VIDEO = /^[0-9a-f-]{36}\.(mp4|webm|mov|m4v|ogv)$/;
const EXTENSOES_DE_VIDEO: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "video/x-m4v": "m4v", "video/ogg": "ogv" };
const TIPOS_DE_VIDEO: Record<string, string> = Object.fromEntries(Object.entries(EXTENSOES_DE_VIDEO).map(([t, e]) => [e, t]));
export const MAXIMO_DO_VIDEO = 200 * 1024 * 1024;
/** Os sites dos links de vídeo (20/10/2026). */
export const SITES_DE_VIDEO = /^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com|instagram\.com|facebook\.com|fb\.watch|linkedin\.com)(\/|$)/i;

/** A pasta das fotos e dos vídeos de um documento: uploads/<processo>/<id> (os dos relatórios, uploads/relatorios-executivos/<id>). */
export const pastaDosArquivos = (processo: ProcessoDosSlides, id: string) => join(diretorioUploads(), processo, id);

/** Os arquivos de uma página: as fotos, os vídeos e a Imagem de Fundo (20/10/2026). */
export const arquivosDaPagina = (p: PaginaDoRelatorio) => [
  ...p.blocos.flatMap((b) => ((b.tipo === "FOTO" || b.tipo === "VIDEO") && b.arquivo ? [b.arquivo] : [])),
  ...(p.fundo?.arquivo ? [p.fundo.arquivo] : []),
];

/** Desde quando cada arquivo da pasta do documento está sem uso (24/10/2026), em ms. */
const SEM_USO = ".sem-uso.json";

/**
 * Apaga as fotos e os vídeos que nenhuma página usa (enviados e não gravados, ou tirados da página) com mais de um dia: os
 * mais novos podem estar numa página ainda não gravada. O dia conta do envio e (24/10/2026, o Desfazer do salvamento
 * automático) de quando o arquivo saiu da página: o excluído e logo gravado volta inteiro com o Desfazer.
 */
export async function limparArquivos(pasta: string, paginas: PaginaDoRelatorio[]) {
  const usadas = new Set(paginas.flatMap(arquivosDaPagina));
  const arquivos = await readdir(pasta).catch(() => [] as string[]);
  const agora = Date.now();
  const umDia = agora - 24 * 60 * 60 * 1000;
  const antes = await readFile(join(pasta, SEM_USO), "utf8")
    .then((t) => JSON.parse(t) as Record<string, number>)
    .catch(() => ({}) as Record<string, number>);
  const semUso: Record<string, number> = {};
  for (const arquivo of arquivos) {
    if (usadas.has(arquivo) || !(NOME_DA_FOTO.test(arquivo) || NOME_DO_VIDEO.test(arquivo))) continue;
    const desde = antes[arquivo] ?? agora;
    const info = await stat(join(pasta, arquivo)).catch(() => null);
    if (info && info.mtimeMs < umDia && desde < umDia) await rm(join(pasta, arquivo), { force: true });
    else semUso[arquivo] = desde;
  }
  if (Object.keys(semUso).length || Object.keys(antes).length) await writeFile(join(pasta, SEM_USO), JSON.stringify(semUso)).catch(() => undefined);
}

/** Os arquivos dos slides de um documento (as fotos e os vídeos), na pasta dele. */
export const arquivosDosSlides = {
  /** Guarda uma foto (até 10 MB, JPEG, PNG, WebP ou GIF) e devolve o nome do arquivo. */
  async salvarFoto(pasta: string, conteudo: Buffer, tipo: string) {
    const extensao = EXTENSOES[tipo.split(";")[0].trim().toLowerCase()];
    if (!extensao) throw new SlidesError(400, "A foto precisa ser JPEG, PNG, WebP ou GIF.");
    if (!conteudo.length) throw new SlidesError(400, "O arquivo da foto está vazio.");
    if (conteudo.length > MAXIMO_DA_FOTO) throw new SlidesError(400, "A foto passa de 10 MB.");
    const arquivo = `${randomUUID()}.${extensao}`;
    await mkdir(pasta, { recursive: true });
    await writeFile(join(pasta, arquivo), conteudo);
    return { arquivo };
  },

  /** Uma foto: o conteúdo e o tipo. */
  async lerFoto(pasta: string, arquivo: string) {
    if (!NOME_DA_FOTO.test(arquivo)) throw new SlidesError(400, "Foto inválida.");
    const conteudo = await readFile(join(pasta, arquivo)).catch(() => null);
    if (!conteudo) throw new SlidesError(404, "Foto não encontrada.");
    return { conteudo, tipo: TIPOS[arquivo.split(".").pop()!] };
  },

  /**
   * Guarda um vídeo (20/10/2026; até 200 MB, MP4, WebM, MOV, M4V ou OGG), gravado no disco enquanto chega (sem guardar o
   * arquivo inteiro na memória), e devolve o nome do arquivo.
   */
  async salvarVideo(pasta: string, corpo: Readable, tipo: string, tamanho: number | null) {
    const extensao = EXTENSOES_DE_VIDEO[tipo.split(";")[0].trim().toLowerCase()];
    if (!extensao) throw new SlidesError(400, "O vídeo precisa ser MP4, WebM, MOV, M4V ou OGG.");
    if (tamanho !== null && tamanho > MAXIMO_DO_VIDEO) throw new SlidesError(413, "O vídeo passa de 200 MB.");
    const arquivo = `${randomUUID()}.${extensao}`;
    await mkdir(pasta, { recursive: true });
    const caminho = join(pasta, arquivo);
    let recebido = 0;
    const contador = new Transform({
      transform(parte: Buffer, _codificacao, pronto) {
        recebido += parte.length;
        if (recebido > MAXIMO_DO_VIDEO) pronto(new SlidesError(413, "O vídeo passa de 200 MB."));
        else pronto(null, parte);
      },
    });
    try {
      await pipeline(corpo, contador, createWriteStream(caminho));
    } catch (error) {
      await rm(caminho, { force: true });
      if (error instanceof SlidesError) throw error;
      throw new SlidesError(400, "O envio do vídeo foi interrompido. Tente de novo.");
    }
    if (!recebido) {
      await rm(caminho, { force: true });
      throw new SlidesError(400, "O arquivo do vídeo está vazio.");
    }
    return { arquivo };
  },

  /** Um vídeo (20/10/2026): o caminho no disco, o tamanho e o tipo (o controller o envia em partes, pelo Range). */
  async lerVideo(pasta: string, arquivo: string) {
    if (!NOME_DO_VIDEO.test(arquivo)) throw new SlidesError(400, "Vídeo inválido.");
    const caminho = join(pasta, arquivo);
    const info = await stat(caminho).catch(() => null);
    if (!info) throw new SlidesError(404, "Vídeo não encontrado.");
    return { caminho, tamanho: info.size, tipo: TIPOS_DE_VIDEO[arquivo.split(".").pop()!] };
  },

  /**
   * Copia fotos e vídeos de outra pasta para esta (24/10/2026: colar blocos copiados de outro documento), com os mesmos
   * nomes; os que já estão aqui ficam. Devolve os que não se acharam na origem.
   */
  async copiar(destino: string, origem: string, arquivos: string[]) {
    const validos = [...new Set(arquivos)].filter((a) => NOME_DA_FOTO.test(a) || NOME_DO_VIDEO.test(a));
    await mkdir(destino, { recursive: true });
    const faltando: string[] = [];
    for (const a of validos) {
      const para = join(destino, a);
      if (await stat(para).catch(() => null)) continue;
      const copiou = await copyFile(join(origem, a), para).then(
        () => true,
        () => false,
      );
      if (!copiou) faltando.push(a);
    }
    return { copiados: validos.length - faltando.length, faltando };
  },
};

/**
 * A pasta de onde vêm os arquivos colados (24/10/2026; desde 31/10/2026, também de um painel para um relatório e ao
 * contrário): o documento de origem existe e o usuário o lê — o relatório, com a permissão dos Relatórios Executivos; o
 * painel, com a dos Painéis de Bordo e se ele o vê (dele, o Administrador, um editor convidado ou, desde 01/11/2026,
 * público e finalizado: a regra de vePainel, nos Painéis de Bordo).
 */
export async function pastaDaOrigem(processo: ProcessoDosSlides, id: string, usuario: UsuarioDosSlides) {
  const prisma = getPrismaClient();
  if (!usuario.le[processo]) throw new SlidesError(403, "Seu perfil não lê o documento de onde vieram os blocos.");
  const existe =
    processo === "relatorios-executivos"
      ? await prisma.relatorioExecutivo.findUnique({ where: { id }, select: { id: true } })
      : await prisma.painelDeBordo.findFirst({
          where: { id, ...(usuario.admin ? {} : { OR: [{ visualizacao: "PUBLICO", situacao: "FINALIZADO" }, { criadoPorId: usuario.id }, { editores: { some: { usuarioId: usuario.id } } }] }) },
          select: { id: true },
        });
  if (!existe) throw new SlidesError(404, "O documento de onde vieram os blocos não foi encontrado.");
  return pastaDosArquivos(processo, id);
}

/**
 * As comparações de um documento (as Configurações): o cenário da Comparação Padrão e as marcações da Comparação PROVA. No
 * painel de bordo com a competência automática (03/11/2026), a Comparação Padrão é uma marcação (`comparacaoPadrao`).
 */
export type ComparacoesDoDocumento = {
  ano: number;
  mes: number;
  cenarioComparadoId: string | null;
  comparacaoPadrao?: MarcacaoCenario | null;
  comparacaoProva: MarcacaoCenario[];
  /**
   * A Referência (11/12/2026, os Painéis e Apresentações): um cenário no lugar do realizado, até o `mes` (o exercício dele é o `ano`);
   * sem ela, o realizado das competências fechadas.
   */
  cenarioReferenciaId?: string | null;
};

/**
 * O cenário de comparação (22/10/2026; desde 31/10/2026, a Comparação Padrão): o escolhido nas Configurações; sem ele (ou
 * com ele excluído, particular ou, desde 31/10/2026, sem marcação), o Orçamento Empresarial, como a tela das Configurações
 * mostra. Pela marcação (03/11/2026, o painel automático): o cenário que a tiver; sem nenhum, o Orçamento Empresarial.
 */
export async function comparacaoDo(r: { cenarioComparadoId: string | null; comparacaoPadrao?: MarcacaoCenario | null }): Promise<Comparacao> {
  if (r.comparacaoPadrao) return (await cenarioMarcado(r.comparacaoPadrao)) ? r.comparacaoPadrao : "ORCAMENTO_EMPRESARIAL";
  if (!r.cenarioComparadoId) return "ORCAMENTO_EMPRESARIAL";
  const c = await getPrismaClient().cenario.findFirst({ where: { id: r.cenarioComparadoId, visualizacao: "PUBLICA", marcacao: { not: null } }, select: { id: true } });
  return c ? { cenarioId: c.id } : "ORCAMENTO_EMPRESARIAL";
}

/**
 * A Comparação PROVA (31/10/2026, a aba Configurações): as marcações que os objetos PROVA comparam, na ordem do PROVA; sem
 * a escolha, todas (os objetos mostram as que têm cenário marcado).
 */
export const provaDo = (r: { comparacaoProva: MarcacaoCenario[] }) => (r.comparacaoProva.length ? MARCACOES_DO_PROVA.filter((m) => r.comparacaoProva.includes(m)) : MARCACOES_DO_PROVA);

/**
 * Os dados dos cards: os Indicadores até o mês do documento, só das competências fechadas; com os orçados dos cenários marcados
 * (31/10/2026), para os cards PROVA. Desde 07/12/2026 (a Reformulação dos Indicadores), os cards do antigo Painel de Bordo são
 * cards de indicador (os de Resultados e Performance): o painel não vem mais.
 */
export async function dadosDosCards(r: ComparacoesDoDocumento) {
  // Comparados com o cenário das Configurações (22/10/2026).
  const c = await comparacaoDo(r);
  // Os cenários dos cards PROVA: os da Comparação PROVA (31/10/2026) que têm cenário marcado, na ordem do PROVA; buscados
  // junto com o realizado (o painel e os indicadores os esperam só no fim).
  const prova = Promise.all(provaDo(r).map(async (m) => [m, await orcamentoDoExercicio(m)] as const)).then((l) => l.filter(([, o]) => o.cenario));
  // Com a Referência num cenário (11/12/2026, os Painéis e Apresentações), os valores dele no lugar do realizado.
  const [indicadores, comparado, cenarios, referencia] = await Promise.all([
    r.cenarioReferenciaId ? indicadoresDaReferencia(r.cenarioReferenciaId, r.mes, c, prova) : indicadoresService.listar(r.ano, r.mes, true, c, prova),
    cenarioDaComparacao(c),
    prova,
    r.cenarioReferenciaId ? cenarioDeReferencia(r.cenarioReferenciaId) : null,
  ]);
  return {
    indicadores,
    // O nome da referência nos cards (o lugar do "Realizado"): a descrição do cenário (Orçado, Vendido, Forecast, Anterior; sem
    // marcação, o nome e a versão); nula, o realizado.
    referencia,
    prova: {
      cenarios: cenarios.map(([m, o]) => ({ marcacao: m, rotulo: rotuloDaComparacao(m), cenario: o.cenario!.nome })),
      // A marcação do cenário de comparação: nos slides com cards PROVA, os cards padrão ficam na cor dela (nula: sem marcação).
      marcacaoComparada: typeof c === "string" ? c : (comparado?.marcacao ?? null),
    },
  };
}

/**
 * A tabela de Resultados de uma visão (22/10/2026), para os blocos de tabela: até o mês do documento, só das competências
 * fechadas, com o orçado (o Orçamento Empresarial), como a tela Resultados; sem o recorte do usuário, como os cards. Com
 * o orçado dos cenários da Comparação PROVA (31/10/2026), para a Tabela PROVA.
 */
export async function resultadosDaTabela(r: ComparacoesDoDocumento, visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7) {
  // Com a Referência num cenário (11/12/2026), a DRE dele no lugar do realizado.
  const [tabela, referencia] = await Promise.all([
    resultadosService.unidade(r.ano, visao, r.mes, ACESSO_TOTAL, true, await comparacaoDo(r), provaDo(r), r.cenarioReferenciaId ?? undefined),
    r.cenarioReferenciaId ? cenarioDeReferencia(r.cenarioReferenciaId) : null,
  ]);
  return { ...tabela, referencia };
}

const MESES_CURTOS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/**
 * O cenário da Referência (11/12/2026, pedido do Adão: os Painéis e Apresentações com a Referência em Cenários): o nome, com a
 * versão, e o rótulo que ocupa o lugar do "Realizado" nos cards e nas tabelas — a descrição da marcação dele (Orçado, Vendido,
 * Forecast, Anterior), como nos rótulos do comparado; sem marcação, o nome e a versão.
 */
export async function cenarioDeReferencia(id: string) {
  const c = await getPrismaClient().cenario.findUnique({ where: { id }, select: { id: true, nome: true, versao: true, ano: true, marcacao: true } });
  if (!c) throw new SlidesError(404, "O cenário da Referência do painel não existe mais: escolha outro nas Configurações / Geral.");
  const nome = `${c.nome} VER${String(c.versao).padStart(2, "0")}`;
  return { cenarioId: c.id, nome, ano: c.ano, marcacao: c.marcacao, rotulo: rotuloDaComparacao({ cenarioId: c.id }, { nome, marcacao: c.marcacao }) };
}

/**
 * Os indicadores com um cenário como referência (11/12/2026), no formato de indicadoresService.listar, para os mesmos cards: os
 * valores do cálculo do cenário (os da tela Painel de Bordo dele, como na referência dos Comparativos de Resultados), de janeiro até
 * `ate` (todos os meses com valor), e o acumulado até ele; o orçado, o do cenário da Comparação Padrão, e o PROVA, o dos cenários da
 * Comparação PROVA, como no realizado. Sem o valor no cenário, o mês fica sem valor.
 */
async function indicadoresDaReferencia(cenarioId: string, ate: number, comparaCom: Comparacao, prova: Promise<Array<readonly [MarcacaoCenario, Awaited<ReturnType<typeof orcamentoDoExercicio>>]>>) {
  const [calculo, posicao, orcamento, doProva, cenario] = await Promise.all([calcularCenario(cenarioId), posicaoDosIndicadores(), orcamentoDoExercicio(comparaCom), prova, cenarioDeReferencia(cenarioId)]);
  const meses = Array.from({ length: ate }, (_, k) => k + 1);
  return {
    ano: cenario.ano,
    ate,
    cenarioOrcado: orcamento.cenario?.nome ?? null,
    rotuloComparado: rotuloDaComparacao(comparaCom, orcamento.cenario),
    meses: meses.map((mes) => ({ mes, rotulo: `${MESES_CURTOS[mes - 1]}/${String(cenario.ano).slice(2)}`, apurado: true })),
    indicadores: calculo.indicadores.map((i) => ({
      id: i.indicador.id ?? null,
      grupo: i.indicador.grupo,
      tipo: i.indicador.tipo ?? null,
      ...posicao(i.indicador),
      numero: i.indicador.numero,
      nome: i.indicador.nome,
      sentido: i.indicador.sentido,
      unidade: i.indicador.unidade,
      metodologia: i.indicador.metodologia,
      acumulado: i.indicador.acumulado,
      meses: i.partes.slice(0, ate).map((x) => x?.valor ?? null),
      apurados: meses.map(() => false),
      total: calculo.acumulado(i, ate),
      percentual: i.indicador.percentual
        ? { casas: i.indicador.percentual.casas, meses: i.partes.slice(0, ate).map((x) => x?.pct?.valor ?? null), total: i.indicador.percentual.acumular(i.partes.slice(0, ate)) }
        : null,
      orcado: meses.map((m) => orcamento.porMes[m - 1].get(i.indicador.nome) ?? 0),
      totalOrcado: orcamento.acumulado(i.indicador, ate),
      ...(doProva.length
        ? { prova: Object.fromEntries(doProva.map(([marcacao, o]) => [marcacao, { orcado: meses.map((m) => o.porMes[m - 1].get(i.indicador.nome) ?? 0), totalOrcado: o.acumulado(i.indicador, ate) }])) }
        : {}),
    })),
  };
}

/**
 * As comparações das Configurações (22/10/2026): a Comparação Padrão — o cenário de comparação (nulo: o marcado como
 * Orçamento Empresarial, que vem em `marcado`) — e, desde 31/10/2026, a Comparação PROVA (as marcações; vazia, todas). As
 * opções são os cenários públicos com marcação (31/10/2026; antes, todos os públicos), de qualquer exercício, com o ano, o
 * tipo (sintético ou analítico) e a marcação; os particulares ficam de fora (os dados do comparado aparecem a todos os que
 * leem o documento). Desde 08/12/2026 (pedido do Adão), as listas trazem só os cenários congelados e as escolhas em uso
 * (cenariosCongelados.ts): na Comparação Padrão (`cenarios`), o cenário escolhido (no painel automático, o da marcação guardada); na
 * Comparação PROVA (`cenariosDaProva`), os das marcações que os objetos PROVA usam hoje (as escolhidas ou, sem escolha, todas).
 */
export async function comparacoesDas(r: ComparacoesDoDocumento) {
  const [todos, marcado] = await Promise.all([
    getPrismaClient().cenario.findMany({
      where: { visualizacao: "PUBLICA", marcacao: { not: null } },
      orderBy: [{ ano: "desc" }, { nome: "asc" }],
      select: { id: true, nome: true, ano: true, tipo: true, marcacao: true, versaoSalvaEm: true },
    }),
    cenarioMarcado("ORCAMENTO_EMPRESARIAL"),
  ]);
  // O escolhido que deixou de existir (ou ficou particular ou sem marcação) volta à marcação. Pela marcação (03/11/2026, o
  // painel automático), o cenário que a tem hoje.
  const escolhido = r.comparacaoPadrao
    ? (todos.find((c) => c.marcacao === r.comparacaoPadrao)?.id ?? null)
    : r.cenarioComparadoId && todos.some((c) => c.id === r.cenarioComparadoId)
      ? r.cenarioComparadoId
      : null;
  const semCongelamento = ({ versaoSalvaEm: _congelado, ...c }: (typeof todos)[number]) => c;
  return {
    ano: r.ano,
    cenarioComparadoId: escolhido,
    marcado,
    cenarios: cenariosParaEscolha(todos, [escolhido]).map(semCongelamento),
    cenariosDaProva: marcadosParaEscolha(todos, provaDo(r)).map(semCongelamento),
    comparacaoProva: r.comparacaoProva,
  };
}

/**
 * A mudança das comparações: a Comparação Padrão (nulo: volta ao Orçamento Empresarial; um cenário público com marcação,
 * de qualquer exercício) e a Comparação PROVA (dois ou mais cenários marcados); o que não vier fica como está. Desde 08/12/2026
 * (pedido do Adão), a escolha nova é de um cenário congelado; as em uso no documento (`atual`) se regravam mesmo sem estar.
 */
export async function mudancaDasComparacoes(
  dados: { cenarioComparadoId?: string | null; comparacaoProva?: MarcacaoCenario[] },
  atual: Pick<ComparacoesDoDocumento, "cenarioComparadoId" | "comparacaoPadrao" | "comparacaoProva">,
) {
  const prisma = getPrismaClient();
  if (dados.cenarioComparadoId) {
    const c = await prisma.cenario.findUnique({ where: { id: dados.cenarioComparadoId }, select: { nome: true, versao: true, visualizacao: true, marcacao: true, versaoSalvaEm: true } });
    // Um cenário público com marcação (31/10/2026; antes, qualquer público), de qualquer exercício.
    if (c?.visualizacao !== "PUBLICA" || !c.marcacao) throw new SlidesError(400, "Escolha um dos cenários marcados da lista.");
    // Congelado (08/12/2026), a não ser o já escolhido (no painel automático, o da marcação guardada).
    const emUso = dados.cenarioComparadoId === atual.cenarioComparadoId || (!!atual.comparacaoPadrao && c.marcacao === atual.comparacaoPadrao);
    const recusa = emUso ? null : recusaDoNaoCongelado(c);
    if (recusa) throw new SlidesError(400, recusa);
  }
  let comparacaoProva: MarcacaoCenario[] | undefined;
  if (dados.comparacaoProva) {
    comparacaoProva = MARCACOES_DO_PROVA.filter((m) => dados.comparacaoProva!.includes(m));
    const comCenario = await prisma.cenario.findMany({ where: { marcacao: { in: comparacaoProva } }, select: { nome: true, versao: true, marcacao: true, versaoSalvaEm: true } });
    if (comparacaoProva.length < 2 || comCenario.length < comparacaoProva.length) throw new SlidesError(400, "Na Comparação PROVA, marque dois ou mais dos cenários marcados da lista.");
    // Congelados (08/12/2026), a não ser os das marcações que os objetos PROVA já usam (as escolhidas ou, sem escolha, todas).
    const emUso = provaDo(atual);
    const recusa = comCenario.map((c) => (c.marcacao && emUso.includes(c.marcacao) ? null : recusaDoNaoCongelado(c))).find((x) => x !== null);
    if (recusa) throw new SlidesError(400, recusa);
  }
  return {
    ...(dados.cenarioComparadoId !== undefined ? { cenarioComparadoId: dados.cenarioComparadoId } : {}),
    ...(comparacaoProva ? { comparacaoProva } : {}),
  };
}

/**
 * A conferência da versão das páginas (23/10/2026): a gravação manda quando elas foram gravadas da última vez no que o
 * usuário abriu; se outro gravou depois, recusa (409 CONFLITO, com quem e quando) em vez de sobrepor — a não ser com
 * `forcar` (o usuário escolheu gravar por cima).
 */
export function conferirVersao(gravado: { em: Date; por: string | null }, opcoes: { versao?: string; forcar?: boolean }, aba: { chave: string; nome: string }, documento: string) {
  if (!opcoes.versao || opcoes.forcar || gravado.em.toISOString() === opcoes.versao) return;
  const quem = gravado.por ?? "Outro usuário";
  const quando = gravado.em.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  throw new SlidesError(409, `${quem} gravou ${aba.nome} em ${quando}, depois que você abriu ${documento}.`, "CONFLITO", {
    aba: aba.chave,
    nome: aba.nome,
    atualizadoPor: gravado.por,
    atualizadoEm: gravado.em,
  });
}

/** As competências fechadas, a mais recente primeiro. */
export async function competenciasFechadas() {
  const fechadas = await getPrismaClient().competencia.findMany({ where: { status: "FECHADA" }, select: { ano: true, mes: true }, orderBy: [{ ano: "desc" }, { mes: "desc" }] });
  return fechadas.map((c) => ({ ano: c.ano, mes: c.mes, rotulo: rotuloMes(c.ano, c.mes) }));
}
