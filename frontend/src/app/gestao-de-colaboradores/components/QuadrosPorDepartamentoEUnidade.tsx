"use client";

import { FaixaIndicadores } from "@/components/shared/FaixaIndicadores";
import { plural } from "@/lib/texto";

/** Uma linha dos quadros: a unidade e o departamento (com a ordem dos cadastros) e quantos colaboradores ela tem. */
export type ItemDosQuadros = {
  unidade: string | null;
  ordemDaUnidade: number | null;
  departamento: string | null;
  ordemDoDepartamento: number | null;
  quantidade: number;
};

const SEM = "Sem Departamento";
const SEM_UNIDADE = "Sem Unidade";
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/** Os colaboradores somados por nome (na ordem do cadastro; os sem cadastro, por último e pelo nome). */
function somar(itens: ItemDosQuadros[], nome: (i: ItemDosQuadros) => string | null, ordem: (i: ItemDosQuadros) => number | null, vazio: string) {
  const porNome = new Map<string, { nome: string; ordem: number; quantidade: number }>();
  for (const i of itens) {
    if (!i.quantidade) continue;
    const n = nome(i) ?? vazio;
    const x = porNome.get(n) ?? { nome: n, ordem: nome(i) ? (ordem(i) ?? 9999) : 10000, quantidade: 0 };
    x.quantidade += i.quantidade;
    porNome.set(n, x);
  }
  return [...porNome.values()].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Os totais de destaque por Unidade e por Departamento (18/11/2026, pedido do Adão) do Lançamento Inicial e do Quadro de Lotação ›
 * Realizado: desde 08/12/2026 (pedido do Adão, como as listas das importações do Fechamento Mensal), num card só (FaixaIndicadores),
 * numa linha — "Total 291 | Matriz 218 74,9% Filial 73 25,1% | Produção 219 75,3% …": o total e, com o percentual do total, as
 * unidades e os departamentos. O departamento é o do cadastro Departamentos (pelo grupo da DRE do centro de custo) e a unidade, a do
 * cadastro Unidades de Negócio, nas ordens deles. Os itens são os da tabela, com os filtros dela.
 */
export function QuadrosPorDepartamentoEUnidade({ itens }: { itens: ItemDosQuadros[] }) {
  const total = itens.reduce((s, i) => s + i.quantidade, 0);
  if (!total) return null;
  const numeros = (grupos: Array<{ nome: string; quantidade: number }>) =>
    grupos.map((g) => ({
      rotulo: g.nome,
      rotuloAntes: true,
      dica: `${g.nome}: ${g.quantidade.toLocaleString("pt-BR")} ${plural(g.quantidade, "colaborador", "colaboradores")}, ${pct(g.quantidade / total)} do total`,
      valor: (
        <>
          {g.quantidade.toLocaleString("pt-BR")} <span className="text-xs font-medium text-gray-500">{pct(g.quantidade / total)}</span>
        </>
      ),
    }));
  return (
    <FaixaIndicadores
      itens={[{ rotulo: "Total", rotuloAntes: true, valor: total.toLocaleString("pt-BR"), dica: `${total.toLocaleString("pt-BR")} ${plural(total, "colaborador", "colaboradores")}` }]}
      grupos={[
        { titulo: "Por Unidade", itens: numeros(somar(itens, (i) => i.unidade, (i) => i.ordemDaUnidade, SEM_UNIDADE)) },
        { titulo: "Por Departamento", itens: numeros(somar(itens, (i) => i.departamento, (i) => i.ordemDoDepartamento, SEM)) },
      ]}
    />
  );
}
