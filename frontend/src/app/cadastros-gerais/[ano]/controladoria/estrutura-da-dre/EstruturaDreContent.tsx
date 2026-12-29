"use client";

import { Fragment, useMemo, useState, type DragEvent } from "react";
import { ChevronDown, ChevronRight, GripVertical } from "lucide-react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { DataTable } from "@/components/shared/DataTable";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { CadastroShell } from "@/app/cadastros-gerais/components/CadastroShell";
import { useEdicaoCadastro } from "@/app/cadastros-gerais/components/EdicaoCadastro";
import { RecarregarPlanilha, usePodeRecarregarPlanilha } from "@/app/cadastros-gerais/components/RecarregarPlanilha";
import {
  ETAPA_DA_RECARGA,
  ETAPA_DO_REAPURAR,
  etapaApenasAtivas,
  etapaDasAbas,
  etapaDaTabela,
  etapaDoEditar,
  etapaDoNovo,
  etapasPara,
} from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { cadastrosService, type LinhaDRE } from "@/app/cadastros-gerais/services/cadastrosService";
import { edicaoService, mensagemDeErro, type PedidoReagrupar, type PlanoReagrupar } from "@/app/cadastros-gerais/services/edicaoService";
import { useApenasAtivas } from "@/app/cadastros-gerais/components/ApenasAtivas";
import { metodologiaPorExtenso, nomesDasLinhas } from "@/app/cadastros-gerais/components/metodologiaDaDRE";
import { estruturaDoArrastar, type Posicao } from "./arrastarNaEstrutura";
import { PendenciasDaEstrutura } from "./PendenciasDaEstrutura";
import { ReagruparDialog } from "./ReagruparDialog";

const ativoDoRegistro = (r: { ativo: boolean }) => r.ativo;

/**
 * A estrutura inteira vem de uma vez: o filtro e a ordem das colunas valem para todas as linhas. E ela aparece numa página só
 * (21/12/2026, base teste 3600, pedido do Adão): o arrastar alcança qualquer linha, como soltar o CF em cima do CPV.
 */
const TODOS = 5000;

const ROTULO_TIPO: Record<LinhaDRE["tipo"], string> = {
  SECAO: "Seção",
  ITEM: "Item",
  SUBTOTAL: "Subtotal",
  TOTAL: "Total",
};

/** A DRE é hierárquica; a indentação é o que torna a estrutura legível. */
const RECUO_TIPO: Record<LinhaDRE["tipo"], string> = {
  SECAO: "",
  ITEM: "pl-8",
  SUBTOTAL: "pl-4",
  TOTAL: "",
};

/** O Grupo e a Atribuição por extenso, como na edição (21/12/2026, base teste 3600, pedido do Adão; antes, as siglas). */
const grupoEAtribuicao = (l: LinhaDRE) => `${l.grupo}${l.atribuicao ? ` · ${l.atribuicao}` : ""}`;

/** As colunas; a Metodologia, por extenso, com os nomes das linhas (`nomes`, pelo código). */
const colunasDa = (nomes: Map<string, string>): Coluna<LinhaDRE>[] => [
  { chave: "ordem", rotulo: "#", valor: (l) => l.ordem, tipo: "numero" },
  { chave: "linha", rotulo: "Linha", valor: (l) => l.descricao },
  { chave: "tipo", rotulo: "Tipo", valor: (l) => ROTULO_TIPO[l.tipo] },
  { chave: "grupo", rotulo: "Grupo", valor: grupoEAtribuicao },
  { chave: "metodologia", rotulo: "Metodologia", valor: (l) => (l.expressao ? metodologiaPorExtenso(l.expressao, nomes) : null) },
  {
    chave: "unidades",
    rotulo: "Unidades",
    valor: (l) => l.unidades.map((u) => u.unidadeNegocio.nome).sort().join(", "),
  },
  // Sem conta a célula mostra "—": no filtro, entra como vazia.
  { chave: "contas", rotulo: "Contas", valor: (l) => l._count.contas || null, tipo: "numero" },
];
const EDITAR: Coluna<LinhaDRE> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };
/** A alça de arrastar (18/12/2026, base teste 3600: como os Indicadores), no início da linha. */
const ARRASTAR: Coluna<LinhaDRE> = { chave: "arrastar", rotulo: "", semFiltro: true, classe: "w-8" };
const CHAVE_DAS_LINHAS = ["cadastros", "linhas-dre", TODOS];

export function EstruturaDreContent() {
  useRegistrarAcessoTela("/cadastros-gerais/controladoria/estrutura-da-dre");

  const edicao = useEdicaoCadastro("estrutura-dre");
  const podeRecarregar = usePodeRecarregarPlanilha();
  const [aberta, setAberta] = useState<string | null>(null);

  const { data, isPending, isError } = useQuery({
    queryKey: CHAVE_DAS_LINHAS,
    queryFn: () =>
      cadastrosService.linhasDRE({
        pagina: 1,
        porPagina: TODOS,
      }),
    placeholderData: keepPreviousData,
  });
  // O Reordenar (18/12/2026, como os Indicadores): quem edita arrasta as linhas pela alça, em toda a estrutura do exercício.
  const reordenavel = edicao.pode;
  // Os nomes das linhas na Metodologia por extenso (21/12/2026, base teste 3600): a descrição, e a que se repete com as siglas.
  const nomes = useMemo(() => nomesDasLinhas((data?.itens ?? []).filter((l) => l.tipo !== "SECAO")), [data?.itens]);
  const colunas = useMemo(() => [...(reordenavel ? [ARRASTAR] : []), ...colunasDa(nomes), ...(edicao.pode ? [EDITAR] : [])], [edicao.pode, reordenavel, nomes]);
  const ativas = useApenasAtivas(data?.itens, ativoDoRegistro);
  const tabela = useTabelaFiltravel(ativas.itens, colunas, { porPaginaInicial: TODOS });

  // Arrastar só com a tabela na ordem do cadastro (sem filtros nem a ordem de uma coluna): a posição na tela é a da Ordem.
  const podeArrastar = reordenavel && !tabela.ativos;
  const queryClient = useQueryClient();
  // O arrastar que reagrupa (20/12/2026, base teste 3600): a linha leva as de dentro dela; dentro de uma linha do nível acima, entra na
  // soma dela; antes ou depois de uma do mesmo nível, fica ao lado dela, na mesma soma (arrastarNaEstrutura.ts).
  const arrastar = useMemo(() => estruturaDoArrastar(data?.itens ?? []), [data?.itens]);
  const [arrastada, setArrastada] = useState<LinhaDRE | null>(null);
  const [alvo, setAlvo] = useState<{ id: string; posicao: Posicao } | null>(null);
  const [plano, setPlano] = useState<{ pedido: PedidoReagrupar; plano: PlanoReagrupar } | null>(null);
  const noBloco = useMemo(() => (arrastada ? arrastar.bloco(arrastada) : new Set<string>()), [arrastada, arrastar]);
  const gravar = useMutation({
    mutationFn: ({ pedido, escolha }: { pedido: PedidoReagrupar; escolha: { atualizarClassificacoes: boolean; vazio: "INATIVAR" | "EXCLUIR" | null } }) =>
      edicaoService.reagrupar(pedido, escolha),
    onSuccess: (r) => {
      setPlano(null);
      toast.success(`${r.aviso}${r.apuradasPorReapurar.length ? ` Reapure ${r.apuradasPorReapurar.join(", ")}.` : ""}`);
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível mover a linha.")),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["cadastros"] }),
  });
  // O plano primeiro: só a posição grava na hora; mudar a soma abre o modal com o que muda.
  const planejar = useMutation({
    mutationFn: (pedido: PedidoReagrupar) => edicaoService.planoReagrupar(pedido),
    onSuccess: (p, pedido) => {
      if (p.tipo === "REORDENAR") gravar.mutate({ pedido, escolha: { atualizarClassificacoes: false, vazio: null } });
      else setPlano({ pedido, plano: p });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível mover a linha.")),
  });
  const ocupado = planejar.isPending || gravar.isPending;
  const terminar = () => {
    setArrastada(null);
    setAlvo(null);
  };
  /** Solta a linha arrastada sobre o `destino`, no lugar marcado (antes, depois ou dentro dele). */
  const soltar = (destino: LinhaDRE) => {
    const origem = arrastada;
    const posicao = alvo?.id === destino.id ? alvo.posicao : null;
    terminar();
    if (!origem || !posicao || origem.id === destino.id) return;
    planejar.mutate({ linhaId: origem.id, alvoId: destino.id, posicao });
  };
  /** Sobre outra linha: aceita soltar onde a regra deixa e marca o lugar (a linha inteira: dentro; em cima ou embaixo: ao lado). */
  const sobre = (e: DragEvent<HTMLTableRowElement>, l: LinhaDRE) => {
    if (!arrastada) return;
    const caixa = e.currentTarget.getBoundingClientRect();
    const posicao = arrastar.zona(arrastada, l, (e.clientY - caixa.top) / caixa.height);
    if (!posicao) {
      if (alvo?.id === l.id) setAlvo(null);
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (alvo?.id !== l.id || alvo.posicao !== posicao) setAlvo({ id: l.id, posicao });
  };

  return (
    <CadastroShell
      apenasAtivas={ativas.controle}
      titulo="Estrutura da DRE"
      exportar={<ExportarTabela titulo="Cadastros · Estrutura da DRE" colunas={colunas} linhas={tabela.filtradas} />}
      tour={etapasPara(
        [
          {
            titulo: "Estrutura da DRE",
            texto:
              "As linhas da DRE do exercício: as seções, as contas, os subtotais e os totais, com a Metodologia que soma cada subtotal e cada total. A apuração, os Resultados e os cenários montam a DRE por este cadastro.",
          },
          etapaDasAbas("Controladoria"),
          {
            titulo: "Pendências",
            alvo: '[data-tour="pendencias-da-estrutura"]',
            texto:
              "O quadro vermelho aparece quando uma conta trocou de atribuição: o botão Pendências lista as competências para reapurar e os cenários para atualizar, que mudam só por esses passos.",
            semAlvo: "Nenhuma pendência de mudança de atribuição.",
          },
          etapaDaTabela(
            "A estrutura inteira numa página só, com o Grupo e a Atribuição de cada linha por extenso. Clique numa linha para ver o Código, a Metodologia com os códigos e a definição dela.",
            false,
          ),
          {
            titulo: "Mover uma Linha",
            alvo: '[data-tour="alca-de-arrastar"]',
            texto:
              "Arraste a linha pela alça e solte sobre outra: ela leva junto as linhas de dentro dela. Mudar só a posição grava na hora; mudar a soma abre o modal com o que muda antes de gravar.",
            semAlvo: "A alça aparece no início de cada linha da tabela.",
            soQuemEdita: true,
          },
          {
            titulo: "Níveis",
            texto:
              "O Total soma Subtotais; o Subtotal (o Grupo da edição) soma Grupos; o Grupo (a Atribuição da edição) soma Contas. Os totais, os resultados, as receitas e os volumes ficam fixos.",
          },
          ...(podeRecarregar ? [ETAPA_DA_RECARGA] : []),
          etapaDoNovo("Novo", "Inclui uma linha. Um subtotal novo pode nascer sem Metodologia e receber as linhas pelo arrastar."),
          etapaDoEditar(
            "O lápis edita a linha; a Metodologia se monta por parcelas e é validada antes de gravar. Com movimentos, o Tipo, o Grupo, as Unidades e a exclusão ficam bloqueados.",
          ),
          {
            titulo: "Atribuição",
            texto:
              "A Atribuição de uma conta muda também com movimentos: as regras seguem a atribuição nova, e as competências apuradas e os cenários com valores na conta vão para as Pendências.",
          },
          etapaApenasAtivas(),
          { ...ETAPA_DO_REAPURAR, texto: `${ETAPA_DO_REAPURAR.texto} Trocar a Descrição não pede reapurar.` },
        ],
        edicao.pode,
      )}
      acoes={
        <div className="flex items-center gap-2">
          <RecarregarPlanilha />
          {edicao.botaoNovo}
        </div>
      }
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPaginaChange={tabela.setPagina}
      carregando={isPending}
      aviso={<PendenciasDaEstrutura podeConduzir={edicao.pode} />}
    >
      <DataTable<LinhaDRE>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={isPending}
        error={isError ? "Erro ao carregar a estrutura da DRE." : null}
        emptyMessage="Nenhuma linha encontrada"
        emptyHint="Ajuste os filtros para ver outras linhas."
        columns={[...(reordenavel ? [""] : []), "#", "Linha", "Tipo", "Grupo", "Metodologia", "Unidades", "Contas", ...edicao.colunaEditar]}
        renderRow={(item) => {
          // Toda linha abre (21/12/2026, base teste 3600): o Código saiu da coluna Linha e fica no detalhe.
          const abre = true;
          const aberto = aberta === item.id;
          return (
          <Fragment key={item.id}>
          <tr
            className={`border-b border-gray-100 hover:bg-gray-50 ${abre ? "cursor-pointer" : ""} ${noBloco.has(item.id) ? "opacity-50" : ""} ${
              alvo?.id === item.id
                ? alvo.posicao === "DENTRO"
                  ? "bg-gray-100 shadow-[inset_0_0_0_2px_var(--color-gray-900)]"
                  : alvo.posicao === "DEPOIS"
                    ? "shadow-[inset_0_-2px_0_0_var(--color-gray-900)]"
                    : "shadow-[inset_0_2px_0_0_var(--color-gray-900)]"
                : ""
            }`}
            onClick={abre ? () => setAberta(aberto ? null : item.id) : undefined}
            onDragOver={podeArrastar ? (e) => sobre(e, item) : undefined}
            onDrop={
              podeArrastar
                ? (e) => {
                    e.preventDefault();
                    soltar(item);
                  }
                : undefined
            }
          >
            {reordenavel ? (
              <td className="w-8 px-1 py-3 text-gray-400" onClick={(e) => e.stopPropagation()}>
                <span
                  data-tour="alca-de-arrastar"
                  draggable={podeArrastar && arrastar.arrastavel(item) && !ocupado}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", item.id);
                    // A linha inteira na imagem do arrastar, e não só a alça.
                    const linha = e.currentTarget.closest("tr");
                    if (linha) e.dataTransfer.setDragImage(linha, 12, 12);
                    setArrastada(item);
                  }}
                  onDragEnd={terminar}
                  title={
                    !podeArrastar
                      ? "Limpe os filtros e a ordem das colunas para arrastar"
                      : arrastar.arrastavel(item)
                        ? "Arraste para mudar a posição ou a soma da linha, com as linhas de dentro dela"
                        : "Esta linha fica fixa"
                  }
                  className={`inline-flex rounded-sm p-0.5 ${podeArrastar && arrastar.arrastavel(item) ? "cursor-grab hover:bg-gray-100 hover:text-gray-900 active:cursor-grabbing" : "cursor-not-allowed opacity-40"}`}
                >
                  <GripVertical className="size-4" />
                </span>
              </td>
            ) : null}
            <td className="px-4 py-3 text-xs text-gray-400">
              {item.ordem}
            </td>
            <td className={`px-4 py-3 text-sm text-gray-900 ${RECUO_TIPO[item.tipo]}`}>
              <div className="flex items-baseline gap-2" title={item.codigo}>
                {abre ? (
                  aberto ? <ChevronDown className="size-3.5 shrink-0 self-center text-gray-400" /> : <ChevronRight className="size-3.5 shrink-0 self-center text-gray-400" />
                ) : null}
                <span className={`min-w-0 break-words ${item.tipo === "ITEM" ? "font-normal" : "font-bold"}`}>{item.descricao}</span>
              </div>
            </td>
            <td className="px-4 py-3 text-xs text-gray-600">
              {ROTULO_TIPO[item.tipo]}
            </td>
            {/* A largura mínima (21/12/2026): o Grupo por extenso não quebra em muitas linhas ao lado da Metodologia. */}
            <td className="min-w-56 px-4 py-3 text-xs break-words text-gray-600">
              <span className="block">{item.grupo}</span>
              {item.atribuicao ? <span className="block text-gray-500">{item.atribuicao}</span> : null}
            </td>
            <td className="px-4 py-3 text-xs break-words text-gray-600">
              {item.expressao ? metodologiaPorExtenso(item.expressao, nomes) : <span className="text-gray-400">—</span>}
            </td>
            <td className="px-4 py-3 text-xs break-words text-gray-600">
              {item.unidades.length === 0
                ? "—"
                : item.unidades
                    .map((u) => u.unidadeNegocio.nome)
                    .sort()
                    .join(", ")}
            </td>
            <td className="px-4 py-3 text-xs text-gray-600">
              {item._count.contas > 0 ? item._count.contas : "—"}
            </td>
            {edicao.pode ? (
              <td className="w-12 px-2 py-3" onClick={(e) => e.stopPropagation()}>
                {edicao.botaoEditar(item.id)}
              </td>
            ) : null}
          </tr>
          {aberto ? (
            <tr className="border-b border-gray-100 bg-gray-50/60">
              <td colSpan={reordenavel ? 2 : 1} />
              <td colSpan={6 + (edicao.pode ? 1 : 0)} className="space-y-1.5 px-4 py-2.5 text-xs text-gray-700">
                <p>
                  <span className="text-gray-500">Código:</span> <code>{item.codigo}</code>
                </p>
                {item.expressao ? (
                  <p>
                    <span className="text-gray-500">Metodologia com os códigos:</span> <code className="break-all">{item.expressao}</code>
                  </p>
                ) : null}
                {item.definicao ? (
                  <p>
                    <span className="text-gray-500">Definição:</span> {item.definicao}
                  </p>
                ) : null}
              </td>
            </tr>
          ) : null}
          </Fragment>
          );
        }}
      />
      {edicao.dialogo}
      {plano ? (
        <ReagruparDialog
          plano={plano.plano}
          nomesDasLinhas={nomes}
          gravando={gravar.isPending}
          onCancelar={() => setPlano(null)}
          onConfirmar={(escolha) => gravar.mutate({ pedido: plano.pedido, escolha })}
        />
      ) : null}
    </CadastroShell>
  );
}
