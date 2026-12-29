"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Os níveis e os agrupadores das tabelas com as linhas da DRE (a DRE e a
 * Conferência com a Planilha), como o contorno do BASE REALIZADO (RESULTADOS).
 */

/** Os três níveis: totais, atribuições e contas. */
export type Nivel = 1 | 2 | 3;
/** Um nível no botão de níveis: o nome e a explicação abaixo dele. */
export type OpcaoDeNivel = { nivel: Nivel; rotulo: string; dica: string };
export const NIVEIS: OpcaoDeNivel[] = [
  { nivel: 1, rotulo: "Totais", dica: "Só os totais" },
  { nivel: 2, rotulo: "Atribuições", dica: "Os totais e as atribuições" },
  { nivel: 3, rotulo: "Contas", dica: "Todas as contas" },
];

export const nivelGuardado = (chave: string): Nivel => {
  try {
    const v = Number(window.localStorage.getItem(chave));
    return v === 1 || v === 2 || v === 3 ? v : 3;
  } catch {
    return 3;
  }
};
export const guardarNivel = (chave: string, n: Nivel) => {
  try {
    window.localStorage.setItem(chave, String(n));
  } catch {
    // Sem armazenamento (janela privada): o nível só não é lembrado.
  }
};

/** `centro` (23/11/2026, a aba Departamentos dos Resultados): a linha de um grupo de centros de custo, no lugar das atribuições. */
type Linha = { codigo: string; tipo: string; centro?: boolean };

/**
 * O nível de contorno de cada linha, como na planilha: 0 os totais, 1 as
 * atribuições (e as contas logo abaixo de um total) e 2 as contas dentro de uma
 * atribuição. Sai do código da linha: um total de duas partes ("CPP.CUSTOS_…")
 * abre o grupo; um total de três partes do mesmo grupo ("CPP.MOD.MAO_…") é
 * atribuição; a conta é nível 2 quando há atribuição com o mesmo prefixo.
 * Conferido com as seis abas Resultados em 07/10/2026: todas as linhas batem.
 */
export function estrutura(linhas: Linha[]) {
  const partes = (c: string) => c.split(".");
  const totais = new Set(linhas.filter((l) => l.tipo !== "ITEM" && partes(l.codigo).length === 2).map((l) => partes(l.codigo)[0]));
  const nivel = new Map<string, number>();
  for (const l of linhas) {
    if (l.tipo === "ITEM") continue;
    const p = partes(l.codigo);
    // Também sem o total do grupo de nascimento (20/12/2026, base teste 3600: um grupo arrastado para outro subtotal, com o de antes
    // inativo): o de três partes que não termina com a sigla do grupo é atribuição, como em nivelPeloCodigo.
    nivel.set(l.codigo, p.length > 2 && (totais.has(p[0]) || !p[p.length - 1].endsWith(`_${p[0]}`)) ? 1 : 0);
  }
  const atribuicoes = new Set(linhas.filter((l) => l.tipo !== "ITEM" && nivel.get(l.codigo) === 1).map((l) => partes(l.codigo).slice(0, 2).join(".")));
  for (const l of linhas) {
    if (l.tipo !== "ITEM") continue;
    const p = partes(l.codigo);
    nivel.set(l.codigo, p.length > 2 && atribuicoes.has(p.slice(0, 2).join(".")) ? 2 : 1);
  }
  // Os grupos acima de cada linha, na ordem da DRE.
  const acima = new Map<string, string[]>();
  const comFilhos = new Set<string>();
  let total: string | null = null;
  let atribuicao: string | null = null;
  for (const l of linhas) {
    const n = nivel.get(l.codigo)!;
    if (n === 0) {
      acima.set(l.codigo, []);
      total = l.codigo;
      atribuicao = null;
    } else if (n === 1) {
      acima.set(l.codigo, total ? [total] : []);
      atribuicao = l.tipo === "ITEM" ? null : l.codigo;
    } else {
      acima.set(l.codigo, [total, atribuicao].filter((x): x is string => x !== null));
    }
    for (const g of acima.get(l.codigo)!) comFilhos.add(g);
  }
  // Totais sem atribuição embaixo (só contas, como a ROB): no nível Atribuições, ficam fechados. Os com centros de custo (a aba
  // Departamentos, 23/11/2026) ficam abertos: os centros estão no lugar das atribuições.
  const comAtribuicao = new Set(linhas.filter((l) => (l.tipo !== "ITEM" && nivel.get(l.codigo) === 1) || l.centro).map((l) => acima.get(l.codigo)![0]));
  const soContas = new Set([...comFilhos].filter((c) => nivel.get(c) === 0 && !comAtribuicao.has(c)));
  return { nivel, acima, comFilhos, soContas };
}

/**
 * Os grupos fechados para mostrar a DRE até o nível escolhido. As contas (as
 * linhas sem negrito) só aparecem em Contas: em Atribuições, ficam fechados
 * também os totais que só têm contas embaixo.
 */
function fechadosAte(n: Nivel, nivel: Map<string, number>, comFilhos: Set<string>, soContas: Set<string>) {
  if (n === 3) return new Set<string>();
  if (n === 1) return new Set([...comFilhos].filter((c) => nivel.get(c) === 0));
  return new Set([...comFilhos].filter((c) => nivel.get(c) === 1 || soContas.has(c)));
}

/**
 * Os dois totais da ROL da estrutura: o primeiro (no topo) sai das tabelas quando o segundo (depois da receita bruta e
 * dos impostos) está nelas — em Resultados e nos cenários desde 21/10/2026, na DRE do Fechamento Mensal desde
 * 22/10/2026. Nas visões com um só (Despesas, Extra-Operacional, RN e Leben), ele fica.
 */
const PRIMEIRO_TOTAL_DA_ROL = "RO.RECEITA_OPERACIONAL_LIQUIDA_ROL";
const TOTAL_DA_ROL = "ROL.RECEITA_OPERACIONAL_LIQUIDA_ROL";
export const semPrimeiroTotalDaRol = <L extends Linha>(linhas: L[]) =>
  linhas.some((l) => l.codigo === TOTAL_DA_ROL) ? linhas.filter((l) => l.codigo !== PRIMEIRO_TOTAL_DA_ROL) : linhas;

/**
 * As linhas de resultado da DRE (a ROL, CPV, MB, MC, DFO, EBITDA, EBIT, NOPAT, RF, DF e RL): um pouco mais escuras que
 * os demais totais, e mais claras que os rótulos (pedido de 08/10/2026), na DRE e em Resultados. A ROL é a que fica na
 * tabela: a segunda (22/10/2026), ou a primeira nas visões que só têm ela.
 */
export const LINHAS_DE_RESULTADO = new Set([
  PRIMEIRO_TOTAL_DA_ROL,
  TOTAL_DA_ROL,
  "CPV.CUSTO_DE_PRODUTO_VENDIDO_CPV",
  "MB.MARGEM_BRUTA_MB",
  "MC.MARGEM_DE_CONTRIBUICAO_MC",
  "DFO.DESPESA_FIXA_OPERACIONAL_DFO",
  "EBITDA.LUCRO_OPERACIONAL_EBITDA",
  "EBIT.MARGEM_LIQUIDA_EBIT",
  "NOPAT.LUCRO_OPERACIONAL_LIQUIDO_NOPAT",
  "NOPAT.RECEITAS_FINANCEIRAS_RF",
  "NOPAT.DESPESAS_FINANCEIRAS_DF",
  "RL.RESULTADO_LIQUIDO_RL",
]);
/**
 * O destaque de cada linha nas tabelas da DRE (02/12/2026, pedido do Adão): as linhas de resultado (LINHAS_DE_RESULTADO), os totais dos
 * grupos (o nível 0 da estrutura: PS, ROB, IRB, CPP, CSM, CSC, DVV, DL, DT, DC, DA, DML, RFC, RFNC, DFC e DFNC), as atribuições (os
 * demais totais, no nível 1) e as contas.
 */
export type DestaqueDaLinha = "resultado" | "total" | "atribuicao" | "conta";

/**
 * O nível da linha sem a tabela inteira (quem não tem o `nivel` da `estrutura`): o total de duas partes ("CPP.CUSTOS_…") e o de três
 * que termina com a sigla do grupo ("DFNC.DFNC.DESPESAS_…_DFNC") são do nível 0; os demais de três partes, atribuições.
 */
const nivelPeloCodigo = (codigo: string) => {
  const p = codigo.split(".");
  return p.length <= 2 || p[p.length - 1].endsWith(`_${p[0]}`) ? 0 : 1;
};

/** O destaque da linha; `nivel`: o da `estrutura` (useNiveisDRE().nivelDa), que vale sobre o do código. */
export const destaqueDaLinha = (l: { codigo: string; tipo: string }, nivel?: number): DestaqueDaLinha =>
  LINHAS_DE_RESULTADO.has(l.codigo) ? "resultado" : l.tipo === "ITEM" ? "conta" : (nivel ?? nivelPeloCodigo(l.codigo)) === 0 ? "total" : "atribuicao";

/**
 * O fundo da linha, em escala até os rótulos (amarelo-ouro): as contas em branco, as atribuições em yellow-100, os totais dos grupos em
 * yellow-200 e as linhas de resultado entre o yellow-200 e o yellow-300, mais claras que os rótulos (02/12/2026, pedido do Adão: os
 * totais com a cor de antes da ROL, e as linhas de resultado um pouco mais fortes; antes, os totais e as atribuições em yellow-100 e as
 * linhas de resultado em yellow-200). No tema Escuro, os amarelos são os tons escuros do globals.css.
 */
/**
 * O amarelo das linhas de resultado, entre o yellow-200 e o yellow-300: também nos títulos das seções das Premissas dos analíticos
 * (03/12/2026, pedido do Adão: Matriz, Filial, Serviços, Centros de Custo e a Depreciação dos Investimentos).
 */
export const FUNDO_DE_RESULTADO = "bg-[color-mix(in_oklab,var(--color-yellow-200),var(--color-yellow-300))]";
/**
 * As divisas internas das células coloridas (09/12/2026, pedido do Adão: "nas colunas em cinza escuro e amarelo escuro, deixe as
 * linhas internas um pouco mais escuras"): a marca que o globals.css escurece (as linhas entre as linhas e entre as colunas), só nas
 * colunas de rótulo preto (o orçado e o comparado, FUNDO_DO_ORCADO), cinza (o Forecast da PROVA) e amarelo escuro (o Vendido da PROVA,
 * cenariosDoProva); as colunas de rótulo amarelo-ouro e amarelo fraco e as contas, em branco, ficam com as divisas de sempre.
 */
export const DIVISAS_ESCURAS = "divisas-escuras";
const FUNDO_DA_LINHA: Record<DestaqueDaLinha, string> = {
  resultado: FUNDO_DE_RESULTADO,
  total: "bg-yellow-200",
  atribuicao: "bg-yellow-100",
  conta: "bg-white",
};
export const fundoDaLinha = (l: { codigo: string; tipo: string }, nivel?: number) => FUNDO_DA_LINHA[destaqueDaLinha(l, nivel)];

/**
 * O fundo das colunas do orçado (Resultados Empresariais, 11/10/2026): a mesma escala do amarelo, em cinza — os rótulos
 * em preto (no lugar do amarelo-ouro), as linhas de resultado no cinza mais escuro, os totais dos grupos em gray-300 e as atribuições
 * em gray-200 (02/12/2026, um tom acima, como o amarelo).
 */
const FUNDO_DO_ORCADO: Record<DestaqueDaLinha, string> = {
  resultado: `bg-[color-mix(in_oklab,var(--color-gray-300)_70%,var(--color-gray-400))] ${DIVISAS_ESCURAS}`,
  total: `bg-gray-300 ${DIVISAS_ESCURAS}`,
  atribuicao: `bg-gray-200 ${DIVISAS_ESCURAS}`,
  conta: "bg-white",
};
// A marca celula-orcado (13/10/2026): no tema Escuro, as células do orçado/comparado ficam claras, com o texto preto.
export const fundoDoOrcado = (l: { codigo: string; tipo: string }, nivel?: number) => `celula-orcado ${FUNDO_DO_ORCADO[destaqueDaLinha(l, nivel)]}`;
/** O rótulo das colunas do orçado: preto, com o texto branco (no tema Escuro, claro com o texto preto; globals.css). */
export const ROTULO_DO_ORCADO = "!bg-[var(--cor-rotulo-orcado)] !text-[var(--cor-texto-rotulo-orcado)]";

/** O recuo da descrição em cada nível. */
export const RECUO = ["pl-4", "pl-9", "pl-14"];

/** As linhas que as tabelas mostram: sem as seções P e S; PRODUÇÃO E SERVIÇOS (PS) só quando há volumes. */
export function linhasDaDRE<L extends Linha>(todas: L[]) {
  const temVolume = todas.some((l) => l.tipo === "ITEM" && /^(P|S)\./.test(l.codigo));
  return todas.filter((l) => l.tipo !== "SECAO" || (l.codigo.startsWith("PS.") && temVolume));
}

/**
 * O estado dos níveis de uma tabela de linhas da DRE. As seções P e S não
 * aparecem; PRODUÇÃO E SERVIÇOS (PS) só quando há volumes, e (com eles) só em
 * Contas — ou, com `comPs` (30/10/2026, pedido do Adão), em todos os níveis (as linhas de volume são as bases dos totais):
 * "aberta" (as telas Resultados e Conferência do Fechamento Mensal) ou "recolhida" em Totais e Atribuições e aberta em
 * Contas (31/10/2026, pedido do Adão: as tabelas de Resultados Empresariais e dos Cenários); a seta dela a abre e fecha.
 * `chave` guarda o nível escolhido no navegador; com `fixo` (22/10/2026: as tabelas dos Relatórios Executivos), o nível é
 * esse, sem o do navegador.
 */
export function useNiveisDRE<L extends Linha>(todas: L[], chave: string, fixo?: Nivel, comPs?: "aberta" | "recolhida") {
  const linhas = useMemo(() => linhasDaDRE(todas), [todas]);
  const { nivel, acima, comFilhos, soContas } = useMemo(() => estrutura(linhas), [linhas]);
  const ps = linhas.find((l) => l.tipo === "SECAO")?.codigo;
  const fechadosDo = (n: Nivel) => {
    const f = fechadosAte(n, nivel, comFilhos, soContas);
    if (ps && comPs) {
      if (comPs === "recolhida" && n !== 3) f.add(ps);
      else f.delete(ps);
    }
    return f;
  };
  const [nivelGeral, setNivelGeral] = useState<Nivel>(() => fixo ?? nivelGuardado(chave));
  const [fechados, setFechados] = useState<Set<string>>(() => fechadosDo(fixo ?? nivelGuardado(chave)));
  const escolherNivel = (n: Nivel) => {
    setNivelGeral(n);
    guardarNivel(chave, n);
    setFechados(fechadosDo(n));
  };
  const alternar = (codigo: string) =>
    setFechados((f) => {
      const novo = new Set(f);
      if (novo.has(codigo)) novo.delete(codigo);
      else novo.add(codigo);
      return novo;
    });
  const visivel = (l: L) =>
    !(acima.get(l.codigo) ?? []).some((g) => fechados.has(g)) &&
    !(ps && !comPs && nivelGeral !== 3 && (l.codigo === ps || (acima.get(l.codigo) ?? []).includes(ps)));
  return {
    linhas,
    nivelGeral,
    escolherNivel,
    visivel,
    /** O recuo da descrição da linha. */
    recuo: (l: L) => RECUO[nivel.get(l.codigo) ?? 0],
    /** O nível da linha na estrutura (0 os totais, 1 as atribuições, 2 as contas de uma atribuição): o destaque e o fundo dela. */
    nivelDa: (l: L) => nivel.get(l.codigo),
    grupo: (l: L) => comFilhos.has(l.codigo),
    /** As linhas abaixo da linha (as do grupo dela, de nível inferior): a marcação de um total marca as contas dele. */
    abaixo: (l: L) => linhas.filter((x) => (acima.get(x.codigo) ?? []).includes(l.codigo)),
    fechado: (l: L) => fechados.has(l.codigo),
    alternar,
  };
}

/**
 * O botão de níveis (só a seta), na faixa amarela do título. `nome` e `legenda` (24/11/2026: a tabela Premissas da aba Centros de
 * Custo dos analíticos): o nome dos níveis na dica ("Níveis da DRE") e o texto acima deles no menu ("Mostrar a DRE até"). `opcoes`
 * (02/12/2026: Totais, Linhas e Unitários nas tabelas Matriz, Filial e Serviços das Premissas): os nomes dos três níveis; sem elas,
 * Totais, Atribuições e Contas.
 */
export function SeletorNivel({
  nivel,
  onEscolher,
  nome = "Níveis da DRE",
  legenda = "Mostrar a DRE até",
  opcoes = NIVEIS,
}: {
  nivel: Nivel;
  onEscolher: (n: Nivel) => void;
  nome?: string;
  legenda?: string;
  opcoes?: OpcaoDeNivel[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={nome}
            title={`${nome}: ${opcoes.find((n) => n.nivel === nivel)?.rotulo}`}
            className="size-8 shrink-0 rounded-sm border-black/30 bg-white p-0"
          >
            <ChevronDown className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">{legenda}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={String(nivel)} onValueChange={(v) => onEscolher(Number(v) as Nivel)}>
            {opcoes.map((n) => (
              <DropdownMenuRadioItem key={n.nivel} value={String(n.nivel)} closeOnClick>
                <span className="flex flex-col">
                  <span>{n.rotulo}</span>
                  <span className="text-xs text-gray-500">{n.dica}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A seta que abre e fecha o grupo da linha; sem grupo, o lugar dela, para os nomes do mesmo nível ficarem alinhados. */
export function Agrupador({ grupo, fechado, onAlternar }: { grupo: boolean; fechado: boolean; onAlternar: () => void }) {
  if (!grupo) return <span aria-hidden className="-ml-1 inline-block w-[18px] shrink-0" />;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onAlternar();
      }}
      title={fechado ? "Expandir" : "Recolher"}
      aria-expanded={!fechado}
      className="-ml-1 rounded-sm p-0.5 text-gray-500 hover:bg-gray-200 hover:text-gray-900"
    >
      {fechado ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
    </button>
  );
}
