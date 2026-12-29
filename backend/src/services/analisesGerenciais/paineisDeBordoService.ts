import { cp, rm } from "node:fs/promises";
import type { Readable } from "node:stream";

import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { MarcacaoCenario, VisualizacaoPainel } from "../../generated/prisma/enums.js";
import { auditar, auditoriaEmSequencia } from "../auditoriaService.js";
import { carregarUsuariosAtivos, CODIGO_ADMINISTRADOR } from "../acesso/acesso.js";
import { cenarioMarcado } from "../cenarios/indicadoresDoCenario.js";
import { cenariosParaEscolha, recusaDoNaoCongelado } from "../cenarios/cenariosCongelados.js";
import {
  arquivosDaPagina,
  arquivosDosSlides,
  cenarioDeReferencia,
  comparacoesDas,
  competenciasFechadas,
  conferirVersao,
  dadosDosCards,
  limparArquivos,
  mudancaDasComparacoes,
  paginasCopiadas,
  paginaFinalizada,
  paginasDe,
  pastaDaOrigem,
  pastaDosArquivos,
  resultadosDaTabela,
  rotuloMes,
  semASituacao,
  situacaoDasPaginas,
  SlidesError,
  textoEstavel,
  type ComparacoesDoDocumento,
  type PaginaDoRelatorio,
  type ProcessoDosSlides,
  type UsuarioDosSlides,
} from "./slides.js";
import { dadosDoGrafico, opcoesDoGrafico, type PedidoDoGrafico } from "./graficosDosSlides.js";

/**
 * As Apresentações de Resultados (28/12/2026, pedido do Adão: "Agrupe Relatórios Executivos e Painéis e Apresentações num processo só
 * (Apresentações de Resultados)"; os Relatórios Executivos viraram apresentações, conversaoDosRelatorios.ts): a tela de cada uma se chama
 * Apresentação (antes, Painel de Bordo), e a situação é de cada slide (finalizado, só para leitura); a apresentação fica finalizada quando
 * todos os slides que aparecem estão (situacaoDasPaginas). Os códigos (painel, paineis_de_bordo) continuam os de antes.
 *
 * Painéis e Apresentações (31/10/2026, Análises Gerenciais; pedido do Adão): painéis com fins variados, feitos a partir dos
 * Relatórios Executivos — os mesmos blocos, a mesma edição, a mesma apresentação e as mesmas Configurações (slides.ts), para
 * as melhorias e as correções de um valerem no outro. Cada painel tem o nome, a visualização (Privado ou Público, como nos
 * cenários) e a competência, que é só mais um campo das Configurações (vários painéis por competência); e uma tela só,
 * Painel de Bordo, com as páginas (as abas). Como nos cenários, quem o criou (ou o Administrador) o altera e o exclui; desde
 * 01/11/2026 (pedido do Adão), também os editores que ele convida (o Compartilhar) o editam — e, desde 03/11/2026, com o
 * painel em elaboração, também o Geral das Configurações. A finalização (01/11/2026) é a
 * dos grupos dos relatórios: finalizado, o painel fica só para leitura; e o público só aparece para os demais que leem a
 * tela depois de finalizado.
 */

const PROCESSO: ProcessoDosSlides = "paineis-de-bordo";
const pastaDoPainel = (id: string) => pastaDosArquivos(PROCESSO, id);

/** A tela do painel (31/10/2026): a única, como um grupo dos relatórios; a chave é a da gravação e do Sumário. */
export const CHAVE_DA_TELA = "PAINEL";
// A tela Apresentação (28/12/2026, pedido do Adão; antes, Painel de Bordo).
const NOME_DA_TELA = "Apresentação";

// No feminino (28/12/2026: a apresentação).
export const VISUALIZACOES_DO_PAINEL: Record<VisualizacaoPainel, string> = { PRIVADO: "Privada", PUBLICO: "Pública" };

/** Os editores convidados do painel (01/11/2026), lidos junto com ele. */
const COM_EDITORES = { editores: { select: { usuarioId: true } } } satisfies Prisma.PainelDeBordoInclude;
type Painel = Prisma.PainelDeBordoGetPayload<{ include: typeof COM_EDITORES }>;
type Usuario = Pick<UsuarioDosSlides, "id" | "admin" | "edita">;

/** O dono do painel: quem o criou e o Administrador — a exclusão e, sempre, o Geral das Configurações. */
export const donoDoPainel = (p: Pick<Painel, "criadoPorId">, u: Pick<Usuario, "id" | "admin">) => u.admin || p.criadoPorId === u.id;
/** Um editor convidado pelo dono (01/11/2026, o Compartilhar). */
export const editorDoPainel = (p: Pick<Painel, "editores">, u: Pick<Usuario, "id">) => p.editores.some((e) => e.usuarioId === u.id);
/**
 * Quem vê o painel: o dono e os editores convidados, sempre; os demais que leem a tela, só o público e finalizado
 * (01/11/2026; antes, o público em qualquer situação). A mesma regra na consulta: `visiveis`.
 */
export const vePainel = (p: Pick<Painel, "visualizacao" | "situacao" | "criadoPorId" | "editores">, u: Pick<Usuario, "id" | "admin">) =>
  donoDoPainel(p, u) || editorDoPainel(p, u) || (p.visualizacao === "PUBLICO" && p.situacao === "FINALIZADO");
/**
 * Quem edita o painel — as páginas, os Comparativos das Configurações, a finalização e a reabertura —: o dono e, desde
 * 01/11/2026, os editores convidados, com a permissão de editar a tela.
 */
export const alteraPainel = (p: Pick<Painel, "criadoPorId" | "editores">, u: Usuario) => u.edita && (donoDoPainel(p, u) || editorDoPainel(p, u));
/**
 * Quem altera o Geral das Configurações (o nome, a competência, a visualização e o Compartilhar: convidar e remover
 * editores): o dono e, desde 03/11/2026 (pedido do Adão), com o painel em elaboração, os editores convidados.
 */
export const alteraGeral = (p: Pick<Painel, "criadoPorId" | "editores" | "situacao">, u: Usuario) =>
  u.edita && (donoDoPainel(p, u) || (editorDoPainel(p, u) && p.situacao === "EM_ELABORACAO"));
/** Quem exclui o painel: só o dono (quem o criou ou o Administrador). */
export const excluiPainel = (p: Pick<Painel, "criadoPorId">, u: Usuario) => u.edita && donoDoPainel(p, u);
/** O painel que aparece para os demais (os que não o criaram nem o editam): público e finalizado. */
export const VISIVEL_AOS_DEMAIS: Prisma.PainelDeBordoWhereInput = { visualizacao: "PUBLICO", situacao: "FINALIZADO" };
/** Os painéis que o usuário vê, na consulta. */
const visiveis = (u: UsuarioDosSlides): Prisma.PainelDeBordoWhereInput => (u.admin ? {} : { OR: [VISIVEL_AOS_DEMAIS, { criadoPorId: u.id }, { editores: { some: { usuarioId: u.id } } }] });

/** O painel que o usuário vê; o de outro usuário que ele não vê (privado ou em elaboração) fica como não encontrado. */
async function doPainel(id: string, u: UsuarioDosSlides) {
  const p = await getPrismaClient().painelDeBordo.findUnique({ where: { id }, include: COM_EDITORES });
  if (!p || !vePainel(p, u)) throw new SlidesError(404, "Apresentação não encontrada.");
  return p;
}

/** O painel que o usuário edita (o dono ou um editor convidado). */
async function painelAlteravel(id: string, u: UsuarioDosSlides) {
  const p = await doPainel(id, u);
  if (!alteraPainel(p, u)) throw new SlidesError(403, u.edita ? `A apresentação ${p.nome} é de ${p.criadoPorNome}: só quem a criou, os editores que ele convidou e o Administrador a alteram.` : "Seu perfil não edita Apresentações de Resultados.");
  return p;
}

/** A recusa do Geral: ao editor convidado, com o painel finalizado; aos demais, só o dono e os convidados o mudam. */
function recusaDoGeral(p: Painel, u: UsuarioDosSlides, oQue: string) {
  if (!u.edita) return new SlidesError(403, "Seu perfil não edita Apresentações de Resultados.");
  if (editorDoPainel(p, u)) return new SlidesError(409, `A apresentação ${p.nome} está finalizada: só quem a criou (${p.criadoPorNome}) ou o Administrador ${oQue}; reabra um slide antes.`);
  return new SlidesError(403, `Só quem criou a apresentação ${p.nome} (${p.criadoPorNome}), os editores que ele convidou e o Administrador ${oQue}.`);
}

/** O painel cujo Geral o usuário altera: o dono e, com o painel em elaboração, os editores convidados (03/11/2026). */
async function painelDoGeral(id: string, u: UsuarioDosSlides, oQue: string) {
  const p = await doPainel(id, u);
  if (!alteraGeral(p, u)) throw recusaDoGeral(p, u, oQue);
  return p;
}

/** A permissão que o convidado precisa ter: a de editar Painéis e Apresentações. */
const EDITA_OS_PAINEIS = "paineis_de_bordo:editar";

/** O nome do slide nos avisos: o dele ou, sem nome, "Página N". */
const nomeDoSlide = (paginas: PaginaDoRelatorio[], id: string) => {
  const k = paginas.findIndex((x) => x.id === id);
  return paginas[k]?.nome?.trim() || `Página ${k + 1}`;
};

/**
 * As páginas a gravar (28/12/2026, a situação de cada slide): as que chegaram, com a situação das gravadas (quem grava não a muda; a
 * página nova entra em elaboração). O slide finalizado não muda nem sai — a não ser pelo Recomeçar ao Terminar, que é da apresentação
 * inteira —: o finalizado se reabre antes.
 */
export function paginasParaGravar(gravadas: PaginaDoRelatorio[], chegaram: PaginaDoRelatorio[]): PaginaDoRelatorio[] {
  const antes = new Map(gravadas.map((x) => [x.id, x]));
  const doSlide = (x: PaginaDoRelatorio) => textoEstavel({ ...semASituacao(x), recomecarAoTerminar: undefined });
  for (const a of gravadas) {
    if (!paginaFinalizada(a)) continue;
    const nova = chegaram.find((x) => x.id === a.id);
    if (!nova) throw new SlidesError(409, `O slide ${nomeDoSlide(gravadas, a.id)} está finalizado: reabra-o para excluí-lo.`);
    if (doSlide(nova) !== doSlide(a)) throw new SlidesError(409, `O slide ${nomeDoSlide(gravadas, a.id)} está finalizado: reabra-o para alterá-lo.`);
  }
  return chegaram.map((x) => {
    const a = antes.get(x.id);
    return a && paginaFinalizada(a) ? { ...a, recomecarAoTerminar: x.recomecarAoTerminar } : (semASituacao(x) as PaginaDoRelatorio);
  });
}

/** A competência do painel: uma das fechadas. */
async function exigirFechada(ano: number, mes: number) {
  const c = await getPrismaClient().competencia.findFirst({ where: { ano, mes }, select: { status: true } });
  if (c?.status !== "FECHADA") throw new SlidesError(400, `A competência ${rotuloMes(ano, mes)} não está fechada: as apresentações são das competências fechadas.`);
}

type Competencia = { ano: number; mes: number };

/**
 * A competência que o painel mostra: a dele ou, com a competência automática (03/11/2026, pedido do Adão), a última fechada
 * (`fechadas`, a mais recente primeiro) — a que fechar depois entra sozinha ao abrir o painel, e a reaberta sai até fechar
 * de novo. Sem nenhuma fechada, a guardada.
 */
export function competenciaEfetiva(p: Pick<Painel, "competenciaAutomatica" | "ano" | "mes">, fechadas: Competencia[]): Competencia {
  const ultima = p.competenciaAutomatica ? fechadas[0] : undefined;
  return ultima ? { ano: ultima.ano, mes: ultima.mes } : { ano: p.ano, mes: p.mes };
}

async function competenciaDoPainel(p: Painel) {
  return p.competenciaAutomatica ? competenciaEfetiva(p, await competenciasFechadas()) : { ano: p.ano, mes: p.mes };
}

/**
 * As comparações do painel na competência que ele mostra: no automático (03/11/2026), a Comparação Padrão pela marcação,
 * que acompanha o cenário que a tiver (na virada do ano, o do exercício novo).
 */
export function comparacoesDoPainel(
  p: Pick<Painel, "competenciaAutomatica" | "cenarioComparadoId" | "comparacaoPadrao" | "comparacaoProva"> & Partial<Pick<Painel, "cenarioReferenciaId">>,
  c: Competencia,
): ComparacoesDoDocumento {
  // A Referência num cenário (11/12/2026): os cards e as tabelas com os valores dele.
  const referencia = { cenarioReferenciaId: p.cenarioReferenciaId ?? null };
  return p.competenciaAutomatica
    ? { ano: c.ano, mes: c.mes, cenarioComparadoId: null, comparacaoPadrao: p.comparacaoPadrao, comparacaoProva: p.comparacaoProva, ...referencia }
    : { ano: c.ano, mes: c.mes, cenarioComparadoId: p.cenarioComparadoId, comparacaoProva: p.comparacaoProva, ...referencia };
}

const documentoDoPainel = async (p: Painel) => comparacoesDoPainel(p, await competenciaDoPainel(p));

/** A competência na Auditoria: o mês do painel fixo; no automático, “Competência Automática”. */
const mesDaAuditoria = (p: Pick<Painel, "competenciaAutomatica" | "ano" | "mes">) => (p.competenciaAutomatica ? "Competência Automática" : rotuloMes(p.ano, p.mes));

/** A marcação de um cenário público com marcação (a Comparação Padrão do painel automático); sem ele, nula (o Orçamento). */
async function marcacaoDoCenario(id: string | null) {
  if (!id) return null;
  const c = await getPrismaClient().cenario.findFirst({ where: { id, visualizacao: "PUBLICA", marcacao: { not: null } }, select: { marcacao: true } });
  return c?.marcacao ?? null;
}

/** A marcação da Comparação Padrão do painel: a guardada, no automático; no fixo, a do cenário escolhido. */
const marcacaoDaComparacao = (p: Painel) => (p.competenciaAutomatica ? Promise.resolve(p.comparacaoPadrao) : marcacaoDoCenario(p.cenarioComparadoId));

/** O cenário que tem a marcação hoje, para o painel que volta à competência fixa; o Orçamento (ou nenhum), nulo. */
async function cenarioDaMarcacao(m: MarcacaoCenario | null) {
  if (!m || m === "ORCAMENTO_EMPRESARIAL") return null;
  return (await cenarioMarcado(m))?.id ?? null;
}

/** A última competência fechada, para o painel que fica automático. */
async function ultimaFechada() {
  const ultima = (await competenciasFechadas())[0];
  if (!ultima) throw new SlidesError(400, "Nenhuma competência está fechada: a apresentação automática mostra a última fechada.");
  return ultima;
}

/**
 * Os cenários da Referência (11/12/2026, pedido do Adão: a Referência em Cenários, com os públicos e congelados): os cenários públicos
 * com a versão congelada, sintéticos e analíticos, de qualquer exercício (o mais recente primeiro), com o ano, o tipo e a marcação;
 * e o já escolhido (`atual`), mesmo sem estar (cenariosCongelados.ts).
 */
async function cenariosDaReferencia(atual: string | null = null) {
  const todos = await getPrismaClient().cenario.findMany({
    where: { visualizacao: "PUBLICA" },
    orderBy: [{ ano: "desc" }, { nome: "asc" }, { versao: "desc" }],
    select: { id: true, nome: true, versao: true, ano: true, tipo: true, marcacao: true, versaoSalvaEm: true },
  });
  return cenariosParaEscolha(todos, [atual]).map(({ versaoSalvaEm, ...c }) => ({ ...c, congelado: versaoSalvaEm !== null }));
}

/**
 * O cenário escolhido para a Referência (11/12/2026): público e congelado (o já escolhido, `atual`, mesmo sem estar), e o mês (1 a 12;
 * sem ele, `mesPadrao`). Devolve o id, o exercício e o mês do painel.
 */
async function referenciaValida(id: string, mes: number | undefined, mesPadrao: number, atual: string | null) {
  const c = await getPrismaClient().cenario.findUnique({ where: { id }, select: { id: true, nome: true, versao: true, ano: true, visualizacao: true, versaoSalvaEm: true } });
  if (!c || c.visualizacao !== "PUBLICA") throw new SlidesError(400, "Escolha um dos cenários públicos da lista.");
  const recusa = id === atual ? null : recusaDoNaoCongelado(c);
  if (recusa) throw new SlidesError(400, recusa);
  const m = mes ?? mesPadrao;
  if (!Number.isInteger(m) || m < 1 || m > 12) throw new SlidesError(400, "Escolha o mês do cenário (janeiro a dezembro).");
  return { cenarioReferenciaId: c.id, ano: c.ano, mes: m };
}

/** A Referência do painel nas respostas (11/12/2026): o cenário (o nome com a versão e o rótulo dos cards); nula, o realizado. */
async function referenciaDoPainel(p: Pick<Painel, "cenarioReferenciaId">) {
  if (!p.cenarioReferenciaId) return null;
  return cenarioDeReferencia(p.cenarioReferenciaId).catch(() => ({ cenarioId: p.cenarioReferenciaId!, nome: "Cenário excluído", ano: 0, marcacao: null, rotulo: "Cenário" }));
}

const nomeValido = (nome: string) => {
  const n = nome.trim();
  if (!n) throw new SlidesError(400, "Dê um nome à apresentação.");
  return n;
};

export const paineisDeBordoService = {
  /**
   * Os painéis que o usuário vê (a competência mais recente primeiro e, nela, pelo nome), com a visualização, a situação e
   * quem o criou; e as competências fechadas (o Novo Painel). O automático (03/11/2026) vem com a competência que mostra.
   */
  async listar(usuario: UsuarioDosSlides) {
    const [paineis, competencias, cenarios] = await Promise.all([
      getPrismaClient().painelDeBordo.findMany({ where: visiveis(usuario), omit: { paginas: true }, include: COM_EDITORES }),
      competenciasFechadas(),
      cenariosDaReferencia(),
    ]);
    const referencias = new Map(await Promise.all(paineis.filter((p) => p.cenarioReferenciaId).map(async (p) => [p.id, await referenciaDoPainel(p)] as const)));
    const comCompetencia = paineis
      .map((p) => ({ p, c: competenciaEfetiva(p, competencias) }))
      .sort((x, y) => y.c.ano - x.c.ano || y.c.mes - x.c.mes || x.p.nome.localeCompare(y.p.nome, "pt-BR"));
    return {
      paineis: comCompetencia.map(({ p, c }) => ({
        id: p.id,
        nome: p.nome,
        visualizacao: p.visualizacao,
        situacao: p.situacao,
        ano: c.ano,
        mes: c.mes,
        rotuloMes: rotuloMes(c.ano, c.mes),
        automatica: p.competenciaAutomatica,
        // A Referência (11/12/2026): o cenário; nula, o realizado.
        referencia: referencias.get(p.id) ?? null,
        criadoPor: p.criadoPorNome,
        criadoEm: p.criadoEm,
        atualizadoEm: p.atualizadoEm,
        meu: p.criadoPorId === usuario.id,
        // Compartilhado com o usuário (01/11/2026): ele é um dos editores convidados.
        compartilhado: editorDoPainel(p, usuario),
        podeAlterar: alteraPainel(p, usuario),
      })),
      competencias,
      // Os cenários da Referência em Cenários do Novo Painel (11/12/2026).
      cenarios,
    };
  },

  /**
   * Cria um painel (quem edita a tela) numa competência fechada ou, com `automatica` (03/11/2026), com a competência
   * automática (a última fechada): vazio ou, com `copiarDe`, com as páginas de outro painel que o usuário vê — os cards (com
   * os dados da competência nova), as fotos (copiadas para a pasta do painel novo), as anotações e as comparações das
   * Configurações; sem "Manter Imagens e Anotações", como no Importar de dos relatórios.
   */
  async criar(
    dados: {
      nome: string;
      visualizacao: VisualizacaoPainel;
      ano?: number;
      mes?: number;
      automatica?: boolean;
      /** A Referência em Cenários (11/12/2026): o cenário, com o `mes` (sem ele, dezembro). */
      cenarioReferenciaId?: string | null;
      copiarDe?: string | null;
      manterImagensEAnotacoes?: boolean;
    },
    usuario: UsuarioDosSlides,
  ) {
    if (!usuario.edita) throw new SlidesError(403, "Seu perfil não cria apresentações.");
    const nome = nomeValido(dados.nome);
    const referencia = dados.cenarioReferenciaId ? await referenciaValida(dados.cenarioReferenciaId, dados.mes, 12, null) : null;
    const automatica = !referencia && !!dados.automatica;
    let competencia: Competencia;
    if (referencia) competencia = { ano: referencia.ano, mes: referencia.mes };
    else if (automatica) competencia = await ultimaFechada();
    else {
      if (dados.ano === undefined || dados.mes === undefined) throw new SlidesError(400, "Escolha a competência da apresentação.");
      await exigirFechada(dados.ano, dados.mes);
      competencia = { ano: dados.ano, mes: dados.mes };
    }
    const origem = dados.copiarDe ? await doPainel(dados.copiarDe, usuario) : null;
    const manter = dados.manterImagensEAnotacoes !== false;
    const paginas = origem ? paginasCopiadas(paginasDe(origem.paginas), manter) : paginasDe([]);
    // As comparações da origem, como no Importar de dos relatórios: a Comparação PROVA (as marcações) de qualquer um; a
    // Comparação Padrão, no painel automático, pela marcação (03/11/2026); no fixo, o cenário de comparação no mesmo
    // exercício (de uma origem automática, o cenário que tem a marcação dela hoje).
    const padrao = automatica
      ? { cenarioComparadoId: null, comparacaoPadrao: origem ? await marcacaoDaComparacao(origem) : null }
      : origem?.competenciaAutomatica
        ? { cenarioComparadoId: await cenarioDaMarcacao(origem.comparacaoPadrao), comparacaoPadrao: null }
        : { cenarioComparadoId: origem && origem.ano === competencia.ano ? origem.cenarioComparadoId : null, comparacaoPadrao: null };
    const p = await getPrismaClient().painelDeBordo.create({
      data: {
        nome,
        visualizacao: dados.visualizacao,
        ano: competencia.ano,
        mes: competencia.mes,
        competenciaAutomatica: automatica,
        cenarioReferenciaId: referencia?.cenarioReferenciaId ?? null,
        paginas: paginas as Prisma.InputJsonValue,
        paginasPor: origem ? usuario.nome : null,
        criadoPorId: usuario.id,
        criadoPorNome: usuario.nome,
        ...padrao,
        comparacaoProva: origem?.comparacaoProva ?? [],
      },
    });
    // As fotos da origem vão para a pasta do painel novo (a origem pode ser excluída depois).
    if (origem && paginas.some((x) => arquivosDaPagina(x).length)) await cp(pastaDoPainel(origem.id), pastaDoPainel(p.id), { recursive: true }).catch(() => undefined);
    await auditar({
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: "CRIACAO",
      entidade: "painel_de_bordo",
      entidadeId: p.id,
      metadados: {
        nome,
        mes: mesDaAuditoria(p),
        referencia: (await referenciaDoPainel(p))?.nome ?? "Realizado",
        visualizacao: VISUALIZACOES_DO_PAINEL[p.visualizacao],
        copiadoDe: origem?.nome ?? null,
        imagensEAnotacoes: origem ? manter : null,
      },
    });
    return { id: p.id, nome };
  },

  /**
   * O painel, no formato de um relatório com uma aba só (a tela Painel de Bordo; o título dela, o dos slides, é o nome do
   * painel), para a mesma edição: as páginas, a situação e o que o usuário pode fazer (finalizado, só reabrir).
   */
  async obter(id: string, usuario: UsuarioDosSlides) {
    const p = await doPainel(id, usuario);
    const podeAlterar = alteraPainel(p, usuario);
    // Algum slide finalizado (28/12/2026): a apresentação não se exclui (reabrem-se antes).
    const comFinalizado = paginasDe(p.paginas).some(paginaFinalizada);
    const c = await competenciaDoPainel(p);
    return {
      id: p.id,
      nome: p.nome,
      visualizacao: p.visualizacao,
      ano: c.ano,
      mes: c.mes,
      rotuloMes: rotuloMes(c.ano, c.mes),
      automatica: p.competenciaAutomatica,
      // A Referência (11/12/2026): o cenário; nula, o realizado.
      referencia: await referenciaDoPainel(p),
      situacao: p.situacao,
      criadoPor: p.criadoPorNome,
      criadoEm: p.criadoEm,
      abas: [
        {
          chave: CHAVE_DA_TELA,
          nome: NOME_DA_TELA,
          titulo: p.nome,
          situacao: p.situacao,
          visivel: true,
          paginas: paginasDe(p.paginas),
          // A edição e a reabertura de cada slide (28/12/2026): o finalizado só para leitura, até ser reaberto.
          podeEditar: podeAlterar,
          podeReabrir: podeAlterar,
          atualizadoPor: p.paginasPor,
          atualizadoEm: p.paginasEm,
          finalizadoPor: p.finalizadoPor,
          finalizadoEm: p.finalizadoEm,
        },
      ],
      // Como nos relatórios, o finalizado não se exclui: reabre-se antes. Só o dono o exclui (01/11/2026; os editores
      // convidados, que desde 03/11/2026 mudam o Geral, não).
      podeExcluir: excluiPainel(p, usuario) && !comFinalizado,
      podeAlterar,
    };
  },

  /** Os dados dos cards (veja dadosDosCards, nos slides), até o mês do painel (no automático, a última fechada). */
  async dados(id: string, usuario: UsuarioDosSlides) {
    return dadosDosCards(await documentoDoPainel(await doPainel(id, usuario)));
  },

  /** Os valores dos Gráficos do SIG (14/12/2026), até o mês do painel (veja dadosDoGrafico). */
  async grafico(id: string, pedido: PedidoDoGrafico, usuario: UsuarioDosSlides) {
    return dadosDoGrafico(await documentoDoPainel(await doPainel(id, usuario)), pedido);
  },

  /** As opções do montador das séries dos Gráficos (14/12/2026). */
  async opcoesDoGrafico(id: string, usuario: UsuarioDosSlides) {
    await doPainel(id, usuario);
    return opcoesDoGrafico();
  },

  /** A tabela de Resultados de uma visão, para os blocos de tabela (veja resultadosDaTabela, nos slides). */
  async resultados(id: string, visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7, usuario: UsuarioDosSlides) {
    return resultadosDaTabela(await documentoDoPainel(await doPainel(id, usuario)), visao);
  },

  /**
   * As Configurações do painel: o nome, a visualização e a competência (com as competências fechadas, e a do painel fixo, se
   * ela foi reaberta; `automatica`, a competência automática, com a que ele mostra), a Comparação Padrão e a Comparação PROVA
   * (as dos relatórios) e se o usuário as altera.
   */
  async configuracoes(id: string, usuario: UsuarioDosSlides) {
    const p = await doPainel(id, usuario);
    const fechadas = await competenciasFechadas();
    const c = competenciaEfetiva(p, fechadas);
    const [comparacoes, referencia, cenariosDaRef] = await Promise.all([comparacoesDas(comparacoesDoPainel(p, c)), referenciaDoPainel(p), cenariosDaReferencia(p.cenarioReferenciaId)]);
    const competencias =
      p.competenciaAutomatica || fechadas.some((x) => x.ano === p.ano && x.mes === p.mes) ? fechadas : [{ ano: p.ano, mes: p.mes, rotulo: `${rotuloMes(p.ano, p.mes)} (reaberta)` }, ...fechadas];
    // Os Comparativos, quem edita o painel (os editores convidados também); o Geral, o dono e, com o painel em elaboração,
    // os editores convidados (03/11/2026).
    return {
      ...comparacoes,
      nome: p.nome,
      visualizacao: p.visualizacao,
      mes: c.mes,
      automatica: p.competenciaAutomatica,
      // A Referência (11/12/2026): o cenário escolhido (com o mês em `mes`) e os cenários da lista.
      referencia,
      cenariosDaReferencia: cenariosDaRef,
      // A última fechada: a da opção Automática.
      ultimaFechada: fechadas[0]?.rotulo ?? null,
      competencias,
      criadoPor: p.criadoPorNome,
      podeEditar: alteraPainel(p, usuario),
      podeEditarGeral: alteraGeral(p, usuario),
    };
  },

  /**
   * Grava as Configurações: o nome, a visualização e a competência (uma fechada ou, com `automatica`, a competência
   * automática), do Geral, só o dono; as comparações (os Comparativos), também os editores convidados (01/11/2026). O que
   * não vier fica como está. A Comparação Padrão do painel automático (03/11/2026) se guarda pela marcação do cenário
   * escolhido: ao ficar automático, a do cenário de antes; ao voltar à competência fixa, o cenário que a tem hoje.
   */
  async gravarConfiguracoes(
    id: string,
    dados: {
      nome?: string;
      visualizacao?: VisualizacaoPainel;
      ano?: number;
      mes?: number;
      automatica?: boolean;
      /** A Referência em Cenários (11/12/2026): o cenário (com o `mes`); o `mes` sozinho muda o mês do cenário escolhido. */
      cenarioReferenciaId?: string | null;
      cenarioComparadoId?: string | null;
      comparacaoProva?: MarcacaoCenario[];
    },
    usuario: UsuarioDosSlides,
  ) {
    const p = await painelAlteravel(id, usuario);
    if ((dados.nome !== undefined || dados.visualizacao !== undefined || dados.ano !== undefined || dados.mes !== undefined || dados.automatica !== undefined || dados.cenarioReferenciaId !== undefined) && !alteraGeral(p, usuario)) {
      throw recusaDoGeral(p, usuario, "muda o nome, a referência, a competência e a visualização dele");
    }
    // A Referência num cenário (11/12/2026): o escolhido (com o mês; sem ele, o de antes, ou dezembro) ou, sozinho, o mês do cenário
    // escolhido. A competência fixa ou a automática voltam ao realizado.
    const referencia = dados.cenarioReferenciaId
      ? await referenciaValida(dados.cenarioReferenciaId, dados.mes, p.cenarioReferenciaId ? p.mes : 12, p.cenarioReferenciaId)
      : p.cenarioReferenciaId && dados.mes !== undefined && dados.ano === undefined && !dados.automatica
        ? await referenciaValida(p.cenarioReferenciaId, dados.mes, p.mes, p.cenarioReferenciaId)
        : null;
    const fixa = !referencia && dados.ano !== undefined && dados.mes !== undefined ? { ano: dados.ano, mes: dados.mes } : null;
    if (fixa && (p.competenciaAutomatica || !!p.cenarioReferenciaId || fixa.ano !== p.ano || fixa.mes !== p.mes)) await exigirFechada(fixa.ano, fixa.mes);
    const ficaAutomatica = !fixa && !referencia && !!dados.automatica && (!p.competenciaAutomatica || !!p.cenarioReferenciaId);
    const automatica = fixa || referencia ? false : p.competenciaAutomatica || ficaAutomatica;
    // A competência guardada do automático: a última fechada de quando ele ficou automático.
    const ultima = ficaAutomatica ? await ultimaFechada() : null;
    // As escolhas em uso no painel se regravam mesmo com o cenário não congelado (08/12/2026).
    const comparacoes = await mudancaDasComparacoes(dados, comparacoesDoPainel(p, p));
    // A Comparação Padrão: no automático, pela marcação (a do cenário escolhido agora ou, ao ficar automático, a do de antes).
    const padrao =
      automatica && comparacoes.cenarioComparadoId !== undefined
        ? { cenarioComparadoId: null, comparacaoPadrao: await marcacaoDoCenario(comparacoes.cenarioComparadoId) }
        : ficaAutomatica
          ? { cenarioComparadoId: null, comparacaoPadrao: await marcacaoDaComparacao(p) }
          : !automatica && p.competenciaAutomatica
            ? { cenarioComparadoId: comparacoes.cenarioComparadoId !== undefined ? comparacoes.cenarioComparadoId : await cenarioDaMarcacao(p.comparacaoPadrao), comparacaoPadrao: null }
            : comparacoes.cenarioComparadoId !== undefined
              ? { cenarioComparadoId: comparacoes.cenarioComparadoId }
              : {};
    const muda = {
      ...(dados.nome !== undefined ? { nome: nomeValido(dados.nome) } : {}),
      ...(dados.visualizacao !== undefined ? { visualizacao: dados.visualizacao } : {}),
      ...(fixa ? { ...fixa, competenciaAutomatica: false, cenarioReferenciaId: null } : {}),
      ...(ultima ? { ano: ultima.ano, mes: ultima.mes, competenciaAutomatica: true, cenarioReferenciaId: null } : {}),
      ...(referencia ? { ...referencia, competenciaAutomatica: false } : {}),
      ...(comparacoes.comparacaoProva ? { comparacaoProva: comparacoes.comparacaoProva } : {}),
      ...padrao,
    };
    await getPrismaClient().painelDeBordo.update({ where: { id }, data: muda });
    await auditar({
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: "ALTERACAO",
      entidade: "painel_de_bordo",
      entidadeId: id,
      antes: Object.fromEntries(Object.keys(muda).map((k) => [k, p[k as keyof typeof muda]])),
      depois: muda,
      metadados: { nome: muda.nome ?? p.nome, mes: mesDaAuditoria({ ...p, ...muda }), configuracoes: true },
    });
    return this.configuracoes(id, usuario);
  },

  /**
   * Grava as páginas da tela Painel de Bordo, com a conferência da versão dos relatórios (23/10/2026): se outro gravou
   * depois que o usuário abriu o painel, recusa (409 CONFLITO), a não ser com `forcar`.
   */
  async gravarPaginas(id: string, paginas: PaginaDoRelatorio[], usuario: UsuarioDosSlides, opcoes: { versao?: string; forcar?: boolean } = {}) {
    const p = await painelAlteravel(id, usuario);
    conferirVersao({ em: p.paginasEm, por: p.paginasPor }, opcoes, { chave: CHAVE_DA_TELA, nome: NOME_DA_TELA }, "a apresentação");
    // Os slides finalizados ficam como estão (28/12/2026), e a situação da apresentação segue a deles.
    const gravadas = paginasParaGravar(paginasDe(p.paginas), paginas.length ? paginas : paginasDe([]));
    await getPrismaClient().painelDeBordo.update({ where: { id }, data: { paginas: gravadas as Prisma.InputJsonValue, paginasPor: usuario.nome, paginasEm: new Date(), ...situacaoDasPaginas(gravadas) } });
    // Na Auditoria, como nos relatórios: as gravações seguidas da mesma pessoa numa entrada só, a mais recente.
    auditoriaEmSequencia.registrar(`${id}|${CHAVE_DA_TELA}`, {
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: "GRAVACAO_PAINEL",
      entidade: "painel_de_bordo",
      entidadeId: id,
      metadados: { nome: p.nome, mes: mesDaAuditoria(p), paginas: paginas.length, ...(opcoes.forcar ? { porCima: true } : {}) },
    });
    await limparArquivos(pastaDoPainel(id), gravadas);
    return this.obter(id, usuario);
  },

  /**
   * Finaliza um slide (28/12/2026, pedido do Adão: o Finalizar vale só para o slide em edição; antes, o painel inteiro): ele fica só para
   * leitura, com quem o finalizou e quando. Ou o reabre: volta à elaboração. Quem edita a apresentação (quem a criou, os editores
   * convidados e o Administrador). Com todos os slides que aparecem finalizados, a apresentação fica finalizada, e a pública aparece
   * para os demais que leem a tela; com um reaberto, volta à elaboração e some para eles.
   */
  async mudarSituacao(id: string, paginaId: string, acao: "finalizar" | "reabrir", usuario: UsuarioDosSlides) {
    const p = await painelAlteravel(id, usuario);
    const paginas = paginasDe(p.paginas);
    const pagina = paginas.find((x) => x.id === paginaId);
    if (!pagina) throw new SlidesError(404, "Slide não encontrado: recarregue a apresentação.");
    const nome = nomeDoSlide(paginas, paginaId);
    if (acao === "finalizar" && paginaFinalizada(pagina)) throw new SlidesError(409, `O slide ${nome} já está finalizado.`);
    if (acao === "reabrir" && !paginaFinalizada(pagina)) throw new SlidesError(409, `O slide ${nome} não está finalizado.`);
    // As gravações em sequência da apresentação entram na Auditoria antes.
    await auditoriaEmSequencia.encerrar(`${id}|`);
    const novas = paginas.map((x) =>
      x.id !== paginaId ? x : acao === "finalizar" ? { ...semASituacao(x), situacao: "FINALIZADO" as const, finalizadoPor: usuario.nome, finalizadoEm: new Date().toISOString() } : (semASituacao(x) as PaginaDoRelatorio),
    );
    const antes = p.situacao;
    const depois = situacaoDasPaginas(novas);
    await getPrismaClient().painelDeBordo.update({ where: { id }, data: { paginas: novas as Prisma.InputJsonValue, paginasPor: usuario.nome, paginasEm: new Date(), ...depois } });
    await auditar({
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: acao === "finalizar" ? "FINALIZACAO_SLIDE" : "REABERTURA_SLIDE",
      entidade: "painel_de_bordo",
      entidadeId: id,
      metadados: {
        nome: p.nome,
        mes: mesDaAuditoria(p),
        slide: nome,
        visualizacao: VISUALIZACOES_DO_PAINEL[p.visualizacao],
        ...(antes !== depois.situacao ? { apresentacao: depois.situacao === "FINALIZADO" ? "finalizada" : "reaberta" } : {}),
      },
    });
    return this.obter(id, usuario);
  },

  /** Guarda uma foto do painel (quem o altera; até 10 MB, JPEG, PNG, WebP ou GIF) e devolve o nome do arquivo. */
  async salvarFoto(id: string, conteudo: Buffer, tipo: string, usuario: UsuarioDosSlides) {
    await painelAlteravel(id, usuario);
    return arquivosDosSlides.salvarFoto(pastaDoPainel(id), conteudo, tipo);
  },

  async lerFoto(id: string, arquivo: string, usuario: UsuarioDosSlides) {
    await doPainel(id, usuario);
    return arquivosDosSlides.lerFoto(pastaDoPainel(id), arquivo);
  },

  /** Guarda um vídeo do painel (quem o altera; até 200 MB), gravado no disco enquanto chega, e devolve o nome do arquivo. */
  async salvarVideo(id: string, corpo: Readable, tipo: string, tamanho: number | null, usuario: UsuarioDosSlides) {
    await painelAlteravel(id, usuario);
    return arquivosDosSlides.salvarVideo(pastaDoPainel(id), corpo, tipo, tamanho);
  },

  async lerVideo(id: string, arquivo: string, usuario: UsuarioDosSlides) {
    await doPainel(id, usuario);
    return arquivosDosSlides.lerVideo(pastaDoPainel(id), arquivo);
  },

  /** Copia fotos e vídeos de outro documento (um painel ou um relatório executivo) para a pasta deste, ao colar blocos dele. */
  async copiarArquivos(id: string, origem: { processo: ProcessoDosSlides; id: string }, arquivos: string[], usuario: UsuarioDosSlides) {
    await painelAlteravel(id, usuario);
    return arquivosDosSlides.copiar(pastaDoPainel(id), await pastaDaOrigem(origem.processo, origem.id, usuario), arquivos);
  },

  /**
   * O Compartilhar (01/11/2026, pedido do Adão; Configurações / Geral): os editores convidados — com o perfil, quem convidou
   * e quando e se ainda editam (ativos e com a permissão de editar Painéis e Apresentações) — e, para quem muda o Geral (o dono e,
   * desde 03/11/2026, com o painel em elaboração, os editores convidados), os usuários que ele pode convidar: os ativos com
   * essa permissão, menos quem criou o painel, os Administradores (que já editam todos) e os já convidados.
   */
  async compartilhamento(id: string, usuario: UsuarioDosSlides) {
    const p = await doPainel(id, usuario);
    const podeCompartilhar = alteraGeral(p, usuario);
    const [editores, ativos] = await Promise.all([
      getPrismaClient().painelDeBordoEditor.findMany({ where: { painelId: id }, include: { usuario: { select: { nome: true, email: true } } }, orderBy: { convidadoEm: "asc" } }),
      carregarUsuariosAtivos(),
    ]);
    const doId = new Map(ativos.map((a) => [a.sub, a]));
    const convidados = new Set(editores.map((e) => e.usuarioId));
    return {
      podeCompartilhar,
      criadoPor: p.criadoPorNome,
      editores: editores.map((e) => {
        const a = doId.get(e.usuarioId);
        return { id: e.usuarioId, nome: e.usuario.nome, email: e.usuario.email, perfil: a?.perfil.nome ?? null, convidadoPor: e.convidadoPor, convidadoEm: e.convidadoEm, edita: !!a?.permissions.includes(EDITA_OS_PAINEIS) };
      }),
      candidatos: podeCompartilhar
        ? ativos
            .filter((a) => a.permissions.includes(EDITA_OS_PAINEIS) && a.perfil.codigo !== CODIGO_ADMINISTRADOR && a.sub !== p.criadoPorId && !convidados.has(a.sub))
            .map((a) => ({ id: a.sub, nome: a.nome, email: a.email, perfil: a.perfil.nome }))
            .sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"))
        : [],
    };
  },

  /** Convida usuários para editar o painel (quem muda o Geral): os da lista de candidatos do Compartilhar. */
  async compartilhar(id: string, usuarios: string[], usuario: UsuarioDosSlides) {
    const p = await painelDoGeral(id, usuario, "compartilha o painel");
    const { candidatos } = await this.compartilhamento(id, usuario);
    const validos = candidatos.filter((c) => usuarios.includes(c.id));
    if (validos.length !== new Set(usuarios).size) throw new SlidesError(400, "Convide só usuários ativos com a permissão de editar Apresentações de Resultados (e que ainda não editam a apresentação).");
    await getPrismaClient().painelDeBordoEditor.createMany({ data: validos.map((c) => ({ painelId: id, usuarioId: c.id, convidadoPor: usuario.nome })), skipDuplicates: true });
    await auditar({
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: "COMPARTILHAMENTO_PAINEL",
      entidade: "painel_de_bordo",
      entidadeId: id,
      metadados: { nome: p.nome, mes: mesDaAuditoria(p), usuarios: validos.map((c) => c.nome) },
    });
    return this.compartilhamento(id, usuario);
  },

  /** Tira um editor convidado do painel (quem muda o Geral; também a si mesmo): ele deixa de editá-lo (e de vê-lo, se o painel não aparece aos demais). */
  async removerEditor(id: string, editorId: string, usuario: UsuarioDosSlides) {
    const p = await painelDoGeral(id, usuario, "muda o compartilhamento do painel");
    const chave = { painelId_usuarioId: { painelId: id, usuarioId: editorId } };
    const e = await getPrismaClient().painelDeBordoEditor.findUnique({ where: chave, include: { usuario: { select: { nome: true } } } });
    if (!e) throw new SlidesError(404, "O usuário não é editor da apresentação.");
    await getPrismaClient().painelDeBordoEditor.delete({ where: chave });
    await auditar({
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: "REMOCAO_EDITOR_PAINEL",
      entidade: "painel_de_bordo",
      entidadeId: id,
      metadados: { nome: p.nome, mes: mesDaAuditoria(p), usuarios: [e.usuario.nome] },
    });
    // O editor que tira a si mesmo deixa de ver o painel: ele só muda o Geral com o painel em elaboração, quando o painel
    // não aparece aos demais.
    if (editorId === usuario.id && !donoDoPainel(p, usuario)) return { saiu: true as const };
    return this.compartilhamento(id, usuario);
  },

  /** Exclui o painel (quem o criou ou o Administrador), em elaboração, com as fotos e os vídeos dele. */
  async excluir(id: string, usuario: UsuarioDosSlides) {
    const p = await doPainel(id, usuario);
    if (!excluiPainel(p, usuario)) throw new SlidesError(403, usuario.edita ? `Só quem criou a apresentação ${p.nome} (${p.criadoPorNome}) ou o Administrador a exclui.` : "Seu perfil não edita Apresentações de Resultados.");
    // Com algum slide finalizado (28/12/2026), não se exclui: reabrem-se antes.
    if (paginasDe(p.paginas).some(paginaFinalizada)) throw new SlidesError(409, `A apresentação ${p.nome} tem slides finalizados: reabra-os para excluí-la.`);
    await auditoriaEmSequencia.encerrar(`${id}|`);
    await getPrismaClient().painelDeBordo.delete({ where: { id } });
    await rm(pastaDoPainel(id), { recursive: true, force: true });
    await auditar({ usuarioId: usuario.id, usuarioNome: usuario.nome, acao: "EXCLUSAO", entidade: "painel_de_bordo", entidadeId: id, metadados: { nome: p.nome, mes: mesDaAuditoria(p) } });
    return { excluido: true };
  },
};
