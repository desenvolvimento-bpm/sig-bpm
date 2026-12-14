import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { comOsItensReclassificados } from "../src/services/impostos/creditosImpostosService.js";

// Os Créditos e Estornos com os itens reclassificados (14/12/2026, pedido do Adão): os R$ da conta de origem se dividem com a de
// destino, na proporção do custo que ficou em cada uma; a parte do destino em centavos, a origem com o resto.
const MA = "MA";
const NEO = "NEO";
const CIM = "CIM";
const k = (u: number, l: string) => `${u}|${l}`;
const perto = (a: number, b: number, tolerancia = 1e-9) => assert.ok(Math.abs(a - b) <= tolerancia, `${a} ≠ ${b}`);

describe("Créditos e Estornos: as Reclassificações por Item", () => {
  it("a origem e o destino ficam com o percentual da origem sem a reclassificação, e somam o importado", () => {
    // A Matriz em 01/2026 na produção: MA 12.989,10 e NEO 6.723,29 na DRE; Creditado 7.173,99 e Estornado 4.508,74 em MA.
    const creditos = new Map([[k(1, MA), { creditado: 7173.99, estornado: 4508.74 }]]);
    const custos = new Map([
      [k(1, MA), 12989.1],
      [k(1, NEO), 6723.29],
    ]);
    const r = comOsItensReclassificados(creditos, custos, new Map([[NEO, new Map([[MA, 1]])]]));
    const base = 12989.1 + 6723.29;
    // As partes em centavos: o percentual de cada uma difere do da origem sem a reclassificação em menos de meio centavo de R$.
    perto(r.get(k(1, NEO))!.creditado, 2446.83);
    perto(r.get(k(1, NEO))!.estornado, 1537.79);
    perto(r.get(k(1, MA))!.creditado, 4727.16, 1e-6);
    perto(r.get(k(1, MA))!.estornado, 2970.95, 1e-6);
    perto(r.get(k(1, MA))!.creditado, (7173.99 * 12989.1) / base, 0.005);
    perto(r.get(k(1, NEO))!.estornado, (4508.74 * 6723.29) / base, 0.005);
    // O total da unidade não muda, nem no centavo.
    perto(r.get(k(1, MA))!.creditado + r.get(k(1, NEO))!.creditado, 7173.99, 1e-6);
    perto(r.get(k(1, MA))!.estornado + r.get(k(1, NEO))!.estornado, 4508.74, 1e-6);
    // Os R$ importados não mudam (a divisão é numa cópia).
    assert.deepEqual(creditos.get(k(1, MA)), { creditado: 7173.99, estornado: 4508.74 });
  });

  it("cada origem divide os seus R$ pela fração dela no destino; as outras contas e unidades não mudam", () => {
    // NEO com 2/3 vindos de MA e 1/3 de CIM; a Filial (2) sem custo no destino fica como estava.
    const creditos = new Map([
      [k(1, MA), { creditado: 300, estornado: 30 }],
      [k(1, CIM), { creditado: 100, estornado: 10 }],
      [k(2, MA), { creditado: 50, estornado: 5 }],
      [k(1, "OUTRA"), { creditado: 7, estornado: 1 }],
    ]);
    const custos = new Map([
      [k(1, MA), 600],
      [k(1, CIM), 900],
      [k(1, NEO), 300],
      [k(2, MA), 500],
    ]);
    const r = comOsItensReclassificados(creditos, custos, new Map([[NEO, new Map([[MA, 2 / 3], [CIM, 1 / 3]])]]));
    // MA levou 200 ao destino: 300 × 200/800 = 75 vão para NEO; CIM levou 100: 100 × 100/1000 = 10.
    perto(r.get(k(1, MA))!.creditado, 225, 1e-6);
    perto(r.get(k(1, CIM))!.creditado, 90, 1e-6);
    perto(r.get(k(1, NEO))!.creditado, 85, 1e-6);
    perto(r.get(k(1, NEO))!.estornado, 8.5, 1e-6);
    assert.deepEqual(r.get(k(2, MA)), { creditado: 50, estornado: 5 });
    assert.deepEqual(r.get(k(1, "OUTRA")), { creditado: 7, estornado: 1 });
    assert.equal(r.has(k(2, NEO)), false);
  });

  it("os créditos importados no destino se somam às partes das origens", () => {
    const creditos = new Map([
      [k(1, MA), { creditado: 100, estornado: 0 }],
      [k(1, NEO), { creditado: 4, estornado: 2 }],
    ]);
    const custos = new Map([
      [k(1, MA), 300],
      [k(1, NEO), 100],
    ]);
    const r = comOsItensReclassificados(creditos, custos, new Map([[NEO, new Map([[MA, 1]])]]));
    perto(r.get(k(1, NEO))!.creditado, 4 + 25, 1e-6);
    perto(r.get(k(1, NEO))!.estornado, 2, 1e-6);
    perto(r.get(k(1, MA))!.creditado, 75, 1e-6);
  });

  it("a origem sem custo no mês passa todos os R$ ao destino", () => {
    const r = comOsItensReclassificados(
      new Map([[k(2, MA), { creditado: 10, estornado: 4 }]]),
      new Map([[k(2, NEO), 50]]),
      new Map([[NEO, new Map([[MA, 1]])]]),
    );
    perto(r.get(k(2, MA))!.creditado, 0, 1e-6);
    perto(r.get(k(2, NEO))!.creditado, 10, 1e-6);
    perto(r.get(k(2, NEO))!.estornado, 4, 1e-6);
  });
});
