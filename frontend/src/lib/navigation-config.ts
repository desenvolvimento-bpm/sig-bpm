import type { LucideIcon } from "lucide-react";
import { comOExercicio, exercicioDaRota, semOExercicio } from "./exercicioDaRota";
import {
  Activity,
  ArrowLeftRight,
  BadgeDollarSign,
  Boxes,
  Building2,
  Cable,
  Calculator,
  CalendarCheck,
  ChartPie,
  ClipboardList,
  GitCompareArrows,
  GitFork,
  SlidersHorizontal,
  FolderOpen,
  DraftingCompass,
  Factory,
  GraduationCap,
  Network,
  Newspaper,
  FileSpreadsheet,
  HandCoins,
  Handshake,
  HardHat,
  ShieldCheck,
  TrendingUp,
  Truck,
  Columns3,
  Database,
  Gauge,
  Globe,
  History,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Library,
  ListChecks,
  ListOrdered,
  ListTree,
  MessageSquareShare,
  MessageSquareWarning,
  Percent,
  PanelsTopLeft,
  Package,
  PackageSearch,
  Presentation,
  ReceiptText,
  Rows3,
  Scale,
  ShieldPlus,
  Shuffle,
  Split,
  Table2,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  Workflow,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  /** Permissão para o item aparecer no menu (e para a tela abrir). */
  permission?: string;
  /**
   * O grupo de permissão do item do menu lateral (o RecursoSistema do backend): cada item tem Ler e Editar
   * próprios no perfil (11/10/2026).
   */
  recurso?: string;
  /**
   * Um grupo de telas da mesma finalidade: o menu mostra só o grupo, que abre
   * na primeira tela que o perfil alcança, e a barra no topo troca de tela.
   */
  telas?: NavItem[];
  /**
   * As abas de uma tela (17/10/2026: os Cadastros Gerais), cada uma com o endereço e a permissão dela: a tela
   * abre na primeira aba que o perfil alcança, e as abas ficam logo abaixo do título (`AbasDaTela`).
   */
  abas?: NavItem[];
  /** Um processo ainda por fazer (14/10/2026): a tela diz "Tela em desenvolvimento." e o menu o mostra em cinza. */
  emDesenvolvimento?: boolean;
  /**
   * A tela inicial de um processo com telas (12/11/2026: a lista das competências da Gestão de Colaboradores, como a do
   * Fechamento Mensal; 14/12/2026: a dos Exercícios dos Cadastros Gerais), fora da barra das telas: o menu, o nome do processo na barra e o
   * caminho do topo levam a ela.
   */
  inicio?: { href: string; permission: string };
  /** O nome curto da tela na barra (12/11/2026: "Colaboradores", a tela Gestão de Colaboradores dos Cadastros Auxiliares). */
  curto?: string;
};

export type NavGrupo = { titulo: string; itens: NavItem[] };

/**
 * Os grupos do menu lateral e os processos (os links) de cada um (14/10/2026: "processo" é o termo para os links do
 * menu). Os processos em desenvolvimento abrem a tela "Tela em desenvolvimento." e ficam em cinza no menu.
 */
export const navGrupos: NavGrupo[] = [
  {
    titulo: "Análises Gerenciais",
    itens: [
      // Os Relatórios Executivos (15/10/2026): as apresentações mensais dos gestores. O recurso (16/10/2026) põe o grupo
      // Análises Gerenciais na matriz de permissões dos tipos de usuário.
      {
        title: "Relatórios Executivos",
        href: "/analises-gerenciais/relatorios-executivos",
        icon: Presentation,
        permission: "relatorios_executivos:ler",
        // O processo na matriz dos Perfis (12/11/2026; antes, o recurso ANALISES_GERENCIAIS, junto com os Painéis).
        recurso: "RELATORIOS_EXECUTIVOS",
      },
      // Resultados PROVA e Custos Operacionais saíram do menu em 04/11/2026 (pedido do Adão; estavam em desenvolvimento).
      // Painéis e Apresentações (antes, Painéis de Bordo: 31/10/2026, pedido do Adão; em desenvolvimento desde 27/10/2026;
      // Apresentações de Resultados de 03 a 04/11/2026): painéis com fins variados, feitos a
      // partir dos Relatórios Executivos.
      {
        title: "Painéis e Apresentações",
        href: "/analises-gerenciais/paineis-de-bordo",
        icon: PanelsTopLeft,
        permission: "paineis_de_bordo:ler",
        recurso: "PAINEIS_DE_BORDO",
      },
      // Demonstrativos Financeiros (27/10/2026), em desenvolvimento.
      { title: "Demonstrativos Financeiros", href: "/analises-gerenciais/demonstrativos-financeiros", icon: FileSpreadsheet, emDesenvolvimento: true },
      // Os Comparativos de Resultados (08/12/2026, pedido do Adão), acima dos Cenários Analíticos: a lista dos comparativos e as telas de
      // cada um, Resultados e Painel de Bordo, na barra do comparativo (BarraDoComparativo), como as de um cenário.
      {
        title: "Comparativos de Resultados",
        href: "/analises-gerenciais/comparativos-resultados",
        icon: GitCompareArrows,
        permission: "comparativos_resultados:ler",
        recurso: "COMPARATIVOS_RESULTADOS",
      },
      // Os Cenários Analíticos e Sintéticos (11/11/2026, pedido do Adão; antes, na Criação de Cenários), os analíticos acima.
      { title: "Cenários Analíticos", href: "/cenarios/analiticos", icon: Workflow, permission: "cenarios_analiticos_lista:ler", recurso: "CENARIOS_ANALITICOS" },
      { title: "Cenários Sintéticos", href: "/cenarios/sinteticos", icon: Layers, permission: "cenarios_lista:ler", recurso: "CENARIOS_SINTETICOS" },
    ],
  },
  {
    titulo: "Apuração dos Resultados",
    itens: [
      // O Realizado por Obra (03/11/2026, pedido do Adão; antes, Resultados por Obra, em desenvolvimento): os Resultados, com a
      // venda escolhida na lista Venda. A tela Configurações e o Painel de Bordo saíram no mesmo dia (o Painel volta com os
      // Resultados Vendidos e a busca no RM).
      {
        title: "Realizado por Obra",
        href: "/realizado-por-obra/resultados",
        icon: HardHat,
        recurso: "REALIZADO_POR_OBRA",
        telas: [
          { title: "Resultados", href: "/realizado-por-obra/resultados", icon: ListOrdered, permission: "realizado_obra_resultados:ler" },
          // O Painel de Bordo (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: os indicadores da venda,
          // em cards, uma aba por tipo.
          { title: "Painel de Bordo", href: "/realizado-por-obra/painel", icon: LayoutDashboard, permission: "realizado_obra_painel:ler" },
          // As Premissas (07/12/2026, pedido do Adão), depois de Resultados: os Rateios por Linha e os Créditos e Estornos.
          { title: "Premissas", href: "/realizado-por-obra/premissas", icon: SlidersHorizontal, permission: "realizado_obra_premissas:ler" },
        ],
      },
      // Os Resultados Vendidos (em desenvolvimento), logo depois do Realizado por Obra (18/11/2026, pedido do Adão; antes, sozinhos
      // no grupo Criação de Cenários, que saiu do menu).
      { title: "Resultados Vendidos", href: "/resultados-vendidos", icon: HandCoins, emDesenvolvimento: true },
      // O Balanço Patrimonial saiu do menu em 04/11/2026 (pedido do Adão; estava em desenvolvimento).
      // Os Resultados por Linha (26/10/2026) não são um processo: a etapa Linhas do Fechamento Mensal e a aba Linhas dos
      // Resultados Empresariais.
      {
        // Antes, Resultados Realizados (renomeado em 14/10/2026).
        title: "Resultados Empresariais",
        href: "/relatorios/resultados",
        // Ícones de formas diferentes nos processos prontos da Apuração (14/10/2026; antes, documento, calendário e prancheta).
        icon: ChartPie,
        recurso: "RESULTADOS_REALIZADOS",
        telas: [
          { title: "Resultados", href: "/relatorios/resultados", icon: ListOrdered, permission: "relatorio_resultados:ler" },
          // Os Indicadores são uma aba do Painel de Bordo desde 19/10/2026.
          { title: "Painel de Bordo", href: "/relatorios/painel", icon: LayoutDashboard, permission: "relatorio_painel:ler" },
        ],
      },
      // As Contestações de Gastos (27/10/2026, pedido do Adão), logo acima do Fechamento Mensal: a tela Contestações, com as
      // abas Solicitadas (as do usuário) e Recebidas (as dos centros de que ele é o responsável), e a tela Validações.
      {
        title: "Contestações de Gastos",
        href: "/contestacoes-de-gastos/solicitadas",
        icon: MessageSquareWarning,
        recurso: "CONTESTACOES_GASTOS",
        telas: [
          {
            title: "Contestações",
            href: "/contestacoes-de-gastos/solicitadas",
            icon: MessageSquareWarning,
            permission: "contestacoes:ler",
            abas: [
              { title: "Solicitadas", href: "/contestacoes-de-gastos/solicitadas", icon: MessageSquareWarning, permission: "contestacoes.solicitadas:ler" },
              { title: "Recebidas", href: "/contestacoes-de-gastos/recebidas", icon: MessageSquareWarning, permission: "contestacoes.recebidas:ler" },
            ],
          },
          { title: "Validações", href: "/contestacoes-de-gastos/validacoes", icon: ListChecks, permission: "contestacoes_validacoes:ler" },
        ],
      },
      { title: "Fechamento Mensal", href: "/competencias", icon: CalendarCheck, permission: "fechamento:ler", recurso: "FECHAMENTO_MENSAL" },
      // Os Registros dos Indicadores (em desenvolvimento desde 27/10/2026) saíram do menu em 06/11/2026 (pedido do Adão).
      // O Acompanhamento da Operação (18/12/2026, pedido do Adão), acima dos Cadastros da Apuração: as telas Projetos (21/12/2026), Produção e
      // Serviços (os volumes por unidade, Produção: Pistas (Filial) e Montagem) e Comercial (Vendas Efetivadas, Receita Líquida
      // Vendida, Margem de Contribuição Vendida e Demanda Vendida de Matriz, Filial e Montagem), cada aba num card com o gráfico.
      {
        title: "Acompanhamento da Operação",
        href: "/acompanhamento-da-operacao/projetos/liberacao-de-projetos-matriz",
        icon: Activity,
        recurso: "ACOMPANHAMENTO_OPERACAO",
        telas: [
          // A tela Projetos (21/12/2026, pedido do Adão), antes de Produção: a Liberação de Projetos de Matriz, Filial e Total.
          {
            title: "Projetos",
            href: "/acompanhamento-da-operacao/projetos/liberacao-de-projetos-matriz",
            icon: DraftingCompass,
            permission: "acompanhamento_projetos:ler",
            abas: [
              { title: "Liberação de Projetos (Matriz)", href: "/acompanhamento-da-operacao/projetos/liberacao-de-projetos-matriz", icon: DraftingCompass },
              { title: "Liberação de Projetos (Filial)", href: "/acompanhamento-da-operacao/projetos/liberacao-de-projetos-filial", icon: DraftingCompass },
              { title: "Liberação de Projetos (Total)", href: "/acompanhamento-da-operacao/projetos/liberacao-de-projetos-total", icon: DraftingCompass },
            ],
          },
          {
            title: "Produção",
            href: "/acompanhamento-da-operacao/producao/producao-volume-matriz",
            icon: Factory,
            permission: "acompanhamento_producao:ler",
            abas: [
              { title: "Produção: Volume (Matriz)", href: "/acompanhamento-da-operacao/producao/producao-volume-matriz", icon: Factory },
              { title: "Produção: Volume (Filial)", href: "/acompanhamento-da-operacao/producao/producao-volume-filial", icon: Factory },
              { title: "Produção: Volume (Total)", href: "/acompanhamento-da-operacao/producao/producao-volume-total", icon: Factory },
              { title: "Produção: Pistas (Filial)", href: "/acompanhamento-da-operacao/producao/producao-pistas", icon: Factory },
            ],
          },
          {
            title: "Serviços",
            href: "/acompanhamento-da-operacao/servicos/expedicao-matriz",
            icon: Truck,
            permission: "acompanhamento_servicos:ler",
            abas: [
              { title: "Expedição (Matriz)", href: "/acompanhamento-da-operacao/servicos/expedicao-matriz", icon: Truck },
              { title: "Expedição (Filial)", href: "/acompanhamento-da-operacao/servicos/expedicao-filial", icon: Truck },
              { title: "Expedição (Total)", href: "/acompanhamento-da-operacao/servicos/expedicao-total", icon: Truck },
              { title: "Montagem", href: "/acompanhamento-da-operacao/servicos/montagem", icon: Truck },
            ],
          },
          {
            title: "Comercial",
            href: "/acompanhamento-da-operacao/comercial/vendas-efetivadas",
            icon: Handshake,
            permission: "acompanhamento_comercial:ler",
            abas: [
              { title: "Vendas Efetivadas", href: "/acompanhamento-da-operacao/comercial/vendas-efetivadas", icon: Handshake },
              { title: "Receita Líquida Vendida", href: "/acompanhamento-da-operacao/comercial/receita-liquida-vendida", icon: Handshake },
              { title: "Margem de Contribuição Vendida", href: "/acompanhamento-da-operacao/comercial/margem-de-contribuicao-vendida", icon: Handshake },
              { title: "Demanda Vendida (Matriz)", href: "/acompanhamento-da-operacao/comercial/demanda-vendida-matriz", icon: Handshake },
              { title: "Demanda Vendida (Filial)", href: "/acompanhamento-da-operacao/comercial/demanda-vendida-filial", icon: Handshake },
              { title: "Demanda Vendida (Montagem)", href: "/acompanhamento-da-operacao/comercial/demanda-vendida-montagem", icon: Handshake },
            ],
          },
        ],
      },
      // O Acompanhamento dos Gastos (21/12/2026, pedido do Adão), depois do Acompanhamento da Operação: as abas Departamentos e Centros de
      // Custo dos Resultados Empresariais com os gastos do mês buscados no RM toda manhã.
      {
        title: "Acompanhamento dos Gastos",
        href: "/acompanhamento-dos-gastos/departamentos",
        icon: Wallet,
        recurso: "ACOMPANHAMENTO_GASTOS",
        telas: [
          {
            title: "Acompanhamento dos Gastos",
            href: "/acompanhamento-dos-gastos/departamentos",
            icon: Wallet,
            permission: "acompanhamento_gastos:ler",
            abas: [
              { title: "Departamentos", href: "/acompanhamento-dos-gastos/departamentos", icon: Wallet, permission: "acompanhamento_gastos.departamentos:ler" },
              { title: "Centros de Custo", href: "/acompanhamento-dos-gastos/centros-de-custo", icon: Wallet, permission: "acompanhamento_gastos.centros:ler" },
            ],
          },
        ],
      },
      {
        title: "Cadastros da Apuração",
        href: "/cadastros/precos-contrato",
        icon: SlidersHorizontal,
        recurso: "CADASTROS_APURACAO",
        telas: [
          // As Reclassificações (as abas Por Conta e Por Fornecedor, de 13/11/2026) foram para Cadastros Gerais › Contábil em 08/12/2026
          // (pedido do Adão), com os mesmos endereços.
          { title: "Preços do Contrato", href: "/cadastros/precos-contrato", icon: BadgeDollarSign, permission: "cadastro_precos_contrato:ler" },
          { title: "Tipos de Movimento", href: "/cadastros/tipos-movimento", icon: ArrowLeftRight, permission: "cadastro_tipos_movimento:ler" },
          { title: "Tabela de Estacas", href: "/cadastros/tabela-estacas", icon: Columns3, permission: "cadastro_tabela_estacas:ler" },
        ],
      },
    ],
  },
  {
    // Os Processos Auxiliares (11/11/2026, pedido do Adão; antes, Processos Administrativos, de 06/11/2026), entre a Apuração e
    // a Controladoria: a Gestão de Colaboradores e os Cadastros Auxiliares e, em desenvolvimento, o Fluxo de Caixa, a Gestão de
    // Credores, a Gestão da Segurança e a Auditoria de Investimentos. Desde 08/12/2026 (pedido do Adão), a ordem: Fluxo de Caixa,
    // Gestão de Credores, Gestão de Colaboradores, Gestão da Segurança, Auditoria de Investimentos e Cadastros Auxiliares (os
    // Inventários e Cíclicas e a Ociosidade do Maquinário saíram do menu).
    titulo: "Processos Auxiliares",
    itens: [
      { title: "Fluxo de Caixa", href: "/processos-administrativos/fluxo-de-caixa", icon: Wallet, emDesenvolvimento: true },
      { title: "Gestão de Credores", href: "/processos-administrativos/gestao-de-credores", icon: ReceiptText, emDesenvolvimento: true },
      {
        title: "Gestão de Colaboradores",
        // A lista das competências é o início do processo (12/11/2026, pedido do Adão, como no Fechamento Mensal).
        href: "/gestao-de-colaboradores",
        inicio: { href: "/gestao-de-colaboradores", permission: "colaboradores_quadro:ler" },
        icon: UsersRound,
        recurso: "GESTAO_COLABORADORES",
        telas: [
          // O Quadro de Lotação (06/11/2026, etapa 2): as abas Movimentações, Aprovações (o endereço /controle) e Realizado de uma competência
          // (/quadro-de-lotacao/aaaa-mm/<aba>); o endereço sem a competência abre a última aberta (12/11/2026).
          { title: "Quadro de Lotação", href: "/gestao-de-colaboradores/quadro-de-lotacao", icon: Network, permission: "colaboradores_quadro:ler" },
          {
            title: "Painel de Bordo",
            href: "/gestao-de-colaboradores/painel/resultados",
            icon: LayoutDashboard,
            permission: "colaboradores_painel:ler",
            abas: [
              { title: "Resultados", href: "/gestao-de-colaboradores/painel/resultados", icon: LayoutDashboard, permission: "colaboradores_painel.resultados:ler" },
              { title: "Operação", href: "/gestao-de-colaboradores/painel/operacao", icon: LayoutDashboard, permission: "colaboradores_painel.operacao:ler" },
            ],
          },
        ],
      },
      { title: "Gestão da Segurança", href: "/processos-administrativos/gestao-da-seguranca", icon: ShieldPlus, emDesenvolvimento: true },
      { title: "Auditoria de Investimentos", href: "/gestao-do-patrimonio/auditoria-de-investimentos", icon: ShieldCheck, emDesenvolvimento: true },
      // Os Cadastros Auxiliares (12/11/2026, pedido do Adão): os cadastros dos Processos Auxiliares, uma tela por processo —
      // a Gestão de Colaboradores ("Colaboradores" na barra; antes, a tela Cadastros da Gestão de Colaboradores), com uma aba
      // por cadastro. Os endereços continuam os mesmos.
      {
        title: "Cadastros Auxiliares",
        href: "/gestao-de-colaboradores/cadastros/funcoes",
        icon: ClipboardList,
        recurso: "CADASTROS_AUXILIARES",
        telas: [
          {
            title: "Gestão de Colaboradores",
            curto: "Colaboradores",
            href: "/gestao-de-colaboradores/cadastros/funcoes",
            icon: UsersRound,
            permission: "colaboradores_cadastros:ler",
            abas: [
              { title: "Cargos", href: "/gestao-de-colaboradores/cadastros/funcoes", icon: ClipboardList, permission: "colaboradores_cadastros.funcoes:ler" },
              { title: "Movimentações", href: "/gestao-de-colaboradores/cadastros/movimentacoes", icon: ClipboardList, permission: "colaboradores_cadastros.movimentacoes:ler" },
              { title: "Classificações", href: "/gestao-de-colaboradores/cadastros/classificacoes", icon: ClipboardList, permission: "colaboradores_cadastros.classificacoes:ler" },
              {
                title: "Lançamento Inicial",
                href: "/gestao-de-colaboradores/cadastros/lancamento-inicial",
                icon: ClipboardList,
                permission: "colaboradores_cadastros.lancamento_inicial:ler",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    titulo: "Controladoria",
    itens: [
      // Os Arquivos Gerais (05/11/2026, pedido do Adão), o primeiro processo da Controladoria (desde 27/11/2026, pedido do Adão,
      // antes da Central de Conectividade): as telas Treinamentos e Informativos, em que se adicionam, visualizam, baixam e
      // excluem arquivos.
      {
        title: "Arquivos Gerais",
        href: "/arquivos-gerais/treinamentos",
        icon: FolderOpen,
        recurso: "ARQUIVOS_GERAIS",
        telas: [
          { title: "Treinamentos", href: "/arquivos-gerais/treinamentos", icon: GraduationCap, permission: "arquivos_treinamentos:ler" },
          { title: "Informativos", href: "/arquivos-gerais/informativos", icon: Newspaper, permission: "arquivos_informativos:ler" },
        ],
      },
      // A Central de Conectividade (30/10/2026, pedido do Adão: um processo da Controladoria, acima dos Cadastros da
      // Controladoria): a tela APIs, que abre os dados do SIG a outros aplicativos (o endereço continua o mesmo), e, desde
      // 13/11/2026 (pedido do Adão), a tela Acessos, com a aba APIs (antes, a aba Acesso às APIs da tela APIs), e, desde
      // 27/11/2026 (pedido do Adão), a tela Externo, com os sistemas de fora que o SIG lê (a aba Ferramenta de Planejamento).
      {
        title: "Central de Conectividade",
        href: "/central-de-conectividade/biblioteca-de-apis",
        icon: Cable,
        recurso: "CENTRAL_CONECTIVIDADE",
        telas: [
          { title: "APIs", href: "/central-de-conectividade/biblioteca-de-apis", icon: Library, permission: "biblioteca_apis:ler" },
          { title: "Acessos", href: "/central-de-conectividade/acessos", icon: History, permission: "conectividade_acessos:ler" },
          { title: "Externo", href: "/central-de-conectividade/externo", icon: Globe, permission: "conectividade_externo:ler" },
        ],
      },
      {
        title: "Cadastros Gerais",
        // A lista dos Exercícios é o início do processo (14/12/2026, pedido do Adão, como as Competências do Fechamento Mensal): as telas
        // Contábil, Controladoria e Analítico ficam dentro de um exercício (/cadastros/aaaa/<aba>; aqui, as abas sem o ano).
        href: "/cadastros",
        inicio: { href: "/cadastros", permission: "cadastro_exercicios:ler" },
        icon: Database,
        recurso: "CADASTROS_CONTROLADORIA",
        telas: [
          // Três telas com abas (17/10/2026; antes, uma tela por cadastro). Os endereços dos cadastros continuam os mesmos.
          {
            title: "Contábil",
            href: "/cadastros/unidades",
            icon: Landmark,
            permission: "cadastro_contabil:ler",
            abas: [
              { title: "Unidades", href: "/cadastros/unidades", icon: Landmark, permission: "cadastro_contabil.unidades:ler" },
              { title: "Centros de Custo", href: "/cadastros/centros-custo", icon: Building2, permission: "cadastro_contabil.centros_custo:ler" },
              { title: "Contas de Resultado", href: "/cadastros/contas-resultado", icon: Table2, permission: "cadastro_contabil.contas_resultado:ler" },
              // As Reclassificações por Conta e por Fornecedor (08/12/2026, pedido do Adão; antes, as abas da tela Reclassificações dos
              // Cadastros da Apuração), depois das Contas de Resultado; os endereços continuam.
              { title: "Reclassificações por Conta", href: "/cadastros/reclassificacoes", icon: Shuffle, permission: "cadastro_contabil.reclassificacoes_conta:ler" },
              { title: "Reclassificações por Fornecedor", href: "/cadastros/reclassificacoes-fornecedor", icon: Shuffle, permission: "cadastro_contabil.reclassificacoes_fornecedor:ler" },
              // As Reclassificações por Item (12/12/2026, pedido do Adão), depois das por Fornecedor.
              { title: "Reclassificações por Item", href: "/cadastros/reclassificacoes-item", icon: PackageSearch, permission: "cadastro_contabil.reclassificacoes_item:ler" },
              // As Reclassificações por Contestação (14/12/2026, pedido do Adão), depois das por Item: criadas pela ação Criar Reclassificação
              // da tela Validações das Contestações de Gastos.
              { title: "Reclassificações por Contestação", href: "/cadastros/reclassificacoes-contestacao", icon: MessageSquareShare, permission: "cadastro_contabil.reclassificacoes_contestacao:ler" },
            ],
          },
          {
            title: "Controladoria",
            href: "/cadastros/departamentos",
            icon: Rows3,
            permission: "cadastro_controladoria:ler",
            abas: [
              // Os Departamentos (11/11/2026, pedido do Adão), antes das Linhas desde 18/11/2026 (pedido do Adão).
              { title: "Departamentos", href: "/cadastros/departamentos", icon: Boxes, permission: "cadastro_controladoria.departamentos:ler" },
              { title: "Linhas", href: "/cadastros/linhas", icon: Rows3, permission: "cadastro_controladoria.linhas:ler" },
              // Os Produtos do Plannix (17/12/2026, pedido do Adão), depois das Linhas.
              { title: "Produtos", href: "/cadastros/produtos", icon: Package, permission: "cadastro_controladoria.produtos:ler" },
              // As Tarefas (18/12/2026, pedido do Adão: a Correspondência Tarefa × Linha, antes um modal da aba Linhas), depois de Produtos.
              { title: "Tarefas", href: "/cadastros/tarefas", icon: ListChecks, permission: "cadastro_controladoria.tarefas:ler" },
              { title: "Estrutura da DRE", href: "/cadastros/estrutura-dre", icon: ListTree, permission: "cadastro_controladoria.estrutura_dre:ler" },
              { title: "Regras de Rateio", href: "/cadastros/regras-rateio", icon: Percent, permission: "cadastro_controladoria.regras_rateio:ler" },
              // Os Rateios sem Tarefa (02/12/2026, pedido do Adão), depois das Regras de Rateio.
              { title: "Rateios sem Tarefa", href: "/cadastros/rateios-sem-tarefa", icon: Split, permission: "cadastro_controladoria.rateios_sem_tarefa:ler" },
              // As Redistribuições de Gastos (13/11/2026, pedido do Adão), depois das Regras de Rateio.
              { title: "Redistribuições de Gastos", href: "/cadastros/redistribuicoes-gastos", icon: GitFork, permission: "cadastro_controladoria.redistribuicoes:ler" },
            ],
          },
          {
            title: "Analítico",
            href: "/cadastros/indicadores-resultados",
            icon: Gauge,
            permission: "cadastro_analitico:ler",
            // Uma aba por tipo de indicador (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), no lugar de Painel de Bordo e
            // Indicadores.
            abas: [
              { title: "Resultados", href: "/cadastros/indicadores-resultados", icon: Gauge, permission: "cadastro_analitico.resultados:ler" },
              // A Operação antes da Performance (17/12/2026, pedido do Adão), como nas abas dos Painéis de Bordo.
              { title: "Operação", href: "/cadastros/indicadores-operacao", icon: Gauge, permission: "cadastro_analitico.operacao:ler" },
              { title: "Performance", href: "/cadastros/indicadores-performance", icon: Gauge, permission: "cadastro_analitico.performance:ler" },
              { title: "Eficiência", href: "/cadastros/indicadores-eficiencia", icon: Gauge, permission: "cadastro_analitico.eficiencia:ler" },
              { title: "Precificação", href: "/cadastros/indicadores-precificacao", icon: Gauge, permission: "cadastro_analitico.precificacao:ler" },
            ],
          },
        ],
      },
      {
        title: "Controle de Usuários",
        // Os Perfis antes dos Usuários (27/10/2026): o grupo abre nos Perfis.
        href: "/perfis",
        icon: UserCog,
        recurso: "CONTROLE_USUARIOS",
        telas: [
          { title: "Perfis", href: "/perfis", icon: KeyRound, permission: "perfis:ler" },
          { title: "Usuários", href: "/usuarios", icon: Users, permission: "usuarios:ler" },
          { title: "Auditoria", href: "/auditoria", icon: History, permission: "auditoria:ler" },
        ],
      },
    ],
  },
];

// O endereço de um exercício dos Cadastros Gerais (/cadastros/aaaa/<aba>, 14/12/2026) vale como o da aba sem o ano, o da configuração.
const naTela = (pathname: string, href: string) => {
  const p = semOExercicio(pathname);
  return p === href || p.startsWith(`${href}/`);
};
/** A tela aberta: a do endereço ou, numa tela com abas, a de uma das abas. */
const naTelaOuAba = (pathname: string, t: NavItem) => (t.abas ? t.abas.some((a) => naTela(pathname, a.href)) : naTela(pathname, t.href));

/** A tela com as abas que o perfil alcança (abre na primeira); sem nenhuma, a tela some. */
function telaPermitida(t: NavItem, pode: (p: string) => boolean): NavItem | null {
  if (t.permission && !pode(t.permission)) return null;
  if (!t.abas) return t;
  const abas = t.abas.filter((a) => !a.permission || pode(a.permission));
  return abas.length ? { ...t, href: abas[0].href, abas } : null;
}

/**
 * O processo do menu lateral pela tela inicial dele (18/12/2026: o botão preto no início do caminho da barra do topo): o nome, como no
 * menu, e o endereço.
 */
export function processoDoMenu(href: string): { nome: string; href: string } {
  for (const g of navGrupos) for (const i of g.itens) if (i.href === href || i.inicio?.href === href) return { nome: i.title, href };
  return { nome: "", href };
}

/**
 * O item do menu com as telas que o perfil alcança: um grupo de telas abre na
 * primeira delas e some quando nenhuma é alcançada. Null: o item não aparece.
 */
export function itemPermitido(item: NavItem, pode: (p: string) => boolean): NavItem | null {
  if (!item.telas) return !item.permission || pode(item.permission) ? item : null;
  const telas = item.telas.map((t) => telaPermitida(t, pode)).filter((t): t is NavItem => t !== null);
  // Com a tela inicial (12/11/2026), o processo abre nela; sem a permissão dela, na primeira tela.
  const inicio = item.inicio && pode(item.inicio.permission) ? item.inicio.href : null;
  return telas.length > 0 ? { ...item, href: inicio ?? telas[0].href, telas } : null;
}

/**
 * O grupo de telas da tela aberta, com a tela (e a aba, nas telas com abas): a barra no topo e o caminho usam os três. Na
 * tela inicial do processo (12/11/2026), a tela é nula: sem a barra das telas (como na lista do Fechamento Mensal), e o caminho só com o processo.
 */
export function grupoDaTela(pathname: string): { grupo: NavItem; tela: NavItem | null; aba: NavItem | null } | null {
  for (const g of navGrupos) {
    for (const item of g.itens) {
      const tela = item.telas?.find((t) => naTelaOuAba(pathname, t));
      if (tela) return { grupo: item, tela, aba: tela.abas?.find((a) => naTela(pathname, a.href)) ?? null };
      if (item.inicio && pathname === item.inicio.href) return { grupo: item, tela: null, aba: null };
    }
  }
  return null;
}

/** As abas da tela aberta que o perfil alcança (17/10/2026), com a aberta; null fora das telas com abas. */
export function abasDaTela(pathname: string, pode: (p: string) => boolean): { titulo: string; abas: NavItem[]; ativa: string } | null {
  const doGrupo = grupoDaTela(pathname);
  if (!doGrupo?.tela?.abas || !doGrupo.aba) return null;
  // Dentro de um exercício dos Cadastros Gerais (14/12/2026), as abas levam o ano dele.
  const ano = exercicioDaRota(pathname);
  return {
    titulo: doGrupo.tela.title,
    abas: doGrupo.tela.abas.filter((a) => !a.permission || pode(a.permission)).map((a) => ({ ...a, href: comOExercicio(a.href, ano) })),
    ativa: comOExercicio(doGrupo.aba.href, ano),
  };
}

/** O item do menu aceso: o da tela, ou o grupo de telas que a contém. */
export function itemAtivo(pathname: string, item: NavItem): boolean {
  return item.telas ? item.telas.some((t) => naTelaOuAba(pathname, t)) || pathname === item.inicio?.href : naTela(pathname, item.href);
}

/**
 * Permissão de cada tela (Passo 22; por grupo do menu desde 11/10/2026; por tela desde 14/10/2026). O menu esconde o que o usuário não
 * alcança, e o layout recusa a tela aberta pela URL; a segurança de fato é a do backend, que recusa os dados.
 * As etapas do mês seguem as permissões que o backend deriva do Fechamento Mensal e dos recortes do perfil.
 * A primeira regra que casar vale.
 */
const PERMISSAO_DA_TELA: Array<[RegExp, string]> = [
  // As Reclassificações por Conta e por Fornecedor (08/12/2026): abas da tela Contábil dos Cadastros Gerais.
  [/^\/cadastros\/reclassificacoes(\/|$)/, "cadastro_contabil.reclassificacoes_conta:ler"],
  [/^\/cadastros\/reclassificacoes-fornecedor(\/|$)/, "cadastro_contabil.reclassificacoes_fornecedor:ler"],
  [/^\/cadastros\/reclassificacoes-item(\/|$)/, "cadastro_contabil.reclassificacoes_item:ler"],
  [/^\/cadastros\/reclassificacoes-contestacao(\/|$)/, "cadastro_contabil.reclassificacoes_contestacao:ler"],
  [/^\/cadastros\/precos-contrato(\/|$)/, "cadastro_precos_contrato:ler"],
  [/^\/cadastros\/tipos-movimento(\/|$)/, "cadastro_tipos_movimento:ler"],
  [/^\/cadastros\/tabela-estacas(\/|$)/, "cadastro_tabela_estacas:ler"],
  [/^\/cadastros\/unidades(\/|$)/, "cadastro_contabil.unidades:ler"],
  [/^\/cadastros\/linhas(\/|$)/, "cadastro_controladoria.linhas:ler"],
  [/^\/cadastros\/produtos(\/|$)/, "cadastro_controladoria.produtos:ler"],
  [/^\/cadastros\/tarefas(\/|$)/, "cadastro_controladoria.tarefas:ler"],
  [/^\/cadastros\/centros-custo(\/|$)/, "cadastro_contabil.centros_custo:ler"],
  [/^\/cadastros\/contas-resultado(\/|$)/, "cadastro_contabil.contas_resultado:ler"],
  // Os Indicadores por tipo (07/12/2026, a Reformulação dos Indicadores); os endereços antigos levam à aba Resultados.
  [/^\/cadastros\/indicadores-(resultados|performance|eficiencia|operacao|precificacao)(\/|$)/, "cadastro_analitico.$1:ler"],
  [/^\/cadastros\/(estrutura-indicadores|painel-bordo)(\/|$)/, "cadastro_analitico:ler"],
  [/^\/cadastros\/regras-rateio(\/|$)/, "cadastro_controladoria.regras_rateio:ler"],
  [/^\/cadastros\/redistribuicoes-gastos(\/|$)/, "cadastro_controladoria.redistribuicoes:ler"],
  [/^\/cadastros\/rateios-sem-tarefa(\/|$)/, "cadastro_controladoria.rateios_sem_tarefa:ler"],
  [/^\/cadastros\/departamentos(\/|$)/, "cadastro_controladoria.departamentos:ler"],
  [/^\/cadastros\/estrutura-dre(\/|$)/, "cadastro_controladoria.estrutura_dre:ler"],
  // A lista dos Exercícios (14/12/2026), o início dos Cadastros Gerais.
  [/^\/cadastros\/?$/, "cadastro_exercicios:ler"],
  [/^\/cadastros(\/|$)/, "cadastros_controladoria:ler"],
  [/^\/usuarios(\/|$)/, "usuarios:ler"],
  [/^\/perfis(\/|$)/, "perfis:ler"],
  // As Contestações de Gastos (30/10/2026): cada aba com a permissão dela (as Novidades das telas também a usam).
  [/^\/contestacoes-de-gastos\/solicitadas(\/|$)/, "contestacoes.solicitadas:ler"],
  [/^\/contestacoes-de-gastos\/recebidas(\/|$)/, "contestacoes.recebidas:ler"],
  [/^\/contestacoes-de-gastos\/validacoes(\/|$)/, "contestacoes_validacoes:ler"],
  [/^\/auditoria(\/|$)/, "auditoria:ler"],
  [/^\/divergencias(\/|$)/, "divergencia:ler"],
  [/^\/analises-gerenciais\/relatorios-executivos(\/|$)/, "relatorios_executivos:ler"],
  [/^\/analises-gerenciais\/paineis-de-bordo(\/|$)/, "paineis_de_bordo:ler"],
  [/^\/analises-gerenciais\/comparativos-resultados(\/|$)/, "comparativos_resultados:ler"],
  [/^\/central-de-conectividade\/biblioteca-de-apis(\/|$)/, "biblioteca_apis:ler"],
  [/^\/central-de-conectividade\/acessos(\/|$)/, "conectividade_acessos:ler"],
  [/^\/central-de-conectividade\/externo(\/|$)/, "conectividade_externo:ler"],
  // A Gestão de Colaboradores (06/11/2026): a lista das competências (12/11/2026, o início do processo) e as abas da tela
  // Gestão de Colaboradores dos Cadastros Auxiliares (antes, a tela Cadastros).
  [/^\/gestao-de-colaboradores$/, "colaboradores_quadro:ler"],
  [/^\/gestao-de-colaboradores\/cadastros\/funcoes(\/|$)/, "colaboradores_cadastros.funcoes:ler"],
  [/^\/gestao-de-colaboradores\/cadastros\/movimentacoes(\/|$)/, "colaboradores_cadastros.movimentacoes:ler"],
  [/^\/gestao-de-colaboradores\/cadastros\/classificacoes(\/|$)/, "colaboradores_cadastros.classificacoes:ler"],
  [/^\/gestao-de-colaboradores\/cadastros\/lancamento-inicial(\/|$)/, "colaboradores_cadastros.lancamento_inicial:ler"],
  // O Quadro de Lotação (etapa 2): as abas de uma competência e a lista; o Painel de Bordo.
  [/^\/gestao-de-colaboradores\/quadro-de-lotacao\/[^/]+\/movimentacoes/, "colaboradores_quadro.movimentacoes:ler"],
  [/^\/gestao-de-colaboradores\/quadro-de-lotacao\/[^/]+\/controle/, "colaboradores_quadro.controle:ler"],
  [/^\/gestao-de-colaboradores\/quadro-de-lotacao\/[^/]+\/realizado/, "colaboradores_quadro.realizado:ler"],
  [/^\/gestao-de-colaboradores\/quadro-de-lotacao\/[^/]+\/jornada/, "colaboradores_quadro.jornada:ler"],
  [/^\/gestao-de-colaboradores\/quadro-de-lotacao(\/|$)/, "colaboradores_quadro:ler"],
  [/^\/gestao-de-colaboradores\/painel\/resultados(\/|$)/, "colaboradores_painel.resultados:ler"],
  [/^\/gestao-de-colaboradores\/painel\/operacao(\/|$)/, "colaboradores_painel.operacao:ler"],
  // Os Arquivos Gerais (05/11/2026).
  [/^\/arquivos-gerais\/treinamentos(\/|$)/, "arquivos_treinamentos:ler"],
  [/^\/arquivos-gerais\/informativos(\/|$)/, "arquivos_informativos:ler"],
  // O Acompanhamento da Operação (18/12/2026): cada tela com a permissão dela (as abas valem com a tela).
  [/^\/acompanhamento-da-operacao\/projetos(\/|$)/, "acompanhamento_projetos:ler"],
  [/^\/acompanhamento-da-operacao\/producao(\/|$)/, "acompanhamento_producao:ler"],
  [/^\/acompanhamento-da-operacao\/servicos(\/|$)/, "acompanhamento_servicos:ler"],
  [/^\/acompanhamento-da-operacao\/comercial(\/|$)/, "acompanhamento_comercial:ler"],
  // O Acompanhamento dos Gastos (21/12/2026): cada aba com a permissão dela.
  [/^\/acompanhamento-dos-gastos\/departamentos(\/|$)/, "acompanhamento_gastos.departamentos:ler"],
  [/^\/acompanhamento-dos-gastos\/centros-de-custo(\/|$)/, "acompanhamento_gastos.centros:ler"],
  // O Realizado por Obra (03/11/2026): a tela Resultados.
  [/^\/realizado-por-obra\/resultados(\/|$)/, "realizado_obra_resultados:ler"],
  [/^\/realizado-por-obra\/premissas(\/|$)/, "realizado_obra_premissas:ler"],
  [/^\/realizado-por-obra\/painel(\/|$)/, "realizado_obra_painel:ler"],
  [/^\/relatorios\/resultados(\/|$)/, "relatorio_resultados:ler"],
  // A antiga tela Indicadores leva à aba Indicadores do Painel de Bordo (19/10/2026).
  [/^\/relatorios\/indicadores(\/|$)/, "relatorio_painel:ler"],
  [/^\/relatorios\/painel(\/|$)/, "relatorio_painel:ler"],
  [/^\/relatorios(\/|$)/, "resultados:ler"],
  // As telas de um cenário: a de cada uma (cenarios_resultados, cenarios_analiticos_premissas…); a lista, a dela.
  ...(["cenarios_analiticos", "cenarios"] as const).flatMap((base): Array<[RegExp, string]> => {
    const pasta = base === "cenarios" ? "sinteticos" : "analiticos";
    return [
      // A antiga tela Indicadores leva à aba Indicadores do Painel de Bordo (19/10/2026).
      [new RegExp(`^/cenarios/${pasta}/[^/]+/indicadores`), `${base}_painel:ler`],
      [new RegExp(`^/cenarios/${pasta}/[^/]+/(configuracoes|premissas|resultados|painel|reajustes)`), `${base}_$1:ler`],
      [new RegExp(`^/cenarios/${pasta}/?$`), `${base}_lista:ler`],
      [new RegExp(`^/cenarios/${pasta}(/|$)`), `${base}:ler`],
    ];
  }),
  [/^\/cenarios(\/|$)/, "cenarios:ler"],
  [/^\/competencias\/[^/]+\/divergencias/, "divergencia:ler"],
  [/^\/competencias\/[^/]+\/importar/, "importacao:ler"],
  [/^\/competencias\/[^/]+\/classificacao/, "classificacao:ler"],
  // As abas dos Lançamentos (27/10/2026).
  [/^\/competencias\/[^/]+\/lancamentos-manuais/, "lancamentos_manuais.controladoria:ler"],
  [/^\/competencias\/[^/]+\/lancamentos-contestacoes/, "lancamentos_manuais.contestacoes:ler"],
  [/^\/competencias\/[^/]+\/listas/, "listas_operacionais:ler"],
  // As abas da tela Prévias (27/10/2026). O Painel de Bordo do mês (07/12/2026; antes, a tela Totais): a tela; as abas, nele. Os
  // endereços antigos dos Rateios, das Linhas e dos Indicadores levam às telas novas (Resultados e Painel de Bordo).
  [/^\/competencias\/[^/]+\/receita-previa/, "previas.receita:ler"],
  [/^\/competencias\/[^/]+\/painel/, "totais:ler"],
  [/^\/competencias\/[^/]+\/rateios/, "dre:ler"],
  [/^\/competencias\/[^/]+\/estoque/, "previas.estoque:ler"],
  [/^\/competencias\/[^/]+\/dre/, "dre:ler"],
  [/^\/competencias\/[^/]+\/linhas/, "dre:ler"],
  [/^\/competencias\/[^/]+\/indicadores/, "totais:ler"],
  [/^\/competencias(\/|$)/, "fechamento:ler"],
];

export function permissaoDaTela(pathnameDaTela: string): string | null {
  // Dentro de um exercício dos Cadastros Gerais (14/12/2026), a permissão da aba (o endereço sem o ano).
  const pathname = semOExercicio(pathnameDaTela);
  const regra = PERMISSAO_DA_TELA.find(([r]) => r.test(pathname));
  // As das telas dos cenários levam o nome da tela no lugar de $1.
  return regra ? regra[1].replace("$1", regra[0].exec(pathname)?.[1] ?? "") : null;
}

/** A primeira tela do menu que o perfil alcança: o início de quem não tem o Fechamento Mensal. */
export function primeiraTelaPermitida(pode: (p: string) => boolean): string | null {
  for (const g of navGrupos) {
    for (const item of g.itens) {
      // As telas em desenvolvimento (Demonstrativos Financeiros…) não são início de ninguém (17/10/2026).
      if (item.emDesenvolvimento) continue;
      const permitido = itemPermitido(item, pode);
      if (permitido) return permitido.href;
    }
  }
  return null;
}

/** "unidades", "editar" → "cadastro_contabil.unidades:editar": a permissão da tela (ou da aba) de um cadastro (14/10/2026; antes, do grupo). */
export function permissaoDoCadastro(entidade: string, acao: "ler" | "editar"): string {
  const tela = permissaoDaTela(`/cadastros/${entidade}`) ?? "cadastros_controladoria:ler";
  return tela.replace(/:ler$/, `:${acao}`);
}

export const pageTitles: Record<string, string> = {
  "/competencias": "Fechamento Mensal",
  "/cadastros/centros-custo": "Centros de Custo",
  "/cadastros/contas-resultado": "Contas de Resultado",
  "/cadastros/estrutura-dre": "Estrutura da DRE",
  "/cadastros/reclassificacoes": "Reclassificações por Conta",
  "/cadastros/reclassificacoes-fornecedor": "Reclassificações por Fornecedor",
  "/cadastros/reclassificacoes-item": "Reclassificações por Item",
  "/cadastros/reclassificacoes-contestacao": "Reclassificações por Contestação",
  "/cadastros/precos-contrato": "Preços do Contrato",
  "/cadastros/unidades": "Unidades de Negócio",
  "/cadastros/linhas": "Linhas",
  "/cadastros/produtos": "Produtos",
  "/cadastros/tarefas": "Tarefas",
  "/cadastros/indicadores-resultados": "Indicadores de Resultados",
  "/cadastros/indicadores-performance": "Indicadores de Performance",
  "/cadastros/indicadores-eficiencia": "Indicadores de Eficiência",
  "/cadastros/indicadores-operacao": "Indicadores de Operação",
  "/cadastros/indicadores-precificacao": "Indicadores de Precificação",
  "/cadastros/regras-rateio": "Regras de Rateio",
  "/cadastros/rateios-sem-tarefa": "Rateios sem Tarefa",
  "/cadastros/redistribuicoes-gastos": "Redistribuições de Gastos",
  "/cadastros/departamentos": "Departamentos",
  "/cadastros/tipos-movimento": "Tipos de Movimento",
  "/cadastros/tabela-estacas": "Tabela de Estacas",
  "/usuarios": "Usuários",
  "/perfis": "Perfis de Usuário",
  "/auditoria": "Auditoria",
  "/divergencias": "Divergências",
  "/relatorios/resultados": "Resultados",
  "/relatorios/painel": "Painel de Bordo",
  "/cenarios/sinteticos": "Cenários Sintéticos",
  "/cenarios/analiticos": "Cenários Analíticos",
  "/central-de-conectividade/biblioteca-de-apis": "APIs",
  "/central-de-conectividade/acessos": "Acessos",
  "/central-de-conectividade/externo": "Externo",
};

/** Uma parte do caminho no topo da tela; sem href, é a tela atual. */
export type Migalha = { rotulo: string; href?: string };

/**
 * O caminho no topo (G2 do levantamento de layout): "Fechamento Mensal › 08/2026 ›
 * Classificação" nas telas do mês; "Grupo de telas › Tela" nas demais.
 */
export function migalhas(pathname: string, rotuloDaEtapa: (chave: string) => string[] | null, rotuloDoRelatorio?: string | null): Migalha[] {
  const mes = pathname.match(/^\/competencias\/(\d{4})-(\d{2})(?:\/([^/]+))?/);
  if (mes) {
    // Nas etapas com abas (Totais e Prévias, 27/10/2026), a etapa e a aba: "08/2026 › Totais › Rateios".
    const etapa = mes[3] ? (rotuloDaEtapa(mes[3]) ?? [getPageTitle(pathname)]) : [];
    return [{ rotulo: "Fechamento Mensal", href: "/competencias" }, { rotulo: `${mes[2]}/${mes[1]}` }, ...etapa.map((rotulo) => ({ rotulo }))];
  }
  // As telas de um cenário: "Cenários Sintéticos › Resultados" (ou "Cenários Analíticos › Resultados", 13/10/2026).
  const cenario = pathname.match(/^\/cenarios\/(sinteticos|analiticos)\/[^/]+\/([^/]+)/);
  if (cenario) {
    const tela = cenario[2] === "premissas" ? "Premissas" : cenario[2] === "indicadores" ? "Indicadores" : cenario[2] === "configuracoes" ? "Configurações" : cenario[2] === "reajustes" ? (cenario[1] === "analiticos" ? "Histórico" : "Reajustes") : cenario[2] === "painel" ? "Painel de Bordo" : "Resultados";
    const lista = cenario[1] === "analiticos" ? "Cenários Analíticos" : "Cenários Sintéticos";
    return [{ rotulo: lista, href: `/cenarios/${cenario[1]}` }, { rotulo: tela }];
  }
  // Um relatório executivo (16/10/2026): "Relatórios Executivos › Agosto/2026"; o mês vem do relatório (`rotuloDoRelatorio`).
  if (/^\/analises-gerenciais\/relatorios-executivos\/[^/]+/.test(pathname)) {
    return [{ rotulo: "Relatórios Executivos", href: "/analises-gerenciais/relatorios-executivos" }, { rotulo: rotuloDoRelatorio ?? "Relatório" }];
  }
  // Um painel de bordo (31/10/2026): "Painéis e Apresentações › Produção da Matriz"; o nome vem do painel (`rotuloDoRelatorio`).
  if (/^\/analises-gerenciais\/paineis-de-bordo\/[^/]+/.test(pathname)) {
    return [{ rotulo: "Painéis e Apresentações", href: "/analises-gerenciais/paineis-de-bordo" }, { rotulo: rotuloDoRelatorio ?? "Painel" }];
  }
  // As telas de um comparativo (08/12/2026), como as de um cenário: "Comparativos de Resultados › Painel de Bordo" (o nome fica na barra).
  const comparativo = pathname.match(/^\/analises-gerenciais\/comparativos-resultados\/[^/]+(?:\/([^/]+))?/);
  if (comparativo) {
    const tela = comparativo[1] === "painel" ? "Painel de Bordo" : "Resultados";
    return [{ rotulo: "Comparativos de Resultados", href: "/analises-gerenciais/comparativos-resultados" }, { rotulo: tela }];
  }
  // Uma competência do Quadro de Lotação (06/11/2026; 12/11/2026, como no Fechamento Mensal: o processo leva à lista das
  // competências): "Gestão de Colaboradores › 11/2026 › Quadro de Lotação › Movimentações".
  const quadro = pathname.match(/^\/gestao-de-colaboradores\/quadro-de-lotacao\/(\d{4})-(\d{2})\/([^/]+)/);
  if (quadro) {
    const aba = { movimentacoes: "Movimentações", controle: "Aprovações", realizado: "Realizado", jornada: "Jornada" }[quadro[3]] ?? quadro[3];
    return [{ rotulo: "Gestão de Colaboradores", href: "/gestao-de-colaboradores" }, { rotulo: `${quadro[2]}/${quadro[1]}` }, { rotulo: "Quadro de Lotação" }, { rotulo: aba }];
  }
  const doGrupo = grupoDaTela(pathname);
  // Um exercício dos Cadastros Gerais (14/12/2026), como uma competência: "Cadastros Gerais › 2026 › Contábil › Unidades".
  const exercicio = exercicioDaRota(pathname);
  if (exercicio !== null && doGrupo?.tela)
    return [{ rotulo: doGrupo.grupo.title, href: "/cadastros" }, { rotulo: String(exercicio) }, { rotulo: doGrupo.tela.title }, ...(doGrupo.aba ? [{ rotulo: doGrupo.aba.title }] : [])];
  // A tela inicial do processo (12/11/2026): só o nome dele.
  if (doGrupo && !doGrupo.tela) return [{ rotulo: doGrupo.grupo.title }];
  if (doGrupo?.tela)
    return [{ rotulo: doGrupo.grupo.title, href: doGrupo.grupo.inicio?.href ?? doGrupo.grupo.href }, { rotulo: doGrupo.tela.title }, ...(doGrupo.aba ? [{ rotulo: doGrupo.aba.title }] : [])];
  return [{ rotulo: getPageTitle(pathname) }];
}

export function getPageTitle(pathnameDaTela: string): string {
  const pathname = semOExercicio(pathnameDaTela);
  if (pathname === "/cadastros") return "Exercícios";
  if (pageTitles[pathname]) return pageTitles[pathname];

  const match = Object.entries(pageTitles).find(([path]) => pathname.startsWith(`${path}/`));
  if (match) return match[1];
  // Os processos do menu sem título próprio (como os em desenvolvimento, 14/10/2026): o nome no menu.
  return navGrupos.flatMap((g) => g.itens).find((i) => naTela(pathname, i.href))?.title ?? "Área restrita";
}
