"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import {
  mensagemDoErro,
  nomeDoArquivo,
} from "@/app/fechamento-mensal/[anoMes]/resultados/components/ExportarDRE";

import {
  acompanhamentoGastosService,
  type AlvoDoExtrato,
} from "../services/acompanhamentoGastosService";

/**
 * O Exportar do extrato e do Cubo Contábil do Acompanhamento dos Gastos (21/12/2026, como o dos Resultados): um Excel com as Movimentações
 * (os lançamentos do extrato) numa aba e os Detalhes (os movimentos, um a um) em outra. No Cubo Contábil, o `recorte` deixa só a conta (e o
 * centro e a filial, com a caixa marcada).
 */
export function ExportarDoExtrato({
  ano,
  mes,
  linha,
  alvo,
  recorte,
}: {
  ano: number;
  mes: number;
  linha: string;
  alvo: AlvoDoExtrato;
  recorte?: {
    conta: string;
    centro?: string | null;
    filial?: number | null;
    semCentro?: boolean;
  };
}) {
  const [gerando, setGerando] = useState(false);
  async function baixar() {
    setGerando(true);
    try {
      const r = await acompanhamentoGastosService.exportarExtrato(
        ano,
        mes,
        linha,
        alvo,
        recorte,
      );
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeDoArquivo(
        r.headers["content-disposition"] as string | undefined,
        `Extrato ${ano}-${String(mes).padStart(2, "0")}.xlsx`,
      );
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
      disabled={gerando}
      onClick={() => void baixar()}
      title="Baixar em Excel: as movimentações numa aba e os detalhes, um a um, em outra"
    >
      <Download className="size-4" />
      {gerando ? "Exportando…" : "Exportar"}
    </Button>
  );
}
