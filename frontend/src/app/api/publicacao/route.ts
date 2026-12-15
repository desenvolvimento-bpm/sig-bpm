import { connection } from "next/server";
import { NextResponse } from "next/server";

import { getBackendUrl } from "@/lib/backend";
import { VERSAO_DO_SIG } from "@/lib/versao";

/**
 * O modo de publicação (21/10/2026): a faixa das telas pergunta aqui. Com o sinal ligado no servidor (o /health do
 * backend diz), ou com o backend fora do ar (o minuto da troca dos containers no deploy: a conexão recusada ou o nome do
 * container sem endereço), é publicação em andamento. A `versao` é a das telas no servidor: diferente da que a página
 * aberta carregou, a faixa pede para recarregar. A `versaoDoBackend` (a do /health) serve para conferir, depois da
 * publicação, que as duas partes subiram na versão nova.
 *
 * O backend ocupado (15/12/2026, pedido do Adão: a faixa da publicação aparecia durante a leitura de uma planilha grande
 * nas Importações do Fechamento Mensal): ligado, mas sem responder ao /health em 4 s, porque a leitura prende o servidor.
 * Não é publicação: a resposta diz `ocupado`, sem a faixa. A publicação de verdade continua avisada, pelo sinal (ligado
 * antes do back-up e das migrações) e pela conexão recusada na troca dos containers.
 */
export async function GET() {
  await connection();
  try {
    const resposta = await fetch(`${getBackendUrl()}/health`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    const corpo = (await resposta.json().catch(() => null)) as { data?: { publicacao?: boolean; versao?: string | null } } | null;
    return NextResponse.json({ publicacao: corpo?.data?.publicacao === true, backend: resposta.ok, versao: VERSAO_DO_SIG, versaoDoBackend: corpo?.data?.versao ?? null });
  } catch (erro) {
    // O tempo esgotado: o backend ligado e ocupado (a conexão aberta, sem a resposta).
    if (erro instanceof Error && erro.name === "TimeoutError") {
      return NextResponse.json({ publicacao: false, backend: true, ocupado: true, versao: VERSAO_DO_SIG, versaoDoBackend: null });
    }
    return NextResponse.json({ publicacao: true, backend: false, versao: VERSAO_DO_SIG, versaoDoBackend: null });
  }
}
