import type { Request, Response } from "express";
import { auditar } from "../../services/auditoriaService.js";
import { exportacaoCenarioService, type EscopoCentrosDoCenario, type EscopoResultadosDoCenario } from "../../services/cenarios/exportacaoCenario.js";
import { temPermissao } from "../../middlewares/verificarPermissao.js";
import { ABA_DA_VISAO } from "../../services/acesso/telas.js";
import { ABA_DO_TIPO, TIPOS_DE_INDICADOR } from "../../services/relatorios/tiposDeIndicador.js";
import { z } from "zod";

import { CODIGO_ADMINISTRADOR } from "../../services/acesso/acesso.js";
import { ABA_DA_PERMISSAO, CenarioError, cenariosService } from "../../services/cenarios/cenariosService.js";
import { contasDoBalancete } from "../../services/cenarios/contasDoBalancete.js";
import { abaDaChave, ABAS_DAS_PREMISSAS, DEPARTAMENTOS, NOME_DA_ABA, type AbaDasPremissas, type Departamento } from "../../services/cenarios/planilhaPremissas.js";
import { idsDaConsulta } from "../cadastros/redistribuicoesController.js";
import {
  ExternoError,
  ferramentaPlanejamento,
  quandoNoBrasil,
  type OrigemDoResultadoVendido,
  type PremissasDaFerramenta,
} from "../../services/conectividade/ferramentaPlanejamento.js";
import { enderecoDe } from "../conectividade/conectividadeController.js";

/** A permissão própria do uso da Ferramenta de Planejamento (a tela Externo e o Do Planejamento do Importar Valores; regra do TI, 27/11/2026). */
const PERMISSAO_DO_PLANEJAMENTO = "conectividade_externo.planejamento:ler";
/** O nome do “arquivo” das premissas de uma simulação no Importar Valores (e no Histórico do cenário). */
const nomeDoResultadoVendido = (o: Pick<OrigemDoResultadoVendido, "simulacaoNome" | "ano">) => `Resultado Vendido · ${o.simulacaoNome} (${o.ano})`;
/** A origem do Do Planejamento (Importar Valores) que vem com a gravação (a da pré-visualização, conferida de novo na Ferramenta). */
const origemSchema = z.object({
  simulacaoId: z.string().trim().min(1).max(100),
  simulacaoNome: z.string().max(300),
  ano: z.number().int().min(2000).max(2100),
  calculadoEm: z.string().max(40).nullable(),
  atualizadoEm: z.string().min(1).max(40),
});
/** O erro da Ferramenta (ExternoError) no formato do SIG (nunca o 401). */
const respostaDoErroExterno = (response: Response, e: ExternoError) => response.status(e.status).json({ error: e.message, codigo: e.codigo });
const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MES_DO_ANO = z.number().int().min(1).max(12);
/**
 * Uma parte da referência dos sintéticos: o realizado de um exercício ou outro cenário, os meses do cenário que ela preenche e, desde
 * 18/12/2026, também no cenário, o tipo de importação (Mês a Mês ou a média dos meses `de`–`ate`, replicada).
 */
const PARTE_DA_REFERENCIA = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("REALIZADO"), ano: z.number().int().min(2000).max(2100), modo: z.enum(["MES_A_MES", "MEDIA"]), de: MES_DO_ANO.optional(), ate: MES_DO_ANO.optional(), mesDe: MES_DO_ANO, mesAte: MES_DO_ANO }),
  z.object({ tipo: z.literal("CENARIO"), origemId: z.string().min(1), modo: z.enum(["MES_A_MES", "MEDIA"]).optional(), de: MES_DO_ANO.optional(), ate: MES_DO_ANO.optional(), mesDe: MES_DO_ANO, mesAte: MES_DO_ANO }),
]);
const numeroNoBrasil = (v: number | null) => (v === null ? "em branco" : v.toLocaleString("pt-BR", { maximumFractionDigits: 6 }));

/**
 * O Do Planejamento do Importar Valores, no Gravar (regra do TI, 30/11/2026): cada valor enviado pelo navegador é o da simulação, relida agora na
 * Ferramenta de Planejamento. O que não bate recusa a gravação inteira (409, nada é gravado), com a lista das linhas. Devolve só
 * os valores que ainda mudam o cenário (o mesmo pedido gravado de novo não grava nada).
 */
async function conferirValoresDaFerramenta<T extends { chave: string; mes: number; valor: number | null }>(
  cenarioId: string,
  alteracoes: T[],
  origem: OrigemDoResultadoVendido,
  premissas: PremissasDaFerramenta,
  u: ReturnType<typeof usuario>,
): Promise<T[]> {
  const { diferentes, mudam } = await cenariosService.conferirValoresDoResultadoVendido(cenarioId, nomeDoResultadoVendido(origem), premissas.abas ?? [], alteracoes, u);
  if (!diferentes.length) return alteracoes.filter((m) => mudam.has(`${m.chave}|${m.mes}`));
  const texto = (d: (typeof diferentes)[number]) =>
    `${d.linha} (${MESES_CURTOS[d.mes - 1]}): enviado ${numeroNoBrasil(d.enviado)}; na simulação, ${d.naSimulacao === undefined ? "a linha não existe" : numeroNoBrasil(d.naSimulacao)}`;
  throw new CenarioError(
    409,
    `${diferentes.length} ${diferentes.length === 1 ? "valor enviado não é o" : "valores enviados não são os"} da simulação ${origem.simulacaoNome} no Planejamento, e nada foi gravado: ${diferentes
      .slice(0, 15)
      .map(texto)
      .join("; ")}${diferentes.length > 15 ? "; …" : ""}. Tire a simulação da lista do Importar Valores e escolha-a de novo em Do Planejamento.`,
    { codigo: "VALORES_DIFERENTES", linhas: diferentes.slice(0, 500).map(texto) },
  );
}

/** As abas das premissas que o perfil lê ou edita (15/10/2026: a planilha das premissas). */
const abasDasPremissas = (request: Request, response: Response, acao: "ler" | "editar") => {
  const base = String(response.locals.areaDoCenario ?? "cenarios_analiticos");
  return ABAS_DAS_PREMISSAS.filter((a) => temPermissao(request, `${base}_premissas.${ABA_DA_PERMISSAO[a]}:${acao}`));
};

const idSchema = z.string().uuid();
const nomeSchema = z.string().trim().min(1, "Dê um nome ao cenário.").max(120);
const descricaoSchema = z
  .string()
  .trim()
  .max(500)
  .nullish()
  .transform((d) => d || null);
const anoSchema = z.coerce.number().int().min(2020).max(2100);
const visaoSchema = z.coerce.number().int().min(0).max(7);
/**
 * As combinações de um Índice de Comparação ou de Reajuste (21/11/2026): Unidade, Departamento, Atribuição, Conta e Venda, cada
 * uma nula ("Todas") ou uma escolha; o serviço confere se existem e se não se repetem.
 */
const combinacoesSchema = z
  .array(
    z.object({
      unidade: z.number().int().min(1).max(99).nullable(),
      departamento: z.string().min(1).max(60).nullable(),
      atribuicao: z.string().min(1).max(60).nullable(),
      conta: z.string().min(1).max(200).nullable(),
      venda: z.enum(["GLOBAL", "MERCANTIL"]).nullable().optional().transform((v) => v ?? null),
    }),
  )
  .max(300);
const marcacaoSchema = z.enum(["ORCAMENTO_EMPRESARIAL", "RESULTADOS_ANTERIORES", "RESULTADOS_VENDIDOS", "PREVISAO"]).nullable();
const visualizacaoSchema = z.enum(["PARTICULAR", "PUBLICA"]).optional();
const tipoSchema = z.enum(["SINTETICO", "ANALITICO"]);
/** Um mês de uma linha do Quadro de Lotação dos analíticos (09/11/2026): os colaboradores e os salários de cada um. */
const mesDoQuadroSchema = z.object({
  colaboradores: z.number().finite().min(0, "Os colaboradores não podem ser negativos.").max(1e9),
  salarioBruto: z.number().finite().min(0, "O Salário Bruto não pode ser negativo.").max(1e9),
  adicional: z.number().finite().min(0, "A Insalubridade / Periculosidade não pode ser negativa.").max(1e9),
});
/**
 * Um mês das linhas do Quadro de Lotação no Importar Valores (21/11/2026): com os Benefícios que a análise devolveu — os Benefícios
 * Padrão aplicados (o serviço guarda só os do cenário) e o valor digitado na coluna Benefícios.
 */
const mesDoQuadroImportadoSchema = mesDoQuadroSchema.extend({
  beneficiosPadrao: z.array(idSchema).max(100).optional(),
  beneficiosDigitados: z.number().finite().min(0).max(1e9).nullable().optional(),
});
const linhaDoQuadroSchema = z.object({
  unidadeNegocioId: z.string().uuid("Escolha a unidade."),
  vinculo: z.enum(["CLT", "PJ", "APRENDIZ", "ESTAGIARIO"], { message: "O tipo é CLT, PJ, Aprendiz ou Estagiário." }),
  funcaoId: z.string().uuid("Escolha o cargo."),
  centroCustoId: z.string().uuid("Escolha o centro de custo."),
});

/** Quem pede; o Administrador (Editar no Controle de Usuários) vê também os cenários particulares. */
/** O usuário da requisição, com o recorte do perfil (12/11/2026: o Acesso às Informações Por Recorte dos analíticos). */
/** O Departamento de um investimento de Despesas e Extra (12/11/2026): um dos cinco do patrimônio, ou nenhum. */
const departamentoDoInvestimentoSchema = z
  .enum(["LOGISTICA", "TECNICO", "COMERCIAL", "ADMINISTRATIVO", "EXTRA_OPERACIONAL"])
  .nullish()
  .transform((x) => x ?? null);

/** O Centro de Custo de um investimento (07/12/2026): o nome de um grupo de centros do cenário; vazio, null; sem o campo, undefined. */
const centroDoInvestimentoSchema = z
  .string()
  .trim()
  .max(200)
  .nullish()
  .transform((x) => (x === undefined ? undefined : x || null));

const usuario = (request: Request) => {
  const a = request.user!.acesso;
  return {
    id: request.user!.sub,
    nome: request.user!.nome,
    admin: request.user!.perfil.codigo === CODIGO_ADMINISTRADOR,
    recorte: a.recorteCentro ? { centros: a.centros, departamentos: null } : a.recorteDepartamento ? { departamentos: a.departamentos, centros: null } : null,
  };
};

/** Envia um arquivo exportado (14/10/2026), com a auditoria; os erros do cenário viram a resposta. */
async function enviarArquivo(request: Request, response: Response, gerar: () => Promise<{ nomeArquivo: string; tipo: string; conteudo: Uint8Array; visoes: string[] }>) {
  try {
    const r = await gerar();
    await auditar({
      usuarioId: request.user!.sub,
      usuarioNome: request.user!.nome,
      acao: "EXPORTACAO",
      entidade: "cenario",
      entidadeId: String(request.params.id),
      metadados: { formato: request.query.formato ?? "xlsx", escopo: request.query.escopo ?? "atual", visoes: r.visoes, arquivo: r.nomeArquivo },
    });
    response.setHeader("Content-Type", r.tipo);
    response.setHeader("Content-Disposition", `attachment; filename="${r.nomeArquivo.normalize("NFD").replace(/[^ -~]/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.nomeArquivo)}`);
    return response.send(Buffer.from(r.conteudo));
  } catch (error) {
    if (error instanceof CenarioError) return response.status(error.status).json({ error: error.message, ...(error.detalhes ?? {}) });
    throw error;
  }
}

async function responder(response: Response, fn: () => Promise<unknown>, status = 200) {
  try {
    return response.status(status).json({ data: await fn() });
  } catch (error) {
    if (error instanceof CenarioError) return response.status(error.status).json({ error: error.message, ...(error.detalhes ?? {}) });
    // A Ferramenta de Planejamento (o Do Planejamento do Importar Valores): o erro dela com o código, nunca o 401.
    if (error instanceof ExternoError) return respostaDoErroExterno(response, error);
    throw error;
  }
}

/** O id da rota; sem ele válido, 400. */
function id(request: Request, response: Response) {
  const r = idSchema.safeParse(request.params.id);
  if (!r.success) response.status(400).json({ error: "Cenário inválido." });
  return r.success ? r.data : null;
}

const unidadeSchema = z.coerce.number().int().min(1).max(3);

/** As unidades com linhas (Matriz, Filial e Serviços) cujas abas da tela Resultados do cenário o perfil lê (07/12/2026, a aba Linhas). */
function unidadesDasLinhas(request: Request, response: Response) {
  const base = String(response.locals.areaDoCenario ?? "cenarios_analiticos");
  return [1, 2, 3].filter((u) => temPermissao(request, `${base}_resultados.${ABA_DA_VISAO[u]}:ler`));
}

const anoDoPedido = z.coerce.number().int().min(2000).max(2999);

export const cenariosController = {
  /** A prévia da troca do exercício dos Cadastros Gerais do cenário (?para=aaaa). */
  previaDoExercicio(request: Request, response: Response) {
    const para = anoDoPedido.safeParse(request.query.para);
    if (!para.success) return response.status(400).json({ error: "Informe o exercício (?para=aaaa)." });
    return responder(response, () => cenariosService.previaDoExercicio(String(request.params.id), para.data, usuario(request)));
  },
  /** Troca o exercício dos Cadastros Gerais do cenário ({ para }). */
  trocarExercicio(request: Request, response: Response) {
    const para = anoDoPedido.safeParse(request.body?.para);
    if (!para.success) return response.status(400).json({ error: "Informe o exercício." });
    return responder(response, () => cenariosService.trocarExercicio(String(request.params.id), para.data, usuario(request)));
  },

  /** GET /cenarios/:id/contas-do-balancete?linha=<código> (13/11/2026): as contas do RM que caem numa conta da DRE. */
  async contasDoBalancete(request: Request, response: Response) {
    const linha = z.string().trim().min(1).max(200).safeParse(request.query.linha);
    if (!linha.success) return response.status(400).json({ error: "Informe a conta (a linha da DRE)." });
    return responder(response, () => contasDoBalancete(linha.data));
  },
  /** As premissas de uma unidade de um cenário analítico (?unidade=1 a 3). */
  premissas(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const u = unidadeSchema.safeParse(request.query.unidade);
    if (!u.success) return response.status(400).json({ error: "Unidade inválida." });
    return responder(response, () => cenariosService.premissas(c, u.data as 1 | 2 | 3, usuario(request)));
  },

  centros(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.centros(c, usuario(request))) : undefined;
  },

  /**
   * A exportação da DRE do cenário (14/10/2026), como a de Resultados Empresariais: ?formato=xlsx|pdf e ?escopo=atual (a
   * visão de ?visao=0..6) ou unidades (as sete: pede a leitura de todas as abas da tela Resultados).
   */
  async exportar(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const formato = z.enum(["xlsx", "pdf"]).safeParse(request.query.formato);
    if (!formato.success) return response.status(400).json({ error: "Formato inválido: use xlsx ou pdf." });
    const base = String(response.locals.areaDoCenario ?? "cenarios");
    const le = (v: number) => temPermissao(request, `${base}_resultados.${ABA_DA_VISAO[v]}:ler`);
    let escopo: EscopoResultadosDoCenario;
    if (request.query.escopo === "unidades") {
      if (![0, 1, 2, 3, 4, 5, 6, 7].every(le)) return response.status(403).json({ error: "Exportar todas as unidades pede a leitura de todas as abas da tela Resultados." });
      escopo = { tipo: "unidades" };
    } else if (request.query.visao === "linhas") {
      // A aba Linhas dos analíticos (07/12/2026), com a permissão dela: a linha da tela (?linha=) ou todas (?escopo=linhas).
      if (!temPermissao(request, `${base}_resultados.linhas:ler`)) return response.status(403).json({ error: "Sem permissão para esta aba." });
      const unidades = unidadesDasLinhas(request, response);
      if (request.query.escopo === "linhas") escopo = { tipo: "linhas", unidades };
      else {
        const linha = z.string().uuid().safeParse(request.query.linha);
        if (!linha.success) return response.status(400).json({ error: "Linha inválida." });
        escopo = { tipo: "linha", linhaId: linha.data, unidades };
      }
    } else if (request.query.visao === "departamentos") {
      // A aba Departamentos dos analíticos (23/11/2026), com a permissão dela.
      if (!temPermissao(request, `${base}_resultados.departamentos:ler`)) return response.status(403).json({ error: "Sem permissão para esta aba." });
      escopo = { tipo: "departamentos" };
    } else {
      const v = z.coerce.number().int().min(0).max(7).safeParse(request.query.visao ?? 0);
      if (!v.success) return response.status(400).json({ error: "Visão inválida." });
      if (!le(v.data)) return response.status(403).json({ error: "Sem permissão para esta aba." });
      escopo = { tipo: "visao", visao: v.data as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 };
    }
    return enviarArquivo(request, response, () => exportacaoCenarioService.resultados(c, escopo, formato.data, usuario(request)));
  },

  /** Os centros de custo do cenário analítico em Excel (14/10/2026): ?escopo=atual (o ?grupo=), centros ou centros_arquivos. */
  async exportarCentros(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    if (request.query.formato !== undefined && request.query.formato !== "xlsx") return response.status(400).json({ error: "Os centros de custo do cenário só saem em Excel." });
    const escopo = String(request.query.escopo ?? "atual");
    let e: EscopoCentrosDoCenario;
    if (escopo === "centros") e = { tipo: "centros" };
    else if (escopo === "centros_arquivos") e = { tipo: "centrosArquivos" };
    else {
      const grupo = z.string().trim().min(1).max(200).safeParse(request.query.grupo);
      if (!grupo.success) return response.status(400).json({ error: "Grupo de centros de custo inválido." });
      e = { tipo: "centro", grupo: grupo.data };
    }
    return enviarArquivo(request, response, () => exportacaoCenarioService.centros(c, e, usuario(request)));
  },

  /** Recalcula a DRE do cenário analítico com as regras de rateio de hoje (14/10/2026), com os reajustes como estão. */
  recalcular(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.recalcular(c, usuario(request))) : undefined;
  },

  /** A aba Linhas dos Resultados (07/12/2026): as linhas das unidades cujas abas (Matriz, Filial e Serviços) o perfil lê. */
  linhasDosResultados(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.linhasDosResultados(c, unidadesDasLinhas(request, response), usuario(request))) : undefined;
  },

  /** A DRE de uma linha na aba Linhas dos Resultados (07/12/2026), da receita à Margem de Contribuição. */
  linhaDosResultados(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.linhaDosResultados(c, String(request.params.linhaId), unidadesDasLinhas(request, response), usuario(request))) : undefined;
  },

  /** A composição de um valor da aba Linhas (07/12/2026): ?mes=1..12 e ?codigo= (o item ou o total da DRE). */
  composicaoDaLinha(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const q = z.object({ mes: z.coerce.number().int().min(1).max(12), codigo: z.string().trim().min(1).max(200) }).safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Informe o mês (1 a 12) e a linha da DRE." });
    return responder(response, () => cenariosService.composicaoDaLinha(c, String(request.params.linhaId), q.data.mes, q.data.codigo, unidadesDasLinhas(request, response), usuario(request)));
  },

  /**
   * A Composição do Valor nas demais abas dos Resultados (13/12/2026): ?visao= (0 a 7, departamentos ou centros), ?mes=1..12, ?codigo= (o item
   * ou o total da DRE) e, na linha de um grupo de centros da aba Departamentos e na aba Centros de Custo, ?grupo=.
   */
  composicaoDoValor(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const q = z
      .object({
        visao: z.union([z.enum(["departamentos", "centros"]), z.coerce.number().int().min(0).max(7)]),
        mes: z.coerce.number().int().min(1).max(12),
        codigo: z.string().trim().min(1).max(200),
        grupo: z.string().trim().min(1).max(200).optional(),
      })
      .safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Informe a visão, o mês (1 a 12) e a linha da DRE." });
    if (q.data.visao === "centros" && !q.data.grupo) return response.status(400).json({ error: "Informe o grupo de centros de custo." });
    return responder(response, () => cenariosService.composicaoDoValor(c, q.data, usuario(request)));
  },

  /** As Regras de Rateio do cenário num mês (13/12/2026): o botão Regras de Rateio da Composição do Valor; ?mes=1..12. */
  regrasDeRateioDoMes(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const q = z.object({ mes: z.coerce.number().int().min(1).max(12) }).safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Informe o mês (1 a 12)." });
    return responder(response, () => cenariosService.regrasDeRateioDoMes(c, q.data.mes, usuario(request)));
  },

  /** A aba Departamentos dos Resultados (23/11/2026): o Consolidado com os departamentos abertos pelos grupos de centros. */
  departamentosDosResultados(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.departamentosDosResultados(c, usuario(request))) : undefined;
  },

  /**
   * Os Custos Operacionais (26/11/2026; de início, nos Resultados; 02/12/2026: no Painel de Bordo; desde 07/12/2026, os indicadores de
   * Precificação nas telas — a rota fica para a API cenario-custos-operacionais): os custos
   * em R$/dia e R$/m³ do cenário, por trimestre, de janeiro até ?ate=1..12 (o Período do painel; dezembro, sem ele).
   */
  custosOperacionaisDoPainel(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const ate = z.coerce.number().int().min(1).max(12).default(12).safeParse(request.query.ate || undefined);
    if (!ate.success) return response.status(400).json({ error: "Mês inválido." });
    return responder(response, () => cenariosService.custosOperacionais(c, usuario(request), ate.data));
  },

  /** A aba Centros de Custo dos Resultados (19/11/2026): os grupos de centros com valor no cenário. */
  centrosDosResultados(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.centrosDosResultados(c, usuario(request))) : undefined;
  },

  /** A DRE de um grupo de centros no cenário (?grupo=, o nome da Controladoria; 19/11/2026). */
  resultadosDoCentro(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const grupo = z.string().trim().min(1).max(200).safeParse(request.query.grupo);
    if (!grupo.success) return response.status(400).json({ error: "Grupo de centros de custo inválido." });
    return responder(response, () => cenariosService.resultadosDoCentro(c, grupo.data, usuario(request)));
  },

  /** As contas de um grupo de centros (?grupo=, o nome da Controladoria). */
  centro(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const grupo = z.string().trim().min(1).max(200).safeParse(request.query.grupo);
    if (!grupo.success) return response.status(400).json({ error: "Grupo de centros de custo inválido." });
    return responder(response, () => cenariosService.centro(c, grupo.data, usuario(request)));
  },

  gravarCentro(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        grupo: z.string().trim().min(1).max(200),
        alteracoes: z.array(z.object({ linha: z.string().min(1).max(200), mes: z.number().int().min(1).max(12), valor: z.number().finite().nullable() })).min(1).max(5000),
        origem: z
          .object({ tipo: z.enum(["MARCADOS", "VALOR"]), modo: z.enum(["PERCENTUAL", "ABSOLUTO", "DIGITADO", "REFERENCIA"]), reajuste: z.number().finite().nullable(), replicado: z.boolean() })
          .optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Valores inválidos." });
    return responder(response, () => cenariosService.gravarCentro(c, corpo.data.grupo, corpo.data.alteracoes, usuario(request), corpo.data.origem));
  },

  investimentos(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.investimentos(c, usuario(request))) : undefined;
  },

  extraOperacional(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.extraOperacional(c, usuario(request))) : undefined;
  },

  /** Os valores mensais da Depreciação Base (tipo BASE) ou do Extra-Operacional (EXTRA). */
  gravarMensais(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        tipo: z.enum(["BASE", "EXTRA"]),
        alteracoes: z.array(z.object({ linha: z.string().min(1).max(200), mes: z.number().int().min(1).max(12), valor: z.number().finite().nullable() })).min(1).max(5000),
        origem: z
          .object({ tipo: z.enum(["MARCADOS", "VALOR"]), modo: z.enum(["PERCENTUAL", "ABSOLUTO", "DIGITADO", "REFERENCIA"]), reajuste: z.number().finite().nullable(), replicado: z.boolean() })
          .optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Valores inválidos." });
    return responder(response, () => cenariosService.gravarMensais(c, corpo.data.tipo, corpo.data.alteracoes, usuario(request), corpo.data.origem));
  },

  /** Novo investimento (POST), alteração (PUT /:investimentoId) ou exclusão (DELETE /:investimentoId). */
  gravarInvestimento(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const investimentoId = request.params.investimentoId ? idSchema.safeParse(request.params.investimentoId) : null;
    if (investimentoId && !investimentoId.success) return response.status(400).json({ error: "Investimento inválido." });
    if (request.method === "DELETE") return responder(response, () => cenariosService.gravarInvestimento(c, investimentoId!.data!, null, usuario(request)));
    const corpo = z
      .object({
        nomeReferencia: z.string().trim().min(1, "Dê um Nome de Referência ao investimento.").max(80),
        unidade: z.number().int().min(1).max(4),
        descricao: z.string().trim().min(1, "Descreva o investimento.").max(200),
        condicaoPagamento: z.string().trim().max(500).nullish().transform((x) => x || null),
        inicio: z.number().int().min(1).max(12),
        valorTotal: z.number().finite().positive("O valor total precisa ser maior que zero."),
        valorPosUso: z.number().finite().min(0),
        vidaUtil: z.number().int().min(1, "A vida útil é de pelo menos 1 mês.").max(600),
        // O Departamento dos investimentos de Despesas e Extra (12/11/2026).
        departamento: departamentoDoInvestimentoSchema,
        // O Centro de Custo (07/12/2026): o nome de um grupo de centros do cenário; em branco, nenhum.
        centroCusto: centroDoInvestimentoSchema.transform((x) => x ?? null),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Investimento inválido." });
    return responder(response, () => cenariosService.gravarInvestimento(c, investimentoId?.data ?? null, corpo.data, usuario(request)), investimentoId ? 200 : 201);
  },

  /** O Excluir Selecionados dos investimentos (15/10/2026). */
  excluirInvestimentos(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ ids: z.array(idSchema).min(1).max(2000) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Escolha os investimentos a excluir." });
    return responder(response, () => cenariosService.excluirInvestimentos(c, corpo.data.ids, usuario(request)));
  },

  /** A aba Quadro de Lotação dos analíticos (09/11/2026, etapa 4 da Gestão de Colaboradores). */
  quadro(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.quadro(c, usuario(request))) : undefined;
  },

  /** Nova linha do Quadro de Lotação (POST, com os doze meses), alteração dos cadastros dela (PUT /:linhaId) ou exclusão (DELETE /:linhaId). */
  gravarLinhaDoQuadro(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const linhaId = request.params.linhaId ? idSchema.safeParse(request.params.linhaId) : null;
    if (linhaId && !linhaId.success) return response.status(400).json({ error: "Linha do Quadro de Lotação inválida." });
    if (request.method === "DELETE") return responder(response, () => cenariosService.gravarLinhaDoQuadro(c, linhaId!.data!, null, usuario(request)));
    const corpo = linhaDoQuadroSchema.extend({ meses: z.array(mesDoQuadroSchema).length(12).optional() }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Linha do Quadro de Lotação inválida." });
    return responder(response, () => cenariosService.gravarLinhaDoQuadro(c, linhaId?.data ?? null, corpo.data, usuario(request)), linhaId ? 200 : 201);
  },

  /** O Excluir Selecionados do Quadro de Lotação (09/11/2026). */
  excluirLinhasDoQuadro(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ ids: z.array(idSchema).min(1).max(5000) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Escolha as linhas a excluir." });
    return responder(response, () => cenariosService.excluirLinhasDoQuadro(c, corpo.data.ids, usuario(request)));
  },

  /** Os meses das linhas do Quadro de Lotação (a edição da tabela): os colaboradores, o Salário Bruto ou a Insalubridade / Periculosidade. */
  gravarMesesDoQuadro(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        alteracoes: z
          .array(z.object({ linha: idSchema, mes: z.number().int().min(1).max(12), campo: z.enum(["colaboradores", "salarioBruto", "adicional"]), valor: z.number().finite().nullable() }))
          .min(1)
          .max(60_000),
        origem: z
          .object({ tipo: z.enum(["MARCADOS", "VALOR"]), modo: z.enum(["PERCENTUAL", "ABSOLUTO", "DIGITADO", "REFERENCIA"]), reajuste: z.number().finite().nullable(), replicado: z.boolean() })
          .optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Valores inválidos." });
    return responder(response, () => cenariosService.gravarMesesDoQuadro(c, corpo.data.alteracoes, usuario(request), corpo.data.origem));
  },

  rateios(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.rateios(c, usuario(request))) : undefined;
  },

  /** A aba Verificações das Premissas (20/11/2026). */
  verificacoes(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.verificacoes(c, usuario(request))) : undefined;
  },

  /** O De Acordo (ou a retirada) nas verificações marcadas: { chaves, deAcordo }. */
  acordarVerificacoes(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ chaves: z.array(z.string().min(1).max(500)).min(1).max(5000), deAcordo: z.boolean() }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Marque ao menos uma verificação." });
    return responder(response, () => cenariosService.acordarVerificacoes(c, corpo.data.chaves, corpo.data.deAcordo, usuario(request)));
  },

  gravarPremissas(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        unidade: unidadeSchema,
        alteracoes: z
          .array(z.object({ venda: z.enum(["GLOBAL", "MERCANTIL"]), chave: z.string().min(1).max(200), mes: z.number().int().min(1).max(12), valor: z.number().finite().nullable() }))
          .min(1)
          .max(5000),
        origem: z
          .object({ tipo: z.enum(["MARCADOS", "VALOR"]), modo: z.enum(["PERCENTUAL", "ABSOLUTO", "DIGITADO", "REFERENCIA"]), reajuste: z.number().finite().nullable(), replicado: z.boolean() })
          .optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Premissas inválidas." });
    return responder(response, () => cenariosService.gravarPremissas(c, corpo.data.unidade as 1 | 2 | 3, corpo.data.alteracoes, usuario(request), corpo.data.origem));
  },

  /** A Jornada pelo calendário (28/12/2026): { unidade, venda, meses: [{ mes, dias: [1..31] }] }. */
  gravarJornada(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        unidade: unidadeSchema,
        venda: z.enum(["GLOBAL", "MERCANTIL"]),
        meses: z
          .array(z.object({ mes: z.number().int().min(1).max(12), dias: z.array(z.number().int().min(1).max(31)).max(31) }))
          .min(1)
          .max(12),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Jornada inválida." });
    return responder(response, () => cenariosService.gravarJornada(c, corpo.data.unidade as 1 | 2 | 3, corpo.data.venda, corpo.data.meses, usuario(request)));
  },

  /** A lista de um tipo (?tipo=SINTETICO, o padrão, ou ANALITICO). */
  listar(request: Request, response: Response) {
    const tipo = tipoSchema.default("SINTETICO").safeParse(request.query.tipo);
    if (!tipo.success) return response.status(400).json({ error: "Tipo de cenário inválido." });
    return responder(response, () => cenariosService.listar(usuario(request), tipo.data));
  },

  obter(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.obter(c, usuario(request))) : undefined;
  },

  criar(request: Request, response: Response) {
    const corpo = z
      .object({ nome: nomeSchema, ano: anoSchema, descricao: descricaoSchema, copiarDe: idSchema.nullish().transform((x) => x ?? null), visualizacao: visualizacaoSchema, tipo: tipoSchema.default("SINTETICO"), exercicio: z.number().int().min(2000).max(2999).nullish() })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Dados inválidos." });
    return responder(response, () => cenariosService.criar(corpo.data, usuario(request)), 201);
  },

  atualizar(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        nome: nomeSchema,
        descricao: descricaoSchema,
        visualizacao: visualizacaoSchema,
        edicaoConfiguracoes: z.enum(["PARTICULAR", "PUBLICA"]).optional(),
        acessoInformacoes: z.enum(["GERAL", "POR_RECORTE"]).optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Dados inválidos." });
    return responder(response, () => cenariosService.atualizar(c, corpo.data, usuario(request)));
  },

  excluir(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.excluir(c, usuario(request))) : undefined;
  },

  marcar(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ marcacao: marcacaoSchema }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Marcação inválida." });
    return responder(response, () => cenariosService.marcar(c, corpo.data.marcacao, usuario(request)));
  },

  /** Replicar Médias / Apagar Valores (15/10/2026): em todas as abas das premissas, que o perfil precisa editar. */
  async replicarMedias(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    // As contas (28/12/2026, pedido do Adão): as Contas Editáveis, as Contas Bloqueadas ou as duas (sem o campo, as duas).
    const corpo = z
      .object({ acao: z.enum(["replicar", "apagar"]), contas: z.object({ editaveis: z.boolean(), bloqueadas: z.boolean() }).optional() })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Ação inválida." });
    const faltam = ABAS_DAS_PREMISSAS.filter((a) => !abasDasPremissas(request, response, "editar").includes(a));
    if (faltam.length) return response.status(403).json({ error: `Replicar Médias e Apagar Valores mexem em todas as abas das premissas: seu perfil não edita ${faltam.map((a) => NOME_DA_ABA[a]).join(", ")}.` });
    return responder(response, () => cenariosService.replicarMedias(c, corpo.data.acao, usuario(request), corpo.data.acao === "replicar" ? corpo.data.contas : undefined));
  },

  /** O Exportar Premissas (15/10/2026), só em Excel: ?escopo=atual (com ?aba=), todas, centros_abas ou centros_arquivos. */
  async exportarPremissas(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    if (request.query.formato !== undefined && request.query.formato !== "xlsx") return response.status(400).json({ error: "As premissas só saem em Excel." });
    // Os departamentos (15/10/2026), separados por vírgula: PRODUCAO, SERVICOS, LOGISTICA, TECNICO, COMERCIAL, ADMINISTRATIVO e EXTRA.
    const q = z
      .object({
        escopo: z.enum(["todas", "centros_abas", "centros_arquivos"]).default("todas"),
        departamentos: z
          .string()
          .default(DEPARTAMENTOS.map((d) => d.chave).join(","))
          .transform((t) => t.split(",").filter(Boolean))
          .pipe(z.array(z.enum(DEPARTAMENTOS.map((d) => d.chave) as [Departamento, ...Departamento[]])).min(1)),
      })
      .safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Escopo ou departamentos inválidos." });
    return enviarArquivo(request, response, () => cenariosService.exportarPremissas(c, q.data.escopo, q.data.departamentos, abasDasPremissas(request, response, "ler"), usuario(request)));
  },

  /** O Importar Valores, passo 1 (15/10/2026): o arquivo vai cru no corpo, com ?arquivo= (o nome). Devolve a análise de cada planilha. */
  async analisarPremissas(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const q = z.object({ arquivo: z.string().trim().min(1).max(255) }).safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Dados inválidos." });
    if (!Buffer.isBuffer(request.body) || request.body.length === 0) return response.status(400).json({ error: "O arquivo enviado está vazio." });
    const editaveis = abasDasPremissas(request, response, "editar");
    return responder(response, async () =>
      (await cenariosService.analisarPremissas(c, q.data.arquivo, new Uint8Array(request.body as Buffer), usuario(request))).map((r) => {
        // As abas que o perfil não edita recusam a planilha.
        const fora = r.abasDasPremissas.filter((a) => !editaveis.includes(a));
        return fora.length ? { ...r, valido: false, erros: [...r.erros, `Seu perfil não edita ${fora.map((a) => NOME_DA_ABA[a]).join(", ")}.`] } : r;
      }),
    );
  },

  /**
   * O Do Planejamento do Importar Valores (pedido do Adão), passo 1: { simulacao, ano } → as premissas do SIG dessa simulação do
   * Resultado Vendido, lidas pela API da Ferramenta de Planejamento com a chave de API do SIG (Central de Conectividade /
   * Externo; regras do TI, 30/11/2026), analisadas como um arquivo do Importar Valores. Pede a permissão própria (Externo ›
   * Ferramenta de Planejamento); a versão salva ou o cenário marcado recusam antes de chamar a Ferramenta. Cada análise volta
   * com a `origem` (a simulação, o ano, o calculadoEm e o atualizadoEm lidos), que a gravação (POST /premissas/importar)
   * manda de volta para a conferência. Na Auditoria, quem leu, a simulação, o ano, o calculadoEm e o atualizadoEm.
   */
  async analisarResultadosVendidos(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    if (!temPermissao(request, PERMISSAO_DO_PLANEJAMENTO)) return response.status(403).json({ error: "O Do Planejamento, no Importar Valores, pede a permissão Externo › Ferramenta de Planejamento (Central de Conectividade, na tela Perfis)." });
    const b = z.object({ simulacao: z.string().trim().min(1).max(100), ano: z.number().int().min(2000).max(2100) }).safeParse(request.body);
    if (!b.success) return response.status(400).json({ error: "Escolha a simulação e o ano." });
    const u = usuario(request);
    const editaveis = abasDasPremissas(request, response, "editar");
    return responder(response, async () => {
      await cenariosService.exigirImportavel(c, u);
      const { origem, premissas } = await ferramentaPlanejamento.lerResultadoVendido(b.data.simulacao, b.data.ano);
      void auditar({
        usuarioId: request.user!.sub,
        usuarioNome: request.user!.nome,
        acao: "LEITURA_EXTERNA",
        entidade: "cenario",
        entidadeId: c,
        ip: enderecoDe(request),
        userAgent: request.get("user-agent") ?? null,
        metadados: {
          sistema: "Ferramenta de Planejamento",
          api: "rv-premissas-sig",
          origem: "Importar Valores › Do Planejamento (a pré-visualização)",
          simulacao: { id: origem.simulacaoId, nome: origem.simulacaoNome },
          ano: origem.ano,
          calculadoEm: origem.calculadoEm,
          atualizadoEm: origem.atualizadoEm,
        },
      });
      const analises = await cenariosService.analisarResultadosVendidos(c, nomeDoResultadoVendido(origem), premissas.abas ?? [], u);
      return analises.map((r) => {
        const fora = r.abasDasPremissas.filter((a) => !editaveis.includes(a));
        // Quando a Ferramenta calculou os números (a simulação salva): o primeiro aviso.
        const avisos = origem.calculadoEm ? [`Os números são os de quando a simulação foi salva na Ferramenta de Planejamento (${quandoNoBrasil(origem.calculadoEm)}).`, ...r.avisos] : r.avisos;
        return fora.length ? { ...r, origem, avisos, valido: false, erros: [...r.erros, `Seu perfil não edita ${fora.map((a) => NOME_DA_ABA[a]).join(", ")}.`] } : { ...r, origem, avisos };
      });
    });
  },

  /** O Importar Valores, passo 2 (15/10/2026; o usuário confirmou): as mudanças das planilhas analisadas e os investimentos. */
  async importarPremissas(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const investimento = z.object({
      nomeReferencia: z.string().trim().min(1).max(80),
      unidade: z.number().int().min(1).max(4),
      descricao: z.string().trim().min(1).max(200),
      condicaoPagamento: z.string().max(500).nullable(),
      inicio: z.number().int().min(1).max(12),
      valorTotal: z.number().finite().positive(),
      valorPosUso: z.number().finite().min(0),
      vidaUtil: z.number().int().min(1).max(600),
      departamento: departamentoDoInvestimentoSchema,
      // O Centro de Custo (07/12/2026), como a análise devolveu; sem ele, o investimento fica com o que tem.
      centroCusto: centroDoInvestimentoSchema,
    });
    const corpo = z
      .object({
        arquivos: z
          .array(
            z.object({
              arquivo: z.string().min(1).max(400),
              alteracoes: z.array(z.object({ chave: z.string().min(1).max(400), mes: z.number().int().min(1).max(12), valor: z.number().finite().nullable() })).max(200_000),
              justificativas: z.array(z.object({ chave: z.string().min(1).max(400), texto: z.string().max(2000).nullable() })).max(50_000),
              // `nomes` (19/11/2026): com a aba Investimentos, os Nomes de Referência dela (os do usuário que não estão saem).
              investimentos: z
                .object({ novos: z.array(investimento).max(2000), alterados: z.array(investimento.extend({ id: idSchema })).max(2000), nomes: z.array(z.string().max(200)).max(5000).nullable().optional() })
                .optional(),
              // O Quadro de Lotação (09/11/2026): as linhas novas e as alteradas, já conferidas na análise, e (11/11/2026: a aba
              // que substitui as linhas dos departamentos do arquivo) as que saem.
              quadro: z
                .object({
                  novas: z.array(linhaDoQuadroSchema.extend({ meses: z.array(mesDoQuadroImportadoSchema).length(12) })).max(5000),
                  alteradas: z.array(linhaDoQuadroSchema.extend({ id: idSchema, meses: z.array(mesDoQuadroImportadoSchema).length(12) })).max(5000),
                  excluidas: z.array(z.object({ id: idSchema })).max(5000).optional(),
                })
                .optional(),
              // O Do Planejamento do Importar Valores (30/11/2026, regras do TI): a simulação da Ferramenta de Planejamento que a pré-visualização
              // leu; a gravação a confere de novo na Ferramenta, valor a valor.
              origem: origemSchema.optional(),
            }),
          )
          .min(1)
          .max(200),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Dados inválidos." });
    const daFerramenta = corpo.data.arquivos.filter((a): a is typeof a & { origem: OrigemDoResultadoVendido } => !!a.origem);
    if (daFerramenta.length && !temPermissao(request, PERMISSAO_DO_PLANEJAMENTO))
      return response.status(403).json({ error: "O Do Planejamento, no Importar Valores, pede a permissão Externo › Ferramenta de Planejamento (Central de Conectividade, na tela Perfis)." });
    // A Ferramenta só manda valores (sem justificativas, investimentos e Quadro de Lotação).
    if (
      daFerramenta.some(
        (a) =>
          a.justificativas.length ||
          (a.investimentos?.novos.length ?? 0) + (a.investimentos?.alterados.length ?? 0) > 0 ||
          Array.isArray(a.investimentos?.nomes) ||
          (a.quadro?.novas.length ?? 0) + (a.quadro?.alteradas.length ?? 0) + (a.quadro?.excluidas?.length ?? 0) > 0,
      )
    )
      return response.status(400).json({ error: "As premissas da Ferramenta de Planejamento só trazem valores: escolha a simulação de novo em Do Planejamento, no Importar Valores." });
    const editaveis = abasDasPremissas(request, response, "editar");
    const abas = new Set(corpo.data.arquivos.flatMap((a) => [...a.alteracoes, ...a.justificativas].map((x) => abaDaChave(x.chave))));
    if (corpo.data.arquivos.some((a) => (a.investimentos?.novos.length ?? 0) + (a.investimentos?.alterados.length ?? 0) > 0 || Array.isArray(a.investimentos?.nomes))) abas.add("investimentos");
    if (corpo.data.arquivos.some((a) => (a.quadro?.novas.length ?? 0) + (a.quadro?.alteradas.length ?? 0) + (a.quadro?.excluidas?.length ?? 0) > 0)) abas.add("quadro");
    if (abas.has(null)) return response.status(400).json({ error: "Há um Código de linha inválido." });
    const fora = [...abas].filter((a): a is AbaDasPremissas => !!a && !editaveis.includes(a));
    if (fora.length) return response.status(403).json({ error: `Seu perfil não edita ${fora.map((a) => NOME_DA_ABA[a]).join(", ")}.` });
    const u = usuario(request);
    return responder(response, async () => {
      // O Do Planejamento do Importar Valores (30/11/2026, regras do TI): antes de gravar, a simulação de novo na Ferramenta (apagada, 404; salva
      // de novo depois da pré-visualização, 409) e cada valor enviado conferido com o dela (o que não bate recusa, com as linhas).
      const origens: Array<{ arquivo: string; origem: OrigemDoResultadoVendido }> = [];
      const arquivos = corpo.data.arquivos.map(({ origem: _o, ...a }) => a);
      if (daFerramenta.length) await cenariosService.exigirImportavel(c, u);
      for (const [i, a] of corpo.data.arquivos.entries()) {
        if (!a.origem || !a.alteracoes.length) continue;
        const conferida = await ferramentaPlanejamento.conferirAntesDeGravar(a.origem);
        arquivos[i] = { ...arquivos[i], alteracoes: await conferirValoresDaFerramenta(c, a.alteracoes, conferida.origem, conferida.premissas, u) };
        origens.push({ arquivo: a.arquivo, origem: conferida.origem });
      }
      const r = await cenariosService.importarPremissas(c, arquivos, u, origens);
      // Na Auditoria, quem gravou o que veio da Ferramenta de Planejamento, com a simulação, o ano, o calculadoEm e o atualizadoEm.
      for (const { arquivo, origem } of origens) {
        const valores = arquivos.find((a) => a.arquivo === arquivo)?.alteracoes.length ?? 0;
        if (!valores) continue;
        void auditar({
          usuarioId: request.user!.sub,
          usuarioNome: request.user!.nome,
          acao: "IMPORTACAO_EXTERNA",
          entidade: "cenario",
          entidadeId: c,
          ip: enderecoDe(request),
          userAgent: request.get("user-agent") ?? null,
          metadados: {
            sistema: "Ferramenta de Planejamento",
            simulacao: { id: origem.simulacaoId, nome: origem.simulacaoNome },
            ano: origem.ano,
            calculadoEm: origem.calculadoEm,
            atualizadoEm: origem.atualizadoEm,
            valores,
          },
        });
      }
      return r;
    });
  },

  /** Importação, passo 1: o arquivo vai cru no corpo; ?nomeArquivo= e, para importar num cenário, ?cenarioId=. Devolve a prévia. */
  analisar(request: Request, response: Response) {
    const q = z.object({ nomeArquivo: z.string().trim().min(1).max(255), cenarioId: idSchema.optional() }).safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Dados inválidos." });
    if (!Buffer.isBuffer(request.body) || request.body.length === 0) return response.status(400).json({ error: "O arquivo enviado está vazio." });
    return responder(response, () => cenariosService.analisar({ cenarioId: q.data.cenarioId ?? null, nomeArquivo: q.data.nomeArquivo, conteudo: request.body as Buffer }, usuario(request)));
  },

  /** Importação, passo 2 (o usuário confirmou): o hash da prévia e o destino — o cenário ou o nome do novo. */
  importar(request: Request, response: Response) {
    const corpo = z
      .object({
        hash: z.string().regex(/^[0-9a-f]{64}$/),
        nomeArquivo: z.string().trim().min(1).max(255),
        cenarioId: idSchema.nullish(),
        nome: z.string().trim().max(120).nullish(),
        ano: anoSchema.nullish(),
        descricao: descricaoSchema,
        visualizacao: visualizacaoSchema,
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Dados inválidos." });
    const d = corpo.data;
    return responder(response, () =>
      cenariosService.importar({ hash: d.hash, nomeArquivo: d.nomeArquivo, cenarioId: d.cenarioId ?? null, nome: d.nome || null, ano: d.ano ?? null, descricao: d.descricao, visualizacao: d.visualizacao }, usuario(request)),
    );
  },

  resultados(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const visao = visaoSchema.safeParse(request.query.visao ?? 0);
    if (!visao.success) return response.status(400).json({ error: "Visão inválida." });
    return responder(response, () => cenariosService.resultados(c, visao.data as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7, usuario(request)));
  },

  /**
   * Os indicadores do cenário, só os das abas permitidas (14/10/2026). Desde 07/12/2026 (a Reformulação dos Indicadores), as abas
   * dos tipos do Painel de Bordo (Resultados, Performance, Eficiência, Operação e Precificação; ?tipo=, só um) trazem os indicadores
   * dos tipos que o usuário lê; a dos Indicadores Manuais (Resultados, nos sintéticos; Premissas, nos analíticos; ?aba=manuais),
   * os manuais.
   */
  indicadores(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const base = String(response.locals.areaDoCenario ?? "cenarios");
    const tem = (p: string) => request.user!.permissions.includes(`${p}:ler`);
    const tiposDoPainel = TIPOS_DE_INDICADOR.filter((t) => tem(`${base}_painel.${ABA_DO_TIPO[t]}`) && (request.query.tipo === undefined || request.query.tipo === t));
    const doPainel = tiposDoPainel.length > 0;
    const manuais = doPainel || tem(`${base}_${base === "cenarios_analiticos" ? "premissas" : "resultados"}.manuais`);
    // O Acesso às Informações Por Recorte (12/11/2026): a aba Indicadores Manuais (?aba=manuais) ou quem só a lê, recortada.
    const aDosManuais = request.query.aba === "manuais";
    const recortar = aDosManuais || !doPainel;
    return responder(response, async () => {
      // O Período dos cards do Painel de Bordo (?ate=1..12; sem ele, dezembro).
      const ate = z.coerce.number().int().min(1).max(12).catch(12).parse(request.query.ate ?? 12);
      const r = await cenariosService.indicadores(c, usuario(request), recortar, doPainel && !aDosManuais ? tiposDoPainel : undefined, ate);
      return { ...r, indicadores: doPainel ? r.indicadores : r.indicadores.filter((i) => i.classe === "MANUAL" && manuais) };
    });
  },

  /** A visão da DRE para a edição: ?visao=0..6. */
  edicao(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const visao = visaoSchema.safeParse(request.query.visao ?? 0);
    if (!visao.success) return response.status(400).json({ error: "Visão inválida." });
    return responder(response, () => cenariosService.edicao(c, visao.data as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7, usuario(request)));
  },

  /** Valores mensais de contas de uma unidade: { visao: 1..6, alteracoes: [{ linha, mes, valor }] }. */
  gravarValores(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        visao: z.number().int().min(1).max(7),
        alteracoes: z.array(z.object({ linha: z.string().min(1).max(200), mes: z.number().int().min(1).max(12), valor: z.number().finite() })).min(1).max(5000),
        origem: z
          .object({
            tipo: z.enum(["MARCADOS", "VALOR"]),
            modo: z.enum(["PERCENTUAL", "ABSOLUTO", "DIGITADO", "REFERENCIA"]),
            reajuste: z.number().finite().nullable(),
            replicado: z.boolean(),
          })
          .optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Valores inválidos." });
    return responder(response, () => cenariosService.gravarValores(c, corpo.data.visao, corpo.data.alteracoes, usuario(request), corpo.data.origem));
  },

  /** O histórico de reajustes do cenário. */
  reajustes(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.reajustes(c, usuario(request))) : undefined;
  },

  /** A referência pelo resultado realizado: { ano, modo: MES_A_MES | MEDIA, de?, ate? } (as competências fechadas dele). */
  referenciaRealizado(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        ano: anoSchema,
        modo: z.enum(["MES_A_MES", "MEDIA"]).default("MES_A_MES"),
        de: z.number().int().min(1).max(12).optional(),
        ate: z.number().int().min(1).max(12).optional(),
        // Só as Médias de Referência; os doze meses do cenário ficam (11/11/2026).
        manterMeses: z.boolean().optional(),
        // O Quadro de Lotação Vigente (12/11/2026): as linhas da aba Quadro de Lotação pelo QL Realizado mais recente.
        importarQuadro: z.boolean().optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Exercício ou período inválido." });
    const { ano, ...opcoes } = corpo.data;
    return responder(response, () => cenariosService.referenciaRealizado(c, ano, usuario(request), opcoes));
  },

  /** A referência dos sintéticos por cenários e realizados (15/10/2026): uma ou duas partes, sem meses em comum. */
  referenciaComposta(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ partes: z.array(PARTE_DA_REFERENCIA).min(1).max(2) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Referência inválida: escolha uma ou duas, com a origem e os meses de cada uma." });
    return responder(response, () => cenariosService.referenciaComposta(c, corpo.data.partes, usuario(request)));
  },

  /** Incluir Referência (18/12/2026, a tabela das referências dos sintéticos): { parte }, carregada só nos meses dela. */
  incluirReferencia(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ parte: PARTE_DA_REFERENCIA }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Referência inválida: escolha a origem, os meses e o tipo de importação." });
    return responder(response, () => cenariosService.incluirReferencia(c, corpo.data.parte, usuario(request)));
  },

  /** Recarregar a referência da linha (18/12/2026): o índice dela na lista. */
  recarregarReferencia(request: Request, response: Response) {
    const c = id(request, response);
    const indice = Number(request.params.indice);
    if (!c) return;
    if (!Number.isInteger(indice) || indice < 0) return response.status(400).json({ error: "Referência inválida." });
    return responder(response, () => cenariosService.recarregarReferencia(c, indice, usuario(request)));
  },

  /** Excluir a referência da linha (18/12/2026): os valores dos meses dela ficam. */
  excluirReferencia(request: Request, response: Response) {
    const c = id(request, response);
    const indice = Number(request.params.indice);
    if (!c) return;
    if (!Number.isInteger(indice) || indice < 0) return response.status(400).json({ error: "Referência inválida." });
    return responder(response, () => cenariosService.excluirReferencia(c, indice, usuario(request)));
  },

  /** Congelar Versão: trava o cenário. */
  congelarVersao(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.congelarVersao(c, usuario(request))) : undefined;
  },

  /** Reabrir Versão: destrava a versão congelada. */
  reabrirVersao(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.reabrirVersao(c, usuario(request))) : undefined;
  },

  /** Criar Revisão: a cópia da versão congelada numa versão nova, aberta para edição. */
  criarRevisao(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.criarRevisao(c, usuario(request)), 201) : undefined;
  },

  /** As Linhas da DRE do cenário analítico (28/12/2026): as contas das premissas, por Departamento e Grupo, e as bloqueadas. */
  linhasDaDRE(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.linhasDaDRE(c, usuario(request))) : undefined;
  },

  /** Grava as Linhas da DRE: { bloqueadas: códigos das contas desmarcadas }. */
  gravarLinhasDaDRE(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ bloqueadas: z.array(z.string().min(1).max(200)).max(5000) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Contas inválidas." });
    return responder(response, () => cenariosService.gravarLinhasDaDRE(c, corpo.data.bloqueadas, usuario(request)));
  },

  /** O comparativo do cenário: o comparado, as opções e as variações máximas dos totais. */
  comparativo(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.comparativo(c, usuario(request))) : undefined;
  },

  /** Grava o comparativo: { comparadoComId (nulo desliga), limites: { código do total: % ou nulo } }. */
  gravarComparativo(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        comparadoComId: idSchema.nullable(),
        // Nos sintéticos, a variação digitada; nos analíticos (21/11/2026), só o cenário comparado (os Índices de Comparação têm as combinações).
        limites: z.record(z.string(), z.number().finite().min(0, "A variação máxima não pode ser negativa.").max(100000).nullable()).optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Comparativo inválido." });
    return responder(response, () => cenariosService.gravarComparativo(c, corpo.data, usuario(request)));
  },

  /** As realocações das movimentações fora dos padrões (14/10/2026): o grupo de centros de cada conta, ou nulo. */
  gravarRealocacoes(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ decisoes: z.record(z.string().max(300), z.string().trim().min(1).max(200).nullable()) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Realocações inválidas." });
    return responder(response, () => cenariosService.gravarRealocacoes(c, corpo.data.decisoes, usuario(request)));
  },

  /** O Compartilhar do cenário particular (21/11/2026): os usuários convidados e os que se podem convidar. */
  compartilhamento(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.compartilhamento(c, usuario(request))) : undefined;
  },

  /** Convida usuários a ver o cenário particular: { usuarios: [id] }. */
  compartilhar(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ usuarios: z.array(z.string().min(1).max(60)).min(1).max(200) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Escolha os usuários." });
    return responder(response, () => cenariosService.compartilhar(c, corpo.data.usuarios, usuario(request)));
  },

  /** Tira um usuário convidado do cenário. */
  removerCompartilhamento(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const u = z.string().min(1).max(60).safeParse(request.params.usuarioId);
    if (!u.success) return response.status(400).json({ error: "Usuário inválido." });
    return responder(response, () => cenariosService.removerCompartilhamento(c, u.data, usuario(request)));
  },

  /** Os Índices de Comparação do cenário analítico (19/10/2026; 21/11/2026, com as combinações). */
  indices(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.indices(c, usuario(request))) : undefined;
  },

  /** Grava a lista dos Índices de Comparação: { indices: [{ chave?, descricao, observacao?, variacao (%), combinacoes }] }. */
  gravarIndices(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        indices: z
          .array(
            z.object({
              chave: z.string().max(20).nullable().optional(),
              descricao: z.string().trim().min(1, "Toda linha precisa da descrição.").max(120),
              observacao: z.string().max(500).nullable().optional(),
              variacao: z.number().finite().min(0, "A variação máxima não pode ser negativa.").max(100000),
              combinacoes: combinacoesSchema,
            }),
          )
          .max(200),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Índices inválidos." });
    return responder(response, () => cenariosService.gravarIndices(c, corpo.data.indices, usuario(request)));
  },

  // Cadastros por cenário (20/11/2026, etapa 1): as abas Unidades e Centros de Custo das Configurações dos analíticos.
  /** A cópia das unidades do cenário. */
  unidadesDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.unidadesDoCenario(c, usuario(request))) : undefined;
  },

  /** Inclui (POST, 02/12/2026: a Nova Unidade, só no cenário) ou altera (PUT /:unidadeId) uma unidade da cópia: { nome, ordem, ativo }. */
  gravarUnidadeDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const unidade = request.params.unidadeId === undefined ? null : idSchema.safeParse(request.params.unidadeId);
    const corpo = z.object({ nome: z.string().trim().min(1).max(120), ordem: z.number().int().min(0).max(9999).nullable(), ativo: z.boolean() }).safeParse(request.body);
    if ((unidade && !unidade.success) || !corpo.success) return response.status(400).json({ error: "Dados da unidade inválidos." });
    return responder(response, () => cenariosService.gravarUnidadeDoCenario(c, unidade ? unidade.data! : null, corpo.data, usuario(request)));
  },

  /** Exclui uma unidade incluída só no cenário (02/12/2026). */
  excluirUnidadeDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const unidade = idSchema.safeParse(request.params.unidadeId);
    if (!unidade.success) return response.status(400).json({ error: "Unidade inválida." });
    return responder(response, () => cenariosService.excluirUnidadeDoCenario(c, unidade.data, usuario(request)));
  },

  /** A aba Benefícios Padrão (21/11/2026): os benefícios do cenário. */
  beneficiosDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.beneficiosDoCenario(c, usuario(request))) : undefined;
  },

  /** Inclui (POST) ou altera (PUT /:beneficioId) um Benefício Padrão: { nome, descricao, valorMensal }. */
  gravarBeneficioDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const beneficio = request.params.beneficioId === undefined ? null : idSchema.safeParse(request.params.beneficioId);
    const corpo = z
      .object({ nome: z.string().trim().min(1, "Dê um nome ao benefício.").max(120), descricao: z.string().max(500).nullable(), valorMensal: z.number().finite().min(0, "O Valor Mensal não pode ser negativo.").max(1e7) })
      .safeParse(request.body);
    if ((beneficio && !beneficio.success) || !corpo.success) return response.status(400).json({ error: corpo.success ? "Benefício inválido." : (corpo.error.issues[0]?.message ?? "Benefício inválido.") });
    return responder(response, () => cenariosService.gravarBeneficioDoCenario(c, beneficio ? beneficio.data! : null, corpo.data, usuario(request)));
  },

  /** Exclui um Benefício Padrão do cenário. */
  excluirBeneficioDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const beneficio = idSchema.safeParse(request.params.beneficioId);
    if (!beneficio.success) return response.status(400).json({ error: "Benefício inválido." });
    return responder(response, () => cenariosService.excluirBeneficioDoCenario(c, beneficio.data, usuario(request)));
  },

  /** O botão Benefícios da aba Quadro de Lotação: { linhas: [id], meses: [1 a 12], beneficios: [id] }. */
  aplicarBeneficiosNoQuadro(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({ linhas: z.array(idSchema).min(1).max(5000), meses: z.array(z.number().int().min(1).max(12)).min(1).max(12), beneficios: z.array(idSchema).max(100) })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Marque ao menos uma linha e um mês do Quadro de Lotação." });
    return responder(response, () => cenariosService.aplicarBeneficiosNoQuadro(c, corpo.data, usuario(request)));
  },

  /** A aba Regras de Rateio (21/11/2026; 03/12/2026, no modelo das Regras de Rateio unificadas): as regras, as listas do modal e os avisos. */
  regrasDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.regrasDoCenarioAba(c, usuario(request))) : undefined;
  },

  /** Uma regra do cenário para o modal (03/12/2026), no formato da aba dos Cadastros Gerais. */
  regraDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const regra = idSchema.safeParse(request.params.regraId);
    if (!regra.success) return response.status(400).json({ error: "Regra inválida." });
    return responder(response, () => cenariosService.regraDoCenario(c, regra.data, usuario(request)));
  },

  /**
   * Inclui (POST) ou altera (PUT /:regraId) uma regra do cenário (03/12/2026): o corpo do modal da aba dos Cadastros Gerais —
   * { nome, tipo, resultado, vigenciaInicio: "AAAA-MM", vigenciaFim, ativo, parametrico: [{ unidadeId, chave, origemDoVolume }],
   * fixo: [{ unidadeId, percentual, linhas: [{ linhaId, percentual }] }] }. Devolve { id }.
   */
  gravarRegraDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const regra = request.params.regraId === undefined ? null : idSchema.safeParse(request.params.regraId);
    const curto = z.string().max(80).nullish();
    const percentual = z.union([z.number().finite(), z.string().max(30)]).nullish();
    const corpo = z
      .object({
        nome: z.string().max(200).nullish(),
        tipo: curto,
        resultado: curto,
        vigenciaInicio: z.string().max(30).nullish(),
        vigenciaFim: z.string().max(30).nullish(),
        ativo: z.boolean().optional(),
        parametrico: z.array(z.object({ unidadeId: curto, chave: curto, origemDoVolume: curto })).max(100).optional(),
        fixo: z
          .array(z.object({ unidadeId: curto, percentual, linhas: z.array(z.object({ linhaId: curto, percentual })).max(200).optional() }))
          .max(50)
          .optional(),
      })
      .safeParse(request.body);
    if ((regra && !regra.success) || !corpo.success) return response.status(400).json({ error: "Regra inválida: confira o Rótulo, o Tipo, a vigência e os itens." });
    return responder(response, () => cenariosService.gravarRegraDoCenario(c, regra ? regra.data! : null, corpo.data, usuario(request)));
  },

  /** Exclui uma regra do cenário (a em uso por centros do cenário fica). Devolve { id }. */
  excluirRegraDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const regra = idSchema.safeParse(request.params.regraId);
    if (!regra.success) return response.status(400).json({ error: "Regra inválida." });
    return responder(response, () => cenariosService.excluirRegraDoCenario(c, regra.data, usuario(request)));
  },

  /** A cópia dos centros de custo do cenário, com os grupos e as opções. */
  centrosDoCadastroDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.centrosDoCadastroDoCenario(c, usuario(request))) : undefined;
  },

  /** Inclui (POST) ou altera (PUT /:centroId) um centro da cópia; `confirmar`: o grupo que fica sem centros perde os valores. */
  gravarCentroDoCadastroDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const centro = request.params.centroId === undefined ? null : idSchema.safeParse(request.params.centroId);
    const texto = z.string().trim().max(200).nullable();
    const corpo = z
      .object({
        codigoRM: texto,
        coligada: z.number().int().min(0).max(9999).nullable(),
        nomeRM: z.string().trim().min(1).max(200),
        nomeControladoria: texto,
        departamento: texto,
        atribuicao: z.enum(["DIRETA", "INDIRETA"]).nullable(),
        // A Regra de Rateio do centro (03/12/2026): com ela, o balde é o da regra (o do corpo fica de lado).
        balde: z.string().max(40).nullable().optional(),
        regraId: idSchema.nullable().optional(),
        unidadeNegocioId: idSchema.nullable(),
        ativo: z.boolean(),
        confirmar: z.boolean().optional(),
      })
      .safeParse(request.body);
    if ((centro && !centro.success) || !corpo.success) return response.status(400).json({ error: corpo.success ? "Centro de custo inválido." : (corpo.error.issues[0]?.message ?? "Dados do centro inválidos.") });
    const { confirmar, ...dados } = corpo.data;
    return responder(response, () => cenariosService.gravarCentroDoCadastroDoCenario(c, centro ? centro.data! : null, dados, !!confirmar, usuario(request)));
  },

  /** Exclui um centro da cópia (?confirmar=1: o grupo que fica sem centros perde os valores). */
  excluirCentroDoCadastroDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const centro = idSchema.safeParse(request.params.centroId);
    if (!centro.success) return response.status(400).json({ error: "Centro de custo inválido." });
    return responder(response, () => cenariosService.excluirCentroDoCadastroDoCenario(c, centro.data, request.query.confirmar === "1", usuario(request)));
  },

  /** Renomeia um grupo da cópia: { de, para }; os valores vão junto. */
  renomearGrupoDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ de: z.string().min(1).max(200), para: z.string().trim().min(1).max(200) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Dê o nome novo do grupo." });
    return responder(response, () => cenariosService.renomearGrupoDoCenario(c, corpo.data.de, corpo.data.para, usuario(request)));
  },

  /** Trazer Novos dos Cadastros Gerais: as unidades e os centros que surgiram depois da cópia. */
  trazerNovosDosCadastrosDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.trazerNovosDosCadastrosDoCenario(c, usuario(request))) : undefined;
  },

  // Cadastros por cenário (20/11/2026, etapa 2): as abas Departamentos e Redistribuições de Gastos das Configurações.
  /** A cópia dos departamentos do cenário, com as opções. */
  departamentosDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.departamentosDoCenario(c, usuario(request))) : undefined;
  },

  /** Inclui (POST) ou altera (PUT /:departamentoId) um departamento da cópia: { unidadeNegocioId, nome, gruposDRE, ordem, ativo }. */
  gravarDepartamentoDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const departamento = request.params.departamentoId === undefined ? null : idSchema.safeParse(request.params.departamentoId);
    const corpo = z
      .object({
        unidadeNegocioId: idSchema,
        nome: z.string().trim().min(1).max(120),
        gruposDRE: z.array(z.string().min(1).max(20)).max(30),
        ordem: z.number().int().min(0).max(9999).nullable(),
        ativo: z.boolean(),
      })
      .safeParse(request.body);
    if ((departamento && !departamento.success) || !corpo.success) return response.status(400).json({ error: "Dados do departamento inválidos." });
    return responder(response, () => cenariosService.gravarDepartamentoDoCenario(c, departamento ? departamento.data! : null, corpo.data, usuario(request)));
  },

  /** Exclui um departamento da cópia. */
  excluirDepartamentoDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const departamento = idSchema.safeParse(request.params.departamentoId);
    if (!departamento.success) return response.status(400).json({ error: "Departamento inválido." });
    return responder(response, () => cenariosService.excluirDepartamentoDoCenario(c, departamento.data, usuario(request)));
  },

  /** A cópia das redistribuições de gastos do cenário, com as listas do modal. */
  redistribuicoesDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.redistribuicoesDoCenario(c, usuario(request))) : undefined;
  },

  /** Os fornecedores da combinação do modal: ?linhasDREIds=a,b&departamentosIds=c,d (os departamentos da cópia; nenhum, todos). */
  fornecedoresDaRedistribuicaoDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const q = z.object({ linhasDREIds: z.string().min(1).max(10000), departamentosIds: z.string().max(10000).optional() }).safeParse(request.query);
    if (!q.success) return response.status(400).json({ error: "Escolha ao menos uma Conta da DRE." });
    return responder(response, () =>
      cenariosService.fornecedoresDaRedistribuicaoDoCenario(c, idsDaConsulta(q.data.departamentosIds ?? ""), idsDaConsulta(q.data.linhasDREIds), usuario(request)),
    );
  },

  /** Inclui (POST) ou altera (PUT /:redistribuicaoId) uma redistribuição da cópia (os campos do modal do cadastro). */
  gravarRedistribuicaoDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const redistribuicao = request.params.redistribuicaoId === undefined ? null : idSchema.safeParse(request.params.redistribuicaoId);
    const corpo = z
      .object({
        nome: z.string().max(300),
        departamentosIds: z.array(z.string().min(1)).max(200),
        linhasDREIds: z.array(z.string().min(1)).min(1).max(200),
        fornecedores: z.array(z.string().max(300)).max(2000),
        destinos: z.array(z.object({ centroCustoId: z.string().min(1), linhaDREId: z.string().max(100), percentual: z.number() })).max(200),
        vigenciaInicio: z.string().min(1),
        vigenciaFim: z.string().min(1).nullable(),
        descricao: z.string().max(500).nullable(),
        ativo: z.boolean(),
      })
      .safeParse(request.body);
    if ((redistribuicao && !redistribuicao.success) || !corpo.success) return response.status(400).json({ error: "Dados da redistribuição inválidos." });
    return responder(response, () => cenariosService.gravarRedistribuicaoDoCenario(c, redistribuicao ? redistribuicao.data! : null, corpo.data, usuario(request)));
  },

  /** Exclui uma redistribuição da cópia. */
  excluirRedistribuicaoDoCenario(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const redistribuicao = idSchema.safeParse(request.params.redistribuicaoId);
    if (!redistribuicao.success) return response.status(400).json({ error: "Redistribuição inválida." });
    return responder(response, () => cenariosService.excluirRedistribuicaoDoCenario(c, redistribuicao.data, usuario(request)));
  },

  /** Os Índices de Reajuste dos analíticos (11/11/2026; 21/11/2026, com as combinações) e se estão aplicados na DRE. */
  reajustesDasPremissas(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.reajustesDasPremissas(c, usuario(request))) : undefined;
  },

  /** Grava os Índices de Reajuste: { indices: [{ chave?, descricao, observacao?, reajustes: [{ valor (%), mes }], combinacoes }] }. */
  gravarIndicesDosReajustes(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        indices: z
          .array(
            z.object({
              chave: z.string().max(20).nullable().optional(),
              descricao: z.string().trim().min(1, "Toda linha precisa da descrição.").max(120),
              observacao: z.string().max(500).nullable().optional(),
              reajustes: z
                .array(z.object({ valor: z.number().finite().gt(-100, "O Valor (%) precisa ser maior que −100.").max(100000), mes: z.number().int().min(1).max(12) }))
                .min(1, "Todo índice precisa de ao menos um reajuste (o Valor (%) e o Inicia Em).")
                .max(4),
              combinacoes: combinacoesSchema,
            }),
          )
          .max(200),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: corpo.error.issues[0]?.message ?? "Índices inválidos." });
    return responder(response, () => cenariosService.gravarIndicesDosReajustes(c, corpo.data.indices, usuario(request)));
  },

  /** A caixa Aplicar ao Recalcular: { aplicados: true (marcada: o Recalcular aplica os reajustes) | false (desmarcada) }. */
  aplicarReajustes(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ aplicados: z.boolean() }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Marque ou desmarque a caixa Aplicar ao Recalcular." });
    return responder(response, () => cenariosService.aplicarReajustes(c, corpo.data.aplicados, usuario(request)));
  },

  /** As contas acima da variação máxima do comparativo, por visão, com as justificativas. */
  justificativas(request: Request, response: Response) {
    const c = id(request, response);
    return c ? responder(response, () => cenariosService.justificativas(c, usuario(request))) : undefined;
  },

  /** Grava a justificativa: { visao, linha (código), texto } (o texto vazio apaga). */
  gravarJustificativa(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z.object({ visao: visaoSchema, linha: z.string().min(1).max(200), texto: z.string().trim().max(2000) }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Justificativa inválida." });
    return responder(response, () => cenariosService.gravarJustificativa(c, corpo.data, usuario(request)));
  },

  referenciaCenario(request: Request, response: Response) {
    const corpo = z.object({ origemId: z.string().min(1), manterMeses: z.boolean().optional() }).safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ message: "Escolha o cenário de referência." });
    return responder(response, () => cenariosService.referenciaCenario(String(request.params.id), corpo.data.origemId, usuario(request), corpo.data.manterMeses ?? false));
  },

  salvarManual(request: Request, response: Response) {
    const c = id(request, response);
    if (!c) return;
    const corpo = z
      .object({
        nome: z.string().trim().min(1).max(200),
        valores: z.array(z.number().finite().nullable()).length(12),
        // A origem da gravação (16/11/2026: o modal Editar Valor), para o Histórico do cenário.
        origem: z
          .object({ tipo: z.enum(["MARCADOS", "VALOR"]), modo: z.enum(["PERCENTUAL", "ABSOLUTO", "DIGITADO", "REFERENCIA"]), reajuste: z.number().finite().nullable(), replicado: z.boolean() })
          .optional(),
      })
      .safeParse(request.body);
    if (!corpo.success) return response.status(400).json({ error: "Valores inválidos." });
    return responder(response, () => cenariosService.salvarManual(c, corpo.data.nome, corpo.data.valores, usuario(request), corpo.data.origem));
  },
};
