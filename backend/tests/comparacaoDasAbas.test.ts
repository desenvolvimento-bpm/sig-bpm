import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unzipSync, strFromU8 } from "fflate";

import { basesComAsComparacoes, celulaDaAba, codigosComValor, COMPARACAO_ZERADA, parDaAba, valoresDosMeses } from "../src/services/relatorios/comparacaoDasAbas.js";
import { agruparResultados } from "../src/services/relatorios/custosDeServicosAgrupados.js";
import { arquivoDeResultados, identificacaoLivre, type Bloco } from "../src/services/relatorios/exportacaoRelatoriosService.js";

// As comparações das abas Centros de Custo e Linhas (08/12/2026, pedido do Adão: as regras de comparação das outras abas): o valor de
// uma comparação no mês escolhido e no acumulado, sobre as bases dela, e as colunas da Diferença e do Atingimento de cada comparação.

const mapa = (o: Record<string, number>) => new Map(Object.entries(o));
const MOD = { codigo: "CPP.MOD.MAO_DE_OBRA_DIRETA", grupoSigla: "CPP" };
const RLPF = "ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO";

describe("as comparações das abas de grupo e de linha (08/12/2026)", () => {
  it("o mês e o acumulado somam só os meses com valor, com o % sobre as bases da própria comparação", () => {
    const v = valoresDosMeses(
      [mapa({ [MOD.codigo]: 10 }), mapa({ [MOD.codigo]: 20 }), mapa({ [MOD.codigo]: 30 })],
      [mapa({ [RLPF]: 100 }), mapa({ [RLPF]: 100 }), mapa({ [RLPF]: 200 })],
      [true, false, true],
      3,
    );
    assert.deepEqual(celulaDaAba(v, "centros", MOD, "mes"), { valor: 30, pct: 0.15, unitario: null });
    // O fevereiro sem valor (no realizado, a competência não fechada) fica fora do acumulado e entra no aviso.
    assert.deepEqual(celulaDaAba(v, "centros", MOD, "total"), { valor: 40, pct: 0.13333333, unitario: null });
    assert.deepEqual(v.mesesSemValor, [2]);
  });

  it("o mês sem valor fica em branco; a comparação zerada (a Padrão sem o cenário) dá zero, como o orçado das visões", () => {
    const v = valoresDosMeses([mapa({ [MOD.codigo]: 10 }), new Map()], [mapa({ [RLPF]: 100 }), new Map()], [true, false], 2);
    assert.deepEqual(parDaAba(v, "centros", MOD).mes, { valor: null, pct: null, unitario: null });
    assert.equal(parDaAba(v, "centros", MOD).total.valor, 10);
    assert.deepEqual(celulaDaAba(COMPARACAO_ZERADA, "centros", MOD, "total"), { valor: 0, pct: null, unitario: null });
  });

  it("as linhas que entram pela comparação são as com valor diferente de zero", () => {
    const v = valoresDosMeses([mapa({ A: 0, B: 0.00001, C: -5 })], [new Map()], [true], 1);
    assert.deepEqual(codigosComValor(v), ["C"]);
  });

  it("as bases do CS agrupado levam as do orçado e as de cada comparação, e o % do CS agrupado sai delas", () => {
    const RLM = "ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM";
    const RLC = "ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR";
    const comp = valoresDosMeses(
      [mapa({ "CSM.MOD.REMUNERACOES_CLT": 30, "CSC.MOD.REMUNERACOES_CLT": 10 })],
      [mapa({ [RLM]: 300, [RLC]: 100 })],
      [true],
      1,
    );
    const bases = basesComAsComparacoes(
      { [RLM]: { meses: [500], total: 500 }, [RLC]: { meses: [500], total: 500 }, "S.MONTAGEM_DO_PRE_FABRICADO_M": { meses: [10], total: 10 } },
      null,
      [{ chave: "PREVISAO", valores: comp }],
    )!;
    assert.deepEqual(bases[RLM].prova, { PREVISAO: { mes: 300, total: 300 } });
    const celula = (valor: number) => ({ valor, pct: null, unitario: null });
    const linha = (codigo: string, descricao: string, v: number, c: number) => ({
      codigo,
      tipo: "ITEM",
      grupo: "",
      grupoSigla: codigo.split(".")[0],
      descricao,
      podeDetalhar: false,
      meses: [celula(v)],
      total: celula(v),
      prova: { PREVISAO: { mes: celula(c), total: celula(c) } },
    });
    const { linhas } = agruparResultados({
      linhas: [linha("CSM.MOD.REMUNERACOES_CLT", "Remunerações CLT", 60, 30), linha("CSC.MOD.REMUNERACOES_CLT", "Remunerações CLT", 40, 10)],
      basesDosServicos: bases,
    });
    assert.equal(linhas.length, 1);
    // O realizado sobre 1.000 (500 + 500); a comparação sobre as bases dela (300 + 100).
    assert.equal(linhas[0].total.pct, 0.1);
    assert.equal(linhas[0].prova!.PREVISAO!.total.valor, 40);
    assert.equal(linhas[0].prova!.PREVISAO!.total.pct, 0.1);
  });
});

describe("o Exportar com as comparações lado a lado (08/12/2026)", () => {
  const celula = (valor: number, pct: number | null = null) => ({ valor, pct, unitario: null });
  const bloco: Bloco = {
    nome: "Consolidado",
    titulo: "Consolidado",
    semUnitario: true,
    comparados: [
      { chave: "ORCAMENTO_EMPRESARIAL", rotulo: "ORÇADO TOTAL/26" },
      { chave: "PREVISAO", rotulo: "FORECAST TOTAL/26" },
    ],
    dados: {
      ano: 2026,
      ate: 1,
      meses: [{ mes: 1, rotulo: "JAN/26", apurado: true }],
      linhas: [
        {
          codigo: "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL",
          tipo: "TOTAL",
          grupo: "",
          grupoSigla: "RO",
          descricao: "RECEITA OPERACIONAL LÍQUIDA (ROL)",
          volume: false,
          podeDetalhar: false,
          meses: [celula(1065, 1)],
          total: celula(1065, 1),
          prova: { ORCAMENTO_EMPRESARIAL: { mes: celula(1000, 1), total: celula(1000, 1) }, PREVISAO: { mes: celula(1200, 1), total: celula(1200, 1) } },
        } as Bloco["dados"]["linhas"][number],
      ],
    },
  };

  it("no Excel, a Diferença e o Atingimento (com o sinal) depois do total de cada comparação", () => {
    const x = arquivoDeResultados([bloco], identificacaoLivre("Teste", "Adão"), "xlsx", "Teste", "teste.xlsx");
    const arquivos = unzipSync(x.conteudo);
    const textos = Object.entries(arquivos)
      .filter(([nome]) => nome.endsWith(".xml"))
      .map(([, c]) => strFromU8(c))
      .join("\n");
    assert.equal((textos.match(/DIFERENÇA/g) ?? []).length >= 1, true);
    assert.equal((textos.match(/ATINGIMENTO/g) ?? []).length >= 1, true);
    // 1.065 ÷ 1.000 − 100% e 1.065 ÷ 1.200 − 100%.
    assert.ok(textos.includes("+6,5%"));
    assert.ok(textos.includes("-11,3%"));
  });

  it("no PDF, as páginas do comparativo depois das da DRE", () => {
    const pdf = Buffer.from(arquivoDeResultados([bloco], identificacaoLivre("Teste", "Adão"), "pdf", "Teste", "teste.pdf").conteudo).toString("latin1");
    assert.ok(pdf.startsWith("%PDF"));
    assert.equal((pdf.match(/\/Type\s*\/Page\b/g) ?? []).length, 2);
  });
});
