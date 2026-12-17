import { readFile } from "node:fs/promises";

import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { chaveDaLinha, linhasPorChave } from "../../lib/linhas.js";
import { caminhoDoArquivo } from "../importacoes/arquivosImportados.js";
import { garantirObras } from "../importacoes/listas/obras.js";
import { lerEstoqueDoRm, type SaldoDoRm } from "../importacoes/rm/fontesRm.js";
import { ehRetratoDoRm, lerRetrato, type ParteDoRetrato } from "../importacoes/rm/retratoDoRm.js";

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;
type Banco = Prisma.TransactionClient | ReturnType<typeof getPrismaClient>;

/**
 * O estoque pelo TOTVS RM (15/12/2026, Fase 2 do SIG; decisão do Adão: o volume do RM e o valor de custo do RM): a posição das
 * peças acabadas numa data de corte (a ficha físico-financeira, sentença BPM.CONTR.015.1), por obra e linha, ligada às obras
 * do SIG. Serve ao Saldo do Estoque do mês (o saldo da competência) e ao Saldo Inicial do Estoque (o primeiro mês).
 */

/** O saldo do RM numa obra do SIG. */
export type SaldoNaObra = { obra: string; linha: string; pecas: number; volume: Decimal; valor: Decimal };

/** O número da obra no código dela ("L488603" → 488603; "M9999" → 9999); sem dígitos, null. */
const numeroDaObra = (codigo: string) => {
  const d = codigo.replace(/\D/g, "");
  return d ? Number(d) : null;
};

/**
 * A obra do SIG de cada saldo do RM, pelo número da obra (a letra do código pode ser outra no RM: M488603 × L488603). Com mais
 * de uma obra do mesmo número no SIG, a do código do projeto do RM (ou a primeira); sem nenhuma, o código do RM (a obra é
 * criada na gravação, como na importação das listas). Saldos que caem na mesma obra e linha são somados.
 */
export async function ligarAsObras(db: Banco, saldos: SaldoDoRm[]): Promise<SaldoNaObra[]> {
  const porNumero = new Map<number, string[]>();
  for (const o of await db.obra.findMany({ select: { codigo: true } })) {
    const n = numeroDaObra(o.codigo);
    if (n !== null) porNumero.set(n, [...(porNumero.get(n) ?? []), o.codigo]);
  }
  const juntos = new Map<string, SaldoNaObra>();
  for (const s of saldos) {
    const candidatas = (porNumero.get(s.numero) ?? []).sort();
    const obra = (candidatas.length === 1 ? candidatas[0] : candidatas.find((c) => c === s.projeto) ?? candidatas[0]) ?? s.projeto ?? `M${s.numero}`;
    const chave = `${obra}|${s.linha}`;
    const j = juntos.get(chave) ?? { obra, linha: s.linha, pecas: 0, volume: new Decimal(0), valor: new Decimal(0) };
    j.pecas += s.pecas;
    j.volume = j.volume.plus(s.volume);
    j.valor = j.valor.plus(s.valor);
    juntos.set(chave, j);
  }
  return [...juntos.values()];
}

/** Os saldos de uma parte do retrato do RM, já nas obras do SIG. */
export const saldosDaParte = (db: Banco, parte: ParteDoRetrato) => ligarAsObras(db, lerEstoqueDoRm(parte.linhas));

/** A data de corte da posição (dd/mm/aaaa), dos parâmetros guardados no retrato. */
export const dataDeCorte = (parte: ParteDoRetrato) => (parte.parametros?.P_DT_FIM ? String(parte.parametros.P_DT_FIM) : null);

/** O Saldo do Estoque em vigor na competência (a importação do RM concluída e não substituída), ou null. */
export async function estoqueDoRmEmVigor(competenciaId: string) {
  const imp = await getPrismaClient().importacao.findFirst({
    where: { competenciaId, tipo: "ESTOQUE", status: "CONCLUIDA", substituidaEm: null, comparacao: false },
    orderBy: { importadoEm: "desc" },
    select: { id: true, hashArquivo: true, importadoEm: true, nomeArquivo: true },
  });
  if (!imp) return null;
  let conteudo: Buffer;
  try {
    conteudo = await readFile(caminhoDoArquivo(imp.hashArquivo));
  } catch {
    return null;
  }
  if (!ehRetratoDoRm(conteudo)) return null;
  const parte = lerRetrato(conteudo, imp.hashArquivo).tipos.ESTOQUE;
  return parte ? { importacao: imp, parte } : null;
}

/**
 * Grava o saldo da competência com os saldos do RM: o volume e o valor de custo de cada obra e linha; o movimento é a diferença
 * para o saldo anterior (o saldo inicial importado, no primeiro mês, ou o do mês anterior), e o preço médio, o custo por m³.
 */
export async function gravarSaldosDoRm(tx: Prisma.TransactionClient, competencia: { id: string; ano: number; mes: number }, saldos: SaldoNaObra[]) {
  const { porCodigo, criadas } = await garantirObras(tx, new Map(saldos.map((s) => [s.obra, null])));
  const linhas = linhasPorChave(await tx.linha.findMany({ where: { tipo: "PRODUTO" }, select: { id: true, nome: true, codigo: true } }));
  const doSaldo = { saldoVolume: true, saldoValor: true, linhaTexto: true, obraId: true, obra: { select: { codigo: true } } } as const;
  let anteriores = await tx.estoqueSaldoInicial.findMany({ where: { competenciaId: competencia.id }, select: doSaldo });
  if (anteriores.length === 0) {
    const a = competencia.mes === 1 ? { ano: competencia.ano - 1, mes: 12 } : { ano: competencia.ano, mes: competencia.mes - 1 };
    const ca = await tx.competencia.findUnique({ where: { ano_mes: a }, select: { id: true } });
    anteriores = ca ? await tx.estoqueSaldo.findMany({ where: { competenciaId: ca.id }, select: doSaldo }) : [];
  }
  // O saldo anterior zerado não volta (senão as linhas zeradas se repetiriam todo mês).
  const anterior = new Map(anteriores.filter((x) => !x.saldoVolume.isZero() || !x.saldoValor.isZero()).map((x) => [`${x.obra.codigo}|${x.linhaTexto}`, x]));
  const doRm = new Map(saldos.map((s) => [`${s.obra}|${s.linha}`, s]));
  // As obras e linhas do saldo anterior que o RM não tem mais ficam com saldo zero (o movimento as zera).
  const chaves = [...new Set([...doRm.keys(), ...anterior.keys()])];
  const zero = new Decimal(0);
  const agora = new Date();
  const dados = chaves.map((k) => {
    const s = doRm.get(k);
    const a = anterior.get(k);
    const linha = k.slice(k.lastIndexOf("|") + 1);
    const saldoVolume = s?.volume ?? zero;
    const saldoValor = s?.valor ?? zero;
    return {
      competenciaId: competencia.id,
      obraId: s ? porCodigo.get(s.obra)! : a!.obraId,
      linhaId: linhas.get(chaveDaLinha(linha))?.id ?? null,
      linhaTexto: linha,
      movimentoVolume: saldoVolume.minus(a?.saldoVolume ?? zero),
      movimentoValor: saldoValor.minus(a?.saldoValor ?? zero),
      precoMovimento: null,
      criterio: null,
      saldoVolume,
      saldoValor,
      // O custo médio por m³.
      precoMedio: saldoVolume.isZero() ? zero : saldoValor.div(saldoVolume).toDecimalPlaces(2),
      apuradoEm: agora,
    };
  });
  await tx.estoqueSaldo.deleteMany({ where: { competenciaId: competencia.id } });
  await tx.estoqueSaldo.createMany({ data: dados });
  return { saldos: dados.length, obrasCriadas: criadas };
}
