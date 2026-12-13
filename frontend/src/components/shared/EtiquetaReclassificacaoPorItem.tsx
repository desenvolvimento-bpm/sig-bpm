/**
 * A Reclassificação por Item de um movimento (12/12/2026): o nome da regra e as partes (a conta da DRE, o percentual e o valor de cada
 * uma: a dos itens dos produtos na conta de destino e a do resto na conta do movimento).
 */
export type ReclassificacaoPorItemDoMovimento = {
  nome: string;
  partes: Array<{ conta: string; percentual: number; valor: string }>;
  /** O valor mostrado é o da parte da linha aberta (o balancete aberto pelo extrato de uma conta). */
  parte?: boolean;
};

const moeda = (v: string) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/** O texto da reclassificação por item (a dica da etiqueta e o bloqueio dos itens). */
export const textoDaReclassificacaoPorItem = (r: ReclassificacaoPorItemDoMovimento) =>
  `Movimento reclassificado por item (Cadastros Gerais › Contábil › Reclassificações por Item${r.nome ? `: ${r.nome}` : ""}), dividido entre ${r.partes
    .map((p) => `${p.conta}: ${pct(p.percentual)} (${moeda(p.valor)})`)
    .join("; ")}. Não pode ser contestado.`;

/**
 * A etiqueta da coluna Ações no lugar do Contestar (12/12/2026): o movimento reclassificado por item não se contesta, como o
 * redistribuído. A dica mostra as partes.
 */
export function EtiquetaReclassificacaoPorItem({ reclassificacao }: { reclassificacao: ReclassificacaoPorItemDoMovimento }) {
  return (
    <span
      className="inline-flex items-center rounded-sm border border-violet-300 bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-violet-800"
      title={textoDaReclassificacaoPorItem(reclassificacao)}
    >
      Reclassificação por Item
    </span>
  );
}
