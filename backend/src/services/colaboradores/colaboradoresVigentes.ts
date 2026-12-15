import { centrosPelaIdentidade, unidadesPelaIdentidade } from "./cadastrosPelaIdentidade.js";
import type { getPrismaClient } from "../../config/prisma.js";
import type { NaturezaMovimentacao, VinculoColaborador } from "../../generated/prisma/enums.js";
import { unidadesDoQuadro } from "./unidadeDoColaborador.js";

type Db = ReturnType<typeof getPrismaClient>;

/**
 * O Quadro de Lotação vigente por colaborador (10/12/2026, pedido do Adão: a lupa da Matrícula no modal Nova Movimentação, e o centro
 * de custo, o tipo e o cargo que a movimentação puxa pela matrícula): o Lançamento Inicial com as movimentações aprovadas que têm a
 * matrícula, em ordem — a Admissão põe o colaborador, a Demissão o tira e a Atualização muda o centro, o tipo e o cargo dele (o Tipo
 * de Movimentação do cadastro). As movimentações sem matrícula (as vagas) e as dos tipos sem o Tipo de Movimentação não mudam ninguém.
 * O colaborador do Lançamento Inicial sem matrícula fica na lista, sem ela.
 */
export type ColaboradorVigente = { matricula: number | null; unidadeNegocioId: string | null; vinculo: VinculoColaborador; funcaoId: string; centroCustoId: string };
export type MovimentoDoColaborador = {
  matricula: number | null;
  natureza: NaturezaMovimentacao | null;
  status: string;
  centroCustoId: string;
  vinculo: VinculoColaborador;
  funcaoId: string;
};

/** A conta (uma função pura, para os testes): `movimentos` em ordem; `unidadeDe`, a unidade de quem entra ou muda de centro. */
export function colaboradoresVigentes(
  carga: ColaboradorVigente[],
  movimentos: MovimentoDoColaborador[],
  unidadeDe: (centro: string, funcao?: string) => string | null,
): ColaboradorVigente[] {
  const semMatricula = carga.filter((i) => i.matricula === null);
  const porMatricula = new Map<number, ColaboradorVigente>();
  for (const i of carga) if (i.matricula !== null) porMatricula.set(i.matricula, { ...i });
  for (const m of movimentos) {
    if (m.status !== "APROVADA" || m.matricula === null) continue;
    const novo = { centroCustoId: m.centroCustoId, vinculo: m.vinculo, funcaoId: m.funcaoId };
    if (m.natureza === "ADMISSAO") porMatricula.set(m.matricula, { matricula: m.matricula, ...novo, unidadeNegocioId: unidadeDe(m.centroCustoId, m.funcaoId) });
    else if (m.natureza === "DEMISSAO") porMatricula.delete(m.matricula);
    else if (m.natureza === "ATUALIZACAO") {
      const x = porMatricula.get(m.matricula);
      // Na troca de centro, a unidade do centro novo (a regra do Painel de Bordo); no mesmo centro, a do colaborador.
      if (x) porMatricula.set(m.matricula, { ...x, ...novo, unidadeNegocioId: x.centroCustoId === m.centroCustoId ? x.unidadeNegocioId : (unidadeDe(m.centroCustoId, m.funcaoId) ?? x.unidadeNegocioId) });
    }
  }
  return [...semMatricula, ...porMatricula.values()];
}

const ordem = (c: { ano: number; mes: number }) => c.ano * 12 + c.mes;
const rotuloDoCentro = (c: { codigoRM: string | null; nomeRM: string }) => `${c.codigoRM ? `${c.codigoRM} · ` : ""}${c.nomeRM}`;

/**
 * O quadro vigente no fim de uma competência do Quadro de Lotação: o Lançamento Inicial com as movimentações aprovadas das competências
 * até ela, com os nomes da unidade, do cargo e do centro, na ordem do Lançamento Inicial (o centro, o cargo e a matrícula). Com
 * `semMovimentacao` (15/12/2026, o Editar das movimentações): o quadro sem aquela movimentação, como se ela ainda não existisse.
 */
export async function vigentesAte(db: Db, ano: number, mes: number, semMovimentacao?: string) {
  const [carga, competencias, centros] = await Promise.all([
    db.colaboradorCargaInicial.findMany({ select: { matricula: true, unidadeNegocioId: true, vinculo: true, funcaoId: true, centroCustoId: true } }),
    db.colaboradorCompetencia.findMany({ select: { id: true, ano: true, mes: true } }),
    // Pela identidade (14/12/2026, os Exercícios: cadastrosPelaIdentidade.ts).
    centrosPelaIdentidade(db).then((m) => [...m.values()]),
  ]);
  const ate = competencias.filter((c) => ordem(c) <= ordem({ ano, mes }));
  const ordemDe = new Map(ate.map((c) => [c.id, ordem(c)]));
  const movs = (
    await db.colaboradorMovimentacao.findMany({
      where: { competenciaId: { in: ate.map((c) => c.id) }, status: "APROVADA", matricula: { not: null }, ...(semMovimentacao ? { id: { not: semMovimentacao } } : {}) },
      select: { competenciaId: true, data: true, registradaEm: true, matricula: true, status: true, centroCustoId: true, vinculo: true, funcaoId: true, tipoMovimentacao: { select: { natureza: true } } },
    })
  ).sort((a, b) => ordemDe.get(a.competenciaId)! - ordemDe.get(b.competenciaId)! || a.data.getTime() - b.data.getTime() || a.registradaEm.getTime() - b.registradaEm.getTime());
  const unidadeDe = unidadesDoQuadro(carga, new Map(centros.map((c) => [c.id, c.unidadeNegocioId])));
  const vigentes = colaboradoresVigentes(
    carga,
    movs.map((m) => ({ ...m, natureza: m.tipoMovimentacao.natureza })),
    unidadeDe,
  );
  const [unidades, funcoes] = await Promise.all([
    unidadesPelaIdentidade(db).then((m) => [...m.values()]),
    db.colaboradorFuncao.findMany({ where: { id: { in: [...new Set(vigentes.map((v) => v.funcaoId))] } }, select: { id: true, nome: true } }),
  ]);
  const centroDe = new Map(centros.map((c) => [c.id, c]));
  const unidadeNome = new Map(unidades.map((u) => [u.id, u.nome]));
  const funcaoNome = new Map(funcoes.map((f) => [f.id, f.nome]));
  return vigentes
    .map((v) => {
      const c = centroDe.get(v.centroCustoId);
      return {
        ...v,
        unidade: v.unidadeNegocioId ? (unidadeNome.get(v.unidadeNegocioId) ?? null) : null,
        funcao: funcaoNome.get(v.funcaoId) ?? "",
        centroCusto: c ? rotuloDoCentro(c) : "",
        codigoDoCentro: c?.codigoRM ?? "",
      };
    })
    .sort(
      (a, b) =>
        a.codigoDoCentro.localeCompare(b.codigoDoCentro, "pt-BR") ||
        a.funcao.localeCompare(b.funcao, "pt-BR") ||
        (a.matricula ?? Number.MAX_SAFE_INTEGER) - (b.matricula ?? Number.MAX_SAFE_INTEGER),
    )
    .map(({ codigoDoCentro: _c, ...v }) => v);
}
