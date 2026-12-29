"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EllipsisVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";

import { quadroService, type Movimentacao } from "../../services/quadroService";
import { CabecalhoDoQuadro, MENU_DA_MOVIMENTACAO, rotuloDoMes } from "./CabecalhoDoQuadro";
import { NovaMovimentacaoDialog } from "./NovaMovimentacaoDialog";
import { colunasParaExportar, TabelaDeMovimentacoes } from "./TabelaDeMovimentacoes";

/** A aba Movimentações de uma competência do Quadro de Lotação (06/11/2026): registrar, editar (15/12/2026) e excluir movimentações. */
export function MovimentacoesContent() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/gestao-de-colaboradores/quadro-de-lotacao/${anoMes}/movimentacoes`);
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const lista = useQuery({ queryKey: ["quadro", "movimentacoes", anoMes], queryFn: () => quadroService.movimentacoes(anoMes) });
  const aberta = lista.data?.competencia.status === "ABERTA";
  const pode = hasPermission("colaboradores_quadro.movimentacoes:editar") && aberta;
  const [nova, setNova] = useState(false);
  const [editando, setEditando] = useState<Movimentacao | null>(null);
  const [excluindo, setExcluindo] = useState<Movimentacao | null>(null);
  const excluir = useMutation({
    mutationFn: (m: Movimentacao) => quadroService.excluirMovimentacao(m.id),
    onSuccess: () => {
      toast.success("Movimentação excluída.");
      setExcluindo(null);
      void queryClient.invalidateQueries({ queryKey: ["quadro"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível excluir.")),
  });

  return (
    <div className="space-y-4">
      <CabecalhoDoQuadro
        anoMes={anoMes}
        aba="movimentacoes"
        tour={[
          {
            titulo: "Movimentações",
            alvo: "main table",
            texto:
              "As movimentações do mês, de todos os centros de custo. As de aprovação Automática valem ao gravar; as de Manual ficam Pendentes até a decisão na aba Aprovações. Só as aprovadas mudam o quadro.",
          },
          ...(pode
            ? [
                {
                  titulo: "Novo",
                  acao: "Novo",
                  texto:
                    "Registra uma movimentação. Pela Matrícula, o SIG traz o centro de custo, o tipo e o cargo do colaborador no Quadro de Lotação vigente; a lupa ao lado dela abre o quadro, para escolher o colaborador.",
                },
              ]
            : []),
          {
            titulo: "Tipo de Movimentação",
            texto:
              "O tipo do cadastro decide o que se edita: na Demissão, os dados vêm da matrícula, e a Origem e a Data de Admissão são obrigatórias; na Atualização, o centro de custo, o tipo e o cargo mudam; na Admissão, a matrícula não pode estar no quadro.",
          },
          ...(pode
            ? [
                {
                  titulo: "Menu Ações da Linha",
                  alvo: MENU_DA_MOVIMENTACAO,
                  texto:
                    "Editar abre a movimentação com as regras da Nova Movimentação; na de aprovação Manual, mudar a movimentação, a matrícula, o centro de custo, o tipo ou o cargo a volta a Pendente. Excluir apaga a movimentação.",
                  semAlvo: "Nenhuma movimentação nesta competência.",
                },
              ]
            : []),
          {
            titulo: "Exportar",
            acao: "Exportar",
            texto:
              "Leva as movimentações do mês a um arquivo Excel ou PDF, com a Origem, a Data de Admissão, o tempo de empresa e os dados anteriores da Atualização em colunas próprias.",
          },
        ]}
        acoes={
          pode ? (
            <Button type="button" className={botaoPrimario} onClick={() => setNova(true)}>
              <Plus className="size-4" />
              Novo
            </Button>
          ) : null
        }
        exportar={<ExportarTabela titulo={`Quadro de Lotação · Movimentações · ${rotuloDoMes(anoMes)}`} colunas={colunasParaExportar(false)} linhas={lista.data?.itens ?? []} />}
      />
      <QuadroTabela>
        <TabelaDeMovimentacoes
          itens={lista.data?.itens}
          carregando={lista.isPending}
          erro={lista.isError}
          vazio="Nenhuma movimentação nesta competência"
          acoes={
            pode
              ? (m) => (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button type="button" size="icon" variant="outline" className="size-7 rounded-sm" aria-label={`Ações da movimentação ${m.tipo}`} title="Ações">
                          <EllipsisVertical className="size-4" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="w-auto min-w-40">
                      <DropdownMenuItem onClick={() => setEditando(m)}>
                        <Pencil />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={() => setExcluindo(m)}>
                        <Trash2 />
                        Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
              : undefined
          }
        />
      </QuadroTabela>
      {lista.isError ? <p className="text-sm text-red-700">{mensagemDeErro(lista.error, "Erro ao carregar as movimentações.")}</p> : null}
      {nova ? <NovaMovimentacaoDialog anoMes={anoMes} onFechar={() => setNova(false)} /> : null}
      {editando ? <NovaMovimentacaoDialog key={editando.id} anoMes={anoMes} editando={editando} onFechar={() => setEditando(null)} /> : null}
      {excluindo ? (
        <ConfirmacaoDialog
          titulo="Excluir Movimentação"
          descricao={
            excluindo.vagaGerada
              ? "Exclui a movimentação e a Abertura de Vaga que ela gerou. Não é possível desfazer."
              : "Exclui a movimentação. Não é possível desfazer."
          }
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate(excluindo)}
          onFechar={() => setExcluindo(null)}
        >
          <p className="rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">
            {excluindo.tipo} · {excluindo.data.split("-").reverse().join("/")} · {excluindo.funcao} · {excluindo.centroCusto}
          </p>
        </ConfirmacaoDialog>
      ) : null}
    </div>
  );
}
