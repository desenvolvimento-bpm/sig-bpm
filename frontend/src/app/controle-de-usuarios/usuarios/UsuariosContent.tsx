"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { DataTable } from "@/components/shared/DataTable";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CampoSenha } from "@/components/shared/CampoSenha";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { QuadroTabela } from "@/components/shared/QuadroTabela";

import { UsuarioDialog } from "./components/UsuarioDialog";
import { mensagemDeErro, usuariosService, type Usuario } from "./services/usuariosService";
import { plural } from "@/lib/texto";

const botaoPrimario = "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm";

const COLUNAS: Coluna<Usuario>[] = [
  { chave: "nome", rotulo: "Nome", valor: (u) => u.nome },
  { chave: "email", rotulo: "E-mail", valor: (u) => u.email },
  { chave: "perfil", rotulo: "Perfil", valor: (u) => u.perfil.nome },
];
const DEPOIS_DO_RECORTE: Coluna<Usuario>[] = [
  { chave: "situacao", rotulo: "Situação", valor: (u) => (u.ativo ? "Ativo" : "Inativo") },
  { chave: "acoes", rotulo: "", semFiltro: true },
];

function RedefinirSenhaDialog({ usuario, onFechar }: { usuario: Usuario; onFechar: () => void }) {
  const [senha, setSenha] = useState("");
  const salvar = useMutation({
    mutationFn: () => usuariosService.redefinirSenha(usuario.id, senha),
    onSuccess: () => {
      toast.success(`Senha de ${usuario.nome} redefinida.`);
      onFechar();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível redefinir a senha.")),
  });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-md">
        <DialogHeader>
          <DialogTitle descricao="Dá uma senha nova ao usuário, de ao menos 8 caracteres. Passe-a a ele por um canal seguro: ele pode trocá-la depois, no menu do usuário.">
            Redefinir Senha
          </DialogTitle>
          <DialogDescription>
            {usuario.nome} · {usuario.email}
          </DialogDescription>
        </DialogHeader>
        <CampoSenha aria-label="Nova senha" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="ao menos 8 caracteres" className="rounded-sm" />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={senha.length < 8 || salvar.isPending} onClick={() => salvar.mutate()}>
            Redefinir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function UsuariosContent() {
  useRegistrarAcessoTela("/controle-de-usuarios/usuarios");
  const { hasPermission } = usePermissions();
  const podeEditar = hasPermission("usuarios:editar");
  const [editando, setEditando] = useState<Usuario | null | "novo">(null);
  const [senhaDe, setSenhaDe] = useState<Usuario | null>(null);
  const usuarios = useQuery({ queryKey: ["usuarios"], queryFn: usuariosService.listar });
  const opcoes = useQuery({ queryKey: ["usuarios", "opcoes"], queryFn: usuariosService.opcoes });
  const rotuloSetor = useMemo(() => new Map(opcoes.data?.setores.map((s) => [s.tipo, s.rotulo])), [opcoes.data]);
  const rotuloDep = useMemo(() => new Map(opcoes.data?.departamentos.map((d) => [d.departamento, d.rotulo])), [opcoes.data]);
  // O recorte mostra os rótulos dos setores e departamentos, que vêm das opções.
  const colunas = useMemo((): Coluna<Usuario>[] => {
    const recorte: Coluna<Usuario> = {
      chave: "recorte",
      rotulo: "Recorte",
      valor: (u) =>
        [
          u.perfil.recorteSetor ? `Setores: ${u.setores.map((s) => rotuloSetor.get(s) ?? s).join(", ") || "nenhum"}` : null,
          u.perfil.recorteDepartamento ? `Departamentos: ${u.departamentos.map((d) => rotuloDep.get(d) ?? d).join(", ") || "nenhum"}` : null,
          u.perfil.recorteCentro ? `Gestão ${u.gestao ? (rotuloDep.get(u.gestao) ?? u.gestao) : "não definida"}: ${u.centros.length} ${plural(u.centros.length, "centro", "centros")} de custo` : null,
        ]
          .filter(Boolean)
          .join(" · ") || null,
    };
    return [...COLUNAS, recorte, ...DEPOIS_DO_RECORTE];
  }, [rotuloSetor, rotuloDep]);
  const tabela = useTabelaFiltravel(usuarios.data, colunas);

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Usuários"
        exportar={<ExportarTabela titulo="Usuários" colunas={colunas} linhas={tabela.filtradas} />}
        tour={[
          {
            titulo: "Usuários",
            texto:
              "Quem entra no SIG e com qual perfil. O perfil, na tela Perfis, define o que cada um pode fazer; os setores, os departamentos e os centros de custo recortam o que ele alcança.",
          },
          {
            titulo: "Lista de Usuários",
            alvo: "main table",
            texto:
              "Cada linha é um usuário, com o perfil, o recorte (os setores, os departamentos ou a gestão e os centros de custo) e a situação. Os inativos aparecem em cinza e não entram no SIG.",
          },
          ...(podeEditar
            ? [
                {
                  titulo: "Editar e Redefinir Senha",
                  alvo: 'main table tbody [aria-label="Editar"]',
                  texto:
                    "O lápis edita o nome, o perfil, o recorte e a situação do usuário; a chave dá uma senha nova, de ao menos 8 caracteres. O olho à direita do campo da senha mostra o que foi digitado.",
                  semAlvo: "Nenhum usuário na lista.",
                },
                {
                  titulo: "Novo Usuário",
                  acao: "Novo",
                  texto:
                    "Cadastra um usuário, com a senha inicial. Num perfil com recorte por centro de custo, escolha a Gestão do usuário e marque os centros que ele alcança.",
                },
              ]
            : []),
          {
            titulo: "Administrador",
            texto:
              "O perfil Administrador tem acesso total a todas as telas. Só um Administrador põe alguém nele, edita ou redefine a senha de outro Administrador; o último Administrador ativo não troca de perfil nem se inativa.",
          },
        ]}
        acoes={
          <PermissionGuard permission="usuarios:editar">
            <Button type="button" className={botaoPrimario} disabled={!opcoes.data} onClick={() => setEditando("novo")}>
              <Plus className="size-4" />
              Novo Usuário
            </Button>
          </PermissionGuard>
        }
      />

      <QuadroTabela>
        <DataTable<Usuario>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={usuarios.isPending}
          error={usuarios.isError ? mensagemDeErro(usuarios.error, "Erro ao carregar os usuários.") : null}
          emptyMessage="Nenhum usuário"
          columns={["Nome", "E-mail", "Perfil", "Recorte", "Situação", ""]}
          renderRow={(u) => (
            <tr key={u.id} className={`border-b border-gray-100 hover:bg-gray-50 ${u.ativo ? "" : "text-gray-400"}`}>
              <td className="px-4 py-3 text-sm font-medium">{u.nome}</td>
              <td className="px-4 py-3 text-sm">{u.email}</td>
              <td className="px-4 py-3 text-sm">{u.perfil.nome}</td>
              <td className="px-4 py-3 text-xs text-gray-600">
                {u.perfil.recorteSetor ? `Setores: ${u.setores.map((s) => rotuloSetor.get(s) ?? s).join(", ") || "nenhum"}` : null}
                {u.perfil.recorteDepartamento ? `Departamentos: ${u.departamentos.map((d) => rotuloDep.get(d) ?? d).join(", ") || "nenhum"}` : null}
                {!u.perfil.recorteSetor && !u.perfil.recorteDepartamento ? "—" : null}
              </td>
              <td className="px-4 py-3 text-sm">{u.ativo ? "Ativo" : "Inativo"}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap">
                <PermissionGuard permission="usuarios:editar">
                  <Button type="button" variant="ghost" size="icon" aria-label="Editar" disabled={!opcoes.data} onClick={() => setEditando(u)}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Redefinir senha" onClick={() => setSenhaDe(u)}>
                    <KeyRound className="size-4" />
                  </Button>
                </PermissionGuard>
              </td>
            </tr>
          )}
        />
      </QuadroTabela>

      {editando && opcoes.data ? (
        <UsuarioDialog key={editando === "novo" ? "novo" : editando.id} opcoes={opcoes.data} editando={editando === "novo" ? null : editando} onFechar={() => setEditando(null)} />
      ) : null}
      {senhaDe ? <RedefinirSenhaDialog usuario={senhaDe} onFechar={() => setSenhaDe(null)} /> : null}
    </div>
  );
}
