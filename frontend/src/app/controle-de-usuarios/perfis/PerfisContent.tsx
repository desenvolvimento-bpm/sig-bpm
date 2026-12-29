"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power, PowerOff, Trash2, EyeOff } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { OpcaoDasAcoes } from "@/components/ui/lista-de-acoes";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { DataTable } from "@/components/shared/DataTable";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { QuadroTabela } from "@/components/shared/QuadroTabela";

import { mensagemDeErro, usuariosService, type Perfil } from "../usuarios/services/usuariosService";
import { PerfilDialog } from "./components/PerfilDialog";
import { plural } from "@/lib/texto";

/** Quantas telas o perfil lê, e quantas edita (as abas contam dentro da tela; 14/10/2026). */
function resumoPermissoes(p: Perfil) {
  const telas = (acao: string) => new Set(p.permissoes.filter((x) => x.acao === acao && !x.chave.includes(".")).map((x) => x.chave)).size;
  const leitura = telas("LER");
  return `${leitura} ${plural(leitura, "tela", "telas")} com leitura, ${telas("EDITAR")} com edição`;
}

// Com iniciais maiúsculas (27/10/2026), como os nomes da interface.
const recorte = (p: Perfil) =>
  [p.recorteSetor ? "Por Setor" : null, p.recorteDepartamento ? "Por Departamento" : null, p.recorteCentro ? "Por Centro de Custo" : null].filter(Boolean).join(", ");
/** O Acesso a Informações Sensíveis (27/10/2026). */
const sensiveis = (p: Perfil) => (p.informacoesSensiveis ? "Com Acesso" : "Sem Acesso");
const ehAdministrador = (p: Perfil) => p.codigo === "ADMINISTRADOR";

const COLUNAS: Coluna<Perfil>[] = [
  { chave: "perfil", rotulo: "Perfil", valor: (p) => p.nome },
  { chave: "permissoes", rotulo: "Permissões", valor: resumoPermissoes },
  { chave: "recorte", rotulo: "Recorte", valor: recorte },
  { chave: "sensiveis", rotulo: "Informações Sensíveis", valor: sensiveis },
  { chave: "usuarios", rotulo: "Usuários", tipo: "numero", valor: (p) => p.usuarios, texto: (p) => String(p.usuarios) },
  { chave: "situacao", rotulo: "Situação", valor: (p) => (p.ativo ? "Ativo" : "Inativo") },
  { chave: "acoes", rotulo: "", semFiltro: true },
];

export function PerfisContent() {
  useRegistrarAcessoTela("/controle-de-usuarios/perfis");
  const { hasPermission } = usePermissions();
  const podeEditar = hasPermission("perfis:editar");
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState<Perfil | null | "novo">(null);
  // Os perfis inativos só com "Mostrar Inativados" (27/10/2026).
  const [mostrarInativados, setMostrarInativados] = useState(false);
  // A inativação ou a exclusão que espera a confirmação no modal padrão (30/10/2026; antes, a do navegador).
  const [confirmando, setConfirmando] = useState<{ perfil: Perfil; acao: "inativar" | "excluir" } | null>(null);
  const perfis = useQuery({ queryKey: ["perfis"], queryFn: usuariosService.perfis });
  const opcoes = useQuery({ queryKey: ["usuarios", "opcoes"], queryFn: usuariosService.opcoes });
  const excluir = useMutation({
    mutationFn: (id: string) => usuariosService.excluirPerfil(id),
    onSuccess: () => {
      toast.success("Perfil excluído.");
      setConfirmando(null);
      queryClient.invalidateQueries({ queryKey: ["perfis"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível excluir o perfil.")),
  });
  // Inativar e reativar (27/10/2026), a ação da lista: como a caixa Ativo do modal.
  const situacao = useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) => usuariosService.mudarSituacaoPerfil(id, ativo),
    onSuccess: (_, v) => {
      toast.success(v.ativo ? "Perfil reativado." : "Perfil inativado.");
      setConfirmando(null);
      queryClient.invalidateQueries({ queryKey: ["perfis"] });
      queryClient.invalidateQueries({ queryKey: ["usuarios"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível mudar a situação do perfil.")),
  });
  const inativos = (perfis.data ?? []).filter((p) => !p.ativo).length;
  const tabela = useTabelaFiltravel(perfis.data?.filter((p) => mostrarInativados || p.ativo), COLUNAS);

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Perfis de Usuário"
        exportar={<ExportarTabela titulo="Perfis de Usuário" colunas={COLUNAS} linhas={tabela.filtradas} />}
        tour={[
          {
            titulo: "Perfis de Usuário",
            texto:
              "Os tipos de usuário e o que cada um pode fazer: Ler ou Editar em cada tela do menu lateral e em cada aba de conteúdo delas. Cada usuário tem um perfil, na tela Usuários.",
          },
          {
            titulo: "Lista de Perfis",
            alvo: "main table",
            texto:
              "Cada linha é um perfil, com as telas que ele lê e edita, os recortes, o Acesso a Informações Sensíveis e quantos usuários o têm. Os inativos aparecem em cinza.",
          },
          ...(podeEditar
            ? [
                {
                  titulo: "Botões da Linha",
                  alvo: 'main table tbody [aria-label="Editar"]',
                  texto:
                    "O lápis edita o perfil. O botão de desligar inativa o perfil, e os usuários dele deixam de entrar; o de ligar o reativa. A lixeira exclui o perfil criado nesta tela, sem usuários.",
                  semAlvo: "Nenhum perfil na lista.",
                },
              ]
            : []),
          {
            titulo: "Mostrar Inativados",
            acao: "Mostrar Inativados",
            texto: "Mostra também os perfis inativos, em cinza, para reativá-los.",
          },
          ...(podeEditar
            ? [
                {
                  titulo: "Novo Perfil",
                  acao: "Novo Perfil",
                  texto:
                    "Cria um tipo de usuário. No modal, marque em cada processo, tela e aba o que o perfil pode: Ler (vê a tela e os dados) ou Editar (pode alterar; marca o Ler junto). As permissões valem também no servidor.",
                },
              ]
            : []),
          {
            titulo: "Recortes",
            texto:
              "Os recortes por setor, por departamento e por centro de custo limitam o que os usuários do perfil alcançam, por cima das permissões. No modal, pare o mouse sobre o nome de cada recorte para ver o que ele limita. O Realizado por Obra não tem recorte.",
          },
          {
            titulo: "Perfis de Sistema",
            texto:
              "Administrador, Contador, Coordenador e Gestor vêm com o SIG: não se excluem, só se inativam. O Administrador tem acesso total, sem recortes, e não se inativa; só a descrição dele se edita.",
          },
        ]}
        acoes={
        <div className="flex flex-wrap items-center gap-4">
          <OpcaoDasAcoes
            icone={EyeOff}
            rotulo={`Mostrar Inativados${inativos ? ` (${inativos})` : ""}`}
            dica="Mostra também os perfis inativos, em cinza"
            marcada={mostrarInativados}
            onMudar={setMostrarInativados}
          />
        <PermissionGuard permission="perfis:editar">
          <Button
            type="button"
            disabled={!opcoes.data}
            onClick={() => setEditando("novo")}
            className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm"
          >
            <Plus className="size-4" />
            Novo Perfil
          </Button>
        </PermissionGuard>
        </div>
        }
      />

      <QuadroTabela>
        <DataTable<Perfil>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={perfis.isPending}
          error={perfis.isError ? mensagemDeErro(perfis.error, "Erro ao carregar os perfis.") : null}
          emptyMessage="Nenhum perfil"
          columns={["Perfil", "Permissões", "Recorte", "Informações Sensíveis", "Usuários", "Situação", ""]}
          renderRow={(p) => (
            <tr key={p.id} className={`border-b border-gray-100 hover:bg-gray-50 ${p.ativo ? "" : "text-gray-400"}`}>
              <td className="px-4 py-3 text-sm">
                <span className="font-medium">{p.nome}</span>
                {p.descricao ? <div className="text-xs text-gray-500">{p.descricao}</div> : null}
              </td>
              <td className="px-4 py-3 text-xs text-gray-600">{resumoPermissoes(p)}</td>
              <td className="px-4 py-3 text-xs text-gray-600">
                {recorte(p) || "—"}
              </td>
              <td className="px-4 py-3 text-xs text-gray-600">{sensiveis(p)}</td>
              <td className="px-4 py-3 text-sm">{p.usuarios}</td>
              <td className="px-4 py-3 text-sm">{p.ativo ? "Ativo" : "Inativo"}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap">
                <PermissionGuard permission="perfis:editar">
                  <Button type="button" variant="ghost" size="icon" aria-label="Editar" disabled={!opcoes.data} onClick={() => setEditando(p)}>
                    <Pencil className="size-4" />
                  </Button>
                  {/* Inativar ou reativar (27/10/2026), em todos os perfis menos o Administrador. */}
                  {!ehAdministrador(p) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={p.ativo ? "Inativar" : "Reativar"}
                      title={p.ativo ? "Inativar o perfil: os usuários dele deixam de entrar" : "Reativar o perfil"}
                      disabled={situacao.isPending}
                      onClick={() => (p.ativo ? setConfirmando({ perfil: p, acao: "inativar" }) : situacao.mutate({ id: p.id, ativo: true }))}
                    >
                      {p.ativo ? <PowerOff className="size-4" /> : <Power className="size-4" />}
                    </Button>
                  ) : null}
                  {!p.sistema ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Excluir"
                      disabled={excluir.isPending}
                      onClick={() => setConfirmando({ perfil: p, acao: "excluir" })}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </PermissionGuard>
              </td>
            </tr>
          )}
        />
      </QuadroTabela>

      {editando && opcoes.data ? (
        <PerfilDialog key={editando === "novo" ? "novo" : editando.id} opcoes={opcoes.data} editando={editando === "novo" ? null : editando} onFechar={() => setEditando(null)} />
      ) : null}
      {confirmando?.acao === "inativar" ? (
        <ConfirmacaoDialog
          titulo={`Inativar o Perfil ${confirmando.perfil.nome}`}
          descricao={
            confirmando.perfil.usuarios
              ? `${plural(confirmando.perfil.usuarios, "O usuário dele deixa", `Os ${confirmando.perfil.usuarios} usuários dele deixam`)} de entrar no SIG até o perfil ser reativado (o botão de ligar, com “Mostrar Inativados”).`
              : "O perfil sai da lista (aparece com “Mostrar Inativados”) e pode ser reativado depois."
          }
          acao="Inativar"
          acaoPendente="Inativando…"
          pendente={situacao.isPending}
          onConfirmar={() => situacao.mutate({ id: confirmando.perfil.id, ativo: false })}
          onFechar={() => setConfirmando(null)}
        />
      ) : null}
      {confirmando?.acao === "excluir" ? (
        <ConfirmacaoDialog
          titulo={`Excluir o Perfil ${confirmando.perfil.nome}`}
          descricao="O perfil sai do SIG, com as permissões dele. A exclusão fica no log de auditoria e não se desfaz."
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate(confirmando.perfil.id)}
          onFechar={() => setConfirmando(null)}
        />
      ) : null}
    </div>
  );
}
