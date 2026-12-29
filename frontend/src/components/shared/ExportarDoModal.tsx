"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { mensagemDoErro, nomeDoArquivo } from "@/app/fechamento-mensal/[anoMes]/resultados/components/ExportarDRE";

import { montar, type ColunaExportavel } from "./ExportarTabela";

type Celula = { texto: string; numero: number | null };

/** Uma tabela de um modal, pronta para o Exportar: o nome (o da aba no Excel), as colunas, as linhas e a linha do total. */
export type TabelaDoModal = { nome: string; colunas: Array<{ rotulo: string; tipo: "texto" | "numero" | "moeda" }>; linhas: Celula[][]; total: Celula[] | null };

/**
 * Uma tabela do modal como a tela mostra (as colunas da tabela filtrável e as linhas) e, com `somar` (as chaves das colunas), a
 * linha do total: "Total" na primeira coluna e a soma das colunas pedidas.
 */
export function tabelaDoModal<T>(nome: string, colunas: ColunaExportavel<T>[], linhas: readonly T[], somar: string[] = []): TabelaDoModal {
  const { chaves, ...tabela } = montar(colunas, linhas);
  const total = somar.length
    ? chaves.map((chave, i): Celula => {
        if (somar.includes(chave)) {
          const soma = tabela.linhas.reduce((s, l) => s + (l[i].numero ?? 0), 0);
          return { texto: "", numero: Math.round(soma * 1e6) / 1e6 };
        }
        return { texto: i === 0 ? "Total" : "", numero: null };
      })
    : null;
  return { nome, ...tabela, total };
}

/**
 * O Exportar dos modais com extratos (07/12/2026, pedido do Adão: no Fechamento Mensal, os modais com extratos de valores e
 * movimentações, como a memória de cálculo de Prévias, com o Exportar no canto de baixo, à direita): as listas e as tabelas do
 * modal num Excel, uma aba por tabela, montado no servidor no padrão das demais exportações. `tabelas` monta as tabelas na hora
 * de exportar; `linhas`, quantas há (sem nenhuma, o botão fica desabilitado).
 */
export function ExportarDoModal({ titulo, subtitulo, tabelas, linhas }: { titulo: string; subtitulo?: string | null; tabelas: () => TabelaDoModal[]; linhas: number }) {
  const tela = usePathname();
  const [gerando, setGerando] = useState(false);
  async function baixar() {
    setGerando(true);
    try {
      const corpo = { titulo, subtitulo: subtitulo ?? null, tela, tabelas: tabelas() };
      const r = await api.post<Blob>("/proxy/exportacoes/tabelas", corpo, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeDoArquivo(r.headers["content-disposition"] as string | undefined, `${titulo}.xlsx`);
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
    <Button
      type="button"
      className={botaoPrimario}
      disabled={gerando || !linhas}
      onClick={() => void baixar()}
      title={linhas ? "Baixar em Excel as listas e tabelas deste modal (uma aba por tabela)" : "Nenhuma linha para exportar"}
    >
      <Download className="size-4" />
      {gerando ? "Exportando…" : "Exportar"}
    </Button>
  );
}
