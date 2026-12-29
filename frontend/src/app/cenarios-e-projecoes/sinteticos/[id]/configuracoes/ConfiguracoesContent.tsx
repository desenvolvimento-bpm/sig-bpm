"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { estaTravado } from "../../../components/AvisoMarcado";
import { Erro } from "../../../components/CenarioDialog";
import { ConfiguracoesCenario, useAbaDasConfiguracoes, type AbaDasConfiguracoes } from "../../../components/ConfiguracoesCenario";
import { useEditaTodasAsAbas } from "../../../components/PlanilhaPremissas";
import { cenariosService } from "../../../services/cenariosService";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";

/** As partes da tela que o tour destaca. */
const ABAS = '[data-tour="caminho-da-tela"] [data-segmento="abas"]';
const CONTEUDO = '[data-tour="conteudo-da-aba"]';
const BARRA_DA_TABELA = '[role="toolbar"][aria-label="Funções da tabela"]';
const BARRA_DO_CENARIO = '[role="toolbar"][aria-label="Funções do cenário"]';
/** Um botão de uma barra, pelo nome (os botões das barras só com os ícones levam o nome no aria-label). */
const botaoDa = (barra: string, nome: string) => `${barra} [aria-label="${nome}"]`;

const TRAZER_NOVOS = {
  nome: "Trazer Novos",
  texto: "Inclui as unidades, os departamentos, os centros de custo, as regras de rateio e as redistribuições que surgiram nos Cadastros Gerais depois da cópia, sem mexer no que foi editado no cenário.",
};

/** As abas das cópias dos cadastros dos analíticos: o conceito, a tabela e os botões da barra dela. */
const DOS_CADASTROS: Partial<Record<AbaDasConfiguracoes, { titulo: string; conceito: string; tabela: string; botoes: Array<{ nome: string; texto: string }>; recalcula?: boolean }>> = {
  unidades: {
    titulo: "Unidades",
    conceito: "A cópia das unidades dos Cadastros Gerais neste cenário e as incluídas só nele. O nome, a ordem e a situação valem só no cenário.",
    tabela: "Clique numa linha para mudar o Nome no Cenário, a Ordem e se está Ativa. Só a unidade incluída no cenário se exclui; a dos Cadastros Gerais se inativa.",
    botoes: [TRAZER_NOVOS, { nome: "Nova Unidade", texto: "Inclui uma unidade que vale só no cenário. Sem código, ela fica fora da DRE e das listas dos outros cadastros do cenário." }],
  },
  departamentos: {
    titulo: "Departamentos",
    conceito: "A cópia dos departamentos neste cenário, com a unidade e os Departamentos da DRE de cada um. Valem como o departamento das Redistribuições de Gastos do cenário.",
    tabela: "Clique numa linha para editar a unidade, o nome, os Departamentos da DRE, a ordem e a situação. O departamento usado numa redistribuição não se exclui.",
    botoes: [TRAZER_NOVOS, { nome: "Novo Departamento", texto: "Inclui um departamento que vale só no cenário." }],
  },
  centros_custo: {
    titulo: "Centros de Custo",
    conceito:
      "A cópia dos centros de custo neste cenário. O grupo, o Departamento, a Atribuição, a Regra de Rateio e a Unidade Dedicada de cada centro decidem como o cenário agrupa e aloca os gastos.",
    tabela: "Clique numa linha para editar o centro. Cada mudança fica no Histórico, e um centro com linhas no Quadro de Lotação se inativa em vez de sair.",
    botoes: [
      TRAZER_NOVOS,
      { nome: "Renomear Grupo", texto: "Muda o nome de um grupo em todos os centros dele, e os valores do grupo vão junto." },
      { nome: "Novo Centro", texto: "Inclui um centro que vale só no cenário, sem realizado nos Cadastros Gerais." },
    ],
    recalcula: true,
  },
  beneficios: {
    titulo: "Benefícios Padrão",
    conceito:
      "Os benefícios do cenário (Cesta Básica, Vale-Transporte, Plano de Saúde…), com o valor mensal por colaborador. Na aba Quadro de Lotação das Premissas, o botão Benefícios os aplica às linhas e aos meses marcados.",
    tabela: "A coluna Em Uso no Quadro de Lotação mostra as linhas e os valores em que cada benefício está aplicado. Clique numa linha para editá-lo ou excluí-lo.",
    botoes: [{ nome: "Novo Benefício", texto: "Inclui um benefício, com o nome, a descrição e o valor mensal por colaborador." }],
    recalcula: true,
  },
  regras_rateio: {
    titulo: "Regras de Rateio",
    conceito: "A cópia das Regras de Rateio dos Cadastros Gerais, com as incluídas só no cenário: o cálculo do cenário usa estas regras. Cada chave tem uma regra ativa, que vale em todos os meses.",
    tabela: "Clique numa linha para abrir a regra. Marcar Ativa em outra regra da mesma chave inativa a de antes, e os centros dela passam à nova. Os avisos listam as chaves sem regra ativa.",
    botoes: [TRAZER_NOVOS, { nome: "Nova Regra", texto: "Abre o modal das Regras de Rateio: o Rótulo, o Tipo e a tabela do tipo." }],
    recalcula: true,
  },
  redistribuicoes: {
    titulo: "Redistribuições de Gastos",
    conceito: "A cópia das redistribuições de gastos. Na carga do realizado da referência, elas valem no lugar das dos Cadastros Gerais e dividem os movimentos entre os centros de Redistribuir Para.",
    tabela: "Clique numa linha para abrir a redistribuição. Mudá-la não recalcula nada: carregue o realizado de novo para a mudança chegar às Médias de Referência.",
    botoes: [TRAZER_NOVOS, { nome: "Nova Redistribuição", texto: "Inclui uma redistribuição só no cenário: as contas, os fornecedores, os centros de Redistribuir Para com os percentuais e a vigência." }],
  },
};

const RECALCULO: EtapaDoTour = {
  titulo: "Recálculo",
  texto: "As gravações desta aba não refazem a DRE: elas contam no Pendente de Recálculo da tela Resultados, cujo Recalcular refaz a DRE com todas as alterações.",
};

type OQueEdita = {
  /** A barra do cenário: os dados do cenário (Gravar, Marcar e Excluir) e as versões. */
  cenario: boolean;
  versoes: boolean;
  /** Os botões das tabelas de cada aba (o perfil, a Edição das Configurações e o cenário sem trava). */
  aba: (a: AbaDasConfiguracoes) => boolean;
  /** As Linhas da DRE: só quem criou o cenário e o Administrador. */
  linhas: boolean;
  /** O Replicar Médias e o Apagar Valores: editar todas as abas das premissas. */
  medias: boolean;
};

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): o que são
 * as Configurações, as abas e, na aba aberta, o conceito dela, as partes e os botões que o perfil usa.
 */
function tourDasConfiguracoes(
  analitico: boolean,
  aba: AbaDasConfiguracoes | null,
  le: { cenario: boolean; referencia: boolean; comparado: boolean; indices: boolean; reajustes: boolean },
  edita: OQueEdita,
): EtapaDoTour[] {
  const inicio: EtapaDoTour[] = [
    {
      titulo: "Configurações",
      texto: analitico
        ? "Os dados do cenário e as cópias dos cadastros com que ele calcula a DRE: as unidades, os departamentos, os centros de custo, os benefícios, as regras de rateio, as redistribuições e as contas editáveis. Também o comparativo e os reajustes."
        : "Os dados do cenário, as referências de onde vem a DRE dele e o comparativo com outro cenário.",
    },
    {
      titulo: "Abas",
      alvo: ABAS,
      texto: analitico
        ? "Cada aba reúne uma parte das configurações: Cenário, as cópias dos cadastros (Unidades, Departamentos, Centros de Custo, Benefícios Padrão, Regras de Rateio e Redistribuições de Gastos), Linhas da DRE e Comparativo e Reajustes. Aparecem só as abas que o seu perfil lê."
        : "Cenário reúne os dados e as referências do cenário; Comparativo, o cenário comparado e a variação máxima de cada conta. Aparecem só as abas que o seu perfil lê.",
    },
  ];
  if (aba === "cenario") {
    const botoesDoCenario = [
      ...(edita.cenario
        ? [
            "Gravar Configurações grava o quadro do cenário.",
            "Marcar Cenário o marca como Orçamento, Anterior, Vendido ou Forecast, uma marcação por cenário.",
            "Excluir Cenário o exclui, depois da confirmação (o marcado não se exclui).",
          ]
        : []),
      ...(edita.versoes ? ["No fim, os botões das versões."] : []),
    ];
    return [
      ...inicio,
      ...(le.cenario
        ? [
            {
              titulo: "Cenário",
              alvo: '[data-tour="dados-do-cenario"]',
              texto:
                "O quadro do cenário: o nome, o exercício, os Cadastros Gerais, a descrição e quem vê e altera o cenário. Com revisões, o nome é o mesmo em todas as versões; com o cenário marcado ou congelado, o nome e a descrição não mudam.",
            },
          ]
        : []),
      ...(botoesDoCenario.length
        ? [
            {
              titulo: "Barra do Cenário",
              alvo: BARRA_DO_CENARIO,
              texto: `Começa pela versão do cenário, aberta ou congelada, e traz os botões só com os ícones (o nome aparece com o mouse parado). ${botoesDoCenario.join(" ")}`,
            },
          ]
        : []),
      ...(edita.versoes
        ? [
            {
              titulo: "Versões",
              alvo: `${botaoDa(BARRA_DO_CENARIO, "Congelar Versão")}, ${botaoDa(BARRA_DO_CENARIO, "Reabrir Versão")}`,
              texto: `Congelar Versão trava a DRE, os Indicadores Manuais e a referência, como o fechamento de uma competência; Reabrir Versão destrava. Criar Revisão copia a versão congelada numa versão nova, aberta para edição.${
                analitico ? " No analítico, congelar pede a DRE recalculada e as Verificações das Premissas resolvidas." : ""
              }`,
            },
          ]
        : []),
      ...(le.cenario
        ? [
            {
              titulo: "Cadastros Gerais",
              alvo: '[data-tour="cadastros-gerais"]',
              texto: analitico
                ? "O exercício dos Cadastros Gerais de onde vêm a Estrutura da DRE e as cópias das abas seguintes. Escolher outro mostra o que muda antes de trocar."
                : "O exercício dos Cadastros Gerais de onde vem a Estrutura da DRE do cenário. Escolher outro mostra o que muda antes de trocar.",
            },
            {
              titulo: "Visualização e Compartilhar",
              alvo: '[data-tour="visualizacao"]',
              texto:
                "Particular: só quem criou o cenário, os Administradores e os convidados no Compartilhar veem o cenário. Pública: todos com permissão nos cenários do tipo. Um cenário marcado fica sempre público.",
            },
            {
              titulo: "Edição das Configurações",
              alvo: '[data-tour="edicao-das-configuracoes"]',
              texto: "Quem altera esta tela, em todas as abas. Particular: só quem criou o cenário e os Administradores. Pública: todos com permissão de editar as Configurações.",
            },
            ...(analitico
              ? [
                  {
                    titulo: "Acesso às Informações",
                    alvo: '[data-tour="acesso-as-informacoes"]',
                    texto: "Geral: todos com acesso ao cenário veem todas as premissas e todo o histórico. Por Recorte: quem tem recorte no perfil vê só o seu recorte nas Premissas e no Histórico.",
                  },
                ]
              : []),
          ]
        : []),
      ...(le.referencia
        ? [
            {
              titulo: analitico ? "Referência" : "Referências",
              alvo: '[data-tour="referencia"]',
              texto: analitico
                ? "A base das premissas, uma só: o resultado realizado de um exercício ou outro cenário analítico congelado. O botão Ação da linha tem Editar, Recarregar e Realocar; carregar deixa a DRE pendente de recálculo."
                : "Até duas referências, em meses distintos do cenário: o resultado realizado ou outro cenário congelado, Mês a Mês ou com as Médias Replicadas. Cada uma substitui a DRE dos meses dela.",
            },
            ...(edita.aba("referencia")
              ? [
                  {
                    titulo: "Funções da Referência",
                    alvo: BARRA_DA_TABELA,
                    texto: analitico
                      ? `Incluir Referência abre o modal da referência, que mostra o que a carga muda antes de Carregar.${
                          edita.medias ? " Replicar Médias leva as Médias de Referência aos doze meses de todas as abas das premissas; Apagar Valores deixa os meses em branco." : ""
                        }`
                      : "Incluir Referência abre o modal da referência: a origem, os meses do cenário e o Tipo de Importação. Importar Arquivo traz um arquivo .xlsx com a DRE de cada unidade e as metas, no lugar da DRE do cenário.",
                  },
                ]
              : []),
          ]
        : []),
    ];
  }
  if (aba === "linhas_dre")
    return [
      ...inicio,
      {
        titulo: "Linhas da DRE",
        texto: "As contas que as Premissas editam, por Departamento e Grupo. Marcada, a conta é editável por todos que editam a aba dela nas Premissas; desmarcada (bloqueada), só por quem criou o cenário e pelo Administrador.",
      },
      { titulo: "Contas", alvo: CONTEUDO, texto: "A caixa de um Departamento ou de um Grupo marca as contas dele; a do rótulo, todas. A seta no rótulo da coluna escolhe até que nível mostrar." },
      ...(edita.linhas
        ? [
            {
              titulo: "Seleção e Gravar",
              alvo: BARRA_DA_TABELA,
              texto: "Selecionar Todas, Desmarcar Todas e Inverter Seleção valem nas contas que passam pelos filtros. Gravar grava as marcações, sem mudar nenhum valor da DRE.",
            },
          ]
        : []),
    ];
  if (aba === "comparativo" && analitico)
    return [
      ...inicio,
      {
        titulo: "Comparativo e Reajustes",
        texto: "O cenário com que este se compara e os índices: os de Comparação dão a variação máxima de cada conta; os de Reajuste, os reajustes que o Recalcular aplica na DRE.",
      },
      ...(le.comparado
        ? [
            {
              titulo: "Cenário Comparado",
              alvo: '[data-tour="cenario-comparado"]',
              texto: "Escolher Cenário abre a lista dos cenários congelados. Com um comparado, Resultados e o Painel de Bordo comparam cada conta e indicador com ele, e o Histórico ganha a aba Justificativas.",
            },
          ]
        : []),
      ...(le.indices
        ? [
            {
              titulo: "Índices de Comparação",
              alvo: '[data-tour="indices-de-comparacao"]',
              texto: "A variação máxima aceita em cada conta, contra o cenário comparado, pelas combinações de unidade, departamento, atribuição e conta. As contas que passam dela pedem justificativa.",
            },
          ]
        : []),
      ...(le.reajustes
        ? [
            {
              titulo: "Índices de Reajuste",
              alvo: '[data-tour="indices-de-reajuste"]',
              texto: "Até quatro reajustes por índice, cada um a partir de um mês, nas contas das combinações dele. Clique numa linha para abrir o índice.",
            },
            {
              titulo: "Aplicar ao Recalcular",
              alvo: '[data-tour="aplicar-ao-recalcular"]',
              texto: "Marcada, todo Recalcular da tela Resultados aplica os reajustes sobre as premissas na DRE; desmarcada, a DRE fica sem eles. As premissas não mudam.",
            },
          ]
        : []),
      ...(edita.aba("indices") || edita.aba("reajustes")
        ? [
            {
              titulo: "Novo Índice",
              alvo: botaoDa(BARRA_DA_TABELA, "Novo Índice"),
              texto: "Abre o modal do índice: a descrição, a variação máxima ou os reajustes e as combinações onde ele vale.",
            },
          ]
        : []),
      ...(le.reajustes ? [RECALCULO] : []),
    ];
  if (aba === "comparativo")
    return [
      ...inicio,
      {
        titulo: "Comparativo",
        texto: "O cenário com que este se compara e a variação máxima aceita em cada conta. As contas que passam dela aparecem na aba Justificativas da tela Reajustes.",
      },
      {
        titulo: "Cenário Comparado",
        alvo: '[data-tour="cenario-comparado"]',
        texto: "Escolher Cenário abre a lista dos cenários congelados; Nenhum desliga o comparativo. A escolha se grava em Gravar Comparativo.",
      },
      {
        titulo: "Variação Máxima",
        alvo: '[data-tour="variacao-maxima"]',
        texto: "Digite a variação aceita (em %) em cada conta; num total ou numa atribuição, ela vale para as contas dele. Em branco, a conta não se verifica.",
      },
      ...(edita.aba("comparativo")
        ? [
            {
              titulo: "Preencher Selecionados",
              alvo: BARRA_DA_TABELA,
              texto: "Marque as linhas, digite o percentual em Preencher Selecionados e clique em Aplicar; Limpar deixa as marcadas em branco. Gravar Comparativo grava a escolha e as variações.",
            },
          ]
        : []),
    ];
  const cadastro = aba ? DOS_CADASTROS[aba] : undefined;
  if (aba && cadastro)
    return [
      ...inicio,
      { titulo: cadastro.titulo, texto: cadastro.conceito },
      { titulo: "Tabela", alvo: CONTEUDO, texto: cadastro.tabela },
      ...(edita.aba(aba) ? cadastro.botoes.map((b) => ({ titulo: b.nome, alvo: botaoDa(BARRA_DA_TABELA, b.nome), texto: b.texto })) : []),
      ...(cadastro.recalcula ? [RECALCULO] : []),
    ];
  return inicio;
}

/** A tela Configurações de um cenário (12/10/2026; antes, a primeira aba da tela Editar, que deixou de existir). */
export function ConfiguracoesContent() {
  const { id } = useParams<{ id: string }>();
  const t = useTipoDoCenario();
  useRegistrarAcessoTela(`${t.base}/${id}/configuracoes`);
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id) });
  // ?aba=comparativo abre direto na aba: os avisos do comparativo levam para cá (?aba=referencia, na aba Cenário, com a tabela da referência).
  const pedida = useSearchParams().get("aba");
  const abaInicial: AbaDasConfiguracoes = pedida === "comparativo" || pedida === "referencia" || pedida === "indices" || pedida === "reajustes" ? pedida : "cenario";
  const analitico = t.tipo === "ANALITICO";
  // A aba aberta (a mesma do conteúdo) e o que o perfil faz nela, para o tour.
  const { aba, pode, lerIndices, lerReajustes, comCenario, lerReferencia } = useAbaDasConfiguracoes(abaInicial);
  const { hasPermission } = usePermissions();
  const editaTodasAsAbas = useEditaTodasAsAbas();
  const c = cenario.data;
  const dono = !!c?.podeEditarConfiguracoes;
  const travado = !!c && estaTravado(c);
  const editaAba = (a: AbaDasConfiguracoes) => dono && pode(a, "editar") && !travado;
  const tour = tourDasConfiguracoes(
    analitico,
    aba,
    { cenario: comCenario, referencia: lerReferencia, comparado: pode("comparativo"), indices: lerIndices, reajustes: lerReajustes },
    {
      // A barra do cenário fica no quadro da aba Cenário, com a leitura dela.
      cenario: comCenario && dono && pode("cenario", "editar"),
      versoes: comCenario && hasPermission(t.perm("resultados", "editar")),
      aba: editaAba,
      linhas: pode("linhas_dre", "editar") && !!c?.podeMudarVisualizacao && !travado,
      medias: analitico && editaAba("referencia") && editaTodasAsAbas,
    },
  );
  return (
    <div className="space-y-6">
      <CabecalhoDaTela titulo="Configurações" tour={tour} />
      {cenario.isError ? (
        <Erro erro={mensagemDeErro(cenario.error, "Erro ao carregar o cenário.")} />
      ) : cenario.isPending ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : (
        <ConfiguracoesCenario key={`${cenario.data.nome}|${cenario.data.descricao}|${cenario.data.visualizacao}`} cenario={cenario.data} abaInicial={abaInicial} />
      )}
    </div>
  );
}
