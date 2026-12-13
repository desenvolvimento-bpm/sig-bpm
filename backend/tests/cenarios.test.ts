import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LinhaPlanilha, ValorCelula } from "../src/lib/xlsx.js";
import { limiteDaLinha, mesesAcima, totaisDaDRE } from "../src/services/cenarios/comparativoCenario.js";
import { abaDaChave, abaDaPlanilha, abaDeInvestimentos, chaveDaDescricao, lerArquivoDePremissas, mediaEmFormula, nadaAImportar, precisaJustificar, type LinhaDaPlanilha } from "../src/services/cenarios/planilhaPremissas.js";
import { gerarXlsx } from "../src/lib/xlsxEscrita.js";
import { classificar, rotuloDoComparado } from "../src/services/cenarios/indicadoresDoCenario.js";
import { acharAba, lerAbaDRE, lerAbaMetas } from "../src/services/cenarios/leituraCenario.js";
import { diasUteis, pascoa } from "../src/services/cenarios/calendario.js";
import { C, calcularPremissas, calcularTabela, converterPremissasDeAntes, linhasDaTabela, linhasDasPremissas, porPercentual, resultadosDasLinhas } from "../src/services/cenarios/premissasCenario.js";
import { alocarCentros, contasDoGrupo, percentuaisDasBases, rateiosSemBase } from "../src/services/cenarios/centrosCenario.js";
import { dividirPelaAlocacao, dividirPorLinhas, linhaDaTarefa, mediaDoPeriodo, mediaNoPeriodo, vendaDaObra, divisorDoFrete } from "../src/services/cenarios/referenciaAnalitico.js";
import { quadroDoGrupo, quadrosDeLotacao } from "../src/services/cenarios/lotacaoCenario.js";
import { basesDosProjetos } from "../src/services/cenarios/projetosCenario.js";
import { grupoDaLotacao } from "../src/services/listas/lotacaoDosCentros.js";
import { rateiosSemVolume, type LinhaEstrutura } from "../src/services/dre/apuracaoUnidades.js";
import { calcularInvestimentosEExtra, contasExtra, depreciacaoMensal, depreciacaoNosMeses } from "../src/services/cenarios/investimentosCenario.js";
import { Prisma } from "../src/generated/prisma/client.js";
import { ESTRUTURA_INICIAL_INDICADORES } from "../src/services/relatorios/estruturaInicialIndicadores.js";
import { IND } from "../src/services/relatorios/indicadoresDoSistema.js";

const planilha = (...linhas: ValorCelula[][]): LinhaPlanilha[] => linhas.map((celulas, i) => ({ numero: i + 1, celulas }));
const ESTRUTURA = [
  { id: "a", codigo: "RO", descricao: "RECEITA OPERACIONAL LÍQUIDA (ROL)" },
  { id: "b", codigo: "P.PISTAS", descricao: "Produção do Pré-Fabricado (pistas)" },
  { id: "c", codigo: "CPP.MOD", descricao: "Mão de Obra Direta" },
  { id: "d", codigo: "CSM.MOD", descricao: "Mão de Obra Direta" },
];

describe("leitura do cenário sintético", () => {
  it("acha as abas pelo nome, sem confundir com as (R) e (O)", () => {
    assert.equal(acharAba(["Consolidado (R)", "Desp. +Extra", "Extra RN"], ["Desp.+Extra"]), "Desp. +Extra");
    assert.equal(acharAba(["Consolidado (R)"], ["Consolidado"]), null);
  });

  it("liga as linhas da DRE pela descrição, na ordem, e lê os meses (a primeira coluna de cada mês)", () => {
    const aba = lerAbaDRE(
      0,
      "Consolidado",
      planilha(
        ["PROJEÇÃO: CONSOLIDADO", "JAN/26", "%", "FEV/26", "%", "FEV/26"],
        ["RECEITA OPERACIONAL LÍQUIDA (ROL)", 100, 1, 200, 1, 999],
        ["Produção do Pré-Fabricado (pst)", 5, "-", "-", "-", 0],
        ["Mão de Obra Direta", 10, 0.1, 20, 0.1, 0],
        ["Mão de Obra Direta", 30, 0.3, 40, 0.2, 0],
        ["DESPESAS + EXTRA OPERACIONAL (DEO)", 7, 0, 7, 0, 0],
        ["Linha Nova", 1, 0, 0, 0, 0],
      ),
      ESTRUTURA,
    );
    assert.ok(aba);
    assert.equal(aba.ano, 2026);
    assert.equal(aba.meses, 2);
    const v = (id: string, mes: number) => aba.valores.find((x) => x.linhaDREId === id && x.mes === mes)?.valor;
    assert.equal(v("a", 2), 200);
    assert.equal(v("b", 1), 5);
    assert.equal(v("b", 2), undefined);
    assert.equal(v("c", 1), 10);
    assert.equal(v("d", 2), 40);
    assert.deepEqual(aba.semPar, ["7: Linha Nova"]);
  });

  it("aba com o nome de uma unidade que não é DRE fica de fora", () => {
    assert.equal(lerAbaDRE(3, "Serviços", planilha(["GRUPO", "INDICADOR", "JAN/2026"], ["Serviços", "Rendimento: Montagem", 1]), ESTRUTURA), null);
  });

  it("lê as metas pelo nome do indicador, com o apelido do quadro de lotação", () => {
    const m = lerAbaMetas(
      "Metas",
      planilha(["GRUPO", "INDICADOR", "TIPO", "JAN/2026", "FEV/2026", "ACUM. (O)"], ["x", "Turnover", "↓", 0.02, 0.03, 0.05], ["x", "Quadro de Lotação", "=", 300, null, 300], ["x", "Outro", "=", 1, 1, 1]),
      ["Turnover", "Quadro de Lotação Total"],
    );
    assert.ok(m);
    assert.equal(m.ano, 2026);
    assert.deepEqual(m.valores, [
      { nome: "Turnover", mes: 1, valor: 0.02 },
      { nome: "Turnover", mes: 2, valor: 0.03 },
      { nome: "Quadro de Lotação Total", mes: 1, valor: 300 },
    ]);
    assert.deepEqual(m.ignorados, ["Outro"]);
  });

  it("classifica os indicadores: da DRE, manuais, calculados (eficiências) e importados", () => {
    const classe = new Map(ESTRUTURA_INICIAL_INDICADORES.map((i) => [i.nome, classificar(i)]));
    assert.equal(classe.get("Custos de Produção: Matriz (CPP)"), "RESULTADO");
    assert.equal(classe.get("Quadro de Lotação: MO Direta Matriz"), "MANUAL");
    assert.equal(classe.get("Venda: Total"), "MANUAL");
    assert.equal(classe.get("Eficiência da Produção: MO Direta Matriz"), "CALCULADO");
    assert.equal(classe.get("Eficiência da Operação: MO Geral Total"), "CALCULADO");
    assert.equal(classe.get("Liberação de Projetos: Total"), "IMPORTADO");
    assert.equal(classe.get("Atingimento da MC Acumulada"), "IMPORTADO");
    const contagem = [...classe.values()].reduce<Record<string, number>>((m, c) => ({ ...m, [c]: (m[c] ?? 0) + 1 }), {});
    assert.deepEqual(contagem, { RESULTADO: 53, MANUAL: 33, CALCULADO: 25, IMPORTADO: 7 });
  });

  it("no analítico (16/11/2026), a Liberação de Projetos: Matriz e Filial são manuais e o Total, calculado; os quadros, calculados", () => {
    const classe = new Map(ESTRUTURA_INICIAL_INDICADORES.map((i) => [i.nome, classificar(i, true)]));
    assert.equal(classe.get("Liberação de Projetos: Matriz"), "MANUAL");
    assert.equal(classe.get("Liberação de Projetos: Filial"), "MANUAL");
    assert.equal(classe.get("Liberação de Projetos: Total"), "CALCULADO");
    assert.equal(classe.get("Quadro de Lotação: MO Direta Matriz"), "CALCULADO");
    assert.equal(classe.get("Atingimento da MC Acumulada"), "IMPORTADO");
  });

  it("as bases do rateio de Projeto são a Liberação de Projetos dos meses (o mês 0, a média, não entra)", () => {
    // Pelo ID dos indicadores (25/11/2026: os valores dos cenários guardam o ID).
    const bases = basesDosProjetos([
      { indicador: IND.LIBERACAO_MATRIZ, mes: 0, valor: 999 },
      { indicador: IND.LIBERACAO_MATRIZ, mes: 1, valor: new Prisma.Decimal("300.5") },
      { indicador: IND.LIBERACAO_FILIAL, mes: 1, valor: 100 },
      { indicador: IND.LIBERACAO_FILIAL, mes: 12, valor: 50 },
      { indicador: IND.VENDA_TOTAL, mes: 1, valor: 7 },
    ]);
    assert.deepEqual(bases.get("PROJETO|MATRIZ"), [300.5, ...Array(11).fill(0)]);
    assert.deepEqual(bases.get("PROJETO|FILIAL"), [100, ...Array(10).fill(0), 50]);
    assert.equal(bases.size, 2);
  });

  it("a Metodologia com outros indicadores ([INDICADOR], 23/10/2026) é calculada no cenário; com Listas ou metas, importada", () => {
    const i = (formula: string) => classificar({ nome: "X", formula, peso: null, modo: "SOMA" });
    assert.equal(i("[INDICADOR|Venda: Total] * 2"), "CALCULADO");
    assert.equal(i("[INDICADOR|Venda: Total] / [DRE|0|MC.MARGEM_DE_CONTRIBUICAO_MC]"), "CALCULADO");
    assert.equal(i("[INDICADOR|Venda: Total] / [META|Venda: Total]"), "IMPORTADO");
    // A Fórmula do Acumulado (o modo FORMULA, gravada em peso) também conta.
    const f = (peso: string) => classificar({ nome: "X", formula: "[DRE|0|MC.MARGEM_DE_CONTRIBUICAO_MC]", peso, modo: "FORMULA" });
    assert.equal(f("[INDICADOR|Venda: Total|ACUM]"), "CALCULADO");
    assert.equal(f("[META|Venda: Total|ACUM]"), "IMPORTADO");
  });
});

describe("comparativo entre cenários", () => {
  const linha = (codigo: string, tipo: "SECAO" | "ITEM" | "SUBTOTAL" | "TOTAL", descricao = codigo) => ({ id: codigo, codigo, tipo, grupo: "", grupoSigla: "", atribuicao: null, descricao, expressao: null, unidades: [] });
  it("os totais são os do nível Totais; cada conta fica sob o último total; a PS entra com os volumes, e os totais que só somam outros saem (15/10/2026)", () => {
    const { totais, verificadas, linhas } = totaisDaDRE([
      linha("PS.PRODUCAO", "SECAO"),
      linha("P.PRODUCAO", "SECAO"),
      linha("P.PISTAS", "ITEM"),
      linha("RO.ROL", "TOTAL"),
      linha("ROB.ROB", "SUBTOTAL"),
      linha("ROB.RBPF", "ITEM"),
      linha("CPP.CPP", "SUBTOTAL"),
      linha("CPP.MOD.MAO", "SUBTOTAL"),
      linha("CPP.MOD.CLT", "ITEM"),
      linha("MB.MB", "TOTAL"),
    ]);
    assert.deepEqual(totais.map((t) => t.codigo), ["PS.PRODUCAO", "ROB.ROB", "CPP.CPP"]);
    assert.deepEqual(
      verificadas.map((v) => `${v.total.codigo}:${v.linha.codigo}`),
      ["PS.PRODUCAO:P.PISTAS", "ROB.ROB:ROB.RBPF", "CPP.CPP:CPP.MOD.CLT"],
    );
    // O volume fica sob a PS e a Produção (a variação de cada uma vale para ele).
    assert.deepEqual(linhas.find((l) => l.linha.codigo === "P.PISTAS")!.acima, ["PS.PRODUCAO", "P.PRODUCAO"]);
  });
  it("a planilha das premissas: Justificar? pelo total dos doze meses sobre o Total da Referência (15/10/2026), a aba de cada código e a leitura do que se exportou", () => {
    const meses = Array<number | null>(12).fill(null);
    // Total da Referência 1.200: 1.300 (8,33%) cabe nos 10%; 1.330 (10,83%) passa; um mês alto não basta mais.
    assert.equal(precisaJustificar({ limite: 10, media: 100, meses: [200, ...Array(11).fill(100)] }), false);
    assert.equal(precisaJustificar({ limite: 10, media: 100, meses: [230, ...Array(11).fill(100)] }), true);
    // Os meses em branco valem zero: só dois meses preenchidos ficam muito abaixo do total.
    assert.equal(precisaJustificar({ limite: 10, media: 100, meses: [105, 95, ...meses.slice(2)] }), true);
    // Com a referência zero, Sim quando o total não é zero.
    assert.equal(precisaJustificar({ limite: 10, media: 0, meses: [...meses] }), false);
    assert.equal(precisaJustificar({ limite: 10, media: 0, meses: [1, ...meses.slice(1)] }), true);
    assert.equal(precisaJustificar({ limite: null, media: 100, meses: [500, ...meses.slice(1)] }), false);
    assert.equal(precisaJustificar({ limite: 10, media: null, meses: [500, ...meses.slice(1)] }), false);
    assert.equal(abaDaChave("P|2|GLOBAL|DEMANDA:X"), "2");
    assert.equal(abaDaChave("C|PCP (CRI)|CPP.MOI.REMUNERACOES_CLT"), "centros");
    assert.equal(abaDaChave("L|PCP (CRI)"), "centros");
    assert.equal(abaDaChave("I|Venda: Global"), "manuais");
    assert.equal(abaDaChave("Z|x"), null);
    const linhas: LinhaDaPlanilha[] = [
      { aba: "centros", chave: "C|ESTRUTURA|CPP.MOD.REMUNERACOES_CLT", descricao: ["ESTRUTURA", "Mão de Obra Direta", "Remunerações CLT"], und: "R$", conta: "CPP.MOD.REMUNERACOES_CLT", limite: 5, media: 1000, meses: [1000, 1200, ...meses.slice(2)], justificativa: "Dissídio" },
      { aba: "centros", chave: "L|ESTRUTURA", descricao: ["ESTRUTURA", "Quadro de Lotação", "Colaboradores"], und: "colab.", conta: null, limite: null, media: 44, meses: Array(12).fill(44), justificativa: null },
    ];
    const xlsx = gerarXlsx([abaDaPlanilha("Centros de Custo", "centros", linhas, Array.from({ length: 12 }, (_, k) => `M${k + 1}`), "teste")]);
    const [lido] = lerArquivoDePremissas("p.xlsx", xlsx);
    assert.deepEqual(lido.erros, []);
    // 11/11/2026: sem a coluna Código, a linha pela aba e pelas descrições.
    assert.deepEqual(lido.linhas.map((l) => [l.chave, l.doTipo && chaveDaDescricao(l.doTipo, l.descricao), l.meses[0], l.meses[1], l.meses[2], l.justificativa]), [
      [null, "centros|ESTRUTURA › Mão de Obra Direta › Remunerações CLT", 1000, 1200, null, "Dissídio"],
      [null, "centros|ESTRUTURA › Quadro de Lotação › Colaboradores", 44, 44, 44, null],
    ]);
    // As abas das unidades (os mesmos rótulos) pelo título; os arquivos de antes, com o Código, pela chave.
    const unidade: LinhaDaPlanilha = { aba: "2", chave: "P|2|GLOBAL|DEMANDA:X", descricao: ["Global", "Produção", "Estrutura (m³)", "Demanda Diária"], und: "m³/dia", conta: null, limite: null, media: 10, meses: Array(12).fill(10), justificativa: null };
    const [daFilial] = lerArquivoDePremissas("f.xlsx", gerarXlsx([abaDaPlanilha("Filial", "2", [unidade], Array.from({ length: 12 }, (_, k) => `M${k + 1}`), "teste")]));
    assert.deepEqual([daFilial.linhas[0].doTipo, daFilial.linhas[0].chave], ["2", null]);
    const antiga = abaDaPlanilha("Filial", "2", [unidade], Array.from({ length: 12 }, (_, k) => `M${k + 1}`), "teste");
    antiga.linhas[4].unshift({ valor: "Código (não altere)" });
    antiga.linhas[5].unshift({ valor: unidade.chave });
    const [daAntiga] = lerArquivoDePremissas("a.xlsx", gerarXlsx([antiga]));
    assert.deepEqual([daAntiga.erros, daAntiga.linhas[0].chave, daAntiga.linhas[0].meses[0]], [[], "P|2|GLOBAL|DEMANDA:X", 10]);
    assert.match(lerArquivoDePremissas("x.xlsx", gerarXlsx([{ nome: "Outra", larguras: [10], linhas: [[{ valor: "a" }]] }]))[0].erros[0], /não está no padrão/);
  });

  it("uma aba do Exportar com uma coluna apagada recusa o arquivo (20/11/2026); um arquivo sem nada a mudar não é válido", () => {
    const meses = Array.from({ length: 12 }, (_, k) => `M${k + 1}`);
    const extra: LinhaDaPlanilha = { aba: "extra", chave: "X|4|DFC.DESPESAS_BANCARIAS", descricao: ["Despesas e Extra", "DFC", "Despesas Bancárias"], und: "R$", conta: null, limite: null, media: 100, meses: Array(12).fill(2300), justificativa: null };
    const centro: LinhaDaPlanilha = { aba: "centros", chave: "C|X|Y", descricao: ["X", "Mão de Obra Direta", "Remunerações CLT"], und: "R$", conta: null, limite: null, media: 1, meses: Array(12).fill(1), justificativa: null };
    const aba = abaDaPlanilha("Extra-Operacional", "extra", [extra], meses, "teste");
    // A coluna Und. (a quarta: depois de Unidade, Seção e Conta) apagada, como no arquivo de 16/11/2026.
    for (const l of aba.linhas) if (l.length > 3) l.splice(3, 1);
    const [lido] = lerArquivoDePremissas("e.xlsx", gerarXlsx([aba, abaDaPlanilha("Centros de Custo", "centros", [centro], meses, "teste")]));
    assert.equal(lido.erros.length, 1);
    assert.match(lido.erros[0], /A aba Extra-Operacional é do Exportar Premissas .* falta a coluna “Und\.”/);
    // Uma aba de fora do Exportar (sem o título "Premissas · …") segue ignorada, sem aviso desde 24/11/2026 (o modal lista só as
    // abas usadas).
    const [outra] = lerArquivoDePremissas("o.xlsx", gerarXlsx([{ nome: "Notas", larguras: [10], linhas: [[{ valor: "Minhas contas" }]] }, abaDaPlanilha("Centros de Custo", "centros", [centro], meses, "teste")]));
    assert.deepEqual([outra.erros, outra.avisos.length, outra.abas.length], [[], 0, 1]);
    const vazio = { alteracoes: 0, justificativas: 0, investimentos: { novos: 0, alterados: 0, excluidos: 0 }, quadro: { novas: 0, alteradas: 0, excluidas: 0 } };
    assert.equal(nadaAImportar(vazio), true);
    assert.equal(nadaAImportar({ ...vazio, alteracoes: 3 }), false);
    assert.equal(nadaAImportar({ ...vazio, investimentos: { novos: 0, alterados: 0, excluidos: 1 } }), false);
    assert.equal(nadaAImportar({ ...vazio, quadro: { novas: 0, alteradas: 0, excluidas: 2 } }), false);
  });
  it("os meses da referência (11/11/2026): doze colunas antes da Média de Referência, que não se importam; as fórmulas acompanham", () => {
    const meses = Array.from({ length: 12 }, (_, k) => `M${k + 1}`);
    const linhas: LinhaDaPlanilha[] = [
      { aba: "centros", chave: "C|ESTRUTURA|X", descricao: ["ESTRUTURA", "Mão de Obra Direta", "Remunerações CLT"], und: "R$", conta: "X", limite: 5, media: 1000, meses: [1000, 1200, ...Array(10).fill(null)], justificativa: "Dissídio", referencia: [900, 950, ...Array(10).fill(null)] },
    ];
    const aba = abaDaPlanilha("Centros de Custo", "centros", linhas, meses, "teste", { rotulo: "Realizado", meses: meses.map((m) => `R${m}`), descricao: "o realizado" });
    const cab = aba.linhas[4].map((c) => c.valor);
    // As três descrições (11/11/2026: sem o Código antes), a Und. e os doze da referência; depois a Média (Q).
    assert.equal(cab[4], "Realizado · RM1");
    assert.equal(cab[16], "Média de Referência");
    assert.deepEqual([aba.linhas[5][4].valor, aba.linhas[5][5].valor, aba.linhas[5][16].valor, aba.linhas[5][19].valor], [900, 950, 1000, 1000]);
    // O Total da Referência e o Justificar? apontam para as colunas deslocadas.
    assert.equal(aba.linhas[5][17].formula, "IF(Q6=\"\",\"\",Q6*12)");
    assert.ok(String(aba.linhas[5][31].formula).includes("SUM(T6:AE6)"));
    // Nos percentuais (12/11/2026: os Encargos e Benefícios), o Total da Referência é a própria Média.
    const pct: LinhaDaPlanilha = { aba: "centros", chave: "E|ESTRUTURA|INSS", descricao: ["ESTRUTURA", "Encargos e Benefícios", "Previdência Social (INSS)"], und: "%", conta: null, limite: null, media: 0.29, meses: Array(12).fill(null), justificativa: null, percentual: true };
    const comPct = abaDaPlanilha("Centros de Custo", "centros", [pct], meses, "teste");
    assert.deepEqual([comPct.linhas[5][4].valor, comPct.linhas[5][5].valor, comPct.linhas[5][5].formula], [0.29, 0.29, "IF(E6=\"\",\"\",E6)"]);
    const [lido] = lerArquivoDePremissas("p.xlsx", gerarXlsx([aba]));
    assert.deepEqual(lido.erros, []);
    assert.deepEqual(lido.linhas.map((l) => [l.doTipo && chaveDaDescricao(l.doTipo, l.descricao), l.meses[0], l.meses[1], l.justificativa]), [["centros|ESTRUTURA › Mão de Obra Direta › Remunerações CLT", 1000, 1200, "Dissídio"]]);
  });
  it("a Média de Referência em fórmula (02/12/2026, a opção A): a média do SIG mais o efeito dos meses mudados ou preenchidos", () => {
    const meses = Array.from({ length: 12 }, (_, k) => `M${k + 1}`);
    const ref = { rotulo: "Realizado", meses: meses.map((m) => `R${m}`), descricao: "o realizado de 2026 (01 a 03)", mesesDoPeriodo: [1, 2, 3], diasUteis: [21, 20, 22, 20, 21, 21, 23, 21, 22, 22, 20, 22] };
    const nada = Array<number | null>(9).fill(null);
    // Uma premissa ponderada: o custo por m³ de três meses (10, 20, 30) pelos m³ (20, 22, 21). A média do SIG (19,5, a do período
    // inteiro) não é a ponderada dos meses (20,16): a fórmula parte dela.
    const custo: LinhaDaPlanilha = { aba: "2", chave: "P|2|GLOBAL|CUSTO:ALVEOLARES:CPP.MP.CIMENTO", descricao: ["Global", "Custos", "Alveolares (m³)", "Cimento"], und: "R$/m³", conta: null, limite: 10, media: 19.5, meses: Array(12).fill(null), justificativa: null, referencia: [10, 20, 30, ...nada], calculoDaMedia: "PONDERADA", pesos: [20, 22, 21, ...nada], basePeso: "Volume da Linha (m³)" };
    const md = mediaEmFormula(custo, ref)!;
    assert.equal(md.calculo, "PONDERADA");
    const comPesos = (doze: Array<number | null>, pesos: Array<number | null>) => (md.constante + doze.reduce<number>((s, v, k) => s + (v ?? 0) * (pesos[k] ?? 0), 0)) / pesos.reduce<number>((s, p) => s + (p ?? 0), 0);
    // Sem mudança, a média do SIG; preenchendo abril com 30 (fora do período, peso = a média dos pesos, 21), a média ponderada sobe.
    assert.ok(Math.abs(comPesos(custo.referencia!, md.pesos!) - 19.5) < 1e-9);
    assert.equal(md.foraDoPeriodo![3], 21);
    assert.ok(Math.abs(comPesos([10, 20, 30, 30, ...nada.slice(1)], [20, 22, 21, 21, ...nada.slice(1)]) - (19.5 * 63 + 30 * 21) / 84) < 1e-9);
    // Por dia útil, fora do período, os dias úteis do mês.
    assert.equal(mediaEmFormula({ ...custo, basePeso: "Dias Úteis" }, ref)!.foraDoPeriodo![3], 20);
    const aba = abaDaPlanilha("Filial", "2", [custo], meses, "teste", ref);
    const cab = aba.linhas[4].map((c) => c.valor);
    // Depois das quatro descrições, da Und. e dos doze meses da referência: a Base do Peso, os doze pesos e a Média.
    assert.deepEqual([cab[17], cab[18], cab[30]], ["Base do Peso", "Peso · RM1", "Média de Referência"]);
    const linha = aba.linhas[5];
    assert.deepEqual([linha[17].valor, linha[18].valor, linha[20].valor, linha[21].valor, linha[30].valor], ["Volume da Linha (m³)", 20, 21, null, 19.5]);
    assert.equal(linha[21].formula, 'IF(I6="","",21)');
    assert.equal(linha[30].formula, 'IF(SUM(S6:AD6)=0,"",(-41.5+SUMPRODUCT(F6:Q6,S6:AD6))/SUM(S6:AD6))');
    assert.equal(linha[31].formula, 'IF(AE6="","",AE6*12)');
    // Nas demais (a do período): cada mês conta igual; o preenchido fora do período entra na conta.
    const centro: LinhaDaPlanilha = { aba: "centros", chave: "C|ESTRUTURA|X", descricao: ["ESTRUTURA", "Mão de Obra Direta", "Remunerações CLT"], und: "R$", conta: "X", limite: 5, media: 600, meses: Array(12).fill(null), justificativa: null, referencia: [900, 950, ...Array(10).fill(null)], calculoDaMedia: "PERIODO" };
    const doCentro = abaDaPlanilha("Centros de Custo", "centros", [centro], meses, "teste", ref).linhas[5];
    assert.deepEqual([doCentro[16].valor, doCentro[16].formula], [600, "(-50+SUM(E6:P6))/(3+COUNT(H6,I6,J6,K6,L6,M6,N6,O6,P6))"]);
    // De outro cenário (sem os meses do período) ou sem média, o valor, como antes.
    assert.equal(mediaEmFormula(custo, { ...ref, mesesDoPeriodo: undefined }), null);
    assert.equal(mediaEmFormula({ ...centro, media: null }, ref), null);
    // O arquivo com as colunas dos pesos se importa como antes.
    const [lido] = lerArquivoDePremissas("f.xlsx", gerarXlsx([aba]));
    assert.deepEqual([lido.erros, lido.linhas.length], [[], 1]);
  });
  it("a aba Investimentos (15/10/2026): a lista volta igual; o Nome de Referência obrigatório e sem repetir; a conta tem de ser a da unidade; o Departamento da unidade na Matriz, na Filial e em Serviços e escolhido em Despesas (07/12/2026); o Centro de Custo depois do Departamento e antes da Conta (07/12/2026)", () => {
    const inv = { id: "abc", nomeReferencia: "Notebooks 2026", unidade: 4, descricao: "Notebooks", condicaoPagamento: "Entrada + 10x", inicio: 3, valorTotal: 12000, valorPosUso: 2000, vidaUtil: 24, departamento: "COMERCIAL" as const, centroCusto: "FINANCEIRO" };
    const aba = abaDeInvestimentos([inv], "teste");
    assert.deepEqual(
      aba.linhas[4].slice(0, 6).map((c) => c.valor),
      ["Nome de Referência", "Unidade", "Departamento", "Centro de Custo", "Conta", "Descrição"],
    );
    // A linha nova (a primeira em branco, com o Departamento da Matriz sem acento, que vale e não se grava), uma com a conta de
    // outra unidade, uma sem nome, uma com o nome repetido, uma com um Departamento que não existe e uma com um Departamento que
    // não é o da unidade.
    aba.linhas[6] = [{ valor: "Ponte 2026" }, { valor: "Matriz" }, { valor: "producao" }, { valor: " ESTRUTURA " }, { valor: null }, { valor: "Ponte rolante" }, { valor: null }, { valor: 5 }, { valor: 80000 }, { valor: null }, { valor: 120 }];
    aba.linhas[7] = [{ valor: "Caminhão" }, { valor: "Serviços" }, { valor: null }, { valor: null }, { valor: "Depreciação do Patrimônio" }, { valor: "Caminhão" }, { valor: null }, { valor: 1 }, { valor: 300000 }, { valor: 0 }, { valor: 60 }];
    aba.linhas[8] = [{ valor: null }, { valor: "Matriz" }, { valor: null }, { valor: null }, { valor: null }, { valor: "Sem nome" }, { valor: null }, { valor: 1 }, { valor: 10 }, { valor: 0 }, { valor: 6 }];
    aba.linhas[9] = [{ valor: "notebooks 2026" }, { valor: "Matriz" }, { valor: null }, { valor: null }, { valor: null }, { valor: "Repetido" }, { valor: null }, { valor: 1 }, { valor: 10 }, { valor: 0 }, { valor: 6 }];
    aba.linhas[10] = [{ valor: "Cadeiras" }, { valor: "Despesas e Extra" }, { valor: "Vendas" }, { valor: null }, { valor: null }, { valor: "Cadeiras" }, { valor: null }, { valor: 1 }, { valor: 10 }, { valor: 0 }, { valor: 6 }];
    aba.linhas[11] = [{ valor: "Torno" }, { valor: "Filial" }, { valor: "Comercial" }, { valor: null }, { valor: null }, { valor: "Torno" }, { valor: null }, { valor: 1 }, { valor: 10 }, { valor: 0 }, { valor: 6 }];
    const [lido] = lerArquivoDePremissas("i.xlsx", gerarXlsx([aba]));
    assert.deepEqual(
      lido.investimentos.map(({ aba: _a, numero: _n, ...i }) => i),
      [
        { nomeReferencia: "Notebooks 2026", unidade: 4, descricao: "Notebooks", condicaoPagamento: "Entrada + 10x", inicio: 3, valorTotal: 12000, valorPosUso: 2000, vidaUtil: 24, departamento: "COMERCIAL", centroCusto: "FINANCEIRO" },
        { nomeReferencia: "Ponte 2026", unidade: 1, descricao: "Ponte rolante", condicaoPagamento: null, inicio: 5, valorTotal: 80000, valorPosUso: 0, vidaUtil: 120, departamento: null, centroCusto: "ESTRUTURA" },
      ],
    );
    assert.equal(lido.erros.length, 5);
    assert.match(lido.erros[0], /Conta de Serviços é a Depreciação do Maquinário de Serviços/);
    assert.match(lido.erros[1], /dê um Nome de Referência/);
    assert.match(lido.erros[2], /se repete na aba/);
    assert.match(lido.erros[3], /Departamento “Vendas” não é um dos da lista/);
    assert.match(lido.erros[4], /Departamento de Filial é Produção \(está “Comercial”\)/);
    // O Departamento das unidades sem escolha na planilha: Produção na Matriz e na Filial, Serviços em Serviços (07/12/2026).
    assert.equal(abaDeInvestimentos([{ ...inv, unidade: 1, departamento: null }], "t").linhas[5][2].valor, "Produção");
    assert.equal(abaDeInvestimentos([{ ...inv, unidade: 3, departamento: null }], "t").linhas[5][2].valor, "Serviços");
    assert.deepEqual(aba.validacoes?.find((v) => v.celulas.startsWith("C"))?.lista, ["Produção", "Serviços", "Logística", "Técnico", "Comercial", "Administrativo", "Extra-Operacional"]);
    // O Departamento e o Centro de Custo na planilha e a fórmula da Depreciação Mensal, com o valor calculado (19/10/2026: sem o ROI).
    assert.equal(aba.linhas[5][2].valor, "Comercial");
    assert.equal(aba.linhas[5][3].valor, "FINANCEIRO");
    assert.equal(aba.linhas[5][11].valor, 416.67);
    assert.equal(aba.linhas[5][11].formula, 'IF(OR(I6="",K6="",K6=0),"",(I6-IF(J6="",0,J6))/K6)');
    // O arquivo de antes, sem a coluna Centro de Custo: o investimento fica com o do cenário (undefined).
    const antiga = { ...aba, linhas: aba.linhas.map((l, k) => (k >= 4 ? l.filter((_, j) => j !== 3) : l)) };
    const [deAntes] = lerArquivoDePremissas("antes.xlsx", gerarXlsx([antiga]));
    assert.equal(deAntes.investimentos[0].centroCusto, undefined);
    assert.equal(deAntes.investimentos[0].departamento, "COMERCIAL");
  });
  it("a Média de Referência dos centros: a soma ÷ todos os meses da referência, também os sem valor (17/11/2026)", () => {
    // Uma referência de 9 meses: a conta com valor num mês só fica com o valor ÷ 9.
    const r = mediaNoPeriodo(
      [
        { grupo: "A", codigo: "X", mes: 1, valor: 100 },
        { grupo: "A", codigo: "X", mes: 3, valor: 200 },
        { grupo: "B", codigo: "X", mes: 2, valor: 90 },
        { grupo: "B", codigo: "Y", mes: 2, valor: 0 },
      ],
      (x) => `${x.grupo}|${x.codigo}`,
      9,
    );
    // A conta sem movimentação (B|Y) fica de fora; as outras, no mês 0.
    assert.deepEqual(
      r.map((x) => [x.grupo, x.codigo, x.mes, x.valor]),
      [
        ["A", "X", 0, 300 / 9],
        ["B", "X", 0, 10],
      ],
    );
    // As movimentações fora dos padrões: a soma dos doze meses ÷ os meses da referência.
    assert.equal(mediaDoPeriodo([0, 30, 0, 90, 0, 0, 0, 0, 0, 0, 0, 0], 9), 120 / 9);
    assert.equal(mediaDoPeriodo(Array(12).fill(0), 9), 0);
    assert.equal(mediaDoPeriodo([50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0), 0);
  });
  it("a Variação Máxima na estrutura da DRE: sem a primeira ROL, com as atribuições e as contas; a variação do total vale para as contas", () => {
    const { linhas, verificadas } = totaisDaDRE([
      linha("RO.ROL", "TOTAL", "RECEITA OPERACIONAL LÍQUIDA (ROL)"),
      linha("ROB.ROB", "SUBTOTAL"),
      linha("ROB.RBPF", "ITEM"),
      linha("IRB.IRB", "TOTAL"),
      linha("IRB.IO.IMPOSTOS", "TOTAL"),
      linha("ROL.ROL", "SUBTOTAL", "RECEITA OPERACIONAL LÍQUIDA (ROL)"),
      linha("ROL.RLPF", "ITEM"),
      linha("CPP.CPP", "SUBTOTAL"),
      linha("CPP.MOD.MAO", "SUBTOTAL"),
      linha("CPP.MOD.CLT", "ITEM"),
    ]);
    assert.deepEqual(
      linhas.map((l) => `${l.linha.codigo}:${l.nivel}${l.folha ? "*" : ""}`),
      ["ROB.ROB:0", "ROB.RBPF:1*", "IRB.IRB:0", "IRB.IO.IMPOSTOS:1*", "ROL.ROL:0", "ROL.RLPF:1*", "CPP.CPP:0", "CPP.MOD.MAO:1", "CPP.MOD.CLT:2*"],
    );
    assert.deepEqual(verificadas.map((v) => `${v.total.codigo}:${v.linha.codigo}`), ["ROB.ROB:ROB.RBPF", "IRB.IRB:IRB.IO.IMPOSTOS", "ROL.ROL:ROL.RLPF", "CPP.CPP:CPP.MOD.CLT"]);
    const clt = linhas.find((l) => l.linha.codigo === "CPP.MOD.CLT")!;
    assert.deepEqual(clt.acima, ["CPP.CPP", "CPP.MOD.MAO"]);
    // A da conta; sem ela, a da atribuição; sem ela, a do total (as gravadas por total, antes de 14/10/2026).
    assert.equal(limiteDaLinha({ "CPP.CPP": 10, "CPP.MOD.MAO": 5, "CPP.MOD.CLT": 2 }, "CPP.MOD.CLT", clt.acima), 2);
    assert.equal(limiteDaLinha({ "CPP.CPP": 10, "CPP.MOD.MAO": 5 }, "CPP.MOD.CLT", clt.acima), 5);
    assert.equal(limiteDaLinha({ "CPP.CPP": 10 }, "CPP.MOD.CLT", clt.acima), 10);
    assert.equal(limiteDaLinha({}, "CPP.MOD.CLT", clt.acima), null);
  });
  it("os meses acima da variação máxima, para mais ou para menos; sem base quando o comparado é zero", () => {
    const valores = new Map([[1, 110], [2, 89], [3, 50], [4, 100]]);
    const comparados = new Map([[1, 100], [2, 100], [4, 100]]);
    assert.deepEqual(mesesAcima(valores, comparados, 10), [
      { mes: 2, valor: 89, comparado: 100, variacao: -11 },
      { mes: 3, valor: 50, comparado: 0, variacao: null },
    ]);
    // O comparado negativo (um custo): a variação é sobre o valor absoluto.
    assert.equal(mesesAcima(new Map([[1, -130]]), new Map([[1, -100]]), 10)[0].variacao, -30);
    // Igual à máxima em duas casas não entra (5% sobre centavos dá 5,0000005%); 5,01% entra.
    assert.deepEqual(mesesAcima(new Map([[1, 168056.29]]), new Map([[1, 160053.6088]]), 5), []);
    assert.equal(mesesAcima(new Map([[1, 105.01]]), new Map([[1, 100]]), 5)[0].variacao, 5.01);
  });
});

describe("premissas dos cenários analíticos (13/10/2026)", () => {
  it("dias úteis: segunda a sexta menos os feriados nacionais (Carnaval e Corpus Christi contam)", () => {
    assert.equal(pascoa(2026).toISOString().slice(0, 10), "2026-04-05");
    assert.deepEqual(
      Array.from({ length: 12 }, (_, k) => diasUteis(2026, k + 1)),
      [21, 20, 22, 20, 20, 22, 23, 21, 21, 21, 19, 22],
    );
    assert.equal(diasUteis(2027, 12), 23);
  });

  const item = (codigo: string, unidades: number[]) => ({ id: codigo, codigo, tipo: "ITEM" as const, grupo: "", grupoSigla: codigo.split(".")[0], atribuicao: null, descricao: codigo, expressao: null, unidades });
  const EST = [
    item("ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO", [1, 2]),
    item("ROB.RBF.RECEITA_BRUTA_DE_FRETE", [1, 2]),
    item("ROB.RBDI.RECEITA_BRUTA_DE_DEVOLUCOES_E_INVENTARIO", [1, 2]),
    item("CPP.MP.CIMENTO", [1, 2]),
    item("CPP.MOT.PROJETOS_TERCEIRIZADOS", [1, 2]),
    item("CPP.GGV.MADEIRAS", [1, 2]),
    item("CPP.MOD.REMUNERACOES_CLT", [1, 2]),
    item("CPP.E.VARIACAO_DO_ESTOQUE", [1, 2]),
    item("DVV.GGV.FRETE_E_DESCARGA", [1, 2]),
    item("DVV.GGV.COMISSOES_DE_REPRESENTANTES_E_TERCEIROS", [1, 2, 3]),
  ];
  const ALVEOLARES = { codigo: "ALVEOLARES", nome: "Alveolares", unidade: 2 as const, medida: "m³ e pistas" };

  it("expedição (20/11/2026): a Expedição Diária separa a expedição da produção (sem ela, igual); a Variação do Estoque é o custo unitário × o Volume de Estoque", () => {
    const chaves = linhasDaTabela(EST, [ALVEOLARES], 2).map((l) => l.chave);
    const ordem = ["VOLUME:ALVEOLARES", "EXPEDICAO:ALVEOLARES", "VOLUME_EXPEDICAO:ALVEOLARES", "VOLUME_ESTOQUE:ALVEOLARES", "ARMADURA:ALVEOLARES"].map((c) => chaves.indexOf(c));
    assert.ok(ordem.every((x, i) => x >= 0 && (i === 0 || x > ordem[i - 1])), String(ordem));
    // Só na Matriz e na Filial.
    assert.ok(!linhasDaTabela(EST, [{ codigo: "VEDAÇÃO", nome: "Vedação", unidade: 3, medida: "m" }], 3).some((l) => l.chave.startsWith("EXPEDICAO:")));
    const p: Record<string, number> = {
      "DEMANDA:ALVEOLARES": 4,
      "M3_PISTA:ALVEOLARES": 17.5,
      "CUSTO:ALVEOLARES:CPP.MP.CIMENTO": 300,
      "CUSTO:ALVEOLARES:CPP.E.VARIACAO_DO_ESTOQUE": -950,
    };
    // Sem a Expedição Diária: a expedição é a produção (700 m³ em janeiro, com 10 dias úteis), o estoque fica zero.
    const sem = calcularTabela(EST, [ALVEOLARES], 2, 2026, (chave, mes) => (mes === 0 ? undefined : chave === "DIAS_UTEIS" && mes === 1 ? 10 : p[chave]));
    assert.equal(sem.valores.get("VOLUME_EXPEDICAO:ALVEOLARES")![0], 700);
    assert.equal(sem.valores.get("VOLUME_ESTOQUE:ALVEOLARES")![0], 0);
    assert.equal(sem.valores.get("EXPEDICAO:ALVEOLARES")![0], 70);
    assert.equal(sem.dre.get("S.EXPEDICAO_DO_PRE_FABRICADO_M")![0], 700);
    assert.equal(sem.dre.get("CPP.E.VARIACAO_DO_ESTOQUE"), undefined);
    // Com 80 m³/dia expedidos em janeiro: 800 m³ expedidos, −100 m³ de estoque × −950 = 95.000 de variação; fevereiro, sem ela.
    const ler = (chave: string, mes: number) => (mes === 0 ? undefined : chave === "DIAS_UTEIS" && mes === 1 ? 10 : chave === "EXPEDICAO:ALVEOLARES" ? (mes === 1 ? 80 : undefined) : p[chave]);
    const com = calcularTabela(EST, [ALVEOLARES], 2, 2026, ler);
    assert.equal(com.valores.get("VOLUME_EXPEDICAO:ALVEOLARES")![0], 800);
    assert.equal(com.valores.get("VOLUME_ESTOQUE:ALVEOLARES")![0], -100);
    assert.equal(com.dre.get("P.PRODUCAO_DO_PRE_FABRICADO_M")![0], 700);
    assert.equal(com.dre.get("S.EXPEDICAO_DO_PRE_FABRICADO_M")![0], 800);
    assert.equal(com.dre.get("CPP.E.VARIACAO_DO_ESTOQUE")![0], 95_000);
    assert.equal(com.dre.get("CPP.E.VARIACAO_DO_ESTOQUE")![1], 0);
    // As outras contas seguem o volume produzido.
    assert.equal(Math.round(com.dre.get("CPP.MP.CIMENTO")![0]), 700 * 300);
    assert.equal(com.valores.get("RESULTADO:E")![0], 95_000);
  });

  const ESTACAS = { codigo: "ESTACAS", nome: "Estacas", unidade: 2 as const, medida: "%", medidaFisica: "m³ e pistas", porPercentual: true };
  const OUTROS = { codigo: "OUTROS", nome: "Outros", unidade: 3 as const, medida: "%", porPercentual: true };
  const EST3 = [item("ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR", [3]), item("CSC.MP.MATERIAIS", [3])];

  it("linhas por percentual (10/12/2026): Estacas e Outros só com o Volume no Mês (%), digitado; as contas, o frete e o estoque × ele; sem demanda física, armadura nem metalurgia", () => {
    const daEstacas = linhasDaTabela(EST, [ALVEOLARES, ESTACAS], 2).filter((l) => l.grupo === "Estacas (%)");
    assert.deepEqual(
      daEstacas.filter((l) => l.secao === "PRODUÇÃO E SERVIÇOS").map((l) => [l.chave, l.rotulo, l.und, l.tipo]),
      [["VOLUME:ESTACAS", "Volume no Mês", "%", "PREMISSA"]],
    );
    // Os valores por ponto percentual.
    assert.equal(daEstacas.find((l) => l.chave === "CUSTO:ESTACAS:CPP.MP.CIMENTO")?.und, "R$/%");
    assert.equal(daEstacas.find((l) => l.chave === `RB:ESTACAS:${C.RBF}`)?.und, "R$/%");
    const p: Record<string, number> = {
      "VOLUME:ESTACAS": 12.5,
      // As premissas de antes (a demanda, as pistas, a expedição, a armadura e a metalurgia) não entram.
      "M3_PISTA:ESTACAS": 17.5,
      "EXPEDICAO:ESTACAS": 80,
      "ARMADURA:ESTACAS": 100,
      "METALURGIA:ESTACAS": 10,
      [`RB:ESTACAS:${C.RBPF}`]: 1000,
      [`RB:ESTACAS:${C.RBF}`]: 40,
      "IMPOSTOS:ESTACAS": 10,
      "CUSTO:ESTACAS:CPP.MP.CIMENTO": 300,
      "CUSTO:ESTACAS:CPP.E.VARIACAO_DO_ESTOQUE": -20,
      "CUSTO:ESTACAS:DVV.GGV.FRETE_E_DESCARGA": 30,
    };
    const calcular = (dias: number) => calcularTabela(EST, [ESTACAS], 2, 2026, (chave, mes) => (mes === 0 ? undefined : chave === "DIAS_UTEIS" ? dias : p[chave]));
    const t = calcular(10);
    const jan = (codigo: string) => t.dre.get(codigo)?.[0];
    assert.equal(t.valores.get("VOLUME:ESTACAS")![0], 12.5);
    assert.equal(jan(C.RBPF), 12_500);
    assert.equal(jan("ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO"), 11_250);
    // O frete e a Variação do Estoque também × o Volume no Mês (sem expedição nem Volume de Estoque).
    assert.equal(jan(C.RBF), 500);
    assert.equal(jan(C.FRETE_E_DESCARGA), 375);
    assert.equal(jan(C.VARIACAO_ESTOQUE), -250);
    assert.equal(jan("CPP.MP.CIMENTO"), 3750);
    // Sem demanda física: nem produção, pistas, expedição, metalurgia ou armadura, nem as bases dos rateios.
    for (const c of [C.PRODUCAO_M3, C.PRODUCAO_PISTAS, C.EXPEDICAO_M3, C.METALURGIA_KG]) assert.equal(t.dre.get(c), undefined, c);
    assert.deepEqual([...t.bases.keys()], []);
    assert.ok(!t.valores.has("VOLUME_EXPEDICAO:ESTACAS") && !t.valores.has("VOLUME_PISTAS:ESTACAS") && !t.valores.has("VOLUME_ARMADURA:ESTACAS"));
    // Sem relação com a Jornada.
    assert.equal(calcular(22).dre.get(C.RBPF)![0], 12_500);
    // Outros, em Serviços: o Volume no Mês (%) no lugar da Demanda Diária; os acompanhamentos seguem por dia útil.
    const deOutros = linhasDaTabela(EST3, [OUTROS], 3);
    assert.ok(!deOutros.some((l) => l.chave.startsWith("DEMANDA:")));
    assert.deepEqual(
      deOutros.filter((l) => l.chave === "VOLUME:OUTROS").map((l) => [l.rotulo, l.und, l.tipo]),
      [["Volume no Mês", "%", "PREMISSA"]],
    );
    const q: Record<string, number> = { "VOLUME:OUTROS": 3, [`RB:OUTROS:${C.RBC}`]: 2000, "CUSTO:OUTROS:CSC.MP.MATERIAIS": 500, "ACOMPANHAMENTO:OUTROS": 2 };
    const o = calcularTabela(EST3, [OUTROS], 3, 2026, (chave, mes) => (mes === 0 ? undefined : chave === "DIAS_UTEIS" ? 10 : q[chave]));
    assert.equal(o.dre.get(C.RBC)![0], 6000);
    assert.equal(o.dre.get("CSC.MP.MATERIAIS")![0], 1500);
    assert.equal(o.valores.get("VOLUME_ACOMPANHAMENTO:OUTROS")![0], 20);
  });

  it("o Resultado das Premissas de cada linha (11/12/2026): as contas da linha pelos prefixos; as linhas somam o resultado da tabela", () => {
    const p: Record<string, number> = {
      "DEMANDA:ALVEOLARES": 4,
      "M3_PISTA:ALVEOLARES": 17.5,
      [`RB:ALVEOLARES:${C.RBPF}`]: 900,
      "IMPOSTOS:ALVEOLARES": 10,
      "CUSTO:ALVEOLARES:CPP.MP.CIMENTO": 300,
      "VOLUME:ESTACAS": 12.5,
      [`RB:ESTACAS:${C.RBPF}`]: 1000,
      "CUSTO:ESTACAS:CPP.MP.CIMENTO": 200,
      "CUSTO:ESTACAS:DVV.GGV.FRETE_E_DESCARGA": 30,
    };
    const linhas = [ALVEOLARES, ESTACAS];
    const t = calcularTabela(EST, linhas, 2, 2026, (chave, mes) => (mes === 0 ? undefined : chave === "DIAS_UTEIS" ? 10 : p[chave]));
    const r = resultadosDasLinhas(linhas, 2, t.porLinha);
    // Sete linhas (Receita Bruta a Despesas Variáveis de Venda) por linha de produto, na seção RESULTADO DAS PREMISSAS, com a linha no grupo.
    assert.equal(r.linhas.length, 14);
    assert.deepEqual(
      r.linhas.filter((l) => l.grupo === "Estacas (%)").map((l) => l.chave),
      ["ROB", "ROL", "MP", "MOT", "GGV", "E", "DVV"].map((x) => `RESULTADO:${x}:ESTACAS`),
    );
    assert.ok(r.linhas.every((l) => l.secao === "RESULTADO DAS PREMISSAS" && l.tipo === "CALCULO" && l.und === "R$"));
    // Alveolares: 700 m³ em janeiro × 900 de receita e × 300 de cimento; Estacas: 12,5% × 1000, × 200 e × 30 de frete.
    assert.equal(r.valores.get("RESULTADO:ROB:ALVEOLARES")![0], 630_000);
    assert.equal(r.valores.get("RESULTADO:ROL:ALVEOLARES")![0], 567_000);
    assert.equal(Math.round(r.valores.get("RESULTADO:MP:ALVEOLARES")![0]), 210_000);
    assert.equal(r.valores.get("RESULTADO:ROB:ESTACAS")![0], 12_500);
    assert.equal(r.valores.get("RESULTADO:DVV:ESTACAS")![0], 375);
    // As linhas somam o resultado da tabela, em todas as contas e meses.
    for (const x of ["ROB", "ROL", "MP", "MOT", "GGV", "E", "DVV"])
      for (let k = 0; k < 12; k++)
        assert.ok(Math.abs(t.valores.get(`RESULTADO:${x}`)![k]! - r.valores.get(`RESULTADO:${x}:ALVEOLARES`)![k] - r.valores.get(`RESULTADO:${x}:ESTACAS`)![k]) < 1e-6, `${x} ${k + 1}`);
  });

  it("linhas por percentual (10/12/2026): o cenário com as premissas de antes se calcula como antes; convertido, o mesmo R$ em todas as contas", () => {
    const D = (v: number) => new Prisma.Decimal(v);
    const de = (unidade: number, venda: string, chave: string, valores: Record<number, number>) =>
      Object.entries(valores).map(([mes, v]) => ({ unidade, venda, chave, mes: Number(mes), valor: D(v) }));
    const antigas = [
      // Estacas, Global: pistas em janeiro e fevereiro; expedição gravada só em fevereiro; março só expede (do estoque).
      ...de(2, "GLOBAL", "DEMANDA:ESTACAS", { 0: 3, 1: 4, 2: 2 }),
      ...de(2, "GLOBAL", "M3_PISTA:ESTACAS", { 0: 17, 1: 17.5, 2: 18, 3: 18 }),
      ...de(2, "GLOBAL", "EXPEDICAO:ESTACAS", { 0: 50, 2: 30, 3: 25 }),
      ...de(2, "GLOBAL", "ARMADURA:ESTACAS", { 0: 9, 1: 10, 2: 10 }),
      ...de(2, "GLOBAL", "METALURGIA:ESTACAS", { 1: 2, 2: 2 }),
      ...de(2, "GLOBAL", `RB:ESTACAS:${C.RBPF}`, { 0: 1600, 1: 1700, 2: 1750, 3: 1750 }),
      ...de(2, "GLOBAL", `RB:ESTACAS:${C.RBF}`, { 0: 90, 1: 100, 2: 100, 3: 110 }),
      ...de(2, "GLOBAL", "IMPOSTOS:ESTACAS", { 0: 9, 1: 9.25, 2: 9.25, 3: 9.25 }),
      ...de(2, "GLOBAL", "COMISSOES:ESTACAS", { 1: 2, 2: 2, 3: 2 }),
      ...de(2, "GLOBAL", "CUSTO:ESTACAS:CPP.MP.CIMENTO", { 0: 280, 1: 300, 2: 310, 3: 310 }),
      ...de(2, "GLOBAL", "CUSTO:ESTACAS:CPP.E.VARIACAO_DO_ESTOQUE", { 1: -900, 2: -950, 3: -950 }),
      ...de(2, "GLOBAL", "CUSTO:ESTACAS:DVV.GGV.FRETE_E_DESCARGA", { 1: 60, 2: 60, 3: 65 }),
      ...de(2, "GLOBAL", "DIAS_UTEIS", { 2: 18 }),
      // Outros: a Demanda Diária (%/dia) × os dias úteis.
      ...de(3, "GLOBAL", "DEMANDA:OUTROS", { 1: 0.05, 2: 0.1, 4: 0.075 }),
      ...de(3, "GLOBAL", `RB:OUTROS:${C.RBC}`, { 0: 20_000, 1: 21_000, 2: 21_000, 4: 22_000 }),
      ...de(3, "GLOBAL", "CUSTO:OUTROS:CSC.MP.MATERIAIS", { 1: 4000, 2: 4000, 4: 4100 }),
      ...de(3, "GLOBAL", "DIAS_UTEIS", { 4: 15 }),
    ];
    const EST23 = [...EST, ...EST3];
    // As linhas como antes: as Estacas em m³ e pistas, com a armadura e a metalurgia; Outros pela Demanda Diária.
    const comoAntes = linhasDasPremissas([ALVEOLARES, ESTACAS, OUTROS], antigas);
    assert.deepEqual(comoAntes.map((l) => [l.codigo, l.medida, porPercentual(l)]), [["ALVEOLARES", "m³ e pistas", false], ["ESTACAS", "m³ e pistas", false], ["OUTROS", "%", false]]);
    assert.ok(linhasDaTabela(EST, comoAntes, 2).some((l) => l.chave === "ARMADURA:ESTACAS"));
    const antes = calcularPremissas(EST23, [ESTACAS, OUTROS], 2026, antigas);
    assert.ok(antes.somas.get(`2|${C.PRODUCAO_M3}`)![0] > 0);
    // Convertidas: 100% nos meses com produção, frete ou estoque; o valor do mês ÷ 100; sem a demanda, as pistas, a expedição, a armadura e a metalurgia.
    const r = converterPremissasDeAntes(antigas, 2026);
    assert.deepEqual(r.linhas.sort(), ["2|ESTACAS", "3|OUTROS"]);
    const k = (x: { unidade: number; chave: string; mes: number }) => `${x.unidade}|${x.chave}|${x.mes}`;
    const conv = new Map(r.premissas.map((x) => [k(x), Number(x.valor)]));
    assert.deepEqual([1, 2, 3, 4].map((m) => conv.get(`2|VOLUME:ESTACAS|${m}`)), [100, 100, 100, undefined]);
    assert.ok(![...conv.keys()].some((x) => /^2\|(DEMANDA|M3_PISTA|EXPEDICAO|ARMADURA|METALURGIA):|^3\|DEMANDA:/.test(x)));
    // Janeiro: 4 pistas × 21 dias úteis × 17,5 = 1.470 m³ → R$ 1.700/m³ = R$ 24.990/%; o frete sem expedição gravada fica 0.
    assert.equal(diasUteis(2026, 1), 21);
    assert.equal(conv.get(`2|RB:ESTACAS:${C.RBPF}|1`), 24_990);
    assert.equal(conv.get(`2|RB:ESTACAS:${C.RBF}|1`), 0);
    // A Média de Referência dos valores por m³ sai; a dos impostos fica; em Outros, os valores e a média ficam.
    assert.equal(conv.get(`2|RB:ESTACAS:${C.RBPF}|0`), undefined);
    assert.equal(conv.get("2|IMPOSTOS:ESTACAS|0"), 9);
    assert.equal(conv.get(`3|RB:OUTROS:${C.RBC}|0`), 20_000);
    // Outros: o Volume no Mês = a Demanda Diária × os dias úteis (os gravados em abril; os do calendário nos outros meses).
    assert.deepEqual([1, 2, 4].map((m) => conv.get(`3|VOLUME:OUTROS|${m}`)), [0.05 * diasUteis(2026, 1), 0.1 * diasUteis(2026, 2), 0.075 * 15].map((x) => Number(D(x))));
    const depois = calcularPremissas(EST23, [ESTACAS, OUTROS], 2026, r.premissas);
    // O mesmo R$ em todas as contas; só saem o volume físico (m³, pistas e expedição) e o kg da metalurgia.
    const FISICOS = new Set([C.PRODUCAO_M3, C.PRODUCAO_PISTAS, C.EXPEDICAO_M3, C.METALURGIA_KG]);
    for (const chave of new Set([...antes.somas.keys(), ...depois.somas.keys()])) {
      if (FISICOS.has(chave.split("|")[1])) continue;
      const a = antes.somas.get(chave) ?? Array(12).fill(0);
      const b = depois.somas.get(chave) ?? Array(12).fill(0);
      a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${chave} mês ${i + 1}: ${v} × ${b[i]}`));
    }
    assert.equal(depois.somas.get(`2|${C.PRODUCAO_M3}`), undefined);
    assert.deepEqual([...depois.bases.keys()], []);
    // Sem as premissas de antes, nada a converter.
    assert.equal(converterPremissasDeAntes(r.premissas, 2026).linhas.length, 0);
  });

  it("o frete pela expedição (27/11/2026): a Receita Bruta de Frete e o Frete e Descarga × a Expedição no Mês; o Pré-Fabricado e as devoluções × a produção; as comissões sobre a receita bruta do mês", () => {
    const p: Record<string, number> = {
      "DEMANDA:ALVEOLARES": 4,
      "M3_PISTA:ALVEOLARES": 17.5,
      "RB:ALVEOLARES:ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO": 1700,
      "RB:ALVEOLARES:ROB.RBF.RECEITA_BRUTA_DE_FRETE": 100,
      "RB:ALVEOLARES:ROB.RBDI.RECEITA_BRUTA_DE_DEVOLUCOES_E_INVENTARIO": -50,
      "IMPOSTOS:ALVEOLARES": 25,
      "CUSTO:ALVEOLARES:CPP.MP.CIMENTO": 300,
      "CUSTO:ALVEOLARES:DVV.GGV.FRETE_E_DESCARGA": 60,
      "COMISSOES:ALVEOLARES": 2,
    };
    // Janeiro: 700 m³ produzidos (10 dias × 4 pistas × 17,5) e 800 m³ expedidos (80 m³/dia); fevereiro, sem a Expedição Diária.
    const ler = (chave: string, mes: number) => (mes === 0 ? undefined : chave === "DIAS_UTEIS" && mes === 1 ? 10 : chave === "EXPEDICAO:ALVEOLARES" ? (mes === 1 ? 80 : undefined) : p[chave]);
    const { valores, dre } = calcularTabela(EST, [ALVEOLARES], 2, 2026, ler);
    const jan = (codigo: string) => dre.get(codigo)![0];
    assert.equal(jan("ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO"), 700 * 1700);
    assert.equal(jan("ROB.RBDI.RECEITA_BRUTA_DE_DEVOLUCOES_E_INVENTARIO"), 700 * -50);
    assert.equal(jan("ROB.RBF.RECEITA_BRUTA_DE_FRETE"), 800 * 100);
    assert.equal(jan("ROL.RLF.RECEITA_LIQUIDA_DE_FRETE"), 800 * 100 * 0.75);
    assert.equal(jan("DVV.GGV.FRETE_E_DESCARGA"), 800 * 60);
    assert.equal(Math.round(jan("CPP.MP.CIMENTO")), 700 * 300);
    // Os valores unitários não mudam: o frete digitado e, nas comissões, a receita bruta média (1.750) × 2% = 35 por m³.
    assert.equal(valores.get("RB:ALVEOLARES:ROB.RBF.RECEITA_BRUTA_DE_FRETE")![0], 100);
    assert.equal(valores.get("CUSTO:ALVEOLARES:DVV.GGV.FRETE_E_DESCARGA")![0], 60);
    assert.equal(valores.get("CUSTO:ALVEOLARES:DVV.GGV.COMISSOES_DE_REPRESENTANTES_E_TERCEIROS")![0], 35);
    // A conta das comissões: 2% da receita bruta do mês (1.190.000 + 80.000 − 35.000), com o frete pela expedição.
    const comissao = (700 * 1700 + 800 * 100 - 700 * 50) * 0.02;
    assert.ok(Math.abs(jan("DVV.GGV.COMISSOES_DE_REPRESENTANTES_E_TERCEIROS") - comissao) < 1e-6);
    assert.equal(valores.get("RESULTADO:ROB")![0], 700 * 1700 + 800 * 100 - 700 * 50);
    // Fevereiro, sem a Expedição Diária gravada (30/11/2026): sem frete — nem receita nem Frete e Descarga —, embora o estoque siga
    // com a produção (a Expedição no Mês de 1.400 m³) e o Pré-Fabricado continue.
    assert.equal(dre.get("ROB.RBF.RECEITA_BRUTA_DE_FRETE")![1], 0);
    assert.equal(dre.get("DVV.GGV.FRETE_E_DESCARGA")![1], 0);
    assert.equal(valores.get("VOLUME_EXPEDICAO:ALVEOLARES")![1], 1400);
    assert.equal(valores.get("VOLUME_FRETE:ALVEOLARES")![1], 0);
    assert.equal(dre.get("ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO")![1], 1400 * 1700);
  });

  it("as linhas da tabela: a demanda em pistas e m³ por pista, as receitas (com as devoluções), os impostos, as contas de MP, MOT, GGV e DVV (sem a mão de obra própria)", () => {
    const linhas = linhasDaTabela(EST, [ALVEOLARES], 2);
    const chaves = linhas.map((l) => l.chave);
    for (const c of [
      "DIAS_UTEIS",
      "DEMANDA:ALVEOLARES",
      "M3_PISTA:ALVEOLARES",
      "VOLUME:ALVEOLARES",
      "ARMADURA:ALVEOLARES",
      "METALURGIA:ALVEOLARES",
      "RB:ALVEOLARES:ROB.RBDI.RECEITA_BRUTA_DE_DEVOLUCOES_E_INVENTARIO",
      "IMPOSTOS:ALVEOLARES",
      "CUSTO:ALVEOLARES:CPP.MP.CIMENTO",
      "CUSTO:ALVEOLARES:CPP.MOT.PROJETOS_TERCEIRIZADOS",
      "CUSTO:ALVEOLARES:CPP.GGV.MADEIRAS",
      "CUSTO:ALVEOLARES:DVV.GGV.FRETE_E_DESCARGA",
    ])
      assert.ok(chaves.includes(c), c);
    assert.ok(!chaves.some((c) => c.includes("CPP.MOD")));
    // Sem os Ajustes (15/10/2026): os totais saem só das médias e das demandas.
    assert.ok(!chaves.some((c) => c.startsWith("AJUSTE_")));
    // A armadura e a metalurgia em kg por unidade da linha (o m³ nas de pistas).
    assert.equal(linhas.find((l) => l.chave === "ARMADURA:ALVEOLARES")!.und, "kg/m³");
    // Só nas linhas que levam armadura e metalurgia: a Vedação não leva.
    const ved = linhasDaTabela(EST, [{ codigo: "VEDAÇÃO", nome: "Vedação", unidade: 3, medida: "m" }], 3).map((l) => l.chave);
    assert.ok(!ved.includes("ARMADURA:VEDAÇÃO") && !ved.includes("METALURGIA:VEDAÇÃO"));
  });

  it("a Fundação (20/11/2026): a receita complementar e a de frete (a líquida de frete pelos impostos), com o Frete e Descarga; as outras complementares, sem a de frete", () => {
    // O Frete e Descarga também em Serviços (como na Estrutura da DRE desde 24/10/2026).
    const est = [
      ...EST.map((x) => (x.codigo === "DVV.GGV.FRETE_E_DESCARGA" ? item(x.codigo, [1, 2, 3]) : x)),
      item("ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR", [3]),
      item("CSC.MP.CONCRETO_E_GRAUTE", [3]),
    ];
    const FUNDACAO = { codigo: "FUNDAÇÃO", nome: "Fundação", unidade: 3 as const, medida: "m³" };
    const CAPEAMENTO = { codigo: "CAPEAMENTO", nome: "Capeamento", unidade: 3 as const, medida: "m²" };
    const linhas = linhasDaTabela(est, [FUNDACAO, CAPEAMENTO], 3);
    const chaves = linhas.map((l) => l.chave);
    for (const c of ["RB:FUNDAÇÃO:ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR", "RB:FUNDAÇÃO:ROB.RBF.RECEITA_BRUTA_DE_FRETE", "CUSTO:FUNDAÇÃO:DVV.GGV.FRETE_E_DESCARGA"])
      assert.ok(chaves.includes(c), c);
    assert.ok(!chaves.includes("RB:CAPEAMENTO:ROB.RBF.RECEITA_BRUTA_DE_FRETE"));
    assert.equal(linhas.find((l) => l.chave === "RB:FUNDAÇÃO:ROB.RBF.RECEITA_BRUTA_DE_FRETE")!.und, "R$/m³");
    // A armadura da Fundação (01/12/2026), em kg/m³, sem a metalurgia.
    assert.equal(linhas.find((l) => l.chave === "ARMADURA:FUNDAÇÃO")?.und, "kg/m³");
    assert.ok(!chaves.includes("METALURGIA:FUNDAÇÃO"));
    // 10 m³/dia × 2 dias = 20 m³: frete 100 R$/m³ → 2.000 de bruta e 1.800 de líquida (10% de impostos).
    const p: Record<string, number> = {
      DIAS_UTEIS: 2,
      "DEMANDA:FUNDAÇÃO": 10,
      "RB:FUNDAÇÃO:ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR": 1000,
      "RB:FUNDAÇÃO:ROB.RBF.RECEITA_BRUTA_DE_FRETE": 100,
      "IMPOSTOS:FUNDAÇÃO": 10,
      "CUSTO:FUNDAÇÃO:DVV.GGV.FRETE_E_DESCARGA": 50,
      "ARMADURA:FUNDAÇÃO": 80,
    };
    const t = calcularTabela(est, [FUNDACAO], 3, 2027, (chave, mes) => (mes === 0 ? undefined : p[chave]));
    // 20 m³ × 80 kg/m³ = 1.600 kg de armadura, a base do rateio de Armadura da Fundação (a Complementar).
    assert.equal(t.valores.get("VOLUME_ARMADURA:FUNDAÇÃO")![0], 1600);
    assert.equal([...t.bases].filter(([k]) => k.startsWith("ARMADURA|")).reduce((s, [, v]) => s + v[0], 0), 1600);
    assert.equal(t.dre.get("ROB.RBF.RECEITA_BRUTA_DE_FRETE")![0], 2000);
    assert.equal(t.dre.get("ROL.RLF.RECEITA_LIQUIDA_DE_FRETE")![0], 1800);
    assert.equal(t.dre.get("ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR")![0], 20000);
    assert.equal(t.dre.get("DVV.GGV.FRETE_E_DESCARGA")![0], 1000);
    assert.equal(t.valores.get("RESULTADO:ROB")![0], 22000);
  });

  it("calcula: pistas × dias, × m³ por pista; a líquida × (1 − impostos); os ajustes gravados antes de 15/10/2026 não entram", () => {
    const p: Record<string, number> = {
      "DEMANDA:ALVEOLARES": 4,
      "M3_PISTA:ALVEOLARES": 17.5,
      "RB:ALVEOLARES:ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO": 1700,
      "IMPOSTOS:ALVEOLARES": 25,
      "CUSTO:ALVEOLARES:CPP.MP.CIMENTO": 300,
      AJUSTE_CUSTOS: 10,
    };
    const ler = (chave: string, mes: number) => (chave === "AJUSTE_RECEITA" && mes === 2 ? 5 : chave === "DIAS_UTEIS" && mes === 1 ? 10 : mes === 0 ? undefined : p[chave]);
    const { valores, dre } = calcularTabela(EST, [ALVEOLARES], 2, 2026, ler);
    // Janeiro: 10 dias úteis (digitados) × 4 pistas = 40 pistas × 17,5 = 700 m³.
    assert.equal(valores.get("VOLUME_PISTAS:ALVEOLARES")![0], 40);
    assert.equal(valores.get("VOLUME:ALVEOLARES")![0], 700);
    assert.equal(dre.get("P.PRODUCAO_DO_PRE_FABRICADO_PISTAS")![0], 40);
    assert.equal(dre.get("P.PRODUCAO_DO_PRE_FABRICADO_M")![0], 700);
    assert.equal(dre.get("ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO")![0], 700 * 1700);
    assert.equal(dre.get("ROL.RLPF.RECEITA_LIQUIDA_DO_PRE_FABRICADO")![0], 700 * 1700 * 0.75);
    assert.equal(Math.round(dre.get("CPP.MP.CIMENTO")![0]), 700 * 300);
    // Fevereiro: os 20 dias do calendário; o ajuste de 5% na receita, ainda gravado, não entra.
    assert.equal(valores.get("DIAS_UTEIS")![1], 20);
    assert.equal(Math.round(dre.get("ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO")![1]), Math.round(4 * 20 * 17.5 * 1700));
    assert.equal(valores.get("RL:ALVEOLARES")![0], 1700 * 0.75);
  });

  it("comissões (15/10/2026): o % sobre a receita bruta antes da conta, que se calcula dele; a MOT antes da MP", () => {
    const linhas = linhasDaTabela(EST, [ALVEOLARES], 2);
    const chaves = linhas.map((l) => l.chave);
    const conta = "CUSTO:ALVEOLARES:DVV.GGV.COMISSOES_DE_REPRESENTANTES_E_TERCEIROS";
    assert.equal(chaves.indexOf("COMISSOES:ALVEOLARES") + 1, chaves.indexOf(conta));
    assert.equal(linhas.find((l) => l.chave === "COMISSOES:ALVEOLARES")!.und, "%/ROB");
    assert.equal(linhas.find((l) => l.chave === conta)!.tipo, "CALCULO");
    assert.ok(chaves.indexOf("CUSTO:ALVEOLARES:CPP.MOT.PROJETOS_TERCEIRIZADOS") < chaves.indexOf("CUSTO:ALVEOLARES:CPP.MP.CIMENTO"));
    const p: Record<string, number> = {
      "DEMANDA:ALVEOLARES": 4,
      "M3_PISTA:ALVEOLARES": 17.5,
      "RB:ALVEOLARES:ROB.RBPF.RECEITA_BRUTA_DO_PRE_FABRICADO": 1700,
      "RB:ALVEOLARES:ROB.RBF.RECEITA_BRUTA_DE_FRETE": 100,
      "RB:ALVEOLARES:ROB.RBDI.RECEITA_BRUTA_DE_DEVOLUCOES_E_INVENTARIO": -50,
      "COMISSOES:ALVEOLARES": 2,
      // A conta gravada antes (R$ por unidade) não entra mais.
      [conta]: 999,
    };
    const ler = (chave: string, mes: number) => (chave === "DIAS_UTEIS" && mes === 1 ? 10 : p[chave]);
    const { valores, referencia, dre } = calcularTabela(EST, [ALVEOLARES], 2, 2026, ler);
    // Por unidade, a receita bruta média (1.750, com as devoluções) × 2% = 35 por m³. Na DRE, 2% da receita bruta do mês: sem a
    // Expedição Diária não há frete (30/11/2026), e ficam o Pré-Fabricado e as devoluções de 700 m³ em janeiro.
    assert.equal(valores.get(conta)![0], 35);
    assert.equal(referencia.get(conta), 35);
    assert.equal(Math.round(dre.get("DVV.GGV.COMISSOES_DE_REPRESENTANTES_E_TERCEIROS")![0]), Math.round(700 * (1700 - 50) * 0.02));
  });

  it("as bases dos rateios: produção pelo m³ (o projeto não sai das tabelas); armadura e metalurgia pelo volume × kg por unidade; acompanhamentos por dia × dias úteis", () => {
    const MONTAGEM = { codigo: "MONTAGEM", nome: "Montagem", unidade: 3 as const, medida: "m³" };
    const FUNDACAO = { codigo: "FUNDAÇÃO", nome: "Fundação", unidade: 3 as const, medida: "m³" };
    const p: Record<string, number> = {
      "DEMANDA:ALVEOLARES": 2,
      "M3_PISTA:ALVEOLARES": 10,
      "ARMADURA:ALVEOLARES": 50,
      "METALURGIA:ALVEOLARES": 3,
      "DEMANDA:MONTAGEM": 5,
      "METALURGIA:MONTAGEM": 2,
      "ACOMPANHAMENTO:MONTAGEM": 3,
      "ACOMPANHAMENTO:FUNDAÇÃO": 1,
    };
    const ler = (chave: string, mes: number) => (mes === 0 ? undefined : chave === "DIAS_UTEIS" ? 20 : p[chave]);
    const tabela = calcularTabela(EST, [ALVEOLARES], 2, 2026, ler, "GLOBAL");
    const global = tabela.bases;
    assert.equal(global.get("PRODUCAO|FILIAL")![0], 400);
    // A base do Projeto é a Liberação de Projetos dos Indicadores Manuais (16/11/2026; antes, o m³ da venda Global).
    assert.equal(global.get("PROJETO|FILIAL"), undefined);
    // 400 m³ × 50 kg/m³ de armadura; × 3 kg/m³ de metalurgia, que também é a Produção da Metalurgia (kg) da Filial.
    assert.equal(global.get("ARMADURA|FILIAL")![0], 20_000);
    assert.equal(global.get("METALURGIA|FILIAL")![0], 1200);
    assert.equal(tabela.dre.get("P.PRODUCAO_DA_METALURGIA_KG")![0], 1200);
    assert.equal(calcularTabela(EST, [ALVEOLARES], 2, 2026, ler, "MERCANTIL").bases.get("PROJETO|FILIAL"), undefined);
    const servicos = calcularTabela(EST, [MONTAGEM, FUNDACAO], 3, 2026, ler, "GLOBAL");
    assert.equal(servicos.bases.get("ACOMPANHAMENTO|MONTAGEM")![0], 60);
    assert.equal(servicos.bases.get("ACOMPANHAMENTO|COMPLEMENTAR")![0], 20);
    assert.equal(servicos.dre.get("S.ACOMPANHAMENTO_DE_OBRA_D")![0], 80);
    // A Montagem: 5 m³/dia × 20 dias × 2 kg/m³ de metalurgia.
    assert.equal(servicos.bases.get("METALURGIA|MONTAGEM")![0], 200);
  });
});

describe("centros de custo dos cenários analíticos (13/10/2026)", () => {
  const item = (codigo: string, grupoSigla: string, atribuicao: string, descricao: string, unidades: number[]) => ({ id: codigo, codigo, tipo: "ITEM" as const, grupo: "", grupoSigla, atribuicao, descricao, expressao: null, unidades });
  const EST = [
    item("CPP.MOD.CLT", "CPP", "MOD", "Remunerações CLT", [1, 2]),
    item("CPP.MP.CIMENTO", "CPP", "MP", "Cimento", [1, 2]),
    item("CSM.MOD.CLT", "CSM", "MOD", "Remunerações CLT", [3]),
    item("CSC.MOD.CLT", "CSC", "MOD", "Remunerações CLT", [3]),
    item("DA.MOI.CLT", "DA", "MOI", "Remunerações CLT", [4]),
  ];
  const grupo = (g: string, balde: string, grupoDRE: string, unidade: 1 | 2 = 1) => ({ grupo: g, centros: [], balde, baldes: [balde], grupoDRE, unidade, destino: "" });
  const GRUPOS = [grupo("m", "MATRIZ", "CPP"), grupo("u", "UNIDADE", "CPP", 2), grupo("p", "PRODUCAO", "CPP"), grupo("met", "METALURGIA", "CPP"), grupo("a", "ACOMPANHAMENTO", "CSM"), grupo("d", "DESPESAS", "DA")];
  const mes = (v: number) => [v, ...Array<number>(11).fill(0)];
  const BASES = new Map([
    ["PRODUCAO|MATRIZ", mes(300)],
    ["PRODUCAO|FILIAL", mes(100)],
    ["METALURGIA|MATRIZ", mes(40)],
    ["METALURGIA|FILIAL", mes(10)],
    ["METALURGIA|MONTAGEM", mes(20)],
    ["METALURGIA|COMPLEMENTAR", mes(30)],
    ["ACOMPANHAMENTO|MONTAGEM", mes(7)],
    ["ACOMPANHAMENTO|COMPLEMENTAR", mes(3)],
  ]);

  it("as contas do grupo: mão de obra e gastos gerais do grupo da DRE dele, sem MP, GGV, estoque e depreciação", () => {
    assert.deepEqual(contasDoGrupo(EST, { grupoDRE: "CPP" }).map((l) => l.codigo), ["CPP.MOD.CLT"]);
    assert.deepEqual(contasDoGrupo(EST, { grupoDRE: "DA" }).map((l) => l.codigo), ["DA.MOI.CLT"]);
  });

  it("os percentuais pelas bases das premissas; sem base no mês, zero", () => {
    const p = percentuaisDasBases(BASES);
    assert.equal(p[0].get("PRODUCAO|MATRIZ"), 0.75);
    assert.equal(p[0].get("METALURGIA|COMPLEMENTAR"), 0.3);
    assert.equal(p[1].get("PRODUCAO|MATRIZ"), 0);
    assert.equal(p[0].get("ARMADURA|MATRIZ"), 0);
  });

  it("aloca pelo balde do grupo e pelos rateios, como o fechamento", () => {
    const v = (g: string, codigo: string) => ({ grupo: g, codigo, mes: 1, valor: 1000 });
    const r = alocarCentros(EST, GRUPOS, [v("m", "CPP.MOD.CLT"), v("u", "CPP.MOD.CLT"), v("p", "CPP.MOD.CLT"), v("met", "CPP.MOD.CLT"), v("a", "CSM.MOD.CLT"), v("d", "DA.MOI.CLT")], percentuaisDasBases(BASES));
    const jan = (k: string) => Math.round(r.get(k)?.[0] ?? 0);
    // Matriz: o direto (1000) + 75% da Produção + 40% da Metalurgia.
    assert.equal(jan("1|CPP.MOD.CLT"), 1000 + 750 + 400);
    // Filial: o UNIDADE da filial 2 (1000) + 25% da Produção + 10% da Metalurgia.
    assert.equal(jan("2|CPP.MOD.CLT"), 1000 + 250 + 100);
    // Serviços: Metalurgia (20% na CSM, 30% na CSC) e Acompanhamento (70% e 30%).
    assert.equal(jan("3|CSM.MOD.CLT"), 200 + 700);
    assert.equal(jan("3|CSC.MOD.CLT"), 300 + 300);
    assert.equal(jan("4|DA.MOI.CLT"), 1000);
  });

  it("o balde Complementar nas contas da Montagem vai para a conta equivalente da CSC, como no fechamento (20/11/2026)", () => {
    const r = alocarCentros(EST, [...GRUPOS, grupo("tk", "COMPLEMENTAR", "CSM")], [{ grupo: "tk", codigo: "CSM.MOD.CLT", mes: 1, valor: 1000 }], percentuaisDasBases(BASES));
    assert.equal(Math.round(r.get("3|CSC.MOD.CLT")?.[0] ?? 0), 1000);
    assert.equal(r.get("3|CSM.MOD.CLT"), undefined);
  });

  it("avisa o valor dos grupos de rateio num mês sem base (todo custo vai para algum lugar)", () => {
    // A Armadura não tem base no mês 1: o grupo de armadura fica de fora; a Produção tem base.
    const grupos = [grupo("arm", "ARMADURA", "CPP"), grupo("p", "PRODUCAO", "CPP")];
    const sem = rateiosSemBase(grupos, [{ grupo: "arm", codigo: "CPP.MOD.CLT", mes: 1, valor: 500 }, { grupo: "p", codigo: "CPP.MOD.CLT", mes: 1, valor: 800 }], percentuaisDasBases(BASES));
    assert.deepEqual(sem, [{ chave: "ARMADURA", mes: 1, valor: 500 }]);
  });

  it("no fechamento, avisa a chave com lançamentos de rateio e sem volume no mês", () => {
    const D = (v: number) => new Prisma.Decimal(v);
    const linhas = [{ ...EST[0], id: "L1" }, { ...item("DFC.DFC.JUROS", "DFC", "DFC", "Juros", [4]), id: "L2" }];
    const r = rateiosSemVolume({
      linhas,
      lancamentos: [
        { filial: 1, linhaDREId: "L1", balde: "ARMADURA", alocacao: "RATEIO", valor: D(300) },
        { filial: 1, linhaDREId: "L1", balde: "PRODUCAO", alocacao: "RATEIO", valor: D(100) },
        { filial: 1, linhaDREId: "L2", balde: "ACOMPANHAMENTO", alocacao: "RATEIO", valor: D(50) },
      ],
      percentuais: new Map([["PRODUCAO|MATRIZ", D(1)], ["ARMADURA|MATRIZ", D(0)], ["ACOMPANHAMENTO|MONTAGEM", D(0)]]),
    });
    assert.deepEqual([...r].map(([k, v]) => [k, v.toNumber()]), [["ARMADURA", 300]]);
  });
});

describe("investimentos e extra-operacional dos cenários analíticos (13/10/2026)", () => {
  const inv = { unidade: 2, conta: "CPP.D.DEPRECIACAO_DO_MAQUINARIO", inicio: 7, valorTotal: 3_100_000, valorPosUso: 100_000, vidaUtil: 120 };

  it("a depreciação mensal = (valor total − valor pós uso) ÷ vida útil, do mês de início em diante", () => {
    assert.equal(depreciacaoMensal(inv), 25_000);
    assert.deepEqual(depreciacaoNosMeses(inv), [0, 0, 0, 0, 0, 0, 25_000, 25_000, 25_000, 25_000, 25_000, 25_000]);
    // A vida útil curta acaba antes do fim do ano.
    assert.deepEqual(depreciacaoNosMeses({ ...inv, inicio: 3, vidaUtil: 2, valorPosUso: 0, valorTotal: 1000 }), [0, 0, 500, 500, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("a depreciação base, a dos investimentos e o extra-operacional vão para as contas das unidades", () => {
    const r = calcularInvestimentosEExtra(
      [
        { unidade: 2, venda: "BASE", chave: "2|CPP.D.DEPRECIACAO_DO_MAQUINARIO", mes: 7, valor: 76_000 },
        { unidade: 4, venda: "EXTRA", chave: "4|DFC.DFC.DESPESAS_BANCARIAS", mes: 1, valor: 2_100 },
        { unidade: 2, venda: "GLOBAL", chave: "DEMANDA:ALVEOLARES", mes: 1, valor: 4 },
      ],
      [inv],
    );
    assert.equal(r.get("2|CPP.D.DEPRECIACAO_DO_MAQUINARIO")![6], 76_000 + 25_000);
    assert.equal(r.get("4|DFC.DFC.DESPESAS_BANCARIAS")![0], 2_100);
    assert.equal(r.size, 2);
  });
});

describe("referência realizada dos cenários analíticos (14/10/2026)", () => {
  const CORR = [
    { coluna: "PRODUCAO_MATRIZ", tarefa: "LAJE", unidade: 1, linha: "ESTRUTURA" },
    { coluna: "PRODUCAO_FILIAL", tarefa: "LAJE", unidade: 2, linha: "ALVEOLARES" },
    { coluna: "SERVICOS", tarefa: "VEDAÇÃO", unidade: 3, linha: "VEDAÇÃO" },
  ];

  it("a linha da tarefa na coluna do custo (02/12/2026; antes, pela filial do documento)", () => {
    assert.equal(linhaDaTarefa(CORR, "PRODUCAO_MATRIZ", " laje "), "1|ESTRUTURA");
    assert.equal(linhaDaTarefa(CORR, "PRODUCAO_FILIAL", "LAJE"), "2|ALVEOLARES");
    assert.equal(linhaDaTarefa(CORR, "SERVICOS", "Vedação"), "3|VEDAÇÃO");
    // Sem a linha na coluna (mesmo com ela em outra): nula.
    assert.equal(linhaDaTarefa(CORR, "SERVICOS", "LAJE"), null);
    assert.equal(linhaDaTarefa(CORR, "PRODUCAO_MATRIZ", "MATERIAIS"), null);
    assert.equal(linhaDaTarefa(CORR, "PRODUCAO_MATRIZ", null), null);
    assert.equal(linhaDaTarefa(CORR, null, "LAJE"), null);
  });

  it("divide a conta pelas linhas: a parte dos documentos com tarefa de cada uma, e a sem tarefa pelo volume", () => {
    // 1.000 na DRE; documentos: 300 da Estrutura, 100 da Metalúrgica e 100 sem tarefa, que vai 3:1 pelo m³.
    const r = dividirPorLinhas(1000, new Map([["1|ESTRUTURA", 300], ["1|METALÚRGICA", 100], ["2|ALVEOLARES", 999]]), 100, new Map([["1|ESTRUTURA", 3], ["1|METALÚRGICA", 1]]));
    assert.equal(r.get("1|ESTRUTURA"), (1000 * (300 + 75)) / 500);
    assert.equal(r.get("1|METALÚRGICA"), (1000 * (100 + 25)) / 500);
    assert.equal(r.has("2|ALVEOLARES"), false);
    // Sem documentos, pelo volume; sem volume, em partes iguais.
    assert.equal(dividirPorLinhas(800, new Map(), 0, new Map([["a", 3], ["b", 1]])).get("a"), 600);
    assert.equal(dividirPorLinhas(800, new Map(), 0, new Map([["a", 0], ["b", 0]])).get("b"), 400);
  });

  it("o frete da Média de Referência: Matriz e Filial pela expedição, Serviços pela demanda; sem elas, zerada (30/11/2026)", () => {
    // Matriz: R$ 50.000 de frete com 500 m³ produzidos e 400 expedidos → R$ 125/m³.
    assert.equal(50_000 / divisorDoFrete(1, 400, 500, false)!, 125);
    // Filial sem expedição no período: a referência fica zerada, mesmo com produção.
    assert.equal(divisorDoFrete(2, 0, 500, false), null);
    // Serviços: pela demanda executada (o volume) da linha, nunca pela expedição.
    assert.equal(divisorDoFrete(3, 0, 80, false), 80);
    // Serviços por dia útil (sem demanda executada, como a Fundação): zerada, e não por dia.
    assert.equal(divisorDoFrete(3, 0, 0, true), null);
  });

  it("Serviços pela Alocação nas Linhas (26/11/2026): a tarefa primeiro e o resto pelos dias de acompanhamento", () => {
    const dias = new Map([["3|MONTAGEM", 20], ["3|VEDAÇÃO", 0]]);
    // 1.000 na DRE; 300 da tarefa da Vedação, 50 de uma linha sem a conta e 100 sem tarefa: a Vedação fica só com a tarefa.
    const r = dividirPelaAlocacao(1000, new Map([["3|VEDAÇÃO", 300], ["3|FUNDAÇÃO", 50]]), 100, dias);
    assert.equal(r.get("3|VEDAÇÃO"), 300);
    assert.equal(r.get("3|MONTAGEM"), 700);
    assert.equal(r.has("3|FUNDAÇÃO"), false);
    // Os documentos passam do valor: a tarefa só na parte que o valor explica (400 × 300 ÷ 500).
    const a = dividirPelaAlocacao(400, new Map([["3|VEDAÇÃO", 300]]), 200, dias);
    assert.equal(a.get("3|VEDAÇÃO"), 240);
    assert.equal(a.get("3|MONTAGEM"), 160);
    // Valor negativo: tudo pela base.
    const n = dividirPelaAlocacao(-100, new Map([["3|VEDAÇÃO", 300]]), 0, dias);
    assert.equal(n.get("3|VEDAÇÃO"), 0);
    assert.equal(n.get("3|MONTAGEM"), -100);
    // Sem dias, pela reserva (a receita); sem ela, em partes iguais.
    const semDias = new Map([["a", 0], ["b", 0]]);
    assert.equal(dividirPelaAlocacao(800, new Map(), 0, semDias, new Map([["a", 3], ["b", 1]])).get("a"), 600);
    assert.equal(dividirPelaAlocacao(800, new Map(), 0, semDias).get("b"), 400);
  });

  it("a venda da obra: o tipo dela; sem ele, G… é Global e o resto Mercantil", () => {
    assert.equal(vendaDaObra({ codigo: "L123", tipoVenda: "GLOBAL" }), "GLOBAL");
    assert.equal(vendaDaObra({ codigo: "G045", tipoVenda: null }), "GLOBAL");
    assert.equal(vendaDaObra({ codigo: "E010", tipoVenda: null }), "MERCANTIL");
    assert.equal(vendaDaObra(null), null);
  });

  it("a mão de obra terceirizada não é dos centros (vem das premissas)", () => {
    const est = [{ id: "x", codigo: "CSM.MOT.MONTAGEM", tipo: "ITEM" as const, grupo: "", grupoSigla: "CSM", atribuicao: "MOT", descricao: "Montagem", expressao: null, unidades: [3] }];
    assert.deepEqual(contasDoGrupo(est, { grupoDRE: "CSM" }), []);
  });
});

describe("quadro de lotação dos cenários analíticos (14/10/2026)", () => {
  const g = (grupo: string, grupoDRE: string, balde: string, atribuicao: "DIRETA" | "INDIRETA" | null, unidade: 1 | 2 = 1) => ({ grupo, grupoDRE, balde, atribuicao, unidade });
  const GRUPOS = [
    g("ESTRUTURA", "CPP", "MATRIZ", "DIRETA"),
    g("ALVEOLARES", "CPP", "FILIAL", "DIRETA"),
    g("PCP (CRI)", "CPP", "UNIDADE", "INDIRETA", 1),
    g("QUALIDADE", "CPP", "PRODUCAO", "INDIRETA", 2),
    g("GUINDASTEIROS", "CSM", "OBRAS", "DIRETA"),
    g("FINANCEIRO", "DA", "DESPESAS", "INDIRETA"),
    g("VEICULOS", "CPP", "UNIDADE", null),
  ];

  it("classifica o grupo: Direta ou Indireta pela atribuição; Matriz ou Filial pelo balde (ou pela filial dos lançamentos); Montagem na CSM", () => {
    assert.equal(quadroDoGrupo(GRUPOS[2]).local, "Matriz");
    assert.equal(quadroDoGrupo(GRUPOS[3]).local, "Filial");
    assert.equal(quadroDoGrupo(GRUPOS[4]).local, "Montagem");
    assert.equal(quadroDoGrupo(GRUPOS[5]).local, null);
    assert.equal(quadroDoGrupo(GRUPOS[6]).atribuicao, null);
  });

  it("os quadros: Direta e Indireta por local, Total = Matriz + Filial, Geral = Direta + Indireta, e o Total de todos os grupos", () => {
    const lot = new Map([
      ["ESTRUTURA", [100, ...Array<number>(11).fill(0)]],
      ["ALVEOLARES", [60, ...Array<number>(11).fill(0)]],
      ["PCP (CRI)", [10, ...Array<number>(11).fill(0)]],
      ["QUALIDADE", [5, ...Array<number>(11).fill(0)]],
      ["GUINDASTEIROS", [8, ...Array<number>(11).fill(0)]],
      ["FINANCEIRO", [12, ...Array<number>(11).fill(0)]],
      ["VEICULOS", [1, ...Array<number>(11).fill(0)]],
    ]);
    const q = quadrosDeLotacao(GRUPOS, lot);
    const jan = (n: string) => q.get(n)![0];
    assert.equal(jan("Quadro de Lotação: MO Direta Matriz"), 100);
    assert.equal(jan("Quadro de Lotação: MO Indireta Filial"), 5);
    assert.equal(jan("Quadro de Lotação: MO Direta Total"), 160);
    assert.equal(jan("Quadro de Lotação: MO Geral Matriz"), 110);
    assert.equal(jan("Quadro de Lotação: MO Geral Total"), 175);
    assert.equal(jan("Quadro de Lotação: MO Direta Montagem"), 8);
    assert.equal(jan("Quadro de Lotação: MO Indireta Montagem"), null);
    assert.equal(jan("Quadro de Lotação Total"), 196);
    assert.equal(q.get("Quadro de Lotação Total")![1], null);
    assert.equal(q.size, 13);
  });

  it("a referência acha o grupo de cada centro da aba Quadro de Lotação: sem acentos e maiúsculas, e os três apelidos", () => {
    const grupos = ["ESTACAS", "CONSOLES", "GENTE E GESTÃO", "SEGURANÇA (CRI)", "LABORATÓRIO", "LABORATÓRIO (CRI)"];
    assert.equal(grupoDaLotacao("ESTACA", grupos), "ESTACAS");
    assert.equal(grupoDaLotacao("CONSOLO (CRI)", grupos), "CONSOLES");
    assert.equal(grupoDaLotacao("GENTE E GESTÃO (CRI)", grupos), "GENTE E GESTÃO");
    assert.equal(grupoDaLotacao(" seguranca  (cri) ", grupos), "SEGURANÇA (CRI)");
    assert.equal(grupoDaLotacao("LABORATÓRIO", grupos), "LABORATÓRIO");
    assert.equal(grupoDaLotacao("TURN KEY - ADM", grupos), null);
  });
});

describe("o rótulo do cenário comparado nos Resultados (23/11/2026)", () => {
  it("pela marcação e o exercício do comparado; sem marcação, COMPARADO", () => {
    assert.equal(rotuloDoComparado({ marcacao: "PREVISAO", ano: 2026 }), "FORECAST TOTAL/26");
    assert.equal(rotuloDoComparado({ marcacao: "ORCAMENTO_EMPRESARIAL", ano: 2026 }), "ORÇADO TOTAL/26");
    assert.equal(rotuloDoComparado({ marcacao: "RESULTADOS_ANTERIORES", ano: 2025 }), "ANTERIOR TOTAL/25");
    assert.equal(rotuloDoComparado({ marcacao: "RESULTADOS_VENDIDOS", ano: 2026 }), "VENDIDO TOTAL/26");
    assert.equal(rotuloDoComparado({ marcacao: null, ano: 2026 }), "COMPARADO TOTAL/26");
  });
});

describe("as contas do extra-operacional dos cenários analíticos (26/11/2026)", () => {
  const linha = (codigo: string, grupoSigla: string, unidades: number[]): LinhaEstrutura => ({
    id: codigo, codigo, tipo: "ITEM", grupo: grupoSigla, grupoSigla, atribuicao: null, descricao: codigo, expressao: null, unidades,
  });
  const est = [
    linha("DA.GGI.ASSESSORIAS_E_CONSULTORIAS", "DA", [4, 5]),
    linha("DA.GGI.SEGURO_PATRIMONIAL", "DA", [4]),
    linha("DML.IRCS.IMPOSTO_DE_RENDA_E_CONTRIBUICAO_SOCIAL", "DML", [4, 5]),
    linha("DFC.DFC.DESPESAS_BANCARIAS", "DFC", [4, 5]),
  ];

  it("no RN, todas as contas dele (também as Assessorias e Consultorias da DA); em Despesas e Extra, só as do extra-operacional", () => {
    assert.deepEqual(contasExtra(est, 5).map((l) => l.codigo), ["DA.GGI.ASSESSORIAS_E_CONSULTORIAS", "DML.IRCS.IMPOSTO_DE_RENDA_E_CONTRIBUICAO_SOCIAL", "DFC.DFC.DESPESAS_BANCARIAS"]);
    assert.deepEqual(contasExtra(est, 4).map((l) => l.codigo), ["DML.IRCS.IMPOSTO_DE_RENDA_E_CONTRIBUICAO_SOCIAL", "DFC.DFC.DESPESAS_BANCARIAS"]);
  });
});
