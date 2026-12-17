/**
 * Uma tarefa por vez para a mesma chave (16/12/2026): a segunda chamada com a mesma chave espera a primeira terminar (com sucesso
 * ou erro) e só então começa, lendo os dados já gravados por ela. Chaves diferentes correm juntas. Neste backend (um processo);
 * entre processos, quem precisa usa também uma trava no banco (pg_advisory_xact_lock).
 *
 * Criado para a classificação da competência: a importação do Cubo Contábil classifica depois do "Concluída", no mesmo trabalho da
 * fila, e um Apurar nesse intervalo rodava a segunda classificação junto; as duas apagavam e gravavam as partes do mês ao mesmo
 * tempo, e as partes da Reclassificação por Item ficavam em dobro.
 */
const emCurso = new Map<string, Promise<unknown>>();

export async function emSerie<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
  const anterior = emCurso.get(chave) ?? Promise.resolve();
  const esta = anterior.catch(() => undefined).then(tarefa);
  emCurso.set(chave, esta);
  try {
    return await esta;
  } finally {
    if (emCurso.get(chave) === esta) emCurso.delete(chave);
  }
}
