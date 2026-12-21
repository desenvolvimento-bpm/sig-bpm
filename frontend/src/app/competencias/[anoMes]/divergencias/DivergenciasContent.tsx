"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LockKeyholeOpen, MessageSquareText } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

/** Justificar as escolhidas ou resolver uma competência por reabertura: ambos pedem texto. */
function DialogoTexto({ titulo, descricao, acao, onConfirmar, onFechar, pendente }: { titulo: string; descricao: string; acao: string; onConfirmar: (t: string) => void; onFechar: () => void; pendente: boolean }) {
  const [texto, setTexto] = useState("");
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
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
  useRegistrarAcessoTela("/divergencias");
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
        comoUsar={
          <ul>
            <li>
              A etapa Divergências fica logo depois da Classificação, na lista das etapas (o caminho da barra do topo); o número em amarelo nela são as divergências abertas do mês (a
              coluna Divergências da lista das competências mostra as de cada mês).
            </li>
            <li>Para trocar de mês, clique em Fechamento Mensal, no início do caminho da barra do topo, e abra outro mês na lista; filtre o tipo e a situação nos rótulos da tabela (as abertas vêm primeiro).</li>
            <li>Marque as divergências e clique em “Justificar”, com o motivo (ao menos 15 caracteres).</li>
            <li>Para corrigir em vez de justificar, use “Resolver por Reabertura”, na lista de ações, na competência fechada: o mês é reaberto para reimportar e reapurar.</li>
            <li>
              Na Tarefa sem linha, ligue a tarefa a uma linha da unidade em Cadastros Gerais › Controladoria › Tarefas, ou ajuste a Regra
              de Rateio do centro ou da conta (Cadastros Gerais › Contábil) ou a própria regra (Cadastros Gerais › Controladoria › Regras de Rateio), e
              reapure: a divergência fica resolvida pela reapuração. Se o volume da unidade serve, justifique.
            </li>
            <li>
              Na Sem Tarefa, corrija a tarefa dos documentos no RM (e reimporte as requisições e as notas fiscais) ou ligue a tarefa a uma linha da unidade
              em Cadastros Gerais › Controladoria › Tarefas, e reapure. Se a divisão pelo Rateio sem Tarefa serve, justifique.
            </li>
            <li>
              No Centro sem Classificação, inclua o centro em Cadastros Gerais › Contábil › Centros de Custo (o “Consultar RM” da aba traz os dados do
              RM): a competência não apurada se reclassifica ao gravar, e a apurada, ao reapurar; a divergência fica resolvida.
            </li>
            <li>
              Na Tarefa sem Classificação, inclua a tarefa em Cadastros Gerais › Controladoria › Tarefas, com as linhas (o “Consultar RM” da aba lista as
              tarefas novas do mês), e reapure.
            </li>
            <li>
              No Produto sem Classificação, inclua o produto em Cadastros Gerais › Controladoria › Produtos, com as linhas (o “Consultar Plannix” da aba
              lista os produtos novos do mês), e busque no Plannix de novo (Importações, origem Plannix): as peças recusadas entram, e a divergência fica
              resolvida.
            </li>
            <li>Se o item deve mesmo ficar fora do cadastro, justifique.</li>
          </ul>
        }
        sobre={
          <>
          <p>
            Dado recebido depois do fechamento ou da apuração que difere do que está gravado nesta competência: o Cubo Contábil de um mês
            fechado, ou o preço de contrato que valorou a receita de um mês apurado. A competência não muda sozinha — a divergência é justificada, ou resolvida
            reabrindo a competência (no preço de um mês ainda aberto, reapurando).
          </p>
          <p>
            A Tarefa sem linha vem da etapa Linhas da apuração: uma tarefa preenchida nas requisições e notas fiscais de uma conta, centro e filial, sem
            linha na unidade do custo (sem correspondência, ou ligada só a linhas de outras unidades) e sem regra: nenhum passo (a Regra de Rateio do
            centro, o Rateio sem Tarefa ou a Regra de Rateio da conta) levou a parte dela, que foi pelo volume da unidade ou ficou Sem Linha. O
            Recebido e a Diferença são esse custo, e o Gravado é zero. Embaixo da descrição, o valor dos documentos com a tarefa. A cada apuração, as do mês
            se refazem: a que deixou de valer fica resolvida pela reapuração. A tarefa vazia não gera divergência.
          </p>
          <p>
            A Sem Tarefa também vem da etapa Linhas da apuração: a parte dos documentos de centros de obra com tarefas sem linha na coluna do custo (Cadastros Gerais ›
            Controladoria › Tarefas) foi às linhas pelo Rateio sem Tarefa da Origem (Cadastros Gerais › Controladoria › Rateios sem Tarefa). A tarefa vazia e o
            lançamento sem documento também vão pelo Rateio sem Tarefa, mas não geram divergência (o que cada linha recebeu aparece em Resultados
            Empresariais › Resultados › Linhas). Há uma por unidade e conta: a descrição traz os centros de obra da conta, do maior valor ao menor, com as
            tarefas, o valor e as linhas de cada um (os dez maiores e, depois, os demais num total); o Recebido e a Diferença são a parte das tarefas, o
            Gravado é zero e, embaixo, o valor dos documentos delas. A cada apuração, a da mesma unidade e conta é atualizada, e a que não aparece mais fica resolvida pela reapuração.
          </p>
          <p>
            Os itens do mês sem classificação no SIG, fora dos Cadastros Gerais do exercício: o Centro sem Classificação é o centro de custo dos
            lançamentos do Cubo Contábil que não está em Centros de Custo (os centros de obra não são do cadastro), um por centro, com a soma dos
            lançamentos; a Tarefa sem Classificação é a tarefa das requisições e das notas fiscais dos centros de obra que não está na aba Tarefas, uma
            por tarefa, com o valor dos documentos; o Produto sem Classificação é o produto das peças que a busca do Plannix recusou por não estar na
            aba Produtos, um por produto, com o volume das peças recusadas (em m³). O Recebido e a Diferença são esse valor, e o Gravado é zero. Elas se
            refazem a cada classificação, a cada importação das requisições, das notas fiscais e das listas, e a cada apuração: a que não aparece mais
            fica resolvida, e a de valor novo é atualizada.
          </p>
          </>
        }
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
                      <td className="px-3 py-2">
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
                    <td className="px-3 py-2 font-medium whitespace-nowrap">{ROTULO_TIPO[i.tipo]}</td>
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
          descricao="A justificativa fica registrada com o seu nome. A competência continua como está."
          acao="Justificar"
          pendente={justificar.isPending}
          onConfirmar={(t) => justificar.mutate(t)}
          onFechar={() => setDialogo(null)}
        />
      ) : null}
      {dialogo?.tipo === "resolver" ? (
        <DialogoTexto
          titulo={`Resolver ${dialogo.competencia.slice(5)}/${dialogo.competencia.slice(0, 4)} por Reabertura`}
          descricao="A competência é reaberta, com esta justificativa, e as divergências abertas dela ficam resolvidas. Depois, importe o dado novo e reapure."
          acao="Reabrir e resolver"
          pendente={resolver.isPending}
          onConfirmar={(t) => resolver.mutate({ competencia: dialogo.competencia, texto: t })}
          onFechar={() => setDialogo(null)}
        />
      ) : null}
    </div>
  );
}
