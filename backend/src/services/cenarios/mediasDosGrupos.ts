import { Prisma } from "../../generated/prisma/client.js";
import type { LinhaEstrutura } from "../dre/apuracaoUnidades.js";
import { contasDoGrupo, type GrupoDoCenario } from "./centrosCenario.js";
import { ITENS_DOS_ENCARGOS, itemDosEncargos } from "./encargosCenario.js";
import { ligarGrupos } from "./ligacaoDosGrupos.js";
import { VENDAS_LOTACAO } from "./lotacaoCenario.js";
import { VENDA_DA_BASE } from "./maoDeObraDasMedias.js";
import { lerRealocacoes, type Realocacoes } from "./realocacoesCenario.js";
import { semOGrupoDaLinha } from "../dre/descricaoDeOrigem.js";

/**
 * A Média de Referência dos grupos de centros acompanha os centros (08/12/2026, pedido do Adão: no Orçamento Empresarial 2027,
 * com SEGURANÇA (FOR) juntado a SEGURANÇA (CRI), o Ritmo Realizado do grupo trazia só o realizado do CRI). Os valores dos centros
 * do cenário (`cenarios_centros`) e as premissas da unidade 0 ficam pelo nome do grupo; o realizado da referência é dos centros e
 * vai com eles:
 * - ao juntar grupos na aba Centros de Custo das Configurações (o último centro de um grupo vai para um grupo que já existe), a Média
 *   de Referência do grupo que sai (o mês 0) soma na do grupo que recebe o centro (`juntarMediasDoGrupo`);
 * - na Referência por outro cenário analítico, os valores de cada grupo da origem vão para o grupo do cenário com os mesmos centros
 *   (pelo centro de origem ou pelo Código RM, como ligacaoDosGrupos.ts), e os grupos que caem no mesmo somam (`noGrupoDoCenario`).
 * Cada conta vai para a de mesma atribuição e nome no grupo da DRE do grupo de destino (DA.MOI.X → CPP.MOI.X), quando ele é outro.
 */

type Tx = Prisma.TransactionClient;

const VENDA_DOS_BENEFICIOS = itemDosEncargos("BENEFICIOS")!.venda;

/**
 * As premissas de um grupo que somam quando dois grupos se juntam: as em R$ dos Encargos e Benefícios (os Benefícios Adicionais), o
 * Quadro de Lotação e as bases da mão de obra das médias. As outras (os percentuais dos encargos, o marcador da mão de obra das
 * médias) ficam com a do grupo de mesmo nome (ou a do primeiro grupo, em ordem alfabética).
 */
const VENDAS_QUE_SOMAM = new Set<string>([
  ...ITENS_DOS_ENCARGOS.filter((i) => i.und === "R$").map((i) => i.venda),
  ...VENDAS_LOTACAO,
  VENDA_DA_BASE.direta,
  VENDA_DA_BASE.indireta,
]);

/**
 * A conta `codigo` (de um grupo) no grupo `g`: a mesma, se é do grupo; senão, a de mesma atribuição e nome no grupo da DRE dele (10/12/2026:
 * a atribuição do cadastro, semOGrupoDaLinha); sem ela, a mesma.
 */
export function contaNoGrupo(est: LinhaEstrutura[], g: Pick<GrupoDoCenario, "grupoDRE">) {
  const doGrupo = new Map(contasDoGrupo(est, g).map((l) => [semOGrupoDaLinha(l), l.codigo]));
  const codigos = new Set(doGrupo.values());
  const porCodigo = new Map(est.map((l) => [l.codigo, l]));
  return (codigo: string) => {
    if (codigos.has(codigo)) return codigo;
    const l = porCodigo.get(codigo);
    return (l && doGrupo.get(semOGrupoDaLinha(l))) ?? codigo;
  };
}

/**
 * Troca os grupos (e as contas) das realocações: as decisões, as aplicadas, os destinos de cada movimentação (sem repetir o mesmo
 * grupo e conta) e o padrão. `trocar` devolve o grupo novo (null tira o grupo); `conta`, a conta no grupo novo.
 */
export function trocarGruposDasRealocacoes(r: Realocacoes, trocar: (grupo: string) => string | null, conta: (grupo: string, codigo: string) => string = (_g, c) => c): Realocacoes {
  const decisoes = Object.fromEntries(Object.entries(r.decisoes).map(([k, g]) => [k, g ? trocar(g) : g]));
  const aplicadas = Object.fromEntries(
    Object.entries(r.aplicadas).flatMap(([k, a]) => {
      const g = trocar(a.grupo);
      return g ? [[k, { ...a, grupo: g, conta: conta(g, a.conta) }]] : [];
    }),
  );
  const movimentacoes = r.movimentacoes.map((m) => {
    const vistos = new Set<string>();
    const destinos = m.destinos.flatMap((d) => {
      const g = trocar(d.grupo);
      if (!g) return [];
      const c = conta(g, d.conta);
      if (vistos.has(`${g}|${c}`)) return [];
      vistos.add(`${g}|${c}`);
      return [{ ...d, grupo: g, conta: c }];
    });
    return { ...m, destinos, padrao: m.padrao ? trocar(m.padrao) : (m.padrao ?? null) };
  });
  return { ...r, decisoes, aplicadas, movimentacoes };
}

/**
 * Juntar grupos (08/12/2026): a Média de Referência do grupo `de` (o mês 0 dos valores dos centros e dos Benefícios Adicionais) soma
 * na do grupo `para`, e as realocações do `de` passam ao `para` (o realizado delas está nessa média). Roda antes de
 * apagarValoresDoGrupo(`de`), que tira o resto (os meses, o planejado, saem com o grupo, como antes). Devolve quantas contas vieram.
 */
export async function juntarMediasDoGrupo(tx: Tx, cenarioId: string, de: string, para: GrupoDoCenario, est: LinhaEstrutura[]) {
  const naConta = contaNoGrupo(est, para);
  const idDaConta = new Map(est.map((l) => [l.codigo, l.id]));
  const [valores, beneficios] = await Promise.all([
    tx.cenarioCentro.findMany({ where: { cenarioId, grupo: de, mes: 0 }, include: { linhaDRE: { select: { codigo: true } } } }),
    tx.cenarioPremissa.findFirst({ where: { cenarioId, unidade: 0, venda: VENDA_DOS_BENEFICIOS, chave: de, mes: 0 } }),
  ]);
  for (const v of valores) {
    const linhaDREId = idDaConta.get(naConta(v.linhaDRE.codigo)) ?? v.linhaDREId;
    const chave = { cenarioId, grupo: para.grupo, linhaDREId, mes: 0 };
    const atual = await tx.cenarioCentro.findUnique({ where: { cenarioId_grupo_linhaDREId_mes: chave } });
    const valor = new Prisma.Decimal(atual?.valor ?? 0).plus(v.valor);
    await tx.cenarioCentro.upsert({ where: { cenarioId_grupo_linhaDREId_mes: chave }, create: { ...chave, valor }, update: { valor } });
  }
  if (beneficios) {
    const chave = { cenarioId, unidade: 0, venda: VENDA_DOS_BENEFICIOS, chave: para.grupo, mes: 0 };
    const atual = await tx.cenarioPremissa.findUnique({ where: { cenarioId_unidade_venda_chave_mes: chave } });
    const valor = new Prisma.Decimal(atual?.valor ?? 0).plus(beneficios.valor);
    await tx.cenarioPremissa.upsert({ where: { cenarioId_unidade_venda_chave_mes: chave }, create: { ...chave, valor }, update: { valor } });
  }
  const c = await tx.cenario.findUniqueOrThrow({ where: { id: cenarioId }, select: { realocacoes: true } });
  if (c.realocacoes) {
    const r = trocarGruposDasRealocacoes(
      lerRealocacoes(c.realocacoes),
      (g) => (g === de ? para.grupo : g),
      (g, codigo) => (g === para.grupo ? naConta(codigo) : codigo),
    );
    await tx.cenario.update({ where: { id: cenarioId }, data: { realocacoes: r as unknown as Prisma.InputJsonValue } });
  }
  return valores.length;
}

/**
 * A Referência por outro cenário (08/12/2026): o grupo do cenário para cada grupo da origem — o com os mesmos centros (ligarGrupos);
 * sem um só correspondente, o mesmo nome — e as funções que levam as linhas da origem para eles. `foraDoCenario`: os grupos da
 * origem com valores e sem grupo correspondente no cenário (os centros espalhados por vários grupos, ou nenhum centro em comum),
 * que ficam com o nome da origem e não aparecem no cenário (o Histórico os cita).
 */
/**
 * `codigoDeOutro` (14/12/2026, os Exercícios): o código das contas de uma origem com a Estrutura da DRE de outro exercício (o id → o
 * código); as contas dela vão às do cenário pelo código, e a que não existe no exercício do cenário sai.
 */
export function noGrupoDoCenario(est: LinhaEstrutura[], daOrigem: GrupoDoCenario[], doCenario: GrupoDoCenario[], codigoDeOutro?: Map<string, string>) {
  const ligacao = ligarGrupos(daOrigem, doCenario);
  const grupoNoCenario = (grupo: string) => ligacao.get(grupo) ?? grupo;
  const porNome = new Map(doCenario.map((g) => [g.grupo, g]));
  const naConta = new Map(doCenario.map((g) => [g.grupo, contaNoGrupo(est, g)]));
  const conta = (grupo: string, codigo: string) => naConta.get(grupo)?.(codigo) ?? codigo;
  const idDaConta = new Map(est.map((l) => [l.codigo, l.id]));
  const codigoDoId = new Map(est.map((l) => [l.id, l.codigo]));
  const gruposDaOrigem = new Set(daOrigem.map((g) => g.grupo));

  /** Os valores dos centros da origem nos grupos do cenário, somados por grupo, conta e mês. */
  const valores = <T extends { grupo: string; linhaDREId: string; mes: number; valor: Prisma.Decimal }>(xs: T[]) => {
    const soma = new Map<string, T>();
    for (const x of xs) {
      const grupo = grupoNoCenario(x.grupo);
      const daEstrutura = codigoDoId.has(x.linhaDREId);
      const codigo = codigoDoId.get(x.linhaDREId) ?? codigoDeOutro?.get(x.linhaDREId);
      const linhaDREId = (codigo ? idDaConta.get(conta(grupo, codigo)) : undefined) ?? (daEstrutura ? x.linhaDREId : null);
      if (!linhaDREId) continue;
      const k = `${grupo}|${linhaDREId}|${x.mes}`;
      const antes = soma.get(k);
      soma.set(k, { ...x, grupo, linhaDREId, valor: antes ? new Prisma.Decimal(antes.valor).plus(x.valor) : x.valor });
    }
    return [...soma.values()];
  };

  /**
   * As premissas da origem: as da unidade 0 de um grupo vão para o grupo do cenário; quando grupos se juntam, as que somam
   * (VENDAS_QUE_SOMAM) somam e as outras ficam com a do grupo de mesmo nome (ou a do primeiro, em ordem alfabética).
   */
  const premissas = <T extends { unidade: number; venda: string; chave: string; mes: number; valor: Prisma.Decimal }>(xs: T[]) => {
    const doGrupo = (x: T) => x.unidade === 0 && gruposDaOrigem.has(x.chave);
    const ordenadas = [...xs].sort((a, b) => {
      // A do grupo de mesmo nome primeiro; depois, em ordem alfabética.
      const pa = doGrupo(a) && grupoNoCenario(a.chave) === a.chave ? 0 : 1;
      const pb = doGrupo(b) && grupoNoCenario(b.chave) === b.chave ? 0 : 1;
      return pa - pb || a.chave.localeCompare(b.chave, "pt-BR");
    });
    const saida = new Map<string, T>();
    for (const x of ordenadas) {
      const chave = doGrupo(x) ? grupoNoCenario(x.chave) : x.chave;
      const k = `${x.unidade}|${x.venda}|${chave}|${x.mes}`;
      const antes = saida.get(k);
      if (!antes) saida.set(k, { ...x, chave });
      else if (VENDAS_QUE_SOMAM.has(x.venda)) saida.set(k, { ...antes, valor: new Prisma.Decimal(antes.valor).plus(x.valor) });
    }
    return [...saida.values()];
  };

  /** As realocações da origem com os grupos do cenário. */
  const realocacoes = (json: unknown) => trocarGruposDasRealocacoes(lerRealocacoes(json), grupoNoCenario, conta);

  /** Os grupos da origem com valores e sem grupo correspondente no cenário. */
  const foraDoCenario = (comValor: Iterable<string>) => [...new Set(comValor)].filter((g) => !porNome.has(grupoNoCenario(g))).sort((a, b) => a.localeCompare(b, "pt-BR"));

  return { grupoNoCenario, valores, premissas, realocacoes, foraDoCenario };
}
