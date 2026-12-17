import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarRetrato, type Competencia, type FontesAnalise } from "../src/services/importacoes/analiseArquivo.js";
import { FONTES_RM, lerBalanceteDoRm, lerDocumentosDoRm, lerEstoqueDoRm, lerListaDoRm, linhasDoResultado } from "../src/services/importacoes/rm/fontesRm.js";
import { ehRetratoDoRm, gravarRetrato, lerRetrato, type RetratoDoRm } from "../src/services/importacoes/rm/retratoDoRm.js";

/** O NewDataSet da sentença, como o RM devolve (a coluna vazia não vem). */
const dataSet = (...linhas: Array<Record<string, string>>) =>
  `<NewDataSet>${linhas.map((l) => `<Resultado>${Object.entries(l).map(([k, v]) => `<${k}>${v}</${k}>`).join("")}</Resultado>`).join("")}</NewDataSet>`;

describe("importação do TOTVS RM: as linhas do RM direto nos registros do SIG", () => {
  it("lê o NewDataSet: uma linha por Resultado, os textos decodificados e a coluna vazia ausente", () => {
    const linhas = linhasDoResultado(dataSet({ IDENTIFICADOR: "1", FANTASIA: "A &amp; B &lt;LTDA&gt; " }, { IDENTIFICADOR: "2" }));
    assert.deepEqual(linhas, [{ IDENTIFICADOR: "1", FANTASIA: "A & B <LTDA>" }, { IDENTIFICADOR: "2" }]);
  });

  it("o que fica fora: os tipos de movimento que a planilha não usava e, no balancete, o que não é resultado do mês", () => {
    const req = FONTES_RM.REQUISICOES.foraDaImportacao!;
    assert.equal(req({ TIPO_MOV: "1.1.02" }, "01/11/2026"), null);
    assert.equal(req({ TIPO_MOV: "1.1.16", NM_TIPO_MOV: "Complementar Plannix" }, "01/11/2026"), "1.1.16 Complementar Plannix");
    assert.equal(FONTES_RM.NOTAS_FISCAIS.foraDaImportacao!({ TIPO_MOV: "4.1.05", NM_TIPO_MOV: "Entrada de PA - Plannix" }, "01/11/2026"), "4.1.05 Entrada de PA - Plannix");
    assert.equal(FONTES_RM.DEVOLUCAO.foraDaImportacao, undefined);
    const bal = FONTES_RM.BALANCETE.foraDaImportacao!;
    const base = { COMP: "11/2026", SUB_COD_CONTA_4: "3.02", VALOR: "5" };
    assert.equal(bal(base, "01/11/2026"), null);
    assert.equal(bal({ ...base, SUB_COD_CONTA_4: "1.01" }, "01/11/2026"), "Contas do grupo 1 (patrimoniais)");
    assert.equal(bal({ ...base, COMP: "10/2026" }, "01/11/2026"), "Lançamentos de outra competência (10/2026)");
    assert.equal(bal({ ...base, SUB_COD_CONTA_4: "" }, "01/11/2026"), "Linhas sem conta contábil");
  });

  it("requisições: os itens com os campos do RM; sem conta, a recusa da planilha", () => {
    const l = lerDocumentosDoRm("REQUISICOES", [
      { IDENTIFICADOR: "164457", TIPO_MOV: "1.1.02", NM_TIPO_MOV: "Baixa", DATA_BAIXA: "2026-11-03T00:00:00", FILIAL: "1", CENTRO_CUSTO: "1.17.00000050", NOME_CENTRO_CUSTO: "PORTICO 3", NAT_ORCAMENTARIA: "3.01.001", CONTA_CONTABIL: "36162", DESC_CONTA_CONTABIL: "ACESSORIOS", CD_PRODUTO: "01.02", DESCRICAO_ITEM: "PILHA", CONTA_ESTOQUE: "1123", QTD: "2", VLR_UNITARIO: "5.74", VLR_TOTAL: "11.48", PROJETO: "G3168", TAREFA: "001.004.03", NOME_TAREFA: "PILAR" },
      { IDENTIFICADOR: "164458", TIPO_MOV: "1.1.02", VLR_TOTAL: "5" },
    ]);
    assert.ok(l.ok);
    assert.equal(l.itens.length, 1);
    assert.deepEqual(l.rejeicoes.map((r) => [r.linha, r.codigo]), [[2, "SEM_CONTA"]]);
    const [i] = l.itens;
    assert.equal(i.identificador, "164457");
    assert.equal(i.contaContabil, "36162");
    assert.equal(i.filial, 1);
    assert.equal(i.nomeCentroCusto, "PORTICO 3");
    assert.equal(i.naturezaOrcamentaria, "3.01.001");
    assert.equal(i.tarefa, "001.004.03");
    assert.equal(i.descricaoConta, "ACESSORIOS");
    assert.equal(i.quantidade?.toFixed(2), "2.00");
    assert.equal(i.valorUnitario?.toFixed(2), "5.74");
    assert.equal(i.valorTotal.toFixed(2), "11.48");
    assert.equal(i.dataBaixa?.toISOString(), "2026-11-03T00:00:00.000Z");
  });

  it("notas fiscais: sem a CONTA_CONTABIL, a CONTA_DEBITO; o fornecedor, a NF e o centro", () => {
    const l = lerDocumentosDoRm("NOTAS_FISCAIS", [
      { IDENTIFICADOR: "149602", DATA_EMISSAO: "2026-09-30T00:00:00", DATA_SAIDA: "2026-09-30T00:00:00", NF: "000003101", CENTRO_CUSTO: "1.96.00000010", NOME_CENTRO_CUSTO: "MATERIAIS APLICADOS", FILIAL: "1", FANTASIA: "VERDINHO", CD_FORNECEDOR: "0000930", VLR_TOTAL: "2128.60", TIPO_MOV: "1.2.92", CONTA_DEBITO: "1101", CFOP: "1.352.01" },
      { IDENTIFICADOR: "149603", VLR_TOTAL: "10", TIPO_MOV: "1.2.19" },
    ]);
    assert.ok(l.ok);
    assert.deepEqual(l.itens.map((i) => [i.identificador, i.contaContabil, i.valorTotal.toFixed(2), i.numero, i.fornecedor, i.nomeCentroCusto, i.cfop]), [["149602", "1101", "2128.60", "000003101", "VERDINHO", "MATERIAIS APLICADOS", "1.352.01"]]);
    assert.equal(l.rejeicoes[0].codigo, "SEM_CONTA");
  });

  it("devoluções e saídas: as regras da planilha (linha, unidade, créditos), pelas mesmas funções", () => {
    const dev = lerListaDoRm(
      "DEVOLUCAO",
      [
        { DATA_EMISSAO: "2026-09-23T00:00:00", NF: "21495", PROJETO: "E928001", FILIAL: "2", DESCRICAO_ITEM: "ES35-10 - M9999", QTD: "1", VLR_TOTAL: "2318.20", TIPO_MOV: "1.2.18", ICMS_VLR: "278.18", PIS_VLR: "33.66", COFINS_VLR: "155.04" },
        // Filial 1: Estrutura (a regra da lista; as devoluções que a planilha marcava com "-" entram, decisão do Adão).
        { DATA_EMISSAO: "2026-09-21T00:00:00", NF: "49160", PROJETO: "G912402", FILIAL: "1", DESCRICAO_ITEM: "P-100 - G912402", QTD: "1", VLR_TOTAL: "6963.85", TIPO_MOV: "1.2.20" },
        // Sem projeto: fora (como na planilha).
        { DATA_EMISSAO: "2026-09-21T00:00:00", FILIAL: "2", DESCRICAO_ITEM: "ES30", QTD: "1", VLR_TOTAL: "10", TIPO_MOV: "1.2.18" },
      ],
      2026,
      9,
    );
    assert.ok(dev.ok);
    assert.equal(dev.registros.length, 2);
    assert.equal(dev.ignoradas.semEfeito, 1);
    const [estaca, estrutura] = dev.registros;
    assert.equal(estaca.linha?.codigo, "ESTACAS");
    assert.equal(estaca.unidade, 2);
    assert.equal((estaca.campos.creditos as { toFixed: (n: number) => string }).toFixed(2), "466.88");
    assert.equal(estrutura.linha?.codigo, "ESTRUTURA");
    assert.equal(estrutura.unidade, 1);
    // Obra global: créditos zero.
    assert.equal((estrutura.campos.creditos as { toFixed: (n: number) => string }).toFixed(2), "0.00");

    const sai = lerListaDoRm(
      "SAIDA",
      [
        { DATA_EMISSAO: "2026-09-06T00:00:00", NF: "46028", PROJETO: "E886402", FILIAL: "2", DESCRICAO_ITEM: "LUV-23 - LUVA METALICA", QTD: "15", VLR_TOTAL: "2205", TIPO_MOV: "2.2.02", ICMS_VLR: "264.6", PIS_VLR: "32.02", COFINS_VLR: "147.47" },
        { DATA_EMISSAO: "2026-09-08T00:00:00", NF: "46100", FILIAL: "1", DESCRICAO_ITEM: "SUCATA DE FERRO", QTD: "1000", VLR_TOTAL: "650", TIPO_MOV: "2.2.12" },
      ],
      2026,
      9,
    );
    assert.ok(sai.ok);
    assert.deepEqual(sai.registros.map((r) => [r.linha?.codigo, r.unidade, r.campos.movimento]), [["ESTACAS", 2, "2.2.02"], ["METALÚRGICA", 1, "2.2.12"]]);
  });

  it("balancete: um lançamento por movimento, centro, conta, cliente, emissão e histórico, com a soma; o que se anula fica fora", () => {
    const linha = (x: Record<string, string>) => ({ COMP: "11/2026", FILIAL: "1", COD_CUSTO: "1.98.00902104", C_CUSTO: "OBRA", SUB_COD_CONTA_4: "3.02", CONTA: "SEGUROS", CLI_FORN: "SEGURADORA", EMISSAO: "2026-11-30T00:00:00", HISTORICO: "SEGURO DA OBRA", ...x });
    const l = lerBalanceteDoRm([
      linha({ ID: "85443", REDUZIDO_CONTA: "45712", VALOR: "100.10" }),
      linha({ ID: "85443", REDUZIDO_CONTA: "45712", VALOR: "54.87" }),
      linha({ ID: "95547", REDUZIDO_CONTA: "3620", VALOR: "-20.00", COD_CUSTO: "1.11.00000001", C_CUSTO: "ESTRUTURA" }),
      linha({ ID: "90000", REDUZIDO_CONTA: "4943", VALOR: "10" }),
      linha({ ID: "90000", REDUZIDO_CONTA: "4943", VALOR: "-10" }),
      linha({ ID: "90001", REDUZIDO_CONTA: "", VALOR: "7" }),
    ]);
    assert.ok(l.ok);
    assert.equal(l.lancamentos.length, 2);
    assert.equal(l.ignoradas.semMovimento, 1);
    assert.deepEqual(l.rejeicoes.map((r) => r.codigo), ["CONTA_AUSENTE"]);
    assert.equal(l.somaArquivo.toFixed(2), "141.97");
    assert.equal(l.totalGeral, null);
    const seguro = l.lancamentos.find((x) => x.idMovimento === "85443")!;
    assert.equal(seguro.valorMovimento.toFixed(2), "154.97");
    assert.equal(seguro.reduzido, "45712");
    assert.equal(seguro.filial, 1);
    assert.equal(seguro.emissao?.toISOString(), "2026-11-30T00:00:00.000Z");
    assert.equal(seguro.historico, "SEGURO DA OBRA");
    assert.equal(seguro.cliForn, "SEGURADORA");
    assert.equal(seguro.nomeCentroCusto, "OBRA");
  });

  it("estoque: as peças acabadas por obra e linha (a família dá a linha), o volume e o custo do RM; as estacas no depósito", () => {
    const fora = FONTES_RM.ESTOQUE.foraDaImportacao!;
    assert.equal(fora({ CD_PRODUTO: "01.00000002.006.0000093", QTDE_SALDO_TOTAL: "5" }, "01/09/2026"), "Produtos que não são peças acabadas (o almoxarifado)");
    assert.equal(fora({ CD_PRODUTO: "03.00912402.001.0000009", QTDE_SALDO_TOTAL: "0" }, "01/09/2026"), "Peças sem saldo");
    assert.equal(fora({ CD_PRODUTO: "03.00000001.010.0000005", QTDE_SALDO_TOTAL: "3" }, "01/09/2026"), "Luvas metálicas (sem volume)");
    assert.equal(fora({ CD_PRODUTO: "03.00912402.099.0000001", QTDE_SALDO_TOTAL: "1" }, "01/09/2026"), "Peças da família 099 (sem linha)");
    assert.equal(fora({ CD_PRODUTO: "03.00912402.001.0000009", QTDE_SALDO_TOTAL: "2" }, "01/09/2026"), null);
    // A data de corte: o fim do mês; no saldo inicial, a véspera do primeiro mês.
    assert.deepEqual(FONTES_RM.ESTOQUE.parametros("01/09/2026", "30/09/2026", 1), { P_CODFILIAL: 0, P_DT_FIM: "30/09/2026" });
    assert.deepEqual(FONTES_RM.ESTOQUE_INICIAL.parametros("01/01/2026", "31/01/2026", 1), { P_CODFILIAL: 0, P_DT_FIM: "31/12/2025" });

    const saldos = lerEstoqueDoRm([
      { CD_PRODUTO: "03.00912402.001.0000009", PROJETO: "G912402", QTDE_SALDO_TOTAL: "2", VOLUME: "1,5", TOTAL_SALDO_TOTAL: "4000.10" },
      { CD_PRODUTO: "03.00912402.002.0000011", PROJETO: "G912402", QTDE_SALDO_TOTAL: "1", VOLUME: "0,75", TOTAL_SALDO_TOTAL: "1500" },
      { CD_PRODUTO: "03.00912402.006.0000115", PROJETO: "G912402", QTDE_SALDO_TOTAL: "3", VOLUME: "0,5", TOTAL_SALDO_TOTAL: "900" },
      // As estacas de qualquer obra ficam no depósito M9999.
      { CD_PRODUTO: "03.00862204.009.0000002", PROJETO: "E862204", QTDE_SALDO_TOTAL: "1", VOLUME: "1,225", TOTAL_SALDO_TOTAL: "2214.57" },
      { CD_PRODUTO: "03.00009999.009.0000007", PROJETO: "E974704", QTDE_SALDO_TOTAL: "28", VOLUME: "1,08", TOTAL_SALDO_TOTAL: "35454.92" },
    ]);
    assert.deepEqual(
      saldos.map((s) => [s.numero, s.projeto, s.linha, s.pecas, s.volume.toFixed(3), s.valor.toFixed(2)]),
      [
        [912402, "G912402", "ALVEOLARES", 3, "1.500", "900.00"],
        [9999, "M9999", "ESTACAS", 29, "31.465", "37669.49"],
        [912402, "G912402", "ESTRUTURA", 3, "3.750", "5500.10"],
      ],
    );
  });

  it("o retrato: JSON comprimido, reconhecido pelo início (e não como planilha), e lido de volta igual", () => {
    const retrato: RetratoDoRm = { formato: "SIG · TOTVS RM", versao: 1, competencia: "2026-11", buscadoEm: "2026-12-14T20:00:00.000Z", tipos: { DEVOLUCAO: { sentenca: "BPM.CONTR.005", linhas: [{ NF: "1" }], lidas: 1, fora: [] } } };
    const conteudo = gravarRetrato(retrato);
    assert.ok(ehRetratoDoRm(conteudo));
    assert.ok(!ehRetratoDoRm(Buffer.from("PK\u0003\u0004")));
    assert.deepEqual(lerRetrato(conteudo), retrato);
  });

  it("a prévia do retrato: só o mês buscado, o que importar, o igual ao em vigor e o recorte por setor", async () => {
    const meses: Competencia[] = Array.from({ length: 11 }, (_, i) => ({ id: `c${i + 1}`, ano: 2026, mes: i + 1, status: "EM_CONFERENCIA" }));
    const novembro = meses[10];
    const devolucao = { DATA_EMISSAO: "2026-11-23T00:00:00", NF: "1", PROJETO: "E1", FILIAL: "2", DESCRICAO_ITEM: "ES30", QTD: "1", VLR_TOTAL: "100", TIPO_MOV: "1.2.18" };
    const retrato: RetratoDoRm = {
      formato: "SIG · TOTVS RM",
      versao: 1,
      competencia: "2026-11",
      buscadoEm: "2026-12-14T20:00:00.000Z",
      tipos: {
        DEVOLUCAO: { sentenca: "BPM.CONTR.005", linhas: [devolucao], lidas: 1, fora: [] },
        SAIDA: { sentenca: "BPM.CONTR.001.X", linhas: [], lidas: 0, fora: [] },
        REQUISICOES: { sentenca: "BPM.CONTR.004", linhas: [{ IDENTIFICADOR: "1", CONTA_CONTABIL: "36162", VLR_TOTAL: "5" }], lidas: 1, fora: [] },
      },
    };
    // Em vigor: as requisições iguais às do retrato (a mesma leitura); as devoluções, outras.
    const fontes: FontesAnalise = {
      doAno: async () => meses,
      primeira: async () => meses[0],
      assinaturaEmVigor: async (tipo, c, _ler, _abas, _global, lerRm) =>
        tipo === "REQUISICOES" ? (lerRm?.(retrato.tipos.REQUISICOES!.linhas, c.ano, c.mes)?.assinatura ?? null) : "outra",
    };
    const r = await analisarRetrato(retrato, novembro, () => true, fontes);
    const porTipo = Object.fromEntries(r.abas.map((a) => [a.tipo, a]));
    assert.deepEqual(porTipo.DEVOLUCAO.meses.map((m) => [m.anoMes, m.acao, m.registros]), [["2026-11", "IMPORTAR", 1]]);
    assert.equal(porTipo.DEVOLUCAO.rotulo, "TOTVS RM (BPM.CONTR.005)");
    assert.equal(porTipo.REQUISICOES.meses[0].acao, "SEM_MUDANCA");
    // Sem nada do mês: a mensagem, sem o que importar.
    assert.equal(porTipo.SAIDA.meses.length, 0);
    assert.match(porTipo.SAIDA.mensagem ?? "", /não tem registros de 11\/2026/);

    const recorte = await analisarRetrato(retrato, novembro, (t) => t !== "SAIDA", fontes);
    assert.equal(recorte.abas.find((a) => a.tipo === "SAIDA")?.situacao, "IGNORADA");
    // Fechada: só o balancete (para comparar); as listas ficam de fora.
    const fechada = await analisarRetrato(retrato, { ...novembro, status: "FECHADA" }, () => true, fontes);
    assert.ok(fechada.abas.every((a) => a.situacao === "IGNORADA"));
    // O retrato de outro mês é recusado.
    await assert.rejects(analisarRetrato(retrato, meses[9], () => true, fontes), /é de 11\/2026/);
  });
});
