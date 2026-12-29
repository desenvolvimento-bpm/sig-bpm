"use client";

import { useState } from "react";
import { Download, FileImage, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";

import { mensagemDoErro, nomeDoArquivo } from "@/app/fechamento-mensal/[anoMes]/resultados/components/ExportarDRE";
import { baixarArquivo, imagemDaTabela } from "./CopiarComoImagem";

type Formato = "xlsx" | "pdf";
/**
 * Uma opção do menu: o rótulo no Excel e no PDF (nulo: só em Excel, 14/10/2026), os parâmetros do pedido e, quando a
 * opção vai a outro endereço (os centros dos cenários), o caminho dela na API.
 */
export type OpcaoExportar = { chave: string; excel: string; pdf: string | null; params: Record<string, string | number>; url?: string };

/**
 * O menu Exportar dos relatórios, como o da DRE (em amarelo-ouro): Excel e
 * PDF, cada um com as opções da tela (a visão atual, todas as unidades, todos
 * os centros).
 */
export function ExportarRelatorio({
  caminho,
  endereco,
  opcoes,
  padrao,
  rotulo = "Exportar",
  imagem,
  detalhes = false,
}: {
  caminho?: string;
  endereco?: string;
  opcoes: OpcaoExportar[];
  padrao: string;
  /** O texto do botão (15/10/2026: "Exportar Premissas", nas premissas dos analíticos). */
  rotulo?: string;
  /**
   * A tabela atual como imagem (22/10/2026: Resultados e os Resultados dos cenários): a tabela da tela, do jeito que está
   * (recolhida ou expandida), num PNG com `nome`.
   */
  imagem?: { nome: string };
  /**
   * A caixa “Incluir a Aba Detalhes” no Excel (27/10/2026: os Resultados Empresariais): marcada, o pedido leva
   * detalhes=1, e o arquivo traz no fim a aba Detalhes, com os movimentos do balancete, como no Exportar dos extratos.
   */
  detalhes?: boolean;
}) {
  const [gerando, setGerando] = useState(false);
  const [comDetalhes, setComDetalhes] = useState(false);

  async function baixar(formato: Formato, o: OpcaoExportar) {
    setGerando(true);
    try {
      const r = await api.get<Blob>(o.url ?? endereco ?? `/proxy/relatorios/${caminho}/exportar`, { params: { ...o.params, formato, ...(formato === "xlsx" && detalhes && comDetalhes ? { detalhes: 1 } : {}) }, responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeDoArquivo(r.headers["content-disposition"] as string | undefined, `${padrao}.${formato}`);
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

  async function baixarImagem(nome: string) {
    const tabela = [...document.querySelectorAll<HTMLElement>("[data-tabela-larga]")].find((t) => t.offsetParent !== null);
    if (!tabela) {
      toast.error("Nenhuma tabela na tela.");
      return;
    }
    setGerando(true);
    try {
      baixarArquivo(await imagemDaTabela(tabela), `${nome}.png`);
    } catch {
      toast.error("Não foi possível gerar a imagem.");
    } finally {
      setGerando(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm" disabled={gerando}>
            <Download className="size-4" />
            {gerando ? "Gerando…" : rotulo}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-[25rem]">
        {(["xlsx", "pdf"] as const).filter((f) => f === "xlsx" || opcoes.some((o) => o.pdf)).map((formato, i) => (
          <DropdownMenuGroup key={formato}>
            {i > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
              {formato === "xlsx" ? <FileSpreadsheet className="size-3.5" /> : <FileText className="size-3.5" />}
              {formato === "xlsx" ? "Excel" : "PDF"}
            </DropdownMenuLabel>
            {formato === "xlsx" && detalhes ? (
              <DropdownMenuCheckboxItem
                checked={comDetalhes}
                onCheckedChange={setComDetalhes}
                closeOnClick={false}
                className="pl-6"
                title="Acrescenta, no fim do arquivo, a aba Detalhes: os movimentos do Cubo Contábil de cada aba, item a item"
              >
                Incluir a Aba Detalhes
              </DropdownMenuCheckboxItem>
            ) : null}
            {opcoes.filter((o) => formato === "xlsx" || o.pdf).map((o) => (
              <DropdownMenuItem key={o.chave} onClick={() => void baixar(formato, o)} className="pl-6">
                {formato === "xlsx" ? o.excel : o.pdf}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
        {imagem ? (
          <DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
              <FileImage className="size-3.5" />
              Imagem
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={() => void baixarImagem(imagem.nome)} className="pl-6">
              Tabela Atual (como está na tela)
            </DropdownMenuItem>
          </DropdownMenuGroup>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
