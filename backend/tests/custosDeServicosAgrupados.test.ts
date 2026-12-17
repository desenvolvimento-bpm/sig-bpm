import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  agrupamentoDaVisao,
  agruparDREDoMes,
  agruparResultados,
  basesDosServicos,
  codigoAgrupado,
  codigoNoCS,
  codigosDeOrigem,
  linhasComOCS,
  NOME_DO_CS,
  valorNoCS,
} from "../src/services/relatorios/custosDeServicosAgrupados.js";
import { montarIndicador } from "../src/services/relatorios/catalogoIndicadores.js";

// Os Custos de Serviços agrupados nos arquivos do Exportar (03/12/2026, pedido do Adão): a mesma lógica da tela
// (frontend/src/lib/custosDeServicosAgrupados.ts).

type Celula = { valor: number | null; pct: number | null; unitario: number | null };
const C = (valor: number | null, pct: number | null = null, unitario: number | null = null): Celula => ({ valor, pct, unitario });
/** Uma linha de Resultados com um mês e o total iguais. */
const L = (codigo: string, tipo: string, descricao: string, celula: Celula) => ({
  codigo,
  tipo,
  grupo: codigo.split(".")[0],
  grupoSigla: codigo.split(".")[0],
  descricao,
  volume: codigo.startsWith("S."),
  podeDetalhar: true,
  meses: [celula],
  total: celula,
});

const RLM = 900;
const RLC = 450;
const MONTAGEM = 100;
// Serviços: as receitas, a montagem (m³), o CSM e o CSC (com uma conta só do CSC, a Execução de Etapas In Loco) e o Frete e Descarga
// sobre a Receita Líquida Complementar, como o servidor manda.
const SERVICOS = [
  L("S.MONTAGEM_DO_PRE_FABRICADO_M", "ITEM", "Montagem do Pré-Fabricado (m³)", C(MONTAGEM)),
  L("ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM", "ITEM", "Receita Bruta de Montagem", C(1000, 0.5, 10)),
  L("ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR", "ITEM", "Receita Bruta Complementar", C(500, 0.25)),
  L("ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM", "ITEM", "Receita Líquida de Montagem", C(RLM, 0.45, 9)),
  L("ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR", "ITEM", "Receita Líquida Complementar", C(RLC, 0.225)),
  L("CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM", "SUBTOTAL", "CUSTOS DE SERVIÇOS: MONTAGEM (CSM)", C(300, 300 / RLM, 3)),
  L("CSM.MOD.MAO_DE_OBRA_DIRETA", "SUBTOTAL", "Mão de Obra Direta", C(200, 200 / RLM, 2)),
  L("CSM.MOD.REMUNERACOES_CLT", "ITEM", "Remunerações CLT", C(200, 200 / RLM, 2)),
  L("CSM.MP.MATERIAS_PRIMAS", "SUBTOTAL", "Matérias Primas", C(100, 100 / RLM, 1)),
  L("CSM.MP.CONCRETO_E_GRAUTE", "ITEM", "Concreto e Graute", C(100, 100 / RLM, 1)),
  L("CSC.CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC", "SUBTOTAL", "CUSTOS DE SERVIÇOS: COMPLEMENTARES (CSC)", C(150, 150 / RLC)),
  L("CSC.MOD.MAO_DE_OBRA_DIRETA", "SUBTOTAL", "Mão de Obra Direta", C(90, 90 / RLC)),
  L("CSC.MOD.REMUNERACOES_CLT", "ITEM", "Remunerações CLT", C(90, 90 / RLC)),
  L("CSC.MOT.MAO_DE_OBRA_TERCEIRIZADA", "SUBTOTAL", "Mão de Obra Terceirizada", C(60, 60 / RLC)),
  L("CSC.MOT.EXECUCAO_DE_ETAPAS_IN_LOCO", "ITEM", "Execução de Etapas In Loco", C(60, 60 / RLC)),
  L("DVV.GGV.FRETE_E_DESCARGA", "ITEM", "Frete e Descarga", C(45, 45 / RLC)),
];
const perto = (real: number | null, esperado: number) => assert.ok(real !== null && Math.abs(real - esperado) < 1e-9, `${real} ≠ ${esperado}`);
const linha = <T extends { codigo: string }>(linhas: T[], codigo: string) => {
  const l = linhas.find((x) => x.codigo === codigo);
  assert.ok(l, `sem a linha ${codigo}`);
  return l;
};

describe("Custos de Serviços agrupados (Exportar)", () => {
  it("leva o CSM e o CSC ao CS e as receitas de montagem e complementar às de serviços", () => {
    assert.equal(codigoAgrupado("CSM.MOD.REMUNERACOES_CLT"), "CS.MOD.REMUNERACOES_CLT");
    assert.equal(codigoAgrupado("CSC.CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC"), "CS.CUSTOS_DE_SERVICOS_CS");
    assert.equal(codigoAgrupado("ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR"), "ROL.RLS.RECEITA_LIQUIDA_DE_SERVICOS");
    assert.equal(codigoAgrupado("DVV.GGV.FRETE_E_DESCARGA"), null);
    const { linhas } = agruparResultados({ linhas: SERVICOS }, { servicos: true });
    // A ordem do CSM e, logo depois da anterior a ela no CSC, a conta que só o CSC tem.
    assert.deepEqual(
      linhas.filter((l) => l.codigo.startsWith("CS.")).map((l) => l.codigo),
      [
        "CS.CUSTOS_DE_SERVICOS_CS",
        "CS.MOD.MAO_DE_OBRA_DIRETA",
        "CS.MOD.REMUNERACOES_CLT",
        "CS.MOT.MAO_DE_OBRA_TERCEIRIZADA",
        "CS.MOT.EXECUCAO_DE_ETAPAS_IN_LOCO",
        "CS.MP.MATERIAS_PRIMAS",
        "CS.MP.CONCRETO_E_GRAUTE",
      ],
    );
    assert.ok(!linhas.some((l) => /^(CSM|CSC)\./.test(l.codigo) || /RB[MC]\.|RL[MC]\./.test(l.codigo)));
    const total = linha(linhas, "CS.CUSTOS_DE_SERVICOS_CS");
    assert.equal(total.descricao, NOME_DO_CS);
    assert.equal(total.grupo, NOME_DO_CS);
    // O extrato (07/12/2026): a agrupada abre quando todas as de origem abrem.
    assert.equal(total.podeDetalhar, true);
    // O total do CS = CSM + CSC; cada conta soma as duas.
    assert.equal(total.total.valor, 450);
    assert.equal(linha(linhas, "CS.MOD.REMUNERACOES_CLT").total.valor, 290);
    // As receitas de serviços: o valor somado e o % somado (a mesma base, a ROB).
    const rls = linha(linhas, "ROL.RLS.RECEITA_LIQUIDA_DE_SERVICOS");
    assert.equal(rls.descricao, "Receita Líquida de Serviços");
    assert.equal(rls.total.valor, RLM + RLC);
    perto(rls.total.pct, 0.675);
    perto(linha(linhas, "ROB.RBS.RECEITA_BRUTA_DE_SERVICOS").total.pct, 0.75);
  });

  it("calcula o % do CS sobre a Receita Líquida de Serviços (RLM + RLC)", () => {
    const { linhas } = agruparResultados({ linhas: SERVICOS });
    perto(linha(linhas, "CS.CUSTOS_DE_SERVICOS_CS").meses[0].pct, 450 / (RLM + RLC));
    perto(linha(linhas, "CS.MOD.REMUNERACOES_CLT").total.pct, 290 / (RLM + RLC));
    // Também a conta que só existe no CSC.
    perto(linha(linhas, "CS.MOT.EXECUCAO_DE_ETAPAS_IN_LOCO").total.pct, 60 / (RLM + RLC));
  });

  it("leva o % do Frete e Descarga à Receita Líquida de Serviços só em Serviços", () => {
    const emServicos = agruparResultados({ linhas: SERVICOS }, { servicos: true });
    perto(linha(emServicos.linhas, "DVV.GGV.FRETE_E_DESCARGA").total.pct, 45 / (RLM + RLC));
    perto(linha(emServicos.linhas, "DVV.GGV.FRETE_E_DESCARGA").meses[0].pct, 45 / (RLM + RLC));
    assert.equal(linha(emServicos.linhas, "DVV.GGV.FRETE_E_DESCARGA").total.valor, 45);
    // Fora de Serviços (o Consolidado, sobre a Receita Líquida de Frete), o % fica o do servidor.
    const noConsolidado = agruparResultados({ linhas: SERVICOS });
    perto(linha(noConsolidado.linhas, "DVV.GGV.FRETE_E_DESCARGA").total.pct, 45 / RLC);
  });

  it("dá o R$/m³ a todas as linhas do CS, também às que só existem no CSC", () => {
    const { linhas } = agruparResultados({ linhas: SERVICOS }, { servicos: true });
    perto(linha(linhas, "CS.CUSTOS_DE_SERVICOS_CS").total.unitario, 450 / MONTAGEM);
    perto(linha(linhas, "CS.MOD.REMUNERACOES_CLT").total.unitario, 290 / MONTAGEM);
    perto(linha(linhas, "CS.MOT.EXECUCAO_DE_ETAPAS_IN_LOCO").total.unitario, 60 / MONTAGEM);
    perto(linha(linhas, "CS.MOT.MAO_DE_OBRA_TERCEIRIZADA").meses[0].unitario, 60 / MONTAGEM);
    // Nas receitas, só nas que já o tinham (a de montagem): a de serviços sobre a montagem.
    perto(linha(linhas, "ROB.RBS.RECEITA_BRUTA_DE_SERVICOS").total.unitario, 1500 / MONTAGEM);
  });

  it("usa as bases do servidor numa DRE de grupo de centros (sem as receitas) e, sem elas, as das linhas", () => {
    const centro = [
      L("CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM", "SUBTOTAL", "CUSTOS DE SERVIÇOS: MONTAGEM (CSM)", C(300, 300 / RLM, 300 / MONTAGEM)),
      L("CSM.MOI.MAO_DE_OBRA_INDIRETA", "SUBTOTAL", "Mão de Obra Indireta", C(300, 300 / RLM, 300 / MONTAGEM)),
      L("CSM.MOI.REMUNERACOES_CLT", "ITEM", "Remunerações CLT", C(300, 300 / RLM, 300 / MONTAGEM)),
    ];
    const bases = { "ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM": RLM, "ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR": RLC, "S.MONTAGEM_DO_PRE_FABRICADO_M": MONTAGEM };
    const basesDosServicos = Object.fromEntries(Object.entries(bases).map(([c, v]) => [c, { meses: [v], total: v }]));
    const comBases = agruparResultados({ linhas: centro, basesDosServicos });
    // As linhas das bases não entram na tabela.
    assert.deepEqual(
      comBases.linhas.map((l) => l.codigo),
      ["CS.CUSTOS_DE_SERVICOS_CS", "CS.MOI.MAO_DE_OBRA_INDIRETA", "CS.MOI.REMUNERACOES_CLT"],
    );
    perto(linha(comBases.linhas, "CS.CUSTOS_DE_SERVICOS_CS").total.pct, 300 / (RLM + RLC));
    perto(linha(comBases.linhas, "CS.MOI.REMUNERACOES_CLT").meses[0].unitario, 300 / MONTAGEM);
    // Sem as bases do servidor: a do CSM pelas linhas dele (o valor sobre o % e sobre o R$/m³ do total).
    const semBases = agruparResultados({ linhas: centro });
    perto(linha(semBases.linhas, "CS.CUSTOS_DE_SERVICOS_CS").total.pct, 300 / RLM);
    perto(linha(semBases.linhas, "CS.CUSTOS_DE_SERVICOS_CS").total.unitario, 300 / MONTAGEM);
  });

  it("agrupa a DRE do mês, com o Frete em Serviços e o R$/m³ das contas só do CSC", () => {
    // Como o servidor manda: os valores em texto; sem base, o % e o R$/m³ ausentes.
    const D = (codigo: string, tipo: string, valor: string, pct?: number, unitario?: number) => ({
      codigo,
      tipo,
      grupo: codigo.split(".")[0],
      descricao: codigo,
      valor,
      ...(pct !== undefined ? { pct } : {}),
      ...(unitario !== undefined ? { unitario } : {}),
    });
    const dre = [
      D("S.MONTAGEM_DO_PRE_FABRICADO_M", "ITEM", "100.00"),
      D("ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM", "ITEM", "900.00", 0.45, 9),
      D("ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR", "ITEM", "450.00", 0.225),
      D("CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM", "SUBTOTAL", "300.00", 300 / RLM, 3),
      D("CSC.CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC", "SUBTOTAL", "150.00", 150 / RLC),
      D("CSC.MOT.EXECUCAO_DE_ETAPAS_IN_LOCO", "ITEM", "60.00", 60 / RLC),
      D("DVV.GGV.FRETE_E_DESCARGA", "ITEM", "45.00", 45 / RLC),
    ];
    const linhas = agruparDREDoMes(dre, { servicos: true });
    const total = linha(linhas, "CS.CUSTOS_DE_SERVICOS_CS");
    assert.equal(total.valor, "450.00");
    perto(total.pct ?? null, 450 / (RLM + RLC));
    perto(total.unitario ?? null, 450 / MONTAGEM);
    perto(linha(linhas, "CS.MOT.EXECUCAO_DE_ETAPAS_IN_LOCO").unitario ?? null, 60 / MONTAGEM);
    perto(linha(linhas, "DVV.GGV.FRETE_E_DESCARGA").pct ?? null, 45 / (RLM + RLC));
    assert.equal(linha(linhas, "ROL.RLS.RECEITA_LIQUIDA_DE_SERVICOS").valor, "1350.00");
    // No Consolidado, o Frete fica com o % do servidor.
    perto(linha(agruparDREDoMes(dre), "DVV.GGV.FRETE_E_DESCARGA").pct ?? null, 45 / RLC);
  });

  it("dá as linhas de origem do extrato e só abre a agrupada quando todas as de origem abrem", () => {
    assert.deepEqual(codigosDeOrigem("CS.MOD.REMUNERACOES_CLT"), ["CSM.MOD.REMUNERACOES_CLT", "CSC.MOD.REMUNERACOES_CLT"]);
    assert.deepEqual(codigosDeOrigem("CS.CUSTOS_DE_SERVICOS_CS"), ["CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM", "CSC.CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC"]);
    assert.deepEqual(codigosDeOrigem("ROB.RBS.RECEITA_BRUTA_DE_SERVICOS"), ["ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM", "ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR"]);
    assert.deepEqual(codigosDeOrigem("ROL.RLS.RECEITA_LIQUIDA_DE_SERVICOS"), ["ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM", "ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR"]);
    assert.equal(codigosDeOrigem("CSM.MOD.REMUNERACOES_CLT"), null);
    assert.equal(codigosDeOrigem("DVV.GGV.FRETE_E_DESCARGA"), null);
    // Sem o acesso a uma das de origem (a do CSC), a agrupada não abre; as outras, sim.
    const semUma = SERVICOS.map((l) => (l.codigo === "CSC.MOD.REMUNERACOES_CLT" ? { ...l, podeDetalhar: false } : l));
    const { linhas } = agruparResultados({ linhas: semUma });
    assert.equal(linha(linhas, "CS.MOD.REMUNERACOES_CLT").podeDetalhar, false);
    assert.equal(linha(linhas, "CS.MP.CONCRETO_E_GRAUTE").podeDetalhar, true);
    const dre = semUma.map((l) => ({ ...l, valor: String(l.total.valor), composicao: null }));
    assert.equal(linha(agruparDREDoMes(dre), "CS.MOD.REMUNERACOES_CLT").podeDetalhar, false);
    assert.equal(linha(agruparDREDoMes(dre), "ROB.RBS.RECEITA_BRUTA_DE_SERVICOS").podeDetalhar, true);
  });

  it("monta as bases do Consolidado para os grupos de centros e escolhe o agrupamento de cada visão", () => {
    const meses = [new Map([["ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM", 900], ["ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR", 450]]), new Map([["ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM", 100]])];
    const b = basesDosServicos(meses, [true, false], { valores: meses, comValor: [true, true] });
    assert.deepEqual(b["ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM"], { meses: [900, null], total: 900, orcado: { total: 1000 } });
    assert.deepEqual(b["ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR"], { meses: [450, null], total: 450, orcado: { total: 450 } });
    assert.deepEqual(b["S.MONTAGEM_DO_PRE_FABRICADO_M"], { meses: [0, null], total: 0, orcado: { total: 0 } });
    assert.deepEqual(agrupamentoDaVisao(0), {});
    assert.deepEqual(agrupamentoDaVisao(3), { servicos: true });
    assert.equal(agrupamentoDaVisao(1), null);
    assert.equal(agrupamentoDaVisao(4), null);
  });

  // O montador das fórmulas dos indicadores (17/12/2026, pedido do Adão: as linhas do CSM e do CSC nas do CS, como nos DREs).
  it("põe as linhas do CS no montador das fórmulas, sem agrupar as receitas", () => {
    const lista = linhasComOCS(SERVICOS.map(({ codigo, tipo, grupo, grupoSigla, descricao }) => ({ codigo, tipo, grupo, grupoSigla, descricao })));
    const codigos = lista.map((l) => l.codigo);
    // As receitas continuam separadas; nenhuma linha do CSM ou do CSC fica.
    assert.ok(codigos.includes("ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM") && codigos.includes("ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR"));
    assert.ok(!codigos.some((c) => /^CS[MC]\./.test(c)));
    // As do CS na ordem do CSM, com a só do CSC logo depois da anterior a ela, e o total com o nome do CS.
    assert.deepEqual(
      codigos.filter((c) => c.startsWith("CS.")),
      agruparResultados({ linhas: SERVICOS }).linhas.map((l) => l.codigo).filter((c) => c.startsWith("CS.")),
    );
    const total = lista.find((l) => l.codigo === "CS.CUSTOS_DE_SERVICOS_CS")!;
    assert.equal(total.descricao, NOME_DO_CS);
    assert.equal(total.grupoSigla, "CS");
    assert.equal(lista.find((l) => l.codigo === "CS.MOD.REMUNERACOES_CLT")!.descricao, "Remunerações CLT");
    assert.equal(codigoNoCS("CSC.MOD.REMUNERACOES_CLT"), "CS.MOD.REMUNERACOES_CLT");
    assert.equal(codigoNoCS("ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM"), null);
  });

  it("soma as linhas de origem no valor de um item do CS (o mês sem dado, sem valor)", () => {
    const valores: Record<string, number> = { "CSM.MOD.REMUNERACOES_CLT": 100, "CSC.MOD.REMUNERACOES_CLT": 40, "CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM": 500 };
    const ler = (c: string) => valores[c] ?? 0;
    assert.equal(valorNoCS("CS.MOD.REMUNERACOES_CLT", ler), 140);
    assert.equal(valorNoCS("CS.CUSTOS_DE_SERVICOS_CS", ler), 500);
    assert.equal(valorNoCS("CSM.MOD.REMUNERACOES_CLT", ler), 100);
    assert.ok(Number.isNaN(valorNoCS("CS.MOD.REMUNERACOES_CLT", () => NaN)));
    // Na fórmula do indicador: a DRE (Unidades), a DRE (Linhas) e a DRE (Centros de Custo).
    const ind = montarIndicador({
      grupo: "Montagem",
      numero: "",
      nome: "Teste",
      sentido: "↑",
      unidade: "R$",
      descricao: null,
      formula: "[DRE|3|CS.MOD.REMUNERACOES_CLT] + [DREL|MONTAGEM|CS.MOD.REMUNERACOES_CLT] + [DREC|ADM. DE OBRAS|CS.CUSTOS_DE_SERVICOS_CS]",
      modo: "SOMA",
      peso: null,
    });
    const parte = ind.calculo({
      dre: (u, c) => (u === 3 ? ler(c) : 0),
      dreDaLinha: (l, c) => (l === "MONTAGEM" ? ler(c) / 10 : 0),
      dreDoCentro: (g, c) => (g === "ADM. DE OBRAS" && c === "CSC.CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC" ? 7 : 0),
      volume: () => NaN,
      importado: () => null,
      meta: () => null,
    });
    assert.equal(parte?.valor, 140 + 14 + 7);
  });
});
