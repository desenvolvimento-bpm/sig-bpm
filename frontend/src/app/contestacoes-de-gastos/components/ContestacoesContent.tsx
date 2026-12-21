"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Check, CheckCheck, Cog, EllipsisVertical, FileText, ListTree, MessageSquareShare, MessageSquareText, PencilLine, X } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { DataTable } from "@/components/shared/DataTable";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { botaoPrimario } from "@/app/cenarios/components/CenarioDialog";
import { ItensDoMovimentoDialog } from "@/app/competencias/[anoMes]/dre/components/ItensDoMovimentoDialog";
import { AvisoDoFechamentoAberto, useFechamentoAberto } from "./FechamentoAberto";
import { moeda } from "@/app/competencias/[anoMes]/utils/formatacao";

import { contestacoesService, mensagemDeErro, quemResponde, ROTULO_SITUACAO, type Contestacao, type SituacaoContestacao, type StatusDoProcessamento } from "../services/contestacoesService";
import { ReclassificacaoContestacaoDialog, type OrigemDaReclassificacao } from "@/app/cadastros/reclassificacoes-contestacao/ReclassificacaoContestacaoDialog";
import { EditarContestacaoDialog } from "./EditarContestacaoDialog";

export type AbaDasContestacoes = "solicitadas" | "recebidas" | "validacoes";

const dataCurta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : null);
const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null);
const movimento = (c: { emissao: string | null; cliForn: string | null; historico: string | null }) => [dataCurta(c.emissao), c.cliForn, c.historico].filter(Boolean).join(" · ") || "—";
const de = (c: Contestacao) => [c.centroNovo ? c.centroAntes : null, c.contaNova ? c.contaAntes : null].filter(Boolean).join(" / ");
const para = (c: Contestacao) => [c.centroNovo, c.contaNova].filter(Boolean).join(" / ");
/** As competências da contestação: a do movimento ou, com as anteriores e posteriores, da primeira à última. */
export const periodo = (c: Contestacao) => (c.competencias.length > 1 ? `${c.competencias[0]} a ${c.competencias[c.competencias.length - 1]}` : c.competencia);
/** O período curto, no mesmo ano ("01 a 09/2026"). */
const periodoCurto = (c: Contestacao) => {
  const [p, u] = [c.competencias[0], c.competencias[c.competencias.length - 1]];
  return c.competencias.length > 1 && p.slice(3) === u.slice(3) ? `${p.slice(0, 2)} a ${u}` : periodo(c);
};
/** O valor e, com mais de um movimento, quantos ("R$ 1.200,00 em 6 movimentos"); na de itens, quantos itens. */
const valorEMovimentos = (c: Contestacao) =>
  `${moeda(c.valor)}${c.itensContestados ? ` em ${c.itensContestados} ${plural(c.itensContestados, "item", "itens")} do movimento` : c.movimentos.length > 1 ? ` em ${c.movimentos.length} movimentos` : ""}`;
/** O título do Valor: os movimentos e o contestado, ou (na de itens, 10/11/2026) o valor dos itens e o do movimento inteiro. */
const tituloDoValor = (c: Contestacao) =>
  c.itensContestados
    ? `${c.itensContestados} ${plural(c.itensContestados, "item", "itens")} do movimento: ${moeda(c.valor)} de ${moeda(c.valorDoMovimento)}`
    : c.movimentos.length > 1
      ? `Em ${c.movimentos.length} movimentos; o contestado: ${moeda(c.valorDoMovimento)}`
      : undefined;
/** "A, B e C". */
const emLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));
const anterioresEPosteriores = (c: Contestacao) =>
  [c.anteriores ? "anteriores" : null, c.posteriores ? "posteriores" : null].filter(Boolean).join(" e ");

/**
 * Por que a contestação não cria uma Reclassificação por Contestação (14/12/2026; nulo se cria): a de itens de um movimento não cria, nem a
 * do movimento sem fornecedor (a regra é do fornecedor).
 */
const motivoSemReclassificacao = (c: Contestacao) =>
  c.itensContestados
    ? "A contestação é de itens de um movimento: a reclassificação se cria só da contestação de um movimento inteiro"
    : !c.cliForn?.trim()
      ? "O movimento não tem fornecedor: a reclassificação é do fornecedor"
      : null;
/**
 * Os campos da Criar Reclassificação (14/12/2026), pela contestação: o fornecedor; o centro e a conta antigos, os do balancete; os novos, os
 * da contestação (sem eles, o centro e a conta que valiam ao contestar); a Vigência (De), a primeira competência dela; a (Até) em branco.
 */
const origemDaReclassificacao = (c: Contestacao): OrigemDaReclassificacao => {
  const [mes, ano] = (c.competencias[0] ?? c.competencia).split("/");
  return {
    contestacaoId: c.id,
    numero: c.numero,
    valores: {
      fornecedor: c.cliForn ?? "",
      centroAntigoId: c.edicao.centroBalanceteId ?? c.edicao.centroAntesId ?? "",
      centroNovoId: c.edicao.centroNovoId ?? c.edicao.centroAntesId ?? c.edicao.centroBalanceteId ?? "",
      contaAntigaId: c.edicao.contaBalanceteId,
      contaNovaId: c.edicao.contaNovaId ?? c.edicao.contaAntesId,
      vigenciaInicio: `${ano}-${mes}`,
      vigenciaFim: null,
    },
  };
};

const ESTILO_SITUACAO: Record<SituacaoContestacao, string> = {
  PENDENTE: "border-yellow-200 bg-yellow-50 text-yellow-800",
  ACATADA: "border-blue-200 bg-blue-50 text-blue-700",
  RECUSADA: "border-red-200 bg-red-50 text-red-700",
  VALIDADA: "border-green-200 bg-green-50 text-green-700",
};

/**
 * O detalhe da correção, pelos movimentos: no balancete, pelos lançamentos (e de que competência) — com mais de um movimento,
 * quantos de cada.
 */
function detalheDaCorrecao(c: Contestacao) {
  const n = c.movimentos.length;
  const { noBalancete, porLancamentos } = c.correcao;
  const quantos = (k: number) => (n > 1 ? ` (${k})` : "");
  const balancete = noBalancete ? `No Cubo Contábil${quantos(noBalancete)}` : null;
  const lancamentos = porLancamentos ? `Lançamentos de ${c.lancadaEm ?? "—"}${quantos(porLancamentos)}` : null;
  if (c.situacao === "VALIDADA") return [balancete, lancamentos].filter(Boolean).join("; ") || "Sem correção pelo SIG";
  if (c.situacao !== "ACATADA") return null;
  return [balancete, lancamentos].filter(Boolean).join("; ") || null;
}

/**
 * A situação, com o detalhe da validação (no balancete, pelos lançamentos ou fora do SIG), nas abas Solicitadas e Recebidas; na
 * tela Validações, sem o detalhe (a coluna Processamento mostra onde cada contestação está).
 */
function Situacao({ c, comDetalhe = true }: { c: Contestacao; comDetalhe?: boolean }) {
  const detalhe = comDetalhe ? detalheDaCorrecao(c) : null;
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className={`inline-block w-fit rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${ESTILO_SITUACAO[c.situacao]}`}>{ROTULO_SITUACAO[c.situacao]}</span>
      {detalhe ? <span className="text-[11px] text-gray-500">{detalhe}</span> : null}
    </span>
  );
}

/** O Processamento (15/12/2026, pedido do Adão: a coluna das Validações), pelos critérios do Processar. */
const ROTULO_PROCESSAMENTO: Record<StatusDoProcessamento, string> = {
  PRONTA: "Pronta para Processar",
  AGUARDA_IMPORTAR: "Aguarda Importar",
  PARCIAL: "Parcial",
  PROCESSADA: "Processada",
  FORA_DO_SIG: "Fora do SIG",
  AGUARDA_FECHAMENTO: "Aguarda o Fechamento",
};
const ESTILO_PROCESSAMENTO: Record<StatusDoProcessamento, string> = {
  PRONTA: "border-blue-200 bg-blue-50 text-blue-700",
  AGUARDA_IMPORTAR: "border-yellow-200 bg-yellow-50 text-yellow-800",
  PARCIAL: "border-yellow-200 bg-yellow-50 text-yellow-800",
  PROCESSADA: "border-green-200 bg-green-50 text-green-700",
  FORA_DO_SIG: "border-gray-200 bg-gray-50 text-gray-600",
  AGUARDA_FECHAMENTO: "border-gray-200 bg-gray-50 text-gray-700",
};
/** O Processamento em texto (a coluna, o filtro e o Exportar); a pendente e a recusada não se processam. */
const rotuloDoProcessamento = (c: Contestacao) => (c.processamento.status ? ROTULO_PROCESSAMENTO[c.processamento.status] : null);

/**
 * O detalhe do Processamento: a competência aberta da pronta; a fechada (ou o balancete reimportado) da que aguarda o Importar;
 * quantos movimentos estão corrigidos na parcial; onde ficou a correção da processada.
 */
function detalheDoProcessamento(c: Contestacao): string | null {
  const p = c.processamento;
  const movimentos = (n: number) => `${n} ${plural(n, "movimento", "movimentos")}`;
  const fechadas = p.foraDoBalancete === p.aguardam ? "fora do Cubo Contábil reimportado" : `${emLista(p.competenciasQueAguardam)} ${plural(p.competenciasQueAguardam.length, "fechada", "fechadas")}`;
  switch (p.status) {
    case "PRONTA":
      return [
        p.total > 1 ? `${movimentos(p.prontos)} de ${p.total} com a competência aberta` : `${c.competencias[0] ?? "—"} aberta`,
        p.aguardam ? `${movimentos(p.aguardam)} ${plural(p.aguardam, "aguarda", "aguardam")} o Importar (${fechadas})` : null,
      ]
        .filter(Boolean)
        .join("; ");
    case "AGUARDA_IMPORTAR":
      return p.foraDoBalancete === p.aguardam ? "Fora do Cubo Contábil reimportado" : `${emLista(p.competenciasQueAguardam)} ${plural(p.competenciasQueAguardam.length, "fechada", "fechadas")}`;
    case "PARCIAL":
      return `${p.corrigidos} de ${movimentos(p.total)} ${plural(p.corrigidos, "corrigido", "corrigidos")}; ${p.aguardam} ${plural(p.aguardam, "aguarda", "aguardam")} o Importar (${fechadas})`;
    case "PROCESSADA":
      return detalheDaCorrecao(c);
    case "FORA_DO_SIG":
      return "Validada pelo Alterar Status";
    case "AGUARDA_FECHAMENTO":
      return `Do Acompanhamento dos Gastos: ${c.doAcompanhamento ?? "o mês"} ainda não foi importado no Fechamento Mensal`;
    default:
      return null;
  }
}

/** A célula do Processamento: a etiqueta do status e o detalhe; a pendente e a recusada, um traço. */
function Processamento({ c }: { c: Contestacao }) {
  const s = c.processamento.status;
  if (!s)
    return (
      <span className="text-gray-400" title={c.situacao === "PENDENTE" ? "Só a contestação acatada se processa" : "A contestação recusada não se processa"}>
        —
      </span>
    );
  const detalhe = detalheDoProcessamento(c);
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className={`inline-block w-fit rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${ESTILO_PROCESSAMENTO[s]}`}>{ROTULO_PROCESSAMENTO[s]}</span>
      {detalhe ? <span className="text-[11px] text-gray-500">{detalhe}</span> : null}
    </span>
  );
}

/**
 * As telas das Contestações de Gastos (27/10/2026, pedido do Adão): a aba Solicitadas (as do usuário), a Recebidas (as
 * dos centros de custo de que ele é o responsável, com Acatar e Recusar) e a tela Validações (todas, com Processar,
 * Alterar Status e, desde 14/12/2026, Criar Reclassificação). A tabela tem os filtros nos rótulos das colunas, como as demais do SIG.
 */
export function ContestacoesContent({ aba }: { aba: AbaDasContestacoes }) {
  useRegistrarAcessoTela(`/contestacoes-de-gastos/${aba}`);
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const consulta = useQuery({ queryKey: ["contestacoes", aba], queryFn: () => contestacoesService.listar(aba) });
  const [acatando, setAcatando] = useState<Contestacao | null>(null);
  const [recusando, setRecusando] = useState<Contestacao | null>(null);
  const [alterando, setAlterando] = useState<Contestacao | null>(null);
  const [editando, setEditando] = useState<Contestacao | null>(null);
  const [vendo, setVendo] = useState<Contestacao | null>(null);
  const [criando, setCriando] = useState<Contestacao | null>(null);
  const [lendo, setLendo] = useState<{ c: Contestacao; o: "motivo" | "justificativa" } | null>(null);
  const [processando, setProcessando] = useState(false);
  // As abas Solicitadas e Recebidas (30/10/2026, pedido do Adão): a tabela enxuta, com o Motivo, a Justificativa, os
  // movimentos e a resposta no menu da coluna Ações.
  const enxuta = aba !== "validacoes";
  // Com uma competência do Fechamento Mensal aberta (23/11/2026, pedido do Adão), somente leitura: sem Acatar, Recusar, Editar e
  // Alterar Status, com o destaque. O Processar continua (15/12/2026, pedido do Adão): no reprocessamento, a competência reaberta
  // recebe as acatadas no próprio balancete.
  const aberta = useFechamentoAberto();
  const podeResponder = (c: Contestacao) =>
    !aberta && aba === "recebidas" && c.situacao === "PENDENTE" && !c.revisao && c.souResponsavel && hasPermission("contestacoes.recebidas:editar");
  // A revisão (21/12/2026, decisão do Adão): o solicitante confirma ou cancela a contestação do movimento que mudou ou saiu do RM.
  const podeRevisar = (c: Contestacao) => !aberta && aba === "solicitadas" && !!c.revisao && hasPermission("contestacoes.solicitadas:editar");
  const [confirmando, setConfirmando] = useState<Contestacao | null>(null);
  const [cancelando, setCancelando] = useState<Contestacao | null>(null);
  const confirmar = useMutation({
    mutationFn: (id: string) => contestacoesService.confirmar(id),
    onSuccess: (c) => {
      toast.success(`Contestação nº ${c.numero} confirmada: ela volta para ${quemResponde(c)}.`);
      setConfirmando(null);
      void queryClient.invalidateQueries({ queryKey: ["contestacoes"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível confirmar a contestação.")),
  });
  const cancelar = useMutation({
    mutationFn: (id: string) => contestacoesService.cancelar(id),
    onSuccess: (r) => {
      toast.success(`Contestação nº ${r.numero} cancelada.`);
      setCancelando(null);
      void queryClient.invalidateQueries({ queryKey: ["contestacoes"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível cancelar a contestação.")),
  });
  const atualizar = () => queryClient.invalidateQueries({ queryKey: ["contestacoes"] });
  const responder = useMutation({
    mutationFn: (d: { id: string; acatar: boolean; justificativa: string | null }) => contestacoesService.responder(d.id, { acatar: d.acatar, justificativa: d.justificativa }),
    onSuccess: (c) => {
      toast.success(`Contestação nº ${c.numero} ${c.situacao === "ACATADA" ? "acatada" : "recusada"}.`);
      setAcatando(null);
      setRecusando(null);
      void atualizar();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível responder a contestação.")),
  });

  const responsavel = (c: Contestacao) => (c.situacao === "PENDENTE" ? quemResponde(c) : c.respondidaPor);
  const colunas: Coluna<Contestacao>[] = enxuta
    ? (
        [
          { chave: "numero", rotulo: "Nº", tipo: "numero", valor: (c) => c.numero },
          { chave: "competencia", rotulo: "Competência", valor: (c) => c.competencias.join(", "), texto: periodo },
          { chave: "fornecedor", rotulo: "Fornecedor", valor: (c) => c.cliForn },
          { chave: "filial", rotulo: "Filial", tipo: "numero", valor: (c) => c.filial, texto: (c) => String(c.filial) },
          { chave: "valor", rotulo: "Valor", tipo: "numero", alinhamento: "direita", valor: (c) => Number(c.valor), texto: (c) => moeda(c.valor) },
          { chave: "de", rotulo: "De", valor: de },
          { chave: "para", rotulo: "Para", valor: para },
          // A mesma estrutura nas duas abas: o Solicitante (na Recebidas) no lugar do Responsável (na Solicitadas).
          aba === "recebidas" ? { chave: "solicitante", rotulo: "Solicitante", valor: (c: Contestacao) => c.solicitante } : { chave: "responsavel", rotulo: "Responsável", valor: responsavel },
          { chave: "situacao", rotulo: "Situação", valor: (c) => ROTULO_SITUACAO[c.situacao] },
          { chave: "acoes", rotulo: "Ações", semFiltro: true },
        ] as Coluna<Contestacao>[]
      ).map((c) => ({ ...c, classe: "px-2!" }))
    : (
        [
          { chave: "numero", rotulo: "Nº", tipo: "numero", valor: (c) => c.numero },
          { chave: "competencia", rotulo: "Competência", valor: (c) => c.competencias.join(", "), texto: periodo },
          { chave: "movimento", rotulo: "Movimento", valor: movimento },
          { chave: "valor", rotulo: "Valor", tipo: "numero", alinhamento: "direita", valor: (c) => Number(c.valor), texto: (c) => moeda(c.valor) },
          { chave: "de", rotulo: "De", valor: de },
          { chave: "para", rotulo: "Para", valor: para },
          { chave: "solicitante", rotulo: "Solicitante", valor: (c) => c.solicitante },
          { chave: "situacao", rotulo: "Situação", valor: (c) => ROTULO_SITUACAO[c.situacao] },
          { chave: "responsavel", rotulo: "Responsável", valor: responsavel },
          // O Processamento (15/12/2026, pedido do Adão): onde cada contestação está no Processar.
          { chave: "processamento", rotulo: "Processamento", valor: rotuloDoProcessamento },
          { chave: "acoes", rotulo: "Ações", semFiltro: true },
        ] as Coluna<Contestacao>[]
      ).map((c) => ({ ...c, classe: "px-2!" }));
  // O Exportar da Validações leva também o Motivo e a Justificativa (na tela, no menu Ações).
  // E os dois, os itens contestados (10/11/2026: a contestação de itens do movimento) e o valor do movimento inteiro.
  const doMovimento: Coluna<Contestacao>[] = [
    { chave: "itens", rotulo: "Itens Contestados", tipo: "numero", valor: (c) => c.itensContestados || null },
    { chave: "valorDoMovimento", rotulo: "Valor do Movimento", tipo: "numero", alinhamento: "direita", valor: (c) => Number(c.valorDoMovimento), texto: (c) => moeda(c.valorDoMovimento) },
  ];
  const colunasDoExportar: Coluna<Contestacao>[] = enxuta
    ? [...colunas, ...doMovimento]
    : [
        ...colunas,
        { chave: "detalheDoProcessamento", rotulo: "Detalhe do Processamento", valor: detalheDoProcessamento },
        ...doMovimento,
        { chave: "motivo", rotulo: "Motivo", valor: (c) => c.motivo },
        { chave: "justificativa", rotulo: "Justificativa", valor: (c) => c.justificativa },
      ];
  const tabela = useTabelaFiltravel(consulta.data, colunas);
  const acatadas = (consulta.data ?? []).filter((c) => c.situacao === "ACATADA");
  const diretos = acatadas.reduce((s, c) => s + c.correcao.diretos, 0);
  const itensNoMes = acatadas.reduce((s, c) => s + c.correcao.itensNoMes, 0);
  const paraLancamentos = acatadas.reduce((s, c) => s + c.correcao.paraLancamentos, 0);

  const titulos: Record<AbaDasContestacoes, { titulo: string; sobre: string }> = {
    solicitadas: { titulo: "Contestações", sobre: "As contestações que você pediu, com a situação de cada uma." },
    recebidas: {
      titulo: "Contestações",
      sobre: "As contestações pedidas por outros usuários para os centros de custo do seu recorte (as suas ficam em Solicitadas): acate ou recuse as pendentes.",
    },
    validacoes: {
      titulo: "Validações",
      sobre:
        "Todas as contestações, de todos os usuários e de todas as competências: processe as acatadas e veja, na coluna Processamento, onde cada uma está; edite o centro e a conta novos das pendentes e das acatadas, mude a situação de qualquer uma e crie, a partir da contestação de um movimento inteiro, a reclassificação que vale nos fechamentos seguintes.",
    },
  };

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo={titulos[aba].titulo}
        exportar={<ExportarTabela titulo={`Contestações de Gastos · ${aba === "validacoes" ? "Validações" : aba === "solicitadas" ? "Solicitadas" : "Recebidas"}`} colunas={colunasDoExportar} linhas={tabela.filtradas} />}
        sobre={<p>{titulos[aba].sobre}</p>}
        comoUsar={
          <ul>
            <li>
              Para contestar um movimento, abra o extrato de uma linha (a lupa) na tela Resultados do Fechamento Mensal ou nos Resultados Empresariais e
              clique na conta de um lançamento: no Cubo Contábil da conta, “Contestar”, na coluna Ações, abre o modal para sugerir o novo centro de custo e/ou
              a nova conta de resultado (as listas buscam por código ou nome) e, se quiser, o motivo. Os centros são os de um departamento da DRE com o código de três níveis (como 1.01.00000001; sem os genéricos, como 1.01, e sem os sem código); as
              contas, as do departamento do centro (o novo; sem ele, o do movimento) e as do Extra-Operacional; com um centro novo de outro departamento, a conta do movimento não serve, e a nova conta é obrigatória. A lupa ao lado de cada campo abre a lista inteira — os centros de custo (o departamento, a atribuição e o rateio) e as Contas de Resultado (a linha e o grupo da DRE, o departamento, a atribuição e o rateio) —, e clicar num item o escolhe. No canto de baixo do modal, “Regras de Rateio” mostra as regras vigentes no mês do movimento: como cada rateio se divide entre as unidades.
            </li>
            <li>
              “Contestar Anteriores” e “Contestar Posteriores” levam junto os movimentos do mesmo fornecedor, na mesma conta e no mesmo centro de custo,
              nas competências anteriores e nas seguintes já importadas (sem os que já têm uma contestação em andamento); marcadas, o modal mostra o
              total que muda de centro e/ou de conta, competência por competência. A contestação é uma só: a coluna Competência mostra da primeira à
              última, o Valor é o total, e “Ver Movimentos”, no menu da coluna Ações, lista cada um (a emissão, o
              histórico e o valor), com a correção dele. Com o ID do movimento no RM (a coluna ID do Balancete (Lista)), o botão Itens abre os itens da
              requisição ou da nota fiscal dele (as abas Requisições (Lista) e Notas Fiscais (Lista) importadas), e o “Exportar”, no canto de baixo dele, à
              direita, baixa esses itens em Excel.
            </li>
            <li>
              Para contestar só alguns itens de um movimento: no Cubo Contábil da conta, o botão Itens abre os itens da requisição ou da nota fiscal; marque
              os itens do movimento e clique em “Contestar Selecionados”. A contestação leva só o valor deles (o resto do movimento fica no centro e na
              conta de hoje), sem anteriores e posteriores; o Valor mostra o dos itens, com quantos são, e os itens contestados aparecem com o número da
              contestação no Itens do Ver Movimentos. Um item fica numa contestação só (a recusada o libera), e o movimento com itens contestados não se
              contesta inteiro. Só os itens da conta e do centro de custo do movimento se contestam assim: quando a nota ou a requisição foi lançada no
              Cubo Contábil em outra conta (como num pagamento a fornecedor), os itens ficam sem a caixa, com um aviso, e o movimento se contesta inteiro.
            </li>
            <li>
              A contestação vai para quem responde pelo centro de custo (o novo; sem centro novo, o do movimento): os usuários com Editar em Contestações
              › Recebidas, cada um no seu recorte (Controle de Usuários › Perfis) — com recorte por centro de custo, os centros da lista dele; por
              departamento, os centros dos departamentos dele; sem recorte (a Controladoria), todos. Qualquer um deles acata ou recusa, na aba
              Recebidas, que só traz as pedidas por outros usuários (as suas ficam em Solicitadas). Quem pede e responde pelo centro já tem a
              contestação acatada.
            </li>
            <li>
              No Acompanhamento dos Gastos, o extrato de um valor tem o “Contestar” em cada movimento do mês buscado no RM (só o movimento, sem as
              anteriores e as posteriores). A contestação mostra “Acompanhamento” embaixo da competência e é respondida como as outras; a acatada vale
              já no Acompanhamento dos Gastos, e a Controladoria a valida depois que o mês for importado no Fechamento Mensal (até lá, o
              Processamento dela é Aguarda o Fechamento). Se o movimento mudar de valor ou sair do RM antes disso, a contestação fica pendente, Em
              revisão: quem pediu a confirma (ela passa a ser do movimento de agora e volta para o responsável) ou a cancela, no menu da coluna Ações
              da aba Solicitadas.
            </li>
            <li>
              As situações: Pendente (o responsável ainda não respondeu), Acatada (o responsável aceitou; espera a Controladoria), Recusada e Validada (a
              Controladoria corrigiu o movimento — no Cubo Contábil, ou pelos lançamentos da aba Contestações dos Lançamentos).{" "}
              O motivo (de quem pediu) e a justificativa (da recusa ou da mudança de situação em Validações) ficam no menu da coluna Ações.
            </li>
            {aba === "recebidas" ? (
              <li>
                No menu da coluna Ações, “Acatar” aceita a contestação pendente e “Recusar” a recusa (a justificativa é opcional), cada um depois da
                confirmação num modal (contra o clique acidental). Recusada, a contestação é cancelada, e o movimento contábil permanece como está. O
                menu fica destacado quando a contestação espera a sua resposta.
              </li>
            ) : null}
            {aba === "validacoes" ? (
              <>
                <li>
                  “Processar” corrige os movimentos das acatadas: com a competência do movimento aberta, no próprio Cubo Contábil (a classificação aplica o
                  centro e a conta novos; a competência apurada pede reapuração); com ela fechada, o movimento fica para o Importar da aba Contestações
                  dos Lançamentos, para virar o estorno e o lançamento novo numa competência aberta (com rateio, divididos entre as unidades pelos
                  percentuais da competência do movimento). A contestação de itens vira o estorno e o lançamento novo, com o valor dos itens, nos
                  lançamentos da competência do movimento (a aba Contestações dos Lançamentos; com ela fechada, também fica para o Importar), e o Cubo Contábil
                  não muda. A contestação fica validada quando todos os movimentos dela estão corrigidos. O Processar funciona também com uma
                  competência do Fechamento Mensal aberta: para levar ao Cubo Contábil de um mês fechado as acatadas dele, reabra a competência no Fechamento
                  Mensal, clique em “Processar”, apure e feche de novo.
                </li>
                <li>
                  A coluna Processamento mostra onde cada contestação está: Pronta para Processar (o Processar corrige agora os movimentos dela, com a
                  competência aberta), Aguarda Importar (a competência do movimento está fechada: ele vai pelo Importar da aba Contestações dos
                  Lançamentos de uma competência aberta, ou pelo Processar com a competência dele reaberta), Parcial (parte dos movimentos corrigida, o
                  resto à espera do Importar), Processada (no Cubo Contábil ou pelos lançamentos, com a competência deles), Fora do SIG (validada pelo
                  Alterar Status, sem correção no SIG) e Aguarda o Fechamento (a do Acompanhamento dos Gastos, cujo mês ainda não foi importado no
                  Fechamento Mensal). A pendente e a recusada ficam com um traço. O Exportar leva também o detalhe.
                </li>
                <li>
                  No menu da coluna Ações, “Editar” troca o novo centro de custo e/ou a nova conta de resultado de uma contestação pendente ou acatada,
                  sem movimento corrigido, com as mesmas listas e regras do Contestar (com um centro novo de outro departamento, a nova conta é
                  obrigatória); a situação não muda, e a alteração fica na Auditoria.
                </li>
                <li>
                  No menu da coluna Ações, “Alterar Status” muda a situação de qualquer contestação, com a justificativa (obrigatória). Tirar uma validada (ou
                  uma acatada com movimentos já corrigidos) desfaz as correções (no Cubo Contábil, na próxima apuração; os lançamentos manuais saem); pôr
                  como validada por aqui não corrige nada no SIG.
                </li>
                <li>
                  No menu da coluna Ações, “Criar Reclassificação” (de quem edita Cadastros Gerais › Contábil › Reclassificações por Contestação) abre o
                  modal da regra que repete a contestação nos fechamentos seguintes. O Fornecedor, o Centro de Custo Antigo e a Conta de Resultado
                  Antiga (os do Cubo Contábil do RM) vêm da contestação e ficam bloqueados. O Centro de Custo Novo e a Conta de Resultado Nova (os da
                  contestação; sem um deles, o que valia ao contestar) e a Vigência (De) (a primeira competência da contestação) vêm preenchidos e se
                  trocam: a busca acha por código ou nome, e a lupa ao lado abre a lista inteira dos centros de custo ou das contas de resultado,
                  como no Contestar. A Vigência (Até) fica em branco — preencha-a ou deixe-a em branco, sem data limite. O Gravar leva a regra para a aba Reclassificações por Contestação, e a classificação de cada competência da
                  vigência (a importação do Cubo Contábil, a apuração e a reapuração) passa a levar os movimentos do fornecedor no centro e na conta antigos
                  para os novos (os movimentos com contestação própria, como os desta, ficam com a contestação deles). Só a contestação de um movimento
                  inteiro cria reclassificação: na de itens de um movimento, a ação fica indisponível.
                </li>
              </>
            ) : null}
            <li>
              Com uma competência do Fechamento Mensal aberta ou em conferência, as Contestações de Gastos ficam somente leitura até ela ser
              fechada: o destaque Somente Leitura, com a borda esquerda vermelha, diz qual é a competência, e Acatar, Recusar, Editar, Alterar Status
              e o Contestar dos extratos ficam indisponíveis (a consulta, os movimentos e os itens continuam). Continuam o Processar das Validações e a
              Importação das contestações na aba Contestações dos Lançamentos Manuais, que fazem parte do fechamento, e o Criar Reclassificação (ele
              grava no cadastro das Reclassificações por Contestação).
            </li>
            <li>Use os filtros nos rótulos das colunas.</li>
          </ul>
        }
        acoes={
          aba === "validacoes" ? (
            <PermissionGuard permission="contestacoes_validacoes:editar">
              <Button
                type="button"
                className={botaoPrimario}
                disabled={!acatadas.length}
                onClick={() => setProcessando(true)}
                title={acatadas.length ? "Corrigir as contestações acatadas" : "Nenhuma contestação acatada"}
              >
                <Cog className="size-4" />
                Processar
              </Button>
            </PermissionGuard>
          ) : undefined
        }
      />
      <AvisoDoFechamentoAberto competencia={aberta} onde="tela" />
      <QuadroTabela>
        <DataTable<Contestacao>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={consulta.isPending}
          error={consulta.isError ? mensagemDeErro(consulta.error, "Erro ao carregar as contestações.") : null}
          emptyMessage="Nenhuma contestação"
          emptyHint={aba === "solicitadas" ? "Conteste um movimento no Cubo Contábil de uma conta (o extrato das linhas, nos Resultados)." : "Nada por aqui."}
          columns={colunas.map((c) => c.rotulo)}
          renderRow={(c) =>
            enxuta ? (
              <LinhaEnxuta
                key={c.id}
                c={c}
                aba={aba}
                podeResponder={podeResponder(c)}
                podeRevisar={podeRevisar(c)}
                respondendo={responder.isPending}
                onConfirmar={() => setConfirmando(c)}
                onCancelar={() => setCancelando(c)}
                onVerMovimentos={() => setVendo(c)}
                onLer={(o) => setLendo({ c, o })}
                onAcatar={() => setAcatando(c)}
                onRecusar={() => setRecusando(c)}
              />
            ) : (
              <LinhaDaValidacao
                key={c.id}
                c={c}
                podeEditar={!aberta && hasPermission("contestacoes_validacoes:editar")}
                podeCriarReclassificacao={hasPermission("contestacoes_validacoes:editar") && hasPermission("cadastro_contabil.reclassificacoes_contestacao:editar")}
                onVerMovimentos={() => setVendo(c)}
                onLer={(o) => setLendo({ c, o })}
                onEditar={() => setEditando(c)}
                onAlterar={() => setAlterando(c)}
                onCriarReclassificacao={() => setCriando(c)}
              />
            )
          }
        />
      </QuadroTabela>

      {vendo ? <MovimentosDialog c={vendo} aba={aba} onFechar={() => setVendo(null)} /> : null}
      {criando ? <ReclassificacaoContestacaoDialog registro={null} origem={origemDaReclassificacao(criando)} pode onFechar={() => setCriando(null)} /> : null}
      {lendo ? <TextoDaContestacaoDialog c={lendo.c} o={lendo.o} onFechar={() => setLendo(null)} /> : null}
      {confirmando ? (
        <ConfirmacaoDialog
          titulo={`Confirmar a Contestação nº ${confirmando.numero}`}
          descricao={
            confirmando.revisao?.valorNoRm
              ? `${confirmando.revisao.texto} Confirmada, a contestação passa a ser do movimento de agora (${moeda(confirmando.revisao.valorNoRm)}) e volta para ${quemResponde(confirmando)}.`
              : `${confirmando.revisao?.texto ?? ""} Confirmada, a contestação fica à espera do movimento (ou da importação do mês no Fechamento Mensal), sem novo aviso até lá.`
          }
          acao="Confirmar"
          acaoPendente="Confirmando…"
          destrutiva={false}
          pendente={confirmar.isPending}
          onConfirmar={() => confirmar.mutate(confirmando.id)}
          onFechar={() => setConfirmando(null)}
        />
      ) : null}
      {cancelando ? (
        <ConfirmacaoDialog
          titulo={`Cancelar a Contestação nº ${cancelando.numero}`}
          descricao={`${cancelando.revisao?.texto ?? ""} Cancelada, a contestação sai (a Auditoria a guarda), e o movimento fica como está.`}
          acao="Cancelar Contestação"
          acaoPendente="Cancelando…"
          pendente={cancelar.isPending}
          onConfirmar={() => cancelar.mutate(cancelando.id)}
          onFechar={() => setCancelando(null)}
        />
      ) : null}
      {acatando ? <AcatarDialog c={acatando} pendente={responder.isPending} onFechar={() => setAcatando(null)} onAcatar={() => responder.mutate({ id: acatando.id, acatar: true, justificativa: null })} /> : null}
      {recusando ? <RecusarDialog c={recusando} pendente={responder.isPending} onFechar={() => setRecusando(null)} onRecusar={(j) => responder.mutate({ id: recusando.id, acatar: false, justificativa: j })} /> : null}
      {editando ? (
        <EditarContestacaoDialog
          c={editando}
          onFechar={() => setEditando(null)}
          onEditada={() => {
            setEditando(null);
            void atualizar();
          }}
        />
      ) : null}
      {alterando ? (
        <AlterarStatusDialog
          c={alterando}
          onFechar={() => setAlterando(null)}
          onAlterada={() => {
            setAlterando(null);
            void atualizar();
          }}
        />
      ) : null}
      {processando ? (
        <ProcessarDialog
          acatadas={acatadas.length}
          diretos={diretos}
          itensNoMes={itensNoMes}
          paraLancamentos={paraLancamentos}
          onFechar={() => setProcessando(false)}
          onProcessado={() => {
            setProcessando(false);
            void atualizar();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * A linha da tela Validações (10/11/2026, pedido do Adão): como as das abas da tela Contestações — o Movimento inteiro, que
 * quebra a linha quando não cabe, o antes e o depois com espaço —, sem as colunas Motivo e Justificativa, que
 * ficam no menu Ações com o Ver Movimentos, o Editar (o centro e/ou a conta novos), o Alterar Status e o Criar Reclassificação (14/12/2026).
 */
function LinhaDaValidacao({
  c,
  podeEditar,
  podeCriarReclassificacao,
  onVerMovimentos,
  onLer,
  onEditar,
  onAlterar,
  onCriarReclassificacao,
}: {
  c: Contestacao;
  podeEditar: boolean;
  podeCriarReclassificacao: boolean;
  onVerMovimentos: () => void;
  onLer: (o: "motivo" | "justificativa") => void;
  onEditar: () => void;
  onAlterar: () => void;
  onCriarReclassificacao: () => void;
}) {
  const semReclassificacao = motivoSemReclassificacao(c);
  const detalhe = [`Filial ${c.filial}`, c.contaBalancete ? `Conta do Cubo Contábil ${c.contaBalancete}` : null, !c.comItem && !c.doAcompanhamento ? "fora do Cubo Contábil reimportado" : null].filter(Boolean).join(" · ");
  return (
    <tr className="border-b border-gray-100 align-top text-xs hover:bg-gray-50">
      <td className="px-2 py-2 font-medium">{c.numero}</td>
      <td className="px-2 py-2 whitespace-nowrap" title={c.competencias.join(", ")}>
        {periodoCurto(c)}
        {c.doAcompanhamento ? <div className="text-gray-500">Acompanhamento</div> : null}
        {c.competencias.length > 1 ? (
          <div className="text-gray-500">
            {c.competencias.length} {plural(c.competencias.length, "competência", "competências")}
          </div>
        ) : null}
      </td>
      {/* O Movimento e, embaixo, a filial e a conta; o texto longo quebra a linha. */}
      <td className="min-w-56 px-2 py-2">
        <div className="break-words" title={movimento(c)}>
          {movimento(c)}
        </div>
        <div className="break-words text-gray-500" title={detalhe}>
          {detalhe}
        </div>
      </td>
      <td className="px-2 py-2 text-right whitespace-nowrap" title={tituloDoValor(c)}>
        {moeda(c.valor)}
        {c.itensContestados ? (
          <div className="text-gray-500">
            {c.itensContestados} {plural(c.itensContestados, "item", "itens")}
          </div>
        ) : c.movimentos.length > 1 ? (
          <div className="text-gray-500">
            {c.movimentos.length} {plural(c.movimentos.length, "movimento", "movimentos")}
          </div>
        ) : null}
      </td>
      <td className="min-w-44 px-2 py-2">
        {c.centroNovo ? <TextoEmLinhas texto={c.centroAntes ?? "—"} /> : null}
        {c.contaNova ? <TextoEmLinhas texto={c.contaAntes ?? "—"} /> : null}
      </td>
      <td className="min-w-44 px-2 py-2 font-medium">
        {c.centroNovo ? <TextoEmLinhas texto={c.centroNovo} /> : null}
        {c.contaNova ? <TextoEmLinhas texto={c.contaNova} /> : null}
      </td>
      <td className="px-2 py-2">
        <span className="whitespace-nowrap">{c.solicitante}</span>
        <div className="whitespace-nowrap text-gray-500">{dataHora(c.solicitadaEm)}</div>
      </td>
      <td className="px-2 py-2">
        <Situacao c={c} comDetalhe={false} />
      </td>
      <td className="px-2 py-2">
        {c.situacao === "PENDENTE" ? (
          <span className="break-words text-gray-600" title={`Aguarda ${quemResponde(c)}`}>
            Aguarda {quemResponde(c)}
          </span>
        ) : c.respondidaPor ? (
          <>
            <span className="whitespace-nowrap">{c.respondidaPor}</span>
            <div className="whitespace-nowrap text-gray-500">{dataHora(c.respondidaEm)}</div>
          </>
        ) : (
          <span className="text-gray-400">—</span>
        )}
      </td>
      <td className="min-w-32 px-2 py-2">
        <Processamento c={c} />
      </td>
      <td className="px-2 py-2 whitespace-nowrap">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="size-7 rounded-sm"
                aria-label={`Ações da contestação nº ${c.numero}`}
                title={`Ações: ${emLista(["Motivo", "Justificativa", "Ver Movimentos", ...(podeEditar ? ["Editar", "Alterar Status"] : []), ...(podeCriarReclassificacao ? ["Criar Reclassificação"] : [])])}`}
              >
                <EllipsisVertical className="size-4" />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-auto min-w-44">
            <DropdownMenuItem disabled={!c.motivo} onClick={() => onLer("motivo")}>
              <MessageSquareText />
              Motivo
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!c.justificativa} onClick={() => onLer("justificativa")}>
              <FileText />
              Justificativa
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onVerMovimentos}>
              <ListTree />
              Ver Movimentos
            </DropdownMenuItem>
            {podeEditar ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={!!c.edicao.motivoNaoEditar} title={c.edicao.motivoNaoEditar ?? "Trocar o novo centro de custo e/ou a nova conta de resultado"} onClick={onEditar}>
                  <PencilLine />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onAlterar}>
                  <Cog />
                  Alterar Status
                </DropdownMenuItem>
              </>
            ) : null}
            {podeCriarReclassificacao ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={!!semReclassificacao}
                  title={
                    semReclassificacao ??
                    (c.reclassificacoes
                      ? `Já ${plural(c.reclassificacoes, "há uma reclassificação criada", `há ${c.reclassificacoes} reclassificações criadas`)} a partir desta contestação (Cadastros Gerais › Contábil › Reclassificações por Contestação)`
                      : "Criar a regra que repete a contestação nos fechamentos seguintes (Cadastros Gerais › Contábil › Reclassificações por Contestação)")
                  }
                  onClick={onCriarReclassificacao}
                >
                  <MessageSquareShare />
                  Criar Reclassificação
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}

/**
 * A linha das abas Solicitadas e Recebidas (30/10/2026, pedido do Adão): o fornecedor, a filial, o antes e o depois com
 * espaço (no máximo três quebras de linha por contestação), a situação e o menu Ações — o Motivo, a Justificativa, Ver
 * Movimentos e, na Recebidas, Acatar e Recusar.
 */
function LinhaEnxuta({
  c,
  aba,
  podeResponder,
  podeRevisar,
  respondendo,
  onVerMovimentos,
  onLer,
  onAcatar,
  onRecusar,
  onConfirmar,
  onCancelar,
}: {
  c: Contestacao;
  aba: AbaDasContestacoes;
  podeResponder: boolean;
  /** A revisão (21/12/2026): o solicitante confirma ou cancela (Solicitadas). */
  podeRevisar: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
  respondendo: boolean;
  onVerMovimentos: () => void;
  onLer: (o: "motivo" | "justificativa") => void;
  onAcatar: () => void;
  onRecusar: () => void;
}) {
  return (
    <tr className="border-b border-gray-100 align-top text-xs hover:bg-gray-50">
      <td className="px-2 py-2 font-medium">{c.numero}</td>
      <td className="px-2 py-2 whitespace-nowrap" title={c.competencias.join(", ")}>
        {periodoCurto(c)}
        {c.doAcompanhamento ? <div className="text-gray-500">Acompanhamento</div> : null}
        {c.competencias.length > 1 ? (
          <div className="text-gray-500">
            {c.competencias.length} {plural(c.competencias.length, "competência", "competências")}
          </div>
        ) : null}
      </td>
      <td className="min-w-36 px-2 py-2">
        <div className="break-words" title={c.cliForn ?? undefined}>
          {c.cliForn ?? <span className="text-gray-400">—</span>}
        </div>
      </td>
      <td className="px-2 py-2">{c.filial}</td>
      <td className="px-2 py-2 text-right whitespace-nowrap" title={tituloDoValor(c)}>
        {moeda(c.valor)}
        {c.itensContestados ? (
          <div className="text-gray-500">
            {c.itensContestados} {plural(c.itensContestados, "item", "itens")}
          </div>
        ) : null}
      </td>
      {/* De e Para com a maior parte da largura: o centro e a conta inteiros, que quebram a linha quando não cabem. */}
      <td className="min-w-52 px-2 py-2">
        {c.centroNovo ? <TextoEmLinhas texto={c.centroAntes ?? "—"} /> : null}
        {c.contaNova ? <TextoEmLinhas texto={c.contaAntes ?? "—"} /> : null}
      </td>
      <td className="min-w-52 px-2 py-2 font-medium">
        {c.centroNovo ? <TextoEmLinhas texto={c.centroNovo} /> : null}
        {c.contaNova ? <TextoEmLinhas texto={c.contaNova} /> : null}
      </td>
      {/* A mesma estrutura nas duas abas: na Recebidas, o Solicitante no lugar do Responsável, no mesmo formato. */}
      {aba === "recebidas" ? (
        <td className="px-2 py-2">
          <span className="whitespace-nowrap">{c.solicitante}</span>
          <div className="whitespace-nowrap text-gray-500">{dataHora(c.solicitadaEm)}</div>
        </td>
      ) : (
        <td className="px-2 py-2">
          {c.situacao === "PENDENTE" ? (
            <span className="break-words text-gray-600" title={`Aguarda ${quemResponde(c)}`}>
              Aguarda {quemResponde(c)}
            </span>
          ) : c.respondidaPor ? (
            <>
              <span className="whitespace-nowrap">{c.respondidaPor}</span>
              <div className="whitespace-nowrap text-gray-500">{dataHora(c.respondidaEm)}</div>
            </>
          ) : (
            <span className="text-gray-400">—</span>
          )}
        </td>
      )}
      <td className="px-2 py-2">
        <Situacao c={c} />
        {c.revisao ? (
          <div className="mt-1 max-w-56 rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-2 py-1 text-[11px] text-gray-800" title={c.revisao.texto}>
            Em revisão: {c.revisao.texto} {aba === "solicitadas" ? "Confirme ou cancele no menu Ações." : "Espera o solicitante confirmar ou cancelar."}
          </div>
        ) : null}
      </td>
      <td className="px-2 py-2 whitespace-nowrap">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="icon"
                variant="outline"
                className={`size-7 rounded-sm ${podeResponder || podeRevisar ? "border-bpm-primary bg-bpm-primary hover:bg-bpm-primary-hover" : ""}`}
                aria-label={`Ações da contestação nº ${c.numero}`}
                title={
                  podeResponder
                    ? "Ações (a contestação espera a sua resposta: acate ou recuse)"
                    : podeRevisar
                      ? "Ações (o movimento mudou ou saiu do RM: confirme ou cancele a contestação)"
                      : "Ações: Motivo, Justificativa e Ver Movimentos"
                }
              >
                <EllipsisVertical className="size-4" />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-auto min-w-44">
            <DropdownMenuItem disabled={!c.motivo} onClick={() => onLer("motivo")}>
              <MessageSquareText />
              Motivo
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!c.justificativa} onClick={() => onLer("justificativa")}>
              <FileText />
              Justificativa
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onVerMovimentos}>
              <ListTree />
              Ver Movimentos
            </DropdownMenuItem>
            {aba === "solicitadas" && c.revisao ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={!podeRevisar} onClick={onConfirmar}>
                  <CheckCheck />
                  Confirmar
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" disabled={!podeRevisar} onClick={onCancelar}>
                  <Ban />
                  Cancelar
                </DropdownMenuItem>
              </>
            ) : null}
            {aba === "recebidas" ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={!podeResponder || respondendo} onClick={onAcatar}>
                  <Check />
                  Acatar
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" disabled={!podeResponder} onClick={onRecusar}>
                  <X />
                  Recusar
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}

/** Um centro ou uma conta, inteiro: o texto longo quebra a linha (e também fica no título). */
function TextoEmLinhas({ texto }: { texto: string }) {
  return (
    <div className="break-words" title={texto}>
      {texto}
    </div>
  );
}

/** O Motivo (de quem pediu) ou a Justificativa (da recusa ou da mudança de situação) de uma contestação, num modal pequeno. */
function TextoDaContestacaoDialog({ c, o, onFechar }: { c: Contestacao; o: "motivo" | "justificativa"; onFechar: () => void }) {
  const motivo = o === "motivo";
  const autoria = motivo
    ? `${c.solicitante}, ${dataHora(c.solicitadaEm)}`
    : [c.justificadaPor ?? "SIG", dataHora(c.justificadaEm)].filter(Boolean).join(", ");
  return (
    <Dialog open onOpenChange={(x) => (!x ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {motivo ? "Motivo" : "Justificativa"} da Contestação nº {c.numero}
          </DialogTitle>
          <DialogDescription>
            {c.cliForn ?? "—"} · {valorEMovimentos(c)} · {ROTULO_SITUACAO[c.situacao]}
          </DialogDescription>
        </DialogHeader>
        <p className="rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm whitespace-pre-wrap text-gray-900">{(motivo ? c.motivo : c.justificativa) ?? "—"}</p>
        <p className="text-xs text-gray-500">{autoria}</p>
      </DialogContent>
    </Dialog>
  );
}

const ROTULO_CORRECAO = { NO_BALANCETE: "No Cubo Contábil", LANCAMENTO_MANUAL: "Pelos lançamentos" } as const;

/**
 * Ver Movimentos: os movimentos da contestação (o contestado e os das anteriores e posteriores), com a correção de cada um e,
 * com o ID do movimento no RM (10/11/2026), o botão Itens: os itens da requisição ou da nota fiscal dele.
 */
function MovimentosDialog({ c, aba, onFechar }: { c: Contestacao; aba: AbaDasContestacoes; onFechar: () => void }) {
  const [vendoItens, setVendoItens] = useState<Contestacao["movimentos"][number] | null>(null);
  const comId = c.movimentos.some((m) => m.idMovimento);
  const correcao = (m: Contestacao["movimentos"][number]) =>
    m.formaValidacao
      ? m.formaValidacao === "LANCAMENTO_MANUAL" && c.lancadaEm
        ? `Lançamentos de ${c.lancadaEm}`
        : ROTULO_CORRECAO[m.formaValidacao]
      : c.situacao === "ACATADA"
        ? m.competenciaFechada || !m.comItem
          ? "Aguarda Importar"
          : "Pronta para Processar"
        : "—";
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] w-[min(64rem,calc(100%_-_2rem))] max-w-none flex-col overflow-hidden rounded-sm sm:max-w-none">
        <DialogHeader>
          <DialogTitle>Movimentos da Contestação nº {c.numero}</DialogTitle>
          <DialogDescription>
            {c.cliForn ?? "—"} · {c.contaBalancete ?? "—"} · {c.centroAntes ?? "sem centro de custo"}:{" "}
            {c.itensContestados
              ? `${c.itensContestados} ${plural(c.itensContestados, "item", "itens")} do movimento contestado (${moeda(c.valor)} de ${moeda(c.valorDoMovimento)}; os itens no botão Itens). Eles vão`
              : c.movimentos.length > 1
                ? `o movimento contestado e os das ${anterioresEPosteriores(c)}. Todos vão`
                : "o movimento contestado. Ele vai"}{" "}
            para{" "}
            {para(c) || "—"}.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-gray-200">
          <table className="tabela-sig w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-600">
                <th className="px-3 py-1.5 font-medium">Competência</th>
                <th className="px-3 py-1.5 font-medium">Emissão</th>
                <th className="px-3 py-1.5 font-medium">Histórico</th>
                <th className="px-3 py-1.5 font-medium">Filial</th>
                {comId ? <th className="px-3 py-1.5 font-medium">ID</th> : null}
                <th className="px-3 py-1.5 text-right font-medium">Valor</th>
                <th className="px-3 py-1.5 font-medium">Correção</th>
                {comId ? <th className="px-3 py-1.5 font-medium">Ações</th> : null}
              </tr>
            </thead>
            <tbody>
              {c.movimentos.map((m) => (
                <tr key={m.id} className={`border-b border-gray-100 align-top ${m.principal ? "bg-yellow-50" : ""}`}>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    {m.competencia}
                    {m.principal ? <span className="ml-1 text-gray-500">(o contestado)</span> : null}
                  </td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{dataCurta(m.emissao) ?? "—"}</td>
                  <td className="px-3 py-1.5">
                    {m.historico ?? "—"}
                    {!m.comItem ? <div className="text-gray-500">fora do Cubo Contábil reimportado</div> : null}
                  </td>
                  <td className="px-3 py-1.5">{m.filial}</td>
                  {comId ? (
                    <td className="px-3 py-1.5 whitespace-nowrap" title={m.idMovimento && !m.itens ? "Nenhum item com este ID nas requisições e nas notas fiscais importadas" : undefined}>
                      {m.idMovimento ?? <span className="text-gray-400">—</span>}
                    </td>
                  ) : null}
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">
                    {moeda(m.valor)}
                    {m.valorDoMovimento ? (
                      <div className="text-gray-500">
                        {m.itensContestados} {plural(m.itensContestados, "item", "itens")} de {moeda(m.valorDoMovimento)}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{correcao(m)}</td>
                  {comId ? (
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {m.idMovimento && m.itens > 0 ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-6 rounded-sm px-2 text-[11px]"
                          onClick={() => setVendoItens(m)}
                          title={`Os itens da requisição ou da nota fiscal do movimento (${m.itens} ${plural(m.itens, "item", "itens")})`}
                        >
                          <ListTree className="size-3.5" />
                          Itens
                        </Button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="shrink-0 text-right text-sm text-gray-700">
          {c.movimentos.length} {plural(c.movimentos.length, "movimento", "movimentos")} em {c.competencias.length}{" "}
          {plural(c.competencias.length, "competência", "competências")} · Total <span className="font-bold text-gray-900">{moeda(c.valor)}</span>
        </p>
        {vendoItens?.idMovimento ? (
          <ItensDoMovimentoDialog
            movimento={{
              idMovimento: vendoItens.idMovimento,
              emissao: vendoItens.emissao,
              cliForn: vendoItens.cliForn,
              historico: vendoItens.historico,
              valor: vendoItens.valorDoMovimento ?? vendoItens.valor,
              conta: c.contaBalanceteReduzido,
              centro: c.codigoCentroCusto,
            }}
            queryKey={["contestacoes", aba, c.id, "itens", vendoItens.id]}
            carregar={() => contestacoesService.itensDoMovimento(aba, c.id, vendoItens.id)}
            onFechar={() => setVendoItens(null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** O que a contestação muda, para a confirmação de Acatar e Recusar: o centro e/ou a conta de antes e os novos. */
function DeEPara({ c }: { c: Contestacao }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
      <dt className="text-gray-500">Fornecedor</dt>
      <dd className="text-gray-900">
        {c.cliForn ?? "—"} · {valorEMovimentos(c)} · {periodo(c)}
      </dd>
      <dt className="text-gray-500">De</dt>
      <dd className="text-gray-900">{de(c) || "—"}</dd>
      <dt className="text-gray-500">Para</dt>
      <dd className="font-medium text-gray-900">{para(c) || "—"}</dd>
    </dl>
  );
}

/** Acatar (aba Recebidas): a confirmação, para evitar o clique acidental. */
function AcatarDialog({ c, pendente, onFechar, onAcatar }: { c: Contestacao; pendente: boolean; onFechar: () => void; onAcatar: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Acatar a Contestação nº {c.numero}</DialogTitle>
          <DialogDescription>Confirme que a contestação procede. Acatada, ela vai para a Controladoria, que valida e corrige o movimento.</DialogDescription>
        </DialogHeader>
        <DeEPara c={c} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={pendente} onClick={onAcatar}>
            <Check className="size-4" />
            {pendente ? "Acatando…" : "Acatar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Recusar (aba Recebidas): a confirmação, com a justificativa (opcional), que aparece para quem pediu. */
function RecusarDialog({ c, pendente, onFechar, onRecusar }: { c: Contestacao; pendente: boolean; onFechar: () => void; onRecusar: (justificativa: string | null) => void }) {
  const [texto, setTexto] = useState("");
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Recusar a Contestação nº {c.numero}</DialogTitle>
          <DialogDescription>
            Confirme a recusa. Recusada, a contestação é cancelada, e o movimento contábil permanece como está. A justificativa (opcional) aparece para quem
            pediu, nas Contestações e em Validações.
          </DialogDescription>
        </DialogHeader>
        <DeEPara c={c} />
        <div className="space-y-1.5">
          <Label htmlFor="rc-justificativa">Justificativa (Opcional)</Label>
          <textarea id="rc-justificativa" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} rows={3} className="w-full rounded-sm border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50" disabled={pendente} onClick={() => onRecusar(texto.trim() || null)}>
            <X className="size-4" />
            {pendente ? "Recusando…" : "Recusar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Alterar Status (Validações): qualquer situação, com a justificativa obrigatória. */
function AlterarStatusDialog({ c, onFechar, onAlterada }: { c: Contestacao; onFechar: () => void; onAlterada: () => void }) {
  const [situacao, setSituacao] = useState<SituacaoContestacao>(c.situacao);
  const [texto, setTexto] = useState("");
  const salvar = useMutation({
    mutationFn: () => contestacoesService.alterarSituacao(c.id, { situacao, justificativa: texto.trim() }),
    onSuccess: (x) => {
      toast.success(`Contestação nº ${x.numero}: ${ROTULO_SITUACAO[x.situacao]}.`);
      onAlterada();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível alterar a situação.")),
  });
  // Desfaz as correções: a validada (ou a acatada com movimentos corrigidos) que deixa de ser validada.
  const corrigidos = c.correcao.noBalancete + c.correcao.porLancamentos;
  const desfaz = situacao !== "VALIDADA" && corrigidos > 0;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Alterar Status da Contestação nº {c.numero}</DialogTitle>
          <DialogDescription>
            {movimento(c)} · {valorEMovimentos(c)} · hoje, {ROTULO_SITUACAO[c.situacao]}. A justificativa aparece nas Contestações e em Validações.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="as-situacao">Situação</Label>
            <select id="as-situacao" value={situacao} onChange={(e) => setSituacao(e.target.value as SituacaoContestacao)} className="h-9 w-full rounded-sm border border-gray-300 bg-white px-2 text-sm">
              {(Object.keys(ROTULO_SITUACAO) as SituacaoContestacao[]).map((s) => (
                <option key={s} value={s}>
                  {ROTULO_SITUACAO[s]}
                </option>
              ))}
            </select>
          </div>
          {desfaz ? (
            <p className="rounded-sm border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
              {c.situacao === "VALIDADA" ? "A contestação deixa de ser validada" : "A contestação volta"}: a correção{" "}
              {plural(corrigidos, "do movimento corrigido sai", `dos ${corrigidos} movimentos corrigidos sai`)}
              {[
                c.correcao.noBalancete ? " do Cubo Contábil na próxima apuração" : null,
                c.correcao.porLancamentos ? ` (os lançamentos de ${c.lancadaEm ?? "—"} são excluídos)` : null,
              ]
                .filter(Boolean)
                .join(" e")}
              .
            </p>
          ) : null}
          {situacao === "VALIDADA" && c.situacao !== "VALIDADA" ? (
            <p className="rounded-sm border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
              Validada por aqui, a contestação não corrige nada no SIG (é a correção feita fora dele). Para corrigir o movimento, use “Processar”.
            </p>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="as-justificativa">Justificativa</Label>
            <textarea id="as-justificativa" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} rows={3} className="w-full rounded-sm border border-gray-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!texto.trim() || situacao === c.situacao || salvar.isPending} onClick={() => salvar.mutate()}>
            {salvar.isPending ? "Salvando…" : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Processar (Validações): a confirmação, com quantos movimentos vão ao balancete e quantos aos lançamentos. */
function ProcessarDialog({
  acatadas,
  diretos,
  itensNoMes,
  paraLancamentos,
  onFechar,
  onProcessado,
}: {
  acatadas: number;
  diretos: number;
  itensNoMes: number;
  paraLancamentos: number;
  onFechar: () => void;
  onProcessado: () => void;
}) {
  const processar = useMutation({
    mutationFn: contestacoesService.processar,
    onSuccess: (r) => {
      const partes = [
        `${r.movimentos} ${plural(r.movimentos, "movimento corrigido", "movimentos corrigidos")} no Cubo Contábil`,
        r.porLancamentos ? `${r.porLancamentos} de itens ${plural(r.porLancamentos, "lançado", "lançados")} na competência do movimento` : null,
        `${r.validadas} ${plural(r.validadas, "contestação validada", "contestações validadas")}`,
        r.paraLancamentos ? `${r.paraLancamentos} ${plural(r.paraLancamentos, "espera", "esperam")} o Importar dos Lançamentos` : null,
        r.reapurar.length ? `reapure ${r.reapurar.join(", ")}` : null,
      ].filter(Boolean);
      toast.success(`${partes.join("; ")}.`);
      for (const x of r.recusadas) toast.error(`Contestação nº ${x.numero}: ${x.motivo}`);
      onProcessado();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível processar as contestações.")),
  });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Processar as Contestações Acatadas</DialogTitle>
          <DialogDescription>
            {acatadas} {plural(acatadas, "contestação acatada", "contestações acatadas")}: {diretos}{" "}
            {plural(diretos, "movimento com a competência aberta fica corrigido", "movimentos com a competência aberta ficam corrigidos")} no Cubo Contábil (a
            classificação aplica o centro e a conta novos; a competência apurada pede reapuração),{" "}
            {itensNoMes ? (
              <>
                {itensNoMes} {plural(itensNoMes, "contestação de itens vira", "contestações de itens viram")} o estorno e o lançamento novo, com o valor dos
                itens, nos lançamentos da competência do movimento,{" "}
              </>
            ) : null}
            e {paraLancamentos}{" "}
            {plural(paraLancamentos, "movimento com a competência fechada fica", "movimentos com a competência fechada ficam")} para o Importar da aba
            Contestações dos Lançamentos de uma competência aberta. A contestação com todos os movimentos corrigidos fica validada.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={processar.isPending} onClick={() => processar.mutate()}>
            {processar.isPending ? "Processando…" : "Processar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
