import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { nomeDaConvertida, paginasDoRelatorio } from "../src/services/analisesGerenciais/conversaoDosRelatorios.js";
import { CHAVE_DA_TELA, paginasParaGravar } from "../src/services/analisesGerenciais/paineisDeBordoService.js";
import { paginasCopiadas, situacaoDasPaginas, SlidesError, type PaginaDoRelatorio } from "../src/services/analisesGerenciais/slides.js";

const texto = (t: string) => ({ id: t, tipo: "TEXTO" as const, x: 0, y: 0, w: 4, h: 2, texto: t });
const finalizada = (p: PaginaDoRelatorio): PaginaDoRelatorio => ({ ...p, situacao: "FINALIZADO", finalizadoPor: "Ana", finalizadoEm: "2026-12-28T10:00:00.000Z" });

describe("as Apresentações de Resultados (28/12/2026): a situação de cada slide", () => {
  it("a apresentação fica finalizada quando todos os slides que aparecem estão finalizados", () => {
    const a: PaginaDoRelatorio = { id: "a", blocos: [texto("1")] };
    const b: PaginaDoRelatorio = { id: "b", blocos: [texto("2")] };
    assert.equal(situacaoDasPaginas([a, b]).situacao, "EM_ELABORACAO");
    assert.equal(situacaoDasPaginas([finalizada(a), b]).situacao, "EM_ELABORACAO");
    const s = situacaoDasPaginas([finalizada(a), finalizada(b)]);
    assert.equal(s.situacao, "FINALIZADO");
    assert.equal(s.finalizadoPor, "Ana");
    // O slide oculto não conta.
    assert.equal(situacaoDasPaginas([finalizada(a), { ...b, oculta: true }]).situacao, "FINALIZADO");
    assert.equal(situacaoDasPaginas([{ ...a, oculta: true }]).situacao, "EM_ELABORACAO");
  });

  it("a gravação guarda a situação das gravadas: o slide finalizado não muda nem sai; o novo entra em elaboração", () => {
    const a = finalizada({ id: "a", nome: "Capa", blocos: [texto("1")] });
    const b: PaginaDoRelatorio = { id: "b", blocos: [texto("2")] };
    // O que chegou sem a situação (ou com outra) fica com a gravada; a página nova, sem situação.
    const r = paginasParaGravar([a, b], [{ ...a, situacao: undefined, finalizadoPor: undefined, finalizadoEm: undefined }, { ...b, situacao: "FINALIZADO" }, { id: "c", blocos: [] }]);
    assert.equal(r[0].situacao, "FINALIZADO");
    assert.equal(r[1].situacao, undefined);
    assert.equal(r[2].situacao, undefined);
    // A mudança no finalizado e a exclusão dele são recusadas.
    assert.throws(() => paginasParaGravar([a, b], [{ ...a, blocos: [texto("mudou")] }, b]), (e: unknown) => e instanceof SlidesError && e.status === 409 && /Capa está finalizado/.test(e.message));
    assert.throws(() => paginasParaGravar([a, b], [b]), (e: unknown) => e instanceof SlidesError && e.status === 409 && /reabra-o para excluí-lo/.test(e.message));
    // A ordem das chaves não conta, e o Recomeçar ao Terminar (da apresentação inteira) passa.
    const reordenada = { recomecarAoTerminar: true, blocos: a.blocos, nome: "Capa", id: "a" };
    const g = paginasParaGravar([a], [reordenada]);
    assert.equal(g[0].recomecarAoTerminar, true);
    assert.equal(g[0].situacao, "FINALIZADO");
  });

  it("a cópia de uma apresentação começa com os slides em elaboração", () => {
    const a = finalizada({ id: "a", blocos: [texto("1")] });
    for (const manter of [true, false]) {
      const [c] = paginasCopiadas([a], manter);
      assert.equal(c.situacao, undefined);
      assert.equal(c.finalizadoPor, undefined);
    }
  });
});

describe("a conversão dos Relatórios Executivos em apresentações (28/12/2026)", () => {
  const aba = (departamento: "CAPA" | "FATOS" | "COMERCIAL" | "ENCERRAMENTO", paginas: PaginaDoRelatorio[], situacao: "EM_ELABORACAO" | "FINALIZADO" = "FINALIZADO") => ({
    departamento,
    blocos: paginas,
    situacao,
    finalizadoPor: situacao === "FINALIZADO" ? "Adão" : null,
    finalizadoEm: situacao === "FINALIZADO" ? new Date("2026-11-05T12:00:00Z") : null,
  });

  it("as páginas das abas em sequência, na ordem das abas, com os nomes, ids únicos e a situação de cada aba", () => {
    const paginas = paginasDoRelatorio([
      aba("COMERCIAL", [{ id: "p1", nome: "Funil de Vendas", blocos: [texto("v")] }], "EM_ELABORACAO"),
      aba("CAPA", [{ id: "p1", nome: "Capa", blocos: [texto("c")] }, { id: "p2", nome: "Sumário", blocos: [{ id: "s", tipo: "SUMARIO", x: 0, y: 0, w: 4, h: 4, listar: "TELAS", telas: ["FATOS", "COMERCIAL"] }] }]),
      aba("FATOS", [{ id: "p1", blocos: [texto("f1")] }, { id: "p2", blocos: [texto("f2")] }, { id: "p3", blocos: [] }]),
    ]);
    assert.deepEqual(
      paginas.map((p) => [p.id, p.nome, p.situacao ?? "EM_ELABORACAO"]),
      [
        ["capa-p1", "Capa", "FINALIZADO"],
        ["capa-p2", "Sumário", "FINALIZADO"],
        // Sem nome, o título da aba, numerado; a página vazia e sem nome fica fora.
        ["fatos-p1", "Introdução (1)", "FINALIZADO"],
        ["fatos-p2", "Introdução (2)", "FINALIZADO"],
        ["comercial-p1", "Funil de Vendas", "EM_ELABORACAO"],
      ],
    );
    assert.equal(paginas[0].finalizadoPor, "Adão");
    // O Sumário passa a listar os slides da tela única.
    const sumario = paginas[1].blocos[0];
    assert.ok(sumario.tipo === "SUMARIO" && sumario.listar === "TELAS_E_SLIDES" && sumario.telas.join() === CHAVE_DA_TELA);
    // Com uma aba em elaboração, a apresentação fica em elaboração.
    assert.equal(situacaoDasPaginas(paginas).situacao, "EM_ELABORACAO");
  });

  it("o RE sem páginas vira uma apresentação com uma página vazia; o nome é Relatório Executivo (o mês é a competência)", () => {
    assert.equal(paginasDoRelatorio([]).length, 1);
    assert.equal(nomeDaConvertida(), "Relatório Executivo");
  });
});
