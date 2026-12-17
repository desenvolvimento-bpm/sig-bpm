/**
 * Os Custos de Serviços agrupados nos arquivos do Exportar (03/12/2026, pedido do Adão: os arquivos saem agrupados como a tela). É a
 * mesma lógica da tela, frontend/src/lib/custosDeServicosAgrupados.ts: AS DUAS IMPLEMENTAÇÕES FICAM IGUAIS (mude as duas juntas; aqui,
 * só os tipos das linhas da DRE do mês do servidor e as escolhas das visões dos arquivos mudam). Daqui também saem as bases que o
 * servidor manda nas DREs dos grupos de centros (`basesDosServicos`), que não têm as receitas nem a montagem.
 *
 * Nas DREs consolidadas, nas da unidade Serviços e nas dos grupos de centros de custo e das linhas de Serviços, os Custos de Serviços:
 * Montagem (CSM) e os Custos de Serviços: Complementares (CSC) aparecem somados num só departamento, CUSTOS DE SERVIÇOS (CS), e as
 * receitas de montagem e complementar, numa linha só: Receita Bruta de Serviços (a de Montagem mais a Complementar) e Receita Líquida de
 * Serviços. Os cadastros, as regras, as alocações, a apuração, os valores gravados, a aba Detalhes e as planilhas de entrada (o
 * Exportar Premissas, o modelo do Importar Valores, os cadastros, a planilha dos centros dos cenários) continuam com o CSM, o CSC e as
 * receitas separados. O montador das fórmulas dos indicadores (17/12/2026) agrupa só o CS, sem as receitas (linhasComOCS, no fim
 * do arquivo). O extrato de uma linha agrupada (07/12/2026, pedido do Adão) soma os lançamentos das linhas de origem
 * (`codigosDeOrigem`), sem dizer de qual é cada um: dre/detalhamentoService.ts e o extrato da aba Linhas (resultadosLinhaService).
 *
 * Cada linha do CS soma as linhas do CSM e do CSC com a mesma atribuição e descrição: CSM.MOD.REMUNERACOES_CLT +
 * CSC.MOD.REMUNERACOES_CLT = CS.MOD.REMUNERACOES_CLT. Os totais dos dois departamentos formam o total do CS, e na aba
 * Departamentos o mesmo grupo de centros de custo nos dois soma numa linha. O % do CS é sobre a soma das receitas líquidas de
 * montagem e complementar (na obra, que só tem as brutas por natureza, sobre a soma das brutas; sem elas, o % fica em traço); o das
 * receitas de serviços, sobre a base delas (a ROB). Em Serviços, o % do Frete e Descarga (o frete dos complementares) também é sobre a
 * soma das receitas líquidas de montagem e complementar, no lugar da complementar. O R$/m³ de toda linha do CS (também as que só
 * existem no CSC) é sobre a montagem (m³), onde a tabela tem a coluna. Sem as receitas e a montagem na tabela (a DRE de um grupo de
 * centros, sobre as bases do Consolidado), as bases vêm de `basesDosServicos` ou, sem elas, das próprias linhas de origem (o valor
 * sobre o % ou sobre o R$/m³ delas).
 */
/** O agrupamento ligado (03/12/2026, como a tela: em todas as bases; com `false`, os arquivos voltam às linhas de origem). */
export const AGRUPA_CUSTOS_DE_SERVICOS: boolean = true;

/** O nome do departamento agrupado e a sigla dele. */
export const NOME_DO_CS = "CUSTOS DE SERVIÇOS (CS)";
const SIGLA_DO_CS = "CS";
/** O total do CS (no lugar de CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM e de CSC.CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC). */
const TOTAL_DO_CS = "CS.CUSTOS_DE_SERVICOS_CS";
const DEPARTAMENTOS = ["CSM", "CSC"];
const NOME_DA_PARTE: Record<string, string> = { CSM: "Montagem (CSM)", CSC: "Complementares (CSC)" };

/** As bases do %: as receitas líquidas de montagem e complementar; a do R$/m³: a montagem (m³). */
const RLM = "ROL.RLM.RECEITA_LIQUIDA_DE_MONTAGEM";
const RLC = "ROL.RLC.RECEITA_LIQUIDA_COMPLEMENTAR";
const RBM = "ROB.RBM.RECEITA_BRUTA_DE_MONTAGEM";
const RBC = "ROB.RBC.RECEITA_BRUTA_COMPLEMENTAR";
const MONTAGEM = "S.MONTAGEM_DO_PRE_FABRICADO_M";
/** O Frete e Descarga: em Serviços, o % sobre a Receita Líquida de Serviços (03/12/2026). */
const FRETE = "DVV.GGV.FRETE_E_DESCARGA";
/** As linhas que o servidor manda em `basesDosServicos`, quando a tabela não as tem (a DRE de um grupo de centros). */
export const CODIGOS_DAS_BASES = [RLM, RLC, MONTAGEM];

/** `servicos`: a visão Serviços, com o % do Frete e Descarga sobre a Receita Líquida de Serviços (03/12/2026, pedido do Adão). */
export type OpcoesDoAgrupamento = { servicos?: boolean };

/**
 * As bases que o servidor manda quando a tabela não tem as receitas nem a montagem (03/12/2026: a DRE de um grupo de centros, sobre as
 * bases do Consolidado): o valor de cada uma (a Receita Líquida de Montagem, a Complementar e a Montagem), pelo código da linha, em cada
 * mês (nulo: o mês sem valor), no total e no comparado (o `orcado` das linhas; nos cenários, só o total). `prova` (08/12/2026, a comparação
 * das abas Centros de Custo dos Resultados Empresariais e dos Comparativos de Resultados): as de cada cenário da Comparação PROVA ou de
 * cada comparação, pela chave dela no campo `prova` das linhas.
 */
export type BasesDosServicos = Record<
  string,
  {
    meses: Array<number | null>;
    total: number | null;
    orcado?: { mes?: number | null; total: number | null } | null;
    prova?: Record<string, { mes?: number | null; total: number | null }>;
  }
>;

// ---------------------------------------------------------------------------------------------------------------------------
// Só do servidor: as visões dos arquivos e as bases das DREs dos grupos de centros.

/**
 * O agrupamento de uma visão pelo número, como na tela (agrupaNaVisao): o Consolidado (0) e Serviços (3, com o Frete e Descarga sobre
 * a Receita Líquida de Serviços; também a DRE de uma linha de Serviços); nas demais, nenhum.
 */
export const agrupamentoDaVisao = (visao: number): OpcoesDoAgrupamento | null => (!AGRUPA_CUSTOS_DE_SERVICOS ? null : visao === 0 ? {} : visao === 3 ? { servicos: true } : null);
/** O agrupamento das DREs dos grupos de centros de custo (a aba Centros de Custo), como na tela; os sem centro de custo não agrupam. */
export const AGRUPAMENTO_DOS_CENTROS: OpcoesDoAgrupamento | null = AGRUPA_CUSTOS_DE_SERVICOS ? {} : null;

const arredonda4 = (x: number) => Math.round(x * 1e4) / 1e4;

/**
 * As bases dos Custos de Serviços agrupados numa DRE sem as receitas e a montagem (03/12/2026: a de um grupo de centros, cujo % e
 * R$/m³ são sobre as bases do Consolidado): a Receita Líquida de Montagem, a Complementar e a Montagem do Consolidado em cada mês
 * (nulo: o mês sem valor), no total (a soma dos meses com valor) e, com um comparado (o cenário analítico comparado), no total dele,
 * como o % e o R$/m³ das linhas (resultadosService.montar).
 */
export function basesDosServicos(
  consolidado: Array<Map<string, number>>,
  comValor: boolean[],
  comparado?: { valores: Array<Map<string, number>>; comValor: boolean[] } | null,
): BasesDosServicos {
  const total = (bases: Array<Map<string, number>>, com: boolean[], codigo: string) => arredonda4(bases.reduce((s, m, i) => s + (com[i] ? (m.get(codigo) ?? 0) : 0), 0));
  return Object.fromEntries(
    CODIGOS_DAS_BASES.map((codigo) => [
      codigo,
      {
        meses: consolidado.map((m, i) => (comValor[i] ? arredonda4(m.get(codigo) ?? 0) : null)),
        total: total(consolidado, comValor, codigo),
        ...(comparado ? { orcado: { total: total(comparado.valores, comparado.comValor, codigo) } } : {}),
      },
    ]),
  );
}

// ---------------------------------------------------------------------------------------------------------------------------
// Igual à tela (frontend/src/lib/custosDeServicosAgrupados.ts).

/** As receitas de serviços: as de montagem e complementar numa linha nova, no lugar da de montagem. */
const RECEITA_BRUTA = { codigo: "ROB.RBS.RECEITA_BRUTA_DE_SERVICOS", descricao: "Receita Bruta de Serviços" };
const RECEITA_LIQUIDA = { codigo: "ROL.RLS.RECEITA_LIQUIDA_DE_SERVICOS", descricao: "Receita Líquida de Serviços" };
const RECEITAS: Record<string, { codigo: string; descricao: string }> = {
  [RBM]: RECEITA_BRUTA,
  [RBC]: RECEITA_BRUTA,
  [RLM]: RECEITA_LIQUIDA,
  [RLC]: RECEITA_LIQUIDA,
};
const NOME_DA_RECEITA: Record<string, string> = {
  [RBM]: "Receita Bruta de Montagem",
  [RBC]: "Receita Bruta Complementar",
  [RLM]: "Receita Líquida de Montagem",
  [RLC]: "Receita Líquida Complementar",
};

/** O código agrupado de uma linha: no CS (as do CSM e do CSC) ou numa receita de serviços; null nas demais. */
export function codigoAgrupado(codigo: string): string | null {
  if (RECEITAS[codigo]) return RECEITAS[codigo].codigo;
  const partes = codigo.split(".");
  if (!DEPARTAMENTOS.includes(partes[0])) return null;
  // O total do departamento (CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM) é a única linha de duas partes.
  return partes.length === 2 ? TOTAL_DO_CS : [SIGLA_DO_CS, ...partes.slice(1)].join(".");
}

/** Uma linha montada aqui (do CS ou uma receita de serviços): o extrato e as contas do balancete dela são os das linhas de origem somados. */
export const ehAgrupada = (codigo: string) => codigo.startsWith(`${SIGLA_DO_CS}.`) || codigo === RECEITA_BRUTA.codigo || codigo === RECEITA_LIQUIDA.codigo;
const doCS = (codigo: string) => codigo.startsWith(`${SIGLA_DO_CS}.`);

/** Os códigos escolhidos, com os do CSM, do CSC e das receitas levados aos agrupados. */
export const codigosAgrupados = (codigos: string[]) => [...new Set(codigos.map((c) => codigoAgrupado(c) ?? c))];

/** Os totais dos dois departamentos, que formam o total do CS. */
const TOTAIS_DOS_DEPARTAMENTOS = ["CSM.CUSTOS_DE_SERVICOS_MONTAGEM_CSM", "CSC.CUSTOS_DE_SERVICOS_COMPLEMENTARES_CSC"];

/**
 * As linhas de origem de uma agrupada (07/12/2026, pedido do Adão: o extrato de uma linha agrupada soma os lançamentos delas, sem dizer
 * de qual é cada um): a do CSM e a do CSC com a mesma atribuição e descrição (uma delas pode não existir), os totais dos dois
 * departamentos ou as receitas de montagem e complementar; null numa linha que não é agrupada.
 */
export function codigosDeOrigem(codigo: string): string[] | null {
  if (codigo === RECEITA_BRUTA.codigo) return [RBM, RBC];
  if (codigo === RECEITA_LIQUIDA.codigo) return [RLM, RLC];
  if (codigo === TOTAL_DO_CS) return TOTAIS_DOS_DEPARTAMENTOS;
  if (!doCS(codigo)) return null;
  const resto = codigo.slice(SIGLA_DO_CS.length + 1);
  return DEPARTAMENTOS.map((d) => `${d}.${resto}`);
}

/** A descrição de uma linha agrupada: o CS, as receitas de serviços ou, nas linhas do CS, a das de origem (a mesma nas duas). */
export const descricaoAgrupada = (codigo: string, daOrigem: string) =>
  codigo === TOTAL_DO_CS ? NOME_DO_CS : codigo === RECEITA_BRUTA.codigo ? RECEITA_BRUTA.descricao : codigo === RECEITA_LIQUIDA.codigo ? RECEITA_LIQUIDA.descricao : daOrigem;

// As linhas da DRE do mês do servidor não têm a sigla do grupo no tipo (na tela, ela vem sempre).
type LinhaBase = { codigo: string; tipo: string; grupo: string; grupoSigla?: string; descricao: string; centro?: boolean };
/** Uma célula com o valor em número: o % e o R$/m³ nulos (sem base) ou ausentes (a linha não tem a coluna). */
type CelulaNumerica = { valor: number | null; pct?: number | null; unitario?: number | null };
type Bases = { pct: number | null; unitario: number | null };

/** As linhas agrupadas são de uma família: o CS inteiro, a Receita Bruta de Serviços ou a Receita Líquida de Serviços. */
const familia = (alvo: string) => (doCS(alvo) ? SIGLA_DO_CS : alvo);
/** A origem de uma parte: o departamento (CSM ou CSC) ou a receita (a de montagem ou a complementar). */
const origem = (codigo: string) => (RECEITAS[codigo] ? codigo : codigo.split(".")[0]);

/**
 * As linhas com as agrupadas no lugar das de origem, no lugar da primeira delas. No CS, a ordem é a do CSM, e uma linha que só o
 * CSC tem entra logo depois da anterior a ela no CSC; na aba Departamentos, os grupos de centros ficam em ordem alfabética.
 * `juntar` monta a linha agrupada a partir das linhas de origem dela.
 */
function agruparLinhas<L extends LinhaBase>(linhas: L[], juntar: (partes: L[], codigo: string, descricao: string) => L): L[] {
  const alvos = linhas.map((l) => codigoAgrupado(l.codigo));
  if (alvos.every((a) => a === null)) return linhas;
  // Cada família: as origens na ordem em que aparecem e, por elas, a ordem das linhas agrupadas.
  const familias = new Map<string, { ordem: string[]; partes: Map<string, L[]> }>();
  const origens = new Map<string, string[]>();
  linhas.forEach((l, i) => {
    const alvo = alvos[i];
    if (!alvo) return;
    const f = familia(alvo);
    const os = origens.get(f) ?? origens.set(f, []).get(f)!;
    if (!os.includes(origem(l.codigo))) os.push(origem(l.codigo));
  });
  for (const [f, os] of origens) {
    const ordem: string[] = [];
    const partes = new Map<string, L[]>();
    for (const o of os) {
      let depois = -1;
      linhas.forEach((l, i) => {
        const alvo = alvos[i];
        if (!alvo || familia(alvo) !== f || origem(l.codigo) !== o) return;
        const ja = partes.get(alvo);
        if (ja) {
          ja.push(l);
          depois = ordem.indexOf(alvo);
          return;
        }
        partes.set(alvo, [l]);
        ordem.splice(depois + 1, 0, alvo);
        depois += 1;
      });
    }
    // Os grupos de centros (a aba Departamentos), em ordem alfabética, como em cada departamento.
    const centro = (c: string) => !!partes.get(c)![0].centro;
    for (let i = 0; i < ordem.length; ) {
      if (!centro(ordem[i])) {
        i++;
        continue;
      }
      let fim = i;
      while (fim < ordem.length && centro(ordem[fim])) fim++;
      const trecho = ordem.slice(i, fim).sort((a, b) => partes.get(a)![0].descricao.localeCompare(partes.get(b)![0].descricao, "pt-BR"));
      ordem.splice(i, trecho.length, ...trecho);
      i = fim;
    }
    familias.set(f, { ordem, partes });
  }
  const descricao = (alvo: string, partes: L[]) => descricaoAgrupada(alvo, partes[0].descricao);
  const resultado: L[] = [];
  const postas = new Set<string>();
  linhas.forEach((l, i) => {
    const alvo = alvos[i];
    if (!alvo) {
      resultado.push(l);
      return;
    }
    const f = familia(alvo);
    if (postas.has(f)) return;
    postas.add(f);
    const { ordem, partes } = familias.get(f)!;
    for (const c of ordem) resultado.push(juntar(partes.get(c)!, c, descricao(c, partes.get(c)!)));
  });
  return resultado;
}

/**
 * Os campos comuns de uma linha agrupada: a do CS vai para o departamento CS; as receitas ficam no grupo delas. Ela abre o extrato
 * (07/12/2026, os lançamentos das de origem somados) quando todas as de origem abrem.
 */
const campos = (codigo: string, descricao: string, partes: Array<{ podeDetalhar?: boolean }>) => {
  const podeDetalhar = partes.every((p) => p.podeDetalhar !== false);
  return doCS(codigo) ? { codigo, descricao, grupo: NOME_DO_CS, grupoSigla: SIGLA_DO_CS, podeDetalhar } : { codigo, descricao, podeDetalhar };
};

/**
 * As bases de uma linha agrupada num ponto da tabela (um mês, o total, o orçado do mês…): o % do CS sobre a soma das receitas
 * líquidas de montagem e complementar; na obra, que só tem as receitas brutas por natureza (sem os impostos de cada uma), sobre
 * a soma das brutas de montagem e complementar; sem nenhuma receita na tabela nem nas bases do servidor (a DRE de um grupo de centros
 * sem `basesDosServicos`), a soma das bases dos departamentos tiradas das próprias linhas (03/12/2026: em cada um, o valor sobre o %
 * do total dele ou, sem ele, da primeira linha com os dois; a tabela com outras receitas, como a obra, cujo % é sobre a receita dela,
 * não serve); sem nada disso (a obra sem essas receitas), sem base: o % em traço. O R$/m³ sobre a montagem (m³); sem a linha dela
 * nos dados (a obra só traz as linhas com valor), a base vem do CSM (o valor sobre o R$/m³ do total dele ou, sem ele, da primeira
 * linha com os dois).
 */
function basesDoPonto<L extends LinhaBase>(porCodigo: Map<string, L>, ler: (l: L) => CelulaNumerica | undefined): Bases {
  const celula = (codigo: string) => {
    const l = porCodigo.get(codigo);
    return l ? ler(l) : undefined;
  };
  const soma = (codigos: string[]) => {
    const cs = codigos.map(celula);
    if (cs.every((c) => c === undefined)) return undefined;
    const valores = cs.map((c) => c?.valor ?? null);
    return valores.every((v) => v === null) ? null : valores.reduce<number>((s, v) => s + (v ?? 0), 0);
  };
  // A base de um departamento (CSM ou CSC) pelas linhas dele: o total primeiro (o código de duas partes), depois as demais.
  const daParte = (sigla: string, campo: "pct" | "unitario") => {
    const linhas = [...porCodigo.values()].filter((l) => l.codigo.split(".")[0] === sigla).sort((a, b) => a.codigo.split(".").length - b.codigo.split(".").length);
    for (const l of linhas) {
      const c = ler(l);
      const base = c?.[campo];
      if (c && c.valor && base) return c.valor / base;
    }
    return undefined;
  };
  const dasPartes = () => {
    const partes = DEPARTAMENTOS.map((d) => daParte(d, "pct")).filter((b): b is number => b !== undefined);
    return partes.length ? partes.reduce((s, b) => s + b, 0) : null;
  };
  const semReceitas = ![...porCodigo.keys()].some((c) => /^RO[BL]?\./.test(c));
  const liquidas = soma([RLM, RLC]);
  const brutas = liquidas !== undefined ? undefined : soma([RBM, RBC]);
  const pct = liquidas !== undefined ? liquidas : brutas !== undefined ? brutas : semReceitas ? dasPartes() : null;
  const montagem = celula(MONTAGEM);
  return { pct, unitario: montagem ? montagem.valor : (daParte("CSM", "unitario") ?? null) };
}

/** Uma fração sobre a base: nula sem o valor ou com a base nula ou zero. */
const sobre = (valor: number | null, base: number | null) => (valor !== null && base ? valor / base : null);

/**
 * A soma das células das partes: o valor somado; nas linhas do CS, o % sobre a base do CS e o R$/m³ sobre a montagem, em todas
 * (03/12/2026, pedido do Adão: também nas que só existem no CSC; a tabela sem a coluna R$/m³ não o mostra); nas receitas (as partes com
 * a mesma base), a soma dos % delas e o R$/m³ sobre a montagem, só nas que já o tinham — sem a coluna (o % ou o R$/m³ ausentes em
 * todas as partes), a receita agrupada fica sem ela.
 */
function somar(celulas: Array<CelulaNumerica | undefined>, bases: Bases, receita: boolean): CelulaNumerica | undefined {
  const presentes = celulas.filter((c): c is CelulaNumerica => !!c);
  if (!presentes.length) return undefined;
  const valores = presentes.map((c) => c.valor).filter((v): v is number => v !== null);
  const valor = valores.length ? valores.reduce((s, v) => s + v, 0) : null;
  if (!receita) return { valor, pct: sobre(valor, bases.pct), unitario: sobre(valor, bases.unitario) };
  const tem = (campo: "pct" | "unitario") => presentes.some((c) => c[campo] !== null && c[campo] !== undefined);
  const ausente = (campo: "pct" | "unitario") => presentes.every((c) => c[campo] === undefined);
  const pct = ausente("pct") ? undefined : tem("pct") ? presentes.reduce((s, c) => s + (c.pct ?? 0), 0) : null;
  const unitario = ausente("unitario") ? undefined : tem("unitario") ? sobre(valor, bases.unitario) : null;
  return { valor, pct, unitario };
}

// ---------------------------------------------------------------------------------------------------------------------------
// As tabelas de Resultados (Resultados Empresariais, Cenários, Relatórios Executivos, Painéis de Bordo e Realizado por Obra).

type Celula = { valor: number | null; pct: number | null; unitario: number | null };
type ParDoOrcado = { mes?: Celula; total: Celula };
type LinhaDosResultados = LinhaBase & {
  meses: Celula[];
  total: Celula;
  podeDetalhar: boolean;
  orcado?: ParDoOrcado | null;
  prova?: Partial<Record<string, { mes: Celula; total: Celula }>>;
  basePercentual?: string | null;
};
type Indice = { texto: string; dica: string };
type Indices = { reajuste: Record<string, Indice>; comparacao: Record<string, Indice> | null };

const comoCelula = (c: CelulaNumerica | undefined): Celula => ({ valor: c?.valor ?? null, pct: c?.pct ?? null, unitario: c?.unitario ?? null });

/**
 * Os índices dos cenários analíticos (o Índice de Reajuste e o de Comparação, nas unidades) nas linhas agrupadas: o das partes,
 * quando é o mesmo; senão, "Vários", com o de cada parte na dica.
 */
function juntarIndices(indices: Record<string, Indice>, origensPorAlvo: Map<string, string[]>): Record<string, Indice> {
  const resultado = { ...indices };
  for (const [alvo, origens] of origensPorAlvo) {
    const dasOrigens = origens.map((c) => indices[c]);
    if (dasOrigens.every((i) => !i)) continue;
    // Uma origem sem índice (só uma das duas linhas tem) também dá "Vários", como nos totais.
    const textos = new Set(dasOrigens.map((i) => i?.texto ?? ""));
    resultado[alvo] =
      textos.size === 1
        ? dasOrigens[0]!
        : {
            texto: "Vários",
            dica: origens.map((c, k) => `${NOME_DA_RECEITA[c] ?? NOME_DA_PARTE[c.split(".")[0]] ?? c}: ${dasOrigens[k]?.texto ?? "sem índice"}`).join("\n"),
          };
  }
  return resultado;
}

/** Uma linha só com os valores de uma base do servidor (`basesDosServicos`), para as bases do agrupamento; não vai à tabela. */
function linhaDaBase(codigo: string, b: BasesDosServicos[string]): LinhaDosResultados {
  const c = (valor: number | null): Celula => ({ valor, pct: null, unitario: null });
  const orcado = b.orcado ? { ...(b.orcado.mes !== undefined ? { mes: c(b.orcado.mes) } : {}), total: c(b.orcado.total) } : undefined;
  // As de cada cenário da PROVA ou comparação (08/12/2026), como o orçado.
  const prova = b.prova ? Object.fromEntries(Object.entries(b.prova).map(([chave, p]) => [chave, { mes: c(p.mes ?? null), total: c(p.total) }])) : undefined;
  return { codigo, tipo: "ITEM", grupo: "", grupoSigla: "", descricao: "", podeDetalhar: false, meses: b.meses.map(c), total: c(b.total), orcado, prova };
}

/**
 * Os dados de uma tabela de Resultados com o CSM e o CSC somados no CS e as receitas de montagem e complementar nas de serviços. Com
 * `basesDosServicos` (a DRE de um grupo de centros), as bases que a tabela não tem vêm delas; em Serviços (`opcoes.servicos`), o % do
 * Frete e Descarga vai para a base do CS.
 */
export function agruparResultados<D extends { linhas: LinhaDosResultados[]; indices?: Indices | null; basesDosServicos?: BasesDosServicos | null }>(
  dados: D,
  opcoes: OpcoesDoAgrupamento = {},
): D {
  const porCodigo = new Map(dados.linhas.map((l) => [l.codigo, l]));
  for (const [codigo, b] of Object.entries(dados.basesDosServicos ?? {})) if (!porCodigo.has(codigo)) porCodigo.set(codigo, linhaDaBase(codigo, b));
  const bases = (ler: (l: LinhaDosResultados) => CelulaNumerica | undefined) => basesDoPonto(porCodigo, ler);
  // O Frete e Descarga em Serviços (03/12/2026, pedido do Adão): o % de cada ponto sobre a base do CS (a Receita Líquida de Serviços).
  const freteSobreServicos = (l: LinhaDosResultados): LinhaDosResultados => {
    const pct = (c: Celula, ler: (x: LinhaDosResultados) => CelulaNumerica | undefined): Celula => ({ ...c, pct: sobre(c.valor, bases(ler).pct) });
    const par = (o: { mes?: Celula; total: Celula }, ler: (x: LinhaDosResultados) => { mes?: Celula; total: Celula } | null | undefined) => ({
      ...o,
      ...(o.mes ? { mes: pct(o.mes, (x) => ler(x)?.mes) } : {}),
      total: pct(o.total, (x) => ler(x)?.total),
    });
    return {
      ...l,
      meses: l.meses.map((c, i) => pct(c, (x) => x.meses[i])),
      total: pct(l.total, (x) => x.total),
      orcado: l.orcado ? par(l.orcado, (x) => x.orcado) : l.orcado,
      prova: l.prova ? Object.fromEntries(Object.entries(l.prova).map(([m, p]) => [m, p ? (par(p, (x) => x.prova?.[m]) as { mes: Celula; total: Celula }) : p])) : l.prova,
    };
  };
  const doFrete = (l: LinhaDosResultados) => (opcoes.servicos && l.codigo === FRETE ? freteSobreServicos(l) : l);
  const linhas = agruparLinhas(dados.linhas.map(doFrete), (partes, codigo, descricao) => {
    const receita = !doCS(codigo);
    const soma = (celulas: Array<CelulaNumerica | undefined>, ler: (l: LinhaDosResultados) => CelulaNumerica | undefined) => comoCelula(somar(celulas, bases(ler), receita));
    const meses = partes[0].meses.map((_, i) => soma(partes.map((p) => p.meses[i]), (l) => l.meses[i]));
    const total = soma(partes.map((p) => p.total), (l) => l.total);
    // O orçado (ou o comparado): ausente quando nenhuma parte o tem; nulo nas seções.
    const orcados = partes.map((p) => p.orcado).filter((o): o is ParDoOrcado => !!o);
    const orcado: ParDoOrcado | null | undefined = orcados.length
      ? {
          ...(orcados.some((o) => o.mes) ? { mes: soma(orcados.map((o) => o.mes), (l) => l.orcado?.mes) } : {}),
          total: soma(orcados.map((o) => o.total), (l) => l.orcado?.total),
        }
      : partes.some((p) => p.orcado === null)
        ? null
        : undefined;
    // Os cenários da Comparação PROVA, cada um como o orçado.
    const marcacoes = [...new Set(partes.flatMap((p) => Object.keys(p.prova ?? {})))];
    const prova = marcacoes.length
      ? Object.fromEntries(
          marcacoes.map((m) => [
            m,
            {
              mes: soma(partes.map((p) => p.prova?.[m]?.mes), (l) => l.prova?.[m]?.mes),
              total: soma(partes.map((p) => p.prova?.[m]?.total), (l) => l.prova?.[m]?.total),
            },
          ]),
        )
      : undefined;
    return { ...partes[0], ...campos(codigo, descricao, partes), meses, total, orcado, prova, basePercentual: undefined };
  });
  // As linhas de origem de cada agrupada, para os índices.
  const origensPorAlvo = new Map<string, string[]>();
  for (const l of dados.linhas) {
    const alvo = codigoAgrupado(l.codigo);
    if (alvo) origensPorAlvo.set(alvo, [...(origensPorAlvo.get(alvo) ?? []), l.codigo]);
  }
  const indices = dados.indices
    ? {
        ...dados.indices,
        reajuste: juntarIndices(dados.indices.reajuste, origensPorAlvo),
        comparacao: dados.indices.comparacao ? juntarIndices(dados.indices.comparacao, origensPorAlvo) : null,
      }
    : dados.indices;
  return { ...dados, linhas, indices } as D;
}

// ---------------------------------------------------------------------------------------------------------------------------
// A DRE do mês (Fechamento Mensal / DRE, abas Consolidado e Serviços).

// No servidor, a composição é opcional no tipo (as linhas do Exportar da DRE do mês não a levam no tipo).
type LinhaDaDREDoMes = LinhaBase & { valor: string | null; composicao?: unknown; podeDetalhar?: boolean; pct?: number | null; unitario?: number | null };

/**
 * As linhas da DRE do mês com o CS e as receitas de serviços (os valores em texto, como vêm do servidor). Em Serviços
 * (`opcoes.servicos`, 03/12/2026), o % do Frete e Descarga sobre a base do CS (a Receita Líquida de Serviços).
 */
export function agruparDREDoMes<L extends LinhaDaDREDoMes>(linhas: L[], opcoes: OpcoesDoAgrupamento = {}): L[] {
  const porCodigo = new Map(linhas.map((l) => [l.codigo, l]));
  const ler = (l: L): CelulaNumerica => ({ valor: l.valor === null ? null : Number(l.valor), pct: l.pct, unitario: l.unitario });
  const bases = basesDoPonto(porCodigo, ler);
  const doFrete = (l: L): L => (opcoes.servicos && l.codigo === FRETE && l.pct !== undefined ? { ...l, pct: sobre(ler(l).valor, bases.pct) } : l);
  return agruparLinhas(linhas.map(doFrete), (partes, codigo, descricao) => {
    const c = somar(partes.map(ler), bases, !doCS(codigo))!;
    return {
      ...partes[0],
      ...campos(codigo, descricao, partes),
      valor: c.valor === null ? null : c.valor.toFixed(2),
      // A composição é a de cada linha de origem.
      composicao: null,
      ...(c.pct !== undefined ? { pct: c.pct } : {}),
      ...(c.unitario !== undefined ? { unitario: c.unitario } : {}),
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------------------
// Só do servidor: as linhas da DRE do montador das fórmulas dos indicadores (Cadastros Gerais / Analítico).

/**
 * O CS no montador das fórmulas dos indicadores (17/12/2026, pedido do Adão: "agrupe as linhas de CSM e CSC em linhas de CS, como nos
 * DREs"): na DRE (Unidades), na DRE (Linhas) e na DRE (Centros de Custo), as linhas do CSM e do CSC dão lugar às do CS, cada uma a soma
 * das duas de origem (CS.MOD.MAO_DE_OBRA_DIRETA = CSM.MOD.MAO_DE_OBRA_DIRETA + CSC.MOD.MAO_DE_OBRA_DIRETA). As receitas de montagem e
 * complementar continuam separadas. O código do CS de uma linha do CSM ou do CSC; null nas demais.
 */
export const codigoNoCS = (codigo: string) => (DEPARTAMENTOS.includes(codigo.split(".")[0]) ? codigoAgrupado(codigo) : null);

/** As linhas da lista com as do CS no lugar das do CSM e do CSC (na posição da primeira delas, na ordem de agruparLinhas). */
export function linhasComOCS<L extends LinhaBase>(linhas: L[]): L[] {
  const deOrigem = (l: L) => codigoNoCS(l.codigo) !== null;
  const doCSNaOrdem = agruparLinhas(linhas.filter(deOrigem), (partes, codigo, descricao) => ({ ...partes[0], codigo, descricao, grupo: NOME_DO_CS, grupoSigla: SIGLA_DO_CS }));
  const resultado: L[] = [];
  let postas = false;
  for (const l of linhas) {
    if (!deOrigem(l)) resultado.push(l);
    else if (!postas) {
      postas = true;
      resultado.push(...doCSNaOrdem);
    }
  }
  return resultado;
}

/**
 * O valor de uma linha da DRE num item da fórmula: na do CS, a soma das linhas de origem com valor (NaN sem nenhuma: o mês sem dado);
 * nas demais, o da própria linha. `ler`: o valor de uma linha pelo código.
 */
export function valorNoCS(codigo: string, ler: (codigo: string) => number): number {
  if (!doCS(codigo)) return ler(codigo);
  const valores = (codigosDeOrigem(codigo) ?? []).map(ler).filter((v) => Number.isFinite(v));
  return valores.length ? valores.reduce((s, v) => s + v, 0) : NaN;
}
