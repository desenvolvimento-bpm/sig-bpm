/** A Reclassificação por Contestação de um movimento (14/12/2026): o número da contestação de origem (nulo se ela saiu). */
export type ReclassificacaoPorContestacaoDoMovimento = { numero: number | null };

/** O texto da reclassificação por contestação (a dica da etiqueta e o bloqueio dos itens). */
export const textoDaReclassificacaoPorContestacao = (r: ReclassificacaoPorContestacaoDoMovimento) =>
  `Movimento reclassificado por contestação (Cadastros Gerais › Contábil › Reclassificações por Contestação${r.numero ? `: a regra da contestação nº ${r.numero}` : ""}). Não pode ser contestado: para mudá-lo, edite a regra.`;

/**
 * A etiqueta da coluna Ações no lugar do Contestar (14/12/2026): o movimento reclassificado por contestação não se contesta, como o
 * reclassificado por item e o redistribuído.
 */
export function EtiquetaReclassificacaoPorContestacao({ reclassificacao }: { reclassificacao: ReclassificacaoPorContestacaoDoMovimento }) {
  return (
    <span
      className="inline-flex items-center rounded-sm border border-violet-300 bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-violet-800"
      title={textoDaReclassificacaoPorContestacao(reclassificacao)}
    >
      Reclassificação por Contestação
    </span>
  );
}
