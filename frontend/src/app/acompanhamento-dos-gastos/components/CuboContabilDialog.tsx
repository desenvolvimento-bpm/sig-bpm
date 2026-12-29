"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ListTree, MessageSquareWarning } from "lucide-react";

import {
  EtiquetaReclassificacaoPorContestacao,
  textoDaReclassificacaoPorContestacao,
} from "@/components/shared/EtiquetaReclassificacaoPorContestacao";
import {
  EtiquetaReclassificacaoPorItem,
  textoDaReclassificacaoPorItem,
} from "@/components/shared/EtiquetaReclassificacaoPorItem";
import {
  EtiquetaRedistribuicao,
  textoDaRedistribuicao,
} from "@/components/shared/EtiquetaRedistribuicao";
import { IconeDaCorrecao } from "@/components/shared/IconeDaCorrecao";
import {
  SemResultado,
  useTabelaFiltravel,
} from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePermissions } from "@/context/PermissionContext";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { ContestarDialog } from "@/app/contestacoes-de-gastos/components/ContestarDialog";
import {
  AvisoDoFechamentoAberto,
  motivoDoFechamentoAberto,
  useFechamentoAberto,
} from "@/app/contestacoes-de-gastos/components/FechamentoAberto";
import { ROTULO_SITUACAO } from "@/app/contestacoes-de-gastos/services/contestacoesService";
import {
  ItensDoMovimentoDialog,
  type ItensSelecionados,
} from "@/app/fechamento-mensal/[anoMes]/resultados/components/ItensDoMovimentoDialog";
import {
  mensagemDeErro,
  type LancamentoDetalhe,
} from "@/app/fechamento-mensal/[anoMes]/resultados/services/dreService";
import { moeda } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";

import {
  acompanhamentoGastosService,
  type AlvoDoExtrato,
  type FiltroDoCubo,
  type MovimentoDoCubo,
} from "../services/acompanhamentoGastosService";
import { ExportarDoExtrato } from "./ExportarDoExtrato";

const dataCurta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : null;
const centroTexto = (d: MovimentoDoCubo) =>
  d.codigoCentroCusto
    ? `${d.codigoCentroCusto}${d.nomeCentroCusto ? ` · ${d.nomeCentroCusto}` : ""}`
    : null;
const textoDe = (x: { codigoRM: string | null; nome: string | null }) =>
  `${x.codigoRM ?? "sem código"}${x.nome ? ` · ${x.nome}` : ""}`;

/**
 * O Cubo Contábil de uma conta no mês do Acompanhamento dos Gastos (21/12/2026, pedido do Adão: o extrato "igual ao de Resultados
 * Realizados, incluindo a possibilidade de ver / contestar os itens dos movimentos"): o modal Balancete dos Resultados com os movimentos
 * do mês buscados no RM. Abre no recorte do lançamento do extrato (o centro, a filial e a conta que vale na DRE); a caixa mostra a conta
 * inteira. Cada movimento tem o ID do RM, o botão Itens (as requisições e as notas fiscais com o ID: as do mês, buscadas no RM com os
 * gastos, e as dos meses anteriores, das listas importadas) e o Contestar, ou a contestação dele (com a revisão, quando o movimento mudou
 * no RM). Nos Itens, o Contestar Selecionados contesta só os itens marcados. A acatada muda já o acompanhamento.
 */
export function CuboContabilDialog({
  ano,
  mes,
  alvo,
  linhaDoExtrato,
  linha,
  lancamento,
  rotuloMes,
  periodo,
  onVoltar,
}: {
  ano: number;
  mes: number;
  /** O alvo e a linha do extrato (o Exportar traz os lançamentos da conta nele). */
  alvo: AlvoDoExtrato;
  linhaDoExtrato: string;
  /** A linha da DRE do lançamento (o recorte do acesso). */
  linha: string;
  lancamento: LancamentoDetalhe;
  rotuloMes: string;
  /** O período buscado no RM ("de 01 a 20/12/2026"). */
  periodo: string;
  onVoltar: () => void;
}) {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const podeContestar = hasPermission("contestacoes.solicitadas:editar");
  // Com uma competência do Fechamento Mensal aberta, as Contestações ficam somente leitura: sem o Contestar e o Contestar Selecionados.
  const aberta = useFechamentoAberto();
  const [contestando, setContestando] = useState<MovimentoDoCubo | null>(null);
  const [vendoItens, setVendoItens] = useState<MovimentoDoCubo | null>(null);
  const temCentro = !!lancamento.centro?.codigoRM;
  const [soDoLancamento, setSoDoLancamento] = useState(true);
  const filtro: FiltroDoCubo = {
    linha,
    conta: lancamento.conta.reduzido,
    ...(soDoLancamento
      ? {
          centro: lancamento.centro?.codigoRM ?? null,
          ...(lancamento.centro ? {} : { semCentro: true }),
          filial: lancamento.filial,
          adotada: (lancamento.contaAdotada ?? lancamento.conta).reduzido,
        }
      : {}),
  };
  const anoMes = `${ano}-${String(mes).padStart(2, "0")}`;
  const consulta = useQuery({
    queryKey: ["acompanhamento-gastos", "cubo", ano, mes, filtro],
    queryFn: () => acompanhamentoGastosService.cubo(ano, mes, filtro),
  });
  const d = consulta.data;
  // A acatada muda a classificação do mês em uns segundos (no servidor): o Cubo Contábil, o extrato e as abas leem de novo depois.
  const atualizar = () => {
    void queryClient.invalidateQueries({ queryKey: ["acompanhamento-gastos"] });
    void queryClient.invalidateQueries({ queryKey: ["contestacoes"] });
    setTimeout(
      () =>
        void queryClient.invalidateQueries({
          queryKey: ["acompanhamento-gastos"],
        }),
      4000,
    );
  };
  const comContaNaDRE = !!d?.linhas.some((x) => x.contaNaDRE);
  const comId = !!d?.linhas.some((x) => x.idMovimento);
  const contaDoBalancete = d
    ? `${d.conta.reduzido} · ${d.conta.descricao || lancamento.conta.descricao}`
    : "";
  const colunas = useMemo<Coluna<MovimentoDoCubo>[]>(
    () => [
      {
        chave: "emissao",
        rotulo: "Emissão",
        tipo: "data",
        valor: (x) => (x.emissao ? new Date(x.emissao).getTime() : null),
        texto: (x) => dataCurta(x.emissao),
      },
      {
        chave: "cliForn",
        rotulo: "Cliente/Fornecedor",
        valor: (x) => x.cliForn,
      },
      { chave: "historico", rotulo: "Histórico", valor: (x) => x.historico },
      {
        chave: "filial",
        rotulo: "Filial",
        tipo: "numero",
        valor: (x) => x.filial,
      },
      ...(comId
        ? [
            {
              chave: "id",
              rotulo: "ID",
              valor: (x: MovimentoDoCubo) => x.idMovimento,
            },
          ]
        : []),
      { chave: "centro", rotulo: "Centro de Custo", valor: centroTexto },
      ...(comContaNaDRE
        ? [
            {
              chave: "contaDRE",
              rotulo: "Conta na DRE",
              valor: (x: MovimentoDoCubo) =>
                x.contaNaDRE
                  ? `${x.contaNaDRE.reduzido} · ${x.contaNaDRE.descricao}`
                  : contaDoBalancete,
            },
          ]
        : []),
      {
        chave: "valor",
        rotulo: "Valor",
        tipo: "numero",
        alinhamento: "direita",
        valor: (x) => Number(x.valor),
        texto: (x) => moeda(x.valor),
      },
      {
        chave: "acoes",
        rotulo: "Ações",
        alinhamento: "direita",
        semFiltro: true,
      },
    ],
    [comContaNaDRE, comId, contaDoBalancete],
  );
  const tabela = useTabelaFiltravel(d?.linhas, colunas);
  const soma = useMemo(
    () => (d ? d.linhas.reduce((s, x) => s + Number(x.valor), 0) : 0),
    [d],
  );

  const celula = (c: Coluna<MovimentoDoCubo>, m: MovimentoDoCubo) => {
    if (c.chave === "centro") {
      const t = centroTexto(m);
      if (!t) return <span className="text-gray-400">—</span>;
      return (
        <span>
          {t}
          {m.centroOriginal ? (
            <IconeDaCorrecao
              campo="centro"
              original={textoDe(m.centroOriginal)}
              atual={t}
              origem={
                m.redistribuicao?.parte
                  ? { tipo: "redistribuicao" }
                  : m.contestacaoAplicada
                    ? {
                        tipo: "contestacao",
                        numero: m.contestacaoAplicada.numero,
                      }
                    : m.reclassificacaoPorContestacao
                      ? {
                          tipo: "reclassificacaoContestacao",
                          numero: m.reclassificacaoPorContestacao.numero,
                        }
                      : { tipo: "reclassificacao" }
              }
            />
          ) : null}
        </span>
      );
    }
    if (c.chave === "contaDRE") {
      if (!m.contaNaDRE) return <span>{contaDoBalancete}</span>;
      const atual = `${m.contaNaDRE.reduzido} · ${m.contaNaDRE.descricao}`;
      return (
        <span>
          {atual}
          <IconeDaCorrecao
            campo="conta"
            original={contaDoBalancete}
            atual={atual}
            origem={
              m.contestacaoAplicada?.conta
                ? { tipo: "contestacao", numero: m.contestacaoAplicada.numero }
                : m.reclassificacaoPorContestacao
                  ? {
                      tipo: "reclassificacaoContestacao",
                      numero: m.reclassificacaoPorContestacao.numero,
                    }
                  : { tipo: "reclassificacao" }
            }
          />
        </span>
      );
    }
    if (c.chave === "id") {
      if (!m.idMovimento) return <span className="text-gray-400">—</span>;
      return m.itens > 0 ? (
        <span>{m.idMovimento}</span>
      ) : (
        <span title="Nenhum item com este ID nas requisições e nas notas fiscais">
          {m.idMovimento}
        </span>
      );
    }
    if (c.chave === "acoes") {
      const itens =
        m.idMovimento && m.itens > 0 ? (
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
        ) : null;
      return (
        <span className="flex items-center justify-end gap-1">
          {itens}
          {acaoDaContestacao(m)}
        </span>
      );
    }
    return (
      (c.texto ? c.texto(m) : c.valor?.(m)) ?? (
        <span className="text-gray-400">—</span>
      )
    );
  };

  /** A coluna Ações, na parte da contestação: a situação da em andamento (com a revisão), as etiquetas ou o Contestar. */
  const acaoDaContestacao = (m: MovimentoDoCubo) => {
    const ct = m.contestacao;
    const andamento =
      ct && (ct.situacao === "PENDENTE" || ct.situacao === "ACATADA");
    if (andamento) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-sm border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-amber-900"
          title={
            ct.revisao ??
            (ct.deItens
              ? "A contestação de itens do movimento em andamento (Contestações de Gastos): os itens dela no botão Itens"
              : "A contestação em andamento (Contestações de Gastos)")
          }
        >
          Nº {ct.numero} · {ct.deItens ? "Itens · " : ""}
          {ROTULO_SITUACAO[ct.situacao]}
          {ct.revisao ? " · Em revisão" : ""}
        </span>
      );
    }
    if (ct?.comItensContestados) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-sm border border-gray-300 bg-gray-50 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-gray-700"
          title="O movimento tem itens contestados: conteste os demais itens pelo botão Itens"
        >
          Itens Contestados
        </span>
      );
    }
    if (m.redistribuicao)
      return podeContestar ? (
        <EtiquetaRedistribuicao redistribuicao={m.redistribuicao} />
      ) : null;
    if (m.reclassificacaoPorItem)
      return podeContestar ? (
        <EtiquetaReclassificacaoPorItem
          reclassificacao={m.reclassificacaoPorItem}
        />
      ) : null;
    if (m.reclassificacaoPorContestacao)
      return podeContestar ? (
        <EtiquetaReclassificacaoPorContestacao
          reclassificacao={m.reclassificacaoPorContestacao}
        />
      ) : null;
    return podeContestar && !aberta ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-6 rounded-sm px-2 text-[11px]"
        onClick={() => setContestando(m)}
        title="Sugerir outro centro de custo e/ou outra conta para o movimento"
      >
        <MessageSquareWarning className="size-3.5" />
        Contestar
      </Button>
    ) : null;
  };

  /** Por que os itens do movimento não se contestam (nulo se se contestam). */
  const bloqueioDosItens = (m: MovimentoDoCubo) => {
    if (m.redistribuicao) return textoDaRedistribuicao(m.redistribuicao);
    if (m.reclassificacaoPorItem)
      return textoDaReclassificacaoPorItem(m.reclassificacaoPorItem);
    if (m.reclassificacaoPorContestacao)
      return textoDaReclassificacaoPorContestacao(
        m.reclassificacaoPorContestacao,
      );
    const ct = m.contestacao;
    const andamento =
      ct &&
      !ct.deItens &&
      (ct.situacao === "PENDENTE" || ct.situacao === "ACATADA");
    return andamento
      ? `O movimento inteiro está na contestação nº ${ct.numero} (${ROTULO_SITUACAO[ct.situacao].toLowerCase()}).`
      : null;
  };
  /** O movimento para o Contestar: o centro e a conta que valem hoje. */
  const movimentoContestado = (m: MovimentoDoCubo) => ({
    id: m.id,
    filial: m.filial,
    emissao: m.emissao,
    cliForn: m.cliForn,
    historico: m.historico,
    valor: m.valor,
    centro: centroTexto(m),
    conta: m.contaNaDRE
      ? `${m.contaNaDRE.reduzido} · ${m.contaNaDRE.descricao}`
      : contaDoBalancete,
  });
  /** O Contestar só dos itens marcados. */
  const contestarItens = (
    m: MovimentoDoCubo,
    sel: ItensSelecionados,
    fechar: () => void,
    concluir: () => void,
  ) => (
    <ContestarDialog
      doAcompanhamento
      movimento={movimentoContestado(m)}
      anoMes={anoMes}
      itens={sel}
      onFechar={fechar}
      onCriada={() => {
        concluir();
        atualizar();
      }}
    />
  );

  return (
    <Dialog open onOpenChange={(o) => (!o ? onVoltar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] w-[min(84rem,calc(100%_-_2rem))] max-w-none flex-col overflow-hidden rounded-sm sm:max-w-none">
        <DialogHeader>
          <DialogTitle
            descricao={[
              `Os movimentos da conta no Cubo Contábil do RM (CUBO.0001), buscados ${periodo}, com a emissão, o cliente ou fornecedor e o histórico de cada um.`,
              comId
                ? "O botão Itens abre os itens da requisição ou da nota fiscal com o ID do movimento."
                : null,
              podeContestar && !aberta
                ? "Contestar sugere outro centro de custo ou outra conta para o movimento."
                : null,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            Cubo Contábil ·{" "}
            <span>
              {lancamento.conta.reduzido} ·{" "}
              {d?.conta.descricao || lancamento.conta.descricao}
            </span>
          </DialogTitle>
          <DialogDescription>
            {rotuloMes}
            {soDoLancamento
              ? ` · Filial ${lancamento.filial}${temCentro ? ` · ${lancamento.centro!.codigoRM} · ${lancamento.centro!.nome ?? ""}` : lancamento.centro ? "" : " · sem centro de custo"}`
              : " · todas as filiais e centros de custo"}
            {lancamento.contaAdotada
              ? ` · Conta na DRE ${lancamento.contaAdotada.reduzido}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {podeContestar ? (
          <AvisoDoFechamentoAberto competencia={aberta} onde="modal" />
        ) : null}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-gray-800">
            <input
              type="checkbox"
              className="accent-black"
              checked={soDoLancamento}
              onChange={(e) => setSoDoLancamento(e.target.checked)}
            />
            <span
              data-balao="Desmarcada, a tabela mostra a conta inteira, em todas as filiais e centros de custo."
              className="cursor-help"
            >
              Só do Centro de Custo e da Filial do Lançamento
            </span>
          </label>
          {d ? (
            <p className="text-sm text-gray-700">
              {d.linhas.length.toLocaleString("pt-BR")}{" "}
              {plural(d.linhas.length, "movimento", "movimentos")} · Soma{" "}
              <span className="font-bold text-gray-900">{moeda(soma)}</span>
              {soDoLancamento ? (
                <>
                  {" "}
                  · Lançamento{" "}
                  <span className="font-bold text-gray-900">
                    {moeda(Number(lancamento.valor))}
                  </span>
                </>
              ) : null}
            </p>
          ) : null}
        </div>

        {consulta.isError ? (
          <p className="text-sm text-red-700">
            {mensagemDeErro(
              consulta.error,
              "Erro ao carregar o Cubo Contábil da conta.",
            )}
          </p>
        ) : !d ? (
          <div className="h-40 animate-pulse rounded-sm bg-gray-100" />
        ) : d.linhas.length === 0 ? (
          <p className="rounded-sm border border-gray-200 bg-white p-4 text-sm text-gray-600">
            Nenhum movimento da conta no mês.
          </p>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
            <table className="tabela-sig w-full border-collapse text-xs">
              {tabela.cabecalho}
              <tbody>
                {tabela.visiveis.length === 0 ? (
                  <SemResultado
                    colunas={colunas.length}
                    onLimpar={tabela.limpar}
                  />
                ) : (
                  tabela.visiveis.map((m) => (
                    <tr
                      key={m.id}
                      className="border-b border-gray-100 align-top"
                    >
                      {colunas.map((c) => (
                        <td
                          key={c.chave}
                          className={`px-3 py-1.5 ${c.alinhamento === "direita" || c.chave === "emissao" || c.chave === "acoes" ? "whitespace-nowrap" : ""} ${c.alinhamento === "direita" ? "text-right" : ""}`}
                        >
                          {celula(c, m)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {tabela.total !== tabela.totalGeral ? (
              <p className="px-3 py-1.5 text-right text-xs text-gray-600">
                Total filtrado ({tabela.total} de {tabela.totalGeral}):{" "}
                <span className="font-bold">
                  {moeda(
                    tabela.filtradas.reduce((a, m) => a + Number(m.valor), 0),
                  )}
                </span>
              </p>
            ) : null}
          </div>
        )}

        <DialogFooter className="shrink-0 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            className="rounded-sm"
            onClick={onVoltar}
          >
            <ArrowLeft className="size-4" />
            Voltar ao Extrato
          </Button>
          <ExportarDoExtrato
            ano={ano}
            mes={mes}
            linha={linhaDoExtrato}
            alvo={alvo}
            recorte={{
              conta: lancamento.conta.reduzido,
              ...(soDoLancamento
                ? {
                    centro: lancamento.centro?.codigoRM ?? null,
                    semCentro: !lancamento.centro,
                    filial: lancamento.filial,
                  }
                : {}),
            }}
          />
        </DialogFooter>
        {vendoItens?.idMovimento ? (
          <ItensDoMovimentoDialog
            movimento={{
              idMovimento: vendoItens.idMovimento,
              emissao: vendoItens.emissao,
              cliForn: vendoItens.cliForn,
              historico: vendoItens.historico,
              valor: vendoItens.valor,
              conta: lancamento.conta.reduzido,
              centro: vendoItens.centroOriginal
                ? vendoItens.centroOriginal.codigoRM
                : vendoItens.codigoCentroCusto,
              rotuloDaConta: contaDoBalancete || undefined,
              rotuloDoCentro:
                (vendoItens.centroOriginal
                  ? textoDe(vendoItens.centroOriginal)
                  : centroTexto(vendoItens)) ?? undefined,
            }}
            queryKey={[
              "acompanhamento-gastos",
              "itens",
              ano,
              mes,
              filtro,
              vendoItens.id,
            ]}
            carregar={() =>
              acompanhamentoGastosService.itens(ano, mes, filtro, vendoItens.id)
            }
            onFechar={() => setVendoItens(null)}
            origemDosItens={{
              descricao:
                "Os itens da requisição ou da nota fiscal com este ID: os do mês, buscados no RM com os gastos, e os dos meses anteriores, das listas importadas no Fechamento Mensal.",
              semItens: `Nenhum item com o ID ${vendoItens.idMovimento} nas requisições e nas notas fiscais do mês buscadas no RM nem nas listas importadas no Fechamento Mensal.`,
            }}
            contestar={
              podeContestar
                ? {
                    bloqueio: aberta
                      ? motivoDoFechamentoAberto(aberta)
                      : bloqueioDosItens(vendoItens),
                    render: (sel, fechar, concluir) =>
                      contestarItens(vendoItens, sel, fechar, concluir),
                  }
                : undefined
            }
          />
        ) : null}
        {contestando ? (
          <ContestarDialog
            doAcompanhamento
            movimento={movimentoContestado(contestando)}
            anoMes={anoMes}
            onFechar={() => setContestando(null)}
            onCriada={() => {
              setContestando(null);
              atualizar();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
