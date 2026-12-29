import type { AcaoPermissao, RecursoSistema } from "../../generated/prisma/enums.js";

/**
 * O catálogo das telas e das abas de cada grupo do menu lateral (14/10/2026): a matriz de permissões dos perfis é por
 * tela e por aba de conteúdo (Ler ou Editar), e não mais por grupo. O código da tela é a "área" que as rotas verificam
 * (`codigo:ler`, `codigo:editar`); o de uma aba, `tela.aba`. Ficam de fora as abas que só filtram a mesma lista
 * (Todos/Pendências da Classificação, Em Vigor/Histórico das Importações), as das Listas (que seguem o recorte por setor) e as de dentro dos modais.
 *
 * O grupo também dá uma área só de leitura (`cenarios:ler`, `resultados:ler`, `fechamento:ler`…), para o que é comum
 * às telas dele (a lista do menu, o cenário aberto na barra): vale quando o perfil lê alguma tela do grupo.
 */

export type AbaDoCatalogo = { codigo: string; nome: string };
/**
 * `abasPelaTela` (02/12/2026, pedido do Adão: os Resultados Empresariais): todas as abas da tela valem com a leitura (ou a edição) dela,
 * sem a marcação de cada uma nos Perfis, e nenhum recorte tira uma aba; o recorte do usuário vale nos extratos das movimentações.
 */
export type TelaDoCatalogo = { codigo: string; nome: string; abas?: AbaDoCatalogo[]; abasPelaTela?: boolean };
/**
 * O código de um processo do catálogo: um recurso do banco ou, desde 12/11/2026 (pedido do Adão), um dos processos das
 * Análises Gerenciais — os Relatórios Executivos e os Painéis e Apresentações, antes telas do recurso ANALISES_GERENCIAIS
 * (um grupo do menu, e não um processo). O código só identifica o processo na matriz dos Perfis e no menu; as permissões
 * gravadas são as das telas (`relatorios_executivos`, `paineis_de_bordo`), que não mudaram. Também os Cadastros Auxiliares
 * (12/11/2026, pedido do Adão): a tela dos cadastros da Gestão de Colaboradores (`colaboradores_cadastros`, antes no processo
 * Gestão de Colaboradores), agora "Gestão de Colaboradores".
 */
export type ProcessoDoCatalogo =
  | RecursoSistema
  | "RELATORIOS_EXECUTIVOS"
  | "PAINEIS_DE_BORDO"
  | "COMPARATIVOS_RESULTADOS"
  | "CADASTROS_AUXILIARES"
  // O Acompanhamento da Operação (18/12/2026): um processo só do catálogo, como os Comparativos de Resultados.
  | "ACOMPANHAMENTO_OPERACAO"
  // O Acompanhamento dos Gastos (21/12/2026): também.
  | "ACOMPANHAMENTO_GASTOS";
export type GrupoDoCatalogo = { recurso: ProcessoDoCatalogo; nome: string; area: string; telas: TelaDoCatalogo[] };

const UNIDADES: AbaDoCatalogo[] = [
  { codigo: "consolidado", nome: "Consolidado" },
  { codigo: "matriz", nome: "Matriz" },
  { codigo: "filial", nome: "Filial" },
  { codigo: "servicos", nome: "Serviços" },
  { codigo: "despesas", nome: "Despesas" },
  // O Extra-Operacional (27/11/2026, o teste da separação; a unidade 6), depois de Despesas: os perfis com a aba Despesas e Extra
  // herdaram as duas (migração 20261127100000). O código não é "extra", que é a aba Extra-Operacional das Premissas.
  { codigo: "extra_operacional", nome: "Extra-Operacional" },
  { codigo: "rn", nome: "RN" },
  // A Leben (27/11/2026, pedido do Adão; a unidade 7), depois do RN: uma cópia dele, com os lançamentos manuais do balde LEBEN; os
  // perfis com a aba RN a herdaram, com a mesma ação (migração 20261127210000).
  { codigo: "leben", nome: "Leben" },
];
const CENTROS: AbaDoCatalogo = { codigo: "centros", nome: "Centros de Custo" };
/**
 * A aba Custos Operacionais do Painel de Bordo (26/11/2026, pedido do Adão; de início, na tela Resultados, logo depois das
 * unidades), em Resultados Empresariais e nos cenários (sintéticos e analíticos). Em 02/12/2026 (pedido do Adão), saiu de Resultados
 * e foi para o Painel de Bordo, depois de Indicadores: os perfis que a liam em Resultados a leem no Painel de Bordo, com a tela
 * Painel de Bordo lida, e a chave dela em Resultados saiu (migração 20261202204500).
 */
// Desde 07/12/2026 (a Reformulação dos Indicadores), os Custos Operacionais são os indicadores do tipo Precificação: a aba saiu dos
// Painéis de Bordo (migração 20261208090000).
/** A aba de uma visão da DRE (0 Consolidado, 1 a 7 as unidades). */
export const ABA_DA_VISAO = ["consolidado", "matriz", "filial", "servicos", "despesas", "rn", "extra_operacional", "leben"] as const;
/**
 * As abas dos tipos de indicador (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), nos Painéis de Bordo e em Cadastros
 * Gerais / Analítico: Resultados, Performance, Eficiência, Operação e Precificação. Resultados e Performance são as chaves de antes
 * (os itens do antigo cadastro do Painel de Bordo).
 */
export const TIPOS_DE_INDICADOR: AbaDoCatalogo[] = [
  { codigo: "resultados", nome: "Resultados" },
  { codigo: "performance", nome: "Performance" },
  { codigo: "eficiencia", nome: "Eficiência" },
  { codigo: "operacao", nome: "Operação" },
  { codigo: "precificacao", nome: "Precificação" },
];
/** As abas dos Painéis de Bordo (07/12/2026): Variações e uma por tipo de indicador. */
const PAINEL: AbaDoCatalogo[] = [{ codigo: "variacoes", nome: "Variações" }, ...TIPOS_DE_INDICADOR];
/**
 * A aba Receitas por Obra (28/12/2026, pedido do Adão), a última da tela Resultados de Resultados Empresariais e do Fechamento Mensal: as obras
 * com movimento no mês e a receita líquida de cada natureza (de início, nos Painéis de Bordo; migrações 20261228180000 e 20261228190000).
 */
const RECEITAS_POR_OBRA: AbaDoCatalogo = { codigo: "receitas_obras", nome: "Receitas por Obra" };

/** As telas de um cenário (sintético ou analítico), com o prefixo da área do tipo. */
function telasDoCenario(base: string, analitico: boolean): TelaDoCatalogo[] {
  return [
    { codigo: `${base}_lista`, nome: "Lista de Cenários" },
    {
      codigo: `${base}_configuracoes`,
      nome: "Configurações",
      abas: [
        { codigo: "cenario", nome: "Cenário" },
        { codigo: "referencia", nome: "Referência" },
        // As cópias dos cadastros dos analíticos (20/11/2026, Cadastros por cenário), depois da Referência; os perfis com a aba
        // Referência as herdaram, com a mesma ação (as migrações 20261120100000 e 20261120150000).
        ...(analitico
          ? [
              { codigo: "unidades", nome: "Unidades" },
              { codigo: "departamentos", nome: "Departamentos" },
              { codigo: "centros_custo", nome: "Centros de Custo" },
              // Os Benefícios Padrão (21/11/2026): os perfis com a aba Centros de Custo a herdaram (migração 20261121200000).
              { codigo: "beneficios", nome: "Benefícios Padrão" },
              // A cópia das Regras de Rateio (21/11/2026): os perfis com a aba Centros de Custo a herdaram (migração 20261121170000).
              { codigo: "regras_rateio", nome: "Regras de Rateio" },
              { codigo: "redistribuicoes", nome: "Redistribuições de Gastos" },
              // As Linhas da DRE (28/12/2026, pedido do Adão): as contas que todos editam nas Premissas; os perfis com a aba Cenário a
              // herdaram, com a mesma ação (migração 20261228200000).
              { codigo: "linhas_dre", nome: "Linhas da DRE" },
            ]
          : []),
        // Nos analíticos (21/11/2026, pedido do Adão), a aba Comparativo e Reajustes junta três quadros, cada um com a sua permissão:
        // o Cenário Comparado (comparativo), os Índices de Comparação (indices; antes, de Referência) e os Índices de Reajuste
        // (reajustes; antes, a aba Reajustes, de 12/11/2026).
        ...(analitico ? [{ codigo: "indices", nome: "Comparativo e Reajustes · Índices de Comparação" }] : []),
        { codigo: "comparativo", nome: analitico ? "Comparativo e Reajustes · Cenário Comparado" : "Comparativo" },
        ...(analitico ? [{ codigo: "reajustes", nome: "Comparativo e Reajustes · Índices de Reajuste" }] : []),
      ],
    },
    ...(analitico
      ? [
          {
            codigo: `${base}_premissas`,
            nome: "Premissas",
            abas: [
              { codigo: "matriz", nome: "Matriz" },
              { codigo: "filial", nome: "Filial" },
              { codigo: "servicos", nome: "Serviços" },
              // A aba Quadro de Lotação (09/11/2026, etapa 4 da Gestão de Colaboradores); os perfis com a aba Centros de Custo a herdaram.
              { codigo: "quadro", nome: "Quadro de Lotação" },
              { codigo: "centros", nome: "Centros de Custo" },
              { codigo: "investimentos", nome: "Investimentos" },
              { codigo: "extra", nome: "Extra-Operacional" },
              { codigo: "manuais", nome: "Indicadores Manuais" },
              // Os Rateios por último (16/11/2026, pedido do Adão), como na tela.
              { codigo: "rateios", nome: "Rateios" },
              // As Verificações (20/11/2026, pedido do Adão), depois dos Rateios; os perfis com alguma aba das Premissas a herdaram
              // (Editar: o De Acordo).
              { codigo: "verificacoes", nome: "Verificações" },
            ],
          },
        ]
      : []),
    // Os Indicadores Manuais dos sintéticos (12/11/2026, pedido do Adão: uma aba da tela Resultados, depois das visões; os
    // perfis com a aba nas Configurações a herdaram); nos analíticos, nas Premissas.
    // A aba Centros de Custo dos analíticos (19/11/2026, pedido do Adão), depois das unidades; os perfis que leem a tela a
    // herdaram (as migrações 20261119100000 e 20261119110000), e cada um vê só os grupos do seu recorte. A aba Departamentos
    // (23/11/2026, pedido do Adão), antes dela: os perfis que leem o Consolidado e os Centros de Custo a herdaram (migração
    // 20261123100000). A aba Linhas (07/12/2026, pedido do Adão), depois de Centros de Custo: a DRE de cada linha pelos critérios da aba
    // Linhas de Resultados Empresariais; os perfis que leem os Centros de Custo a herdaram (migração 20261207220000).
    {
      codigo: `${base}_resultados`,
      nome: "Resultados",
      abas: analitico
        ? [...UNIDADES, { codigo: "departamentos", nome: "Departamentos" }, { codigo: "centros", nome: "Centros de Custo" }, { codigo: "linhas", nome: "Linhas" }]
        : [...UNIDADES, { codigo: "manuais", nome: "Indicadores Manuais" }],
    },
    // A aba Indicadores no Painel de Bordo, depois de Performance (19/10/2026; antes, a tela Indicadores e, por um dia, a
    // aba Metas; a chave continua `metas`): todos os indicadores do cenário. A aba Custos Operacionais (02/12/2026; antes, nos
    // Resultados), depois de Indicadores.
    // Desde 07/12/2026 (a Reformulação dos Indicadores): Variações (nova; de quem lia Resultados) e uma aba por tipo de indicador, no
    // lugar de Indicadores (metas) e Custos Operacionais (migração 20261208090000).
    { codigo: `${base}_painel`, nome: "Painel de Bordo", abas: PAINEL },
    {
      codigo: `${base}_reajustes`,
      // Nos analíticos, "Histórico", com a aba "Alterações" (19/10/2026); a chave não muda.
      nome: analitico ? "Histórico" : "Reajustes",
      abas: [
        { codigo: "historico", nome: analitico ? "Alterações" : "Histórico" },
        { codigo: "justificativas", nome: "Justificativas" },
      ],
    },
  ];
}

export const CATALOGO_DE_TELAS: GrupoDoCatalogo[] = [
  // Os processos das Análises Gerenciais (12/11/2026, pedido do Adão; antes, as telas de um processo "Análises Gerenciais", que é
  // o grupo do menu): os Relatórios Executivos (15/10/2026) e os Painéis e Apresentações (31/10/2026; de início, Painéis de
  // Bordo; de 03 a 04/11/2026, Apresentações de Resultados), cada um com a sua tela; os demais processos do grupo ainda em
  // desenvolvimento. A área de leitura do grupo continua a mesma nos dois.
  // As Apresentações de Resultados (28/12/2026, pedido do Adão: os Relatórios Executivos e os Painéis e Apresentações num processo só; os
  // REs viraram apresentações): a tela das apresentações, com a permissão de antes dos painéis (os perfis ficaram com a maior das duas,
  // migração 20261228150000). A permissão dos Relatórios Executivos (relatorios_executivos) saiu da matriz.
  { recurso: "PAINEIS_DE_BORDO", nome: "Apresentações de Resultados", area: "analises_gerenciais", telas: [{ codigo: "paineis_de_bordo", nome: "Apresentações de Resultados" }] },
  // Os Comparativos de Resultados (08/12/2026, pedido do Adão), acima dos Cenários e Projeções: a lista dos comparativos e as telas de cada
  // um, Resultados (com o Editar) e Painel de Bordo (as de Resultados Empresariais com os Valores de Referência e os de
  // Comparação), todas com esta permissão. Ler vê os comparativos (os seus e os públicos);
  // Editar também cria e altera ou exclui os seus. Os perfis receberam a ação dos Painéis e Apresentações (migração 20261208120000).
  {
    recurso: "COMPARATIVOS_RESULTADOS",
    nome: "Comparativos de Resultados",
    area: "analises_gerenciais",
    telas: [{ codigo: "comparativos_resultados", nome: "Comparativos de Resultados" }],
  },
  // Os Cenários e Projeções (28/12/2026, pedido do Adão: um processo só no menu, com a lista dos dois tipos juntos): as permissões
  // continuam por tipo, cada um com as suas linhas na matriz dos Perfis (antes, os processos Cenários Sintéticos e Cenários Analíticos).
  { recurso: "CENARIOS_SINTETICOS", nome: "Cenários e Projeções · Sintéticos", area: "cenarios", telas: telasDoCenario("cenarios", false) },
  { recurso: "CENARIOS_ANALITICOS", nome: "Cenários e Projeções · Analíticos", area: "cenarios_analiticos", telas: telasDoCenario("cenarios_analiticos", true) },
  // O Realizado por Obra (03/11/2026, pedido do Adão; antes, o processo Resultados por Obra, em desenvolvimento): os
  // Resultados (o Consolidado e uma aba por linha da obra), com a venda escolhida na lista Venda. O Painel de Bordo saiu no
  // mesmo dia, até os Resultados Vendidos e a busca no RM. A tela Premissas (07/12/2026, pedido do Adão), depois de Resultados: as
  // abas Rateios por Linha (o que cada linha divide entre as obras; antes, a aba Rateios das Linhas dos Resultados Empresariais, fora da
  // tela desde 27/10/2026) e Créditos e Estornos (antes, a aba Impostos dos Resultados Empresariais › Resultados), com a leitura da tela;
  // os perfis que liam os Resultados daqui a herdaram (migração 20261207150000).
  {
    recurso: "REALIZADO_POR_OBRA",
    nome: "Realizado por Obra",
    area: "realizado_obra",
    telas: [
      { codigo: "realizado_obra_resultados", nome: "Resultados" },
      // O Painel de Bordo (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), depois de Resultados: os indicadores da obra, em
      // cards, uma aba por tipo, com a leitura da tela; os perfis que liam os Resultados daqui o herdaram (migração 20261208090000).
      { codigo: "realizado_obra_painel", nome: "Painel de Bordo", abasPelaTela: true, abas: TIPOS_DE_INDICADOR },
      {
        codigo: "realizado_obra_premissas",
        nome: "Premissas",
        abasPelaTela: true,
        abas: [
          { codigo: "rateios_linhas", nome: "Rateios por Linha" },
          { codigo: "creditos_estornos", nome: "Créditos e Estornos" },
        ],
      },
    ],
  },
  {
    recurso: "RESULTADOS_REALIZADOS",
    nome: "Resultados Empresariais",
    area: "resultados",
    telas: [
      // A aba Sem Centros de Custo (14/10/2026), só nos Resultados Empresariais; a aba Linhas (26/10/2026).
      // A aba Rateios das Linhas (26/10/2026, antes Rateios por Obras; a chave rateios_linhas) saiu da tela em 27/10/2026, a
      // pedido do Adão: é a aba Rateios por Linha das Premissas do Realizado por Obra desde 07/12/2026 (as rotas dela ficam lá).
      // A aba Obras saiu em 27/11/2026 (pedido do Adão): as obras ficam no Realizado por Obra (migração 20261127100000).
      // A aba Impostos (Créditos de Impostos; 03/11/2026) saiu em 07/12/2026 (pedido do Adão): é a aba Créditos e Estornos das
      // Premissas do Realizado por Obra (migração 20261207150000). A aba Departamentos (23/11/2026, pedido do Adão), antes de Centros de
      // Custo: os perfis que leem o Consolidado e os Centros de Custo a herdaram (migração 20261123100000).
      {
        codigo: "relatorio_resultados",
        nome: "Resultados",
        abasPelaTela: true,
        abas: [
          ...UNIDADES,
          { codigo: "departamentos", nome: "Departamentos" },
          CENTROS,
          { codigo: "sem_centros", nome: "Sem Centros de Custo" },
          { codigo: "linhas", nome: "Linhas" },
          RECEITAS_POR_OBRA,
        ],
      },
      // Os Indicadores são uma aba do Painel de Bordo (19/10/2026; antes, uma tela). A aba Variações (18/11/2026, pedido do
      // Adão), antes de Indicadores: as maiores variações de cada departamento das unidades, em cards, com os dados das abas
      // das unidades de Resultados (cada usuário vê só as unidades que lê lá). A aba Custos Operacionais (02/12/2026, pedido do
      // Adão; antes, em Resultados), depois de Indicadores.
      {
        codigo: "relatorio_painel",
        nome: "Painel de Bordo",
        // Desde 07/12/2026 (a Reformulação dos Indicadores): Variações e uma aba por tipo de indicador, em cards (migração 20261208090000).
        abas: PAINEL,
      },
    ],
  },
  // As Contestações de Gastos (27/10/2026, pedido do Adão), logo acima do Fechamento Mensal, como no menu: a tela
  // Contestações, com as abas Solicitadas (as do usuário; Editar contesta, no balancete das contas) e Recebidas (as dos
  // centros de que ele é o responsável; Editar acata e recusa), e a tela Validações (todas; Editar processa e muda a situação).
  {
    recurso: "CONTESTACOES_GASTOS",
    nome: "Contestações de Gastos",
    area: "contestacoes_gastos",
    telas: [
      {
        codigo: "contestacoes",
        nome: "Contestações",
        abas: [
          { codigo: "solicitadas", nome: "Solicitadas" },
          { codigo: "recebidas", nome: "Recebidas" },
        ],
      },
      { codigo: "contestacoes_validacoes", nome: "Validações" },
    ],
  },
  {
    recurso: "FECHAMENTO_MENSAL",
    nome: "Fechamento Mensal",
    area: "fechamento",
    telas: [
      { codigo: "competencias", nome: "Competências" },
      { codigo: "importacao", nome: "Importações" },
      { codigo: "classificacao", nome: "Classificação" },
      // As Divergências logo depois da Classificação (16/12/2026, pedido do Adão), como na barra de etapas do mês.
      { codigo: "divergencia", nome: "Divergências" },
      // Os Lançamentos com abas (27/10/2026): Controladoria (os de antes) e Contestações (os vindos das contestações validadas).
      {
        codigo: "lancamentos_manuais",
        nome: "Lançamentos",
        abas: [
          { codigo: "controladoria", nome: "Controladoria" },
          { codigo: "contestacoes", nome: "Contestações" },
        ],
      },
      { codigo: "listas_operacionais", nome: "Listas" },
      // Totais e Prévias (27/10/2026, pedido do Adão): telas com abas, no lugar das telas Indicadores, Rateios, Receita e
      // Estoque (as chaves antigas indicadores_mes, rateios, receita e estoque, migradas para as abas).
      {
        // O Painel de Bordo (07/12/2026, pedido do Adão; antes, Totais; a chave continua), depois de Resultados: Variações e uma aba por
        // tipo de indicador, em cards. Os Rateios foram para a tela Resultados (dre.rateios) — migração 20261208090000.
        codigo: "totais",
        nome: "Painel de Bordo",
        abas: PAINEL,
      },
      {
        codigo: "previas",
        nome: "Prévias",
        abas: [
          { codigo: "receita", nome: "Receita" },
          { codigo: "estoque", nome: "Estoque" },
        ],
      },
      // A aba Sem Centros de Custo também na DRE do mês (15/10/2026). A tela se chama Resultados desde 27/10/2026 (antes, DRE); a
      // chave não muda. Os Créditos de Impostos do mês na aba Impostos (04/11/2026, pedido do Adão; de 03/11/2026, a etapa
      // Impostos, `impostos_mes`). A aba Obras (`dre.obras`) saiu em 16/12/2026 (pedido do Adão: o Realizado por Obra cumpre esse
      // papel); a permissão dela saiu dos perfis na migração 20261216190000.
      {
        codigo: "dre",
        nome: "Resultados",
        // Desde 07/12/2026 (pedido do Adão): a aba Linhas (antes, a etapa Linhas, linhas_mes) depois de Centros de Custo, e a aba Rateios
        // (antes, na tela Totais) antes de Impostos (migração 20261208090000). Os Sem Centros de Custo ficam no topo da lista da aba
        // Centros de Custo (a chave sem_centros continua: quem não a tem não os vê).
        abas: [
          ...UNIDADES,
          CENTROS,
          { codigo: "linhas", nome: "Linhas" },
          { codigo: "sem_centros", nome: "Sem Centros de Custo" },
          { codigo: "rateios", nome: "Rateios" },
          { codigo: "impostos", nome: "Impostos" },
          RECEITAS_POR_OBRA,
        ],
      },
      // A Conferência com a Planilha (`conferencia`, com uma aba por aba da planilha) saiu em 16/12/2026 (pedido do Adão: não estava
      // mais em uso); as permissões dela saíram dos perfis na migração 20261216180000.
    ],
  },
  // O Acompanhamento da Operação (18/12/2026, pedido do Adão), acima dos Cadastros da Apuração, como no menu: as telas Produção
  // (Liberação de Projetos, Produção (Volume) e Produção (Pistas)), Serviços (Expedição e Montagem) e Comercial (Vendas Efetivadas,
  // Receita Líquida Vendida, Margem de Contribuição Vendida e Demanda Vendida de Matriz, Filial e Montagem), com as abas pela leitura da tela. Editar a Produção
  // grava as pistas concretadas (o Inserir Dados). Nenhum perfil as herdou: o Administrador as libera nos Perfis.
  {
    recurso: "ACOMPANHAMENTO_OPERACAO",
    nome: "Acompanhamento da Operação",
    area: "acompanhamento_operacao",
    telas: [
      // A tela Projetos (21/12/2026, pedido do Adão), antes de Produção: a Liberação de Projetos de Matriz, Filial e Total; Produção e
      // Expedição também por unidade.
      {
        codigo: "acompanhamento_projetos",
        nome: "Projetos",
        abasPelaTela: true,
        abas: [
          { codigo: "liberacao_projetos_matriz", nome: "Liberação de Projetos (Matriz)" },
          { codigo: "liberacao_projetos_filial", nome: "Liberação de Projetos (Filial)" },
          { codigo: "liberacao_projetos_total", nome: "Liberação de Projetos (Total)" },
        ],
      },
      {
        codigo: "acompanhamento_producao",
        nome: "Produção",
        abasPelaTela: true,
        abas: [
          { codigo: "producao_volume_matriz", nome: "Produção: Volume (Matriz)" },
          { codigo: "producao_volume_filial", nome: "Produção: Volume (Filial)" },
          { codigo: "producao_volume_total", nome: "Produção: Volume (Total)" },
          { codigo: "producao_pistas", nome: "Produção: Pistas (Filial)" },
        ],
      },
      {
        codigo: "acompanhamento_servicos",
        nome: "Serviços",
        abasPelaTela: true,
        abas: [
          { codigo: "expedicao_matriz", nome: "Expedição (Matriz)" },
          { codigo: "expedicao_filial", nome: "Expedição (Filial)" },
          { codigo: "expedicao_total", nome: "Expedição (Total)" },
          { codigo: "montagem", nome: "Montagem" },
        ],
      },
      {
        codigo: "acompanhamento_comercial",
        nome: "Comercial",
        abasPelaTela: true,
        abas: [
          { codigo: "vendas_efetivadas", nome: "Vendas Efetivadas" },
          { codigo: "receita_liquida_vendida", nome: "Receita Líquida Vendida" },
          { codigo: "margem_contribuicao_vendida", nome: "Margem de Contribuição Vendida" },
          { codigo: "demanda_vendida_matriz", nome: "Demanda Vendida (Matriz)" },
          { codigo: "demanda_vendida_filial", nome: "Demanda Vendida (Filial)" },
          { codigo: "demanda_vendida_montagem", nome: "Demanda Vendida (Montagem)" },
        ],
      },
    ],
  },
  // O Acompanhamento dos Gastos (21/12/2026, pedido do Adão), depois do Acompanhamento da Operação, como no menu: a tela Acompanhamento
  // dos Gastos, com as abas Departamentos e Centros de Custo (os movimentos sem centro de custo no início da lista dos centros, para quem
  // os vê), pela leitura da tela. Os perfis que leem a tela Resultados dos Resultados Empresariais a herdaram (migração 20261221140000).
  {
    recurso: "ACOMPANHAMENTO_GASTOS",
    nome: "Acompanhamento dos Gastos",
    area: "acompanhamento_dos_gastos",
    telas: [
      {
        codigo: "acompanhamento_gastos",
        nome: "Acompanhamento dos Gastos",
        abasPelaTela: true,
        abas: [
          { codigo: "departamentos", nome: "Departamentos" },
          { codigo: "centros", nome: "Centros de Custo" },
        ],
      },
    ],
  },
  {
    recurso: "CADASTROS_APURACAO",
    nome: "Cadastros da Apuração",
    area: "cadastros_apuracao",
    telas: [
      // As Reclassificações (as abas Por Conta e Por Fornecedor, de 13/11/2026) foram para Cadastros Gerais › Contábil em 08/12/2026
      // (pedido do Adão; migração 20261208180000).
      { codigo: "cadastro_precos_contrato", nome: "Preços do Contrato" },
      { codigo: "cadastro_tipos_movimento", nome: "Tipos de Movimento" },
      { codigo: "cadastro_tabela_estacas", nome: "Tabela de Estacas" },
    ],
  },
  // A Gestão de Colaboradores (06/11/2026, pedido do Adão; nos Processos Auxiliares, como no menu). A tela dos cadastros
  // passou aos Cadastros Auxiliares (12/11/2026), logo abaixo.
  {
    recurso: "GESTAO_COLABORADORES",
    nome: "Gestão de Colaboradores",
    area: "gestao_colaboradores",
    telas: [
      // O Quadro de Lotação (06/11/2026, etapa 2): a lista das competências (Editar abre, fecha, reabre e exclui) e as abas de
      // uma competência — Movimentações (Editar registra e exclui), Aprovações (Editar aprova e reprova; o código continua
      // "controle") e Realizado.
      {
        codigo: "colaboradores_quadro",
        nome: "Quadro de Lotação",
        abas: [
          { codigo: "movimentacoes", nome: "Movimentações" },
          { codigo: "controle", nome: "Aprovações" },
          { codigo: "realizado", nome: "Realizado" },
          // A Jornada (13/11/2026): as horas extras e as faltas das linhas do quadro realizado (Editar digita).
          { codigo: "jornada", nome: "Jornada" },
        ],
      },
      { codigo: "colaboradores_painel", nome: "Painel de Bordo", abas: [{ codigo: "resultados", nome: "Resultados" }, { codigo: "operacao", nome: "Operação" }] },
    ],
  },
  // Os Cadastros Auxiliares (12/11/2026, pedido do Adão; abaixo da Gestão de Colaboradores, como no menu): os cadastros dos
  // Processos Auxiliares, uma tela por processo — a Gestão de Colaboradores (antes, a tela Cadastros dela), com uma aba por
  // cadastro. Editar cria, edita, inativa, exclui e importa. As permissões gravadas (colaboradores_cadastros…) continuam.
  {
    recurso: "CADASTROS_AUXILIARES",
    nome: "Cadastros Auxiliares",
    area: "cadastros_auxiliares",
    telas: [
      {
        codigo: "colaboradores_cadastros",
        nome: "Gestão de Colaboradores",
        abas: [
          { codigo: "funcoes", nome: "Cargos" },
          { codigo: "movimentacoes", nome: "Movimentações" },
          { codigo: "classificacoes", nome: "Classificações" },
          { codigo: "lancamento_inicial", nome: "Lançamento Inicial" },
        ],
      },
    ],
  },
  // Os Arquivos Gerais (05/11/2026, pedido do Adão), o primeiro processo da Controladoria, como no menu (desde 27/11/2026, antes
  // da Central de Conectividade): Ler visualiza e baixa os arquivos; Editar também os adiciona e exclui.
  {
    recurso: "ARQUIVOS_GERAIS",
    nome: "Arquivos Gerais",
    area: "arquivos_gerais",
    telas: [
      { codigo: "arquivos_treinamentos", nome: "Treinamentos" },
      { codigo: "arquivos_informativos", nome: "Informativos" },
    ],
  },
  // A Central de Conectividade (24/10/2026; desde 30/10/2026, um processo da Controladoria, acima dos Cadastros da
  // Controladoria, como no menu): a tela APIs — Ler usa as APIs e vê os próprios acessos; Editar vê os de todos e bloqueia
  // APIs, usuários e endereços.
  // A tela Acessos (13/11/2026, pedido do Adão), logo depois de APIs: a aba APIs (antes, a aba Acesso às APIs da tela APIs);
  // Editar bloqueia e libera usuários e endereços.
  {
    recurso: "CENTRAL_CONECTIVIDADE",
    nome: "Central de Conectividade",
    area: "conectividade",
    telas: [
      { codigo: "biblioteca_apis", nome: "APIs" },
      { codigo: "conectividade_acessos", nome: "Acessos", abas: [{ codigo: "apis", nome: "APIs" }] },
      // A tela Externo (27/11/2026, pedido do Adão): os sistemas de fora que o SIG lê; a aba Ferramenta de Planejamento e, desde
      // 14/12/2026, a TOTVS RM (a conexão com o RM e as sentenças das importações do Fechamento Mensal); desde 17/12/2026, a
      // Plannix (a chave da API e as rotas dos Projetos, da Produção, da Expedição e da Montagem).
      {
        codigo: "conectividade_externo",
        nome: "Externo",
        abas: [
          { codigo: "planejamento", nome: "Ferramenta de Planejamento" },
          { codigo: "totvs_rm", nome: "TOTVS RM" },
          { codigo: "plannix", nome: "Plannix" },
        ],
      },
    ],
  },
  {
    recurso: "CADASTROS_CONTROLADORIA",
    nome: "Cadastros Gerais",
    area: "cadastros_controladoria",
    // Três telas com abas (17/10/2026; antes, uma tela por cadastro): Contábil, Controladoria e Analítico. Antes delas, desde 14/12/2026
    // (pedido do Adão), a tela Exercícios: Ler vê a lista; Editar cria (vazio ou com a cópia de um anterior) e exclui. Os perfis ganharam a
    // ação da tela Controladoria (migração 20261214180000).
    telas: [
      { codigo: "cadastro_exercicios", nome: "Exercícios" },
      {
        codigo: "cadastro_contabil",
        nome: "Contábil",
        abas: [
          { codigo: "unidades", nome: "Unidades" },
          { codigo: "centros_custo", nome: "Centros de Custo" },
          { codigo: "contas_resultado", nome: "Contas de Resultado" },
          // As Reclassificações por Conta e por Fornecedor (08/12/2026, pedido do Adão; antes, as abas Por Conta e Por Fornecedor da tela
          // Reclassificações dos Cadastros da Apuração), depois das Contas de Resultado: cada aba herdou a ação da de antes, e os perfis
          // com ela passaram a ler a tela Contábil (migração 20261208180000).
          { codigo: "reclassificacoes_conta", nome: "Reclassificações por Conta" },
          { codigo: "reclassificacoes_fornecedor", nome: "Reclassificações por Fornecedor" },
          // As Reclassificações por Item (12/12/2026, pedido do Adão), depois das por Fornecedor: os perfis com a aba Reclassificações por
          // Fornecedor a herdaram, com a mesma ação (migração 20261212210000).
          { codigo: "reclassificacoes_item", nome: "Reclassificações por Item" },
          // As Reclassificações por Contestação (14/12/2026, pedido do Adão), depois das por Item: os perfis com a aba Reclassificações por
          // Fornecedor a herdaram, com a mesma ação (migração 20261214120000).
          { codigo: "reclassificacoes_contestacao", nome: "Reclassificações por Contestação" },
        ],
      },
      {
        codigo: "cadastro_controladoria",
        nome: "Controladoria",
        abas: [
          // Os Departamentos (11/11/2026, pedido do Adão): a ordem, a unidade e o departamento; antes das Linhas desde 18/11/2026.
          { codigo: "departamentos", nome: "Departamentos" },
          { codigo: "linhas", nome: "Linhas" },
          // Os Produtos do Plannix (17/12/2026, pedido do Adão), depois das Linhas.
          { codigo: "produtos", nome: "Produtos" },
          // As Tarefas (18/12/2026, pedido do Adão: a Correspondência Tarefa × Linha, antes um modal da aba Linhas), depois de Produtos:
          // os perfis com a aba Linhas a herdaram, com a mesma ação (migração 20261218100000).
          { codigo: "tarefas", nome: "Tarefas" },
          { codigo: "estrutura_dre", nome: "Estrutura da DRE" },
          { codigo: "regras_rateio", nome: "Regras de Rateio" },
          // Os Rateios sem Tarefa (02/12/2026, pedido do Adão), depois das Regras de Rateio: os perfis com a aba Regras de Rateio a
          // herdaram, com a mesma ação (migração 20261202120000).
          { codigo: "rateios_sem_tarefa", nome: "Rateios sem Tarefa" },
          // As Redistribuições de Gastos (13/11/2026, pedido do Adão), depois das Regras de Rateio.
          { codigo: "redistribuicoes", nome: "Redistribuições de Gastos" },
        ],
      },
      {
        codigo: "cadastro_analitico",
        nome: "Analítico",
        abas: [
          // Uma aba por tipo de indicador (07/12/2026, pedido do Adão: a Reformulação dos Indicadores), no lugar de Painel de Bordo e
          // Indicadores (migração 20261208090000).
          ...TIPOS_DE_INDICADOR,
        ],
      },
    ],
  },
  {
    recurso: "CONTROLE_USUARIOS",
    nome: "Controle de Usuários",
    area: "controle_usuarios",
    telas: [
      // Os Perfis antes dos Usuários (27/10/2026), como no menu.
      { codigo: "perfis", nome: "Perfis" },
      { codigo: "usuarios", nome: "Usuários" },
      { codigo: "auditoria", nome: "Auditoria" },
    ],
  },
];

/** Todas as chaves da matriz: as telas e as abas (`tela.aba`), com o grupo de cada uma. */
export const CHAVES_DA_MATRIZ: Array<{ chave: string; recurso: ProcessoDoCatalogo; tela: string; aba: string | null }> = CATALOGO_DE_TELAS.flatMap((g) =>
  g.telas.flatMap((t) => [
    { chave: t.codigo, recurso: g.recurso, tela: t.codigo, aba: null },
    ...(t.abas ?? []).map((a) => ({ chave: `${t.codigo}.${a.codigo}`, recurso: g.recurso, tela: t.codigo, aba: a.codigo })),
  ]),
);
const CHAVES = new Set(CHAVES_DA_MATRIZ.map((c) => c.chave));
export const chaveValida = (c: string) => CHAVES.has(c);

/**
 * A matriz gravada (chave × ação) → as áreas das rotas ("área:acao"): Editar implica Ler; a aba só vale com a tela
 * lida; o grupo ganha a área de leitura quando alguma tela dele é lida. `fora` tira áreas (os recortes por dado).
 */
export function areasDaMatriz(permissoes: Array<{ chave: string; acao: AcaoPermissao }>, fora: (area: string, acao: AcaoPermissao) => boolean = () => false) {
  const nivel = new Map<string, number>();
  for (const p of permissoes) nivel.set(p.chave, Math.max(nivel.get(p.chave) ?? 0, p.acao === "EDITAR" ? 2 : 1));
  const lista = new Set<string>();
  const dar = (area: string, n: number) => {
    if (n >= 1 && !fora(area, "LER")) lista.add(`${area}:ler`);
    if (n >= 2 && !fora(area, "EDITAR")) lista.add(`${area}:editar`);
  };
  for (const g of CATALOGO_DE_TELAS) {
    let algumaTela = false;
    for (const t of g.telas) {
      const nt = nivel.get(t.codigo) ?? 0;
      if (!nt || fora(t.codigo, "LER")) continue;
      algumaTela = true;
      dar(t.codigo, nt);
      for (const a of t.abas ?? []) dar(`${t.codigo}.${a.codigo}`, t.abasPelaTela ? nt : (nivel.get(`${t.codigo}.${a.codigo}`) ?? 0));
    }
    if (algumaTela) lista.add(`${g.area}:ler`);
  }
  return [...lista];
}

/** A matriz inteira com Editar (o Administrador). */
export const MATRIZ_COMPLETA = CHAVES_DA_MATRIZ.map((c) => ({ chave: c.chave, acao: "EDITAR" as AcaoPermissao }));
