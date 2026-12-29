"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { SituacaoDoSalvamento } from "@/components/shared/SituacaoDoSalvamento";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { AvisoMarcado, estaTravado } from "../../../components/AvisoMarcado";
import { CentrosDoCenario, RateiosDoCenario } from "../../../components/CentrosDoCenario";
import { Erro } from "../../../components/CenarioDialog";
import { ExtraDoCenario, InvestimentosDoCenario } from "../../../components/InvestimentosDoCenario";
import { IndicadoresManuais } from "../../../components/IndicadoresManuais";
import { BotaoImportarValores, ExportarPremissas } from "../../../components/PlanilhaPremissas";
import { QuadroDoCenario } from "../../../components/QuadroDoCenario";
import { TabelaPremissas } from "../../../components/TabelaPremissas";
import { VerificacoesDoCenario } from "../../../components/VerificacoesDoCenario";
import { cenariosService, NOME_DO_DEPARTAMENTO } from "../../../services/cenariosService";

/**
 * As abas das premissas: as unidades, o Quadro de Lotação (09/11/2026), os centros de custo, os investimentos, o
 * extra-operacional, os indicadores manuais, os rateios (16/11/2026, pedido do Adão), que saem das demais, e, por último
 * (20/11/2026, pedido do Adão), as Verificações (os Reajustes ficam nas Configurações desde 12/11/2026).
 */
const ABAS = [
  { chave: "1", rotulo: "Matriz" },
  { chave: "2", rotulo: "Filial" },
  { chave: "3", rotulo: "Serviços" },
  { chave: "quadro", rotulo: "Quadro de Lotação" },
  { chave: "centros", rotulo: "Centros de Custo" },
  { chave: "investimentos", rotulo: "Investimentos" },
  { chave: "extra", rotulo: "Extra-Operacional" },
  { chave: "manuais", rotulo: "Indicadores Manuais" },
  { chave: "rateios", rotulo: "Rateios" },
  { chave: "verificacoes", rotulo: "Verificações" },
];

/** O que cada aba das premissas (menos as das unidades) reúne, para o tour do Sobre Esta Tela. */
const CONCEITO_DA_ABA: Record<string, { titulo: string; texto: string }> = {
  quadro: {
    titulo: "Quadro de Lotação",
    texto:
      "As linhas do quadro de pessoal do cenário (unidade, centro de custo, tipo e cargo), com os colaboradores, os salários e os benefícios de cada mês. Elas formam a mão de obra dos centros de custo. Clique num valor para editá-lo, ou nos cadastros de uma linha para alterá-la.",
  },
  centros: {
    titulo: "Centros de Custo",
    texto:
      "As premissas de cada grupo de centros de custo: encargos, benefícios e gastos, mês a mês. Escolha o grupo pela lupa no rótulo da tabela. O quadro de pessoal e as remunerações vêm da aba Quadro de Lotação.",
  },
  investimentos: {
    titulo: "Investimentos",
    texto: "A depreciação base de cada unidade e a lista dos investimentos do cenário, com valor, início e vida útil. O SIG calcula a depreciação mensal de cada um.",
  },
  extra: {
    titulo: "Extra-Operacional",
    texto: "Os valores mensais do imposto de renda, da contribuição social e do resultado financeiro, no Extra-Operacional, no RN e na Leben.",
  },
  manuais: {
    titulo: "Indicadores Manuais",
    texto: "Os indicadores que não saem da DRE, como os do Comercial e do Administrativo, e a Liberação de Projetos, a base do rateio de Projeto.",
  },
  rateios: {
    titulo: "Rateios",
    texto: "A base de cada mês e o percentual de cada destino dos rateios, calculados pelo SIG a partir das outras abas e das Regras de Rateio do cenário. Não se digitam.",
  },
  verificacoes: {
    titulo: "Verificações",
    texto:
      "As inconsistências nos valores, como valores sem volume ou salário sem colaboradores. Cada uma pede a correção ou o De Acordo do responsável; com alguma pendente, a versão do cenário não se congela.",
  },
};

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): o que são
 * as premissas, as abas, as partes da tabela das unidades (ou o que a aba aberta reúne) e os botões da lista de ações.
 */
function tourDasPremissas(aba: string, editavel: boolean, importa: boolean): EtapaDoTour[] {
  const deUnidade = ["1", "2", "3"].includes(aba);
  const conceito = CONCEITO_DA_ABA[aba];
  return [
    {
      titulo: "Premissas",
      texto:
        "Os números de partida do cenário, mês a mês: volumes, preços, custos, quadro de pessoal, investimentos e indicadores. A partir deles, o SIG calcula a DRE do cenário.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto:
        "Cada aba reúne um grupo de premissas: as unidades (Matriz, Filial e Serviços), o Quadro de Lotação, os Centros de Custo, os Investimentos, o Extra-Operacional, os Indicadores Manuais, os Rateios e as Verificações. Aparecem só as abas que o seu perfil lê.",
    },
    ...(deUnidade
      ? [
          {
            titulo: "Linhas",
            alvo: '[data-tour="tabela-premissas"]',
            texto:
              "Cada linha de produto ou de obra tem a sua tabela, com os doze meses e o Total; na Matriz e na Filial, uma para a venda Global e outra para a Mercantil. No fim, a tabela do total da unidade.",
          },
          {
            titulo: "Média de Referência",
            alvo: '[data-tour="media-de-referencia"]',
            texto: "A média do realizado no período de referência do cenário: o ponto de partida para preencher os meses.",
            semAlvo: "Este cenário ainda não tem referência: ela se carrega nas Configurações, aba Cenário.",
          },
          ...(editavel
            ? [
                {
                  titulo: "Editar um Valor",
                  alvo: '[data-tour="valor-editavel"]',
                  texto: "Clique num valor para editá-lo: digite o novo valor ou um reajuste sobre o atual e, se quiser, replique-o aos meses seguintes.",
                },
                {
                  titulo: "Jornada",
                  alvo: '[data-tour="jornada-editavel"]',
                  texto: "Os dias trabalhados em cada mês. O clique abre o calendário do mês, já com os dias úteis, para marcar ou desmarcar os dias.",
                },
                {
                  titulo: "Marcação",
                  alvo: '[role="toolbar"][aria-label="Marcação da tabela"]',
                  texto:
                    "Marque linhas e meses pelas caixas para reajustar vários valores de uma vez ou levar a Média de Referência aos meses marcados. A barra acompanha a tabela ao rolar a tela.",
                },
              ]
            : []),
          {
            titulo: "Contas Bloqueadas",
            alvo: '[data-tour="conta-bloqueada"]',
            texto: "As contas com o cadeado foram bloqueadas nas Configurações (aba Linhas da DRE): só quem criou o cenário ou o Administrador as edita.",
            semAlvo: "Nenhuma conta desta aba está bloqueada para você.",
          },
        ]
      : conceito
        ? [{ ...conceito, alvo: '[data-tour="conteudo-da-aba"]' }]
        : []),
    {
      titulo: "Recálculo",
      texto: "Cada alteração se grava na hora, mas não refaz a DRE: ela fica pendente na tela Resultados, cujo Recalcular refaz a DRE com todas as alterações.",
    },
    ...(importa
      ? [
          {
            titulo: "Importar Valores",
            acao: "Importar Valores",
            texto: "Traz valores de planilhas do Exportar Premissas ou de uma simulação da Ferramenta de Planejamento. Antes de gravar, mostra o que cada arquivo vai mudar.",
          },
        ]
      : []),
    {
      titulo: "Exportar Premissas",
      acao: "Exportar Premissas",
      texto: "Leva as premissas dos departamentos escolhidos a planilhas Excel, no formato que o Importar Valores lê de volta.",
    },
  ];
}

/**
 * A tela Premissas de um cenário analítico (13/10/2026): as tabelas de cada unidade (desde 11/12/2026, uma por linha: na Matriz e
 * na Filial, cada linha na Global e na Mercantil; em Serviços, só a Global), de onde a DRE do cenário se calcula.
 */
export function PremissasContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela(`/cenarios-e-projecoes/analiticos/${id}/premissas`);
  const [escolhida, setAba] = useAbaLembrada("unidade", "1");
  const { hasPermission } = usePermissions();
  // As abas que o perfil lê, e a edição de cada uma (14/10/2026).
  const abaDaChave = (c: string) => ({ 1: "matriz", 2: "filial", 3: "servicos" })[c] ?? c;
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id) });
  // Com o Acesso às Informações Por Recorte (12/11/2026), só as abas do recorte do usuário.
  const recorte = cenario.data?.recorte ?? null;
  const leVerificacoes = hasPermission("cenarios_analiticos_premissas.verificacoes:ler") && (!recorte || recorte.abas.includes("verificacoes"));
  // As Verificações pendentes (20/11/2026): o sinal nas abas delas e na aba Verificações.
  const verificacoes = useQuery({ queryKey: ["cenarios", id, "verificacoes"], queryFn: () => cenariosService.verificacoes(id), enabled: leVerificacoes });
  const pendentesDaAba = (chave: string) => (verificacoes.data?.verificacoes ?? []).filter((v) => !v.acordo && (chave === "verificacoes" || v.aba === chave)).length;
  const sinalDa = (chave: string) => {
    const n = pendentesDaAba(chave);
    return n ? (
      <span title={`${n} ${n === 1 ? "verificação pendente" : "verificações pendentes"}${chave === "verificacoes" ? "" : " nesta aba (veja a aba Verificações)"}`}>
        <TriangleAlert className="size-3.5 text-amber-600" aria-label="Verificações pendentes" />
      </span>
    ) : undefined;
  };
  const abas = ABAS.filter((a) => hasPermission(`cenarios_analiticos_premissas.${abaDaChave(a.chave)}:ler`) && (!recorte || recorte.abas.includes(a.chave))).map((a) => ({
    ...a,
    sinal: leVerificacoes ? sinalDa(a.chave) : undefined,
  }));
  // O grupo de centros que a aba Centros de Custo abre (o da verificação clicada).
  const [grupoDaVerificacao, setGrupoDaVerificacao] = useState<string | null>(null);
  const aba = abas.some((a) => a.chave === escolhida) ? escolhida : (abas[0]?.chave ?? "");
  const editaAba = hasPermission(`cenarios_analiticos_premissas.${abaDaChave(aba)}:editar`);
  const quadro = aba === "quadro";
  const centros = aba === "centros";
  const rateios = aba === "rateios";
  const investimentos = aba === "investimentos";
  const extra = aba === "extra";
  const manuais = aba === "manuais";
  const naVerificacoes = aba === "verificacoes";
  const deUnidade = ["1", "2", "3"].includes(aba);
  const consulta = useQuery({ queryKey: ["cenarios", id, "premissas", aba], queryFn: () => cenariosService.premissas(id, Number(aba) as 1 | 2 | 3), enabled: deUnidade });
  const travado = !!cenario.data && estaTravado(cenario.data);
  // A caixa Aplicar ao Recalcular (27/11/2026) não trava as premissas: o Recalcular aplica os reajustes sobre elas.
  const podeEditar = editaAba && !travado && (!deUnidade || !!consulta.data?.editavel);
  // Os botões da planilha (15/10/2026), na altura do título: Importar Valores (alguma aba editável) e Exportar Premissas. O
  // Replicar Médias e o Apagar Valores ficam em Configurações / Referência (12/11/2026).
  const editaAlguma = abas.some((a) => hasPermission(`cenarios_analiticos_premissas.${abaDaChave(a.chave)}:editar`));
  const editaPlanilha = !!cenario.data && !travado;
  // O Do Planejamento do Importar Valores (01/12/2026, pedido do Adão): com a permissão própria do uso da Ferramenta de
  // Planejamento (regra do TI) e Editar numa das abas que ela traz (Matriz, Filial, Serviços ou Indicadores Manuais), lidas
  // pelo perfil; o modal recebe o ano do cenário.
  const usaPlanejamento =
    hasPermission("conectividade_externo.planejamento:ler") && abas.some((a) => ["1", "2", "3", "manuais"].includes(a.chave) && hasPermission(`cenarios_analiticos_premissas.${abaDaChave(a.chave)}:editar`));
  const anoDoPlanejamento = usaPlanejamento ? cenario.data?.ano : undefined;
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Premissas"
        acoes={
          abas.length ? (
            <div className="flex flex-wrap items-center gap-2">
              {/* A situação do salvamento (18/11/2026, pedido do Adão), como nos Relatórios Executivos: antes dos botões. */}
              {editaAlguma && !!cenario.data && !travado ? <SituacaoDoSalvamento /> : null}
              {editaPlanilha && editaAlguma ? <BotaoImportarValores id={id} anoDoPlanejamento={anoDoPlanejamento} /> : null}
              <ExportarPremissas id={id} />
            </div>
          ) : null
        }
        tour={tourDasPremissas(aba, podeEditar, editaPlanilha && editaAlguma)}
      />
      {/* O recorte do usuário (12/11/2026): o Acesso às Informações Por Recorte. */}
      {recorte ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm text-gray-600">
          <span className="font-medium text-gray-900">Acesso Por Recorte.</span>{" "}
          {recorte.porCentro
            ? "Você vê só os grupos de centros de custo com algum centro seu (o Quadro de Lotação, os Centros de Custo e os Rateios deles) e a lista inteira dos Investimentos."
            : `Você vê só as premissas ${recorte.departamentos.length === 1 ? "do departamento" : "dos departamentos"} ${recorte.departamentos.map((d) => NOME_DO_DEPARTAMENTO[d] ?? d).join(", ")} e a lista inteira dos Investimentos.`}
        </p>
      ) : null}
      <Abas
        rotulo="Unidade das premissas"
        ativa={aba}
        onMudar={(a) => {
          setGrupoDaVerificacao(null);
          setAba(a);
        }}
        abas={abas}
      />
      {cenario.data && travado && editaAba ? <AvisoMarcado cenario={cenario.data} oQue="as premissas" /> : null}
      {/* O conteúdo da aba (28/12/2026: a parte que o tour do Sobre Esta Tela destaca nas abas sem a tabela das unidades). */}
      <div data-tour="conteudo-da-aba">
      {!abas.length ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
      ) : quadro ? (
        <QuadroDoCenario id={id} editavel={podeEditar} />
      ) : centros ? (
        <CentrosDoCenario key={grupoDaVerificacao ?? ""} id={id} editavel={podeEditar} grupoInicial={grupoDaVerificacao} />
      ) : rateios ? (
        <RateiosDoCenario id={id} />
      ) : naVerificacoes ? (
        <VerificacoesDoCenario
          id={id}
          podeEditar={editaAba && !travado}
          onAbrirAba={(a, grupo) => {
            setGrupoDaVerificacao(a === "centros" ? grupo : null);
            setAba(a);
            window.scrollTo({ top: 0 });
          }}
        />
      ) : investimentos ? (
        <InvestimentosDoCenario id={id} editavel={podeEditar} />
      ) : extra ? (
        <ExtraDoCenario id={id} editavel={podeEditar} />
      ) : manuais ? (
        <IndicadoresManuais id={id} podeEditar={podeEditar} comReferencia />
      ) : consulta.isError ? (
        <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar as premissas.")} />
      ) : consulta.isPending ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : (
        // Uma tabela por linha e venda, e a do Total da unidade (11/12/2026, pedidos do Adão).
        <TabelaPremissas key={aba} id={id} dados={consulta.data} editavel={podeEditar} />
      )}
      </div>
    </div>
  );
}
