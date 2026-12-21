import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { comTermos, planejar, RegraReagrupamentoError, termosDaSoma, type LinhaR } from "../src/services/dre/reagrupamentoDaEstrutura.js";

/**
 * O arrastar que reagrupa a Estrutura da DRE (20/12/2026, base teste 3600): as regras numa estrutura pequena como a da 3600 no teste do
 * grupo Custos de Frete (CF), com o CF somando o DL e o Frete direto (como o Adão o criou em 18/12/2026).
 */
let ordem = 0;
const l = (codigo: string, tipo: string, grupoSigla: string, atribuicaoSigla: string | null, expressao: string | null, unidades: number[], descricao?: string): LinhaR => ({
  id: codigo,
  codigo,
  tipo,
  grupo: `GRUPO ${grupoSigla}`,
  grupoSigla,
  atribuicao: atribuicaoSigla ? `Atribuição ${atribuicaoSigla}` : null,
  atribuicaoSigla,
  descricao: descricao ?? codigo,
  expressao,
  ordem: ++ordem,
  ativo: true,
  unidades,
});

function estrutura(dl = "DL.MOI.MAO_DE_OBRA_INDIRETA + DL.GGI.GASTOS_GERAIS_INDIRETOS + DL.D.DEPRECIACAO") {
  ordem = 0;
  return [
    l("CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", "TOTAL", "CPV", null, "CPP.CUSTOS_DE_PRODUCAO_CPP + CF.CUSTOS_DE_FRETE_CF", [1, 2, 3]),
    l("CPP.CUSTOS_DE_PRODUCAO_CPP", "SUBTOTAL", "CPP", null, "CPP.MOI.MAO_DE_OBRA_INDIRETA + CPP.GGI.GASTOS_GERAIS_INDIRETOS", [1, 2]),
    l("CPP.MOI.MAO_DE_OBRA_INDIRETA", "SUBTOTAL", "CPP", "MOI", "CPP.MOI.REMUNERACOES_CLT", [1, 2]),
    l("CPP.MOI.REMUNERACOES_CLT", "ITEM", "CPP", "MOI", null, [1, 2]),
    l("CPP.GGI.GASTOS_GERAIS_INDIRETOS", "SUBTOTAL", "CPP", "GGI", "CPP.GGI.VIAGENS_E_ESTADIAS", [1, 2]),
    l("CPP.GGI.VIAGENS_E_ESTADIAS", "ITEM", "CPP", "GGI", null, [1, 2]),
    l("CF.CUSTOS_DE_FRETE_CF", "SUBTOTAL", "CF", null, "DL.DESPESAS_DE_LOGISTICA_DL + DVV.GGV.FRETE_E_DESCARGA", [1, 2, 3]),
    l("DL.DESPESAS_DE_LOGISTICA_DL", "SUBTOTAL", "DL", null, dl, [4]),
    l("DVV.GGV.FRETE_E_DESCARGA", "ITEM", "DVV", "GGV", null, [1, 2, 3]),
    l("DL.MOI.MAO_DE_OBRA_INDIRETA", "SUBTOTAL", "DL", "MOI", "DL.MOI.REMUNERACOES_CLT", [4]),
    l("DL.MOI.REMUNERACOES_CLT", "ITEM", "DL", "MOI", null, [4]),
    l("DL.GGI.GASTOS_GERAIS_INDIRETOS", "SUBTOTAL", "DL", "GGI", "DL.GGI.VIAGENS_E_ESTADIAS", [4]),
    l("DL.GGI.VIAGENS_E_ESTADIAS", "ITEM", "DL", "GGI", null, [4]),
    l("DL.D.DEPRECIACAO", "SUBTOTAL", "DL", "D", "DL.D.DEPRECIACAO_DO_PATRIMONIO", [4]),
    l("DL.D.DEPRECIACAO_DO_PATRIMONIO", "ITEM", "DL", "D", null, [4]),
    l("MB.MARGEM_BRUTA_MB", "TOTAL", "MB", null, "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL-CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", []),
    l("DVV.DESPESAS_VARIAVEIS_DE_VENDA_DVV", "TOTAL", "DVV", null, "DVV.GGV.GASTOS_GERAIS_VARIAVEIS", [1, 2, 3]),
    l("DVV.GGV.GASTOS_GERAIS_VARIAVEIS", "SUBTOTAL", "DVV", "GGV", "DVV.GGV.FRETE_E_DESCARGA + DVV.GGV.COMISSOES", [1, 2, 3], "Gastos Gerais Variáveis"),
    l("DVV.GGV.COMISSOES", "ITEM", "DVV", "GGV", null, [1, 2, 3]),
    l("DFO.DESPESA_FIXA_OPERACIONAL_DFO", "TOTAL", "DFO", null, "DL.DESPESAS_DE_LOGISTICA_DL+DT.DESPESAS_TECNICAS_DT", [4]),
    l("DT.DESPESAS_TECNICAS_DT", "SUBTOTAL", "DT", null, "DT.MOI.MAO_DE_OBRA_INDIRETA", [4]),
    l("DT.MOI.MAO_DE_OBRA_INDIRETA", "SUBTOTAL", "DT", "MOI", "DT.MOI.REMUNERACOES_CLT", [4]),
    l("DT.MOI.REMUNERACOES_CLT", "ITEM", "DT", "MOI", null, [4]),
  ];
}
const recusa = (fn: () => unknown, trecho: RegExp) =>
  assert.throws(fn, (e: unknown) => e instanceof RegraReagrupamentoError && trecho.test(e.message));

describe("termos da soma", () => {
  it("lê as somas simples e recusa as outras contas", () => {
    assert.deepEqual(termosDaSoma("A + B"), ["A", "B"]);
    assert.deepEqual(termosDaSoma("A+B"), ["A", "B"]);
    assert.deepEqual(termosDaSoma("SUM(A,B)"), ["A", "B"]);
    assert.deepEqual(termosDaSoma(""), []);
    assert.equal(termosDaSoma("A-B"), null);
    assert.equal(termosDaSoma("(A + B)"), null);
    assert.equal(comTermos("SUM(A,B)", ["A"]), "SUM(A)");
    assert.equal(comTermos("A+B", ["A", "C"]), "A + C");
    assert.equal(comTermos("A", []), null);
  });
});

describe("reagrupar a Estrutura da DRE", () => {
  it("o grupo MOI do DL dentro do CF: muda o grupo, as somas e as Unidades", () => {
    const p = planejar(estrutura(), { linhaId: "DL.MOI.MAO_DE_OBRA_INDIRETA", alvoId: "CF.CUSTOS_DE_FRETE_CF", posicao: "DENTRO" });
    assert.equal(p.tipo, "REAGRUPAR");
    assert.deepEqual(p.bloco, ["DL.MOI.MAO_DE_OBRA_INDIRETA", "DL.MOI.REMUNERACOES_CLT"]);
    assert.deepEqual(p.campos.map((c) => [c.codigo, c.para.grupoSigla, c.para.atribuicaoSigla]), [
      ["DL.MOI.MAO_DE_OBRA_INDIRETA", "CF", "MOI"],
      ["DL.MOI.REMUNERACOES_CLT", "CF", "MOI"],
    ]);
    const exp = new Map(p.expressoes.map((x) => [x.codigo, x.para]));
    assert.equal(exp.get("DL.DESPESAS_DE_LOGISTICA_DL"), "DL.GGI.GASTOS_GERAIS_INDIRETOS + DL.D.DEPRECIACAO");
    assert.equal(exp.get("CF.CUSTOS_DE_FRETE_CF"), "DL.DESPESAS_DE_LOGISTICA_DL + DVV.GGV.FRETE_E_DESCARGA + DL.MOI.MAO_DE_OBRA_INDIRETA");
    assert.deepEqual(p.unidades.map((u) => [u.codigo, u.ganha]), [
      ["CF.CUSTOS_DE_FRETE_CF", [4]],
      ["CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", [4]],
    ]);
    assert.equal(p.vazio, null);
    // No fim do bloco do CF (as linhas que ele soma, sem as do próprio MOI).
    assert.deepEqual(p.ancora, { depoisDe: "DL.D.DEPRECIACAO_DO_PATRIMONIO" });
  });

  it("o último grupo do DL dentro do CF: o DL fica vazio e sai das somas do CF e do DFO", () => {
    const p = planejar(estrutura("DL.D.DEPRECIACAO"), { linhaId: "DL.D.DEPRECIACAO", alvoId: "CF.CUSTOS_DE_FRETE_CF", posicao: "DENTRO" });
    assert.equal(p.vazio?.codigo, "DL.DESPESAS_DE_LOGISTICA_DL");
    const sem = new Map(p.vazio!.expressoesSemEle.map((x) => [x.codigo, x.para]));
    assert.equal(sem.get("CF.CUSTOS_DE_FRETE_CF"), "DVV.GGV.FRETE_E_DESCARGA + DL.D.DEPRECIACAO");
    assert.equal(sem.get("DFO.DESPESA_FIXA_OPERACIONAL_DFO"), "DT.DESPESAS_TECNICAS_DT");
  });

  it("o Frete dentro do CF (sem o grupo GGV): o SIG cria o grupo, e o Frete sai do DVV e da soma direta do CF", () => {
    const p = planejar(estrutura(), { linhaId: "DVV.GGV.FRETE_E_DESCARGA", alvoId: "CF.CUSTOS_DE_FRETE_CF", posicao: "DENTRO" });
    assert.equal(p.novoGrupo?.codigo, "CF.GGV.GASTOS_GERAIS_VARIAVEIS");
    assert.equal(p.novoGrupo?.descricao, "Gastos Gerais Variáveis");
    assert.deepEqual(p.novoGrupo?.unidades, [1, 2, 3]);
    const exp = new Map(p.expressoes.map((x) => [x.codigo, x.para]));
    assert.equal(exp.get("DVV.GGV.GASTOS_GERAIS_VARIAVEIS"), "DVV.GGV.COMISSOES");
    assert.equal(exp.get("CF.CUSTOS_DE_FRETE_CF"), "DL.DESPESAS_DE_LOGISTICA_DL + CF.GGV.GASTOS_GERAIS_VARIAVEIS");
    assert.deepEqual(p.campos.map((c) => [c.codigo, c.para.grupoSigla, c.para.atribuicaoSigla]), [["DVV.GGV.FRETE_E_DESCARGA", "CF", "GGV"]]);
    assert.equal(p.vazio, null);
  });

  it("um grupo antes de outro: entra na soma ao lado dele", () => {
    const p = planejar(estrutura(), { linhaId: "DL.D.DEPRECIACAO", alvoId: "CPP.GGI.GASTOS_GERAIS_INDIRETOS", posicao: "ANTES" });
    assert.equal(p.para?.codigo, "CPP.CUSTOS_DE_PRODUCAO_CPP");
    assert.equal(p.expressoes.find((x) => x.codigo === "CPP.CUSTOS_DE_PRODUCAO_CPP")?.para, "CPP.MOI.MAO_DE_OBRA_INDIRETA + DL.D.DEPRECIACAO + CPP.GGI.GASTOS_GERAIS_INDIRETOS");
    assert.deepEqual(p.ancora, { antesDe: "CPP.GGI.GASTOS_GERAIS_INDIRETOS" });
    assert.deepEqual(p.unidades.map((u) => [u.codigo, u.ganha]), [
      ["CPP.CUSTOS_DE_PRODUCAO_CPP", [4]],
      ["CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", [4]],
    ]);
  });

  it("na mesma soma, só a posição", () => {
    const p = planejar(estrutura(), { linhaId: "CPP.GGI.GASTOS_GERAIS_INDIRETOS", alvoId: "CPP.MOI.MAO_DE_OBRA_INDIRETA", posicao: "ANTES" });
    assert.equal(p.tipo, "REORDENAR");
    assert.deepEqual(p.expressoes, []);
  });

  it("recusa o mesmo nome no destino", () => {
    recusa(() => planejar(estrutura(), { linhaId: "DL.GGI.GASTOS_GERAIS_INDIRETOS", alvoId: "CPP.CUSTOS_DE_PRODUCAO_CPP", posicao: "DENTRO" }), /já tem o grupo/);
    recusa(() => planejar(estrutura(), { linhaId: "DL.GGI.VIAGENS_E_ESTADIAS", alvoId: "CPP.GGI.GASTOS_GERAIS_INDIRETOS", posicao: "DENTRO" }), /já tem a conta/);
  });

  it("recusa os níveis trocados e as linhas fixas", () => {
    recusa(() => planejar(estrutura(), { linhaId: "DL.MOI.MAO_DE_OBRA_INDIRETA", alvoId: "DT.MOI.MAO_DE_OBRA_INDIRETA", posicao: "DENTRO" }), /O grupo vai dentro de um Subtotal/);
    recusa(() => planejar(estrutura(), { linhaId: "DL.MOI.MAO_DE_OBRA_INDIRETA", alvoId: "DT.MOI.REMUNERACOES_CLT", posicao: "ANTES" }), /ao lado de outro grupo/);
    recusa(() => planejar(estrutura(), { linhaId: "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", alvoId: "DFO.DESPESA_FIXA_OPERACIONAL_DFO", posicao: "ANTES" }), /Os totais ficam fixos/);
    recusa(() => planejar(estrutura(), { linhaId: "DT.DESPESAS_TECNICAS_DT", alvoId: "MB.MARGEM_BRUTA_MB", posicao: "DENTRO" }), /fica fixa/);
    recusa(() => planejar(estrutura(), { linhaId: "CF.CUSTOS_DE_FRETE_CF", alvoId: "DL.MOI.MAO_DE_OBRA_INDIRETA", posicao: "ANTES" }), /está dentro de/);
  });

  it("o CF nascido vazio (21/12/2026): entra no CPV arrastado e recebe o Frete, com o grupo GGV criado", () => {
    const vazio = estrutura().map((l) => (l.codigo === "CF.CUSTOS_DE_FRETE_CF" ? { ...l, expressao: null } : l.codigo === "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV" ? { ...l, expressao: "CPP.CUSTOS_DE_PRODUCAO_CPP" } : l));
    const noCPV = planejar(vazio, { linhaId: "CF.CUSTOS_DE_FRETE_CF", alvoId: "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", posicao: "DENTRO" });
    assert.equal(noCPV.expressoes.find((x) => x.codigo === "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV")?.para, "CPP.CUSTOS_DE_PRODUCAO_CPP + CF.CUSTOS_DE_FRETE_CF");
    const frete = planejar(vazio, { linhaId: "DVV.GGV.FRETE_E_DESCARGA", alvoId: "CF.CUSTOS_DE_FRETE_CF", posicao: "DENTRO" });
    assert.equal(frete.novoGrupo?.codigo, "CF.GGV.GASTOS_GERAIS_VARIAVEIS");
    assert.equal(frete.expressoes.find((x) => x.codigo === "CF.CUSTOS_DE_FRETE_CF")?.para, "CF.GGV.GASTOS_GERAIS_VARIAVEIS");
    assert.equal(frete.expressoes.find((x) => x.codigo === "DVV.GGV.GASTOS_GERAIS_VARIAVEIS")?.para, "DVV.GGV.COMISSOES");
  });

  it("o subtotal DL dentro do DFO sai das duas somas de antes (o CF e o DFO) e fica só no destino", () => {
    const p = planejar(estrutura(), { linhaId: "DL.DESPESAS_DE_LOGISTICA_DL", alvoId: "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV", posicao: "DENTRO" });
    const exp = new Map(p.expressoes.map((x) => [x.codigo, x.para]));
    assert.equal(exp.get("CF.CUSTOS_DE_FRETE_CF"), "DVV.GGV.FRETE_E_DESCARGA");
    assert.equal(exp.get("DFO.DESPESA_FIXA_OPERACIONAL_DFO"), "DT.DESPESAS_TECNICAS_DT");
    assert.equal(exp.get("CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV"), "CPP.CUSTOS_DE_PRODUCAO_CPP + CF.CUSTOS_DE_FRETE_CF + DL.DESPESAS_DE_LOGISTICA_DL");
  });
});
