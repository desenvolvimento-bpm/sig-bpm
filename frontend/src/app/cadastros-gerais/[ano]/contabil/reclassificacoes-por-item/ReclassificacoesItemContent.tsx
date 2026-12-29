"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";

import { DataTable } from "@/components/shared/DataTable";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { CadastroShell } from "@/app/cadastros-gerais/components/CadastroShell";
import { ETAPA_DA_RECLASSIFICACAO, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo, etapasPara } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { vigenciaTexto } from "@/app/cadastros-gerais/services/redistribuicoesService";
import { reclassificacoesItemService, type ReclassificacaoItem } from "@/app/cadastros-gerais/services/reclassificacoesItemService";
import { moeda } from "./ProdutosDialog";
import { ReclassificacaoItemDialog } from "./ReclassificacaoItemDialog";

const POR_PAGINA_INICIAL = 50;
const produtoTexto = (p: { codigo: string; descricao: string | null }) => (p.descricao ? `${p.codigo} · ${p.descricao}` : p.codigo);

const COLUNAS: Coluna<ReclassificacaoItem>[] = [
  { chave: "nome", rotulo: "Nome", valor: (r) => r.nome },
  { chave: "contas", rotulo: "Contas de Origem", valor: (r) => r.contas.length, texto: (r) => r.contas.map((c) => c.rotulo).join("; "), tipo: "numero", alinhamento: "direita" },
  { chave: "destino", rotulo: "Conta de Destino", valor: (r) => r.destino.rotulo },
  { chave: "produtos", rotulo: "Produtos", valor: (r) => r.produtos.length, texto: (r) => r.produtos.map(produtoTexto).join("; "), tipo: "numero", alinhamento: "direita" },
  { chave: "vigencia", rotulo: "Vigência", valor: (r) => r.vigenciaInicio, texto: vigenciaTexto },
  { chave: "competencias", rotulo: "Competências", valor: (r) => r.competencias.length, texto: (r) => r.competencias.join(", "), tipo: "numero", alinhamento: "direita" },
  { chave: "valor", rotulo: "Valor Reclassificado", valor: (r) => r.valor, texto: (r) => moeda(r.valor), tipo: "numero", alinhamento: "direita" },
  { chave: "situacao", rotulo: "Situação", valor: (r) => (r.ativo ? "Ativa" : "Inativa") },
];
const EDITAR: Coluna<ReclassificacaoItem> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

/**
 * Cadastros Gerais › Contábil › Reclassificações por Item (12/12/2026, pedido do Adão): as regras que levam a parte dos itens dos produtos
 * marcados, nos movimentos das Contas da DRE de origem, à Conta da DRE de destino (do mesmo grupo e da mesma atribuição), na vigência.
 */
export function ReclassificacoesItemContent() {
  useRegistrarAcessoTela("/cadastros-gerais/contabil/reclassificacoes-por-item");
  const { hasPermission } = usePermissions();
  const pode = hasPermission("cadastro_contabil.reclassificacoes_item:editar");
  // undefined: fechado; null: nova; a reclassificação: editando.
  const [aberto, setAberto] = useState<ReclassificacaoItem | null | undefined>(undefined);

  const lista = useQuery({ queryKey: ["cadastros", "reclassificacoes-item", "lista"], queryFn: reclassificacoesItemService.listar });
  const opcoes = useQuery({ queryKey: ["cadastros", "reclassificacoes-item", "opcoes"], queryFn: reclassificacoesItemService.opcoes });
  const colunas = useMemo(() => (pode ? [...COLUNAS, EDITAR] : COLUNAS), [pode]);
  const tabela = useTabelaFiltravel(lista.data, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  return (
    <CadastroShell
      titulo="Reclassificações por Item"
      exportar={<ExportarTabela titulo="Cadastros · Contábil · Reclassificações por Item" colunas={colunas} linhas={tabela.filtradas} />}
      tour={etapasPara(
        [
          {
            titulo: "Reclassificações por Item",
            texto:
              "Nos movimentos das Contas da DRE de origem, a parte dos itens dos produtos marcados vai à Conta da DRE de destino, do mesmo grupo e da mesma atribuição, nas competências da vigência.",
          },
          etapaDasAbas("Contábil"),
          etapaDaTabela(
            "Cada regra com as Contas de Origem e os Produtos (pare o mouse sobre a quantidade para ver os nomes; o Exportar também os traz), a Conta de Destino, a vigência, as competências em que já valeu e o Valor Reclassificado.",
          ),
          etapaDoNovo(
            "Novo",
            "Abre o modal da reclassificação: o Nome, as Contas da DRE de Origem, a de Destino, os Produtos e a vigência. As contas e os produtos se incluem pela busca ou pela lupa.",
          ),
          etapaDoEditar(
            "O lápis edita a reclassificação; a exclusão fica dentro da edição. A regra usada numa competência apurada ou fechada não se exclui: encerre a vigência.",
          ),
          {
            titulo: "Como se Divide",
            texto:
              "O movimento se divide: a Conta de Destino leva a parte dos itens dos produtos marcados, e o resto fica na conta dele. O centro, a unidade e o rateio não mudam, e os totais do grupo e da atribuição também não.",
          },
          {
            titulo: "Regras por Cima",
            texto:
              "A Redistribuição de Gastos vale por cima. Os movimentos reclassificados por item não podem ser contestados: no Cubo Contábil, a coluna Ações mostra a etiqueta Reclassificação por Item.",
          },
          ETAPA_DA_RECLASSIFICACAO,
        ],
        pode,
      )}
      acoes={
        pode ? (
          <Button type="button" onClick={() => setAberto(null)} disabled={!opcoes.data} className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm">
            <Plus className="size-4" />
            Novo
          </Button>
        ) : null
      }
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={lista.isPending}
    >
      <DataTable<ReclassificacaoItem>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={lista.isPending}
        error={lista.isError ? "Erro ao carregar as reclassificações por item." : null}
        emptyMessage="Nenhuma reclassificação por item cadastrada"
        emptyHint="Use “Novo” para cadastrar uma, ou ajuste os filtros para ver outros registros."
        columns={colunas.map((c) => c.rotulo)}
        renderRow={(r) => (
          <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
            <td className="px-4 py-3 text-sm font-medium text-gray-900">
              <div className="break-words" title={r.motivo ? `${r.nome}\n${r.motivo}` : r.nome}>
                {r.nome}
              </div>
            </td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.contas.map((c) => c.rotulo).join("\n")}>
              {r.contas.length} {plural(r.contas.length, "conta", "contas")}
            </td>
            <td className="px-4 py-3 text-sm text-gray-900">
              <div className="break-words" title={r.destino.rotulo}>
                {r.destino.descricao}
              </div>
              <div className="text-xs break-words text-gray-500">{[r.destino.grupo, r.destino.atribuicao].filter(Boolean).join(" · ")}</div>
            </td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.produtos.map(produtoTexto).join("\n")}>
              {r.produtos.length} {plural(r.produtos.length, "produto", "produtos")}
            </td>
            <td className="px-4 py-3 text-sm whitespace-nowrap text-gray-700">{vigenciaTexto(r)}</td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.competencias.join(", ") || "Ainda não valeu em nenhuma competência"}>
              {r.competencias.length}
            </td>
            <td
              className="px-4 py-3 text-right text-sm whitespace-nowrap text-gray-700"
              title={`${r.movimentos.toLocaleString("pt-BR")} ${plural(r.movimentos, "movimento", "movimentos")} com a parte na conta de destino`}
            >
              {moeda(r.valor)}
            </td>
            <td className="px-4 py-3 text-sm text-gray-700">{r.ativo ? "Ativa" : "Inativa"}</td>
            {pode ? (
              <td className="w-12 px-2 py-3">
                <button type="button" data-tour="editar-registro" onClick={() => setAberto(r)} disabled={!opcoes.data} title="Editar" className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900">
                  <Pencil className="size-4" />
                </button>
              </td>
            ) : null}
          </tr>
        )}
      />
      {aberto !== undefined && opcoes.data ? <ReclassificacaoItemDialog registro={aberto} opcoes={opcoes.data} pode={pode} onFechar={() => setAberto(undefined)} /> : null}
    </CadastroShell>
  );
}
