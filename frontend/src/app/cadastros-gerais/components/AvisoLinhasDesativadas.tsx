"use client";

import { useQuery } from "@tanstack/react-query";

import { edicaoService } from "../services/edicaoService";

const DESATIVADA = " (Desativada)";

/**
 * O aviso das linhas desativadas que ainda estão em registros (18/12/2026: as abas Tarefas e Produtos): cada linha com os registros
 * que a têm, pela lista e pelas opções do cadastro (a linha desativada vem só no registro que já a tem, com "(Desativada)" no nome).
 * Some quando todos trocam de linha ou deixam a coluna em branco.
 */
export function AvisoLinhasDesativadas({ entidade, campoDoNome, titulo, texto }: { entidade: string; campoDoNome: string; titulo: string; texto: string }) {
  const def = useQuery({ queryKey: ["edicao", entidade, "definicao"], queryFn: () => edicaoService.definicao(entidade) });
  const lista = useQuery({ queryKey: ["edicao", entidade, "lista"], queryFn: () => edicaoService.listar(entidade) });
  if (!def.data || !lista.data) return null;
  const porLinha = new Map<string, Set<string>>();
  for (const c of def.data.campos) {
    if (c.tipo !== "opcao") continue;
    const desativadas = new Map((c.opcoes ?? []).filter((o) => o.soSeEscolhida && o.rotulo.endsWith(DESATIVADA)).map((o) => [o.valor, o.rotulo.slice(0, -DESATIVADA.length)]));
    for (const r of lista.data) {
      const linha = desativadas.get(String(r[c.nome] ?? ""));
      if (linha) porLinha.set(linha, (porLinha.get(linha) ?? new Set()).add(String(r[campoDoNome] ?? "")));
    }
  }
  if (!porLinha.size) return null;
  return (
    <div data-tour="linhas-desativadas" className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
      <p className="font-medium text-gray-900">{titulo}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {[...porLinha].map(([linha, registros]) => (
          <li key={linha}>
            {linha}: {[...registros].sort().join(", ")}.
          </li>
        ))}
      </ul>
      <p className="mt-1">{texto}</p>
    </div>
  );
}
