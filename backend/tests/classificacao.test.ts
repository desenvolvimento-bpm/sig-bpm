import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  centrosReclassificados,
  chaveDaReclassificacaoPorContestacao,
  classificarLancamento,
  corrigirCentroEConta,
  filialDoDepartamento,
  partesDoValor,
  redistribuicaoDoMovimento,
  unidadeDoBalde,
  verificarLancamento,
  atribuicaoCabeNoCentro,
  type CentroParaClassificar,
  type ContaParaClassificar,
} from "../src/services/classificacao/regrasClassificacao.js";

const centro = (
  departamento: string | null,
  atribuicao: CentroParaClassificar["atribuicao"],
  balde: CentroParaClassificar["balde"] = "UNIDADE",
): CentroParaClassificar => ({ id: "cc", departamento, atribuicao, balde });

const conta = (over: Partial<ContaParaClassificar> = {}): ContaParaClassificar => ({
  id: "conta",
  tipoConta: "ANALITICA",
  departamento: "CUSTOS DE PRODUÇÃO (CP)",
  atribuicao: "Mão de Obra Direta",
  balde: "PRODUCAO",
  linhaDREId: "linha",
  linhaDREDescricao: "Salários",
  ...over,
});

describe("verificarLancamento (coluna LANÇ. OK?, por nome)", () => {
  const v = verificarLancamento;
  it("<ERRO!> quando o centro tem parâmetro e a conta não", () => {
    assert.equal(v({ departamento: "DESPESAS ADMINISTRATIVAS (DA)", atribuicao: "INDIRETA" }, { departamento: null, atribuicao: null }), "ERRO_PARAMETRIZACAO");
    assert.equal(v({ departamento: null, atribuicao: "INDIRETA" }, { departamento: "DESPESAS ADMINISTRATIVAS (DA)", atribuicao: null }), "ERRO_PARAMETRIZACAO");
  });

  it("não acusa o caso inverso — conta com parâmetro e centro sem", () => {
    assert.equal(v({ departamento: null, atribuicao: null }, { departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "Mão de Obra Direta" }), "OK");
  });

  it("para quando a conta não é de custo nem de despesa", () => {
    assert.equal(
      v({ departamento: "DESPESAS ADMINISTRATIVAS (DA)", atribuicao: "INDIRETA" }, { departamento: "RECEITA OPERACIONAL BRUTA (ROB)", atribuicao: "Receita Bruta de Montagem" }),
      "OK",
    );
  });

  it("<DEP.!> e <ATR.!>", () => {
    assert.equal(v({ departamento: "DESPESAS COMERCIAIS (DC)", atribuicao: "INDIRETA" }, { departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "Mão de Obra Indireta" }), "ERRO_DEPARTAMENTO");
    assert.equal(v({ departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "INDIRETA" }, { departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "Mão de Obra Direta" }), "ERRO_ATRIBUICAO");
    assert.equal(v({ departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "DIRETA" }, { departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "Gastos Gerais Indiretos" }), "ERRO_ATRIBUICAO");
    assert.equal(v({ departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "DIRETA" }, { departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "Mão de Obra Direta" }), "OK");
    assert.equal(v({ departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "INDIRETA" }, { departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "Gastos Gerais Variáveis" }), "OK");
  });

  it("o Tipo de Verificação da conta (09/12/2026): Só Departamento sem a atribuição, Só Atribuição sem o departamento", () => {
    const cp = "CUSTOS DE PRODUÇÃO (CP)";
    const direto = { departamento: cp, atribuicao: "DIRETA" as const };
    const ggi = { departamento: cp, atribuicao: "Gastos Gerais Indiretos" };
    // A Manutenção do CP nos GGI num centro direto: Total acusa a <ATR.!>; Só Departamento, não.
    assert.equal(v(direto, { ...ggi, tipoVerificacao: "TOTAL" }), "ERRO_ATRIBUICAO");
    assert.equal(v(direto, { ...ggi, tipoVerificacao: "SO_DEPARTAMENTO" }), "OK");
    // Só Departamento continua acusando o departamento, e o <ERRO!> do departamento, mas não o da atribuição.
    assert.equal(v({ departamento: "DESPESAS COMERCIAIS (DC)", atribuicao: "DIRETA" }, { ...ggi, tipoVerificacao: "SO_DEPARTAMENTO" }), "ERRO_DEPARTAMENTO");
    assert.equal(v(direto, { departamento: null, atribuicao: null, tipoVerificacao: "SO_DEPARTAMENTO" }), "ERRO_PARAMETRIZACAO");
    assert.equal(v({ departamento: null, atribuicao: "DIRETA" }, { departamento: cp, atribuicao: null, tipoVerificacao: "SO_DEPARTAMENTO" }), "OK");
    // Só Atribuição: sem a <DEP.!> e sem o <ERRO!> do departamento; a atribuição, sim.
    assert.equal(v({ departamento: "DESPESAS COMERCIAIS (DC)", atribuicao: "INDIRETA" }, { ...ggi, tipoVerificacao: "SO_ATRIBUICAO" }), "OK");
    assert.equal(v({ departamento: "DESPESAS COMERCIAIS (DC)", atribuicao: "DIRETA" }, { ...ggi, tipoVerificacao: "SO_ATRIBUICAO" }), "ERRO_ATRIBUICAO");
    assert.equal(v({ departamento: cp, atribuicao: null }, { departamento: null, atribuicao: "Gastos Gerais Indiretos", tipoVerificacao: "SO_ATRIBUICAO" }), "OK");
  });

  it("Por Unidade (14/12/2026): a unidade da Regra de Rateio do centro e a da conta, sem o departamento e a atribuição", () => {
    const da = { departamento: "DESPESAS ADMINISTRATIVAS (DA)", atribuicao: "INDIRETA" as const };
    const contaCp = { departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "Mão de Obra Direta", tipoVerificacao: "POR_UNIDADE" as const };
    // Departamento e atribuição diferentes, a mesma unidade (Matriz): OK; outra unidade: <UNI.!>.
    assert.equal(v({ ...da, balde: "MATRIZ" }, { ...contaCp, balde: "MATRIZ" }), "OK");
    assert.equal(v({ ...da, balde: "FILIAL" }, { ...contaCp, balde: "MATRIZ" }), "ERRO_UNIDADE");
    // Serviços: Obras (Montagem) e Complementar são a mesma unidade.
    assert.equal(v({ ...da, balde: "OBRAS" }, { ...contaCp, balde: "COMPLEMENTAR" }), "OK");
    // A regra Unidade, pela filial do movimento.
    assert.equal(v({ ...da, balde: "UNIDADE" }, { ...contaCp, balde: "FILIAL" }, 2), "OK");
    assert.equal(v({ ...da, balde: "UNIDADE" }, { ...contaCp, balde: "FILIAL" }, 1), "ERRO_UNIDADE");
    assert.equal(v({ ...da, balde: "MATRIZ" }, { ...contaCp, balde: "UNIDADE" }, 1), "OK");
    // Os rateios entre unidades e o centro sem regra não se conferem; a conta sem regra, com o centro numa unidade, é o <ERRO!>.
    assert.equal(v({ ...da, balde: "PRODUCAO" }, { ...contaCp, balde: "DESPESAS" }), "OK");
    assert.equal(v({ ...da, balde: "DESPESAS" }, { ...contaCp, balde: "METALURGIA" }), "OK");
    assert.equal(v({ ...da, balde: null }, { ...contaCp, balde: "DESPESAS" }), "OK");
    assert.equal(v({ ...da, balde: "DESPESAS" }, { ...contaCp, balde: null }), "ERRO_PARAMETRIZACAO");
    // Os outros tipos não olham a unidade.
    assert.equal(v({ departamento: "CUSTOS DE PRODUÇÃO (CP)", atribuicao: "DIRETA", balde: "FILIAL" }, { ...contaCp, tipoVerificacao: "TOTAL", balde: "MATRIZ" }), "OK");
  });

  it("unidadeDoBalde: a unidade de destino de cada Regra de Rateio", () => {
    assert.deepEqual(
      (["MATRIZ", "FILIAL", "OBRAS", "COMPLEMENTAR", "DESPESAS", "RN", "EXTRA", "LEBEN", "PRODUCAO", "ACOMPANHAMENTO"] as const).map((b) => unidadeDoBalde(b)),
      [1, 2, 3, 3, 4, 5, 6, 7, null, null],
    );
    assert.deepEqual([unidadeDoBalde("UNIDADE", 1), unidadeDoBalde("UNIDADE", 2), unidadeDoBalde("UNIDADE"), unidadeDoBalde(null)], [1, 2, null, null]);
  });
});

describe("classificarLancamento", () => {
  it("usa o rateio do centro e prefixa a etiqueta quando é chave de rateio", () => {
    const c = classificarLancamento("1.12.00000001", centro("CUSTOS DE PRODUÇÃO (CP)", "DIRETA", "PRODUCAO"), conta());
    assert.equal(c.validacao, "OK");
    assert.equal(c.alocacao, "RATEIO");
    assert.equal(c.etiqueta, "PRODUÇÃO.CUSTOS DE PRODUÇÃO (CP).Mão de Obra Direta.Salários");
  });

  it("centro no cadastro sem Regra de Rateio segue a da conta, como os centros de obra (02/12/2026)", () => {
    const c = classificarLancamento("1.96", centro(null, null, null), conta());
    assert.equal(c.validacao, "OK");
    assert.equal(c.balde, "PRODUCAO");
    assert.equal(c.alocacao, "RATEIO");
    assert.equal(c.centroCustoId, "cc");
    const direto = classificarLancamento("1.97", centro(null, null, null), conta({ balde: "MATRIZ" }));
    assert.equal(direto.balde, "MATRIZ");
    assert.equal(direto.alocacao, "DIRETO");
  });

  it("obra: não verifica o lado do centro e usa o rateio da conta", () => {
    const c = classificarLancamento("1.98.00003168", null, conta({ atribuicao: "Mão de Obra Indireta" }));
    assert.equal(c.validacao, "OK");
    assert.equal(c.balde, "PRODUCAO");
  });

  it("lançamento sem centro não é verificado", () => {
    const c = classificarLancamento(null, null, conta({ departamento: null, atribuicao: null }));
    assert.equal(c.validacao, "OK");
    assert.equal(c.centroCustoId, null);
  });

  it("centro com departamento fora da DRE (ALMOXARIFADO) conta como sem parâmetro", () => {
    const c = classificarLancamento("1.96.00000001", centro("ALMOXARIFADO", null, null), conta());
    assert.equal(c.validacao, "OK");
  });

  it("centro fora do cadastro vira pendência", () => {
    const c = classificarLancamento("1.19.00000063", null, conta());
    assert.equal(c.validacao, "CENTRO_NAO_CADASTRADO");
  });

  it("conta analítica sem linha da DRE fica sem destino", () => {
    const c = classificarLancamento("1.12.00000001", centro("CUSTOS DE PRODUÇÃO (CP)", "DIRETA"), conta({ linhaDREId: null, linhaDREDescricao: null }));
    assert.equal(c.validacao, "SEM_DESTINO");
    assert.equal(c.etiqueta, "CUSTOS DE PRODUÇÃO (CP).Mão de Obra Direta.-");
  });

  it("conta Sem Resultado (13/11/2026): sem linha, sem departamento e sem pendência, qualquer que seja o centro", () => {
    const semResultado = conta({ linhaDREId: null, linhaDREDescricao: null, departamento: null, atribuicao: null, semResultado: true });
    // O centro com departamento e a conta sem ele daria <ERRO!>; sem a linha, Sem Destino; fora do cadastro, Centro Não Cadastrado.
    assert.equal(classificarLancamento("1.12.00000001", centro("CUSTOS DE PRODUÇÃO (CP)", "DIRETA"), semResultado).validacao, "OK");
    assert.equal(classificarLancamento("1.19.00000063", null, semResultado).validacao, "OK");
    assert.equal(classificarLancamento("1.12.00000001", centro("CUSTOS DE PRODUÇÃO (CP)", "DIRETA"), semResultado).linhaDREId, null);
  });
});

describe("corrigirCentroEConta (Reclassificações por Fornecedor e por Conta, 13/11/2026)", () => {
  const ccImperativo = { id: "cc-imp", codigoRM: "1.02.003" };
  const ccContestacao = { id: "cc-ct", codigoRM: "1.05.001" };
  const regras = {
    contaDestino: new Map([
      ["1.01.001|conta-a", "conta-do-centro-rm"],
      ["1.02.003|conta-a", "conta-do-imperativo"],
    ]),
    centroDoFornecedor: new Map([["SKIBA GAS", ccImperativo]]),
  };
  const mov = (cliForn: string | null) => ({ codigoCentroCusto: "1.01.001", contaResultadoId: "conta-a", cliForn });

  it("sem regra do fornecedor: o centro do RM e a troca de conta dele", () => {
    const r = corrigirCentroEConta(mov("OUTRO"), regras, null);
    assert.deepEqual([r.centro, r.codigoCentroCusto, r.contaId, r.porFornecedor, r.porConta], [null, "1.01.001", "conta-do-centro-rm", false, true]);
  });

  it("o fornecedor vai para o centro imperativo, comparado sem caixa e sem espaços nas pontas", () => {
    const r = corrigirCentroEConta(mov("  skiba gas "), regras, null);
    assert.equal(r.centro, ccImperativo);
    assert.equal(r.codigoCentroCusto, "1.02.003");
    assert.equal(r.porFornecedor, true);
  });

  it("o fornecedor só troca o centro: a troca de conta continua pelo centro do RM, e não pelo imperativo", () => {
    const r = corrigirCentroEConta(mov("SKIBA GAS"), regras, null);
    assert.deepEqual([r.codigoCentroCusto, r.contaId, r.porConta], ["1.02.003", "conta-do-centro-rm", true]);
  });

  it("a contestação sobrepõe: o centro novo no lugar do imperativo e a conta nova no lugar da reclassificada", () => {
    const r = corrigirCentroEConta(mov("SKIBA GAS"), regras, { centroNovo: ccContestacao, contaNovaId: "conta-da-contestacao" });
    assert.deepEqual([r.centro, r.codigoCentroCusto, r.contaId], [ccContestacao, "1.05.001", "conta-da-contestacao"]);
  });

  it("a contestação só da conta mantém o centro imperativo; a só do centro mantém a conta reclassificada", () => {
    const soConta = corrigirCentroEConta(mov("SKIBA GAS"), regras, { centroNovo: null, contaNovaId: "conta-da-contestacao" });
    assert.deepEqual([soConta.centro, soConta.contaId], [ccImperativo, "conta-da-contestacao"]);
    const soCentro = corrigirCentroEConta(mov("SKIBA GAS"), regras, { centroNovo: ccContestacao, contaNovaId: null });
    assert.deepEqual([soCentro.centro, soCentro.contaId], [ccContestacao, "conta-do-centro-rm"]);
  });

  it("movimento sem fornecedor (o balancete agregado) não muda de centro", () => {
    const r = corrigirCentroEConta(mov(null), regras, null);
    assert.deepEqual([r.centro, r.porFornecedor], [null, false]);
  });
});

describe("Reclassificação por Contestação (14/12/2026)", () => {
  it("a chave: o fornecedor sem caixa e sem espaços nas pontas (os do meio ficam), o código do centro e a conta do balancete", () => {
    assert.equal(chaveDaReclassificacaoPorContestacao("  ecofaq residuos  me ", " 1.01.00000007", "conta-a"), "ECOFAQ RESIDUOS  ME|1.01.00000007|conta-a");
    assert.notEqual(chaveDaReclassificacaoPorContestacao("ECOFAQ RESIDUOS ME", "1.01.00000007", "conta-a"), chaveDaReclassificacaoPorContestacao("ECOFAQ RESIDUOS  ME", "1.01.00000007", "conta-a"));
  });

  it("vale como a contestação validada no balancete: o centro novo e a conta nova da regra por cima do imperativo e da conta reclassificada", () => {
    const ccImperativo = { id: "cc-imp", codigoRM: "1.02.003" };
    const ccAntigo = { id: "cc-ant", codigoRM: "1.01.001" };
    const regras = { contaDestino: new Map([["1.01.001|conta-a", "conta-reclassificada"]]), centroDoFornecedor: new Map([["SKIBA GAS", ccImperativo]]) };
    const r = corrigirCentroEConta({ codigoCentroCusto: "1.01.001", contaResultadoId: "conta-a", cliForn: "SKIBA GAS" }, regras, { centroNovo: ccAntigo, contaNovaId: "conta-nova" });
    // O centro novo igual ao antigo: o movimento fica no centro do balancete (a regra o diz), e não no imperativo.
    assert.deepEqual([r.centro, r.codigoCentroCusto, r.contaId], [ccAntigo, "1.01.001", "conta-nova"]);
  });
});

describe("Centro de Custo Reclassificado das Reclassificações por Conta (08/12/2026)", () => {
  const ccOriginal = { id: "cc-orig", codigoRM: "1.01.001" };
  const ccReclassificado = { id: "cc-recl", codigoRM: "1.11.001" };
  const ccImperativo = { id: "cc-imp", codigoRM: "1.02.003" };
  const ccContestacao = { id: "cc-ct", codigoRM: "1.05.001" };
  const centroPorCodigo = new Map([ccOriginal, ccReclassificado, ccImperativo, ccContestacao].map((c) => [c.codigoRM, c]));
  const rs = [
    { codigoCentroCusto: "1.01.001", codigoCentroCustoDestino: "1.11.001", contaOrigemId: "conta-a", contaDestinoId: "conta-b" },
    // A de antes: o centro reclassificado igual ao original.
    { codigoCentroCusto: "1.01.001", codigoCentroCustoDestino: "1.01.001", contaOrigemId: "conta-c", contaDestinoId: "conta-d" },
    // O reclassificado fora do cadastro não vale.
    { codigoCentroCusto: "1.01.001", codigoCentroCustoDestino: "9.99.999", contaOrigemId: "conta-e", contaDestinoId: "conta-f" },
  ];
  const regras = {
    contaDestino: new Map(rs.map((r) => [`${r.codigoCentroCusto}|${r.contaOrigemId}`, r.contaDestinoId])),
    centroDestino: centrosReclassificados(rs, centroPorCodigo),
    centroDoFornecedor: new Map([["SKIBA GAS", ccImperativo]]),
  };
  const mov = (contaResultadoId: string, cliForn: string | null = null) => ({ codigoCentroCusto: "1.01.001", contaResultadoId, cliForn });

  it("só os centros reclassificados que mudam e estão no cadastro entram na regra", () => {
    assert.deepEqual([...regras.centroDestino.keys()], ["1.01.001|conta-a"]);
  });

  it("o movimento vai para o centro e a conta reclassificados", () => {
    const r = corrigirCentroEConta(mov("conta-a"), regras, null);
    assert.deepEqual([r.centro, r.codigoCentroCusto, r.contaId, r.porConta], [ccReclassificado, "1.11.001", "conta-b", true]);
  });

  it("a reclassificação de antes (o centro igual ao original) só troca a conta, como antes", () => {
    const r = corrigirCentroEConta(mov("conta-c"), regras, null);
    assert.deepEqual([r.centro, r.codigoCentroCusto, r.contaId], [null, "1.01.001", "conta-d"]);
  });

  it("o centro imperativo do fornecedor e o da contestação valem por cima do reclassificado; a conta reclassificada continua", () => {
    const doFornecedor = corrigirCentroEConta(mov("conta-a", "SKIBA GAS"), regras, null);
    assert.deepEqual([doFornecedor.centro, doFornecedor.contaId], [ccImperativo, "conta-b"]);
    const contestado = corrigirCentroEConta(mov("conta-a"), regras, { centroNovo: ccContestacao, contaNovaId: null });
    assert.deepEqual([contestado.centro, contestado.contaId], [ccContestacao, "conta-b"]);
    const soConta = corrigirCentroEConta(mov("conta-a"), regras, { centroNovo: null, contaNovaId: "conta-z" });
    assert.deepEqual([soConta.centro, soConta.contaId], [ccReclassificado, "conta-z"]);
  });
});

describe("Redistribuições de Gastos (13/11/2026)", () => {
  const regra = (over: Partial<Parameters<typeof redistribuicaoDoMovimento>[1][number]> = {}) => ({
    id: "r1",
    linhasDRE: new Set(["linha-pj"]),
    departamentos: [] as Array<{ grupos: Set<string>; filial: number | null }>,
    fornecedores: new Set(["MK ENGENHARIA E CONSULTORIA"]),
    destinos: [{ centro: { id: "a" }, percentual: 0.6, linhaDREId: null }, { centro: { id: "b" }, percentual: 0.4, linhaDREId: null }],
    ...over,
  });
  const mov = (over: Partial<Parameters<typeof redistribuicaoDoMovimento>[0]> = {}) => ({ linhaDREId: "linha-pj", grupoSigla: "CPP", filial: 1, cliForn: " mk engenharia e consultoria ", ...over });

  it("vale para o fornecedor marcado (sem caixa e sem espaços nas pontas), na conta da DRE da regra", () => {
    assert.equal(redistribuicaoDoMovimento(mov(), [regra()])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ cliForn: "OUTRO" }), [regra()]), null);
    assert.equal(redistribuicaoDoMovimento(mov({ linhaDREId: "outra-linha" }), [regra()]), null);
    assert.equal(redistribuicaoDoMovimento(mov({ cliForn: null }), [regra()]), null);
  });

  it("vale em qualquer das contas da DRE da regra (20/11/2026: várias contas)", () => {
    const varias = regra({ linhasDRE: new Set(["linha-pj", "linha-pf"]) });
    assert.equal(redistribuicaoDoMovimento(mov({ linhaDREId: "linha-pf" }), [varias])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ linhaDREId: "linha-pj" }), [varias])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ linhaDREId: "outra-linha" }), [varias]), null);
  });

  it("no departamento: os grupos da DRE dele e, na Produção, a filial da unidade (1 Matriz, 2 Filial)", () => {
    const matriz = regra({ departamentos: [{ grupos: new Set(["CPP"]), filial: filialDoDepartamento(1) }] });
    assert.equal(redistribuicaoDoMovimento(mov({ filial: 1 }), [matriz])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ filial: 2 }), [matriz]), null);
    const administrativo = regra({ departamentos: [{ grupos: new Set(["DA"]), filial: filialDoDepartamento(4) }] });
    assert.equal(redistribuicaoDoMovimento(mov({ grupoSigla: "DA", filial: 2 }), [administrativo])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ grupoSigla: "CPP" }), [administrativo]), null);
  });

  it("em vários departamentos (11/12/2026): o movimento de qualquer deles; nenhum, todos", () => {
    const matrizEFilial = regra({ departamentos: [{ grupos: new Set(["CPP"]), filial: filialDoDepartamento(1) }, { grupos: new Set(["CPP"]), filial: filialDoDepartamento(2) }] });
    assert.equal(redistribuicaoDoMovimento(mov({ filial: 1 }), [matrizEFilial])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ filial: 2 }), [matrizEFilial])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ grupoSigla: "DA", filial: 1 }), [matrizEFilial]), null);
    const producaoEAdministrativo = regra({ departamentos: [{ grupos: new Set(["CPP"]), filial: filialDoDepartamento(1) }, { grupos: new Set(["DA"]), filial: filialDoDepartamento(4) }] });
    assert.equal(redistribuicaoDoMovimento(mov({ grupoSigla: "DA", filial: 2 }), [producaoEAdministrativo])?.id, "r1");
    assert.equal(redistribuicaoDoMovimento(mov({ filial: 2 }), [producaoEAdministrativo]), null);
    assert.equal(redistribuicaoDoMovimento(mov({ grupoSigla: "DC", filial: 7 }), [regra()])?.id, "r1");
  });

  it("divide o valor em centavos, e as partes somam exatamente o valor", () => {
    assert.deepEqual(partesDoValor(1000, [0.6, 0.4]), [600, 400]);
    assert.deepEqual(partesDoValor(100, [1 / 3, 1 / 3, 1 / 3]), [33.33, 33.33, 33.34]);
    const partes = partesDoValor(-1234.57, [0.25, 0.25, 0.5]);
    assert.equal(Math.round(partes.reduce((s, x) => s + x, 0) * 100), -123457);
  });
});

describe("atribuicaoCabeNoCentro (a conta de cada destino das redistribuições, 23/11/2026)", () => {
  it("o centro direto não leva MOI nem GGI; o indireto não leva MOD nem GGD; as outras atribuições valem nos dois", () => {
    assert.equal(atribuicaoCabeNoCentro("DIRETA", "Mão de Obra Direta"), true);
    assert.equal(atribuicaoCabeNoCentro("DIRETA", "Gastos Gerais Indiretos"), false);
    assert.equal(atribuicaoCabeNoCentro("DIRETA", "Mão de Obra Indireta"), false);
    assert.equal(atribuicaoCabeNoCentro("INDIRETA", "Gastos Gerais Diretos"), false);
    assert.equal(atribuicaoCabeNoCentro("INDIRETA", "Mão de Obra Indireta"), true);
    assert.equal(atribuicaoCabeNoCentro("INDIRETA", "Depreciação"), true);
    assert.equal(atribuicaoCabeNoCentro("DIRETA", "Gastos Gerais Variáveis"), true);
    assert.equal(atribuicaoCabeNoCentro(null, "Mão de Obra Indireta"), true);
  });
});
