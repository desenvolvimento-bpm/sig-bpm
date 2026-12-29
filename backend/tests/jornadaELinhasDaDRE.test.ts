import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { metasDosDias } from "../src/services/acompanhamentoOperacao/calculos.js";
import { diasDaJornada, diasDaMascara, diasUteisDoMes, feriadosDoMes, mascaraDosDias } from "../src/services/cenarios/calendario.js";
import { bloqueiosDoUsuario, contaDaPremissa, linhasDaDREDasPremissas, recusaDasBloqueadas } from "../src/services/cenarios/linhasDaDRECenario.js";
import type { LinhaEstrutura } from "../src/services/dre/apuracaoUnidades.js";

describe("a Jornada no calendário das Premissas (28/12/2026)", () => {
  it("os dias úteis e os feriados do mês", () => {
    // Janeiro de 2027: o dia 1 (sexta) é feriado; 20 dias úteis.
    assert.deepEqual(feriadosDoMes(2027, 1), [1]);
    assert.equal(diasUteisDoMes(2027, 1).length, 20);
    assert.equal(diasUteisDoMes(2027, 1)[0], 4);
  });

  it("a máscara guarda os dias marcados", () => {
    assert.equal(mascaraDosDias([1, 3]), 5);
    assert.deepEqual(diasDaMascara(5, 31), [1, 3]);
    assert.deepEqual(diasDaMascara(mascaraDosDias([31, 2, 15]), 31), [2, 15, 31]);
  });

  it("sem a quantidade gravada, os dias úteis; com a máscara da mesma quantidade, os dias dela", () => {
    assert.deepEqual(diasDaJornada(2027, 2), diasUteisDoMes(2027, 2));
    assert.deepEqual(diasDaJornada(2027, 2, 2, mascaraDosDias([6, 13])), [6, 13]);
  });

  it("nos cenários gravados antes do calendário, os dias úteis na ordem até completar a quantidade", () => {
    // Dezembro de 2027 com 13 dias (o Orçamento Empresarial): os 13 primeiros dias úteis.
    assert.deepEqual(diasDaJornada(2027, 12, 13), [1, 2, 3, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17]);
    // A máscara com outra quantidade (a importação mudou o número) também.
    assert.deepEqual(diasDaJornada(2027, 2, 3, mascaraDosDias([6, 13])), [1, 2, 3]);
    // Passando dos dias úteis (fevereiro de 2027 tem 20), os sábados vêm antes dos outros dias.
    assert.deepEqual(diasDaJornada(2027, 2, 21).filter((d) => !diasUteisDoMes(2027, 2).includes(d)), [6]);
    assert.deepEqual(diasDaJornada(2027, 2, 0), []);
  });
});

describe("as metas diárias do Acompanhamento da Operação pela Jornada (28/12/2026)", () => {
  it("a meta do mês ÷ os dias da Jornada, só nos dias dela", () => {
    assert.deepEqual(metasDosDias(5, 30, [1, 2, 4]), [10, 10, null, 10, null]);
    assert.deepEqual(metasDosDias(3, null, [1, 2, 3]), [null, null, null]);
    assert.deepEqual(metasDosDias(3, 30, []), [null, null, null]);
  });

  it("no total, a meta do dia de cada parte que trabalha nele, na proporção da meta do total", () => {
    const partes = [
      { meta: 20, dias: [1, 2] },
      { meta: 30, dias: [2, 3] },
    ];
    assert.deepEqual(metasDosDias(3, 50, [], partes), [10, 25, 15]);
    assert.deepEqual(metasDosDias(3, 100, [], partes), [20, 50, 30]);
    // Sem as metas das partes, a do total ÷ os dias de alguma delas.
    assert.deepEqual(
      metasDosDias(3, 10, [], [
        { meta: null, dias: [1] },
        { meta: null, dias: [3] },
      ]),
      [5, null, 5],
    );
  });
});

const linha = (codigo: string, tipo: LinhaEstrutura["tipo"], descricao = codigo): LinhaEstrutura => ({
  id: codigo,
  codigo,
  tipo,
  grupo: "",
  grupoSigla: codigo.split(".")[0],
  atribuicao: null,
  atribuicaoSigla: null,
  descricao,
  expressao: null,
  unidades: [1],
});

describe("as Linhas da DRE dos cenários analíticos (28/12/2026)", () => {
  const est = [
    linha("CPP.CUSTOS_DE_PRODUCAO_CPP", "SUBTOTAL", "CUSTOS DE PRODUÇÃO (CP)"),
    linha("CPP.MOD.MAO_DE_OBRA_DIRETA", "SUBTOTAL", "Mão de Obra Direta"),
    linha("CPP.MOD.SALARIOS", "ITEM", "Salários"),
    linha("CPP.MOD.FERIAS", "ITEM", "Férias"),
    linha("CPP.GGI.GASTOS_GERAIS_INDIRETOS", "SUBTOTAL", "Gastos Gerais Indiretos"),
    linha("CPP.GGI.ENERGIA", "ITEM", "Energia"),
    linha("DL.DESPESAS_DE_LOGISTICA_DL", "SUBTOTAL", "DESPESAS DE LOGÍSTICA (DL)"),
    linha("DL.GGI.GASTOS_GERAIS_INDIRETOS", "SUBTOTAL", "Gastos Gerais Indiretos"),
    linha("DL.GGI.FRETE", "ITEM", "Frete"),
  ];

  it("as contas das premissas por Departamento e Grupo, sem os que ficam sem contas", () => {
    const r = linhasDaDREDasPremissas(est, new Set(["CPP.MOD.SALARIOS", "DL.GGI.FRETE"]));
    assert.deepEqual(
      r.map((l) => [l.codigo, l.conta]),
      [
        ["CPP.CUSTOS_DE_PRODUCAO_CPP", false],
        ["CPP.MOD.MAO_DE_OBRA_DIRETA", false],
        ["CPP.MOD.SALARIOS", true],
        ["DL.DESPESAS_DE_LOGISTICA_DL", false],
        ["DL.GGI.GASTOS_GERAIS_INDIRETOS", false],
        ["DL.GGI.FRETE", true],
      ],
    );
    assert.deepEqual(r.find((l) => l.codigo === "CPP.MOD.SALARIOS")!.acima, ["CPP.CUSTOS_DE_PRODUCAO_CPP", "CPP.MOD.MAO_DE_OBRA_DIRETA"]);
  });

  it("a conta de cada premissa das unidades", () => {
    assert.equal(contaDaPremissa("RB:ESTRUTURA:ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO"), "ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO");
    assert.equal(contaDaPremissa("CUSTO:ESTRUTURA:CPP.MP.CIMENTO"), "CPP.MP.CIMENTO");
    assert.equal(contaDaPremissa("COMISSOES:ESTRUTURA"), "DVV.GGV.COMISSOES_DE_REPRESENTANTES_E_TERCEIROS");
    assert.equal(contaDaPremissa("DEMANDA:ESTRUTURA"), null);
    assert.equal(contaDaPremissa("DIAS_UTEIS"), null);
  });

  it("só quem criou o cenário e o Administrador editam as contas bloqueadas", () => {
    const c = { criadoPorId: "u1", contasBloqueadas: ["CPP.MOD.SALARIOS"] };
    assert.equal(bloqueiosDoUsuario(c, { id: "u1" }).size, 0);
    assert.equal(bloqueiosDoUsuario(c, { id: "u2", admin: true }).size, 0);
    assert.deepEqual([...bloqueiosDoUsuario(c, { id: "u2" })], ["CPP.MOD.SALARIOS"]);
    const recusa = recusaDasBloqueadas(bloqueiosDoUsuario(c, { id: "u2" }), ["CPP.MOD.SALARIOS", "DL.GGI.FRETE", null], est);
    assert.match(recusa ?? "", /^A conta Salários está bloqueada \(Configurações \/ Linhas da DRE\)/);
    assert.equal(recusaDasBloqueadas(bloqueiosDoUsuario(c, { id: "u2" }), ["DL.GGI.FRETE"], est), null);
  });
});
