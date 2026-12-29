"use client";

import { useMemo, useState } from "react";

import type { LinhaResultado, MesRelatorio } from "@/app/resultados-empresariais/services/relatoriosService";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { ExportarRelatorio, type OpcaoExportar } from "@/app/resultados-empresariais/components/ExportarRelatorio";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { FaixaIndicadores } from "@/components/shared/FaixaIndicadores";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { plural } from "@/lib/texto";

import { PainelDeLinhas, TabelaResultados } from "@/app/resultados-empresariais/resultados/ResultadosContent";
import { InfoAgrupamento } from "@/app/fechamento-mensal/[anoMes]/resultados/components/InfoAgrupamento";
import { BarraComLupa, ListaNaLupa } from "@/components/shared/ListaNaLupa";
import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { useRotulosDosValores, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";

import { AvisoMarcado, estaTravado } from "../../../components/AvisoMarcado";
import { EdicaoDRE } from "../../../components/EdicaoDRE";
import { AvisoRateiosSemBase } from "../../../components/CentrosDoCenario";
import { ComposicaoDaLinhaDialog, ComposicaoDoValorDialog } from "../../../components/ComposicaoDaLinhaDialog";
import { BotaoContasDoBalancete } from "../../../components/ContasDoBalancete";
import { cenariosService, type Cenario } from "../../../services/cenariosService";
import { botaoPrimario } from "../../../components/CenarioDialog";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";
import { IndicadoresDoCenario } from "../indicadores/CenarioIndicadoresContent";
import { ehAConta } from "@/lib/contasDaDRE";
import { AGRUPA_CUSTOS_DE_SERVICOS } from "@/lib/custosDeServicosAgrupados";

/** As visões da DRE do cenário: as de Resultados Empresariais, sem os centros de custo. */
const VISOES = [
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
];

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;

/** A aba aberta, para o tour: uma visão da DRE (o Consolidado ou uma unidade), as abas dos analíticos ou os Indicadores Manuais. */
type VisaoDoTour = "consolidado" | "unidade" | "departamentos" | "centros" | "linhas" | "manuais" | null;

const CONTEUDO = '[data-tour="conteudo-da-aba"]';

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): o que é a
 * tela, as abas, as partes da aba aberta e os botões da lista de ações.
 */
function tourDosResultados(analitico: boolean, visao: VisaoDoTour, o: { podeEditar: boolean; editaManuais: boolean; podeRecalcular: boolean; exporta: boolean }): EtapaDoTour[] {
  const daDRE = visao === "consolidado" || visao === "unidade" || visao === "departamentos" || visao === "centros" || visao === "linhas";
  const conteudo: EtapaDoTour[] =
    visao === "manuais"
      ? [
          {
            titulo: "Indicadores Manuais",
            alvo: CONTEUDO,
            texto: "Os indicadores do cenário que não saem da DRE, como os quadros de lotação e os do Comercial e do Administrativo, mês a mês. Clique no indicador para ver o gráfico dele.",
          },
          ...(o.editaManuais
            ? [
                {
                  titulo: "Editar um Valor",
                  alvo: CONTEUDO,
                  texto: "Clique no valor de um mês para editá-lo. Os valores digitados ficam em amarelo, e cada gravação vai para a tela Reajustes.",
                },
              ]
            : []),
        ]
      : visao === "departamentos"
        ? [
            {
              titulo: "Departamentos",
              alvo: CONTEUDO,
              texto: "A DRE do Consolidado do cenário, com cada departamento de custos e despesas aberto pelos grupos de centros de custo, como em Resultados Empresariais. Um grupo pode aparecer em mais de um departamento, pelo rateio.",
            },
          ]
        : visao === "centros"
          ? [
              {
                titulo: "Centro de Custo",
                alvo: '[data-tour="lupa-da-tabela"]',
                texto: "A lupa antes do nome abre a lista dos grupos de centros de custo com valor no cenário, com a busca. O ícone ao lado do nome mostra os centros do grupo.",
                semAlvo: "Nenhum centro de custo com valor no cenário.",
              },
              {
                titulo: "Tabela da DRE",
                alvo: CONTEUDO,
                texto: "A DRE do grupo escolhido mês a mês, com o subtotal de cada atribuição e o % sobre as bases do Consolidado do cenário. Os valores são os de antes da parte dos rateios que vai para Serviços.",
              },
            ]
          : visao === "linhas"
            ? [
                {
                  titulo: "Linha",
                  alvo: '[data-tour="lupa-da-tabela"]',
                  texto: "A lupa antes do nome abre a lista das linhas de produto e de obra de cada unidade, com a busca.",
                  semAlvo: "Nenhuma linha das unidades que o seu perfil lê.",
                },
                {
                  titulo: "Tabela da DRE",
                  alvo: CONTEUDO,
                  texto: "A DRE da linha, da receita à Margem de Contribuição: a DRE gravada da unidade dividida entre as linhas dela, pelas premissas e pelas regras do cenário. Um destaque vermelho avisa o que não foi a nenhuma linha.",
                },
              ]
            : visao
              ? [
                  {
                    titulo: "Tabela da DRE",
                    alvo: CONTEUDO,
                    texto: `O valor e a participação (%) de cada mês e o total do exercício${visao === "unidade" ? ", com o R$/m³ no total" : ""}. Os totais saem da Estrutura da DRE${visao === "consolidado" ? ", e o Consolidado soma as unidades" : ""}.`,
                  },
                  ...(o.podeEditar
                    ? [
                        {
                          titulo: "Editar um Valor",
                          alvo: CONTEUDO,
                          texto: "Clique no valor mensal de uma conta para editá-lo: digite o novo valor ou um reajuste e, se quiser, replique-o aos meses seguintes. Os totais e o Consolidado se recalculam, e a gravação vai para a tela Reajustes.",
                        },
                        {
                          titulo: "Marcação",
                          alvo: '[role="toolbar"][aria-label="Marcação da tabela"]',
                          texto: "Marque as contas e os meses pelas caixas para reajustar vários valores de uma vez, pelo Reajustar Marcados. A barra acompanha a tabela ao rolar a tela.",
                          semAlvo: "A barra da marcação aparece nas abas em que os valores da tabela se editam.",
                        },
                      ]
                    : []),
                  ...(analitico && visao === "unidade"
                    ? [
                        {
                          titulo: "Índice de Reajuste",
                          alvo: CONTEUDO,
                          texto: "A coluna Índice de Reajuste traz o índice de cada linha da DRE e, com um cenário comparado, a coluna Índice de Comparação, o de comparação. Com índices diferentes nas contas, Vários.",
                        },
                      ]
                    : []),
                ]
              : [];
  return [
    {
      titulo: "Resultados",
      texto: analitico
        ? "A DRE do cenário mês a mês no exercício, calculada a partir das premissas, como as abas de Resultados Empresariais. Ela não se edita: muda com as premissas e as configurações."
        : "A DRE do cenário mês a mês no exercício, digitada ou carregada das referências, como as abas de Resultados Empresariais.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: analitico
        ? "O Consolidado e cada unidade e, depois delas, Departamentos, Centros de Custo e Linhas. Aparecem só as abas que o seu perfil lê."
        : "O Consolidado e cada unidade e, depois delas, Indicadores Manuais. Aparecem só as abas que o seu perfil lê.",
      semAlvo: "Seu perfil não tem acesso a nenhuma aba desta tela.",
    },
    ...(analitico
      ? [
          {
            titulo: "Pendente de Recálculo",
            alvo: '[data-tour="faixa-de-indicadores"]',
            texto: "Conta as alterações das Configurações, das Premissas e dos Reajustes que a DRE ainda não tem. Com o mouse parado sobre um número, o que ele conta.",
            semAlvo: "Nenhuma alteração pendente: a DRE está em dia com as premissas e as configurações.",
          },
        ]
      : []),
    ...conteudo,
    ...(daDRE
      ? [
          {
            titulo: "Níveis e Meses",
            alvo: '[data-tour="niveis-e-meses"], main table thead',
            texto: "A seta antes do título da tabela escolhe Totais, Atribuições ou Contas; a seta de cada total abre e fecha só aquele grupo. O botão ao lado recolhe ou expande os meses.",
          },
          ...(analitico
            ? [
                {
                  titulo: "Composição e Contas",
                  alvo: CONTEUDO,
                  texto: "Clique no valor de um mês para ver a Composição do Valor: as partes que o formaram e as regras de rateio do mês. O botão ao lado do nome de uma conta abre as Contas do Cubo Contábil dela.",
                },
              ]
            : []),
          {
            titulo: "Cenário Comparado",
            texto: `Com um cenário comparado (Configurações / ${analitico ? "Comparativo e Reajustes" : "Comparativo"}), depois do total vêm o total dele, a Diferença, o Atingimento e a Eficiência, em preto e cinza.`,
          },
          ...(AGRUPA_CUSTOS_DE_SERVICOS
            ? [
                {
                  titulo: "Custos de Serviços",
                  alvo: CONTEUDO,
                  texto: "Nas DREs do Consolidado, de Serviços e dos centros de custo, a Montagem (CSM) e os Complementares (CSC) aparecem somados em Custos de Serviços (CS), e as receitas de montagem e complementar, nas Receitas de Serviços.",
                },
              ]
            : []),
        ]
      : []),
    ...(o.podeRecalcular
      ? [
          {
            titulo: "Recalcular",
            acao: "Recalcular",
            texto: "Refaz a DRE com todas as alterações pendentes e, com a caixa Aplicar ao Recalcular marcada, com os reajustes. Só fica clicável com alguma alteração pendente.",
          },
        ]
      : []),
    ...(o.exporta
      ? [
          {
            titulo: "Exportar",
            acao: "Exportar",
            texto: `Leva a aba aberta ou todas as unidades a um arquivo Excel ou PDF, com o comparado; em Imagem, a tabela da tela.${analitico ? " Nos analíticos, também os centros de custo, em Excel." : ""}`,
          },
        ]
      : []),
  ];
}

/**
 * As linhas que abrem a Composição do Valor nos analíticos (13/12/2026, pedido do Adão: "Inclua nas demais abas de Resultados"): todas,
 * menos os volumes (o servidor manda as linhas sem a lupa dos lançamentos, que o cenário não tem).
 */
const comComposicao = <D extends { linhas: LinhaResultado[] }>(d: D): D => ({ ...d, linhas: d.linhas.map((l) => ({ ...l, podeDetalhar: !l.volume })) });

/** O valor aberto na Composição do Valor: a linha da tabela e o mês. */
type ValorAberto = { linha: LinhaResultado; mes: MesRelatorio };

function Visao({ id, visao, nome, analitico }: { id: string; visao: number; nome: string; analitico: boolean }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "resultados", visao], queryFn: () => cenariosService.resultados(id, visao) });
  // Nos analíticos (13/12/2026), o valor de um mês abre a Composição do Valor, como na aba Linhas.
  const [composicao, setComposicao] = useState<ValorAberto | null>(null);
  const dados = useMemo(() => (analitico && consulta.data ? comComposicao(consulta.data) : consulta.data), [analitico, consulta.data]);
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os resultados do cenário.")}</p>
      </div>
    );
  }
  if (consulta.isPending || !dados) return <Carregando />;
  if (dados.linhas.every((l) => l.tipo === "SECAO")) {
    return (
      <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
        {analitico
          ? `O cenário ainda não tem a DRE de ${nome}: ela é calculada a partir das premissas do cenário.`
          : `O cenário não tem a DRE de ${nome}. Importe um arquivo com a aba dela em Configurações / Cenário (Importar Arquivo, na barra da tabela das Referências).`}
      </p>
    );
  }
  return (
    <>
      <TabelaResultados
        key={visao}
        dados={dados}
        titulo={`Resultados · ${nome}`}
        visao={visao === 0 ? { consolidado: true } : { unidade: visao }}
        nomeVisao={nome}
        consultas={false}
        doCenario
        // O Consolidado sem as colunas R$/m³ (27/11/2026, pedido do Adão), como os Centros de Custo.
        semUnitario={visao === 0}
        // Nos analíticos (13/11/2026), as Contas do Balancete de cada conta (as linhas de item e os Impostos Operacionais, sem os volumes).
        acaoDaLinha={
          analitico
            ? (l) =>
                !l.volume && (l.tipo === "ITEM" || ehAConta(l, "Impostos Operacionais")) ? <BotaoContasDoBalancete id={id} linha={l.codigo} descricao={l.descricao} /> : null
            : undefined
        }
        aoAbrirMes={analitico ? (l, m) => setComposicao({ linha: l, mes: m }) : undefined}
        rotuloDoValor={analitico ? "Composição" : undefined}
      />
      {composicao ? (
        <ComposicaoDoValorDialog
          id={id}
          chave={["cenarios", id, "resultados", "composicao", visao, composicao.linha.codigo]}
          buscar={(mes) => cenariosService.composicaoDoValor(id, { visao, mes, codigo: composicao.linha.codigo })}
          tipo={visao === 0 ? "CONSOLIDADO" : "UNIDADE"}
          nome={nome}
          descricao={composicao.linha.descricao}
          onde={`na aba ${nome} dos Resultados do cenário`}
          mes={composicao.mes.mes}
          rotuloDoMes={composicao.mes.rotulo}
          meses={dados.meses}
          abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
          onFechar={() => setComposicao(null)}
        />
      ) : null}
    </>
  );
}


/**
 * A aba Centros de Custo dos Resultados de um cenário analítico (19/11/2026, pedido do Adão: como a de Resultados
 * Empresariais): a lista dos grupos de centros com valor (desde 11/12/2026, na lupa antes do nome, no rótulo da tabela), com a busca, e a DRE do escolhido (as contas, as
 * atribuições e o total do grupo, mês a mês, sobre as bases do Consolidado do cenário).
 */
function VisaoCentros({ id, escolhido, onEscolher }: { id: string; escolhido: string | null; onEscolher: (g: string) => void }) {
  const grupos = useQuery({ queryKey: ["cenarios", id, "resultados", "centros"], queryFn: () => cenariosService.centrosDosResultados(id) });
  const lista = grupos.data?.grupos ?? [];
  const grupo = (escolhido && lista.some((g) => g.grupo === escolhido) ? escolhido : lista[0]?.grupo) ?? null;
  const centro = useQuery({ queryKey: ["cenarios", id, "resultados", "centros", grupo], queryFn: () => cenariosService.resultadosDoCentro(id, grupo!), enabled: grupo !== null });
  // A Composição do Valor (13/12/2026): o valor de um mês de uma conta do grupo abre os destinos dele na DRE do cenário.
  const [composicao, setComposicao] = useState<ValorAberto & { grupo: string } | null>(null);
  const dadosDoCentro = useMemo(() => (centro.data ? comComposicao(centro.data) : undefined), [centro.data]);
  if (grupos.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(grupos.error, "Erro ao carregar os centros de custo do cenário.")}</p>
      </div>
    );
  }
  if (grupos.isPending) return <Carregando />;
  if (lista.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhum centro de custo com valor no cenário.</p>;
  // A lista dos grupos na lupa antes do nome, no rótulo da tabela (11/12/2026, pedido do Adão), no lugar da lista à esquerda.
  const lupa = (
    <ListaNaLupa
      itens={lista.map((g) => ({ chave: g.grupo, nome: g.grupo }))}
      escolhido={grupo}
      onEscolher={onEscolher}
      rotulo="Pesquisar centro de custo"
      placeholder="Centro de Custo…"
      vazio="Nenhum centro com esse nome."
    />
  );
  return (
    <div>
      <div className="min-w-0">
        {centro.isError ? (
          <div className="space-y-3">
            <BarraComLupa lupa={lupa} nome={grupo ?? ""} />
            <div className="rounded-sm border border-red-200 bg-red-50 p-4">
              <p className="text-sm text-red-700">{mensagemDeErro(centro.error, "Erro ao carregar o centro de custo.")}</p>
            </div>
          </div>
        ) : centro.isPending || !centro.data || !dadosDoCentro ? (
          <Carregando />
        ) : (
          <div className="space-y-3">
            {/* O comparado sintético (22/11/2026) não tem centros de custo: sem a Média de Referência no cenário, a aba fica sem o comparativo, com o
                aviso no destaque padrão (08/12/2026: a borda esquerda amarelo-ouro, como os avisos das abas Departamentos e Linhas). */}
            {centro.data.comparadoSemCentros ? (
              <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
                O cenário comparado, {centro.data.comparadoSemCentros.nome}, é sintético e não tem centros de custo, e este cenário não tem a Média de
                Referência (Configurações / Cenário, na tabela da Referência): esta aba fica sem o comparativo.
              </p>
            ) : null}
            <TabelaResultados
              key={grupo ?? ""}
              dados={dadosDoCentro}
              titulo={grupo ?? ""}
              visao={{ grupo: grupo! }}
              nomeVisao={grupo ?? ""}
              consultas={false}
              doCenario
              // Sem as colunas R$/m³ (27/11/2026, pedido do Adão), como o Consolidado.
              semUnitario
              antesDoTitulo={lupa}
              aoLadoDoTitulo={<InfoAgrupamento grupo={grupo ?? ""} centros={centro.data.centros} periodo="no cenário" />}
              acaoDaLinha={(l) => (!l.volume && l.tipo === "ITEM" ? <BotaoContasDoBalancete id={id} linha={l.codigo} descricao={l.descricao} /> : null)}
              aoAbrirMes={(l, m) => grupo && setComposicao({ linha: l, mes: m, grupo })}
              rotuloDoValor="Composição"
            />
            {composicao ? (
              <ComposicaoDoValorDialog
                id={id}
                chave={["cenarios", id, "resultados", "composicao", "centros", composicao.grupo, composicao.linha.codigo]}
                buscar={(mes) => cenariosService.composicaoDoValor(id, { visao: "centros", mes, codigo: composicao.linha.codigo, grupo: composicao.grupo })}
                tipo="CENTRO"
                nome={composicao.grupo}
                descricao={composicao.linha.descricao}
                onde={`na aba Centros de Custo dos Resultados do cenário (${composicao.grupo})`}
                mes={composicao.mes.mes}
                rotuloDoMes={composicao.mes.rotulo}
                meses={dadosDoCentro.meses}
                abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
                onFechar={() => setComposicao(null)}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A aba Departamentos dos Resultados de um cenário analítico (23/11/2026, pedido do Adão), antes de Centros de Custo, como a de
 * Resultados Empresariais: a DRE do Consolidado do cenário, com os mesmos totais, mas cada departamento de CPP a DA aberto pelos
 * grupos de centros de custo (o valor de cada um no departamento, pelo rateio do cenário) e, depois deles, pelas atribuições com o que
 * não vem dos centros (as Premissas das unidades, os Investimentos…).
 */
function VisaoDepartamentos({ id }: { id: string }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "resultados", "departamentos"], queryFn: () => cenariosService.departamentosDosResultados(id) });
  // A Composição do Valor (13/12/2026): na linha de um grupo de centros, as partes dele no departamento; nas demais, as do Consolidado.
  const [composicao, setComposicao] = useState<ValorAberto | null>(null);
  const dados = useMemo(() => (consulta.data ? comComposicao(consulta.data) : undefined), [consulta.data]);
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os departamentos do cenário.")}</p>
      </div>
    );
  }
  if (consulta.isPending || !dados) return <Carregando />;
  if (dados.linhas.every((l) => l.tipo === "SECAO")) {
    return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">O cenário ainda não tem a DRE: ela é calculada a partir das premissas do cenário.</p>;
  }
  // A linha de um grupo de centros (CPP.CENTRO.X; o CS agrupado, CS.CENTRO.X): o grupo é a descrição, e o departamento, a sigla do código.
  const grupoDa = (l: LinhaResultado) => (l.centro ? l.descricao : undefined);
  return (
    <div className="space-y-3">
      {/* No destaque padrão (02/12/2026, pedido do Adão), com a borda esquerda amarelo-ouro. */}
      {consulta.data.comparadoSemCentros ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
          O cenário comparado, {consulta.data.comparadoSemCentros.nome}, é sintético e não tem centros de custo: as linhas dos centros ficam sem o comparativo.
        </p>
      ) : null}
      <TabelaResultados
        dados={dados}
        titulo="Resultados · Departamentos"
        visao={{ consolidado: true }}
        nomeVisao="Departamentos"
        consultas={false}
        doCenario
        // As Contas do Balancete nas contas (não nas linhas dos centros), como no Consolidado.
        acaoDaLinha={(l) =>
          !l.volume && !l.centro && (l.tipo === "ITEM" || ehAConta(l, "Impostos Operacionais")) ? <BotaoContasDoBalancete id={id} linha={l.codigo} descricao={l.descricao} /> : null
        }
        aoAbrirMes={(l, m) => setComposicao({ linha: l, mes: m })}
        rotuloDoValor="Composição"
      />
      {composicao ? (
        <ComposicaoDoValorDialog
          id={id}
          chave={["cenarios", id, "resultados", "composicao", "departamentos", composicao.linha.codigo, grupoDa(composicao.linha) ?? ""]}
          buscar={(mes) => cenariosService.composicaoDoValor(id, { visao: "departamentos", mes, codigo: composicao.linha.codigo, grupo: grupoDa(composicao.linha) })}
          tipo={grupoDa(composicao.linha) ? "DEPARTAMENTO" : "CONSOLIDADO"}
          nome={grupoDa(composicao.linha) ? `Departamentos · ${composicao.linha.codigo.split(".")[0]}` : "Departamentos"}
          descricao={composicao.linha.descricao}
          onde="na aba Departamentos dos Resultados do cenário"
          mes={composicao.mes.mes}
          rotuloDoMes={composicao.mes.rotulo}
          meses={dados.meses}
          abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
          onFechar={() => setComposicao(null)}
        />
      ) : null}
    </div>
  );
}

/** A linha escolhida na aba Linhas (a primeira da lista, sem escolha): a lista e o id, também para o Exportar. */
function useLinhaDoCenario(id: string, ativo: boolean, escolhida: string | null) {
  const lista = useQuery({ queryKey: ["cenarios", id, "resultados", "linhas"], queryFn: () => cenariosService.linhasDosResultados(id), enabled: ativo });
  const linhas = lista.data?.linhas ?? [];
  const linhaId = (escolhida && linhas.some((l) => l.id === escolhida) ? escolhida : linhas[0]?.id) ?? null;
  return { lista, linhaId, linhas };
}

/**
 * A aba Linhas dos analíticos (07/12/2026, pedido do Adão), como a de Resultados Empresariais: a lista das linhas à esquerda, por
 * unidade, e a DRE da escolhida, da receita à Margem de Contribuição, com a DRE gravada do cenário dividida entre as linhas. O valor de um
 * mês abre a Composição do Valor (o cenário não tem lançamentos); com um comparado analítico, o comparativo, como nas outras abas.
 */
function VisaoLinhas({ id, escolhida, onEscolher }: { id: string; escolhida: string | null; onEscolher: (l: string) => void }) {
  const { lista, linhaId, linhas } = useLinhaDoCenario(id, true, escolhida);
  const [composicao, setComposicao] = useState<{ linha: LinhaResultado; mes: MesRelatorio } | null>(null);
  const linha = useQuery({ queryKey: ["cenarios", id, "resultados", "linhas", linhaId], queryFn: () => cenariosService.linhaDosResultados(id, linhaId!), enabled: linhaId !== null });
  if (lista.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(lista.error, "Erro ao carregar as linhas do cenário.")}</p>
      </div>
    );
  }
  if (lista.isPending) return <Carregando />;
  if (!linhas.length) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma linha das unidades que o seu perfil lê.</p>;
  const d = linha.data;
  const escolhidaAgora = linhas.find((l) => l.id === linhaId);
  return (
    <div className="space-y-4">
      {d && !d.temDRE ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">O cenário ainda não tem a DRE: ela é calculada a partir das premissas do cenário.</p>
      ) : null}
      {d && Math.abs(d.semLinhaNaUnidade) >= 1 && escolhidaAgora ? (
        <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
          <p className="font-medium text-gray-900">Sem Linha</p>
          <p className="mt-1">
            No exercício,{" "}
            <span className="font-semibold text-gray-900">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(d.semLinhaNaUnidade)}</span> da DRE de{" "}
            {escolhidaAgora.nomeUnidade} não foram a nenhuma linha: nos meses deles, a regra do grupo, a da conta, o volume da unidade (e, nas receitas, a receita das
            linhas) não levam o valor a nenhuma linha da unidade. Confira as Regras de Rateio (Configurações) e os volumes das linhas (Premissas).
          </p>
        </div>
      ) : null}
      {/* O comparado sintético (07/12/2026) não tem linhas: no destaque padrão, com a borda esquerda amarelo-ouro. */}
      {d?.comparadoSemLinhas ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
          O cenário comparado, {d.comparadoSemLinhas.nome}, é sintético e não tem linhas: a aba fica sem o comparativo.
        </p>
      ) : null}
      <PainelDeLinhas linhas={linhas} id={linhaId} onEscolher={onEscolher} linha={linha} doCenario aoAbrirValor={(l, m) => setComposicao({ linha: l, mes: m })} />
      {composicao && escolhidaAgora ? (
        <ComposicaoDaLinhaDialog
          id={id}
          linhaId={escolhidaAgora.id}
          nomeDaLinha={escolhidaAgora.nome}
          mes={composicao.mes.mes}
          rotuloDoMes={composicao.mes.rotulo}
          // Os meses da tabela (13/12/2026): o rodapé do modal abre o anterior e o seguinte com valor na linha da DRE.
          meses={d?.meses ?? [composicao.mes]}
          abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
          codigo={composicao.linha.codigo}
          descricao={composicao.linha.descricao}
          onFechar={() => setComposicao(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * A tela Resultados de um cenário: as visões da DRE mês a mês no exercício, como em Resultados Empresariais. No sintético,
 * quem edita os cenários edita a DRE aqui, e a aba Indicadores Manuais (12/11/2026, pedido do Adão), depois das visões,
 * digita os indicadores que não saem da DRE; no analítico (13/10/2026), a DRE é calculada a partir das premissas e fica
 * só para leitura (os Indicadores Manuais ficam nas Premissas).
 */
export function CenarioResultadosContent() {
  const { id } = useParams<{ id: string }>();
  const t = useTipoDoCenario();
  useRegistrarAcessoTela(`${t.base}/${id}/resultados`);
  const [escolhida, setVisao] = useAbaLembrada("visao", "0");
  // O grupo de centros escolhido na aba Centros de Custo (19/11/2026).
  const [grupoEscolhido, setGrupoEscolhido] = useState<string | null>(null);
  // A linha escolhida na aba Linhas (07/12/2026).
  const [linhaEscolhida, setLinhaEscolhida] = useState<string | null>(null);
  // Quem edita os cenários edita a DRE aqui mesmo (12/10/2026; antes, na tela Editar, que deixou de existir).
  const { hasPermission } = usePermissions();
  // O cenário marcado (12/10/2026) ou com a versão congelada (13/10/2026) não se edita: a tabela fica só para leitura, com o aviso.
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id) });
  const travado = !!cenario.data && estaTravado(cenario.data);
  const analitico = t.tipo === "ANALITICO";
  // As visões (abas) que o perfil lê, e a edição de cada uma (14/10/2026).
  const visoes = VISOES.filter((v) => hasPermission(t.perm("resultados", "ler", v.aba)));
  // A aba Indicadores Manuais dos sintéticos (12/11/2026), depois das visões, com a permissão dela.
  const leManuais = !analitico && hasPermission(t.perm("resultados", "ler", "manuais"));
  // A aba Centros de Custo dos analíticos (19/11/2026, pedido do Adão), depois das unidades, com a permissão dela.
  const leCentrosDosResultados = analitico && hasPermission(t.perm("resultados", "ler", "centros"));
  // A aba Departamentos dos analíticos (23/11/2026, pedido do Adão), antes de Centros de Custo, com a permissão dela.
  const leDepartamentos = analitico && hasPermission(t.perm("resultados", "ler", "departamentos"));
  // A aba Linhas dos analíticos (07/12/2026, pedido do Adão), depois de Centros de Custo, com a permissão dela.
  const leLinhas = analitico && hasPermission(t.perm("resultados", "ler", "linhas"));
  // A aba Custos Operacionais (26/11/2026) saiu daqui em 02/12/2026 (pedido do Adão): está no Painel de Bordo, depois de Indicadores.
  const abas = [
    ...visoes.map((v) => ({ chave: v.chave, rotulo: v.nome })),
    ...(leDepartamentos ? [{ chave: "departamentos", rotulo: "Departamentos" }] : []),
    ...(leCentrosDosResultados ? [{ chave: "centros", rotulo: "Centros de Custo" }] : []),
    ...(leLinhas ? [{ chave: "linhas", rotulo: "Linhas" }] : []),
    ...(leManuais ? [{ chave: "manuais", rotulo: "Indicadores Manuais" }] : []),
  ];
  const visao = abas.some((a) => a.chave === escolhida) ? escolhida : (abas[0]?.chave ?? "");
  const naManuais = visao === "manuais";
  const nosCentros = visao === "centros";
  const nosDepartamentos = visao === "departamentos";
  const nasLinhas = visao === "linhas";
  const linhaDoExportar = useLinhaDoCenario(id, nasLinhas, linhaEscolhida);
  const nomeDaLinha = linhaDoExportar.linhas.find((l) => l.id === linhaDoExportar.linhaId)?.nome ?? "";
  const daVisao = VISOES.find((v) => v.chave === visao);
  const podeEditar = !analitico && !!daVisao && hasPermission(t.perm("resultados", "editar", daVisao.aba)) && !!cenario.data && !travado;
  const nome = daVisao?.nome ?? "";
  const visaoDoTour: VisaoDoTour = naManuais ? "manuais" : nosDepartamentos ? "departamentos" : nosCentros ? "centros" : nasLinhas ? "linhas" : daVisao ? (daVisao.chave === "0" ? "consolidado" : "unidade") : null;
  // O Tipo e os Rótulos do gráfico de cada indicador manual, os do Configurar Gráficos do Painel de Bordo.
  const [tipoGrafico] = useTipoGrafico();
  const [comRotulos] = useRotulosDosValores();
  // O Exportar (14/10/2026), como o de Resultados Empresariais: a visão na tela, as seis unidades e, nos analíticos, os
  // centros de custo (em Excel).
  const leTodas = VISOES.every((v) => hasPermission(t.perm("resultados", "ler", v.aba)));
  const leCentros = analitico && hasPermission(t.perm("premissas", "ler", "centros"));
  // O Recalcular (14/10/2026; 27/11/2026: com os reajustes da caixa Aplicar ao Recalcular): nos analíticos em aberto, refaz a DRE com as
  // alterações ainda não recalculadas.
  const podeRecalcular = analitico && !!cenario.data && !travado && hasPermission(t.perm("resultados", "editar"));
  const opcoesExportar: OpcaoExportar[] = [
    ...(daVisao || nosDepartamentos ? [{ chave: "atual", excel: "Visão Atual", pdf: "Visão Atual", params: { escopo: "atual", visao } }] : []),
    // Na aba Linhas (07/12/2026), a linha da tela ou todas, como em Resultados Empresariais.
    ...(nasLinhas && linhaDoExportar.linhaId
      ? [
          { chave: "linha", excel: "Linha Atual", pdf: "Linha Atual", params: { visao: "linhas", linha: linhaDoExportar.linhaId } },
          { chave: "linhas", excel: "Todas as Linhas (uma por aba)", pdf: "Todas as Linhas (uma por página)", params: { visao: "linhas", escopo: "linhas" } },
        ]
      : []),
    ...(leTodas ? [{ chave: "unidades", excel: "Todas as Unidades (uma por aba)", pdf: "Todas as Unidades (uma por página)", params: { escopo: "unidades" } }] : []),
    ...(leCentros
      ? [
          // Na aba Centros de Custo (19/11/2026), também o centro escolhido.
          ...(nosCentros && grupoEscolhido
            ? [{ chave: "centro", excel: "Centro de Custo Atual", pdf: null, params: { escopo: "atual", grupo: grupoEscolhido }, url: `/proxy/cenarios/${id}/centros/exportar` }]
            : []),
          { chave: "centros", excel: "Todos os Centros de Custo (um por aba)", pdf: null, params: { escopo: "centros" }, url: `/proxy/cenarios/${id}/centros/exportar` },
          { chave: "arquivos", excel: "Todos os Centros de Custo (um arquivo por centro)", pdf: null, params: { escopo: "centros_arquivos" }, url: `/proxy/cenarios/${id}/centros/exportar` },
        ]
      : []),
  ];
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Resultados"
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            {podeRecalcular && cenario.data ? <ControlesDoRecalculo cenario={cenario.data} /> : null}
            {opcoesExportar.length ? <ExportarRelatorio
                endereco={`/proxy/cenarios/${id}/exportar`}
                opcoes={opcoesExportar}
                padrao={`${cenario.data?.nome ?? "Cenário"} - Resultados`}
                imagem={
                  daVisao || nosDepartamentos || (nasLinhas && nomeDaLinha)
                    ? { nome: `${cenario.data?.nome ?? "Cenário"} - Resultados - ${nosDepartamentos ? "Departamentos" : nasLinhas ? `Linha ${nomeDaLinha}` : nome}` }
                    : undefined
                }
              /> : null}
          </div>
        }
        tour={tourDosResultados(analitico, visaoDoTour, {
          podeEditar,
          editaManuais: !analitico && hasPermission(t.perm("resultados", "editar", "manuais")) && !!cenario.data && !travado,
          podeRecalcular,
          exporta: opcoesExportar.length > 0,
        })}
      />
      <Abas rotulo="Visão dos resultados do cenário" ativa={visao} onMudar={setVisao} abas={abas} />
      {/* As alterações ainda não recalculadas (21/11/2026, pedido do Adão), como o resumo da Conferência com a Planilha. */}
      {analitico && cenario.data ? <PendenteDeRecalculo cenario={cenario.data} /> : null}
      {cenario.data && travado && hasPermission(t.perm("resultados", "editar")) && !analitico && !naManuais ? <AvisoMarcado cenario={cenario.data} oQue="a DRE" /> : null}
      {analitico && cenario.data ? <AvisosDosRateios cenario={cenario.data} /> : null}
      {/* No analítico, o aviso dos rateios sem base nas premissas (13/10/2026): esse valor não entra na DRE. */}
      {analitico ? <AvisoRateiosSemBase id={id} /> : null}
      <div data-tour="conteudo-da-aba">
        {naManuais ? (
          <IndicadoresDoCenario id={id} aba="manuais" tipo={tipoGrafico} comRotulos={comRotulos} />
        ) : nosDepartamentos ? (
          <VisaoDepartamentos id={id} />
        ) : nosCentros ? (
          <VisaoCentros id={id} escolhido={grupoEscolhido} onEscolher={setGrupoEscolhido} />
        ) : nasLinhas ? (
          <VisaoLinhas id={id} escolhida={linhaEscolhida} onEscolher={setLinhaEscolhida} />
        ) : !daVisao ? (
          <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
        ) : podeEditar ? (
          <EdicaoDRE key={visao} id={id} visao={Number(visao)} nome={nome} />
        ) : (
          <Visao id={id} visao={Number(visao)} nome={nome} analitico={analitico} />
        )}
      </div>
    </div>
  );
}

/** O cenário tem alterações fora da DRE: as contadas (21/11/2026) ou as regras de rateio mudadas depois do cálculo. */
const pendente = (c: Cenario) => (c.recalculo?.total ?? 0) > 0 || !!c.rateios?.desatualizados;

/**
 * O botão Recalcular (21/11/2026, pedido do Adão): refaz a DRE com as alterações pendentes, com os reajustes se a caixa Aplicar ao
 * Recalcular (27/11/2026: em Configurações / Comparativo e Reajustes; antes, ao lado deste botão) estiver marcada. Só fica clicável
 * com alguma alteração ainda não recalculada.
 */
function ControlesDoRecalculo({ cenario }: { cenario: Cenario }) {
  const queryClient = useQueryClient();
  const recalcular = useMutation({
    mutationFn: () => cenariosService.recalcular(cenario.id),
    onSuccess: (c) => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      queryClient.invalidateQueries({ queryKey: ["relatorios"] });
      toast.success(c.reajustesAplicados ? "Cenário recalculado, com os reajustes aplicados." : "Cenário recalculado.");
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível recalcular o cenário.")),
  });
  const temPendencia = pendente(cenario);
  const comReajustes = cenario.reajustesAplicados ? ", com os reajustes (Aplicar ao Recalcular marcada)" : ", sem os reajustes (Aplicar ao Recalcular desmarcada)";
  return (
    <Button
      type="button"
      className={botaoPrimario}
      disabled={!temPendencia || recalcular.isPending}
      title={temPendencia ? `Refaz a DRE com as alterações pendentes de recálculo${comReajustes}` : "Nenhuma alteração pendente de recálculo"}
      onClick={() => recalcular.mutate()}
    >
      <RefreshCw className={`size-4 ${recalcular.isPending ? "animate-spin" : ""}`} />
      {recalcular.isPending ? "Recalculando…" : "Recalcular"}
    </Button>
  );
}

/**
 * O destaque Pendente de Recálculo (21/11/2026, pedido do Adão), no formato do resumo da Conferência com a Planilha, com a borda
 * vermelha: as alterações das Configurações, das Premissas e dos Reajustes que a DRE ainda não tem (o Recalcular as leva).
 */
function PendenteDeRecalculo({ cenario }: { cenario: Cenario }) {
  const r = cenario.recalculo;
  if (!r || !pendente(cenario)) return null;
  const itens = [
    {
      rotulo: plural(r.configuracoes, "Configuração", "Configurações"),
      valor: r.configuracoes,
      dica: "Gravações nas Configurações (a referência, os centros de custo, os benefícios padrão, as regras de rateio…) ainda fora da DRE",
    },
    { rotulo: plural(r.premissas, "Premissa", "Premissas"), valor: r.premissas, dica: "Gravações nas Premissas (os valores, o Quadro de Lotação, os investimentos, as importações…) ainda fora da DRE" },
    {
      rotulo: plural(r.reajustes, "Reajuste", "Reajustes"),
      valor: r.reajustes,
      dica: "A caixa Aplicar ao Recalcular (Configurações / Comparativo e Reajustes) mudada ou os Índices de Reajuste gravados com ela marcada, ainda fora da DRE",
    },
  ].filter((i) => i.valor > 0);
  return (
    <FaixaIndicadores
      titulo="Pendente de Recálculo:"
      borda="atencao"
      itens={
        itens.length
          ? itens.map((i) => ({ ...i, tom: "atencao" as const }))
          : [{ rotulo: "Regras de Rateio Alteradas", valor: "", tom: "atencao" as const, dica: "As regras de rateio do cenário mudaram depois do último cálculo" }]
      }
    />
  );
}

/** Os avisos dos rateios de um analítico (14/10/2026): os meses sem regra (as regras mudadas ficam no Pendente de Recálculo). */
function AvisosDosRateios({ cenario }: { cenario: Cenario }) {
  const avisos = cenario.rateios?.avisos ?? [];
  if (!avisos.length) return null;
  return (
    <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
      <p className="font-medium text-gray-900">Rateios do Cenário</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {avisos.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </div>
  );
}
