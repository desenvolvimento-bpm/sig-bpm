import type { EtapaDoTour } from "@/components/shared/TourDaTela";

/**
 * As etapas comuns dos tours dos Cadastros Gerais e dos Cadastros da Apuração (28/12/2026, pedido do Adão: o Sobre Esta Tela em tour).
 * Sem "use client": as páginas, que são componentes do servidor, montam os tours com elas. O Exercício, as Tabelas e o Exportar o
 * CabecalhoDaTela acrescenta sozinho no fim.
 */

/** Uma etapa do tour de um cadastro; `soQuemEdita`: a de um botão que só quem edita o cadastro vê (o Novo, o lápis, as consultas). */
export type EtapaDoCadastro = EtapaDoTour & { soQuemEdita?: boolean };

/** As etapas que o perfil vê: sem a permissão de editar, saem as dos botões de quem edita. */
export const etapasPara = (etapas: EtapaDoCadastro[], podeEditar: boolean): EtapaDoTour[] => etapas.filter((e) => !e.soQuemEdita || podeEditar);

/** A tabela do cadastro: a moldura do CadastroShell, com a paginação no rodapé (`comPaginas`: sem ela, a tabela numa página só). */
export const etapaDaTabela = (texto: string, comPaginas = true): EtapaDoTour => ({
  titulo: "Tabela do Cadastro",
  alvo: '[data-tour="tabela-do-cadastro"]',
  texto: comPaginas ? `${texto} O rodapé passa as páginas e escolhe quantas linhas cada uma mostra.` : texto,
});

/** O que cada tela dos Cadastros Gerais reúne nas abas. */
const ABAS_DA_TELA = {
  Contábil:
    "Cada aba da tela Contábil é um cadastro: Unidades, Centros de Custo, Contas de Resultado e as Reclassificações por Conta, por Fornecedor, por Item e por Contestação.",
  Controladoria:
    "Cada aba da tela Controladoria é um cadastro: Departamentos, Linhas, Produtos, Tarefas, Estrutura da DRE, Regras de Rateio, Rateios sem Tarefa e Redistribuições de Gastos.",
  Analítico: "Cada aba da tela Analítico reúne os indicadores de um tipo: Resultados, Operação, Performance, Eficiência e Precificação.",
};

/** As abas da tela, no caminho da barra do topo. */
export const etapaDasAbas = (tela: keyof typeof ABAS_DA_TELA): EtapaDoTour => ({
  titulo: "Abas",
  alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
  texto: `${ABAS_DA_TELA[tela]} Clique no nome da aba aberta, no caminho, para trocar de aba. Aparecem só as abas que o seu perfil lê.`,
});

/** O botão de incluir, na lista de Ações (Novo, Incluir Tarefa, Nova Regra…). */
export const etapaDoNovo = (nome: string, texto: string): EtapaDoCadastro => ({ titulo: nome, acao: nome, texto, soQuemEdita: true });

/** O lápis de cada linha. */
export const etapaDoEditar = (texto = "O lápis de cada linha abre o registro para editar; a exclusão fica dentro da edição."): EtapaDoCadastro => ({
  titulo: "Editar",
  alvo: '[data-tour="editar-registro"]',
  texto,
  semAlvo: "O lápis aparece no fim de cada linha da tabela.",
  soQuemEdita: true,
});

/** A chave Apenas Ativas, na lista de Ações. */
export const etapaApenasAtivas = (texto = "Ligada, a tabela esconde os registros inativos."): EtapaDoTour => ({ titulo: "Apenas Ativas", acao: "Apenas Ativas", texto });

/** O Consultar RM das abas Centros de Custo e Contas de Resultado. */
export const etapaDoConsultarRm = (ligados: string): EtapaDoCadastro => ({
  titulo: "Consultar RM",
  acao: "Consultar RM",
  texto: `Lê o cadastro do TOTVS RM, sem mudá-lo, e lista as diferenças com o deste exercício: o que falta no SIG, o que falta no RM e os campos diferentes, ${ligados}. O lápis abre a edição com os valores do RM destacados, para conferir e gravar.`,
  soQuemEdita: true,
});

/** O Recarregar da Planilha dos centros de custo, das contas e da Estrutura da DRE. */
export const ETAPA_DA_RECARGA: EtapaDoTour = {
  titulo: "Recarregar da Planilha",
  acao: "Recarregar da Planilha",
  texto:
    "Mostra o que a planilha enviada muda nos centros de custo, nas contas de resultado e na Estrutura da DRE, antes de gravar. O que impede a recarga aparece num quadro vermelho.",
};

/** A gravação que pede reapurar (vale para todos os Cadastros Gerais). */
export const ETAPA_DO_REAPURAR: EtapaDoTour = {
  titulo: "Ao Gravar",
  texto:
    "Mudar o cadastro com uma competência apurada e ainda não fechada pede reapurar: sem a reapuração, ela não fecha, e a tela Resultados do mês mostra o aviso. A mensagem depois de gravar diz quais competências reapurar.",
};

/** A gravação dos cadastros que classificam os lançamentos (os centros, as contas e as reclassificações). */
export const ETAPA_DA_RECLASSIFICACAO: EtapaDoTour = {
  titulo: "Ao Gravar",
  texto:
    "As competências ainda não apuradas se reclassificam ao gravar; as apuradas mudam só ao reapurar, e as fechadas ficam como foram fechadas. A mensagem depois de gravar diz quais competências reapurar.",
};
