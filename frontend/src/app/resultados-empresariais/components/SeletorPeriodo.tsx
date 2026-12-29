"use client";

import { useQuery } from "@tanstack/react-query";

import { competenciasService } from "@/app/fechamento-mensal/services/competenciasService";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CampoDaLista, useNaListaDeAcoes } from "@/components/ui/lista-de-acoes";
import { CalendarDays, CalendarRange, GitCompareArrows, ListFilter, type LucideIcon } from "lucide-react";

import { MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";

/**
 * O exercício e o último mês do relatório (como o mês escolhido no topo das
 * abas da planilha). Resultados Empresariais: só as competências fechadas
 * (11/10/2026); sem escolha, a última fechada. `somenteFechadas` falso: as
 * apuradas (a etapa Indicadores do Fechamento Mensal).
 */
export function useExercicios(somenteFechadas = true) {
  const competencias = useQuery({ queryKey: ["competencias", "todos"], queryFn: () => competenciasService.listar() });
  const apuradas = (competencias.data?.itens ?? []).filter((c) => c.apuradaEm !== null && (!somenteFechadas || c.status === "FECHADA"));
  const anos = [...new Set(apuradas.map((c) => c.ano))].sort((a, b) => b - a);
  return { carregando: competencias.isPending, anos, mesesDe: (ano: number) => apuradas.filter((c) => c.ano === ano).map((c) => c.mes).sort((a, b) => a - b) };
}

/** Um seletor com o rótulo ao lado, compacto para a linha do título da tela; a `descricao` (28/12/2026) vai para o balão do rótulo. */
export function Seletor({
  rotulo,
  valor,
  opcoes,
  onMudar,
  largura,
  descricao,
}: {
  rotulo: string;
  valor: string;
  opcoes: Array<{ valor: string; rotulo: string }>;
  onMudar: (v: string) => void;
  largura: string;
  descricao?: string;
}) {
  // Na lista das ações (18/12/2026, no modelo do menu do usuário): o ícone e o nome à esquerda e a lista na metade direita, com a
  // largura de todos os campos; a lista abre à esquerda (SelectContent).
  const naLista = useNaListaDeAcoes();
  const lista = (
      <Select value={valor} onValueChange={(v) => v !== null && onMudar(String(v))}>
        <SelectTrigger className={naLista ? GATILHO_NA_LISTA : `${largura} rounded-sm bg-white`} aria-label={rotulo}>
          <SelectValue>{(v: string | null) => opcoes.find((o) => o.valor === v)?.rotulo ?? v}</SelectValue>
        </SelectTrigger>
        {/* A lista abre sempre para baixo do botão (14/10/2026; antes, alinhada ao item escolhido, subia no último mês). */}
        <SelectContent alignItemWithTrigger={false}>
          {opcoes.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
  );
  if (naLista)
    return (
      <CampoDaLista icone={ICONE_DO_SELETOR[rotulo] ?? ListFilter} rotulo={rotulo} dica={descricao}>
        {lista}
      </CampoDaLista>
    );
  return (
    <label className="flex items-center gap-2">
      <span data-balao={descricao} className={`text-xs font-medium whitespace-nowrap text-gray-600 ${descricao ? "cursor-help" : ""}`}>
        {rotulo}
      </span>
      {lista}
    </label>
  );
}

/** Os ícones dos seletores na lista das ações (18/12/2026). */
const ICONE_DO_SELETOR: Record<string, LucideIcon> = { Exercício: CalendarRange, "Até o Mês": CalendarDays, Comparação: GitCompareArrows };
/** O botão da lista (Select) na lista das ações: a caixa dos campos (CAIXA_DO_CAMPO), por cima do tamanho do botão. */
const GATILHO_NA_LISTA = "h-6! w-full! rounded-sm! border-gray-300 bg-white py-0! pr-1! pl-1.5! text-xs! text-gray-700";

/** O exercício e o mês até onde ver, à direita da linha do título (Resultados Empresariais). */
export function SeletorPeriodo({
  ano,
  ate,
  anos,
  meses,
  onAno,
  onAte,
}: {
  ano: number;
  ate: number;
  anos: number[];
  meses: number[];
  onAno: (ano: number) => void;
  onAte: (mes: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Seletor rotulo="Exercício" valor={String(ano)} onMudar={(v) => onAno(Number(v))} largura="w-28" opcoes={anos.map((a) => ({ valor: String(a), rotulo: String(a) }))} />
      <Seletor rotulo="Até o Mês" valor={String(ate)} onMudar={(v) => onAte(Number(v))} largura="w-36" opcoes={meses.map((m) => ({ valor: String(m), rotulo: MESES[m - 1] }))} />
    </div>
  );
}
