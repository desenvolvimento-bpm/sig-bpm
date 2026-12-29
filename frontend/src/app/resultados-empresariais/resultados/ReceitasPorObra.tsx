"use client";

import { useQuery } from "@tanstack/react-query";

import { DataTable } from "@/components/shared/DataTable";
import { ExportarTabela, type ColunaExportavel } from "@/components/shared/ExportarTabela";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { formato, mensagemDeErro, relatoriosService, type ObraDaReceita, type ReceitasPorObra } from "../services/relatoriosService";

/** A chave da aba Receitas por Obra (28/12/2026), a última da tela Resultados de Resultados Empresariais e do Fechamento Mensal. */
export const ABA_RECEITAS_POR_OBRA = "receitas_obras";

/** O valor em reais inteiros, como nas tabelas de Resultados; o que arredonda para zero, sem o sinal. */
const reais = (v: number) => {
  const t = formato.inteiro(v);
  return /[1-9]/.test(t) ? t : t.replace("-", "");
};

/** As colunas da tabela (e do Exportar): a obra, o nome, os centros, uma por receita líquida da Estrutura da DRE e o total. */
function colunasDa(dados: ReceitasPorObra | undefined): Coluna<ObraDaReceita>[] {
  const numero = (chave: string, rotulo: string, valor: (o: ObraDaReceita) => number): Coluna<ObraDaReceita> => ({
    chave,
    rotulo,
    tipo: "numero",
    alinhamento: "direita",
    classe: "!px-3",
    valor,
    texto: (o) => reais(valor(o)),
  });
  return [
    { chave: "obra", rotulo: "Obra", classe: "!px-3", valor: (o) => o.obra ?? o.numero },
    { chave: "nome", rotulo: "Nome", classe: "!px-3", valor: (o) => o.nome ?? "(fora do cadastro de obras)" },
    { chave: "centros", rotulo: "Centros de Custo", classe: "!px-3", valor: (o) => o.centros.join(", ") },
    ...(dados?.colunas ?? []).map((c) => numero(c.codigo, c.nome, (o) => o.valores[c.codigo] ?? 0)),
    numero("total", "Receita Líquida", (o) => o.total),
  ];
}

/**
 * A aba Receitas por Obra (28/12/2026, pedido do Adão): a consulta do mês (só com a aba aberta), as colunas e a tabela com os filtros —
 * a mesma tabela na tela e no Exportar, que a tela põe por último na barra de ações.
 */
export function useReceitasPorObra(ano: number | null | undefined, mes: number | null | undefined, ativa: boolean) {
  const consulta = useQuery({
    queryKey: ["relatorios", "receitas-por-obra", ano, mes],
    queryFn: () => relatoriosService.receitasPorObra(ano!, mes!),
    enabled: ativa && !!ano && !!mes,
  });
  const colunas = colunasDa(consulta.data);
  const tabela = useTabelaFiltravel(consulta.data?.obras, colunas);
  return { consulta, colunas, tabela };
}

/** O Exportar da aba: as obras que os filtros deixam, com as colunas da tabela. */
export function ExportarReceitasPorObra({ receitas }: { receitas: ReturnType<typeof useReceitasPorObra> }) {
  const dados = receitas.consulta.data;
  if (!dados) return null;
  return <ExportarTabela titulo={`Receitas por Obra · ${dados.rotuloMes}`} colunas={receitas.colunas as ColunaExportavel<ObraDaReceita>[]} linhas={receitas.tabela.filtradas} />;
}

/** A aba: a tabela das obras, com os filtros nos rótulos das colunas. */
export function ReceitasPorObraDosResultados({ receitas }: { receitas: ReturnType<typeof useReceitasPorObra> }) {
  const { consulta, colunas, tabela } = receitas;
  const dados = consulta.data;
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar as receitas por obra.")}</p>
      </div>
    );
  }
  if (!dados) return <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
  return (
    <div data-tour="receitas-por-obra">
    <QuadroTabela>
        <DataTable<ObraDaReceita>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={false}
          error={null}
          emptyMessage="Nenhuma obra com movimento no mês"
          columns={colunas.map((c) => c.rotulo)}
          renderRow={(o) => (
            <tr key={o.numero} className="border-b border-gray-100 hover:bg-gray-50">
              <td className="px-3 py-2 text-sm font-bold whitespace-nowrap text-gray-900">{o.obra ?? o.numero}</td>
              <td className="px-3 py-2 text-sm text-gray-700">{o.nome ?? <span className="text-gray-400">(fora do cadastro de obras)</span>}</td>
              <td className="px-3 py-2 text-xs whitespace-nowrap text-gray-500">{o.centros.join(", ")}</td>
              {dados.colunas.map((c) => (
                <td key={c.codigo} className={`px-3 py-2 text-right text-sm whitespace-nowrap ${o.valores[c.codigo] ? "text-gray-900" : "text-gray-400"}`}>
                  {reais(o.valores[c.codigo] ?? 0)}
                </td>
              ))}
              <td className="px-3 py-2 text-right text-sm font-bold whitespace-nowrap text-gray-900">{reais(o.total)}</td>
            </tr>
          )}
        />
    </QuadroTabela>
    </div>
  );
}

/**
 * A etapa da aba no tour do Sobre Esta Tela (28/12/2026, pedido do Adão: o Sobre em tour), nas duas telas Resultados: a tabela das obras
 * (`data-tour="receitas-por-obra"`).
 */
export const ETAPA_DAS_RECEITAS_POR_OBRA: EtapaDoTour = {
  titulo: "Receitas por Obra",
  alvo: '[data-tour="receitas-por-obra"]',
  texto:
    "As obras com lançamento nos centros de obra no mês, a maior receita primeiro, com a receita líquida de cada natureza (Pré-Fabricado, Frete, Montagem, Complementar e Devoluções e Inventários) e o total.",
  semAlvo: "A tabela aparece depois de carregar as obras do mês.",
};
