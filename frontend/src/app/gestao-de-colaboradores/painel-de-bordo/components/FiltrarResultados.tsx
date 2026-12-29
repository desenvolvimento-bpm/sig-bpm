"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Filter, ListChecks, X } from "lucide-react";

import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";

import { quadroService, SEM_FILTROS, temFiltro, type FiltrosDoPainel, type OpcoesDosFiltros } from "../../services/quadroService";

/**
 * O Filtrar Resultados do Painel de Bordo da Gestão de Colaboradores (09/12/2026, pedido do Adão): o botão abre o modal com os campos de
 * filtro — Unidade, Centro de Custo e Classificação (cada um abre o modal da tabela com os filtros nos rótulos e as caixas de marcar)
 * e Tempo de Empresa (Mínimo e Máximo, em meses). Os filtros valem nas abas Resultados e Operação e ficam guardados neste navegador.
 */

const CHAVE = "sig.quadro.painel.filtros";
function lerFiltros(): FiltrosDoPainel {
  try {
    const v = JSON.parse(window.localStorage.getItem(CHAVE) ?? "null") as Partial<FiltrosDoPainel> | null;
    if (!v) return SEM_FILTROS;
    const lista = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === "string") : []);
    const meses = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 0 ? x : null);
    return { unidades: lista(v.unidades), centros: lista(v.centros), classificacoes: lista(v.classificacoes), tempoMinimo: meses(v.tempoMinimo), tempoMaximo: meses(v.tempoMaximo) };
  } catch {
    return SEM_FILTROS;
  }
}

/** Os filtros do painel, guardados neste navegador (as duas abas usam os mesmos). */
export function useFiltrosDoPainel() {
  const [filtros, setFiltros] = useState<FiltrosDoPainel>(() => (typeof window === "undefined" ? SEM_FILTROS : lerFiltros()));
  const mudar = (f: FiltrosDoPainel) => {
    setFiltros(f);
    try {
      window.localStorage.setItem(CHAVE, JSON.stringify(f));
    } catch {
      // Sem o armazenamento do navegador, valem só nesta tela.
    }
  };
  return [filtros, mudar] as const;
}

/** As listas dos filtros (as unidades, os centros do Quadro de Lotação e as classificações). */
export const useOpcoesDosFiltros = (ativo = true) => useQuery({ queryKey: ["quadro", "painel", "filtros"], queryFn: quadroService.opcoesDosFiltros, enabled: ativo, staleTime: 5 * 60_000 });

type Unidade = OpcoesDosFiltros["unidades"][number];
type Centro = OpcoesDosFiltros["centros"][number];
type Classificacao = OpcoesDosFiltros["classificacoes"][number];
const rotuloDoCentro = (c: Centro) => `${c.codigo ? `${c.codigo} · ` : ""}${c.nome}`;

/** O resumo de uma lista escolhida: "Todas", o nome (ou os dois nomes) ou a quantidade. */
function resumo(ids: string[], nomeDe: (id: string) => string | undefined, todos: string, um: string, varios: string) {
  if (!ids.length) return todos;
  const nomes = ids.map(nomeDe).filter((n): n is string => !!n);
  if (nomes.length && nomes.length <= 2 && nomes.length === ids.length) return nomes.join(", ");
  return `${ids.length.toLocaleString("pt-BR")} ${plural(ids.length, um, varios)}`;
}

/** O texto dos filtros em vigor, para o aviso acima dos cards. */
export function textoDosFiltros(f: FiltrosDoPainel, o: OpcoesDosFiltros | undefined) {
  const unidade = (id: string) => o?.unidades.find((u) => u.id === id)?.nome;
  const centro = (id: string) => {
    const c = o?.centros.find((x) => x.id === id);
    return c ? rotuloDoCentro(c) : undefined;
  };
  const classificacao = (id: string) => o?.classificacoes.find((c) => c.id === id)?.nome;
  const partes = [
    f.unidades.length ? `Unidade: ${resumo(f.unidades, unidade, "", "unidade", "unidades")}` : null,
    f.centros.length ? `Centro de Custo: ${resumo(f.centros, centro, "", "centro", "centros")}` : null,
    f.classificacoes.length ? `Classificação: ${resumo(f.classificacoes, classificacao, "", "classificação", "classificações")}` : null,
    f.tempoMinimo !== null || f.tempoMaximo !== null ? `Tempo de Empresa: ${textoDoTempo(f)}` : null,
  ];
  return partes.filter(Boolean).join(" · ");
}
function textoDoTempo(f: Pick<FiltrosDoPainel, "tempoMinimo" | "tempoMaximo">) {
  const m = (n: number) => `${n.toLocaleString("pt-BR")} ${plural(n, "mês", "meses")}`;
  if (f.tempoMinimo !== null && f.tempoMaximo !== null) return f.tempoMinimo === f.tempoMaximo ? m(f.tempoMinimo) : `de ${f.tempoMinimo.toLocaleString("pt-BR")} a ${m(f.tempoMaximo)}`;
  if (f.tempoMinimo !== null) return `a partir de ${m(f.tempoMinimo)}`;
  return `até ${m(f.tempoMaximo ?? 0)}`;
}

/** O aviso dos filtros em vigor, acima dos cards: o que está filtrado, sem a Comparação, e o Limpar Filtros. */
export function AvisoDosFiltros({ filtros, onLimpar }: { filtros: FiltrosDoPainel; onLimpar: () => void }) {
  const opcoes = useOpcoesDosFiltros(temFiltro(filtros));
  if (!temFiltro(filtros)) return null;
  return (
    <div data-tour="aviso-dos-filtros" className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-gray-200 border-l-4 border-l-gray-500 bg-white px-4 py-2 text-sm text-gray-800">
      <p>
        <span className="font-medium">Resultados filtrados</span> · {textoDosFiltros(filtros, opcoes.data)}. Sem a Comparação com o cenário, que não tem esse
        recorte.
      </p>
      <Button type="button" variant="outline" className="h-8 rounded-sm" onClick={onLimpar}>
        <X className="size-4" />
        Limpar Filtros
      </Button>
    </div>
  );
}

/** Só os algarismos (os meses do tempo de empresa); vazio: sem limite. */
const meses = (t: string) => (t.trim() === "" ? null : Number(t));

/** O botão Filtrar Resultados e o modal dele. */
export function FiltrarResultados({ filtros, onAplicar }: { filtros: FiltrosDoPainel; onAplicar: (f: FiltrosDoPainel) => void }) {
  const [aberto, setAberto] = useState(false);
  const n = [filtros.unidades.length, filtros.centros.length, filtros.classificacoes.length, filtros.tempoMinimo !== null || filtros.tempoMaximo !== null ? 1 : 0].filter(Boolean).length;
  return (
    <>
      <Button
        type="button"
        className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm"
        onClick={() => setAberto(true)}
        title={n ? `${n} ${plural(n, "filtro", "filtros")} em vigor` : "Filtrar por Unidade, Centro de Custo, Classificação e Tempo de Empresa"}
      >
        <Filter className="size-4" />
        Filtrar Resultados
        {n ? <span className="ml-0.5 rounded-sm bg-black px-1.5 text-xs text-white">{n}</span> : null}
      </Button>
      {aberto ? (
        <ModalDosFiltros
          filtros={filtros}
          onAplicar={(f) => {
            onAplicar(f);
            setAberto(false);
          }}
          onFechar={() => setAberto(false)}
        />
      ) : null}
    </>
  );
}

type Lista = "unidades" | "centros" | "classificacoes";

function ModalDosFiltros({ filtros, onAplicar, onFechar }: { filtros: FiltrosDoPainel; onAplicar: (f: FiltrosDoPainel) => void; onFechar: () => void }) {
  const opcoes = useOpcoesDosFiltros();
  const o = opcoes.data;
  // O rascunho: vale só no Aplicar.
  const [f, setF] = useState<FiltrosDoPainel>(filtros);
  const [minimo, setMinimo] = useState(filtros.tempoMinimo === null ? "" : String(filtros.tempoMinimo));
  const [maximo, setMaximo] = useState(filtros.tempoMaximo === null ? "" : String(filtros.tempoMaximo));
  const [escolhendo, setEscolhendo] = useState<Lista | null>(null);
  const tempoMinimo = meses(minimo);
  const tempoMaximo = meses(maximo);
  const tempoInvalido = tempoMinimo !== null && tempoMaximo !== null && tempoMinimo > tempoMaximo;

  const unidade = (id: string) => o?.unidades.find((u) => u.id === id)?.nome;
  const centro = (id: string) => {
    const c = o?.centros.find((x) => x.id === id);
    return c ? rotuloDoCentro(c) : undefined;
  };
  const classificacao = (id: string) => o?.classificacoes.find((c) => c.id === id)?.nome;
  // O que cada filtro recorta, no balão do nome (28/12/2026: as descrições em balões).
  const campos: Array<{ lista: Lista; rotulo: string; texto: string; descricao: string }> = [
    {
      lista: "unidades",
      rotulo: "Unidade",
      texto: resumo(f.unidades, unidade, "Todas", "unidade", "unidades"),
      descricao: "Recorta o quadro e as movimentações pela unidade do colaborador. Sem nenhuma marcada, valem todas.",
    },
    {
      lista: "centros",
      rotulo: "Centro de Custo",
      texto: resumo(f.centros, centro, "Todos", "centro de custo", "centros de custo"),
      descricao: "Recorta o quadro e as movimentações pelo centro de custo. Sem nenhum marcado, valem todos.",
    },
    {
      lista: "classificacoes",
      rotulo: "Classificação",
      texto: resumo(f.classificacoes, classificacao, "Todas", "classificação", "classificações"),
      descricao: "Recorta só as movimentações que se contam, pela classificação. Sem nenhuma marcada, valem todas.",
    },
  ];
  const limpo = !temFiltro({ ...f, tempoMinimo, tempoMaximo });

  return (
    <Dialog open onOpenChange={(a) => (!a ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-xl">
        <DialogHeader>
          {/* Sem textos explicativos à mostra (09/12/2026, pedido do Adão): o que o modal e cada filtro fazem fica nos balões do título e dos nomes. */}
          <DialogTitle descricao="Recorta os números do Painel de Bordo. Os filtros valem nas abas Resultados e Operação e ficam guardados neste navegador; com eles, a Comparação some.">
            Filtrar Resultados
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {campos.map((c) => (
            <div key={c.lista} className="space-y-1.5">
              <Label htmlFor={`filtro-${c.lista}`} descricao={c.descricao}>
                {c.rotulo}
              </Label>
              <div className="flex items-center gap-2">
                <button
                  id={`filtro-${c.lista}`}
                  type="button"
                  disabled={!o}
                  onClick={() => setEscolhendo(c.lista)}
                  className="flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-sm border border-gray-300 bg-white px-3 text-left text-sm text-gray-900 hover:bg-gray-50 disabled:bg-gray-50 disabled:text-gray-500"
                >
                  <span className="truncate">{o ? c.texto : "Carregando…"}</span>
                  <ListChecks className="size-4 shrink-0 text-gray-500" />
                </button>
                {f[c.lista].length ? (
                  <Button type="button" variant="outline" size="icon" className="size-9 rounded-sm" title={`Tirar o filtro de ${c.rotulo}`} aria-label={`Tirar o filtro de ${c.rotulo}`} onClick={() => setF({ ...f, [c.lista]: [] })}>
                    <X className="size-4" />
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
          <fieldset className="space-y-1.5">
            <legend
              data-balao="Recorta só os desligamentos, pelos meses completos da admissão ao desligamento. Vazio, sem limite."
              className="cursor-help text-sm font-medium text-gray-900"
            >
              Tempo de Empresa (meses)
            </legend>
            {/* Os dois campos na metade esquerda do modal, cada um numa de quatro colunas (09/12/2026, pedido do Adão). */}
            <div className="grid grid-cols-4 gap-4">
              <div className="space-y-1">
                <Label htmlFor="filtro-tempo-minimo" className="text-xs text-gray-600">
                  Mínimo
                </Label>
                <Input id="filtro-tempo-minimo" inputMode="numeric" maxLength={4} value={minimo} onChange={(e) => setMinimo(e.target.value.replace(/\D/g, ""))} className="rounded-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="filtro-tempo-maximo" className="text-xs text-gray-600">
                  Máximo
                </Label>
                <Input id="filtro-tempo-maximo" inputMode="numeric" maxLength={4} value={maximo} onChange={(e) => setMaximo(e.target.value.replace(/\D/g, ""))} className="rounded-sm" />
              </div>
            </div>
            {tempoInvalido ? <p className="text-sm text-red-700">O mínimo passa do máximo.</p> : null}
          </fieldset>
          {opcoes.isError ? <p className="text-sm text-red-700">Não foi possível carregar as listas dos filtros.</p> : null}
        </div>
        <DialogFooter className="sm:justify-between">
          <Button
            type="button"
            variant="outline"
            className="rounded-sm"
            disabled={limpo}
            onClick={() => {
              setF(SEM_FILTROS);
              setMinimo("");
              setMaximo("");
            }}
          >
            Limpar Filtros
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="button" className={botaoPrimario} disabled={tempoInvalido} onClick={() => onAplicar({ ...f, tempoMinimo, tempoMaximo })}>
              Aplicar
            </Button>
          </div>
        </DialogFooter>
        {escolhendo && o ? (
          <ModalDaLista lista={escolhendo} opcoes={o} marcados={f[escolhendo]} onConfirmar={(ids) => setF({ ...f, [escolhendo]: ids })} onFechar={() => setEscolhendo(null)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** As colunas e o título de cada lista. */
function definicaoDaLista(lista: Lista, o: OpcoesDosFiltros) {
  const inativo = (ativo: boolean) => (ativo ? "Sim" : "Não");
  if (lista === "unidades")
    return {
      titulo: "Unidades",
      nome: ["unidade", "unidades"] as const,
      feminino: true,
      itens: o.unidades as Array<Unidade | Centro | Classificacao>,
      colunas: [
        { chave: "codigo", rotulo: "Código", valor: (u) => (u as Unidade).codigo, tipo: "numero", classe: "w-24" },
        { chave: "nome", rotulo: "Unidade", valor: (u) => (u as Unidade).nome },
      ] as Coluna<Unidade | Centro | Classificacao>[],
    };
  if (lista === "centros")
    return {
      titulo: "Centros de Custo",
      nome: ["centro de custo", "centros de custo"] as const,
      feminino: false,
      itens: o.centros as Array<Unidade | Centro | Classificacao>,
      colunas: [
        { chave: "codigo", rotulo: "Código", valor: (c) => (c as Centro).codigo },
        { chave: "nome", rotulo: "Centro de Custo", valor: (c) => (c as Centro).nome },
        { chave: "unidade", rotulo: "Unidade", valor: (c) => (c as Centro).unidade },
        { chave: "ativo", rotulo: "Ativo", valor: (c) => inativo((c as Centro).ativo) },
      ] as Coluna<Unidade | Centro | Classificacao>[],
    };
  return {
    titulo: "Classificações",
    nome: ["classificação", "classificações"] as const,
    feminino: true,
    itens: o.classificacoes as Array<Unidade | Centro | Classificacao>,
    colunas: [
      { chave: "nome", rotulo: "Classificação", valor: (c) => (c as Classificacao).nome },
      { chave: "tipoMovimentacao", rotulo: "Tipo de Movimentação", valor: (c) => (c as Classificacao).tipoMovimentacao },
      { chave: "ativo", rotulo: "Ativa", valor: (c) => inativo((c as Classificacao).ativo) },
    ] as Coluna<Unidade | Centro | Classificacao>[],
  };
}

/**
 * O modal de uma lista do filtro: a tabela com os filtros nos rótulos e as caixas de marcar (a da linha ou a linha; a do rótulo marca
 * ou desmarca todas as da tabela, com os filtros). Nenhuma marcada: todas valem.
 */
function ModalDaLista({ lista, opcoes, marcados, onConfirmar, onFechar }: { lista: Lista; opcoes: OpcoesDosFiltros; marcados: string[]; onConfirmar: (ids: string[]) => void; onFechar: () => void }) {
  const d = useMemo(() => definicaoDaLista(lista, opcoes), [lista, opcoes]);
  const colunas = useMemo<Coluna<Unidade | Centro | Classificacao>[]>(() => [{ chave: "marcar", rotulo: "", semFiltro: true, classe: "w-10" }, ...d.colunas], [d]);
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set(marcados));
  const tabela = useTabelaFiltravel(d.itens, colunas);
  const todasMarcadas = tabela.filtradas.length > 0 && tabela.filtradas.every((x) => marcadas.has(x.id));
  const alternar = (id: string) =>
    setMarcadas((atual) => {
      const nova = new Set(atual);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });
  const alternarTodas = () =>
    setMarcadas((atual) => {
      const nova = new Set(atual);
      for (const x of tabela.filtradas) {
        if (todasMarcadas) nova.delete(x.id);
        else nova.add(x.id);
      }
      return nova;
    });
  const [um, varios] = d.nome;
  const fem = d.feminino;
  const os = fem ? "as" : "os";
  const todosOs = fem ? "todas as" : "todos os";
  return (
    <Dialog open onOpenChange={(a) => (!a ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] w-[min(56rem,calc(100%_-_2rem))] max-w-none flex-col overflow-hidden rounded-sm sm:max-w-none">
        <DialogHeader>
          <DialogTitle
            descricao={`Marque ${os} ${varios} do filtro, pela caixa ou pela linha, e clique em Confirmar; a caixa do rótulo marca ${todosOs} da tabela, com os filtros dos rótulos. ${fem ? "Sem nenhuma marcada, valem todas." : "Sem nenhum marcado, valem todos."}`}
          >
            {d.titulo}
          </DialogTitle>
        </DialogHeader>
        <p className="shrink-0 text-right text-sm text-gray-700">
          {tabela.total.toLocaleString("pt-BR")} {plural(tabela.total, um, varios)}
          {tabela.total !== d.itens.length ? ` de ${d.itens.length.toLocaleString("pt-BR")}` : ""}
          {marcadas.size ? ` · ${marcadas.size.toLocaleString("pt-BR")} ${plural(marcadas.size, fem ? "marcada" : "marcado", fem ? "marcadas" : "marcados")}` : ""}
        </p>
        <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
          <table className="tabela-sig w-full border-collapse text-xs">
            {tabela.cabecalhoCom({
              marcar: (
                <input
                  type="checkbox"
                  aria-label={`Marcar ${todosOs} ${varios} da tabela`}
                  title={`Marcar ou desmarcar ${todosOs} ${varios} da tabela (com os filtros)`}
                  checked={todasMarcadas}
                  disabled={!tabela.filtradas.length}
                  onChange={alternarTodas}
                  className="size-4 accent-black"
                />
              ),
            })}
            <tbody>
              {tabela.visiveis.length === 0 ? (
                <SemResultado colunas={colunas.length} onLimpar={tabela.limpar} />
              ) : (
                tabela.visiveis.map((x) => (
                  <tr
                    key={x.id}
                    tabIndex={0}
                    onClick={() => alternar(x.id)}
                    onKeyDown={(e) => (e.key === "Enter" ? alternar(x.id) : undefined)}
                    className="cursor-pointer border-b border-gray-100 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
                  >
                    {colunas.map((col) =>
                      col.chave === "marcar" ? (
                        <td key={col.chave} className="w-10 px-3 py-1.5">
                          <input
                            type="checkbox"
                            aria-label={`Marcar ${String(d.colunas.find((c) => c.chave === "nome")?.valor?.(x) ?? "")}`}
                            checked={marcadas.has(x.id)}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => alternar(x.id)}
                            className="size-4 accent-black"
                          />
                        </td>
                      ) : (
                        <td key={col.chave} className={`px-3 py-1.5 ${col.tipo === "numero" ? "text-right" : ""}`}>
                          {col.valor?.(x) ?? <span className="text-gray-400">—</span>}
                        </td>
                      ),
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <DialogFooter className="shrink-0 sm:justify-between">
          <Button type="button" variant="outline" className="rounded-sm" disabled={!marcadas.size} onClick={() => setMarcadas(new Set())}>
            Desmarcar Tudo
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
              Cancelar
            </Button>
            <Button
              type="button"
              className={botaoPrimario}
              onClick={() => {
                // Na ordem da lista.
                onConfirmar(d.itens.filter((x) => marcadas.has(x.id)).map((x) => x.id));
                onFechar();
              }}
            >
              Confirmar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
