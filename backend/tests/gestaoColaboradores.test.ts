import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { gerarXlsx, type AbaEscrita } from "../src/lib/xlsxEscrita.js";
import { CHAVES_DA_MATRIZ } from "../src/services/acesso/telas.js";
import { chaveDoNome, ImportacaoColaboradoresError, lerCompetencia, lerPlanilha, resolvedorDeColaboradores } from "../src/services/colaboradores/importacaoCadastros.js";
import { ativoDaPlanilha, CAMPOS_DA_MATRIZ, COLUNAS_DOS_CARGOS, paragrafosComMarcador, textoComMarcadores } from "../src/services/colaboradores/camposDosCargos.js";
import { abaDosCargos, type CargoExportado, pdfDosCargos, quebrar } from "../src/services/colaboradores/exportacaoCargos.js";
import { largura } from "../src/lib/pdfEscrita.js";
import { ROTULO_DO_TIPO, tipoDoTexto } from "../src/services/colaboradores/tiposDoColaborador.js";
import { matriculaDoTexto } from "../src/services/colaboradores/matricula.js";
import { calcularQuadros, departamentosDoGrupo, indicadoresDoMes, mesesDeEmpresa, trocaDeLinha } from "../src/services/colaboradores/quadroService.js";
import { colaboradoresVigentes } from "../src/services/colaboradores/colaboradoresVigentes.js";
import { quadrosDoPainel, SEM_FILTROS, temFiltro, unidadesDoQuadro, type MovimentoDoPainel } from "../src/services/colaboradores/painelDoQuadro.js";
import { formulaEfetiva, montarIndicador } from "../src/services/relatorios/catalogoIndicadores.js";
import { lerItem } from "../src/services/relatorios/formulaIndicador.js";

const aba = (nome: string, linhas: Array<Array<string | number | null>>): AbaEscrita => ({
  nome,
  larguras: linhas[0]?.map(() => 12) ?? [12],
  linhas: linhas.map((l) => l.map((valor) => ({ valor }))),
});

describe("Gestão de Colaboradores (06/11/2026)", () => {
  it("a tela dos cadastros na matriz dos perfis, uma chave por aba (12/11/2026: nos Cadastros Auxiliares)", () => {
    // Os cadastros no processo Cadastros Auxiliares (12/11/2026, pedido do Adão), com as mesmas chaves.
    assert.deepEqual(CHAVES_DA_MATRIZ.filter((c) => c.recurso === "CADASTROS_AUXILIARES").map((c) => c.chave), [
      "colaboradores_cadastros",
      "colaboradores_cadastros.funcoes",
      "colaboradores_cadastros.movimentacoes",
      "colaboradores_cadastros.classificacoes",
      "colaboradores_cadastros.lancamento_inicial",
    ]);
    const doGrupo = CHAVES_DA_MATRIZ.filter((c) => c.recurso === "GESTAO_COLABORADORES").map((c) => c.chave);
    assert.deepEqual(doGrupo, [
      "colaboradores_quadro",
      "colaboradores_quadro.movimentacoes",
      "colaboradores_quadro.controle",
      "colaboradores_quadro.realizado",
      "colaboradores_quadro.jornada",
      "colaboradores_painel",
      "colaboradores_painel.resultados",
      "colaboradores_painel.operacao",
    ]);
  });

  it("a planilha de Funções: a aba com o cabeçalho, com ou sem acento, e sem as linhas vazias", () => {
    const arquivo = gerarXlsx([
      aba("Capa", [["Funções da BPM"]]),
      aba("Funções", [
        ["Lista de funções"],
        ["FUNCAO", "Descrição", "Competências", "Atividades"],
        ["Analista Contábil", "Fecha o mês", "Contabilidade", "Conciliações"],
        [null, null, null, null],
        ["Jovem Aprendiz", null, null, null],
      ]),
    ]);
    const { aba: lida, itens } = lerPlanilha(arquivo, "funcoes");
    assert.equal(lida, "Funções");
    assert.deepEqual(
      itens.map((i) => [i.linha, i.valores.funcao, i.valores.descricao, i.valores.competencias]),
      [
        [3, "Analista Contábil", "Fecha o mês", "Contabilidade"],
        [5, "Jovem Aprendiz", "", ""],
      ],
    );
  });

  it("a planilha de Funções sem a senioridade (16/11/2026): a coluna Senioridade de uma planilha de antes não é lida", () => {
    const arquivo = gerarXlsx([aba("Funções", [["Função", "Descrição", "Senioridade", "Competências", "Atividades"], ["Analista Contábil", null, "Pleno", null, null]])]);
    const { itens, presentes } = lerPlanilha(arquivo, "funcoes");
    assert.equal(itens[0].valores.funcao, "Analista Contábil");
    assert.ok(!("senioridade" in itens[0].valores));
    // As colunas de antes (Função, Competências) valem como Cargo e Principais Atribuições.
    assert.deepEqual([...presentes].sort(), ["atividades", "competencias", "descricao", "funcao"]);
  });

  it("a planilha de Cargos (07/12/2026): a coluna Cargo, as da descrição do cargo e as da Matriz, com ou sem acento", () => {
    const arquivo = gerarXlsx([
      aba("Cargos", [
        ["Cargo", "CBO", "Superior Imediato", "Missão do Cargo", "Principais Atribuições", "EXPERIENCIA MINIMA EXIGIDA (JUNIOR)", "Autonomia na Execução (Sênior)", "Competências Comportamentais"],
        ["Analista Contábil", "2522-10", "Coordenador Contábil", "Fechar o mês", "Conciliar\nFechar", "1 ano", "Total", "• Ética"],
      ]),
    ]);
    const { itens, presentes } = lerPlanilha(arquivo, "funcoes");
    assert.deepEqual([...presentes].sort(), ["autonomiaSenior", "cbo", "competencias", "competenciasComportamentais", "experienciaJunior", "funcao", "missao", "superior"]);
    const v = itens[0].valores;
    assert.deepEqual([v.funcao, v.cbo, v.superior, v.missao, v.experienciaJunior, v.autonomiaSenior, v.descricao], ["Analista Contábil", "2522-10", "Coordenador Contábil", "Fechar o mês", "1 ano", "Total", ""]);
    assert.equal(paragrafosComMarcador(v.competencias), "▪ Conciliar\n▪ Fechar");
    assert.equal(paragrafosComMarcador(v.competenciasComportamentais), "▪ Ética");
  });

  it("os marcadores dos Cargos (07/12/2026): na planilha, um por parágrafo; no modal, sem os parágrafos vazios", () => {
    assert.equal(paragrafosComMarcador("  um\r\n- dois\n\n* três\n▪ quatro\n-5% fica"), "▪ um\n▪ dois\n\n▪ três\n▪ quatro\n▪ -5% fica");
    assert.equal(paragrafosComMarcador("  \n "), null);
    assert.equal(textoComMarcadores("▪ um\n▪ \ncontinua\n▪"), "▪ um\ncontinua");
    assert.equal(textoComMarcadores("▪ "), null);
    assert.equal(CAMPOS_DA_MATRIZ.length, 15);
    assert.deepEqual(CAMPOS_DA_MATRIZ.slice(0, 3).map((c) => c.rotulo), ["Experiência Mínima Exigida (Júnior)", "Experiência Mínima Exigida (Pleno)", "Experiência Mínima Exigida (Sênior)"]);
  });

  it("o Lançamento Inicial exige as quatro colunas; a competência no formato aaaa-mm", () => {
    const semCentro = gerarXlsx([aba("QL", [["UNIDADE", "TIPO", "FUNÇÃO"], ["Matriz", "CLT", "Analista"]])]);
    assert.throws(() => lerPlanilha(semCentro, "lancamento-inicial"), (e) => e instanceof ImportacaoColaboradoresError && /CENTRO DE CUSTO/.test(e.message));
    const certo = gerarXlsx([aba("QL", [["Unidade", "Tipo", "Função", "Centro de Custo"], ["Matriz", "Aprendiz", "Jovem Aprendiz", "1.01 - CONTROLADORIA"]])]);
    assert.deepEqual(lerPlanilha(certo, "lancamento-inicial").itens[0].valores, { unidade: "Matriz", tipo: "Aprendiz", matricula: "", funcao: "Jovem Aprendiz", centro: "1.01 - CONTROLADORIA" });
    assert.deepEqual(lerCompetencia("2026-11"), { ano: 2026, mes: 11 });
    assert.throws(() => lerCompetencia("2026-13"), ImportacaoColaboradoresError);
    assert.throws(() => lerCompetencia(undefined), ImportacaoColaboradoresError);
  });

  it("o Lançamento Inicial sem os valores do colaborador (17/11/2026): as colunas de salário e de benefícios da planilha não se importam", () => {
    const arquivo = gerarXlsx([
      aba("QL", [
        ["Unidade", "Tipo", "Função", "Centro de Custo", "Salário Bruto (R$)", "ADICIONAL DE PERICULOSIDADE/INSALUBRIDADE", "Salário Total (R$)", "Cesta Basica / Seguro de Vida / Vale Alimentacao (R$)", "Plano de Saúde", "Vale-Transporte (R$)"],
        ["Matriz", "CLT", "Soldador", "1.11.00000001", 3200.5, 640, 9999, "450,00", "R$ 320", null],
      ]),
    ]);
    const { valores } = lerPlanilha(arquivo, "lancamento-inicial").itens[0];
    assert.deepEqual(valores, { unidade: "Matriz", tipo: "CLT", matricula: "", funcao: "Soldador", centro: "1.11.00000001" });
  });

  it("o Excel do Exportar do Lançamento Inicial volta pelo Importar (08/12/2026): o centro “código · nome” e o “(inativo)”", async () => {
    const funcoes = [
      { id: "f1", nome: "Soldador", ativo: true },
      { id: "f2", nome: "Pintor", ativo: false },
    ];
    const db = { colaboradorFuncao: { findMany: async () => funcoes } } as never;
    const resolver = await resolvedorDeColaboradores(db, {
      unidades: [{ id: "u1", codigo: 1, nome: "Matriz" }],
      centros: [
        { id: "c1", codigoRM: "1.11.00000001", nomeRM: "FORMAS", ativo: true },
        { id: "c2", codigoRM: "1.11.00000002", nomeRM: "ARMAÇÃO", ativo: false },
      ],
    });
    const linha = (funcao: string, centro: string) => resolver({ unidade: "Matriz", tipo: "CLT", funcao, centro });
    // Os formatos do centro: o do Exportar, o "código - nome", o código e o nome.
    for (const centro of ["1.11.00000001 · FORMAS", "1.11.00000001 - FORMAS", "1.11.00000001", "Formas"]) assert.equal(linha("Soldador", centro).cadastros?.centroCustoId, "c1", centro);
    // O cargo e o centro inativos, como o Exportar os escreve: achados, e recusados por estarem inativos.
    assert.deepEqual(linha("Pintor (inativo)", "1.11.00000002 · ARMAÇÃO (inativo)").motivos, ["O cargo Pintor está inativo.", "O centro de custo 1.11.00000002 está inativo."]);
    assert.deepEqual(linha("Soldador (inativo)", "1.11.00000001 · FORMAS").motivos, []);
  });

  it("o tempo de empresa (09/12/2026): os meses completos da admissão à saída", () => {
    const d = (x: string) => new Date(`${x}T00:00:00Z`);
    assert.equal(mesesDeEmpresa(d("2020-03-02"), d("2021-03-01")), 11);
    assert.equal(mesesDeEmpresa(d("2020-03-02"), d("2021-03-02")), 12);
    assert.equal(mesesDeEmpresa(d("2026-01-31"), d("2026-03-30")), 1);
    assert.equal(mesesDeEmpresa(d("2026-11-10"), d("2026-11-20")), 0);
    assert.equal(mesesDeEmpresa(d("2026-11-20"), d("2026-11-10")), 0);
  });

  it("os filtros do Painel de Bordo (09/12/2026): Unidade e Centro recortam o quadro; Classificação e Tempo de Empresa, só o que se conta", () => {
    const competencias = [
      { ano: 2026, mes: 11 },
      { ano: 2026, mes: 12 },
    ];
    const item = (centroCustoId: string, unidadeId: string) => ({ centroCustoId, vinculo: "CLT" as const, unidadeId });
    const carga = { ano: 2026, mes: 11, itens: [item("A", "U1"), item("A", "U1"), item("A", "U1"), item("B", "U2"), item("B", "U2")] };
    const mov = (centroCustoId: string, unidadeId: string, contagem: "POSITIVA" | "NEGATIVA", extra: Partial<MovimentoDoPainel> = {}): MovimentoDoPainel => ({
      centroCustoId,
      unidadeId,
      vinculo: "CLT",
      contagem,
      status: "APROVADA",
      tipo: contagem === "POSITIVA" ? "Admissão" : "Desligamento",
      classificacaoId: null,
      demissao: contagem === "NEGATIVA",
      tempoEmpresaMeses: null,
      ...extra,
    });
    const novembro = [
      mov("A", "U1", "POSITIVA", { classificacaoId: "C1" }),
      mov("B", "U2", "NEGATIVA", { tempoEmpresaMeses: 5 }),
      mov("A", "U1", "NEGATIVA", { tempoEmpresaMeses: 30, classificacaoId: "C2" }),
      mov("A", "U1", "POSITIVA", { status: "PENDENTE" }),
    ];
    const movimentos = (c: { mes: number }) => (c.mes === 11 ? novembro : []);
    const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    const resumo = (f: Partial<typeof SEM_FILTROS>) =>
      quadrosDoPainel(competencias, carga, movimentos, { ...SEM_FILTROS, ...f }).map((q) => [total(q.inicial), total(q.final), q.positivas, q.negativas]);
    assert.deepEqual(resumo({}), [[5, 4, 1, 2], [4, 4, 0, 0]]);
    assert.deepEqual(resumo({ unidades: ["U1"] }), [[3, 3, 1, 1], [3, 3, 0, 0]]);
    assert.deepEqual(resumo({ centros: ["B"] }), [[2, 1, 0, 1], [1, 1, 0, 0]]);
    // A classificação e o tempo não mudam o quadro, só o que se conta (o tempo, só nos desligamentos).
    assert.deepEqual(resumo({ classificacoes: ["C1"] }), [[5, 4, 1, 0], [4, 4, 0, 0]]);
    assert.deepEqual(resumo({ tempoMaximo: 12 }), [[5, 4, 1, 1], [4, 4, 0, 0]]);
    assert.deepEqual(resumo({ tempoMinimo: 12 }), [[5, 4, 1, 1], [4, 4, 0, 0]]);
    assert.deepEqual(resumo({ tempoMinimo: 6, tempoMaximo: 24 }), [[5, 4, 1, 0], [4, 4, 0, 0]]);
    assert.deepEqual(quadrosDoPainel(competencias, carga, movimentos, { ...SEM_FILTROS, tempoMaximo: 12 })[0].porTipo, { Admissão: 1, Desligamento: 1 });
    assert.equal(temFiltro(SEM_FILTROS), false);
    // A unidade de uma movimentação: a mais comum do Lançamento Inicial no centro e no cargo, depois só no centro, depois a do cadastro.
    const carga2 = [
      { centroCustoId: "A", funcaoId: "F1", unidadeNegocioId: "U1" },
      { centroCustoId: "A", funcaoId: "F2", unidadeNegocioId: "U2" },
      { centroCustoId: "A", funcaoId: "F2", unidadeNegocioId: "U2" },
    ];
    const unidade = unidadesDoQuadro(carga2, new Map([["A", "U9"], ["B", "U3"], ["C", null]]));
    assert.deepEqual([unidade("A", "F1"), unidade("A", "F3"), unidade("A"), unidade("B", "F1"), unidade("C"), unidade("D")], ["U1", "U2", "U2", "U3", null, null]);
    assert.equal(temFiltro({ ...SEM_FILTROS, tempoMinimo: 0 }), true);
  });

  it("a Matrícula do Lançamento Inicial (08/12/2026): a coluna opcional, um número inteiro", () => {
    const arquivo = gerarXlsx([aba("QL", [["Unidade", "Tipo", "MATRICULA", "Cargo", "Centro de Custo"], ["Matriz", "CLT", 12345, "Soldador", "1.11.00000001"]])]);
    assert.equal(lerPlanilha(arquivo, "lancamento-inicial").itens[0].valores.matricula, "12345");
    assert.equal(matriculaDoTexto("12345"), 12345);
    assert.equal(matriculaDoTexto(" 00042 "), 42);
    assert.equal(matriculaDoTexto("12345.0"), 12345);
    assert.equal(matriculaDoTexto(678), 678);
    assert.equal(matriculaDoTexto(""), null);
    assert.equal(matriculaDoTexto(null), null);
    for (const errada of ["12.345", "A123", "-5", "0", "1,5", 1.5, "99999999999"]) assert.equal(matriculaDoTexto(errada), undefined, String(errada));
  });

  it("o quadro: o Lançamento Inicial no mês dele, só as aprovadas contam, e o final passa ao mês seguinte", () => {
    const carga = { ano: 2026, mes: 11, itens: [...Array(10)].map((_, i) => ({ centroCustoId: i < 6 ? "A" : "B", vinculo: (i < 8 ? "CLT" : "PJ") as "CLT" | "PJ" })) };
    const mov = (centroCustoId: string, contagem: "POSITIVA" | "NEGATIVA" | "NULA", status = "APROVADA", tipo = contagem === "POSITIVA" ? "Admissão" : contagem === "NEGATIVA" ? "Desligamento" : "Abertura de Vaga") => ({
      centroCustoId,
      vinculo: "CLT" as const,
      contagem,
      status,
      tipo,
    });
    const movimentos = (c: { mes: number }) =>
      c.mes === 11
        ? [mov("A", "POSITIVA"), mov("A", "POSITIVA", "PENDENTE"), mov("B", "NEGATIVA"), mov("B", "NULA"), mov("A", "POSITIVA", "REPROVADA")]
        : [mov("A", "NEGATIVA"), mov("A", "NEGATIVA")];
    const [nov, dez] = calcularQuadros([{ ano: 2026, mes: 12 }, { ano: 2026, mes: 11 }], carga, movimentos);
    assert.equal(nov.mes, 11);
    const i11 = indicadoresDoMes(nov);
    // 10 + 1 admissão − 1 desligamento; a pendente, a reprovada e a vaga não mudam o quadro.
    assert.equal(i11.quadroDeLotacao, 10);
    assert.equal(i11.contratacoes, 1);
    assert.equal(i11.turnover, (1 + 1) / 2 / 10);
    assert.deepEqual(nov.porTipo, { Admissão: 1, Desligamento: 1, "Abertura de Vaga": 1 });
    assert.equal(nov.final.get("A|CLT"), 7);
    // Dezembro parte do final de novembro.
    const i12 = indicadoresDoMes(dez);
    assert.equal(i12.quadroDeLotacao, 8);
    assert.equal(i12.contratacoes, 0);
    assert.equal(i12.turnover, 2 / 2 / 8);
    // O Lançamento Inicial de um mês antes da primeira competência (10/12/2026: o de 10/2026 com o quadro só em 11/2026) é o início
    // dela; com a competência do mês dele aberta, vale nela, como sempre.
    const deOutubro = { ...carga, mes: 10 };
    const [soNov] = calcularQuadros([{ ano: 2026, mes: 11 }], deOutubro, movimentos);
    assert.deepEqual([indicadoresDoMes({ ...soNov, final: soNov.inicial }).quadroDeLotacao, indicadoresDoMes(soNov).quadroDeLotacao], [10, 10]);
    const [out, nov2] = calcularQuadros([{ ano: 2026, mes: 10 }, { ano: 2026, mes: 11 }], deOutubro, (c) => (c.mes === 10 ? [] : movimentos(c)));
    assert.deepEqual([indicadoresDoMes(out).quadroDeLotacao, indicadoresDoMes(nov2).quadroDeLotacao], [10, 10]);
    // Antes do Lançamento Inicial, sem base.
    const [set] = calcularQuadros([{ ano: 2026, mes: 9 }], deOutubro, () => []);
    assert.equal(indicadoresDoMes(set).quadroDeLotacao, 0);
  });

  it("a Atualização (10/12/2026): troca a linha do colaborador sem ser entrada nem saída; no Painel filtrado, só a metade do recorte", () => {
    const carga = { ano: 2026, mes: 11, itens: [...Array(4)].map((_, i) => ({ centroCustoId: i < 3 ? "A" : "B", vinculo: "CLT" as const })) };
    // De A (CLT) para B (PJ), aprovada; e uma pendente, que não conta.
    const atualizacao = (status: string) => ({
      centroCustoId: "B",
      vinculo: "PJ" as const,
      contagem: "NULA" as const,
      status,
      tipo: "Atualização",
      atualizacao: trocaDeLinha({ centroCustoAnteriorId: "A", vinculoAnterior: "CLT", funcaoAnteriorId: "F1" }),
    });
    const [nov] = calcularQuadros([{ ano: 2026, mes: 11 }], carga, () => [atualizacao("APROVADA"), atualizacao("PENDENTE")]);
    assert.deepEqual(Object.fromEntries(nov.final), { "A|CLT": 2, "B|CLT": 1, "B|PJ": 1 });
    assert.deepEqual([nov.positivas, nov.negativas, nov.porTipo], [0, 0, { Atualização: 1 }]);
    assert.deepEqual(indicadoresDoMes(nov).turnover, 0);
    // Sem os anteriores, não é Atualização (as outras movimentações seguem a contagem).
    assert.equal(trocaDeLinha({ centroCustoAnteriorId: null, vinculoAnterior: null, funcaoAnteriorId: null }), undefined);
    // O Painel com o recorte: no centro A, só a saída; no B, só a entrada; nos dois, a troca inteira (o total não muda).
    const cargaDoPainel = { ...carga, itens: carga.itens.map((i) => ({ ...i, unidadeId: "U1" })) };
    const mov: MovimentoDoPainel = { ...atualizacao("APROVADA"), unidadeId: "U1", unidadeAnteriorId: "U1", classificacaoId: null, demissao: false, tempoEmpresaMeses: null };
    const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    const resumo = (centros: string[]) => {
      const [q] = quadrosDoPainel([{ ano: 2026, mes: 11 }], cargaDoPainel, () => [mov], { ...SEM_FILTROS, centros });
      return [total(q.inicial), total(q.final), q.positivas, q.negativas];
    };
    assert.deepEqual(resumo(["A"]), [3, 2, 0, 0]);
    assert.deepEqual(resumo(["B"]), [1, 2, 0, 0]);
    assert.deepEqual(resumo(["A", "B"]), [4, 4, 0, 0]);
    assert.deepEqual(resumo(["C"]), [0, 0, 0, 0]);
  });

  it("o Quadro de Lotação vigente por colaborador (10/12/2026): o Lançamento Inicial com as movimentações aprovadas que têm a matrícula", () => {
    const pessoa = (matricula: number | null, centroCustoId: string, funcaoId = "F1") => ({ matricula, unidadeNegocioId: "U1", vinculo: "CLT" as const, funcaoId, centroCustoId });
    const carga = [pessoa(1, "A"), pessoa(2, "A"), pessoa(null, "B"), pessoa(3, "B")];
    const mov = (matricula: number | null, natureza: "ADMISSAO" | "DEMISSAO" | "ATUALIZACAO" | null, centroCustoId: string, status = "APROVADA", funcaoId = "F1") => ({
      matricula,
      natureza,
      status,
      centroCustoId,
      vinculo: "CLT" as const,
      funcaoId,
    });
    const vigentes = colaboradoresVigentes(
      carga,
      [
        mov(4, "ADMISSAO", "C"), // entra, com a unidade do centro novo
        mov(1, "DEMISSAO", "A"), // sai
        mov(2, "ATUALIZACAO", "B", "APROVADA", "F2"), // muda de centro e de cargo
        mov(3, "DEMISSAO", "B", "PENDENTE"), // pendente: fica
        mov(null, "ADMISSAO", "C"), // sem matrícula (a vaga): ninguém
        mov(5, null, "C"), // tipo sem o Tipo de Movimentação: ninguém
        mov(9, "ATUALIZACAO", "C"), // matrícula fora do quadro: nada
      ],
      (centro) => (centro === "C" ? "U2" : "U1"),
    );
    assert.deepEqual(
      vigentes.map((v) => [v.matricula, v.centroCustoId, v.funcaoId, v.unidadeNegocioId]),
      [
        [null, "B", "F1", "U1"],
        [2, "B", "F2", "U1"],
        [3, "B", "F1", "U1"],
        [4, "C", "F1", "U2"],
      ],
    );
  });

  it("a Metodologia: o Valor Registrado, o Quadro de Lotação por departamento ou centro e os Movimentos do QL do mês", () => {
    assert.deepEqual(lerItem("QL|TOTAL"), { tipo: "QL", chave: "DEP|TOTAL|GERAL" });
    assert.deepEqual(lerItem("QL|DEP|PRODUCAO_MATRIZ|DIRETA"), { tipo: "QL", chave: "DEP|PRODUCAO_MATRIZ|DIRETA" });
    assert.deepEqual(lerItem("QL|CC|1.01.00000001"), { tipo: "QL", chave: "CC|1.01.00000001" });
    assert.deepEqual(lerItem("MQL|#POSITIVA"), { tipo: "MQL", nome: "#POSITIVA" });
    assert.deepEqual(lerItem("REGISTRADO"), { tipo: "REGISTRADO" });
    assert.throws(() => lerItem("QL|DEP|FINANCEIRO|GERAL"));
    assert.throws(() => lerItem("QL|DEP|SERVICOS|OUTRA"));
    const dados = {
      dre: () => 0,
      volume: () => 0,
      importado: (n: string) => (n === "Turnover" ? 0.05 : null),
      quadro: (k: string) => (k === "DEP|TOTAL|GERAL" ? 40 : k === "DEP|PRODUCAO_MATRIZ|DIRETA" ? 12 : k === "CC|1.01" ? 3 : 0),
      movimentosQL: (t: string) => (t === "#POSITIVA" ? 3 : t === "#NEGATIVA" ? 1 : t === "Admissão" ? 2 : 0),
    };
    const linha = { grupo: "Administrativo", numero: "", sentido: "↓", unidade: "%", descricao: null, peso: null };
    // O Valor Registrado e a Metodologia vazia: o mesmo que o antigo [IND|Turnover].
    const registrado = montarIndicador({ ...linha, nome: "Turnover", formula: "[REGISTRADO]", modo: "SOMA" });
    const vazio = montarIndicador({ ...linha, nome: "Turnover", formula: null, modo: "SOMA" });
    const antigo = montarIndicador({ ...linha, nome: "Turnover", formula: "[IND|Turnover]", modo: "SOMA" });
    assert.equal(registrado.calculo(dados).valor, 0.05);
    assert.equal(vazio.calculo(dados).valor, 0.05);
    assert.equal(antigo.calculo(dados).valor, 0.05);
    assert.equal(formulaEfetiva({ nome: "X", formula: "  ", modo: "SISTEMA" }), null);
    // O Turnover e as contratações pelos Movimentos do QL.
    const turnover = montarIndicador({ ...linha, nome: "Turnover QL", formula: "([MQL|#POSITIVA] + [MQL|#NEGATIVA]) / 2 / [QL|DEP|TOTAL|GERAL]", modo: "ULTIMO" });
    assert.equal(turnover.calculo(dados).valor, 4 / 2 / 40);
    assert.equal(montarIndicador({ ...linha, nome: "Contratações", formula: "[MQL|#POSITIVA]", modo: "SOMA" }).calculo(dados).valor, 3);
    assert.equal(montarIndicador({ ...linha, nome: "MO Direta Matriz", formula: "[QL|DEP|PRODUCAO_MATRIZ|DIRETA]", modo: "ULTIMO" }).calculo(dados).valor, 12);
    assert.equal(montarIndicador({ ...linha, nome: "Centro", formula: "[QL|CC|1.01]", modo: "ULTIMO" }).calculo(dados).valor, 3);
  });

  it("os departamentos do Quadro de Lotação pelo grupo de centros, como nos cenários", () => {
    assert.deepEqual(departamentosDoGrupo({ grupoDRE: "CPP", balde: "FILIAL", unidade: 1 }), ["PRODUCAO_FILIAL", "PRODUCAO_GERAL"]);
    assert.deepEqual(departamentosDoGrupo({ grupoDRE: "CPP", balde: "UNIDADE", unidade: 2 }), ["PRODUCAO_FILIAL", "PRODUCAO_GERAL"]);
    assert.deepEqual(departamentosDoGrupo({ grupoDRE: "CPP", balde: "PRODUCAO", unidade: 1 }), ["PRODUCAO_MATRIZ", "PRODUCAO_GERAL"]);
    assert.deepEqual(departamentosDoGrupo({ grupoDRE: "CSM", balde: null, unidade: 1 }), ["SERVICOS"]);
    assert.deepEqual(departamentosDoGrupo({ grupoDRE: "DA", balde: null, unidade: 1 }), ["ADMINISTRATIVO"]);
  });

  it("os nomes da planilha batem com os cadastros sem diferença de acento, maiúsculas e espaços", () => {
    assert.equal(chaveDoNome("  Analista   Contábil "), chaveDoNome("ANALISTA CONTABIL"));
    assert.notEqual(chaveDoNome("Júnior"), chaveDoNome("Pleno"));
  });
});

describe("Gestão de Colaboradores: as funções e os tipos (16/11/2026: sem as senioridades)", () => {
  it("a planilha com várias abas: vale a que tem mais das colunas esperadas; as linhas só com 0 ficam de fora", () => {
    const arquivo = gerarXlsx([
      // A aba dos colaboradores tem Função e Descrição; a das funções, as quatro colunas.
      aba("QL (Corrigido)", [["Unidade", "CLT/PJ", "Função", "Descrição"], ["Filial", "CLT", "Conferente", "Conferente"], ["Filial", "CLT", "Conferente", "Conferente"]]),
      aba("Carga Inicial das Funções", [
        ["Função", "Descrição", "Competências", "Atividades"],
        ["Conferente", "Conferente", "<Descrever>", "<Descrever>"],
        ["Operador de Ponte", "Opera a ponte rolante", "<Descrever>", "<Descrever>"],
        [0, 0, 0, 0],
      ]),
    ]);
    const { aba: lida, itens } = lerPlanilha(arquivo, "funcoes");
    assert.equal(lida, "Carga Inicial das Funções");
    assert.deepEqual(
      itens.map((i) => [i.linha, i.valores.funcao]),
      [
        [2, "Conferente"],
        [3, "Operador de Ponte"],
      ],
    );
  });

  it("o Tipo pelo texto da planilha: CLT, PJ, Aprendiz e Estagiário, sem diferença de maiúsculas e acentos", () => {
    assert.equal(tipoDoTexto(" clt "), "CLT");
    assert.equal(tipoDoTexto("pj"), "PJ");
    assert.equal(tipoDoTexto("APRENDIZ"), "APRENDIZ");
    assert.equal(tipoDoTexto("Estagiário"), "ESTAGIARIO");
    assert.equal(tipoDoTexto("estagiario"), "ESTAGIARIO");
    assert.equal(tipoDoTexto("Júnior"), null);
    assert.equal(tipoDoTexto(""), null);
    assert.deepEqual(Object.values(ROTULO_DO_TIPO), ["CLT", "PJ", "Aprendiz", "Estagiário"]);
  });

  it("o quadro conta os quatro tipos em separado, no mesmo centro", () => {
    const tipos = ["CLT", "CLT", "APRENDIZ", "ESTAGIARIO", "PJ"] as const;
    const carga = { ano: 2026, mes: 11, itens: tipos.map((vinculo) => ({ centroCustoId: "A", vinculo })) };
    const [nov] = calcularQuadros([{ ano: 2026, mes: 11 }], carga, () => [{ centroCustoId: "A", vinculo: "APRENDIZ", contagem: "POSITIVA", status: "APROVADA", tipo: "Admissão" }]);
    assert.deepEqual(Object.fromEntries(nov.final), { "A|CLT": 2, "A|APRENDIZ": 2, "A|ESTAGIARIO": 1, "A|PJ": 1 });
    assert.equal(indicadoresDoMes(nov).quadroDeLotacao, 6);
  });
});

describe("O Exportar dos Cargos (07/12/2026): o Excel volta pelo Importar", () => {
  const cargo = (nome: string, extra: Record<string, unknown> = {}): CargoExportado => ({
    id: nome,
    nome,
    ativo: true,
    revisao: 0,
    dataElaboracao: new Date("2026-12-07T00:00:00Z"),
    superiorImediato: null,
    ...extra,
  });
  const completo = cargo("Analista Contábil", {
    cbo: "2522-10",
    superiorImediato: { nome: "Coordenador Contábil" },
    revisao: 3,
    descricao: "Fecha o mês",
    missao: "Garantir o fechamento\nno prazo",
    competencias: "▪ Conciliar as contas\n▪ Fechar o mês\ncontinuação",
    atividades: "Lançamentos",
    ...Object.fromEntries(CAMPOS_DA_MATRIZ.map((m, k) => [m.nome, `${m.rotulo} ${k}${m.tamanho === "curto" ? "" : "\nsegunda linha"}`])),
    competenciasComportamentais: "▪ Ética",
    ativo: false,
  });

  it("as colunas do arquivo são as do Importar, com os valores como se gravam", () => {
    const aba = abaDosCargos([completo, cargo("Coordenador Contábil")], "teste");
    const { itens, presentes } = lerPlanilha(gerarXlsx([aba], "teste"), "funcoes");
    // Todas as colunas que se importam (a Data e a Revisão, do sistema, não).
    assert.deepEqual([...presentes].sort(), COLUNAS_DOS_CARGOS.filter((c) => c.importa).map((c) => c.chave).sort());
    assert.equal(itens.length, 2);
    const v = itens[0].valores;
    assert.equal(v.funcao, "Analista Contábil");
    assert.equal(v.superior, "Coordenador Contábil");
    assert.equal(v.ativo, "Não");
    assert.equal(ativoDaPlanilha(v.ativo), false);
    assert.equal(ativoDaPlanilha(itens[1].valores.ativo), true);
    // Os textos de várias linhas voltam iguais; os marcadores, também (a linha sem marcador ganha um).
    assert.equal(v.missao.replace(/\r\n?/g, "\n"), "Garantir o fechamento\nno prazo");
    for (const m of CAMPOS_DA_MATRIZ) assert.equal(v[m.nome].replace(/\r\n?/g, "\n"), String(completo[m.nome]));
    assert.equal(paragrafosComMarcador(v.competencias), "▪ Conciliar as contas\n▪ Fechar o mês\n▪ continuação");
    assert.equal(paragrafosComMarcador(v.competenciasComportamentais), "▪ Ética");
    // A Data e a Revisão estão no arquivo, como o sistema as mostra.
    const rotulos = aba.linhas[4].map((c) => c.valor);
    assert.deepEqual([aba.linhas[5][rotulos.indexOf("Data de Elaboração / Revisão")].valor, aba.linhas[5][rotulos.indexOf("Revisão")].valor], ["07/12/2026", "03"]);
  });

  it("o PDF: uma ficha por cargo, com as quebras de linha", () => {
    const pdf = new TextDecoder().decode(pdfDosCargos([completo, cargo("Coordenador Contábil")], "teste").slice(0, 8));
    assert.ok(pdf.startsWith("%PDF"));
    assert.deepEqual(quebrar("um dois três", "normal", 9, largura("um dois", "normal", 9) + 1), ["um dois", "três"]);
    assert.deepEqual(quebrar("a\n\nb", "normal", 9, 100), ["a", "", "b"]);
  });
});
