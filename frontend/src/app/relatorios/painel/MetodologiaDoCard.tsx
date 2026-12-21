"use client";

import { Fragment, useState } from "react";
import { Info } from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { Quadradinho, useRotulosDoGrafico } from "../components/GraficoRealizadoOrcado";
import { valorCurto } from "../indicadores/TabelaIndicadores";
import type { BlocoPainel, ItemPainel, MarcacaoComparavel } from "../services/relatoriosService";
import type { ComparacaoDoCard, FormatacaoDoCard } from "./PainelContent";

const numero = (casas: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas, signDisplay: "negative" });
const n1 = numero(1);
const n2 = numero(2);

/** A variação como no destaque do desvio do card (+6,5% / -7,5%). */
const variacao = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${n1.format(v * 100)}%`);

/** O comportamento do card, com iniciais maiúsculas (como no gráfico do indicador). */
const COMPORTAMENTO: Record<string, string> = { "↑": "Quanto Maior, Melhor", "↓": "Quanto Menor, Melhor", "=": "Acompanhamento", "-": "Sem Sentido Definido" };

/** Uma linha da tabela: o rótulo (com o quadradinho do cenário, nos cards PROVA), a unidade e os valores do Atual e do Acumulado. */
type Linha = { rotulo: string; cor?: string; unidade: string; mes: string; acumulado: string };
type Grupo = { titulo: string; linhas: Linha[] };

/**
 * O botão da Metodologia do card (02/12/2026, pedido do Adão; antes, a Metodologia e o comportamento escritos à direita do
 * nome): o ícone, no lugar dela, abre o modal. Fica fora do Copiar como Imagem e do PDF (data-fora-da-imagem). O clique no
 * botão e no modal (que o React passa aos blocos de cima, mesmo no portal) não chega ao bloco dos Relatórios Executivos e dos
 * Painéis, que se amplia com o clique na apresentação.
 */
export function BotaoDaMetodologia(props: {
  i: ItemPainel;
  rotuloMes: string;
  rotuloAcumulado: string;
  fm: FormatacaoDoCard;
  fa: FormatacaoDoCard;
  comparacoes?: ComparacaoDoCard[];
  /** Sem a coluna do Atual (18/12/2026: os cards só com o Acumulado, no Realizado por Obra). */
  soAcumulado?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <span data-fora-da-imagem className="shrink-0 self-center" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setAberto(true)}
        title="Metodologia"
        aria-label={`Metodologia de ${props.i.titulo}`}
        className="inline-flex size-7 items-center justify-center rounded-sm text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
      >
        <Info className="size-4" />
      </button>
      {aberto ? <MetodologiaDoCard {...props} onFechar={() => setAberto(false)} /> : null}
    </span>
  );
}

/**
 * O modal da Metodologia de um card (02/12/2026): a Metodologia (a fórmula por extenso), o percentual sob o realizado, o
 * departamento (nos cards de indicador; 07/12/2026, a Reformulação dos Indicadores: o valor vem em `grupo`) e o comportamento;
 * embaixo, os valores usados no Atual (o mês) e no Acumulado — os do card (o
 * realizado, o orçado ou os cenários dos cards PROVA, a variação e o percentual), nos números do card, e os de cada termo da
 * Metodologia (os indicadores da fórmula e do percentual), na unidade do indicador.
 */
function MetodologiaDoCard({
  i,
  rotuloMes,
  rotuloAcumulado,
  fm,
  fa,
  comparacoes,
  soAcumulado = false,
  onFechar,
}: {
  i: ItemPainel;
  rotuloMes: string;
  rotuloAcumulado: string;
  fm: FormatacaoDoCard;
  fa: FormatacaoDoCard;
  comparacoes?: ComparacaoDoCard[];
  soAcumulado?: boolean;
  onFechar: () => void;
}) {
  const colunas = soAcumulado ? 3 : 4;
  const rotulos = useRotulosDoGrafico();
  const prova = comparacoes?.length ? comparacoes : null;
  const unidade = fm.unidade === fa.unidade ? fm.unidade : `${fm.unidade} / ${fa.unidade}`;
  const percentual = (b: BlocoPainel) => (b.base === null ? "—" : `${(i.base?.casas === 2 ? n2 : n1).format(b.base * 100)}%`);

  // O card: o realizado, o comparado (o orçado ou cada cenário PROVA) com a variação, e o percentual sob o realizado.
  const doCard: Linha[] = [
    { rotulo: rotulos.realizado, unidade, mes: fm.formatarCurto(i.mes.realizado), acumulado: fa.formatarCurto(i.acumulado.realizado) },
    ...(prova
      ? prova.flatMap((c): Linha[] => [
          { rotulo: c.rotulo, cor: c.cor, unidade, mes: fm.formatarCurto(c.mes.orcado), acumulado: fa.formatarCurto(c.acumulado.orcado) },
          { rotulo: `Variação vs. ${c.rotulo}`, unidade: "%", mes: variacao(c.mes.vsOrcado), acumulado: variacao(c.acumulado.vsOrcado) },
        ])
      : [
          { rotulo: rotulos.orcado, unidade, mes: fm.formatarCurto(i.mes.orcado), acumulado: fa.formatarCurto(i.acumulado.orcado) },
          { rotulo: `Variação vs. ${rotulos.orcado}`, unidade: "%", mes: variacao(i.mes.vsOrcado), acumulado: variacao(i.acumulado.vsOrcado) },
        ]),
    ...(i.base ? [{ rotulo: `Percentual ${i.base.rotulo}`, unidade: "%", mes: percentual(i.mes), acumulado: percentual(i.acumulado) }] : []),
  ];
  // Cada termo: o realizado e o comparado (o orçado ou cada cenário PROVA), na unidade do indicador.
  const doCenario = (t: NonNullable<ItemPainel["termos"]>[number], m: MarcacaoComparavel | undefined) => (m ? t.prova?.[m] : undefined);
  const termos: Grupo[] = (i.termos ?? []).map((t) => {
    const f = (v: number | null) => valorCurto({ unidade: t.unidade ?? "" }, v);
    const und = t.unidade ?? "";
    return {
      titulo: t.nome,
      linhas: [
        { rotulo: rotulos.realizado, unidade: und, mes: f(t.mes.realizado), acumulado: f(t.acumulado.realizado) },
        ...(prova
          ? prova.map((c): Linha => {
              const v = doCenario(t, c.marcacao);
              return { rotulo: c.rotulo, cor: c.cor, unidade: und, mes: f(v?.mes ?? null), acumulado: f(v?.acumulado ?? null) };
            })
          : [{ rotulo: rotulos.orcado, unidade: und, mes: f(t.mes.orcado), acumulado: f(t.acumulado.orcado) }]),
      ],
    };
  });
  const grupos: Grupo[] = [{ titulo: i.titulo, linhas: doCard }, ...termos];
  // "do Orçado" (ou do Comparado, do Forecast…) ou, nos cards PROVA, "de cada cenário".
  const doComparado = prova ? "de cada cenário" : `do ${rotulos.orcado}`;

  return (
    <Dialog open onOpenChange={(a) => (a ? undefined : onFechar())}>
      {/* Acima da apresentação em tela inteira e do bloco ampliado dos Relatórios Executivos (z-60 e z-70). */}
      <DialogContent className="z-[80] w-[min(52rem,calc(100%_-_2rem))] max-w-none gap-4 rounded-sm sm:max-w-none">
        <DialogHeader>
          <DialogTitle className="text-lg font-extrabold text-gray-900">{`Metodologia de ${i.titulo}`}</DialogTitle>
        </DialogHeader>
        <div className="space-y-1 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
          <p>
            <span className="font-semibold text-gray-900">Metodologia: </span>
            {i.metodologia || "—"}
          </p>
          {i.percentual && i.base ? (
            <p>
              <span className="font-semibold text-gray-900">Percentual {i.base.rotulo}: </span>
              {i.percentual}
            </p>
          ) : null}
          {i.grupo ? (
            <p>
              <span className="font-semibold text-gray-900">Departamento: </span>
              {i.grupo}
            </p>
          ) : null}
          <p>
            <span className="font-semibold text-gray-900">Comportamento: </span>
            <span className="font-bold">{i.sentido}</span> {COMPORTAMENTO[i.sentido] ?? "Acompanhamento"}
          </p>
        </div>
        <div className="overflow-x-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
          <table className="tabela-sig w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs font-bold text-gray-900">
                <th className="px-3 py-2">Valores Usados</th>
                <th className="px-3 py-2">Und.</th>
                {soAcumulado ? null : <th className="px-3 py-2 text-right">Atual · {rotuloMes}</th>}
                <th className="px-3 py-2 text-right">Acumulado · {rotuloAcumulado}</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g, k) => (
                <Fragment key={`${k}|${g.titulo}`}>
                  {k === 1 ? (
                    <tr className="border-b border-gray-200">
                      <td colSpan={colunas} className="px-3 pt-3 text-xs font-bold text-gray-900">
                        Termos da Metodologia
                      </td>
                    </tr>
                  ) : null}
                  <tr className="border-b border-gray-100 bg-gray-50">
                    <td colSpan={colunas} className="px-3 font-semibold text-gray-900">
                      {g.titulo}
                    </td>
                  </tr>
                  {g.linhas.map((l) => (
                    <tr key={l.rotulo} className="border-b border-gray-100 text-gray-700">
                      <td className="px-3 pl-6">
                        <span className="inline-flex items-center gap-1.5">
                          {l.cor ? <Quadradinho cor={l.cor} /> : null}
                          {l.rotulo}
                        </span>
                      </td>
                      <td className="px-3 whitespace-nowrap">{l.unidade}</td>
                      {soAcumulado ? null : <td className="px-3 text-right whitespace-nowrap">{l.mes}</td>}
                      <td className="px-3 text-right whitespace-nowrap">{l.acumulado}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-600">
          {termos.length ? (
            <>
              {soAcumulado
                ? "O valor do card é a Metodologia com o acumulado de cada termo no período (pelo modo de acumular dele, no cadastro dos Indicadores). "
                : "O valor do card é a Metodologia com os valores dos termos: no Atual, os do mês; no Acumulado, o acumulado de cada indicador no período (pelo modo de acumular dele, no cadastro dos Indicadores). "}
              O valor {doComparado} é a mesma conta sobre os valores dele.{" "}
            </>
          ) : null}
          A variação é o {rotulos.realizado} sobre o valor {doComparado}, menos 1 (com esse valor negativo, o sinal se inverte).
        </p>
      </DialogContent>
    </Dialog>
  );
}
