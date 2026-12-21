import { createHash } from "node:crypto";

import { getPrismaClient } from "../../config/prisma.js";
import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { atribuicaoDaLinha } from "../dre/descricaoDeOrigem.js";
import { estrutura as estruturaDRE } from "../dre/dreService.js";
import { linhaSensivel } from "../acesso/recorteDepartamento.js";
import { percentuaisPelasRegras } from "../volumes/vigenciaDosRateios.js";
import { regrasDoCenario } from "./regrasDoCenario.js";
import { alocarCentros, gruposDoCenario, type GrupoDoCenario, type Percentuais } from "./centrosCenario.js";
import { C, calcularPremissas, calcularTabela, CONTAS_PELA_EXPEDICAO, linhasDaTabela, linhasDasPremissas, linhasDoCadastro, porPercentual, VENDAS_DA_UNIDADE, type LinhaDoCadastro, type UnidadePremissa } from "./premissasCenario.js";
import { basesDosProjetos, ondeEstaoOsProjetos } from "./projetosCenario.js";
import { gruposDasMedias, marcadoresDasMedias } from "./maoDeObraDasMedias.js";
import { linhasDoQuadro, quadroDosGrupos } from "./quadroDoCenario.js";

/**
 * As Verificações das Premissas dos cenários analíticos (20/11/2026, pedido do Adão): as inconsistências nos valores digitados ou
 * importados, cada uma ligada à aba dela (a linha ou o centro de custo, quando há), que pedem a correção ou o De Acordo de quem
 * alterou os valores por último (o Histórico). Com alguma pendente, a versão do cenário não se congela.
 *
 * - Matriz, Filial e Serviços: os valores por unidade (receitas, impostos, custos, kg) em meses sem volume, que não geram
 *   resultado; e o volume sem a Receita Bruta Média.
 * - Quadro de Lotação: os colaboradores sem salário (uma por centro de custo, com as funções; 22/11/2026), o salário sem
 *   colaboradores, a linha PJ sem aumento no ano e o salário por colaborador que cai sem mudar os colaboradores.
 * - Centros de Custo: os salários de um tipo de colaborador que não variam quando a quantidade varia (no grupo), o grupo com
 *   colaboradores no Quadro de Lotação e sem Remunerações ou sem Gastos Gerais (GGD, GGI ou GGC) no mês (mesmo dia, pedido do
 *   Adão) e os valores que o rateio do grupo não leva a nenhuma unidade (a chave sem base no mês, a conta sem destino); e,
 *   desde 22/11/2026 (pedido do Adão), o grupo com a mão de obra das médias (as Remunerações e os Encargos do Replicar Médias,
 *   sem o Quadro de Lotação), uma por grupo — no lugar do Quadro de Lotação sem Remunerações dele.
 *
 * O cálculo é puro (`verificar`): recebe os dados do cenário e devolve as verificações, com a assinatura dos valores envolvidos
 * (o De Acordo vale enquanto ela não muda) e onde procurar no Histórico quem os alterou (`responsavelDa`).
 */

export type TipoDeVerificacao =
  | "VALORES_SEM_VOLUME"
  | "VOLUME_SEM_RECEITA"
  | "COLABORADORES_SEM_SALARIO"
  | "SALARIO_SEM_COLABORADORES"
  | "PJ_SEM_AUMENTO"
  | "SALARIO_QUE_CAI"
  | "SALARIOS_SEM_VARIACAO"
  | "QUADRO_SEM_REMUNERACOES"
  | "QUADRO_SEM_GASTOS_GERAIS"
  | "MAO_DE_OBRA_DAS_MEDIAS"
  | "VALORES_FORA_DA_DRE";

export const TITULO_DA_VERIFICACAO: Record<TipoDeVerificacao, string> = {
  VALORES_SEM_VOLUME: "Valores sem Volume",
  VOLUME_SEM_RECEITA: "Volume sem Receita",
  COLABORADORES_SEM_SALARIO: "Colaboradores sem Salário",
  SALARIO_SEM_COLABORADORES: "Salário sem Colaboradores",
  PJ_SEM_AUMENTO: "PJ sem Aumento no Ano",
  SALARIO_QUE_CAI: "Salário que Cai",
  SALARIOS_SEM_VARIACAO: "Salários que Não Variam com os Colaboradores",
  QUADRO_SEM_REMUNERACOES: "Quadro de Lotação sem Remunerações",
  QUADRO_SEM_GASTOS_GERAIS: "Quadro de Lotação sem Gastos Gerais",
  MAO_DE_OBRA_DAS_MEDIAS: "Mão de Obra das Médias",
  VALORES_FORA_DA_DRE: "Valores Fora da DRE",
};

/** As abas das Premissas (as chaves da tela). */
export type AbaDaVerificacao = "1" | "2" | "3" | "quadro" | "centros";
export const ROTULO_DA_ABA: Record<AbaDaVerificacao, string> = { 1: "Matriz", 2: "Filial", 3: "Serviços", quadro: "Quadro de Lotação", centros: "Centros de Custo" };

/** Onde procurar no Histórico quem alterou os valores de uma verificação. */
export type OrigemDaVerificacao =
  | { tipo: "PREMISSAS"; unidade: number; venda: string; chaves: string[] }
  | { tipo: "QUADRO"; linhas: string[] }
  | { tipo: "CENTROS"; grupo: string; contas: string[] };

export type Verificacao = {
  /** A chave estável da verificação (o De Acordo fica nela). */
  chave: string;
  tipo: TipoDeVerificacao;
  aba: AbaDaVerificacao;
  /** O grupo de centros (Quadro de Lotação e Centros de Custo): o recorte e o grupo que a aba abre. */
  grupo: string | null;
  /** A linha ou o centro de custo (o que a aba mostra). */
  alvo: string;
  /** A venda (Global ou Mercantil) nas abas das unidades. */
  venda: string | null;
  descricao: string;
  meses: number[];
  /** O resumo dos valores envolvidos: mudou, o De Acordo deixa de valer. */
  assinatura: string;
  origem: OrigemDaVerificacao;
};

/** Uma linha do Quadro de Lotação do cenário, com o centro, a função e os meses. */
export type LinhaDoQuadroVerificada = {
  id: string;
  vinculo: "CLT" | "PJ" | "APRENDIZ" | "ESTAGIARIO";
  funcao: string;
  unidade: string;
  centroCustoId: string;
  /** O código e o nome do centro (o que a aba mostra; na chave das verificações). */
  centro: string;
  /** Só o nome do centro (22/11/2026, pedido do Adão: a coluna Linha / Centro de Custo mostra só ele). */
  nomeDoCentro: string;
  meses: Array<{ mes: number; colaboradores: number; salario: number }>;
};

export type DadosDasVerificacoes = {
  ano: number;
  est: LinhaEstrutura[];
  linhas: LinhaDoCadastro[];
  premissas: Array<{ unidade: number; venda: string; chave: string; mes: number; valor: number }>;
  grupos: GrupoDoCenario[];
  centros: Array<{ grupo: string; codigo: string; mes: number; valor: number }>;
  percentuais: Percentuais[];
  quadro: LinhaDoQuadroVerificada[];
  /** Os grupos com a mão de obra das médias (22/11/2026, maoDeObraDasMedias.ts). */
  maoDeObraDasMedias?: string[];
};

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
/** Os meses em texto, com as sequências juntas: "Jan a Abr, Jun e Dez". */
export function textoDosMeses(meses: number[]) {
  const ordem = [...new Set(meses)].sort((a, b) => a - b);
  const partes: string[] = [];
  for (let i = 0; i < ordem.length; ) {
    let j = i;
    while (j + 1 < ordem.length && ordem[j + 1] === ordem[j] + 1) j++;
    if (j - i >= 2) partes.push(`${MESES[ordem[i] - 1]} a ${MESES[ordem[j] - 1]}`);
    else partes.push(...ordem.slice(i, j + 1).map((m) => MESES[m - 1]));
    i = j + 1;
  }
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}` : (partes[0] ?? "");
}
const nMeses = (n: number) => `${n} ${n === 1 ? "mês" : "meses"}`;
const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const assinar = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 24);
const quase = (a: number, b: number, tol = 0.005) => Math.abs(a - b) <= tol;
const MESES_DO_ANO = Array.from({ length: 12 }, (_, k) => k + 1);

const VINCULO: Record<LinhaDoQuadroVerificada["vinculo"], string> = { CLT: "CLT", PJ: "PJ", APRENDIZ: "Aprendiz", ESTAGIARIO: "Estagiário" };
const TIPO_NO_GRUPO: Record<LinhaDoQuadroVerificada["vinculo"], string> = { CLT: "CLT", PJ: "PJ", APRENDIZ: "Aprendizes", ESTAGIARIO: "Estagiários" };
/** As chaves de rateio (os baldes que se rateiam), como em centrosCenario. */
const CHAVES_DE_RATEIO: Record<string, string> = { PRODUCAO: "Produção", PROJETO: "Projeto", METALURGIA: "Metalurgia", ARMADURA: "Armadura", ACOMPANHAMENTO: "Acompanhamento", LOGISTICA: "Logística" };

/**
 * As premissas por unidade de uma linha que dependem do volume (as receitas, os impostos, os custos, o kg e o volume por pista);
 * não o volume (a demanda, a expedição, os acompanhamentos, os dias úteis e, nas linhas por percentual, o Volume no Mês).
 */
const dependeDoVolume = (chave: string) => !/^(DEMANDA|VOLUME|EXPEDICAO|ACOMPANHAMENTO|DIAS_UTEIS)(:|$)/.test(chave);

/**
 * Os dados das verificações de um cenário analítico: a estrutura da DRE, as linhas, as premissas, os grupos de centros (a cópia do
 * cenário) e os valores deles, os percentuais dos rateios (como no cálculo: as bases das premissas, a Liberação de Projetos e as
 * regras de rateio do mês) e o Quadro de Lotação.
 */
export async function dadosDasVerificacoes(c: { id: string; ano: number }): Promise<DadosDasVerificacoes> {
  const prisma = getPrismaClient();
  const [est, linhas, gravadas, grupos, centros, projetos, regras, quadro] = await Promise.all([
    estruturaDRE(),
    linhasDoCadastro(),
    prisma.cenarioPremissa.findMany({ where: { cenarioId: c.id }, select: { unidade: true, venda: true, chave: true, mes: true, valor: true } }),
    gruposDoCenario(c.id),
    prisma.cenarioCentro.findMany({ where: { cenarioId: c.id, mes: { gte: 1, lte: 12 } }, select: { grupo: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
    prisma.cenarioIndicador.findMany({ where: ondeEstaoOsProjetos(c.id), select: { indicador: true, mes: true, valor: true } }),
    regrasDoCenario(prisma, c.id),
    prisma.cenarioLotacao.findMany({
      where: { cenarioId: c.id },
      orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
      select: {
        id: true,
        vinculo: true,
        centroCustoId: true,
        funcao: { select: { nome: true } },
        unidadeNegocio: { select: { nome: true } },
        centroCusto: { select: { codigoRM: true, nomeRM: true } },
        meses: { select: { mes: true, colaboradores: true, salarioBruto: true, adicional: true } },
      },
    }),
  ]);
  const { bases } = calcularPremissas(est, linhas, c.ano, gravadas);
  for (const [chave, lista] of basesDosProjetos(projetos)) bases.set(chave, lista);
  // A mão de obra das médias (22/11/2026): os marcadores com a assinatura do Quadro de Lotação de hoje.
  const maoDeObraDasMedias = [...gruposDasMedias(await marcadoresDasMedias(prisma, c.id), quadroDosGrupos(await linhasDoQuadro(prisma, c.id), grupos)).validos];
  return {
    maoDeObraDasMedias,
    ano: c.ano,
    est,
    linhas,
    premissas: gravadas.filter((p) => p.mes >= 1 && p.mes <= 12).map((p) => ({ ...p, valor: Number(p.valor) })),
    grupos,
    centros: centros.map((x) => ({ grupo: x.grupo, codigo: x.linhaDRE.codigo, mes: x.mes, valor: Number(x.valor) })),
    percentuais: percentuaisPelasRegras(regras, c.ano, bases),
    quadro: quadro.map((l) => ({
      id: l.id,
      vinculo: l.vinculo,
      funcao: l.funcao.nome,
      unidade: l.unidadeNegocio.nome,
      centroCustoId: l.centroCustoId,
      centro: [l.centroCusto.codigoRM, l.centroCusto.nomeRM].filter(Boolean).join(" - "),
      nomeDoCentro: l.centroCusto.nomeRM || l.centroCusto.codigoRM || "",
      // O salário pago (o bruto e a insalubridade ou periculosidade), por colaborador.
      meses: l.meses.map((m) => ({ mes: m.mes, colaboradores: Number(m.colaboradores), salario: Number(m.salarioBruto) + Number(m.adicional) })),
    })),
  };
}

/** As verificações de um cenário (puro). */
export function verificar(d: DadosDasVerificacoes): Verificacao[] {
  return [...verificarUnidades(d), ...verificarQuadro(d), ...verificarCentros(d)];
}

function verificarUnidades(d: DadosDasVerificacoes): Verificacao[] {
  const r: Verificacao[] = [];
  // As linhas como as premissas as têm (10/12/2026: num cenário travado desde antes das linhas por percentual, as de antes).
  const linhas = linhasDasPremissas(d.linhas, d.premissas);
  for (const unidade of [1, 2, 3] as UnidadePremissa[]) {
    const estrutura = linhasDaTabela(d.est, linhas, unidade);
    const rotulos = new Map(estrutura.map((e) => [e.chave, e.rotulo]));
    for (const venda of VENDAS_DA_UNIDADE[unidade]) {
      const gravadas = new Map(d.premissas.filter((p) => p.unidade === unidade && p.venda === venda).map((p) => [`${p.chave}|${p.mes}`, p.valor]));
      const { valores } = calcularTabela(d.est, linhas, unidade, d.ano, (chave, mes) => gravadas.get(`${chave}|${mes}`));
      const nomeDaVenda = venda === "MERCANTIL" ? "Mercantil" : "Global";
      for (const l of linhas.filter((x) => x.unidade === unidade)) {
        const nome = `${l.nome} (${l.medida})`;
        const daLinha = estrutura.filter((e) => e.tipo === "PREMISSA" && e.grupo === nome).map((e) => e.chave);
        const volume = MESES_DO_ANO.map((m) => Number(valores.get(`VOLUME:${l.codigo}`)?.[m - 1] ?? 0));
        // A premissa do volume (10/12/2026): nas linhas por percentual, o Volume no Mês; nas demais, a Demanda Diária.
        const doVolume = porPercentual(l) ? `VOLUME:${l.codigo}` : `DEMANDA:${l.codigo}`;
        const preencha = porPercentual(l) ? "Preencha o Volume no Mês" : "Preencha a Demanda Diária (ou a Expedição Diária, no frete e na Variação do Estoque)";
        const alvo = `${nomeDaVenda} · ${nome}`;
        const base = { aba: String(unidade) as AbaDaVerificacao, grupo: null, alvo, venda };
        // Os valores por unidade em meses sem volume: gravados e diferentes de zero, não geram resultado. A Variação do Estoque
        // multiplica o Volume de Estoque (a produção menos a expedição); o frete, a base do frete (30/11/2026: na Matriz e na Filial,
        // só a Expedição Diária gravada; em Serviços, o volume); as demais, o volume produzido.
        const estoque = valores.get(`VOLUME_ESTOQUE:${l.codigo}`);
        const baseDoFrete = valores.get(`VOLUME_FRETE:${l.codigo}`);
        const doFrete = (k: string) => [...CONTAS_PELA_EXPEDICAO].some((c) => k === `RB:${l.codigo}:${c}` || k === `CUSTO:${l.codigo}:${c}`);
        const baseDa = (k: string, m: number) =>
          k === `CUSTO:${l.codigo}:${C.VARIACAO_ESTOQUE}` && estoque ? Number(estoque[m - 1] ?? 0) : doFrete(k) && baseDoFrete ? Number(baseDoFrete[m - 1] ?? 0) : volume[m - 1];
        const semResultado = (k: string, m: number) => (gravadas.get(`${k}|${m}`) ?? 0) !== 0 && quase(baseDa(k, m), 0, 1e-9);
        const porVolume = daLinha.filter(dependeDoVolume);
        const semVolume = MESES_DO_ANO.filter((m) => porVolume.some((k) => semResultado(k, m)));
        if (semVolume.length) {
          const chaves = porVolume.filter((k) => semVolume.some((m) => semResultado(k, m)));
          const nomes = chaves.map((k) => rotulos.get(k) ?? k);
          r.push({
            ...base,
            chave: `VALORES_SEM_VOLUME|${unidade}|${venda}|${l.codigo}`,
            tipo: "VALORES_SEM_VOLUME",
            meses: semVolume,
            descricao: `Sem volume em ${nMeses(semVolume.length)} (${textoDosMeses(semVolume)}), mas com valores em ${nomes.slice(0, 4).join("; ")}${nomes.length > 4 ? ` e mais ${nomes.length - 4}` : ""}: eles não geram resultado. ${preencha} ou tire os valores desses meses.`,
            assinatura: assinar([semVolume, chaves.map((k) => semVolume.map((m) => gravadas.get(`${k}|${m}`) ?? 0))]),
            origem: { tipo: "PREMISSAS", unidade, venda, chaves: [doVolume, ...chaves] },
          });
        }
        // O volume sem a Receita Bruta Média (na linha com receita).
        const receitas = daLinha.filter((k) => k.startsWith(`RB:${l.codigo}:`));
        if (receitas.length) {
          const semReceita = MESES_DO_ANO.filter((m) => volume[m - 1] > 0 && receitas.every((k) => !Number(valores.get(k)?.[m - 1] ?? 0)));
          if (semReceita.length)
            r.push({
              ...base,
              chave: `VOLUME_SEM_RECEITA|${unidade}|${venda}|${l.codigo}`,
              tipo: "VOLUME_SEM_RECEITA",
              meses: semReceita,
              descricao: `Com volume e sem a Receita Bruta Média em ${nMeses(semReceita.length)} (${textoDosMeses(semReceita)}): a produção desses meses não tem receita.`,
              assinatura: assinar([semReceita, semReceita.map((m) => volume[m - 1])]),
              origem: { tipo: "PREMISSAS", unidade, venda, chaves: [doVolume, ...receitas] },
            });
        }
      }
    }
  }
  return r;
}

/** O grupo de cada centro (a cópia do cenário). */
const grupoDosCentros = (grupos: GrupoDoCenario[]) => new Map(grupos.flatMap((g) => g.centros.map((c) => [c.id, g.grupo] as const)));

function verificarQuadro(d: DadosDasVerificacoes): Verificacao[] {
  const r: Verificacao[] = [];
  const doCentro = grupoDosCentros(d.grupos);
  // A chave estável da linha: a unidade, o vínculo, a função e o centro (o id muda na revisão e na importação); repetidas, a ordem.
  const vistas = new Map<string, number>();
  // Os colaboradores sem salário (22/11/2026, pedido do Adão): uma verificação por centro de custo, com as funções dele, e não
  // uma por linha (função).
  const semSalarioDo = new Map<string, Array<{ l: LinhaDoQuadroVerificada; id: string; meses: number[]; valores: number[][] }>>();
  for (const l of d.quadro) {
    const k0 = `${l.unidade}|${l.vinculo}|${l.funcao}|${l.centro}`;
    const n = (vistas.get(k0) ?? 0) + 1;
    vistas.set(k0, n);
    const id = n > 1 ? `${k0}|${n}` : k0;
    const meses = MESES_DO_ANO.map((m) => l.meses.find((x) => x.mes === m) ?? { mes: m, colaboradores: 0, salario: 0 });
    // Na coluna Linha / Centro de Custo, só o nome do centro (22/11/2026, pedido do Adão); a função e o tipo, no começo do texto.
    const base = { aba: "quadro" as const, grupo: doCentro.get(l.centroCustoId) ?? null, alvo: l.nomeDoCentro, venda: null, origem: { tipo: "QUADRO" as const, linhas: [l.id] } };
    const naFuncao = `Cargo ${l.funcao} (${VINCULO[l.vinculo]}): `;
    const valores = meses.map((x) => [x.colaboradores, x.salario]);
    const semSalario = meses.filter((x) => x.colaboradores > 0 && !x.salario).map((x) => x.mes);
    if (semSalario.length) semSalarioDo.set(l.centro, [...(semSalarioDo.get(l.centro) ?? []), { l, id, meses: semSalario, valores }]);
    const semColaboradores = meses.filter((x) => !x.colaboradores && x.salario > 0).map((x) => x.mes);
    if (semColaboradores.length)
      r.push({
        ...base,
        chave: `SALARIO_SEM_COLABORADORES|${id}`,
        tipo: "SALARIO_SEM_COLABORADORES",
        meses: semColaboradores,
        descricao: `${naFuncao}com salário e sem colaboradores em ${nMeses(semColaboradores.length)} (${textoDosMeses(semColaboradores)}): o salário não gera resultado.`,
        assinatura: assinar([semColaboradores, valores]),
      });
    // A linha PJ sem aumento no ano: o salário dos meses com colaboradores nunca passa o do primeiro deles.
    const ativos = meses.filter((x) => x.colaboradores > 0 && x.salario > 0);
    if (l.vinculo === "PJ" && ativos.length >= 2 && Math.max(...ativos.map((x) => x.salario)) <= ativos[0].salario + 0.005)
      r.push({
        ...base,
        chave: `PJ_SEM_AUMENTO|${id}`,
        tipo: "PJ_SEM_AUMENTO",
        meses: ativos.map((x) => x.mes),
        // Sem os valores das remunerações (23/11/2026, pedido do Adão): só a função.
        descricao: `${naFuncao}o salário não aumenta em nenhum dos ${nMeses(ativos.length)} com colaboradores (${textoDosMeses(ativos.map((x) => x.mes))}).`,
        assinatura: assinar([valores]),
      });
    // O salário por colaborador que cai de um mês para o outro, com os mesmos colaboradores.
    const caiEm = meses.filter((x, i) => i > 0 && x.colaboradores > 0 && quase(x.colaboradores, meses[i - 1].colaboradores, 1e-9) && meses[i - 1].salario > 0 && x.salario > 0 && x.salario < meses[i - 1].salario - 0.005).map((x) => x.mes);
    if (caiEm.length)
      r.push({
        ...base,
        chave: `SALARIO_QUE_CAI|${id}`,
        tipo: "SALARIO_QUE_CAI",
        meses: caiEm,
        descricao: `${naFuncao}o salário por colaborador cai, com os mesmos colaboradores, em ${textoDosMeses(caiEm)}.`,
        assinatura: assinar([caiEm, valores]),
      });
  }
  // Uma por centro de custo: os meses em que alguma linha dele tem colaboradores sem salário, e as funções dessas linhas.
  for (const [centro, linhasDoCentro] of semSalarioDo) {
    const lista = [...linhasDoCentro].sort((a, b) => a.id.localeCompare(b.id, "pt-BR"));
    const semSalario = [...new Set(lista.flatMap((x) => x.meses))].sort((a, b) => a - b);
    const funcoes = [...new Set(lista.map((x) => `${x.l.funcao} (${VINCULO[x.l.vinculo]})`))];
    const nomes = `${funcoes.slice(0, 4).join("; ")}${funcoes.length > 4 ? ` e mais ${funcoes.length - 4}` : ""}`;
    r.push({
      aba: "quadro",
      grupo: doCentro.get(lista[0].l.centroCustoId) ?? null,
      alvo: lista[0].l.nomeDoCentro,
      venda: null,
      chave: `COLABORADORES_SEM_SALARIO|${centro}`,
      tipo: "COLABORADORES_SEM_SALARIO",
      meses: semSalario,
      descricao: `Com colaboradores e sem salário em ${nMeses(semSalario.length)} (${textoDosMeses(semSalario)}), ${funcoes.length === 1 ? "no cargo" : `nos ${funcoes.length} cargos`} ${nomes}: as Remunerações e os Encargos do grupo não os contam.`,
      assinatura: assinar([semSalario, lista.map((x) => [x.id, x.valores])]),
      origem: { tipo: "QUADRO", linhas: lista.map((x) => x.l.id) },
    });
  }
  return r;
}

/** As contas de Gastos Gerais dos grupos (diretos, indiretos e comerciais), pela atribuição do cadastro (10/12/2026). */
const ehGastoGeral = (l: { codigo: string; atribuicaoSigla?: string | null }) => ["GGD", "GGI", "GGC"].includes(atribuicaoDaLinha(l));

/** As contas da mão de obra que o Replicar Médias leva direto aos Centros de Custo (as Remunerações e os Encargos e Benefícios). */
const ehDaMaoDeObraDasMedias = (codigo: string) => /\.(MOD|MOI)\.(REMUNERACOES_CLT|REMUNERACOES_PJ|ENCARGOS_E_BENEFICIOS)$/.test(codigo);

function verificarCentros(d: DadosDasVerificacoes): Verificacao[] {
  const daEstrutura = new Map(d.est.map((l) => [l.codigo, l]));
  const r: Verificacao[] = [];
  const dasMedias = new Set(d.maoDeObraDasMedias ?? []);
  for (const g of d.grupos) {
    const ids = new Set(g.centros.map((c) => c.id));
    const linhas = d.quadro.filter((l) => ids.has(l.centroCustoId));
    // A mão de obra das médias (22/11/2026, pedido do Adão): uma por grupo, até o Quadro de Lotação dele mudar (ou o De Acordo).
    if (dasMedias.has(g.grupo)) {
      const daMaoDeObra = d.centros.filter((x) => x.grupo === g.grupo && ehDaMaoDeObraDasMedias(x.codigo)).sort((a, b) => a.codigo.localeCompare(b.codigo) || a.mes - b.mes);
      r.push({
        aba: "centros",
        grupo: g.grupo,
        alvo: g.grupo,
        venda: null,
        chave: `MAO_DE_OBRA_DAS_MEDIAS|${g.grupo}`,
        tipo: "MAO_DE_OBRA_DAS_MEDIAS",
        meses: [...MESES_DO_ANO],
        descricao: "Médias das Remunerações, Encargos e Benefícios replicadas diretamente nos Centros de Custo (sem origem do Quadro de Lotação).",
        assinatura: assinar([daMaoDeObra.map((x) => [x.codigo, x.mes, Math.round(x.valor * 100)])]),
        origem: { tipo: "CENTROS", grupo: g.grupo, contas: [...new Set(daMaoDeObra.map((x) => x.codigo))] },
      });
    }
    // O grupo com colaboradores no Quadro de Lotação e sem Remunerações (a soma dos salários das linhas) ou sem Gastos Gerais no mês.
    if (linhas.length) {
      const colab = MESES_DO_ANO.map((m) => linhas.reduce((s, l) => s + (l.meses.find((x) => x.mes === m)?.colaboradores ?? 0), 0));
      const remuneracoes = MESES_DO_ANO.map((m) => linhas.reduce((s, l) => { const x = l.meses.find((y) => y.mes === m); return s + (x ? x.colaboradores * x.salario : 0); }, 0));
      const gastos = MESES_DO_ANO.map((m) => d.centros.filter((x) => x.grupo === g.grupo && x.mes === m && ehGastoGeral(daEstrutura.get(x.codigo) ?? { codigo: x.codigo })).reduce((s, x) => s + Math.abs(x.valor), 0));
      const comColab = MESES_DO_ANO.filter((m) => colab[m - 1] > 0);
      const semRemuneracoes = comColab.filter((m) => Math.abs(remuneracoes[m - 1]) < 0.01);
      const semGastos = comColab.filter((m) => gastos[m - 1] < 0.01);
      const base = { aba: "centros" as const, grupo: g.grupo, alvo: g.grupo, venda: null };
      // Na mão de obra das médias, as Remunerações não saem do quadro: a verificação dela fica no lugar desta.
      if (semRemuneracoes.length && !dasMedias.has(g.grupo))
        r.push({
          ...base,
          chave: `QUADRO_SEM_REMUNERACOES|${g.grupo}`,
          tipo: "QUADRO_SEM_REMUNERACOES",
          meses: semRemuneracoes,
          descricao: `Com colaboradores no Quadro de Lotação e sem Remunerações em ${nMeses(semRemuneracoes.length)} (${textoDosMeses(semRemuneracoes)}): preencha os salários das linhas do grupo no Quadro de Lotação.`,
          assinatura: assinar([semRemuneracoes, colab]),
          origem: { tipo: "QUADRO", linhas: linhas.map((l) => l.id) },
        });
      if (semGastos.length)
        r.push({
          ...base,
          chave: `QUADRO_SEM_GASTOS_GERAIS|${g.grupo}`,
          tipo: "QUADRO_SEM_GASTOS_GERAIS",
          meses: semGastos,
          descricao: `Com colaboradores no Quadro de Lotação e sem valores nos Gastos Gerais (diretos, indiretos ou comerciais) em ${nMeses(semGastos.length)} (${textoDosMeses(semGastos)}).`,
          assinatura: assinar([semGastos, colab, gastos.map((v) => Math.round(v * 100))]),
          // Quem alterou por último os Gastos Gerais do grupo (as contas dele no grupo da DRE).
          origem: { tipo: "CENTROS", grupo: g.grupo, contas: d.est.filter((l) => l.tipo === "ITEM" && l.grupoSigla === g.grupoDRE && ehGastoGeral(l)).map((l) => l.codigo) },
        });
    }
    // Os salários de um tipo de colaborador que não variam quando a quantidade varia, no grupo (a soma das linhas do Quadro).
    for (const vinculo of ["CLT", "PJ", "APRENDIZ", "ESTAGIARIO"] as const) {
      const doTipo = linhas.filter((l) => l.vinculo === vinculo);
      if (!doTipo.length) continue;
      const colab = MESES_DO_ANO.map((m) => doTipo.reduce((s, l) => s + (l.meses.find((x) => x.mes === m)?.colaboradores ?? 0), 0));
      const salarios = MESES_DO_ANO.map((m) => doTipo.reduce((s, l) => { const x = l.meses.find((y) => y.mes === m); return s + (x ? x.colaboradores * x.salario : 0); }, 0));
      const meses = MESES_DO_ANO.filter((m) => m > 1 && !quase(colab[m - 1], colab[m - 2], 1e-9) && quase(salarios[m - 1], salarios[m - 2], 0.01));
      if (!meses.length) continue;
      r.push({
        chave: `SALARIOS_SEM_VARIACAO|${g.grupo}|${vinculo}`,
        tipo: "SALARIOS_SEM_VARIACAO",
        aba: "centros",
        grupo: g.grupo,
        // Só o nome do centro (22/11/2026); o tipo dos colaboradores está no texto.
        alvo: g.grupo,
        venda: null,
        meses,
        // Os colaboradores de cada mês, sem o valor dos salários (23/11/2026, pedido do Adão).
        descricao: `Os colaboradores ${TIPO_NO_GRUPO[vinculo]} mudam e os salários deles não, em ${textoDosMeses(meses)} (${meses.slice(0, 3).map((m) => `${colab[m - 2].toLocaleString("pt-BR")} → ${colab[m - 1].toLocaleString("pt-BR")} colab.`).join("; ")}${meses.length > 3 ? "…" : ""}): confira as linhas do grupo no Quadro de Lotação.`,
        assinatura: assinar([meses, colab, salarios.map((s) => Math.round(s * 100))]),
        origem: { tipo: "QUADRO", linhas: doTipo.map((l) => l.id) },
      });
    }
  }
  // Os valores que o rateio do grupo não leva a nenhuma unidade (como em alocarCentros): por grupo e conta.
  const porGrupo = new Map(d.grupos.map((g) => [g.grupo, g]));
  const porGrupoEConta = new Map<string, Array<{ grupo: string; codigo: string; mes: number; valor: number }>>();
  for (const x of d.centros) {
    if (!x.valor || x.mes < 1 || x.mes > 12 || !porGrupo.has(x.grupo)) continue;
    const k = `${x.grupo}|${x.codigo}`;
    porGrupoEConta.set(k, [...(porGrupoEConta.get(k) ?? []), x]);
  }
  const descricao = new Map(d.est.map((l) => [l.codigo, l.descricao]));
  // As contas de mão de obra (Mão de Obra Direta e Indireta, as sensíveis): sem o valor no texto (23/11/2026, pedido do Adão).
  const deMaoDeObra = new Set(d.est.filter((l) => linhaSensivel(l)).map((l) => l.codigo));
  for (const [k, valores] of porGrupoEConta) {
    const [grupo, codigo] = [k.slice(0, k.lastIndexOf("|")), k.slice(k.lastIndexOf("|") + 1)];
    const g = porGrupo.get(grupo)!;
    const alocado = Array<number>(12).fill(0);
    for (const lista of alocarCentros(d.est, d.grupos, valores, d.percentuais).values()) lista.forEach((v, i) => (alocado[i] += v));
    const fora = MESES_DO_ANO.map((m) => valores.filter((x) => x.mes === m).reduce((s, x) => s + x.valor, 0) - alocado[m - 1]);
    const meses = MESES_DO_ANO.filter((m) => Math.abs(fora[m - 1]) >= 1);
    if (!meses.length) continue;
    const total = meses.reduce((s, m) => s + fora[m - 1], 0);
    const chaveDoRateio = g.balde && CHAVES_DE_RATEIO[g.balde] ? g.balde : null;
    const semBase = chaveDoRateio ? meses.filter((m) => ![...(d.percentuais[m - 1] ?? new Map())].some(([c, p]) => c.startsWith(`${chaveDoRateio}|`) && p > 0)) : [];
    const motivo = semBase.length
      ? `a chave de rateio ${CHAVES_DE_RATEIO[chaveDoRateio!]} não tem base${semBase.length === meses.length ? "" : ` em ${textoDosMeses(semBase)}`} (aba Rateios)`
      : `o rateio do grupo (${g.destino}) não leva a conta a nenhuma unidade`;
    r.push({
      chave: `VALORES_FORA_DA_DRE|${grupo}|${codigo}`,
      tipo: "VALORES_FORA_DA_DRE",
      aba: "centros",
      grupo,
      // Só o nome do centro (22/11/2026); a conta, no começo do texto.
      alvo: grupo,
      venda: null,
      meses,
      descricao: deMaoDeObra.has(codigo)
        ? `${descricao.get(codigo) ?? codigo}: os valores de ${nMeses(meses.length)} (${textoDosMeses(meses)}) não chegam à DRE: ${motivo}.`
        : `${descricao.get(codigo) ?? codigo}: ${moeda(total)} em ${nMeses(meses.length)} (${textoDosMeses(meses)}) não chegam à DRE: ${motivo}.`,
      assinatura: assinar([meses, meses.map((m) => Math.round(fora[m - 1] * 100))]),
      origem: { tipo: "CENTROS", grupo, contas: [codigo] },
    });
  }
  return r;
}

/** Uma entrada do Histórico (os campos que dizem o que ela alterou). */
export type EntradaDoHistorico = {
  criadoEm: Date;
  usuarioId: string | null;
  usuarioNome: string;
  tipo: string;
  visao: number | null;
  contas: unknown;
  alcance: unknown;
};

/** As cargas do cenário inteiro (a referência, as médias replicadas ou apagadas): alteram todas as premissas e os centros. */
const doCenarioInteiro = (e: EntradaDoHistorico) => (e.tipo === "REFERENCIA" || e.tipo === "MEDIAS") && !Array.isArray(e.contas);
const codigos = (e: EntradaDoHistorico) => (Array.isArray(e.contas) ? (e.contas as Array<{ codigo?: unknown }>).map((c) => String(c?.codigo ?? "")) : []);
const gruposDoAlcance = (e: EntradaDoHistorico) => (Array.isArray(e.alcance) ? (e.alcance as Array<{ g?: unknown }>).flatMap((a) => (typeof a?.g === "string" ? [a.g] : [])) : []);

/** A entrada do Histórico toca os valores da verificação. */
export function tocaAVerificacao(v: Pick<Verificacao, "origem">, e: EntradaDoHistorico) {
  const cs = codigos(e);
  const o = v.origem;
  if (o.tipo === "PREMISSAS") {
    const ks = new Set(o.chaves);
    const prefixo = `P|${o.unidade}|${o.venda}|`;
    return doCenarioInteiro(e) || cs.some((c) => (e.visao === o.unidade && ks.has(c)) || (c.startsWith(prefixo) && ks.has(c.slice(prefixo.length))));
  }
  if (o.tipo === "QUADRO") {
    const ids = new Set(o.linhas.map((id) => `QUADRO|${id}`));
    return (e.tipo === "REFERENCIA" && !Array.isArray(e.contas)) || cs.some((c) => ids.has(c));
  }
  const ks = new Set(o.contas);
  return doCenarioInteiro(e) || cs.some((c) => (ks.has(c) && gruposDoAlcance(e).includes(o.grupo)) || o.contas.some((x) => c === `C|${o.grupo}|${x}`));
}

/** Quem alterou por último os valores da verificação (o Histórico em ordem decrescente); sem ninguém, nulo. */
export function responsavelDa(v: Pick<Verificacao, "origem">, historico: EntradaDoHistorico[]) {
  const e = historico.find((x) => tocaAVerificacao(v, x));
  return e ? { id: e.usuarioId, nome: e.usuarioNome, em: e.criadoEm } : null;
}
