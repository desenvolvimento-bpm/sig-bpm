"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Popover } from "@base-ui/react/popover";
import { ArrowLeftRight, ChartArea, ChartColumn, ChartPie, Check, ChevronDown, Gauge, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lerNumero } from "@/lib/numero";
import { nomeDaVisao } from "@/lib/nomesDasUnidades";
import { useNomesDasUnidades } from "@/hooks/useNomesDasUnidades";

import { botaoPrimario, classeSelect, Erro, OpcaoEmLinha } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { EditorFormula } from "@/app/cadastros-gerais/components/EditorFormula";
import type { Cores } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { Quadradinho } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";

import type {
  CorDaFaixa,
  DadosDoGrafico,
  FonteDoGrafico,
  FormatoDoGrafico,
  ItemDoGrafico,
  OpcoesDeGrafico,
  PeriodoDoGrafico,
  TipoDeGrafico,
} from "../services/relatoriosExecutivosService";
import {
  COR_DOS_OUTROS,
  CORES_DAS_SERIES,
  FONTES,
  FORMATO_PADRAO,
  formatador,
  formatoDaUnidade,
  MAXIMO_DE_CATEGORIAS,
  MAXIMO_DE_SERIES,
  naOrdem,
  nomeDoTipo,
  numeroDoExcel,
  opcoesDoTipo,
  tabelaDoExcel,
  TIPOS_DE_GRAFICO,
  transpostos,
  valorEMeta,
} from "./graficos";
import { escalaDoAtingimento, mostrarDoAtingimento, QuadroDoGrafico, useTabelaDoGrafico, type BlocoDeGrafico } from "./GraficoDoSlide";
import { useProcesso } from "./processo";
import { COR_PADRAO, CORES_DA_FONTE } from "./TextoRico";

/**
 * Os modais dos Gráficos dos slides (14/12/2026, pedido do Adão): o de escolher o tipo, com os ícones grandes (Adicionar pelo Ctrl+V
 * de uma tabela do Excel e Alterar Gráfico), o Editar Dados (as séries do SIG, montadas como a Metodologia, as fontes e o período; ou
 * a tabela digitada ou colada) e o Editar Gráfico (o título, os rótulos, a legenda, o formato dos números e as opções de cada tipo),
 * os dois com a prévia do gráfico.
 */

/* ------------------------------------------------------------------ Os ícones */

/** O ícone do Radar (sem um pronto na biblioteca): o hexágono da escala e o polígono da série, no traço dos demais. */
function IconeRadar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <polygon points="12,2 20.66,7 20.66,17 12,22 3.34,17 3.34,7" />
      <polygon points="12,7 16.5,10.2 14.8,15.6 12,16.6 8,14 8.6,9.6" />
    </svg>
  );
}
const ICONES: Record<TipoDeGrafico, React.ComponentType<{ className?: string }>> = {
  BARRAS: ChartColumn,
  AREA: ChartArea,
  RADAR: IconeRadar,
  PIZZA: ChartPie,
  ATINGIMENTO: Gauge,
};
export function IconeDoGrafico({ tipo, className }: { tipo: TipoDeGrafico; className?: string }) {
  const I = ICONES[tipo];
  return <I className={className} />;
}

/* ------------------------------------------------------------------ Os tipos, com os ícones grandes */

/**
 * O modal dos tipos de gráfico: os cinco tipos em ícones grandes, com o nome e o que cada um mostra; o clique escolhe. `atual`, o tipo
 * do gráfico (Alterar Gráfico); `desabilitados`, os que não servem aos dados (com o motivo); `antes` e `rodape`, o que o modal mostra a
 * mais (a tabela colada; o Colar Como Texto ou Imagem).
 */
export function TiposDeGraficoDialog({
  titulo,
  descricao,
  atual,
  desabilitados = {},
  antes,
  rodape,
  onEscolher,
  onFechar,
}: {
  titulo: string;
  descricao: string;
  atual?: TipoDeGrafico;
  desabilitados?: Partial<Record<TipoDeGrafico, string>>;
  antes?: React.ReactNode;
  rodape?: React.ReactNode;
  onEscolher: (t: TipoDeGrafico) => void;
  onFechar: () => void;
}) {
  return (
    <Dialog open onOpenChange={(a) => (!a ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle descricao={descricao}>{titulo}</DialogTitle>
        </DialogHeader>
        {antes}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {TIPOS_DE_GRAFICO.map((t) => {
            const motivo = desabilitados[t.tipo];
            return (
              <button
                key={t.tipo}
                type="button"
                disabled={!!motivo}
                aria-pressed={atual === t.tipo}
                title={motivo ?? t.detalhe}
                onClick={() => onEscolher(t.tipo)}
                className={`flex flex-col items-center gap-2 rounded-sm border px-2 py-4 text-sm font-semibold text-gray-900 hover:border-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:bg-transparent ${atual === t.tipo ? "border-gray-900 bg-gray-50" : "border-gray-200"}`}
              >
                <IconeDoGrafico tipo={t.tipo} className="size-14 text-gray-800" />
                <span className="inline-flex items-center gap-1">
                  {atual === t.tipo ? <Check className="size-4" aria-label="Tipo atual" /> : null}
                  {t.nome}
                </span>
                {/* O que o tipo mostra fica no balão do botão; o motivo de um tipo indisponível continua visível. */}
                {motivo ? <span className="text-center text-xs font-normal text-gray-600">{motivo}</span> : null}
              </button>
            );
          })}
        </div>
        <DialogFooter className="items-center">
          {rodape}
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Os tipos que não servem a uma tabela: o Radar, com menos de três categorias. */
export function tiposSemDados(categorias: number): Partial<Record<TipoDeGrafico, string>> {
  return categorias < 3 ? { RADAR: "O radar precisa de três ou mais categorias." } : {};
}

/** A tabela colada, em miniatura (o modal Colar como Gráfico): as primeiras linhas e colunas. */
export function MiniaturaDaTabela({ dados }: { dados: Extract<DadosDoGrafico, { origem: "COLADO" }> }) {
  const f = (v: number | null) => (v === null ? "" : v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
  const linhas = dados.categorias.slice(0, 6);
  const series = dados.series.slice(0, 6);
  return (
    <div className="max-h-48 overflow-auto rounded-sm border border-gray-200">
      <table className="w-full border-collapse text-xs text-gray-700">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            <th className="px-2 py-1 text-left font-bold text-gray-900" />
            {series.map((s, k) => (
              <th key={k} className="px-2 py-1 text-left font-bold text-gray-900">
                {s.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((c, i) => (
            <tr key={i} className="border-b border-gray-100">
              <td className="px-2 py-1 font-semibold text-gray-900">{c}</td>
              {series.map((s, k) => (
                <td key={k} className="px-2 py-1">
                  {f(s.valores[i] ?? null)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {dados.categorias.length > linhas.length || dados.series.length > series.length ? (
        <p className="px-2 py-1 text-xs text-gray-500">
          … {dados.categorias.length} categorias e {dados.series.length} séries.
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ A cor de uma série */

/** A cor da ordem (a de quando não se escolhe nenhuma) da k-ésima série ou categoria. */
const corDaOrdem = (k: number) => CORES_DAS_SERIES[k] ?? COR_DOS_OUTROS;

/**
 * O ícone de cor de uma série, de uma linha ou de uma coluna (14/12/2026, pedido do Adão): o quadradinho na cor de agora e a seta,
 * que abrem a paleta de cores padrão (a das cores do texto). Padrão volta à cor da ordem (`automatica`).
 */
function CorDaSerie({
  cor,
  automatica,
  rotulo,
  onEscolher,
}: {
  cor: string | null | undefined;
  automatica: string;
  rotulo: string;
  onEscolher: (cor: string | undefined) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-sm px-1 text-gray-600 hover:bg-gray-100"
            title={`Cor: ${rotulo}`}
            aria-label={`Cor: ${rotulo}`}
          >
            <Quadradinho cor={cor || automatica} />
            <ChevronDown className="size-3" />
          </button>
        }
      />
      <DropdownMenuContent align="start" className="w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">Cor</DropdownMenuLabel>
          {CORES_DA_FONTE.map((c) => {
            const padrao = c.cor === COR_PADRAO;
            const marcada = padrao ? !cor : cor?.toLowerCase() === c.cor.toLowerCase();
            return (
              <DropdownMenuItem key={c.cor} className={marcada ? "font-bold" : ""} onClick={() => onEscolher(padrao ? undefined : c.cor)}>
                <Quadradinho cor={padrao ? automatica : c.cor} />
                {c.nome}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ------------------------------------------------------------------ Os percentuais: a Abertura da Rosca e a Espessura da Fatia */

/**
 * A barra de um percentual com o campo digitável ao lado (14/12/2026, pedido do Adão: no lugar do texto "60% do diâmetro"), sem casas
 * decimais, entre o mínimo e o máximo: a barra anda de 5 em 5, e o campo aceita qualquer inteiro (fora dos limites, volta ao limite
 * ao sair do campo).
 */
function BarraDePercentual({ id, rotulo, valor, min = 0, max, onMudar }: { id: string; rotulo: string; valor: number; min?: number; max: number; onMudar: (v: number) => void }) {
  const [texto, setTexto] = useState(String(valor));
  const [visto, setVisto] = useState(valor);
  if (valor !== visto) {
    setVisto(valor);
    setTexto(String(valor));
  }
  const limitar = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  return (
    <div className="flex items-center gap-3">
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={5}
        value={valor}
        onChange={(e) => onMudar(Number(e.target.value))}
        aria-label={rotulo}
        className="min-w-0 flex-1 accent-black"
      />
      <div className="flex shrink-0 items-center gap-1">
        <Input
          value={texto}
          inputMode="numeric"
          aria-label={`${rotulo} (%)`}
          onChange={(e) => {
            const t = e.target.value.replace(/\D/g, "").slice(0, 3);
            setTexto(t);
            const n = Number(t);
            if (t !== "" && n >= min && n <= max) onMudar(n);
          }}
          onBlur={() => {
            const n = texto === "" ? valor : limitar(Number(texto));
            setTexto(String(n));
            if (n !== valor) onMudar(n);
          }}
          className="h-8 w-16 rounded-sm"
        />
        <span className="text-sm text-gray-700">%</span>
      </div>
    </div>
  );
}

/** O ícone da Espessura da Fatia: um arco grosso dentro do contorno da rosca. */
function IconeDaEspessura({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" className={className} aria-hidden>
      <circle cx={12} cy={12} r={9} strokeWidth={1.5} />
      <path d="M12 6.5 A5.5 5.5 0 0 1 17.5 12" strokeWidth={4} />
    </svg>
  );
}

/**
 * O botão Espessura da Fatia (14/12/2026, pedido do Adão), depois do botão da cor, nas fatias da pizza: o percentual de agora, que abre
 * a barra de 0 a 100% — a largura da fatia sobre a espessura da pizza (ou da rosca, depois da abertura), centralizada no meio dela.
 * 100% (o padrão) sai do bloco.
 */
function EspessuraDaFatia({ valor, rotulo, onMudar }: { valor: number | null | undefined; rotulo: string; onMudar: (v: number | undefined) => void }) {
  const atual = valor ?? 100;
  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <button
            type="button"
            className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-sm px-1 text-xs text-gray-700 hover:bg-gray-100"
            title={`Espessura da Fatia: ${rotulo}`}
            aria-label={`Espessura da Fatia: ${rotulo} (${atual}%)`}
          >
            <IconeDaEspessura className="size-4" />
            <span className="w-8 text-left">{atual}%</span>
            <ChevronDown className="size-3" />
          </button>
        }
      />
      <Popover.Portal>
        <Popover.Positioner sideOffset={4} align="start" className="isolate z-50">
          <Popover.Popup className="w-72 rounded-sm border border-gray-200 bg-white p-3 shadow-md outline-none">
            <p
              data-balao="A largura da fatia na espessura da pizza ou da rosca, centralizada no meio dela; com 0%, uma linha."
              className="mb-2 cursor-help text-xs font-bold text-gray-900"
            >
              Espessura da Fatia
            </p>
            <BarraDePercentual id={`espessura-${rotulo}`} rotulo="Espessura da Fatia" valor={atual} max={100} onMudar={(v) => onMudar(v === 100 ? undefined : v)} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/* ------------------------------------------------------------------ Editar Dados */

const PEDACOS = /\[[^\]]*\]|\d+(?:[.,]\d+)?|[-+*/()]/g;
const OPERADORES: Record<string, string> = { "*": "×", "/": "÷", "-": "−" };

/** O formato de início pelo primeiro item da primeira série: o indicador, pela unidade dele; a linha da DRE, em R$ mil. */
function formatoDoPrimeiroItem(itens: ItemDoGrafico[], unidades: Record<string, string>): FormatoDoGrafico {
  const primeiro = itens.map((i) => i.formula.match(/\[[^\]]*\]/)?.[0]).find(Boolean);
  if (!primeiro) return FORMATO_PADRAO;
  const [tipo, nome] = primeiro.slice(1, -1).split("|");
  return tipo === "INDICADOR" ? formatoDaUnidade(unidades[nome] ?? "") : FORMATO_PADRAO;
}

/** A tabela digitada: os textos das células, como na tela (no percentual, em %). */
type TabelaEmEdicao = {
  categorias: string[];
  coresDasLinhas: Array<string | null>;
  espessurasDasLinhas: Array<number | null>;
  series: Array<{ nome: string; celulas: string[]; cor?: string }>;
};
const doisDecimais = (v: number) =>
  v.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const textoDaCelula = (v: number | null, percentual: boolean) => (v === null ? "" : percentual ? `${doisDecimais(v * 100)}%` : doisDecimais(v));
/** O valor de uma célula: vazia, null; no percentual sem o %, o número já é o percentual (12,5 = 12,5%); undefined, inválido. */
function valorDaCelula(t: string, percentual: boolean): number | null | undefined {
  const v = numeroDoExcel(t);
  if (v === undefined || v === null) return v;
  return percentual && !t.trim().endsWith("%") ? v / 100 : v;
}
const emEdicao = (d: Extract<DadosDoGrafico, { origem: "COLADO" }>, percentual: boolean): TabelaEmEdicao => ({
  categorias: [...d.categorias],
  coresDasLinhas: d.categorias.map((_, k) => d.coresDasCategorias?.[k] ?? null),
  espessurasDasLinhas: d.categorias.map((_, k) => d.espessurasDasCategorias?.[k] ?? null),
  series: d.series.map((s) => ({
    nome: s.nome,
    celulas: d.categorias.map((_, c) => textoDaCelula(s.valores[c] ?? null, percentual)),
    ...(s.cor ? { cor: s.cor } : {}),
  })),
});

export type DadosAplicados = {
  dados: DadosDoGrafico;
  formato: FormatoDoGrafico;
};

/**
 * O Editar Dados (e o Adicionar Gráfico): de onde vêm os valores — os Dados do SIG ou uma Tabela (digitada ou colada do Excel) — e,
 * embaixo, a prévia do gráfico. Nos Dados do SIG: as fontes (o Realizado, de Resultados Empresariais, e os cenários marcados), o
 * período (os meses, o mês ou o acumulado; nos meses, até dezembro para os cenários) e as séries, cada uma com o nome e a fórmula,
 * montada como a Metodologia dos indicadores (as linhas da DRE por unidade e os indicadores do Painel de Bordo, com os operadores e os
 * números). `formato`: o do gráfico (no gráfico novo, nenhum: o de início vem do primeiro item ou da tabela).
 */
export function DadosDoGraficoDialog({
  relatorioId,
  titulo,
  tipo,
  inicial,
  formato,
  opcoes,
  cores,
  botao,
  onAplicar,
  onFechar,
}: {
  relatorioId: string;
  titulo: string;
  tipo: TipoDeGrafico;
  inicial?: DadosDoGrafico;
  formato?: FormatoDoGrafico;
  opcoes?: OpcoesDeGrafico;
  cores: Cores;
  botao: string;
  onAplicar: (r: DadosAplicados) => void;
  onFechar: () => void;
}) {
  useNomesDasUnidades();
  const { rota, servico } = useProcesso();
  const [origem, setOrigem] = useState<"SIG" | "COLADO">(inicial?.origem ?? "SIG");
  const sigInicial = inicial?.origem === "SIG" ? inicial : null;
  const [fontes, setFontes] = useState<FonteDoGrafico[]>(sigInicial?.fontes ?? (tipo === "PIZZA" ? ["REALIZADO"] : ["REALIZADO", "ORCAMENTO_EMPRESARIAL"]));
  const [periodo, setPeriodo] = useState<PeriodoDoGrafico>(sigInicial?.periodo ?? (tipo === "ATINGIMENTO" || tipo === "PIZZA" || tipo === "RADAR" ? "ACUMULADO" : "MESES"));
  const [exercicioInteiro, setExercicioInteiro] = useState(!!sigInicial?.exercicioInteiro);
  const [itens, setItens] = useState<ItemDoGrafico[]>(sigInicial?.itens ?? [{ nome: "", formula: "" }]);
  const [editando, setEditando] = useState<number | null>(sigInicial ? null : 0);
  const percentual = (formato ?? FORMATO_PADRAO).tipo === "PERCENTUAL";
  const [tabela, setTabela] = useState<TabelaEmEdicao>(() =>
    inicial?.origem === "COLADO"
      ? emEdicao(inicial, percentual)
      : {
          categorias: ["Categoria 1", "Categoria 2", "Categoria 3"],
          coresDasLinhas: [null, null, null],
          espessurasDasLinhas: [null, null, null],
          series: [{ nome: "Série 1", celulas: ["", "", ""] }],
        },
  );
  // As linhas e as colunas marcadas para o Apagar Selecionados (14/12/2026, no lugar do "X" de cada uma).
  const [marcadas, setMarcadas] = useState<{
    linhas: number[];
    colunas: number[];
  }>({ linhas: [], colunas: [] });
  const alternarMarcada = (lado: "linhas" | "colunas", k: number) =>
    setMarcadas((m) => ({
      ...m,
      [lado]: m[lado].includes(k) ? m[lado].filter((x) => x !== k) : [...m[lado], k],
    }));
  const mudarTabela = (t: TabelaEmEdicao) => {
    setTabela(t);
    setMarcadas({ linhas: [], colunas: [] });
  };
  const opcoesDoMontador = useQuery({
    queryKey: [rota, "grafico-opcoes", relatorioId],
    queryFn: () => servico.opcoesDoGrafico(relatorioId),
    staleTime: 10 * 60_000,
  });
  // As fontes com o cenário marcado de cada uma, o exercício e o mês do documento (o pedido sem séries).
  const dasFontes = useQuery({
    queryKey: [rota, "grafico-fontes", relatorioId],
    queryFn: () => servico.grafico(relatorioId, { formulas: [], fontes: [] }),
    staleTime: 5 * 60_000,
  });
  const rotulos = useMemo(() => new Map((opcoesDoMontador.data?.opcoes ?? []).map((o) => [o.valor, o.rotulo])), [opcoesDoMontador.data]);
  // O nome do item sem o grupo e sem o "(total)" das linhas de total.
  const curto = (r: string | undefined) =>
    r
      ?.split(" › ")
      .at(-1)
      ?.replace(/ \(total\)$/, "") ?? "";
  /** A fórmula por extenso: as linhas da DRE com a unidade, os indicadores pelo nome e os operadores. */
  const porExtenso = (formula: string) =>
    (formula.match(PEDACOS) ?? [])
      .map((p) => {
        if (!p.startsWith("[")) return OPERADORES[p] ?? p.replace(".", ",");
        const partes = p.slice(1, -1).split("|");
        if (partes[0] === "DRE") return `${curto(rotulos.get(`DRE|${partes[2]}`)) || partes[2]} (${nomeDaVisao(partes[1])})`;
        return partes[1] ?? p;
      })
      .join(" ");
  /** O nome da série de início: o do primeiro item da fórmula (a linha da DRE com a unidade, fora do Consolidado). */
  const nomeDoPrimeiroItem = (formula: string) => {
    const p = formula.match(/\[[^\]]*\]/)?.[0];
    if (!p) return "";
    const partes = p.slice(1, -1).split("|");
    if (partes[0] === "DRE") return `${curto(rotulos.get(`DRE|${partes[2]}`)) || partes[2]}${partes[1] === "0" ? "" : ` (${nomeDaVisao(partes[1])})`}`;
    return partes[1] ?? "";
  };
  const mudarItem = (k: number, m: Partial<ItemDoGrafico>) =>
    setItens((l) =>
      l.map((it, j) => {
        if (j !== k) return it;
        const novo = { ...it, ...m };
        // A série sem nome ganha o do primeiro item inserido.
        if (m.formula !== undefined && !it.nome.trim()) novo.nome = nomeDoPrimeiroItem(m.formula).slice(0, 80);
        return novo;
      }),
    );
  const fontesDisponiveis = dasFontes.data?.fontes ?? [];
  const mesDoDocumento = dasFontes.data ? `${dasFontes.data.meses[dasFontes.data.ate - 1]}/${dasFontes.data.ano}` : "";
  const alternarFonte = (f: FonteDoGrafico) => setFontes((l) => naOrdem(l.includes(f) ? l.filter((x) => x !== f) : [...l, f]));

  // Os dados como ficam e o que falta para aplicar.
  const prontos = itens.filter((i) => i.formula.trim());
  const dadosDoSig: DadosDoGrafico = {
    origem: "SIG",
    itens: prontos.map((i, k) => ({
      nome: i.nome.trim().slice(0, 80) || `Série ${k + 1}`,
      formula: i.formula,
      ...(i.cor ? { cor: i.cor } : {}),
    })),
    fontes: naOrdem(fontes),
    periodo,
    ...(periodo === "MESES" && exercicioInteiro ? { exercicioInteiro: true } : {}),
  };
  const celulasInvalidas = new Set(tabela.series.flatMap((s, k) => s.celulas.flatMap((c, i) => (valorDaCelula(c, percentual) === undefined ? [`${k}|${i}`] : []))));
  const dadosColados: Extract<DadosDoGrafico, { origem: "COLADO" }> = {
    origem: "COLADO",
    categorias: tabela.categorias.map((c, i) => c.trim().slice(0, 80) || String(i + 1)),
    ...(tabela.coresDasLinhas.some(Boolean) ? { coresDasCategorias: tabela.coresDasLinhas } : {}),
    ...(tabela.espessurasDasLinhas.some((e) => e !== null) ? { espessurasDasCategorias: tabela.espessurasDasLinhas } : {}),
    series: tabela.series.map((s, k) => ({
      nome: s.nome.trim().slice(0, 80) || `Série ${k + 1}`,
      valores: s.celulas.map((c) => valorDaCelula(c, percentual) ?? null),
      ...(s.cor ? { cor: s.cor } : {}),
    })),
  };
  const series = periodo === "MESES" ? prontos.length * fontes.length : fontes.length;
  const falta =
    origem === "SIG"
      ? !fontes.length
        ? "Marque uma ou mais fontes em Valores De."
        : !prontos.length
          ? "Monte a fórmula de uma ou mais séries."
          : periodo === "MESES" && tipo !== "PIZZA" && series > 6
            ? `Nos Meses, o gráfico tem até 6 séries (as séries × as fontes): agora são ${series}.`
            : null
      : celulasInvalidas.size
        ? "Corrija as células em vermelho: só números (como 1.234,56, 12,5% ou −300)."
        : !dadosColados.series.some((s) => s.valores.some((v) => v !== null))
          ? "Digite ou cole os valores da tabela."
          : null;
  const dados = origem === "SIG" ? dadosDoSig : dadosColados;
  const formatoFinal =
    formato ??
    (origem === "SIG"
      ? formatoDoPrimeiroItem(prontos, opcoesDoMontador.data?.unidades ?? {})
      : {
          tipo: "NUMERO" as const,
          casas: 2 as const,
          escala: "UNIDADE" as const,
        });
  const previa = useTabelaDoGrafico(relatorioId, tipo, falta ? { origem: "COLADO", categorias: [], series: [] } : dados);
  const opcoesDaPrevia = opcoes ?? opcoesDoTipo(tipo);

  // A tabela digitada: mudar, incluir e excluir linhas e colunas; o Ctrl+V de uma tabela do Excel troca tudo.
  const mudarCelula = (k: number, i: number, t: string) =>
    setTabela((x) => ({
      ...x,
      series: x.series.map((s, j) => (j === k ? { ...s, celulas: s.celulas.map((c, q) => (q === i ? t : c)) } : s)),
    }));
  const formatarCelula = (k: number, i: number) => {
    const v = valorDaCelula(tabela.series[k].celulas[i], percentual);
    if (v !== undefined && v !== null) mudarCelula(k, i, textoDaCelula(v, percentual));
  };
  const colarNaTabela = (e: React.ClipboardEvent) => {
    const t = tabelaDoExcel(e.clipboardData.getData("text/plain"));
    if (!t) return;
    e.preventDefault();
    mudarTabela(emEdicao(t, percentual));
  };
  const trocarLinhasEColunas = () => mudarTabela(emEdicao(transpostos(dadosColados), percentual));
  // Apagar Selecionados: as linhas e as colunas marcadas (a tabela fica com uma linha e uma coluna, no mínimo).
  const temMarcadas = marcadas.linhas.length + marcadas.colunas.length > 0;
  const apagaTudo = marcadas.linhas.length >= tabela.categorias.length || marcadas.colunas.length >= tabela.series.length;
  const apagarSelecionados = () => {
    const fica = (k: number, lado: number[]) => !lado.includes(k);
    mudarTabela({
      categorias: tabela.categorias.filter((_, i) => fica(i, marcadas.linhas)),
      coresDasLinhas: tabela.coresDasLinhas.filter((_, i) => fica(i, marcadas.linhas)),
      espessurasDasLinhas: tabela.espessurasDasLinhas.filter((_, i) => fica(i, marcadas.linhas)),
      series: tabela.series
        .filter((_, k) => fica(k, marcadas.colunas))
        .map((x) => ({
          ...x,
          celulas: x.celulas.filter((_, i) => fica(i, marcadas.linhas)),
        })),
    });
  };

  return (
    <Dialog open onOpenChange={(a) => (!a ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="max-h-[92vh] overflow-x-hidden overflow-y-auto rounded-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle descricao="Os dados do gráfico: os valores do SIG, no Realizado e nos cenários marcados, ou uma tabela digitada ou colada do Excel. A Prévia mostra o gráfico como fica.">
            {titulo}
          </DialogTitle>
          {/* O tipo do gráfico, quando o título não o traz (o Editar Dados). */}
          {titulo.includes(nomeDoTipo(tipo)) ? null : <DialogDescription>{nomeDoTipo(tipo)}</DialogDescription>}
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm leading-none font-medium">Origem dos Dados</legend>
          <OpcaoEmLinha
            nome="origem-do-grafico"
            marcada={origem === "SIG"}
            onMarcar={() => setOrigem("SIG")}
            rotulo="Dados do SIG"
            detalhe="As linhas da DRE e os indicadores, no Realizado e nos cenários marcados."
          />
          <OpcaoEmLinha
            nome="origem-do-grafico"
            marcada={origem === "COLADO"}
            onMarcar={() => setOrigem("COLADO")}
            rotulo="Tabela"
            detalhe="Os valores digitados ou colados do Excel (Ctrl+V sobre a tabela)."
          />
        </fieldset>
        {origem === "SIG" ? (
          <>
            <fieldset className="space-y-1.5">
              <legend className="mb-1.5 text-sm leading-none font-medium">Valores De</legend>
              {FONTES.map((f) => {
                const d = fontesDisponiveis.find((x) => x.fonte === f.fonte);
                const marcada = fontes.includes(f.fonte);
                const semCenario = !!d && d.cenario === null;
                return (
                  <label
                    key={f.fonte}
                    className={`flex items-center gap-3 rounded-sm border px-3 py-2 text-sm ${marcada ? "border-gray-900 bg-gray-50" : "border-gray-200"} ${semCenario && !marcada ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-gray-50"}`}
                  >
                    <input type="checkbox" className="accent-black" checked={marcada} disabled={semCenario && !marcada} onChange={() => alternarFonte(f.fonte)} />
                    <span aria-hidden className="size-3 shrink-0 rounded-[2px]" style={{ background: f.cor }} />
                    <span className="w-28 shrink-0 font-medium text-gray-900">{f.rotulo}</span>
                    <span className="min-w-0 text-gray-600">
                      {f.fonte === "REALIZADO"
                        ? `Resultados Empresariais: as competências fechadas${mesDoDocumento ? `, até ${mesDoDocumento}` : ""}.`
                        : d
                          ? (d.cenario ?? "Nenhum cenário está com esta marcação.")
                          : "…"}
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <fieldset className="space-y-1.5">
              <legend className="mb-1.5 text-sm leading-none font-medium">Período</legend>
              {tipo !== "ATINGIMENTO" ? (
                <OpcaoEmLinha
                  nome="periodo-do-grafico"
                  marcada={periodo === "MESES"}
                  onMarcar={() => setPeriodo("MESES")}
                  rotulo="Meses"
                  detalhe={`Cada mês, de janeiro${mesDoDocumento ? ` a ${mesDoDocumento}` : " ao mês do documento"}; as séries, cada uma em cada fonte.`}
                />
              ) : null}
              {periodo === "MESES" && tipo !== "ATINGIMENTO" ? (
                <label className="ml-9 flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" className="accent-black" checked={exercicioInteiro} onChange={(e) => setExercicioInteiro(e.target.checked)} />
                  <span data-balao="Os cenários vão até o fim do exercício; o Realizado, até o mês do documento." className="cursor-help">
                    Até Dezembro
                  </span>
                </label>
              ) : null}
              <OpcaoEmLinha
                nome="periodo-do-grafico"
                marcada={periodo === "MES"}
                onMarcar={() => setPeriodo("MES")}
                rotulo="Mês"
                detalhe={`Só o mês do documento${mesDoDocumento ? ` (${mesDoDocumento})` : ""}; as categorias são as séries, e as cores, as fontes.`}
              />
              <OpcaoEmLinha
                nome="periodo-do-grafico"
                marcada={periodo === "ACUMULADO"}
                onMarcar={() => setPeriodo("ACUMULADO")}
                rotulo="Acumulado"
                detalhe={`De janeiro${mesDoDocumento ? ` a ${mesDoDocumento}` : " ao mês do documento"}; as categorias são as séries, e as cores, as fontes.`}
              />
            </fieldset>
            <fieldset className="space-y-2">
              <legend
                data-balao={`Cada série tem o nome e a fórmula, montada com as linhas da DRE e os indicadores; o lápis abre a fórmula.${
                  tipo === "ATINGIMENTO"
                    ? " O Atingimento usa a primeira série: o valor na primeira fonte marcada e, para comparar, o da segunda (a meta)."
                    : tipo === "PIZZA" && periodo === "MESES"
                      ? " Nos Meses, a pizza mostra a primeira série na primeira fonte: a participação de cada mês."
                      : ""
                }`}
                className="mb-1.5 cursor-help text-sm leading-none font-medium"
              >
                Séries
              </legend>
              {opcoesDoMontador.isError ? <Erro erro="Não foi possível carregar as linhas da DRE e os indicadores." /> : null}
              {itens.map((it, k) => (
                <div key={k} className={`rounded-sm border px-3 py-2 ${editando === k ? "border-gray-900" : "border-gray-200"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-6 shrink-0 text-sm font-bold text-gray-900">{k + 1}.</span>
                    <CorDaSerie
                      cor={it.cor}
                      automatica={corDaOrdem(k)}
                      rotulo={it.nome.trim() || `Série ${k + 1}`}
                      onEscolher={(cor) => setItens((l) => l.map((x, j) => (j === k ? { ...x, cor } : x)))}
                    />
                    {/* A Espessura da Fatia (14/12/2026): na pizza do Mês ou do Acumulado, em que cada série é uma fatia. */}
                    {tipo === "PIZZA" && periodo !== "MESES" ? (
                      <EspessuraDaFatia
                        valor={it.espessura}
                        rotulo={it.nome.trim() || `Série ${k + 1}`}
                        onMudar={(espessura) => setItens((l) => l.map((x, j) => (j === k ? { ...x, espessura } : x)))}
                      />
                    ) : null}
                    <Input
                      value={it.nome}
                      onChange={(e) => mudarItem(k, { nome: e.target.value })}
                      maxLength={80}
                      placeholder="Nome da série"
                      aria-label={`Nome da série ${k + 1}`}
                      className="h-9 w-64 rounded-sm"
                    />
                    <span className="min-w-0 flex-1 truncate text-xs text-gray-600" title={porExtenso(it.formula)}>
                      {it.formula ? porExtenso(it.formula) : "Sem fórmula"}
                    </span>
                    <button
                      type="button"
                      className="inline-flex size-8 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                      title={editando === k ? "Concluir a fórmula" : "Editar a fórmula"}
                      aria-label={editando === k ? "Concluir a fórmula" : "Editar a fórmula"}
                      onClick={() => setEditando(editando === k ? null : k)}
                    >
                      {editando === k ? <Check className="size-4" /> : <Pencil className="size-4" />}
                    </button>
                    <button
                      type="button"
                      className="inline-flex size-8 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-100 hover:text-red-700 disabled:opacity-40"
                      title="Excluir a série"
                      aria-label="Excluir a série"
                      disabled={itens.length <= 1}
                      onClick={() => {
                        setItens((l) => l.filter((_, j) => j !== k));
                        setEditando(null);
                      }}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  {editando === k ? (
                    <div className="mt-2">
                      {opcoesDoMontador.data ? (
                        <EditorFormula
                          valor={it.formula}
                          onMuda={(formula) => mudarItem(k, { formula })}
                          opcoes={opcoesDoMontador.data.opcoes}
                          nomesDosTipos={{
                            INDICADOR: "Indicador (Painel de Bordo)",
                          }}
                        />
                      ) : (
                        <div className="h-28 animate-pulse rounded-sm bg-gray-100" />
                      )}
                    </div>
                  ) : null}
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="rounded-sm"
                disabled={itens.length >= 12}
                onClick={() => {
                  setItens((l) => [...l, { nome: "", formula: "" }]);
                  setEditando(itens.length);
                }}
              >
                <Plus className="size-4" />
                Nova Série
              </Button>
            </fieldset>
          </>
        ) : (
          <fieldset className="space-y-2">
            <legend
              data-balao="As linhas são as categorias (as fatias da pizza), e as colunas, as séries. Marque linhas e colunas para apagá-las; o quadradinho de cada uma abre a paleta. O Ctrl+V de uma tabela do Excel sobre a tabela troca os dados."
              className="mb-1.5 cursor-help text-sm leading-none font-medium"
            >
              Tabela
            </legend>
            {/* Nova Linha e Nova Coluna à esquerda; Trocar Linhas e Colunas e, com algo marcado, Apagar Selecionados, à direita (14/12/2026). */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-sm"
                disabled={tabela.categorias.length >= MAXIMO_DE_CATEGORIAS}
                onClick={() =>
                  setTabela((x) => ({
                    categorias: [...x.categorias, `Categoria ${x.categorias.length + 1}`],
                    coresDasLinhas: [...x.coresDasLinhas, null],
                    espessurasDasLinhas: [...x.espessurasDasLinhas, null],
                    series: x.series.map((y) => ({
                      ...y,
                      celulas: [...y.celulas, ""],
                    })),
                  }))
                }
              >
                <Plus className="size-4" />
                Nova Linha
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-sm"
                disabled={tabela.series.length >= MAXIMO_DE_SERIES}
                onClick={() =>
                  setTabela((x) => ({
                    ...x,
                    series: [
                      ...x.series,
                      {
                        nome: `Série ${x.series.length + 1}`,
                        celulas: x.categorias.map(() => ""),
                      },
                    ],
                  }))
                }
              >
                <Plus className="size-4" />
                Nova Coluna
              </Button>
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <Button type="button" variant="outline" className="rounded-sm" onClick={trocarLinhasEColunas} title="As linhas viram as séries, e as colunas, as categorias">
                  <ArrowLeftRight className="size-4" />
                  Trocar Linhas e Colunas
                </Button>
                {temMarcadas ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-sm border-red-300 text-red-700 hover:bg-red-50"
                    disabled={apagaTudo}
                    title={apagaTudo ? "A tabela fica com uma linha e uma coluna, no mínimo: desmarque uma delas." : "Apaga as linhas e as colunas marcadas"}
                    onClick={apagarSelecionados}
                  >
                    <Trash2 className="size-4" />
                    Apagar Selecionados
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="max-h-80 overflow-auto rounded-sm border border-gray-200" onPaste={colarNaTabela}>
              <table className="border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-gray-200">
                    {/* Os nomes das colunas sobre os campos delas (14/12/2026): "Categoria" sobre o nome de cada linha. */}
                    <th className="px-1 py-1.5 text-xs font-bold text-gray-900">
                      <div className="flex justify-end">
                        <span className="w-40 px-3 text-left">Categoria</span>
                      </div>
                    </th>
                    {tabela.series.map((x, k) => (
                      <th key={k} className="px-1 py-1">
                        <div className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            className="size-4 accent-black"
                            checked={marcadas.colunas.includes(k)}
                            onChange={() => alternarMarcada("colunas", k)}
                            aria-label={`Marcar a coluna ${x.nome}`}
                          />
                          <CorDaSerie
                            cor={x.cor}
                            automatica={corDaOrdem(k)}
                            rotulo={x.nome || `Série ${k + 1}`}
                            onEscolher={(cor) =>
                              setTabela((t) => ({
                                ...t,
                                series: t.series.map((y, j) => (j === k ? { ...y, cor } : y)),
                              }))
                            }
                          />
                          <Input
                            value={x.nome}
                            onChange={(e) =>
                              setTabela((t) => ({
                                ...t,
                                series: t.series.map((y, j) => (j === k ? { ...y, nome: e.target.value } : y)),
                              }))
                            }
                            maxLength={80}
                            aria-label={`Nome da série ${k + 1}`}
                            className="h-8 w-36 rounded-sm font-bold"
                          />
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tabela.categorias.map((c, i) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="px-1 py-1">
                        <div className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            className="size-4 accent-black"
                            checked={marcadas.linhas.includes(i)}
                            onChange={() => alternarMarcada("linhas", i)}
                            aria-label={`Marcar a linha ${c}`}
                          />
                          <CorDaSerie
                            cor={tabela.coresDasLinhas[i]}
                            automatica={corDaOrdem(i)}
                            rotulo={c || `Categoria ${i + 1}`}
                            onEscolher={(cor) =>
                              setTabela((t) => ({
                                ...t,
                                coresDasLinhas: t.coresDasLinhas.map((y, j) => (j === i ? (cor ?? null) : y)),
                              }))
                            }
                          />
                          {tipo === "PIZZA" ? (
                            <EspessuraDaFatia
                              valor={tabela.espessurasDasLinhas[i]}
                              rotulo={c || `Categoria ${i + 1}`}
                              onMudar={(espessura) =>
                                setTabela((t) => ({
                                  ...t,
                                  espessurasDasLinhas: t.espessurasDasLinhas.map((y, j) => (j === i ? (espessura ?? null) : y)),
                                }))
                              }
                            />
                          ) : null}
                          <Input
                            value={c}
                            onChange={(e) =>
                              setTabela((t) => ({
                                ...t,
                                categorias: t.categorias.map((y, j) => (j === i ? e.target.value : y)),
                              }))
                            }
                            maxLength={80}
                            aria-label={`Categoria ${i + 1}`}
                            className="h-8 w-40 rounded-sm"
                          />
                        </div>
                      </td>
                      {tabela.series.map((x, k) => (
                        <td key={k} className="px-1 py-1">
                          {/* O valor à direita, sob o nome da coluna (o campo da mesma largura). */}
                          <div className="flex justify-end">
                            <Input
                              value={x.celulas[i] ?? ""}
                              onChange={(e) => mudarCelula(k, i, e.target.value)}
                              onBlur={() => formatarCelula(k, i)}
                              inputMode="decimal"
                              aria-label={`${x.nome} · ${c}`}
                              className={`h-8 w-36 rounded-sm ${celulasInvalidas.has(`${k}|${i}`) ? "border-red-400" : ""}`}
                            />
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
        )}
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 text-sm leading-none font-medium">Prévia</legend>
          <div className="h-72">
            {falta ? (
              <p className="flex h-full items-center justify-center rounded-sm border border-dashed border-gray-300 text-sm text-gray-500">{falta}</p>
            ) : previa.erro ? (
              <Erro erro={previa.erro} />
            ) : previa.tabela ? (
              <QuadroDoGrafico
                b={{
                  modelo: tipo,
                  formato: formatoFinal,
                  opcoes: opcoesDaPrevia,
                }}
                tabela={previa.tabela}
                cores={cores}
              />
            ) : (
              <div className="h-full animate-pulse rounded-sm bg-gray-100" />
            )}
          </div>
        </fieldset>
        <DialogFooter className="items-center">
          {falta ? <span className="text-xs text-gray-600 sm:mr-auto">{falta}</span> : null}
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!!falta} onClick={() => onAplicar({ dados, formato: formatoFinal })}>
            {botao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ Editar Gráfico */

const CORES_DAS_FAIXAS: Array<{ valor: CorDaFaixa; rotulo: string }> = [
  { valor: "VERDE", rotulo: "Verde/Azul" },
  { valor: "AMARELO", rotulo: "Amarelo" },
  { valor: "VERMELHO", rotulo: "Vermelho" },
  { valor: "NENHUMA", rotulo: "Nenhuma" },
];

/**
 * Um campo de número do modal, com o número à esquerda e o milhar e duas casas ao sair do campo (vazio: automático). Os campos menores
 * ficam numa grade de duas colunas na largura do modal (14/12/2026, pedido do Adão; antes, três de 12 rem cada).
 */
function CampoDeNumero({ id, rotulo, valor, onMudar, placeholder }: { id: string; rotulo: string; valor: string; onMudar: (t: string) => void; placeholder?: string }) {
  const lido = lerNumero(valor);
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        id={id}
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
        onBlur={() => (lido !== null ? onMudar(doisDecimais(lido)) : undefined)}
        inputMode="decimal"
        placeholder={placeholder ?? "0,00"}
        className={`rounded-sm ${valor.trim() && lido === null ? "border-red-400" : ""}`}
      />
    </div>
  );
}

/** Uma lista do modal: o rótulo em cima e a lista, encostados à esquerda. */
function CampoDeLista<T extends string>({
  id,
  rotulo,
  valor,
  opcoes,
  onMudar,
  desabilitado,
  className = "",
}: {
  id: string;
  rotulo: string;
  valor: T;
  opcoes: Array<{ valor: T; rotulo: string; desabilitada?: boolean }>;
  onMudar: (v: T) => void;
  desabilitado?: boolean;
  /** A largura na grade do modal (a coluna inteira, metade ou um quarto). */
  className?: string;
}) {
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      <Label htmlFor={id}>{rotulo}</Label>
      <select id={id} className={classeSelect} value={valor} disabled={desabilitado} onChange={(e) => onMudar(e.target.value as T)}>
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor} disabled={o.desabilitada}>
            {o.rotulo}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * O Editar Gráfico: o título, os rótulos e a legenda, o formato dos números e as opções do tipo — nas Barras, a posição dos rótulos
 * (Externos, Internos ou na Base); no Radar, o preenchimento e os rótulos por dentro ou por fora; na Pizza/Rosca, a abertura (0 a 90%
 * do diâmetro), os rótulos (Anotação, Internos ou Centralizado, na rosca) e o que eles mostram; no Atingimento, o que o ponteiro mostra,
 * a escala (vazia, automática) e as faixas de cor (as do padrão ou as escolhidas) —, com a prévia.
 */
export function EditarGraficoDialog({
  relatorioId,
  b,
  cores,
  onAplicar,
  onFechar,
}: {
  relatorioId: string;
  b: BlocoDeGrafico;
  cores: Cores;
  onAplicar: (m: { opcoes: OpcoesDeGrafico; formato: FormatoDoGrafico }) => void;
  onFechar: () => void;
}) {
  const [o, setO] = useState<OpcoesDeGrafico>(() => opcoesDoTipo(b.modelo, b.opcoes));
  const [formato, setFormato] = useState<FormatoDoGrafico>(b.formato);
  const { tabela } = useTabelaDoGrafico(relatorioId, b.modelo, b.dados);
  const mudar = (m: Partial<OpcoesDeGrafico>) => setO((x) => ({ ...x, ...m }));
  const f = formatador(formato);
  const t = b.modelo;
  // O Atingimento: o que o ponteiro mostra, a escala e as faixas, nas unidades mostradas (o atingimento em %).
  const modo = tabela ? mostrarDoAtingimento(o, tabela) : (o.mostrar ?? "VALOR");
  const fator = modo === "ATINGIMENTO" ? 100 : f.fator;
  const unidadeDaEscala = modo === "ATINGIMENTO" ? "%" : f.unidade;
  const paraTexto = (v: number | null | undefined) => (v === null || v === undefined ? "" : doisDecimais(v * fator));
  const [minimo, setMinimo] = useState(() => paraTexto(b.opcoes.minimo));
  const [maximo, setMaximo] = useState(() => paraTexto(b.opcoes.maximo));
  const [faixas, setFaixas] = useState<Array<{
    ate: string;
    cor: CorDaFaixa;
  }> | null>(() => b.opcoes.faixas?.map((x) => ({ ate: paraTexto(x.ate), cor: x.cor })) ?? null);
  const temMeta = tabela
    ? (() => {
        const { meta } = valorEMeta(tabela);
        return meta !== null && Number.isFinite(meta) && meta !== 0;
      })()
    : false;
  const lerDaEscala = (s: string) => {
    const n = lerNumero(s);
    return n === null ? null : n / fator;
  };
  const faixasInvalidas = !!faixas?.some((x) => lerNumero(x.ate) === null);
  const opcoesFinais: OpcoesDeGrafico = {
    ...o,
    titulo: o.titulo?.trim() ? o.titulo.trim().slice(0, 120) : undefined,
    ...(t === "ATINGIMENTO"
      ? {
          minimo: lerDaEscala(minimo),
          maximo: lerDaEscala(maximo),
          faixas:
            faixas && !faixasInvalidas
              ? faixas.map((x) => ({
                  ate: lerDaEscala(x.ate) ?? 0,
                  cor: x.cor,
                }))
              : undefined,
        }
      : {}),
  };
  // As faixas do padrão, para começar a lista escolhida.
  const faixasDoPadrao = () => (tabela ? escalaDoAtingimento({ ...opcoesFinais, faixas: undefined }, tabela, f).faixas : []);
  const comRotulos = o.comRotulos ?? true;
  return (
    <Dialog open onOpenChange={(a) => (!a ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="max-h-[92vh] overflow-x-hidden overflow-y-auto rounded-sm sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle descricao="O título, os rótulos, a legenda, o formato dos números e as opções do tipo do gráfico. A Prévia mostra como fica.">Editar Gráfico</DialogTitle>
          <DialogDescription>{nomeDoTipo(t)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="grafico-titulo">Título</Label>
            <Input id="grafico-titulo" value={o.titulo ?? ""} onChange={(e) => mudar({ titulo: e.target.value })} maxLength={120} placeholder="Sem título" className="rounded-sm" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {t !== "ATINGIMENTO" ? (
              <>
                <CampoDeLista
                  id="grafico-rotulos"
                  rotulo="Rótulos"
                  valor={comRotulos ? "com" : "sem"}
                  opcoes={[
                    { valor: "com", rotulo: "Com Rótulos" },
                    { valor: "sem", rotulo: "Sem Rótulos" },
                  ]}
                  onMudar={(v) => mudar({ comRotulos: v === "com" })}
                />
                <CampoDeLista
                  id="grafico-legenda"
                  rotulo="Legenda"
                  valor={o.comLegenda === false ? "sem" : "com"}
                  opcoes={[
                    { valor: "com", rotulo: "Com Legenda" },
                    { valor: "sem", rotulo: "Sem Legenda" },
                  ]}
                  onMudar={(v) => mudar({ comLegenda: v === "com" })}
                />
              </>
            ) : null}
            {t === "BARRAS" ? (
              <CampoDeLista
                id="grafico-rotulos-barras"
                rotulo="Posição dos Rótulos"
                valor={o.rotulosDasBarras ?? "EXTERNO"}
                desabilitado={!comRotulos}
                opcoes={[
                  { valor: "EXTERNO", rotulo: "Externos" },
                  { valor: "INTERNO", rotulo: "Internos" },
                  { valor: "BASE", rotulo: "Na Base das Barras" },
                ]}
                onMudar={(v) => mudar({ rotulosDasBarras: v })}
              />
            ) : null}
            {t === "RADAR" ? (
              <>
                <CampoDeLista
                  id="grafico-preenchimento"
                  rotulo="Preenchimento"
                  valor={o.preenchido === false ? "sem" : "com"}
                  opcoes={[
                    { valor: "com", rotulo: "Com Preenchimento" },
                    { valor: "sem", rotulo: "Sem Preenchimento" },
                  ]}
                  onMudar={(v) => mudar({ preenchido: v === "com" })}
                />
                <CampoDeLista
                  id="grafico-rotulos-radar"
                  rotulo="Posição dos Rótulos"
                  valor={o.rotulosDoRadar ?? "FORA"}
                  desabilitado={!comRotulos}
                  opcoes={[
                    { valor: "FORA", rotulo: "Por Fora do Radar" },
                    { valor: "DENTRO", rotulo: "Por Dentro do Radar" },
                  ]}
                  onMudar={(v) => mudar({ rotulosDoRadar: v })}
                />
              </>
            ) : null}
            {t === "PIZZA" ? (
              <>
                <CampoDeLista
                  id="grafico-rotulos-pizza"
                  rotulo="Posição dos Rótulos"
                  valor={o.rotulosDaPizza === "CENTRO" && !o.abertura ? "ANOTACAO" : (o.rotulosDaPizza ?? "ANOTACAO")}
                  desabilitado={!comRotulos}
                  opcoes={[
                    { valor: "ANOTACAO", rotulo: "Anotação (Externo)" },
                    { valor: "INTERNO", rotulo: "Internos (nas Fatias)" },
                    {
                      valor: "CENTRO",
                      rotulo: "Centralizado (na Rosca)",
                      desabilitada: !o.abertura,
                    },
                  ]}
                  onMudar={(v) => mudar({ rotulosDaPizza: v })}
                />
                <CampoDeLista
                  id="grafico-conteudo-pizza"
                  rotulo="Os Rótulos Mostram"
                  valor={o.conteudoDaPizza ?? "PARTICIPACAO"}
                  desabilitado={!comRotulos}
                  opcoes={[
                    { valor: "PARTICIPACAO", rotulo: "A Participação (%)" },
                    { valor: "VALOR", rotulo: "O Valor" },
                  ]}
                  onMudar={(v) => mudar({ conteudoDaPizza: v })}
                />
              </>
            ) : null}
          </div>
          {t === "PIZZA" ? (
            <div className="space-y-1.5">
              <Label htmlFor="grafico-abertura">Abertura da Rosca</Label>
              {/* A barra e, ao lado, o campo digitável (14/12/2026; antes, o texto "60% do diâmetro"): 0% é a pizza, até 90%. */}
              <BarraDePercentual
                id="grafico-abertura"
                rotulo="Abertura da Rosca"
                valor={o.abertura ?? 0}
                max={90}
                onMudar={(abertura) =>
                  mudar({
                    abertura,
                    ...(abertura === 0 && o.rotulosDaPizza === "CENTRO" ? { rotulosDaPizza: "ANOTACAO" as const } : {}),
                  })
                }
              />
            </div>
          ) : null}
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-sm leading-none font-medium">Formato dos Números</legend>
            {/* O Tipo em metade da largura, a Escala e as Casas Decimais num quarto cada (14/12/2026). */}
            <div className="grid gap-4 sm:grid-cols-4">
              <CampoDeLista
                id="grafico-formato"
                className="sm:col-span-2"
                rotulo="Tipo"
                valor={formato.tipo}
                opcoes={[
                  { valor: "MOEDA", rotulo: "Reais (R$)" },
                  { valor: "NUMERO", rotulo: "Número" },
                  { valor: "PERCENTUAL", rotulo: "Percentual (%)" },
                ]}
                onMudar={(tipo) =>
                  setFormato((x) => ({
                    ...x,
                    tipo,
                    ...(tipo === "PERCENTUAL" ? { escala: "UNIDADE" as const } : {}),
                  }))
                }
              />
              <CampoDeLista
                id="grafico-escala"
                rotulo="Escala"
                valor={formato.escala}
                desabilitado={formato.tipo === "PERCENTUAL"}
                opcoes={[
                  { valor: "UNIDADE", rotulo: "Unidades" },
                  { valor: "MIL", rotulo: "Milhares (mil)" },
                  { valor: "MILHAO", rotulo: "Milhões" },
                ]}
                onMudar={(escala) => setFormato((x) => ({ ...x, escala }))}
              />
              <CampoDeLista
                id="grafico-casas"
                rotulo="Casas Decimais"
                valor={String(formato.casas) as "0" | "1" | "2"}
                opcoes={[
                  { valor: "0", rotulo: "Nenhuma" },
                  { valor: "1", rotulo: "Uma" },
                  { valor: "2", rotulo: "Duas" },
                ]}
                onMudar={(c) => setFormato((x) => ({ ...x, casas: Number(c) as 0 | 1 | 2 }))}
              />
            </div>
          </fieldset>
          {t === "ATINGIMENTO" ? (
            <fieldset className="space-y-3">
              <legend
                data-balao={
                  modo === "ATINGIMENTO"
                    ? "O ponteiro mostra o atingimento do primeiro valor sobre o segundo (a meta), com o sinal; a escala e as faixas ficam em %."
                    : `O ponteiro mostra o valor; a escala e as faixas ficam na unidade do gráfico${unidadeDaEscala ? ` (${unidadeDaEscala})` : ""}.`
                }
                className="mb-1.5 cursor-help text-sm leading-none font-medium"
              >
                Velocímetro
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoDeLista
                  id="grafico-mostrar"
                  rotulo="O Ponteiro Mostra"
                  valor={modo}
                  opcoes={[
                    {
                      valor: "ATINGIMENTO",
                      rotulo: "O Atingimento (%)",
                      desabilitada: !temMeta,
                    },
                    { valor: "VALOR", rotulo: "O Valor" },
                  ]}
                  onMudar={(mostrar) => {
                    // A escala e as faixas mudam de unidade: voltam ao padrão.
                    mudar({ mostrar });
                    setMinimo("");
                    setMaximo("");
                    setFaixas(null);
                  }}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoDeNumero
                  id="grafico-minimo"
                  rotulo={`Mínimo da Escala${unidadeDaEscala ? ` (${unidadeDaEscala})` : ""}`}
                  valor={minimo}
                  onMudar={setMinimo}
                  placeholder="Automático"
                />
                <CampoDeNumero
                  id="grafico-maximo"
                  rotulo={`Máximo da Escala${unidadeDaEscala ? ` (${unidadeDaEscala})` : ""}`}
                  valor={maximo}
                  onMudar={setMaximo}
                  placeholder="Automático"
                />
              </div>
              <div className="space-y-2">
                <p
                  data-balao="As cores da escala do velocímetro. Cada faixa vai do fim da anterior até o valor dela; Verde/Azul é o verde, ou o azul com a Acessibilidade Daltonismo, no menu do usuário."
                  className="cursor-help text-sm font-medium"
                >
                  Faixas de Cor
                </p>
                {faixas === null ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-gray-600">
                      {modo === "ATINGIMENTO"
                        ? "Padrão: vermelho até -10%, amarelo até 0% e verde depois."
                        : temMeta
                          ? "Padrão: vermelho até 90% do segundo valor (a meta), amarelo até ele e verde depois."
                          : "Padrão: sem faixas (a escala em cinza)."}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-sm"
                      onClick={() =>
                        setFaixas(
                          faixasDoPadrao().map((x) => ({
                            ate: paraTexto(x.ate),
                            cor: x.cor,
                          })),
                        )
                      }
                    >
                      <Pencil className="size-4" />
                      Personalizar
                    </Button>
                  </div>
                ) : (
                  <>
                    {faixas.map((x, k) => (
                      <div key={k} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
                        <CampoDeNumero
                          id={`faixa-${k}`}
                          rotulo={`Até${unidadeDaEscala ? ` (${unidadeDaEscala})` : ""}`}
                          valor={x.ate}
                          onMudar={(ate) => setFaixas((l) => l!.map((y, j) => (j === k ? { ...y, ate } : y)))}
                        />
                        <CampoDeLista
                          id={`faixa-cor-${k}`}
                          rotulo="Cor"
                          valor={x.cor}
                          opcoes={CORES_DAS_FAIXAS}
                          onMudar={(cor) => setFaixas((l) => l!.map((y, j) => (j === k ? { ...y, cor } : y)))}
                        />
                        <button
                          type="button"
                          className="mb-0.5 inline-flex size-9 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-100 hover:text-red-700"
                          title="Excluir a faixa"
                          aria-label="Excluir a faixa"
                          onClick={() => setFaixas((l) => l!.filter((_, j) => j !== k))}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-sm"
                        disabled={faixas.length >= 10}
                        onClick={() => setFaixas((l) => [...l!, { ate: "", cor: "VERDE" }])}
                      >
                        <Plus className="size-4" />
                        Nova Faixa
                      </Button>
                      <Button type="button" variant="outline" className="rounded-sm" onClick={() => setFaixas(null)}>
                        Faixas Padrão
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </fieldset>
          ) : null}
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-sm leading-none font-medium">Prévia</legend>
            <div className="h-72">
              {tabela ? (
                <QuadroDoGrafico b={{ modelo: t, formato, opcoes: opcoesFinais }} tabela={tabela} cores={cores} />
              ) : (
                <div className="h-full animate-pulse rounded-sm bg-gray-100" />
              )}
            </div>
          </fieldset>
        </div>
        <DialogFooter className="items-center">
          {faixasInvalidas ? <span className="text-xs text-red-700 sm:mr-auto">Digite o valor de cada faixa.</span> : null}
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={faixasInvalidas} onClick={() => onAplicar({ opcoes: opcoesFinais, formato })}>
            Aplicar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
