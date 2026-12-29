"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type { Opcao } from "../services/edicaoService";
import { nomesDasLinhas, parcelasDaMetodologia, textoDaMetodologia, type Parcela } from "./metodologiaDaDRE";

/**
 * O editor da Metodologia de uma linha da Estrutura da DRE (21/12/2026, base teste 3600, pedido do Adão: no modelo dos Indicadores e
 * dos Rateios). No alto, a Metodologia por extenso, linha a linha, como a dos Indicadores; embaixo, uma parcela por linha, como os
 * destinos das Regras de Rateio: Somar ou Subtrair, a linha da DRE e o botão de tirar; "Adicionar Linha" inclui outra. Grava o texto
 * com os códigos ("A + B - C"). As opções: as linhas da DRE do exercício (o código, a descrição e, nos grupos, a sigla do grupo, a da
 * atribuição e o tipo).
 */

const classeSelect = "h-9 w-full min-w-0 rounded-sm border border-gray-300 bg-white px-2 text-sm";
/** O recuo do tipo na lista (os espaços que não somem), para a estrutura aparecer nas opções. */
const RECUO: Record<string, string> = { SUBTOTAL: "   ", ITEM: "      " };
const SINAIS: Array<{ valor: 1 | -1; rotulo: string }> = [
  { valor: 1, rotulo: "Somar" },
  { valor: -1, rotulo: "Subtrair" },
];

/** Uma parcela na edição: a linha ainda sem escolha tem o código vazio (não entra no texto). */
type Linha = Parcela;

export function EditorMetodologia({
  id,
  valor,
  onMuda,
  opcoes,
  travado,
}: {
  id?: string;
  valor: string;
  onMuda: (v: string) => void;
  opcoes: Opcao[];
  travado?: boolean;
}) {
  const linhasDaDRE = useMemo(
    () => opcoes.map((o) => ({ codigo: o.valor, descricao: o.rotulo, grupoSigla: o.grupos?.[0] ?? "", atribuicaoSigla: o.grupos?.[1] || null, tipo: o.grupos?.[2] ?? "" })),
    [opcoes],
  );
  const nomes = useMemo(() => nomesDasLinhas(linhasDaDRE), [linhasDaDRE]);
  // As parcelas na edição; nulas: a Metodologia gravada tem o que as parcelas não mostram (fica no texto, como está).
  const [linhas, setLinhas] = useState<Linha[] | null>(() => parcelasDaMetodologia(valor));

  if (linhas === null) {
    return (
      <div className="space-y-1.5" id={id}>
        <Input value={valor} disabled={travado} onChange={(e) => onMuda(e.target.value)} className="rounded-sm font-mono text-xs" />
        <p className="text-xs text-gray-500">Esta Metodologia tem um número ou uma forma que as linhas não mostram: ela fica no texto, com os códigos.</p>
      </div>
    );
  }

  const mudar = (novas: Linha[]) => {
    setLinhas(novas);
    onMuda(textoDaMetodologia(novas.filter((l) => l.codigo)));
  };
  const nome = (codigo: string) => nomes.get(codigo) ?? codigo;
  const completas = linhas.filter((l) => l.codigo);
  const repetidas = new Set(completas.map((l) => l.codigo)).size !== completas.length;

  return (
    <div className="space-y-2" id={id}>
      {/* A Metodologia por extenso, linha a linha (como a dos Indicadores). */}
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-sm border border-gray-300 bg-white px-2 py-1.5">
        {completas.length === 0 ? (
          <span className="text-sm text-gray-400">{travado ? "—" : "Nenhuma linha: use Adicionar Linha para incluir as linhas que esta soma ou subtrai."}</span>
        ) : (
          completas.map((l, k) => (
            <span key={k} className="flex items-center gap-1.5">
              {k > 0 || l.sinal < 0 ? <span className="px-0.5 text-sm font-bold text-gray-900">{l.sinal < 0 ? "−" : "+"}</span> : null}
              <span className="rounded-sm border border-gray-200 bg-yellow-50 px-1.5 py-0.5 text-xs text-gray-900">{nome(l.codigo)}</span>
            </span>
          ))
        )}
      </div>
      {travado ? null : (
        <>
          {/* As parcelas (como os destinos das Regras de Rateio): a operação, a linha e o botão de tirar. */}
          {linhas.length ? (
            <div className="hidden grid-cols-[8rem_minmax(0,1fr)_2rem] gap-2 text-xs font-medium text-gray-600 sm:grid">
              <span>Operação</span>
              <span>Linha da DRE</span>
              <span />
            </div>
          ) : null}
          {linhas.map((l, i) => (
            <div key={i} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_2rem]">
              <select
                aria-label={`Operação ${i + 1}`}
                value={l.sinal}
                onChange={(e) => mudar(linhas.map((x, j) => (j === i ? { ...x, sinal: Number(e.target.value) as 1 | -1 } : x)))}
                className={classeSelect}
              >
                {SINAIS.map((s) => (
                  <option key={s.valor} value={s.valor}>
                    {s.rotulo}
                  </option>
                ))}
              </select>
              <select
                aria-label={`Linha da DRE ${i + 1}`}
                value={l.codigo}
                onChange={(e) => mudar(linhas.map((x, j) => (j === i ? { ...x, codigo: e.target.value } : x)))}
                className={`${classeSelect} ${l.codigo ? "" : "text-gray-500"}`}
              >
                <option value="">Escolha a Linha</option>
                {/* A linha gravada que não está mais nas opções (inativa), para não sumir da escolha. */}
                {l.codigo && !nomes.has(l.codigo) ? <option value={l.codigo}>{l.codigo} (inativa ou de outro exercício)</option> : null}
                {linhasDaDRE.map((o) => (
                  <option key={o.codigo} value={o.codigo}>
                    {RECUO[o.tipo] ?? ""}
                    {nome(o.codigo)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Tirar a linha"
                title="Tirar a linha"
                onClick={() => mudar(linhas.filter((_, j) => j !== i))}
                className="rounded-sm p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-900"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="rounded-sm" onClick={() => setLinhas([...linhas, { sinal: 1, codigo: "" }])}>
            <Plus className="size-4" />
            Adicionar Linha
          </Button>
          {repetidas ? <p className="text-xs text-red-700">Uma linha aparece mais de uma vez.</p> : null}
        </>
      )}
    </div>
  );
}
