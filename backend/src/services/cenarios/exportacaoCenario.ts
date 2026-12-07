import { limparNome, nomeDoDepartamento, TIPO_ZIP, zipDeArquivos } from "../../lib/arquivosExportados.js";
import { coluna, ESTILO, gerarXlsx, nomesDasAbas, type AbaEscrita, type Celula } from "../../lib/xlsxEscrita.js";
import { estrutura } from "../dre/dreService.js";
import { arquivoDeResultados, identificacaoLivre, linhaComUnitario, type Bloco, type Formato } from "../relatorios/exportacaoRelatoriosService.js";
import { agrupamentoDaVisao } from "../relatorios/custosDeServicosAgrupados.js";
import { CenarioError, cenariosService, rotuloVersao } from "./cenariosService.js";
import { abaConsolidado, juntarOrigem, type OrigensDasContas } from "./consolidadoDosCentros.js";
import { ehContaDeEncargos, ehContaDeRemuneracoesCLT, indicadorDosEncargos } from "./encargosCenario.js";

type Usuario = NonNullable<Parameters<typeof cenariosService.obter>[1]>;

const VISOES: Array<{ visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; nome: string }> = [
  { visao: 0, nome: "Consolidado" },
  { visao: 1, nome: "Matriz" },
  { visao: 2, nome: "Filial" },
  { visao: 3, nome: "Serviços" },
  { visao: 4, nome: "Despesas" },
  // O Extra-Operacional (27/11/2026, o teste da separação), entre Despesas e o RN, como nas abas.
  { visao: 6, nome: "Extra-Operacional" },
  { visao: 5, nome: "RN" },
  // A Leben (27/11/2026), depois do RN, como nas abas.
  { visao: 7, nome: "Leben" },
];
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** A aba Departamentos dos analíticos (23/11/2026): o Consolidado com os departamentos abertos pelos grupos de centros. */
/** A aba Linhas dos analíticos (07/12/2026): a linha da tela ou todas as das unidades que o perfil lê. */
export type EscopoResultadosDoCenario =
  | { tipo: "visao"; visao: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 }
  | { tipo: "unidades" }
  | { tipo: "departamentos" }
  | { tipo: "linha"; linhaId: string; unidades: number[] }
  | { tipo: "linhas"; unidades: number[] };
export type EscopoCentrosDoCenario = { tipo: "centro"; grupo: string } | { tipo: "centros" } | { tipo: "centrosArquivos" };

/** "Cenário Orgânico VER00 (2027)": o nome do cenário nos arquivos. */
const nomeDoCenario = (c: { nome: string; versao: number; ano: number }) => `${/^cen[aá]rio/i.test(c.nome) ? "" : "Cenário "}${c.nome} ${rotuloVersao(c.versao)} (${c.ano})`;

/**
 * A exportação dos cenários (14/10/2026), como a de Resultados Empresariais: a DRE do cenário (a visão na tela ou as sete,
 * uma por aba no Excel ou por página no PDF, no mesmo formato) e, nos analíticos, os centros de custo em Excel (o
 * centro na tela, todos numa planilha — um por aba, com o Consolidado na primeira (15/10/2026) — ou um arquivo por
 * centro, num ZIP, com o departamento e o centro no nome).
 */
export const exportacaoCenarioService = {
  async resultados(id: string, escopo: EscopoResultadosDoCenario, formato: Formato, usuario: Usuario) {
    const c = await cenariosService.obter(id, usuario);
    const visoes = escopo.tipo === "unidades" ? VISOES : escopo.tipo === "visao" ? VISOES.filter((v) => v.visao === escopo.visao) : [];
    const bs: Bloco[] = [];
    let comparado: { nome: string; ano: number } | null = null;
    if (escopo.tipo === "departamentos") {
      // As linhas dos centros sem o comparativo (um comparado sintético) ficam com as colunas dele vazias.
      const dados = await cenariosService.departamentosDosResultados(id, usuario);
      // Sem o R$/m³ (02/12/2026, pedido do Adão, como na tela): é a DRE do Consolidado.
      // O CS agrupado (03/12/2026, pedido do Adão: como a tela), na visão consolidada.
      bs.push({
        nome: "Departamentos",
        titulo: `${nomeDoCenario(c)} · Departamentos`,
        dados,
        comparado: dados.comparado ? { rotulo: dados.comparado.rotulo } : null,
        semUnitario: true,
        agrupamento: agrupamentoDaVisao(0),
      });
      comparado = dados.comparado;
    }
    if (escopo.tipo === "linha" || escopo.tipo === "linhas") {
      // A aba Linhas (07/12/2026), como a de Resultados Empresariais: uma aba (ou página) por linha, com o R$/m³ só nas linhas que o
      // têm e a DRE de Serviços agrupada, como a tela.
      const ids = escopo.tipo === "linha" ? [escopo.linhaId] : (await cenariosService.linhasDosResultados(id, escopo.unidades, usuario)).linhas.map((l) => l.id);
      for (const linhaId of ids) {
        const dados = await cenariosService.linhaDosResultados(id, linhaId, escopo.unidades, usuario);
        const nome = `${dados.linha.nome} (${dados.linha.nomeUnidade})`;
        bs.push({
          nome,
          titulo: `${nomeDoCenario(c)} · Linha ${nome}`,
          dados,
          // Com um comparado analítico (07/12/2026), o total dele e as variações, como nas outras abas.
          comparado: dados.comparado ? { rotulo: dados.comparado.rotulo } : null,
          semUnitario: !linhaComUnitario(dados.linha.codigo),
          agrupamento: agrupamentoDaVisao(dados.linha.unidade),
        });
        comparado ??= dados.comparado;
      }
    }
    for (const v of visoes) {
      const dados = await cenariosService.resultados(id, v.visao, usuario);
      // Com um cenário comparado (23/11/2026, pedido do Adão), o total dele e as variações, com o rótulo da tela.
      // O Consolidado sem o R$/m³ (27/11/2026 na tela; 02/12/2026 no arquivo, pedido do Adão).
      // O CS agrupado no Consolidado e em Serviços (03/12/2026, pedido do Adão: como a tela; em Serviços, o Frete e Descarga sobre a
      // Receita Líquida de Serviços).
      bs.push({
        nome: v.nome,
        titulo: `${nomeDoCenario(c)} · ${v.nome}`,
        dados,
        comparado: dados.comparado ? { rotulo: dados.comparado.rotulo } : null,
        semUnitario: v.visao === 0,
        agrupamento: agrupamentoDaVisao(v.visao),
      });
      comparado ??= dados.comparado;
    }
    const ident = identificacaoLivre(`${nomeDoCenario(c)} · os doze meses do exercício${comparado ? ` · comparado com ${comparado.nome} (${comparado.ano})` : ""}`, usuario.nome);
    if (!bs.length) throw new CenarioError(404, "Nenhuma linha das unidades que o seu perfil lê.");
    const nomeVisao = escopo.tipo === "unidades" ? "todas as unidades" : escopo.tipo === "linhas" ? "todas as linhas" : escopo.tipo === "linha" ? `linha ${bs[0].nome}` : bs[0].nome;
    return arquivoDeResultados(bs, ident, formato, `${nomeDoCenario(c)} - ${nomeVisao}`, limparNome(`${nomeDoCenario(c)} - ${nomeVisao}.${formato}`));
  },

  async centros(id: string, escopo: EscopoCentrosDoCenario, usuario: Usuario) {
    const c = await cenariosService.obter(id, usuario);
    const lista = await cenariosService.centros(id, usuario);
    // Todos: os grupos com valor no cenário.
    const grupos = escopo.tipo === "centro" ? lista.grupos.filter((g) => g.grupo === escopo.grupo) : lista.grupos.filter((g) => g.total !== 0);
    if (!grupos.length) throw new CenarioError(404, escopo.tipo === "centro" ? "Grupo de centros de custo não encontrado." : "Nenhum centro de custo com valor no cenário.");
    const geracao = identificacaoLivre("", usuario.nome).geracao;
    const abas: Array<{ aba: AbaEscrita; departamento: string; grupo: string; contas: ContasDaAba }> = [];
    for (const g of grupos) {
      const dados = await cenariosService.centro(id, g.grupo, usuario);
      const departamento = nomeDoDepartamento(g.departamento);
      const contas: ContasDaAba = [];
      abas.push({ grupo: g.grupo, departamento, contas, aba: abaDoCentro(g.grupo, departamento, g.destino, nomeDoCenario(c), geracao, lista.meses, dados, contas) });
    }
    const nomeBase = nomeDoCenario(c);
    if (escopo.tipo === "centrosArquivos") {
      const conteudo = zipDeArquivos(abas.map((a) => ({ nome: `${a.departamento} - ${a.grupo} - ${nomeBase}.xlsx`, conteudo: gerarXlsx([a.aba], `${nomeBase} - ${a.grupo}`) })));
      return { nomeArquivo: limparNome(`${nomeBase} - centros de custo (um arquivo por centro).zip`), tipo: TIPO_ZIP, conteudo, visoes: abas.map((a) => a.grupo) };
    }
    const nomeVisao = escopo.tipo === "centro" ? `${abas[0].departamento} - ${abas[0].grupo}` : "todos os centros de custo";
    const planilhas = abas.map((a) => a.aba);
    if (escopo.tipo === "centros") {
      // O Consolidado na primeira aba (15/10/2026), com as fórmulas apontando para os nomes finais das abas.
      const nomes = nomesDasAbas(["Consolidado", ...planilhas.map((p) => p.nome)]);
      const origens: OrigensDasContas = new Map();
      const colunas = lista.meses.map((_, k) => coluna(2 + k));
      abas.forEach((a, i) => {
        a.aba.nome = nomes[i + 1];
        for (const x of a.contas) juntarOrigem(origens, x.codigo, { aba: a.aba.nome, linha: x.linha, colunas, valores: x.valores });
      });
      planilhas.unshift(
        abaConsolidado({
          est: await estrutura(),
          informacoes: [
            `${nomeBase} · ${geracao}`,
            "A DRE das contas dos centros de custo: cada conta é a soma dela nas abas dos centros (em fórmulas: acompanha os valores das abas); as atribuições, os grupos e o total somam as contas. Confira com a DRE do cenário (tela Resultados / Consolidado): o total bate (com a caixa Aplicar ao Recalcular, a DRE tem os reajustes, e estas abas, os valores das premissas, sem eles); por conta, a parte dos rateios que vai para Serviços (Metalurgia, Armadura e Acompanhamento) está, na DRE, nas contas da CSM ou da CSC. O Quadro de Lotação e os percentuais dos Encargos e Benefícios não entram; a conta Encargos e Benefícios entra com os Benefícios Adicionais (nas abas, em linhas separadas).",
          ],
          rotulos: lista.meses.map((m) => m.rotulo),
          total: [0, lista.meses.length - 1],
          origens,
          rodape: `${nomeBase} · Consolidado`,
        }),
      );
    }
    return { nomeArquivo: limparNome(`${nomeBase} - ${nomeVisao}.xlsx`), tipo: XLSX, conteudo: gerarXlsx(planilhas, `${nomeBase} - ${nomeVisao}`), visoes: abas.map((a) => a.grupo) };
  },
};

/** As contas de uma aba de centro, para o Consolidado: o código, a linha na aba e os doze meses. */
type ContasDaAba = Array<{ codigo: string; linha: number; valores: number[] }>;

/**
 * A aba de um grupo de centros (19/10/2026: como a tabela Premissas da tela): o Quadro de Lotação (Colaboradores CLT e PJ
 * e o Total de Colaboradores, em fórmula; no total, a média), os Encargos e Benefícios (os percentuais e os Benefícios
 * Adicionais) e as contas por atribuição, nos doze meses e no total. A conta Encargos e Benefícios vai em fórmula:
 * base × [(INSS + FGTS + Férias + Décimo Terceiro) + (INSS + FGTS) × (Férias + Décimo Terceiro)] (+ Benefícios Adicionais até 17/11/2026)
 * (20/10/2026: com a incidência sobre as provisões; a base = Remunerações CLT + Horas Extras; os benefícios, na mão de obra
 * da atribuição do grupo); os subtotais e o total somam as contas, também em fórmula. Desde 09/11/2026 (o Quadro de Lotação
 * do cenário), o FGTS em duas linhas (Aprendiz e CLT) e, nos grupos com linhas no Quadro de Lotação, os colaboradores e as
 * remunerações vindos de lá. Desde 11/11/2026, os Colaboradores Aprendizes e Estagiários antes dos CLT (o Total soma os
 * quatro). Desde 12/11/2026 (pedido do Adão), os Salários de cada tipo (Aprendizes, Estagiários, CLT e PJ; antes, os dos
 * Aprendizes e dos Estagiários de cada mão de obra): na mão de obra principal do grupo, as Remunerações CLT são a soma dos
 * três primeiros e as PJ, os Salários PJ, em fórmula; os Encargos e Benefícios dela tiram da base os Salários dos
 * Estagiários e aplicam o FGTS Aprendiz aos Salários dos Aprendizes. Desde 17/11/2026 (pedido do Adão), a conta Encargos e
 * Benefícios da mão de obra da atribuição do grupo vai sem os Benefícios Adicionais (a soma das duas linhas é a conta na
 * DRE): o subtotal da atribuição e o Total do Centro os somam, e o Consolidado soma as duas linhas na conta.
 */
function abaDoCentro(
  grupo: string,
  departamento: string,
  destino: string,
  cenario: string,
  geracao: string,
  meses: Array<{ rotulo: string }>,
  dados: Awaited<ReturnType<typeof cenariosService.centro>>,
  contasDaAba: ContasDaAba,
): AbaEscrita {
  const soma = (vs: number[]) => vs.reduce((s, v) => s + v, 0);
  const arred = (v: number) => Math.round(v * 100) / 100;
  const num = (v: number | null, destaque: boolean, formula?: string, percentual = false): Celula => ({
    valor: v === null ? null : percentual ? v : arred(v),
    estilo: percentual ? (destaque ? ESTILO.destaquePercentual : ESTILO.itemPercentual) : destaque ? ESTILO.destaqueNumero : ESTILO.itemNumero,
    formula,
  });
  // Os valores calculados pelo SIG (27/11/2026): no amarelo claro; os percentuais com duas casas.
  const calculado = (v: number | null, percentual = false, formula?: string): Celula => ({
    valor: v === null ? null : percentual ? v : arred(v),
    estilo: percentual ? ESTILO.itemPercentualCalculado : ESTILO.itemNumeroCalculado,
    formula,
  });
  const cab = (t: string) => ({ valor: t, estilo: ESTILO.cabecalhoDireita });
  const cMes = (k: number) => coluna(2 + k);
  const [cJan, cDez] = [cMes(0), cMes(11)];
  const linhas: Celula[][] = [
    [{ valor: `Centro de Custo ${grupo}`, estilo: ESTILO.titulo }],
    [{ valor: `${cenario} · ${departamento} · destino: ${destino}`, estilo: ESTILO.informacao }],
    [{ valor: `Centros: ${dados.grupo.centros.map((x) => `${x.codigo ?? "sem código"} ${x.nome}`).join("; ")}`, estilo: ESTILO.informacao }],
    [{ valor: geracao, estilo: ESTILO.informacao }],
    [],
    [{ valor: "Premissas", estilo: ESTILO.cabecalho }, { valor: "Linha", estilo: ESTILO.cabecalho }, ...meses.map((m) => cab(m.rotulo)), cab("Total")],
  ];
  const cabecalho = linhas.length;
  // A linha seguinte (1 a n, como no Excel).
  const proxima = () => linhas.length + 1;
  const secao = (titulo: string, detalhe: string | null = null) =>
    linhas.push([{ valor: titulo, estilo: ESTILO.destaque }, { valor: detalhe, estilo: ESTILO.destaque }, ...meses.map(() => ({ valor: null, estilo: ESTILO.destaque })), { valor: null, estilo: ESTILO.destaque }]);

  // O quadro de lotação: os colaboradores de cada mês; no total, a média.
  secao("Quadro de Lotação", `Entra em: ${dados.lotacao.quadro}`);
  // Com linhas no Quadro de Lotação do cenário (09/11/2026), os colaboradores vêm de lá.
  const doQuadro = dados.lotacao.linhasDoQuadro > 0 ? " (do Quadro de Lotação)" : "";
  // Os colaboradores (11/11/2026: com linhas no Quadro de Lotação, os Aprendizes e os Estagiários antes dos CLT); no total, a média.
  const series = [
    ...(dados.lotacao.aprendizes ? [["Colaboradores Aprendizes", dados.lotacao.aprendizes.valores] as const] : []),
    ...(dados.lotacao.estagiarios ? [["Colaboradores Estagiários", dados.lotacao.estagiarios.valores] as const] : []),
    ["Colaboradores CLT", dados.lotacao.clt.valores] as const,
    ["Colaboradores PJ", dados.lotacao.pj.valores] as const,
  ];
  const linhasDaLotacao: number[] = [];
  for (const [rotulo, valores] of series) {
    const r = proxima();
    linhasDaLotacao.push(r);
    linhas.push([{ valor: null, estilo: ESTILO.item }, { valor: `${rotulo}${doQuadro}`, estilo: ESTILO.item }, ...valores.map((v) => num(v, false)), num(soma(valores) / 12, false, `AVERAGE(${cJan}${r}:${cDez}${r})`)]);
  }
  const rTot = proxima();
  const totalLot = Array.from({ length: 12 }, (_, k) => soma(series.map(([, valores]) => valores[k] ?? 0)));
  linhas.push([
    { valor: null, estilo: ESTILO.destaque },
    { valor: "Total de Colaboradores", estilo: ESTILO.destaque },
    ...totalLot.map((v, k) => num(v, true, linhasDaLotacao.map((r) => `${cMes(k)}${r}`).join("+"))),
    num(soma(totalLot) / 12, true, `AVERAGE(${cJan}${rTot}:${cDez}${rTot})`),
  ]);
  // Os Salários de cada tipo de colaborador (12/11/2026; os valores do Quadro de Lotação do cenário); no total, a soma.
  const linhaDoSalario = new Map<string, number>();
  for (const s of dados.salarios) {
    const r = proxima();
    linhaDoSalario.set(s.tipo, r);
    linhas.push([{ valor: null, estilo: ESTILO.item }, { valor: `${s.rotulo}${doQuadro}`, estilo: ESTILO.item }, ...s.valores.map((v) => num(v, false)), num(soma(s.valores), false, `SUM(${cJan}${r}:${cDez}${r})`)]);
  }
  const salario = (tipo: string, k: number) => `${cMes(k)}${linhaDoSalario.get(tipo)}`;

  // Os encargos e benefícios: os percentuais (em fração, no formato %; no total, a média) e os Benefícios Adicionais (R$).
  secao(
    "Encargos e Benefícios",
    "Conta Encargos e Benefícios = base × [(INSS + FGTS CLT + Férias + 13º) + (INSS + FGTS CLT) × (Férias + 13º)] + (FGTS Aprendiz − FGTS CLT) × Salários dos Aprendizes × (1 + Férias + 13º); base = Remunerações CLT + Horas Extras − Salários dos Estagiários. Os Benefícios Adicionais e os Benefícios Padrão (a soma dos Benefícios das linhas do Quadro de Lotação do grupo) ficam fora dela: a soma das três linhas é a conta na DRE (o subtotal da atribuição e o Total do Centro os somam). Calculados pelo SIG, em amarelo: os Encargos Trabalhistas (a soma das contas Encargos e Benefícios), os Encargos por Folha (÷ as Remunerações CLT), os Benefícios Padrão e os Benefícios por Colaborador ((Padrão + Adicionais) ÷ o Total de Colaboradores).",
  );
  const linhaDoItem = new Map<string, number>();
  // As linhas calculadas dos Encargos e Benefícios (27/11/2026, pedido do Adão): os Encargos Trabalhistas, os Encargos por Folha e os
  // Benefícios por Colaborador, no amarelo claro; as fórmulas entram depois das contas, que vêm abaixo delas.
  const calculadas = new Map<string, { r: number; meses: Celula[]; total: Celula }>();
  for (const e of dados.encargos) {
    const r = proxima();
    linhaDoItem.set(e.item, r);
    const percentual = e.und === "%";
    const valores = e.valores.map((v) => (v === null ? null : percentual ? v / 100 : v));
    if (indicadorDosEncargos(e.item)) {
      const total = e.item === "ENCARGOS_TRABALHISTAS" ? soma(valores.map((v) => v ?? 0)) : e.total === undefined || e.total === null ? null : percentual ? e.total / 100 : e.total;
      const meses = valores.map((v) => calculado(v, percentual));
      const celulaDoTotal = calculado(total, percentual);
      calculadas.set(e.item, { r, meses, total: celulaDoTotal });
      linhas.push([{ valor: null, estilo: ESTILO.item }, { valor: `${e.rotulo} (calculada)`, estilo: ESTILO.item }, ...meses, celulaDoTotal]);
      continue;
    }
    const doze = valores.map((v) => v ?? 0);
    linhas.push([
      { valor: null, estilo: ESTILO.item },
      { valor: e.rotulo, estilo: ESTILO.item },
      // Os Benefícios Padrão (do Quadro de Lotação) no amarelo claro dos calculados (27/11/2026).
      ...doze.map((v) => (e.calculado ? calculado(v, percentual) : num(v, false, undefined, percentual))),
      percentual ? num(soma(doze) / 12, false, `AVERAGE(${cJan}${r}:${cDez}${r})`, true) : num(soma(doze), false, `SUM(${cJan}${r}:${cDez}${r})`),
    ]);
  }
  // O fator (20/10/2026): (INSS + FGTS) + (Férias + 13º) + (INSS + FGTS) × (Férias + 13º).
  const percentuais = (k: number) => {
    const c = (item: string) => `${cMes(k)}${linhaDoItem.get(item)}`;
    const [folha, provisoes] = [`(${c("INSS")}+${c("FGTS")})`, `(${c("FERIAS")}+${c("DECIMO_TERCEIRO")})`];
    return `${folha}+${provisoes}+${folha}*${provisoes}`;
  };

  // Os Benefícios Adicionais do grupo (17/11/2026): a linha deles nos Encargos e Benefícios.
  const beneficiosDoGrupo = dados.encargos.find((e) => e.item === "BENEFICIOS") ?? null;
  // E os Benefícios Padrão (21/11/2026), do Quadro de Lotação: somam como os Benefícios Adicionais.
  const padraoDoGrupo = dados.encargos.find((e) => e.item === "BENEFICIOS_PADRAO") ?? null;
  // As contas por atribuição; a Encargos e Benefícios em fórmula, das linhas da mesma atribuição.
  const atribuicoes = [...new Set(dados.contas.map((x) => x.atribuicao))];
  const linhaDaContaNaAba = new Map<string, number>();
  const total = Array<number>(12).fill(0);
  const subtotais: number[] = [];
  for (const a of atribuicoes) {
    const contas = dados.contas.filter((x) => x.atribuicao === a);
    // Os Benefícios Adicionais (17/11/2026): fora da conta Encargos e Benefícios, somam no subtotal da atribuição dela.
    const beneficios = contas.some((x) => x.comBeneficios) ? beneficiosDoGrupo : null;
    const padrao = contas.some((x) => x.comBeneficios) ? padraoDoGrupo : null;
    const sub = Array.from({ length: 12 }, (_, k) => soma(contas.map((x) => x.valores[k])) + (beneficios?.valores[k] ?? 0) + (padrao?.valores[k] ?? 0));
    sub.forEach((v, k) => (total[k] += v));
    const rSub = proxima();
    subtotais.push(rSub);
    const [primeira, ultima] = [rSub + 1, rSub + contas.length];
    linhas.push([
      { valor: a, estilo: ESTILO.destaque },
      { valor: null, estilo: ESTILO.destaque },
      ...sub.map((v, k) =>
        num(v, true, `SUM(${cMes(k)}${primeira}:${cMes(k)}${ultima})${beneficios ? `+${cMes(k)}${linhaDoItem.get("BENEFICIOS")}` : ""}${padrao ? `+${cMes(k)}${linhaDoItem.get("BENEFICIOS_PADRAO")}` : ""}`),
      ),
      num(soma(sub), true, `SUM(${cJan}${rSub}:${cDez}${rSub})`),
    ]);
    const linhaDaConta = new Map(contas.map((x, i) => [x.codigo, primeira + i]));
    // As contas de base da Encargos e Benefícios desta atribuição (o prefixo "CPP.MOD"…).
    const prefixo = (codigo: string) => codigo.split(".").slice(0, 2).join(".");
    for (const x of contas) {
      const r = proxima();
      linhaDaContaNaAba.set(x.codigo, r);
      const rem = linhaDaConta.get(`${prefixo(x.codigo)}.REMUNERACOES_CLT`);
      const he = linhaDaConta.get(`${prefixo(x.codigo)}.HORAS_EXTRAS`);
      // Na mão de obra principal (12/11/2026: a que recebe as remunerações do Quadro de Lotação), os salários do grupo.
      const daPrincipal = !!dados.principal && prefixo(x.codigo) === dados.principal;
      // 09/11/2026: a diferença do FGTS dos aprendizes sobre os salários deles, com a incidência nas provisões.
      const aprendizes = (k: number) => {
        if (!daPrincipal) return "";
        const c = (item: string) => `${cMes(k)}${linhaDoItem.get(item)}`;
        return `+(${c("FGTS_APRENDIZ")}-${c("FGTS")})*${salario("aprendizes", k)}*(1+${c("FERIAS")}+${c("DECIMO_TERCEIRO")})`;
      };
      // 11/11/2026: os salários dos estagiários saem da base.
      const estagiarios = (k: number) => (daPrincipal ? `-${salario("estagiarios", k)}` : "");
      // As Remunerações da mão de obra principal (12/11/2026): CLT, os Salários dos Aprendizes, dos Estagiários e CLT; PJ, os Salários PJ.
      const remuneracao = (k: number) =>
        !daPrincipal || !x.doQuadro
          ? undefined
          : x.codigo.endsWith(".REMUNERACOES_PJ")
            ? salario("pj", k)
            : ["aprendizes", "estagiarios", "clt"].map((t) => salario(t, k)).join("+");
      const formula = (k: number) =>
        x.calculada && !x.doQuadro
          ? `(${rem ? `${cMes(k)}${rem}` : "0"}+${he ? `${cMes(k)}${he}` : "0"}${estagiarios(k)})*(${percentuais(k)})${aprendizes(k)}`
          : remuneracao(k);
      linhas.push([
        { valor: null, estilo: ESTILO.item },
        { valor: x.doQuadro ? `${x.descricao} (do Quadro de Lotação)` : x.calculada ? `${x.descricao} (calculada)` : x.descricao, estilo: ESTILO.item },
        ...x.valores.map((v, k) => num(v, false, formula(k))),
        num(soma(x.valores), false, `SUM(${cJan}${r}:${cDez}${r})`),
      ]);
      contasDaAba.push({ codigo: x.codigo, linha: r, valores: x.valores.map(arred) });
      // Os Benefícios Adicionais (17/11/2026) somam na conta no Consolidado.
      if (x.comBeneficios && beneficiosDoGrupo) contasDaAba.push({ codigo: x.codigo, linha: linhaDoItem.get("BENEFICIOS")!, valores: beneficiosDoGrupo.valores.map((v) => arred(v ?? 0)) });
      if (x.comBeneficios && padraoDoGrupo) contasDaAba.push({ codigo: x.codigo, linha: linhaDoItem.get("BENEFICIOS_PADRAO")!, valores: padraoDoGrupo.valores.map((v) => arred(v ?? 0)) });
    }
  }
  // As fórmulas das linhas calculadas (27/11/2026): os Encargos Trabalhistas somam as contas Encargos e Benefícios (que vêm sem os
  // benefícios); os Encargos por Folha os dividem pelas Remunerações CLT; os Benefícios por Colaborador, os Padrão + os Adicionais pelo
  // Total de Colaboradores. No total, as somas do ano divididas.
  const linhasDas = (e: (codigo: string) => boolean) => [...linhaDaContaNaAba].filter(([codigo]) => e(codigo)).map(([, r]) => r);
  const [dosEncargos, dasRemuneracoes] = [linhasDas(ehContaDeEncargos), linhasDas(ehContaDeRemuneracoesCLT)];
  const ano = (r: number) => `SUM(${cJan}${r}:${cDez}${r})`;
  const trabalhistas = calculadas.get("ENCARGOS_TRABALHISTAS");
  if (trabalhistas && dosEncargos.length) {
    trabalhistas.meses.forEach((c, k) => (c.formula = dosEncargos.map((r) => `${cMes(k)}${r}`).join("+")));
    trabalhistas.total.formula = ano(trabalhistas.r);
  }
  const porFolha = calculadas.get("ENCARGOS_POR_FOLHA");
  if (porFolha && trabalhistas && dasRemuneracoes.length) {
    porFolha.meses.forEach((c, k) => {
      const remuneracoes = dasRemuneracoes.map((r) => `${cMes(k)}${r}`).join("+");
      c.formula = `IF(ABS(${remuneracoes})<0.005,"",${cMes(k)}${trabalhistas.r}/(${remuneracoes}))`;
    });
    const remuneracoes = dasRemuneracoes.map(ano).join("+");
    porFolha.total.formula = `IF(ABS(${remuneracoes})<0.005,"",${ano(trabalhistas.r)}/(${remuneracoes}))`;
  }
  const porColaborador = calculadas.get("BENEFICIOS_POR_COLABORADOR");
  const [rPadrao, rAdicionais] = [linhaDoItem.get("BENEFICIOS_PADRAO"), linhaDoItem.get("BENEFICIOS")];
  if (porColaborador && rPadrao && rAdicionais) {
    porColaborador.meses.forEach((c, k) => {
      const m = (r: number) => `N(${cMes(k)}${r})`;
      c.formula = `IF(${m(rTot)}=0,"",(${m(rPadrao)}+${m(rAdicionais)})/${m(rTot)})`;
    });
    porColaborador.total.formula = `IF(${ano(rTot)}=0,"",(${ano(rPadrao)}+${ano(rAdicionais)})/${ano(rTot)})`;
  }
  const rTotal = proxima();
  linhas.push([
    { valor: "Total do Centro", estilo: ESTILO.destaque },
    { valor: null, estilo: ESTILO.destaque },
    ...total.map((v, k) => num(v, true, subtotais.length ? subtotais.map((r) => `${cMes(k)}${r}`).join("+") : undefined)),
    num(soma(total), true, `SUM(${cJan}${rTotal}:${cDez}${rTotal})`),
  ]);
  return { nome: grupo, larguras: [26, 44, ...meses.map(() => 13), 15], linhas, linhaCabecalho: cabecalho, rodape: `${cenario} · Centro de Custo ${grupo}`, paisagem: true, congelarPrimeiraColuna: true };
}

