"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { CampoBusca } from "@/components/shared/Filtros";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { plural } from "@/lib/texto";

import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { valor } from "@/app/resultados-empresariais/indicadores/TabelaIndicadores";
import { TIPOS_DE_INDICADOR, type Indicador } from "@/app/resultados-empresariais/services/relatoriosService";

import type { Bloco, DadosDoRelatorio } from "../services/relatoriosExecutivosService";
import { listaDosCenarios } from "./cenariosDoProva";

/** O texto para a busca: sem diferença de maiúsculas e de acentos. */
const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

type Novo = Omit<Extract<Bloco, { tipo: "INDICADOR" }>, "id" | "x" | "y" | "w" | "h">;

/** A chave do indicador na lista: o ID do cadastro (o nome, no indicador sem ID). */
const chaveDo = (i: Indicador) => i.id ?? `nome:${i.nome}`;
/** A ordem da lista: o departamento (o Consolidado primeiro) e a ordem dentro dele. */
const naOrdem = (a: Indicador, b: Indicador) => (a.ordemDoDepartamento ?? 0) - (b.ordemDoDepartamento ?? 0) || (a.ordem ?? 0) - (b.ordem ?? 0) || a.nome.localeCompare(b.nome, "pt-BR");

/**
 * O modal Adicionar Cards Padrão (15/10/2026; antes, Adicionar Cards): os indicadores do cadastro (Cadastros Gerais / Analítico) numa
 * lista só, por tipo (Resultados, Performance, Eficiência, Operação e Precificação), com o Departamento, o Nome, a Unidade de Medida e
 * o Valor Acumulado de cada um, com a busca e o Com Gráfico; os marcados entram no fim da aba. Com `prova` (31/10/2026, pedido do Adão),
 * o Adicionar Cards PROVA: os mesmos cards, comparados com os cenários da Comparação PROVA do documento (a aba Configurações).
 */
export function AdicionarCardsDialog({ dados, prova = false, onAdicionar, onFechar }: { dados: DadosDoRelatorio; prova?: boolean; onAdicionar: (novos: Novo[]) => void; onFechar: () => void }) {
  const [busca, setBusca] = useState("");
  const [comGrafico, setComGrafico] = useState(true);
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set());
  const b = normal(busca.trim());
  const alternar = (k: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const todos = dados.indicadores.indicadores;
  const porChave = new Map(todos.map((i) => [chaveDo(i), i]));
  // Uma seção por tipo, na ordem das abas; os sem tipo, no fim.
  const secoes = [...TIPOS_DE_INDICADOR.map((t) => ({ chave: t.tipo as string, titulo: t.nome })), { chave: "", titulo: "Outros" }]
    .map((s) => ({
      ...s,
      itens: todos
        .filter((i) => (s.chave ? i.tipo === s.chave : !TIPOS_DE_INDICADOR.some((t) => t.tipo === i.tipo)))
        .filter((i) => !b || normal(`${i.departamento ?? i.grupo} ${i.nome} ${i.unidade}`).includes(b))
        .sort(naOrdem),
    }))
    .filter((s) => s.itens.length);
  // O mês dos dados ("OUT/2026").
  const doMes = dados.indicadores.meses.find((m) => m.mes === dados.indicadores.ate)?.rotulo.split("/")[0];
  const rotuloMes = doMes ? `${doMes}/${dados.indicadores.ano}` : String(dados.indicadores.ano);
  // De onde vêm os valores: as competências fechadas ou, na Referência do painel num cenário (11/12/2026), o cenário.
  const origemDosCards = dados.referencia ? `Cenário ${dados.referencia.nome}` : "Competências Fechadas";
  const adicionar = () => {
    const novos: Novo[] = [...marcados].flatMap((k) => {
      const i = porChave.get(k);
      if (!i) return [];
      // Os cards entram com os rótulos e em barras (20/10/2026); o Configurar Gráfico do card os muda.
      return [
        {
          tipo: "INDICADOR" as const,
          ...(i.id ? { indicadorId: i.id } : {}),
          nome: i.nome,
          ...(comGrafico ? { grafico: "MESES" as const } : {}),
          comRotulos: true,
          tipoGrafico: "barras" as const,
          ...(prova ? { prova: true as const } : {}),
        },
      ];
    });
    onAdicionar(novos);
  };
  const celula = "px-2 py-1.5 text-sm text-gray-700";
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="flex max-h-[90vh] flex-col rounded-sm sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle
            descricao={
              prova
                ? `Marque os indicadores: cada card compara ${dados.referencia ? `o ${dados.referencia.rotulo}` : "o realizado"} com os cenários da Comparação PROVA (Configurações), um por linha e uma série no gráfico. Os cards entram no fim da página; depois, mova e redimensione cada um no slide.`
                : "Marque os indicadores do Painel de Bordo e dos Indicadores. Os cards entram no fim da página; depois, mova e redimensione cada um no slide."
            }
          >
            {prova ? "Adicionar Cards PROVA" : "Adicionar Cards Padrão"}
          </DialogTitle>
          <DialogDescription>
            {`Até ${rotuloMes} · ${origemDosCards}${prova && dados.prova.cenarios.length ? ` · Comparação PROVA: ${listaDosCenarios(dados.prova.cenarios)}` : ""}`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex shrink-0 flex-wrap items-center gap-4">
          <div className="min-w-64 flex-1">
            <CampoBusca valor={busca} onMudar={setBusca} placeholder="Buscar pelo departamento ou pelo nome…" />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-gray-800">
            <input type="checkbox" className="accent-black" checked={comGrafico} onChange={(e) => setComGrafico(e.target.checked)} />
            <span data-balao="Marcada, os cards entram com o gráfico dos meses; o Configurar Gráfico do card o muda depois." className="cursor-help">
              Com Gráfico
            </span>
          </label>
        </div>
        {/* A lista numa coluna só, por tipo: só ela rola, com os rótulos presos no alto. */}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-sm border border-gray-200">
          {secoes.length === 0 ? (
            <p className="p-3 text-sm text-gray-500">Nenhum indicador com essa busca.</p>
          ) : (
            <table className="w-full border-collapse">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-gray-200">
                  <th className="w-8 px-2 py-2" aria-label="Marcar" />
                  <th className="px-2 py-2 text-left text-xs font-bold text-gray-900">Departamento</th>
                  <th className="px-2 py-2 text-left text-xs font-bold text-gray-900">Nome</th>
                  <th className="px-2 py-2 text-left text-xs font-bold text-gray-900">Unidade de Medida</th>
                  <th className="px-2 py-2 text-right text-xs font-bold text-gray-900">Valor Acumulado</th>
                </tr>
              </thead>
              {secoes.map((s) => (
                <tbody key={s.chave || "outros"}>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <td colSpan={5} className="px-2 py-1.5 text-xs font-bold tracking-wide text-gray-600 uppercase">
                      {s.titulo}
                    </td>
                  </tr>
                  {s.itens.map((i) => {
                    const k = chaveDo(i);
                    return (
                      <tr key={k} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50" onClick={() => alternar(k)}>
                        <td className="w-8 px-2 py-1.5">
                          <input type="checkbox" className="accent-black" aria-label={`Marcar ${i.nome}`} checked={marcados.has(k)} onChange={() => alternar(k)} onClick={(e) => e.stopPropagation()} />
                        </td>
                        <td className={`${celula} whitespace-nowrap`}>{i.departamento ?? i.grupo}</td>
                        <td className={`${celula} text-gray-900`}>{i.nome}</td>
                        <td className={`${celula} whitespace-nowrap`}>{i.unidade}</td>
                        <td className={`${celula} text-right whitespace-nowrap`}>{valor(i, i.total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          )}
        </div>
        <DialogFooter className="items-center">
          <span className="text-xs text-gray-600 sm:mr-auto">
            {marcados.size} {plural(marcados.size, "card marcado", "cards marcados")}
          </span>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!marcados.size || (prova && !dados.prova.cenarios.length)} onClick={adicionar}>
            <Plus className="size-4" />
            Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
