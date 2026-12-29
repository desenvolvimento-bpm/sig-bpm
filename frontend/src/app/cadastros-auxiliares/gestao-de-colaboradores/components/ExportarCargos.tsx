"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { plural } from "@/lib/texto";

import { mensagemDoErro, nomeDoArquivo } from "@/app/fechamento-mensal/[anoMes]/resultados/components/ExportarDRE";

/**
 * O Exportar da aba Cargos (07/12/2026, pedido do Adão), no lugar do Exportar comum das tabelas: os cargos da tabela (os filtros e a
 * ordem dela) com todos os campos do modal, montados no servidor — em Excel, uma coluna por campo, que se preenche e volta pelo
 * Importar; em PDF, uma ficha por cargo.
 */
export function ExportarCargos({ ids }: { ids: string[] }) {
  const [gerando, setGerando] = useState(false);
  const n = ids.length;
  async function baixar(formato: "xlsx" | "pdf") {
    setGerando(true);
    try {
      const r = await api.post<Blob>("/proxy/gestao-de-colaboradores/cargos/exportar", { ids }, { params: { formato }, responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeDoArquivo(r.headers["content-disposition"] as string | undefined, `Gestão de Colaboradores · Cargos.${formato}`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      toast.error(await mensagemDoErro(error));
    } finally {
      setGerando(false);
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm"
            disabled={gerando || !n}
            title={n ? "Exportar os cargos da tabela (com os filtros dela), com todos os campos, em Excel ou PDF" : "Nenhum cargo para exportar"}
          >
            <Download className="size-4" />
            {gerando ? "Gerando…" : "Exportar"}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto min-w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-600">
            {n.toLocaleString("pt-BR")} {plural(n, "cargo", "cargos")}, com os filtros da tabela
          </DropdownMenuLabel>
          <DropdownMenuItem onClick={() => void baixar("xlsx")}>
            <FileSpreadsheet />
            Excel
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void baixar("pdf")}>
            <FileText />
            PDF
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
