"use client";

import { Fragment, useState, type ReactNode, useMemo } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { BotaoMeses, useMesesRecolhidos } from "../components/MesesRecolhidos";
import { SeletorComparaCom, useComparaCom } from "../components/ComparaCom";
import { comCor, ESTILOS_NA_TABELA, type CenarioDoProva } from "../components/cenariosDoProva";
import { plural } from "@/lib/texto";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { BarraComLupa, ListaNaLupa } from "@/components/shared/ListaNaLupa";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { DetalheDialog } from "@/app/fechamento-mensal/[anoMes]/resultados/components/DetalheDialog";
import { InfoAgrupamento } from "@/app/fechamento-mensal/[anoMes]/resultados/components/InfoAgrupamento";
import { Agrupador, fundoDaLinha, fundoDoOrcado, ROTULO_DO_ORCADO, SeletorNivel, semPrimeiroTotalDaRol, useNiveisDRE, type Nivel } from "@/app/fechamento-mensal/[anoMes]/resultados/components/NiveisDRE";
import { VolumesDialog } from "@/app/fechamento-mensal/[anoMes]/resultados/components/VolumesDialog";
import type { VisaoDetalhe } from "@/app/fechamento-mensal/[anoMes]/resultados/services/dreService";
import { ExportarRelatorio, type OpcaoExportar } from "../components/ExportarRelatorio";
import { SeletorPeriodo, useExercicios } from "../components/SeletorPeriodo";
import { TabelaEstatica, TabelaLarga } from "../components/TabelaLarga";
import { PesquisarResultados } from "./PesquisarResultados";
import { ExtratoDaLinhaDialog } from "./ExtratoDaLinhaDialog";
import {
  formato,
  mensagemDeErro,
  relatoriosService,
  type Celula,
  type ExtratoDaLinha,
  type LinhaDoNegocio,
  type LinhaResultado,
  type MesRelatorio,
  type Resultados,
  type ResultadosDaLinha,
  type MarcacaoComparavel,
} from "../services/relatoriosService";
import { useNomesDasUnidades } from "@/hooks/useNomesDasUnidades";
import { ehAConta } from "@/lib/contasDaDRE";
import { AGRUPA_CUSTOS_DE_SERVICOS, agrupaNaVisao, agruparResultados, codigosAgrupados, ehServicos } from "@/lib/custosDeServicosAgrupados";
import { navegacaoEntre } from "@/components/shared/NavegacaoDosMeses";
import { ABA_RECEITAS_POR_OBRA, ETAPA_DAS_RECEITAS_POR_OBRA, ExportarReceitasPorObra, ReceitasPorObraDosResultados, useReceitasPorObra } from "@/app/resultados-empresariais/resultados/ReceitasPorObra";

/** As visões da DRE, como as abas Resultados (…) da planilha, e os centros de custo. */
const TODAS_AS_VISOES: Array<{ chave: string; aba: string; nome: string; foraDaTela?: boolean }> = [
  { chave: "0", aba: "consolidado", nome: "Consolidado" },
  { chave: "1", aba: "matriz", nome: "Matriz" },
  { chave: "2", aba: "filial", nome: "Filial" },
  { chave: "3", aba: "servicos", nome: "Serviços" },
  { chave: "4", aba: "despesas", nome: "Despesas" },
  // O Extra-Operacional (27/11/2026, o teste da separação; a unidade 6), depois de Despesas.
  { chave: "6", aba: "extra_operacional", nome: "Extra-Operacional" },
  { chave: "5", aba: "rn", nome: "RN" },
  // A Leben (27/11/2026, pedido do Adão), depois do RN.
  { chave: "7", aba: "leben", nome: "Leben" },
  // A aba Custos Operacionais (26/11/2026) saiu daqui em 02/12/2026 (pedido do Adão): está no Painel de Bordo, depois de Indicadores.
  // A aba Departamentos (23/11/2026, pedido do Adão), antes de Centros de Custo: o Consolidado com os departamentos de CPP a DA
  // abertos pelos centros de custo, no lugar das atribuições e das contas.
  { chave: "departamentos", aba: "departamentos", nome: "Departamentos" },
  { chave: "centros", aba: "centros", nome: "Centros de Custo" },
  // Os movimentos que deveriam ter centro de custo e não têm ficam no início da lista dos Centros de Custo (02/12/2026, pedido do Adão).
  // As linhas de produto e de obra (26/10/2026), gravadas na etapa Linhas da apuração: a DRE de cada uma.
  { chave: "linhas", aba: "linhas", nome: "Linhas" },
  // As Receitas por Obra (28/12/2026, pedido do Adão; de início, no Painel de Bordo), no fim: as obras com movimento no mês do Período e a
  // receita líquida de cada natureza.
  { chave: ABA_RECEITAS_POR_OBRA, aba: ABA_RECEITAS_POR_OBRA, nome: "Receitas por Obra" },
  // Os Rateios das Linhas (fora da tela desde 27/10/2026) são a aba Rateios por Linha da tela Premissas do Realizado por Obra desde
  // 07/12/2026 (pedido do Adão), e a aba Impostos (os Créditos de Impostos, 03/11/2026) foi para lá no mesmo dia, como Créditos e Estornos.
];

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const Erro = ({ erro, padrao }: { erro: unknown; padrao: string }) => (
  <div className="rounded-sm border border-red-200 bg-red-50 p-4">
    <p className="text-sm text-red-700">{mensagemDeErro(erro, padrao)}</p>
  </div>
);

/** Os valores sem casas decimais; os volumes (m³, kg, pistas, dias) com duas. */
const valorDa = (l: LinhaResultado, c: Celula) => (l.tipo === "SECAO" ? "" : c.valor === null ? "—" : l.volume ? formato.valor(c.valor) : formato.inteiro(c.valor));
/** Sem base (linhas de volume, contas sem R$/m³): em branco; base zerada: traço. */
const fracao = (l: LinhaResultado, v: number | null, temBase: boolean) => (l.tipo === "SECAO" || l.volume || !temBase ? "" : v === null ? "—" : formato.pct(v));
const unitario = (l: LinhaResultado, v: number | null) => (l.tipo === "SECAO" || l.volume || v === null ? "" : formato.valor(v));

/**
 * As linhas que abrem a consulta, como na DRE: os itens e os impostos abrem os
 * lançamentos de origem (se o usuário alcança as movimentações da linha); as
 * linhas de volume, as listas somadas por obra (fora dos centros de custo).
 */
// Os Impostos Operacionais pela descrição de origem (25/11/2026), que não muda com a Descrição.
const detalhavel = (l: LinhaResultado) => !l.volume && (l.tipo === "ITEM" || ehAConta(l, "Impostos Operacionais")) && l.podeDetalhar !== false;
const listavel = (l: LinhaResultado, visao: VisaoDetalhe) => l.volume && l.tipo === "ITEM" && !("grupo" in visao);

/**
 * A tabela de uma visão: a descrição presa à esquerda e os rótulos presos no
 * topo, com rolagem própria nos dois sentidos (a tabela é larga). Cada mês tem
 * o valor e o %; o mês de referência (o último), também o R$/m³; no fim, o
 * total do exercício com o % e o R$/m³. Clicar no valor de um mês abre a
 * consulta daquele mês (os lançamentos ou as listas, como na DRE); clicar na
 * descrição, a do mês de referência. Sem `consultas` (os cenários, que não têm
 * lançamentos), nada abre.
 */

/**
 * O modo de edição da tabela (os cenários, 12/10/2026): a caixa de cada linha (a de um total marca as contas dele) e
 * a de cada mês; os valores marcados são os das contas e meses marcados. Clicar numa linha abre o reajuste dos
 * marcados; clicar no valor de uma conta, a edição daquele valor.
 */
export type EdicaoDaTabela = {
  editavel: (l: LinhaResultado) => boolean;
  linhasMarcadas: Set<string>;
  mesesMarcados: Set<number>;
  onMarcarLinhas: (codigos: string[], marcar: boolean) => void;
  onMarcarMes: (i: number, marcar: boolean) => void;
  onCelula: (l: LinhaResultado, i: number) => void;
  onConta: (l: LinhaResultado) => void;
};

/** Uma caixa de marcação com o estado "alguns" (traço). */
function Caixa({ marcada, alguns, rotulo, onMudar }: { marcada: boolean; alguns?: boolean; rotulo: string; onMudar: () => void }) {
  return (
    <input
      type="checkbox"
      aria-label={rotulo}
      title={rotulo}
      checked={marcada}
      ref={(el) => {
        if (el) el.indeterminate = !!alguns && !marcada;
      }}
      onChange={onMudar}
      onClick={(e) => e.stopPropagation()}
      className="size-3.5 shrink-0 cursor-pointer accent-black"
    />
  );
}

/** O estilo das colunas de um comparado: a classe do rótulo e o fundo de cada linha (`nivel`: o da linha na estrutura da DRE). */
export type EstiloDoComparado = { rotulo: string; fundo: (l: { codigo: string; tipo: string }, nivel?: number) => string };

/** O rótulo de um mês (DEZ/27) no exercício de um comparado (DEZ/26); sem o exercício, como veio (17/12/2026). */
const noAnoDe = (rotulo: string, ano?: number | null) =>
  ano ? rotulo.replace(/\/(\d{2}|\d{4})$/, (_, a: string) => `/${a.length === 4 ? ano : String(ano).slice(2)}`) : rotulo;

/**
 * Um dos `comparados` da tabela (os cenários da Comparação PROVA, as comparações dos Comparativos de Resultados): a chave, o rótulo, a
 * dica, o estilo (a classe do rótulo e o fundo de cada linha), as células de cada linha e os rótulos inteiros das colunas do mês e do
 * acumulado (sem eles, o rótulo com o mês e o exercício da tabela).
 */
export type ComparadoDaTabela = {
  chave: string;
  rotulo: string;
  dica?: string;
  estilo: EstiloDoComparado;
  celulas: (l: LinhaResultado) => { mes?: Celula; total: Celula } | null | undefined;
  rotuloDoMes?: string;
  rotuloDoTotal?: string;
  /** O exercício do cenário (17/12/2026): o dos rótulos das colunas dele, e não o da tabela. */
  ano?: number;
};

/**
 * As linhas de produto e de obra com a coluna R$/m³ (02/12/2026, pedido do Adão), pelo Código (que não muda com o Nome): a aba Linhas
 * dos Resultados Empresariais, a etapa Linhas do Fechamento Mensal e as abas das linhas do Realizado por Obra. As demais, sem ela.
 * O mesmo conjunto do servidor (backend/src/lib/linhas.ts, nos Exportar).
 */
export const LINHAS_COM_UNITARIO: ReadonlySet<string> = new Set(["ESTRUTURA", "ALVEOLARES", "ESTACAS", "MONTAGEM"]);
export const linhaComUnitario = (codigo: string | null | undefined) => !!codigo && LINHAS_COM_UNITARIO.has(codigo);

export function TabelaResultados({
  dados: recebidos,
  titulo,
  visao,
  nomeVisao,
  aoLadoDoTitulo,
  antesDoTitulo,
  consultas = true,
  edicao,
  doCenario = false,
  estatico,
  soOMes = false,
  comparados,
  variacoesComUmComparado = false,
  variacoesNaProva = false,
  estiloDoOrcado,
  rotulosDoTotal,
  consultaDaVenda,
  recolheTodosOsMeses = false,
  acaoDaLinha,
  semUnitario,
  aoAbrirMes,
  rotuloDoValor = "Extrato",
  semPercentual = false,
  semEficiencia = false,
}: {
  dados: Resultados;
  titulo: string;
  visao: VisaoDetalhe;
  nomeVisao: string;
  /** Conteúdo logo depois do título (o botão de informação do centro de custo), como na DRE. */
  aoLadoDoTitulo?: ReactNode;
  /** Logo antes do título (11/12/2026: a lupa da lista dos centros de custo ou das linhas), fora da imagem e da tabela fixa. */
  antesDoTitulo?: ReactNode;
  consultas?: boolean;
  /** O modo de edição (os cenários). */
  edicao?: EdicaoDaTabela;
  /**
   * Os Resultados de um cenário (13/10/2026): sem o R$/m³ do último mês (dezembro; o total do exercício o tem), e
   * recolhidos, sem nenhum mês (dezembro também), só a descrição e os totais — a tabela se estica e enche a tela.
   */
  doCenario?: boolean;
  /**
   * A tabela fixa (22/10/2026: os blocos de tabela dos Relatórios Executivos): o nível, as linhas escolhidas (sem elas,
   * todas) e os meses anteriores recolhidos ou não vêm de fora; sem as consultas, os botões dos níveis e dos meses, as
   * setas dos grupos e a rolagem (a tabela inteira, na largura das colunas). `colunas` (30/10/2026): o R$/m³ e as colunas
   * da variação que entram (sem ele, todas).
   */
  estatico?: { nivel: Nivel; linhas?: string[]; recolhido: boolean; colunas?: { unitario: boolean; diferenca: boolean; atingimento: boolean; eficiencia: boolean } };
  /** Um mês só (27/10/2026: a etapa Linhas do Fechamento Mensal): sem as colunas do total do exercício, que o repetiriam. */
  soOMes?: boolean;
  /**
   * Os cenários lado a lado no lugar do orçado (31/10/2026: a Tabela PROVA dos Relatórios Executivos), cada um com o
   * rótulo, a dica, o estilo (a classe do rótulo e o fundo de cada linha) e as células dele; sem as colunas da variação.
   */
  /**
   * `rotuloDoMes` e `rotuloDoTotal` (08/12/2026, os Comparativos de Resultados): os rótulos inteiros das colunas do mês e do acumulado (o
   * exercício de cada comparação é o dela); sem eles, o rótulo com o mês e o exercício da tabela.
   */
  comparados?: ComparadoDaTabela[];
  /**
   * Com um só dos `comparados`, a Diferença, o Atingimento e a Eficiência depois dele, como na Comparação Padrão (08/12/2026: os
   * Comparativos de Resultados com uma comparação).
   */
  variacoesComUmComparado?: boolean;
  /**
   * Os `comparados` lado a lado com as variações (08/12/2026, pedido do Adão: "Ao definir a comparação como PROVA, inclua DIFERENÇA e
   * ATINGIMENTO como comparações após os totais de cada cenário de comparação"): a Diferença e o Atingimento depois do total de cada
   * um, na cor dele (a Comparação PROVA dos Resultados Empresariais e os Comparativos de Resultados com duas a quatro comparações).
   */
  variacoesNaProva?: boolean;
  /** O estilo do orçado (31/10/2026: o do cenário, numa Tabela Padrão de um slide com blocos PROVA); sem ele, o preto e o cinza. */
  estiloDoOrcado?: EstiloDoComparado;
  /**
   * Os rótulos das colunas do total e do comparado total (03/11/2026: o Realizado por Obra, cujos meses passam do exercício):
   * sem eles, TOTAL/AA e o do comparado.
   */
  rotulosDoTotal?: { realizado: string; comparado: string };
  /**
   * As consultas de uma venda (03/11/2026: o Realizado por Obra): em cada mês (o índice), a visão dos lançamentos (o centro
   * da obra; nula, o mês sem a consulta dos lançamentos) e a nota no alto do extrato; as obras dos volumes (sem a conferência
   * com o valor da célula: o extrato traz a venda inteira, de todas as linhas e unidades).
   */
  consultaDaVenda?: {
    visao: (mes: number) => VisaoDetalhe | null;
    nota: (l: LinhaResultado, mes: number) => ReactNode;
    obras: string[];
    /** Uma consulta própria de uma linha (a memória de cálculo dos subtotais agrupados): as linhas que a abrem e o modal. */
    memoria?: { abre: (l: LinhaResultado) => boolean; modal: (l: LinhaResultado, mes: number, onFechar: () => void) => ReactNode };
  };
  /**
   * Recolhidos, sem nenhum mês (05/11/2026: o Realizado por Obra, pedido do Adão): só a descrição, o acumulado (o realizado
   * e o comparado) e as variações.
   */
  recolheTodosOsMeses?: boolean;
  /** Um botão depois da descrição da linha (13/11/2026: as Contas do Balancete nos Resultados dos Cenários Analíticos). */
  acaoDaLinha?: (l: LinhaResultado) => ReactNode;
  /**
   * Sem as colunas R$/m³ (27/11/2026: os Centros de Custo dos Resultados dos cenários, pedido do Adão). Sem a prop, a regra da tabela
   * (02/12/2026): sem o R$/m³ na visão consolidada (o Consolidado e a aba Departamentos) e, na DRE de uma linha (os dados com a
   * `linha`), fora de LINHAS_COM_UNITARIO. Com `false`, o R$/m³ entra mesmo na visão consolidada (as abas das linhas do Realizado por
   * Obra). Despesas, Extra-Operacional, RN e Leben nunca o têm.
   */
  semUnitario?: boolean;
  /** O valor de um mês abre uma consulta própria (02/12/2026: o extrato da aba Linhas), no lugar do extrato da DRE. */
  aoAbrirMes?: (l: LinhaResultado, mes: MesRelatorio) => void;
  /** O nome do que o valor abre, na dica ("Extrato de MAR/27"; nos cenários, a Composição, 07/12/2026). */
  rotuloDoValor?: string;
  /** Sem as colunas % (21/12/2026: o Acompanhamento dos Gastos, pedido do Adão: "remova as colunas %, R$/m³ e Eficiência"). */
  semPercentual?: boolean;
  /** Sem a coluna Eficiência nas variações (21/12/2026: o Acompanhamento dos Gastos). */
  semEficiencia?: boolean;
}) {
  // Os Custos de Serviços agrupados (01/12/2026; em todas as bases desde 03/12/2026, pedido do Adão): no Consolidado (e na obra), em
  // Serviços e nos grupos de centros de custo, o CSM e o CSC somados num só departamento, o CS, e as receitas de montagem e complementar
  // nas de serviços, na tela e no Exportar (lib/custosDeServicosAgrupados). Na edição (a DRE de Serviços dos cenários sintéticos; 03/12/2026, pedido do Adão), também: as
  // linhas agrupadas se editam, e a edição leva o valor às contas de origem antes de gravar (cenarios/components/edicaoAgrupada).
  const agrupa = agrupaNaVisao(visao);
  // Em Serviços (também nas linhas dela), o % do Frete e Descarga sobre a Receita Líquida de Serviços (03/12/2026, pedido do Adão).
  const servicos = ehServicos(visao);
  const dados = useMemo(() => (agrupa ? agruparResultados(recebidos, { servicos }) : recebidos), [agrupa, recebidos, servicos]);
  // Sem o primeiro total da ROL (21/10/2026): ele repete o segundo (depois da receita bruta e dos impostos). Nas visões
  // com um só (Despesas, Extra-Operacional, RN e Leben, a ROL do Consolidado no topo), ele fica.
  const linhasDaTabela = useMemo(() => semPrimeiroTotalDaRol(dados.linhas), [dados.linhas]);
  const niveis = useNiveisDRE(linhasDaTabela, "sig.resultados.nivel", estatico?.nivel, estatico ? undefined : "recolhida");
  // As linhas escolhidas de uma tabela fixa: as do CSM, do CSC e das receitas, nas agrupadas, na base Custos de Serviços Agrupados.
  const linhasEscolhidas = estatico?.linhas && agrupa ? codigosAgrupados(estatico.linhas) : estatico?.linhas;
  const escolhidas = useMemo(() => (linhasEscolhidas ? new Set(linhasEscolhidas) : null), [linhasEscolhidas]);
  // O R$/m³ (02/12/2026, pedido do Adão): sem ele no Consolidado (a visão consolidada: também a aba Departamentos e as tabelas dos
  // Relatórios Executivos) e nas linhas de produto e de obra que não são Estrutura, Alveolares, Estacas e Montagem, a não ser que a
  // tela decida (`semUnitario`).
  const daLinha = (recebidos as Partial<ResultadosDaLinha>).linha;
  const semUnitarioNaVisao = semUnitario ?? (daLinha ? !linhaComUnitario(daLinha.codigo) : "consolidado" in visao);
  // Sem o R$/m³ em Despesas, no Extra-Operacional, no RN e na Leben (21/10/2026), nem na tabela fixa sem ele (30/10/2026).
  const comUnitario =
    !semUnitarioNaVisao && !("unidade" in visao && (visao.unidade === 4 || visao.unidade === 5 || visao.unidade === 6 || visao.unidade === 7)) && (estatico?.colunas?.unitario ?? true);
  // Na edição, as contas da linha que a caixa dela marca: ela mesma (se se edita) e as editáveis abaixo dela.
  const contasDaLinha = (l: LinhaResultado) => (edicao ? [l, ...niveis.abaixo(l)].filter(edicao.editavel).map((x) => x.codigo) : []);
  const [consulta, setConsulta] = useState<{ linha: LinhaResultado; mes: MesRelatorio } | null>(null);
  const temPct = (l: LinhaResultado) => !l.volume && (l.meses.some((c) => c.pct !== null) || l.total.pct !== null);
  const ano = String(dados.ano).slice(2);
  const referencia = dados.meses.length - 1;
  // Recolhidos, só o mês de referência fica (com o orçado dele), antes dos totais. Na edição dos cenários também
  // (13/10/2026): os meses marcados e escondidos continuam marcados (a barra de marcação mostra quantos).
  const [recolhidoNaTela, alternarMeses] = useMesesRecolhidos();
  const recolhido = estatico ? estatico.recolhido : recolhidoNaTela;
  const mostra = (i: number) => !recolhido || (i === referencia && !doCenario && !recolheTodosOsMeses);
  // O R$/m³ do mês de referência (Resultados Empresariais); nos cenários, só no total.
  const unitarioNoMes = !doCenario && comUnitario;
  // O mês de referência da descrição: o último apurado.
  const ultimoApurado = [...dados.meses].reverse().find((m) => m.apurado) ?? null;
  const daMemoria = (l: LinhaResultado) => !!consultaDaVenda?.memoria?.abre(l);
  const abre = (l: LinhaResultado) => !estatico && consultas && (detalhavel(l) || listavel(l, visao) || daMemoria(l));
  // O orçado (só nas visões de Resultados Empresariais): depois do mês de referência e depois do total, o orçado (valor, % e
  // R$/m³, em cinza); só depois do total, a variação (em amarelo): a diferença, o atingimento e a eficiência.
  const comOrcado = !!comparados?.length || dados.linhas.some((l) => l.orcado !== undefined);
  // O rótulo preto e o fundo em cinza do orçado, ou o estilo pedido (31/10/2026: a cor do cenário).
  const doOrcado = estiloDoOrcado ?? { rotulo: ROTULO_DO_ORCADO, fundo: fundoDoOrcado };
  // Os grupos de colunas do orçado: um só ou, na Tabela PROVA, um por cenário.
  const grupos = comparados?.length ?? 1;
  // Nos cenários (13/10/2026), o cenário comparado no lugar do orçado: só depois do total (os 12 meses se olham inteiros).
  const comOrcadoNoMes = comOrcado && !dados.comparado;
  // O nome do comparado (21/10/2026): "ORÇADO" no Orçamento Empresarial; nos outros cenários do Compara Com, o nome da marcação.
  const ROTULO = (dados.rotuloComparado ?? "Orçado").toUpperCase();
  // O exercício do comparado nos rótulos das colunas dele (17/12/2026, pedido do Adão: "o exercício deve ser o do comparativo, e não o
  // da referência"): FORECAST TOTAL/26 e FORECAST DEZ/26 numa tabela de 2027.
  const anoDoComparado = dados.anoComparado ? String(dados.anoComparado).slice(2) : ano;
  // Nos cenários (23/11/2026, pedido do Adão), o rótulo do servidor: pela marcação do comparado ("FORECAST TOTAL/26") ou, sem ela,
  // "COMPARADO TOTAL/26".
  const rotuloDoOrcadoTotal =
    rotulosDoTotal?.comparado ?? (dados.comparado ? (dados.comparado.rotulo ?? `COMPARADO TOTAL/${String(dados.comparado.ano).slice(2)}`) : `${ROTULO} TOTAL/${anoDoComparado}`);
  const orcadoDa = (l: LinhaResultado, v: number | undefined) => (l.tipo === "SECAO" || v === undefined ? "" : l.volume ? formato.valor(v) : formato.inteiro(v));
  /** O texto com o sinal: + nos positivos (o − dos negativos vem do formato); o que arredonda para zero fica sem sinal. */
  const comSinal = (v: number, texto: string) => (v > 0 && /[1-9]/.test(texto) ? `+${texto}` : texto);
  /** Diferença: o realizado menos o orçado, com o sinal. */
  const diferenca = (l: LinhaResultado, r: Celula, o: Celula | undefined) => {
    if (l.tipo === "SECAO" || !o) return "";
    if (r.valor === null || o.valor === null) return "—";
    const d = r.valor - o.valor;
    return comSinal(d, l.volume ? formato.valor(d) : formato.inteiro(d));
  };
  /**
   * Atingimento: o realizado sobre o orçado menos 100%, com o sinal (23/11/2026, pedido do Adão: 106,5% é "+6,5%"; 92,5%, "-7,5%");
   * orçado zero: traço.
   */
  const atingimento = (l: LinhaResultado, r: Celula, o: Celula | undefined) =>
    l.tipo === "SECAO" || !o ? "" : r.valor === null || !o.valor ? "—" : formato.atingimento(r.valor / o.valor);
  /** Eficiência: o % realizado menos o % orçado, em pontos percentuais, com o sinal (só nas linhas com %). */
  const eficiencia = (l: LinhaResultado, r: Celula, o: Celula | undefined) => {
    if (l.tipo === "SECAO" || l.volume || !o || !temPct(l)) return "";
    if (r.pct === null || o.pct === null) return "—";
    const pp = (r.pct - o.pct) * 100;
    return `${comSinal(pp, formato.umaCasa(pp))} p.p.`;
  };
  // Colunas estreitas (12/10/2026): numa tela de 1920 px, o mês de referência, o orçado dele, os totais, o orçado
  // total e as variações cabem juntos; os rótulos do orçado quebram em duas linhas (ORÇADO / MAR/26).
  const LARGURAS_DO_ORCADO = [100, ...(semPercentual ? [] : [52]), ...(comUnitario ? [64] : [])];
  // As colunas da variação, depois do orçado total; a tabela fixa escolhe quais entram (30/10/2026). Com os cenários lado a
  // lado (31/10/2026, a Tabela PROVA), nenhuma, a não ser com `variacoesNaProva` (08/12/2026): a Diferença e o Atingimento depois do
  // total de cada um (sem a Eficiência).
  const comoNaPadrao = !comparados || (variacoesComUmComparado && comparados.length === 1);
  const variacoes = [
    { chave: "diferenca", rotulo: "DIFERENÇA", largura: 96, celula: diferenca },
    { chave: "atingimento", rotulo: "ATINGIMENTO", largura: 96, celula: atingimento },
    { chave: "eficiencia", rotulo: "EFICIÊNCIA", largura: 84, celula: eficiencia },
  ].filter(
    (v) =>
      (comoNaPadrao || (variacoesNaProva && v.chave !== "eficiencia")) &&
      (estatico?.colunas?.[v.chave as "diferenca" | "atingimento" | "eficiencia"] ?? true) &&
      !(semEficiencia && v.chave === "eficiencia"),
  );
  const LARGURAS_DA_VARIACAO = variacoes.map((v) => v.largura);
  const th = "px-1.5 py-2 text-right text-xs font-bold whitespace-nowrap text-gray-900";
  // Os índices dos cenários analíticos (21/11/2026, pedido do Adão): o Índice de Reajuste de cada linha antes de Janeiro e, com um
  // cenário comparado, o Índice de Comparação antes do comparativo (Configurações / Comparativo e Reajustes).
  const indicesDoCenario = dados.indices ?? null;
  const comIndiceDeComparacao = !!indicesDoCenario?.comparacao && comOrcado && !comparados;
  const LARGURA_DO_INDICE = 160;
  // A visão dos lançamentos da consulta aberta: a da tabela ou, numa venda, a do mês (nula: o mês sem os lançamentos).
  const visaoDaConsulta = consulta ? (consultaDaVenda ? consultaDaVenda.visao(dados.meses.indexOf(consulta.mes)) : visao) : null;
  // O valor de um mês abre a consulta da linha (os lançamentos, as listas ou a memória de cálculo): o mês apurado, com valor e, numa
  // venda, com a visão dos lançamentos dele.
  const abreNoMes = (l: LinhaResultado, i: number) => {
    const m = dados.meses[i];
    const c = l.meses[i];
    return abre(l) && !!m?.apurado && !!c && c.valor !== null && (!consultaDaVenda || !detalhavel(l) || consultaDaVenda.visao(i) !== null);
  };
  // O mês anterior e o seguinte da consulta aberta (08/12/2026, pedido do Adão), entre os que abrem na mesma linha: os botões no centro do
  // rodapé do extrato.
  const navegacaoDaConsulta = consulta
    ? navegacaoEntre(dados.meses, consulta.mes, (i) => abreNoMes(consulta.linha, i), (m) => setConsulta({ linha: consulta.linha, mes: m }))
    : null;
  // O mês (1 a 12) do exercício ou, no Realizado por Obra, cujos meses passam do exercício, o ano e o mês (AAAAMM).
  const anoMes = (m: MesRelatorio) => (m.mes > 12 ? `${Math.floor(m.mes / 100)}-${String(m.mes % 100).padStart(2, "0")}` : `${dados.ano}-${String(m.mes).padStart(2, "0")}`);
  // Descrição; em cada mês, o valor e o % (e o R$/m³ no de referência); o total com o % e o R$/m³.
  // A descrição em 420 px: com os meses anteriores recolhidos, a descrição, o mês, o orçado dele, os totais, o orçado
  // total e as variações enchem uma tela de 1920 px. As poucas mais longas (RECEITAS FINANCERIAS NÃO CORRENTES (RFNC) (+))
  // quebram a linha; na tabela dos Relatórios Executivos (estatico), terminam em reticências, com o nome inteiro na dica.
  const larguras = [
    420,
    ...(indicesDoCenario ? [LARGURA_DO_INDICE] : []),
    ...dados.meses.flatMap((_, i) =>
      !mostra(i) ? [] : i === referencia ? [96, ...(semPercentual ? [] : [52]), ...(unitarioNoMes ? [64] : []), ...(comOrcadoNoMes ? Array.from({ length: grupos }).flatMap(() => LARGURAS_DO_ORCADO) : [])] : [96, ...(semPercentual ? [] : [52])],
    ),
    ...(soOMes ? [] : [104, ...(semPercentual ? [] : [52]), ...(comUnitario ? [64] : [])]),
    ...(comIndiceDeComparacao ? [LARGURA_DO_INDICE] : []),
    // Cada grupo do orçado com as variações dele (na Padrão, um só; na PROVA, com `variacoesNaProva`, um por cenário).
    ...(comOrcado ? Array.from({ length: grupos }).flatMap(() => [104, ...LARGURAS_DO_ORCADO.slice(1), ...LARGURAS_DA_VARIACAO]) : []),
  ];
  /**
   * A célula de um índice (o texto, com a dica do índice ou de cada conta, em "Vários"). Na tela, o texto longo quebra a linha; na
   * tabela dos Relatórios Executivos (estatico), fica numa linha só.
   */
  const celulaDoIndice = (i: { texto: string; dica: string } | undefined, fundo: string) => (
    <td className={`border-l border-gray-100 px-1.5 py-1.5 text-left ${estatico ? "whitespace-nowrap" : "break-words"} ${fundo}`} title={i?.dica}>
      <span className={estatico ? "block truncate" : "block"}>{i?.texto ?? ""}</span>
    </td>
  );
  /**
   * Os rótulos do orçado (pretos, ou na cor do cenário) e, nos totais, da variação, na mesma cor (08/12/2026, pedido do Adão: "Nas
   * colunas de comparação (DIFERENÇA, ATINGIMENTO e EFICIÊNCIA), deixe as cores do cenário comparado"; antes, no amarelo-ouro). Na
   * Tabela PROVA, os grupos dos cenários se separam por uma linha.
   */
  const rotulosDoOrcado = (rotulo: string, variacao: boolean, classe = doOrcado.rotulo, dica?: string, separar = false) => (
    <>
      <th
        className={`${th} ${classe} !whitespace-normal leading-tight ${separar ? "border-l border-gray-300" : ""}`}
        title={dica ?? (dados.comparado && variacao ? (dados.comparado.dica ?? `O total de ${dados.comparado.nome}`) : undefined)}
      >
        {rotulo}
      </th>
      {semPercentual ? null : <th className={`${th} ${classe}`}>%</th>}
      {comUnitario ? <th className={`${th} ${classe}`}>R$/m³</th> : null}
      {variacao
        ? variacoes.map((v, k) => (
            <th key={v.chave} className={`${th} ${classe} ${k === 0 ? "border-l border-gray-300" : ""}`}>
              {v.rotulo}
            </th>
          ))
        : null}
    </>
  );
  // A tabela fixa, sem a rolagem (os Relatórios Executivos); na tela, a larga, com os rótulos presos no topo.
  const Tabela = estatico ? TabelaEstatica : TabelaLarga;
  return (
    <div data-tour="tabela-resultados">
      <Tabela
        larguras={larguras}
        cabecalho={
          <tr className="border-b border-gray-300">
            <th className="left-0 !z-20 px-3 py-2 text-left">
              <span className="flex items-center gap-3">
                {/* Os botões ficam de fora da imagem da tabela (22/10/2026) e da tabela fixa. */}
                {estatico ? null : (
                  <span data-fora-da-imagem data-tour="niveis-e-meses" className="flex shrink-0 items-center gap-1.5">
                    <SeletorNivel nivel={niveis.nivelGeral} onEscolher={niveis.escolherNivel} />
                    {dados.meses.length > 1 || (recolheTodosOsMeses && dados.meses.length) ? (
                      <BotaoMeses recolhido={recolhido} onAlternar={alternarMeses} todos={recolheTodosOsMeses} />
                    ) : null}
                  </span>
                )}
                {antesDoTitulo && !estatico ? (
                  <span data-fora-da-imagem data-tour="lupa-da-tabela" className="flex shrink-0 items-center">
                    {antesDoTitulo}
                  </span>
                ) : null}
                <span className="truncate text-sm font-bold tracking-wide whitespace-nowrap text-gray-900 uppercase" title={titulo}>
                  {titulo}
                </span>
                {aoLadoDoTitulo}
              </span>
            </th>
            {indicesDoCenario ? (
              <th
                className={`${th} border-l border-gray-300 !text-left`}
                title={indicesDoCenario.aplicados ? "O Índice de Reajuste de cada linha: os reajustes estão aplicados na DRE." : "O Índice de Reajuste de cada linha: os reajustes não estão aplicados na DRE."}
              >
                ÍNDICE DE REAJUSTE
              </th>
            ) : null}
            {dados.meses.map((m, i) =>
              !mostra(i) ? null : (
              <Fragment key={m.mes}>
                <th className={`${th} border-l border-gray-300`}>
                  {edicao ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Caixa
                        marcada={edicao.mesesMarcados.has(i)}
                        rotulo={`Marcar ${m.rotulo}`}
                        onMudar={() => edicao.onMarcarMes(i, !edicao.mesesMarcados.has(i))}
                      />
                      {m.rotulo}
                    </span>
                  ) : (
                    m.rotulo
                  )}
                </th>
                {semPercentual ? null : <th className={th}>%</th>}
                {i === referencia && unitarioNoMes ? <th className={th}>R$/m³</th> : null}
                {i === referencia && comOrcadoNoMes
                  ? comparados
                    ? comparados.map((c) => <Fragment key={c.chave}>{rotulosDoOrcado(c.rotuloDoMes ?? `${c.rotulo.toUpperCase()} ${noAnoDe(m.rotulo, c.ano)}`, false, c.estilo.rotulo, c.dica, true)}</Fragment>)
                    : rotulosDoOrcado(`${ROTULO} ${noAnoDe(m.rotulo, dados.anoComparado)}`, false)
                  : null}
              </Fragment>
              ),
            )}
            {soOMes ? null : (
              <>
                <th className={`${th} border-l border-gray-300`}>{rotulosDoTotal?.realizado ?? `TOTAL/${ano}`}</th>
                {semPercentual ? null : <th className={th}>%</th>}
                {comUnitario ? <th className={th}>R$/m³</th> : null}
              </>
            )}
            {comIndiceDeComparacao ? (
              <th className={`${th} ${doOrcado.rotulo} border-l border-gray-300 !text-left`} title="O Índice de Comparação de cada linha: a variação máxima aceita contra o cenário comparado.">
                ÍNDICE DE COMPARAÇÃO
              </th>
            ) : null}
            {comOrcado
              ? comparados
                ? comparados.map((c) => <Fragment key={c.chave}>{rotulosDoOrcado(c.rotuloDoTotal ?? `${c.rotulo.toUpperCase()} TOTAL/${c.ano ? String(c.ano).slice(2) : ano}`, true, c.estilo.rotulo, c.dica, true)}</Fragment>)
                : rotulosDoOrcado(rotuloDoOrcadoTotal, true)
              : null}
          </tr>
        }
        corpo={niveis.linhas.filter((l) => niveis.visivel(l) && (!escolhidas || escolhidas.has(l.codigo))).map((l) => {
            const destaque = l.tipo !== "ITEM";
            // O fundo pelo nível da linha (02/12/2026): os totais dos grupos um tom acima das atribuições.
            const nivelDaLinha = niveis.nivelDa(l);
            const fundo = fundoDaLinha(l, nivelDaLinha);
            const td = "px-1.5 py-1.5 text-right whitespace-nowrap";
            const pct = `${td} text-xs ${destaque ? "text-gray-700" : "text-gray-500"}`;
            const clicavel = abre(l);
            const contas = contasDaLinha(l);
            const marcadas = contas.filter((c) => edicao?.linhasMarcadas.has(c)).length;
            const pctOrcado = `${td} text-xs ${destaque ? "text-gray-700" : "text-gray-500"}`;
            // O orçado (valor, % e R$/m³, no cinza, ou na escala da cor do cenário) e, nos totais, a variação contra o
            // realizado, no mesmo fundo do orçado (08/12/2026, pedido do Adão: as cores do cenário comparado).
            const celulasDoOrcado = (l: LinhaResultado, r: Celula, o: Celula | undefined, variacao: boolean, fundoDo = doOrcado.fundo(l, nivelDaLinha), separar = false) => (
              <>
                <td className={`${td} ${fundoDo} ${separar ? "border-l border-gray-200" : ""}`}>{orcadoDa(l, o?.valor ?? undefined)}</td>
                {semPercentual ? null : <td className={`${pctOrcado} ${fundoDo}`}>{o ? fracao(l, o.pct, temPct(l)) : ""}</td>}
                {comUnitario ? <td className={`${pctOrcado} ${fundoDo}`}>{o ? unitario(l, o.unitario) : ""}</td> : null}
                {variacao
                  ? variacoes.map((v, k) => (
                      <td key={v.chave} className={`${td} ${k === 0 ? "border-l border-gray-200" : ""} ${fundoDo}`}>
                        {v.celula(l, r, o)}
                      </td>
                    ))
                  : null}
              </>
            );
            const dica = (m: MesRelatorio) =>
              daMemoria(l) ? `Ver a memória de cálculo de ${m.rotulo}` : detalhavel(l) ? `Ver os lançamentos de origem de ${m.rotulo}` : `Ver as listas por obra de ${m.rotulo}`;
            return (
              <tr key={l.codigo} className={destaque ? "border-y border-gray-300 font-bold" : "border-t border-gray-100"}>
                <td
                  className={`sticky left-0 z-10 py-1.5 pr-3 ${estatico ? "overflow-hidden whitespace-nowrap" : "break-words"} ${fundo} ${niveis.recuo(l)} ${destaque ? "text-gray-900" : "text-gray-700"} ${(edicao ? contas.length > 0 : clicavel && ultimoApurado) ? "cursor-pointer hover:bg-gray-100" : ""}`}
                  onClick={
                    edicao ? (contas.length ? () => edicao.onConta(l) : undefined) : clicavel && ultimoApurado ? () => setConsulta({ linha: l, mes: ultimoApurado }) : undefined
                  }
                  title={edicao ? (contas.length ? "Reajustar os valores marcados" : undefined) : clicavel && ultimoApurado ? dica(ultimoApurado) : undefined}
                >
                  <span className="flex min-w-0 items-center gap-1">
                    {edicao ? (
                      contas.length ? (
                        <Caixa
                          marcada={marcadas === contas.length}
                          alguns={marcadas > 0}
                          rotulo={`Marcar ${l.descricao}`}
                          onMudar={() => edicao.onMarcarLinhas(contas, marcadas < contas.length)}
                        />
                      ) : (
                        <span aria-hidden className="inline-block size-3.5 shrink-0" />
                      )
                    ) : null}
                    <Agrupador grupo={!estatico && niveis.grupo(l)} fechado={niveis.fechado(l)} onAlternar={() => niveis.alternar(l.codigo)} />
                    {clicavel ? <Search data-fora-da-imagem className="size-3.5 shrink-0 text-gray-400" /> : null}
                    {/* Na tela, a descrição longa quebra a linha; na tabela dos Relatórios Executivos (estatico), fica numa linha só. */}
                    <span className={estatico ? "truncate" : "min-w-0 break-words"} title={l.descricao}>
                      {l.descricao}
                    </span>
                    {/* Nas linhas agrupadas (o CS e as receitas de serviços, 07/12/2026), as contas das linhas de origem juntas (o servidor as junta). */}
                    {acaoDaLinha ? acaoDaLinha(l) : null}
                  </span>
                </td>
                {indicesDoCenario ? celulaDoIndice(indicesDoCenario.reajuste[l.codigo], fundo) : null}
                {l.meses.map((c, i) => {
                  if (!mostra(i)) return null;
                  const m = dados.meses[i];
                  const abreMes = abreNoMes(l, i);
                  // Na edição, o valor de uma conta abre a edição dele; o marcado (conta e mês) fica contornado.
                  const editaMes = !!edicao && edicao.editavel(l);
                  const marcado = editaMes && edicao!.linhasMarcadas.has(l.codigo) && edicao!.mesesMarcados.has(i);
                  // O extrato da aba Linhas (02/12/2026): o valor de um mês fechado abre os movimentos dele (os volumes, não).
                  // Só no recorte do usuário (02/12/2026, pedido do Adão): o servidor diz, em podeDetalhar, os valores que ele consulta.
                  const abreExtrato = !!aoAbrirMes && !editaMes && !abreMes && m.apurado && c.valor !== null && !/^[PS](\.|$)/.test(l.codigo) && l.podeDetalhar !== false;
                  return (
                    <Fragment key={i}>
                      <td
                        className={`${td} border-l border-gray-100 ${fundo} ${abreMes || editaMes || abreExtrato ? "cursor-pointer hover:bg-gray-100" : ""} ${marcado ? "shadow-[inset_0_0_0_2px_rgba(0,0,0,0.55)]" : ""}`}
                        onClick={editaMes ? () => edicao!.onCelula(l, i) : abreMes ? () => setConsulta({ linha: l, mes: m }) : abreExtrato ? () => aoAbrirMes!(l, m) : undefined}
                        title={editaMes ? `Editar ${m.rotulo}` : abreMes ? dica(m) : abreExtrato ? `${rotuloDoValor} de ${m.rotulo}` : undefined}
                      >
                        {valorDa(l, c)}
                      </td>
                      {semPercentual ? null : <td className={`${pct} ${fundo}`}>{fracao(l, c.pct, temPct(l))}</td>}
                      {i === referencia && unitarioNoMes ? <td className={`${pct} ${fundo}`}>{unitario(l, c.unitario)}</td> : null}
                      {i === referencia && comOrcadoNoMes
                        ? comparados
                          ? comparados.map((x) => <Fragment key={x.chave}>{celulasDoOrcado(l, c, x.celulas(l)?.mes, false, x.estilo.fundo(l, nivelDaLinha), true)}</Fragment>)
                          : celulasDoOrcado(l, c, l.orcado?.mes, false)
                        : null}
                    </Fragment>
                  );
                })}
                {soOMes ? null : (
                  <>
                    <td className={`${td} border-l border-gray-300 ${fundo}`}>{valorDa(l, l.total)}</td>
                    {semPercentual ? null : <td className={`${pct} ${fundo}`}>{fracao(l, l.total.pct, temPct(l))}</td>}
                    {comUnitario ? <td className={`${pct} ${fundo}`}>{unitario(l, l.total.unitario)}</td> : null}
                  </>
                )}
                {/* Com as cores do comparado (21/11/2026, pedido do Adão): o rótulo e o fundo da coluna do total dele. */}
                {comIndiceDeComparacao ? celulaDoIndice(indicesDoCenario!.comparacao![l.codigo], doOrcado.fundo(l, nivelDaLinha)) : null}
                {comOrcado
                  ? comparados
                    ? comparados.map((x) => <Fragment key={x.chave}>{celulasDoOrcado(l, l.total, x.celulas(l)?.total, true, x.estilo.fundo(l, nivelDaLinha), true)}</Fragment>)
                    : celulasDoOrcado(l, l.total, l.orcado?.total, true)
                  : null}
              </tr>
            );
          })}
      />
      {consulta && detalhavel(consulta.linha) && visaoDaConsulta ? (
        <DetalheDialog
          anoMes={anoMes(consulta.mes)}
          linha={consulta.linha.codigo}
          visao={visaoDaConsulta}
          rotuloMes={consulta.mes.rotulo}
          nota={consultaDaVenda?.nota(consulta.linha, dados.meses.indexOf(consulta.mes))}
          navegacao={navegacaoDaConsulta}
          onFechar={() => setConsulta(null)}
        />
      ) : null}
      {consulta && daMemoria(consulta.linha) ? consultaDaVenda!.memoria!.modal(consulta.linha, dados.meses.indexOf(consulta.mes), () => setConsulta(null)) : null}
      {consulta && listavel(consulta.linha, visao) ? (
        <VolumesDialog
          anoMes={anoMes(consulta.mes)}
          linha={consulta.linha.codigo}
          unidade={"unidade" in visao ? visao.unidade : undefined}
          obras={consultaDaVenda?.obras}
          nomeVisao={nomeVisao}
          rotuloMes={consulta.mes.rotulo}
          valorApurado={(() => {
            if (consultaDaVenda) return null;
            const v = consulta.linha.meses[dados.meses.indexOf(consulta.mes)]?.valor;
            return v === null || v === undefined ? null : String(v);
          })()}
          navegacao={navegacaoDaConsulta}
          onFechar={() => setConsulta(null)}
        />
      ) : null}
    </div>
  );
}

/** Os centros de custo: a lista dos agrupamentos (desde 11/12/2026, na lupa antes do nome), como na DRE, e a tabela do escolhido. */
const chaveCentros = (ano: number, ate: number) => ["relatorios", "resultados", ano, ate, "centros"];

/**
 * Os agrupadores dos movimentos sem centro de custo na lista dos centros (02/12/2026, pedido do Adão; antes, a aba Sem Centros de Custo),
 * no início dela, em maiúsculas: "S/ CENTRO DE CUSTO (MATRIZ)"… A chave deles leva o prefixo, para não se confundir com um centro.
 */
const PREFIXO_SEM_CENTRO = "sem:";
const SUFIXO_SEM_CENTRO: Record<string, string> = {
  PRODUCAO_MATRIZ: "MATRIZ",
  PRODUCAO_FILIAL: "FILIAL",
  DVV_MATRIZ: "DVV MATRIZ",
  DVV_FILIAL: "DVV FILIAL",
  SERVICOS: "SERVIÇOS",
  LOGISTICA: "LOGÍSTICA",
  TECNICO: "TÉCNICO",
  COMERCIAL: "COMERCIAL",
  ADMINISTRATIVO: "ADMINISTRATIVO",
};
export const nomeSemCentro = (g: { codigo: string; nome: string }) => `S/ CENTRO DE CUSTO (${SUFIXO_SEM_CENTRO[g.codigo] ?? g.nome.toUpperCase()})`;

/** Um item da lista dos centros: um agrupamento de centros ou um agrupador sem centro de custo. */
type ItemDosCentros = { chave: string; nome: string; grupo: string | null; semCentro: string | null };

/**
 * O item escolhido na lista dos centros: o escolhido, enquanto existir no período; senão, o primeiro da lista (os agrupadores sem
 * centro de custo vêm antes, para quem os vê). A lista e o escolhido, também para o Exportar.
 */
function useCentroEscolhido(ano: number, ate: number, ativo: boolean, escolhido: string | null) {
  const { user } = useAuth();
  // Os movimentos sem centro de custo não aparecem para o Coordenador (só os centros dele).
  const comSemCentros = !user?.acesso.recorteCentro || !!user.acesso.recorteDepartamento;
  const grupos = useQuery({ queryKey: chaveCentros(ano, ate), queryFn: () => relatoriosService.centros(ano, ate), enabled: ativo });
  const semCentros = useQuery({ queryKey: ["relatorios", "resultados", ano, ate, "sem_centros"], queryFn: () => relatoriosService.semCentros(ano, ate), enabled: ativo && comSemCentros });
  const itens: ItemDosCentros[] = [
    ...(comSemCentros ? (semCentros.data?.grupos ?? []) : []).map((g) => ({ chave: `${PREFIXO_SEM_CENTRO}${g.codigo}`, nome: nomeSemCentro(g), grupo: null, semCentro: g.codigo })),
    ...(grupos.data?.grupos ?? []).map((g) => ({ chave: g.grupo, nome: g.grupo, grupo: g.grupo, semCentro: null })),
  ];
  const atual = (escolhido ? itens.find((i) => i.chave === escolhido) : undefined) ?? itens[0] ?? null;
  const carregando = grupos.isPending || (comSemCentros && semCentros.isPending);
  return { grupos, semCentros, itens, atual, carregando, erro: grupos.error ?? (comSemCentros ? semCentros.error : null) };
}

function VisaoCentros({
  ano,
  ate,
  escolhido,
  onEscolher,
  comparaCom,
  prova,
}: {
  ano: number;
  ate: number;
  escolhido: string | null;
  onEscolher: (g: string) => void;
  comparaCom: MarcacaoComparavel;
  prova: CenarioDoProva[] | null;
}) {
  const { itens, atual, carregando, erro } = useCentroEscolhido(ano, ate, true, escolhido);
  const grupo = atual?.grupo ?? null;
  const semCentro = atual?.semCentro ?? null;
  // A comparação da tela no grupo (08/12/2026, pedido do Adão: as regras das outras abas): o cenário da Padrão ou os da PROVA.
  const marcacoes = prova?.map((c) => c.marcacao);
  const centro = useQuery({
    queryKey: ["relatorios", "resultados", ano, ate, "centros", grupo, comparaCom, marcacoes ?? null],
    queryFn: () => relatoriosService.centro(ano, ate, grupo!, { comparaCom, prova: marcacoes }),
    enabled: grupo !== null,
  });
  const doSemCentro = useQuery({
    queryKey: ["relatorios", "resultados", ano, ate, "sem_centros", semCentro],
    queryFn: () => relatoriosService.semCentro(ano, ate, semCentro!),
    enabled: semCentro !== null,
  });
  if (erro) return <Erro erro={erro} padrao="Erro ao carregar os centros de custo." />;
  if (carregando) return <Carregando />;
  if (itens.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhum centro de custo com valor no período.</p>;
  const consulta = semCentro !== null ? doSemCentro : centro;
  // A lista dos centros na lupa antes do nome, no rótulo da tabela (11/12/2026, pedido do Adão), no lugar da lista à esquerda.
  const lupa = (
    <ListaNaLupa
      itens={itens.map((i) => ({ chave: i.chave, nome: i.nome, negrito: !!i.semCentro }))}
      escolhido={atual?.chave ?? null}
      onEscolher={onEscolher}
      rotulo="Pesquisar centro de custo"
      placeholder="Centro de Custo…"
      vazio="Nenhum centro com esse nome."
    />
  );
  return (
    <div className="min-w-0">
      {consulta.isError ? (
        <div className="space-y-3">
          <BarraComLupa lupa={lupa} nome={atual?.nome ?? ""} />
          <Erro erro={consulta.error} padrao="Erro ao carregar o centro de custo." />
        </div>
      ) : consulta.isPending || !consulta.data || !atual ? (
        <Carregando />
      ) : semCentro !== null ? (
        <div className="space-y-3">
          {/* Os agrupadores S/ Centro de Custo são só do realizado (08/12/2026): sem a comparação, com o aviso. */}
          <AvisoDaComparacao>
            Os agrupadores S/ Centro de Custo são só do realizado: os cenários não têm lançamentos sem centro de custo, e a tabela fica sem a comparação.
          </AvisoDaComparacao>
          <TabelaResultados key={atual.chave} dados={doSemCentro.data!} titulo={atual.nome} visao={{ semCentro }} nomeVisao={atual.nome} antesDoTitulo={lupa} />
        </div>
      ) : (
        <div className="space-y-3">
          <AvisoSemADimensao dados={centro.data!} dimensao="centros" />
          <TabelaResultados
            key={atual.chave}
            dados={centro.data!}
            titulo={grupo ?? ""}
            visao={{ grupo: grupo! }}
            nomeVisao={grupo ?? ""}
            antesDoTitulo={lupa}
            aoLadoDoTitulo={<InfoAgrupamento grupo={grupo ?? ""} centros={centro.data!.centros ?? []} periodo="no período" />}
            {...comparacaoDaTela(centro.data!, prova)}
          />
        </div>
      )}
    </div>
  );
}

/** A linha escolhida (a primeira da lista, sem escolha) na aba Linhas: a lista e o id, também para o Exportar. */
function useLinhaEscolhida(ano: number, ate: number, ativo: boolean, escolhida: string | null) {
  const lista = useQuery({ queryKey: ["relatorios", "resultados", ano, ate, "linhas"], queryFn: () => relatoriosService.linhas(ano, ate), enabled: ativo });
  const linhas = lista.data?.linhas ?? [];
  const id = (escolhida && linhas.some((l) => l.id === escolhida) ? escolhida : linhas[0]?.id) ?? null;
  return { lista, id };
}

/** O aviso das competências fechadas antes da etapa Linhas, sem as linhas gravadas (a aba Linhas e a Rateios por Linha das Premissas). */
export function AvisoSemLinhas({ semLinhas }: { semLinhas: string[] }) {
  return semLinhas.length ? (
    <div className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
      {semLinhas.length === 1 ? "A competência" : "As competências"} {semLinhas.join(", ")} {semLinhas.length === 1 ? "foi fechada" : "foram fechadas"} antes da
      etapa Linhas e {semLinhas.length === 1 ? "aparece" : "aparecem"} sem valor: grave as linhas em Fechamento Mensal › competência › Resultados, aba Linhas.
    </div>
  ) : null;
}

/**
 * As linhas de produto e de obra (26/10/2026): a lista por unidade (desde 11/12/2026, na lupa antes do nome) e a DRE da escolhida, da receita à Margem de Contribuição
 * (a aba Linhas). Os valores são os gravados na etapa Linhas da apuração de cada competência fechada.
 */
function VisaoLinhas({
  ano,
  ate,
  escolhida,
  onEscolher,
  comparaCom,
  prova,
}: {
  ano: number;
  ate: number;
  escolhida: string | null;
  onEscolher: (l: string) => void;
  comparaCom: MarcacaoComparavel;
  prova: CenarioDoProva[] | null;
}) {
  const { lista, id } = useLinhaEscolhida(ano, ate, true, escolhida);
  const linhas = lista.data?.linhas ?? [];
  // A comparação da tela na linha (08/12/2026, pedido do Adão: as regras das outras abas): o cenário da Padrão ou os da PROVA.
  const marcacoes = prova?.map((c) => c.marcacao);
  const linha = useQuery({
    queryKey: ["relatorios", "resultados", ano, ate, "linhas", id, false, comparaCom, marcacoes ?? null],
    queryFn: () => relatoriosService.linha(ano, ate, id!, false, { comparaCom, prova: marcacoes }),
    enabled: id !== null,
  });
  if (lista.isError) return <Erro erro={lista.error} padrao="Erro ao carregar as linhas." />;
  if (lista.isPending) return <Carregando />;
  if (linhas.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma linha das unidades que o seu perfil lê.</p>;
  return (
    <div className="space-y-4">
      <AvisoSemLinhas semLinhas={lista.data?.semLinhas ?? []} />
      {linha.data ? <AvisoSemADimensao dados={linha.data} dimensao="linhas" /> : null}
      <PainelDeLinhas linhas={linhas} id={id} onEscolher={onEscolher} linha={linha} comparacao={(d) => comparacaoDaTela(d, prova)} />
    </div>
  );
}

/**
 * A lista das linhas por unidade (desde 11/12/2026, na lupa antes do nome, no rótulo da tabela) e a DRE da escolhida: a aba Linhas dos Resultados Empresariais, com um mês só (`soOMes`,
 * sem as colunas do exercício) a aba Linhas da tela Resultados do Fechamento Mensal, com `rateios`, a aba Rateios por Linha das
 * Premissas do Realizado por Obra (o extrato pelo `buscarExtrato` dela) e, com `aoAbrirValor` (07/12/2026), a aba Linhas dos Resultados
 * dos cenários analíticos (sem lançamentos, os valores abrem a Composição do Valor dela).
 */
export function PainelDeLinhas({
  linhas,
  id,
  onEscolher,
  linha,
  rateios = false,
  soOMes = false,
  comRateiosSemTarefa = false,
  buscarExtrato,
  aoAbrirValor,
  doCenario = false,
  comExtrato = true,
  comparacao,
  recolheTodosOsMeses = false,
}: {
  linhas: LinhaDoNegocio[];
  id: string | null;
  onEscolher: (l: string) => void;
  linha: UseQueryResult<ResultadosDaLinha>;
  rateios?: boolean;
  soOMes?: boolean;
  /**
   * O aviso dos Rateios sem Tarefa (o que a linha recebeu por eles) acima da DRE e o destaque deles no extrato: nenhuma tela o pede
   * (07/12/2026, pedido do Adão: saiu também da aba Linhas do Fechamento Mensal).
   */
  comRateiosSemTarefa?: boolean;
  /** Sem `comExtrato` (08/12/2026: os Comparativos de Resultados, sem os extratos), os valores não abrem nada. */
  comExtrato?: boolean;
  /** O extrato de um valor (sem ele, o da aba Linhas dos Resultados Empresariais; nos `rateios`, só com ele). */
  buscarExtrato?: (ano: number, mes: number, linha: string, codigo: string) => Promise<ExtratoDaLinha>;
  /** O que o clique num valor abre no lugar do extrato (07/12/2026: a composição dos valores da aba Linhas dos cenários analíticos). */
  aoAbrirValor?: (l: LinhaResultado, m: MesRelatorio) => void;
  /** A tabela dos cenários (os meses recolhidos todos, o R$/m³ só no total), como as outras abas da tela Resultados deles. */
  doCenario?: boolean;
  /**
   * A comparação da linha (08/12/2026, pedido do Adão: a aba Linhas com as regras de comparação das outras abas): os `comparados` (a PROVA
   * dos Resultados Empresariais, as comparações dos Comparativos de Resultados) e as variações deles, pelos dados da linha escolhida; sem
   * ela, o orçado das linhas, quando vem.
   */
  comparacao?: (dados: ResultadosDaLinha) => { comparados?: ComparadoDaTabela[]; variacoesComUmComparado?: boolean; variacoesNaProva?: boolean };
  /** Recolhidos, sem nenhum mês (08/12/2026: os Comparativos de Resultados), como `recolheTodosOsMeses` da tabela. */
  recolheTodosOsMeses?: boolean;
}) {
  const unidades = [...new Set(linhas.map((l) => l.unidade))];
  const escolhidaAgora = linhas.find((l) => l.id === id);
  // O extrato de um valor (02/12/2026, pedido do Adão): o item (ou o total) e o mês clicados.
  const [extrato, setExtrato] = useState<{ linha: LinhaResultado; mes: MesRelatorio } | null>(null);
  // O aviso e o destaque dos Rateios sem Tarefa, só com `comRateiosSemTarefa`.
  const comRateioSemTarefa = comRateiosSemTarefa && !rateios;
  const recebido = comRateioSemTarefa && linha.data ? (linha.data.rateioSemTarefa ?? 0) : 0;
  const semExtrato = comRateioSemTarefa && linha.data ? (linha.data.mesesSemExtrato ?? []) : [];
  const abreExtrato = comExtrato && (!rateios || !!buscarExtrato);
  // A lista das linhas, por unidade, na lupa antes do nome, no rótulo da tabela (11/12/2026, pedido do Adão), no lugar da lista à esquerda.
  const lupa = (
    <ListaNaLupa
      itens={unidades.flatMap((u) =>
        linhas.filter((l) => l.unidade === u).map((l) => ({ chave: l.id, nome: l.nome, grupo: l.nomeUnidade, detalhe: l.ativo ? undefined : "Inativa", textoDaBusca: l.nomeUnidade })),
      )}
      escolhido={id}
      onEscolher={onEscolher}
      rotulo="Pesquisar linha"
      placeholder="Linha ou unidade…"
      vazio="Nenhuma linha com esse nome."
    />
  );
  return (
      <div>
        <div className="min-w-0">
          {linha.isError ? (
            <div className="space-y-3">
              <BarraComLupa lupa={lupa} nome={escolhidaAgora ? `${escolhidaAgora.nome} · ${escolhidaAgora.nomeUnidade}` : ""} />
              <Erro erro={linha.error} padrao="Erro ao carregar a linha." />
            </div>
          ) : linha.isPending || !escolhidaAgora ? (
            <Carregando />
          ) : (
            <div className="space-y-4">
              {/* O que a linha recebeu pelos Rateios sem Tarefa (02/12/2026, pedido do Adão), em destaque: só no Fechamento Mensal. */}
              {comRateioSemTarefa && Math.abs(recebido) >= 0.005 ? (
                <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
                  <p className="font-medium text-gray-900">Rateios sem Tarefa</p>
                  <p className="mt-1">
                    {soOMes ? "No mês" : "No período"}, {escolhidaAgora.nome} recebeu{" "}
                    <span className="font-semibold text-gray-900">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(recebido)}</span> pelos
                    Rateios sem Tarefa: os custos dos centros de obra sem tarefa com linha na coluna do custo (os documentos com a tarefa vazia, os lançamentos
                    sem documento e as tarefas sem linha), divididos entre as linhas da unidade pela regra da Origem (Cadastros Gerais › Controladoria ›
                    Rateios sem Tarefa). O valor de cada mês abre o extrato, com esses movimentos destacados.
                    {semExtrato.length ? ` ${semExtrato.join(", ")} ${semExtrato.length === 1 ? "foi gravado" : "foram gravados"} antes do extrato e ${semExtrato.length === 1 ? "fica" : "ficam"} fora do total.` : ""}
                  </p>
                </div>
              ) : null}
              <TabelaResultados
                key={`${id}-${rateios}`}
                dados={linha.data}
                titulo={`${escolhidaAgora.nome} · ${escolhidaAgora.nomeUnidade}`}
                visao={{ unidade: escolhidaAgora.unidade }}
                nomeVisao={escolhidaAgora.nome}
                antesDoTitulo={lupa}
                consultas={false}
                soOMes={soOMes}
                aoAbrirMes={aoAbrirValor ?? (abreExtrato ? (l, m) => setExtrato({ linha: l, mes: m }) : undefined)}
                rotuloDoValor={aoAbrirValor ? "Composição" : undefined}
                doCenario={doCenario}
                recolheTodosOsMeses={recolheTodosOsMeses}
                {...comparacao?.(linha.data)}
              />
            </div>
          )}
        </div>
        {extrato && escolhidaAgora && linha.data ? (
          <ExtratoDaLinhaDialog
            ano={linha.data.ano}
            mes={extrato.mes.mes}
            rotuloDoMes={extrato.mes.rotulo}
            linhaId={escolhidaAgora.id}
            nomeDaLinha={escolhidaAgora.nome}
            codigo={extrato.linha.codigo}
            descricao={extrato.linha.descricao}
            destacaSemTarefa={comRateioSemTarefa}
            rateios={rateios}
            buscar={buscarExtrato}
            // O mês anterior e o seguinte (08/12/2026, pedido do Adão): os meses apurados em que o mesmo valor tem extrato.
            navegacao={navegacaoEntre(
              linha.data.meses,
              extrato.mes,
              (i) => !!linha.data?.meses[i]?.apurado && extrato.linha.meses[i] !== undefined && extrato.linha.meses[i].valor !== null,
              (m) => setExtrato({ linha: extrato.linha, mes: m }),
            )}
            onFechar={() => setExtrato(null)}
          />
        ) : null}
      </div>
  );
}

/**
 * A comparação da tela numa tabela: na Comparação PROVA, os cenários dela que o servidor achou (na aba Centros de Custo e na Linhas, só os
 * analíticos), na ordem do PROVA, cada um com as cores dele, com a Diferença e o Atingimento depois do total de cada um (08/12/2026,
 * pedido do Adão); na Padrão, o orçado dos dados (nenhuma prop).
 */
export function comparacaoDaTela(d: Resultados, prova: CenarioDoProva[] | null): { comparados?: ComparadoDaTabela[]; variacoesNaProva?: boolean } {
  if (!prova) return {};
  return {
    comparados: comCor(d.prova ?? []).map((c) => ({
      chave: c.marcacao,
      rotulo: c.rotulo,
      dica: `${c.rotulo}: ${c.cenario}`,
      estilo: ESTILOS_NA_TABELA[c.marcacao],
      celulas: (l: LinhaResultado) => l.prova?.[c.marcacao],
      ano: c.ano,
    })),
    variacoesNaProva: true,
  };
}

/** O destaque padrão (a borda esquerda amarelo-ouro) dos avisos da comparação. */
export function AvisoDaComparacao({ children }: { children: ReactNode }) {
  return <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">{children}</p>;
}

/** Os nomes em lista: "A", "A e B", "A, B e C". */
const emLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/**
 * O aviso dos cenários sintéticos na comparação das abas Centros de Custo e Linhas (08/12/2026): o sintético não tem centros de custo nem
 * linhas e fica fora da tabela (sem colunas vazias), como o comparado sintético das mesmas abas nos cenários.
 */
export function AvisoSemADimensao({ dados, dimensao }: { dados: Resultados; dimensao: "centros" | "linhas" }) {
  const oQue = dimensao === "centros" ? "centros de custo" : "linhas";
  const doOrcado = dimensao === "centros" ? dados.orcadoSemCentros : dados.orcadoSemLinhas;
  const daProva = (dimensao === "centros" ? dados.provaSemCentros : dados.provaSemLinhas) ?? [];
  if (doOrcado) return <AvisoDaComparacao>O cenário do orçado, {doOrcado}, é sintético e não tem {oQue}: a tabela fica sem o orçado.</AvisoDaComparacao>;
  if (!daProva.length) return null;
  const um = daProva.length === 1;
  return (
    <AvisoDaComparacao>
      {um ? "O cenário" : "Os cenários"} {emLista(daProva)} da Comparação PROVA {plural(daProva.length, "é sintético", "são sintéticos")} e não {um ? "tem" : "têm"} {oQue}: a
      tabela fica sem {um ? "ele" : "eles"}.
    </AvisoDaComparacao>
  );
}

/**
 * Uma visão com o orçado (o Consolidado e as unidades). Com a Comparação PROVA (31/10/2026), os cenários dela lado a lado,
 * cada um com as cores dele, no lugar do orçado, com a Diferença e o Atingimento depois do total de cada um (08/12/2026).
 */
function VisaoUnidade({ ano, ate, visao, nome, comparaCom, prova }: { ano: number; ate: number; visao: number; nome: string; comparaCom: MarcacaoComparavel; prova: CenarioDoProva[] | null }) {
  const marcacoes = prova?.map((c) => c.marcacao);
  const consulta = useQuery({
    queryKey: ["relatorios", "resultados", ano, ate, "visao", visao, comparaCom, marcacoes ?? null],
    queryFn: () => relatoriosService.resultados(ano, ate, visao, comparaCom, marcacoes),
  });
  if (consulta.isError) return <Erro erro={consulta.error} padrao="Erro ao carregar os resultados." />;
  if (consulta.isPending) return <Carregando />;
  return (
    <TabelaResultados
      key={visao}
      dados={consulta.data}
      titulo={`Resultados · ${nome}`}
      visao={visao === 0 ? { consolidado: true } : { unidade: visao }}
      nomeVisao={nome}
      {...comparacaoDaTela(consulta.data, prova)}
    />
  );
}

/**
 * A aba Departamentos (23/11/2026, pedido do Adão): a DRE do Consolidado, com os mesmos totais, mas cada departamento de CPP a DA
 * só com os grupos de centros de custo (o valor de cada um no departamento, pela regra da apuração), sem as atribuições. A comparação é
 * a da tela, como nas visões (08/12/2026, pedido do Adão; antes, sempre a Comparação Padrão): o orçado da Padrão ou os cenários da PROVA.
 * Um cenário sintético não tem centros: as linhas dos centros ficam sem ele, com o aviso.
 */
function VisaoDepartamentos({ ano, ate, comparaCom, prova }: { ano: number; ate: number; comparaCom: MarcacaoComparavel; prova: CenarioDoProva[] | null }) {
  const marcacoes = prova?.map((c) => c.marcacao);
  const consulta = useQuery({
    queryKey: ["relatorios", "resultados", ano, ate, "departamentos", comparaCom, marcacoes ?? null],
    queryFn: () => relatoriosService.departamentos(ano, ate, comparaCom, marcacoes),
  });
  if (consulta.isError) return <Erro erro={consulta.error} padrao="Erro ao carregar os departamentos." />;
  if (consulta.isPending) return <Carregando />;
  const semCentros = prova ? (consulta.data.provaSemCentros ?? []) : [];
  return (
    <div className="space-y-3">
      {/* No destaque padrão (02/12/2026, pedido do Adão), com a borda esquerda amarelo-ouro. */}
      {!prova && consulta.data.orcadoSemCentros ? (
        <AvisoDaComparacao>
          O cenário do orçado, {consulta.data.orcadoSemCentros}, é sintético e não tem centros de custo: as linhas dos centros ficam sem o orçado.
        </AvisoDaComparacao>
      ) : null}
      {semCentros.length ? (
        <AvisoDaComparacao>
          {semCentros.length === 1 ? "O cenário" : "Os cenários"} {emLista(semCentros)} da Comparação PROVA {plural(semCentros.length, "é sintético", "são sintéticos")} e não{" "}
          {semCentros.length === 1 ? "tem" : "têm"} centros de custo: as linhas dos centros ficam sem {semCentros.length === 1 ? "ele" : "eles"}.
        </AvisoDaComparacao>
      ) : null}
      <TabelaResultados dados={consulta.data} titulo="Resultados · Departamentos" visao={{ consolidado: true }} nomeVisao="Departamentos" {...comparacaoDaTela(consulta.data, prova)} />
    </div>
  );
}

/**
 * A etapa das tabelas da DRE (TabelaResultados), no lugar da comum: os rótulos não filtram, e a tabela rola para os lados com a descrição e
 * os rótulos presos.
 */
export const ETAPA_DAS_TABELAS_DA_DRE: EtapaDoTour = {
  titulo: "Tabelas",
  alvo: "main table thead",
  texto:
    "A tabela rola para os lados pela barra presa no pé da janela, com a descrição e os rótulos presos. Para ajustar a largura de uma coluna, arraste a divisa entre dois rótulos; dois cliques nela voltam às larguras padrão.",
};

/** A etapa do menu de níveis e da seta dos meses (as marcas `data-tour` da TabelaResultados). */
export const ETAPA_DOS_NIVEIS_E_MESES: EtapaDoTour = {
  titulo: "Níveis e Meses",
  alvo: '[data-tour="niveis-e-meses"]',
  texto: "O menu de níveis mostra os Totais, as Atribuições ou as Contas. A seta ao lado recolhe ou expande os meses anteriores ao escolhido.",
};

/**
 * Os Custos de Serviços agrupados (lib/custosDeServicosAgrupados), nos tours das telas com as DREs agrupadas: a etapa, só com o
 * agrupamento ligado (no lugar do parágrafo NotaCustosDeServicosAgrupados do Sobre).
 */
export const ETAPAS_DOS_CUSTOS_DE_SERVICOS: EtapaDoTour[] = AGRUPA_CUSTOS_DE_SERVICOS
  ? [
      {
        titulo: "Custos de Serviços",
        alvo: '[data-tour="tabela-resultados"]',
        texto:
          "Nas DREs do Consolidado, de Serviços e dos centros de custo, a Montagem (CSM) e os Complementares (CSC) aparecem somados em Custos de Serviços (CS), e as receitas de montagem e complementar, nas Receitas de Serviços. O extrato de uma linha somada traz os lançamentos das duas.",
      },
    ]
  : [];

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): as
 * visões, a tabela da aba aberta e os botões da lista de ações.
 */
function tourDosResultados(visao: string, comAbas: boolean): EtapaDoTour[] {
  const nasReceitas = visao === ABA_RECEITAS_POR_OBRA;
  const nasLinhas = visao === "linhas";
  return [
    {
      titulo: "Resultados",
      texto:
        "A DRE de Resultados Empresariais mês a mês no exercício, com o valor, a participação (%) e o R$/m³, ao lado do cenário comparado. Os valores são os apurados e congelados das competências fechadas.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto:
        "Consolidado, cada unidade, Departamentos (os departamentos abertos pelos centros de custo), Centros de Custo, Linhas (a DRE de cada linha de produto e de obra) e Receitas por Obra. Clique no nome da aba aberta, no caminho, para trocar de aba.",
      semAlvo: "Seu perfil não tem acesso a nenhuma aba desta tela.",
    },
    ...(!comAbas
      ? []
      : nasReceitas
        ? [ETAPA_DAS_RECEITAS_POR_OBRA]
        : [
            ...(visao === "centros" || nasLinhas
              ? [
                  {
                    titulo: nasLinhas ? "Linha" : "Centro de Custo",
                    alvo: '[data-tour="lupa-da-tabela"]',
                    texto: nasLinhas
                      ? "A lupa antes do nome abre a lista das linhas de cada unidade, com a busca."
                      : "A lupa antes do nome abre a lista dos centros de custo, com a busca. No início dela, os agrupadores S/ Centro de Custo: os lançamentos que deveriam ter um centro de custo e não têm.",
                  },
                ]
              : []),
            {
              titulo: "Tabela da DRE",
              alvo: '[data-tour="tabela-resultados"]',
              texto: nasLinhas
                ? "A DRE da linha, da receita à Margem de Contribuição. Clique no valor de um mês para abrir o Extrato da Linha, com os movimentos que o formaram."
                : "Clique no valor de um mês, numa linha com lupa, para ver os lançamentos de origem. No extrato, a conta abre o Cubo Contábil, com os itens das notas e das requisições e o Contestar.",
              semAlvo: "A tabela aparece com uma competência fechada.",
            },
            ETAPA_DOS_NIVEIS_E_MESES,
            ...ETAPAS_DOS_CUSTOS_DE_SERVICOS,
            ETAPA_DAS_TABELAS_DA_DRE,
          ]),
    {
      titulo: "Exercício e Até o Mês",
      acao: "Exercício",
      texto: "Escolhem o exercício e o último mês mostrado. Só as competências fechadas aparecem.",
    },
    {
      titulo: "Comparação",
      acao: "Comparação",
      texto:
        "Escolhe os cenários comparados: na Padrão, um cenário, com a Diferença, o Atingimento e a Eficiência; na PROVA, de dois a quatro, lado a lado. A escolha vale também no Painel de Bordo.",
    },
    ...(comAbas
      ? [
          {
            titulo: "Pesquisar",
            acao: "Pesquisar",
            texto: "Procura os movimentos de um fornecedor, de um cliente ou de uma conta de resultado no exercício, com os itens e o Contestar.",
          },
          {
            titulo: "Exportar",
            acao: "Exportar",
            texto: nasReceitas
              ? "Leva as obras que os filtros deixam a um arquivo Excel ou PDF."
              : "Leva a aba aberta, ou todas as unidades, os centros de custo ou as linhas, a um arquivo Excel ou PDF; em Imagem, a tabela da tela. A opção Incluir a Aba Detalhes traz os movimentos do Cubo Contábil.",
          },
        ]
      : []),
  ];
}

export function ResultadosContent() {
  // O nome das unidades no cadastro (25/11/2026: muda a qualquer momento).
  const { nomeDaVisao } = useNomesDasUnidades();
  const VISOES = TODAS_AS_VISOES.map((v) => (/^[0-7]$/.test(v.chave) ? { ...v, nome: nomeDaVisao(v.chave) } : v));
  useRegistrarAcessoTela("/resultados-empresariais/resultados");
  const exercicios = useExercicios();
  const { user } = useAuth();
  // Os movimentos sem centro de custo (no início da lista dos centros) não aparecem para o Coordenador (só os centros dele).
  const comSemCentros = !user?.acesso.recorteCentro || user.acesso.recorteDepartamento;
  // Todas as abas para quem lê a tela (02/12/2026, pedido do Adão): o servidor dá todas com a leitura dela; o recorte vale nos extratos.
  const { hasPermission } = usePermissions();
  const le = (aba: string) => hasPermission(`relatorio_resultados.${aba}:ler`);
  const visoes = VISOES.filter((v) => !v.foraDaTela && le(v.aba));
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [ateEscolhido, setAte] = useState<number | null>(null);
  const [visaoEscolhida, setVisao] = useAbaLembrada("visao", "0");
  const visao = visoes.some((v) => v.chave === visaoEscolhida) ? visaoEscolhida : (visoes[0]?.chave ?? "");
  // O centro escolhido fica aqui: o Exportar dele vai para a linha das abas, como nas demais visões.
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const ano = anoEscolhido ?? exercicios.anos[0];
  const meses = ano ? exercicios.mesesDe(ano) : [];
  // O mês escolhido vale se foi apurado no exercício; senão, o último apurado.
  const ate = ateEscolhido && meses.includes(ateEscolhido) ? ateEscolhido : meses[meses.length - 1];
  const { atual: centroAtual } = useCentroEscolhido(ano ?? 0, ate ?? 0, visao === "centros" && !!ano && !!ate, escolhido);
  // A linha escolhida (26/10/2026) na aba Linhas.
  const [linha, setLinha] = useState<string | null>(null);
  const nasLinhas = visao === "linhas";
  const { id: linhaEscolhida } = useLinhaEscolhida(ano ?? 0, ate ?? 0, nasLinhas && !!ano && !!ate, linha);
  // As Receitas por Obra (28/12/2026): as do mês do Período, só com a aba aberta.
  const nasReceitas = visao === ABA_RECEITAS_POR_OBRA;
  const receitas = useReceitasPorObra(ano, ate, nasReceitas);
  const periodo = { ano, ate };
  const comparacao = useComparaCom(ano ?? null);
  // A comparação da tela no Exportar das unidades (16/11/2026, pedido do Adão): as linhas que entram sem o realizado são
  // as que têm o orçado do cenário comparado (a Padrão ou a PROVA), e o arquivo traz as mesmas linhas da tela.
  const daComparacao = {
    ...(comparacao.comparaCom !== "ORCAMENTO_EMPRESARIAL" ? { comparaCom: comparacao.comparaCom } : {}),
    ...(comparacao.prova ? { prova: comparacao.prova.map((c) => c.marcacao).join(",") } : {}),
  };
  // O Exportar (14/10/2026: na altura do título, com as opções de todas as abas): o que está na tela (a visão, o centro,
  // o grupo sem centro escolhidos) e os "todos" de cada aba que o perfil lê.
  const veSemCentrosNaAba = comSemCentros && le("centros");
  const atual: OpcaoExportar | null =
    visao === "centros"
      ? centroAtual?.semCentro
        ? { chave: "atual", excel: "Centro de Custo Atual", pdf: "Centro de Custo Atual", params: { ...periodo, visao: "sem_centros", grupo: centroAtual.semCentro } }
        : centroAtual?.grupo
          ? { chave: "atual", excel: "Centro de Custo Atual", pdf: "Centro de Custo Atual", params: { ...periodo, grupo: centroAtual.grupo } }
          : null
      : nasLinhas
            ? linhaEscolhida
              ? { chave: "atual", excel: "Linha Atual", pdf: "Linha Atual", params: { ...periodo, visao, linha: linhaEscolhida } }
              : null
          : visao
            ? { chave: "atual", excel: "Visão Atual", pdf: "Visão Atual", params: { ...periodo, visao, ...daComparacao } }
            : null;
  const opcoesExportar: OpcaoExportar[] = [
    ...(atual ? [atual] : []),
    // Todas as unidades pedem as oito abas (o Consolidado e as sete unidades); os centros e os sem centro, a deles.
    ...(VISOES.filter((v) => /^[0-7]$/.test(v.chave)).every((v) => le(v.aba)) ? [{ chave: "unidades", excel: "Todas as Unidades (uma por aba)", pdf: "Todas as Unidades (uma por página)", params: { ...periodo, escopo: "unidades", ...daComparacao } }] : []),
    ...(le("centros")
      ? [
          { chave: "centros", excel: "Todos os Centros de Custo (um por aba)", pdf: "Todos os Centros de Custo (um por página)", params: { ...periodo, escopo: "centros" } },
          { chave: "centros_arquivos", excel: "Todos os Centros de Custo (um arquivo por centro)", pdf: null, params: { ...periodo, escopo: "centros_arquivos" } },
        ]
      : []),
    ...(veSemCentrosNaAba ? [{ chave: "sem_centros", excel: "Todos os S/ Centro de Custo (um por aba)", pdf: "Todos os S/ Centro de Custo (um por página)", params: { ...periodo, escopo: "sem_centros" } }] : []),
    ...(le("linhas") ? [{ chave: "linhas", excel: "Todas as Linhas (uma por aba)", pdf: "Todas as Linhas (uma por página)", params: { ...periodo, escopo: "linhas" } }] : []),
  ];

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Resultados"
        tour={tourDosResultados(visao, visoes.length > 0)}
        acoes={
          ano && ate ? (
            <div className="flex flex-wrap items-center justify-end gap-3">
            <SeletorPeriodo
              ano={ano}
              ate={ate}
              anos={exercicios.anos}
              meses={meses}
              onAno={(a) => {
                setAno(a);
                setAte(null);
              }}
              onAte={setAte}
            />
            {/* A Comparação (21/10/2026), entre os cenários marcados (de qualquer exercício, 22/10/2026); num modal, com a Padrão e a PROVA (31/10/2026). */}
            <SeletorComparaCom comparacao={comparacao} />
            {/* O Pesquisar (11/11/2026, pedido do Adão), antes do Exportar: os movimentos de um fornecedor ou de uma conta. */}
            {visoes.length ? <PesquisarResultados ano={ano} ate={ate} /> : null}
            {/* Nas Receitas por Obra, o Exportar da tabela das obras. */}
            {nasReceitas ? <ExportarReceitasPorObra receitas={receitas} /> : opcoesExportar.length && visoes.length ? <ExportarRelatorio
                caminho="resultados"
                opcoes={opcoesExportar}
                padrao={`Resultados ${ano}`}
                detalhes
                imagem={{ nome: `Resultados ${ano} - ${VISOES.find((v) => v.chave === visao)?.nome ?? ""}` }}
              /> : null}
            </div>
          ) : null
        }
      />

      {exercicios.carregando ? (
        <Carregando />
      ) : !ano || !ate ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma competência fechada ainda.</p>
      ) : (
        <>
          {!visoes.length ? (
            <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
          ) : null}
          {/* As visões no caminho da barra do topo (17/12/2026). */}
          {visoes.length ? <Abas rotulo="Visão dos resultados" ativa={visao} onMudar={setVisao} abas={visoes.map((v) => ({ chave: v.chave, rotulo: v.nome }))} /> : null}
          {!visao ? null : visao === "departamentos" ? (
            <VisaoDepartamentos ano={ano} ate={ate} comparaCom={comparacao.comparaCom} prova={comparacao.prova} />
          ) : visao === "centros" ? (
            <VisaoCentros ano={ano} ate={ate} escolhido={escolhido} onEscolher={setEscolhido} comparaCom={comparacao.comparaCom} prova={comparacao.prova} />
          ) : nasLinhas ? (
            <VisaoLinhas ano={ano} ate={ate} escolhida={linha} onEscolher={setLinha} comparaCom={comparacao.comparaCom} prova={comparacao.prova} />
          ) : nasReceitas ? (
            <ReceitasPorObraDosResultados receitas={receitas} />
          ) : (
            <VisaoUnidade ano={ano} ate={ate} visao={Number(visao)} nome={VISOES.find((v) => v.chave === visao)!.nome} comparaCom={comparacao.comparaCom} prova={comparacao.prova} />
          )}
        </>
      )}
    </div>
  );
}
