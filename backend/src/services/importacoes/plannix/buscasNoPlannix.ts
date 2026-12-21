import { randomUUID } from "node:crypto";

import { getPrismaClient } from "../../../config/prisma.js";
import type { TipoImportacao } from "../../../generated/prisma/enums.js";
import { comExercicio } from "../../../lib/exercicio.js";
import { logger } from "../../../utils/logger.js";
import { consultarPlannix, enderecoDoPlannix, plannixConfigurado } from "../../plannix/clientePlannix.js";
import { importacoesService, RegraImportacaoError } from "../importacoesService.js";
import { gravarRetrato, type ParteDoRetrato, type RetratoDoRm } from "../rm/retratoDoRm.js";
import type { CodigoUnidade } from "../listas/leituraListas.js";
import {
  FONTES_PLANNIX,
  TIPOS_DO_PLANNIX,
  chaveDoProduto,
  ehTipoDoPlannix,
  type ClassificacaoDosProdutos,
  type LinhaDoProduto,
  type TipoDoPlannix,
} from "./fontesPlannix.js";

/**
 * A busca no Plannix do Fechamento Mensal (17/12/2026, pedido do Adão): consulta a rota de cada tipo no mês (uma consulta por
 * tipo, pelo período), guarda o retrato das peças que entram na importação (o mesmo retrato do TOTVS RM, no formato "SIG ·
 * Plannix", guardado como o arquivo enviado) e faz a prévia (analisarLote), com as peças levadas direto aos registros do SIG
 * (fontesPlannix.ts). Daí em diante é a importação de sempre: o usuário confere a prévia e confirma (importarLote, pelo hash
 * do retrato).
 *
 * Com um tipo (o Importar ou Reimportar da linha), só ele; sem tipo (o Importar Dados), os quatro, num retrato só. Cada
 * consulta leva de 1 a 5 segundos (16/12/2026); se o Plannix estiver atendendo outras consultas da BPM, a espera do guia (125 s)
 * aparece no andamento. As buscas ficam na memória do servidor por 1 hora; um reinício as perde, e basta buscar de novo.
 */

const VALIDADE_MS = 60 * 60_000;

type Previa = Awaited<ReturnType<typeof importacoesService.analisarLote>>;

/** O que veio do Plannix em cada tipo: as linhas da rota, as que entram na importação e o que ficou fora (ou o erro). */
export type ResumoDoPlannix = {
  tipo: TipoDoPlannix;
  rotulo: string;
  /** A rota do Plannix (no lugar da sentença do RM). */
  sentenca: string;
  linhas: number;
  entram: number;
  fora: ParteDoRetrato["fora"];
  /** Os produtos que o Plannix mandou e não estão no cadastro Produtos (as peças deles são recusadas), com as peças de cada um. */
  semCadastro?: Array<{ produto: string; linhas: number }>;
  segundos: number;
  erro?: string;
};

export type BuscaNoPlannix = {
  id: string;
  /** O tipo da busca; null no Importar Dados (os quatro tipos do Plannix). */
  tipo: TipoImportacao | null;
  anoMes: string;
  situacao: "BUSCANDO" | "PRONTA" | "ERRO";
  andamento?: string;
  segundos: number;
  mensagem?: string;
  previa?: Previa;
  resumos?: ResumoDoPlannix[];
};

type Registro = BuscaNoPlannix & { iniciadaEm: number; terminadaEm?: number };
const buscas = new Map<string, Registro>();

function limparAntigas() {
  const agora = Date.now();
  for (const [id, b] of buscas) if (b.terminadaEm && agora - b.terminadaEm > VALIDADE_MS) buscas.delete(id);
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** O nome da importação: "Plannix - " o tipo (ou "Dados do Mês"), a competência e o momento da busca (no horário de Brasília). */
function nomeDoArquivo(rotulo: string, ano: number, mes: number) {
  const agora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date());
  const p = (t: string) => agora.find((x) => x.type === t)?.value ?? "";
  return `Plannix - ${rotulo} ${doisDigitos(mes)}-${ano} (${p("day")}-${p("month")}-${p("year")} ${p("hour")}h${p("minute")})`;
}

const situacao = (b: Registro): BuscaNoPlannix => {
  const { iniciadaEm, terminadaEm, ...resto } = b;
  return { ...resto, segundos: Math.round(((terminadaEm ?? Date.now()) - iniciadaEm) / 1000) };
};

/**
 * O cadastro Produtos (Cadastros Gerais › Controladoria › Produtos, 17/12/2026) do exercício da competência, no momento da busca: a
 * linha de cada produto em cada lista, com a unidade dela. Também a consulta diária do Acompanhamento da Operação (18/12/2026) a usa.
 */
export async function classificacaoDosProdutos(ano: number): Promise<ClassificacaoDosProdutos> {
  const linha = { select: { codigo: true, tipo: true, unidadeNegocio: { select: { codigo: true } } } } as const;
  const produtos = await comExercicio(ano, () =>
    getPrismaClient().produtoPlannix.findMany({ include: { linhaProjeto: linha, linhaProducao: linha, linhaExpedicao: linha, linhaMontagem: linha } }),
  );
  const daLinha = (l: { codigo: string; tipo: string; unidadeNegocio: { codigo: number } | null } | null): LinhaDoProduto =>
    l?.unidadeNegocio ? { codigo: l.codigo, unidade: l.unidadeNegocio.codigo as CodigoUnidade, tipo: l.tipo === "OBRA" ? "OBRA" : "PRODUTO" } : null;
  return new Map(
    produtos.map((p) => [
      chaveDoProduto(p.nome),
      { nome: p.nome, linhas: { PROJETO: daLinha(p.linhaProjeto), PRODUCAO: daLinha(p.linhaProducao), EXPEDICAO: daLinha(p.linhaExpedicao), MONTAGEM: daLinha(p.linhaMontagem) } },
    ]),
  );
}

/** Busca um tipo no Plannix (uma consulta, pelo período do mês): as peças que entram na importação e o que ficou fora. */
async function buscarTipo(tipo: TipoDoPlannix, ano: number, mes: number, produtos: ClassificacaoDosProdutos, aoAndar: (texto: string) => void) {
  const fonte = FONTES_PLANNIX[tipo];
  const inicio = Date.now();
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const parametros = { dataInicial: `${ano}-${doisDigitos(mes)}-01`, dataFinal: `${ano}-${doisDigitos(mes)}-${doisDigitos(ultimoDia)}` };
  aoAndar(fonte.rotulo);
  const resposta = await consultarPlannix(fonte.rota, parametros, (texto) => aoAndar(`${fonte.rotulo}: ${texto}`));
  if (!Array.isArray(resposta)) throw new Error(`O Plannix não devolveu uma lista na rota ${fonte.rota}.`);
  const { linhas, lidas, fora } = fonte.separar(resposta, `${ano}-${doisDigitos(mes)}`, produtos);
  // Os produtos fora do cadastro (as peças seguem sem a linha, e a leitura as recusa): a prévia os lista, com as peças de cada um.
  const semCadastro = new Map<string, number>();
  for (const l of linhas) if (!l.linha) semCadastro.set(l.produto || "(sem produto)", (semCadastro.get(l.produto || "(sem produto)") ?? 0) + 1);
  const parte: ParteDoRetrato = {
    sentenca: fonte.rota,
    origem: "PLANNIX",
    parametros,
    linhas,
    lidas,
    fora: [...fora].map(([motivo, n]) => ({ motivo, linhas: n })),
  };
  const resumo: ResumoDoPlannix = {
    tipo,
    rotulo: fonte.rotulo,
    sentenca: fonte.rota,
    linhas: lidas,
    entram: linhas.length,
    fora: parte.fora,
    ...(semCadastro.size ? { semCadastro: [...semCadastro].map(([produto, n]) => ({ produto, linhas: n })) } : {}),
    segundos: Math.round((Date.now() - inicio) / 1000),
  };
  return { parte, resumo };
}

export const buscasNoPlannix = {
  /** Os tipos que se buscam no Plannix e se ele está configurado neste servidor (a chave no .env). */
  disponiveis() {
    return {
      configurado: plannixConfigurado(),
      endereco: enderecoDoPlannix(),
      tipos: TIPOS_DO_PLANNIX.map((tipo) => ({ tipo, rotulo: FONTES_PLANNIX[tipo].rotulo, sentenca: FONTES_PLANNIX[tipo].rota, porDia: false, eventual: false })),
    };
  },

  /** Começa a busca no mês: de um tipo, ou, sem tipo, dos quatro que o usuário importa (ou devolve a que já está em andamento). */
  async iniciar(input: { ano: number; mes: number; tipo?: TipoImportacao; alcanca: (tipo: TipoImportacao) => boolean }): Promise<BuscaNoPlannix> {
    limparAntigas();
    if (input.tipo && !ehTipoDoPlannix(input.tipo)) throw new RegraImportacaoError(400, "Este tipo de arquivo não se busca no Plannix.");
    if (!plannixConfigurado()) throw new RegraImportacaoError(400, "O Plannix não está configurado neste servidor.");
    const anoMes = `${input.ano}-${doisDigitos(input.mes)}`;
    const rotuloMes = `${doisDigitos(input.mes)}/${input.ano}`;
    const competencia = await getPrismaClient().competencia.findUnique({ where: { ano_mes: { ano: input.ano, mes: input.mes } }, select: { status: true } });
    if (!competencia) throw new RegraImportacaoError(404, `A competência ${rotuloMes} não existe. Abra-a antes de importar.`);
    if (competencia.status === "FECHADA") {
      throw new RegraImportacaoError(409, `A competência ${rotuloMes} está fechada. Importar nela exige reabri-la.`, "COMPETENCIA_FECHADA");
    }
    const tipos = (input.tipo ? [input.tipo as TipoDoPlannix] : TIPOS_DO_PLANNIX).filter((t) => input.alcanca(t));
    if (tipos.length === 0) throw new RegraImportacaoError(400, "Nenhum dos tipos que vêm do Plannix é de um setor seu.");

    const tipo = input.tipo ?? null;
    const emAndamento = [...buscas.values()].find((b) => b.anoMes === anoMes && b.tipo === tipo && b.situacao === "BUSCANDO");
    if (emAndamento) return situacao(emAndamento);

    const busca: Registro = { id: randomUUID(), tipo, anoMes, situacao: "BUSCANDO", segundos: 0, iniciadaEm: Date.now() };
    buscas.set(busca.id, busca);

    void (async () => {
      try {
        const retrato: RetratoDoRm = { formato: "SIG · Plannix", versao: 1, competencia: anoMes, buscadoEm: new Date().toISOString(), tipos: {} };
        const resumos: ResumoDoPlannix[] = [];
        busca.andamento = "Lendo o cadastro Produtos";
        const produtos = await classificacaoDosProdutos(input.ano);
        for (const t of tipos) {
          try {
            const { parte, resumo } = await buscarTipo(t, input.ano, input.mes, produtos, (texto) => (busca.andamento = texto));
            retrato.tipos[t] = parte;
            resumos.push(resumo);
            logger("info", "Busca no Plannix", { tipo: t, anoMes, rota: resumo.sentenca, linhas: resumo.linhas, entram: resumo.entram, segundos: resumo.segundos });
          } catch (error) {
            // Com um tipo, a falha é da busca; no Importar Dados, o tipo fica fora e os outros seguem.
            if (tipos.length === 1) throw error;
            const motivo = error instanceof Error ? error.message : String(error);
            const f = FONTES_PLANNIX[t];
            resumos.push({ tipo: t, rotulo: f.rotulo, sentenca: f.rota, linhas: 0, entram: 0, fora: [], segundos: 0, erro: motivo });
            logger("warn", "Falha na busca no Plannix", { tipo: t, anoMes, rota: f.rota, motivo });
          }
        }
        if (Object.keys(retrato.tipos).length === 0) throw new Error(resumos.map((r) => `${r.rotulo}: ${r.erro}`).join("; "));
        busca.andamento = "Conferindo com o que está importado";
        busca.previa = await importacoesService.analisarLote({
          ano: input.ano,
          mes: input.mes,
          nomeArquivo: nomeDoArquivo(tipo ? FONTES_PLANNIX[tipo as TipoDoPlannix].rotulo : "Dados do Mês", input.ano, input.mes),
          conteudo: gravarRetrato(retrato),
          alcanca: input.alcanca,
          tipo: tipo ?? undefined,
        });
        busca.resumos = resumos;
        busca.situacao = "PRONTA";
      } catch (error) {
        const motivo = error instanceof Error ? error.message : String(error);
        busca.situacao = "ERRO";
        busca.mensagem = error instanceof RegraImportacaoError ? motivo : `Não foi possível buscar no Plannix. ${motivo}`;
        logger("warn", "Falha na busca no Plannix", { tipo, anoMes, motivo });
      } finally {
        busca.andamento = undefined;
        busca.terminadaEm = Date.now();
      }
    })();
    return situacao(busca);
  },

  /** A situação da busca (até 1 hora depois de terminada). */
  consultar(id: string, anoMes: string): BuscaNoPlannix {
    const busca = buscas.get(id);
    if (!busca || busca.anoMes !== anoMes) throw new RegraImportacaoError(404, "Busca não encontrada. Busque no Plannix de novo.");
    return situacao(busca);
  },
};
