import type { getPrismaClient } from "../../config/prisma.js";
import { siglaNaTela } from "../../lib/siglaNaTela.js";
import { linhasComOCS } from "./custosDeServicosAgrupados.js";
import { grupoDoCentro, SEM_AGRUPAMENTO } from "../dre/dreService.js";
import { AGRUPADORES_SEM_CENTRO, PREFIXO_SEM_CENTRO, rotuloDoAgrupamento } from "../dre/gruposSemCentro.js";
import { atribuicoesDoCentro, prefixoDaAtribuicao, TOTAIS_DO_CENTRO } from "../dre/recorteCentros.js";
import { DO_RESULTADO, escopo, estruturaDaDRE } from "../resultadosLinha/resultadosLinhaService.js";

/**
 * A DRE (Linhas) e a DRE (Centros de Custo) do montador das fórmulas dos indicadores (16/12/2026, pedido do Adão): os itens
 * [DREL|linha|código] e [DREC|agrupamento|código]. As opções: as linhas da DRE de cada aba dos Resultados do mês (a aba Linhas,
 * da receita à Margem de Contribuição; a aba Centros de Custo, os grupos CPP, CS, DL, DT, DC e DA com as atribuições de
 * mão de obra, gastos gerais e depreciação) e, para escolher antes do item, as linhas de negócio e os agrupamentos de centros. O CS
 * (17/12/2026): o CSM e o CSC somados, como nos DREs (custosDeServicosAgrupados.linhasComOCS).
 */

type Db = ReturnType<typeof getPrismaClient>;

// Os agrupadores S/ Centro de Custo no item [DREC] (17/12/2026, no lugar do "(sem centro de custo da controladoria)"): gruposSemCentro.ts.
export { AGRUPADORES_SEM_CENTRO, PREFIXO_SEM_CENTRO, rotuloDoAgrupamento };
type Opcao = { valor: string; rotulo: string; grupos: string[] };

const partes = (codigo: string) => codigo.split(".");

/** Os grupos em que as mesmas descrições se repetem em cada atribuição (Remunerações CLT na MOD e na MOI, por exemplo). */
const COM_ATRIBUICAO = new Set(["CP", "CS", "CSM", "CSC"]);

/**
 * O rótulo de uma linha da DRE no montador das fórmulas (a DRE (Unidades), a DRE (Linhas) e a DRE (Centros de Custo)): a sigla do grupo,
 * a descrição e "(total)" nos totais. No CP e no CS (17/12/2026, pedido do Adão), também a sigla da atribuição entre as duas — CP › MOD ›
 * Remunerações CLT —, como a coluna Grupo da Estrutura da DRE.
 */
export function rotuloDaLinhaNaFormula(l: { grupoSigla: string; atribuicaoSigla?: string | null; descricao: string; tipo: string }) {
  const grupo = siglaNaTela(l.grupoSigla);
  const atribuicao = COM_ATRIBUICAO.has(grupo) && l.atribuicaoSigla ? `${l.atribuicaoSigla} › ` : "";
  return `${grupo} › ${atribuicao}${l.descricao}${l.tipo === "ITEM" ? "" : " (total)"}`;
}

/** As linhas de negócio pelo código, com o nome do exercício mais recente, na ordem das unidades e do cadastro. */
export async function linhasDeNegocio(db: Db) {
  const ls = await db.linha.findMany({
    where: { tipo: { in: ["PRODUTO", "OBRA"] } },
    orderBy: { exercicio: "desc" },
    select: { codigo: true, nome: true, ordem: true, unidadeNegocio: { select: { codigo: true } } },
  });
  const porCodigo = new Map<string, { codigo: string; nome: string; ordem: number; unidade: number }>();
  for (const l of ls) {
    const unidade = l.unidadeNegocio?.codigo ?? 0;
    if (unidade < 1 || unidade > 3 || porCodigo.has(l.codigo)) continue;
    porCodigo.set(l.codigo, { codigo: l.codigo, nome: l.nome, ordem: l.ordem, unidade });
  }
  return [...porCodigo.values()].sort((a, b) => a.unidade - b.unidade || a.ordem - b.ordem);
}

/**
 * Os agrupamentos de centros de custo (o Centro de Custo da Controladoria), em ordem alfabética; `todos`, também os dos inativos. Os
 * centros sem o Centro de Custo da Controladoria ficam de fora: no lugar deles, os agrupadores S/ Centro de Custo (17/12/2026).
 */
export async function agrupamentosDeCentros(db: Db, todos = false) {
  const cs = await db.centroCusto.findMany({ where: todos ? {} : { ativo: true }, select: { nomeControladoria: true } });
  return [...new Set(cs.map(grupoDoCentro))].filter((g) => g !== SEM_AGRUPAMENTO).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export async function opcoesDaDREDasAbas(db: Db): Promise<Opcao[]> {
  const [est, linhas, grupos] = await Promise.all([estruturaDaDRE(), linhasDeNegocio(db), agrupamentosDeCentros(db)]);
  const daAbaLinhas = escopo(est, DO_RESULTADO);
  const atribuicoes = atribuicoesDoCentro(est);
  const daAbaCentros = (codigo: string, tipo: string) => {
    const p = partes(codigo);
    if (!TOTAIS_DO_CENTRO.has(p[0])) return false;
    return p.length === 2 ? tipo !== "ITEM" : atribuicoes.has(prefixoDaAtribuicao(codigo));
  };
  const rotulo = rotuloDaLinhaNaFormula;
  const semSecao = est.filter((l) => l.tipo !== "SECAO");
  // O CSM e o CSC somados nas linhas do CS (17/12/2026, pedido do Adão: como nos DREs).
  return [
    ...linhas.map((l) => ({ valor: `DREL_LINHA|${l.codigo}`, rotulo: l.nome, grupos: ["DREL_LINHA"] })),
    ...linhasComOCS(semSecao.filter((l) => daAbaLinhas.has(l.codigo))).map((l) => ({ valor: `DREL|${l.codigo}`, rotulo: rotulo(l), grupos: ["DREL"] })),
    // Os agrupadores S/ Centro de Custo primeiro, como nas listas dos Resultados; depois os agrupamentos de centros.
    ...AGRUPADORES_SEM_CENTRO.map((a) => ({ valor: `DREC_GRUPO|${a.valor}`, rotulo: a.rotulo, grupos: ["DREC_GRUPO"] })),
    ...grupos.map((g) => ({ valor: `DREC_GRUPO|${g}`, rotulo: g, grupos: ["DREC_GRUPO"] })),
    ...linhasComOCS(semSecao.filter((l) => daAbaCentros(l.codigo, l.tipo))).map((l) => ({ valor: `DREC|${l.codigo}`, rotulo: rotulo(l), grupos: ["DREC"] })),
  ];
}
