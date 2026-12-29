"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LockKeyholeOpen, MessageSquareText } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Carregando, ErroCarga } from "@/components/shared/Estados";
import { Paginacao } from "@/components/shared/Paginacao";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { dataHora, moeda } from "../utils/formatacao";
import { plural } from "@/lib/texto";
import {
  divergenciasService,
  mensagemDeErro,
  ROTULO_STATUS,
  ROTULO_TIPO,
  type Divergencia,
  type StatusDivergencia,
} from "./services/divergenciasService";

const botaoPrimario = "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm";
const POR_PAGINA = 100;
/** Todas as do filtro da barra vêm de uma vez: o filtro e a ordem das colunas valem para todas. */
const TODOS = 5000;
const COR_STATUS: Record<StatusDivergencia, string> = {
  ABERTA: "border-yellow-200 bg-yellow-50 text-yellow-800",
  JUSTIFICADA: "border-gray-200 bg-gray-50 text-gray-600",
  RESOLVIDA_POR_REABERTURA: "border-green-200 bg-green-50 text-green-700",
  RESOLVIDA_POR_REAPURACAO: "border-green-200 bg-green-50 text-green-700",
};

/** O valor da divergência: em reais; no Produto sem Classificação (18/12/2026), o volume das peças recusadas, em m³. */
const valorDa = (i: Divergencia, v: string | number) =>
  i.tipo === "PRODUTO_SEM_CLASSIFICACAO" ? `${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³` : moeda(v);

// As células desta tabela têm px-3; o cabeçalho acompanha.
const COLUNAS: Coluna<Divergencia>[] = [
  { chave: "tipo", rotulo: "Tipo", valor: (i) => ROTULO_TIPO[i.tipo], classe: "px-3!" },
  { chave: "descricao", rotulo: "O que diverge", valor: (i) => i.descricao, classe: "px-3!" },
  { chave: "gravado", rotulo: "Gravado", tipo: "numero", alinhamento: "direita", valor: (i) => Number(i.valorGravado), texto: (i) => valorDa(i, i.valorGravado), classe: "px-3!" },
  { chave: "recebido", rotulo: "Recebido", tipo: "numero", alinhamento: "direita", valor: (i) => Number(i.valorRecebido), texto: (i) => valorDa(i, i.valorRecebido), classe: "px-3!" },
  { chave: "diferenca", rotulo: "Diferença", tipo: "numero", alinhamento: "direita", valor: (i) => Number(i.diferenca), texto: (i) => valorDa(i, i.diferenca), classe: "px-3!" },
  { chave: "situacao", rotulo: "Situação", valor: (i) => ROTULO_STATUS[i.status], classe: "px-3!" },
];
const MARCAR: Coluna<Divergencia> = { chave: "marcar", rotulo: "", semFiltro: true, classe: "px-3!" };

/** O Sobre Esta Tela em tour: as partes da tabela e, para quem trata as divergências, o Justificar e o Resolver por Reabertura. */
function tourDasDivergencias(podeTratar: boolean, podeResolver: boolean): EtapaDoTour[] {
  return [
    {
      titulo: "Divergências",
      texto:
        "O dado recebido depois do fechamento ou da apuração que difere do gravado, e os itens do mês sem classificação no SIG. A competência não muda sozinha: cada divergência se justifica ou se resolve.",
    },
    {
      titulo: "Tipo",
      alvo: '[data-tour="tipo-da-divergencia"]',
      texto:
        "De onde vem a divergência: o Cubo Contábil de um mês fechado, o preço de contrato, as tarefas sem linha ou os itens sem classificação (centro, tarefa ou produto). As abertas vêm primeiro.",
      semAlvo: "Nenhuma divergência nesta competência.",
    },
    {
      titulo: "Como Resolver",
      texto:
        "Na Tarefa sem linha e na Sem Tarefa, ligue a tarefa a uma linha em Cadastros Gerais › Controladoria › Tarefas e reapure. No Centro, na Tarefa e no Produto sem Classificação, inclua o item no cadastro. Se o dado deve ficar como está, justifique.",
    },
    ...(podeTratar
      ? [
          {
            titulo: "Marcar",
            alvo: '[data-tour="marcar-divergencia"]',
            texto: "Marque as divergências abertas a justificar; a caixa do rótulo marca as abertas da página.",
            semAlvo: "Nenhuma divergência aberta nesta competência.",
          },
          { titulo: "Justificar", acao: "Justificar", texto: "Registra o motivo das divergências marcadas, com o seu nome. A competência continua como está." },
        ]
      : []),
    ...(podeResolver
      ? [
          {
            titulo: "Resolver por Reabertura",
            acao: "Resolver por Reabertura",
            texto: "Reabre a competência fechada, com uma justificativa, e resolve as divergências abertas dela. Depois, importe o dado novo e reapure.",
          },
        ]
      : []),
  ];
}

/** Justificar as escolhidas ou resolver uma competência por reabertura: ambos pedem texto. */
function DialogoTexto({ titulo, descricao, acao, onConfirmar, onFechar, pendente }: { titulo: string; descricao: string; acao: string; onConfirmar: (t: string) => void; onFechar: () => void; pendente: boolean }) {
  const [texto, setTexto] = useState("");
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle descricao={descricao}>{titulo}</DialogTitle>
        </DialogHeader>
        <textarea aria-label="Justificativa" value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} className="w-full rounded-sm border border-gray-300 bg-white px-3 py-2 text-sm" placeholder="ao menos 15 caracteres" />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={texto.trim().length < 15 || pendente} onClick={() => onConfirmar(texto)}>
            {pendente ? "Gravando…" : acao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * As divergências da competência, uma etapa do mês (logo depois da Classificação, desde 16/12/2026):
 * o mês vem da barra de etapas; o tipo e a situação se filtram nos rótulos da tabela.
 */
export function DivergenciasContent() {
  useRegistrarAcessoTela("/fechamento-mensal/divergencias");
  const { anoMes: doMes } = useParams<{ anoMes: string }>();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const podeTratar = hasPermission("divergencia:editar");
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [dialogo, setDialogo] = useState<{ tipo: "justificar" } | { tipo: "resolver"; competencia: string } | null>(null);
  const lista = useQuery({
    queryKey: ["divergencias", doMes, TODOS],
    queryFn: () => divergenciasService.listar({ competencia: doMes, pagina: 1, porPagina: TODOS }),
    placeholderData: keepPreviousData,
  });
  const colunas = useMemo(() => (podeTratar ? [MARCAR, ...COLUNAS] : COLUNAS), [podeTratar]);
  // Todas as situações do mês, as abertas primeiro; o tipo e a situação se filtram nos rótulos.
  const itens = useMemo(
    () => (lista.data?.itens ?? []).slice().sort((a, b) => Number(b.status === "ABERTA") - Number(a.status === "ABERTA")),
    [lista.data],
  );
  const tabela = useTabelaFiltravel(lista.data ? itens : undefined, colunas, { porPaginaInicial: POR_PAGINA });
  // Só se justifica o que está à vista: a marcada que o filtro ou a ordem tiram da página sai da conta.
  const escolhidas = tabela.visiveis.filter((i) => marcadas.has(i.id)).map((i) => i.id);
  const atualizar = () => {
    setMarcadas(new Set());
    setDialogo(null);
    atualizarCompetencia(queryClient);
  };
  const justificar = useMutation({
    mutationFn: (texto: string) => divergenciasService.justificar(escolhidas, texto),
    onSuccess: (r) => {
      toast.success(`${r.justificadas} ${plural(r.justificadas, "divergência justificada", "divergências justificadas")}.`);
      atualizar();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível justificar.")),
  });
  const resolver = useMutation({
    mutationFn: ({ competencia, texto }: { competencia: string; texto: string }) => divergenciasService.resolver(competencia, texto),
    onSuccess: (r) => {
      toast.success(`Competência reaberta; ${r.resolvidas} ${plural(r.resolvidas, "divergência resolvida", "divergências resolvidas")}. Importe o dado novo e reapure.`);
      atualizar();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível resolver.")),
  });

  const d = lista.data;
  const abertasNaPagina = tabela.visiveis.filter((i) => i.status === "ABERTA");
  // Competência fechada com divergência aberta: "Resolver por Reabertura", ao lado do "Justificar".
  const doMesResumo = (d?.competencias ?? []).find((c) => `${c.ano}-${String(c.mes).padStart(2, "0")}` === doMes);
  const podeResolver = podeTratar && doMesResumo?.status === "FECHADA" && doMesResumo.abertas > 0;

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Divergências"
        exportar={<ExportarTabela titulo="Divergências" colunas={colunas} linhas={tabela.filtradas} />}
        tour={tourDasDivergencias(podeTratar, podeResolver && hasPermission("competencias:editar"))}
        acoes={
          podeTratar ? (
            <>
              {podeResolver ? (
                <PermissionGuard permission="competencias:editar">
                  <Button type="button" className={botaoPrimario} onClick={() => setDialogo({ tipo: "resolver", competencia: doMes })}>
                    <LockKeyholeOpen className="size-4" />
                    Resolver por Reabertura
                  </Button>
                </PermissionGuard>
              ) : null}
              <Button type="button" className={botaoPrimario} disabled={escolhidas.length === 0} onClick={() => setDialogo({ tipo: "justificar" })}>
                <MessageSquareText className="size-4" />
                Justificar {escolhidas.length > 0 ? `(${escolhidas.length})` : "Selecionadas"}
              </Button>
            </>
          ) : null
        }
      />

      <QuadroTabela
        rodape={
          d && tabela.total > 0 ? (
            <Paginacao
              total={tabela.total}
              pagina={tabela.pagina}
              porPagina={tabela.porPagina}
              onPagina={(p) => {
                setMarcadas(new Set());
                tabela.setPagina(p);
              }}
              carregando={lista.isFetching}
            />
          ) : null
        }
      >
        {lista.isError ? <ErroCarga mensagem={mensagemDeErro(lista.error, "Erro ao carregar as divergências.")} /> : null}
          <table className="tabela-sig w-full border-collapse text-sm">
            {tabela.cabecalhoCom({
              marcar: (
                <input
                  type="checkbox"
                  aria-label="Marcar as abertas da página"
                  checked={abertasNaPagina.length > 0 && abertasNaPagina.every((i) => marcadas.has(i.id))}
                  disabled={abertasNaPagina.length === 0}
                  onChange={(e) => setMarcadas(e.target.checked ? new Set(abertasNaPagina.map((i) => i.id)) : new Set())}
                  className="size-4 accent-black"
                />
              ),
            })}
            <tbody>
              {lista.isPending && !d ? (
                <tr>
                  <td colSpan={7}>
                    <Carregando linhas={3} />
                  </td>
                </tr>
              ) : d?.itens.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-gray-500">
                    Nenhuma divergência nesta competência.
                  </td>
                </tr>
              ) : d && tabela.visiveis.length === 0 ? (
                <SemResultado colunas={colunas.length} onLimpar={tabela.limpar} />
              ) : (
                tabela.visiveis.map((i) => (
                  <tr key={i.id} className="border-b border-gray-100 align-top">
                    {podeTratar ? (
                      <td data-tour={i.status === "ABERTA" ? "marcar-divergencia" : undefined} className="px-3 py-2">
                        {i.status === "ABERTA" ? (
                          <input
                            type="checkbox"
                            aria-label="Marcar"
                            checked={marcadas.has(i.id)}
                            onChange={(e) => {
                              const n = new Set(marcadas);
                              if (e.target.checked) n.add(i.id);
                              else n.delete(i.id);
                              setMarcadas(n);
                            }}
                            className="size-4 accent-black"
                          />
                        ) : null}
                      </td>
                    ) : null}
                    <td data-tour="tipo-da-divergencia" className="px-3 py-2 font-medium whitespace-nowrap">
                      {ROTULO_TIPO[i.tipo]}
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-gray-900">{i.descricao}</div>
                      <div className="text-xs text-gray-500">
                        detectada em {dataHora(i.detectadaEm)} · {i.importacao.nomeArquivo}
                        {i.importacao.comparacao ? " (comparação)" : ""}
                      </div>
                      {i.impacto !== null ? (
                        <div className="text-xs text-gray-600">
                          {i.tipo === "TAREFA" ? "Documentos com a tarefa" : i.tipo === "SEM_TAREFA" ? "Documentos do grupo" : "Efeito na receita apurada"}: {moeda(i.impacto)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{valorDa(i, i.valorGravado)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{valorDa(i, i.valorRecebido)}</td>
                    <td className="px-3 py-2 text-right font-medium whitespace-nowrap">{valorDa(i, i.diferenca)}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-block rounded-sm border px-2 py-0.5 text-xs font-medium ${COR_STATUS[i.status]}`}>{ROTULO_STATUS[i.status]}</span>
                      {i.tratadaEm ? (
                        <div className="mt-1 max-w-64 text-xs text-gray-500">
                          {i.tratadaPor} · {dataHora(i.tratadaEm)}
                          {i.justificativa ? <div className="text-gray-600">{i.justificativa}</div> : null}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
      </QuadroTabela>

      {dialogo?.tipo === "justificar" ? (
        <DialogoTexto
          titulo={`Justificar ${escolhidas.length} ${plural(escolhidas.length, "Divergência", "Divergências")}`}
          descricao="Registra o motivo das divergências marcadas, com o seu nome, em ao menos 15 caracteres. A competência continua como está."
          acao="Justificar"
          pendente={justificar.isPending}
          onConfirmar={(t) => justificar.mutate(t)}
          onFechar={() => setDialogo(null)}
        />
      ) : null}
      {dialogo?.tipo === "resolver" ? (
        <DialogoTexto
          titulo={`Resolver ${dialogo.competencia.slice(5)}/${dialogo.competencia.slice(0, 4)} por Reabertura`}
          descricao="Reabre a competência com esta justificativa, de ao menos 15 caracteres, e resolve as divergências abertas dela. Depois, importe o dado novo e reapure."
          acao="Reabrir e resolver"
          pendente={resolver.isPending}
          onConfirmar={(t) => resolver.mutate({ competencia: dialogo.competencia, texto: t })}
          onFechar={() => setDialogo(null)}
        />
      ) : null}
    </div>
  );
}
