"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { DataTable } from "@/components/shared/DataTable";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Abas } from "@/components/shared/Abas";
import { FaixaIndicadores } from "@/components/shared/FaixaIndicadores";
import { Paginacao } from "@/components/shared/Paginacao";
import { QuadroTabela } from "@/components/shared/QuadroTabela";

import { AvisoCongelado, etapaDoCongelado } from "../../../components/AvisoCongelado";
import { inteiro, lerAnoMes } from "../../utils/formatacao";
import { ListaEstornosImpostos } from "../components/ListaEstornosImpostos";
import { ListaIndicadores } from "../components/ListaIndicadores";
import { ListaLotacao } from "../components/ListaLotacao";
import { ETAPA_DAS_ABAS_DAS_LISTAS, useAbasDasListas } from "../components/useAbasDasListas";
import { RegistroListaDialog } from "../components/RegistroListaDialog";
import { LISTA_LOTACAO, LISTAS, LISTAS_INDICADORES, listasService, mensagemDeErro, type RegistroLista } from "../services/listasService";
import { LISTA_ESTORNOS } from "../services/estornosImpostosService";

const POR_PAGINA_INICIAL = 50;
/** A lista inteira vem de uma vez: o filtro e a ordem das colunas valem para todos os registros. */
const TODOS = 10000;

/** Os detalhes numéricos vêm como decimal ("2006.010"); códigos de peça e textos ficam como estão. */
const ehDecimal = (v: string | null) => v !== null && /^-?\d+\.\d+$/.test(v);

const quantidade = (v: string) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 });

const detalhe = (r: RegistroLista, rotulo: string) => r.detalhes.find((x) => x.rotulo === rotulo)?.valor ?? null;

/** As listas em matriz (armadura e metalurgia): sem obra, com a unidade de medida e o peso com duas casas. */
const EM_MATRIZ = new Set(["PRODUCAO_ARMADURA", "PRODUCAO_METALURGIA"]);
const MEDIDAS: Record<string, string> = { KG: "kg", M3: "m³", PISTA: "pistas", DIA: "dias" };
const medida = (r: RegistroLista) => (r.medida ? (MEDIDAS[r.medida] ?? r.medida.toLowerCase()) : null);
const duasCasas = (v: string) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** As listas com os valores (quantidade, detalhes decimais e totais) em duas casas: as em matriz e Projetos, Produção (Volume), Expedição e Montagem. */
const DUAS_CASAS = new Set([...EM_MATRIZ, "PROJETO", "PRODUCAO", "EXPEDICAO", "MONTAGEM"]);
const quantidadeDe = (tipo: string, v: string) => (DUAS_CASAS.has(tipo) ? duasCasas(v) : quantidade(v));
const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

type TotalDaLista = { codigo: string; rotulo: string; medida: string; quantidade: string };

/**
 * Os totalizadores da lista: a soma Total primeiro ("Projetos Liberados:
 * Total"), depois as somas por unidade ou linha, como na aba Totais. Só
 * quando há mais de uma soma, na mesma medida.
 */
function comTotal(totais: TotalDaLista[]): TotalDaLista[] {
  const itens = totais.map((t) => ({ ...t, rotulo: t.rotulo.replace(/^\([PS]\) /, "") }));
  if (itens.length < 2 || new Set(itens.map((t) => t.medida)).size > 1) return itens;
  const prefixos = new Set(itens.map((t) => t.rotulo.split(":")[0].trim()));
  const nome = prefixos.size === 1 ? [...prefixos][0] : null;
  const soma = itens.reduce((s, t) => s + Number(t.quantidade), 0);
  return [{ codigo: "TOTAL", rotulo: nome ? `${nome}: Total` : "Total", medida: itens[0].medida, quantidade: soma.toFixed(3) }, ...itens];
}

/**
 * As colunas antes dos detalhes: a obra (a coluna que fica com a largura que
 * sobra), ou a data nas pistas, ou nenhuma nas listas em matriz; depois a
 * unidade e a linha.
 */
function colunasAntes(tipo: string): Coluna<RegistroLista>[] {
  const unidadeELinha: Coluna<RegistroLista>[] = [
    { chave: "unidade", rotulo: "Unidade", valor: (r) => r.unidade, classe: "w-px" },
    { chave: "linha", rotulo: "Linha", valor: (r) => r.linha, classe: "w-px" },
  ];
  if (tipo === "PRODUCAO_PISTA") {
    return [{ chave: "data", rotulo: "Data", tipo: "data", valor: (r) => r.data, texto: (r) => (r.data ? dataBR(r.data) : null), classe: "w-px" }, ...unidadeELinha];
  }
  if (EM_MATRIZ.has(tipo)) return unidadeELinha;
  return [
    {
      chave: "obra",
      rotulo: "Obra",
      valor: (r) => r.obra?.codigo,
      texto: (r) => (r.obra ? (r.obra.nome !== r.obra.codigo ? `${r.obra.codigo} · ${r.obra.nome}` : r.obra.codigo) : null),
      classe: "w-full",
    },
    ...unidadeELinha,
  ];
}

function colunasDepois(tipo: string): Coluna<RegistroLista>[] {
  return [
    ...(EM_MATRIZ.has(tipo) ? [{ chave: "medida", rotulo: "Und.", valor: medida, classe: "w-px" } as Coluna<RegistroLista>] : []),
    {
      chave: "quantidade",
      rotulo: "Quantidade",
      tipo: "numero",
      alinhamento: "direita",
      valor: (r) => Number(r.quantidade),
      texto: (r) => quantidadeDe(tipo, r.quantidade),
      classe: "w-px",
    },
    { chave: "origem", rotulo: "Origem", valor: (r) => (r.origem === "DIGITADA" ? "Digitado" : "Importado"), classe: "w-px whitespace-nowrap" },
    { chave: "acoes", rotulo: "", semFiltro: true, classe: "w-px" },
  ];
}

/** O Sobre Esta Tela em tour de uma lista operacional: as partes da tela, o Novo Registro (de quem edita) e o selo da competência fechada. */
function tourDaLista({ edita, fechada }: { edita: boolean; fechada: boolean }): EtapaDoTour[] {
  return [
    {
      titulo: "Listas Operacionais",
      texto:
        "Os volumes físicos de que saem os rateios, a receita prévia e o estoque: importados do LISTAS REALIZADO (OPERAÇÃO), buscados no Plannix ou digitados. Os importados se corrigem no arquivo ou no Plannix, reimportado em Importações; os digitados, na lista.",
    },
    ETAPA_DAS_ABAS_DAS_LISTAS,
    {
      titulo: "Faixa dos Totais",
      alvo: '[data-tour="faixa-de-indicadores"]',
      texto: "O Total da lista e as somas por unidade ou linha, como na aba Totais.",
      semAlvo: "A lista não tem registros neste mês.",
    },
    {
      titulo: "Origem",
      alvo: '[data-tour="origem-do-registro"]',
      texto: "Importado ou Digitado. O lápis e a lixeira da linha editam e excluem só os digitados.",
      semAlvo: "Nenhum registro nesta competência.",
    },
    ...(edita ? [{ titulo: "Novo Registro", acao: "Novo Registro", texto: "Inclui um registro digitado na lista, com as mesmas regras de linha, unidade e volume da importação." }] : []),
    {
      titulo: "Depois de Alterar",
      texto: "As listas formam os rateios, a receita prévia e o estoque: depois de alterá-las, reapure a competência na tela Resultados.",
    },
    ...(fechada ? [etapaDoCongelado(true, "das listas")] : []),
  ];
}

/** Uma tela por lista: trocar de lista remonta a tabela, e os filtros dos rótulos recomeçam. */
export function ListaContent() {
  const { tipo } = useParams<{ tipo: string }>();
  if (LISTAS_INDICADORES.some((l) => l.slug === tipo)) return <ListaIndicadores key={tipo} />;
  if (tipo === LISTA_LOTACAO.slug) return <ListaLotacao />;
  if (tipo === LISTA_ESTORNOS.slug) return <ListaEstornosImpostos />;
  return <Lista key={tipo} />;
}

function Lista() {
  const { anoMes, tipo: slug } = useParams<{ anoMes: string; tipo: string }>();
  useRegistrarAcessoTela(`/fechamento-mensal/${anoMes}/listas/${slug}`);
  const periodo = lerAnoMes(anoMes);
  const lista = LISTAS.find((l) => l.slug === slug);
  const tipoLista: string = lista?.tipo ?? "";
  const queryClient = useQueryClient();
  const abas = useAbasDasListas(anoMes);
  const { hasPermission } = usePermissions();

  // undefined: diálogo fechado; null: novo; registro: edição.
  const [editando, setEditando] = useState<RegistroLista | null | undefined>(undefined);
  // O registro cuja exclusão espera a confirmação no modal padrão.
  const [excluindo, setExcluindo] = useState<RegistroLista | null>(null);

  const definicoes = useQuery({ queryKey: ["listas", "campos"], queryFn: listasService.campos, staleTime: 30 * 60_000 });
  const dados = useQuery({
    queryKey: ["listas", anoMes, slug, TODOS],
    queryFn: () => listasService.listar(anoMes, slug, { pagina: 1, porPagina: TODOS }),
    enabled: periodo !== null && lista !== undefined,
    placeholderData: keepPreviousData,
  });

  // As colunas de detalhe vêm do primeiro registro; as de decimal filtram e ordenam como número.
  // A assinatura (rótulos e tipos em texto) mantém as colunas estáveis enquanto não mudam.
  const assinaturaDetalhes = useMemo(() => {
    const itens = dados.data?.itens ?? [];
    return JSON.stringify((itens[0]?.detalhes ?? []).map((x) => [x.rotulo, itens.some((r) => ehDecimal(detalhe(r, x.rotulo)))]));
  }, [dados.data]);
  const colunas = useMemo(() => {
    const detalhes = (JSON.parse(assinaturaDetalhes) as Array<[string, boolean]>).map(([rotulo, decimal]): Coluna<RegistroLista> =>
      decimal
        ? {
            chave: `detalhe:${rotulo}`,
            rotulo,
            tipo: "numero",
            alinhamento: "direita",
            valor: (r) => {
              const v = detalhe(r, rotulo);
              return ehDecimal(v) ? Number(v) : v;
            },
            texto: (r) => {
              const v = detalhe(r, rotulo);
              return ehDecimal(v) ? quantidadeDe(tipoLista, v!) : v;
            },
          }
        : { chave: `detalhe:${rotulo}`, rotulo, valor: (r) => detalhe(r, rotulo), classe: "w-px" },
    );
    return [...colunasAntes(tipoLista), ...detalhes, ...colunasDepois(tipoLista)];
  }, [assinaturaDetalhes, tipoLista]);
  const tabela = useTabelaFiltravel(dados.data?.itens, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  const excluir = useMutation({
    mutationFn: (id: string) => listasService.excluir(anoMes, slug, id),
    onSuccess: () => {
      toast.success("Registro excluído.");
      setExcluindo(null);
      atualizarCompetencia(queryClient, anoMes);
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível excluir.")),
  });

  if (!periodo || !lista) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">Lista ou competência inválida na URL.</p>
      </div>
    );
  }

  const def = definicoes.data?.[lista.tipo];
  const d = dados.data;
  const fechada = d?.competencia.status === "FECHADA";
  const colunasDetalhe = d?.itens[0]?.detalhes.map((x) => x.rotulo) ?? [];

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Listas Operacionais"
        exportar={<ExportarTabela titulo={`Listas Operacionais · ${def?.rotulo ?? ""} · ${anoMes.slice(5)}/${anoMes.slice(0, 4)}`} colunas={colunas} linhas={tabela.filtradas} />}
        selo={fechada ? <AvisoCongelado anoMes={anoMes} fechada oQue="das listas" /> : null}
        tour={tourDaLista({ edita: !fechada && !!def && hasPermission("listas_operacionais:editar"), fechada })}
        acoes={
          !fechada && def ? (
            <PermissionGuard permission="listas_operacionais:editar">
              <Button
                type="button"
                onClick={() => setEditando(null)}
                className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm"
              >
                <Plus className="size-4" />
                Novo Registro
              </Button>
            </PermissionGuard>
          ) : null
        }
      />

      <Abas rotulo="Listas" ativa={slug} abas={abas} />

      {d && d.totais.length > 0 ? (
        <FaixaIndicadores
          itens={comTotal(d.totais).map((t) => ({
            rotulo: t.rotulo,
            rotuloAntes: true,
            valor: (
              <>
                {quantidadeDe(tipoLista, t.quantidade)} <span className="text-xs font-medium text-gray-500">{t.medida}</span>
              </>
            ),
          }))}
        />
      ) : null}

      <QuadroTabela
        rodape={d && tabela.total > 0 ? <Paginacao total={tabela.total} pagina={tabela.pagina} porPagina={tabela.porPagina} onPagina={tabela.setPagina} onPorPagina={tabela.setPorPagina} carregando={dados.isFetching} /> : null}
      >
          <DataTable<RegistroLista>
            data={tabela.visiveis}
            cabecalho={tabela.cabecalho}
            filtrosAtivos={tabela.ativos}
            onLimparFiltros={tabela.limpar}
            isLoading={dados.isPending}
            error={dados.isError ? mensagemDeErro(dados.error, "Erro ao carregar a lista.") : null}
            emptyMessage="Nenhum registro nesta competência"
            emptyHint="Importe a lista em Importações ou inclua um registro."
            columns={colunas.map((c) => c.rotulo)}
            renderRow={(r) => (
              <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                {tipoLista === "PRODUCAO_PISTA" ? (
                  <td className="px-4 py-2 text-sm whitespace-nowrap text-gray-600">{r.data ? dataBR(r.data) : "—"}</td>
                ) : EM_MATRIZ.has(tipoLista) ? null : (
                  // A obra fica com a largura que sobra das outras colunas (max-w-0 + w-full); o nome quebra a linha quando não cabe.
                  <td className="w-full max-w-0 px-4 text-sm">
                    {/* O nome só quando o cadastro tem um (a obra criada pela lista nasce com o código no nome). */}
                    {r.obra ? (
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5" title={r.obra.nome !== r.obra.codigo ? r.obra.nome : undefined}>
                        <span className="shrink-0 font-medium">{r.obra.codigo}</span>
                        {r.obra.nome !== r.obra.codigo ? <span className="min-w-0 text-xs break-words text-gray-500">{r.obra.nome}</span> : null}
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                )}
                <td className="px-4 py-2 text-sm whitespace-nowrap text-gray-600">{r.unidade ?? "—"}</td>
                <td className="px-4 py-2 text-sm whitespace-nowrap text-gray-600">{r.linha ?? "—"}</td>
                {r.detalhes.map((x) => (
                  <td key={x.rotulo} className={`px-4 py-2 text-sm whitespace-nowrap text-gray-600 ${ehDecimal(x.valor) ? "text-right" : ""}`}>
                    {ehDecimal(x.valor) ? quantidadeDe(tipoLista, x.valor!) : (x.valor ?? "—")}
                  </td>
                ))}
                {EM_MATRIZ.has(tipoLista) ? <td className="px-4 py-2 text-sm whitespace-nowrap text-gray-600">{medida(r) ?? "—"}</td> : null}
                <td className="px-4 py-2 text-right text-sm whitespace-nowrap text-gray-600">{quantidadeDe(tipoLista, r.quantidade)}</td>
                <td data-tour="origem-do-registro" className="px-4 text-xs whitespace-nowrap">
                  {r.origem === "DIGITADA" ? (
                    <span className="rounded-sm border border-yellow-200 bg-yellow-50 px-1.5 py-0.5 font-medium text-yellow-800">Digitado</span>
                  ) : (
                    <span className="text-gray-400" title={r.linhaArquivo ? `Linha ${r.linhaArquivo} do arquivo importado` : undefined}>
                      Importado
                    </span>
                  )}
                </td>
                <td className="px-4 py-0 text-right whitespace-nowrap">
                  {r.origem === "DIGITADA" && !fechada ? (
                    <PermissionGuard permission="listas_operacionais:editar">
                      <Button type="button" variant="ghost" size="icon" aria-label="Editar" onClick={() => setEditando(r)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Excluir"
                        onClick={() => setExcluindo(r)}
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

      {editando !== undefined && def ? (
        <RegistroListaDialog
          key={editando?.id ?? "novo"}
          anoMes={anoMes}
          slug={slug}
          rotuloLista={def.rotulo}
          campos={def.campos}
          editando={editando}
          onFechar={() => setEditando(undefined)}
        />
      ) : null}
      {excluindo ? (
        <ConfirmacaoDialog
          titulo="Excluir o Registro"
          descricao={`O registro digitado sai da lista ${def?.rotulo ?? ""}. Depois, reapure a competência para refletir nos rateios, na receita prévia e no estoque. A exclusão fica no log de auditoria.`}
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate(excluindo.id)}
          onFechar={() => setExcluindo(null)}
        >
          <p className="rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
            {[excluindo.data ? dataBR(excluindo.data) : null, excluindo.obra?.codigo, excluindo.unidade, excluindo.linha].filter(Boolean).join(" · ") || "—"} ·{" "}
            <span className="font-semibold text-gray-900">{quantidadeDe(tipoLista, excluindo.quantidade)}</span>
          </p>
        </ConfirmacaoDialog>
      ) : null}
    </div>
  );
}
