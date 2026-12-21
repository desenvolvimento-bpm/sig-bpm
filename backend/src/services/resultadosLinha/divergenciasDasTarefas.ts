import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { nomeDaUnidade } from "../cadastros/nomesDasUnidades.js";
import { plural } from "../../utils/plural.js";
import { COLUNAS_DA_TAREFA, numeroDaObra } from "./alocacaoNasLinhas.js";
import type { LinhaDoNegocio } from "./basesDasLinhas.js";
import type { CustoSemTarefa, TarefaSemLinha } from "./resultadosLinhaService.js";

/**
 * As divergências das tarefas sem linha e sem regra (01/12/2026, pedido do Adão): na etapa Linhas, a tarefa preenchida dos
 * documentos (requisições e notas fiscais) de um grupo — a conta, o centro e a filial do balancete — sem linha na unidade do custo
 * (sem correspondência, ou ligada só a linhas de outras unidades) segue a ordem da Alocação nas Linhas; quando nenhuma regra leva
 * a parte dela (a regra do centro, a obra, o percentual fixo ou a regra do rateio) e ela vai pelo volume da unidade ou fica Sem
 * Linha, vira uma divergência da competência, com esse custo. A cada apuração as da competência se refazem: a aberta que não
 * aparece mais (a tarefa ganhou a linha ou a regra, ou o documento saiu) fica resolvida pela reapuração; a de valor novo é
 * atualizada; a justificada com o mesmo valor não se repete. A tarefa vazia não gera divergência.
 *
 * E as da Sem Tarefa (01/12/2026, pedido do Adão), tipo SEM_TAREFA: a parte dos documentos de um centro de obra com tarefas sem linha
 * na coluna do custo (02/12/2026, pedido do Adão: a Correspondência por coluna; a tarefa vazia e o lançamento sem documento vão pelo
 * Rateio sem Tarefa sem divergência, com o aviso nas Linhas) foi às linhas pelo Rateio sem Tarefa da Origem. Uma por unidade e conta (pedido do Adão: agrupadas por conta, para não haver linhas demais
 * para tratar), com os centros de obra, os motivos, o valor e as linhas de cada um na descrição; na reapuração, a da mesma unidade
 * e conta é atualizada (o valor e a descrição), e a que não aparece mais fica resolvida pela reapuração.
 */

const Decimal = Prisma.Decimal;
const CENTAVO = 0.005;
/** A unidade no início do texto da divergência da Sem Tarefa ("Sem Tarefa em Serviços · conta …"). */
const unidadeDoTexto = (descricao: string | null) => /^Sem Tarefa em ([^·(]+)/.exec(descricao ?? "")?.[1].trim() ?? "";
/**
 * A chave de uma divergência: na Tarefa sem linha, a filial, o centro, a conta e a descrição (que traz a tarefa e a unidade); na
 * Sem Tarefa, a conta e a unidade (a descrição muda com os centros e os valores).
 */
const chaveDa = (d: { tipo: string; filial: number | null; codigoCentroCusto: string | null; codigoConta: string | null; descricao: string | null }) =>
  d.tipo === "SEM_TAREFA"
    ? `SEM_TAREFA|${d.codigoConta ?? ""}|${unidadeDoTexto(d.descricao)}`
    : `${d.tipo}|${d.filial ?? ""}|${d.codigoCentroCusto ?? ""}|${d.codigoConta ?? ""}|${d.descricao ?? ""}`;
/** Quantos centros de obra a descrição da Sem Tarefa mostra, pelo valor (os demais, num total). */
const CENTROS_NA_DESCRICAO = 10;
const reais = (x: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(x);

/**
 * Os motivos de um grupo da Sem Tarefa, no texto da divergência (sem valores, para a chave não mudar com eles): as tarefas sem linha na
 * coluna do custo (02/12/2026: a tarefa vazia e o lançamento sem documento não geram mais divergência).
 */
export function motivosDaSemTarefa(c: Pick<CustoSemTarefa, "tarefas">, nomeDaLinha: (id: string) => string | null): string[] {
  return c.tarefas.map((t) => {
    const ligadas = t.linhaIds.map(nomeDaLinha).filter((x): x is string => !!x);
    return `tarefa ${t.tarefa} ${ligadas.length ? `ligada a ${ligadas.join(" e ")} em outras colunas` : "sem correspondência"}`;
  });
}

/**
 * A parte das tarefas sem linha num grupo da Sem Tarefa (02/12/2026): o valor dos documentos delas sobre o do grupo (as tarefas, a tarefa
 * vazia e o balancete sem documento); o resto foi pelo Rateio sem Tarefa sem divergência.
 */
export function parteDasTarefas(c: Pick<CustoSemTarefa, "tarefas" | "vazia" | "documentos" | "balancete">) {
  const tarefas = c.tarefas.reduce((t, x) => t + Math.max(x.valor, 0), 0);
  const base = tarefas + Math.max(c.vazia, 0) + Math.max(c.balancete - c.documentos, 0);
  return base > 0 ? tarefas / base : 0;
}

export async function sincronizarDivergenciasDasTarefas(competenciaId: string, tarefas: TarefaSemLinha[], linhas: LinhaDoNegocio[], semTarefa: CustoSemTarefa[] = []) {
  const prisma = getPrismaClient();
  const [contas, centros, obras, existentes, doBalancete] = await Promise.all([
    prisma.contaResultado.findMany({ select: { id: true, reduzido: true, descricao: true } }),
    prisma.centroCusto.findMany({ where: { codigoRM: { not: null } }, select: { id: true, codigoRM: true, nomeControladoria: true, nomeRM: true } }),
    prisma.obra.findMany({ select: { codigo: true, nome: true } }),
    prisma.divergencia.findMany({
      where: { competenciaId, tipo: { in: ["TAREFA", "SEM_TAREFA"] } },
      select: { id: true, tipo: true, status: true, filial: true, codigoCentroCusto: true, codigoConta: true, descricao: true, valorRecebido: true },
    }),
    // A importação do balancete da competência: a da divergência da Sem Tarefa sem documento com tarefa.
    semTarefa.some((c) => !c.importacaoId) ? prisma.lancamentoContabil.findFirst({ where: { competenciaId }, select: { importacaoId: true } }) : Promise.resolve(null),
  ]);
  const conta = new Map(contas.map((c) => [c.reduzido, c]));
  const centro = new Map(centros.map((c) => [c.codigoRM!, c]));
  const obraDoNumero = new Map(obras.map((o) => [numeroDaObra(o.codigo), o]));
  const linha = new Map(linhas.map((l) => [l.id, l]));
  const nomeDoCentro = (codigo: string | null, doDocumento: string | null) => {
    if (!codigo) return "sem centro";
    const c = centro.get(codigo);
    const obra = /^1\.9[89]\./.test(codigo) ? obraDoNumero.get(numeroDaObra(codigo)) : undefined;
    const nome = c?.nomeControladoria ?? c?.nomeRM ?? obra?.nome ?? doDocumento;
    return nome ? `${codigo} ${nome}` : codigo;
  };

  // As de hoje, pela chave da divergência (o tipo, a filial, o centro, a conta e a descrição, que traz a tarefa e a unidade).
  const deHoje = new Map<string, Prisma.DivergenciaCreateManyInput>();
  const juntar = (x: Prisma.DivergenciaCreateManyInput & { tipo: "TAREFA" | "SEM_TAREFA"; filial: number | null; codigoCentroCusto: string | null; codigoConta: string | null; descricao: string }) => {
    const k = chaveDa(x);
    const ja = deHoje.get(k);
    if (ja) {
      // O mesmo grupo vindo de duas partes (o direto e um rateio): soma.
      const custo = (ja.valorRecebido as Prisma.Decimal).plus(x.valorRecebido as Prisma.Decimal);
      deHoje.set(k, { ...ja, valorRecebido: custo, diferenca: custo });
    } else deHoje.set(k, x);
  };
  for (const t of tarefas) {
    const c = t.reduzido ? conta.get(t.reduzido) : undefined;
    const ligadas = t.linhaIds.flatMap((id) => linha.get(id) ?? []).map((l) => `${l.nome} (${nomeDaUnidade(l.unidade)})`);
    const porque = ligadas.length ? `ligada a ${ligadas.join(" e ")}` : "sem correspondência";
    const destino = t.passo === "UNIDADE" ? "foi pelo Volume da Unidade" : "ficou Sem Linha";
    const descricao = `Tarefa ${t.tarefa} sem linha e sem regra em ${nomeDaUnidade(t.unidade)} (${porque}; ${destino}) · Filial ${t.filial ?? "—"} · ${nomeDoCentro(t.codigoCentro, t.nomeCentro)} · conta ${t.reduzido ?? "—"}${c ? ` ${c.descricao}` : ""}`;
    const x = {
      competenciaId,
      tipo: "TAREFA" as const,
      importacaoId: t.importacaoId,
      filial: t.filial,
      codigoCentroCusto: t.codigoCentro,
      codigoConta: t.reduzido,
      contaResultadoId: c?.id ?? null,
      centroCustoId: t.codigoCentro ? (centro.get(t.codigoCentro)?.id ?? null) : null,
      descricao,
      valorGravado: new Decimal(0),
      valorRecebido: new Decimal(t.custo.toFixed(2)),
      diferenca: new Decimal(t.custo.toFixed(2)),
      impacto: new Decimal(t.documentos.toFixed(2)),
    };
    juntar(x);
  }
  // As da Sem Tarefa (01/12/2026): o grupo de lançamentos e a unidade, com os motivos.
  const nomeDaLinha = (id: string) => {
    const l = linha.get(id);
    return l ? `${l.nome} (${nomeDaUnidade(l.unidade)})` : null;
  };
  // Uma por unidade e conta: os grupos de lançamentos (centro e filial) da conta juntos, com os centros na descrição.
  // Só a parte das tarefas sem linha na coluna (02/12/2026): o valor e as linhas do grupo nessa proporção.
  const porConta = new Map<string, CustoSemTarefa[]>();
  for (const t of semTarefa) {
    const parte = t.tarefas.length ? parteDasTarefas(t) : 0;
    if (Math.abs(t.custo * parte) < CENTAVO) continue;
    const k = `${t.unidade}|${t.reduzido ?? ""}`;
    const g = { ...t, custo: t.custo * parte, documentos: t.tarefas.reduce((s, x) => s + x.valor, 0), linhas: Object.fromEntries(Object.entries(t.linhas ?? {}).map(([id, v]) => [id, v * parte])) };
    porConta.set(k, [...(porConta.get(k) ?? []), g]);
  }
  for (const grupos of porConta.values()) {
    const importacaoId = grupos.find((g) => g.importacaoId)?.importacaoId ?? doBalancete?.importacaoId;
    if (!importacaoId) continue;
    const { unidade: u, reduzido } = grupos[0];
    const c = reduzido ? conta.get(reduzido) : undefined;
    const unidade = nomeDaUnidade(u);
    // Os centros de obra da conta, do maior valor ao menor, com os motivos de cada um.
    const porCentro = new Map<string, { nome: string; custo: number; motivos: Set<string>; linhas: Map<string, number> }>();
    for (const g of grupos) {
      const k = g.codigoCentro ?? "";
      const x = porCentro.get(k) ?? { nome: nomeDoCentro(g.codigoCentro, g.nomeCentro), custo: 0, motivos: new Set<string>(), linhas: new Map<string, number>() };
      x.custo += g.custo;
      for (const m of motivosDaSemTarefa(g, nomeDaLinha)) x.motivos.add(m);
      for (const [id, v] of Object.entries(g.linhas ?? {})) x.linhas.set(id, (x.linhas.get(id) ?? 0) + v);
      porCentro.set(k, x);
    }
    const centrosDaConta = [...porCentro.values()].filter((x) => Math.abs(x.custo) >= CENTAVO).sort((a, b) => Math.abs(b.custo) - Math.abs(a.custo));
    if (!centrosDaConta.length) continue;
    // As linhas a que o custo do centro foi, da maior para a menor.
    const paraAs = (m: Map<string, number>) =>
      [...m]
        .filter(([, v]) => Math.abs(v) >= CENTAVO)
        .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
        .map(([id]) => linha.get(id)?.nome ?? "Sem Linha")
        .join(", ");
    const mostrados = centrosDaConta.slice(0, CENTROS_NA_DESCRICAO).map((x) => `${x.nome} (${[...x.motivos].join("; ")}): ${reais(x.custo)}, em ${paraAs(x.linhas) || "—"}`);
    const resto = centrosDaConta.slice(CENTROS_NA_DESCRICAO);
    if (resto.length) mostrados.push(`e mais ${resto.length} ${plural(resto.length, "centro", "centros")}: ${reais(resto.reduce((t, x) => t + x.custo, 0))}`);
    const n = centrosDaConta.length;
    const coluna = COLUNAS_DA_TAREFA.find((x) => x.coluna === grupos[0].coluna)?.rotulo ?? unidade;
    const descricao =
      `Sem Tarefa em ${unidade} · conta ${reduzido ?? "—"}${c ? ` ${c.descricao}` : ""} · ${n} ${plural(n, "centro de obra", "centros de obra")} com tarefas sem ` +
      `linha na coluna ${coluna} (Cadastros Gerais › Controladoria › Tarefas): a parte delas foi às linhas pelo Rateio sem Tarefa · ${mostrados.join(" · ")}`;
    const filiais = new Set(grupos.map((g) => g.filial));
    const custo = grupos.reduce((t, g) => t + g.custo, 0);
    juntar({
      competenciaId,
      tipo: "SEM_TAREFA" as const,
      importacaoId,
      filial: filiais.size === 1 ? [...filiais][0] : null,
      codigoCentroCusto: null,
      codigoConta: reduzido,
      contaResultadoId: c?.id ?? null,
      centroCustoId: null,
      descricao,
      valorGravado: new Decimal(0),
      valorRecebido: new Decimal(custo.toFixed(2)),
      diferenca: new Decimal(custo.toFixed(2)),
      impacto: new Decimal(grupos.reduce((t, g) => t + g.documentos, 0).toFixed(2)),
    });
  }

  const agora = new Date();
  let resolvidas = 0;
  let atualizadas = 0;
  let mantidas = 0;
  const operacoes: Prisma.PrismaPromise<unknown>[] = [];
  const tratadas = new Set<string>();
  for (const e of existentes) {
    const k = chaveDa(e);
    const hoje = deHoje.get(k);
    if (e.status === "ABERTA") {
      // Sem a de hoje, ou repetida (a mesma conta e unidade já tratada por outra aberta): resolvida pela reapuração.
      if (!hoje || Math.abs(Number(hoje.valorRecebido)) < CENTAVO || tratadas.has(k)) {
        operacoes.push(
          prisma.divergencia.update({
            where: { id: e.id },
            data: {
              status: "RESOLVIDA_POR_REAPURACAO",
              justificativa:
                e.tipo === "SEM_TAREFA"
                  ? "Na reapuração, o custo deixou de ir pelo Rateio sem Tarefa (a tarefa ganhou a linha na unidade, ou o lançamento saiu)."
                  : "Na reapuração, a tarefa passou a ter linha na unidade (ou os documentos saíram).",
              tratadaEm: agora,
            },
          }),
        );
        resolvidas++;
      } else {
        // O valor novo (e, na Sem Tarefa, os centros da descrição): atualizada.
        if (Math.abs(Number(hoje.valorRecebido) - Number(e.valorRecebido)) >= CENTAVO || (hoje.descricao ?? null) !== e.descricao) {
          operacoes.push(
            prisma.divergencia.update({
              where: { id: e.id },
              data: { valorRecebido: hoje.valorRecebido, diferenca: hoje.diferenca, impacto: hoje.impacto, descricao: hoje.descricao, detectadaEm: agora },
            }),
          );
          atualizadas++;
        }
        mantidas++;
        tratadas.add(k);
      }
    } else if (e.status === "JUSTIFICADA" && hoje && Math.abs(Number(hoje.valorRecebido) - Number(e.valorRecebido)) < CENTAVO) {
      // Justificada com o mesmo valor: não se repete.
      tratadas.add(k);
    }
  }
  const novas = [...deHoje].filter(([k, x]) => !tratadas.has(k) && Math.abs(Number(x.valorRecebido)) >= CENTAVO).map(([, x]) => x);
  if (novas.length) operacoes.push(prisma.divergencia.createMany({ data: novas }));
  if (operacoes.length) await prisma.$transaction(operacoes);
  return { abertas: novas.length + mantidas, novas: novas.length, atualizadas, resolvidas };
}
