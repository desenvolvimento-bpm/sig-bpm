import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerAba } from "../src/lib/xlsx.js";
import { gerarXlsx, type AbaEscrita } from "../src/lib/xlsxEscrita.js";
import { analisarArquivo, type Competencia, type FontesAnalise } from "../src/services/importacoes/analiseArquivo.js";
import { recusasQueEntramPeloCadastro, textoDasRecusas } from "../src/services/importacoes/recusasQueAgoraEntram.js";

const aba = (nome: string, linhas: Array<Array<string | number | null>>): AbaEscrita => ({
  nome,
  larguras: linhas[0]?.map(() => 12) ?? [12],
  linhas: linhas.map((l) => l.map((valor) => ({ valor }))),
});

// Datas como serial do Excel: 46054 = 01/02/2026, 46082 = 01/03/2026, 46113 = 01/04/2026, 46235 = 01/08/2026.
const arquivo = gerarXlsx([
  aba("Resumo", [["qualquer coisa"]]),
  aba("Acompanhamentos", [
    ["PERÍODO", "PROJETO", "OBRA", "ETAPA", "DIAS DE ACOMP."],
    [46054, "G1", "OBRA 1", "MONTAGEM", 1],
    [46082, "G1", "OBRA 1", "MONTAGEM", 2],
    [46113, "G1", "OBRA 1", "MONTAGEM", 4],
    [46235, "G1", "OBRA 1", "MONTAGEM", 3],
  ]),
  aba("Medições", [["SEM", "AS", "COLUNAS"]]),
  aba("Estoque (2025)", [
    ["OBRA", "LINHA", "VOLUME (M³)", "TOTAL FISCAL (R$)"],
    ["OBRA 1", "ESTRUTURA", 10, 15000],
  ]),
]);
const linhasDoArquivo = lerAba(arquivo, () => "Acompanhamentos").linhas;

// O ano de 2026 até agosto: fevereiro fechado, os demais em conferência.
const meses: Competencia[] = Array.from({ length: 8 }, (_, i) => ({ id: `c${i + 1}`, ano: 2026, mes: i + 1, status: i === 1 ? "FECHADA" : "EM_CONFERENCIA" }));
const agosto = meses[7];
const fontes: FontesAnalise = {
  doAno: async (o) => meses.filter((c) => c.mes <= o.mes),
  primeira: async () => meses[0],
  // Em vigor: abril igual ao arquivo; os demais meses, outro conteúdo (ou nada).
  assinaturaEmVigor: async (_tipo, c, ler) => (c.mes === 4 ? (ler(linhasDoArquivo, c.ano, c.mes)?.assinatura ?? null) : "outro"),
};
const todos = () => true;

describe("importação em lote: prévia das abas, mês a mês", () => {
  it("associa as abas pelo nome e decide cada mês pelo conteúdo em vigor", async () => {
    const r = await analisarArquivo(arquivo, agosto, todos, fontes);
    const acomp = r.abas.find((a) => a.aba === "Acompanhamentos")!;
    assert.equal(acomp.tipo, "ACOMPANHAMENTO");
    assert.equal(acomp.situacao, "ANALISADA");
    const acao = Object.fromEntries(acomp.meses.map((m) => [m.anoMes, m.acao]));
    assert.deepEqual(acao, {
      "2026-02": "FECHADA", // anterior já fechado: só avisa
      "2026-03": "IMPORTAR", // anterior aberto, diferente: importa
      "2026-04": "SEM_MUDANCA", // igual ao em vigor
      "2026-08": "IMPORTAR", // o mês do envio
    });
    assert.equal(acomp.meses.find((m) => m.anoMes === "2026-08")?.atual, true);
    // Aba com o nome certo e as colunas erradas: inválida, com o motivo.
    assert.equal(r.abas.find((a) => a.aba === "Medições")?.situacao, "INVALIDA");
    // O saldo inicial vai sempre para o primeiro mês da ferramenta, de qualquer mês do envio.
    const inicial = r.abas.find((a) => a.aba === "Estoque (2025)")!;
    assert.equal(inicial.tipo, "ESTOQUE_INICIAL");
    assert.deepEqual(
      inicial.meses.map((m) => [m.anoMes, m.acao, m.atual]),
      [["2026-01", "IMPORTAR", false]],
    );
    assert.deepEqual(r.outras, ["Resumo"]);
  });

  it("em competência fechada, só o balancete; respeita o recorte por setor", async () => {
    const fechada = await analisarArquivo(arquivo, { ...agosto, status: "FECHADA" }, todos, fontes);
    assert.equal(fechada.abas.find((a) => a.aba === "Acompanhamentos")?.situacao, "IGNORADA");
    const recorte = await analisarArquivo(arquivo, agosto, (tipo) => tipo !== "ACOMPANHAMENTO", fontes);
    assert.equal(recorte.abas.find((a) => a.aba === "Acompanhamentos")?.situacao, "IGNORADA");
  });

  it("um tipo só (o Importar da linha): só a aba dele, a pasta de uma aba só de qualquer nome, e recusa sem a aba", async () => {
    const so = await analisarArquivo(arquivo, agosto, todos, fontes, "ACOMPANHAMENTO");
    assert.deepEqual(
      so.abas.map((a) => a.tipo),
      ["ACOMPANHAMENTO"],
    );
    assert.deepEqual(so.outras, []);
    assert.equal(so.abas[0].meses.find((m) => m.anoMes === "2026-03")?.acao, "IMPORTAR");

    const umaAba = gerarXlsx([aba("Planilha1", [["PERÍODO", "PROJETO", "OBRA", "ETAPA", "DIAS DE ACOMP."], [46235, "G1", "OBRA 1", "MONTAGEM", 3]])]);
    const r = await analisarArquivo(umaAba, agosto, todos, fontes, "ACOMPANHAMENTO");
    assert.equal(r.abas[0].aba, "Planilha1");
    assert.equal(r.abas[0].situacao, "ANALISADA");

    await assert.rejects(analisarArquivo(arquivo, agosto, todos, fontes, "MONTAGEM"), /não tem a aba Montagem \(Resumo\)/);
  });
});

// As linhas recusadas do Cubo Contábil em vigor que agora entram (16/12/2026: a conta 968991 de 11/2026, cadastrada depois da importação).
describe("importação em lote: linhas recusadas que agora entram", () => {
  const depreciacao = { reduzido: "968991", descricao: "DEPRECIACAO DE EQUIPTOS DE INFORMATICA", linhas: 1, valor: 108.31 };

  it("o mês sem mudança volta a importar, com o aviso; o fechado e o diferente ficam como estão", async () => {
    const comRecusas: FontesAnalise = {
      ...fontes,
      // Fevereiro (fechado, diferente) e abril (aberto, igual ao em vigor) com a recusa que agora entra.
      recusasQueAgoraEntram: async (_tipo, c) => (c.mes === 2 || c.mes === 4 ? { linhas: 1, valor: 108.31, contas: [depreciacao] } : null),
    };
    const r = await analisarArquivo(arquivo, agosto, todos, comRecusas);
    const meses = r.abas.find((a) => a.aba === "Acompanhamentos")!.meses;
    const abril = meses.find((m) => m.anoMes === "2026-04")!;
    assert.equal(abril.acao, "IMPORTAR");
    assert.deepEqual(abril.avisos, [
      "1 linha recusada no Cubo Contábil em vigor agora entra (R$ 108,31): a conta 968991 (DEPRECIACAO DE EQUIPTOS DE INFORMATICA) já está cadastrada.",
    ]);
    assert.equal(meses.find((m) => m.anoMes === "2026-02")?.acao, "FECHADA");
    assert.deepEqual(meses.find((m) => m.anoMes === "2026-02")?.avisos, []);
    // Sem a fonte (ou sem recusas), abril continua sem mudança.
    const sem = await analisarArquivo(arquivo, agosto, todos, fontes);
    assert.equal(sem.abas.find((a) => a.aba === "Acompanhamentos")!.meses.find((m) => m.anoMes === "2026-04")?.acao, "SEM_MUDANCA");
  });

  it("só as recusas por conta sem cadastro cuja conta está no cadastro de agora", () => {
    const recusas = [
      { linha: 10, codigo: "CONTA_NAO_CADASTRADA", reduzido: "968991", valor: "108.31" },
      { linha: 11, codigo: "CONTA_NAO_CADASTRADA", reduzido: "968991", valor: "-8.31" },
      { linha: 12, codigo: "CONTA_NAO_CADASTRADA", reduzido: "999999", valor: "50.00" }, // ainda fora do cadastro
      { linha: 13, codigo: "VALOR_INVALIDO", reduzido: "968990", valor: "1.00" }, // recusa do próprio arquivo
    ];
    const cadastradas = new Map([
      ["968991", "DEPRECIACAO DE EQUIPTOS DE INFORMATICA"],
      ["968990", "DEPRECIACOES E AMORTIZACOES"],
    ]);
    assert.deepEqual(recusasQueEntramPeloCadastro(recusas, cadastradas), {
      linhas: 2,
      valor: 100,
      contas: [{ reduzido: "968991", descricao: "DEPRECIACAO DE EQUIPTOS DE INFORMATICA", linhas: 2, valor: 100 }],
    });
    assert.equal(recusasQueEntramPeloCadastro(recusas, new Map()), null);
    assert.equal(recusasQueEntramPeloCadastro(null, cadastradas), null);
  });

  it("os textos da prévia, da competência fechada e da apuração", () => {
    const duas = { linhas: 3, valor: 1234.5, contas: [depreciacao, { reduzido: "968992", descricao: "OUTRA", linhas: 2, valor: 1126.19 }] };
    assert.equal(
      textoDasRecusas(duas, "previaFechada"),
      "3 linhas recusadas no Cubo Contábil em vigor agora entram (R$ 1.234,50): as contas 968991 (DEPRECIACAO DE EQUIPTOS DE INFORMATICA) e 968992 (OUTRA) já estão cadastradas. Reabra a competência para importá-las.",
    );
    assert.equal(
      textoDasRecusas({ linhas: 1, valor: 108.31, contas: [depreciacao] }, "apuracao"),
      "O Cubo Contábil em vigor tem 1 linha recusada (R$ 108,31) da conta 968991 (DEPRECIACAO DE EQUIPTOS DE INFORMATICA), que já está cadastrada: ela não está nos resultados. Importe o Cubo Contábil de novo (Importações) e reapure.",
    );
  });
});
