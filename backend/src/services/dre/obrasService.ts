import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { NaturezaReceita } from "../../generated/prisma/enums.js";
import { ACESSO_TOTAL, type Acesso } from "../acesso/acesso.js";
import { podeVerSensiveis } from "../acesso/recorteDepartamento.js";
import type { LinhaEstrutura } from "./apuracaoUnidades.js";
import { avaliarEstrutura, soSoma } from "./consolidacao.js";
import { numeroDaObra } from "../resultadosLinha/alocacaoNasLinhas.js";
import { codigoQueVale } from "../classificacao/centrosObra.js";
export { codigoQueVale } from "../classificacao/centrosObra.js";

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;
const zero = () => new Decimal(0);

/**
 * As obras nos lançamentos do balancete: os centros de custo de obra — 1.98 (obras com montagem) e 1.99 (obras de venda da
 * Matriz e da Filial) —, pela linha da DRE em que foram classificados, antes de qualquer rateio. Os centros de obra não estão no
 * cadastro de centros de custo: a obra é identificada pelo código do centro no RM, como veio no balancete.
 *
 * A aba Obras da tela Resultados do Fechamento Mensal (a lista e a DRE de cada obra) saiu em 16/12/2026 (pedido do Adão: o
 * Realizado por Obra cumpre esse papel). Ficam as regras da obra que o Realizado por Obra usa — o extrato de uma linha da obra
 * (detalhamentoService, com ?obra=) e as receitas dela (receitasDaObra) — e a montagem dos itens com a estrutura da DRE
 * (linhasDaObra, também a dos movimentos sem centro de custo).
 *
 * Como na DRE das unidades, as receitas (ROB e receitas financeiras) aparecem com o sinal trocado — positivas — e os custos e
 * despesas positivos. Nas receitas da obra (03/11/2026, pedido do Adão), como na DRE das unidades: as contas de Reconhecimento
 * do CPV ficam de fora (no centro de obra, elas anulam o faturamento da obra — 44635 com 7061, 50305 com 44701 —, porque a DRE
 * reconhece a receita na produção, num lançamento sem obra); a receita prévia de frete da obra sai da Receita Bruta do
 * Pré-Fabricado e vai à de Frete; a complementar sai da de Montagem e vai à Complementar.
 */

export const CENTRO_DE_OBRA = /^1\.9[89]\./;
const ehCentroDeObra = (codigo: string | null): codigo is string => !!codigo && CENTRO_DE_OBRA.test(codigo);

/**
 * Os movimentos cujo centro que vale (codigoQueVale, 13/11/2026) é o do filtro (o código ou um começo dele). O redistribuído
 * vai aos centros dos destinos (as partes), e não à obra.
 */
export const ondeOCentroVale = (f: string | Prisma.StringFilter): Prisma.LancamentoContabilWhereInput => ({
  redistribuicaoId: null,
  OR: [{ centroCustoId: null, codigoCentroCusto: f }, { centroCusto: { codigoRM: f } }],
});

/** As linhas cuja movimentação entra com o sinal trocado: as receitas. */
const RECEITAS = new Set(["ROB", "RFC", "RFNC"]);
export const sinalDaLinha = (codigo: string) => (RECEITAS.has(codigo.split(".")[0]) ? -1 : 1);

const ROB = "ROB.RECEITA_OPERACIONAL_BRUTA_ROB";
const IRB = "IRB.IMPOSTOS_SOBRE_A_RECEITA_BRUTA_IRB";
const ROL = "ROL.RECEITA_OPERACIONAL_LIQUIDA_ROL";

/** As contas de Reconhecimento do CPV (7061, 44701 e 7692), que ficam fora das receitas da obra (03/11/2026). */
export const ehReconhecimentoDoCpv = (descricao: string) => descricao.toUpperCase().includes("RECONHECIMENTO DO CPV");
/** O lançamento que a obra não leva: o de uma conta de Reconhecimento do CPV numa linha de receita (pela conta que vale). */
export const foraDaObra = (codigoDaLinha: string, conta: { descricao: string }) => codigoDaLinha.startsWith("ROB.") && ehReconhecimentoDoCpv(conta.descricao);
/** Os ids das contas de Reconhecimento do CPV (as receitas da obra os usam: ler a descrição de cada lançamento custa ~0,4 s no ano). */
async function contasDoReconhecimentoDoCpv() {
  const cs = await getPrismaClient().contaResultado.findMany({ where: { descricao: { contains: "RECONHECIMENTO DO CPV", mode: "insensitive" } }, select: { id: true, descricao: true } });
  return new Set(cs.filter((c) => ehReconhecimentoDoCpv(c.descricao)).map((c) => c.id));
}

/** A receita prévia que muda a obra: a de frete sai do Pré-Fabricado e vai ao Frete; a complementar sai da Montagem e vai à Complementar. */
export const PREVIAS_DA_OBRA = [
  { natureza: "FRETE", item: "ROB.RBF.RECEITA_BRUTA_DE_FRETE", de: "ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO" },
  { natureza: "COMPLEMENTAR", item: "ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR", de: "ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM" },
] as const satisfies ReadonlyArray<{ natureza: NaturezaReceita; item: string; de: string }>;
/** A receita prévia bruta de uma obra: por natureza (frete e complementar) e unidade. */
export type PreviasDaObra = Map<NaturezaReceita, Map<number, Decimal>>;

/** Os itens de uma obra (com o sinal da DRE), e os subtotais e totais pela estrutura. */
export function linhasDaObra(linhas: LinhaEstrutura[], itens: Map<string, { valor: Decimal; n: number }>, completa: boolean, acesso: Acesso = ACESSO_TOTAL) {
  // As contas com soma zero no mês ficam de fora, como nos centros.
  itens = new Map([...itens].filter(([, a]) => !a.valor.isZero()));
  const diretos = new Map([...itens].map(([c, a]) => [c, a.valor]));
  let totais: Map<string, Decimal>;
  if (completa) {
    // A ROL da obra é a ROB menos os impostos; com ela, as margens e o resultado pela estrutura.
    const somas = avaliarEstrutura(linhas, diretos, soSoma);
    const rol = (somas.get(ROB) ?? zero()).minus(somas.get(IRB) ?? zero());
    const comRol = new Map(diretos);
    if (!rol.isZero()) comRol.set(ROL, rol);
    totais = avaliarEstrutura(linhas, comRol, () => true);
    if (!rol.isZero()) totais.set(ROL, rol);
  } else {
    totais = avaliarEstrutura(linhas, diretos, soSoma);
  }
  return linhas
    .filter((l) => l.tipo === "SECAO" || itens.has(l.codigo) || (l.tipo !== "ITEM" && !(totais.get(l.codigo) ?? zero()).isZero()))
    .map((l) => {
      const item = itens.get(l.codigo);
      const valor = item?.valor ?? totais.get(l.codigo) ?? null;
      return {
        codigo: l.codigo,
        tipo: l.tipo,
        grupo: l.grupo,
        grupoSigla: l.grupoSigla,
        descricao: l.descricao,
        valor: l.tipo === "SECAO" ? null : (valor?.toFixed(2) ?? null),
        composicao: null,
        // Sem o Acesso a Informações Sensíveis (27/10/2026), as linhas de Mão de Obra Direta e Indireta sem a lupa.
        podeDetalhar: podeVerSensiveis(acesso, l),
      };
    });
}

/** A receita prévia bruta de frete e complementar das obras no mês (de uma, com o número), pelo número da obra. */
export async function previasDasObras(competenciaId: string, numero?: string) {
  const itens = await getPrismaClient().receitaPreviaItem.findMany({
    where: { receitaPrevia: { competenciaId, natureza: { in: PREVIAS_DA_OBRA.map((p) => p.natureza) } }, obraCodigo: numero ? { endsWith: numero } : { not: null } },
    select: { obraCodigo: true, receitaBruta: true, receitaPrevia: { select: { natureza: true, unidadeNegocio: { select: { codigo: true } } } } },
  });
  const obras = new Map<string, PreviasDaObra>();
  for (const i of itens) {
    const n = numeroDaObra(i.obraCodigo);
    if (!n || (numero && n !== numero) || i.receitaBruta.isZero()) continue;
    const o = obras.get(n) ?? new Map();
    const porUnidade = o.get(i.receitaPrevia.natureza) ?? new Map<number, Decimal>();
    const u = i.receitaPrevia.unidadeNegocio.codigo;
    porUnidade.set(u, (porUnidade.get(u) ?? zero()).plus(i.receitaBruta));
    o.set(i.receitaPrevia.natureza, porUnidade);
    obras.set(n, o);
  }
  return obras;
}

/**
 * A receita prévia de uma obra (o centro 1.98 ou 1.99). A obra com os dois centros no mês (rara: uma em 2026) a leva no
 * 1.98, a obra com montagem, para não contar duas vezes.
 */
export async function previasDaObra(competenciaId: string, obra: string) {
  if (obra.startsWith("1.99.")) {
    const irma = await getPrismaClient().lancamentoContabil.findFirst({ where: { competenciaId, linhaDREId: { not: null }, ...ondeOCentroVale(obra.replace(/^1\.99\./, "1.98.")) }, select: { id: true } });
    if (irma) return undefined;
  }
  const numero = numeroDaObra(obra);
  return (await previasDasObras(competenciaId, numero)).get(numero);
}

/** Leva a receita prévia da obra aos itens dela (no sinal da DRE): o frete sai do Pré-Fabricado e vai ao Frete; a complementar, da Montagem à Complementar. */
export function comAsPrevias(itens: Map<string, { valor: Decimal; n: number }>, previas: PreviasDaObra | undefined) {
  if (!previas) return itens;
  const r = new Map(itens);
  const somar = (codigo: string, v: Decimal) => {
    const a = r.get(codigo) ?? { valor: zero(), n: 0 };
    r.set(codigo, { valor: a.valor.plus(v), n: a.n + 1 });
  };
  for (const p of PREVIAS_DA_OBRA) {
    const v = [...(previas.get(p.natureza)?.values() ?? [])].reduce((s, x) => s.plus(x), zero());
    if (v.isZero()) continue;
    somar(p.de, v.negated());
    somar(p.item, v);
  }
  return r;
}

/**
 * O sufixo dos impostos de Serviços nas receitas da obra (18/12/2026, a receita líquida por natureza): os do balde OBRAS, como na
 * DRE de Serviços; os dos demais baldes são os do pré-fabricado, como na DRE da Matriz e da Filial.
 */
export const DE_SERVICOS = "@OBRAS";

/**
 * As receitas e os impostos de uma obra (o número) em cada competência, pelas regras da obra (03/11/2026, o Realizado por
 * Obra): os lançamentos dos centros de obra dela (1.98 e 1.99) nas linhas da ROB e dos impostos (IRB), sem as contas de
 * Reconhecimento do CPV, no sinal da DRE; os impostos do balde OBRAS no código com `DE_SERVICOS` (18/12/2026). Também os
 * centros da obra com lançamento no mês (em qualquer linha), com quantos lançamentos cada um tem. A receita prévia de frete e
 * complementar fica com quem chama.
 */
export async function receitasDaObra(competenciaIds: string[], numero: string) {
  return (await receitasDasObras(competenciaIds, numero)).get(numero) ?? receitasVazias(competenciaIds);
}

const receitasVazias = (competenciaIds: string[]) => new Map(competenciaIds.map((id) => [id, { receitas: new Map<string, number>(), centros: new Map<string, number>() }]));

/**
 * As receitas e os impostos das obras (28/12/2026: a aba Receitas por Obra dos Painéis de Bordo), pelas regras de receitasDaObra: de todas
 * as obras com lançamento nos centros de obra nas competências ou, com `numero`, de uma. Pelo número da obra.
 */
export async function receitasDasObras(competenciaIds: string[], numero?: string) {
  const [ls, cpv] = await Promise.all([
    getPrismaClient()
      .lancamentoContabil.findMany({
        where: { competenciaId: { in: competenciaIds }, linhaDREId: { not: null }, ...ondeOCentroVale(numero ? { endsWith: numero } : { startsWith: "1.9" }) },
        // O reclassificado por item (12/12/2026) pelas partes: a conta da DRE e o valor de cada uma.
        select: { competenciaId: true, codigoCentroCusto: true, centroCustoId: true, centroCusto: { select: { codigoRM: true } }, balde: true, valorMovimento: true, contaResultadoId: true, contaAdotadaId: true, linhaDREId: true, linhaDRE: { select: { codigo: true } }, reclassificacaoItemId: true, partesRedistribuidas: { where: { reclassificacaoItemId: { not: null } }, select: { linhaDREId: true, valorMovimento: true, linhaDRE: { select: { codigo: true } } } } },
      })
      .then((ms) =>
        ms
          .flatMap((m) => (m.reclassificacaoItemId && m.partesRedistribuidas.length ? m.partesRedistribuidas.map((p) => ({ ...m, valorMovimento: p.valorMovimento, linhaDRE: p.linhaDRE })) : [m]))
          .map(({ centroCusto, centroCustoId, ...m }) => ({ ...m, codigoCentroCusto: codigoQueVale({ ...m, centroCustoId, centroCusto }) })),
      ),
    contasDoReconhecimentoDoCpv(),
  ]);
  const r = new Map<string, ReturnType<typeof receitasVazias>>();
  for (const m of ls) {
    const n = numeroDaObra(m.codigoCentroCusto);
    if (!ehCentroDeObra(m.codigoCentroCusto) || !n || (numero && n !== numero) || !m.linhaDRE) continue;
    if (!r.has(n)) r.set(n, receitasVazias(competenciaIds));
    const x = r.get(n)!.get(m.competenciaId)!;
    x.centros.set(m.codigoCentroCusto, (x.centros.get(m.codigoCentroCusto) ?? 0) + 1);
    const codigo = m.linhaDRE.codigo;
    if (!codigo.startsWith("ROB.") && !codigo.startsWith("IRB.")) continue;
    if (codigo.startsWith("ROB.") && cpv.has(m.contaAdotadaId ?? m.contaResultadoId)) continue;
    const chave = codigo.startsWith("IRB.") && m.balde === "OBRAS" ? `${codigo}${DE_SERVICOS}` : codigo;
    x.receitas.set(chave, (x.receitas.get(chave) ?? 0) + Number(m.valorMovimento) * sinalDaLinha(codigo));
  }
  return r;
}
