import type { LucideIcon } from "lucide-react";
import { Calculator, FileBarChart, Gauge, ListChecks, NotebookPen, Rows3, TriangleAlert, Upload } from "lucide-react";

/** Uma etapa do fechamento do mês: a tela, na ordem em que o Contábil trabalha. */
export type Etapa = {
  /** O trecho da rota depois de /fechamento-mensal/AAAA-MM/ (as listas abrem numa lista; as etapas com abas, na primeira aba). */
  caminho: string;
  /** O que identifica a etapa na rota atual: o primeiro trecho do caminho. */
  chave: string;
  rotulo: string;
  icone: LucideIcon;
  permissao: string;
  /**
   * As abas da etapa (Lançamentos, com Controladoria e Contestações; Prévias, com Receita e Estoque): cada uma com a rota dela. A
   * etapa abre na primeira aba que o perfil alcança e fica acesa em todas.
   */
  abas?: AbaDaEtapa[];
};

/**
 * Uma aba de uma etapa: o trecho da rota depois do mês (desde 29/12/2026, pedido do Adão: a etapa e a aba, como lancamentos/controladoria;
 * antes, só a aba), o nome e a permissão.
 */
export type AbaDaEtapa = { caminho: string; rotulo: string; permissao: string };

/** As etapas com abas: as abas de cada uma, na ordem da tela. */
const ABAS_DAS_ETAPAS: Record<string, { rotulo: string; /** O título no cabeçalho da tela, quando não é o nome da barra. */ titulo?: string; icone: LucideIcon; abas: AbaDaEtapa[] }> = {
  // Os Lançamentos com abas (27/10/2026): Controladoria (os digitados) e Contestações (os vindos das contestações).
  lancamentos: {
    rotulo: "Lançamentos",
    // O título da tela (30/10/2026, pedido do Adão); na barra das etapas e no caminho do topo, "Lançamentos".
    titulo: "Lançamentos Manuais",
    icone: NotebookPen,
    abas: [
      { caminho: "lancamentos/controladoria", rotulo: "Controladoria", permissao: "lancamentos_manuais.controladoria:ler" },
      { caminho: "lancamentos/contestacoes", rotulo: "Contestações", permissao: "lancamentos_manuais.contestacoes:ler" },
    ],
  },
  previas: {
    rotulo: "Prévias",
    icone: Calculator,
    abas: [
      { caminho: "previas/receita", rotulo: "Receita", permissao: "previas.receita:ler" },
      { caminho: "previas/estoque", rotulo: "Estoque", permissao: "previas.estoque:ler" },
    ],
  },
};

/** A etapa de um trecho da rota: o primeiro trecho depois do mês ("previas", de previas/estoque). */
export function chaveDaEtapa(trecho: string | null): string | null {
  return trecho ? trecho.split("/")[0] : null;
}

/** Uma etapa com abas, com as que o perfil alcança; nula sem nenhuma. */
function etapaComAbas(chave: string, hasPermission: (p: string) => boolean): Etapa | null {
  const e = ABAS_DAS_ETAPAS[chave];
  const abas = e.abas.filter((a) => hasPermission(a.permissao));
  return abas.length ? { caminho: abas[0].caminho, chave, rotulo: e.rotulo, icone: e.icone, permissao: abas[0].permissao, abas } : null;
}

/** As listas operacionais de rateio, na ordem da tela de listas. */
export const LISTAS_RATEIO = ["PROJETO", "PRODUCAO", "PRODUCAO_PISTA", "PRODUCAO_ARMADURA", "PRODUCAO_METALURGIA", "EXPEDICAO", "MONTAGEM", "ACOMPANHAMENTO"];

const slugDaLista = (tipo: string) => tipo.toLowerCase().replace(/_/g, "-");
/** As abas dos indicadores do Comercial e do Administrativo, depois das listas de rateio: o tipo da importação e a aba. */
const LISTAS_INDICADORES: Array<[string, string]> = [["INDICADORES_COMERCIAL", "comercial"], ["INDICADORES_ADMIN", "administrativo"]];

type Acesso = { recorteSetor: boolean; setores: string[] } | undefined;

/**
 * As etapas do mês que o perfil alcança, na ordem do fechamento. As listas
 * abrem na primeira lista que o usuário pode ver (o Alimentador, nas do setor).
 */
export function etapasDoMes(hasPermission: (p: string) => boolean, acesso: Acesso): Etapa[] {
  const rateio = acesso?.recorteSetor ? LISTAS_RATEIO.find((t) => acesso.setores.includes(t)) : "PROJETO";
  // Sem lista de rateio: os Estornos de Impostos (16/12/2026) ou as abas dos indicadores, na ordem da tela.
  const primeiraLista = rateio ? slugDaLista(rateio) : [["CREDITOS_IMPOSTOS", "estornos-de-impostos"], ...LISTAS_INDICADORES].find(([t]) => acesso?.setores.includes(t))?.[1];
  const todas: Etapa[] = [
    { caminho: "importacoes", chave: "importacoes", rotulo: "Importações", icone: Upload, permissao: "importacao:ler" },
    { caminho: "classificacao", chave: "classificacao", rotulo: "Classificação", icone: ListChecks, permissao: "classificacao:ler" },
    // As Divergências logo depois da Classificação (16/12/2026, pedido do Adão; antes, a última etapa).
    { caminho: "divergencias", chave: "divergencias", rotulo: "Divergências", icone: TriangleAlert, permissao: "divergencia:ler" },
    ...[etapaComAbas("lancamentos", hasPermission)].filter((e): e is Etapa => e !== null),
    ...(primeiraLista
      ? [{ caminho: `listas/${primeiraLista}`, chave: "listas", rotulo: "Listas", icone: Rows3, permissao: "listas_operacionais:ler" }]
      : []),
    ...[etapaComAbas("previas", hasPermission)].filter((e): e is Etapa => e !== null),
    // A DRE apurada do mês, por unidade (a tela Resultados; a rota e a permissão são as da DRE), com as abas Linhas (a DRE de cada
    // unidade dividida entre as linhas, gravada na apuração), Rateios e Impostos.
    { caminho: "resultados", chave: "resultados", rotulo: "Resultados", icone: FileBarChart, permissao: "dre:ler" },
    // O Painel de Bordo do mês (07/12/2026, a Reformulação dos Indicadores), depois de Resultados: Variações e uma aba por tipo de
    // indicador, em cards (a chave da permissão é totais).
    { caminho: "painel-de-bordo", chave: "painel-de-bordo", rotulo: "Painel de Bordo", icone: Gauge, permissao: "totais:ler" },
    // A Conferência com a Planilha saiu em 16/12/2026 (pedido do Adão: não estava mais em uso).
  ];
  return todas.filter((e) => hasPermission(e.permissao));
}

/**
 * As abas da etapa aberta (Lançamentos ou Prévias) que o perfil alcança, para o cabeçalho da tela: o título da etapa (ou o nome dela) e
 * as abas logo abaixo, como nas telas com abas do menu (AbasDaTela). Nula fora das etapas com abas.
 */
export function abasDoMes(pathname: string, hasPermission: (p: string) => boolean): { titulo: string; abas: Array<{ title: string; href: string }>; ativa: string } | null {
  const rota = lerRotaDoMes(pathname);
  const chave = chaveDaEtapa(rota?.chave ?? null);
  const etapa = chave && Object.hasOwn(ABAS_DAS_ETAPAS, chave) ? etapaComAbas(chave, hasPermission) : null;
  if (!rota || !etapa?.abas) return null;
  const href = (a: AbaDaEtapa) => `/fechamento-mensal/${rota.anoMes}/${a.caminho}`;
  // A aba aberta: a do endereço (a etapa e a aba), ou a primeira.
  const aberta = etapa.abas.find((a) => rota.resto === a.caminho || rota.resto.startsWith(`${a.caminho}/`)) ?? etapa.abas[0];
  return { titulo: ABAS_DAS_ETAPAS[etapa.chave].titulo ?? etapa.rotulo, abas: etapa.abas.map((a) => ({ title: a.rotulo, href: href(a) })), ativa: href(aberta) };
}

/** O nome da etapa de um trecho da rota, com o da aba nas etapas com abas ("previas/estoque" → ["Prévias", "Estoque"]). */
export function rotulosDaEtapa(etapas: Etapa[], trecho: string): string[] | null {
  const e = etapas.find((x) => x.chave === chaveDaEtapa(trecho));
  if (!e) return null;
  const aba = e.abas?.find((a) => trecho === a.caminho || trecho.startsWith(`${a.caminho}/`));
  return aba ? [e.rotulo, aba.rotulo] : [e.rotulo];
}

/** "/fechamento-mensal/2026-08/listas/producao" → { anoMes: "2026-08", chave: "listas", resto: "listas/producao" }. */
export function lerRotaDoMes(pathname: string) {
  const m = pathname.match(/^\/fechamento-mensal\/(\d{4}-\d{2})(?:\/(.*))?$/);
  if (!m) return null;
  const resto = m[2] ?? "";
  return { anoMes: m[1], chave: resto.split("/")[0] || null, resto };
}

/** "2026-08" → "08/2026". */
export function rotuloDoMes(anoMes: string) {
  const [ano, mes] = anoMes.split("-");
  return `${mes}/${ano}`;
}
