import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { capacidadeRealizada, fichaVendida, lerDemandas, pecasConcretadas, pecasPorLinha, type DestinoDoProduto } from "../src/services/realizadoObra/fichasTecnicas.js";

/** O cadastro Produtos de teste: a linha da Produção de cada produto e se ele tem a linha da Montagem. */
const CADASTRO: Record<string, DestinoDoProduto> = {
  VIGA: { producao: "estrutura", montagem: true },
  PILAR: { producao: "estrutura", montagem: true },
  LAJE: { producao: "alveolares", montagem: true },
  "LAJE ALVEOLAR": { producao: "alveolares", montagem: true },
  SAPATA: { producao: null, montagem: true },
};
const destino = (produto: string) => CADASTRO[produto.toUpperCase()];

describe("Fichas Técnicas do Realizado por Obra", () => {
  it("lê a aba Demandas pelos rótulos (com as quebras de linha), a primeira das colunas repetidas e o traço como vazio", () => {
    const cab = ["CÓD.", "VERSÃO", "PRODUTO / SERVIÇO", "VOLUME \n(m³)", "QTD.\n(und)", "AÇO CA (kg/m³)", "AÇO CP (kg/m³)", "CAP. PROD. (m³/d)", "ACOMP.\n(m³/d)", "VERSÃO (N)", "VOLUME \n(m³)"];
    const r = lerDemandas([
      { numero: 1, celulas: ["DEMANDAS", null, null] },
      { numero: 2, celulas: cab },
      { numero: 3, celulas: ["g878501 ", "VER00", "Viga", 787.64, 729.25, 116.21, 42.96, 64.83, 15.91, 0, 999] },
      { numero: 4, celulas: ["G878501", "VER01", "Estaca In-Loco", 1256.56, 324, 38, null, "-", 34.9, 1, 0] },
      { numero: 5, celulas: [null, null, "Total", 1, 1, null, null, null, null, 0, 0] },
    ]);
    assert.ok(r.ok);
    const g = r.porObra.get("G878501")!;
    assert.equal(g.length, 2);
    assert.deepEqual(g[0], { versao: 0, produto: "Viga", volume: 787.64, quantidade: 729.25, acoCA: 116.21, acoCP: 42.96, capacidade: 64.83, montagem: 15.91 });
    assert.equal(g[1].versao, 1);
    assert.equal(g[1].capacidade, null);
    assert.equal(g[1].acoCP, null);
  });

  it("sem as colunas obrigatórias, a aba Demandas é recusada", () => {
    const r = lerDemandas([{ numero: 1, celulas: ["CÓD.", "PRODUTO / SERVIÇO"] }]);
    assert.equal(r.ok, false);
  });

  it("o vendido de cada linha é a média dos produtos ponderada pelo volume; o Volume Médio, o volume ÷ a quantidade", () => {
    const v = fichaVendida(
      [
        { versao: 0, produto: "Viga", volume: 800, quantidade: 800, acoCA: 120, acoCP: 40, capacidade: 60, montagem: 16 },
        { versao: 0, produto: "Pilar", volume: 400, quantidade: 100, acoCA: 150, acoCP: 0, capacidade: 90, montagem: 46 },
        { versao: 0, produto: "Laje", volume: 70, quantidade: 70, acoCA: 0, acoCP: 43, capacidade: 100, montagem: 59 },
        // Fora: sem o cadastro (aviso), sem volume (metálicos) e sem a linha da Produção (só a Montagem conta).
        { versao: 0, produto: "Estaca In-Loco", volume: 1256.56, quantidade: 324, acoCA: 38, acoCP: 0, capacidade: null, montagem: 34.9 },
        { versao: 0, produto: "Terça Metálica", volume: 0, quantidade: 31900, acoCA: 0, acoCP: 0, capacidade: null, montagem: 0 },
        { versao: 0, produto: "Sapata", volume: 30, quantidade: 10, acoCA: 80, acoCP: 0, capacidade: 20, montagem: 10 },
      ],
      destino,
    );
    assert.deepEqual(v.linhas.get("estrutura"), { capacidade: 70, volumeMedio: 1.3333, acoCA: 130, acoCP: 26.6667 });
    assert.deepEqual(v.linhas.get("alveolares"), { capacidade: 100, volumeMedio: 1, acoCA: 0, acoCP: 43 });
    // A Montagem: (16 × 800 + 46 × 400 + 59 × 70 + 10 × 30) ÷ 1300.
    assert.equal(v.montagem, Math.round(((16 * 800 + 46 * 400 + 59 * 70 + 10 * 30) / 1300) * 1e4) / 1e4);
    assert.deepEqual(v.fora, [{ produto: "Estaca In-Loco", volume: 1256.56 }]);
  });

  it("as peças concretadas: a concretagem mais recente de cada peça, só a liberada, com o volume e o aço da ficha", () => {
    const producao = [
      { codigoControle: "1", FaseProducao: "ARMAÇÃO", Data: "2026-04-20T07:00:00", status: null, volume: 2 },
      { codigoControle: "1", FaseProducao: "CONCRETAGEM", Data: "2026-04-24T19:13:00", status: "Liberado", volume: 1.3 },
      // Concretada de novo em maio: vale a de maio.
      { codigoControle: "2", FaseProducao: "CONCRETAGEM", Data: "2026-04-28T10:00:00", status: "Recusado", volume: 2 },
      { codigoControle: "2", FaseProducao: "CONCRETAGEM", Data: "2026-05-02T10:00:00", status: "Liberado", volume: 2 },
      // A última recusada: fora.
      { codigoControle: "3", FaseProducao: "CONCRETAGEM", Data: "2026-04-10T10:00:00", status: "Liberado", volume: 1 },
      { codigoControle: "3", FaseProducao: "CONCRETAGEM", Data: "2026-04-12T10:00:00", status: "Recusado", volume: 1 },
      // Sem a ficha.
      { codigoControle: "4", FaseProducao: "CONCRETAGEM", Data: "2026-04-12T10:00:00", status: "Liberado", volume: 1 },
    ];
    const fichas = [
      { codigoControle: "1", produto: "VIGA", volumeTeorico: 1.304, pesoAcoFrouxo: 150, pesoAcoProtendido: 20 },
      { codigoControle: 2, produto: "PILAR", volumeTeorico: 2, pesoAcoFrouxo: 300, pesoAcoProtendido: 0 },
      { codigoControle: "3", produto: "VIGA", volumeTeorico: 1, pesoAcoFrouxo: 100, pesoAcoProtendido: 0 },
    ];
    const r = pecasConcretadas(producao, fichas);
    assert.equal(r.semFicha, 1);
    assert.deepEqual(
      r.pecas.sort((a, b) => a.codigo.localeCompare(b.codigo)),
      [
        { codigo: "1", mes: 202604, produto: "VIGA", volume: 1.304, acoCA: 150, acoCP: 20 },
        { codigo: "2", mes: 202605, produto: "PILAR", volume: 2, acoCA: 300, acoCP: 0 },
      ],
    );
  });

  it("as peças de cada linha nos meses da tabela; as sem volume e as de fora dos meses ficam fora, as sem cadastro vão ao aviso", () => {
    const p = (codigo: string, mes: number, produto: string, volume: number, acoCA = 0, acoCP = 0) => ({ codigo, mes, produto, volume, acoCA, acoCP });
    const r = pecasPorLinha(
      [p("1", 202604, "VIGA", 1, 100, 10), p("2", 202604, "PILAR", 3, 300), p("3", 202605, "LAJE ALVEOLAR", 0.6, 0, 27), p("4", 202604, "ESTACA", 0), p("5", 202601, "VIGA", 5), p("6", 202605, "BLOCO", 2), p("7", 202605, "SAPATA", 1)],
      [202604, 202605],
      destino,
    );
    assert.deepEqual(r.porLinha.get("estrutura"), [
      { pecas: 2, volume: 4, acoCA: 400, acoCP: 10 },
      { pecas: 0, volume: 0, acoCA: 0, acoCP: 0 },
    ]);
    assert.deepEqual(r.porLinha.get("alveolares")?.[1], { pecas: 1, volume: 0.6, acoCA: 0, acoCP: 27 });
    assert.deepEqual([...r.semCadastro], [["BLOCO", 1]]);
  });

  it("a capacidade realizada é a da linha inteira ÷ os dias úteis, nos meses com o volume da obra, e o período pondera pelo volume dela", () => {
    const c = capacidadeRealizada([1000, 1200, 900, null], [100, 0, 300, 50], [20, 20, 18, 21]);
    assert.deepEqual(c.meses, [50, null, 50, null]);
    assert.equal(c.total, 50);
    const d = capacidadeRealizada([800, 1100], [100, 300], [20, 22]);
    // (40 × 100 + 50 × 300) ÷ 400.
    assert.equal(d.total, 47.5);
  });
});
