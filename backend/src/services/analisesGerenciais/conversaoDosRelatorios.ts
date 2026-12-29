import { cp } from "node:fs/promises";

import { getPrismaClient } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AbaRelatorioExecutivo, SituacaoRelatorio } from "../../generated/prisma/enums.js";
import { CODIGO_ADMINISTRADOR } from "../acesso/acesso.js";
import { auditar } from "../auditoriaService.js";
import { logger } from "../../utils/logger.js";
import { plural } from "../../utils/plural.js";
import { CHAVE_DA_TELA } from "./paineisDeBordoService.js";
import { ABAS } from "./relatoriosExecutivosService.js";
import { paginasDe, pastaDosArquivos, rotuloMes, semASituacao, situacaoDasPaginas, type PaginaDoRelatorio } from "./slides.js";

/**
 * A conversão dos Relatórios Executivos em apresentações (28/12/2026, pedido do Adão: "Converta os REs no modelo das Apresentações (guarde
 * os nomes dos slides, sem as telas em que estavam)"). Cada RE vira uma apresentação de Apresentações de Resultados com o mesmo id: as
 * páginas das abas uma atrás da outra, na ordem das abas (Capa, Introdução, Resultados, as performances e Encerramento), com o nome de
 * cada slide; a situação de cada aba passa a ser a de cada slide dela. As fotos e os vídeos vão para a pasta da apresentação (os do RE
 * ficam onde estavam). Decisões do Adão: a apresentação convertida é Pública, de quem criou o RE, com os usuários que editavam os REs
 * convidados como editores. O RE convertido fica na tabela, marcado (`convertidoEm`), e não se converte de novo.
 */

const PASTA_DOS_RELATORIOS = "relatorios-executivos" as const;
const PASTA_DAS_APRESENTACOES = "paineis-de-bordo" as const;
/** Quem convidou os editores das apresentações convertidas, no Compartilhar. */
export const CONVIDADO_PELA_CONVERSAO = "Conversão dos Relatórios Executivos";

/**
 * O nome da apresentação convertida: "Relatório Executivo" (o mês é a competência dela, ao lado do nome na lista, na barra do topo e nos
 * slides, como nos REs).
 */
export const nomeDaConvertida = () => "Relatório Executivo";

type AbaDoRelatorio = { departamento: AbaRelatorioExecutivo; blocos: unknown; situacao: SituacaoRelatorio; finalizadoPor: string | null; finalizadoEm: Date | null };

/**
 * As páginas da apresentação a partir das abas de um RE: na ordem das abas, cada página com um id único (o da aba antes do da página:
 * em cada aba, as páginas começavam em p1) e com o nome dela (sem nome, o título da aba, numerado quando a aba tem mais de uma sem
 * nome); as páginas vazias e sem nome ficam fora. O Sumário, que listava as telas, passa a listar os slides (a tela única da
 * apresentação, com os slides). A aba finalizada deixa os slides finalizados, com quem a finalizou e quando.
 */
export function paginasDoRelatorio(abas: AbaDoRelatorio[]): PaginaDoRelatorio[] {
  const daChave = new Map(abas.map((a) => [a.departamento, a]));
  const paginas = ABAS.flatMap((def) => {
    const a = daChave.get(def.chave);
    if (!a) return [];
    const ps = paginasDe(a.blocos).filter((p) => p.blocos.length || p.fundo || p.nome?.trim());
    const semNome = ps.filter((p) => !p.nome?.trim()).length;
    let n = 0;
    return ps.map((p): PaginaDoRelatorio => {
      const nome = p.nome?.trim() || (semNome > 1 ? `${def.titulo} (${++n})` : def.titulo);
      const blocos = p.blocos.map((b) => (b.tipo === "SUMARIO" ? { ...b, listar: "TELAS_E_SLIDES" as const, telas: [CHAVE_DA_TELA] } : b));
      const pagina: PaginaDoRelatorio = { ...semASituacao(p), id: `${def.chave.toLowerCase()}-${p.id}`, nome, blocos };
      return a.situacao === "FINALIZADO" ? { ...pagina, situacao: "FINALIZADO", finalizadoPor: a.finalizadoPor ?? undefined, finalizadoEm: a.finalizadoEm?.toISOString() } : pagina;
    });
  });
  return paginas.length ? paginas : paginasDe([]);
}

/** Os usuários que editavam os REs: os ativos dos perfis ativos com Editar na tela dos Relatórios Executivos (menos os Administradores, que editam todas). */
async function editoresDosRelatorios() {
  const db = getPrismaClient();
  const perfis = await db.perfilPermissaoTela.findMany({
    where: { chave: "relatorios_executivos", acao: "EDITAR", perfil: { ativo: true, codigo: { not: CODIGO_ADMINISTRADOR } } },
    select: { perfilId: true },
  });
  if (!perfis.length) return [];
  const usuarios = await db.usuario.findMany({ where: { ativo: true, perfilId: { in: perfis.map((p) => p.perfilId) } }, select: { id: true } });
  return usuarios.map((u) => u.id);
}

/**
 * Converte os REs ainda não convertidos (ao subir o servidor, antes de atender): para cada um, as fotos e os vídeos para a pasta da
 * apresentação e, numa transação, a apresentação (se ainda não existe), os editores convidados e a marca de convertido. Devolve
 * quantos converteu.
 */
export async function converterRelatoriosExecutivos(): Promise<number> {
  const db = getPrismaClient();
  const pendentes = await db.relatorioExecutivo.findMany({ where: { convertidoEm: null }, include: { abas: true }, orderBy: [{ ano: "asc" }, { mes: "asc" }] });
  if (!pendentes.length) return 0;
  const editores = await editoresDosRelatorios();
  for (const r of pendentes) {
    const paginas = paginasDoRelatorio(r.abas);
    const nome = nomeDaConvertida();
    const ultima = [...r.abas].sort((x, y) => y.atualizadoEm.getTime() - x.atualizadoEm.getTime())[0];
    // As fotos e os vídeos antes da apresentação: ela nunca fica sem eles (os do RE ficam onde estavam).
    await cp(pastaDosArquivos(PASTA_DOS_RELATORIOS, r.id), pastaDosArquivos(PASTA_DAS_APRESENTACOES, r.id), { recursive: true, force: false, errorOnExist: false }).catch(() => undefined);
    const convidados = editores.filter((u) => u !== r.criadoPorId);
    await db.$transaction(async (tx) => {
      const existe = await tx.painelDeBordo.findUnique({ where: { id: r.id }, select: { id: true } });
      if (!existe) {
        await tx.painelDeBordo.create({
          data: {
            id: r.id,
            nome,
            visualizacao: "PUBLICO",
            ano: r.ano,
            mes: r.mes,
            competenciaAutomatica: false,
            paginas: paginas as Prisma.InputJsonValue,
            paginasPor: ultima?.atualizadoPor ?? null,
            paginasEm: ultima?.atualizadoEm ?? r.atualizadoEm,
            cenarioComparadoId: r.cenarioComparadoId,
            comparacaoProva: r.comparacaoProva,
            criadoPorId: r.criadoPorId,
            criadoPorNome: r.criadoPorNome,
            criadoEm: r.criadoEm,
            ...situacaoDasPaginas(paginas),
          },
        });
        if (convidados.length) {
          await tx.painelDeBordoEditor.createMany({ data: convidados.map((usuarioId) => ({ painelId: r.id, usuarioId, convidadoPor: CONVIDADO_PELA_CONVERSAO })), skipDuplicates: true });
        }
      }
      await tx.relatorioExecutivo.update({ where: { id: r.id }, data: { convertidoEm: new Date() } });
    });
    await auditar({
      usuarioId: null,
      usuarioNome: "Sistema",
      acao: "CONVERSAO_RE",
      entidade: "painel_de_bordo",
      entidadeId: r.id,
      metadados: { nome, mes: rotuloMes(r.ano, r.mes), slides: paginas.length, usuarios: [`${convidados.length} ${plural(convidados.length, "editor convidado", "editores convidados")}`] },
    });
    logger("info", `Relatório Executivo de ${rotuloMes(r.ano, r.mes)} convertido na apresentação ${nome} (${paginas.length} ${plural(paginas.length, "slide", "slides")})`);
  }
  return pendentes.length;
}
