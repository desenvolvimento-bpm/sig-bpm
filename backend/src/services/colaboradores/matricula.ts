/** O maior inteiro da coluna (INTEGER do PostgreSQL). */
const MAIOR_MATRICULA = 2_147_483_647;

/**
 * A Matrícula do colaborador (08/12/2026, pedido do Adão: no Lançamento Inicial e nas movimentações do Quadro de Lotação), como se
 * digita ou como vem da planilha: só os algarismos ("12345"; o "12345.0" do Excel também vale). Vazia: null; fora disso (letras,
 * pontos, zero, negativa ou grande demais): undefined.
 */
export function matriculaDoTexto(v: unknown): number | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isInteger(v) && v > 0 && v <= MAIOR_MATRICULA ? v : undefined;
  const t = String(v).trim().replace(/\.0+$/, "");
  if (!t) return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return n > 0 && n <= MAIOR_MATRICULA ? n : undefined;
}
