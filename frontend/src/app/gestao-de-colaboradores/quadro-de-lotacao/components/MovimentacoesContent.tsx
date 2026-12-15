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
import { botaoPrimario } from "@/app/cenarios/components/CenarioDialog";
import { mensagemDeErro } from "@/app/cadastros/services/edicaoService";

import { quadroService, type Movimentacao } from "../../services/quadroService";
import { CabecalhoDoQuadro, rotuloDoMes } from "./CabecalhoDoQuadro";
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
        sobre={
          <p>
            As movimentações do Quadro de Lotação no mês: admissões, reposições, desligamentos, aberturas e encerramentos de vaga (os tipos da aba
            Movimentações dos Cadastros Auxiliares). As de aprovação Automática valem ao gravar; as de Manual ficam Pendentes até a aprovação na aba Aprovações. Só as
            aprovadas mudam o quadro: as de contagem Positiva somam um colaborador, as de Negativa subtraem um. A aba mostra (e edita e exclui) as movimentações
            de todos os centros de custo, com qualquer recorte.
          </p>
        }
        comoUsar={
          <ul>
            <li>
              Os centros de custo da competência são os dos Cadastros Gerais do exercício do ano dela (Cadastros Gerais / Exercícios): o Novo só
              oferece esses, e as tabelas mostram o nome, o departamento e a unidade de cada centro como estão nesse exercício. Um colaborador continua
              no centro de um ano para o outro.
            </li>
            <li>
              Use Novo, à direita do título, para registrar uma movimentação: a movimentação e a classificação (a lista traz as do Tipo de Movimentação da
              movimentação, no cadastro Cadastros Auxiliares / Colaboradores / Classificações), a data (hoje, por padrão), a Matrícula (só números) e o tipo (CLT, PJ, Aprendiz ou Estagiário) ao lado dela, o centro de custo, o cargo e o motivo.
            </li>
            <li>
              Pela Matrícula, o SIG traz o centro de custo, o tipo e o cargo do colaborador no Quadro de Lotação vigente (o Lançamento Inicial com as
              movimentações aprovadas até a competência). A lupa ao lado da Matrícula abre o Quadro de Lotação vigente, com as colunas do Lançamento Inicial
              (Unidade, Tipo, Matrícula, Cargo e Centro de Custo), a busca e os filtros nos rótulos: clicar num colaborador escolhe a matrícula dele.
            </li>
            <li>
              O Tipo de Movimentação do cadastro (Cadastros Auxiliares / Colaboradores / Movimentações) decide o que se edita. Na Demissão, a matrícula precisa
              estar no quadro, e o centro de custo, o tipo e o cargo ficam bloqueados. Na Atualização, a matrícula também precisa estar no quadro, e os três vêm
              dela e se editam: a movimentação aprovada tira o colaborador da linha anterior e o põe na nova, sem ser entrada nem saída no Turnover e nas
              Contratações. Na Admissão, a matrícula (opcional) não pode estar no quadro, e os três se escolhem. Nos tipos sem o Tipo de Movimentação (as
              vagas), os três ficam bloqueados só com uma matrícula do quadro. A matrícula com uma movimentação pendente de aprovação só recebe outra depois da
              decisão.
            </li>
            <li>
              A Origem (Iniciativa da Empresa ou Pedido do Colaborador) e, ao lado dela, a Data de Admissão do colaborador (até a data da movimentação) ficam
              sempre no modal, mas só se preenchem, e são obrigatórias, nas movimentações com o Tipo de Movimentação Demissão no cadastro (Cadastros
              Auxiliares / Colaboradores / Movimentações); nas demais, ficam desabilitadas. Ao gravar, o SIG calcula e grava o tempo de empresa do
              desligado, em meses completos da Data de Admissão à data da movimentação, que os filtros do Painel de Bordo usam.
            </li>
            <li>
              A tabela traz os campos do modal, na mesma ordem; a Origem, a Data de Admissão e o tempo de empresa do desligamento ficam abaixo da
              movimentação, e o centro de custo, o tipo e o cargo anteriores da Atualização, abaixo dos novos, quando mudaram (no Exportar, em colunas
              próprias).
            </li>
            <li>
              No menu Ações, Editar abre a movimentação no modal Editar Movimentação, com os campos e as regras da Nova Movimentação (o Quadro de Lotação
              vigente, a lupa e as conferências da matrícula sem a própria movimentação). Na de aprovação Automática, ela continua Aprovada. Na de
              Manual, a Aprovada volta a Pendente quando mudam a movimentação, a matrícula, o centro de custo, o tipo ou o cargo (só a data, a
              classificação, o motivo, a origem ou a data de admissão a mantêm Aprovada); a Reprovada volta a Pendente, para a nova decisão na aba
              Aprovações. A Auditoria guarda o antes e o depois.
            </li>
            <li>No menu Ações, Excluir apaga a movimentação, depois da confirmação.</li>
            <li>Com a competência fechada, as movimentações ficam como estão: reabra-a na lista das competências para mudar.</li>
          </ul>
        }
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
