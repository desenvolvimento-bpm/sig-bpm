"use client";

import { useState, type ReactNode } from "react";
import { Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { permissaoDoCadastro } from "@/lib/navigation-config";

import { EditarRegistroDialog } from "./EditarRegistroDialog";

/**
 * A edição de um cadastro numa tela de consulta (Passo 25): o botão Novo, o
 * lápis de cada linha e o diálogo. Sem Editar na tela (ou na aba) do cadastro, nada aparece. Com `modal` (08/12/2026: as
 * Reclassificações por Conta), o modal próprio do cadastro no lugar do comum.
 */
export function useEdicaoCadastro(
  entidade: string,
  {
    criar = true,
    modal,
    rotulo = "Novo",
  }: {
    criar?: boolean;
    modal?: (id: string | null, onFechar: () => void) => ReactNode;
    /** O nome do botão de criar (18/12/2026: Incluir Tarefa e Incluir Produto); sem ele, Novo. */
    rotulo?: string;
  } = {},
) {
  const { hasPermission } = usePermissions();
  const pode = hasPermission(permissaoDoCadastro(entidade, "editar"));
  // undefined: fechado; null: novo registro; string: o registro em edição.
  const [aberto, setAberto] = useState<string | null | undefined>(undefined);

  const botaoNovo =
    pode && criar ? (
      <Button type="button" onClick={() => setAberto(null)} className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm">
        <Plus className="size-4" />
        {rotulo}
      </Button>
    ) : null;

  const botaoEditar = (id: string) =>
    pode ? (
      <button type="button" data-tour="editar-registro" onClick={() => setAberto(id)} title="Editar" className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900">
        <Pencil className="size-4" />
      </button>
    ) : null;

  const fechar = () => setAberto(undefined);
  const dialogo = aberto === undefined ? null : modal ? modal(aberto, fechar) : <EditarRegistroDialog entidade={entidade} id={aberto} onFechar={fechar} />;

  return { pode, botaoNovo, botaoEditar, dialogo, colunaEditar: pode ? [""] : [] };
}
