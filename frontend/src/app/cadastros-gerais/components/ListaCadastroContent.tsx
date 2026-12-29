"use client";

import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import { GripVertical, Pencil } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { DataTable } from "@/components/shared/DataTable";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { siglaNaTela } from "@/lib/siglaNaTela";

import { edicaoService, mensagemDeErro, type Campo, type Registro } from "../services/edicaoService";
import { registroAtivo, useApenasAtivas } from "./ApenasAtivas";
import { CadastroShell } from "./CadastroShell";
import { useEdicaoCadastro } from "./EdicaoCadastro";
import { etapasPara, type EtapaDoCadastro } from "./etapasDoCadastro";

const POR_PAGINA_INICIAL = 50;

/** O texto da célula; sem valor, null (a célula mostra "—" e o filtro, vazias). */
export function textoDoCampo(c: Campo, v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (c.tipo === "booleano") return v ? "Sim" : "Não";
  if (c.tipo === "opcao") return c.opcoes?.find((o) => o.valor === String(v))?.rotulo ?? String(v);
  // A múltipla escolha (12/11/2026): os valores com vírgula e espaço (as siglas dos Departamentos da DRE, os códigos das unidades).
  // As siglas dos grupos da DRE como a tela as chama (03/12/2026, pedido do Adão: CP no lugar de CPP); o dado não muda.
  if (c.tipo === "multipla" && Array.isArray(v)) return v.length ? v.map((x) => (c.siglaDaDRE ? siglaNaTela(String(x)) : String(x))).join(", ") : null;
  if (c.siglaDaDRE) return siglaNaTela(String(v));
  // Os valores em reais com "R$" e duas casas (os preços da Tabela de Estacas, 12/10/2026).
  if (c.tipo === "decimal" && c.moeda) return `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (c.tipo === "decimal") return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  if (c.tipo === "data") return String(v).split("-").reverse().join("/");
  return String(v);
}

export function formatar(c: Campo, v: unknown) {
  return textoDoCampo(c, v) ?? <span className="text-gray-400">—</span>;
}

/** O valor que ordena: número nos campos de número e data, o texto da célula nos demais. */
function valorDoCampo(c: Campo, v: unknown): string | number | null {
  if (v === null || v === undefined || v === "") return null;
  if (c.tipo === "inteiro" || c.tipo === "decimal") return Number(v);
  if (c.tipo === "data") {
    const t = new Date(String(v)).getTime();
    return Number.isNaN(t) ? null : t;
  }
  return textoDoCampo(c, v);
}

/** Os números à direita (12/10/2026), como nas demais tabelas: o rótulo e as células. */
export const ehNumero = (c: Campo) => c.tipo === "inteiro" || c.tipo === "decimal";

export function colunaDoCampo(c: Campo): Coluna<Registro> {
  return {
    chave: c.nome,
    rotulo: c.rotuloColuna ?? c.rotulo,
    valor: (r) => valorDoCampo(c, r[c.nome]),
    texto: (r) => textoDoCampo(c, r[c.nome]),
    tipo: ehNumero(c) ? "numero" : c.tipo === "data" ? "data" : "texto",
    ...(ehNumero(c) ? { alinhamento: "direita" as const } : {}),
    // A ordem e o código (Unidades, Linhas) em colunas estreitas (12/10/2026).
    ...(c.estreita ? { classe: "w-28" } : {}),
  };
}

const EDITAR: Coluna<Registro> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };
/** A alça de arrastar (07/12/2026: os Indicadores), no início da linha. */
const ARRASTAR: Coluna<Registro> = { chave: "arrastar", rotulo: "", semFiltro: true, classe: "w-8" };
/** O campo que agrupa a ordem no Reordenar: os indicadores se reordenam dentro do departamento. */
const CAMPO_DO_GRUPO_DA_ORDEM = "departamento";

/**
 * A lista com a ordem nova de um grupo (o cache da tela, enquanto o servidor grava): os registros do grupo, na ordem dada, nas
 * posições que ocupavam, com a Ordem 1, 2, 3…
 */
function comAOrdemNova(lista: Registro[] | undefined, ids: string[]) {
  if (!lista) return lista;
  const fila = ids.map((id) => lista.find((r) => r.id === id)).filter((r): r is Registro => !!r);
  let n = 0;
  return lista.map((r) => {
    if (!ids.includes(r.id)) return r;
    const proximo = fila[n];
    n += 1;
    return { ...proximo, ordem: n };
  });
}

type Props = {
  entidade: string;
  rota: string;
  titulo: string;
  /** O Sobre Esta Tela em tour (28/12/2026); as etapas `soQuemEdita` saem para quem não edita o cadastro. */
  tour: EtapaDoCadastro[];
  /** A caixa "Apenas Ativas" (as telas dos Cadastros Gerais). */
  apenasAtivas?: boolean;
  /** Botões da tela antes do Novo (14/10/2026; 18/12/2026: o Consultar RM das Tarefas e o Consultar Plannix dos Produtos). */
  acoesExtras?: ReactNode;
  /** Um aviso acima da tabela (14/10/2026: a verificação das regras, na tela Regras de Rateio). */
  aviso?: ReactNode;
  /**
   * A edição própria de alguns registros (14/10/2026: as regras de percentual fixo abrem o modal Percentuais Fixos): devolve
   * o que o lápis faz, ou nulo para o formulário de sempre.
   */
  aoEditar?: (r: Registro) => (() => void) | null;
  /** O botão de criar no lugar do Novo do cadastro (14/10/2026: o Novo Rateio, Paramétrico ou Fixo). */
  novo?: ReactNode;
  /** O nome do Novo, que abre o mesmo modal (18/12/2026: Incluir Tarefa e Incluir Produto). */
  rotuloDoNovo?: string;
};

/** Consulta e edição de um cadastro simples, com as colunas que a definição dele declara (Passo 25). */
export function ListaCadastroContent({ entidade, rota, titulo, tour, apenasAtivas, acoesExtras, aviso, aoEditar, novo, rotuloDoNovo }: Props) {
  useRegistrarAcessoTela(rota);
  const def = useQuery({ queryKey: ["edicao", entidade, "definicao"], queryFn: () => edicaoService.definicao(entidade) });
  const lista = useQuery({ queryKey: ["edicao", entidade, "lista"], queryFn: () => edicaoService.listar(entidade) });
  const edicao = useEdicaoCadastro(entidade, { criar: def.data?.criar ?? false, rotulo: rotuloDoNovo });

  // Na tabela, só os campos de mostrar (sem as listas múltiplas, as fórmulas em texto bruto e os só do formulário).
  // A múltipla escolha só com naTabela marcado (12/11/2026: os Departamentos da DRE, pelas siglas).
  const campos = useMemo(() => (def.data?.campos ?? []).filter((c) => (c.tipo !== "multipla" || c.naTabela === true) && c.tipo !== "formula" && c.naTabela !== false), [def.data]);
  // O Reordenar (07/12/2026: os Indicadores): quem edita arrasta as linhas pela alça, dentro do mesmo departamento.
  const reordenavel = !!def.data?.reordenavel && edicao.pode;
  const colunas = useMemo(() => {
    const doCadastro = campos.map(colunaDoCampo);
    return [...(reordenavel ? [ARRASTAR] : []), ...doCadastro, ...(edicao.pode ? [EDITAR] : [])];
  }, [campos, edicao.pode, reordenavel]);
  const ativas = useApenasAtivas(lista.data, registroAtivo);
  const tabela = useTabelaFiltravel(ativas.itens, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  // Arrastar só com a tabela na ordem do cadastro (sem filtros nem a ordem de uma coluna): a posição na tela é a da Ordem.
  const podeArrastar = reordenavel && !tabela.ativos;
  const queryClient = useQueryClient();
  const [arrastado, setArrastado] = useState<Registro | null>(null);
  const [alvo, setAlvo] = useState<{ id: string; depois: boolean } | null>(null);
  const grupoDa = (r: Registro) => (def.data?.campos.some((c) => c.nome === CAMPO_DO_GRUPO_DA_ORDEM) ? String(r[CAMPO_DO_GRUPO_DA_ORDEM] ?? "") : "");
  // A legenda ao lado do símbolo de proibido (17/12/2026, pedido do Adão): enquanto arrasta, sobre a linha de outro departamento,
  // "Departamento Diferente." junto do cursor. Um elemento só no body, movido a cada dragover, sem redesenhar a tabela.
  const grupoDoArrastado = arrastado ? grupoDa(arrastado) : null;
  useEffect(() => {
    if (grupoDoArrastado === null) return;
    const etiqueta = document.createElement("div");
    etiqueta.textContent = "Departamento Diferente.";
    etiqueta.setAttribute("role", "status");
    etiqueta.className =
      "pointer-events-none fixed top-0 left-0 z-[100] hidden rounded-sm border border-gray-300 bg-white px-2 py-1 text-xs font-medium whitespace-nowrap text-gray-900 shadow-md";
    document.body.appendChild(etiqueta);
    const sobreOutro = (e: globalThis.DragEvent) => {
      const linha = (e.target as Element | null)?.closest?.("tr[data-grupo-da-ordem]");
      const outro = !!linha && linha.getAttribute("data-grupo-da-ordem") !== grupoDoArrastado;
      etiqueta.classList.toggle("hidden", !outro);
      if (outro) etiqueta.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
    };
    document.addEventListener("dragover", sobreOutro);
    return () => {
      document.removeEventListener("dragover", sobreOutro);
      etiqueta.remove();
    };
  }, [grupoDoArrastado]);
  const chaveDaLista = ["edicao", entidade, "lista"];
  const reordenar = useMutation({
    mutationFn: (ids: string[]) => edicaoService.reordenar(entidade, ids),
    onMutate: (ids) => {
      const antes = queryClient.getQueryData<Registro[]>(chaveDaLista);
      queryClient.setQueryData<Registro[]>(chaveDaLista, (l) => comAOrdemNova(l, ids));
      return { antes };
    },
    onSuccess: () => toast.success("Ordem gravada."),
    onError: (e, _ids, ctx) => {
      if (ctx?.antes) queryClient.setQueryData(chaveDaLista, ctx.antes);
      toast.error(mensagemDeErro(e, "Não foi possível gravar a ordem."));
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: chaveDaLista }),
  });
  const terminar = () => {
    setArrastado(null);
    setAlvo(null);
  };
  /** Solta o registro arrastado antes (ou depois) do `destino`: a ordem nova de todos os do grupo, também os inativos. */
  const soltar = (destino: Registro, depois: boolean) => {
    const origem = arrastado;
    terminar();
    if (!origem || origem.id === destino.id || grupoDa(origem) !== grupoDa(destino)) return;
    const doGrupo = (lista.data ?? []).filter((r) => grupoDa(r) === grupoDa(origem)).sort((a, b) => Number(a.ordem ?? 0) - Number(b.ordem ?? 0));
    const ids = doGrupo.map((r) => r.id).filter((id) => id !== origem.id);
    const k = ids.indexOf(destino.id);
    if (k < 0) return;
    ids.splice(depois ? k + 1 : k, 0, origem.id);
    if (ids.join("|") === doGrupo.map((r) => r.id).join("|")) return;
    reordenar.mutate(ids);
  };
  /** Sobre uma linha do mesmo grupo: aceita soltar e marca a metade (antes ou depois dela). */
  const sobre = (e: DragEvent<HTMLTableRowElement>, r: Registro) => {
    if (!arrastado || arrastado.id === r.id || grupoDa(arrastado) !== grupoDa(r)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const caixa = e.currentTarget.getBoundingClientRect();
    const depois = e.clientY > caixa.top + caixa.height / 2;
    if (alvo?.id !== r.id || alvo.depois !== depois) setAlvo({ id: r.id, depois });
  };

  return (
    <CadastroShell
      titulo={titulo}
      exportar={<ExportarTabela titulo={`Cadastros · ${titulo}`} colunas={colunas} linhas={tabela.filtradas} />}
      tour={etapasPara(tour, edicao.pode)}
      acoes={
        acoesExtras ? (
          <div className="flex flex-wrap items-center gap-2">
            {acoesExtras}
            {novo !== undefined ? (edicao.pode ? novo : null) : edicao.botaoNovo}
          </div>
        ) : novo !== undefined ? (
          edicao.pode ? novo : null
        ) : (
          edicao.botaoNovo
        )
      }
      apenasAtivas={apenasAtivas ? ativas.controle : undefined}
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={def.isPending || lista.isPending}
    >
      {aviso}
      {/* Sem o aviso acima da tabela (14/12/2026, pedido do Adão): com filtros ou ordem nas colunas, o ícone de arrastar fica apagado, com a dica. */}
      <DataTable<Registro>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={def.isPending || lista.isPending}
        error={def.isError || lista.isError ? "Erro ao carregar o cadastro." : null}
        emptyMessage="Nenhum registro encontrado"
        emptyHint="Ajuste os filtros para ver outros registros."
        columns={[...(reordenavel ? [""] : []), ...campos.map((c) => c.rotuloColuna ?? c.rotulo), ...edicao.colunaEditar]}
        renderRow={(r) => (
          <tr
            key={r.id}
            data-grupo-da-ordem={reordenavel ? grupoDa(r) : undefined}
            onDragOver={podeArrastar ? (e) => sobre(e, r) : undefined}
            onDrop={
              podeArrastar
                ? (e) => {
                    e.preventDefault();
                    soltar(r, alvo?.id === r.id ? alvo.depois : false);
                  }
                : undefined
            }
            className={`border-b border-gray-100 hover:bg-gray-50 ${arrastado?.id === r.id ? "opacity-50" : ""} ${
              alvo?.id === r.id ? (alvo.depois ? "shadow-[inset_0_-2px_0_0_var(--color-gray-900)]" : "shadow-[inset_0_2px_0_0_var(--color-gray-900)]") : ""
            }`}
          >
            {reordenavel ? (
              <td className="w-8 px-1 py-3 text-gray-400">
                <span
                  data-tour="alca-de-arrastar"
                  draggable={podeArrastar && !reordenar.isPending}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", r.id);
                    // A linha inteira na imagem do arrastar, e não só a alça.
                    const linha = e.currentTarget.closest("tr");
                    if (linha) e.dataTransfer.setDragImage(linha, 12, 12);
                    setArrastado(r);
                  }}
                  onDragEnd={terminar}
                  title={podeArrastar ? "Arraste para mudar a ordem no departamento" : "Limpe os filtros e a ordem das colunas para arrastar"}
                  className={`inline-flex rounded-sm p-0.5 ${podeArrastar ? "cursor-grab hover:bg-gray-100 hover:text-gray-900 active:cursor-grabbing" : "cursor-not-allowed opacity-40"}`}
                >
                  <GripVertical className="size-4" />
                </span>
              </td>
            ) : null}
            {campos.map((c) => (
              <td key={c.nome} className={`px-4 py-3 text-sm text-gray-900 ${ehNumero(c) ? "text-right whitespace-nowrap" : ""} ${c.estreita ? "w-28" : ""}`}>
                {formatar(c, r[c.nome])}
              </td>
            ))}
            {edicao.pode ? (
              <td className="w-12 px-2 py-3">
                {(() => {
                  const proprio = aoEditar?.(r);
                  return proprio ? (
                    <button type="button" data-tour="editar-registro" onClick={proprio} title="Editar" className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900">
                      <Pencil className="size-4" />
                    </button>
                  ) : (
                    edicao.botaoEditar(r.id)
                  );
                })()}
              </td>
            ) : null}
          </tr>
        )}
      />
      {edicao.dialogo}
    </CadastroShell>
  );
}
