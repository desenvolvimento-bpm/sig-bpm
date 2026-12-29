"use client";

import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { usePermissions } from "@/context/PermissionContext";

import { cenariosService, DO_TIPO, naOrdemDosCenarios, tipoDaRota, type TipoCenario } from "../services/cenariosService";

/**
 * O tipo do cenário da tela aberta (13/10/2026), pela rota: /cenarios/sinteticos ou /cenarios/analiticos. Dá o caminho
 * das telas, o nome do tipo e as permissões dele (as telas dos dois tipos são as mesmas; por tela e aba, perm).
 */
export function useTipoDoCenario() {
  const tipo = tipoDaRota(usePathname() ?? "");
  const d = DO_TIPO[tipo];
  /** A permissão de uma tela do cenário (14/10/2026), ou de uma aba dela: perm("resultados", "editar", "matriz"). */
  const perm = (tela: string, acao: "ler" | "editar" = "ler", aba?: string) => `${d.area}_${tela}${aba ? `.${aba}` : ""}:${acao}`;
  return { tipo, ...d, perm };
}

/**
 * Os cenários dos dois tipos juntos (28/12/2026, o processo Cenários e Projeções), na ordem das listas (o exercício mais novo primeiro):
 * os de cada tipo que o perfil alcança — `"lerLista"`, os da Lista de Cenários do tipo (a lista do processo); `"ler"`, os de alguma
 * tela do tipo (as listas de escolha). Cada tipo é uma consulta própria (a mesma chave das telas de um tipo, ["cenarios", tipo]).
 */
export function useCenariosDosDoisTipos(permissao: "ler" | "lerLista" = "ler") {
  const { hasPermission } = usePermissions();
  const alcanca = (t: TipoCenario) => hasPermission(DO_TIPO[t][permissao]);
  const sinteticos = useQuery({ queryKey: ["cenarios", "SINTETICO"], queryFn: () => cenariosService.listar("SINTETICO"), enabled: alcanca("SINTETICO") });
  const analiticos = useQuery({ queryKey: ["cenarios", "ANALITICO"], queryFn: () => cenariosService.listar("ANALITICO"), enabled: alcanca("ANALITICO"), retry: false });
  const consultas = [alcanca("SINTETICO") ? sinteticos : null, alcanca("ANALITICO") ? analiticos : null].filter((q) => q !== null);
  const pendente = consultas.some((q) => q.isPending);
  return {
    data: pendente ? undefined : naOrdemDosCenarios(consultas.flatMap((q) => q.data ?? [])),
    isPending: pendente,
    isError: consultas.length > 0 && consultas.every((q) => q.isError),
    /** Os tipos que o perfil alcança (o tipo do Novo Cenário e a coluna Tipo). */
    tipos: (["SINTETICO", "ANALITICO"] as const).filter(alcanca),
  };
}
