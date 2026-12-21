"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { ListaNaLupa, BarraComLupa } from "@/components/shared/ListaNaLupa";
import { ErroCarga } from "@/components/shared/Estados";
import { useAuth } from "@/context/AuthContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { Seletor } from "@/app/relatorios/components/SeletorPeriodo";
import {
  SeletorComparaCom,
  useComparaCom,
} from "@/app/relatorios/components/ComparaCom";
import {
  ExportarRelatorio,
  type OpcaoExportar,
} from "@/app/relatorios/components/ExportarRelatorio";
import type { CenarioDoProva } from "@/app/relatorios/components/cenariosDoProva";
import {
  AvisoDaComparacao,
  AvisoSemADimensao,
  comparacaoDaTela,
  nomeSemCentro,
  TabelaResultados,
} from "@/app/relatorios/resultados/ResultadosContent";
import {
  mensagemDeErro,
  type LinhaResultado,
  type MarcacaoComparavel,
  type Resultados,
} from "@/app/relatorios/services/relatoriosService";
import { InfoAgrupamento } from "@/app/competencias/[anoMes]/dre/components/InfoAgrupamento";
import { MESES } from "@/app/competencias/[anoMes]/utils/formatacao";

import {
  acompanhamentoGastosService,
  type AlvoDoExtrato,
  type MesBuscado,
} from "../services/acompanhamentoGastosService";
import { ExtratoDialog } from "./ExtratoDialog";

export type AbaDosGastos = "departamentos" | "centros";
const HREF: Record<AbaDosGastos, string> = {
  departamentos: "/acompanhamento-dos-gastos/departamentos",
  centros: "/acompanhamento-dos-gastos/centros-de-custo",
};
const MESES_CURTOS = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
];
const doisDigitos = (n: number) => String(n).padStart(2, "0");
const chaveDoMes = (m: { ano: number; mes: number }) =>
  `${m.ano}-${doisDigitos(m.mes)}`;
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const Carregando = () => (
  <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
);
const Erro = ({ erro, padrao }: { erro: unknown; padrao: string }) => (
  <ErroCarga mensagem={mensagemDeErro(erro, padrao)} />
);

/** O aviso de exceção (a borda esquerda vermelha, como os da Operação): a busca que falhou. */
function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-sm border border-gray-200 border-l-4 border-l-red-600 bg-white px-3 py-1.5 text-xs text-gray-800">
      {children}
    </p>
  );
}

/** A Competência escolhida, guardada na sessão do navegador (a mesma nas duas abas); sem ela, o mês buscado mais recente. */
const CHAVE_DA_COMPETENCIA = "sig.acompanhamento-gastos.competencia";
function useCompetencia(meses: MesBuscado[]) {
  const [escolhida, setEscolhida] = useState<string | null>(() =>
    typeof window === "undefined"
      ? null
      : sessionStorage.getItem(CHAVE_DA_COMPETENCIA),
  );
  const comDados = meses.filter((m) => m.buscadoEm);
  const atual =
    comDados.find((m) => chaveDoMes(m) === escolhida) ?? comDados[0] ?? null;
  const escolher = (chave: string) => {
    sessionStorage.setItem(CHAVE_DA_COMPETENCIA, chave);
    setEscolhida(chave);
  };
  return { comDados, atual, escolher };
}

/**
 * Os dados de um mês só na tabela dos Resultados (21/12/2026): sem o total do exercício (soOMes) e sem as colunas %, R$/m³ e Eficiência
 * (pedido do Adão no mesmo dia), o comparado e as variações (a Diferença
 * e o Atingimento) são os do mês, com o rótulo do mês ("FORECAST DEZ/26"). Na aba Departamentos, as linhas dos grupos de
 * centros abrem o extrato (o servidor confere o recorte e as informações sensíveis).
 */
function doMes(d: Resultados, mes: number): Resultados {
  const rotuloDoMes = (ano: number | null | undefined) =>
    `${MESES_CURTOS[mes - 1]}/${String(ano ?? d.ano).slice(2)}`;
  return {
    ...d,
    comparado: {
      nome: d.cenarioOrcado ?? d.rotuloComparado ?? "Orçado",
      ano: d.anoComparado ?? d.ano,
      rotulo: `${(d.rotuloComparado ?? "Orçado").toUpperCase()} ${rotuloDoMes(d.anoComparado)}`,
      dica: `O mês de ${d.cenarioOrcado ?? d.rotuloComparado ?? "Orçado"}`,
    },
    linhas: d.linhas.map((l) => ({
      ...l,
      ...(l.orcado
        ? { orcado: { ...l.orcado, total: l.orcado.mes ?? l.orcado.total } }
        : {}),
      ...(l.prova
        ? {
            prova: Object.fromEntries(
              Object.entries(l.prova).map(([k, v]) => [
                k,
                v ? { ...v, total: v.mes } : v,
              ]),
            ),
          }
        : {}),
      ...(l.centro ? { podeDetalhar: true } : {}),
    })),
  };
}

/** A comparação da tela num mês só: na PROVA, cada cenário com o rótulo do mês. */
function comparacaoDoMes(
  d: Resultados,
  prova: CenarioDoProva[] | null,
  mes: number,
) {
  const c = comparacaoDaTela(d, prova);
  return c.comparados
    ? {
        ...c,
        comparados: c.comparados.map((x) => ({
          ...x,
          rotuloDoTotal: `${x.rotulo.toUpperCase()} ${MESES_CURTOS[mes - 1]}/${String(x.ano ?? d.ano).slice(2)}`,
        })),
      }
    : c;
}

type Periodo = { ano: number; mes: number };
type Extrato = {
  linha: string;
  descricao: string;
  alvo: AlvoDoExtrato;
  nomeDoAlvo: string;
};

/** A aba Departamentos: a dos Resultados Empresariais, de CPV a DA, com os grupos de centros em cada departamento. */
function Departamentos({
  ano,
  mes,
  comparaCom,
  prova,
  onExtrato,
}: Periodo & {
  comparaCom: MarcacaoComparavel;
  prova: CenarioDoProva[] | null;
  onExtrato: (e: Extrato) => void;
}) {
  const marcacoes = prova?.map((c) => c.marcacao);
  const consulta = useQuery({
    queryKey: [
      "acompanhamento-gastos",
      ano,
      mes,
      "departamentos",
      comparaCom,
      marcacoes ?? null,
    ],
    queryFn: () =>
      acompanhamentoGastosService.departamentos(
        ano,
        mes,
        comparaCom,
        marcacoes,
      ),
  });
  if (consulta.isError)
    return (
      <Erro erro={consulta.error} padrao="Erro ao carregar os departamentos." />
    );
  if (consulta.isPending) return <Carregando />;
  const d = consulta.data;
  // O total do departamento de uma linha de grupo (CPP.CENTRO.X → o total de CPP): o extrato do grupo nas contas que ele soma.
  const totalDoDepartamento = (codigo: string) =>
    d.linhas.find(
      (x) =>
        x.tipo !== "ITEM" &&
        x.codigo.split(".").length === 2 &&
        x.codigo.startsWith(`${codigo.split(".")[0]}.`),
    );
  const abrir = (l: LinhaResultado) => {
    if (l.centro) {
      const total = totalDoDepartamento(l.codigo);
      if (total)
        onExtrato({
          linha: total.codigo,
          descricao: total.descricao,
          alvo: { grupo: l.descricao, doCentro: true },
          nomeDoAlvo: l.descricao,
        });
    } else
      onExtrato({
        linha: l.codigo,
        descricao: l.descricao,
        alvo: { todos: true },
        nomeDoAlvo: "Todos os Centros de Custo",
      });
  };
  return (
    <div className="space-y-3">
      {!prova && d.orcadoSemCentros ? (
        <AvisoDaComparacao>
          O cenário do orçado, {d.orcadoSemCentros}, é sintético e não tem
          centros de custo: as linhas dos centros ficam sem o orçado.
        </AvisoDaComparacao>
      ) : null}
      <TabelaResultados
        dados={doMes(d, mes)}
        titulo="Acompanhamento dos Gastos · Departamentos"
        visao={{ consolidado: true }}
        nomeVisao="Departamentos"
        consultas={false}
        soOMes
        semPercentual
        semUnitario
        semEficiencia
        aoAbrirMes={(l) => abrir(l)}
        {...comparacaoDoMes(d, prova, mes)}
      />
    </div>
  );
}

/** Um item da lista dos centros: um grupo de centros ou um agrupador sem centro de custo (antes, para quem os vê). */
type ItemDosCentros = {
  chave: string;
  nome: string;
  grupo: string | null;
  semCentro: string | null;
};

function useCentroEscolhido(
  ano: number,
  mes: number,
  ativo: boolean,
  escolhido: string | null,
) {
  const { user } = useAuth();
  // Os movimentos sem centro de custo não aparecem para o Coordenador (só os centros dele), como nos Resultados.
  const comSemCentros =
    !user?.acesso.recorteCentro || !!user.acesso.recorteDepartamento;
  const grupos = useQuery({
    queryKey: ["acompanhamento-gastos", ano, mes, "centros"],
    queryFn: () => acompanhamentoGastosService.centros(ano, mes),
    enabled: ativo,
  });
  const semCentros = useQuery({
    queryKey: ["acompanhamento-gastos", ano, mes, "sem_centros"],
    queryFn: () => acompanhamentoGastosService.semCentros(ano, mes),
    enabled: ativo && comSemCentros,
  });
  const itens: ItemDosCentros[] = [
    ...(comSemCentros ? (semCentros.data?.grupos ?? []) : []).map((g) => ({
      chave: `sem:${g.codigo}`,
      nome: nomeSemCentro(g),
      grupo: null,
      semCentro: g.codigo,
    })),
    ...(grupos.data?.grupos ?? []).map((g) => ({
      chave: g.grupo,
      nome: g.grupo,
      grupo: g.grupo,
      semCentro: null,
    })),
  ];
  const atual =
    (escolhido ? itens.find((i) => i.chave === escolhido) : undefined) ??
    itens[0] ??
    null;
  return {
    itens,
    atual,
    carregando: grupos.isPending || (comSemCentros && semCentros.isPending),
    erro: grupos.error ?? (comSemCentros ? semCentros.error : null),
  };
}

/** A aba Centros de Custo: a lista dos grupos (na lupa antes do nome) e a tabela do escolhido, como nos Resultados. */
function Centros({
  ano,
  mes,
  centros,
  onEscolher,
  comparaCom,
  prova,
  onExtrato,
}: Periodo & {
  centros: ReturnType<typeof useCentroEscolhido>;
  onEscolher: (chave: string) => void;
  comparaCom: MarcacaoComparavel;
  prova: CenarioDoProva[] | null;
  onExtrato: (e: Extrato) => void;
}) {
  const { itens, atual, carregando, erro } = centros;
  const grupo = atual?.grupo ?? null;
  const semCentro = atual?.semCentro ?? null;
  const marcacoes = prova?.map((c) => c.marcacao);
  const centro = useQuery({
    queryKey: [
      "acompanhamento-gastos",
      ano,
      mes,
      "centros",
      grupo,
      comparaCom,
      marcacoes ?? null,
    ],
    queryFn: () =>
      acompanhamentoGastosService.centro(
        ano,
        mes,
        grupo!,
        comparaCom,
        marcacoes,
      ),
    enabled: grupo !== null,
  });
  const doSemCentro = useQuery({
    queryKey: ["acompanhamento-gastos", ano, mes, "sem_centros", semCentro],
    queryFn: () => acompanhamentoGastosService.semCentro(ano, mes, semCentro!),
    enabled: semCentro !== null,
  });
  if (erro)
    return <Erro erro={erro} padrao="Erro ao carregar os centros de custo." />;
  if (carregando) return <Carregando />;
  if (itens.length === 0)
    return (
      <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
        Nenhum centro de custo com gastos no mês.
      </p>
    );
  const consulta = semCentro !== null ? doSemCentro : centro;
  const lupa = (
    <ListaNaLupa
      itens={itens.map((i) => ({
        chave: i.chave,
        nome: i.nome,
        negrito: !!i.semCentro,
      }))}
      escolhido={atual?.chave ?? null}
      onEscolher={onEscolher}
      rotulo="Pesquisar centro de custo"
      placeholder="Centro de Custo…"
      vazio="Nenhum centro com esse nome."
    />
  );
  if (consulta.isError)
    return (
      <div className="space-y-3">
        <BarraComLupa lupa={lupa} nome={atual?.nome ?? ""} />
        <Erro
          erro={consulta.error}
          padrao="Erro ao carregar o centro de custo."
        />
      </div>
    );
  if (consulta.isPending || !consulta.data || !atual) return <Carregando />;
  const abrir = (l: LinhaResultado) =>
    onExtrato({
      linha: l.codigo,
      descricao: l.descricao,
      alvo: semCentro !== null ? { semCentro } : { grupo: grupo! },
      nomeDoAlvo: atual.nome,
    });
  if (semCentro !== null)
    return (
      <div className="space-y-3">
        <AvisoDaComparacao>
          Os agrupadores S/ Centro de Custo são só do realizado: os cenários não
          têm lançamentos sem centro de custo, e a tabela fica sem a comparação.
        </AvisoDaComparacao>
        <TabelaResultados
          key={atual.chave}
          dados={doMes(doSemCentro.data!, mes)}
          titulo={atual.nome}
          visao={{ semCentro }}
          nomeVisao={atual.nome}
          antesDoTitulo={lupa}
          consultas={false}
          soOMes
          semPercentual
          semUnitario
          semEficiencia
          aoAbrirMes={(l) => abrir(l)}
        />
      </div>
    );
  return (
    <div className="space-y-3">
      <AvisoSemADimensao dados={centro.data!} dimensao="centros" />
      <TabelaResultados
        key={atual.chave}
        dados={doMes(centro.data!, mes)}
        titulo={grupo ?? ""}
        visao={{ grupo: grupo! }}
        nomeVisao={grupo ?? ""}
        antesDoTitulo={lupa}
        aoLadoDoTitulo={
          <InfoAgrupamento
            grupo={grupo ?? ""}
            centros={centro.data!.centros ?? []}
            periodo="no mês"
          />
        }
        consultas={false}
        soOMes
        semPercentual
        semUnitario
        semEficiencia
        aoAbrirMes={(l) => abrir(l)}
        {...comparacaoDoMes(centro.data!, prova, mes)}
      />
    </div>
  );
}

function Sobre({ atual }: { atual: MesBuscado | null }) {
  return (
    <>
      <p>
        Os gastos do mês, buscados no RM toda manhã (às 5h), como o Cubo
        Contábil da importação do Balancete: os movimentos das contas de
        resultado do dia 1º até o dia anterior à busca, numa base própria (o
        Fechamento Mensal não muda). Na mesma busca vêm os itens das requisições
        e das notas fiscais do mês (os da importação de Requisições e Notas
        Fiscais). Cada movimento passa pelas mesmas regras do Fechamento Mensal
        (a conta da DRE pelo cadastro, as reclassificações por conta, por
        centro, por fornecedor, por contestação e por item, as redistribuições),
        sem a apuração: sem os rateios do mês, a receita e as margens.
      </p>
      <p>
        A aba Departamentos é a dos Resultados Empresariais, de Custo de Produto
        Vendido a Despesas Administrativas: cada departamento com o total de
        todos os gastos dele e os grupos de centros de custo com as atribuições
        que os centros mostram (antes do rateio). A aba Centros de Custo mostra
        a DRE de cada grupo de centros e, no início da lista, os movimentos sem
        centro de custo.
      </p>
      {atual?.buscadoEm ? (
        <p>
          {MESES[atual.mes - 1]}/{atual.ano}: dias 1 a{" "}
          {doisDigitos(atual.ateDia ?? 1)}, buscados em{" "}
          {dataHora(atual.buscadoEm)}.
        </p>
      ) : null}
    </>
  );
}

function ComoUsar() {
  return (
    <ul className="list-disc space-y-1 pl-5">
      <li>
        “Competência” escolhe o mês buscado no RM (o mais recente, sem escolha).
        A escolha vale nas duas abas.
      </li>
      <li>
        “Comparação” escolhe o cenário, como nos Resultados Empresariais: na
        Padrão, o mês do cenário, a Diferença e o Atingimento; na PROVA, os
        cenários lado a lado.
      </li>
      <li>
        Clique num valor para ver o extrato, como nos Resultados Empresariais:
        os lançamentos do mês somados por filial, centro de custo, conta e
        rateio, num bloco por linha da DRE (num total, um bloco por conta que
        ele soma), com os filtros nos rótulos das colunas. “Exportar”, no pé,
        baixa em Excel as Movimentações (os lançamentos) e os Detalhes (os
        movimentos, um a um).
      </li>
      <li>
        No extrato, clique na conta de um lançamento para ver o Cubo Contábil
        dela no mês: os movimentos, com a emissão, o cliente ou fornecedor, o
        histórico e o ID do RM. Abre no centro de custo e na filial do
        lançamento; desmarque a caixa para ver a conta inteira. Na coluna Ações,
        “Contestar” abre o modal das Contestações de Gastos para o movimento; o
        movimento já contestado mostra o número e a situação da contestação (e
        “Em revisão”, quando ele mudou no RM). Com uma competência do Fechamento
        Mensal aberta, as Contestações ficam somente leitura, e o Contestar
        some.
      </li>
      <li>
        No Cubo Contábil, “Itens” abre os itens da requisição ou da nota fiscal
        com o ID do movimento: os do mês, buscados no RM, e os dos meses
        anteriores, das listas importadas no Fechamento Mensal. Marque os itens
        do movimento e clique em “Contestar Selecionados” para contestar só
        eles: o valor deles muda de centro de custo e/ou de conta, e o resto do
        movimento fica. A contestação acatada (do movimento ou dos itens) já
        muda os valores das abas.
      </li>
      <li>
        Na aba Centros de Custo, a lupa antes do nome escolhe o grupo de centros
        ou o agrupador sem centro de custo.
      </li>
      <li>
        Você vê os centros, as linhas e as informações sensíveis do seu perfil,
        como nos Resultados Empresariais.
      </li>
    </ul>
  );
}

/**
 * O Acompanhamento dos Gastos (21/12/2026, pedido do Adão: "uma cópia funcional de Resultados Empresariais / Resultados / Centros de
 * Custo", com os gastos da competência atual buscados no RM toda manhã): a tela com as abas Departamentos e Centros de Custo, a Competência
 * (os meses buscados), a Comparação e o Exportar.
 */
export function AcompanhamentoGastosContent({ aba }: { aba: AbaDosGastos }) {
  useRegistrarAcessoTela(HREF[aba]);
  const meses = useQuery({
    queryKey: ["acompanhamento-gastos", "meses"],
    queryFn: () => acompanhamentoGastosService.meses(),
  });
  const { comDados, atual, escolher } = useCompetencia(meses.data ?? []);
  const ano = atual?.ano ?? 0;
  const mes = atual?.mes ?? 0;
  const comparacao = useComparaCom(atual ? ano : null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const centros = useCentroEscolhido(
    ano,
    mes,
    aba === "centros" && !!atual,
    escolhido,
  );
  const [extrato, setExtrato] = useState<Extrato | null>(null);
  const marcacoes = comparacao.prova?.map((c) => c.marcacao);
  const daComparacao: Record<string, string> = marcacoes?.length
    ? { prova: marcacoes.join(",") }
    : { comparaCom: comparacao.comparaCom };
  // A última busca do mês mostrado falhou (depois da que deu certo): os valores são os da anterior.
  const falhou =
    atual?.erro &&
    atual.erroEm &&
    (!atual.buscadoEm || atual.erroEm > atual.buscadoEm)
      ? atual
      : null;
  const tabela: OpcaoExportar | null = !atual
    ? null
    : aba === "departamentos"
      ? {
          chave: "aba",
          excel: "Aba Departamentos",
          pdf: null,
          params: {
            ano,
            mes,
            tabela: 1,
            visao: "departamentos",
            ...daComparacao,
          },
        }
      : centros.atual
        ? {
            chave: "aba",
            excel: "Centro de Custo Atual",
            pdf: null,
            params: centros.atual.semCentro
              ? {
                  ano,
                  mes,
                  tabela: 1,
                  visao: "sem_centros",
                  grupo: centros.atual.semCentro,
                }
              : {
                  ano,
                  mes,
                  tabela: 1,
                  visao: "centros",
                  grupo: centros.atual.grupo!,
                  ...daComparacao,
                },
          }
        : null;
  return (
    <div className="space-y-3">
      <CabecalhoDaTela
        titulo="Acompanhamento dos Gastos"
        sobre={<Sobre atual={atual} />}
        comoUsar={<ComoUsar />}
        comoExportar={
          <>
            No Acompanhamento dos Gastos, o arquivo traz a tabela da aba (o mês
            e, com a Comparação, o cenário, a Diferença e o Atingimento) e os
            movimentos do mês (a filial, o ID, a emissão, o fornecedor, o
            histórico, a conta, o centro, o grupo, a linha da DRE e o valor), no
            seu recorte.
          </>
        }
        acoes={
          atual ? (
            <div className="flex flex-wrap items-center justify-end gap-4">
              <Seletor
                rotulo="Competência"
                valor={chaveDoMes(atual)}
                onMudar={escolher}
                largura="w-44"
                opcoes={comDados.map((m) => ({
                  valor: chaveDoMes(m),
                  rotulo: `${MESES[m.mes - 1]}/${m.ano}`,
                }))}
              />
              <SeletorComparaCom comparacao={comparacao} />
            </div>
          ) : null
        }
        exportar={
          atual ? (
            <ExportarRelatorio
              endereco="/proxy/acompanhamento-gastos/exportar"
              padrao={`Acompanhamento dos Gastos ${ano}-${doisDigitos(mes)}`}
              opcoes={[
                ...(tabela ? [tabela] : []),
                {
                  chave: "movimentos",
                  excel: "Movimentos do Mês",
                  pdf: null,
                  params: { ano, mes, movimentos: 1 },
                },
                ...(tabela
                  ? [
                      {
                        ...tabela,
                        chave: "ambos",
                        excel: `${tabela.excel} e Movimentos`,
                        params: { ...tabela.params, movimentos: 1 },
                      },
                    ]
                  : []),
              ]}
            />
          ) : null
        }
      />
      {meses.isError ? (
        <Erro erro={meses.error} padrao="Erro ao carregar os meses buscados." />
      ) : meses.isPending ? (
        <Carregando />
      ) : !atual ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
          Nenhum mês foi buscado no RM ainda: a busca é toda manhã, às 5h.
          {(meses.data ?? []).find((m) => m.erro)
            ? ` A última busca falhou: ${(meses.data ?? []).find((m) => m.erro)!.erro}`
            : ""}
        </p>
      ) : (
        <>
          {falhou ? (
            <Aviso>
              A última busca de {MESES[mes - 1]}/{ano} no RM falhou (
              {dataHora(falhou.erroEm!)}): {falhou.erro} Os valores são os da
              busca de {dataHora(atual.buscadoEm!)}.
            </Aviso>
          ) : null}
          {aba === "departamentos" ? (
            <Departamentos
              ano={ano}
              mes={mes}
              comparaCom={comparacao.comparaCom}
              prova={comparacao.prova}
              onExtrato={setExtrato}
            />
          ) : (
            <Centros
              ano={ano}
              mes={mes}
              centros={centros}
              onEscolher={setEscolhido}
              comparaCom={comparacao.comparaCom}
              prova={comparacao.prova}
              onExtrato={setExtrato}
            />
          )}
        </>
      )}
      {extrato && atual ? (
        <ExtratoDialog
          ano={ano}
          mes={mes}
          {...extrato}
          onFechar={() => setExtrato(null)}
        />
      ) : null}
    </div>
  );
}
