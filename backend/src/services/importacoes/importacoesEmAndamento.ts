/**
 * As importações de cada competência na fila (16/12/2026): da entrada na fila até o fim do trabalho dela, que vai além do
 * "Concluída" — o Cubo Contábil ainda compara os meses fechados, religa as contestações e classifica a competência. A apuração
 * espera a competência ficar sem nenhuma, para não apurar (e classificar) junto com a importação.
 */
const naFila = new Map<string, number>();

/** Uma importação da competência entrou na fila. */
export function entrouNaFila(competenciaId: string) {
  naFila.set(competenciaId, (naFila.get(competenciaId) ?? 0) + 1);
}

/** O trabalho de uma importação da competência terminou (com sucesso ou não). */
export function saiuDaFila(competenciaId: string) {
  const n = (naFila.get(competenciaId) ?? 0) - 1;
  if (n > 0) naFila.set(competenciaId, n);
  else naFila.delete(competenciaId);
}

/** Quantas importações da competência estão na fila ou terminando. */
export function importacoesEmAndamento(competenciaId: string) {
  return naFila.get(competenciaId) ?? 0;
}

/** Espera a competência ficar sem importações na fila; false se ainda houver alguma depois de `limiteMs`. */
export async function aguardarImportacoes(competenciaId: string, limiteMs: number, intervaloMs = 500): Promise<boolean> {
  const fim = Date.now() + limiteMs;
  while (importacoesEmAndamento(competenciaId) > 0) {
    if (Date.now() >= fim) return false;
    await new Promise((r) => setTimeout(r, intervaloMs));
  }
  return true;
}
