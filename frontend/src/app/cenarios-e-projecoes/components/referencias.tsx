"use client";

import { useQuery } from "@tanstack/react-query";
import { EllipsisVertical, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { competenciasService } from "@/app/fechamento-mensal/services/competenciasService";

import { cenariosService, naOrdemDosCenarios, rotuloVersao, ROTULO_DO_TIPO, type Cenario } from "../services/cenariosService";

/**
 * O que as tabelas das referências (18/12/2026, pedido do Adão: as referências dos sintéticos e a dos analíticos numa tabela, em
 * Configurações / Cenário) usam em comum: os meses, as origens da escolha (os realizados por exercício e os cenários congelados) e o
 * menu da linha (o botão Ação, com a lista das ações).
 */
export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const DOZE = Array.from({ length: 12 }, (_, k) => k + 1);
export const faixa = (de: number, ate: number) => (de <= ate ? Array.from({ length: ate - de + 1 }, (_, k) => de + k) : []);
/** "Janeiro a Outubro", ou o mês sozinho. */
export const textoFaixa = (de: number, ate: number) => (de === ate ? MESES[de - 1] : `${MESES[de - 1]} a ${MESES[ate - 1]}`);
/** Os meses de uma lista, pelos trechos seguidos: "Janeiro a Março e Maio". */
export function textoDosMeses(ms: number[]) {
  const trechos: number[][] = [];
  for (const m of [...ms].sort((a, b) => a - b)) {
    const ultimo = trechos[trechos.length - 1];
    if (ultimo && m === ultimo[ultimo.length - 1] + 1) ultimo.push(m);
    else trechos.push([m]);
  }
  const textos = trechos.map((t) => textoFaixa(t[0], t[t.length - 1]));
  return textos.length <= 1 ? (textos[0] ?? "") : `${textos.slice(0, -1).join(", ")} e ${textos[textos.length - 1]}`;
}
export const dataHora = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null);

/** O valor de uma origem do realizado na lista da Referência ("R:2026"); a de um cenário é o id dele. */
export const origemDoRealizado = (ano: number) => `R:${ano}`;
export const anoDaOrigem = (origem: string) => (origem.startsWith("R:") ? Number(origem.slice(2)) : null);

/**
 * As origens da Referência: os exercícios com competências fechadas (Realizado 2026, Realizado 2025…) e os outros cenários com a versão
 * congelada, dos tipos pedidos (o servidor recusa a referência de um não congelado).
 */
export function useOrigensDaReferencia(cenario: Cenario, tipos: Array<"SINTETICO" | "ANALITICO">) {
  const competencias = useQuery({ queryKey: ["competencias", "todos"], queryFn: () => competenciasService.listar() });
  const fechadas = (competencias.data?.itens ?? []).filter((c) => c.status === "FECHADA");
  const anos = [...new Set(fechadas.map((c) => c.ano))].sort((a, b) => b - a);
  const fechadasDoAno = (ano: number | null) => fechadas.filter((c) => c.ano === ano).map((c) => c.mes).sort((a, b) => a - b);
  const sinteticos = useQuery({ queryKey: ["cenarios", "SINTETICO"], queryFn: () => cenariosService.listar("SINTETICO"), enabled: tipos.includes("SINTETICO") });
  const analiticos = useQuery({ queryKey: ["cenarios", "ANALITICO"], queryFn: () => cenariosService.listar("ANALITICO"), enabled: tipos.includes("ANALITICO"), retry: false });
  const congelados = (lista?: Cenario[]) => (lista ?? []).filter((c) => c.id !== cenario.id && !!c.versaoSalvaEm);
  // Os dois tipos juntos (28/12/2026, o processo Cenários e Projeções), na ordem das listas, cada um com o tipo antes do nome.
  const cenarios = naOrdemDosCenarios([...(tipos.includes("SINTETICO") ? congelados(sinteticos.data) : []), ...(tipos.includes("ANALITICO") ? congelados(analiticos.data) : [])]);
  const comTipo = tipos.length > 1;
  const nomeDoCenario = (c: Cenario) => `${c.nome} ${rotuloVersao(c.versao)}${c.ano !== cenario.ano ? ` (${c.ano})` : ""}`;
  /** O nome na lista de escolha: com os dois tipos, o tipo antes, como uma etiqueta. */
  const nomeNaLista = (c: Cenario) => (comTipo ? `${ROTULO_DO_TIPO[c.tipo]} · ${nomeDoCenario(c)}` : nomeDoCenario(c));
  /** O nome de um cenário pelo id (também os não congelados, para a tabela); sem ele na lista, nulo. */
  const nomeDoId = (id: string) => {
    const c = [...(sinteticos.data ?? []), ...(analiticos.data ?? [])].find((x) => x.id === id);
    return c ? nomeDoCenario(c) : null;
  };
  return { anos, fechadasDoAno, cenarios, nomeDoCenario, nomeNaLista, nomeDoId };
}

/** A lista da Referência: o grupo Realizado (uma linha por exercício) e os cenários congelados (28/12/2026: os dois tipos juntos). */
export function OpcoesDaReferencia({ origens }: { origens: ReturnType<typeof useOrigensDaReferencia> }) {
  return (
    <>
      {origens.anos.length ? (
        <optgroup label="Realizado">
          {origens.anos.map((a) => (
            <option key={a} value={origemDoRealizado(a)}>
              Realizado {a}
            </option>
          ))}
        </optgroup>
      ) : null}
      {origens.cenarios.length ? (
        <optgroup label="Cenários Congelados">
          {origens.cenarios.map((c) => (
            <option key={c.id} value={c.id}>
              {origens.nomeNaLista(c)}
            </option>
          ))}
        </optgroup>
      ) : null}
    </>
  );
}

export type AcaoDaLinha = { icone: LucideIcon; nome: string; onClick: () => void; destrutiva?: boolean };

/** O botão Ação da linha da tabela, com a lista das ações (como o menu das linhas do Quadro de Lotação). */
export function MenuDaLinha({ rotulo, acoes }: { rotulo: string; acoes: AcaoDaLinha[] }) {
  if (!acoes.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" size="icon" variant="outline" className="size-7 rounded-sm" aria-label={`Ações de ${rotulo}`} title="Ações">
            <EllipsisVertical className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto min-w-40">
        {acoes.map((a) => (
          <DropdownMenuItem key={a.nome} variant={a.destrutiva ? "destructive" : undefined} onClick={a.onClick}>
            <a.icone />
            {a.nome}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
