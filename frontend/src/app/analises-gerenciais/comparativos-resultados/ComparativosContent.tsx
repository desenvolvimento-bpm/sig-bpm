"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EllipsisVertical, Eye, Globe, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { DataTable } from "@/components/shared/DataTable";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { botaoPrimario } from "@/app/cenarios/components/CenarioDialog";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { ComparativoDialog } from "./components/ComparativoDialog";
import { comparativosService, ROTULO_DA_VISUALIZACAO, type ResumoDoComparativo } from "./services/comparativosService";

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const nomesDasComparacoes = (c: ResumoDoComparativo) => c.comparacoes.map((x) => x.nome).join("; ");

const COLUNAS: Coluna<ResumoDoComparativo>[] = [
  { chave: "nome", rotulo: "Comparativo", classe: "!px-3", valor: (c) => c.nome },
  { chave: "referencia", rotulo: "Valores de Referência", classe: "!px-3", valor: (c) => c.referencia?.nome ?? "—" },
  { chave: "comparacoes", rotulo: "Valores para Comparação", classe: "!px-3", valor: nomesDasComparacoes },
  { chave: "visualizacao", rotulo: "Visualização", classe: "!px-3", valor: (c) => ROTULO_DA_VISUALIZACAO[c.visualizacao] },
  { chave: "criadoPor", rotulo: "Criado Por", classe: "!px-3", valor: (c) => c.criadoPor },
  { chave: "atualizadoEm", rotulo: "Atualizado em", classe: "!px-3", tipo: "data", valor: (c) => new Date(c.atualizadoEm).getTime(), texto: (c) => dataHora(c.atualizadoEm) },
];
// O menu Ações em todas as linhas: Visualizar e, para quem criou o comparativo (ou o Administrador), Editar e Excluir.
const COLUNAS_DA_TELA: Coluna<ResumoDoComparativo>[] = [...COLUNAS, { chave: "acoes", rotulo: "Ações", semFiltro: true, classe: "w-20" }];

/** O nome de uma escolha na lista: riscado e com a dica quando o usuário não a alcança mais (excluída ou particular de outro usuário). */
function NomeDaEscolha({ nome, disponivel }: { nome: string; disponivel: boolean }) {
  return disponivel ? (
    <span>{nome}</span>
  ) : (
    <span className="text-gray-400 line-through" title="Indisponível: o cenário foi excluído ou é particular de outro usuário">
      {nome}
    </span>
  );
}

/**
 * A lista dos Comparativos de Resultados (08/12/2026, Análises Gerenciais; pedido do Adão): os comparativos que o usuário vê (os seus e
 * os públicos; o Administrador, todos), com o nome, os Valores de Referência, os Valores para Comparação, a visualização e quem o criou.
 * Clicar na linha abre o comparativo; o menu Ações tem Visualizar, Editar e Excluir (os dois últimos para quem o criou e o
 * Administrador); “Novo Comparativo” cria um.
 */
export function ComparativosContent() {
  useRegistrarAcessoTela("/analises-gerenciais/comparativos-resultados");
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const pode = hasPermission("comparativos_resultados:editar");
  const consulta = useQuery({ queryKey: ["comparativos-resultados", "lista"], queryFn: () => comparativosService.listar() });
  const tabela = useTabelaFiltravel(consulta.data, COLUNAS_DA_TELA);
  // undefined: fechado; null: o Novo Comparativo; um id: o Editar Comparativo dele.
  const [editando, setEditando] = useState<string | null | undefined>(undefined);
  const [excluindo, setExcluindo] = useState<ResumoDoComparativo | null>(null);
  const emEdicao = useQuery({
    queryKey: ["comparativos-resultados", "comparativo", editando],
    queryFn: () => comparativosService.obter(editando!),
    enabled: typeof editando === "string",
  });
  const abrir = (c: ResumoDoComparativo) => router.push(`/analises-gerenciais/comparativos-resultados/${c.id}/resultados`);
  const excluir = useMutation({
    mutationFn: (c: ResumoDoComparativo) => comparativosService.excluir(c.id),
    onSuccess: (_r, c) => {
      toast.success(`Comparativo ${c.nome} excluído.`);
      setExcluindo(null);
      void queryClient.invalidateQueries({ queryKey: ["comparativos-resultados"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível excluir o comparativo.")),
  });
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Comparativos de Resultados"
        exportar={<ExportarTabela titulo="Comparativos de Resultados" colunas={COLUNAS} linhas={tabela.filtradas} />}
        acoes={
          pode ? (
            <Button type="button" className={botaoPrimario} disabled={!consulta.data} onClick={() => setEditando(null)}>
              <Plus className="size-4" />
              Novo Comparativo
            </Button>
          ) : null
        }
        comoUsar={
          <ul>
            <li>
              Cada linha é um comparativo: o nome, os Valores de Referência, os Valores para Comparação, a visualização e quem o criou. Clique na
              linha (ou em Visualizar, no menu Ações) para abrir o comparativo, na tela Resultados; a barra do topo dele leva também ao Painel
              de Bordo. Nas duas telas, “Configurar”, antes do Exportar, abre o modal do comparativo com os campos dos gráficos no fim. Uma escolha riscada não está mais disponível para você (o cenário foi excluído ou ficou particular de outro usuário): passe
              o mouse para ver o motivo.
            </li>
            <li>
              A Visualização é a dos cenários: Particular (só quem criou o comparativo e os Administradores o veem) ou Pública (todos os que leem
              Comparativos de Resultados o veem). Quem criou o comparativo e os Administradores o editam e o excluem.
            </li>
            {pode ? (
              <li>
                “Novo Comparativo” abre o modal Novo Comparativo: o Nome; os Valores de Referência (o realizado de um exercício com competência
                fechada ou um cenário, sintético ou analítico); os Valores para Comparação, de um a quatro (cenários e, uma vez só no
                comparativo, o realizado; o quadrado de cada um é a cor das colunas dele na tela); e a Visualização. Nas listas, cada cenário
                traz o nome, a versão e o exercício e as etiquetas: o tipo (Sintético ou Analítico), Vigente (a versão mais recente), a
                marcação (Orçamento, Forecast, Anterior ou Vendido) e Particular; o realizado, as competências fechadas do exercício. O que já
                está escolhido em outra lista fica desabilitado. As listas trazem só os cenários com a versão congelada (Congelar Versão, em
                Configurações / Cenário); no Editar, os cenários já gravados no comparativo continuam nelas mesmo sem estarem congelados. Um comparativo Público só
                usa cenários públicos. Criado, o comparativo abre. No menu Ações, “Editar” abre o mesmo modal (Editar Comparativo, sem os campos dos
                gráficos, que ficam no Configurar das telas do comparativo), e “Excluir” pede a confirmação.
              </li>
            ) : null}
            <li>Use os filtros nos rótulos das colunas.</li>
          </ul>
        }
        sobre={
          <p>
            Comparativos de Resultados reúne comparações entre os resultados realizados e os cenários (ou entre cenários). Cada comparativo
            tem as telas de Resultados Empresariais — Resultados (as mesmas abas, os mesmos níveis e o mesmo Exportar) e Painel de Bordo (as
            Variações e os indicadores de cada tipo, em cards) —, com os Valores de Referência no lugar do realizado e os Valores para Comparação
            no lugar do orçado; sem a Comparação, o Pesquisar e os extratos dos lançamentos.
          </p>
        }
      />
      <QuadroTabela>
        <DataTable<ResumoDoComparativo>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={consulta.isPending}
          error={consulta.isError ? mensagemDeErro(consulta.error, "Erro ao carregar os comparativos.") : null}
          emptyMessage="Nenhum comparativo criado"
          emptyHint={pode ? "Use Novo Comparativo para criar um." : undefined}
          columns={COLUNAS_DA_TELA.map((c) => c.rotulo)}
          renderRow={(c) => (
            <tr key={c.id} onClick={() => abrir(c)} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50">
              <td className="px-3 py-2 text-sm font-bold text-gray-900">{c.nome}</td>
              <td className="px-3 py-2 text-sm">{c.referencia ? <NomeDaEscolha {...c.referencia} /> : "—"}</td>
              <td className="px-3 py-2 text-sm">
                <ul className="space-y-0.5">
                  {c.comparacoes.map((x, k) => (
                    <li key={k}>
                      <NomeDaEscolha {...x} />
                    </li>
                  ))}
                </ul>
              </td>
              <td className="px-3 py-2 text-sm whitespace-nowrap">
                <span className={`inline-flex items-center gap-1 ${c.visualizacao === "PARTICULAR" ? "font-medium text-gray-900" : "text-gray-700"}`}>
                  {c.visualizacao === "PARTICULAR" ? <Lock className="size-3.5" /> : <Globe className="size-3.5" />}
                  {ROTULO_DA_VISUALIZACAO[c.visualizacao]}
                </span>
              </td>
              <td className="px-3 py-2 text-sm whitespace-nowrap">
                {c.criadoPor}
                <div className="text-xs text-gray-500">em {dataCurta(c.criadoEm)}</div>
              </td>
              <td className="px-3 py-2 text-sm whitespace-nowrap text-gray-700">{dataHora(c.atualizadoEm)}</td>
              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button type="button" size="icon" variant="outline" className="size-7 rounded-sm" aria-label={`Ações de ${c.nome}`} title="Ações">
                        <EllipsisVertical className="size-4" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end" className="w-auto min-w-40">
                    <DropdownMenuItem onClick={() => abrir(c)}>
                      <Eye />
                      Visualizar
                    </DropdownMenuItem>
                    {c.podeAlterar ? (
                      <>
                        <DropdownMenuItem onClick={() => setEditando(c.id)}>
                          <Pencil />
                          Editar
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => setExcluindo(c)}>
                          <Trash2 />
                          Excluir
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          )}
        />
      </QuadroTabela>
      {editando === null ? <ComparativoDialog comparativo={null} onFechar={() => setEditando(undefined)} /> : null}
      {typeof editando === "string" && emEdicao.data ? <ComparativoDialog key={emEdicao.data.id} comparativo={emEdicao.data} onFechar={() => setEditando(undefined)} /> : null}
      {excluindo ? (
        <ConfirmacaoDialog
          titulo="Excluir Comparativo"
          descricao={`Exclui o comparativo ${excluindo.nome}. Os cenários e o realizado dele não mudam. Não é possível desfazer.`}
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate(excluindo)}
          onFechar={() => setExcluindo(null)}
        />
      ) : null}
    </div>
  );
}
