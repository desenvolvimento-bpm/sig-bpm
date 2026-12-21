import { getPrismaClient } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { plural } from "../../utils/plural.js";
import { apuracaoService } from "../apuracao/apuracaoService.js";
import { auditar } from "../auditoriaService.js";
import { ATRIBUICOES_DOS_CENTROS } from "../cenarios/centrosCenario.js";
import { cenariosService } from "../cenarios/cenariosService.js";
import { alteradoSemRecalcular } from "../cenarios/premissasCenario.js";
import { lerRealocacoes } from "../cenarios/realocacoesCenario.js";
import { RegraMudancaError, SELECAO, subtotalDa, type LinhaDaMudanca } from "./atribuicoesDaEstrutura.js";
import { atribuicaoDaLinha, descricaoDeOrigem } from "./descricaoDeOrigem.js";

/**
 * Os passos guiados das mudanças de atribuição da Estrutura da DRE (10/12/2026, pedido do Adão; a troca em si e as regras:
 * atribuicoesDaEstrutura.ts): as pendências — as competências apuradas antes de uma mudança e com valor na conta, e os cenários com
 * valor nela —, a reapuração de uma competência (a fechada é reaberta antes e fechada de novo: nenhuma fechada se reapura sem ser
 * reaberta) e, nos cenários, o Atualizar (os analíticos abertos), o Refazer Subtotais e o Manter.
 */

const rotulo = (ano: number, mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;
export type AcaoDoCenario = "ATUALIZAR" | "SUBTOTAIS" | "MANTER";
type Usuario = { id: string; nome: string; admin: boolean };

/**
 * As pendências das mudanças de atribuição: as competências apuradas antes de uma mudança e com valor na conta (a apuração de
 * depois resolve) e os cenários com valor na conta, criados antes dela (ou revisões, que copiam a DRE), sem o passo guiado.
 */
export async function pendencias() {
  const prisma = getPrismaClient();
  const mudancas = await prisma.mudancaAtribuicao.findMany({
    orderBy: { criadoEm: "asc" },
    include: { linhaDRE: { select: { codigo: true, descricao: true, grupoSigla: true } }, cenarios: { select: { cenarioId: true } } },
  });
  if (!mudancas.length) return { mudancas: [], competencias: [], cenarios: [] };
  const linhaIds = [...new Set(mudancas.map((m) => m.linhaDREId))];
  const [comps, valoresR, cens, valoresC] = await Promise.all([
    prisma.competencia.findMany({ where: { apuradaEm: { not: null } }, select: { id: true, ano: true, mes: true, status: true, apuradaEm: true }, orderBy: [{ ano: "asc" }, { mes: "asc" }] }),
    prisma.resultadoApurado.findMany({ where: { linhaDREId: { in: linhaIds }, centroCustoId: null, unidadeNegocioId: null, NOT: { valor: 0 } }, select: { competenciaId: true, linhaDREId: true } }),
    prisma.cenario.findMany({ select: { id: true, nome: true, tipo: true, ano: true, versao: true, versaoSalvaEm: true, marcacao: true, criadoEm: true, revisaoDeId: true, referenciaDetalhe: true } }),
    prisma.cenarioResultado.findMany({ where: { linhaDREId: { in: linhaIds }, visao: 0, NOT: { valor: 0 } }, select: { cenarioId: true, linhaDREId: true }, distinct: ["cenarioId", "linhaDREId"] }),
  ]);
  const temR = new Set(valoresR.map((v) => `${v.competenciaId}|${v.linhaDREId}`));
  const temC = new Set(valoresC.map((v) => `${v.cenarioId}|${v.linhaDREId}`));
  const resumo = (m: (typeof mudancas)[number]) => `${m.linhaDRE.descricao} (${m.linhaDRE.grupoSigla}): ${m.deSigla} → ${m.paraSigla}`;
  const competencias = comps.flatMap((c) => {
    const ms = mudancas.filter((m) => c.apuradaEm! < m.criadoEm && temR.has(`${c.id}|${m.linhaDREId}`));
    return ms.length ? [{ ano: c.ano, mes: c.mes, rotulo: rotulo(c.ano, c.mes), status: c.status, contas: [...new Set(ms.map(resumo))] }] : [];
  });
  const nomeDe = new Map(cens.map((c) => [c.id, `${c.nome} VER${String(c.versao).padStart(2, "0")}`]));
  const pendentesDe = (c: (typeof cens)[number]) =>
    mudancas.filter((m) => temC.has(`${c.id}|${m.linhaDREId}`) && !m.cenarios.some((x) => x.cenarioId === c.id) && (c.criadoEm < m.criadoEm || c.revisaoDeId !== null));
  const cenarios = cens.flatMap((c) => {
    const ms = pendentesDe(c);
    if (!ms.length) return [];
    const ref = c.referenciaDetalhe as { tipo?: string; cenarioId?: string } | null;
    const congelado = c.versaoSalvaEm !== null;
    const atualizavel = c.tipo === "ANALITICO" && !congelado && !c.marcacao && (ref?.tipo === "REALIZADO" || ref?.tipo === "CENARIO");
    return [
      {
        id: c.id,
        nome: nomeDe.get(c.id)!,
        tipo: c.tipo,
        ano: c.ano,
        congelado,
        marcado: !!c.marcacao,
        referencia: ref?.tipo === "CENARIO" ? (nomeDe.get(ref.cenarioId ?? "") ?? "outro cenário") : ref?.tipo === "REALIZADO" ? "Resultado realizado" : null,
        acoes: (atualizavel ? ["ATUALIZAR", "SUBTOTAIS", "MANTER"] : ["SUBTOTAIS", "MANTER"]) as AcaoDoCenario[],
        sugerida: (atualizavel ? "ATUALIZAR" : c.tipo === "ANALITICO" && congelado ? "MANTER" : "SUBTOTAIS") as AcaoDoCenario,
        contas: [...new Set(ms.map(resumo))],
      },
    ];
  });
  // Os cenários com a referência em outro pendente, depois dele (o Atualizar pede a origem já atualizada e congelada).
  const porNome = new Map(cenarios.map((c) => [c.nome, c]));
  const profundidade = (c: (typeof cenarios)[number], visto = new Set<string>()): number => {
    const origem = c.referencia ? porNome.get(c.referencia) : undefined;
    if (!origem || visto.has(origem.id)) return 0;
    visto.add(c.id);
    return profundidade(origem, visto) + 1;
  };
  cenarios.sort((a, b) => profundidade(a) - profundidade(b) || a.ano - b.ano || a.nome.localeCompare(b.nome));
  return {
    mudancas: mudancas.map((m) => ({ id: m.id, conta: `${m.linhaDRE.descricao} (${m.linhaDRE.codigo})`, de: m.de, para: m.para, criadoEm: m.criadoEm })),
    competencias,
    cenarios,
  };
}

/**
 * O passo guiado de uma competência: reabre a fechada (com a justificativa), apura e fecha de novo; a aberta só apura. A apuração
 * usa todos os Cadastros Gerais de agora (não só a mudança).
 */
export async function reapurarCompetencia(ano: number, mes: number, justificativa: string, usuarioId: string) {
  const s = await apuracaoService.situacao(ano, mes);
  const estavaFechada = s.competencia.status === "FECHADA";
  if (estavaFechada) await apuracaoService.reabrir(ano, mes, justificativa, usuarioId);
  const r = await apuracaoService.apurar(ano, mes, usuarioId);
  if (!estavaFechada) return { competencia: rotulo(ano, mes), reaberta: false, fechada: false, motivos: [] as string[], avisos: r.avisos };
  const depois = await apuracaoService.situacao(ano, mes);
  if (!depois.podeFechar) return { competencia: rotulo(ano, mes), reaberta: true, fechada: false, motivos: depois.motivosNaoFechar, avisos: r.avisos };
  await apuracaoService.fechar(ano, mes, usuarioId);
  return { competencia: rotulo(ano, mes), reaberta: true, fechada: true, motivos: [] as string[], avisos: r.avisos };
}

/** As mudanças ainda pendentes no cenário (as das contas com valor nele, sem o passo guiado). */
async function pendentesDoCenario(id: string) {
  const p = await pendencias();
  const c = p.cenarios.find((x) => x.id === id);
  if (!c) throw new RegraMudancaError(409, "O cenário não tem mudanças de atribuição pendentes: atualize a tela.");
  const prisma = getPrismaClient();
  const cenario = await prisma.cenario.findUniqueOrThrow({ where: { id }, select: { criadoEm: true, revisaoDeId: true } });
  const ms = await prisma.mudancaAtribuicao.findMany({ where: { cenarios: { none: { cenarioId: id } } }, orderBy: { criadoEm: "asc" }, include: { linhaDRE: { select: { id: true, codigo: true } } } });
  const comValor = new Set(
    (await prisma.cenarioResultado.findMany({ where: { cenarioId: id, visao: 0, linhaDREId: { in: ms.map((m) => m.linhaDREId) }, NOT: { valor: 0 } }, select: { linhaDREId: true }, distinct: ["linhaDREId"] })).map((x) => x.linhaDREId),
  );
  return { resumo: c, mudancas: ms.filter((m) => comValor.has(m.linhaDREId) && (cenario.criadoEm < m.criadoEm || cenario.revisaoDeId !== null)) };
}

async function registrar(id: string, mudancas: Array<{ id: string }>, acao: string, usuario: Usuario, descricao: string, extra: Record<string, unknown> = {}) {
  const prisma = getPrismaClient();
  await prisma.mudancaAtribuicaoCenario.createMany({ data: mudancas.map((m) => ({ mudancaId: m.id, cenarioId: id, acao, feitoPor: usuario.nome })), skipDuplicates: true });
  await prisma.cenarioReajuste.create({ data: { cenarioId: id, usuarioId: usuario.id || null, usuarioNome: usuario.nome, tipo: "REFERENCIA", descricao: descricao.slice(0, 900) } });
  await auditar({ usuarioId: usuario.id, usuarioNome: usuario.nome, acao: "ALTERACAO", entidade: "cenario", entidadeId: id, metadados: { mudancasDeAtribuicao: acao, mudancas: mudancas.map((m) => m.id), ...extra } });
}

/** Quem conduz o passo: quem criou o cenário ou o Administrador (como a Referência e as Configurações). */
async function exigirQuemConduz(id: string, usuario: Usuario) {
  const c = await getPrismaClient().cenario.findUnique({ where: { id }, select: { criadoPorId: true } });
  if (!c) throw new RegraMudancaError(404, "Cenário não encontrado.");
  if (!usuario.admin && c.criadoPorId !== usuario.id) throw new RegraMudancaError(403, "Só quem criou o cenário (ou o Administrador) conduz as mudanças de atribuição dele.");
}

/** O passo guiado "Manter": o cenário fica como está (uma versão congelada, como histórico). */
export async function manterCenario(id: string, usuario: Usuario) {
  await exigirQuemConduz(id, usuario);
  const { resumo, mudancas } = await pendentesDoCenario(id);
  await registrar(id, mudancas, "MANTIDO", usuario, `Mudanças de atribuição da Estrutura da DRE mantidas como estavam: ${resumo.contas.join("; ")}`);
  return { cenario: resumo.nome, mudancas: mudancas.length };
}

/**
 * O passo guiado "Refazer Subtotais": em cada visão e mês, o valor da conta sai do subtotal da atribuição de antes e entra no da nova
 * (na ordem das mudanças); as contas, os outros subtotais e os totais ficam (as duas atribuições são do mesmo grupo). Vale nos
 * sintéticos e nas versões congeladas.
 */
export async function refazerSubtotais(id: string, usuario: Usuario) {
  await exigirQuemConduz(id, usuario);
  const { resumo, mudancas } = await pendentesDoCenario(id);
  const prisma = getPrismaClient();
  // Os subtotais do exercício do cenário (a Estrutura da DRE é de cada exercício).
  const { exercicio } = await prisma.cenario.findUniqueOrThrow({ where: { id }, select: { exercicio: true } });
  const ls = (await prisma.linhaDRE.findMany({ where: { exercicio }, select: SELECAO })) as LinhaDaMudanca[];
  let movidos = 0;
  await prisma.$transaction(
    async (tx) => {
      for (const m of mudancas) {
        const grupo = m.linhaDRE.codigo.split(".")[0];
        const de = subtotalDa(ls, grupo, m.deSigla);
        const para = subtotalDa(ls, grupo, m.paraSigla);
        if (!de || !para) throw new RegraMudancaError(409, `Sem o subtotal ${!de ? m.deSigla : m.paraSigla} de ${grupo}: refaça os subtotais à mão.`);
        const rs = await tx.cenarioResultado.findMany({ where: { cenarioId: id, linhaDREId: { in: [m.linhaDREId, de.id, para.id] } } });
        const valor = new Map(rs.map((r) => [`${r.visao}|${r.mes}|${r.linhaDREId}`, r.valor]));
        for (const r of rs.filter((x) => x.linhaDREId === m.linhaDREId && !x.valor.isZero())) {
          for (const [sub, sinal] of [[de, -1], [para, 1]] as const) {
            const k = `${r.visao}|${r.mes}|${sub.id}`;
            const novo = (valor.get(k) ?? new Prisma.Decimal(0)).plus(r.valor.times(sinal));
            valor.set(k, novo);
            const chave = { cenarioId: id, visao: r.visao, mes: r.mes, linhaDREId: sub.id };
            await tx.cenarioResultado.deleteMany({ where: chave });
            if (!novo.isZero()) await tx.cenarioResultado.create({ data: { ...chave, valor: novo } });
          }
          movidos++;
        }
      }
    },
    { timeout: 300_000 },
  );
  await registrar(id, mudancas, "SUBTOTAIS", usuario, `Subtotais refeitos pelas mudanças de atribuição da Estrutura da DRE (${movidos} ${plural(movidos, "valor movido", "valores movidos")} entre os subtotais): ${resumo.contas.join("; ")}`, { movidos });
  return { cenario: resumo.nome, mudancas: mudancas.length, movidos };
}

const MESES = Array.from({ length: 12 }, (_, k) => k + 1);
/** As premissas de custo de uma conta (a chave CUSTO:<linha de produto>:<código>). */
const contaDaPremissa = (chave: string) => (chave.startsWith("CUSTO:") ? chave.slice(chave.lastIndexOf(":") + 1) : null);

/**
 * O passo guiado "Atualizar" de um cenário analítico aberto: (1) a referência de novo, mantendo os meses (só as Médias de Referência
 * mudam; a do realizado pelo mesmo período, a de outro cenário por ele, já atualizado e congelado); (2) com `aplicarPadrao`, as
 * movimentações sem centro das contas que mudaram vão ao grupo do padrão (o Aplicar Padrão, só as sem decisão); (3) as Médias de
 * Referência das contas que mudaram, agora nos centros, replicadas nos doze meses; nas premissas delas e das equivalentes de outros
 * departamentos (CP, CSM e CSC, o mesmo nome de origem), a média nova nos meses vazios ou iguais à média de antes (os digitados
 * ficam); (4) o Recalcular.
 */
export async function atualizarCenario(id: string, usuario: Usuario, opcoes: { aplicarPadrao: boolean }) {
  await exigirQuemConduz(id, usuario);
  const { resumo, mudancas } = await pendentesDoCenario(id);
  if (!resumo.acoes.includes("ATUALIZAR")) throw new RegraMudancaError(409, `${resumo.nome}: só os cenários analíticos abertos, com referência, se atualizam; nos outros, refaça os subtotais ou mantenha.`);
  const prisma = getPrismaClient();
  const c = await prisma.cenario.findUniqueOrThrow({ where: { id }, select: { referenciaDetalhe: true } });
  const ref = c.referenciaDetalhe as { tipo: string; ano?: number; meses?: number[]; cenarioId?: string };
  const est = await prisma.linhaDRE.findMany({ where: { ativo: true }, select: { id: true, codigo: true, tipo: true, atribuicaoSigla: true } });
  const mudadas = new Set(mudancas.map((m) => m.linhaDRE.codigo));
  const origens = new Set([...mudadas].map(descricaoDeOrigem));
  // As contas das premissas afetadas: as que mudaram e as equivalentes delas no CP, no CSM e no CSC (o mesmo nome de origem).
  const afetadas = new Set(est.filter((l) => l.tipo === "ITEM" && ["CPP", "CSM", "CSC"].includes(l.codigo.split(".")[0]) && origens.has(descricaoDeOrigem(l.codigo))).map((l) => l.codigo));
  const premissasAntes = await prisma.cenarioPremissa.findMany({ where: { cenarioId: id, mes: 0 } });
  const mediaAntes = new Map(premissasAntes.filter((p) => afetadas.has(contaDaPremissa(p.chave) ?? "")).map((p) => [`${p.unidade}|${p.venda}|${p.chave}`, p.valor]));

  // 1. A referência, mantendo os meses.
  if (ref.tipo === "REALIZADO") {
    const meses = ref.meses ?? [];
    if (!ref.ano || !meses.length) throw new RegraMudancaError(409, `${resumo.nome}: a referência no realizado não tem o período; carregue-a de novo na Referência.`);
    await cenariosService.referenciaRealizado(id, ref.ano, usuario, { modo: "MEDIA", de: Math.min(...meses), ate: Math.max(...meses), manterMeses: true });
  } else {
    const p = await pendencias();
    const origem = p.cenarios.find((x) => x.id === ref.cenarioId);
    if (origem) throw new RegraMudancaError(409, `Conduza antes o cenário ${origem.nome}, a referência deste (atualize-o e congele-o).`);
    await cenariosService.referenciaCenario(id, ref.cenarioId!, usuario, true);
  }

  // 2. O Aplicar Padrão nas movimentações sem centro das contas que mudaram (só na referência no realizado).
  let realocadas = 0;
  if (opcoes.aplicarPadrao && ref.tipo === "REALIZADO") {
    const r = lerRealocacoes((await prisma.cenario.findUniqueOrThrow({ where: { id }, select: { realocacoes: true } })).realocacoes);
    const decisoes = Object.fromEntries(
      r.movimentacoes.filter((m) => mudadas.has(m.linha.codigo) && !(m.chave in r.decisoes) && m.padrao && m.destinos.some((d) => d.grupo === m.padrao)).map((m) => [m.chave, m.padrao!]),
    );
    realocadas = Object.keys(decisoes).length;
    if (realocadas) await cenariosService.gravarRealocacoes(id, decisoes, usuario);
  }

  // 3. As médias replicadas: nos centros, as das contas que mudaram (agora de centro); nas premissas, as das afetadas.
  const idDaConta = new Map(est.map((l) => [l.codigo, l]));
  const deCentro = est.filter((l) => mudadas.has(l.codigo) && ATRIBUICOES_DOS_CENTROS.has(atribuicaoDaLinha(l))).map((l) => l.id);
  const [mediasCentros, mesesCentros, premissas] = await Promise.all([
    prisma.cenarioCentro.findMany({ where: { cenarioId: id, mes: 0, linhaDREId: { in: deCentro } } }),
    prisma.cenarioCentro.findMany({ where: { cenarioId: id, mes: { gte: 1, lte: 12 }, linhaDREId: { in: deCentro } } }),
    prisma.cenarioPremissa.findMany({ where: { cenarioId: id } }),
  ]);
  const doMes = new Map(mesesCentros.map((x) => [`${x.grupo}|${x.linhaDREId}|${x.mes}`, x.valor.toFixed(4)]));
  const centros = mediasCentros.flatMap((m) =>
    MESES.filter((mes) => doMes.get(`${m.grupo}|${m.linhaDREId}|${mes}`) !== m.valor.toFixed(4)).map((mes) => ({ cenarioId: id, grupo: m.grupo, linhaDREId: m.linhaDREId, mes, valor: new Prisma.Decimal(m.valor.toFixed(4)) })),
  );
  const daPremissa = premissas.filter((p) => afetadas.has(contaDaPremissa(p.chave) ?? ""));
  const media0 = new Map(daPremissa.filter((p) => p.mes === 0).map((p) => [`${p.unidade}|${p.venda}|${p.chave}`, p.valor]));
  const doMesP = new Map(daPremissa.filter((p) => p.mes >= 1).map((p) => [`${p.unidade}|${p.venda}|${p.chave}|${p.mes}`, p.valor]));
  const novasPremissas: Array<{ unidade: number; venda: string; chave: string; mes: number; valor: Prisma.Decimal }> = [];
  let digitados = 0;
  for (const [k, nova] of media0) {
    const [unidade, venda, chave] = [Number(k.split("|")[0]), k.split("|")[1], k.split("|").slice(2).join("|")];
    // Só nas contas que são premissa agora (as de centro vêm da etapa acima).
    const conta = idDaConta.get(contaDaPremissa(chave) ?? "");
    if (!conta || ATRIBUICOES_DOS_CENTROS.has(atribuicaoDaLinha(conta))) continue;
    const antes = mediaAntes.get(k);
    for (const mes of MESES) {
      const atual = doMesP.get(`${k}|${mes}`);
      if (atual !== undefined && !(antes !== undefined && atual.equals(antes))) {
        digitados++;
        continue;
      }
      if (!atual?.equals(nova)) novasPremissas.push({ unidade, venda, chave, mes, valor: nova });
    }
  }
  await prisma.$transaction(
    async (tx) => {
      if (centros.length) {
        await tx.cenarioCentro.deleteMany({ where: { cenarioId: id, OR: centros.map(({ grupo, linhaDREId, mes }) => ({ grupo, linhaDREId, mes })) } });
        await tx.cenarioCentro.createMany({ data: centros });
      }
      for (const p of novasPremissas) {
        const chave = { cenarioId: id, unidade: p.unidade, venda: p.venda, chave: p.chave, mes: p.mes };
        await tx.cenarioPremissa.upsert({ where: { cenarioId_unidade_venda_chave_mes: chave }, create: { ...chave, valor: p.valor }, update: { valor: p.valor } });
      }
      await alteradoSemRecalcular(tx, id, "premissas");
    },
    { timeout: 300_000 },
  );

  // 4. O Recalcular.
  await cenariosService.recalcular(id, usuario);
  const linhasCentros = new Set(centros.map((x) => `${x.grupo}|${x.linhaDREId}`)).size;
  const linhasPremissas = new Set(novasPremissas.map((x) => `${x.unidade}|${x.venda}|${x.chave}`)).size;
  await registrar(
    id,
    mudancas,
    "ATUALIZADO",
    usuario,
    `Atualizado pelas mudanças de atribuição da Estrutura da DRE (${resumo.contas.join("; ")}): a referência de novo, mantendo os meses${realocadas ? `; ${realocadas} ${plural(realocadas, "movimentação sem centro", "movimentações sem centro")} pelo padrão` : ""}; ${linhasCentros} ${plural(linhasCentros, "linha", "linhas")} dos centros e ${linhasPremissas} ${plural(linhasPremissas, "premissa", "premissas")} com a Média de Referência nos doze meses${digitados ? ` (${digitados} ${plural(digitados, "mês digitado ficou", "meses digitados ficaram")})` : ""}; e o Recalcular`,
    { realocadas, linhasCentros, linhasPremissas, digitados },
  );
  return { cenario: resumo.nome, mudancas: mudancas.length, realocadas, linhasCentros, linhasPremissas, digitados };
}
