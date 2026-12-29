import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { noExercicioDoAno } from "../../lib/exercicio.js";
import { ESTILO, gerarXlsx, type AbaEscrita, type Celula } from "../../lib/xlsxEscrita.js";
import { FONTES_PLANNIX } from "../importacoes/plannix/fontesPlannix.js";
import { classificacaoDosProdutos } from "../importacoes/plannix/buscasNoPlannix.js";
import type { MarcacaoCenario } from "../../generated/prisma/enums.js";
import { feriadosNacionais } from "../cenarios/calendario.js";
import { calcularCenario, cenarioMarcado, ROTULO_DA_MARCACAO } from "../cenarios/indicadoresDoCenario.js";
import { jornadasDoCenario } from "../cenarios/jornadaDoCenario.js";
import { consultarPlannix, limites, PlannixError, plannixConfigurado } from "../plannix/clientePlannix.js";
import type { TipoDoPlannix } from "../importacoes/plannix/fontesPlannix.js";
import { logger } from "../../utils/logger.js";
import { cardsDoBloco, diasDoMes, metasDosDias, normalizar, totaisPorDia, type BlocoLido, type CardComercial } from "./calculos.js";
import {
  ABAS,
  DIAS_DA_SEMANA,
  INDICADORES_DA_COMPARACAO,
  INDICADORES_DIARIOS,
  INDICADORES_DO_PLANNIX,
  JORNADA_DO_INDICADOR,
  LISTA_DO_PLANNIX,
  MESES,
  NOME_DA_TELA,
  abaDoIndicador,
  abasDaTela,
  anoMesDe,
  dataHoraEmBrasilia,
  diaEmBrasilia,
  ultimoDiaDo,
  type BlocoComercial,
  type CardDaAbaComercial,
  type ChaveDaComparacao,
  type IndicadorDiario,
  type IndicadorDoPlannix,
  type TelaDoAcompanhamento,
} from "./definicoes.js";

const Decimal = Prisma.Decimal;

export class AcompanhamentoError extends Error {
  constructor(
    readonly status: 400 | 404 | 503,
    message: string,
  ) {
    super(message);
  }
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const diaUtc = (ano: number, mes: number, dia: number) => new Date(Date.UTC(ano, mes - 1, dia));
const doMes = (ano: number, mes: number) => ({ gte: diaUtc(ano, mes, 1), lte: diaUtc(ano, mes, ultimoDiaDo(ano, mes)) });

export function validarPeriodo(ano: number, mes: number) {
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) throw new AcompanhamentoError(400, "Digite o exercício com quatro algarismos (2026).");
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new AcompanhamentoError(400, "Escolha a competência (o mês, de 1 a 12).");
}

// ------------------------------------------------------------------------------------------------------------------ Plannix

/** As gravações de um mês, uma de cada vez (a consulta das 4h e a de uma aba aberta podem terminar juntas): a segunda apaga a primeira. */
let filaDeGravacao: Promise<unknown> = Promise.resolve();
function gravarNaVez<T>(fn: () => Promise<T>): Promise<T> {
  const vez = filaDeGravacao.then(fn, fn);
  filaDeGravacao = vez.catch(() => undefined);
  return vez;
}

/**
 * Consulta um mês no Plannix (as quatro rotas das Listas Operacionais, uma de cada vez; com `tipos`, só essas) e grava o total de cada dia de
 * cada indicador (a Matriz, a Filial e o Total de cada rota, e a Montagem), no lugar dos do mês. A rota que falhar deixa os indicadores dela
 * com os valores da consulta anterior e o erro gravado; as outras seguem. Com `semEsperar` (a aba aberta), o limite de consultas do Plannix
 * não espera nem grava o erro: volta com `limite`, e a tela mostra os valores da última consulta.
 */
export async function consultarMesNoPlannix(
  ano: number,
  mes: number,
  opcoes: { tipos?: TipoDoPlannix[]; semEsperar?: boolean } = {},
): Promise<Array<{ indicador: IndicadorDoPlannix; pecas: number; erro?: string; limite?: boolean }>> {
  const prisma = getPrismaClient();
  const anoMes = anoMesDe(ano, mes);
  const parametros = { dataInicial: `${anoMes}-01`, dataFinal: `${anoMes}-${doisDigitos(ultimoDiaDo(ano, mes))}` };
  // O cadastro Produtos do exercício do mês: os produtos sem linha numa lista ficam fora dela, como na importação; a linha dá a unidade.
  const produtos = await classificacaoDosProdutos(ano);
  const resultado: Array<{ indicador: IndicadorDoPlannix; pecas: number; erro?: string; limite?: boolean }> = [];
  const tipos = [...new Set(LISTA_DO_PLANNIX.map((i) => INDICADORES_DO_PLANNIX[i].tipo))].filter((t) => !opcoes.tipos || opcoes.tipos.includes(t));
  for (const tipo of tipos) {
    const fonte = FONTES_PLANNIX[tipo];
    const indicadores = LISTA_DO_PLANNIX.filter((i) => INDICADORES_DO_PLANNIX[i].tipo === tipo);
    try {
      const resposta = await consultarPlannix(fonte.rota, parametros, undefined, { semEsperar: opcoes.semEsperar });
      if (!Array.isArray(resposta)) throw new Error(`O Plannix não devolveu uma lista na rota ${fonte.rota}.`);
      const { linhas } = fonte.separar(resposta, anoMes, produtos);
      const agora = new Date();
      await gravarNaVez(() => prisma.$transaction(
        indicadores.flatMap((indicador) => {
          const porDia = totaisPorDia(indicador, linhas, anoMes);
          return [
            prisma.acompanhamentoDia.deleteMany({ where: { indicador, data: doMes(ano, mes) } }),
            prisma.acompanhamentoDia.createMany({ data: [...porDia].map(([dia, valor]) => ({ indicador, data: diaUtc(ano, mes, dia), valor })) }),
            prisma.acompanhamentoConsulta.upsert({
              where: { indicador_anoMes: { indicador, anoMes } },
              create: { indicador, anoMes, consultadoEm: agora, pecas: linhas.length },
              update: { consultadoEm: agora, pecas: linhas.length, erro: null, erroEm: null },
            }),
          ];
        }),
      ));
      for (const indicador of indicadores) resultado.push({ indicador, pecas: linhas.length });
    } catch (error) {
      const erro = error instanceof Error ? error.message : String(error);
      if (opcoes.semEsperar && error instanceof PlannixError && error.status === 429) {
        for (const indicador of indicadores) resultado.push({ indicador, pecas: 0, erro, limite: true });
        continue;
      }
      for (const indicador of indicadores) {
        await prisma.acompanhamentoConsulta.upsert({
          where: { indicador_anoMes: { indicador, anoMes } },
          create: { indicador, anoMes, erro, erroEm: new Date() },
          update: { erro, erroEm: new Date() },
        });
        resultado.push({ indicador, pecas: 0, erro });
      }
    }
  }
  return resultado;
}

/** Os meses da consulta das 4h: o de ontem (para fechar o dia que terminou) e o de hoje, quando é outro (o dia 1º), em Brasília. */
export function mesesDaConsulta(agora: Date): Array<{ ano: number; mes: number }> {
  const hoje = diaEmBrasilia(agora);
  const ontem = diaEmBrasilia(new Date(agora.getTime() - 24 * 3600_000));
  const meses = [{ ano: ontem.ano, mes: ontem.mes }];
  if (hoje.mes !== ontem.mes || hoje.ano !== ontem.ano) meses.push({ ano: hoje.ano, mes: hoje.mes });
  return meses;
}

/** A consulta de hoje já foi feita: todos os indicadores do mês de hoje consultados depois das 4h de hoje (em Brasília). */
export async function consultaDeHojeFeita(agora: Date): Promise<boolean> {
  const hoje = diaEmBrasilia(agora);
  const quatroHoras = new Date(Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia, 4 + 3));
  const feitas = await getPrismaClient().acompanhamentoConsulta.count({
    where: { anoMes: anoMesDe(hoje.ano, hoje.mes), consultadoEm: { gte: quatroHoras } },
  });
  return feitas >= LISTA_DO_PLANNIX.length;
}

export { plannixConfigurado };

/**
 * A consulta da aba aberta (21/12/2026, pedido do Adão: "Faça a aba consultar ao ser aberta. Caso o limite de consultas seja atingido, a aba
 * deve carregar os valores da última consulta"): a rota da aba (uma chamada: a Matriz, a Filial e o Total juntos) no mês da Competência.
 * - consultada: os valores de agora; recente: a rota foi consultada há menos de 5 minutos (trocar de aba, a Apresentação), sem chamar;
 * - limite: o Plannix recusou (o limite de 2 consultas ao mesmo tempo da BPM, ou o de consultas por minuto), sem esperar; por 125 s, as
 *   outras abas nem chamam;
 * - demorou: a consulta passou de 15 s (a fila do Plannix ocupada): segue, e grava quando terminar;
 * - falhou: o erro fica gravado, como na consulta das 4h; nulo: sem a chave do Plannix ou num mês que não começou.
 * Em todos, a tela mostra os valores gravados (os da última consulta).
 */
export type SituacaoAoAbrir = "consultada" | "recente" | "limite" | "demorou" | "falhou" | null;

export const consultaDaAba = { intervaloMs: 5 * 60_000, esperaMs: 15_000 };
const emAndamento = new Map<string, Promise<Exclude<SituacaoAoAbrir, "recente" | "demorou" | null>>>();
let semChamarAte = 0;

export async function consultarAoAbrir(indicador: IndicadorDoPlannix, ano: number, mes: number): Promise<SituacaoAoAbrir> {
  if (!plannixConfigurado()) return null;
  const hoje = diaEmBrasilia(new Date());
  if (ano * 100 + mes > hoje.ano * 100 + hoje.mes) return null;
  if (Date.now() < semChamarAte) return "limite";
  const tipo = INDICADORES_DO_PLANNIX[indicador].tipo;
  const anoMes = anoMesDe(ano, mes);
  const chave = `${tipo}|${anoMes}`;
  let andamento = emAndamento.get(chave);
  if (!andamento) {
    const ultima = await getPrismaClient().acompanhamentoConsulta.findUnique({
      where: { indicador_anoMes: { indicador, anoMes } },
      select: { consultadoEm: true, erroEm: true },
    });
    if ([ultima?.consultadoEm, ultima?.erroEm].some((d) => d && Date.now() - d.getTime() < consultaDaAba.intervaloMs)) return "recente";
    andamento = emAndamento.get(chave);
    if (!andamento) {
      andamento = consultarMesNoPlannix(ano, mes, { tipos: [tipo], semEsperar: true })
        .then((r) => {
          if (r.some((x) => x.limite)) {
            semChamarAte = Date.now() + limites.esperaDoLimiteDaBpmMs;
            return "limite" as const;
          }
          return r.some((x) => x.erro) ? ("falhou" as const) : ("consultada" as const);
        })
        .catch((error: unknown) => {
          logger("error", "Falha na consulta da aba do Acompanhamento da Operação", { tipo, anoMes, error: error instanceof Error ? error.message : String(error) });
          return "falhou" as const;
        })
        .finally(() => emAndamento.delete(chave));
      emAndamento.set(chave, andamento);
    }
  }
  let relogio: NodeJS.Timeout | undefined;
  const tempo = new Promise<"demorou">((ok) => {
    relogio = setTimeout(() => ok("demorou"), consultaDaAba.esperaMs);
  });
  try {
    return await Promise.race([andamento, tempo]);
  } finally {
    clearTimeout(relogio);
  }
}

/** Uma aba diária aberta: a do Plannix consulta antes (consultarAoAbrir); as pistas, digitadas, não. */
export async function abaDiaria(indicador: IndicadorDiario, ano: number, mes: number): Promise<DiarioDaAba> {
  validarPeriodo(ano, mes);
  const aoAbrir = indicador === "PRODUCAO_PISTAS" ? null : await consultarAoAbrir(indicador, ano, mes);
  return { ...(await diario(indicador, ano, mes)), aoAbrir };
}

// ------------------------------------------------------------------------------------------------------------------ Comercial

/**
 * O Comercial (18/12/2026, pedido do Adão: "Faça uma carga inicial com o valor atual da planilha"): a aba Painel do CONTROLE DAS VENDAS -
 * COMERCIAL de 18/12/2026, 09:41, gravada pela migração 20261218170000_carga_inicial_do_comercial (acompanhamento_comercial, por ano),
 * até a consulta diária ao CRM novo.
 */

// ------------------------------------------------------------------------------------------------------------------ Telas

export type DiarioDaAba = {
  indicador: IndicadorDiario;
  ano: number;
  mes: number;
  dias: Array<number | null>;
  acumulado: number;
  /** A consulta ao Plannix do mês (nula nas pistas, digitadas): quando deu certo e o erro da última que falhou. */
  consulta: { consultadoEm: string | null; erro: string | null; erroEm: string | null } | null;
  /** O dia de hoje em Brasília (aaaa-mm-dd), para a tela destacar. */
  hoje: string;
  /** Os dias úteis do mês (de segunda a sexta, menos os feriados nacionais): os da meta diária da Comparação. */
  uteis: boolean[];
  /** A consulta ao Plannix ao abrir a aba (consultarAoAbrir); nula nas pistas, no Exportar e sem a chave. */
  aoAbrir: SituacaoAoAbrir;
};

export async function diario(indicador: IndicadorDiario, ano: number, mes: number): Promise<DiarioDaAba> {
  validarPeriodo(ano, mes);
  const prisma = getPrismaClient();
  const [linhas, consulta] = await Promise.all([
    prisma.acompanhamentoDia.findMany({ where: { indicador, data: doMes(ano, mes) }, select: { data: true, valor: true } }),
    indicador === "PRODUCAO_PISTAS" ? null : prisma.acompanhamentoConsulta.findUnique({ where: { indicador_anoMes: { indicador, anoMes: anoMesDe(ano, mes) } } }),
  ]);
  const gravados = new Map(linhas.map((l) => [l.data.getUTCDate(), Number(l.valor)]));
  const consultadoAte = consulta?.consultadoEm ? diaEmBrasilia(consulta.consultadoEm) : null;
  const dias = diasDoMes(ano, mes, gravados, indicador === "PRODUCAO_PISTAS" ? null : consultadoAte);
  const h = diaEmBrasilia(new Date());
  return {
    indicador,
    ano,
    mes,
    dias,
    acumulado: linhas.reduce((s, l) => s.plus(l.valor), new Decimal(0)).toNumber(),
    consulta:
      indicador === "PRODUCAO_PISTAS"
        ? null
        : { consultadoEm: consulta?.consultadoEm?.toISOString() ?? null, erro: consulta?.erro ?? null, erroEm: consulta?.erroEm?.toISOString() ?? null },
    hoje: `${h.ano}-${doisDigitos(h.mes)}-${doisDigitos(h.dia)}`,
    uteis: diasUteisDoMes(ano, mes),
    aoAbrir: null,
  };
}

/** Cada dia do mês é útil: de segunda a sexta, menos os feriados nacionais (o calendário das premissas dos cenários). */
export function diasUteisDoMes(ano: number, mes: number): boolean[] {
  const feriados = feriadosNacionais(ano);
  return Array.from({ length: ultimoDiaDo(ano, mes) }, (_, i) => {
    const semana = diaUtc(ano, mes, i + 1).getUTCDay();
    return semana !== 0 && semana !== 6 && !feriados.has(`${doisDigitos(mes)}-${doisDigitos(i + 1)}`);
  });
}

/** O Inserir Dados da aba Produção (Pistas): as pistas concretadas de cada dia do mês; o dia em branco fica sem valor. */
export async function gravarPistas(ano: number, mes: number, dias: Array<{ dia: number; valor: number | null }>, usuarioId: string) {
  validarPeriodo(ano, mes);
  const n = ultimoDiaDo(ano, mes);
  for (const d of dias) {
    if (!Number.isInteger(d.dia) || d.dia < 1 || d.dia > n) throw new AcompanhamentoError(400, `O dia ${d.dia} não existe em ${MESES[mes - 1]}/${ano}.`);
    if (d.valor !== null && (!Number.isFinite(d.valor) || d.valor < 0 || d.valor > 100_000)) throw new AcompanhamentoError(400, `Pistas inválidas no dia ${d.dia}: use um número de 0 a 100.000.`);
  }
  const prisma = getPrismaClient();
  const indicador = "PRODUCAO_PISTAS";
  await prisma.$transaction([
    ...dias.filter((d) => d.valor === null).map((d) => prisma.acompanhamentoDia.deleteMany({ where: { indicador, data: diaUtc(ano, mes, d.dia) } })),
    ...dias
      .filter((d): d is { dia: number; valor: number } => d.valor !== null)
      .map((d) =>
        prisma.acompanhamentoDia.upsert({
          where: { indicador_data: { indicador, data: diaUtc(ano, mes, d.dia) } },
          create: { indicador, data: diaUtc(ano, mes, d.dia), valor: new Decimal(d.valor).toDecimalPlaces(2), atualizadoPorId: usuarioId },
          update: { valor: new Decimal(d.valor).toDecimalPlaces(2), atualizadoPorId: usuarioId },
        }),
      ),
  ]);
  return diario(indicador, ano, mes);
}

/** Um card de uma aba do Comercial: a linha da aba Painel, com o nome na tela, o bloco e a unidade dele. */
export type CardDoComercial = CardComercial & { titulo: string; bloco: BlocoComercial; blocoTitulo: string; unidade: string };
export type ComercialDaAba = {
  ano: number;
  mes: number;
  cards: CardDoComercial[];
  /** A carga: o ano do Período da aba Painel, quando foi gravada e a data do arquivo; nula sem a carga do exercício. */
  leitura: { ano: number; lidoEm: string; arquivoEm: string } | null;
  /** Sem a carga do exercício (ou sem as linhas): o porquê. */
  aviso: string | null;
};

/** Os cards de uma aba do Comercial (18/12/2026: só os totais pedidos), da carga da aba Painel do exercício. */
export async function comercial(definidos: CardDaAbaComercial[], ano: number, mes: number): Promise<ComercialDaAba> {
  validarPeriodo(ano, mes);
  const prisma = getPrismaClient();
  const gravada = await prisma.acompanhamentoComercial.findUnique({ where: { ano } });
  if (!gravada) {
    const anos = (await prisma.acompanhamentoComercial.findMany({ select: { ano: true }, orderBy: { ano: "asc" } })).map((g) => g.ano);
    return {
      ano,
      mes,
      cards: [],
      leitura: null,
      aviso: anos.length
        ? `A carga da aba Painel da planilha CONTROLE DAS VENDAS - COMERCIAL é de ${anos.join(", ")}: o exercício ${ano} não tem os números do Comercial.`
        : "Esta base não tem a carga da aba Painel da planilha CONTROLE DAS VENDAS - COMERCIAL.",
    };
  }
  const lidos = gravada.blocos as unknown as BlocoLido[];
  const receita = lidos.find((b) => b.chave === "RECEITA");
  const cards = definidos.flatMap((def): CardDoComercial[] => {
    const b = lidos.find((x) => x.chave === def.bloco);
    const card = b ? cardsDoBloco(b, mes, receita).find((c) => normalizar(c.nome) === normalizar(def.linha)) : undefined;
    return b && card ? [{ ...card, titulo: def.titulo, bloco: def.bloco, blocoTitulo: b.titulo, unidade: b.unidade }] : [];
  });
  return {
    ano,
    mes,
    cards,
    leitura: { ano: gravada.ano, lidoEm: gravada.lidoEm.toISOString(), arquivoEm: gravada.arquivoEm.toISOString() },
    aviso: cards.length < definidos.length ? `A carga da aba Painel não tem ${definidos.filter((d) => !cards.some((c) => c.titulo === d.titulo)).map((d) => `${d.linha} do bloco ${d.bloco}`).join(", ")}.` : null,
  };
}

// ------------------------------------------------------------------------------------------------------------------ Comparação

/**
 * Os valores de um indicador da Comparação num cenário: o de cada mês e o acumulado do ano até cada mês (nulos sem valor) e, nos indicadores
 * diários (28/12/2026), a meta de cada dia de cada mês (metasDosDias: só nos dias da Jornada do cenário).
 */
export type SerieDaComparacao = { meses: Array<number | null>; acumulados: Array<number | null>; dias?: Array<Array<number | null>> };
export type CenarioDaComparacao = {
  marcacao: MarcacaoCenario;
  rotulo: string;
  cenario: { id: string; nome: string; ano: number };
  indicadores: Partial<Record<ChaveDaComparacao, SerieDaComparacao>>;
};

const finito = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? null : v);

/**
 * A Comparação (18/12/2026): de cada marcação escolhida (a Padrão, ou as da PROVA), o cenário e os indicadores das abas, mês a mês,
 * como o Painel de Bordo de Resultados Empresariais os lê (os do cadastro do exercício do cenário). A marcação sem cenário fica fora.
 */
export async function comparacao(marcacoes: MarcacaoCenario[]): Promise<CenarioDaComparacao[]> {
  const resultado: CenarioDaComparacao[] = [];
  for (const marcacao of [...new Set(marcacoes)].slice(0, 4)) {
    const cenario = await cenarioMarcado(marcacao);
    if (!cenario) continue;
    const calculo = await noExercicioDoAno(cenario.ano, () => calcularCenario(cenario.id));
    const indicadores: Partial<Record<ChaveDaComparacao, SerieDaComparacao>> = {};
    for (const [chave, ref] of Object.entries(INDICADORES_DA_COMPARACAO) as Array<[ChaveDaComparacao, { id: string; nome: string }]>) {
      const i = calculo.indicadores.find((x) => x.indicador.id === ref.id) ?? calculo.indicadores.find((x) => x.indicador.nome === ref.nome);
      if (!i) continue;
      indicadores[chave] = {
        meses: Array.from({ length: 12 }, (_, k) => finito(i.partes[k]?.valor)),
        acumulados: Array.from({ length: 12 }, (_, k) => finito(calculo.acumulado(i, k + 1))),
      };
    }
    // As metas de cada dia (28/12/2026, pedido do Adão): só nos dias da Jornada do cenário (nos sintéticos, os dias úteis do calendário).
    const tipo = (await getPrismaClient().cenario.findUnique({ where: { id: cenario.id }, select: { tipo: true } }))?.tipo ?? "SINTETICO";
    const jornadas = await jornadasDoCenario({ id: cenario.id, ano: cenario.ano, tipo });
    for (const indicador of INDICADORES_DIARIOS) {
      const serie = indicadores[indicador];
      if (!serie) continue;
      const j = JORNADA_DO_INDICADOR[indicador];
      serie.dias = Array.from({ length: 12 }, (_, k) => {
        const ultimo = ultimoDiaDo(cenario.ano, k + 1);
        if ("unidade" in j) return metasDosDias(ultimo, serie.meses[k], jornadas[j.unidade][k]);
        const partes = j.partes.map((p) => {
          const pj = JORNADA_DO_INDICADOR[p];
          return { meta: indicadores[p]?.meses[k] ?? null, dias: "unidade" in pj ? jornadas[pj.unidade][k] : [] };
        });
        return metasDosDias(ultimo, serie.meses[k], [], partes);
      });
    }
    resultado.push({ marcacao, rotulo: ROTULO_DA_MARCACAO[marcacao], cenario: { id: cenario.id, nome: cenario.nome, ano: cenario.ano }, indicadores });
  }
  return resultado;
}

// ------------------------------------------------------------------------------------------------------------------ Exportar

const estiloDaUnidade = (unidade: string, total: boolean) =>
  unidade === "R$" ? (total ? ESTILO.destaqueMoeda : ESTILO.itemMoeda) : unidade === "%" ? (total ? ESTILO.destaquePercentual : ESTILO.itemPercentualDuasCasas) : unidade === "m³" ? (total ? ESTILO.destaqueVolume : ESTILO.itemVolume) : total ? ESTILO.destaqueNumero : ESTILO.itemNumero;

/** O Atingimento com sinal (realizado ÷ comparado − 100%); sem um dos dois, ou com o comparado zero, sem valor. */
export const atingimento = (realizado: number | null, comparado: number | null) =>
  realizado === null || comparado === null || comparado === 0 ? null : realizado / comparado - 1;

/**
 * O Exportar (em Excel) de uma tela: uma aba do arquivo por aba da tela (ou só a aberta, com `aba`). Nas de Produção e Serviços, os
 * dias do mês (o dia da semana e o valor; em branco, o dia sem valor) e o acumulado; nas do Comercial, os cards (a linha, o mês e o
 * acumulado do ano). Com a Comparação Padrão (`comparaCom`), também o cenário: a meta de cada dia útil (a do mês ÷ os dias úteis) e, no
 * Acumulado do Mês, a soma das metas dos dias com valor, nas diárias; o mês e o acumulado, nos totais do Comercial; e o Atingimento.
 */
export async function exportar(tela: TelaDoAcompanhamento, ano: number, mes: number, aba: string | undefined, usuarioNome: string, comparaCom?: MarcacaoCenario) {
  validarPeriodo(ano, mes);
  const escolhidas = abasDaTela(tela).filter(([chave]) => !aba || chave === aba);
  if (!escolhidas.length) throw new AcompanhamentoError(400, "Aba inválida.");
  const periodo = `${MESES[mes - 1]}/${ano}`;
  const geracao = `Gerado em ${dataHoraEmBrasilia(new Date())} por ${usuarioNome} · SIG BPM`;
  const comparado = comparaCom ? ((await comparacao([comparaCom]))[0] ?? null) : null;
  const doCenario = comparado ? `Comparação: ${comparado.rotulo} (${comparado.cenario.nome}, ${comparado.cenario.ano}).` : null;
  const abas: AbaEscrita[] = [];
  for (const [, a] of escolhidas) {
    const titulo: Celula[] = [{ valor: `Acompanhamento da Operação · ${NOME_DA_TELA[tela]} › ${a.nome} · ${periodo}`, estilo: ESTILO.titulo }];
    if (a.tela !== "comercial") {
      const d = await diario(a.indicador, ano, mes);
      const fonte =
        a.indicador === "PRODUCAO_PISTAS"
          ? "Pistas concretadas digitadas no Inserir Dados."
          : d.consulta?.consultadoEm
            ? `Plannix (as consultas das Listas Operacionais): consultado em ${dataHoraEmBrasilia(new Date(d.consulta.consultadoEm))}.`
            : "Plannix: o mês ainda não foi consultado.";
      const rotulo = `${a.nome} (${a.unidade})`;
      const metaDoMes = comparado ? (comparado.indicadores[a.indicador]?.meses[mes - 1] ?? null) : null;
      // A meta de cada dia (28/12/2026): a do mês ÷ os dias da Jornada do cenário, só nos dias dela (SerieDaComparacao.dias).
      const metasDoMes = comparado?.indicadores[a.indicador]?.dias?.[mes - 1] ?? [];
      // A meta do Acumulado do Mês, como na tela (os cards dos Painéis de Bordo: os mesmos períodos): a soma das metas dos dias com valor.
      const metasComValor = d.dias.flatMap((v, i) => (v !== null && metasDoMes[i] !== null && metasDoMes[i] !== undefined ? [metasDoMes[i]!] : []));
      const metaAcumulada = metaDoMes === null ? null : metasComValor.reduce((a, v) => a + v, 0);
      const comMeta = !!comparado;
      const estilo = estiloDaUnidade(a.unidade, false);
      abas.push({
        nome: a.nome,
        larguras: comMeta ? [10, 14, 22, 24, 14] : [10, 14, 22],
        linhaCabecalho: 5,
        linhas: [
          titulo,
          [{ valor: geracao, estilo: ESTILO.informacao }],
          [
            {
              valor: doCenario
                ? `${fonte} ${doCenario} A meta do dia: a do mês ÷ os dias da Jornada do cenário (Premissas; nos cenários sintéticos, os dias úteis: de segunda a sexta, menos os feriados nacionais), só nos dias dela; nos totais, a soma das metas do dia da Matriz e da Filial, na proporção da meta do total. A do Acumulado do Mês, a soma das metas dos dias com valor.`
                : fonte,
              estilo: ESTILO.informacao,
            },
          ],
          [],
          [
            { valor: "Dia", estilo: ESTILO.cabecalho },
            { valor: "Dia da Semana", estilo: ESTILO.cabecalho },
            { valor: rotulo, estilo: ESTILO.cabecalhoDireita },
            ...(comMeta ? [{ valor: `Meta (${comparado!.rotulo})`, estilo: ESTILO.cabecalhoDireita }, { valor: "Atingimento", estilo: ESTILO.cabecalhoDireita }] : []),
          ],
          ...d.dias.map((v, i): Celula[] => {
            const meta = metasDoMes[i] ?? null;
            return [
              { valor: `${doisDigitos(i + 1)}/${doisDigitos(mes)}`, estilo: ESTILO.item },
              { valor: DIAS_DA_SEMANA[diaUtc(ano, mes, i + 1).getUTCDay()], estilo: ESTILO.item },
              { valor: v, estilo },
              ...(comMeta ? [{ valor: meta, estilo }, { valor: atingimento(v, meta), estilo: ESTILO.itemPercentualDuasCasas }] : []),
            ];
          }),
          [
            { valor: "Acumulado do Mês", estilo: ESTILO.destaque },
            { valor: "", estilo: ESTILO.destaque },
            { valor: d.acumulado, estilo: estiloDaUnidade(a.unidade, true) },
            ...(comMeta ? [{ valor: metaAcumulada, estilo: estiloDaUnidade(a.unidade, true) }, { valor: atingimento(d.acumulado, metaAcumulada), estilo: ESTILO.destaquePercentual }] : []),
          ],
        ],
      });
    } else {
      const c = await comercial(a.cards, ano, mes);
      const fonte = c.leitura
        ? `A aba Painel da planilha CONTROLE DAS VENDAS - COMERCIAL (Período ${c.leitura.ano}), salva em ${dataHoraEmBrasilia(new Date(c.leitura.arquivoEm))}.`
        : (c.aviso ?? "");
      const comMeta = !!comparado;
      const linhas: Celula[][] = [titulo, [{ valor: geracao, estilo: ESTILO.informacao }], [{ valor: doCenario ? `${fonte} ${doCenario}` : fonte, estilo: ESTILO.informacao }], []];
      linhas.push([
        { valor: "Indicador", estilo: ESTILO.cabecalho },
        { valor: "Unidade", estilo: ESTILO.cabecalho },
        { valor: periodo, estilo: ESTILO.cabecalhoDireita },
        { valor: `Acumulado até ${MESES[mes - 1]}`, estilo: ESTILO.cabecalhoDireita },
        ...(comMeta
          ? [
              { valor: `${comparado!.rotulo} no Mês`, estilo: ESTILO.cabecalhoDireita },
              { valor: "Atingimento no Mês", estilo: ESTILO.cabecalhoDireita },
              { valor: `${comparado!.rotulo} Acumulado`, estilo: ESTILO.cabecalhoDireita },
              { valor: "Atingimento Acumulado", estilo: ESTILO.cabecalhoDireita },
            ]
          : []),
      ]);
      for (const card of c.cards) {
        const serie = card.comparacao ? comparado?.indicadores[card.comparacao] : undefined;
        const noMes = serie?.meses[mes - 1] ?? null;
        const acumulado = serie?.acumulados[mes - 1] ?? null;
        const estilo = estiloDaUnidade(card.unidade, false);
        linhas.push([
          { valor: `${card.titulo} (${card.nome} de ${card.blocoTitulo})`, estilo: ESTILO.item },
          { valor: card.unidade, estilo: ESTILO.item },
          { valor: card.mes, estilo },
          { valor: card.acumulado, estilo },
          ...(comMeta
            ? [
                { valor: noMes, estilo },
                { valor: atingimento(card.mes, noMes), estilo: ESTILO.itemPercentualDuasCasas },
                { valor: acumulado, estilo },
                { valor: atingimento(card.acumulado, acumulado), estilo: ESTILO.itemPercentualDuasCasas },
              ]
            : []),
        ]);
      }
      abas.push({ nome: a.nome, larguras: comMeta ? [52, 10, 20, 22, 22, 16, 22, 16] : [52, 10, 20, 22], linhas, linhaCabecalho: 5 });
    }
  }
  const nomeArquivo = `Acompanhamento da Operação - ${NOME_DA_TELA[tela]}${aba ? ` - ${ABAS[aba].nome}` : ""} ${ano}-${doisDigitos(mes)}.xlsx`;
  return { conteudo: gerarXlsx(abas, `Acompanhamento da Operação · ${NOME_DA_TELA[tela]}`), nomeArquivo, tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
}

export const nomeDoIndicador = (indicador: IndicadorDiario) => abaDoIndicador(indicador).nome;
