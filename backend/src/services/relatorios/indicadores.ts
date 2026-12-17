import { COD } from "./basesResultados.js";
import { L } from "./estruturaInicialIndicadores.js";
import { IND, idPeloNome, nomeDo } from "./indicadoresDoSistema.js";

/**
 * Os indicadores de resultado. Desde 11/10/2026, o catálogo (grupo, numeração, nome, comportamento, unidade, fórmula e
 * modo do acumulado) é o cadastro Estrutura dos Indicadores (catalogoIndicadores.ts); aqui ficam os tipos, o
 * acumulado e os cálculos que a fórmula não expressa (modo SISTEMA).
 *
 * O cálculo de cada mês sai da DRE apurada (por unidade), dos volumes congelados da apuração, dos totais das listas e
 * dos indicadores importados das abas Indicadores (Admin.) e Indicadores (Comercial). Conferido contra a aba Realizado
 * (SIG) em 08/10/2026; a troca para o cadastro, conferida em 11/10/2026 (os 114 indicadores, mês a mês e no
 * acumulado, iguais ao cálculo anterior).
 *
 * Acumulado, como a aba Realizado: a fórmula sobre a soma dos itens (nas razões, a soma dos numeradores sobre a dos
 * denominadores), a média ponderada por um peso (SUMPRODUCT) ou o valor do último mês (ATUAL).
 */

/**
 * Os valores de um mês: a DRE apurada de uma visão (0 Consolidado, 1..5 as
 * unidades), os volumes congelados e os indicadores importados. No mês sem
 * apuração, a DRE e os volumes valem NaN, e o indicador que depende deles fica
 * sem valor; sem o indicador importado, null.
 */
export type DadosDoMes = {
  dre: (unidade: number, codigo: string) => number;
  /** A DRE da aba Linhas numa linha de negócio, pelo código dela (o item [DREL], 16/12/2026); NaN sem as linhas gravadas. */
  dreDaLinha?: (linha: string, codigo: string) => number;
  /** A DRE da aba Centros de Custo num agrupamento de centros (o item [DREC], 16/12/2026); NaN sem a apuração. */
  dreDoCentro?: (grupo: string, codigo: string) => number;
  volume: (origem: string) => number;
  importado: (nome: string) => number | null;
  /** O orçado do mês (o cenário Orçamento Empresarial do exercício): a capacidade de produção e o orçado dos atingimentos (GME 4 e GME 8). */
  meta?: (nome: string) => number | null;
  /** Os meses anteriores do exercício, em ordem (os atingimentos acumulados do GME 8). */
  anteriores?: DadosDoMes[];
  /** Um totalizador das Listas (o item [LISTA] das fórmulas): o volume congelado da apuração ou, sem ele, o das listas. */
  lista?: (codigo: string) => number;
  /**
   * O valor do mês de outro indicador do cadastro (o item [INDICADOR], 23/10/2026), quando quem monta os dados o dá (nos
   * cenários, os importados vêm das metas); undefined: vale a conta do indicador.
   */
  indicador?: (nome: string) => number | null | undefined;
  /** O Quadro de Lotação do fim do mês (o item [QL], 06/11/2026): "TOTAL" ou "departamento|GERAL…"; null sem a competência. */
  quadro?: (chave: string) => number | null;
  /** As movimentações aprovadas do mês de um tipo (o item [MQL], 06/11/2026); null sem a competência. */
  movimentosQL?: (tipo: string) => number | null;
};
/** O valor do mês e o peso dele no acumulado; `componentes`, quando o acumulado pondera partes (Matriz e Filial) em vez do total. */
export type Parte = {
  valor: number | null;
  peso?: number;
  componentes?: Array<{ valor: number | null; peso: number }>;
  /** Os itens da fórmula no mês (indicadores do cadastro com o acumulado pela soma dos itens). */
  operandos?: Record<string, number>;
  /** O acumulado de janeiro até o mês, pela Fórmula do Acumulado (o modo FORMULA do cadastro, 23/10/2026). */
  acumulado?: number | null;
  /** O Percentual sob o Valor no mês (07/12/2026): o valor e os itens da fórmula dele, para o acumulado (a fórmula sobre a soma de cada item). */
  pct?: { valor: number | null; operandos: Record<string, number> };
};
type Calculo = (m: DadosDoMes) => Parte;

export type Indicador = {
  /** O ID do cadastro (25/11/2026: os blocos dos relatórios e dos painéis acham o indicador por ele). */
  id?: string;
  /** O nome do departamento (07/12/2026, a Reformulação dos Indicadores; antes, o grupo): "Produção (Matriz)"… ou "Consolidado". */
  grupo: string;
  /** O tipo (07/12/2026): RESULTADOS, PERFORMANCE, EFICIENCIA, OPERACAO ou PRECIFICACAO. */
  tipo?: string;
  /** O departamento (nulo: o Consolidado) e a ordem dentro dele e do tipo (07/12/2026). */
  departamentoId?: string | null;
  ordem?: number;
  /** O número do indicador no grupo, como na planilha; vazio nos indicadores principais do grupo. */
  numero: string;
  nome: string;
  /** ↑ quanto maior melhor, ↓ quanto menor melhor, = acompanhamento, - sem sentido. */
  sentido: string;
  unidade: string;
  metodologia: string;
  acumulado: "ACUM" | "ATUAL";
  calculo: Calculo;
  /** A fórmula sobre a soma de cada item nos meses com valor (o acumulado SOMA do cadastro Estrutura dos Indicadores). */
  reavaliar?: (somas: Record<string, number>) => number | null;
  /**
   * O Percentual sob o Valor (07/12/2026, a Reformulação dos Indicadores; antes, o do cadastro do Painel de Bordo): o percentual que o
   * card mostra sob o valor, como o (/RL), com 1 ou 2 casas; o do mês vem em cada parte (`pct`), e o acumulado, desta conta.
   */
  percentual?: { casas: 1 | 2; acumular: (partes: Array<Parte | null>) => number | null };
  /** O acumulado é o da Fórmula do Acumulado no último mês com valor (o modo FORMULA, 23/10/2026). */
  porFormula?: true;
};

/** a ÷ b; sem divisor (zero ou sem dado), sem valor. */
const divide = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? a / b : null);
const finito = (x: number) => (Number.isFinite(x) ? x : null);
/** Os quadros de lotação que as eficiências da operação usam, pelo ID (19/11/2026; antes, o nome montado pelo quadro). */
const QUADROS = {
  "MO Direta": { Matriz: IND.QL_DIRETA_MATRIZ, Filial: IND.QL_DIRETA_FILIAL, Total: IND.QL_DIRETA_TOTAL },
  "MO Indireta": { Matriz: IND.QL_INDIRETA_MATRIZ, Filial: IND.QL_INDIRETA_FILIAL, Total: IND.QL_INDIRETA_TOTAL },
  "MO Geral": { Matriz: IND.QL_GERAL_MATRIZ, Filial: IND.QL_GERAL_FILIAL, Total: IND.QL_GERAL_TOTAL },
} as const;
type Quadro = keyof typeof QUADROS;
const lotacao = (m: DadosDoMes, id: string) => m.importado(nomeDo(id)) ?? NaN;

/** Volume (ou receita) por colaborador do quadro; o acumulado pondera pelo volume (ou pela receita), como a planilha. */
const porColaborador =
  (numerador: (m: DadosDoMes) => number, quadro: (m: DadosDoMes) => number, escala = 1): Calculo =>
  (m) => {
    const n = numerador(m);
    const q = divide(n, quadro(m));
    return { valor: q === null ? null : q / escala, peso: n };
  };
const receitaProducao = (u: number) => (m: DadosDoMes) => m.dre(u, COD.RLPF);

/** Eficiência da operação da Matriz e da Filial juntas: o acumulado pondera os acumulados de cada uma pela receita (célula Q100 da aba Realizado). */
const operacaoTotal =
  (quadro: Quadro): Calculo =>
  (m) => {
    const q = QUADROS[quadro];
    const matriz = porColaborador(receitaProducao(1), (x) => lotacao(x, q.Matriz), 1000)(m);
    const filial = porColaborador(receitaProducao(2), (x) => lotacao(x, q.Filial), 1000)(m);
    const total = porColaborador((x) => x.dre(1, COD.RLPF) + x.dre(2, COD.RLPF), (x) => lotacao(x, q.Total), 1000)(m);
    return { valor: total.valor, componentes: [matriz, filial].map((p) => ({ valor: p.valor, peso: p.peso ?? 0 })) };
  };

/**
 * GME 4 (aba Realizado do INDICADORES DE RESULTADO, linhas 112 e 113): o volume do mês sobre a capacidade de produção,
 * que é a meta de Produção (Vol.): Total do mês (Metas!M7). A demanda gerada só tem valor no mês com a Venda: Total, e
 * o acumulado pondera pela venda; a expedida pondera pela expedição.
 */
const sobreCapacidade = (volume: (m: DadosDoMes) => number | null, peso: (m: DadosDoMes) => number | null): Calculo => (m) => {
  const p = peso(m);
  if (p === null || !Number.isFinite(p)) return { valor: null };
  return { valor: divide(volume(m) ?? NaN, m.meta?.(nomeDo(IND.PRODUCAO_TOTAL)) ?? NaN), peso: p };
};

/**
 * GME 8 (linhas 114 e 115): o realizado de janeiro até o mês sobre o orçado do mesmo período (as metas importadas,
 * pelo nome do indicador); o acumulado é o do último mês.
 */
const atingimentoAcumulado = (id: string, realizado: (m: DadosDoMes) => number | null): Calculo => (m) => {
  if (realizado(m) === null) return { valor: null };
  const meses = [...(m.anteriores ?? []), m];
  const soma = meses.reduce((s, x) => s + (realizado(x) ?? 0), 0);
  const nome = nomeDo(id);
  const orcado = meses.reduce((s, x) => s + (x.meta?.(nome) ?? 0), 0);
  return { valor: divide(soma, orcado) };
};

/** A conta de uma eficiência da operação total, por extenso (14/12/2026: a Metodologia do Cálculo do Sistema na tela). */
const descricaoDaOperacaoTotal = (quadro: Quadro) => () => {
  const q = QUADROS[quadro];
  return `(a Receita Líquida do Pré-Fabricado da Matriz + a da Filial) ÷ ${nomeDo(q.Total)} ÷ 1.000; no acumulado, a média das eficiências de cada mês da Matriz (a receita dela ÷ ${nomeDo(q.Matriz)}) e da Filial (÷ ${nomeDo(q.Filial)}), ponderada pela receita de cada uma`;
};
/** A capacidade de produção dos GME 4, por extenso. */
const capacidade = () => `a capacidade de produção (o orçado de ${nomeDo(IND.PRODUCAO_TOTAL)} no mês)`;

/**
 * Os indicadores com a conta no código (modo SISTEMA). Desde 23/10/2026, a Metodologia os expressa (o Acumulado no Ano dos
 * itens e a Fórmula do Acumulado), e o cadastro passou a usá-la; o modo fica para voltar atrás. Pelo ID do indicador
 * (19/11/2026): a troca do nome não os desliga. `descricao` (14/12/2026, pedido do Adão: "cálculo do sistema significa o quê,
 * exatamente?"): a conta por extenso, que a coluna Metodologia do cadastro mostra (com os nomes atuais dos indicadores citados). Os
 * Atingimentos do FCOL e da MC (os GME 8) passaram à Metodologia no mesmo dia (migração 20261214160000); ficam aqui para quem voltar.
 */
const CALCULOS_PELO_ID: Record<string, { calculo: Calculo; acumulado: "ACUM" | "ATUAL"; descricao: () => string }> = {
  [IND.EFICIENCIA_OPERACAO_DIRETA_TOTAL]: { calculo: operacaoTotal("MO Direta"), acumulado: "ACUM", descricao: descricaoDaOperacaoTotal("MO Direta") },
  [IND.EFICIENCIA_OPERACAO_INDIRETA_TOTAL]: { calculo: operacaoTotal("MO Indireta"), acumulado: "ACUM", descricao: descricaoDaOperacaoTotal("MO Indireta") },
  [IND.EFICIENCIA_OPERACAO_GERAL_TOTAL]: { calculo: operacaoTotal("MO Geral"), acumulado: "ACUM", descricao: descricaoDaOperacaoTotal("MO Geral") },
  [IND.MEDIA_DEMANDA_GERADA]: {
    calculo: sobreCapacidade((m) => m.importado(nomeDo(IND.DEMANDA_FABRICACAO)), (m) => m.importado(nomeDo(IND.VENDA_TOTAL))),
    acumulado: "ACUM",
    descricao: () =>
      `${nomeDo(IND.DEMANDA_FABRICACAO)} ÷ ${capacidade()}, só nos meses com ${nomeDo(IND.VENDA_TOTAL)}; no acumulado, a média dos meses ponderada por ${nomeDo(IND.VENDA_TOTAL)}`,
  },
  [IND.MEDIA_DEMANDA_EXPEDIDA]: {
    calculo: sobreCapacidade((m) => finito(m.dre(0, L.EXPEDICAO)), (m) => finito(m.dre(0, L.EXPEDICAO))),
    acumulado: "ACUM",
    descricao: () => `a Expedição do Pré-Fabricado do mês (a DRE do Consolidado, em m³) ÷ ${capacidade()}; no acumulado, a média dos meses ponderada pela expedição`,
  },
  [IND.ATINGIMENTO_FCOL]: {
    calculo: atingimentoAcumulado(IND.FCOL, (m) => m.importado(nomeDo(IND.FCOL))),
    acumulado: "ATUAL",
    descricao: () => `${nomeDo(IND.FCOL)} de janeiro até o mês ÷ o orçado do mesmo período; o acumulado é o do último mês`,
  },
  [IND.ATINGIMENTO_MC]: {
    calculo: atingimentoAcumulado(IND.MC_TOTAL, (m) => finito(m.dre(0, L.MC))),
    acumulado: "ATUAL",
    descricao: () => `${nomeDo(IND.MC_TOTAL)} de janeiro até o mês ÷ o orçado do mesmo período; o acumulado é o do último mês`,
  },
};

/** O cálculo do sistema do indicador (pelo ID; sem ele, pelo nome atual), ou nulo. */
export function calculoDoSistema(indicador: { id?: string | null; nome: string }) {
  const id = indicador.id && CALCULOS_PELO_ID[indicador.id] ? indicador.id : idPeloNome(indicador.nome);
  return id ? (CALCULOS_PELO_ID[id] ?? null) : null;
}

/** A Metodologia de um indicador no Cálculo do Sistema, por extenso (14/12/2026): "Cálculo do sistema: …" (sem a conta, só o rótulo). */
export function metodologiaDoSistema(indicador: { id?: string | null; nome: string }) {
  const s = calculoDoSistema(indicador);
  return s ? `Cálculo do sistema: ${s.descricao()}` : "Cálculo do sistema";
}

/** O acumulado dos meses (as partes de cada mês, em ordem; null no mês sem dado). */
export function acumular(i: Pick<Indicador, "acumulado" | "reavaliar" | "porFormula">, partes: Array<Parte | null>): number | null {
  const comDado = partes.filter((p): p is Parte => p !== null && (p.valor !== null || !!p.componentes));
  if (comDado.length === 0) return null;
  if (i.porFormula) return comDado[comDado.length - 1].acumulado ?? null;
  if (i.acumulado === "ATUAL") return comDado[comDado.length - 1].valor;
  if (i.reavaliar && comDado.every((p) => p.operandos)) {
    // Os meses com todos os itens com valor (07/12/2026, a Reformulação dos Indicadores): também os em que a conta do mês não se faz
    // (a divisão por zero, como a receita zerada num mês com custo), como no antigo Painel de Bordo e nos Custos Operacionais — o custo
    // desse mês entra na soma do acumulado.
    const comItens = partes.filter((p): p is Parte => p !== null && !!p.operandos && Object.values(p.operandos).every((v) => Number.isFinite(v)));
    const somas: Record<string, number> = {};
    for (const p of comItens) for (const [k, v] of Object.entries(p.operandos!)) somas[k] = (somas[k] ?? 0) + v;
    return i.reavaliar(somas);
  }
  const itens = comDado.flatMap((p): Array<{ valor: number | null; peso?: number }> => p.componentes ?? [p]).filter((p) => p.valor !== null);
  if (itens.every((p) => p.peso === undefined)) return itens.reduce((s, p) => s + p.valor!, 0);
  const pesados = itens.filter((p) => p.peso !== undefined && Number.isFinite(p.peso));
  const soma = pesados.reduce((s, p) => s + p.peso!, 0);
  return soma === 0 ? null : pesados.reduce((s, p) => s + p.valor! * p.peso!, 0) / soma;
}
