"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { DataTable } from "@/components/shared/DataTable";
import { Parametros } from "@/components/shared/Parametros";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { CadastroShell } from "@/app/cadastros-gerais/components/CadastroShell";
import { useEdicaoCadastro } from "@/app/cadastros-gerais/components/EdicaoCadastro";
import { ETAPA_DA_RECLASSIFICACAO, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo, etapasPara } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { cadastrosService, type ReclassificacaoFornecedor } from "@/app/cadastros-gerais/services/cadastrosService";

const POR_PAGINA_INICIAL = 50;
/** O cadastro inteiro vem de uma vez: o filtro e a ordem das colunas valem para todas as reclassificações. */
const TODOS = 5000;

const centro = (r: ReclassificacaoFornecedor) => `${r.centroCusto.codigoRM ?? "sem código"} · ${r.centroCusto.nomeRM}`;
const movimentos = (n: number, onde: string) => `${n.toLocaleString("pt-BR")} ${plural(n, "movimento", "movimentos")} ${onde}`;

const COLUNAS: Coluna<ReclassificacaoFornecedor>[] = [
  { chave: "fornecedor", rotulo: "Fornecedor", valor: (r) => r.fornecedor },
  { chave: "seta", rotulo: "", semFiltro: true },
  { chave: "centro", rotulo: "Centro de Custo Imperativo", valor: centro },
  { chave: "abertas", rotulo: "Competências Abertas", valor: (r) => r.movimentos.abertas },
  { chave: "fechadas", rotulo: "Competências Fechadas", valor: (r) => r.movimentos.fechadas },
  // Sem a coluna Motivo (08/12/2026, pedido do Adão): o motivo fica no modal.
  { chave: "situacao", rotulo: "Situação", valor: (r) => (r.ativo ? "Ativa" : "Inativa") },
];
const EDITAR: Coluna<ReclassificacaoFornecedor> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

/**
 * Cadastros Gerais › Contábil › Reclassificações por Fornecedor (13/11/2026, pedido do Adão; até 08/12/2026, Cadastros da Apuração ›
 * Reclassificações › Por Fornecedor): o fornecedor dos movimentos importados e o centro de custo imperativo, para onde a classificação
 * leva todos os movimentos dele. A contestação validada continua por cima.
 */
export function ReclassificacoesFornecedorContent() {
  useRegistrarAcessoTela("/cadastros-gerais/contabil/reclassificacoes-por-fornecedor");

  const edicao = useEdicaoCadastro("reclassificacoes-fornecedor");

  const { data, isPending, isError } = useQuery({
    queryKey: ["cadastros", "reclassificacoes-fornecedor", TODOS],
    queryFn: () => cadastrosService.reclassificacoesFornecedor({ pagina: 1, porPagina: TODOS }),
    placeholderData: keepPreviousData,
  });
  const colunas = useMemo(() => (edicao.pode ? [...COLUNAS, EDITAR] : COLUNAS), [edicao.pode]);
  const tabela = useTabelaFiltravel(data?.itens, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  return (
    <CadastroShell
      titulo="Reclassificações por Fornecedor"
      exportar={<ExportarTabela titulo="Cadastros · Reclassificações por Fornecedor" colunas={colunas} linhas={tabela.filtradas} />}
      tour={etapasPara(
        [
          {
            titulo: "Reclassificações por Fornecedor",
            texto:
              "Todos os movimentos do fornecedor vão para o centro de custo imperativo, seja qual for o centro em que o RM os lançou. Corrige os gastos de um fornecedor lançados em centros de custo diferentes.",
          },
          etapaDasAbas("Contábil"),
          etapaDaTabela("Cada fornecedor com o centro de custo imperativo, quantos movimentos ele tem nas competências abertas e nas fechadas, e a situação da regra."),
          etapaDoNovo("Novo", "Escolha o fornecedor, entre os dos movimentos já importados, e o centro de custo imperativo; as duas listas têm busca."),
          etapaDoEditar("O lápis edita a reclassificação; a exclusão fica dentro da edição."),
          {
            titulo: "Regras por Cima",
            texto:
              "Muda só o centro: as Reclassificações por Conta continuam valendo. A contestação validada e as Reclassificações por Contestação valem por cima das duas.",
          },
          {
            titulo: "Centro Corrigido",
            texto: "Nos modais dos movimentos, o centro corrigido tem um ícone ao lado, que abre o centro original, o do Cubo Contábil do RM.",
          },
          ETAPA_DA_RECLASSIFICACAO,
        ],
        edicao.pode,
      )}
      acoes={edicao.botaoNovo}
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={isPending}
    >
      <DataTable<ReclassificacaoFornecedor>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={isPending}
        error={isError ? "Erro ao carregar as reclassificações por fornecedor." : null}
        emptyMessage="Nenhuma reclassificação por fornecedor encontrada"
        emptyHint="Use “Novo” para cadastrar uma, ou ajuste os filtros para ver outros registros."
        columns={["Fornecedor", "", "Centro de Custo Imperativo", "Competências Abertas", "Competências Fechadas", "Situação", ...edicao.colunaEditar]}
        renderRow={(r) => (
          <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
            <td className="px-4 py-3 text-sm">
              <div className="font-medium break-words text-gray-900" title={r.fornecedor}>
                {r.fornecedor}
              </div>
            </td>
            <td className="px-2 py-3 text-gray-400">
              <ArrowRight className="size-4" />
            </td>
            <td className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="shrink-0 font-medium whitespace-nowrap text-gray-900">{r.centroCusto.codigoRM ?? "sem código"}</span>
                <span className="min-w-0 text-xs break-words text-gray-600" title={r.centroCusto.nomeRM}>
                  {r.centroCusto.nomeRM}
                </span>
              </div>
              <Parametros departamento={r.centroCusto.departamento} atribuicao={r.centroCusto.atribuicao} />
            </td>
            <td className="px-4 py-3 text-sm text-gray-700" title={movimentos(r.movimentos.abertas, "nas competências abertas")}>
              {r.movimentos.abertas.toLocaleString("pt-BR")}
            </td>
            <td className="px-4 py-3 text-sm text-gray-700" title={movimentos(r.movimentos.fechadas, "nas competências fechadas")}>
              {r.movimentos.fechadas.toLocaleString("pt-BR")}
            </td>
            <td className="px-4 py-3 text-sm text-gray-700">{r.ativo ? "Ativa" : "Inativa"}</td>
            {edicao.pode ? <td className="w-12 px-2 py-3">{edicao.botaoEditar(r.id)}</td> : null}
          </tr>
        )}
      />
      {edicao.dialogo}
    </CadastroShell>
  );
}
