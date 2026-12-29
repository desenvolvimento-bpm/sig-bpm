"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { BaldeBadge } from "@/components/shared/BaldeBadge";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { DataTable } from "@/components/shared/DataTable";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { contestacoesService } from "@/app/contestacoes-de-gastos/services/contestacoesService";

import { AvisoCongelado, etapaDoCongelado } from "@/app/fechamento-mensal/components/AvisoCongelado";
import { lancamentosManuaisService, mensagemDeErro, type LancamentoManual } from "@/app/fechamento-mensal/[anoMes]/lancamentos/controladoria/services/lancamentosManuaisService";
import { lerAnoMes, moeda } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";
import { ImportarContestacoesDialog } from "./components/ImportarContestacoesDialog";

const COLUNAS: Coluna<LancamentoManual>[] = [
  { chave: "contestacao", rotulo: "Contestação", tipo: "numero", valor: (l) => l.contestacao?.numero ?? null, texto: (l) => (l.contestacao ? `Nº ${l.contestacao.numero}` : "—") },
  { chave: "filial", rotulo: "Filial", tipo: "numero", valor: (l) => l.filial, texto: (l) => String(l.filial) },
  { chave: "conta", rotulo: "Conta", valor: (l) => l.contaResultado?.reduzido },
  // A Descrição e o Destino na DRE dividem a largura que sobra das outras colunas (16/12/2026, pedido do Adão, como na aba Controladoria):
  // o texto ocupa a coluna inteira e quebra a linha quando não cabe nela.
  { chave: "descricao", rotulo: "Descrição", valor: (l) => l.descricao, classe: "w-1/2" },
  { chave: "destino", rotulo: "Destino na DRE", valor: (l) => l.linhaDRE?.descricao ?? "sem destino", classe: "w-1/2" },
  { chave: "rateio", rotulo: "Rateio", valor: (l) => l.balde },
  { chave: "valor", rotulo: "Valor", tipo: "numero", alinhamento: "direita", valor: (l) => Number(l.valor), texto: (l) => moeda(l.valor) },
  { chave: "acoes", rotulo: "", semFiltro: true },
];
/** O Exportar leva também a competência do movimento, que na tela fica abaixo do número da contestação. */
const COLUNAS_DO_EXPORTAR: Coluna<LancamentoManual>[] = [
  COLUNAS[0],
  { chave: "competenciaMovimento", rotulo: "Competência do Movimento", valor: competenciaDoMovimento },
  ...COLUNAS.slice(1),
];

/** A competência do movimento que o lançamento corrige; nos importados antes dela, a da contestação. */
function competenciaDoMovimento(l: LancamentoManual) {
  return l.competenciaMovimento ?? l.contestacao?.competencia ?? null;
}

/** O Sobre Esta Tela em tour: as partes da tabela, o Importar (na competência aberta, de quem edita a aba) e o selo da competência fechada. */
function tourDasContestacoes({ importa, fechada }: { importa: boolean; fechada: boolean }): EtapaDoTour[] {
  return [
    {
      titulo: "Lançamentos Manuais",
      texto:
        "Na aba Contestações, os lançamentos das contestações de gastos com movimentos de competências fechadas: o estorno no centro e na conta de antes e o lançamento no centro e na conta novos. Entram no resultado da competência.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Controladoria reúne os lançamentos digitados; Contestações, os que vêm das contestações de gastos. Os dois entram no resultado da competência.",
    },
    {
      titulo: "Contestação",
      alvo: '[data-tour="numero-da-contestacao"]',
      texto: "O número da contestação e, embaixo, a competência do movimento que o lançamento corrige e quem pediu a contestação.",
      semAlvo: "Nenhum lançamento de contestação nesta competência.",
    },
    {
      titulo: "Rateio",
      alvo: '[data-tour="rateio-da-contestacao"]',
      texto: "Com rateio, a apuração divide o estorno e o lançamento novo entre as unidades pelos percentuais da competência do movimento, e não pelos desta.",
      semAlvo: "Nenhum lançamento de contestação nesta competência.",
    },
    {
      titulo: "Validadas no Cubo Contábil",
      texto: "As contestações validadas No Cubo Contábil não têm lançamentos: o próprio movimento fica corrigido na competência dele, e o extrato das linhas mostra o ícone da correção.",
    },
    ...(importa
      ? [
          {
            titulo: "Importar",
            acao: "Importar",
            texto: "Abre as contestações acatadas que esperam os lançamentos. Importar Selecionadas cria o estorno e o lançamento novo de cada uma nesta competência; a lixeira da linha desfaz a importação.",
          },
        ]
      : []),
    ...(fechada ? [etapaDoCongelado(true, "dos lançamentos")] : []),
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: "Leva a tabela a um arquivo Excel ou PDF, com as linhas que os filtros dos rótulos deixam e a competência do movimento numa coluna.",
    },
  ];
}

/**
 * A aba Contestações dos Lançamentos (27/10/2026, pedido do Adão): os lançamentos das contestações acatadas que não
 * puderam ser corrigidas no balancete (a competência do movimento estava fechada) — para cada uma, o estorno no centro e
 * na conta de antes e o lançamento no centro e na conta novos. Entram no resultado da competência, como os da
 * Controladoria. "Importar" traz as contestações que esperam; a lixeira desfaz a importação de uma (os dois lançamentos).
 */
export function LancamentosContestacoesContent() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/fechamento-mensal/${anoMes}/lancamentos/contestacoes`);
  const periodo = lerAnoMes(anoMes);
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const [importando, setImportando] = useState(false);
  // A contestação cuja importação se exclui (a lixeira), à espera da confirmação no modal.
  const [excluindo, setExcluindo] = useState<NonNullable<LancamentoManual["contestacao"]> | null>(null);
  const lista = useQuery({ queryKey: ["lancamentos-manuais", anoMes, "contestacoes"], queryFn: () => lancamentosManuaisService.listarContestacoes(anoMes), enabled: periodo !== null });
  const pendentes = useQuery({
    queryKey: ["contestacoes", "para-lancamentos", anoMes],
    queryFn: () => contestacoesService.paraLancamentos(anoMes),
    enabled: periodo !== null && hasPermission("lancamentos_manuais.contestacoes:editar"),
  });
  const invalidar = () => {
    atualizarCompetencia(queryClient, anoMes);
    void queryClient.invalidateQueries({ queryKey: ["lancamentos-manuais", anoMes, "contestacoes"] });
    void queryClient.invalidateQueries({ queryKey: ["contestacoes"] });
  };
  const desfazer = useMutation({
    mutationFn: (id: string) => contestacoesService.desfazerImportacao(id),
    onSuccess: () => {
      toast.success("Importação excluída: os lançamentos saíram, e a contestação voltou à lista do Importar.");
      setExcluindo(null);
      invalidar();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível desfazer a importação.")),
  });
  const tabela = useTabelaFiltravel(lista.data?.itens, COLUNAS);
  if (!periodo) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">Competência inválida na URL: {anoMes}.</p>
      </div>
    );
  }
  const dados = lista.data;
  const fechada = dados?.competencia.status === "FECHADA";
  const itens = dados?.itens ?? [];
  const rotuloMes = `${String(periodo.mes).padStart(2, "0")}/${periodo.ano}`;
  const esperando = pendentes.data?.length ?? 0;
  // A dica da tabela vazia: o Importar só existe na competência aberta; a contestação validada no balancete não tem lançamentos.
  const noBalancete = "as validadas “No Cubo Contábil” corrigem o próprio movimento, sem lançamentos (o extrato das linhas da aba Resultados mostra o ícone da correção).";
  const dicaVazia = fechada
    ? `Sem importação de contestações em ${rotuloMes}; ${noBalancete}`
    : esperando
      ? `${esperando} ${esperando === 1 ? "contestação acatada espera" : "contestações acatadas esperam"} os lançamentos: use “Importar”.`
      : `As contestações acatadas de competências fechadas entram pelo Importar; ${noBalancete}`;

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Lançamentos Manuais"
        exportar={<ExportarTabela titulo={`Lançamentos Manuais · Contestações · ${rotuloMes}`} colunas={COLUNAS_DO_EXPORTAR} linhas={tabela.filtradas} />}
        selo={fechada ? <AvisoCongelado anoMes={anoMes} fechada oQue="dos lançamentos" /> : null}
        tour={tourDasContestacoes({ importa: !fechada && !!dados && hasPermission("lancamentos_manuais.contestacoes:editar"), fechada })}
        acoes={
          !fechada && dados ? (
            <PermissionGuard permission="lancamentos_manuais.contestacoes:editar">
              <Button type="button" className={botaoPrimario} onClick={() => setImportando(true)} title="As contestações acatadas que esperam os lançamentos">
                <Download className="size-4" />
                Importar
                {esperando ? <span className="rounded-sm bg-black px-1.5 text-xs font-bold text-white">{esperando}</span> : null}
              </Button>
            </PermissionGuard>
          ) : null
        }
      />
      <QuadroTabela
        rodape={
          itens.length > 0 ? (
            <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-4 py-2.5 text-sm">
              <span className="text-gray-600">{tabela.total !== tabela.totalGeral ? `Total filtrado (${tabela.total} de ${tabela.totalGeral})` : "Total"}</span>
              <span className="font-bold text-gray-900">
                {moeda(tabela.total !== tabela.totalGeral ? (tabela.filtradas.reduce((s, l) => s + Math.round(Number(l.valor) * 100), 0) / 100).toFixed(2) : (dados?.total ?? "0"))}
              </span>
            </div>
          ) : null
        }
      >
        <DataTable<LancamentoManual>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={lista.isPending}
          error={lista.isError ? mensagemDeErro(lista.error, "Erro ao carregar os lançamentos.") : null}
          emptyMessage={`Nenhum lançamento de contestação em ${rotuloMes}`}
          emptyHint={dicaVazia}
          columns={COLUNAS.map((c) => c.rotulo)}
          renderRow={(l) => (
            <tr key={l.id} className="border-b border-gray-100 hover:bg-gray-50">
              {/* Com o detalhe da contestação (e, na Conta, com o centro), a coluna tem uma largura mínima, e o texto longo quebra a linha dentro dela. */}
              <td data-tour="numero-da-contestacao" className={`px-4 text-sm ${l.contestacao ? "min-w-56" : ""}`}>
                <div className="font-medium text-gray-900">Nº {l.contestacao?.numero ?? "—"}</div>
                {l.contestacao ? (
                  <div
                    className="text-xs break-words text-gray-500"
                    title={`${l.contestacao.item ?? ""} · o movimento de ${competenciaDoMovimento(l)} (contestado em ${l.contestacao.competencia}) · ${l.contestacao.solicitante}`}
                  >
                    {competenciaDoMovimento(l)} · {l.contestacao.solicitante}
                  </div>
                ) : null}
              </td>
              <td className="px-4 text-sm">{l.filial}</td>
              <td className={`px-4 text-sm ${l.centroCusto ? "min-w-44" : ""}`}>
                <div className="font-medium text-gray-900">{l.contaResultado?.reduzido ?? "—"}</div>
                {l.centroCusto ? (
                  <div className="text-xs break-words text-gray-500" title={`${l.centroCusto.codigoRM} ${l.centroCusto.nomeRM}`}>
                    centro {l.centroCusto.codigoRM} {l.centroCusto.nomeRM}
                  </div>
                ) : null}
              </td>
              <td className="w-1/2 max-w-0 px-4 text-sm text-gray-600">
                <div className="break-words" title={l.descricao}>
                  {l.descricao}
                </div>
              </td>
              <td className="w-1/2 max-w-0 px-4 text-sm text-gray-600">
                {l.linhaDRE ? (
                  <div className="break-words" title={`${l.linhaDRE.grupo} › ${l.linhaDRE.descricao}`}>
                    {l.linhaDRE.descricao}
                  </div>
                ) : (
                  <div className="break-words text-red-700">sem destino</div>
                )}
              </td>
              <td data-tour="rateio-da-contestacao" className="px-4 text-sm">
                <BaldeBadge
                  balde={l.balde}
                  titulo={l.rateioDe ? `Chave de rateio — dividida entre as unidades pelos percentuais de ${l.rateioDe}, a competência do movimento` : undefined}
                />
              </td>
              <td className="px-4 text-right text-sm whitespace-nowrap text-gray-900">{moeda(l.valor)}</td>
              <td className="px-4 py-0 text-right whitespace-nowrap">
                {!fechada && l.contestacao ? (
                  <PermissionGuard permission="lancamentos_manuais.contestacoes:editar">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Excluir a contestação importada"
                      title="Excluir a contestação importada (os lançamentos dela; ela volta ao Importar)"
                      disabled={desfazer.isPending}
                      onClick={() => setExcluindo(l.contestacao)}
                    >
                      <Trash2 className="size-4 text-red-700" />
                    </Button>
                  </PermissionGuard>
                ) : null}
              </td>
            </tr>
          )}
        />
      </QuadroTabela>
      {importando ? (
        <ImportarContestacoesDialog
          anoMes={anoMes}
          rotuloMes={rotuloMes}
          onFechar={() => setImportando(false)}
          onImportadas={() => {
            setImportando(false);
            invalidar();
          }}
        />
      ) : null}
      {excluindo ? (
        <ConfirmacaoDialog
          titulo={`Excluir a Contestação Importada nº ${excluindo.numero}`}
          descricao={`Os lançamentos dela em ${rotuloMes} saem (o estorno e o lançamento novo), e a contestação volta à lista do Importar, acatada, para ser importada de novo. A exclusão fica no log de auditoria.`}
          pendente={desfazer.isPending}
          onConfirmar={() => desfazer.mutate(excluindo.id)}
          onFechar={() => setExcluindo(null)}
        >
          <ul className="min-w-0 space-y-1 overflow-hidden rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
            {itens
              .filter((l) => l.contestacao?.id === excluindo.id)
              .map((l) => (
                <li key={l.id} className="flex justify-between gap-4">
                  <span className="min-w-0 truncate text-gray-700" title={l.descricao}>
                    {l.contaResultado?.reduzido ?? "—"} · {l.descricao}
                  </span>
                  <span className="whitespace-nowrap text-gray-900">{moeda(l.valor)}</span>
                </li>
              ))}
          </ul>
        </ConfirmacaoDialog>
      ) : null}
    </div>
  );
}
