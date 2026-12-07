"use client";

import { Hourglass, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePublicacao } from "@/lib/publicacao";
import { VERSAO_DO_SIG } from "@/lib/versao";

/**
 * A faixa do modo de publicação (21/10/2026), no topo de todas as telas: com o sinal ligado no servidor, a consulta
 * continua e as gravações ficam bloqueadas; com o backend sem responder (a troca dos containers), a mesma faixa, no
 * lugar dos erros de conexão.
 *
 * A faixa da versão nova: terminada a publicação, a página aberta segue na versão que carregou até ser recarregada; com a
 * versão do servidor diferente da dela, a faixa avisa e o Recarregar traz a nova (com alterações não gravadas na tela, o
 * navegador pergunta antes de sair).
 */
export function FaixaDaPublicacao() {
  const { publicacao, backend, versao } = usePublicacao();
  if (publicacao) {
    return (
      <div role="status" className="flex items-center gap-2 border-b border-orange-200 bg-orange-50 px-4 py-2 text-sm font-medium text-orange-900 md:px-6">
        <Hourglass className="size-4 shrink-0" />
        {backend
          ? "Publicação em andamento: as telas continuam para consulta, mas criar, editar, apagar, importar e apurar ficam bloqueados até o fim (alguns minutos)."
          : "Publicação em andamento: o servidor está sendo atualizado e volta em instantes. As telas podem não carregar até lá."}
      </div>
    );
  }
  if (versao === VERSAO_DO_SIG) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-blue-200 bg-blue-50 px-4 py-1.5 text-sm font-medium text-blue-800 md:px-6">
      <span className="flex items-center gap-2">
        <RefreshCw className="size-4 shrink-0" />
        O SIG foi atualizado para a Versão {versao}. Recarregue a página para usar a versão nova.
      </span>
      <Button type="button" size="sm" variant="outline" className="h-7 rounded-sm" onClick={() => window.location.reload()}>
        Recarregar
      </Button>
    </div>
  );
}
