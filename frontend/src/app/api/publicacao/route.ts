import { connection } from "next/server";
import { NextResponse } from "next/server";

import { getBackendUrl } from "@/lib/backend";
import { VERSAO_DO_SIG } from "@/lib/versao";

/**
 * O modo de publicação (21/10/2026): a faixa das telas pergunta aqui. Com o sinal ligado no servidor (o /health do
 * backend diz), ou com o backend sem responder (o minuto da troca dos containers no deploy), é publicação em andamento.
 * A `versao` é a das telas no servidor: diferente da que a página aberta carregou, a faixa pede para recarregar. A
 * `versaoDoBackend` (a do /health) serve para conferir, depois da publicação, que as duas partes subiram na versão nova.
 */
export async function GET() {
  await connection();
  try {
    const resposta = await fetch(`${getBackendUrl()}/health`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    const corpo = (await resposta.json().catch(() => null)) as { data?: { publicacao?: boolean; versao?: string | null } } | null;
    return NextResponse.json({ publicacao: corpo?.data?.publicacao === true, backend: resposta.ok, versao: VERSAO_DO_SIG, versaoDoBackend: corpo?.data?.versao ?? null });
  } catch {
    return NextResponse.json({ publicacao: true, backend: false, versao: VERSAO_DO_SIG, versaoDoBackend: null });
  }
}
