import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ACESSO_TOTAL } from "../src/services/acesso/acesso.js";
import {
  alteraComparativo,
  avisosDoRealizado,
  celulaDaComparacao,
  cenarioDasMetas,
  comparacoesDaResposta,
  descrever,
  mesesSemFechamento,
  POSICOES,
  veComparativo,
  type CenarioDaFonte,
  type ComparacaoDaTela,
  type UsuarioDoComparativo,
  type ValoresDaComparacao,
} from "../src/services/analisesGerenciais/comparativosResultadosService.js";
import type { LinhaEstrutura } from "../src/services/relatorios/resultadosService.js";

const usuario = (id: string, admin = false, edita = true): UsuarioDoComparativo => ({ id, nome: id, admin, edita, acesso: ACESSO_TOTAL, recorte: null });
const adao = usuario("adao");
const maiko = usuario("maiko");
const leitor = usuario("leitor", false, false);
const administrador = usuario("admin", true);

const cenario = (c: Partial<CenarioDaFonte> & { id: string }): CenarioDaFonte => ({
  nome: "Orçamento Empresarial",
  ano: 2027,
  tipo: "ANALITICO",
  versao: 1,
  marcacao: null,
  visualizacao: "PUBLICA",
  criadoPorId: "adao",
  compartilhamentos: null,
  ...c,
});

describe("os Comparativos de Resultados (08/12/2026): quem vê e quem altera", () => {
  it("o Particular, só quem o criou e o Administrador o veem; o Público, todos os que leem a tela", () => {
    const particular = { visualizacao: "PARTICULAR" as const, criadoPorId: "adao" };
    const publico = { visualizacao: "PUBLICA" as const, criadoPorId: "adao" };
    assert.equal(veComparativo(particular, adao), true);
    assert.equal(veComparativo(particular, maiko), false);
    assert.equal(veComparativo(particular, administrador), true);
    for (const u of [adao, maiko, leitor, administrador]) assert.equal(veComparativo(publico, u), true);
  });

  it("só quem o criou (ou o Administrador), com a edição da tela, o altera e o exclui", () => {
    const c = { criadoPorId: "adao" };
    assert.equal(alteraComparativo(c, adao), true);
    assert.equal(alteraComparativo(c, maiko), false);
    assert.equal(alteraComparativo(c, administrador), true);
    assert.equal(alteraComparativo(c, { ...adao, edita: false }), false);
  });
});

describe("os valores do comparativo: o nome, o rótulo das colunas e quem os alcança", () => {
  const fechados = new Map([[2026, [1, 2, 3, 4, 5, 6, 7, 8, 9]]]);
  const cenarios = new Map(
    [
      cenario({ id: "oe27" }),
      cenario({ id: "oe26", nome: "Orçamento Empresarial", ano: 2026, tipo: "SINTETICO", versao: 0, marcacao: "ORCAMENTO_EMPRESARIAL" }),
      cenario({ id: "fc26", nome: "Previsão de Resultados", ano: 2026, tipo: "SINTETICO", versao: 0, marcacao: "PREVISAO" }),
      cenario({ id: "meu", nome: "Teste", visualizacao: "PARTICULAR", criadoPorId: "maiko" }),
    ].map((c) => [c.id, c]),
  );

  it("o realizado de um exercício: “Realizado 2026”, com o rótulo Realizado; sem competência fechada, indisponível", () => {
    const r = descrever({ tipo: "REALIZADO", ano: 2026 }, cenarios, fechados, adao);
    assert.equal(r.nome, "Realizado 2026");
    assert.equal(r.rotulo, "Realizado");
    assert.equal(r.disponivel, true);
    // A legenda (08/12/2026): o nome curto e as competências fechadas do exercício.
    assert.equal(r.nomeCurto, "Realizado");
    assert.equal(r.competenciasFechadas, 9);
    const semFechadas = descrever({ tipo: "REALIZADO", ano: 2025 }, cenarios, fechados, adao);
    assert.equal(semFechadas.disponivel, false);
    assert.match(semFechadas.motivo ?? "", /nenhuma competência de 2025/);
  });

  it("o cenário: o nome, a versão e o exercício; o rótulo pela marcação (Orçado, Forecast) ou, sem ela, o nome e a versão", () => {
    assert.equal(descrever({ tipo: "CENARIO", cenarioId: "oe27" }, cenarios, fechados, adao).nome, "Orçamento Empresarial VER01 · 2027");
    assert.equal(descrever({ tipo: "CENARIO", cenarioId: "oe27" }, cenarios, fechados, adao).rotulo, "Orçamento Empresarial VER01");
    assert.equal(descrever({ tipo: "CENARIO", cenarioId: "oe26" }, cenarios, fechados, adao).rotulo, "Orçado");
    assert.equal(descrever({ tipo: "CENARIO", cenarioId: "fc26" }, cenarios, fechados, adao).rotulo, "Forecast");
    // As partes do nome e as etiquetas da legenda (08/12/2026): o nome sem a versão, a versão, a marcação e a vigente.
    const fc = descrever({ tipo: "CENARIO", cenarioId: "fc26" }, cenarios, fechados, adao);
    assert.deepEqual([fc.nomeCurto, fc.versao, fc.marcacao, fc.vigente], ["Previsão de Resultados", 0, "PREVISAO", true]);
    const antiga = descrever({ tipo: "CENARIO", cenarioId: "x" }, new Map([["x", cenario({ id: "x", vigente: false })]]), fechados, adao);
    assert.equal(antiga.vigente, false);
  });

  it("o cenário excluído ou particular de outro usuário fica indisponível, com o motivo; o Administrador e quem o criou o veem", () => {
    const excluido = descrever({ tipo: "CENARIO", cenarioId: "sumiu" }, cenarios, fechados, adao);
    assert.equal(excluido.disponivel, false);
    assert.equal(excluido.motivo, "o cenário foi excluído");
    const deOutro = descrever({ tipo: "CENARIO", cenarioId: "meu" }, cenarios, fechados, adao);
    assert.equal(deOutro.disponivel, false);
    assert.match(deOutro.motivo ?? "", /particular de outro usuário/);
    assert.equal(descrever({ tipo: "CENARIO", cenarioId: "meu" }, cenarios, fechados, maiko).disponivel, true);
    assert.equal(descrever({ tipo: "CENARIO", cenarioId: "meu" }, cenarios, fechados, administrador).disponivel, true);
  });

  it("as colunas de cada comparação levam o exercício dela; a posição dá a chave (e a cor)", () => {
    const cs = [
      { ...descrever({ tipo: "CENARIO", cenarioId: "oe26" }, cenarios, fechados, adao), posicao: POSICOES[0] },
      { ...descrever({ tipo: "CENARIO", cenarioId: "oe27" }, cenarios, fechados, adao), posicao: POSICOES[1] },
    ] as ComparacaoDaTela[];
    const r = comparacoesDaResposta(cs, 9);
    assert.deepEqual(
      r.map((c) => [c.chave, c.rotuloDoMes, c.rotuloDoTotal]),
      [
        ["ORCAMENTO_EMPRESARIAL", "ORÇADO SET/26", "ORÇADO TOTAL/26"],
        ["PREVISAO", "ORÇAMENTO EMPRESARIAL VER01 SET/27", "ORÇAMENTO EMPRESARIAL VER01 TOTAL/27"],
      ],
    );
  });
});

describe("as células de uma comparação, como as do orçado dos Resultados Empresariais", () => {
  const ROL: LinhaEstrutura = { id: "1", codigo: "ROL.RECEITA_OPERACIONAL_LIQUIDA_ROL", tipo: "SUBTOTAL", grupo: "ROL", grupoSigla: "ROL", atribuicaoSigla: null, descricao: "ROL" };
  const DA: LinhaEstrutura = { id: "2", codigo: "DA.MOI.X", tipo: "ITEM", grupo: "DA", grupoSigla: "DA", atribuicaoSigla: "MOI", descricao: "Remunerações" };
  const periodos = (m: Record<string, number>, t: Record<string, number>) => ({ mes: new Map(Object.entries(m)), total: new Map(Object.entries(t)) });
  const valores = (x: Partial<ValoresDaComparacao>): ValoresDaComparacao => ({
    daVisao: periodos({ [ROL.codigo]: 100, [DA.codigo]: 10 }, { [ROL.codigo]: 900, [DA.codigo]: 90 }),
    doConsolidado: periodos({ [ROL.codigo]: 1000, "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL": 1000 }, { [ROL.codigo]: 9000, "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL": 9000 }),
    mesComValor: true,
    algumComValor: true,
    mesesSemValor: [],
    ...x,
  });

  it("o valor e o % sobre as bases da própria comparação; em Despesas, sobre as do Consolidado dela", () => {
    const o = valores({ daVisao: { ...periodos({ [ROL.codigo]: 100, [DA.codigo]: 10, "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL": 100 }, { [ROL.codigo]: 900, [DA.codigo]: 90, "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL": 900 }) } });
    assert.deepEqual(celulaDaComparacao(o, 1, ROL, "mes"), { valor: 100, pct: 1, unitario: null });
    assert.deepEqual(celulaDaComparacao(o, 1, DA, "total"), { valor: 90, pct: 0.1, unitario: null });
    // Em Despesas (4), o % sobre a ROL do Consolidado da comparação.
    assert.deepEqual(celulaDaComparacao(o, 4, DA, "total"), { valor: 90, pct: 0.01, unitario: null });
  });

  it("no realizado como comparação, o mês não fechado fica sem valor; sem nenhum mês fechado, o acumulado também", () => {
    assert.deepEqual(celulaDaComparacao(valores({ mesComValor: false }), 1, ROL, "mes"), { valor: null, pct: null, unitario: null });
    assert.equal(celulaDaComparacao(valores({ mesComValor: false }), 1, ROL, "total").valor, 900);
    assert.equal(celulaDaComparacao(valores({ mesComValor: false, algumComValor: false }), 1, ROL, "total").valor, null);
  });

  it("o aviso dos meses não fechados do realizado como comparação, no singular e no plural", () => {
    const realizado = { tipo: "REALIZADO", nome: "Realizado 2026", ano: 2026 } as ComparacaoDaTela;
    const cenarioAqui = { tipo: "CENARIO", nome: "Orçamento", ano: 2027 } as ComparacaoDaTela;
    assert.deepEqual(avisosDoRealizado([realizado], [valores({ mesesSemValor: [12] })]), [
      "Realizado 2026: a competência DEZ/26 não está fechada; o acumulado dele soma só os meses fechados.",
    ]);
    assert.deepEqual(avisosDoRealizado([realizado, cenarioAqui], [valores({ mesesSemValor: [10, 11, 12] }), valores({ mesesSemValor: [1] })]), [
      "Realizado 2026: as competências OUT/26, NOV/26 e DEZ/26 não estão fechadas; o acumulado dele soma só os meses fechados.",
    ]);
  });
});

describe("o Painel de Bordo do comparativo (08/12/2026): as metas do realizado e os meses sem fechamento", () => {
  const fonte = (f: { tipo: "REALIZADO"; ano: number } | { tipo: "CENARIO"; cenarioId: string }) => ({ fonte: f });

  it("as metas do realizado: a referência num cenário; senão, o primeiro cenário das comparações; sem cenário, o Orçamento", () => {
    assert.deepEqual(cenarioDasMetas([fonte({ tipo: "CENARIO", cenarioId: "ref" }), fonte({ tipo: "REALIZADO", ano: 2026 })]), { cenarioId: "ref" });
    assert.deepEqual(cenarioDasMetas([fonte({ tipo: "REALIZADO", ano: 2026 }), fonte({ tipo: "CENARIO", cenarioId: "forecast" }), fonte({ tipo: "CENARIO", cenarioId: "orcado" })]), {
      cenarioId: "forecast",
    });
    assert.equal(cenarioDasMetas([fonte({ tipo: "REALIZADO", ano: 2026 })]), "ORCAMENTO_EMPRESARIAL");
  });

  it("os meses sem competência fechada até o escolhido (o realizado como comparação)", () => {
    assert.deepEqual(mesesSemFechamento([1, 2, 3, 4, 5, 6, 7, 8, 9], 12), [10, 11, 12]);
    assert.deepEqual(mesesSemFechamento([1, 2, 3], 3), []);
    assert.deepEqual(mesesSemFechamento(undefined, 2), [1, 2]);
  });

  it("o aviso dos indicadores fala do acumulado pelos meses fechados, e não da soma", () => {
    const realizado = { tipo: "REALIZADO", nome: "Realizado 2026", ano: 2026 } as ComparacaoDaTela;
    assert.deepEqual(avisosDoRealizado([realizado], [{ mesesSemValor: [11, 12] }], "o acumulado dele vai só pelos meses fechados"), [
      "Realizado 2026: as competências NOV/26 e DEZ/26 não estão fechadas; o acumulado dele vai só pelos meses fechados.",
    ]);
  });
});
