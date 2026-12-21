import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { LINHAS_DE_MONTAGEM } from "../../lib/linhas.js";
import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { atribuicaoDaLinha } from "../dre/descricaoDeOrigem.js";
import { estrutura } from "../dre/dreService.js";
import { diasUteis } from "./calendario.js";
import { alocarCentros, contasDoGrupo, gruposDoCenario, type GrupoDoCenario } from "./centrosCenario.js";
import { baseDasMedias, ehContaDeEncargos, encargosDasMedias, encargosDoGrupo, maosDeObraDoGrupo, VENDAS_DOS_ENCARGOS } from "./encargosCenario.js";
import { gruposDasMedias, marcadoresDasMedias, tirarMarcadores, vendaDaBase } from "./maoDeObraDasMedias.js";
import { VENDA_LOTACAO_APRENDIZ, VENDA_LOTACAO_CLT, VENDA_LOTACAO_ESTAGIARIO, VENDA_LOTACAO_PJ, VENDAS_LOTACAO } from "./lotacaoCenario.js";
import { linhasDoQuadro, quadroDosGrupos, remuneracoesDoQuadro, type QuadroDoGrupo } from "./quadroDoCenario.js";
import { calcularInvestimentosEExtra, contaDoInvestimento } from "./investimentosCenario.js";
import { recalcular, UNIDADES } from "./edicaoCenario.js";
import { fatorNaUnidade, fatorNaVenda, GRUPOS_POR_UNIDADE, paresDaReceita, reajustarPorVenda, receitaLiquidaReajustada, resumoVazio } from "./reajustesCenario.js";
import { fatoresDoCenario, IMPOSTOS_OPERACIONAIS } from "./indicesCenario.js";
import { assinaturaDasRegras, percentuaisPelasRegras } from "../volumes/vigenciaDosRateios.js";
import { regrasDoCenario } from "./regrasDoCenario.js";
import { basesDosProjetos, ondeEstaoOsProjetos } from "./projetosCenario.js";
import { depreciacaoDosGrupos } from "./depreciacaoDosGrupos.js";

type Tx = Prisma.TransactionClient;

/**
 * As premissas dos cenários analíticos (13/10/2026, etapa 2): as tabelas Matriz, Filial e Serviços da tela Premissas e
 * o cálculo da DRE a partir delas. Em Matriz e Filial, uma tabela para a venda Global e outra para a Mercantil; em
 * Serviços, só a Global. Cada tabela tem, mês a mês:
 *
 * - Jornada: os dias úteis (o calendário — segunda a sexta menos os feriados nacionais —, editável);
 * - Produção e Serviços: a demanda diária de cada linha do cadastro Linhas da unidade, na Und. de Medida dela (nas
 *   linhas de "m³ e pistas", as pistas por dia e os m³ por pista: o m³ é o m³/pista × as pistas); o volume do mês é a
 *   demanda × os dias úteis. Na Matriz e na Filial (20/11/2026), também a Expedição Diária (m³), separada da produção: a
 *   Expedição no Mês (sem ela gravada, igual à produção) e o Volume de Estoque no Mês (a produção menos a expedição). Nas
 *   linhas por percentual (10/12/2026: Outros e Estacas, LINHAS_POR_PERCENTUAL), só o Volume no Mês, em %, que se digita;
 * - Receita Operacional: por linha, a receita bruta média de cada conta da ROB (R$ por unidade da linha — o m³, nas
 *   de pistas), os impostos operacionais (%/ROB) e a receita líquida média (calculada);
 * - Custos de Produção / Serviços: por linha, as Matérias Primas, a Mão de Obra Terceirizada (14/10/2026) e os Gastos
 *   Gerais Variáveis (por conta) e o Estoque, em R$ por unidade da linha;
 * - Despesas Variáveis de Venda: por linha, os Gastos Gerais Variáveis da DVV (por conta), em R$ por unidade; as
 *   Comissões (15/10/2026) são um percentual sobre a receita bruta, e a conta das comissões se calcula dele.
 *
 * O valor de cada conta no mês é o volume × o valor unitário (sem ajustes: só as médias e as demandas, 15/10/2026); a
 * Receita Bruta de Frete e o Frete e Descarga (27/11/2026), a Expedição no Mês × o valor unitário; a Variação do Estoque
 * (20/11/2026), o Volume de Estoque × o custo unitário; as comissões, o percentual × a receita bruta da linha; a receita
 * líquida, a bruta × (1 − os impostos). As contas das tabelas somam-se na DRE da unidade (as de Global e Mercantil juntas), com os volumes
 * (produção, pistas, metalurgia, expedição e montagem), e os totais e o Consolidado se calculam pela Estrutura da DRE.
 * As demais contas (mão de obra, gastos gerais diretos e indiretos, depreciação, despesas e o extra-operacional) virão
 * dos centros de custo, dos investimentos e do extra-operacional (as próximas etapas).
 */

export type Venda = "GLOBAL" | "MERCANTIL";
export type UnidadePremissa = 1 | 2 | 3;
export const UNIDADES_PREMISSAS: readonly UnidadePremissa[] = [1, 2, 3];
export const VENDAS_DA_UNIDADE: Record<UnidadePremissa, Venda[]> = { 1: ["GLOBAL", "MERCANTIL"], 2: ["GLOBAL", "MERCANTIL"], 3: ["GLOBAL"] };
export const NOME_DA_UNIDADE: Record<UnidadePremissa, string> = { 1: "Matriz", 2: "Filial", 3: "Serviços" };
export const NOME_DA_VENDA: Record<Venda, string> = { GLOBAL: "Global", MERCANTIL: "Mercantil" };

/** As contas da DRE que as premissas usam. */
export const C = {
  RBPF: "ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO",
  RBF: "ROB.RBF.RECEITA_BRUTA_DE_FRETE",
  RBM: "ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM",
  RBC: "ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR",
  RBDI: "ROB.RBDI.RECEITA_BRUTA_DE_DEVOLUCOES_E_INVENTARIO",
  PRODUCAO_M3: "P.PRODUCAO_DO_PRE_FABRICADO_M",
  PRODUCAO_PISTAS: "P.PRODUCAO_DO_PRE_FABRICADO_PISTAS",
  METALURGIA_KG: "P.PRODUCAO_DA_METALURGIA_KG",
  EXPEDICAO_M3: "S.EXPEDICAO_DO_PRE_FABRICADO_M",
  MONTAGEM_M3: "S.MONTAGEM_DO_PRE_FABRICADO_M",
  ACOMPANHAMENTO_D: "S.ACOMPANHAMENTO_DE_OBRA_D",
  COMISSOES: "DVV.GGV.COMISSOES_DE_REPRESENTANTES_E_TERCEIROS",
  FRETE_E_DESCARGA: "DVV.GGV.FRETE_E_DESCARGA",
  VARIACAO_ESTOQUE: "CPP.E.VARIACAO_DO_ESTOQUE",
} as const;
/**
 * As contas do frete (27/11/2026, pedido do Adão): o total do mês da Receita Bruta de Frete (e da líquida dela, pelos impostos) e
 * do Frete e Descarga é a Expedição no Mês × o valor unitário, e não a produção × ele, como no realizado (a receita de frete da
 * receita prévia sai da lista de expedições, e o Frete e Descarga se rateia pela expedição). O valor unitário é o digitado ou
 * importado; a Média de Referência dele (30/11/2026, pedido do Adão; `divisorDoFrete` em referenciaAnalitico.ts) é por m³
 * expedido na Matriz e na Filial e pela demanda executada da linha em Serviços, e zerada sem elas. Sem expedição, não há frete
 * (30/11/2026, pedido do Adão): na Matriz e na Filial, o frete do mês é só sobre a Expedição Diária gravada (o mês sem ela e a linha
 * sem a Expedição Diária ficam sem frete; a expedição do estoque, nesse mês, segue a produção); em Serviços, sobre o volume (a
 * demanda) da linha (`VOLUME_FRETE`).
 */
export const CONTAS_PELA_EXPEDICAO: ReadonlySet<string> = new Set([C.RBF, C.FRETE_E_DESCARGA]);
/** A receita líquida de cada receita bruta. */
export const LIQUIDA_DA_BRUTA: Record<string, string> = {
  [C.RBPF]: "ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO",
  [C.RBF]: "ROL.RLF.RECEITA_LIQUIDA_DE_FRETE",
  [C.RBM]: "ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM",
  [C.RBC]: "ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR",
  [C.RBDI]: "ROL.RLDI.RECEITA_LIQUIDA_DE_DEVOLUCOES_E_INVENTAR",
};
/** O Frete e Descarga do DVV: em Serviços, só das linhas complementares (24/10/2026). */
const FRETE_DOS_COMPLEMENTARES = C.FRETE_E_DESCARGA;
/**
 * As linhas complementares de Serviços com a receita de frete (20/11/2026, pedido do Adão: a Fundação): a Receita Bruta de
 * Frete, além da complementar, e a Receita Líquida de Frete dela (pelos impostos), com o Frete e Descarga dos complementares.
 */
export const LINHAS_COM_FRETE_EM_SERVICOS = new Set(["FUNDAÇÃO"]);
const PISTAS = "m³ e pistas";
/**
 * As linhas com a demanda de armadura (14/10/2026), em kg por unidade da linha (kg/m³, kg/kg, kg/m²…), e as com a
 * demanda de metalurgia, também em kg por unidade: as que consomem as peças da Metalurgia. A metalurgia das linhas dá o
 * rateio de Metalurgia e a Produção da Metalurgia (kg) da DRE de cada unidade. A Fundação leva armadura (o Aço CA das
 * estacas e dos blocos, 01/12/2026, pedido do Adão), sem metalurgia.
 */
export const LINHAS_COM_ARMADURA = new Set(["ESTRUTURA", "ALVEOLARES", "ESTACAS", "MONTAGEM", "FUNDAÇÃO", "CAPEAMENTO", "METÁLICA"]);
export const LINHAS_COM_METALURGIA = new Set(["ESTRUTURA", "ALVEOLARES", "ESTACAS", "MONTAGEM", "CAPEAMENTO", "METÁLICA"]);
/**
 * As linhas que movimentam o estoque (20/11/2026, pedido do Adão: só as Estacas — produzidas para o estoque e baixadas dele
 * quando expedidas). Na referência realizada, a Variação do Estoque da unidade vai só para elas, por m³ do Volume de Estoque.
 */
export const LINHAS_COM_ESTOQUE = new Set(["ESTACAS"]);

/**
 * As linhas por percentual (10/12/2026, pedido do Adão: Outros, em Serviços, e Estacas, na Filial): sem demanda física — sem a
 * Demanda Diária, as pistas, a expedição, o Volume de Estoque, a armadura e a metalurgia —, só o Volume no Mês, em %, que se
 * digita ou se importa (o percentual alocado no mês a cada obra planejada, somado na linha e na venda: 1,5 = 1,5%), sem relação
 * com a Jornada. As receitas, os impostos, os custos e as despesas seguem por unidade da linha, agora o ponto percentual (R$/%),
 * × o Volume no Mês; o frete e a Variação do Estoque também (não há expedição nem estoque para multiplicar). Nas premissas, a
 * medida delas é "%" (`linhasDoCadastro`), qualquer que seja a do cadastro: as Estacas seguem em "m³ e pistas" no realizado (as
 * listas, os Resultados por Linha), e é esse volume físico que divide o realizado entre as linhas na referência (`medidaFisica`).
 * Sem o volume e o kg das Estacas, a Produção do Pré-Fabricado (m³ e pistas), a Expedição (m³) e a Produção da Metalurgia (kg) da
 * Filial ficam só com os Alveolares, e as bases da Produção, da Armadura e da Metalurgia também (os rateios entre as unidades,
 * quando a regra é pela base, e entre as linhas, na aba Linhas dos Resultados).
 *
 * Os cenários travados (congelados ou marcados) com as premissas de antes delas (`CHAVES_DE_ANTES`) ficam como estão e se
 * calculam como antes (`linhasDasPremissas`), até ficarem editáveis: ao reabrir a versão ou tirar a marcação, e nas cópias para um
 * cenário aberto (Criar Revisão, Copiar e a Referência), as premissas se convertem (`converterPremissasDeAntes`), sem mudar o valor
 * em R$ de nenhuma conta, e a DRE fica pendente de recálculo.
 */
export const LINHAS_POR_PERCENTUAL: ReadonlySet<string> = new Set(["OUTROS", "ESTACAS"]);
/** A medida das linhas por percentual nas premissas. */
export const PERCENTUAL = "%";
/** A linha é por percentual (o Volume no Mês em %, digitado)? */
export const porPercentual = (l: Pick<LinhaDoCadastro, "porPercentual">) => l.porPercentual === true;
/** A linha tem a armadura e a metalurgia: as das listas, fora das linhas por percentual (10/12/2026, pedido do Adão: sem as Estacas). */
export const temArmadura = (l: Pick<LinhaDoCadastro, "codigo" | "porPercentual">) => LINHAS_COM_ARMADURA.has(l.codigo) && !porPercentual(l);
export const temMetalurgia = (l: Pick<LinhaDoCadastro, "codigo" | "porPercentual">) => LINHAS_COM_METALURGIA.has(l.codigo) && !porPercentual(l);

/**
 * Uma linha de produto ou de obra do cadastro Linhas, na unidade dela. `porPercentual` (10/12/2026): a linha por percentual, com a
 * medida "%"; `medidaFisica`, a Und. de Medida do cadastro, quando as premissas usam outra (as Estacas, em "m³ e pistas" no
 * realizado).
 */
export type LinhaDoCadastro = { codigo: string; nome: string; unidade: UnidadePremissa; medida: string; medidaFisica?: string; porPercentual?: boolean };

/**
 * As linhas das premissas: as ativas do cadastro. A Metalúrgica saiu delas como linha de apoio (14/10/2026; antes, por um
 * conjunto fixo no código) e, desde 26/10/2026, está inativa no cadastro: a metalurgia é apoio pelo centro METALURGIA, e a
 * que as linhas consomem é a Metalúrgica (Interno) Unit. delas. As linhas por percentual (10/12/2026) ficam com a medida "%".
 */
export async function linhasDoCadastro(): Promise<LinhaDoCadastro[]> {
  const linhas = await getPrismaClient().linha.findMany({ where: { ativo: true, tipo: { in: ["PRODUTO", "OBRA"] } }, orderBy: { ordem: "asc" }, include: { unidadeNegocio: { select: { codigo: true } } } });
  return linhas
    .filter((l) => UNIDADES_PREMISSAS.includes(l.unidadeNegocio?.codigo as UnidadePremissa))
    .map((l) => {
      const medida = l.unidadeMedida || "und";
      const doCadastro = { codigo: l.codigo, nome: l.nome, unidade: l.unidadeNegocio!.codigo as UnidadePremissa, medida };
      if (!LINHAS_POR_PERCENTUAL.has(l.codigo)) return doCadastro;
      return { ...doCadastro, medida: PERCENTUAL, porPercentual: true, ...(medida !== PERCENTUAL ? { medidaFisica: medida } : {}) };
    });
}

/**
 * As premissas de antes das linhas por percentual (10/12/2026), por linha: em Outros, a Demanda Diária; nas Estacas, a Demanda
 * Diária, o Volume por Pista e a Expedição Diária. O cenário com alguma delas numa linha tem as premissas de antes nela.
 */
export const CHAVES_DE_ANTES: Readonly<Record<string, readonly string[]>> = { OUTROS: ["DEMANDA"], ESTACAS: ["DEMANDA", "M3_PISTA", "EXPEDICAO"] };
const UNIDADE_DA_LINHA_POR_PERCENTUAL: Readonly<Record<string, number>> = { OUTROS: 3, ESTACAS: 2 };
/** As linhas por percentual com as premissas de antes ("unidade|código"). */
export function linhasDeAntes(gravadas: ReadonlyArray<{ unidade: number; chave: string }>) {
  const r = new Set<string>();
  for (const p of gravadas) {
    const [tipo, codigo] = p.chave.split(":");
    if (codigo && UNIDADE_DA_LINHA_POR_PERCENTUAL[codigo] === p.unidade && CHAVES_DE_ANTES[codigo]?.includes(tipo)) r.add(`${p.unidade}|${codigo}`);
  }
  return r;
}

/**
 * As linhas como as premissas gravadas as têm (10/12/2026): a linha por percentual com as premissas de antes (um cenário travado
 * desde antes delas) volta a ser a de antes — a medida do cadastro, a demanda diária, as pistas, a expedição, a armadura e a
 * metalurgia —, e o cenário se calcula como antes, sem mudar nada.
 */
export function linhasDasPremissas(linhas: LinhaDoCadastro[], gravadas: ReadonlyArray<{ unidade: number; chave: string }>): LinhaDoCadastro[] {
  const deAntes = linhasDeAntes(gravadas);
  if (!deAntes.size) return linhas;
  return linhas.map((l) => (porPercentual(l) && deAntes.has(`${l.unidade}|${l.codigo}`) ? { ...l, medida: l.medidaFisica ?? l.medida, porPercentual: false } : l));
}

type PremissaGravada = { unidade: number; venda: string; chave: string; mes: number; valor: Prisma.Decimal };
/** As contas das Estacas pela base do frete e pelo Volume de Estoque, nas premissas de antes. */
const DO_FRETE_DAS_ESTACAS = new Set([`RB:ESTACAS:${C.RBF}`, `CUSTO:ESTACAS:${C.FRETE_E_DESCARGA}`]);
const DO_ESTOQUE_DAS_ESTACAS = `CUSTO:ESTACAS:${C.VARIACAO_ESTOQUE}`;

/**
 * A conversão das premissas de antes das linhas por percentual (10/12/2026; a mesma da migração 20261210120000), sem mudar o valor em
 * R$ de nenhuma conta:
 *
 * - Outros: o Volume no Mês de cada mês é a Demanda Diária × os dias úteis (os da Jornada gravada; sem ela, os do calendário); os
 *   valores por unidade e a Média de Referência deles ficam (eram por unidade do volume);
 * - Estacas: o mês com produção, frete ou estoque fica com o Volume no Mês 100%, e cada valor por unidade passa a ser o valor do mês
 *   da conta ÷ 100 (o valor por m³ × a base dele ÷ 100: a produção — as pistas por dia × os dias úteis × o m³ por pista —, a Expedição
 *   Diária gravada × os dias úteis no frete, a produção menos ela na Variação do Estoque); a Média de Referência dos valores por m³
 *   sai, e a armadura e a metalurgia também (as Estacas não as têm mais); os impostos e as comissões (% da receita bruta) ficam;
 * - saem a Demanda Diária de Outros e a Demanda Diária, o Volume por Pista e a Expedição Diária das Estacas.
 *
 * Devolve as premissas (as outras, como estão), as que saem, as novas e as linhas convertidas ("unidade|código").
 */
export function converterPremissasDeAntes<T extends PremissaGravada>(ps: T[], ano: number) {
  const linhas = linhasDeAntes(ps);
  if (!linhas.size) return { premissas: ps, removidas: [] as T[], novas: [] as T[], linhas: [] as string[] };
  const k = (u: number, v: string, chave: string, mes: number) => `${u}|${v}|${chave}|${mes}`;
  const porChave = new Map(ps.map((p) => [k(p.unidade, p.venda, p.chave, p.mes), p]));
  const zero = new Prisma.Decimal(0);
  const dias = (u: number, v: string, mes: number) => porChave.get(k(u, v, "DIAS_UTEIS", mes))?.valor ?? new Prisma.Decimal(diasUteis(ano, mes));
  const removidas = new Set<T>();
  const novas = new Map<string, T>();
  const nova = (modelo: T, chave: string, mes: number, valor: Prisma.Decimal) => {
    const x = { ...modelo, chave, mes, valor };
    novas.set(k(x.unidade, x.venda, chave, mes), x);
    const antes = porChave.get(k(x.unidade, x.venda, chave, mes));
    if (antes) removidas.add(antes);
  };
  if (linhas.has("3|OUTROS"))
    for (const p of ps.filter((x) => x.unidade === 3 && x.chave === "DEMANDA:OUTROS")) {
      removidas.add(p);
      if (p.mes >= 1 && p.mes <= 12) nova(p, "VOLUME:OUTROS", p.mes, p.valor.mul(dias(3, p.venda, p.mes)));
    }
  if (linhas.has("2|ESTACAS")) {
    const dasEstacas = ps.filter((x) => x.unidade === 2 && x.chave.includes(":ESTACAS"));
    const bases = new Map<string, { producao: Prisma.Decimal; frete: Prisma.Decimal; estoque: Prisma.Decimal }>();
    for (const modelo of new Map(dasEstacas.map((p) => [p.venda, p])).values())
      for (let mes = 1; mes <= 12; mes++) {
        const d = dias(2, modelo.venda, mes);
        const ler = (chave: string) => porChave.get(k(2, modelo.venda, chave, mes))?.valor;
        const producao = (ler("DEMANDA:ESTACAS") ?? zero).mul(d).mul(ler("M3_PISTA:ESTACAS") ?? zero);
        const expedicao = ler("EXPEDICAO:ESTACAS");
        const b = { producao, frete: expedicao ? expedicao.mul(d) : zero, estoque: expedicao ? producao.sub(expedicao.mul(d)) : zero };
        bases.set(`${modelo.venda}|${mes}`, b);
        if (!b.producao.isZero() || !b.frete.isZero() || !b.estoque.isZero()) nova(modelo, "VOLUME:ESTACAS", mes, new Prisma.Decimal(100));
      }
    for (const p of dasEstacas) {
      const tipo = p.chave.split(":")[0];
      if (CHAVES_DE_ANTES.ESTACAS.includes(tipo) || tipo === "ARMADURA" || tipo === "METALURGIA") removidas.add(p);
      else if (tipo === "RB" || tipo === "CUSTO") {
        removidas.add(p);
        const b = bases.get(`${p.venda}|${p.mes}`);
        if (p.mes >= 1 && p.mes <= 12 && b) {
          const base = DO_FRETE_DAS_ESTACAS.has(p.chave) ? b.frete : p.chave === DO_ESTOQUE_DAS_ESTACAS ? b.estoque : b.producao;
          nova(p, p.chave, p.mes, p.valor.mul(base).div(100));
        }
      }
    }
  }
  const novasLista = [...novas.values()];
  return { premissas: [...ps.filter((p) => !removidas.has(p)), ...novasLista], removidas: [...removidas], novas: novasLista, linhas: [...linhas] };
}

/**
 * Converte as premissas de antes das linhas por percentual de um cenário analítico (10/12/2026; converterPremissasDeAntes): ao ficar
 * editável (Reabrir Versão, sem a marcação) e nas cópias para um cenário aberto (Criar Revisão, Copiar). A justificativa da Demanda
 * Diária de Outros vai para o Volume no Mês, e a DRE fica pendente de recálculo (os volumes físicos e os rateios mudam nele). Devolve
 * as linhas convertidas ("unidade|código"; nenhuma, sem as premissas de antes).
 */
export async function converterPremissasDoCenario(tx: Tx, cenarioId: string): Promise<string[]> {
  const c = await tx.cenario.findUnique({ where: { id: cenarioId }, select: { ano: true, tipo: true } });
  if (!c || c.tipo !== "ANALITICO") return [];
  const ps = await tx.cenarioPremissa.findMany({
    where: { cenarioId, OR: [{ unidade: 3, chave: { contains: ":OUTROS" } }, { unidade: 2, chave: { contains: ":ESTACAS" } }, { unidade: { in: [2, 3] }, chave: "DIAS_UTEIS" }] },
  });
  const r = converterPremissasDeAntes(ps, c.ano);
  if (!r.linhas.length) return [];
  for (let i = 0; i < r.removidas.length; i += 200)
    await tx.cenarioPremissa.deleteMany({ where: { cenarioId, OR: r.removidas.slice(i, i + 200).map(({ unidade, venda, chave, mes }) => ({ unidade, venda, chave, mes })) } });
  for (let i = 0; i < r.novas.length; i += 500) await tx.cenarioPremissa.createMany({ data: r.novas.slice(i, i + 500) });
  const justificativas = await tx.cenarioPremissaJustificativa.findMany({ where: { cenarioId, chave: { startsWith: "P|3|", endsWith: "|DEMANDA:OUTROS" } } });
  for (const j of justificativas) {
    const chave = j.chave.replace(/\|DEMANDA:OUTROS$/, "|VOLUME:OUTROS");
    if (!(await tx.cenarioPremissaJustificativa.findUnique({ where: { cenarioId_chave: { cenarioId, chave } } })))
      await tx.cenarioPremissaJustificativa.update({ where: { cenarioId_chave: { cenarioId, chave: j.chave } }, data: { chave } });
  }
  await alteradoSemRecalcular(tx, cenarioId, "premissas", false);
  return r.linhas;
}

/**
 * Os volumes de uma linha nos doze meses (07/12/2026, a aba Linhas dos Resultados dos analíticos): a produção (ou a demanda), as pistas,
 * a expedição, a metalurgia e a armadura consumidas, os acompanhamentos (Serviços) e o destino dela (Matriz, Filial, Montagem ou
 * Complementar): as bases das Regras de Rateio entre as linhas.
 */
export type VolumesDaLinha = {
  destino: string;
  medida: string;
  volume: number[];
  pistas: number[] | null;
  expedicao: number[];
  metalurgia: number[];
  armadura: number[];
  acompanhamentos: number[] | null;
};

/** Uma linha da tabela: uma premissa (digitada) ou um cálculo. */
export type LinhaPremissa = {
  chave: string;
  secao: string;
  /** A linha de produto ou de obra da premissa (o subtítulo na tabela); nula na Jornada e no Resultado. */
  grupo: string | null;
  rotulo: string;
  und: string;
  tipo: "PREMISSA" | "CALCULO";
  casas: number;
};

/** As contas de custo e de DVV de uma linha: as da unidade (em Serviços, as da CSM ou da CSC, pela natureza da linha). */
export function contasDaLinha(est: LinhaEstrutura[], l: LinhaDoCadastro) {
  // As contas da unidade com a atribuição dada, no grupo da DRE (10/12/2026: a atribuição do cadastro, que muda pela Estrutura da DRE).
  const daUnidade = (grupo: string, atribuicao: string) =>
    est.filter((x) => x.tipo === "ITEM" && x.unidades.includes(l.unidade) && x.codigo.split(".")[0] === grupo && x.codigo.split(".").length >= 3 && atribuicaoDaLinha(x) === atribuicao);
  const custo = l.unidade === 3 ? (LINHAS_DE_MONTAGEM.has(l.codigo) ? "CSM" : "CSC") : "CPP";
  return {
    // As devoluções e os inventários (14/10/2026), como receita unitária (negativa) nas linhas da Matriz e da Filial.
    // Em Serviços, a de montagem ou a complementar; na Fundação, também a de frete (20/11/2026).
    receitas:
      l.unidade === 3
        ? LINHAS_DE_MONTAGEM.has(l.codigo)
          ? [C.RBM]
          : [C.RBC, ...(LINHAS_COM_FRETE_EM_SERVICOS.has(l.codigo) ? [C.RBF] : [])]
        : [C.RBPF, C.RBF, C.RBDI],
    // A mão de obra terceirizada (14/10/2026) é custo unitário da linha: a de produção na Matriz e na Filial, a de
    // serviços em Serviços (não vem dos centros de custo). Desde 15/10/2026, antes das matérias primas.
    custos: [...daUnidade(custo, "MOT"), ...daUnidade(custo, "MP"), ...daUnidade(custo, "GGV"), ...daUnidade(custo, "E")],
    // Em Serviços, o Frete e Descarga é só dos complementares (24/10/2026): as linhas de montagem não o têm.
    dvv: daUnidade("DVV", "GGV").filter((x) => !(custo === "CSM" && x.codigo === FRETE_DOS_COMPLEMENTARES)),
  };
}

const pistas = (l: LinhaDoCadastro) => l.medida === PISTAS;
/**
 * As linhas com a Expedição Diária (20/11/2026, pedido do Adão): as de m³ (e de pistas) da Matriz e da Filial, para separar a
 * demanda de produção da de expedição. O Volume de Estoque do mês é a produção menos a expedição, e a Expedição Diária gravada é a
 * base do frete (CONTAS_PELA_EXPEDICAO, 27/11/2026; sem ela gravada no mês, sem frete, 30/11/2026).
 */
const comExpedicao = (l: LinhaDoCadastro) => l.unidade !== 3 && (l.medida === "m³" || pistas(l));
/** A unidade dos valores da linha: o m³ nas de pistas; a da linha nas demais. */
const undDoValor = (l: LinhaDoCadastro) => (pistas(l) ? "m³" : l.medida);
/** O nome da linha de produto ou de obra nas tabelas (o subtítulo; desde 11/12/2026, o grupo da tela agrupada por linha). */
export const nomeDaLinha = (l: LinhaDoCadastro) => `${l.nome} (${l.medida})`;
/** O destino dos rateios de uma linha: a unidade dela (em Serviços, a Montagem ou a Complementar, pela natureza). */
const destinoDaLinha = (l: LinhaDoCadastro) => (l.unidade === 1 ? "MATRIZ" : l.unidade === 2 ? "FILIAL" : LINHAS_DE_MONTAGEM.has(l.codigo) ? "MONTAGEM" : "COMPLEMENTAR");

/** As linhas de uma tabela (unidade e venda), na ordem da tela. */
export function linhasDaTabela(est: LinhaEstrutura[], linhas: LinhaDoCadastro[], unidade: UnidadePremissa): LinhaPremissa[] {
  const daUnidade = linhas.filter((l) => l.unidade === unidade);
  const descricao = new Map(est.map((x) => [x.codigo, x.descricao]));
  const r: LinhaPremissa[] = [];
  const add = (secao: string, grupo: string | null, chave: string, rotulo: string, und: string, tipo: LinhaPremissa["tipo"] = "PREMISSA", casas = 2) =>
    r.push({ chave, secao, grupo, rotulo, und, tipo, casas });
  add("JORNADA", null, "DIAS_UTEIS", "Dias Úteis", "dia", "PREMISSA", 0);
  for (const l of daUnidade) {
    const g = nomeDaLinha(l);
    // As linhas por percentual (10/12/2026): só o Volume no Mês, em %, que se digita (sem a Demanda Diária × os dias úteis).
    if (porPercentual(l)) add("PRODUÇÃO E SERVIÇOS", g, `VOLUME:${l.codigo}`, "Volume no Mês", PERCENTUAL);
    else if (pistas(l)) {
      add("PRODUÇÃO E SERVIÇOS", g, `DEMANDA:${l.codigo}`, "Demanda Diária", "pistas/dia");
      add("PRODUÇÃO E SERVIÇOS", g, `M3_PISTA:${l.codigo}`, "Volume por Pista", "m³/pista");
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME_PISTAS:${l.codigo}`, "Pistas no Mês", "pistas", "CALCULO");
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME:${l.codigo}`, "Volume no Mês", "m³", "CALCULO");
    } else {
      add("PRODUÇÃO E SERVIÇOS", g, `DEMANDA:${l.codigo}`, "Demanda Diária", `${l.medida}/dia`);
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME:${l.codigo}`, "Volume no Mês", l.medida, "CALCULO");
    }
    // A expedição (20/11/2026, pedido do Adão), separada da produção: a Expedição Diária em m³ e, calculados, a Expedição no
    // Mês e o Volume de Estoque no Mês (a produção menos a expedição), a base da Variação do Estoque.
    if (comExpedicao(l)) {
      add("PRODUÇÃO E SERVIÇOS", g, `EXPEDICAO:${l.codigo}`, "Expedição Diária", "m³/dia");
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME_EXPEDICAO:${l.codigo}`, "Expedição no Mês", "m³", "CALCULO");
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME_ESTOQUE:${l.codigo}`, "Volume de Estoque no Mês", "m³", "CALCULO");
    }
    // As bases dos rateios de armadura e de metalurgia (14/10/2026), em kg por unidade da linha (o volume × a demanda); as linhas
    // por percentual não as têm (10/12/2026).
    if (temArmadura(l)) {
      add("PRODUÇÃO E SERVIÇOS", g, `ARMADURA:${l.codigo}`, "Armadura (Interno) Unit.", `kg/${undDoValor(l)}`);
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME_ARMADURA:${l.codigo}`, "Armadura (Interno) no Mês", "kg", "CALCULO");
    }
    if (temMetalurgia(l)) {
      add("PRODUÇÃO E SERVIÇOS", g, `METALURGIA:${l.codigo}`, "Metalúrgica (Interno) Unit.", `kg/${undDoValor(l)}`);
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME_METALURGIA:${l.codigo}`, "Metalúrgica (Interno) no Mês", "kg", "CALCULO");
    }
    if (l.unidade === 3) {
      add("PRODUÇÃO E SERVIÇOS", g, `ACOMPANHAMENTO:${l.codigo}`, "Acompanhamentos por Dia", "acomp./dia");
      add("PRODUÇÃO E SERVIÇOS", g, `VOLUME_ACOMPANHAMENTO:${l.codigo}`, "Acompanhamentos no Mês", "acomp.", "CALCULO");
    }
  }
  for (const l of daUnidade) {
    const g = nomeDaLinha(l);
    const u = undDoValor(l);
    for (const c of contasDaLinha(est, l).receitas) add("RECEITA OPERACIONAL", g, `RB:${l.codigo}:${c}`, `Receita Bruta Média: ${descricao.get(c)?.replace(/^Receita Bruta (d[eoa]s? )?/i, "") ?? c}`, `R$/${u}`);
    add("RECEITA OPERACIONAL", g, `IMPOSTOS:${l.codigo}`, "Impostos Operacionais", "%/ROB");
    add("RECEITA OPERACIONAL", g, `RL:${l.codigo}`, "Receita Líquida Média", `R$/${u}`, "CALCULO");
  }
  const secaoCustos = unidade === 3 ? "CUSTOS DE SERVIÇOS" : "CUSTOS DE PRODUÇÃO";
  for (const l of daUnidade) {
    const g = nomeDaLinha(l);
    for (const c of contasDaLinha(est, l).custos) add(secaoCustos, g, `CUSTO:${l.codigo}:${c.codigo}`, `${rotuloAtribuicao(c)}: ${c.descricao}`, `R$/${undDoValor(l)}`);
  }
  for (const l of daUnidade) {
    const g = nomeDaLinha(l);
    for (const c of contasDaLinha(est, l).dvv) {
      // As comissões (15/10/2026): o percentual sobre a receita bruta, e a conta calculada dele (a receita bruta média × %).
      const comissoes = c.codigo === C.COMISSOES;
      if (comissoes) add("DESPESAS VARIÁVEIS DE VENDA", g, `COMISSOES:${l.codigo}`, "Comissões", "%/ROB");
      add("DESPESAS VARIÁVEIS DE VENDA", g, `CUSTO:${l.codigo}:${c.codigo}`, `GGV: ${c.descricao}`, `R$/${undDoValor(l)}`, comissoes ? "CALCULO" : "PREMISSA");
    }
  }
  for (const [chave, rotulo] of RESULTADOS) add("RESULTADO DAS PREMISSAS", null, chave, rotulo, "R$", "CALCULO");
  return r;
}

// Pela atribuição do cadastro (10/12/2026).
const rotuloAtribuicao = (l: { codigo: string; atribuicaoSigla?: string | null }) => ({ MP: "MP", MOT: "MOT", GGV: "GGV", E: "Estoque" })[atribuicaoDaLinha(l)] ?? "";

/** O resultado da tabela em R$, mês a mês (o que ela leva para a DRE), pelos prefixos das contas. */
const RESULTADOS: Array<[string, string]> = [
  ["RESULTADO:ROB", "Receita Bruta"],
  ["RESULTADO:ROL", "Receita Líquida"],
  ["RESULTADO:MP", "Matérias Primas"],
  ["RESULTADO:MOT", "Mão de Obra Terceirizada"],
  ["RESULTADO:GGV", "Gastos Gerais Variáveis"],
  ["RESULTADO:E", "Estoque"],
  ["RESULTADO:DVV", "Despesas Variáveis de Venda"],
];
// O grupo de cada conta no resultado da tabela (10/12/2026: pela atribuição do cadastro).
const resultadoDaConta = (l: { codigo: string; atribuicaoSigla?: string | null }) => {
  const codigo = l.codigo;
  if (codigo.startsWith("ROB.")) return "RESULTADO:ROB";
  if (codigo.startsWith("ROL.")) return "RESULTADO:ROL";
  if (codigo.startsWith("DVV.")) return "RESULTADO:DVV";
  const a = codigo.split(".").length >= 3 ? atribuicaoDaLinha(l) : "";
  return ({ MP: "RESULTADO:MP", MOT: "RESULTADO:MOT", GGV: "RESULTADO:GGV", E: "RESULTADO:E" } as Record<string, string>)[a] ?? null;
};

/**
 * O Resultado das Premissas de cada linha de produto ou de obra (11/12/2026, pedido do Adão: a tela agrupa as premissas por linha),
 * em R$: as contas que a linha leva para a DRE (`porLinha`, de calcularTabela), pelos mesmos prefixos do resultado da tabela — as
 * linhas somadas dão o dele. Só a tela as mostra (as chaves "RESULTADO:ROB:<linha>"…, na seção RESULTADO DAS PREMISSAS, com a linha
 * no grupo); o Exportar Premissas e as Verificações seguem com linhasDaTabela.
 */
export function resultadosDasLinhas(linhas: LinhaDoCadastro[], unidade: UnidadePremissa, porLinha: Map<string, Map<string, number[]>>, est: LinhaEstrutura[] = []) {
  const r: LinhaPremissa[] = [];
  const valores = new Map<string, number[]>();
  // A conta pela atribuição do cadastro, como no resultado da tabela (base teste 3600).
  const daEstrutura = new Map(est.map((x) => [x.codigo, x]));
  for (const l of linhas.filter((x) => x.unidade === unidade)) {
    for (const [chave, rotulo] of RESULTADOS) {
      r.push({ chave: `${chave}:${l.codigo}`, secao: "RESULTADO DAS PREMISSAS", grupo: nomeDaLinha(l), rotulo, und: "R$", tipo: "CALCULO", casas: 2 });
      valores.set(`${chave}:${l.codigo}`, Array<number>(12).fill(0));
    }
    for (const [codigo, lista] of porLinha.get(l.codigo) ?? []) {
      const res = resultadoDaConta(daEstrutura.get(codigo) ?? { codigo });
      if (res) lista.forEach((v, k) => (valores.get(`${res}:${l.codigo}`)![k] += v));
    }
  }
  return { linhas: r, valores };
}

/** Lê uma premissa gravada (o mês 0 é a Média de Referência); sem valor gravado, undefined. */
export type Leitor = (chave: string, mes: number) => number | undefined;

/**
 * O cálculo de uma tabela: os valores de cada linha mês a mês (a premissa — a gravada ou o padrão — ou o cálculo), a
 * Média de Referência (a gravada; nos cálculos, a conta sobre as médias), as contas da DRE que ela gera e as bases dos
 * rateios dos centros de custo ("CHAVE|DESTINO": Produção pelo m³ produzido; Metalurgia e Armadura pelo kg das linhas — o
 * volume × a demanda por unidade; Acompanhamento pelos acompanhamentos de Serviços). A base do rateio de Projeto é a
 * Liberação de Projetos dos Indicadores Manuais (projetosCenario.ts), e não sai das tabelas; a venda não muda o cálculo.
 */
export function calcularTabela(est: LinhaEstrutura[], linhas: LinhaDoCadastro[], unidade: UnidadePremissa, ano: number, ler: Leitor, _venda: Venda = "GLOBAL") {
  const daUnidade = linhas.filter((l) => l.unidade === unidade);
  const meses = Array.from({ length: 12 }, (_, k) => k + 1);
  const valores = new Map<string, Array<number | null>>();
  const referencia = new Map<string, number | null>();
  const dre = new Map<string, number[]>();
  const bases = new Map<string, number[]>();
  const acumular = (m: Map<string, number[]>, chave: string, mes: number, v: number) => {
    if (!v) return;
    const lista = m.get(chave) ?? Array<number>(12).fill(0);
    lista[mes - 1] += v;
    m.set(chave, lista);
  };
  const somar = (codigo: string, mes: number, v: number) => acumular(dre, codigo, mes, v);
  const base = (chave: string, destino: string, mes: number, v: number) => acumular(bases, `${chave}|${destino}`, mes, v);
  const premissa = (chave: string, padrao: (mes: number) => number = () => 0) => {
    const lista = meses.map((m) => ler(chave, m) ?? padrao(m));
    valores.set(chave, lista);
    referencia.set(chave, ler(chave, 0) ?? null);
    return lista;
  };
  const dias = premissa("DIAS_UTEIS", (m) => diasUteis(ano, m));
  // Os valores e as bases de cada linha (07/12/2026, pedido do Adão: a aba Linhas dos Resultados dos analíticos, linhasDoCenario.ts): o que
  // as premissas dão a cada linha, antes de somar na unidade.
  const porLinha = new Map<string, Map<string, number[]>>();
  const volumesDaLinha = new Map<string, VolumesDaLinha>();
  for (const l of daUnidade) {
    const daLinha = new Map<string, number[]>();
    porLinha.set(l.codigo, daLinha);
    const somarNaLinha = (codigo: string, mes: number, v: number) => {
      somar(codigo, mes, v);
      acumular(daLinha, codigo, mes, v);
    };
    let volume: number[];
    // As linhas por percentual (10/12/2026): o Volume no Mês (%) é a premissa; as demais, a demanda diária × os dias úteis.
    if (porPercentual(l)) volume = premissa(`VOLUME:${l.codigo}`);
    else if (pistas(l)) {
      const demanda = premissa(`DEMANDA:${l.codigo}`);
      const porPista = premissa(`M3_PISTA:${l.codigo}`);
      const qtd = demanda.map((d, k) => d * dias[k]);
      valores.set(`VOLUME_PISTAS:${l.codigo}`, qtd);
      volume = qtd.map((p, k) => p * porPista[k]);
      meses.forEach((m) => somarNaLinha(C.PRODUCAO_PISTAS, m, qtd[m - 1]));
    } else {
      volume = premissa(`DEMANDA:${l.codigo}`).map((d, k) => d * dias[k]);
    }
    valores.set(`VOLUME:${l.codigo}`, volume);
    // A expedição (20/11/2026): a Expedição Diária × os dias úteis; sem ela gravada no mês, a expedição é a produção (como antes),
    // e o Volume de Estoque (a produção menos a expedição) fica zero.
    let expedicao = volume;
    let estoque: number[] | null = null;
    // A base do frete (30/11/2026, pedido do Adão: "quando não há expedição, não deve haver receita e custo de frete"): na Matriz e na
    // Filial, só a Expedição Diária gravada × os dias úteis — o mês sem ela não tem frete (o estoque segue com a produção, acima) —, e
    // a linha sem a Expedição Diária não tem frete; em Serviços e nas linhas por percentual (10/12/2026: as Estacas, sem expedição),
    // o volume (a demanda) da linha.
    let baseDoFrete = l.unidade === 3 || porPercentual(l) ? volume : Array<number>(12).fill(0);
    if (comExpedicao(l)) {
      const k = `EXPEDICAO:${l.codigo}`;
      const diaria = premissa(k, (m) => (dias[m - 1] ? volume[m - 1] / dias[m - 1] : 0));
      expedicao = meses.map((m) => (ler(k, m) === undefined ? volume[m - 1] : diaria[m - 1] * dias[m - 1]));
      baseDoFrete = meses.map((m) => (ler(k, m) === undefined ? 0 : diaria[m - 1] * dias[m - 1]));
      estoque = volume.map((v, i) => v - expedicao[i]);
      valores.set(`VOLUME_EXPEDICAO:${l.codigo}`, expedicao);
      valores.set(`VOLUME_ESTOQUE:${l.codigo}`, estoque);
    }
    valores.set(`VOLUME_FRETE:${l.codigo}`, baseDoFrete);
    // A armadura e a metalurgia: o volume × o kg por unidade da linha (14/10/2026; antes, a armadura por dia útil).
    const armadura = temArmadura(l) ? premissa(`ARMADURA:${l.codigo}`).map((a, k) => a * volume[k]) : Array<number>(12).fill(0);
    if (temArmadura(l)) valores.set(`VOLUME_ARMADURA:${l.codigo}`, armadura);
    const metalurgia = temMetalurgia(l) ? premissa(`METALURGIA:${l.codigo}`).map((a, k) => a * volume[k]) : Array<number>(12).fill(0);
    if (temMetalurgia(l)) valores.set(`VOLUME_METALURGIA:${l.codigo}`, metalurgia);
    const acompanhamentos = l.unidade === 3 ? premissa(`ACOMPANHAMENTO:${l.codigo}`).map((a, k) => a * dias[k]) : null;
    if (acompanhamentos) valores.set(`VOLUME_ACOMPANHAMENTO:${l.codigo}`, acompanhamentos);
    const destino = destinoDaLinha(l);
    volumesDaLinha.set(l.codigo, {
      destino,
      medida: l.medida,
      volume,
      pistas: valores.get(`VOLUME_PISTAS:${l.codigo}`)?.map((x) => x ?? 0) ?? null,
      expedicao,
      metalurgia,
      armadura,
      acompanhamentos,
    });
    // Os volumes da DRE: a produção (m³) e a expedição (a da Expedição Diária, 20/11/2026; antes, igual à produção) nas
    // fábricas, a metalurgia consumida pelas linhas da unidade, a montagem e os acompanhamentos em Serviços. E as bases dos
    // rateios dos centros de custo.
    for (const m of meses) {
      const v = volume[m - 1];
      if (l.unidade !== 3 && (l.medida === "m³" || pistas(l))) {
        somarNaLinha(C.PRODUCAO_M3, m, v);
        somarNaLinha(C.EXPEDICAO_M3, m, expedicao[m - 1]);
        base("PRODUCAO", destino, m, v);
        // A base da Logística (21/12/2026, base teste 3600): a expedição da linha (a Expedição no Mês).
        base("LOGISTICA", destino, m, expedicao[m - 1]);
        // A base do rateio de Projeto é a Liberação de Projetos dos Indicadores Manuais (projetosCenario.ts).
      } else if (l.unidade === 3 && l.codigo === "MONTAGEM") somarNaLinha(C.MONTAGEM_M3, m, v);
      somarNaLinha(C.METALURGIA_KG, m, metalurgia[m - 1]);
      base("METALURGIA", destino, m, metalurgia[m - 1]);
      base("ARMADURA", destino, m, armadura[m - 1]);
      if (acompanhamentos) {
        somarNaLinha(C.ACOMPANHAMENTO_D, m, acompanhamentos[m - 1]);
        base("ACOMPANHAMENTO", destino, m, acompanhamentos[m - 1]);
      }
    }
    const contas = contasDaLinha(est, l);
    const impostos = premissa(`IMPOSTOS:${l.codigo}`);
    const liquida = Array<number>(12).fill(0);
    let liquidaRef: number | null = null;
    // A receita bruta média da linha (todas as contas, com as devoluções) e a receita bruta do mês, a base das comissões.
    const brutaMedia = Array<number>(12).fill(0);
    const brutaDoMes = Array<number>(12).fill(0);
    let brutaRef: number | null = null;
    for (const c of contas.receitas) {
      const unitario = premissa(`RB:${l.codigo}:${c}`);
      // O frete (27/11/2026, pedido do Adão) × a base do frete (a Expedição Diária gravada × os dias úteis; em Serviços, o volume);
      // as demais receitas, × o volume produzido.
      const baseDaReceita = CONTAS_PELA_EXPEDICAO.has(c) ? baseDoFrete : volume;
      for (const m of meses) {
        const bruta = baseDaReceita[m - 1] * unitario[m - 1];
        brutaDoMes[m - 1] += bruta;
        somarNaLinha(c, m, bruta);
        somarNaLinha(LIQUIDA_DA_BRUTA[c], m, bruta * (1 - impostos[m - 1] / 100));
        liquida[m - 1] += unitario[m - 1] * (1 - impostos[m - 1] / 100);
        brutaMedia[m - 1] += unitario[m - 1];
      }
      const rb = referencia.get(`RB:${l.codigo}:${c}`);
      if (rb !== null && rb !== undefined) brutaRef = (brutaRef ?? 0) + rb;
      if (rb !== null && rb !== undefined) liquidaRef = (liquidaRef ?? 0) + rb * (1 - (referencia.get(`IMPOSTOS:${l.codigo}`) ?? 0) / 100);
    }
    valores.set(`RL:${l.codigo}`, liquida);
    referencia.set(`RL:${l.codigo}`, liquidaRef);
    for (const c of [...contas.custos, ...contas.dvv]) {
      const k = `CUSTO:${l.codigo}:${c.codigo}`;
      if (c.codigo === C.COMISSOES) {
        // As comissões: o percentual × a receita bruta da linha no mês (com o frete pela expedição, 27/11/2026); na tela, por
        // unidade, a receita bruta média × o percentual (o unitário não muda). A conta gravada antes fica de fora.
        const pct = premissa(`COMISSOES:${l.codigo}`);
        const comissao = brutaDoMes.map((b, i) => (b * pct[i]) / 100);
        valores.set(k, brutaMedia.map((b, i) => (b * pct[i]) / 100));
        const pctRef = referencia.get(`COMISSOES:${l.codigo}`);
        referencia.set(k, pctRef !== null && pctRef !== undefined && brutaRef !== null ? (brutaRef * pctRef) / 100 : null);
        for (const m of meses) somarNaLinha(c.codigo, m, comissao[m - 1]);
        continue;
      }
      const unitario = premissa(k);
      // A Variação do Estoque (20/11/2026, pedido do Adão): o custo unitário × o Volume de Estoque (a produção menos a
      // expedição; nas linhas por percentual, sem estoque, o Volume no Mês, 10/12/2026); o Frete e Descarga (27/11/2026), × a base do
      // frete; as demais contas, × o volume produzido.
      const baseDoCusto = c.codigo === C.VARIACAO_ESTOQUE && estoque ? estoque : CONTAS_PELA_EXPEDICAO.has(c.codigo) ? baseDoFrete : volume;
      for (const m of meses) somarNaLinha(c.codigo, m, baseDoCusto[m - 1] * unitario[m - 1]);
    }
  }
  // O resultado da tabela em R$.
  for (const [chave] of RESULTADOS) valores.set(chave, Array<number>(12).fill(0));
  const daEstrutura = new Map(est.map((x) => [x.codigo, x]));
  for (const [codigo, lista] of dre) {
    const r = resultadoDaConta(daEstrutura.get(codigo) ?? { codigo });
    if (r) lista.forEach((v, k) => (valores.get(r)![k]! += v));
  }
  return { valores, referencia, dre, bases, porLinha, volumesDaLinha };
}

/**
 * As premissas do cenário inteiro (13/10/2026): por unidade e conta da DRE ("u|código"), os doze meses das tabelas (as de
 * Global e Mercantil somadas) e as bases dos rateios ("CHAVE|DESTINO"), somadas em todas as tabelas. As linhas por percentual com as
 * premissas de antes (um cenário travado desde antes delas, 10/12/2026) se calculam como antes (`linhasDasPremissas`).
 */
export function calcularPremissas(est: LinhaEstrutura[], doCadastro: LinhaDoCadastro[], ano: number, gravadas: Array<{ unidade: number; venda: string; chave: string; mes: number; valor: unknown }>) {
  const linhas = linhasDasPremissas(doCadastro, gravadas);
  const dados = new Map(gravadas.map((p) => [`${p.unidade}|${p.venda}|${p.chave}|${p.mes}`, Number(p.valor)]));
  const somas = new Map<string, number[]>();
  // As contas de cada tabela ("unidade|venda|código", 21/11/2026): os reajustes dos Custos de Produção por venda.
  const porVenda = new Map<string, number[]>();
  const bases = new Map<string, number[]>();
  // As linhas (07/12/2026): "unidade|código da linha" → as contas dela, e os volumes dela, somados nas vendas (Global e Mercantil).
  const contasDasLinhas = new Map<string, Map<string, number[]>>();
  const volumesDasLinhas = new Map<string, VolumesDaLinha>();
  const juntar = (m: Map<string, number[]>, k: string, lista: number[]) => {
    const s = m.get(k) ?? Array<number>(12).fill(0);
    lista.forEach((x, i) => (s[i] += x));
    m.set(k, s);
  };
  for (const u of UNIDADES_PREMISSAS) {
    for (const v of VENDAS_DA_UNIDADE[u]) {
      const r = calcularTabela(est, linhas, u, ano, (chave, mes) => dados.get(`${u}|${v}|${chave}|${mes}`), v);
      for (const [codigo, lista] of r.dre) {
        juntar(somas, `${u}|${codigo}`, lista);
        juntar(porVenda, `${u}|${v}|${codigo}`, lista);
      }
      for (const [chave, lista] of r.bases) juntar(bases, chave, lista);
      for (const [codigo, contas] of r.porLinha) {
        const k = `${u}|${codigo}`;
        const daLinha = contasDasLinhas.get(k) ?? new Map<string, number[]>();
        for (const [conta, lista] of contas) juntar(daLinha, conta, lista);
        contasDasLinhas.set(k, daLinha);
      }
      for (const [codigo, vl] of r.volumesDaLinha) {
        const k = `${u}|${codigo}`;
        const antes = volumesDasLinhas.get(k);
        const mais = (a: number[] | null, b: number[] | null) => (a && b ? a.map((x, i) => x + b[i]) : (a ?? b));
        volumesDasLinhas.set(
          k,
          antes
            ? {
                ...antes,
                volume: mais(antes.volume, vl.volume)!,
                pistas: mais(antes.pistas, vl.pistas),
                expedicao: mais(antes.expedicao, vl.expedicao)!,
                metalurgia: mais(antes.metalurgia, vl.metalurgia)!,
                armadura: mais(antes.armadura, vl.armadura)!,
                acompanhamentos: mais(antes.acompanhamentos, vl.acompanhamentos),
              }
            : { ...vl, volume: [...vl.volume], expedicao: [...vl.expedicao], metalurgia: [...vl.metalurgia], armadura: [...vl.armadura] },
        );
      }
    }
  }
  return { somas, porVenda, bases, juntar, contasDasLinhas, volumesDasLinhas };
}

/**
 * A conta Encargos e Benefícios dos grupos (19/10/2026; encargosCenario.ts): calculada nos doze meses, das Remunerações CLT
 * e das Horas Extras do grupo, dos percentuais e dos Benefícios Adicionais dele, e gravada nos centros do cenário (no lugar
 * do que havia nela; a Média de Referência, o mês 0, fica a do realizado), para a tela, as exportações e a DRE a lerem como
 * as outras contas. Devolve os valores dos meses dos centros, com os encargos calculados.
 */
async function materializarEncargos(
  tx: Tx,
  cenarioId: string,
  est: LinhaEstrutura[],
  grupos: GrupoDoCenario[],
  gravadas: Array<{ unidade: number; venda: string; chave: string; mes: number; valor: unknown }>,
  meses: Array<{ grupo: string; codigo: string; mes: number; valor: number }>,
  quadro: Map<string, QuadroDoGrupo>,
  dasMedias: Set<string>,
  bases: Map<string, number>,
) {
  const idDaConta = new Map(est.map((l) => [l.codigo, l.id]));
  const valor = new Map(meses.map((x) => [`${x.grupo}|${x.codigo}|${x.mes}`, x.valor]));
  const premissa = new Map(gravadas.filter((p) => p.unidade === 0 && VENDAS_DOS_ENCARGOS.has(p.venda)).map((p) => [`${p.venda}|${p.chave}|${p.mes}`, Number(p.valor)]));
  const calculados: Array<{ grupo: string; codigo: string; mes: number; valor: number }> = [];
  const doCadastro = new Set<string>();
  for (const g of grupos) {
    doCadastro.add(g.grupo);
    const codigos = contasDoGrupo(est, g).map((l) => l.codigo);
    // Os Salários dos Aprendizes (09/11/2026) e dos Estagiários (11/11/2026) do grupo (12/11/2026; antes, por mão de obra).
    const q = quadro.get(g.grupo);
    // A mão de obra das médias (22/11/2026): a base gravada de cada mão de obra (a Média de Referência do Replicar Médias), sem o
    // cálculo pelos percentuais.
    const r = dasMedias.has(g.grupo)
      ? encargosDasMedias(codigos, g.atribuicao, (codigo) => bases.get(`${g.grupo}|${codigo}`), (venda, mes) => premissa.get(`${venda}|${g.grupo}|${mes}`))
      : encargosDoGrupo(
      codigos,
      g.atribuicao,
      (codigo, mes) => valor.get(`${g.grupo}|${codigo}|${mes}`) ?? 0,
      (venda, mes) => premissa.get(`${venda}|${g.grupo}|${mes}`),
      (mes) => q?.salarios.aprendizes[mes - 1] ?? 0,
      (mes) => q?.salarios.estagiarios[mes - 1] ?? 0,
      // Os Benefícios Padrão do Quadro de Lotação do grupo (21/11/2026).
      (mes) => q?.beneficios[mes - 1] ?? 0,
    );
    for (const [codigo, lista] of r) lista.forEach((v, k) => (Math.abs(v) >= 0.00005 ? calculados.push({ grupo: g.grupo, codigo, mes: k + 1, valor: v }) : undefined));
  }
  const contasDeEncargos = est.filter((l) => l.tipo === "ITEM" && ehContaDeEncargos(l.codigo)).map((l) => l.id);
  await tx.cenarioCentro.deleteMany({ where: { cenarioId, grupo: { in: [...doCadastro] }, mes: { gte: 1, lte: 12 }, linhaDREId: { in: contasDeEncargos } } });
  for (let i = 0; i < calculados.length; i += 500)
    await tx.cenarioCentro.createMany({
      data: calculados.slice(i, i + 500).map((x) => ({ cenarioId, grupo: x.grupo, linhaDREId: idDaConta.get(x.codigo)!, mes: x.mes, valor: new Prisma.Decimal(x.valor.toFixed(4)) })),
    });
  return [...meses.filter((x) => !(doCadastro.has(x.grupo) && ehContaDeEncargos(x.codigo))), ...calculados];
}

/**
 * O Quadro de Lotação do cenário (09/11/2026, quadroDoCenario.ts): nos grupos com linhas, grava os Colaboradores
 * Aprendizes, Estagiários (11/11/2026), CLT e PJ (as premissas VENDAS_LOTACAO), e nos sem linhas, nenhum (12/11/2026: a aba,
 * alimentada pela Gestão de Colaboradores, é a única fonte da contagem); nos grupos com linhas, as Remunerações CLT e PJ dos
 * meses 1 a 12 — na mão de obra principal do grupo (12/11/2026: a CLT, os Salários dos Aprendizes, dos Estagiários e CLT; a
 * PJ, os Salários PJ); na outra, zero —, no lugar do que havia (a Média de Referência, o mês 0, fica); nos grupos sem linhas,
 * zero. Os grupos com a mão de obra das médias (`dasMedias`, 22/11/2026) ficam com as Remunerações que o Replicar Médias gravou.
 * Devolve os valores dos meses dos centros com elas.
 */
async function materializarQuadro(
  tx: Tx,
  cenarioId: string,
  est: LinhaEstrutura[],
  grupos: GrupoDoCenario[],
  quadro: Map<string, QuadroDoGrupo>,
  meses: Array<{ grupo: string; codigo: string; mes: number; valor: number }>,
  dasMedias: Set<string>,
) {
  const idDaConta = new Map(est.map((l) => [l.codigo, l.id]));
  const premissas: Array<{ cenarioId: string; unidade: number; venda: string; chave: string; mes: number; valor: Prisma.Decimal }> = [];
  const centros: Array<{ grupo: string; codigo: string; mes: number; valor: number }> = [];
  // As contas das Remunerações de cada grupo (11/11/2026: todos; sem linhas no Quadro de Lotação, zero).
  const remuneracoesDo = new Map<string, Set<string>>();
  for (const g of grupos) {
    const q = quadro.get(g.grupo);
    // Os colaboradores, só nos grupos com linhas (11/11/2026: os Aprendizes e os Estagiários à parte; os CLT e os PJ sem eles).
    if (q)
      for (const [venda, lista] of [
        [VENDA_LOTACAO_APRENDIZ, q.aprendizes],
        [VENDA_LOTACAO_ESTAGIARIO, q.estagiarios],
        [VENDA_LOTACAO_CLT, q.clt],
        [VENDA_LOTACAO_PJ, q.pj],
      ] as const)
        lista.forEach((v, k) => (v ? premissas.push({ cenarioId, unidade: 0, venda, chave: g.grupo, mes: k + 1, valor: new Prisma.Decimal(v.toFixed(6)) }) : undefined));
    const doGrupo = new Set<string>();
    // A mão de obra das médias (22/11/2026, maoDeObraDasMedias.ts): as Remunerações do grupo ficam as que o Replicar Médias gravou.
    if (dasMedias.has(g.grupo)) continue;
    for (const mo of maosDeObraDoGrupo(contasDoGrupo(est, g).map((l) => l.codigo), g.atribuicao)) {
      // Só a mão de obra principal recebe as remunerações do quadro (12/11/2026, pedido do Adão: não faz sentido prever MOI num
      // centro de custo que é MOD); a outra fica com zero.
      const s = mo.principal ? q?.salarios : undefined;
      for (const [codigo, clt] of [[mo.remuneracoes, true], [mo.remuneracoesPJ, false]] as const) {
        if (!idDaConta.has(codigo)) continue;
        doGrupo.add(codigo);
        if (!s) continue;
        for (let k = 0; k < 12; k++) {
          const r = remuneracoesDoQuadro(s, k);
          const v = clt ? r.clt : r.pj;
          if (Math.abs(v) >= 0.00005) centros.push({ grupo: g.grupo, codigo, mes: k + 1, valor: v });
        }
      }
    }
    if (doGrupo.size) remuneracoesDo.set(g.grupo, doGrupo);
  }
  // Os colaboradores só pela aba Quadro de Lotação (12/11/2026, pedido do Adão: a Gestão de Colaboradores é a única fonte da
  // contagem; antes, os grupos sem linhas ficavam com os digitados ou com os das listas do Quadro de Lotação do realizado):
  // em todos os grupos e meses, também a Média de Referência (o mês 0) — o grupo sem linhas fica sem colaboradores.
  await tx.cenarioPremissa.deleteMany({ where: { cenarioId, unidade: 0, venda: { in: VENDAS_LOTACAO } } });
  if (premissas.length) await tx.cenarioPremissa.createMany({ data: premissas });
  const ids = [...new Set([...remuneracoesDo.values()].flatMap((x) => [...x]))].map((c) => idDaConta.get(c)!);
  if (ids.length) await tx.cenarioCentro.deleteMany({ where: { cenarioId, grupo: { in: [...remuneracoesDo.keys()] }, mes: { gte: 1, lte: 12 }, linhaDREId: { in: ids } } });
  for (let i = 0; i < centros.length; i += 500)
    await tx.cenarioCentro.createMany({
      data: centros.slice(i, i + 500).map((x) => ({ cenarioId, grupo: x.grupo, linhaDREId: idDaConta.get(x.codigo)!, mes: x.mes, valor: new Prisma.Decimal(x.valor.toFixed(4)) })),
    });
  return [...meses.filter((x) => !remuneracoesDo.get(x.grupo)?.has(x.codigo)), ...centros];
}

/** As telas das alterações que a DRE ainda não tem (21/11/2026): o Recalcular dos Resultados conta cada uma. */
export type TelaDoRecalculo = "configuracoes" | "premissas" | "reajustes";
const CAMPO_DO_RECALCULO = { configuracoes: "recalculoConfiguracoes", premissas: "recalculoPremissas", reajustes: "recalculoReajustes" } as const;

/**
 * As linhas calculadas das premissas do analítico (21/11/2026, o Recalcular dos Resultados), sem a DRE: os colaboradores e as
 * Remunerações do Quadro de Lotação e a conta Encargos e Benefícios dos grupos — o que as abas das Premissas mostram calculado.
 * A DRE (os rateios, a depreciação, os reajustes e os totais) só se refaz no calcularAnalitico.
 */
export async function materializarPremissas(tx: Tx, cenarioId: string) {
  const [est, gravadas, grupos, valoresCentros] = await Promise.all([
    estrutura(),
    tx.cenarioPremissa.findMany({ where: { cenarioId } }),
    gruposDoCenario(cenarioId, tx),
    tx.cenarioCentro.findMany({ where: { cenarioId, mes: { gte: 1, lte: 12 } }, include: { linhaDRE: { select: { codigo: true } } } }),
  ]);
  const meses = valoresCentros.map((x) => ({ grupo: x.grupo, codigo: x.linhaDRE.codigo, mes: x.mes, valor: Number(x.valor) }));
  const quadro = quadroDosGrupos(await linhasDoQuadro(tx, cenarioId), grupos);
  const { dasMedias, bases } = await maoDeObraDoCalculo(tx, cenarioId, quadro, est, grupos, gravadas);
  const comQuadro = await materializarQuadro(tx, cenarioId, est, grupos, quadro, meses, dasMedias);
  await materializarEncargos(tx, cenarioId, est, grupos, gravadas, comQuadro, quadro, dasMedias, bases);
}

/**
 * A mão de obra das médias no cálculo (22/11/2026, maoDeObraDasMedias.ts): os grupos dela — os marcadores com a assinatura do quadro
 * de hoje; os vencidos (o quadro do grupo mudou) saem, e o grupo volta ao Quadro de Lotação — e a base dos Encargos e Benefícios de
 * cada mão de obra deles (grupo|conta → valor): a gravada; sem ela (logo depois do Replicar Médias, ou num marcador de antes das
 * bases), a da Média de Referência de agora (baseDasMedias), que fica gravada — outra referência não a muda.
 */
async function maoDeObraDoCalculo(
  tx: Tx,
  cenarioId: string,
  quadro: Map<string, QuadroDoGrupo>,
  est: LinhaEstrutura[],
  grupos: GrupoDoCenario[],
  gravadas: Array<{ unidade: number; venda: string; chave: string; mes: number; valor: unknown }>,
) {
  const { validos, vencidos } = gruposDasMedias(await marcadoresDasMedias(tx, cenarioId), quadro);
  await tirarMarcadores(tx, cenarioId, vencidos);
  const bases = new Map<string, number>();
  if (!validos.size) return { dasMedias: validos, bases };
  const gravada = new Map(gravadas.filter((p) => p.unidade === 0 && p.mes === 0 && validos.has(p.chave)).map((p) => [`${p.venda}|${p.chave}`, Number(p.valor)]));
  let medias: Map<string, number> | undefined;
  const novas: Array<{ cenarioId: string; unidade: number; venda: string; chave: string; mes: number; valor: Prisma.Decimal }> = [];
  for (const g of grupos) {
    if (!validos.has(g.grupo)) continue;
    for (const mo of maosDeObraDoGrupo(contasDoGrupo(est, g).map((l) => l.codigo), g.atribuicao)) {
      const venda = vendaDaBase(mo.direta);
      let base = gravada.get(`${venda}|${g.grupo}`);
      if (base === undefined) {
        medias ??= new Map(
          (await tx.cenarioCentro.findMany({ where: { cenarioId, mes: 0, grupo: { in: [...validos] } }, select: { grupo: true, valor: true, linhaDRE: { select: { codigo: true } } } })).map((x) => [
            `${x.grupo}|${x.linhaDRE.codigo}`,
            Number(x.valor),
          ]),
        );
        // Com as casas da premissa (6), para o cálculo de agora ser igual aos próximos.
        // A média dos Benefícios Adicionais: a premissa do mês 0 (`gravada` só tem o mês 0).
        base = Number(baseDasMedias(mo, (codigo) => medias!.get(`${g.grupo}|${codigo}`), (v) => gravada.get(`${v}|${g.grupo}`)).toFixed(6));
        novas.push({ cenarioId, unidade: 0, venda, chave: g.grupo, mes: 0, valor: new Prisma.Decimal(base.toFixed(6)) });
      }
      bases.set(`${g.grupo}|${mo.encargos}`, base);
    }
  }
  if (novas.length) await tx.cenarioPremissa.createMany({ data: novas });
  return { dasMedias: validos, bases };
}

/**
 * Uma gravação que muda a DRE do analítico (21/11/2026, pedido do Adão): refaz as linhas calculadas das premissas
 * (`materializarPremissas`, com `materializar`) e conta a alteração da tela para o Recalcular dos Resultados — a DRE fica como
 * estava até ele.
 */
export async function alteradoSemRecalcular(tx: Tx, cenarioId: string, tela: TelaDoRecalculo, materializar = true) {
  if (materializar) await materializarPremissas(tx, cenarioId);
  await tx.cenario.update({ where: { id: cenarioId }, data: { [CAMPO_DO_RECALCULO[tela]]: { increment: 1 } } });
}

/** As alterações ainda não recalculadas do analítico, por tela (os Reajustes com a caixa Aplicar ao Recalcular mudada). */
export function pendenciasDoRecalculo(c: { recalculoConfiguracoes: number; recalculoPremissas: number; recalculoReajustes: number; reajustesAplicados: boolean; reajustesCalculados: boolean }) {
  const reajustes = c.recalculoReajustes + (c.reajustesAplicados !== c.reajustesCalculados ? 1 : 0);
  return { configuracoes: c.recalculoConfiguracoes, premissas: c.recalculoPremissas, reajustes, total: c.recalculoConfiguracoes + c.recalculoPremissas + reajustes };
}

/**
 * Recalcula a DRE do cenário analítico (13/10/2026): as contas das premissas de cada unidade (as de Global e Mercantil
 * somadas), as dos grupos de centros de custo, alocadas às unidades pelo balde e pelos rateios — com os percentuais
 * das bases das premissas (centrosCenario.ts) —, e a depreciação (a base e a dos investimentos) e o extra-operacional
 * (investimentosCenario.ts) substituem a DRE inteira do cenário, e os totais e o Consolidado se
 * recalculam pela Estrutura da DRE. Como a DRE do analítico não se edita, ela é sempre a soma das premissas e dos centros.
 * Com os reajustes aplicados (11/11/2026, reajustesCenario.ts), as contas com Índice de Reajuste (as combinações dele) saem
 * multiplicadas pelo fator do índice em cada mês; devolve o resumo deles (as contas, os meses e as somas sem e com).
 */
export async function calcularAnalitico(tx: Tx, cenarioId: string) {
  const cenario = await tx.cenario.findUniqueOrThrow({ where: { id: cenarioId }, select: { ano: true, reajustesAplicados: true, indicesDosReajustes: true, aplicacaoDosReajustes: true } });
  const [est, linhas, gravadas, grupos, valoresCentros, investimentos, regras, projetos] = await Promise.all([
    estrutura(),
    linhasDoCadastro(),
    tx.cenarioPremissa.findMany({ where: { cenarioId } }),
    // Os grupos da cópia dos Centros de Custo do cenário (20/11/2026, Cadastros por cenário).
    gruposDoCenario(cenarioId, tx),
    tx.cenarioCentro.findMany({ where: { cenarioId }, include: { linhaDRE: { select: { codigo: true } } } }),
    tx.cenarioInvestimento.findMany({ where: { cenarioId } }),
    // As regras da cópia do cenário (21/11/2026: Configurações / Regras de Rateio), no lugar das de Cadastros Gerais.
    regrasDoCenario(tx, cenarioId),
    tx.cenarioIndicador.findMany({ where: ondeEstaoOsProjetos(cenarioId), select: { indicador: true, mes: true, valor: true } }),
  ]);
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));
  const { somas, porVenda, bases, juntar } = calcularPremissas(est, linhas, cenario.ano, gravadas);
  // A base do rateio de Projeto (16/11/2026): a Liberação de Projetos dos Indicadores Manuais.
  for (const [chave, lista] of basesDosProjetos(projetos)) bases.set(chave, lista);
  // Só os meses: o mês 0 é a Média de Referência (15/10/2026).
  const meses = valoresCentros.filter((x) => x.mes >= 1 && x.mes <= 12).map((x) => ({ grupo: x.grupo, codigo: x.linhaDRE.codigo, mes: x.mes, valor: Number(x.valor) }));
  // O Quadro de Lotação do cenário (09/11/2026): os colaboradores e as remunerações dos grupos com linhas, antes dos encargos.
  const quadro = quadroDosGrupos(await linhasDoQuadro(tx, cenarioId), grupos);
  // A mão de obra das médias (22/11/2026): nos grupos dela, as Remunerações e os Encargos das Médias de Referência.
  const { dasMedias, bases: basesDasMedias } = await maoDeObraDoCalculo(tx, cenarioId, quadro, est, grupos, gravadas);
  const comQuadro = await materializarQuadro(tx, cenarioId, est, grupos, quadro, meses, dasMedias);
  const valoresDosCentros = await materializarEncargos(tx, cenarioId, est, grupos, gravadas, comQuadro, quadro, dasMedias, basesDasMedias);
  const alocados = alocarCentros(
    est,
    grupos,
    valoresDosCentros,
    // Os percentuais pelas regras de rateio de cada mês (14/10/2026): o fixo, ou as bases entre os destinos das por volume.
    percentuaisPelasRegras(regras, cenario.ano, bases),
  );
  // As regras deste cálculo: se mudarem depois, a tela Resultados pede o Recalcular. A DRE fica com todas as alterações
  // (21/11/2026): as pendências do Recalcular zeram, e os reajustes do cálculo são os da caixa Aplicar ao Recalcular.
  await tx.cenario.update({
    where: { id: cenarioId },
    data: { rateiosAssinatura: assinaturaDasRegras(regras), recalculoConfiguracoes: 0, recalculoPremissas: 0, recalculoReajustes: 0, reajustesCalculados: cenario.reajustesAplicados },
  });
  for (const [k, lista] of alocados) juntar(somas, k, lista);
  // A conta de cada investimento pela regra de hoje (08/12/2026: em Despesas, a Depreciação do Patrimônio do Departamento dele — DL, DT,
  // DC ou DA), gravada antes do cálculo: a DRE e os Resultados por centro (depreciacaoDosGrupos.ts, pela conta gravada) ficam iguais.
  for (const i of investimentos) {
    const conta = contaDoInvestimento(i.unidade, i.departamento);
    if (conta && conta !== i.conta) {
      await tx.cenarioInvestimento.update({ where: { id: i.id }, data: { conta } });
      i.conta = conta;
    }
  }
  // A depreciação base, a dos investimentos e o extra-operacional (etapa 4).
  const outros = calcularInvestimentosEExtra(
    gravadas,
    investimentos.map((i) => ({ ...i, valorTotal: Number(i.valorTotal), valorPosUso: Number(i.valorPosUso) })),
  );
  for (const [k, lista] of outros) juntar(somas, k, lista);
  // Os reajustes (11/11/2026): o fator do índice de cada conta em cada mês. O resumo diz o que eles mudam (aplicados
  // ou não); só com eles aplicados os valores gravados saem reajustados.
  // Desde 21/11/2026, pelas combinações dos Índices de Reajuste (indicesCenario.ts), com a cópia dos Departamentos do cenário.
  const fatores = await fatoresDoCenario(tx, { id: cenarioId, ...cenario }, est);
  // Os Impostos Operacionais com índice (21/11/2026, o departamento Receita Operacional): em cada unidade, a ROL de cada produto
  // sai da ROB dele (com o reajuste dela) menos os impostos dele × o fator — a conta da ROL que faltar entra zerada.
  const paresDaRol = paresDaReceita(est);
  const fatorDosImpostos = (u: number) => fatorNaUnidade(fatores, IMPOSTOS_OPERACIONAIS, u);
  for (const u of UNIDADES) {
    if (!fatorDosImpostos(u)) continue;
    for (const [rol, rob] of paresDaRol) if (somas.has(`${u}|${rob}`) && !somas.has(`${u}|${rol}`)) somas.set(`${u}|${rol}`, Array<number>(12).fill(0));
  }
  const resumo = resumoVazio();
  const novos: Array<{ cenarioId: string; visao: number; linhaDREId: string; mes: number; valor: Prisma.Decimal }> = [];
  for (const [k, lista] of somas) {
    const [us, codigo] = k.split("|");
    const u = Number(us);
    const l = porCodigo.get(codigo);
    if (!l || l.tipo !== "ITEM" || !l.unidades.includes(u)) continue;
    // Nos Custos de Produção, o fator da conta na unidade (19/11/2026: um grupo da Matriz e um da Filial) e, desde 21/11/2026,
    // na venda (Global e Mercantil): cada venda com a parte dela (as premissas dela e o resto pelo volume dela).
    const porUnidade = GRUPOS_POR_UNIDADE[l.grupoSigla]?.find((g) => g.unidade === u);
    const doCPP = porUnidade
      ? reajustarPorVenda(
          lista,
          porUnidade.vendas.map((v) => ({
            venda: v.chave,
            premissas: porVenda.get(`${u}|${v.chave}|${codigo}`) ?? [],
            volume: porVenda.get(`${u}|${v.chave}|${C.PRODUCAO_M3}`) ?? [],
            fator: fatorNaVenda(fatores, codigo, u, v.chave),
          })),
        )
      : null;
    const f = porUnidade ? null : fatorNaUnidade(fatores, codigo, u);
    const fImpostos = paresDaRol.has(codigo) ? fatorDosImpostos(u) : undefined;
    const daRol = fImpostos ? receitaLiquidaReajustada(somas.get(`${u}|${paresDaRol.get(codigo)!}`) ?? [], fatorNaUnidade(fatores, paresDaRol.get(codigo)!, u), lista, fImpostos) : null;
    lista.forEach((x, m) => {
      if (Math.abs(x) < 0.00005 && !daRol) return;
      const reajustado = doCPP ? doCPP[m] : daRol ? daRol[m] : f ? x * f[m] : x;
      if (reajustado !== x) {
        resumo.contas.add(codigo);
        resumo.meses.add(m + 1);
        resumo.valores++;
        resumo.somaSem += x;
        resumo.somaCom += reajustado;
      }
      const valor = cenario.reajustesAplicados ? reajustado : x;
      if (Math.abs(valor) >= 0.00005) novos.push({ cenarioId, visao: u, linhaDREId: l.id, mes: m + 1, valor: new Prisma.Decimal(valor.toFixed(4)) });
    });
  }
  await tx.cenarioResultado.deleteMany({ where: { cenarioId } });
  for (let i = 0; i < novos.length; i += 500) await tx.cenarioResultado.createMany({ data: novos.slice(i, i + 500) });
  await recalcular(tx, cenarioId, Array.from({ length: 12 }, (_, k) => k + 1), UNIDADES, est);
  return { aplicados: cenario.reajustesAplicados, reajustes: resumo };
}

/**
 * Os valores de um grupo de centros com os reajustes da DRE (22/11/2026, pedido do Adão: na aba Centros de Custo dos Resultados,
 * com a DRE calculada com os reajustes, os totais batem com o Consolidado). Como no calcularAnalitico, cada conta do grupo vai às
 * unidades pelo rateio (alocarCentros: a unidade e a conta de destino — a parte da Complementar, na equivalente da CSC), e cada
 * parte sai multiplicada pelo fator da conta de destino na unidade; nos Custos de Produção da Matriz e da Filial, pelos das vendas,
 * na proporção do volume produzido de cada uma (como o resto da conta em reajustarPorVenda). O que o rateio não leva a nenhuma
 * unidade fica como está. `porConta`: os doze meses de cada conta do grupo; devolve os doze meses reajustados, na conta do grupo.
 */
export async function reajustarOGrupo(db: Tx, cenarioId: string, g: GrupoDoCenario, porConta: Map<string, number[]>) {
  const cenario = await db.cenario.findUniqueOrThrow({ where: { id: cenarioId }, select: { ano: true, indicesDosReajustes: true, aplicacaoDosReajustes: true } });
  const est = await estrutura();
  const fatores = await fatoresDoCenario(db, { id: cenarioId, ...cenario }, est);
  if (!fatores.size) return porConta;
  const { percentuais, fator } = await rateioDoCenario(db, cenarioId, cenario.ano, est, fatores);
  const r = new Map<string, number[]>();
  for (const [codigo, meses] of porConta) {
    const lista = [...meses];
    const valores = meses.flatMap((valor, k) => (valor ? [{ grupo: g.grupo, codigo, mes: k + 1, valor }] : []));
    for (const [k, partes] of alocarCentros(est, [g], valores, percentuais)) {
      const [u, destino] = [Number(k.slice(0, k.indexOf("|"))), k.slice(k.indexOf("|") + 1)];
      partes.forEach((x, m) => (lista[m] += x * (fator(u, destino, m) - 1)));
    }
    r.set(codigo, lista);
  }
  return r;
}

/**
 * O rateio do cenário (os percentuais das regras de rateio de cada mês, sobre as bases das premissas e a Liberação de Projetos) e o
 * fator do reajuste de cada conta de destino numa unidade e num mês (nos Custos de Produção da Matriz e da Filial, o das vendas, na
 * proporção do volume produzido de cada uma; sem índice, 1), com os `fatores` do cenário (fatoresDoCenario).
 */
async function rateioDoCenario(db: Tx, cenarioId: string, ano: number, est: LinhaEstrutura[], fatores: Awaited<ReturnType<typeof fatoresDoCenario>>) {
  const [linhas, gravadas, regras, projetos] = await Promise.all([
    linhasDoCadastro(),
    db.cenarioPremissa.findMany({ where: { cenarioId } }),
    regrasDoCenario(db, cenarioId),
    db.cenarioIndicador.findMany({ where: ondeEstaoOsProjetos(cenarioId), select: { indicador: true, mes: true, valor: true } }),
  ]);
  const { porVenda, bases } = calcularPremissas(est, linhas, ano, gravadas);
  for (const [chave, lista] of basesDosProjetos(projetos)) bases.set(chave, lista);
  const percentuais = percentuaisPelasRegras(regras, ano, bases);
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));
  const fator = (u: number, codigo: string, m: number) => {
    const l = porCodigo.get(codigo);
    const porUnidade = l ? GRUPOS_POR_UNIDADE[l.grupoSigla]?.find((x) => x.unidade === u) : undefined;
    if (!porUnidade) return fatorNaUnidade(fatores, codigo, u)?.[m] ?? 1;
    const volumes = porUnidade.vendas.map((v) => Math.max(0, porVenda.get(`${u}|${v.chave}|${C.PRODUCAO_M3}`)?.[m] ?? 0));
    const volume = volumes.reduce((s, v) => s + v, 0);
    return porUnidade.vendas.reduce((s, v, k) => s + (volume > 0 ? volumes[k] / volume : k === 0 ? 1 : 0) * (fatorNaVenda(fatores, codigo, u, v.chave)?.[m] ?? 1), 0);
  };
  return { percentuais, fator };
}

/**
 * O rateio do cenário e o fator do reajuste da DRE gravada (13/12/2026, a Composição do Valor das abas Departamentos e Centros de Custo
 * dos Resultados): com a DRE calculada com os reajustes (reajustesCalculados), o fator de cada conta de destino numa unidade e num mês;
 * sem eles, 1 — como centrosNaDREDoCenario.
 */
export async function rateioEReajusteDoCenario(db: Tx, cenarioId: string) {
  const cenario = await db.cenario.findUniqueOrThrow({
    where: { id: cenarioId },
    select: { ano: true, indicesDosReajustes: true, aplicacaoDosReajustes: true, reajustesCalculados: true },
  });
  const est = await estrutura();
  const fatores = cenario.reajustesCalculados ? await fatoresDoCenario(db, { id: cenarioId, ...cenario }, est) : new Map<string, number[]>();
  const { percentuais, fator } = await rateioDoCenario(db, cenarioId, cenario.ano, est, fatores);
  return { percentuais, fator, reajustado: fatores.size > 0 };
}

/**
 * Os grupos de centros de custo na DRE do cenário (23/11/2026, pedido do Adão: a aba Departamentos dos Resultados): como no
 * calcularAnalitico, os valores gravados de cada grupo (os doze meses, com o Quadro de Lotação e os encargos do último cálculo) vão
 * às unidades pelo rateio (alocarCentros: a unidade e a conta de destino — a parte da Complementar, na equivalente da CSC; a da
 * produção que vai para Serviços, na da CSM ou da CSC), com o fator do reajuste da conta de destino na unidade quando a DRE foi
 * calculada com os reajustes (reajustesCalculados), e somam-se nas unidades, como o Consolidado. O que o rateio não leva a nenhuma
 * unidade fica fora. Por grupo, os doze meses de cada conta de destino. Mais a depreciação de cada grupo (07/12/2026, pedido do
 * Adão; depreciacaoDosGrupos.ts: a dos investimentos com o Centro de Custo nele, também a do maquinário, e a parte dele no resto da
 * Depreciação do Patrimônio), que a DRE gravada já tem com os reajustes.
 */
export async function centrosNaDREDoCenario(db: Tx, cenarioId: string) {
  const cenario = await db.cenario.findUniqueOrThrow({
    where: { id: cenarioId },
    select: { ano: true, indicesDosReajustes: true, aplicacaoDosReajustes: true, reajustesCalculados: true },
  });
  const [est, grupos, gravados] = await Promise.all([
    estrutura(),
    gruposDoCenario(cenarioId, db),
    db.cenarioCentro.findMany({ where: { cenarioId, mes: { gte: 1, lte: 12 } }, select: { grupo: true, mes: true, valor: true, linhaDRE: { select: { codigo: true } } } }),
  ]);
  const fatores = cenario.reajustesCalculados ? await fatoresDoCenario(db, { id: cenarioId, ...cenario }, est) : new Map();
  const { percentuais, fator } = await rateioDoCenario(db, cenarioId, cenario.ano, est, fatores);
  const porGrupo = new Map<string, Array<{ grupo: string; codigo: string; mes: number; valor: number }>>();
  for (const x of gravados) {
    const valor = Number(x.valor);
    if (valor) porGrupo.set(x.grupo, [...(porGrupo.get(x.grupo) ?? []), { grupo: x.grupo, codigo: x.linhaDRE.codigo, mes: x.mes, valor }]);
  }
  const r = new Map<string, Map<string, number[]>>();
  for (const g of grupos) {
    const valores = porGrupo.get(g.grupo);
    if (!valores) continue;
    const porDestino = new Map<string, number[]>();
    for (const [k, partes] of alocarCentros(est, [g], valores, percentuais)) {
      const [u, destino] = [Number(k.slice(0, k.indexOf("|"))), k.slice(k.indexOf("|") + 1)];
      const lista = porDestino.get(destino) ?? Array<number>(12).fill(0);
      partes.forEach((x, m) => (lista[m] += fatores.size ? x * fator(u, destino, m) : x));
      porDestino.set(destino, lista);
    }
    r.set(g.grupo, porDestino);
  }
  for (const [grupo, contas] of await depreciacaoDosGrupos(db, cenarioId)) {
    const porDestino = r.get(grupo) ?? new Map<string, number[]>();
    for (const [conta, lista] of contas) {
      const soma = porDestino.get(conta);
      porDestino.set(conta, soma ? soma.map((v, k) => v + lista[k]) : [...lista]);
    }
    r.set(grupo, porDestino);
  }
  return r;
}
