"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Carregando } from "@/components/shared/Estados";
import { ExportarDoModal, tabelaDoModal } from "@/components/shared/ExportarDoModal";
import { RodapeComMeses, type NavegacaoDosMeses } from "@/components/shared/NavegacaoDosMeses";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { inteiro } from "../../utils/formatacao";
import { dreService, mensagemDeErro, type LinhaVolume } from "../services/dreService";
import { plural } from "@/lib/texto";

type Props = {
  anoMes: string;
  /** Código da linha de volume da DRE (ex.: P.PRODUCAO_DO_PRE_FABRICADO_M). */
  linha: string;
  /** Sem unidade, o consolidado. */
  unidade?: number;
  /** A obra (o centro 1.98 ou 1.99, 30/10/2026): só os registros dela, na aba Obras. */
  obra?: string;
  /** As obras de uma venda (03/11/2026: o Realizado por Obra, com as obras numeradas): só os registros delas, pelo código. */
  obras?: string[];
  /** "Consolidado", "Matriz"… para o título. */
  nomeVisao: string;
  /** O mês no título ("AGO/26"), quando a tela mostra vários meses (Resultados). */
  rotuloMes?: string;
  /** O valor apurado da linha, para avisar quando as listas mudaram depois da apuração. */
  valorApurado: string | null;
  onFechar: () => void;
  /** O mês anterior e o seguinte da mesma linha (08/12/2026, pedido do Adão: as telas com vários meses), no centro do rodapé. */
  navegacao?: NavegacaoDosMeses | null;
};

const quantidade = (v: number | null, medida: string | null) =>
  v === null
    ? "—"
    : v.toLocaleString("pt-BR", medida === "d" || medida === "und" ? { maximumFractionDigits: 2 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * As listas operacionais que formam uma linha de volume da DRE (Produção,
 * Pistas, Metalurgia, Expedição, Montagem, Acompanhamento), somadas por obra,
 * pela mesma regra da aba Totais que a apuração usa.
 */
export function VolumesDialog({ anoMes, linha, unidade, obra, obras, nomeVisao, valorApurado, onFechar, rotuloMes, navegacao }: Props) {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["dre", anoMes, "volumes", linha, unidade ?? "consolidado", obra ?? "", obras?.join(",") ?? ""],
    queryFn: () => dreService.volumes(anoMes, linha, unidade, obra, obras),
  });
  const medida = data?.medida ?? null;
  const difere = data && valorApurado !== null && Math.abs(Number(data.total) - Number(valorApurado)) >= 0.005;
  const registros = data ? data.linhas.reduce((n, l) => n + l.registros, 0) : 0;

  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      {/* Posição em pixels inteiros e área de rolagem em camada própria, como os modais da Receita Prévia (a tela não pisca ao rolar). */}
      <DialogContent className="top-8 left-[round(down,calc((100%_-_min(72rem,calc(100%_-_2rem)))_/_2),1px)] flex max-h-[calc(100vh-4rem)] w-[min(72rem,calc(100%_-_2rem))] max-w-none translate-x-0 translate-y-0 flex-col gap-3 overflow-hidden rounded-sm sm:max-w-none">
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {nomeVisao} · {data?.linha ?? "Volume"}
            {rotuloMes ? ` · ${rotuloMes}` : ""}
          </DialogTitle>
          <DialogDescription>
            {data ? `${inteiro(registros)} ${plural(registros, "registro", "registros")} das listas, ` : ""}{plural(data ? registros : 0, "somado", "somados")} por obra, pela regra da aba Totais
            {data && data.destinos.length > 0 ? ` (${data.destinos.join("; ")})` : ""}.
          </DialogDescription>
        </DialogHeader>
        {difere ? (
          <p className="shrink-0 rounded-sm border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
            As listas mudaram depois da apuração: somam {quantidade(Number(data.total), medida)}, e a DRE apurou {quantidade(Number(valorApurado), medida)}.
            Reapure a competência para atualizar a DRE.
          </p>
        ) : null}
        {isError ? <p className="text-sm text-red-700">{mensagemDeErro(error, "Erro ao carregar as listas.")}</p> : null}
        {isPending ? (
          <Carregando linhas={4} />
        ) : data && data.linhas.length > 0 ? (
          <Tabela linhas={data.linhas} medida={medida} />
        ) : data ? (
          <p className="text-sm text-gray-600">Nenhum registro nas listas para esta linha.</p>
        ) : null}
        {/* O Exportar (07/12/2026, pedido do Adão), no canto de baixo, à direita: a tabela inteira, com o total. No centro, o mês
            anterior e o seguinte (08/12/2026). */}
        <RodapeComMeses
          navegacao={navegacao}
          rotulo="as listas"
          direita={
            <ExportarDoModal
              titulo={`${nomeVisao} · ${data?.linha ?? "Volume"} · ${rotuloMes ?? `${anoMes.slice(5)}/${anoMes.slice(0, 4)}`}`}
              subtitulo={data ? `Os registros das listas operacionais, somados por obra, pela regra da aba Totais${data.destinos.length > 0 ? ` (${data.destinos.join("; ")})` : ""}.` : null}
              linhas={data?.linhas.length ?? 0}
              tabelas={() => (data ? [tabelaDoModal("Listas por Obra", colunasDosVolumes(data.linhas, medida), data.linhas, ["quantidade", "registros"])] : [])}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

/** As colunas da tabela (o Destino e a Linha só quando variam ou existem). */
function colunasDosVolumes(linhas: LinhaVolume[], medida: string | null): Coluna<LinhaVolume>[] {
  const algum = (f: (l: LinhaVolume) => unknown) => linhas.some((l) => f(l) !== null && f(l) !== undefined && f(l) !== "");
  const cs: Coluna<LinhaVolume>[] = [
    // A obra fica com a largura que sobra; as demais, na largura do conteúdo.
    { chave: "obra", rotulo: "Obra", classe: "w-full min-w-48", valor: (l) => l.obra, texto: (l) => (l.obra ? [l.obra, l.obraNome].filter(Boolean).join(" · ") : "sem obra") },
  ];
  if (new Set(linhas.map((l) => l.destino)).size > 1) cs.push({ chave: "destino", rotulo: "Destino", classe: "w-px", valor: (l) => l.destino });
  if (algum((l) => l.linha)) cs.push({ chave: "linha", rotulo: "Linha", classe: "w-px", valor: (l) => l.linha });
  cs.push({
    chave: "quantidade",
    rotulo: medida ? `Quantidade (${medida})` : "Quantidade",
    tipo: "numero",
    alinhamento: "direita",
    classe: "w-px",
    valor: (l) => Number(l.quantidade),
    texto: (l) => quantidade(Number(l.quantidade), medida),
  });
  cs.push({ chave: "registros", rotulo: "Registros", tipo: "numero", alinhamento: "direita", classe: "w-px", valor: (l) => l.registros, texto: (l) => inteiro(l.registros) });
  return cs;
}

function Tabela({ linhas, medida }: { linhas: LinhaVolume[]; medida: string | null }) {
  const colunas = useMemo(() => colunasDosVolumes(linhas, medida), [linhas, medida]);
  const tabela = useTabelaFiltravel(linhas, colunas);
  const primeiraSomada = colunas.findIndex((c) => c.chave === "quantidade");
  const soma = (c: Coluna<LinhaVolume>) => tabela.filtradas.reduce((a, l) => a + (Number(c.valor?.(l)) || 0), 0);

  return (
    // Só esta área rola; os rótulos da tabela ficam presos no topo dela.
    <div className="min-h-0 flex-1 overflow-auto will-change-transform">
      <table className="tabela-sig w-full border-collapse text-sm">
        {tabela.cabecalho}
        <tbody>
          {tabela.visiveis.length === 0 ? (
            <SemResultado colunas={colunas.length} onLimpar={tabela.limpar} />
          ) : (
            tabela.visiveis.map((l) => (
              <tr key={`${l.obra}|${l.destino}|${l.linha}`} className="border-b border-gray-100 align-top">
                {colunas.map((c) => (
                  <td key={c.chave} className={`px-3 py-2 ${c.alinhamento === "direita" ? "text-right whitespace-nowrap" : "whitespace-nowrap"}`}>
                    {c.chave === "obra" ? (
                      l.obra ? (
                        <div title={l.obraNome ?? undefined}>
                          <span className="font-medium text-gray-900">{l.obra}</span>
                          {/* O nome não alarga a coluna: ocupa a largura que ela tiver e corta o resto. */}
                          {l.obraNome ? (
                            <div className="relative h-4">
                              <div className="absolute inset-x-0 truncate text-xs text-gray-500">{l.obraNome}</div>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-gray-400">sem obra</span>
                      )
                    ) : (
                      <span className="text-gray-700">{c.texto?.(l) ?? String(c.valor?.(l) ?? "—")}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {tabela.visiveis.length > 1 ? (
          <tfoot>
            <tr className="border-t border-gray-300 bg-gray-50 font-bold text-gray-900">
              <td className="px-3 py-2" colSpan={primeiraSomada}>
                {tabela.total !== tabela.totalGeral ? `Total filtrado (${tabela.total} de ${tabela.totalGeral})` : "Total"}
              </td>
              {colunas.slice(primeiraSomada).map((c) => (
                <td key={c.chave} className="px-3 py-2 text-right whitespace-nowrap">
                  {c.chave === "quantidade" ? quantidade(soma(c), medida) : inteiro(soma(c))}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
