"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, EllipsisVertical, FileUp, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { DataTable } from "@/components/shared/DataTable";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { registroAtivo, useApenasAtivas } from "@/app/cadastros-gerais/components/ApenasAtivas";
import { CadastroShell } from "@/app/cadastros-gerais/components/CadastroShell";
import { EditarRegistroDialog } from "@/app/cadastros-gerais/components/EditarRegistroDialog";
import { colunaDoCampo, ehNumero, formatar, textoDoCampo } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { edicaoService, mensagemDeErro, type Registro } from "@/app/cadastros-gerais/services/edicaoService";

import { QuadrosPorDepartamentoEUnidade } from "@/app/gestao-de-colaboradores/components/QuadrosPorDepartamentoEUnidade";
import type { TipoImportacaoColaboradores } from "../services/colaboradoresService";
import { ExportarCargos } from "./ExportarCargos";
import { ImportarColaboradoresDialog } from "./ImportarColaboradoresDialog";

const ACOES: Coluna<Registro> = { chave: "acoes", rotulo: "Ações", semFiltro: true, classe: "w-20" };

type Props = {
  /** A entidade da edição genérica (colaboradores-funcoes…). */
  entidade: string;
  /** A aba na matriz dos perfis (colaboradores_cadastros.<aba>). */
  aba: string;
  rota: string;
  titulo: string;
  /** O que a aba é: o texto da etapa dela no tour do Sobre Esta Tela (28/12/2026), com a tabela destacada. */
  conceito: string;
  /** O que o Novo da aba faz, no tour. */
  oNovo: string;
  /** O que o Importar da aba faz, no tour (nas abas que importam planilha). */
  oImportar?: string;
  /** As etapas próprias da aba no tour, logo depois da etapa dela. */
  etapas?: EtapaDoTour[];
  /** As etapas próprias da aba no fim do tour, depois das ações (como a do Exportar dos Cargos). */
  etapasDoFim?: EtapaDoTour[];
  /** O registro, com o artigo, nas confirmações: "o cargo", "o colaborador". */
  oRegistro: string;
  /** A aba que importa planilha (Cargos e Lançamento Inicial). */
  importar?: TipoImportacaoColaboradores;
  /**
   * O Lançamento Inicial: sem a caixa Apenas Ativas e sem Inativar (os registros não se inativam), com os quadros de destaque
   * por Unidade e por Departamento acima da tabela (18/11/2026).
   */
  lancamentoInicial?: boolean;
  /**
   * Os Cargos (07/12/2026, pedido do Adão): o Exportar com todos os campos do modal, do servidor (`ExportarCargos`: o Excel que volta
   * pelo Importar e o PDF com uma ficha por cargo), no lugar do Exportar da tabela.
   */
  exportarCargos?: boolean;
};

/** As abas dos Cadastros Auxiliares › Gestão de Colaboradores, no tour. */
const ETAPA_DAS_ABAS: EtapaDoTour = {
  titulo: "Abas",
  alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
  texto:
    "Cargos traz os cargos permitidos no Quadro de Lotação; Movimentações, os tipos de movimentação; Classificações, os motivos de cada Tipo de Movimentação; e Lançamento Inicial, o quadro do início dos colaboradores.",
};

/**
 * Uma aba da tela Cadastros da Gestão de Colaboradores (06/11/2026, pedido do Adão): a caixa Apenas Ativas, o Novo e o
 * Importar (nas abas que importam planilha; depois do Novo desde 07/12/2026) na altura do título; na última coluna, o menu Ações — Editar, Inativar (ou
 * Reativar) e Excluir, que só vale no registro sem uso em outras telas (o motivo aparece ao passar o mouse). Com a trava
 * do cadastro (13/11/2026: o Lançamento Inicial com competências fechadas na Gestão de Colaboradores), sem o Importar, o
 * Novo e o menu Ações (desde 18/11/2026, pedido do Adão, sem o destaque do motivo e sem o do quadro do início).
 */
export function CadastroDeColaboradores({ entidade, aba, rota, titulo, conceito, oNovo, oImportar, etapas = [], etapasDoFim = [], oRegistro, importar, lancamentoInicial, exportarCargos }: Props) {
  const semAtivo = lancamentoInicial;
  useRegistrarAcessoTela(rota);
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const def = useQuery({ queryKey: ["edicao", entidade, "definicao"], queryFn: () => edicaoService.definicao(entidade) });
  const trava = def.data?.trava ?? null;
  const pode = hasPermission(`colaboradores_cadastros.${aba}:editar`) && !trava;
  const lista = useQuery({ queryKey: ["edicao", entidade, "lista"], queryFn: () => edicaoService.listar(entidade) });
  // undefined: fechado; null: novo; string: o registro em edição.
  const [editando, setEditando] = useState<string | null | undefined>(undefined);
  const [importando, setImportando] = useState(false);
  const [confirmando, setConfirmando] = useState<{ registro: Registro; acao: "excluir" | "inativar" } | null>(null);

  const campos = useMemo(() => (def.data?.campos ?? []).filter((c) => c.tipo !== "multipla" && c.tipo !== "formula" && c.naTabela !== false), [def.data]);
  const colunas = useMemo(() => [...campos.map(colunaDoCampo), ...(pode ? [ACOES] : [])], [campos, pode]);
  const ativas = useApenasAtivas(lista.data, registroAtivo);
  // O nome do registro nas confirmações e no menu: o Nome; no Lançamento Inicial, o cargo e o centro de custo.
  const nomeDo = (r: Registro) => {
    if (typeof r.nome === "string") return r.nome;
    const texto = (nome: string) => {
      const c = def.data?.campos.find((x) => x.nome === nome);
      return c ? textoDoCampo(c, r[nome]) : null;
    };
    return [texto("funcaoId"), texto("centroCustoId")].filter(Boolean).join(" · ") || "Registro";
  };
  const tabela = useTabelaFiltravel(ativas.itens, colunas, { porPaginaInicial: 50 });
  // O tour do Sobre Esta Tela (28/12/2026): a tela, as abas, a aba, as ações que o perfil alcança e as etapas próprias da aba.
  const tour: EtapaDoTour[] = [
    {
      titulo: "Gestão de Colaboradores",
      texto:
        "Os cadastros dos colaboradores, usados no Quadro de Lotação, no Painel de Bordo e nos cenários: os cargos, os tipos de movimentação, as classificações e o quadro inicial.",
    },
    ETAPA_DAS_ABAS,
    { titulo, alvo: '[data-tour="tabela-do-cadastro"]', texto: conceito },
    ...etapas,
    ...(pode ? [{ titulo: "Novo", acao: "Novo", texto: oNovo }] : []),
    ...(pode && importar && oImportar ? [{ titulo: "Importar", acao: "Importar", texto: oImportar }] : []),
    ...(pode
      ? [
          {
            titulo: "Menu Ações da Linha",
            alvo: 'main table tbody [aria-label^="Ações de"]',
            texto: semAtivo
              ? "Editar muda o registro, e Excluir o tira do cadastro, depois da confirmação."
              : "Editar muda o registro; Inativar o tira das listas de escolha, e Reativar o devolve; Excluir o tira do cadastro. O registro em uso não se exclui: o motivo aparece com o mouse parado sobre o Excluir.",
            semAlvo: "Nenhum registro na tabela.",
          },
        ]
      : []),
    ...(semAtivo ? [] : [{ titulo: "Apenas Ativas", acao: "Apenas Ativas", texto: "Esconde os registros inativos da tabela." }]),
    ...etapasDoFim,
  ];

  // Outras abas mostram este cadastro nas listas (os cargos no Lançamento Inicial…): tudo da edição se atualiza.
  const depois = () => void queryClient.invalidateQueries({ queryKey: ["edicao"] });
  const mudar = useMutation({
    mutationFn: ({ registro, acao }: { registro: Registro; acao: "excluir" | "inativar" | "reativar" }) =>
      acao === "excluir" ? edicaoService.excluir(entidade, registro.id) : edicaoService.atualizar(entidade, registro.id, { ativo: acao === "reativar" }),
    onSuccess: (_r, { acao }) => {
      toast.success(acao === "excluir" ? "Registro excluído." : acao === "inativar" ? "Registro inativado." : "Registro reativado.");
      setConfirmando(null);
      depois();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível gravar.")),
  });

  return (
    <CadastroShell
      titulo={titulo}
      exportar={
        exportarCargos ? (
          <ExportarCargos ids={tabela.filtradas.map((r) => r.id)} />
        ) : (
          <ExportarTabela titulo={`Gestão de Colaboradores · ${titulo}`} colunas={colunas.filter((c) => c.chave !== "acoes")} linhas={tabela.filtradas} />
        )
      }
      tour={tour}
      apenasAtivas={semAtivo ? undefined : ativas.controle}
      acoes={
        pode ? (
          // O Importar depois do Novo (07/12/2026, pedido do Adão).
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" className={botaoPrimario} onClick={() => setEditando(null)}>
              <Plus className="size-4" />
              Novo
            </Button>
            {importar ? (
              <Button type="button" className={botaoPrimario} onClick={() => setImportando(true)}>
                <FileUp className="size-4" />
                Importar
              </Button>
            ) : null}
          </div>
        ) : null
      }
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={def.isPending || lista.isPending}
      aviso={
        // Os quadros de destaque por Unidade e por Departamento (18/11/2026), com os registros da tabela (com os filtros dela); desde
        // 08/12/2026 (pedido do Adão), num card só, como os totais das listas das importações do Fechamento Mensal.
        lancamentoInicial && tabela.filtradas.length ? (
          <QuadrosPorDepartamentoEUnidade
            itens={tabela.filtradas.map((r) => ({
              unidade: typeof r.unidade === "string" ? r.unidade : null,
              ordemDaUnidade: typeof r.ordemDaUnidade === "number" ? r.ordemDaUnidade : null,
              departamento: typeof r.departamentoDoCadastro === "string" ? r.departamentoDoCadastro : null,
              ordemDoDepartamento: typeof r.ordemDoDepartamento === "number" ? r.ordemDoDepartamento : null,
              quantidade: 1,
            }))}
          />
        ) : null
      }
    >
      <DataTable<Registro>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={def.isPending || lista.isPending}
        error={def.isError || lista.isError ? "Erro ao carregar o cadastro." : null}
        emptyMessage="Nenhum registro encontrado"
        emptyHint={pode ? (importar ? "Use Novo ou Importar para incluir." : "Use Novo para incluir.") : "Ajuste os filtros para ver outros registros."}
        columns={colunas.map((c) => c.rotulo)}
        renderRow={(r) => {
          const ativo = registroAtivo(r);
          const emUso = typeof r.emUso === "string" ? r.emUso : null;
          return (
            <tr key={r.id} className={`border-b border-gray-100 hover:bg-gray-50 ${ativo ? "" : "text-gray-500"}`}>
              {campos.map((c) => (
                <td key={c.nome} className={`px-4 py-3 text-sm ${ehNumero(c) ? "text-right whitespace-nowrap" : ""} ${c.estreita ? "w-28 whitespace-nowrap" : ""}`}>
                  {formatar(c, r[c.nome])}
                </td>
              ))}
              {pode ? (
                <td className="px-4 py-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button type="button" size="icon" variant="outline" className="size-7 rounded-sm" aria-label={`Ações de ${nomeDo(r)}`} title="Ações">
                          <EllipsisVertical className="size-4" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="w-auto min-w-40">
                      <DropdownMenuItem onClick={() => setEditando(r.id)}>
                        <Pencil />
                        Editar
                      </DropdownMenuItem>
                      {semAtivo ? null : ativo ? (
                        <DropdownMenuItem onClick={() => setConfirmando({ registro: r, acao: "inativar" })}>
                          <Ban />
                          Inativar
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onClick={() => mudar.mutate({ registro: r, acao: "reativar" })}>
                          <RotateCcw />
                          Reativar
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" disabled={!!emUso} title={emUso ?? undefined} onClick={() => setConfirmando({ registro: r, acao: "excluir" })}>
                        <Trash2 />
                        Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              ) : null}
            </tr>
          );
        }}
      />
      {editando !== undefined ? (
        <EditarRegistroDialog
          entidade={entidade}
          id={editando}
          onFechar={() => {
            setEditando(undefined);
            depois();
          }}
        />
      ) : null}
      {importando && importar ? <ImportarColaboradoresDialog tipo={importar} onFechar={() => setImportando(false)} /> : null}
      {confirmando ? (
        <ConfirmacaoDialog
          titulo={confirmando.acao === "excluir" ? "Excluir Registro" : "Inativar Registro"}
          descricao={
            confirmando.acao === "excluir"
              ? `Exclui ${oRegistro} do cadastro. Não é possível desfazer.`
              : `Inativa ${oRegistro}: os registros que já usam o cadastro ficam como estão, e ele sai das listas de escolha. Para voltar, use Reativar no menu Ações.`
          }
          acao={confirmando.acao === "excluir" ? "Excluir" : "Inativar"}
          acaoPendente={confirmando.acao === "excluir" ? "Excluindo…" : "Inativando…"}
          pendente={mudar.isPending}
          onConfirmar={() => mudar.mutate(confirmando)}
          onFechar={() => setConfirmando(null)}
        >
          <p className="rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">{nomeDo(confirmando.registro)}</p>
        </ConfirmacaoDialog>
      ) : null}
    </CadastroShell>
  );
}
