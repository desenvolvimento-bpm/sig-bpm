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
import { CadastroShell } from "../components/CadastroShell";
import { useEdicaoCadastro } from "../components/EdicaoCadastro";
import { RecarregarPlanilha } from "../components/RecarregarPlanilha";
import { cadastrosService, type LinhaDRE } from "../services/cadastrosService";
import { edicaoService, mensagemDeErro, type PedidoReagrupar, type PlanoReagrupar } from "../services/edicaoService";
import { useApenasAtivas } from "../components/ApenasAtivas";
import { metodologiaPorExtenso, nomesDasLinhas } from "../components/metodologiaDaDRE";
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
  useRegistrarAcessoTela("/cadastros/estrutura-dre");

  const edicao = useEdicaoCadastro("estrutura-dre");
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
      comoUsar={
        <ul>
          <li>Use os filtros nos rótulos das colunas.</li>
          <li>A tabela mostra a estrutura inteira numa página só, para o arrastar alcançar qualquer linha.</li>
          <li>Use “Novo” para incluir; o lápis edita, e a exclusão fica dentro da edição.</li>
          <li>
            A coluna Grupo mostra o Grupo e a Atribuição da linha por extenso, como na edição. Clique numa linha para ver o Código dela, a
            Metodologia com os códigos e o que a linha significa.
          </li>
          <li>
            A Metodologia diz as linhas que um subtotal ou um total soma ou subtrai, pelo nome. Na edição, ela aparece por extenso no alto e
            se monta embaixo, uma linha por parcela: Somar ou Subtrair e a linha da DRE (a lista segue a ordem da estrutura, com os subtotais
            e as contas recuados); “Adicionar Linha” inclui outra, e o X tira. Ela é validada antes de gravar (as linhas existem, estão
            ativas e não fecham um círculo). Um subtotal novo pode nascer sem Metodologia (vazio, com valor zero) e receber as linhas pelo
            arrastar: solte-o dentro de um Total e solte nele os grupos e as contas. O total precisa da Metodologia, e o subtotal que já soma
            outras linhas não se esvazia pela edição.
          </li>
          <li>
            Para mudar uma linha de lugar, arraste-a pela alça no início dela e solte sobre outra linha: ela leva junto as linhas de dentro dela
            (o subtotal leva os grupos, e o grupo, as contas). Os níveis: o Total (CPV, DVV, DFO) soma Subtotais; o Subtotal (o Grupo da edição:
            CP, CF, DL…) soma Grupos; o Grupo (a Atribuição da edição: MOD, GGI, D…) soma Contas.
          </li>
          <li>
            Solte em cima de uma linha do nível acima (ela fica marcada inteira) para pôr a arrastada dentro dela, na soma: a conta dentro de um
            Grupo ou de um Subtotal (no Subtotal, ela vai ao Grupo da atribuição dela, que o SIG cria quando ele não existe), o grupo dentro de um
            Subtotal e o subtotal dentro de um Total. Solte na metade de cima ou de baixo de uma linha do mesmo nível (a marca aparece em cima ou
            embaixo dela) para pôr a arrastada antes ou depois dela, na mesma soma. Onde a regra não deixa, o cursor mostra que não dá para soltar.
          </li>
          <li>
            Mudar só a posição grava na hora, e as linhas se renumeram (1, 2, 3…). Mudar a soma abre o modal com o que muda: as somas, o Grupo e a
            Atribuição das linhas (o Código não muda), as Unidades que as somas de destino ganham (as das linhas que recebem) e as classificações
            das Contas de Resultado (o Departamento e a Atribuição das contas contábeis e o Departamento do centro de custo que fica sem contas no
            grupo de antes) e do cadastro Departamentos (o grupo novo, que ainda não é de nenhum departamento, entra nos departamentos do grupo de
            antes; o de antes sai deles quando fica sem contas), que mudam junto se a caixa estiver marcada. Se a soma de antes ficar sem nenhuma linha, o modal pede Inativar ou
            Excluir (Excluir só quando ela não tem uso), ou Cancelar.
          </li>
          <li>
            Os totais, os resultados (MB, MC, EBITDA…), as receitas e os impostos sobre elas, o resultado financeiro, o IR/CS e os volumes ficam
            fixos: só mudam de posição ao lado de outra linha da mesma soma. Um grupo ou uma conta de mesmo nome no destino: o SIG recusa e diz o
            motivo. O arrastar vale com a tabela na ordem do cadastro: com um filtro ou com a ordem de uma coluna, limpe-os antes. Como as demais
            mudanças deste cadastro, pede reapurar a competência apurada e ainda não fechada; as fechadas ficam com os valores de quando foram
            apuradas até serem reabertas e reapuradas.
          </li>
          <li>“Recarregar da Planilha” mostra o que muda em relação ao arquivo enviado antes de gravar.</li>
          <li>Marque “Apenas Ativas”, ao lado dos botões, para esconder os registros inativos.</li>
          <li>
            A Descrição muda a qualquer momento, também com movimentos: as regras da apuração, os recortes e as telas acham a linha pelo
            Código, que não muda e termina na descrição com que a linha nasceu. A Recarga dos Cadastros traz a descrição da planilha e mantém
            o Código.
          </li>
          <li>
            Os Custos de Produção se chamam CUSTOS DE PRODUÇÃO (CP) e aparecem pela sigla CP nas demais telas; a Sigla do Grupo cadastrada é
            CPP, a mesma dos Códigos das linhas dele (CPP.MOD.…).
          </li>
          <li>Com movimentos (lançamentos, valores apurados, registros das listas), o Tipo, o Grupo (e a sigla), as Unidades e a exclusão ficam bloqueados: essas informações ligam o cadastro a outras telas. O motivo aparece na edição; os demais campos continuam editáveis.</li>
          <li>
            A Atribuição é uma das do grupo, e a sigla vem dela. Nas contas (itens), ela muda também com movimentos: as regras seguem a Atribuição
            da linha (as premissas e os centros de custo dos cenários analíticos, os Índices de Reajuste, a Classificação, o Realizado por Obra e as
            Verificações), e não o Código, que fica com a de nascimento. Ao gravar, a conta sai do subtotal de antes e entra no da atribuição nova
            (antes de Outros Custos/Despesas), vai para o fim do bloco novo (se a Ordem não for trocada junto) e as contas contábeis dela ganham a
            atribuição nova (o Tipo de Verificação de cada uma diz se a Classificação a confere). Uma conta nova entra sozinha na soma do subtotal
            da atribuição dela.
          </li>
          <li>
            Os valores já gravados não mudam sozinhos: as competências apuradas antes da troca e os cenários com valores na conta aparecem no
            destaque Pendências, no alto da tela. Lá, “Reapurar” reabre a competência fechada (com a justificativa), apura com todos os Cadastros
            Gerais de agora e fecha de novo; nos cenários, “Atualizar” (os analíticos abertos) carrega a referência mantendo os meses, replica as
            Médias de Referência das contas afetadas e recalcula; “Refazer Subtotais” só move os valores entre os subtotais; “Manter” deixa o
            cenário como está (uma versão congelada, como histórico).
          </li>
          <li>A Recarga dos Cadastros traz a Atribuição da planilha: ajuste a planilha antes de recarregar, ou a troca feita aqui volta.</li>
          <li>Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais; trocar a Descrição, não): até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a mensagem diz quais competências reapurar.</li>
        </ul>
      }
      descricao="A DRE é cadastro, não código. Editável aqui; a Metodologia é validada antes de gravar. A Atribuição das contas muda também com movimentos, e as competências e os cenários com valores nelas ficam nas Pendências."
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
