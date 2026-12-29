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
import { redistribuicoesService, vigenciaTexto, type Redistribuicao } from "@/app/cadastros-gerais/services/redistribuicoesService";
import { RedistribuicaoDialog } from "./RedistribuicaoDialog";

const POR_PAGINA_INICIAL = 50;
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`;
const destinosTexto = (r: Redistribuicao) => r.destinos.map((d) => `${d.centro}${d.conta ? ` (${d.conta})` : ""}: ${pct(d.percentual)}`).join("; ");

const COLUNAS: Coluna<Redistribuicao>[] = [
  { chave: "nome", rotulo: "Nome", valor: (r) => r.nome },
  { chave: "departamento", rotulo: "Departamento da DRE", valor: (r) => r.departamentos.join("; ") || "Todos" },
  // A quantidade de contas, como nos Fornecedores (25/11/2026, pedido do Adão); o arquivo e a dica levam os nomes.
  { chave: "contas", rotulo: "Contas da DRE", valor: (r) => r.contas.length, texto: (r) => r.contas.map((c) => c.rotulo).join("; "), tipo: "numero", alinhamento: "direita" },
  { chave: "fornecedores", rotulo: "Fornecedores", valor: (r) => r.fornecedores.length, texto: (r) => r.fornecedores.join("; "), tipo: "numero", alinhamento: "direita" },
  { chave: "destinos", rotulo: "Redistribuir Para", valor: destinosTexto },
  { chave: "vigencia", rotulo: "Vigência", valor: (r) => r.vigenciaInicio, texto: vigenciaTexto },
  { chave: "competencias", rotulo: "Competências", valor: (r) => r.competencias.length, texto: (r) => r.competencias.join(", "), tipo: "numero", alinhamento: "direita" },
  { chave: "situacao", rotulo: "Situação", valor: (r) => (r.ativo ? "Ativa" : "Inativa") },
];
const EDITAR: Coluna<Redistribuicao> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

/**
 * Cadastros Gerais / Controladoria / Redistribuições de Gastos (13/11/2026, pedido do Adão): as regras que
 * dividem os movimentos de fornecedores, nas contas da DRE escolhidas, entre centros de custo, pelos percentuais e na vigência.
 */
export function RedistribuicoesContent() {
  useRegistrarAcessoTela("/cadastros-gerais/controladoria/redistribuicoes-de-gastos");
  const { hasPermission } = usePermissions();
  const pode = hasPermission("cadastro_controladoria.redistribuicoes:editar");
  // undefined: fechado; null: nova; a redistribuição: editando.
  const [aberto, setAberto] = useState<Redistribuicao | null | undefined>(undefined);

  const lista = useQuery({ queryKey: ["cadastros", "redistribuicoes", "lista"], queryFn: redistribuicoesService.listar });
  const opcoes = useQuery({ queryKey: ["cadastros", "redistribuicoes", "opcoes"], queryFn: redistribuicoesService.opcoes });
  const colunas = useMemo(() => (pode ? [...COLUNAS, EDITAR] : COLUNAS), [pode]);
  const tabela = useTabelaFiltravel(lista.data, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  return (
    <CadastroShell
      titulo="Redistribuições de Gastos"
      exportar={<ExportarTabela titulo="Cadastros · Controladoria · Redistribuições de Gastos" colunas={colunas} linhas={tabela.filtradas} />}
      tour={etapasPara(
        [
          {
            titulo: "Redistribuições de Gastos",
            texto:
              "Os movimentos dos fornecedores marcados, nas Contas da DRE escolhidas, valem divididos entre centros de custo pelos percentuais, nas competências da vigência. Cada centro recebe numa conta do departamento e da atribuição dele.",
          },
          etapaDasAbas("Controladoria"),
          etapaDaTabela(
            "Cada regra com o Departamento da DRE, as Contas da DRE e os Fornecedores (pare o mouse sobre a quantidade para ver os nomes; o Exportar também os traz), os centros de Redistribuir Para com os percentuais, a vigência e as competências em que já valeu.",
          ),
          etapaDoNovo(
            "Novo",
            "Abre o modal da redistribuição: o Nome, os departamentos, as Contas da DRE, os Fornecedores, os centros de Redistribuir Para, com a conta e o percentual de cada um, e a vigência. Os percentuais somam 100%.",
          ),
          etapaDoEditar(
            "O lápis edita a redistribuição; a exclusão fica dentro da edição. A regra usada numa competência apurada ou fechada não se exclui: encerre a vigência.",
          ),
          {
            titulo: "Conta de Cada Centro",
            texto:
              "Cada centro recebe numa Conta da DRE do departamento e da atribuição dele; ao escolher o centro, o SIG sugere a conta. Um centro sem departamento da DRE não recebe redistribuições.",
          },
          {
            titulo: "Regras por Cima",
            texto:
              "A redistribuição vale por cima das reclassificações e das contestações. Os movimentos redistribuídos não podem ser contestados: no Cubo Contábil, a coluna Ações mostra a etiqueta Redistribuição.",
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
      <DataTable<Redistribuicao>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={lista.isPending}
        error={lista.isError ? "Erro ao carregar as redistribuições." : null}
        emptyMessage="Nenhuma redistribuição de gastos cadastrada"
        emptyHint="Use “Novo” para cadastrar uma, ou ajuste os filtros para ver outros registros."
        columns={colunas.map((c) => c.rotulo)}
        renderRow={(r) => (
          <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
            <td className="px-4 py-3 text-sm font-medium text-gray-900">
              <div className="break-words" title={r.nome}>
                {r.nome}
              </div>
            </td>
            <td className="px-4 py-3 text-sm text-gray-900" title={r.departamentos.join("\n") || "Todos"}>
              {r.departamentos.join("; ") || "Todos"}
            </td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.contas.map((c) => c.rotulo).join("\n")}>
              {r.contas.length} {plural(r.contas.length, "conta", "contas")}
            </td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.fornecedores.join("\n")}>
              {r.fornecedores.length} {plural(r.fornecedores.length, "fornecedor", "fornecedores")}
            </td>
            <td className="px-4 py-3 text-sm text-gray-700">
              <ul className="space-y-0.5">
                {r.destinos.map((d) => (
                  <li key={d.centroCustoId} className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <div className="break-words" title={d.centro}>
                        {d.centro}
                      </div>
                      <div className="text-xs break-words text-gray-500" title={d.conta ?? "Sem Conta da DRE: a parte fica na conta do movimento"}>
                        {d.conta ?? "Sem Conta da DRE"}
                      </div>
                    </div>
                    <span className="font-medium whitespace-nowrap text-gray-900">{pct(d.percentual)}</span>
                  </li>
                ))}
              </ul>
            </td>
            <td className="px-4 py-3 text-sm whitespace-nowrap text-gray-700">{vigenciaTexto(r)}</td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.competencias.join(", ") || "Ainda não valeu em nenhuma competência"}>
              {r.competencias.length}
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
      {aberto !== undefined && opcoes.data ? <RedistribuicaoDialog registro={aberto} opcoes={opcoes.data} pode={pode} onFechar={() => setAberto(undefined)} /> : null}
    </CadastroShell>
  );
}
