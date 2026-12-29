import { navGrupos, permissaoDaTela } from "./navigation-config";

/**
 * As Novidades (24/10/2026, pedido do Adão): o resumo do que cada publicação trouxe, para os usuários, no modal
 * Novidades (o menu do usuário e o sino ao lado do nome). Cada registro é de uma publicação, um processo (o link do menu
 * lateral) e uma tela; o modal junta os registros por dia, processo e tela. O usuário vê só os das telas que alcança (a
 * permissão da `rota`, a mesma do menu); sem `rota`, todos. A cada publicação, os registros dela entram aqui, no alto,
 * com a `versao` que a publicação põe no versao.json.
 */
export type Novidade = {
  /** Quando foi publicada (a data e a hora da tag), "AAAA-MM-DDTHH:MM": a ordem e o que o usuário ainda não viu. */
  publicada: string;
  /** A versão da publicação (a do versao.json da raiz, "1.8.0"; desde a 1.0.0, de 26/11/2026), no título do dia no modal. */
  versao?: string;
  /** O processo (o link do menu lateral) ou "Todo o SIG". */
  processo: string;
  /** A tela do processo; sem ela, o processo todo. */
  tela?: string;
  /** Um endereço da tela, para a permissão (permissaoDaTela); sem ele, todos os usuários. */
  rota?: string;
  /** Só para o Administrador. */
  soAdministrador?: boolean;
  itens: string[];
};

export const TODO_O_SIG = "Todo o SIG";

const RE = "/apresentacoes-de-resultados";
const RESULTADOS = "/resultados-empresariais/resultados";
const PAINEL = "/resultados-empresariais/painel-de-bordo";
const DRE = "/fechamento-mensal/0000-00/resultados";

export const NOVIDADES: Novidade[] = [
  // 29/12/2026, versão 1.34.0, pedido do Adão ("publique"): os endereços das telas pelos nomes atuais (com as abas), as explicações em
  // balões e o Sobre Esta Tela em etapas, Cenários e Projeções, Apresentações de Resultados, Receitas por Obra, as Linhas da DRE e a
  // Jornada no calendário dos analíticos e as metas diárias pela Jornada no Acompanhamento da Operação.
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: TODO_O_SIG,
    itens: [
      "Os endereços das telas na barra do navegador seguem os nomes atuais dos processos, das telas e das abas, como o caminho da barra do topo (por exemplo, /fechamento-mensal/2026-09/resultados). Os favoritos e os links salvos com os endereços anteriores continuam abrindo a tela certa.",
      "A aba aberta também fica no endereço: um endereço copiado ou salvo nos favoritos abre a tela na mesma aba, e o Voltar do navegador volta à aba anterior.",
      "As explicações das telas, dos modais e dos campos aparecem em balões, ao deixar o mouse meio segundo sobre um título, um rótulo ou um termo destacado.",
      "O Sobre Esta Tela (o ícone ⓘ ao lado do caminho e o item do menu do usuário, no lugar da Introdução ao SIG) apresenta a tela em etapas, destacando cada parte dela.",
      "Na barra do topo, o botão Ações mostra só o ícone, o caminho Processo › Tela › Aba fica em cinza, com as setas das listas em amarelo-ouro, e as Novidades ficam no menu do usuário.",
    ],
  },
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: "Cenários e Projeções",
    rota: "/cenarios-e-projecoes",
    itens: [
      "Os Cenários Sintéticos e os Cenários Analíticos ficam num processo só, Cenários e Projeções: uma lista com os dois tipos, cada cenário com a etiqueta do tipo (Sintético ou Analítico).",
      "O Novo Cenário pede o Tipo: Sintético ou Analítico.",
      "Nas outras listas de cenários (a Comparação dos Resultados, os Comparativos de Resultados, as Apresentações e a Gestão de Colaboradores), os cenários dos dois tipos aparecem juntos, com a etiqueta do tipo.",
    ],
  },
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: "Cenários e Projeções",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Nova aba Linhas da DRE nos analíticos, depois de Redistribuições de Gastos: as contas das Premissas por Departamento e Grupo, cada uma com a caixa de marcar. As contas desmarcadas só são editadas nas Premissas por quem criou o cenário e pelo Administrador. Na barra da tabela, Selecionar Todas, Desmarcar Todas, Inverter Seleção, Gravar e Exportar.",
    ],
  },
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: "Cenários e Projeções",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "As linhas das contas desmarcadas em Configurações › Linhas da DRE aparecem com um cadeado, sem edição, para quem não criou o cenário nem é Administrador.",
      "O Replicar Médias escolhe as Contas Editáveis, as Contas Bloqueadas ou as duas (as bloqueadas, só para quem criou o cenário e para o Administrador).",
      "A Jornada se edita num calendário: clicar num mês da linha Jornada abre o mês com os dias de trabalho marcados, os fins de semana em cinza e os feriados em vermelho. Aplicar Padrão marca os dias úteis do mês, e Aplicar Padrão aos meses posteriores faz o mesmo nos meses seguintes.",
    ],
  },
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: "Apresentações de Resultados",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Os Relatórios Executivos e os Painéis e Apresentações ficam num processo só, Apresentações de Resultados. Cada Relatório Executivo virou uma apresentação Pública, com os mesmos slides e os nomes deles, e quem editava os Relatórios Executivos foi convidado para editá-la.",
      "A tela de cada apresentação se chama Apresentação.",
      "Finalizar e Reabrir valem para o slide em edição, nos botões do slide: o slide finalizado fica só para leitura, com o check verde na miniatura. Quem só lê vê uma apresentação Pública quando todos os slides visíveis estão finalizados.",
      "Em tela cheia e no PDF, o cabeçalho do slide traz o logo da BPM no alto, à esquerda.",
    ],
  },
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nova aba Receitas por Obra, a última: as obras com movimento no mês e a receita líquida de cada uma por natureza (Pré-Fabricados, Frete, Serviços…), com os filtros nos rótulos e o Exportar.",
    ],
  },
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "Nova aba Receitas por Obra, a última: as obras com movimento na competência e a receita líquida de cada uma por natureza (Pré-Fabricados, Frete, Serviços…), com os filtros nos rótulos e o Exportar.",
    ],
  },
  {
    publicada: "2026-12-29T16:27",
    versao: "1.34.0",
    processo: "Acompanhamento da Operação",
    rota: "/acompanhamento-da-operacao/projetos/liberacao-de-projetos-matriz",
    itens: [
      "As metas diárias dos cenários ficam só nos dias da Jornada do cenário: a meta do mês se divide pelos dias de trabalho, no gráfico, no Acumulado do Mês e no Exportar.",
      "Em tela cheia, o cabeçalho dos slides traz o logo da BPM, como nas Apresentações de Resultados.",
    ],
  },
  // 21/12/2026, versão 1.33.0, pedidos do Adão ("publique as automações" e "publique também os pacotes retidos"): as automações das
  // mudanças da DRE, a origem Plannix com Produtos e Tarefas, os Acompanhamentos da Operação e dos Gastos e as Fichas Técnicas.
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: [
      "Os Projetos, a Produção, a Expedição e a Montagem têm a origem Plannix, em competência aberta: no Importar Dados (os quatro de uma vez) ou no Importar da linha, “Buscar” traz as peças do mês direto do Plannix e mostra a prévia, como a de um arquivo. Cada peça entra na linha do produto dela em Cadastros Gerais › Controladoria › Produtos; o produto fora do cadastro aparece em vermelho na prévia, e as peças dele ficam fora.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Fechamento Mensal",
    tela: "Divergências",
    rota: "/fechamento-mensal/0000-00/divergencias",
    itens: [
      "Três tipos novos, para o que está fora dos Cadastros Gerais do exercício: Centro sem Classificação (o centro de custo do Cubo Contábil fora de Centros de Custo, com a soma em R$), Tarefa sem Classificação (a tarefa das requisições e das notas fiscais das obras fora da aba Tarefas, em R$) e Produto sem Classificação (o produto do Plannix fora da aba Produtos, em m³). Com o cadastro incluído, a reclassificação ou a reapuração resolve a divergência.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Central de Conectividade",
    tela: "Externo",
    rota: "/central-de-conectividade/externo",
    itens: [
      "Nova aba Plannix, com a permissão própria (Externo › Plannix, na tela Perfis): em Informações Gerais, se a chave da API do Plannix está configurada (ela nunca aparece) e o Testar Chave; abaixo, as Rotas das Importações, com a regra de cada lista, e o código da chamada.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/produtos",
    itens: [
      "Nova aba Produtos, depois de Linhas: a linha de cada produto do Plannix em cada lista (Projeto, Produção, Expedição e Montagem); sem a linha numa lista, as peças do produto ficam fora dela. “Incluir Produto” inclui um produto, e “Consultar Plannix” mostra os produtos de um mês que ainda não estão no cadastro.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/tarefas",
    itens: [
      "Nova aba Tarefas, depois de Produtos: a Correspondência Tarefa × Linha, com a linha de cada coluna de custo (Produção, DVV e Serviços de cada unidade), e a aba Linhas fica só com as linhas. “Incluir Tarefa” inclui uma tarefa, e “Consultar RM” mostra as tarefas de um mês que ainda não estão no cadastro. A mudança numa tarefa pede a reapuração das competências apuradas.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Acompanhamento da Operação",
    rota: "/acompanhamento-da-operacao/projetos/liberacao-de-projetos-matriz",
    itens: [
      "Novo processo, logo acima dos Cadastros da Apuração, com as telas Projetos, Produção, Serviços e Comercial. Cada aba é um card com o acumulado do mês (no Comercial, o do ano), o desvio da comparação e o gráfico por dia (no Comercial, por mês).",
      "Os Projetos, a Produção, a Expedição e a Montagem vêm do Plannix, consultado todo dia às 4h e ao abrir a aba. A Produção: Pistas (Filial) é digitada no Inserir Dados, num calendário do mês. O Comercial vem da aba Painel da planilha de vendas do Comercial.",
      "Nas Ações: o Exercício e a Competência, a Comparação (como nos Resultados Empresariais), o Apresentar (as telas e as abas em sequência) e o Exportar.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Acompanhamento dos Gastos",
    rota: "/acompanhamento-dos-gastos/departamentos",
    itens: [
      "Novo processo, depois do Acompanhamento da Operação, com as abas Departamentos e Centros de Custo, como as dos Resultados Empresariais. Elas mostram os gastos do mês corrente, buscados no TOTVS RM toda manhã, às 5h, comparados com o mês do orçado. O Fechamento Mensal não muda.",
      "O valor de uma linha abre o extrato, como o dos Resultados Empresariais, com o Cubo Contábil de cada conta e os Itens de cada movimento (as requisições e as notas fiscais do mês).",
      "No Cubo Contábil, o Contestar contesta um movimento inteiro, e o Contestar Selecionados, só os itens marcados. A contestação segue em Contestações de Gastos; a acatada muda a tela na hora e entra no Fechamento Mensal com a importação do mês.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Contestações de Gastos",
    tela: "Solicitadas",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: [
      "As contestações feitas no Acompanhamento dos Gastos aparecem com a marca Acompanhamento. Se o movimento muda de valor ou sai do RM antes do fechamento do mês, a contestação fica Pendente, e quem a pediu escolhe entre Confirmar e Cancelar Contestação.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/estrutura-da-dre",
    itens: [
      "Na Estrutura da DRE, as linhas se arrastam para mudar a ordem e o agrupamento: uma conta para um grupo ou um subtotal, um grupo para um subtotal, um subtotal para um total; a tabela mostra a estrutura toda numa página só.",
      "A Metodologia de cada soma fica no lugar da Expressão, com as linhas pelo nome; o Grupo e a Atribuição aparecem por extenso, e um Subtotal novo pode nascer sem Composição.",
      "Uma mudança de atribuição de uma linha mostra as Pendências, passo a passo, e o SIG ajusta os subtotais e os cenários.",
      "Nas Regras de Rateio, a chave Logística, pela Expedição (Matriz e Filial); na edição das contas e dos centros de custo, as regras ficam em ordem alfabética.",
      "Nos Departamentos, a coluna Conferência (Sim ou Não): a Classificação confere o departamento do centro de custo e o da conta nos grupos dos departamentos com Sim.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/contas-de-resultado",
    itens: [
      "Nas Contas de Resultado, a coluna Departamento fica no lugar da coluna Conta, antes do Destino na DRE.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: [
      "As linhas dos centros de custo entram pelo Grupo da linha da DRE: um grupo novo da estrutura entra nos cenários pelas Unidades da linha e pela chave de rateio dele.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nos Resultados por Linha, o Custo do Produto Vendido, a Margem Bruta e a Margem de Contribuição contam todas as contas da soma do CPV.",
    ],
  },
  {
    publicada: "2026-12-21T19:33",
    versao: "1.33.0",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: [
      "A aba Fichas Técnicas, a última dos Resultados: numa tabela, com uma subdivisão por linha de produção da obra e a da Montagem, a Capacidade de Produção (m³/dia), o Volume Médio (m³/pç), o Aço CA e CP (kg/m³) e a Capacidade de Montagem (m³/dia).",
      "Mostra o realizado de cada mês, o Realizado do período, o Vendido (a aba Demandas do CONTROLE DAS VENDAS), a Diferença e o Atingimento. O realizado vem da produção da linha em Resultados Empresariais e das fichas das peças concretadas no Plannix.",
      "O Custo do Produto Vendido, a Margem Bruta e a Margem de Contribuição contam todas as contas da soma do CPV.",
    ],
  },
  // 21/12/2026, versão 1.32.0, pedidos do Adão: o Novo Cabeçalho (17 a 21/12/2026: a barra do topo numa linha só, a lista Ações, as barras
  // das tabelas, o carrossel dos slides, as referências dos cenários em tabela) e o Painel de Bordo do Realizado por Obra (18/12/2026).
  {
    publicada: "2026-12-21T18:00",
    versao: "1.32.0",
    processo: TODO_O_SIG,
    itens: [
      "Todas as telas têm uma barra só no alto: à esquerda, o caminho da tela numa etiqueta preta (o processo, a tela e a aba, cada uma com a lista das outras) e o Sobre Esta Tela; à direita, as etiquetas (primeiro o que está aberto: o mês, o relatório, o painel ou o cenário), o Salvo, os usuários on-line, o menu do usuário (nas suas iniciais) e o botão Ações.",
      "O botão Ações abre a lista dos botões da tela, um embaixo do outro, cada um com o ícone e o nome; as opções de marcar viram chaves liga/desliga, e o Exportar é sempre o último.",
      "Nas tabelas, o nome fica no rótulo da primeira coluna, e os botões numa barra pequena logo acima, só com os ícones (o nome aparece ao passar o mouse), que acompanha a tabela ao rolar a tela e termina no Voltar ao Topo.",
      "Nos Painéis de Bordo, as legendas ficam à direita do nome de cada grupo de cards.",
      "A Introdução ao SIG (no menu do usuário) mostra as partes da barra nova.",
    ],
  },
  {
    publicada: "2026-12-21T18:00",
    versao: "1.32.0",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "Os slides ficam num carrossel à esquerda do slide editado. O Adicionar e os botões dos slides (renomear, novo, duplicar, excluir, ocultar, fundo e transições) ficam no menu da edição, com o Zoom (Ajustar à Tela ou Ajustar à Largura).",
    ],
  },
  {
    publicada: "2026-12-21T18:00",
    versao: "1.32.0",
    processo: "Painéis e Apresentações",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Os slides ficam num carrossel à esquerda do slide editado. O Adicionar e os botões dos slides (renomear, novo, duplicar, excluir, ocultar, fundo e transições) ficam no menu da edição, com o Zoom (Ajustar à Tela ou Ajustar à Largura).",
    ],
  },
  {
    publicada: "2026-12-21T18:00",
    versao: "1.32.0",
    processo: "Cenários Sintéticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/sinteticos/0/configuracoes",
    itens: [
      "Na aba Cenário, as referências ficam numa tabela, até duas: o Incluir Referência escolhe a referência (o Realizado de um exercício ou um cenário congelado), os meses (De e Até) e o Tipo de Importação (Mês a Mês ou Médias Replicadas, com o Período da Média). Cada linha tem Recarregar e Excluir (os valores carregados ficam), e o SIG avisa os meses sem referência.",
      "Os Cadastros Gerais do cenário são uma lista dos exercícios, e os botões da aba ficam na barra acima dela.",
    ],
  },
  {
    publicada: "2026-12-21T18:00",
    versao: "1.32.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na aba Cenário, a referência fica numa tabela, com o Tipo de Importação, o Quadro de Lotação, o Manter Valores dos Meses e as Movimentações Fora do Padrão (quantas contas). Editar, Recarregar e Realocar ficam no botão de ação da linha; Replicar Médias e Apagar Valores, na barra da tabela. No modal da referência, Importar Quadro de Lotação e Manter Valores dos Meses são listas Sim/Não.",
      "Os Cadastros Gerais do cenário são uma lista dos exercícios, e os botões da aba ficam na barra acima dela.",
    ],
  },
  {
    publicada: "2026-12-21T18:00",
    versao: "1.32.0",
    processo: "Realizado por Obra",
    tela: "Painel de Bordo",
    rota: "/realizado-por-obra/painel-de-bordo",
    itens: [
      "Os cards mostram só o Acumulado (o período da obra) contra o Vendido, e a Metodologia também; o gráfico mostra cada mês da obra.",
      "As taxas por período, como o custo por dia, são as da empresa nos meses da obra.",
      "Ficam sem valor (—) os indicadores que usam o que a DRE da obra não tem: as despesas, o EBITDA e os resultados depois da Margem de Contribuição, os centros de custo, as Listas Operacionais, os valores registrados e o Quadro de Lotação.",
    ],
  },
  {
    publicada: "2026-12-21T18:00",
    versao: "1.32.0",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: [
      "As linhas da obra têm a receita líquida de cada natureza (do pré-fabricado, de frete, de montagem…).",
    ],
  },
  // 17/12/2026, versão 1.31.0, pedidos do Adão: o exercício do cenário comparado nos rótulos das colunas e a Operação antes da Performance
  // nas abas do Analítico.
  {
    publicada: "2026-12-17T22:05",
    versao: "1.31.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "As colunas do cenário comparado levam o exercício dele, e não o da tabela: o Forecast de 2026 numa tabela de 2027 aparece como FORECAST DEZ/26 e FORECAST TOTAL/26, e o Anterior de 2025 nos Resultados de 2026, como ANTERIOR TOTAL/25. Vale na Comparação Padrão e na PROVA e nas tabelas dos Relatórios Executivos e dos Painéis e Apresentações.",
    ],
  },
  {
    publicada: "2026-12-17T22:05",
    versao: "1.31.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: ["As abas ficam na ordem dos Painéis de Bordo: Resultados, Operação, Performance, Eficiência e Precificação."],
  },
  // 17/12/2026, versão 1.30.0, pedidos do Adão: a exclusão de um indicador com metas nos cenários, a ordem das abas dos Painéis de Bordo,
  // a confirmação da exclusão no modal padrão e o alto do menu lateral.
  {
    publicada: "2026-12-17T16:32",
    versao: "1.30.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Um indicador usado por metas de cenários pode ser excluído: a confirmação mostra quantas metas são, e elas saem dos cenários do exercício junto com o indicador, também dos congelados. Os valores importados ou digitados e o uso na Metodologia de outro indicador continuam impedindo a exclusão (inative o indicador).",
    ],
  },
  {
    publicada: "2026-12-17T16:32",
    versao: "1.30.0",
    processo: TODO_O_SIG,
    itens: [
      "Nos Painéis de Bordo (Fechamento Mensal, Resultados Empresariais, Cenários, Realizado por Obra e Comparativos de Resultados), as abas ficam na ordem Resultados, Operação, Performance, Eficiência e Precificação.",
      "A exclusão de um registro dos cadastros pede a confirmação num modal, com o nome do registro e, quando a exclusão leva algo junto, o aviso do que sai.",
      "No menu lateral, o alto fica sem a linha cinza abaixo das setas; no menu recolhido, o separador amarelo-ouro também fica entre a seta e o primeiro processo.",
    ],
  },
  // 17/12/2026, versão 1.29.0, pedidos do Adão: a sigla da atribuição no CP e no CS do montador das fórmulas, o R$/kg e o kg, e a Ordem do
  // modal depois de arrastar a linha.
  {
    publicada: "2026-12-17T15:01",
    versao: "1.29.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "No montador das fórmulas (DRE (Unidades), DRE (Linhas) e DRE (Centros de Custo)), as linhas do CP e do CS trazem a sigla da atribuição entre o grupo e a descrição, como na Estrutura da DRE: CP › MOD › Remunerações CLT, CS › GGI › Outros Custos/Despesas.",
      "Na Unidade de Medida, R$/kg (depois de R$/m³) e kg (depois de m³), com duas casas, como o R$/m³ e o m³.",
      "O modal de edição abre sempre com os valores gravados no momento: depois de arrastar um indicador para outra posição, a Ordem do modal é a mesma da tabela. Vale também para os modais das Reclassificações por Conta e das Regras de Rateio.",
    ],
  },
  // 17/12/2026, versão 1.28.0, pedido do Adão: as larguras das colunas guardadas valem na proporção da tabela, em monitores de outra resolução.
  {
    publicada: "2026-12-17T14:00",
    versao: "1.28.0",
    processo: TODO_O_SIG,
    itens: [
      "Nas tabelas com as larguras das colunas ajustadas (arrastando a divisa entre os rótulos), as larguras guardadas valem na proporção da tabela: num monitor de outra resolução, ou com a janela mais larga ou mais estreita, a tabela continua na largura da tela, e as colunas crescem ou diminuem juntas, sem ficar mais estreitas que o rótulo. As colunas só com ícone (a alça de arrastar a linha, o lápis) ficam como estão.",
    ],
  },
  // 17/12/2026, versão 1.27.0, pedido do Adão: as linhas CS (o CSM e o CSC somados, como nos DREs) no montador das fórmulas dos indicadores.
  {
    publicada: "2026-12-17T11:36",
    versao: "1.27.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "No montador das fórmulas (DRE (Unidades), DRE (Linhas) e DRE (Centros de Custo)), os Custos de Serviços aparecem como nos DREs dos Resultados: as linhas CS (CUSTOS DE SERVIÇOS (CS)) somam as de Montagem (CSM) e as de Complementares (CSC) com a mesma descrição, e o total do CS soma os dois totais. As receitas de montagem e complementar continuam separadas.",
      "As fórmulas gravadas com linhas do CSM ou do CSC passaram às linhas do CS. Os indicadores que já somavam as duas (Mão de Obra Direta e Indireta e Gastos Gerais Diretos e Indiretos de Serviços) continuam com o mesmo valor; os de Montagem e de Complementares que usavam só uma delas passam a somar as duas.",
    ],
  },
  // 17/12/2026, versão 1.26.0, pedidos do Adão de 16 e 17/12: as duas casas das Listas, a DRE (Linhas) e a DRE (Centros de Custo) nos
  // indicadores, o modal das Contas de Resultado, as listas do menu do usuário, o menu lateral sobreposto e os textos das tabelas.
  {
    publicada: "2026-12-17T09:16",
    versao: "1.26.0",
    processo: "Fechamento Mensal",
    tela: "Listas",
    rota: "/fechamento-mensal/0000-00/listas",
    itens: [
      "Em Projetos, Produção (Volume), Expedição e Montagem, como já na Metalurgia e na Armadura, os valores têm duas casas decimais: as quantidades, as colunas numéricas e os totais da faixa acima da tabela.",
    ],
  },
  {
    publicada: "2026-12-17T09:16",
    versao: "1.26.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Na Metodologia, o tipo Linha da DRE passa a se chamar DRE (Unidades), e logo abaixo entram DRE (Linhas) — uma linha da DRE de uma linha de negócio, como a aba Linhas dos Resultados do mês (ex.: Montagem › Receita Operacional Líquida, a ROL da Montagem) — e DRE (Centros de Custo) — uma linha da DRE de um agrupamento de centros, como a aba Centros de Custo (ex.: METALURGIA › Mão de Obra Direta); na lista dos agrupamentos, primeiro os S/ Centro de Custo (Matriz, Filial, DVV, Serviços, Logística, Técnico, Comercial e Administrativo), como nos Resultados.",
      "No montador das fórmulas (Metodologia, Peso da Média e Percentual sob o Valor), sem a busca: o tipo e o subtipo (a unidade, a linha de negócio, o agrupamento ou o período) ficam lado a lado, cada um com metade da largura, e o item na lista abaixo.",
      "Ao arrastar um indicador sobre a linha de outro departamento, a legenda “Departamento Diferente.” aparece ao lado do símbolo de proibido: o arrastar muda a ordem só dentro do departamento (para mudar de departamento, a edição).",
    ],
  },
  {
    publicada: "2026-12-17T09:16",
    versao: "1.26.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/contas-de-resultado",
    itens: [
      "No modal da Conta de Resultado, a Linha do DRE, o Tipo de Verificação e a Regra de Rateio ficam sem o texto explicativo (no Como Usar da tela), e a Atribuição sai: ela é a da Linha do DRE escolhida, que o nome da linha já mostra.",
    ],
  },
  {
    publicada: "2026-12-17T09:16",
    versao: "1.26.0",
    processo: TODO_O_SIG,
    itens: [
      "O menu lateral abre sempre recolhido, só com os ícones. A seta para a direita, no alto, abre o menu por cima da tela, sem mudar o tamanho dela; a seta para a esquerda, ao lado do nome do SIG, o recolhe, e ele também se recolhe ao clicar num processo, fora dele ou no Esc.",
      "No menu do usuário, o Tema, a Acessibilidade e o Zoom são listas, como a Tela Inicial: o nome da opção escolhida abre a lista, cada opção com a amostra dela.",
      "Nas tabelas, os textos (descrições, nomes, destinos) ocupam a largura da coluna e quebram a linha quando não cabem, sem o corte com reticências; os números, as datas e os códigos ficam numa linha só.",
    ],
  },
  // 16/12/2026, versão 1.25.0, pedidos do Adão de 15 e 16/12: as Divergências depois da Classificação e a Conferência fora; os Resultados
  // sem a aba Obras; as lupas dos Lançamentos Manuais; as imagens da Capa e do Encerramento no Novo Relatório; o Saldo do Estoque pelo
  // TOTVS RM; as linhas recusadas do Cubo Contábil que agora entram; o Apurar logo depois da importação; a aba Estornos de Impostos das Listas.
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Fechamento Mensal",
    tela: "Divergências",
    rota: "/fechamento-mensal/0000-00/divergencias",
    itens: [
      "Na barra do mês, a etapa Divergências vem logo depois da Classificação. A faixa amarela das divergências abertas, no alto das telas do Fechamento Mensal, saiu: o número delas fica na etapa Divergências.",
      "A etapa Conferência (a conferência da planilha), sem uso, saiu da barra do mês e da tela Perfis.",
    ],
  },
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: [
      "Nova linha Saldo do Estoque (opcional), só pelo TOTVS RM: busca a posição das peças acabadas no último dia do mês, por obra e linha, com o volume e o valor de custo do RM. O Saldo Inicial do Estoque também pode vir do RM. A importação funciona quando a conexão com o RM está configurada no servidor.",
      "Quando a importação do Cubo Contábil recusa a linha de uma conta que não está no cadastro das Contas de Resultado e a conta é cadastrada depois, a prévia da importação volta a importar o mês, mesmo com o arquivo igual, e diz quantas linhas recusadas agora entram, de quais contas e o valor. Na competência fechada, o aviso pede para reabri-la.",
    ],
  },
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Fechamento Mensal",
    tela: "Prévias",
    rota: "/fechamento-mensal/0000-00/previas/estoque",
    itens: [
      "Na aba Estoque, com o Saldo do Estoque importado do TOTVS RM, o saldo de cada obra e linha é o do RM, e o movimento do mês é a diferença para o saldo anterior; sem ele, o saldo segue calculado pela produção e pela expedição.",
    ],
  },
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Fechamento Mensal",
    tela: "Listas",
    rota: "/fechamento-mensal/0000-00/listas",
    itens: [
      "Nova aba Estornos de Impostos: os créditos de ICMS, PIS e COFINS das notas de entrada do mês, buscados no TOTVS RM por unidade e conta, numa tabela por unidade (Matriz e Filial), com o aproveitamento na barra de cada tabela (Aprov. % PIS/COFINS e Aprov. % ICMS), a Conta da DRE e o Sem Estorno de cada conta. Os valores finais vão para os Créditos de Impostos do mês, e a etapa Listas da barra do mês fica em amarelo enquanto alguma tabela está sem o aproveitamento. Enquanto a conexão com o TOTVS RM não está configurada no servidor, os créditos seguem pela importação da aba Impostos (Lista) em Importações.",
    ],
  },
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Fechamento Mensal",
    tela: "Lançamentos Manuais",
    rota: "/fechamento-mensal/0000-00/lancamentos/controladoria",
    itens: [
      "No modal do lançamento, a lupa ao lado da Conta e a do Centro de Custo abrem a consulta das contas e dos centros, para escolher pela lista. O rótulo do Valor (R$) fica acima do campo, que ocupa metade da largura do modal.",
      "Na tabela, a Descrição e o Destino na DRE ocupam a largura toda da coluna; o texto longo termina em reticências.",
    ],
  },
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Fechamento Mensal",
    tela: "Lançamentos Manuais › Contestações",
    rota: "/fechamento-mensal/0000-00/lancamentos/contestacoes",
    itens: ["Na tabela, a Descrição e o Destino na DRE ocupam a largura toda da coluna; o texto longo termina em reticências."],
  },
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "A aba Obras saiu: a DRE de cada obra fica no Realizado por Obra › Resultados.",
      "Na aba Linhas, o aviso da data da gravação saiu; um destaque acima da tabela aparece só enquanto faltam as linhas ou as obras delas.",
      "Apurar a competência logo depois de importar o Cubo Contábil podia dobrar as partes da Reclassificação por Item (Neoprenes, EPS e PVC), porque a importação ainda estava classificando os lançamentos depois do “Concluída”. A apuração passa a esperar as importações do mês terminarem, e a classificação de uma competência roda uma de cada vez.",
      "Enquanto houver linhas recusadas do Cubo Contábil de contas já cadastradas, o Apurar e a confirmação do Fechar Competência avisam; o aviso não impede o fechamento.",
    ],
  },
  {
    publicada: "2026-12-16T22:45",
    versao: "1.25.0",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "No Novo Relatório baseado em outro, sem o Manter Imagens e Anotações, as imagens da Capa e do Encerramento vêm iguais às do relatório de origem; as das outras abas vêm vazias.",
    ],
  },
  // 16/12/2026, versão 1.24.0, pedidos do Adão de 14 a 16/12: a Fase 2 do SIG (o TOTVS RM nas Importações, a aba TOTVS RM da Central de
  // Conectividade e o Consultar RM dos Cadastros Gerais) e o Cubo Contábil no lugar do balancete; sem o Saldo do Estoque pelo RM.
  {
    publicada: "2026-12-16T10:08",
    versao: "1.24.0",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: [
      "O botão Importar Arquivo passa a se chamar Importar Dados. Ele e o Importar ou Reimportar da linha do Cubo Contábil, das Requisições, das Notas Fiscais, das Devoluções e das Saídas têm a Origem dos Dados: Arquivo Excel ou TOTVS RM. Com o TOTVS RM, “Buscar” traz os dados do mês direto do RM, pelas mesmas sentenças de onde as abas das planilhas saem, e mostra a mesma prévia; confirmada, a importação passa pelas mesmas regras da planilha e aparece no Histórico como “TOTVS RM -”. A origem TOTVS RM aparece quando a conexão com o RM está configurada no servidor.",
    ],
  },
  {
    publicada: "2026-12-16T10:08",
    versao: "1.24.0",
    processo: TODO_O_SIG,
    itens: [
      "O balancete passa a se chamar Cubo Contábil, o nome dele no RM, em todas as telas: nas Importações, na DRE e nos Resultados (o modal da conta e o extrato), nas Contestações de Gastos, nos Cadastros Gerais e nas exportações (a coluna Conta do Cubo Contábil).",
    ],
  },
  {
    publicada: "2026-12-16T10:08",
    versao: "1.24.0",
    processo: "Central de Conectividade",
    tela: "Externo",
    rota: "/central-de-conectividade/externo",
    itens: [
      "Nova aba TOTVS RM, com a permissão própria (Externo › TOTVS RM, na tela Perfis): em Informações Gerais, os dados da conexão com o RM (a senha nunca aparece) e o Testar Conexão; abaixo, as sentenças das importações do Fechamento Mensal e das sincronizações dos cadastros.",
    ],
  },
  {
    publicada: "2026-12-16T10:08",
    versao: "1.24.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/centros-de-custo",
    itens: [
      "Nas abas Centros de Custo e Contas de Resultado, o botão Consultar RM (de quem edita o cadastro) lê o cadastro do TOTVS RM e lista as diferenças com o do exercício: o que falta no SIG, o que falta no RM e os campos diferentes, com o valor de cada lado. Em cada linha, a edição abre com os valores do RM destacados, para conferir e gravar. A consulta funciona quando a conexão com o RM está configurada no servidor.",
    ],
  },
  // 15/12/2026, versão 1.23.0, pedidos do Adão de 15/12: o ícone da Reclassificação e o Criar Reclassificação na Classificação, as opções
  // da aba Cenário na largura toda e a faixa da publicação só nas publicações.
  {
    publicada: "2026-12-15T18:45",
    versao: "1.23.0",
    processo: "Fechamento Mensal",
    tela: "Classificação",
    rota: "/fechamento-mensal/0000-00/classificacao",
    itens: [
      "Na coluna Conta, a conta reclassificada mostra o número e a descrição da conta que vale, com o ícone da Reclassificação ao lado do número: o clique abre o modal com a conta original, a do balancete, e a nova, e diz de onde veio a reclassificação (Reclassificações por Conta, uma contestação ou uma Reclassificação por Contestação).",
      "Nova coluna Ações na aba Pendências, para quem edita as Reclassificações por Conta: Criar Reclassificação abre o modal Nova Reclassificação por Conta com o Centro de Custo Original e a Conta Original do lançamento, que não se editam; escolha a Conta Reclassificada e, se o centro também muda, o Centro de Custo Reclassificado. Quando o centro e a conta do lançamento já têm uma reclassificação, a ação é Editar Reclassificação e abre a existente.",
    ],
  },
  {
    publicada: "2026-12-15T18:45",
    versao: "1.23.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: ["Na aba Cenário, as opções abaixo da Descrição (Visualização, Compartilhar, Edição das Configurações e Acesso às Informações) ocupam a largura toda do quadro, como a Descrição."],
  },
  {
    publicada: "2026-12-15T18:45",
    versao: "1.23.0",
    processo: "Cenários Sintéticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/sinteticos/0/configuracoes",
    itens: ["Na aba Cenário, as opções abaixo da Descrição (Visualização, Compartilhar e Edição das Configurações) ocupam a largura toda do quadro, como a Descrição."],
  },
  {
    publicada: "2026-12-15T18:45",
    versao: "1.23.0",
    processo: TODO_O_SIG,
    itens: [
      "A faixa amarela “Publicação em andamento” aparece só nas publicações: enquanto o servidor lê um arquivo grande (como uma lista na tela Importações), as telas esperam a resposta sem mostrar a faixa.",
    ],
  },
  // 15/12/2026, versão 1.22.0, pedidos do Adão de 14 e 15/12: os Exercícios dos Cadastros Gerais, o Editar das movimentações do Quadro de
  // Lotação e o Processar com a competência aberta nas Validações das Contestações de Gastos.
  {
    publicada: "2026-12-15T12:45",
    versao: "1.22.0",
    processo: "Cadastros Gerais",
    tela: "Exercícios",
    rota: "/cadastros-gerais",
    itens: [
      "Nova tela Exercícios, a primeira dos Cadastros Gerais: cada exercício (ano) tem a sua cópia de todos os cadastros, e os atuais estão no Exercício 2026. Clique numa linha para abrir as telas Contábil, Controladoria e Analítico do exercício.",
      "Novo Exercício cria um ano vazio ou com a cópia de um exercício anterior (Com Base em). A cópia leva as Regras de Rateio com a situação de cada uma: no ano novo, marque Ativa a regra de cada chave que vale nele (por exemplo, a Produção 2027).",
      "Uma competência do Fechamento Mensal usa os cadastros do exercício do ano dela, e só se abre com ele.",
    ],
  },
  {
    publicada: "2026-12-15T12:45",
    versao: "1.22.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/regras-de-rateio",
    itens: [
      "As Regras de Rateio não têm mais vigência: cada exercício tem a regra ativa de cada chave. Marcar Ativa uma regra deixa inativa a outra da mesma chave, e os centros e as contas passam à nova.",
    ],
  },
  {
    publicada: "2026-12-15T12:45",
    versao: "1.22.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Cada cenário guarda o exercício dos Cadastros Gerais que usa: o campo Cadastros Gerais do Novo Cenário e, na aba Cenário das Configurações, o Trocar, com a prévia do que muda.",
    ],
  },
  {
    publicada: "2026-12-15T12:45",
    versao: "1.22.0",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: ["No Novo Cenário, o campo Cadastros Gerais escolhe o exercício dos cadastros que o cenário usa (a Estrutura da DRE)."],
  },
  {
    publicada: "2026-12-15T12:45",
    versao: "1.22.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "No menu Ações das Movimentações, Editar abre a movimentação no modal Editar Movimentação, com os campos e as regras da Nova Movimentação. Na de aprovação Manual, a Reprovada e a Aprovada com outra movimentação, matrícula, centro de custo, tipo ou cargo voltam a Pendente, para a nova decisão na aba Aprovações.",
      "Os centros de custo e as unidades oferecidos são os dos Cadastros Gerais do exercício do ano da competência.",
    ],
  },
  {
    publicada: "2026-12-15T12:45",
    versao: "1.22.0",
    processo: "Contestações de Gastos",
    tela: "Validações",
    rota: "/contestacoes-de-gastos/validacoes",
    itens: [
      "O Processar funciona também com a competência do Fechamento Mensal aberta: para levar ao balancete de um mês fechado as contestações acatadas dele, reabra a competência, clique em Processar, apure e feche de novo. Acatar, Recusar, Editar e Alterar Status continuam somente leitura.",
      "Nova coluna Processamento: Pronta para Processar, Aguarda Importar, Parcial, Processada ou Fora do SIG, com o detalhe (a competência aberta ou fechada, ou onde ficou a correção). O Exportar leva o Processamento e o detalhe.",
    ],
  },
  // 14/12/2026, versão 1.21.0, pedidos do Adão de 14/12: os Gráficos dos Relatórios Executivos e dos Painéis de Bordo, os indicadores do
  // Cálculo do Sistema em fórmulas, o Tipo de Verificação Por Unidade, o Editar Valor dos cenários e os exercícios dos cenários desde 2024.
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "Novo grupo Gráficos no Adicionar: Barras, Área c/ Linhas, Radar, Pizza/Rosca e Atingimento. O modal Adicionar Gráfico tem duas origens: Dados do SIG — o Realizado e os cenários marcados (Forecast, Orçado, Vendido e Anterior), nos Meses, no Mês ou no Acumulado, com as séries montadas como a Metodologia dos indicadores (Linha da DRE ou Indicador) — ou Tabela, digitada; a Prévia mostra o gráfico como fica.",
      "Uma tabela copiada do Excel e colada na página (Ctrl+V) abre o Colar como Gráfico, com os tipos em ícones grandes.",
      "No menu da edição do gráfico, a engrenagem (Editar Gráfico) muda o título, os rótulos, a legenda, a escala, as casas decimais e as opções de cada tipo (a Abertura da Rosca, as faixas do Atingimento); ao lado, Editar Dados muda as séries ou a tabela, e Alterar Gráfico troca o tipo. Cada série, linha ou coluna tem a cor da paleta padrão, e cada fatia da Pizza/Rosca, a Espessura da Fatia.",
    ],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Painéis e Apresentações",
    tela: "Painel de Bordo",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Os Gráficos dos Relatórios Executivos também nos painéis: o grupo Gráficos no Adicionar (Barras, Área c/ Linhas, Radar, Pizza/Rosca e Atingimento), com os Dados do SIG ou uma Tabela, e o Colar como Gráfico de uma tabela do Excel.",
    ],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Os sete indicadores que eram calculados pelo sistema agora têm a fórmula, escrita por extenso na Metodologia, com os mesmos valores: as Eficiências da Operação: MO Direta, Indireta e Geral Total (a Receita Líquida do Pré-Fabricado da Matriz e da Filial ÷ o Quadro de Lotação ÷ 1000; no acumulado, as eficiências da Matriz e da Filial ponderadas pela receita de cada uma), as Médias Móveis da Demanda Gerada e Expedida (a Demanda e a Expedição (Vol.): Total ÷ a Meta: Produção (Vol.): Total, ponderadas pela venda e pela expedição) e os Atingimentos do FCOL e da MC Acumulados (o acumulado ÷ a meta acumulada).",
      "Sem o aviso “Para reordenar arrastando as linhas, limpe os filtros e a ordem das colunas” embaixo das tabelas; a dica da alça de arrastar continua explicando.",
    ],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/contas-de-resultado",
    itens: [
      "Contas de Resultado: novo Tipo de Verificação Por Unidade (para o plano de contas de 2027): a unidade da Regra de Rateio do centro de custo (Matriz, Filial, Serviços, Despesas, RN, Extra-Operacional ou Leben; na regra Unidade, pela filial do movimento) precisa ser a mesma da Regra de Rateio da conta.",
      "O tipo Total passou a se chamar Departamento e Atribuição.",
    ],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Fechamento Mensal",
    tela: "Classificação",
    rota: "/fechamento-mensal/0000-00/classificacao",
    itens: [
      "Nova pendência <UNI.!> Unidade: na conta de Tipo de Verificação Por Unidade, o movimento cujo centro de custo é de outra unidade.",
    ],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "No modal Editar Valor, o Valor Recalculado aparece em cinza e some quando se digita (como o exemplo do Reajuste (%)); o valor digitado ganha o milhar (1.500,50) e, ao sair do campo, duas casas.",
    ],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "No modal Editar Valor, o Valor Recalculado aparece em cinza e some quando se digita; o valor digitado ganha o milhar (1.500,50) e, ao sair do campo, duas casas.",
    ],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: ["No Novo Cenário, os exercícios vão de 2024 a dois anos depois do atual."],
  },
  {
    publicada: "2026-12-14T16:45",
    versao: "1.21.0",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: ["No Novo Cenário, os exercícios vão de 2024 a dois anos depois do atual."],
  },
  // 14/12/2026, versão 1.20.0, pedidos do Adão de 14/12: a Criar Reclassificação das Validações e a aba Reclassificações por Contestação, o
  // Voltar ao Topo no centro do alto e os Créditos e Estornos seguindo as Reclassificações por Item.
  {
    publicada: "2026-12-14T11:45",
    versao: "1.20.0",
    processo: "Contestações de Gastos",
    tela: "Validações",
    rota: "/contestacoes-de-gastos/validacoes",
    itens: [
      "No menu da coluna Ações, Criar Reclassificação (na contestação de um movimento inteiro) abre o modal da regra que repete a contestação nos fechamentos seguintes: o Fornecedor, o Centro de Custo Antigo e a Conta de Resultado Antiga vêm da contestação, bloqueados; o Centro de Custo Novo e a Conta de Resultado Nova (com a busca e a lupa) e a Vigência (De) vêm preenchidos; a Vigência (Até) fica em branco, sem data limite. O Gravar leva a regra para Cadastros Gerais › Contábil › Reclassificações por Contestação.",
    ],
  },
  {
    publicada: "2026-12-14T11:45",
    versao: "1.20.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/reclassificacoes-por-contestacao",
    itens: [
      "Nova aba Reclassificações por Contestação, com as regras criadas nas Validações das Contestações de Gastos: na classificação de cada competência da vigência (a importação do balancete, a apuração e a reapuração), os movimentos do fornecedor no centro de custo e na conta de resultado antigos (os do balancete do RM) vão para o centro e a conta novos. O lápis edita o centro novo, a conta nova e a vigência, e exclui a regra.",
      "Os movimentos reclassificados por contestação não se contestam: no Balancete e na Pesquisa, a etiqueta Reclassificação por Contestação fica no lugar do Contestar, e o ícone ao lado do centro e da conta corrigidos mostra os originais.",
    ],
  },
  {
    publicada: "2026-12-14T11:45",
    versao: "1.20.0",
    processo: TODO_O_SIG,
    itens: [
      "Com a tela rolada para baixo, o botão Voltar ao Topo aparece sozinho, no centro do alto da tela, logo abaixo da parte fixa (a linha do título ou os rótulos da tabela), sem cobrir os botões de ação das tabelas.",
    ],
  },
  {
    publicada: "2026-12-14T11:45",
    versao: "1.20.0",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "Na aba Impostos, o Creditado e o Estornado de uma conta de origem de uma Reclassificação por Item (como Materiais Aplicados) se dividem entre ela e a conta de destino (Neoprenes, EPS e PVC), na proporção do valor que ficou em cada uma no mês: as duas ficam com o mesmo %, e a soma é a importada.",
    ],
  },
  {
    publicada: "2026-12-14T11:45",
    versao: "1.20.0",
    processo: "Realizado por Obra",
    tela: "Premissas",
    rota: "/realizado-por-obra/premissas",
    itens: ["Na aba Créditos e Estornos, a conta de destino de uma Reclassificação por Item fica com o mesmo % de Creditado e de Estornado da conta de origem, e os Resultados usam esses percentuais nos custos das duas."],
  },
  // 13/12/2026, versão 1.19.0, pedidos do Adão de 13/12: a Composição do Valor em seções, com as Regras de Rateio e os meses, em todas as
  // abas dos Resultados dos analíticos.
  {
    publicada: "2026-12-13T11:30",
    versao: "1.19.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "O clique no valor de um mês abre a Composição do Valor em todas as abas: no Consolidado e nas unidades, as premissas de cada linha, os grupos de centros de custo, os investimentos e as tabelas da Depreciação Base e do Extra-Operacional (no Consolidado, com a unidade de cada parte); na aba Departamentos, a linha de um grupo de centros mostra o valor dele em cada unidade e conta do departamento; na aba Centros de Custo, para onde vai o valor de cada conta do grupo (o destino, o rateio e o percentual).",
      "A Composição do Valor separa as partes como os extratos do realizado: as Alocações Diretas, uma Alocações Indiretas por rateio (Projeto, Produção, Metalurgia, Armadura e Acompanhamento, com o percentual do destino no mês) e o Ajuste à DRE Gravada (os reajustes e as alterações ainda sem Recalcular), cada uma com o total.",
      "No rodapé da Composição do Valor: o botão Regras de Rateio, com as regras do cenário no mês (em cada chave, os destinos com o percentual e a base das Premissas e os grupos de centros que a usam; e os rateios diretos), o mês anterior e o seguinte, sem fechar o modal, e o Exportar, com a Alocação de cada parte.",
      "Na aba Linhas, as linhas dos Custos de Serviços (CS) e das receitas de serviços de uma linha de Serviços abrem a Composição do Valor, que antes dava erro.",
    ],
  },
  // 13/12/2026, versão 1.18.0, pedidos do Adão de 11 e 12/12: as Premissas por linha e na largura da tela, as listas na lupa, o Voltar ao
  // Topo, o arraste com espera, as Tabelas com Apenas Acumulado, a Referência dos Painéis, a Jornada por colaborador e as Reclassificações
  // por Item.
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: TODO_O_SIG,
    itens: [
      "Com a tela rolada para baixo, leve o mouse para junto da barra de rolagem vertical: aparece o botão cinza Voltar ao Topo, ao lado da barra e na altura do mouse, que leva a tela de volta ao topo.",
    ],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Nas abas Matriz, Filial e Serviços, cada linha de produto ou de obra tem a sua tabela — na Matriz e na Filial, uma para a Global e outra para a Mercantil (Estrutura (Global), Estrutura (Mercantil)…) —, com o nome na barra de ações, que flutua sobre a tabela ao rolar a tela. As seções (Jornada, Produção e Serviços, Receita Operacional, Custos, Despesas Variáveis de Venda e Resultado das Premissas) ficam no amarelo e se recolhem pela seta; os custos vêm em subgrupos (MOT, MP, GGV e Estoque), com os totais. No fim, a tabela do Total da unidade.",
      "O botão de níveis (Totais, Volumes e Unitários) vale para todas as tabelas da aba. A Jornada é a da unidade e venda: alterá-la na tabela de uma linha a altera em todas as linhas da mesma venda.",
      "Todas as abas cabem na largura da tela, sem a rolagem lateral: em Matriz, Filial e Serviços, sem a coluna Média; nos Centros de Custo, a lista dos grupos fica na lupa antes do nome do grupo, com a busca.",
      "Na aba Investimentos, a lista tem os filtros nos rótulos e mostra o Nome de Referência, o Centro de Custo, a Conta, o Início, os valores, a Vida Útil, a Depreciação Mensal e quem incluiu; o Exportar leva todas as colunas.",
    ],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: ["O modal Congelar Versão não mostra mais o erro de uma tentativa anterior ao ser aberto de novo."],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Fechamento Mensal",
    tela: "DRE",
    rota: DRE,
    itens: [
      "Na aba Centros de Custo, a lista dos centros fica na lupa antes do nome, no rótulo da tabela, com a busca: a tabela ocupa a largura toda da tela. O mesmo nas Linhas.",
      "No Balancete de um lançamento sem centro de custo (aba Sem Centros de Custo), os movimentos dos centros de obra não aparecem mais.",
    ],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["Nas abas Centros de Custo e Linhas, a lista fica na lupa antes do nome, no rótulo da tabela, com a busca: a tabela ocupa a largura toda da tela."],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: ["Nas abas Centros de Custo e Linhas, a lista fica na lupa antes do nome, no rótulo da tabela, com a busca."],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: ["Nas abas Centros de Custo e Linhas, a lista fica na lupa antes do nome, no rótulo da tabela, com a busca."],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Realizado por Obra",
    tela: "Premissas",
    rota: "/realizado-por-obra/premissas",
    itens: ["Em Rateios por Linha, a lista das linhas fica na lupa antes do nome, no rótulo da tabela, com a busca."],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Comparativos de Resultados",
    tela: "Resultados",
    rota: "/comparativos-de-resultados",
    itens: ["Nas abas Centros de Custo e Linhas, a lista fica na lupa antes do nome, no rótulo da tabela, com a busca."],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "Ao arrastar um bloco, ele passa por cima dos outros: só empurra o de baixo quando o topo dele chega ao topo do outro e fica ali por meio segundo. Um clique na borda, sem mover o mouse, não muda mais nada (antes, o bloco abaixo do limite da página trocava de lugar com outro).",
      "Nas Tabelas Padrão e PROVA, o grupo Meses e Acumulado (antes, Meses Anteriores) ganhou a opção Apenas Acumulado: nenhum mês, só os totais do exercício.",
    ],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Painéis e Apresentações",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "No Novo Painel (e nas Configurações / Geral), a Referência: Realizado (a Competência, como antes) ou Cenários — a Lista de Cenários, com os públicos congelados, e o Mês. Com um cenário, os cards e as tabelas trazem os valores dele até o mês, com a descrição dele (Orçado, Vendido, Forecast ou Anterior) no lugar do “Realizado”; as comparações continuam as da aba Comparativos. A lista dos painéis ganhou a coluna Referência.",
      "Ao arrastar um bloco, ele só empurra o de baixo quando o topo dele chega ao topo do outro e fica ali por meio segundo; um clique na borda não muda mais nada. Nas Tabelas, a opção Apenas Acumulado.",
    ],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "A aba Jornada passa a ter uma linha por colaborador, com a Matrícula na primeira coluna, e as colunas Assiduidade (Sim ou Não) e Refeições no lugar das Horas Extras e das Faltas.",
    ],
  },
  {
    publicada: "2026-12-13T09:00",
    versao: "1.18.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/reclassificacoes-por-item",
    itens: [
      "A aba Reclassificações por Item: cada regra leva, nos movimentos das Contas da DRE de origem, a parte dos itens dos produtos escolhidos (pelas requisições e pelas notas fiscais do movimento) para a Conta da DRE de destino; o resto do movimento fica onde estava. O movimento reclassificado por item ganha a etiqueta Reclassificação por Item e não se contesta.",
    ],
  },
  // 11/12/2026, versão 1.17.0, pedidos do Adão de 10 e 11/12: o modal Redistribuição de Gastos (vários departamentos e unidades, as
  // Contas da DRE e os Fornecedores em tabelas, a lupa dos fornecedores) e as Classificações pelo Tipo de Movimentação.
  {
    publicada: "2026-12-11T10:45",
    versao: "1.17.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/redistribuicoes-de-gastos",
    itens: [
      "No modal Redistribuição de Gastos, o Departamento da DRE e a Unidade são listas de marcar: a regra vale em um ou mais departamentos (nenhum marcado: todos), e as unidades marcadas filtram as contas oferecidas.",
      "As Contas da DRE escolhidas ficam numa tabela logo abaixo do campo (o Departamento, a Atribuição e a Conta da DRE, com os filtros nos rótulos), e o X tira cada uma.",
      "Em Fornecedores, a lupa ao lado do campo abre todos os fornecedores com movimentos nas contas escolhidas, com os filtros nos rótulos e o Total Realizado: marque e use Incluir Marcados. O modal mostra só os selecionados, numa tabela com o Total Realizado e o X de cada um.",
      "Em Redistribuir Para, o Percentual de cada centro fica à direita, e a Soma dos percentuais aparece no fim do modal, à direita da caixa Ativa.",
    ],
  },
  {
    publicada: "2026-12-11T10:45",
    versao: "1.17.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na aba Redistribuições de Gastos, o modal é o mesmo dos Cadastros Gerais: um ou mais departamentos e unidades, as Contas da DRE e os Fornecedores em tabelas, a lupa dos fornecedores com o Total Realizado e a Soma ao lado da caixa Ativa.",
    ],
  },
  {
    publicada: "2026-12-11T10:45",
    versao: "1.17.0",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/classificacoes",
    itens: [
      "Nas Classificações, o campo e a coluna Movimentação dão lugar ao Tipo de Movimentação (Admissão, Demissão ou Atualização): cada classificação vale em todas as movimentações desse tipo. As classificações cadastradas ficaram com o Tipo de Movimentação da movimentação delas.",
    ],
  },
  {
    publicada: "2026-12-11T10:45",
    versao: "1.17.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "No modal Nova Movimentação, o primeiro campo se chama Movimentação, e a lista da Classificação traz as classificações do Tipo de Movimentação da movimentação escolhida.",
    ],
  },
  // 10/12/2026, versão 1.16.0, pedidos do Adão de 09 e 10/12: a Atualização nas Movimentações e a matrícula que traz o centro, o tipo e o
  // cargo do Quadro de Lotação vigente, as linhas por percentual (Outros e Estacas), o Tipo de Verificação das Contas de Resultado e as
  // divisas internas mais escuras nas tabelas da DRE.
  {
    publicada: "2026-12-10T12:20",
    versao: "1.16.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "No modal Nova Movimentação, a Matrícula vem logo depois da Data, com a lupa que abre o Quadro de Lotação vigente. O Centro de Custo, o Tipo e o Cargo vêm do colaborador da matrícula e ficam travados, menos na Atualização. O Desligamento e a Atualização pedem uma matrícula do quadro; na Admissão, os campos ficam livres, e a matrícula não pode ser de alguém do quadro. Uma matrícula com movimentação Pendente só recebe outra depois da decisão dela, na aba Aprovações.",
      "A Atualização troca o centro de custo, o tipo ou o cargo do colaborador: ele sai da linha de antes e entra na nova, no quadro e no Realizado. A tabela das Movimentações mostra o que era antes, abaixo do novo, e o Exportar traz as colunas de antes. Na tabela, as colunas ficam na ordem do modal: Matrícula, Tipo e Centro de Custo.",
      "Correção: quando o Lançamento Inicial é de um mês anterior ao da primeira competência, o quadro dela parte do Lançamento Inicial, no Quadro de Lotação, no Realizado e no Painel de Bordo (antes, ficava vazio).",
    ],
  },
  {
    publicada: "2026-12-10T12:20",
    versao: "1.16.0",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/movimentacoes",
    itens: [
      "No cadastro das Movimentações, o Tipo de Movimentação ganha a Atualização (a troca de centro de custo, tipo ou cargo), que não conta como entrada nem como saída. Para usar a Atualização no Quadro de Lotação, cadastre uma movimentação com esse Tipo de Movimentação.",
    ],
  },
  {
    publicada: "2026-12-10T12:20",
    versao: "1.16.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Outros (Serviços) e Estacas (Filial) são linhas por percentual: na seção Produção e Serviços, só o Volume no Mês (%), que se digita ou se importa (o percentual alocado no mês às obras planejadas); os valores das contas delas ficam em R$ por 1%. As Estacas ficam sem a armadura e a metalurgia.",
      "Os cenários congelados ou marcados continuam com as premissas de antes e calculam como antes. Os editáveis foram convertidos com os mesmos valores, e os Resultados mudam só no Recalcular.",
    ],
  },
  {
    publicada: "2026-12-10T12:20",
    versao: "1.16.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/contas-de-resultado",
    itens: [
      "Em Contas de Resultado, o campo e a coluna Tipo de Verificação (Total, Só Departamento ou Só Atribuição), que dizem o que a Classificação dos fechamentos confere nos lançamentos da conta. Todas as contas estão com Total, que confere os dois, como sempre.",
    ],
  },
  {
    publicada: "2026-12-10T12:20",
    versao: "1.16.0",
    processo: "Fechamento Mensal",
    tela: "Classificação",
    rota: "/fechamento-mensal/0000-00/classificacao",
    itens: [
      "Nas contas com o Tipo de Verificação Só Departamento, a Classificação não confere a atribuição do centro de custo; nas com Só Atribuição, não confere o departamento.",
    ],
  },
  {
    publicada: "2026-12-10T12:20",
    versao: "1.16.0",
    processo: TODO_O_SIG,
    itens: [
      "Nas tabelas da DRE, as linhas internas das colunas de rótulo preto, cinza e amarelo escuro (como o Orçado, o Forecast e o Vendido) ficam um pouco mais escuras, para as linhas não se confundirem com o fundo.",
    ],
  },
  // 09/12/2026, versão 1.15.0, pedidos do Adão da tarde: o tempo de empresa dos desligados, o Painel de Bordo da Gestão de Colaboradores
  // (a aba Operação no lugar da Indicadores, só os ativos nos Resultados, o Filtrar Resultados) e os modais sem os textos explicativos.
  {
    publicada: "2026-12-09T14:20",
    versao: "1.15.0",
    processo: "Gestão de Colaboradores",
    tela: "Painel de Bordo",
    rota: "/gestao-de-colaboradores/painel-de-bordo/resultados",
    itens: [
      "A aba Indicadores saiu, e entrou a aba Operação: os indicadores ativos do cadastro com os Movimentos do Quadro de Lotação na Metodologia, como Admissões e Desligamentos, num card padrão cada.",
      "Na aba Resultados, só os indicadores ativos no cadastro dos indicadores.",
      "O botão Filtrar Resultados filtra as duas abas por Unidade, Centro de Custo e Classificação (cada campo abre a tabela, com os filtros nos rótulos e as caixas de marcar) e por Tempo de Empresa (Mínimo e Máximo, em meses). Com filtros, o aviso acima dos cards diz o que está filtrado, e a Comparação com o cenário some.",
    ],
  },
  {
    publicada: "2026-12-09T14:20",
    versao: "1.15.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "Ao registrar um desligamento, o SIG calcula e grava o tempo de empresa do colaborador, em meses completos da Data de Admissão à data da movimentação. A tabela das Movimentações o mostra abaixo da admissão, e o Exportar, numa coluna própria.",
    ],
  },
  {
    publicada: "2026-12-09T14:20",
    versao: "1.15.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "No modal dos indicadores, os textos explicativos sob os campos saíram (as explicações estão no Como Usar da tela), a Numeração saiu, e o Nome ocupa as duas colunas.",
    ],
  },
  // 09/12/2026, versão 1.14.0, pedido do Adão: o Tipo de Movimentação (Admissão ou Demissão) no cadastro das Movimentações e, no
  // modal das Movimentações do Quadro de Lotação, sem a Reposição, com a Origem e a Data de Admissão só na Demissão.
  {
    publicada: "2026-12-09T12:00",
    versao: "1.14.0",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/movimentacoes",
    itens: [
      "Em Movimentações, o campo Tipo de Movimentação (Admissão ou Demissão), ao lado do nome da movimentação, no modal, na tabela e no Exportar. As movimentações já cadastradas vieram preenchidas: as de Desligamento como Demissão e as de Admissão como Admissão. Na Demissão, o registro da movimentação no Quadro de Lotação pede a Origem e a Data de Admissão.",
    ],
  },
  {
    publicada: "2026-12-09T12:00",
    versao: "1.14.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "No modal das Movimentações, saiu a Reposição, e a Matrícula ficou no lugar dela, ao lado da Data da Movimentação. A tabela e o Exportar não têm mais a coluna Reposição.",
      "A Origem e a Data de Admissão aparecem sempre no modal, mas só se preenchem (e são obrigatórias) nas movimentações com o Tipo de Movimentação Demissão no cadastro; nas demais, ficam desabilitadas.",
    ],
  },
  // 09/12/2026, versão 1.13.1 (correção), pedido do Adão: a mão de obra das médias vai junto quando os grupos de centros se juntam.
  {
    publicada: "2026-12-09T09:05",
    versao: "1.13.1",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Em Centros de Custo, ao levar o último centro de um grupo para outro grupo, a mão de obra das médias do grupo que sai (as Remunerações e os Encargos e Benefícios do Replicar Médias) vai junto: o grupo que recebe fica com elas pela Média de Referência somada. O aviso antes de gravar e o Histórico dizem isso.",
    ],
  },
  // 08/12/2026, versão 1.13.0, pedidos do Adão da noite: a Matrícula e a Reposição na Gestão de Colaboradores e a Média de Referência
  // que segue os centros de custo nos cenários analíticos.
  {
    publicada: "2026-12-08T19:20",
    versao: "1.13.0",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/lancamento-inicial",
    itens: [
      "No Lançamento Inicial, a Matrícula (opcional: um número inteiro que não se repete), depois do Tipo, no modal, na tabela, no Exportar e no Importar.",
      "O Excel do Exportar do Lançamento Inicial volta pelo Importar sem ajustes.",
    ],
  },
  {
    publicada: "2026-12-08T19:20",
    versao: "1.13.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "No modal das Movimentações, saiu o Gerar Vaga em Aberto e entraram a Reposição (Sim ou Não), a Matrícula, ao lado do Tipo, e, nos desligamentos, a Data de Admissão. A tabela e o Exportar trazem as colunas novas.",
    ],
  },
  {
    publicada: "2026-12-08T19:20",
    versao: "1.13.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Em Centros de Custo, quando o último centro de um grupo vai para outro grupo, a Média de Referência do grupo que sai soma-se à do grupo que recebe. Na Referência por outro cenário, cada grupo de origem vai ao grupo do cenário com os mesmos centros de custo.",
    ],
  },
  // 08/12/2026, versão 1.12.0, pedidos do Adão da tarde e da noite: as Reclassificações em Cadastros Gerais › Contábil (com o Centro de
  // Custo Reclassificado), os Comparativos de Resultados (Configurar, recolher, mês compartilhado), as comparações das abas Departamentos,
  // Centros de Custo e Linhas, só os cenários congelados nas listas de escolha e o menu.
  {
    publicada: "2026-12-08T18:25",
    versao: "1.12.0",
    processo: TODO_O_SIG,
    itens: [
      "Nos Processos Auxiliares, a Gestão da Segurança e a Auditoria de Investimentos ficam logo abaixo da Gestão de Colaboradores, e os Inventários e Cíclicas e a Ociosidade do Maquinário saíram do menu.",
      "Na lista da Tela Inicial do menu do usuário, meia linha de espaço antes do nome de cada grupo.",
      "As listas em que se escolhe um cenário como referência ou comparação trazem só os cenários com a versão congelada (Congelar Versão, em Configurações / Cenário): a Referência e o Escolher Cenário Comparado das Configurações dos cenários, o Copiar de do Novo Cenário, as Comparações dos Relatórios Executivos e dos Painéis e Apresentações, a Comparação de Resultados Empresariais e do Quadro de Lotação e os valores dos Comparativos de Resultados. As escolhas já feitas continuam valendo.",
    ],
  },
  {
    publicada: "2026-12-08T18:25",
    versao: "1.12.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/reclassificacoes-por-conta",
    itens: [
      "As abas Por Conta e Por Fornecedor saíram de Cadastros da Apuração e agora são as abas Reclassificações por Conta e Reclassificações por Fornecedor da tela Contábil, depois de Contas de Resultado. Quem tinha acesso continua com o mesmo acesso.",
      "Nas Reclassificações por Conta, o modal ganhou o Centro de Custo Reclassificado: o lançamento do Centro de Custo Original na Conta Original passa a valer no Centro de Custo Reclassificado e na Conta Reclassificada, que mostra só as contas do departamento do centro escolhido e as do Extra-Operacional. Cada campo tem a busca e a lupa, como no Contestar. As reclassificações existentes ficaram com o centro reclassificado igual ao original.",
      "As tabelas das Reclassificações por Conta e por Fornecedor ficam sem a coluna Motivo; o motivo fica no modal.",
    ],
  },
  {
    publicada: "2026-12-08T18:25",
    versao: "1.12.0",
    processo: "Comparativos de Resultados",
    tela: "Resultados",
    rota: "/comparativos-de-resultados",
    itens: [
      "O botão Configurar, em amarelo-ouro, antes do Exportar, abre o modal Configurar Comparativo: o Nome, os Valores de Referência, os Valores para Comparação e a Visualização e, no fim, os Gráficos (o Período, os Rótulos e o Tipo). Quem não altera o comparativo também usa o Configurar, para os Gráficos.",
      "Saíram o campo Exercício (o exercício é o da referência) e o destaque com os nomes dos cenários; a legenda mostra as cores das colunas. O mês escolhido vale também no Painel de Bordo do comparativo.",
      "Os Centros de Custo e as Linhas trazem as comparações, e, com duas a quatro comparações, cada uma ganha a Diferença e o Atingimento depois do total dela, na cor dela. O botão de seta recolhe todos os meses e mostra a tabela do total em diante.",
    ],
  },
  {
    publicada: "2026-12-08T18:25",
    versao: "1.12.0",
    processo: "Comparativos de Resultados",
    tela: "Painel de Bordo",
    rota: "/comparativos-de-resultados",
    itens: [
      "O botão Configurar, em amarelo-ouro, antes do Exportar, substitui o Configurar Gráficos e abre o modal Configurar Comparativo, com os Gráficos no fim. Saiu o destaque com os nomes dos cenários, e o mês escolhido vale também na tela Resultados.",
    ],
  },
  {
    publicada: "2026-12-08T18:25",
    versao: "1.12.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "As abas Departamentos, Centros de Custo e Linhas seguem as mesmas regras de comparação das outras abas: na Comparação Padrão, o comparado e as variações; na PROVA, cada cenário lado a lado. Um cenário sintético, sem centros de custo nem linhas, fica fora da tabela, com um aviso. As colunas Diferença, Atingimento e Eficiência ficam na cor do cenário comparado.",
      "Na Comparação PROVA, cada cenário ganha a Diferença e o Atingimento depois do total dele.",
    ],
  },
  {
    publicada: "2026-12-08T18:25",
    versao: "1.12.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "As colunas Diferença, Atingimento e Eficiência ficam na cor do cenário comparado.",
    ],
  },
  {
    publicada: "2026-12-08T18:25",
    versao: "1.12.0",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "As colunas Diferença, Atingimento e Eficiência ficam na cor do cenário comparado.",
    ],
  },
  // 08/12/2026, versão 1.11.0, pedidos do Adão de 07 e 08/12: a Reformulação dos Indicadores (os cinco tipos), os Comparativos de
  // Resultados, a Depreciação em DL, DT e DC, os meses no rodapé dos extratos, as receitas de Serviços no Extrato da Linha, o Excluir
  // Selecionados dos investimentos e os totais dos colaboradores numa linha.
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Comparativos de Resultados",
    rota: "/comparativos-de-resultados",
    itens: [
      "Novo processo nas Análises Gerenciais, acima dos Cenários Analíticos: cada comparativo tem os Valores de Referência (o realizado de um exercício ou um cenário), até quatro Valores para Comparação e a visualização Particular ou Pública.",
      "Cada comparativo abre as telas Resultados e Painel de Bordo, como as de Resultados Empresariais, com os valores escolhidos lado a lado (sem a Comparação, o Pesquisar e os extratos), e o Exportar em Excel ou PDF.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "No centro do rodapé dos extratos, os botões do mês anterior e do seguinte (“< Maio” e “Julho >”) abrem o mesmo extrato no outro mês, só entre os meses fechados com valor. Vale nos lançamentos de origem, nas listas por obra e no Extrato da Linha.",
      "Na aba Linhas, o extrato da Receita de Serviços da Vedação e das complementares mostra os andamentos e as receitas das medições da linha; o da Montagem, o saldo: os lançamentos de serviços de montagem, menos os impostos (na receita líquida), a Vedação e as complementares.",
      "Nas Despesas de Logística, Técnicas e Comerciais, a nova Depreciação do Patrimônio, como a das Despesas Administrativas, zerada até uma conta contábil ser ligada a ela. O Consolidado mostra também as linhas sem valor no mês.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "A aba Variações e uma aba por tipo de indicador (Resultados, Performance, Eficiência, Operação e Precificação), com os cards agrupados por departamento, no lugar das abas Indicadores e Custos Operacionais. Os Custos Operacionais são os indicadores de Precificação (R$/dia e R$/m³).",
      "Os cards ficaram 25% mais altos, e os rótulos das colunas cabem neles. O Exportar baixa os indicadores da aba aberta.",
      "No centro do rodapé do extrato da aba Variações, os botões do mês anterior e do seguinte.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Fechamento Mensal",
    tela: "Painel de Bordo",
    rota: "/fechamento-mensal/0000-00/painel-de-bordo",
    itens: [
      "A tela Totais virou o Painel de Bordo, depois de Resultados: a aba Variações e uma aba por tipo de indicador, em cards.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "A etapa Linhas virou a aba Linhas, depois de Centros de Custo, com o Gravar das linhas no cabeçalho da tela; os Rateios da tela Totais viraram a aba Rateios, antes de Impostos.",
      "Na aba Centros de Custo, os Sem Centro de Custo ficam no topo da lista.",
      "Nas Despesas de Logística, Técnicas e Comerciais, a nova Depreciação do Patrimônio, zerada até uma conta contábil ser ligada a ela. O Consolidado mostra também as linhas sem valor no mês.",
      "Na aba Linhas, o extrato da Receita de Serviços da Vedação, das complementares e da Montagem mostra as medições da linha ou o saldo, como em Resultados Empresariais.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Realizado por Obra",
    tela: "Painel de Bordo",
    rota: "/realizado-por-obra/painel-de-bordo",
    itens: [
      "Nova tela Painel de Bordo, depois de Resultados: os indicadores da venda escolhida, em cards, uma aba por tipo de indicador.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: [
      "No centro do rodapé dos extratos, os botões do mês anterior e do seguinte (“< Maio” e “Julho >”) abrem o mesmo extrato no outro mês, só entre os meses fechados com valor.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Realizado por Obra",
    tela: "Premissas",
    rota: "/realizado-por-obra/premissas",
    itens: [
      "Na aba Rateios por Linha, no centro do rodapé do Extrato do Rateio, os botões do mês anterior e do seguinte.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Investimentos, a depreciação de um investimento de Despesas da Logística, do Técnico ou do Comercial vai para a Depreciação do Patrimônio do departamento dele (a coluna Conta mostra a sigla: “Depreciação do Patrimônio (DC)”); a do Administrativo e a sem Departamento continuam nas Despesas Administrativas. Os cenários com esses investimentos ficam com o Recalcular pendente.",
      "Na aba Investimentos, o botão Excluir Selecionados fica antes do Novo Investimento.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Nas abas Departamentos e Centros de Custo, a depreciação de um investimento de Despesas com Centro de Custo entra no grupo dele, na conta do departamento. Com um cenário comparado sintético, a tela mostra todas as linhas da visão, com zero nas que o cenário não tem.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Cenários Analíticos",
    tela: "Painel de Bordo",
    rota: "/cenarios-e-projecoes/analiticos/0/painel-de-bordo",
    itens: [
      "A aba Variações e uma aba por tipo de indicador (Resultados, Performance, Eficiência, Operação e Precificação), agrupados por departamento, no lugar das abas Indicadores e Custos Operacionais.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Cenários Sintéticos",
    tela: "Painel de Bordo",
    rota: "/cenarios-e-projecoes/sinteticos/0/painel-de-bordo",
    itens: [
      "A aba Variações e uma aba por tipo de indicador (Resultados, Performance, Eficiência, Operação e Precificação), agrupados por departamento, no lugar das abas Indicadores e Custos Operacionais.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "A tela mostra todas as linhas da visão, com zero nas que o cenário não tem (como a nova Depreciação do Patrimônio das Despesas de Logística, Técnicas e Comerciais).",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Uma aba por tipo de indicador (Resultados, Performance, Eficiência, Operação e Precificação), no lugar das abas Painel de Bordo e Indicadores. Cada indicador tem o Departamento (vazio, o Consolidado) no lugar do Grupo.",
      "A ordem vale dentro do tipo e do departamento e muda arrastando a linha pela alça. O Nome é único entre todas as abas.",
      "O Percentual sob o Valor (a fórmula e as casas decimais) passou dos itens do Painel de Bordo para os indicadores: o card o mostra sob o valor, com o rótulo (/RL).",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "O Adicionar Cards Padrão lista os indicadores por tipo (Resultados, Performance, Eficiência, Operação e Precificação), com o Departamento de cada um.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Painéis e Apresentações",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Os cards do antigo cadastro do Painel de Bordo viraram cards de indicador, com o mesmo gráfico, os mesmos dados e as mesmas opções.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: [
      "As APIs dos indicadores dos Painéis de Bordo têm o parâmetro aba (resultados, performance, eficiencia, operacao ou precificacao) e trazem os tipos que o perfil lê; os Custos Operacionais pedem a aba Precificação.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/lancamento-inicial",
    itens: [
      "No Lançamento Inicial, os totais ficam num card só, numa linha: o Total, os colaboradores de cada unidade e os de cada departamento, com o percentual do total.",
    ],
  },
  {
    publicada: "2026-12-08T15:30",
    versao: "1.11.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "Na aba Realizado, os colaboradores do fim do mês ficam num card só, numa linha: o Total, os de cada unidade e os de cada departamento, com o percentual do total.",
    ],
  },
  // 07/12/2026, versão 1.10.0, pedidos do Adão da noite: a aba Linhas dos Resultados dos analíticos (com a Composição do Valor e o comparativo
  // com um comparado analítico) e o Departamento em todas as unidades dos investimentos.
  {
    publicada: "2026-12-07T17:45",
    versao: "1.10.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Nova aba Linhas, depois de Centros de Custo: a DRE de cada linha de produto e de obra, da receita à Margem de Contribuição, pelos critérios da aba Linhas de Resultados Empresariais, com as premissas e as regras do cenário. O que as Premissas dão a cada linha fica nela, e os grupos de centros de custo vão às linhas pela Regra de Rateio do grupo (sem ela, pela regra da conta e, por último, pelo volume da unidade).",
      "O valor de um mês abre a Composição do Valor: as partes que o formaram (a premissa da linha, cada centro de custo e investimento, com a regra que o dividiu entre as linhas, e o ajuste à DRE gravada), com o Exportar no canto do modal.",
      "Com um cenário comparado analítico, a aba Linhas traz o comparativo (o total da linha no comparado, a Diferença, o Atingimento e a Eficiência). O Exportar baixa a linha atual ou todas as linhas, em Excel ou PDF.",
    ],
  },
  {
    publicada: "2026-12-07T17:45",
    versao: "1.10.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Investimentos, o campo Departamento aparece em todas as unidades (Produção na Matriz e na Filial, Serviços em Serviços, escolhido em Despesas), e o Centro de Custo mostra só os centros do Departamento; também na lista e na planilha.",
    ],
  },
  // 07/12/2026, versão 1.9.0, pedidos do Adão do mesmo dia: a versão do SIG, a tela Premissas do Realizado por Obra (Rateios por
  // Linha e Créditos e Estornos), as cores dos totais e dos grupos de indicadores, os Cargos, a Depreciação do Patrimônio nos centros
  // de custo dos analíticos, o Centro de Custo dos investimentos e os textos da lista Quadro de Lotação.
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: TODO_O_SIG,
    itens: [
      "No pé do menu lateral, a versão do SIG em uso: o segundo número sobe nas publicações com novidades, e o terceiro, nas só de correções. Nas Novidades, cada dia mostra as versões publicadas nele.",
      "Com o SIG aberto durante uma publicação, uma faixa azul avisa que há uma versão nova, com o botão Recarregar.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Realizado por Obra",
    tela: "Premissas",
    rota: "/realizado-por-obra/premissas",
    itens: [
      "Nova tela Premissas, depois de Resultados, com as abas Rateios por Linha e Créditos e Estornos.",
      "Rateios por Linha: a DRE de cada linha só com os custos que se dividem entre todas as obras dela (sem a receita e sem o que os centros de custo das obras levaram direto à obra pela tarefa), com o % sobre a receita líquida da linha. O valor de um mês abre o Extrato do Rateio, com o Balancete de cada movimento; o Exportar baixa a linha atual, todas as linhas ou a imagem da tabela.",
      "Créditos e Estornos: os créditos e os estornos de impostos de cada mês fechado, por unidade (a antiga aba Impostos dos Resultados Empresariais), com o Exportar.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "A aba Impostos passou para Realizado por Obra › Premissas, com o nome Créditos e Estornos.",
      "Na aba Linhas, saíram o destaque e os textos dos Rateios sem Tarefa. O valor de um total (como CP, Mão de Obra Direta ou Margem Bruta) abre o extrato com os movimentos dos itens dele, com o sinal de cada um.",
      "Na aba Departamentos, o orçado de um cenário analítico traz a Depreciação do Patrimônio de cada departamento, pela parte dos centros de custo dele.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "Na tabela de indicadores, as faixas dos grupos (PRODUÇÃO, SERVIÇOS, LOGÍSTICA, TÉCNICO, COMERCIAL, ADMINISTRATIVO, GERAL e GME) ficam no amarelo das linhas de resultado das DREs, também no Exportar.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Fechamento Mensal",
    tela: "Prévias",
    rota: "/fechamento-mensal/0000-00/previas/receita",
    itens: [
      "Na Receita, as linhas de totais (ROB, IRB, ROL e, na Filial, o CP) ficam no amarelo das linhas de resultado das DREs.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Fechamento Mensal",
    tela: "Totais",
    rota: "/fechamento-mensal/0000-00/painel-de-bordo",
    itens: [
      "Na tabela de indicadores, as faixas dos grupos (PRODUÇÃO, SERVIÇOS, LOGÍSTICA, TÉCNICO, COMERCIAL, ADMINISTRATIVO, GERAL e GME) ficam no amarelo das linhas de resultado das DREs, também no Exportar.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Fechamento Mensal",
    tela: "Listas",
    rota: "/fechamento-mensal/0000-00/listas",
    itens: [
      "Os textos da lista Quadro de Lotação e do relatório da importação dela não dizem mais que ela alimenta os Cenários Analíticos: os colaboradores deles vêm do Quadro de Lotação da Gestão de Colaboradores.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/cargos",
    itens: [
      "A aba Funções passou a se chamar Cargos, e “Função” virou “Cargo” na Gestão de Colaboradores, nos Cenários Analíticos e nos Perfis.",
      "O modal do cargo ganhou o CBO, o Superior Imediato, a Data de Elaboração / Revisão e a Revisão (o botão Gravar como Revisão soma 1 a ela), a Missão do Cargo, as Principais Atribuições, a Matriz de Diferenciação por Senioridade e as Competências Comportamentais.",
      "O Importar, logo depois de Novo, traz os campos do modal (uma coluna que falta na planilha mantém o valor gravado); o Exportar baixa os cargos em Excel ou, em PDF, uma ficha por cargo.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "A coluna e o campo Função passaram a se chamar Cargo.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Investimentos, o novo campo Centro de Custo (depois do Departamento, também na planilha): a depreciação do investimento vai para o centro de custo escolhido.",
      "Na aba Quadro de Lotação, a coluna Função passou a se chamar Cargo, também na planilha (o Importar Valores aceita a coluna com o nome antigo).",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Nas abas Centros de Custo e Departamentos, cada grupo de centros de custo traz a sua parte da Depreciação do Patrimônio: a dos investimentos com o Centro de Custo dele vai inteira para ele, e o resto se divide pela participação do grupo nessa conta no realizado da Referência.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Cenários Analíticos",
    tela: "Painel de Bordo",
    rota: "/cenarios-e-projecoes/analiticos/0/painel-de-bordo",
    itens: [
      "Na tabela de indicadores, as faixas dos grupos (PRODUÇÃO, SERVIÇOS, LOGÍSTICA, TÉCNICO, COMERCIAL, ADMINISTRATIVO, GERAL e GME) ficam no amarelo das linhas de resultado das DREs, também no Exportar.",
    ],
  },
  {
    publicada: "2026-12-07T16:30",
    versao: "1.9.0",
    processo: "Cenários Sintéticos",
    tela: "Painel de Bordo",
    rota: "/cenarios-e-projecoes/sinteticos/0/painel-de-bordo",
    itens: [
      "Na tabela de indicadores, as faixas dos grupos (PRODUÇÃO, SERVIÇOS, LOGÍSTICA, TÉCNICO, COMERCIAL, ADMINISTRATIVO, GERAL e GME) ficam no amarelo das linhas de resultado das DREs, também no Exportar.",
    ],
  },
  // 07/12/2026, pedidos do Adão (de 02/12 a 07/12/2026): os Custos de Serviços agrupados (CS) com o extrato somado, a sigla CP, os
  // indicadores "(CP)", as Regras de Rateio dos cenários no modelo dos Cadastros Gerais (Etapa 3), os Custos Operacionais no Painel de
  // Bordo, as abas dos Resultados pela tela, a Metodologia dos cards, o Exportar dos modais com extratos e os ajustes de 02/12.
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: TODO_O_SIG,
    itens: [
      "O subtotal dos custos de produção se chama CUSTOS DE PRODUÇÃO (CP), com a sigla CP nas telas e nos arquivos. Os indicadores passaram a Custos de Produção: Matriz (CP), Custos de Produção: Filial (CP) e Custos de Produção: Total (CP); um arquivo importado com os nomes antigos é recusado, com o nome novo na mensagem.",
      "Nos filtros dos rótulos das tabelas, com uma pesquisa digitada no menu, marque “Adicionar seleção atual ao filtro” para somar os resultados marcados ao filtro que já havia, em vez de substituí-lo.",
      "O menu lateral fica aberto ou fechado do jeito que você o deixou, em todas as telas.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nas DREs do Consolidado, de Serviços, dos grupos de centros de custo e das linhas de Serviços, os Custos de Serviços: Montagem (CSM) e Complementares (CSC) aparecem somados num só departamento, CUSTOS DE SERVIÇOS (CS), e as receitas de montagem e complementar na Receita Bruta de Serviços e na Receita Líquida de Serviços. O % do CS é sobre a Receita Líquida de Serviços, e o R$/m³, sobre a Montagem (m³). Os arquivos do Exportar saem agrupados, como a tela.",
      "O valor de uma linha agrupada abre o extrato com os lançamentos das linhas de origem somados; o Balancete e o Contestar de cada lançamento funcionam como nas outras linhas.",
      "A tela mostra todas as abas a quem a lê; o recorte do perfil vale nos extratos das movimentações.",
      "Na aba Linhas, o Extrato da Linha segue o recorte do seu perfil, e o botão Balancete (na coluna Ações) abre os movimentos da conta, com os Itens e o Contestar.",
      "A aba Sem Centros de Custo saiu: os agrupadores S/ CENTRO DE CUSTO ficam no início da lista da aba Centros de Custo, em negrito.",
      "O R$/m³ saiu do Consolidado e da aba Departamentos; na aba Linhas, só as linhas Estrutura, Alveolares, Estacas e Montagem o têm. Os totais da DRE ganharam cores mais fortes, nas telas e nos arquivos do Exportar.",
      "A aba Custos Operacionais passou para o Painel de Bordo.",
      "Nas listas por obra das linhas de volume e nos Itens do Movimento, “Exportar”, no canto de baixo do modal, à direita, baixa as tabelas em Excel.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "A aba Custos Operacionais (que estava nos Resultados), com a coluna Unidade (R$/dia ou R$/m³) e a Média Mensal do comparado com o nome da marcação dele (Média Orçada, Prevista, Anterior ou Vendida); na Comparação PROVA, uma média por cenário.",
      "Cada card tem o botão Metodologia (o ícone “i”): a conta do indicador, o comportamento e os valores usados no Atual e no Acumulado, com os do comparado.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "Nas abas Consolidado e Serviços, o CSM e o CSC aparecem somados no CUSTOS DE SERVIÇOS (CS), e as receitas de montagem e complementar nas receitas de serviços, como nos Resultados Empresariais. O valor de uma linha agrupada abre o extrato com os lançamentos das linhas de origem somados.",
      "A aba Sem Centros de Custo saiu: os agrupadores S/ CENTRO DE CUSTO ficam no início da lista da aba Centros de Custo.",
      "Na aba Impostos, o rótulo Conta filtra as contas, e as colunas têm larguras fixas.",
      "Nas listas por obra das linhas de volume e nos Itens do Movimento (do Balancete), “Exportar”, no canto de baixo do modal, à direita, baixa as tabelas em Excel, com o total.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Fechamento Mensal",
    tela: "Prévias",
    rota: "/fechamento-mensal/0000-00/previas/receita",
    itens: ["Na memória de cálculo da Receita, “Exportar”, no canto de baixo do modal, à direita, baixa um Excel com uma aba por origem, com todos os itens e o total."],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "A aba Regras de Rateio usa o modelo dos Cadastros Gerais (Paramétrico, Resultados, Fixo e Unidade), com o mesmo modal, e cada centro de custo da aba Centros de Custo escolhe a Regra de Rateio dele. As regras dos cenários foram convertidas com os mesmos valores, e o Trazer Novos traz as regras novas do cadastro.",
      "“Nova Unidade”, na aba Unidades, inclui uma unidade só no cenário.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "As tabelas Matriz, Filial e Serviços têm os níveis Totais, Linhas e Unitários, e o Quadro de Lotação, as colunas Unidade, Departamento e Centro de Custo.",
      "Os títulos das seções (MATRIZ, FILIAL, SERVIÇOS e DESPESAS) ficam no amarelo das linhas de resultado da DRE.",
      "Na aba Centros de Custo, cada grupo mostra a Regra de Rateio dele; o grupo com centros de regras de destinos diferentes na DRE tem um asterisco e o aviso.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "O CSM e o CSC aparecem somados no CUSTOS DE SERVIÇOS (CS), e as receitas de montagem e complementar nas receitas de serviços, nas abas Consolidado, Serviços e Centros de Custo e no Exportar; as Contas do Balancete de uma linha agrupada mostram as das duas linhas de origem.",
      "Na aba Departamentos, o aviso fica no destaque da tabela.",
      "A aba Custos Operacionais passou para o Painel de Bordo do cenário.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "O CSM e o CSC aparecem somados no CUSTOS DE SERVIÇOS (CS), e as receitas de montagem e complementar nas receitas de serviços. Na edição da aba Serviços, essas linhas se editam como as outras, e o valor vai às contas de origem.",
      "A aba Custos Operacionais passou para o Painel de Bordo do cenário.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: ["O CSM e o CSC aparecem somados no CUSTOS DE SERVIÇOS (CS), e as receitas de montagem e complementar nas receitas de serviços, na tela e no Exportar."],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/linhas",
    itens: [
      "No modal Tarefas (Correspondência Tarefa × Linha), os rótulos das colunas filtram e ordenam, como no Excel, e “Incluir Tarefa” leva a tabela até a tarefa nova, já com o cursor no nome dela. Quais movimentos pedem tarefa está no Sobre esta Tela.",
    ],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Contestações de Gastos",
    tela: "Contestações",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: ["Nos Itens do Movimento, “Exportar”, no canto de baixo do modal, à direita, baixa os itens em Excel."],
  },
  {
    publicada: "2026-12-07T10:00",
    versao: "1.8.0",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: ["A API dos Custos Operacionais traz a aba do Painel de Bordo, com a Unidade e a Média Mensal do comparado com o nome da marcação dele."],
  },
  // 02/12/2026, pedido do Adão: a Correspondência Tarefa × Linha por coluna (a unidade e o departamento do custo), os Rateios sem Tarefa
  // só na unidade, a Sem Tarefa só das tarefas sem linha e o extrato das linhas; o centro sem Regra de Rateio segue a conta; a Média de
  // Referência em fórmula no Exportar das Premissas.
  {
    publicada: "2026-12-02T17:40",
    versao: "1.7.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/linhas",
    itens: [
      "No modal Tarefas (Correspondência Tarefa × Linha), cada tarefa tem uma linha por coluna: Produção (Matriz), Produção (Filial), DVV (Matriz), DVV (Filial), DVV (Serviços) e Serviços. Cada coluna lista só as linhas da unidade dela, e o custo vai à linha da tarefa na coluna dele (os custos de produção na de Produção, as despesas variáveis de venda na de DVV e os custos de serviços na de Serviços): a unidade e a conta do custo não mudam. Em branco, a tarefa não tem linha naquela coluna.",
      "As tarefas já cadastradas passaram para as colunas da unidade da linha delas, e todas ficaram com a Estrutura nas colunas da Matriz. Preencha as colunas da Filial e de Serviços que faltam.",
    ],
  },
  {
    publicada: "2026-12-02T17:40",
    versao: "1.7.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/centros-de-custo",
    itens: ["O centro de custo sem Regra de Rateio segue a da conta do movimento, como os centros de obra (1.98 e 1.99)."],
  },
  {
    publicada: "2026-12-02T17:40",
    versao: "1.7.0",
    processo: "Fechamento Mensal",
    tela: "Linhas",
    rota: "/fechamento-mensal/0000-00/resultados?aba=linhas",
    itens: [
      "Nos centros de obra, os documentos com a tarefa vazia, os lançamentos sem documento e as tarefas sem linha na coluna do custo vão pelo Rateio sem Tarefa da Origem, só entre as linhas da unidade do custo: a soma das linhas continua igual à DRE da unidade.",
      "A divergência Sem Tarefa passou a apontar só a parte das tarefas sem linha na coluna do custo, que se resolve no modal Tarefas (Cadastros Gerais › Linhas). A tarefa vazia e o lançamento sem documento não geram mais divergência.",
      "A etapa grava também a origem de cada valor das linhas (a conta, o centro de custo, a filial e o passo), que o Extrato da Linha dos Resultados Empresariais mostra.",
    ],
  },
  {
    publicada: "2026-12-02T17:40",
    versao: "1.7.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Na aba Linhas, o valor de um mês (menos os volumes) abre o Extrato da Linha: os movimentos que formaram o valor, por conta, centro de custo e filial, com o passo da etapa Linhas e as tarefas de cada um. Os que vieram pelo Rateio sem Tarefa ficam destacados.",
      "No alto da aba Linhas, um destaque mostra quanto a linha recebeu no período pelos Rateios sem Tarefa. Um mês gravado antes desta versão mostra o extrato depois que a etapa Linhas dele for gravada de novo.",
    ],
  },
  {
    publicada: "2026-12-02T17:40",
    versao: "1.7.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "No Exportar com a referência realizada, a Média de Referência virou uma fórmula: a média do SIG mais o efeito dos meses da referência que você mudar ou preencher na planilha (por exemplo, repetindo o último mês nos meses em branco). Sem mudanças, ela dá a mesma média da tela. Nas premissas de Matriz, Filial e Serviços, cada mês pesa pelo seu denominador, nas colunas novas Base do Peso e Peso, antes da Média; nas demais, cada mês conta igual.",
    ],
  },
  // 02/12/2026, pedido do Adão: as Regras de Rateio unificadas (Paramétrico, Resultados, Fixo e Unidade), a aba Rateios sem Tarefa e a
  // etapa Linhas pela ordem nova (a tarefa, a regra do centro, o Rateio sem Tarefa nas obras, a regra da conta).
  {
    publicada: "2026-12-02T13:50",
    versao: "1.6.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/regras-de-rateio",
    itens: [
      "A aba Regras de Rateio junta as regras de rateio e os destinos dos centros de custo e das contas numa lista só. Cada regra tem o Rótulo, o Tipo e a vigência (MM/AAAA), num modal novo: Paramétrico (Unidade, Chave e Destino: as unidades e as linhas pelo volume da chave), Resultados (pela Receita Bruta ou Líquida de cada unidade e linha), Fixo (o percentual de cada unidade e, nas unidades com linhas, o de cada linha) ou Unidade (a unidade da filial do movimento e, nas linhas, a tarefa).",
      "Nova aba Rateios sem Tarefa, depois de Regras de Rateio: as regras dos movimentos dos centros de obra sem tarefa, pela Origem (Produção, Serviços ou Despesas), com os mesmos tipos.",
      "Os centros de custo e as contas de resultado escolhem a Regra de Rateio deles (o campo e a coluna Regra de Rateio, nos cadastros dos centros e das contas).",
    ],
  },
  {
    publicada: "2026-12-02T13:50",
    versao: "1.6.0",
    processo: "Fechamento Mensal",
    tela: "Linhas",
    rota: "/fechamento-mensal/0000-00/resultados?aba=linhas",
    itens: [
      "Depois da tarefa, os custos vão às linhas pela Regra de Rateio do centro de custo; nos centros de obra, pelo Rateio sem Tarefa da Origem; depois, pela Regra de Rateio da conta; e, por último, pelo volume da unidade. A Origem dos Valores mostra esses passos.",
      "No Realizado por Obra, só a parte dos centros de obra que foi pela tarefa é direta na obra. O que foi pelas regras vai às obras da linha pelos volumes delas (a obra sem movimento na linha não recebe).",
      "O custo dos centros de obra que foi pelo Rateio sem Tarefa vira um aviso da etapa Divergências, a Sem Tarefa: um por unidade e conta, com os centros de obra, os motivos e as linhas a que o custo foi. O aviso não impede o fechamento.",
    ],
  },
  // 01/12/2026, pedido do Adão (regras do TI, Eduardo): a integração com a Ferramenta de Planejamento (o Resultado Vendido).
  {
    publicada: "2026-12-01T17:00",
    versao: "1.5.0",
    processo: "Central de Conectividade",
    tela: "Externo",
    rota: "/central-de-conectividade/externo",
    itens: [
      "Nova tela Externo, com os sistemas de fora que o SIG lê. A aba Ferramenta de Planejamento mostra o endereço da API do Resultado Vendido, se a chave de API do SIG está configurada no servidor (Sim ou Não; a chave nunca aparece) e o botão Testar Chave.",
      "Cada API (as Simulações do Resultado Vendido, Uma Simulação e as Premissas do SIG de uma Simulação) tem o botão Testar, com o resultado ou o motivo da recusa. Para usá-la, o perfil precisa da permissão Externo › Ferramenta de Planejamento.",
    ],
  },
  {
    publicada: "2026-12-01T17:00",
    versao: "1.5.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Novo botão Do Planejamento, no Importar Valores, logo depois de Escolher Pasta: lista na hora as simulações do Resultado Vendido da Ferramenta de Planejamento, e a escolhida entra na lista do Importar Valores como um arquivo, com as premissas dela no ano do cenário (Matriz, Filial, Serviços e Indicadores Manuais), para você escolher o que gravar. Pede a permissão Externo › Ferramenta de Planejamento e Editar numa dessas abas.",
      "Antes de gravar, o SIG confere de novo a simulação na Ferramenta: salva de novo depois da pré-visualização, ou apagada, nada é gravado; e cada valor tem de ser o da simulação. Importar de novo a mesma simulação, sem nada mudado, não grava nada.",
      "O Histórico (aba Alterações) mostra de qual simulação vieram os valores (o nome, o id, o ano e quando ela foi salva e calculada na Ferramenta).",
    ],
  },
  // 01/12/2026, pedidos do Adão: a receita de montagem nas linhas de Serviços e a armadura da Fundação nos analíticos.
  {
    publicada: "2026-12-01T15:30",
    versao: "1.4.0",
    processo: "Fechamento Mensal",
    tela: "Linhas",
    rota: "/fechamento-mensal/0000-00/resultados?aba=linhas",
    itens: [
      "Na receita de montagem de Serviços, a Vedação fica com as medições dela, e a Montagem, com o resto da conta (inclusive a diferença entre o balancete e as medições).",
    ],
  },
  {
    publicada: "2026-12-01T15:30",
    versao: "1.4.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "A Fundação tem a premissa Armadura (Interno) Unit. (kg/m³): o Aço CA das estacas e dos blocos, na base do rateio de Armadura.",
      "Na referência realizada, a receita de montagem segue os Resultados por Linha: a Vedação com as medições dela e a Montagem com o resto da conta. Vale para a Referência carregada a partir de agora (Configurações / Referência).",
    ],
  },
  // 30/11/2026, pedido do Adão: a referência do frete pela expedição (Matriz e Filial) e pela demanda (Serviços).
  {
    publicada: "2026-11-30T11:20",
    versao: "1.3.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "A referência da Receita Bruta de Frete e do Frete e Descarga é o total ÷ o m³ expedido na Matriz e na Filial (a mesma base do total do mês) e ÷ a demanda executada da linha em Serviços; sem expedição ou sem demanda executada (como na Fundação), ela fica zerada (—). Vale para a Média de Referência, para o Resultado Realizado mês a mês e para o Exportar Premissas.",
      "A Média de Referência gravada no cenário muda ao carregar a referência de novo (Configurações / Referência, mantendo os meses); para levá-la aos meses, use o Replicar Referências nas linhas do frete.",
      "No cálculo do mês, sem expedição não há frete: na Matriz e na Filial, o mês sem a Expedição Diária digitada fica sem Receita Bruta de Frete e sem Frete e Descarga (o estoque segue com a produção), e a aba Verificações aponta os valores de frete desses meses.",
    ],
  },
  // 30/11/2026: o frete pela expedição nos analíticos, o Comparativo e Reajustes sem o aviso da caixa marcada, os cards com o
  // nome atual e as movimentações das fórmulas dos indicadores pelo ID.
  {
    publicada: "2026-11-30T10:15",
    versao: "1.2.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na Matriz e na Filial, a Receita Bruta de Frete e o Frete e Descarga de cada mês são a Expedição no Mês × o valor unitário, como no realizado; o valor unitário não muda, e as demais contas seguem pelo volume produzido.",
      "As comissões de cada mês são o percentual das Comissões × a receita bruta da linha no mês, já com o frete pela expedição.",
      "Na aba Verificações, os Valores sem Volume do frete olham os meses sem expedição.",
    ],
  },
  {
    publicada: "2026-11-30T10:15",
    versao: "1.2.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Em Comparativo e Reajustes, com a caixa Aplicar ao Recalcular marcada, nenhum aviso aparece acima dos Índices de Reajuste (a etiqueta Reajustes Aplicados, na barra do cenário, mostra a situação); desmarcada, segue o aviso Reajustes fora da DRE.",
    ],
  },
  {
    publicada: "2026-11-30T10:15",
    versao: "1.2.0",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "Um card copiado (Ctrl+C, Ctrl+X ou Copiar) leva o nome atual do cadastro (Indicadores ou Painel de Bordo), também no texto colado em outro programa, e o Configurar Gráfico mostra o nome atual do card.",
    ],
  },
  {
    publicada: "2026-11-30T10:15",
    versao: "1.2.0",
    processo: "Painéis e Apresentações",
    tela: "Painel de Bordo",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Um card copiado (Ctrl+C, Ctrl+X ou Copiar) leva o nome atual do cadastro (Indicadores ou Painel de Bordo), também no texto colado em outro programa, e o Configurar Gráfico mostra o nome atual do card.",
    ],
  },
  {
    publicada: "2026-11-30T10:15",
    versao: "1.2.0",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/movimentacoes",
    itens: [
      "O nome de uma Movimentação muda a qualquer momento sem mexer na Metodologia dos indicadores que a contam, que passa a mostrar o nome novo; o nome não pode ter | [ ou ].",
      "Uma Movimentação usada na Metodologia de um indicador não se exclui: a mensagem diz quais indicadores a usam.",
    ],
  },
  {
    publicada: "2026-11-30T10:15",
    versao: "1.2.0",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Na Metodologia dos Indicadores, as movimentações do Quadro de Lotação ficam pelo ID: trocar o nome de uma em Cadastros Auxiliares / Gestão de Colaboradores / Movimentações não muda a fórmula.",
    ],
  },
  // 27/11/2026, pedido do TI (GLPI #312): a API pelo http://sig.bpm.interno e o endereço de quem chama as APIs.
  {
    publicada: "2026-11-30T09:45",
    versao: "1.1.1",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: [
      "O endereço das APIs para os outros sistemas é http://sig.bpm.interno/api/v1, só na rede interna da BPM (decisão do TI).",
      "Na tela Acessos e na Auditoria, o endereço de quem chama as APIs é sempre o do computador que chamou, nunca o que o sistema informa; o bloqueio por endereço vale para esse endereço.",
    ],
  },
  // 27/11/2026: Despesas e Extra-Operacional em duas unidades, a unidade Leben, a aba Custos Operacionais, o RN completo nos analíticos, o Realizado por Obra sem recorte (sem a aba Obras de Resultados), o Aplicar ao Recalcular e as versões nas Configurações dos cenários, os calculados em amarelo e os Encargos novos nas Premissas, e os Arquivos Gerais antes da Central de Conectividade.
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: TODO_O_SIG,
    itens: ["No menu lateral, os Arquivos Gerais passam a ser o primeiro processo da Controladoria, antes da Central de Conectividade."],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Fechamento Mensal",
    tela: "DRE",
    rota: DRE,
    itens: [
      "A unidade Despesas e Extra se divide em duas abas: Despesas, com as despesas até DESPESAS ADMINISTRATIVAS (DFO, DL, DT, DC e DA), e Extra-Operacional, das DEDUÇÕES DA MARGEM LÍQUIDA (DML) ao Resultado Líquido (o imposto de renda e a contribuição social e as receitas e despesas financeiras). Os valores são os mesmos, só divididos entre as duas, também nas competências fechadas; quem lia a Despesas e Extra lê as duas.",
      "A aba Leben, depois da RN: uma cópia do RN, com as mesmas contas, que soma os Lançamentos Manuais do balde LEBEN. O Consolidado soma a Leben, como as outras unidades.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Fechamento Mensal",
    tela: "Lançamentos Manuais",
    rota: "/fechamento-mensal/0000-00/lancamentos/controladoria",
    itens: [
      "Os lançamentos do balde LEBEN vão para a aba Leben, como os do RN vão para o RN; os dos baldes DESPESAS e EXTRA vão para Despesas ou para o Extra-Operacional, pela linha da DRE.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "A aba Custos Operacionais, logo depois das unidades: os 23 custos de produção (Matriz e Filial) e de serviços, um por linha, em R$/dia (a soma do custo nos meses ÷ 20 dias por mês) ou em R$/m³ (a soma do custo ÷ a soma da produção ou da montagem), com a média de cada trimestre, a Média Mensal e, contra a Média Mensal do cenário da Comparação, a Diferença e o Atingimento. Passe o mouse no rótulo para ver os meses de cada coluna, e na Diferença e no Atingimento para ver a Média Mensal do comparado. O “Exportar” da aba baixa a tabela em Excel ou PDF.",
      "A unidade Despesas e Extra se divide em duas abas: Despesas (até DESPESAS ADMINISTRATIVAS) e Extra-Operacional (das DEDUÇÕES DA MARGEM LÍQUIDA ao Resultado Líquido), com os mesmos valores, só divididos entre as duas.",
      "A aba Leben, depois da RN: uma cópia do RN, com as mesmas contas, que traz os Lançamentos Manuais do balde LEBEN.",
      "A aba Obras saiu: as obras estão no Realizado por Obra.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: ["Na aba Variações, Despesas e Extra-Operacional aparecem em separado, cada uma com os departamentos dela."],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: [
      "Quem lê a tela vê o Realizado por Obra inteiro (todas as vendas, linhas e lançamentos), qualquer que seja o recorte do perfil; só as Informações Sensíveis seguem o perfil. Vale também para a API DRE de uma Obra e para as consultas da obra na DRE do mês.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Controle de Usuários",
    tela: "Usuários",
    rota: "/controle-de-usuarios/usuarios",
    itens: ["O cadastro do usuário não tem mais a opção Vê os Resultados das Obras: o Realizado por Obra não tem recorte."],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: [
      "Nas telas com as abas das unidades (a DRE do mês, os Resultados Empresariais e os Resultados dos cenários), as abas Despesas, Extra-Operacional e Leben: quem lia a Despesas e Extra recebeu a Despesas e a Extra-Operacional, e quem lia o RN recebeu a Leben, com a mesma ação.",
      "A aba Custos Operacionais dos Resultados, para quem lê a Matriz, a Filial e Serviços; a aba Obras dos Resultados Empresariais saiu.",
      "Os Arquivos Gerais vêm antes da Central de Conectividade, como no menu.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/unidades",
    itens: ["Em Unidades, a 4 passa a se chamar Despesas, e entram a Extra-Operacional (6) e a Leben (7), nesta ordem depois dela: Despesas, Extra-Operacional, RN e Leben."],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: [
      "Duas APIs de Custos Operacionais: resultados-custos-operacionais (Resultados Empresariais: ano, mês e comparação) e cenario-custos-operacionais (um cenário), em dados ou no visual, com a mesma tabela da aba.",
      "As APIs de Resultados e dos cenários aceitam as visões 6 (Extra-Operacional) e 7 (Leben); a 4 é a Despesas. A API de Resultados não tem mais a visão das obras: use a DRE de uma Obra (obra-dre), que não tem recorte.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: ["Na Tabela Padrão, as abas Despesas, Extra-Operacional e Leben (Despesas, Extra-Operacional, RN e Leben não têm o R$/m³)."],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Cenários Sintéticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/sinteticos/0/configuracoes",
    itens: ["Congelar Versão, Reabrir Versão e Criar Revisão ficam na aba Cenário, depois de “Gravar Configurações”, para quem edita os Resultados; a revisão criada abre nas Configurações dela."],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "A aba Custos Operacionais, logo depois das unidades: os 23 custos de produção e de serviços do cenário em R$/dia ou R$/m³, com a média de cada trimestre, a Média Mensal e, contra o cenário comparado, a Diferença e o Atingimento.",
      "As abas Despesas e Extra-Operacional, no lugar da Despesas e Extra, e a aba Leben, depois da RN.",
      "O Consolidado não tem mais as colunas de R$/m³ (as exportações continuam com elas). Os botões das versões saíram da barra do título: estão nas Configurações.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Congelar Versão, Reabrir Versão e Criar Revisão ficam na aba Cenário, depois de “Gravar Configurações”, para quem edita os Resultados; a revisão criada abre nas Configurações dela.",
      "Em Comparativo e Reajustes, a caixa Aplicar ao Recalcular, antes de “Novo Índice” dos Índices de Reajuste: marcada, cada Recalcular aplica os reajustes sobre as premissas; desmarcada, leva só as premissas. As Configurações e as Premissas não travam com ela marcada.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Extra-Operacional, a tabela da unidade Extra-Operacional (antes, Despesas e Extra) e, depois da do RN, a tabela Leben, com as mesmas contas do RN.",
      "Os valores que o SIG calcula ficam em amarelo claro (nas listas, no Quadro de Lotação, nos Investimentos, nos Rateios e nos meses calculados do Exportar Premissas).",
      "Em Centros de Custo, os Encargos e Benefícios na ordem: os percentuais, Encargos Trabalhistas, Encargos por Folha (÷ Remunerações CLT), Benefícios Padrão, Benefícios Adicionais e Benefícios por Colaborador (÷ Total de Colaboradores), calculados; no Exportar Premissas, como fórmulas. Os arquivos antigos continuam entrando.",
    ],
  },
  {
    publicada: "2026-11-27T12:45",
    versao: "1.1.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "A aba Custos Operacionais, logo depois das unidades: os 23 custos de produção e de serviços do cenário em R$/dia ou R$/m³, com a média de cada trimestre, a Média Mensal e, contra o cenário comparado, a Diferença e o Atingimento.",
      "As abas Despesas e Extra-Operacional, no lugar da Despesas e Extra, e a aba Leben, depois da RN, com a tabela Leben das Premissas.",
      "No RN, todas as contas da tabela RN das Premissas aparecem, com zero nos meses sem valor (as Assessorias e Consultorias das Despesas Administrativas sem valor não apareciam).",
      "Só o botão Recalcular fica aqui: a caixa Aplicar Reajustes passou às Configurações (Aplicar ao Recalcular), e os botões das versões, à aba Cenário das Configurações.",
      "O Consolidado e os Centros de Custo não têm mais as colunas de R$/m³ (as exportações continuam com elas).",
    ],
  },
  // 26/11/2026: a aba Realizado por Obra nas APIs, as Assessorias e Consultorias da DA no RN (Fechamento Mensal, Resultados Empresariais e Cenários Analíticos) e os custos de Serviços da referência dos analíticos pela Alocação nas Linhas.
  {
    publicada: "2026-11-26T15:35",
    versao: "1.0.0",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: [
      "A aba Realizado por Obra, antes da Cenários, traz duas APIs: Lista de Vendas (obras: as vendas da lista Venda, com o código e a versão vendida) e DRE de uma Obra (obra-dre: os Resultados de uma venda, mês a mês, com o realizado, o vendido, a diferença, o atingimento e a eficiência; no Consolidado, numa linha da obra ou em todas), em dados ou no visual. Sem a versão, vale a mais recente. Elas exigem a leitura da tela Resultados do Realizado por Obra.",
      "No Pré-visualizar da DRE de uma Obra, escolha a venda na lista das que você lê.",
    ],
  },
  {
    publicada: "2026-11-26T15:35",
    versao: "1.0.0",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "No RN, a DRE ganha DESPESAS ADMINISTRATIVAS (DA) › Gastos Gerais Indiretos › Assessorias e Consultorias, logo antes das DEDUÇÕES DA MARGEM LÍQUIDA (DML), com os Lançamentos Manuais do RN nessa conta.",
      "Nas visões das unidades, os meses apurados mostram todas as linhas da Estrutura da DRE da unidade, com zero onde não houve valor.",
      "A competência aberta que já foi apurada pede Reapurar, porque a Estrutura da DRE mudou.",
    ],
  },
  {
    publicada: "2026-11-26T15:35",
    versao: "1.0.0",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "No RN, a DRE ganha DESPESAS ADMINISTRATIVAS (DA) › Gastos Gerais Indiretos › Assessorias e Consultorias, logo antes das DEDUÇÕES DA MARGEM LÍQUIDA (DML).",
      "Nas visões das unidades, os meses apurados mostram todas as linhas da Estrutura da DRE da unidade, com zero onde não houve valor.",
    ],
  },
  {
    publicada: "2026-11-26T15:35",
    versao: "1.0.0",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Extra-Operacional, a tabela do RN traz também as Assessorias e Consultorias das Despesas Administrativas (DA). O valor dela vai para a DRE do RN, antes da DML.",
      "Na referência realizada, os custos de Serviços se dividem entre as linhas como nos Resultados por Linha (a Alocação nas Linhas): cada linha fica com a tarefa dela, só na parte que o valor da conta explica, e o resto vai pelos dias de acompanhamento das linhas que têm a conta. A linha sem acompanhamentos, como a Vedação, fica só com a tarefa. A nova divisão vale para a Referência carregada a partir de agora (Configurações / Referência).",
    ],
  },
  {
    publicada: "2026-11-26T15:35",
    versao: "1.0.0",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "No RN, as Assessorias e Consultorias das Despesas Administrativas (DA), lançadas na aba Extra-Operacional das Premissas, aparecem logo antes das DEDUÇÕES DA MARGEM LÍQUIDA (DML).",
    ],
  },
  {
    publicada: "2026-11-26T15:35",
    versao: "1.0.0",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/linhas",
    itens: [
      "Na referência realizada dos Cenários Analíticos, a parte dos custos de Serviços sem tarefa (ou com uma tarefa fora da Correspondência Tarefa × Linha) vai pelos dias de acompanhamento das linhas, como nos Resultados por Linha; a linha sem acompanhamentos, como a Vedação, fica só com a tarefa.",
    ],
  },
  // 25/11/2026 (noite): os nomes dos cadastros a qualquer momento (Unidades, Linhas, Indicadores, cards e a Descrição das contas da DRE), o Nome das Redistribuições de Gastos, as contas marcadas e a vigência MM/AAAA, os ícones dos Cenários Analíticos, a Conta mais larga nos índices e a etiqueta da versão.
  {
    publicada: "2026-11-25T20:15",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/unidades",
    itens: [
      "O nome das Unidades pode ser trocado a qualquer momento: as telas, os relatórios, as exportações e as APIs mostram o nome atual, e a Recarga dos Cadastros acha as unidades pelo código.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/linhas",
    itens: [
      "O nome das Linhas pode ser trocado a qualquer momento: o SIG acha cada linha pelo código, que não muda depois da criação. Um nome não pode ser igual ao código de outra linha.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/estrutura-da-dre",
    itens: [
      "A Descrição das contas da Estrutura da DRE pode ser trocada a qualquer momento, também nas contas com movimentos: a apuração acha as contas pelo código, que não muda. A Recarga dos Cadastros mantém o código de uma conta renomeada, e as importações aceitam a descrição atual ou a original.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/redistribuicoes-de-gastos",
    itens: [
      "No modal Redistribuição de Gastos, o Nome é o primeiro campo (obrigatório), e a tabela ganha a coluna Nome, a primeira. As redistribuições que já existiam receberam um nome a partir das contas (a primeira conta, quantas mais e o departamento): troque-o no modal, se quiser.",
      "A coluna Contas da DRE mostra a quantidade de contas (“6 contas”), como a Fornecedores; os nomes aparecem com o mouse sobre a quantidade e no Exportar.",
      "Na lupa das Contas da DRE, marque várias contas de uma vez (a caixa de cada linha, ou a do rótulo para todas as da tabela) e clique em “Incluir Marcadas”.",
      "A vigência (Início e Fim) é em MM/AAAA: digite o mês ou escolha no calendário do campo, com o ano nas setas e os doze meses.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Trocar o nome de um indicador muda só o cadastro: as fórmulas, os cards dos Relatórios Executivos e dos Painéis e os valores importados, digitados e dos cenários ficam ligados ao indicador pelo ID e mostram sempre o nome atual. As APIs aceitam também o ID do indicador.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Trocar o nome, a sigla ou o quadro de um card muda só o cadastro, sem confirmação: os Relatórios Executivos e os Painéis ligam os cards pelo ID.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "No modal Redistribuição de Gastos, o Nome é o primeiro campo (obrigatório), e a tabela ganha a coluna Nome, a primeira. As redistribuições que já existiam receberam um nome a partir das contas (a primeira conta, quantas mais e o departamento): troque-o no modal, se quiser.",
      "A coluna Contas da DRE mostra a quantidade de contas (“6 contas”), como a Fornecedores; os nomes aparecem com o mouse sobre a quantidade e no Exportar.",
      "Na lupa das Contas da DRE, marque várias contas de uma vez (a caixa de cada linha, ou a do rótulo para todas as da tabela) e clique em “Incluir Marcadas”.",
      "A vigência (Início e Fim) é em MM/AAAA: digite o mês ou escolha no calendário do campo, com o ano nas setas e os doze meses.",
      "No modal dos Índices de Comparação e de Reajuste, nas combinações, a coluna Departamento ficou mais estreita e a Conta, mais larga.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Os botões ganharam ícones: Reajustar Marcados (o de percentual), Replicar Referências (o de cópia, nas tabelas das Premissas e no Quadro de Lotação) e De Acordo (o visto duplo, na aba Verificações).",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: [
      "A etiqueta da versão congelada mostra só o cadeado e a versão (VER00), do tamanho das outras etiquetas, na barra do cenário e na lista dos cenários; a dica continua dizendo que ela está congelada.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "Na edição da DRE do cenário, o botão Reajustar Marcados ganhou o ícone de percentual.",
    ],
  },
  {
    publicada: "2026-11-25T20:15",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: [
      "A etiqueta da versão congelada mostra só o cadeado e a versão (VER00), do tamanho das outras etiquetas, na barra do cenário e na lista dos cenários; a dica continua dizendo que ela está congelada.",
    ],
  },
  // 25/11/2026: a Conta da DRE de cada destino das redistribuições, os níveis das Premissas dos Centros de Custo, os cards nos slides e o Importar Valores sem os avisos das abas fora do padrão.
  {
    publicada: "2026-11-25T08:40",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/redistribuicoes-de-gastos",
    itens: [
      "Nas Redistribuições de Gastos, cada centro de custo de Redistribuir Para tem a sua Conta da DRE, que precisa ser do departamento e da atribuição do centro (o Direto sem Mão de Obra Indireta e Gastos Gerais Indiretos, o Indireto sem Mão de Obra Direta e Gastos Gerais Diretos). Ao escolher o centro, o SIG sugere a conta; a gravação pede a conta de cada centro.",
      "Na apuração, cada parte redistribuída vai na conta do seu centro. A lista mostra a conta embaixo de cada centro, a coluna Contas da DRE mostra só o nome das contas, e a etiqueta Redistribuição do balancete e do Pesquisar mostra a conta de cada parte.",
    ],
  },
  {
    publicada: "2026-11-25T08:40",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Nas Redistribuições de Gastos, cada centro de custo de Redistribuir Para tem a sua Conta da DRE, do departamento e da atribuição do centro (sugerida ao escolhê-lo). Na carga do realizado da referência, cada parte vai no grupo do centro, na conta dele. Como toda mudança nas redistribuições, vale a partir da próxima carga do realizado.",
    ],
  },
  {
    publicada: "2026-11-25T08:40",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Centros de Custo, o botão de níveis antes do rótulo PREMISSAS mostra a tabela até os Totais (Quadro de Lotação e Total das Premissas), até as Atribuições ou com todas as Contas. A seta de cada seção recolhe e expande só as linhas dela, e o título de cada seção traz os valores dela. A seção Total do Centro passou a se chamar Total das Premissas.",
      "No Importar Valores, as abas do arquivo que não são do Exportar Premissas ficam de fora sem aviso: o modal lista só as abas que serão usadas.",
    ],
  },
  {
    publicada: "2026-11-25T08:40",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "Os cards dos painéis nos slides têm sempre o leiaute da tela padrão (1920 × 1080), qualquer que seja a largura da janela ou o zoom: o Atual e o Acumulado lado a lado e o gráfico dentro do card, também no PDF.",
    ],
  },
  {
    publicada: "2026-11-25T08:40",
    processo: "Painéis e Apresentações",
    tela: "Painel de Bordo",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Os cards dos painéis nos slides têm sempre o leiaute da tela padrão (1920 × 1080), qualquer que seja a largura da janela ou o zoom: o Atual e o Acumulado lado a lado e o gráfico dentro do card, também no PDF.",
    ],
  },
  // 24/11/2026: os Departamentos só com os centros, o Código RM, a fonte 20, a Receita Complementar, o Contestar à direita, as Contestações somente leitura, o Nome Controladoria e o Novo das Unidades.
  {
    publicada: "2026-11-24T09:13",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Na aba Departamentos, cada departamento (Custos de Produção, Montagem, Complementares, Logística, Técnicas, Comerciais e Administrativas) mostra só os centros de custo: saem a Mão de Obra Terceirizada, as Matérias Primas, os Gastos Gerais, o Estoque e a Depreciação. O total de cada departamento continua o do Consolidado.",
      "Na aba Departamentos, o orçado de cada centro vem do grupo do cenário com os mesmos centros de custo, pelo Código RM, mesmo com outro nome no cenário.",
      "No extrato das Receitas Bruta e Líquida Complementar, a tabela da receita prévia aparece direto, no lugar do botão do memorial de cálculo.",
      "No extrato e no Pesquisar, o Contestar fica alinhado à direita da coluna. Com uma competência do Fechamento Mensal aberta, os modais de gastos mostram o destaque Somente Leitura, sem o Contestar.",
    ],
  },
  {
    publicada: "2026-11-24T09:13",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Na aba Departamentos, cada departamento mostra só os grupos de centros de custo (sem a Mão de Obra Terceirizada, as Matérias Primas, os Gastos Gerais, o Estoque e a Depreciação); o total continua o do Consolidado.",
      "Com um cenário comparado analítico, as abas Departamentos e Centros de Custo ligam cada grupo ao do comparado pelo Código RM, mesmo com outro nome.",
    ],
  },
  {
    publicada: "2026-11-24T09:13",
    processo: "Contestações de Gastos",
    tela: "Contestações",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: [
      "Com uma competência do Fechamento Mensal aberta ou em conferência, as Contestações de Gastos (Solicitadas, Recebidas e Validações) ficam somente leitura, com o destaque: nada se contesta, acata, recusa, edita, altera ou processa até ela ser fechada.",
    ],
  },
  {
    publicada: "2026-11-24T09:13",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "O texto das anotações, do Texto Livre e das legendas das fotos e dos vídeos novos começa com o tamanho 20; os blocos que já estavam nos slides continuam com 14.",
    ],
  },
  {
    publicada: "2026-11-24T09:13",
    processo: "Painéis e Apresentações",
    tela: "Painel de Bordo",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "O texto das anotações, do Texto Livre e das legendas das fotos e dos vídeos novos começa com o tamanho 20; os blocos que já estavam nos slides continuam com 14.",
    ],
  },
  {
    publicada: "2026-11-24T09:13",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/centros-de-custo",
    itens: [
      "Nos Centros de Custo, o Centro de Custo (Controladoria) muda também com movimentos: o realizado passa ao nome novo em todas as competências, e as lotações importadas do grupo vão junto. Os cenários analíticos ficam com o nome deles, ligados pelo Código RM nos Resultados. A mensagem depois de gravar diz o que mudou.",
    ],
  },
  {
    publicada: "2026-11-24T09:13",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/unidades",
    itens: [
      "Nas Unidades, o botão Novo inclui uma unidade, com o próximo código. A apuração, os Resultados e os cenários calculam só as cinco unidades com regra própria: a nova fica fora da DRE até ganhar a regra dela.",
    ],
  },
  // 23/11/2026, à tarde: as Verificações sem os valores das remunerações.
  {
    publicada: "2026-11-23T12:59",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Verificações, os textos não trazem mais os valores das remunerações: nas verificações do Quadro de Lotação, só a função e os meses; em Salários que Não Variam com os Colaboradores, só os colaboradores; em Valores Fora da DRE, nas contas de mão de obra, só os meses.",
    ],
  },
  // 23/11/2026: a aba Departamentos, o Atingimento com o sinal, os ícones dos sinais, o comparado dos cenários e a receita prévia no extrato.
  {
    publicada: "2026-11-23T12:34",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nova aba Departamentos, antes de Centros de Custo: a DRE do Consolidado, com os mesmos totais, mas cada departamento de custos e despesas (de Custos de Produção a Despesas Administrativas) abre pelos centros de custo, com o valor de cada um no departamento (pelos rateios do mês); depois dos centros, as atribuições com o que não vem deles (as de centros, com “(Outros)” no nome). Com o orçado da Comparação Padrão.",
      "O Atingimento passa a ser o realizado sobre o orçado menos 100%, com o sinal: 106,5% aparece como +6,5%, e 92,5%, como -7,5% (também no Exportar).",
      "No extrato das linhas de Receita Bruta e Líquida de Frete e de Montagem, a parte da receita prévia mostra direto a tabela dos itens importados na Receita Prévia (os valores e o andamento), no lugar do botão da memória de cálculo.",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "A legenda dos sinais (Melhor, Até 5% Var. e Pior) traz um quadrado de cada cor, e nos cards o ícone, na cor do sinal, aponta para cima quando o realizado é maior que o comparado e para baixo quando é menor, qualquer que seja o comportamento do card.",
      "Na aba Variações, o Atingimento sai com o sinal (+6,5%, -7,5%).",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Nova aba Departamentos, antes de Centros de Custo: a DRE do Consolidado do cenário, com os mesmos totais, mas cada departamento de custos e despesas abre pelos grupos de centros de custo (pelo rateio do cenário e, com a caixa Aplicar Reajustes, com os reajustes); depois deles, as atribuições com o que não vem dos centros.",
      "A coluna do cenário comparado tem o rótulo da marcação dele, com o exercício dele (ORÇADO TOTAL/26, FORECAST TOTAL/26, ANTERIOR TOTAL/25…); sem marcação, COMPARADO TOTAL/26.",
      "O Exportar (Excel e PDF) leva o comparado e as variações (Diferença, Atingimento e Eficiência).",
      "O Atingimento passa a ser o cenário sobre o comparado menos 100%, com o sinal (+6,5%, -7,5%).",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "A coluna do cenário comparado tem o rótulo da marcação dele, com o exercício dele (ORÇADO TOTAL/26, FORECAST TOTAL/26…); sem marcação, COMPARADO TOTAL/26.",
      "O Exportar (Excel e PDF) leva o comparado e as variações (Diferença, Atingimento e Eficiência), e o Atingimento sai com o sinal (+6,5%, -7,5%).",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Cenários Analíticos",
    tela: "Painel de Bordo",
    rota: "/cenarios-e-projecoes/analiticos/0/painel-de-bordo",
    itens: [
      "A legenda dos sinais traz um quadrado de cada cor, e nos cards o ícone, na cor do sinal, aponta para cima quando o cenário é maior que o comparado e para baixo quando é menor.",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Cenários Sintéticos",
    tela: "Painel de Bordo",
    rota: "/cenarios-e-projecoes/sinteticos/0/painel-de-bordo",
    itens: [
      "A legenda dos sinais traz um quadrado de cada cor, e nos cards o ícone, na cor do sinal, aponta para cima quando o cenário é maior que o comparado e para baixo quando é menor.",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "Nos cards e nas legendas dos sinais, o mesmo padrão dos Painéis de Bordo: a legenda em quadrados de cada cor e o ícone dos cards para cima ou para baixo conforme o realizado é maior ou menor que o comparado.",
      "Nas tabelas de Resultados, o Atingimento sai com o sinal (+6,5%, -7,5%).",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: ["O Atingimento passa a ser o realizado sobre o vendido menos 100%, com o sinal (+6,5%, -7,5%)."],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "No extrato das linhas de Receita Bruta e Líquida de Frete e de Montagem, a parte da receita prévia mostra direto a tabela dos itens importados (os valores e o andamento), no lugar do botão da memória de cálculo.",
    ],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Gestão de Colaboradores",
    tela: "Painel de Bordo",
    rota: "/gestao-de-colaboradores/painel-de-bordo/resultados",
    itens: ["A legenda dos sinais traz um quadrado de cada cor, e o ícone dos cards aponta para cima ou para baixo conforme o valor é maior ou menor que o comparado."],
  },
  {
    publicada: "2026-11-23T12:34",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: ["Nos cards em imagem, o ícone do desvio aponta para cima ou para baixo conforme o realizado é maior ou menor que o comparado, como no Painel de Bordo."],
  },
  // 22/11/2026, à noite: as colunas e o responsável das Verificações.
  {
    publicada: "2026-11-22T23:05",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Verificações, a coluna Linha / Centro de Custo mostra só o nome do centro de custo (a função, o tipo ou a conta vêm no começo da explicação), e a Situação (Pendente ou De Acordo, em etiqueta) passa a ser a última coluna, depois do Responsável.",
      "O perfil Gente e Gestão entra na escolha do responsável imediato no nível do Coordenador.",
    ],
  },
  // 22/11/2026, à noite: a aba Centros de Custo dos Resultados com os reajustes.
  {
    publicada: "2026-11-22T23:05",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Na aba Centros de Custo, com a caixa Aplicar Reajustes marcada (a DRE calculada com os reajustes), os valores de cada centro vêm com os reajustes, e os totais batem com o Consolidado. A aba Centros de Custo das Premissas continua com os valores sem eles.",
    ],
  },
  // 22/11/2026, mais tarde: a troca de referência mantendo os meses não muda o resultado.
  {
    publicada: "2026-11-22T21:33",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Em Referência, com “Manter os Valores dos Meses”, a mão de obra das médias do cenário fica como está e a do outro analítico não vem: trocar a referência e recalcular não muda o resultado. Os Encargos e Benefícios dos grupos com a mão de obra das médias ficam os replicados até o próximo “Replicar Médias”, que os leva às médias novas.",
    ],
  },
  // 22/11/2026, à noite: a mão de obra das médias e a Demanda Diária das linhas por dia útil de Serviços no Replicar Médias.
  {
    publicada: "2026-11-22T20:45",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Em Referência, o “Replicar Médias” leva as Médias de Referência das Remunerações CLT e PJ e dos Encargos e Benefícios (MOD e MOI) direto à aba Centros de Custo das Premissas, em cada grupo de centros com essas médias, tenha ou não linhas no Quadro de Lotação: com as médias do realizado, a soma de cada linha até o último mês da referência bate com o realizado. O grupo volta a calcular pelo Quadro de Lotação quando o quadro dele muda (o “Apagar Valores” também o devolve). Fora disso, as Remunerações vêm sempre do Quadro de Lotação e não se digitam nem se importam; os Benefícios Adicionais, as Horas Extras, as Multas Rescisórias e o Pró-Labore continuam digitáveis.",
      "Em Serviços, nas linhas com os valores por dia útil (Vedação, Fundação, Capeamento e Telhamento), o “Replicar Médias” põe Demanda Diária 1 nos meses em branco (a demanda digitada fica).",
    ],
  },
  // 22/11/2026, à noite: a verificação Mão de Obra das Médias.
  {
    publicada: "2026-11-22T20:45",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Verificações, a verificação Mão de Obra das Médias, uma por grupo de centros que recebeu as médias da mão de obra pelo “Replicar Médias”: “Médias das Remunerações, Encargos e Benefícios replicadas diretamente nos Centros de Custo (sem origem do Quadro de Lotação).”",
    ],
  },
  // 22/11/2026, à tarde: o menu do usuário.
  {
    publicada: "2026-11-22T14:23",
    processo: TODO_O_SIG,
    itens: [
      "No menu do usuário: ele abre no seu nome e na engrenagem ao lado dele; a Tela Inicial mostra o nome da tela escolhida num retângulo que abre a lista (a escolhida em amarelo e negrito, e os grupos com o destaque amarelo, como no menu lateral); o Tema em retângulos; a Acessibilidade com as cores dos destaques (vermelho, amarelo e verde, ou, no Daltonismo, azul no lugar do verde); e o Zoom com A↓, A e A↑. As opções têm todas a mesma largura, a partir da metade do menu.",
    ],
  },
  // 22/11/2026, à tarde: as Remunerações dos grupos sem linhas no Quadro de Lotação e o Replicar Médias.
  {
    publicada: "2026-11-22T14:23",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Em Referência, o “Replicar Médias” leva a Média de Referência também às Remunerações CLT e PJ (as contas da MOD e da MOI) dos grupos de centros sem linhas no Quadro de Lotação; nesses grupos, elas se digitam e se importam na aba Centros de Custo das Premissas, como as outras contas (nos grupos com linhas, continuam calculadas pelo Quadro de Lotação).",
      "O “Replicar Médias” só conta e grava os meses que mudam: rodado de novo, sem nada a mudar, ele avisa “Nada a replicar” e não deixa a DRE pendente de recálculo nem entra no Histórico.",
    ],
  },
  // 22/11/2026, à tarde: a verificação Colaboradores sem Salário por centro de custo.
  {
    publicada: "2026-11-22T14:23",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: ["Na aba Verificações, Colaboradores sem Salário vem uma vez por centro de custo (com as funções dele no texto), e não uma por função."],
  },
  // 22/11/2026: o comparativo na aba Centros de Custo dos Resultados dos analíticos.
  {
    publicada: "2026-11-22T11:23",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Na aba Centros de Custo, o grupo escolhido traz o comparativo, como as unidades: depois do total, a coluna Comparado Total, com a Diferença, o Atingimento e a Eficiência. Com um cenário comparado analítico, é o total do mesmo grupo nele; com um sintético (sem centros de custo), a Média de Referência de cada conta do grupo × 12, sem o % e o R$/m³ — parado sobre o rótulo da coluna, a dica diz qual dos dois é.",
    ],
  },
  // 22/11/2026: o Valor Mensal do modal do Benefício Padrão.
  {
    publicada: "2026-11-22T11:23",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: ["No modal Novo / Editar Benefício Padrão, o Valor Mensal fica à esquerda e, ao sair do campo, ganha o separador de milhar e duas casas (1500 vira 1.500,00)."],
  },
  // 21/11/2026, à tarde: o modal dos índices com a rolagem só nas combinações.
  {
    publicada: "2026-11-21T16:22",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "No modal dos índices (Comparativo e Reajustes), só as linhas das combinações rolam: os campos do índice e os rótulos da tabela ficam fixos, e os botões, no pé. “Incluir Combinação” leva a lista até a linha nova.",
    ],
  },
  // 21/11/2026, à tarde: o departamento Receita Operacional nos índices.
  {
    publicada: "2026-11-21T15:46",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "No modal dos índices (Comparativo e Reajustes), o Departamento Receita Operacional, na Matriz, na Filial e em Serviços: as atribuições Receita Operacional Bruta, Impostos Operacionais e Receita Operacional Líquida, com as contas de cada uma. Nos Índices de Reajuste, reajustar os Impostos Operacionais multiplica os impostos (a ROB menos a ROL) pelo fator, e a ROL passa a ser a ROB menos eles; por isso, na mesma unidade, a ROL só pode ter o mesmo índice dos impostos.",
    ],
  },
  // 21/11/2026: o Recalcular dos analíticos (as alterações pendentes de recálculo e a caixa Aplicar Reajustes) e os filtros do Quadro de Lotação.
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "As gravações das Configurações, das Premissas e dos Índices de Reajuste ficam mais rápidas: elas não refazem a DRE na hora. O destaque Pendente de Recálculo, com a borda vermelha, conta as alterações ainda fora da DRE (Configurações, Premissas e Reajustes), e o “Recalcular” — clicável só com alguma pendente — refaz a DRE com todas.",
      "A caixa “Aplicar Reajustes”, antes do “Recalcular”, ocupa o lugar do botão Aplicar / Remover Reajustes das Configurações: marcada, o Recalcular aplica os reajustes na DRE; desmarcada, os tira.",
      "Congelar a versão e marcar o cenário pedem o Recalcular antes, se houver alterações pendentes.",
    ],
  },
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Quadro de Lotação, os rótulos Unidade, Tipo, Função e Centro de Custo ordenam e filtram as linhas, como nas demais tabelas (no lugar da busca), e o Centro de Custo aparece só com o nome.",
    ],
  },
  // 21/11/2026: os Benefícios Padrão dos cenários analíticos (a aba das Configurações e o botão Benefícios do Quadro de Lotação).
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "A aba Benefícios Padrão, depois de Centros de Custo: os benefícios do cenário (Cesta Básica, Vale-Transporte, Seguro de Vida, Plano de Saúde…), com o Nome, a Descrição e o Valor Mensal (/ Colab.). “Novo Benefício” inclui um, e o clique numa linha o edita ou exclui.",
    ],
  },
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Quadro de Lotação, o botão Benefícios, depois de “Nova Entrada”: com linhas e meses marcados, aplica a eles os Benefícios Padrão escolhidos no modal. Cada mês ganha a coluna Benefícios, depois do Salário Total: os colaboradores da linha × a soma dos benefícios aplicados.",
      "Nos Encargos e Benefícios de cada grupo, na aba Centros de Custo, a linha Benefícios Padrão soma os Benefícios das linhas do Quadro de Lotação dos centros do grupo e entra na conta Encargos e Benefícios da DRE, com os Benefícios Adicionais.",
      "No Exportar Premissas, a aba Quadro de Lotação traz a coluna Benefícios em cada mês (o valor se digita) e os centros de custo, a linha Benefícios Padrão em fórmula. As planilhas sem essa coluna e sem essa linha continuam se importando.",
    ],
  },
  // 21/11/2026: as Regras de Rateio de cada cenário analítico, o Compartilhar dos cenários particulares, o Responsável das
  // Verificações, a Vigência com calendário nas Redistribuições e as tabelas das Prévias.
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "A aba Regras de Rateio, depois de Centros de Custo: a cópia das regras de Cadastros Gerais / Regras de Rateio neste cenário, que o cálculo dos rateios do cenário passa a usar no lugar das de Cadastros Gerais. Os cenários que já existiam ganharam a cópia das regras de hoje (nada muda nos valores). “Novo Rateio” inclui uma regra Paramétrica ou um conjunto Fixo, o clique numa regra a edita, e cada mudança fica no Histórico; “Trazer Novos” traz as regras que surgirem em Cadastros Gerais.",
      "Com a visualização Particular, o Compartilhar, logo depois dela, convida outros usuários a ver o cenário. Cada convidado usa as telas pelo seu perfil: o perfil só de leitura só vê.",
      "No modal Redistribuição de Gastos, a Vigência (Início e Fim) tem o calendário, como nas Regras de Rateio: a data escolhida vale o mês inteiro dela.",
    ],
  },
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Sintéticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/sinteticos/0/configuracoes",
    itens: ["Com a visualização Particular, o Compartilhar, logo depois dela, convida outros usuários a ver o cenário. Cada convidado usa as telas pelo seu perfil: o perfil só de leitura só vê."],
  },
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Verificações, a coluna Responsável traz só o responsável imediato pela linha ou pelo centro: o Analista; sem ele, o Coordenador; sem ele, o Estratégico; sem ele, o Gestor. Ele (ou o Administrador) dá o De Acordo.",
    ],
  },
  {
    publicada: "2026-11-21T14:52",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/redistribuicoes-de-gastos",
    itens: ["No modal Redistribuição de Gastos, a Vigência (Início e Fim) tem o calendário, como nas Regras de Rateio: a data escolhida vale o mês inteiro dela."],
  },
  {
    publicada: "2026-11-21T14:52",
    processo: "Fechamento Mensal",
    tela: "Prévias",
    rota: "/fechamento-mensal/0000-00/previas/receita",
    itens: [
      "As tabelas das abas Receita e Estoque seguem o padrão das telas com mais de uma tabela: o destaque de cada uma (o título, a descrição e os botões, com o Exportar por último), que flutua sobre a tabela ao rolar, e os rótulos das colunas presos.",
    ],
  },
  // 21/11/2026: os Índices de Comparação e de Reajuste com as combinações, na aba Comparativo e Reajustes.
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "As abas Comparativo e Reajustes viraram uma só, Comparativo e Reajustes: o Cenário Comparado, os Índices de Comparação (antes, de Referência) e, abaixo deles, os Índices de Reajuste.",
      "Os índices ficam numa tabela, como os Centros de Custo: clique numa linha para abrir o índice no modal (ou em “Novo Índice”) e grave; a tabela se atualiza. Na tabela dos Índices de Reajuste, a coluna Reajustes descreve do 1º ao 4º numa linha só.",
      "No modal, as Combinações dizem onde o índice vale: Unidade, Departamento, Atribuição e Conta, cada uma “Todas” ou uma escolha — uma unidade inteira, um departamento, uma atribuição ou só uma conta, quantas combinações precisar. Nos Índices de Reajuste, a Venda (Todas, Global ou Mercantil): Global ou Mercantil fica só com as contas dos Custos de Produção da Matriz e da Filial, na parte daquela venda. A mesma conta não pode estar em duas combinações nem em dois índices: o aviso no rodapé do modal impede a gravação.",
      "As tabelas Linha da DRE (Variações Máximas e Aplicação dos Reajustes) e os botões “Gravar Índices” saíram. Os índices que já estavam escolhidos nas contas aparecem com as combinações que alcançam as mesmas contas: nada muda nos valores.",
    ],
  },
  {
    publicada: "2026-11-21T14:52",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Nas abas das unidades (no Consolidado, não), a coluna Índice de Reajuste, antes de Janeiro, traz o índice de cada linha da DRE; com um cenário comparado, a coluna Índice de Comparação, antes do Comparativo e nas cores dele, traz o de comparação. Com índices diferentes nas contas de um total, “Vários”: passe o mouse para ver o de cada conta.",
    ],
  },
  // 21/11/2026 (publicada às 01:39): os Custos de Produção por venda nos Reajustes.
  {
    publicada: "2026-11-21T01:39",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na aba Reajustes, a Aplicação dos Reajustes tem os Custos de Produção em quatro grupos: Matriz Global, Matriz Mercantil, Filial Global e Filial Mercantil, cada um com os seus índices. Cada conta reajusta a parte de cada venda: os valores das premissas da tabela dela e, nas contas dos centros de custo e na depreciação, a parte do volume produzido dela no mês. Os índices já escolhidos para a Matriz e a Filial valem para as duas vendas até serem trocados.",
    ],
  },
  // 20/11/2026 (publicada às 23:56): os Indicadores Manuais listados no Importar Valores.
  {
    publicada: "2026-11-20T23:56",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "No Importar Valores, a coluna Indicadores Manuais lista os indicadores que o arquivo muda (como a Liberação de Projetos: Matriz), cada um com a caixa dele, como os centros de custo; na altura de “Escolher Arquivos”, a quantia de Indicadores, com o “Marcar Todos” / “Desmarcar Todos”.",
    ],
  },
  // 20/11/2026 (publicada às 23:42): o balde Complementar nas contas da Montagem, como no fechamento.
  {
    publicada: "2026-11-20T23:42",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "Os centros de custo de rateio Complementar que lançam nas contas de mão de obra da Montagem (como o Turn-Key - Obras) vão, como no fechamento mensal, para as contas equivalentes dos Complementares (CSC) da DRE de Serviços, e não mais para as da Montagem (CSM).",
    ],
  },
  // 20/11/2026 (publicada às 23:23): o Responsável das Verificações com todos os que podem justificar.
  {
    publicada: "2026-11-20T23:23",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Verificações, a coluna Responsável lista todos os usuários que podem justificar (dar o De Acordo) cada verificação: quem alterou os valores por último, se tem Editar na aba Verificações e a vê, e os Administradores. Quem alterou por último e não pode justificar aparece em cinza, embaixo.",
    ],
  },
  // 20/11/2026 (publicada às 22:21): a aba Verificações das Premissas (pedido do Adão).
  {
    publicada: "2026-11-20T22:21",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "A aba Verificações, a última, lista as inconsistências nos valores digitados ou importados: valores sem volume e volume sem receita (Matriz, Filial e Serviços); colaboradores sem salário, salário sem colaboradores, PJ sem aumento no ano e salário que cai (Quadro de Lotação); salários que não variam com os colaboradores, grupos com Quadro de Lotação e sem remunerações ou sem gastos gerais e valores que não chegam à DRE (Centros de Custo).",
      "Cada verificação mostra a aba (o clique a abre), a linha ou o centro de custo, os meses e o responsável (quem alterou os valores por último). Corrija os valores ou, se estiverem certos, marque as caixas (ou “Marcar Todas”) e clique em “De Acordo”: só o responsável ou o Administrador confirma. As abas com verificações pendentes mostram o sinal de alerta ao lado do nome.",
    ],
  },
  {
    publicada: "2026-11-20T22:21",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: ["O Congelar Versão pede as Verificações das Premissas todas corrigidas ou com o De Acordo."],
  },
  // 20/11/2026 (publicada às 22:21): as Redistribuições de Gastos com várias contas, a Unidade e as
  // lupas (pedido do Adão).
  {
    publicada: "2026-11-20T22:21",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/redistribuicoes-de-gastos",
    itens: [
      "No modal Redistribuição de Gastos, escolha quantas Contas da DRE precisar: digite parte do nome ou do código, ou use a lupa ao lado do campo para ver a lista das contas (com o código, o grupo, a atribuição e as unidades) e clicar numa. As escolhidas ficam listadas logo abaixo do campo, com o X para tirar, e a tabela Fornecedores traz os fornecedores com movimentos em qualquer delas.",
      "O campo Unidade, antes da Conta da DRE, filtra as contas oferecidas (Todas, Matriz, Filial, Serviços…).",
      "Em Redistribuir Para, cada centro de custo tem também a lupa, com a lista dos centros (o departamento, o grupo, a atribuição e o balde), como no modal Contestar.",
    ],
  },
  {
    publicada: "2026-11-20T22:21",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na aba Redistribuições de Gastos, o modal é o novo do cadastro: várias Contas da DRE por redistribuição (pela busca ou pela lupa), o filtro da Unidade e a lupa dos centros de custo do cenário em Redistribuir Para.",
    ],
  },
  // 20/11/2026 (publicada às 20:22): a receita de frete da Fundação, o Importar Valores sem arquivos "válidos" que não importam
  // nada e o clique nos cadastros do Quadro de Lotação (pedidos do Adão).
  {
    publicada: "2026-11-20T20:22",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Serviços, a Fundação tem também a Receita Bruta Média de Frete (R$ por m³), além da Complementar: a Receita Líquida de Frete sai dela pelos Impostos Operacionais, e o Frete e Descarga é o dos serviços complementares. A Receita Bruta e a Receita Líquida de Frete aparecem na DRE de Serviços do cenário.",
      "No Importar Valores, o arquivo fica Inválido, com o motivo abaixo do nome, quando uma aba do Exportar Premissas tem as colunas mudadas (uma coluna apagada, por exemplo: o SIG diz qual falta) e quando ele não muda nada no cenário (Nada a importar). Uma aba que não é do Exportar fica de fora, com um aviso.",
      "Na aba Quadro de Lotação, clicar na Unidade, no Tipo, na Função ou no Centro de Custo de uma linha abre o modal Editar Linha do Quadro de Lotação, o mesmo do menu Ações.",
    ],
  },
  // 20/11/2026 (publicada às 20:22): as linhas de frete na DRE de Serviços do realizado.
  {
    publicada: "2026-11-20T20:22",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Em Serviços, a DRE tem as linhas Receita Bruta de Frete e Receita Líquida de Frete: no realizado, ficam zeradas, porque o frete faturado com os serviços está na Receita Bruta Complementar.",
    ],
  },
  // 20/11/2026 (publicada às 17:13): a tabela do Importar Valores das Premissas, com as caixas do que cada arquivo
  // sobrescreve, e o Quadro de Lotação por departamento nos trechos repetidos (pedido do Adão).
  {
    publicada: "2026-11-20T17:13",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "No Importar Valores, a tabela mostra o que cada arquivo sobrescreve: em Produção e Serviços, as linhas (Estrutura, Alveolares, Montagem…) das abas Matriz, Filial e Serviços; em Centros de Custo, os centros de custo (gastos e Quadro de Lotação); em Investimentos, Extra-Operacional e Indicadores Manuais, Sobrescrever. Cada item vem com a caixa marcada: desmarque o que não quer importar. Acima da tabela, à direita, a quantia de Linhas e a de Centros de Custo, cada uma com o botão Desmarcar Todos (ou Marcar Todos). Sem nada a mudar, a coluna mostra Sem Alteração.",
      "Com dois arquivos, o quadro dos trechos repetidos pergunta pelo Quadro de Lotação de cada departamento: um arquivo de outros departamentos (só do Extra-Operacional, por exemplo) não tira mais as linhas do Quadro de Lotação do outro arquivo.",
      "A Situação de cada arquivo virou a etiqueta Válido ou Inválido, e a coluna Arquivo ficou mais larga.",
    ],
  },
  // 20/11/2026 (publicada às 13:22): Cadastros por cenário, etapas 1 e 2 — as abas Unidades, Departamentos, Centros de
  // Custo e Redistribuições de Gastos das Configurações.
  {
    publicada: "2026-11-20T13:22",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Novas abas Unidades, Departamentos, Centros de Custo e Redistribuições de Gastos, depois da Referência: as cópias dos cadastros com que o cenário calcula. Cada cenário analítico tem as suas (tiradas dos Cadastros Gerais na criação; a revisão leva as do cenário de origem), e mudar os Cadastros Gerais não muda o cenário: “Trazer Novos” inclui o que surgiu lá depois.",
      "Em Centros de Custo, edite o grupo (o Centro de Custo da Controladoria), o departamento, a atribuição, o rateio e a unidade dedicada de cada centro, ou inclua um centro que vale só no cenário; cada mudança recalcula a DRE do cenário. “Renomear Grupo” leva junto os valores do grupo (as premissas, os encargos, os benefícios, as justificativas e as realocações); se um grupo ficar sem centros, o SIG avisa antes de gravar.",
      "Em Unidades, mude o nome, a ordem e a situação de cada unidade só no cenário; em Departamentos, os departamentos e os grupos da DRE de cada um.",
      "Em Redistribuições de Gastos, as redistribuições do cenário (no mesmo modal do cadastro, com os departamentos e os centros de custo dele): na carga do realizado da referência, elas valem no lugar das dos Cadastros Gerais. Carregue o realizado de novo para uma mudança chegar às Médias de Referência.",
      "Nas abas com tabela das Configurações (as novas, o Comparativo e os Reajustes), o destaque acima de cada tabela, com os botões dela (Gravar e Exportar também), é um cartão à parte que flutua sobre a tabela ao rolar, como nas Premissas.",
      "Os Índices de Referência, as Variações Máximas, os Índices de Reajuste e a Aplicação dos Reajustes ganharam os filtros e a ordenação nos rótulos das colunas; nas tabelas da DRE, com um filtro, aparecem as linhas que passam, de todos os níveis.",
    ],
  },
  // 20/11/2026 (publicada às 13:22): os filtros padrão na aba Rateios das Premissas.
  {
    publicada: "2026-11-20T13:22",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: ["Na aba Rateios, a tabela ganhou os filtros e a ordenação nos rótulos das colunas (Chave, Destino, Linha, Und. e cada mês), como nas outras tabelas do SIG."],
  },
  // 20/11/2026 (publicada às 13:22): a Expedição Diária e a Variação do Estoque pelo Volume de Estoque (pedido do Adão).
  {
    publicada: "2026-11-20T13:22",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Nas abas Matriz e Filial, em Produção e Serviços, cada linha tem a Expedição Diária (m³/dia), separada da produção, e os cálculos Expedição no Mês e Volume de Estoque no Mês (a produção menos a expedição). Sem a Expedição Diária digitada no mês, a expedição é igual à produção. A Expedição (m³) da DRE do cenário sai dela.",
      "A Variação do Estoque passa a ser o custo unitário × o Volume de Estoque do mês. Na referência realizada, ela vai só para as Estacas, as únicas que movimentam o estoque, e o custo unitário é a variação do período ÷ o Volume de Estoque dele (o m³ produzido menos o expedido); a Expedição Diária de referência é o m³ expedido ÷ os dias úteis.",
      "Para as Médias de Referência novas, carregue de novo a referência do realizado (Configurações › Referência), com “Manter os Meses” para não apagar os meses já preenchidos.",
    ],
  },
  // 19/11/2026 (publicada às 19:18): as Devoluções e as Saídas opcionais para fechar.
  {
    publicada: "2026-11-19T19:18",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: ["As Devoluções e as Saídas passam a ser opcionais para fechar a competência (marcadas como Opcional na aba Em Vigor): o mês sem devoluções ou sem saídas fecha sem elas."],
  },
  // 19/11/2026 (publicada às 17:55): a aba Investimentos do Importar Valores substitui os investimentos de quem importa, e a
  // Demanda Diária das linhas de Serviços por dia útil sem Média de Referência (de outra sessão).
  {
    publicada: "2026-11-19T17:55",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "No Importar Valores, a aba Investimentos substitui os seus investimentos: os que você incluiu e não estão no arquivo saem do cenário, e os do arquivo entram ou são atualizados. Os de outros usuários ficam. O Exportar Premissas leva todos os investimentos do cenário nessa aba.",
      "Em Serviços, nas linhas sem volume nas listas do realizado (Vedação, Fundação, Capeamento, Telhamento), a Demanda Diária fica sem Média de Referência: o Replicar Médias e o Replicar Referências não a levam aos meses. Digite a demanda e os valores dos meses na mesma unidade.",
    ],
  },
  // 19/11/2026 (publicada às 16:25): os itens do movimento só dos documentos dele.
  {
    publicada: "2026-11-19T16:25",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nos extratos, o botão Itens e o modal Itens do Movimento trazem só a requisição ou a nota fiscal do movimento: o documento com o mesmo número mas de outra data (como nos lançamentos da folha) não aparece mais.",
    ],
  },
  // 19/11/2026 (publicada às 16:25): dois índices por conta nos Reajustes dos analíticos.
  {
    publicada: "2026-11-19T16:25",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na aba Reajustes, a Aplicação dos Reajustes tem duas colunas, 1º Índice de Reajuste e 2º Índice de Reajuste: cada conta pode ter até dois índices, que rodam na ordem (o 2º sobre o valor já reajustado pelo 1º). Preencher Selecionados escolhe em qual coluna aplicar.",
      "Os Custos de Produção aparecem em dois grupos de linhas, CUSTOS DE PRODUÇÃO: MATRIZ e CUSTOS DE PRODUÇÃO: FILIAL, cada um com os índices daquela unidade.",
    ],
  },
  // 19/11/2026 (publicada às 14:32): a aba Investimentos para todos os que a leem.
  {
    publicada: "2026-11-19T14:32",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "A aba Investimentos aparece para todos os que a leem, com a lista inteira, qualquer que seja o recorte (também com o recorte por centro de custo). A Depreciação continua no recorte de cada um.",
    ],
  },
  // 19/11/2026 (publicada às 13:20): os investimentos de quem os incluiu.
  {
    publicada: "2026-11-19T13:20",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Investimentos, a coluna Incluído Por diz quem incluiu cada investimento. Quem tem recorte altera e exclui só os que incluiu, também pelo Importar Valores; o Administrador, quem criou o cenário e quem não tem recorte alteram e excluem todos.",
    ],
  },
  // 19/11/2026 (publicada às 12:45): o modal do Pesquisar e o Recolher / Expandir meses nos Indicadores do Painel de Bordo.
  {
    publicada: "2026-11-19T12:45",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: "/resultados-empresariais/painel-de-bordo",
    itens: [
      "Na aba Indicadores, ao lado da lista dos grupos, o botão de Recolher / Expandir os meses, como em Resultados: recolhidos, ficam o mês do Período (com o orçado dele) e os acumulados.",
      "Na aba Indicadores, ao rolar a tabela para o lado na Comparação PROVA, a faixa dos grupos (Produção, Serviços…) não aparece mais por baixo das colunas fixas.",
    ],
  },
  {
    publicada: "2026-11-19T12:45",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["O modal do Pesquisar abre com metade da altura da tela, e a lista dos fornecedores e clientes (ou das contas) cabe inteira nele; com os resultados, ele cresce."],
  },
  // 19/11/2026 (publicada às 12:45): o Total e a Média nas Premissas e os Centros de Custo nos Resultados dos analíticos.
  {
    publicada: "2026-11-19T12:45",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Depois dos doze meses, as colunas Total e Média em todas as abas, menos nos Indicadores Manuais e nos Rateios: nos valores e nas quantidades, o Total soma os meses e a Média é o Total ÷ 12; nos colaboradores, os dois são a média do ano; nas taxas e nos percentuais (R$/m³, kg/m³, %…), a média dos meses com valor. No Quadro de Lotação, o Total e a Média têm as quatro colunas de cada mês (no lugar do Custo no Ano).",
      "Na aba Investimentos, quem tem a edição da aba inclui, altera e exclui qualquer investimento, de qualquer unidade e departamento, independente do recorte (também pelo Importar Valores), e vê as alterações deles no Histórico. A Depreciação continua no recorte de cada um.",
    ],
  },
  {
    publicada: "2026-11-19T12:45",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: [
      "A aba Centros de Custo, depois das unidades, como a de Resultados Empresariais: a lista dos grupos de centros com valor no cenário e, ao lado, a DRE do escolhido, mês a mês (as contas, as atribuições e o total do grupo, com o % e o R$/m³). No Exportar, também o Centro de Custo Atual.",
    ],
  },
  // 19/11/2026 (publicada às 12:45): os nomes dos indicadores e dos cards do Painel de Bordo se editam.
  {
    publicada: "2026-11-19T12:45",
    processo: "Cadastros Gerais",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "O nome dos Indicadores se edita: ao gravar, depois de confirmar, ele muda de uma vez nos valores importados e digitados, nas metas, nos cenários, nas fórmulas e nos cards dos Relatórios Executivos e dos Painéis de Bordo. O sistema conhece cada indicador pelo ID, e não pelo nome.",
      "As importações recusam o nome antigo de um indicador renomeado e dizem o nome novo: mude o nome nas planilhas antes de importar.",
      "O nome dos itens do Painel de Bordo (também o grupo, o quadro e a abreviação) muda junto nos cards dos Relatórios Executivos e dos Painéis de Bordo.",
    ],
  },
  // 18/11/2026, à noite (publicada em 19/11/2026, às 12:45): os pedidos do Adão depois da publicação das Variações.
  {
    publicada: "2026-11-19T12:45",
    processo: TODO_O_SIG,
    itens: [
      "No menu do usuário, logo abaixo da Acessibilidade, a opção Zoom: Menor (85%), Padrão (100%) ou Máximo (125%) — o tamanho dos textos e dos objetos das telas, para os monitores de resolução maior. A escolha fica guardada neste navegador.",
      "No menu lateral, os Resultados Vendidos (em desenvolvimento) ficam na Apuração dos Resultados, logo depois do Realizado por Obra; o grupo Criação de Cenários saiu.",
    ],
  },
  {
    publicada: "2026-11-19T12:45",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/departamentos",
    itens: ["A aba Departamentos vem antes da aba Linhas."],
  },
  {
    publicada: "2026-11-19T12:45",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/lancamento-inicial",
    itens: [
      "No Lançamento Inicial, os quadros de destaque Por Unidade e Por Departamento, acima da tabela (os colaboradores e o percentual de cada um, com os filtros da tabela), no lugar dos destaques do quadro do início e da competência fechada.",
    ],
  },
  {
    publicada: "2026-11-19T12:45",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: ["Na aba Realizado, os quadros de destaque Por Unidade e Por Departamento, acima da tabela: os colaboradores do fim do mês e o percentual de cada um, com os filtros da tabela."],
  },
  {
    publicada: "2026-11-19T12:45",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "À direita do título, a situação do salvamento, como nos Relatórios Executivos: Salvando…, Salvo às 14:32 ou Não Salvo (cada alteração se salva ao ser confirmada). O aviso dos rateios sem base saiu das Premissas e fica só nos Resultados do cenário.",
    ],
  },
  {
    publicada: "2026-11-19T12:45",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "No Pesquisar, a lista com busca traz todos os fornecedores e clientes (ou as contas de resultado) com movimentos no período: digite para filtrar e escolha — a pesquisa já começa, só com os movimentos do escolhido.",
      "Na aba Sem Centros de Custo, o Balancete de um lançamento sem centro de custo mostra só os movimentos da conta sem centro (antes, vinham também os dos outros centros).",
    ],
  },
  // 18/11/2026: o aviso dos itens de outra conta no modal Itens do Movimento.
  {
    publicada: "2026-11-18T20:25",
    processo: "Contestações de Gastos",
    tela: "Contestações",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: [
      "No modal Itens do Movimento (o botão Itens do Balancete), quando nenhum item está na conta e no centro de custo do movimento — a nota ou a requisição lançada no balancete em outra conta, como num pagamento a fornecedor —, um aviso diz onde os itens estão e que o movimento se contesta inteiro, no botão Contestar do Balancete.",
    ],
  },
  // 18/11/2026: a aba Variações dos Resultados Empresariais.
  {
    publicada: "2026-11-18T20:25",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "Nova aba Variações no Painel de Bordo, antes de Indicadores, em cards de destaque como os cards PROVA dos Relatórios Executivos: em cada unidade e em cada departamento dela (os grupos de custos e despesas da DRE, menos as Despesas Variáveis de Venda), três cards na largura da tela, cada um com as três contas de maiores variações — Atual · SET/26 (Vs. Realizado dos meses anteriores do exercício, a média deles), Atual · SET/26 (Vs. o cenário da Comparação) e Acumulado · JAN a SET/26 (Vs. o cenário da Comparação).",
      "Cada variação mostra a posição, a conta e a atribuição (∆1 · Cimento (Matérias Primas)), o Realizado e uma linha por comparado (a Média, o cenário da Comparação Padrão ou cada um da PROVA, na cor dele) com o Comparado, a Diferença (R$), o Atingimento (%) e a Eficiência (p.p.), com o sinal dos cards (melhor, até 5% ou pior). No alto, o Ordenar Por escolhe a medida que define as três maiores.",
      "A lupa ao lado do valor realizado abre os gastos por conta e por item, como nas abas das unidades de Resultados: no Atual, o extrato do mês (os lançamentos de origem, os movimentos de cada conta e os itens); no Acumulado, os meses da conta, e cada mês, o extrato dele. Cada unidade recolhe e expande, como os grupos das abas Resultados e Performance, e cada departamento tem o botão Copiar como Imagem dos cards dele; o Ordenar Por fica flutuante ao rolar a tela. O Exportar da aba baixa as variações em Excel ou PDF, na ordem escolhida.",
    ],
  },
  // 17/11/2026, fim da tarde: a conta Encargos e Benefícios sem os Benefícios Adicionais nas Premissas, os salários do Quadro
  // de Lotação dos cenários como o total da linha e as Médias de Referência sobre todos os meses da referência.
  {
    publicada: "2026-11-17T16:15",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na Referência pelo resultado realizado, cada Média de Referência (as contas dos centros de custo, as realocações, a depreciação base, o extra-operacional e os indicadores) é a soma do período ÷ todos os meses dele, também os meses sem valor: uma conta com valor num só mês de uma referência de 9 meses fica com esse valor ÷ 9. Vale nas próximas cargas da referência; para atualizar as médias de um cenário, carregue a referência de novo (com “Manter os Valores dos Meses”, os meses ficam como estão).",
    ],
  },
  {
    publicada: "2026-11-17T16:15",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Nos Centros de Custo, a conta Encargos e Benefícios mostra só o cálculo pelos percentuais, sem os Benefícios Adicionais: a soma das duas linhas dá o total da conta, que é o que vai para a DRE (na referência realizada, o realizado). Vale também na Média de Referência, no Total do Centro e no Exportar Premissas, inclusive nos meses do realizado.",
      "No Quadro de Lotação, o Salário Bruto e a Insalubridade / Periculosidade de cada mês são os da linha inteira (todos os colaboradores dela): os Salários e as Remunerações dos Centros de Custo, o Custo no Ano e o Exportar Premissas não multiplicam mais esses valores pela quantidade de colaboradores.",
    ],
  },
  // 17/11/2026, à tarde: sem os salários e os benefícios no Lançamento Inicial e sem os salários na Referência do Quadro de Lotação.
  {
    publicada: "2026-11-17T12:55",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/lancamento-inicial",
    itens: [
      "O Lançamento Inicial volta a ter só a Unidade, o Tipo, a Função e o Centro de Custo de cada colaborador: saem os salários da tabela e do modal, e a importação não lê mais as colunas de salário e de benefícios da planilha.",
    ],
  },
  {
    publicada: "2026-11-17T12:55",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "No Quadro de Lotação, a Referência mostra só a quantidade de colaboradores (Colab.), e o Replicar Referências leva só os Colaboradores. Os meses continuam com os colaboradores e os salários. O Exportar Premissas leva a mesma coluna da Referência.",
    ],
  },
  // 17/11/2026: as Premissas dos analíticos (Liberação de Projetos, destaques, Quadro de Lotação com os salários da referência),
  // os salários do Lançamento Inicial, o Exportar dos Resultados pela comparação da tela e o Testar Token das APIs (do TI).
  {
    publicada: "2026-11-17T09:00",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Nos Indicadores Manuais, a Liberação de Projetos da Matriz e da Filial: os meses digitados são a base do rateio de Projetos entre as duas unidades. O modal de edição dos indicadores passa a ser o mesmo Editar Valor das outras abas, com o reajuste e o histórico.",
      "A aba Rateios passa a ser a última.",
      "Os destaques das abas (menos Indicadores Manuais e Rateios) trazem o nome da tabela e acompanham a rolagem; o cabeçalho do Quadro de Lotação fica preso ao rolar, como nas outras abas. Nos Centros de Custo, a lista dos centros fica alinhada com os rótulos da tabela.",
      "No Quadro de Lotação, clique num valor para editá-lo no modal Editar Valor. As caixas das linhas e dos meses, “Marcar Todos os Meses” e “Limpar Seleção” marcam os valores, e “Replicar Referências” leva a referência de cada linha marcada aos meses marcados. A busca ficou mais larga.",
      "Com o QL Realizado como referência, as colunas da Referência do Quadro de Lotação trazem também o Salário Bruto, a Insalubridade / Periculosidade e o Salário Total de cada colaborador (a média do Lançamento Inicial com o mesmo centro, tipo e função). O Exportar Premissas leva as mesmas colunas.",
    ],
  },
  {
    publicada: "2026-11-17T09:00",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: ["Os destaques de Matriz, Filial, Serviços, Despesas e Extra e RN acompanham a rolagem da tabela."],
  },
  {
    publicada: "2026-11-17T09:00",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/lancamento-inicial",
    itens: [
      "No Lançamento Inicial, o Salário Bruto, o Salário Adicional (Peric. / Insal.) e o Salário Total (a soma dos dois, calculada) de cada colaborador, no modal e na tabela. A importação do Excel aceita também as colunas desses valores e os confere antes de gravar.",
    ],
  },
  {
    publicada: "2026-11-17T09:00",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: ["No Realizado, cada centro de custo aparece por função.", "Na Jornada, as ações de cada linha ficam no menu de três pontos."],
  },
  {
    publicada: "2026-11-17T09:00",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nas unidades, as linhas sem realizado aparecem só com o orçado diferente de zero no cenário comparado; as zeradas nos dois ficam de fora. O Exportar das unidades e do Consolidado traz as mesmas linhas da tela, pela comparação escolhida (a Padrão ou a PROVA).",
    ],
  },
  {
    publicada: "2026-11-17T09:00",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: ["No exemplo em curl, o botão Testar pede o token com um login do SIG, para ver que a API responde. O login e a senha não são salvos."],
  },
  // 16/11/2026: sem as senioridades (só as funções contam); o Tipo com Aprendiz e Estagiário.
  {
    publicada: "2026-11-16T10:00",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/cargos",
    itens: [
      "Sai a aba Senioridades: só as funções contam. Cada função existe uma vez, pelo nome; as funções de mesmo nome (uma por senioridade) viraram uma só, com os registros delas.",
      "O Tipo do colaborador passa a ter CLT, PJ, Aprendiz e Estagiário. Os colaboradores que tinham a senioridade Aprendiz ou Estagiário ficaram com o Tipo correspondente.",
      "A importação das Funções usa as colunas Função, Descrição, Competências e Atividades; a do Lançamento Inicial, Unidade, Tipo, Função e Centro de Custo.",
    ],
  },
  {
    publicada: "2026-11-16T10:00",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "No modal Nova Movimentação, o Tipo tem CLT, PJ, Aprendiz e Estagiário, e a Função aparece sem a senioridade.",
      "No Realizado, o fim do mês por tipo ganha as colunas Aprendizes e Estagiários, ao lado de CLT e PJ.",
    ],
  },
  {
    publicada: "2026-11-16T10:00",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Quadro de Lotação, sai a coluna Senioridade: o Tipo (CLT, PJ, Aprendiz ou Estagiário) separa os Aprendizes, com o Fundo de Garantia: Aprendiz, e os Estagiários, sem encargos. As linhas que só se diferenciavam pela senioridade viraram uma, com os colaboradores somados e o salário pela média ponderada (o custo não mudou).",
      "No Exportar Premissas, a aba Quadro de Lotação sai sem a coluna Senioridade, com o Tipo em lista. Um arquivo exportado antes ainda se importa: o Aprendiz e o Estagiário da Senioridade viram o Tipo da linha.",
    ],
  },
  // 13/11/2026 (noite): as Redistribuições de Gastos, a Jornada, a Tela Inicial, a largura das colunas e os demais ajustes do dia.
  {
    publicada: "2026-11-13T18:55",
    processo: TODO_O_SIG,
    itens: [
      "Em todas as tabelas (fora dos modais), arraste a divisa entre os rótulos de duas colunas para ajustar a largura delas; o duplo clique na divisa volta ao padrão. As larguras ficam guardadas neste navegador.",
      "No menu do usuário, logo antes do Tema, a opção Tela Inicial: escolha o processo que o SIG abre depois do login (Padrão: as competências do Fechamento Mensal). A escolha fica guardada neste navegador.",
      "Cadastros da Controladoria passa a se chamar Cadastros Gerais, no menu lateral, no caminho do topo e nos Perfis.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Cadastros Gerais",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/redistribuicoes-de-gastos",
    itens: [
      "A aba Redistribuições de Gastos, depois das Regras de Rateio: escolha o Departamento e a Conta da DRE, marque os fornecedores com movimentos nessa combinação e diga para quais centros de custo os gastos vão, com o percentual de cada um (somando 100%) e a vigência por mês. Na apuração, cada movimento desses fornecedores se divide entre os centros escolhidos; a conta da DRE não muda.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Cadastros Gerais",
    tela: "Contábil",
    rota: "/cadastros-gerais/contabil/contas-de-resultado",
    itens: [
      "Em Contas de Resultado, o campo Linha da DRE passa a se chamar Linha do DRE e ganha a opção Sem Resultado, com ou sem departamento: a conta fica fora da DRE, e os movimentos dela não aparecem como pendência na Classificação dos fechamentos. Na lista, a conta aparece com o traço (—) das contas sintéticas.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "As colunas % e R$/m³, com as mesmas regras dos Resultados Empresariais, na tela e no Exportar.",
      "O Exportar do extrato traz os movimentos com o centro de custo corrigido (pelas contestações, pelas reclassificações por fornecedor e pelas redistribuições), e o movimento contestado entra uma vez só.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Fechamento Mensal",
    tela: "Classificação",
    rota: "/fechamento-mensal/0000-00/classificacao",
    itens: ["O lançamento de uma conta Sem Resultado aparece com Sem Resultado na coluna Classificação na DRE, sem pendência."],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nas próximas apurações, os Resultados por Linha e a aba Obras seguem o centro de custo que vale para o movimento: o que uma contestação, uma reclassificação por fornecedor ou uma redistribuição tirou de uma obra deixa de contar nela.",
      "O Exportar do extrato traz os movimentos com o centro de custo corrigido, e o movimento contestado entra uma vez só.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "A aba Controle passa a se chamar Aprovações e é a única com o recorte do perfil: Movimentações (inclusive o Excluir), Realizado e o Painel de Bordo mostram o quadro inteiro.",
      "No modal Nova Movimentação, sai o campo Senioridade (vale a da função); o Tipo de Movimentação vem antes da Classificação, que lista só as do tipo escolhido; a caixa Gerar Vaga em Aberto fica ao lado da Origem.",
      "No Realizado, a coluna Departamento vem antes do Centro de Custo.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao/0000-00/jornada",
    itens: [
      "A aba Jornada, depois do Realizado: as linhas do quadro realizado (Departamento, Centro de Custo e Função), com as Horas Extras (HH:MM) e as Faltas (dias). O Editar de cada linha abre o modal para informá-las, enquanto a competência está aberta.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/lancamento-inicial",
    itens: ["No Lançamento Inicial, o Importar e o Novo ficam bloqueados quando há competências fechadas na Gestão de Colaboradores; o aviso diz quais."],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Central de Conectividade",
    tela: "Acessos",
    rota: "/central-de-conectividade/acessos",
    itens: ["A tela Acessos, depois da tela APIs. A aba APIs traz o que ficava na aba Acesso às APIs: os pedidos do período, os recusados, os usuários e os endereços, com o bloqueio de um usuário ou de um endereço para quem edita."],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Replicar Referências, logo depois do Reajustar Marcados: põe a Média de Ref. nas contas e nos meses marcados (no Histórico, Referências Replicadas).",
      "Na aba Centros de Custo, o botão ao lado de cada conta abre as Contas do Balancete: as contas do RM que caem nela.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Cenários Analíticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/analiticos/0/resultados",
    itens: ["Em todas as abas, o botão ao lado de cada conta abre as Contas do Balancete: as contas do RM que caem nela."],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "Com um vídeo escolhido na edição, o Configurar da barra abre as Configurações do Vídeo: Reprodução Automática (o vídeo começa sozinho na leitura e na apresentação) e Recomeçar ao Terminar. Valem nos vídeos do computador e do YouTube; no Facebook, só a Reprodução Automática.",
    ],
  },
  {
    publicada: "2026-11-13T18:55",
    processo: "Painéis e Apresentações",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Com um vídeo escolhido na edição, o Configurar da barra abre as Configurações do Vídeo: Reprodução Automática (o vídeo começa sozinho na leitura e na apresentação) e Recomeçar ao Terminar. Valem nos vídeos do computador e do YouTube; no Facebook, só a Reprodução Automática.",
    ],
  },
  // 13/11/2026: as Reclassificações Por Fornecedor e o Acesso às Informações dos cenários analíticos.
  {
    publicada: "2026-11-13T08:44",
    processo: "Cadastros da Apuração",
    tela: "Reclassificações",
    rota: "/cadastros-gerais/contabil/reclassificacoes-por-conta",
    itens: [
      "A tela Reclassificações de Conta passa a se chamar Reclassificações, com as abas Por Conta (o cadastro de sempre) e Por Fornecedor.",
      "Na aba Por Fornecedor, cadastre o fornecedor (a lista dos fornecedores com movimentos já importados) e o Centro de Custo Imperativo: no fechamento mensal, todos os movimentos do fornecedor vão para esse centro, seja qual for o centro em que o RM os lançou. Muda só o centro: as reclassificações Por Conta continuam valendo pelo centro do RM, e a contestação validada continua por cima.",
    ],
  },
  {
    publicada: "2026-11-13T08:44",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na aba Cenário, a opção Acesso às Informações: Geral (todos veem todas as premissas) ou Por Recorte (quem tem recorte no perfil vê só as premissas e o histórico do seu recorte: o Gestor, os seus departamentos; o Coordenador, os grupos de centros com algum centro dele). Quem criou o cenário e os Administradores veem tudo, e só eles mudam a opção.",
      "A aba Reajustes (Índices de Reajuste e Aplicação dos Reajustes) fica nas Configurações, depois do Comparativo.",
    ],
  },
  {
    publicada: "2026-11-13T08:44",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Com o Acesso às Informações Por Recorte, as abas, o Exportar Premissas e o Importar Valores ficam no recorte de quem acessa, com um aviso.",
      "Na aba Investimentos, os de Despesas e Extra têm o campo Departamento: Logística, Técnico, Comercial, Administrativo ou Extra-Operacional.",
      "A aba Reajustes saiu das Premissas: fica em Configurações / Reajustes.",
    ],
  },
  // 12/11/2026, 16:47
  {
    publicada: "2026-11-12T16:47",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/analiticos/0/configuracoes",
    itens: [
      "Na aba Referência, os botões Replicar Médias e Apagar Valores ficam logo depois de Realocar (na referência de outro cenário, depois de Carregar Cenário). Valem para todas as abas das Premissas.",
      "Na aba Cenário, a opção Edição das Configurações: Particular (só quem criou o cenário e os Administradores alteram as Configurações) ou Pública (todos com permissão de editar as Configurações). Vale para toda a tela: todas as abas e ações. Só quem criou o cenário ou um Administrador muda a opção.",
    ],
  },
  {
    publicada: "2026-11-12T16:47",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: ["Replicar Médias e Apagar Valores ficam em Configurações / Referência, logo depois de Realocar."],
  },
  {
    publicada: "2026-11-12T16:47",
    processo: "Cenários Sintéticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes/sinteticos/0/configuracoes",
    itens: [
      "Na aba Cenário, a opção Edição das Configurações: Particular (só quem criou o cenário e os Administradores alteram as Configurações) ou Pública (todos com permissão de editar as Configurações). Vale para toda a tela: todas as abas e ações. Só quem criou o cenário ou um Administrador muda a opção.",
    ],
  },
  {
    publicada: "2026-11-12T16:47",
    processo: "Cenários Sintéticos",
    tela: "Resultados",
    rota: "/cenarios-e-projecoes/sinteticos/0/resultados",
    itens: [
      "A aba Indicadores Manuais fica na tela Resultados, depois de RN: com a permissão de editar a aba, clique numa linha para digitar os meses; sem ela, clique no indicador para ver o gráfico. As permissões dos perfis passaram para a aba nova.",
    ],
  },
  // 12/11/2026, 15:24
  {
    publicada: "2026-11-12T15:24",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes",
    itens: ["No Comparativo, a PRODUÇÃO E SERVIÇOS (PS) aparece também nos níveis Totais e Atribuições, recolhida (a seta a abre), como em Resultados Empresariais."],
  },
  {
    publicada: "2026-11-12T15:24",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: ["Na aba Reajustes, a Aplicação dos Reajustes mostra a PRODUÇÃO E SERVIÇOS (PS), recolhida em Totais e Atribuições como em Resultados Empresariais, só para leitura: os volumes não se reajustam."],
  },
  // 12/11/2026, 14:22
  {
    publicada: "2026-11-12T14:22",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: ["No Exportar Premissas, o Total da Referência dos percentuais (os Encargos e Benefícios — INSS, FGTS, Férias e Décimo Terceiro — e os indicadores manuais em %) é a própria Média de Referência; nos valores, continua a Média × 12."],
  },
  // 12/11/2026, 13:25
  {
    publicada: "2026-11-12T13:25",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Na aba Centros de Custo, abaixo do Total de Colaboradores, uma linha de Salários para cada tipo de colaborador: Salários dos Aprendizes, dos Estagiários, CLT e PJ (colaboradores × Salário Total das linhas da aba Quadro de Lotação). Todos vão para a mão de obra da atribuição do grupo: as Remunerações CLT são a soma dos três primeiros, e as PJ, os Salários PJ; a outra mão de obra fica sem remunerações do Quadro de Lotação. No Exportar Premissas, as linhas e as Remunerações em fórmula.",
      "Na aba Centros de Custo, sem o aviso das linhas do grupo na aba Quadro de Lotação.",
      "Nas abas Investimentos e Extra-Operacional, cada tabela (Depreciação, Investimentos, Despesas e Extra e RN) tem o título e a descrição num card de destaque, com as funções dela à direita.",
    ],
  },
  {
    publicada: "2026-11-12T13:25",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "No Texto Livre, o menu da edição ganhou o Alinhamento (Esquerda, Justificado, Centralizado ou Direita), antes do espaçamento, e as Bordas, depois dele: as posições, o tipo, a espessura e a cor.",
      "Quando as abas das páginas não cabem, sem a barra de rolagem: elas rolam sozinhas até a página aberta (Página Anterior, Próxima Página, Nova Página ou Duplicar Página).",
    ],
  },
  {
    publicada: "2026-11-12T13:25",
    processo: "Painéis e Apresentações",
    tela: "Painel de Bordo",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "No Texto Livre, o menu da edição ganhou o Alinhamento (Esquerda, Justificado, Centralizado ou Direita), antes do espaçamento, e as Bordas, depois dele: as posições, o tipo, a espessura e a cor.",
      "Quando as abas não cabem, sem a barra de rolagem: elas rolam sozinhas até a aba aberta (Página Anterior, Próxima Página, Nova Página ou Duplicar Página).",
    ],
  },
  {
    publicada: "2026-11-12T13:25",
    processo: "Gestão de Colaboradores",
    rota: "/gestao-de-colaboradores",
    itens: [
      "Como no Fechamento Mensal, o processo abre nas competências do Quadro de Lotação; clicar numa delas abre o Quadro de Lotação dela. O nome do processo, no menu, na barra e no caminho do topo, volta às competências; o Quadro de Lotação da barra abre a última competência aberta.",
      "Os Cadastros passaram ao processo novo Cadastros Auxiliares.",
    ],
  },
  {
    publicada: "2026-11-12T13:25",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "A situação da competência (Aberta ou Fechada) fica à direita da barra do topo, e o mês, no caminho do topo (saíram do lado do título).",
      "No Realizado, sem os cards dos indicadores (ficam no Painel de Bordo) e sem o aviso do cenário sem a aba Quadro de Lotação; ao rolar, a tabela para logo abaixo do título, como nas outras telas.",
    ],
  },
  {
    publicada: "2026-11-12T13:25",
    processo: "Gestão de Colaboradores",
    tela: "Painel de Bordo",
    rota: "/gestao-de-colaboradores/painel-de-bordo/resultados",
    itens: ["O Configurar Gráficos, depois da Comparação, com os Rótulos e o Tipo, como no Painel de Bordo de Resultados Empresariais; sem a competência ao lado do título (o mês aparece nos cards)."],
  },
  {
    publicada: "2026-11-12T13:25",
    processo: "Cadastros Auxiliares",
    tela: "Gestão de Colaboradores",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/cargos",
    itens: [
      "O processo novo, abaixo da Gestão de Colaboradores, com os cadastros dos Processos Auxiliares: a tela Gestão de Colaboradores (“Colaboradores” na barra), antes a tela Cadastros da Gestão de Colaboradores, com as mesmas abas e permissões.",
    ],
  },
  // 12/11/2026, 11:10
  {
    publicada: "2026-11-12T11:10",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "Ao lado do Nova Página, o Duplicar Página: a cópia inteira da página aberta (os blocos, a Imagem de Fundo e as transições) entra logo depois dela; o nome escolhido ganha “(Cópia)”.",
      "Depois do Excluir a Página, o Ocultar Página: ativo, o olho cortado aparece antes do nome da página, e o Apresentar a pula e passa à próxima (ela também fica fora do PDF, do contador dos slides e do Sumário). Outro clique a mostra de novo.",
    ],
  },
  {
    publicada: "2026-11-12T11:10",
    processo: "Painéis e Apresentações",
    tela: "Painel de Bordo",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Ao lado do Nova Página, o Duplicar Página: a cópia inteira da aba aberta (os blocos, a Imagem de Fundo e as transições) entra logo depois dela; o nome escolhido ganha “(Cópia)”.",
      "Depois do Excluir a Página, o Ocultar Página: ativo, o olho cortado aparece antes do nome da aba, e o Apresentar a pula e passa à próxima (ela também fica fora do PDF, do contador dos slides e do Sumário). Outro clique a mostra de novo.",
    ],
  },
  {
    publicada: "2026-11-12T11:10",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "Os colaboradores (Aprendizes, Estagiários, CLT e PJ) vêm só da aba Quadro de Lotação, alimentada pela Gestão de Colaboradores: na aba Centros de Custo, são calculados em todos os grupos e não se digitam; o grupo sem linhas no Quadro de Lotação fica sem colaboradores.",
    ],
  },
  {
    publicada: "2026-11-12T11:10",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes",
    itens: [
      "Na Referência, com Resultado Realizado, a caixa Importar Quadro de Lotação Vigente: as linhas da aba Quadro de Lotação passam a ser as do Quadro de Lotação mais recente da Gestão de Colaboradores (em todos os meses), qualquer que seja o período De / Até; os salários das linhas que o cenário já tinha ficam.",
      "A referência realizada não traz mais os colaboradores das listas do Fechamento Mensal.",
    ],
  },
  {
    publicada: "2026-11-12T11:10",
    processo: "Gestão de Colaboradores",
    tela: "Cadastros",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/cargos",
    itens: ["Nos modais Importar das Funções e do Lançamento Inicial, os filtros nos rótulos da tabela da prévia."],
  },
  {
    publicada: "2026-11-12T11:10",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "No Realizado, os cards Quadro de Lotação, Turnover e Abertura de Vagas x Contratações com o destaque amarelo à esquerda.",
      "A lista Comparação no padrão das outras telas; no Abrir Competência, os campos Mês e Ano no espaçamento dos outros modais.",
    ],
  },
  {
    publicada: "2026-11-12T11:10",
    processo: "Gestão de Colaboradores",
    tela: "Painel de Bordo",
    rota: "/gestao-de-colaboradores/painel-de-bordo/resultados",
    itens: [
      "Os indicadores nos cards padrão do Painel de Bordo de Resultados Empresariais: o Atual e o Acumulado, com a comparação e o gráfico dos meses.",
      "Sem os campos do ano e do mês: o painel mostra sempre a competência mais recente do Quadro de Lotação (a em edição ou a última fechada), ao lado do título.",
    ],
  },
  {
    publicada: "2026-11-12T11:10",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: ["No modal do perfil, os Relatórios Executivos e os Painéis e Apresentações são processos do grupo Análises Gerenciais, cada um com a sua tela (antes, abas de um processo Análises Gerenciais)."],
  },
  // 12/11/2026, 09:00
  {
    publicada: "2026-11-12T09:00",
    processo: TODO_O_SIG,
    itens: [
      "O menu mudou: os Cenários Analíticos e os Cenários Sintéticos passaram para as Análises Gerenciais; a Criação de Cenários ficou com os Resultados Vendidos; o grupo Processos Administrativos se chama Processos Auxiliares e recebeu a Auditoria de Investimentos, os Inventários e Cíclicas e a Ociosidade do Maquinário (em desenvolvimento), e o grupo Gestão do Patrimônio saiu.",
      "A marcação Previsão dos cenários se chama Forecast nas etiquetas e nos cards (“vs. Forecast”).",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Pesquisar, antes do Exportar: os movimentos do balancete de um fornecedor ou cliente (digite ao menos três letras) ou de uma conta de resultado (escolha na lista do plano de contas), nas competências fechadas do exercício até o mês escolhido e só os que o seu perfil vê — o Mês, o Centro de Custo, a Atribuição, a Conta do DRE, a Conta de Resultado ou o Fornecedor/Cliente e o Valor, com a soma. Em cada movimento, Itens e Contestar, como no Balancete.",
      "A Comparação escolhida aqui vale também no Painel de Bordo, na hora.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "O botão Comparação (Padrão ou PROVA) também aqui, antes do Configurar Gráficos; mudar numa tela muda a outra.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "Nos cards do Painel e dos Indicadores, padrão e PROVA, o botão Dados do Card (no menu da edição, antes do gráfico) passa em ciclo de Atual e Acumulado a Apenas o Atual e Apenas o Acumulado; com um só, o card fica mais estreito, na proporção.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Painéis e Apresentações",
    tela: "Painel de Bordo",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "Nos cards do Painel e dos Indicadores, padrão e PROVA, o botão Dados do Card (no menu da edição, antes do gráfico) passa em ciclo de Atual e Acumulado a Apenas o Atual e Apenas o Acumulado; com um só, o card fica mais estreito, na proporção.",
      "No modal Transições, no Cronômetro, a caixa Recomeçar ao Terminar: ao fim do Avançar Após do último slide, a apresentação volta ao primeiro, em ciclo.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "A aba Reajustes, depois de Indicadores Manuais: os Índices de Reajuste (até quatro reajustes por índice, cada um com o Valor e o mês em que inicia) e a Aplicação dos Reajustes (o índice de cada conta), com Aplicar Reajustes / Remover Reajustes. Aplicados, os reajustes entram na DRE do cenário, e as demais abas das Premissas (menos Indicadores Manuais) e a Referência ficam bloqueadas até Remover Reajustes.",
      "Na aba Centros de Custo, os Colaboradores Aprendizes e Estagiários aparecem à parte dos CLT; os salários dos estagiários saem da base dos Encargos e Benefícios. As Remunerações CLT e PJ vêm sempre da aba Quadro de Lotação e não se digitam (sem linhas no Quadro de Lotação, ficam zeradas). O grupo, os centros e o destino ficam no card de destaque.",
      "Na aba Quadro de Lotação, o texto num destaque e o botão Nova Entrada.",
      "Exportar Premissas: sem as colunas de código; as primeiras colunas presas ao rolar; os rótulos com quebra de texto; com a referência carregada, os doze meses dela (Realizado ou Referência) antes da Média de Referência e o QL Realizado no Quadro de Lotação; os colaboradores e as Remunerações em fórmula sobre a aba Quadro de Lotação do arquivo.",
      "Importar Valores acha cada linha pelas descrições; a aba Quadro de Lotação do arquivo substitui as linhas do cenário nos departamentos dele (as iguais ficam, as alteradas mudam, as novas entram e as que faltam saem). Os arquivos de antes continuam valendo.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Cenários Analíticos",
    tela: "Configurações",
    rota: "/cenarios-e-projecoes",
    itens: [
      "A aba Índices saiu: o Comparativo traz o Cenário Comparado, os Índices de Referência e as Variações Máximas, cada um com o seu Gravar.",
      "Na Referência, a caixa Manter os Valores dos Meses: a referência troca só as Médias de Referência, e os meses digitados ou importados ficam.",
      "O Novo Cenário copiando outro leva também o Comparativo (o Cenário Comparado, os Índices e as Variações Máximas) e as realocações.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Gestão de Colaboradores",
    tela: "Cadastros",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/cargos",
    itens: [
      "Cada função se cadastra uma vez por senioridade, com a sua descrição, competências e atividades; as listas mostram a função com a senioridade (“Conferente · Pleno”), e escolher a função escolhe a senioridade. O Nível passou a se chamar Senioridade.",
      "O Importar das Funções substitui o cadastro: as funções fora da planilha são excluídas (a prévia diz quais), e o Lançamento Inicial que usa alguma delas é apagado junto; a planilha que exclui uma função das movimentações ou dos cenários é recusada.",
      "No Lançamento Inicial, o resumo do quadro fica num destaque, acima da tabela.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Arquivos Gerais",
    tela: "Treinamentos",
    rota: "/arquivos-gerais/treinamentos",
    itens: [
      "Cada arquivo tem o Processo (Geral ou um processo do menu), escolhido ao adicionar ou no Editar, novo no menu Ações; a lista mostra a coluna Processo e só os arquivos Gerais e os dos processos em que você vê alguma tela.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Arquivos Gerais",
    tela: "Informativos",
    rota: "/arquivos-gerais/informativos",
    itens: [
      "Cada arquivo tem o Processo (Geral ou um processo do menu), escolhido ao adicionar ou no Editar, novo no menu Ações; a lista mostra a coluna Processo e só os arquivos Gerais e os dos processos em que você vê alguma tela.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Cadastros da Controladoria",
    tela: "Analítico",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "Nos modais dos cards do Painel de Bordo e dos Indicadores, a lista de itens da Metodologia mostra, ao lado de cada item, o valor acumulado até a competência fechada mais recente; o Testar, antes do Gravar, mostra o Realizado (Atual) com a fórmula do formulário, sem gravar.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Cadastros da Controladoria",
    tela: "Controladoria",
    rota: "/cadastros-gerais/controladoria/departamentos",
    itens: [
      "A aba Departamentos: a Ordem, a Unidade, o Departamento e os Departamentos da DRE (os grupos da DRE de cada um), com a carga da Produção (Matriz e Filial), da Montagem e dos Complementares, das despesas (Logística, Técnico, Comercial e Administrativo) e do Extra-Operacional.",
    ],
  },
  {
    publicada: "2026-11-12T09:00",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "Na confirmação do Excluir Competência, o campo da competência fica à direita, alinhado com o Excluir.",
    ],
  },
  // 10/11/2026, 21:27
  {
    publicada: "2026-11-10T21:27",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "No modal Balancete do extrato, o botão Itens abre os itens do movimento com uma caixa em cada um: marque os itens e clique em Contestar Selecionados (no rodapé, à direita) para contestar só eles — o valor deles muda de centro de custo e/ou de conta, e o resto do movimento fica. O item já contestado mostra o número da contestação.",
      "Voltar aos Movimentos (no rodapé dos Itens, à esquerda) volta ao Balancete.",
      "No Contestar, ao escolher um centro de custo de outro departamento, a nova conta de resultado passa a ser obrigatória (a do movimento não serve no departamento novo).",
    ],
  },
  {
    publicada: "2026-11-10T21:27",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "No modal Balancete do extrato, o botão Itens abre os itens do movimento com uma caixa em cada um: marque os itens e clique em Contestar Selecionados (no rodapé, à direita) para contestar só eles — o valor deles muda de centro de custo e/ou de conta, e o resto do movimento fica. O item já contestado mostra o número da contestação.",
      "Voltar aos Movimentos (no rodapé dos Itens, à esquerda) volta ao Balancete.",
      "No Contestar, ao escolher um centro de custo de outro departamento, a nova conta de resultado passa a ser obrigatória (a do movimento não serve no departamento novo).",
    ],
  },
  {
    publicada: "2026-11-10T21:27",
    processo: "Fechamento Mensal",
    tela: "Lançamentos Manuais › Contestações",
    rota: "/fechamento-mensal/0000-00/lancamentos/contestacoes",
    itens: [
      "A contestação de itens de um movimento chega aqui pelo Processar das Validações, na competência do movimento: o estorno e o lançamento novo com o valor dos itens, e a descrição diz quantos itens.",
    ],
  },
  {
    publicada: "2026-11-10T21:27",
    processo: "Contestações de Gastos",
    tela: "Contestações",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: [
      "Na contestação de itens de um movimento, o Valor é o dos itens, com quantos são; no Ver Movimentos, os Itens mostram o número da contestação nos itens contestados, e Voltar aos Movimentos volta à lista.",
      "O Exportar leva também os Itens Contestados e o Valor do Movimento.",
    ],
  },
  {
    publicada: "2026-11-10T21:27",
    processo: "Contestações de Gastos",
    tela: "Validações",
    rota: "/contestacoes-de-gastos/validacoes",
    itens: [
      "O botão Alterar Status virou o menu Ações (⋮): Motivo, Justificativa, Ver Movimentos, Editar e Alterar Status. As colunas Motivo e Justificativa saíram da tabela (estão no menu e no Exportar), e o Movimento ocupa até quatro linhas.",
      "Editar troca o novo centro de custo e/ou a nova conta de resultado de uma contestação pendente ou acatada, sem movimento corrigido, com as mesmas listas e regras do Contestar; a situação não muda, e a alteração fica na Auditoria.",
      "O Processar lança a contestação de itens de um movimento na competência dele (aberta): o estorno e o lançamento novo com o valor dos itens, na aba Contestações dos Lançamentos Manuais.",
    ],
  },
  // 10/11/2026, 14:43
  {
    publicada: "2026-11-10T14:43",
    processo: TODO_O_SIG,
    itens: [
      "O menu ganha o grupo Processos Administrativos, entre a Apuração dos Resultados e a Controladoria: a Gestão de Colaboradores, em uso, e o Fluxo de Caixa, a Gestão de Credores e a Gestão da Segurança, em desenvolvimento.",
      "O Registros dos Indicadores, em desenvolvimento, saiu do menu.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Gestão de Colaboradores",
    tela: "Cadastros",
    rota: "/cadastros-auxiliares/gestao-de-colaboradores/cargos",
    itens: [
      "O processo entra em uso, com a tela Cadastros: as abas Senioridades, Funções, Movimentações (os tipos de movimentação, com a contagem Positiva, Negativa ou Nula e a aprovação Automática ou Manual), Classificações e Lançamento Inicial (o quadro de lotação do início, um colaborador por linha).",
      "Funções e Lançamento Inicial têm o Importar, com a prévia de cada linha (Nova, Alterada, Igual ou Inválida); com uma linha inválida, a importação é cancelada. O Lançamento Inicial pede a competência.",
      "No menu da coluna Ações, Editar, Inativar (ou Reativar) e Excluir, este só no registro que não está em uso.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Gestão de Colaboradores",
    tela: "Quadro de Lotação",
    rota: "/gestao-de-colaboradores/quadro-de-lotacao",
    itens: [
      "As competências do processo: Abrir Competência e, no menu Ações, Fechar, Reabrir e Excluir.",
      "Em cada competência, as abas Movimentações (o Novo registra admissões, reposições, desligamentos e vagas; o desligamento pode gerar a vaga em aberto), Controle (Aprovar e Reprovar as de aprovação manual) e Realizado (os indicadores do mês e a tabela por centro de custo).",
      "No Realizado, a lista Comparação, ao lado do título, compara com um cenário marcado (Previsão, Orçamento, Anterior ou Vendido): o mês e o acumulado nos cards e, com um cenário analítico que tem a aba Quadro de Lotação, as colunas Cenário e Diferença de cada centro de custo.",
      "Com recorte por departamento ou por centro de custo, as abas mostram só os seus centros.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Gestão de Colaboradores",
    tela: "Painel de Bordo",
    rota: "/gestao-de-colaboradores/painel-de-bordo/resultados",
    itens: [
      "Os indicadores Quadro de Lotação, Turnover e Abertura de Vagas x Contratações: na aba Resultados, um card por indicador (o mês, o anterior, o ano e as barras dos meses); na aba Indicadores, a tabela dos meses com o Acumulado.",
      "A lista Comparação, ao lado do título, traz o cenário marcado e a diferença nos cards e, na aba Indicadores, uma linha do cenário e outra da diferença abaixo de cada indicador.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Cenários Analíticos",
    tela: "Premissas",
    rota: "/cenarios-e-projecoes/analiticos/0/premissas",
    itens: [
      "A aba Quadro de Lotação, entre Serviços e Centros de Custo: as linhas como as do Lançamento Inicial (Unidade, Tipo, Senioridade, Função e Centro de Custo) e, em cada mês, os Colaboradores e o Salário Bruto, a Insalubridade / Periculosidade e o Salário Total de cada um, com o Custo no Ano. Nova Linha, a edição dos meses na própria tabela e o Excel (Exportar Premissas e Importar Valores).",
      "Na aba Centros de Custo, o grupo com linhas no Quadro de Lotação conta por elas os Colaboradores e as Remunerações CLT e PJ, que deixam de ser digitados; o grupo sem linhas fica como está.",
      "Nos Encargos e Benefícios, o FGTS em duas linhas: Fundo de Garantia: Aprendiz (2%), sobre os salários dos aprendizes, e Fundo de Garantia: CLT (8%).",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Cadastros da Controladoria",
    tela: "Indicadores",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "No montador da Metodologia, entram os itens Quadro de Lotação (por Departamento, com a Atribuição Geral, Direto ou Indireto, ou por Centro de Custo), Movimentos do QL (por movimentação, ou todas as de contagem Positiva ou Negativa) e Valor Registrado (o valor registrado no mês com o nome do indicador: importado, digitado ou apurado). O item Comercial e Administrativo saiu.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Cadastros da Controladoria",
    tela: "Centros de Custo",
    rota: "/cadastros-gerais/contabil/centros-de-custo",
    itens: [
      "Um centro de custo usado na Gestão de Colaboradores (o Lançamento Inicial e as movimentações) ou na aba Quadro de Lotação de um cenário não se exclui: inative-o.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: [
      "Nas linhas do Quadro de Lotação e dos Indicadores do Administrativo, o botão Apurar tira os valores do mês da Gestão de Colaboradores (a competência do Quadro de Lotação do mesmo mês), mostra o registrado hoje ao lado e os grava.",
      "A DRE do Comercial tem o Importar da linha, e o Saldo Inicial do Estoque aparece só na primeira competência.",
      "O balancete lê a coluna ID da aba Balancete (Lista), o ID do movimento no RM, que abre os itens da nota fiscal ou da requisição nos extratos.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "No modal Balancete do extrato, a coluna ID (o ID do movimento no RM, a coluna ID da aba Balancete (Lista)) e, na coluna Ações, o botão Itens: os itens da nota fiscal ou da requisição do movimento, com o produto, o centro de custo, a conta, a quantidade e os valores.",
      "Os Itens abrem só com os do centro de custo e da conta do movimento, que somam o valor dele; desmarcando a caixa, aparece o documento inteiro, com os do movimento em amarelo. O botão aparece nos meses cujo balancete foi importado com a coluna ID preenchida.",
      "O Exportar do extrato e do Balancete leva a coluna ID na aba Detalhes.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "No modal Balancete do extrato, a coluna ID (o ID do movimento no RM, a coluna ID da aba Balancete (Lista)) e, na coluna Ações, o botão Itens: os itens da nota fiscal ou da requisição do movimento, com o produto, o centro de custo, a conta, a quantidade e os valores.",
      "Os Itens abrem só com os do centro de custo e da conta do movimento, que somam o valor dele; desmarcando a caixa, aparece o documento inteiro, com os do movimento em amarelo. O botão aparece nos meses cujo balancete foi importado com a coluna ID preenchida.",
      "O Exportar do extrato e do Balancete leva a coluna ID na aba Detalhes.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "Na aba Indicadores, o valor de um mês apurado na Gestão de Colaboradores traz a lupa: as movimentações aprovadas do mês e a contagem de cada uma.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Contestações de Gastos",
    tela: "Contestações",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: [
      "No Ver Movimentos, a coluna ID e o botão Itens de cada movimento: os itens da nota fiscal ou da requisição dele, como no Balancete dos extratos.",
    ],
  },
  {
    publicada: "2026-11-10T14:43",
    processo: "Contestações de Gastos",
    tela: "Validações",
    rota: "/contestacoes-de-gastos/validacoes",
    itens: [
      "No Ver Movimentos, a coluna ID e o botão Itens de cada movimento; o Ver Movimentos também aparece na contestação de um movimento só, quando ele tem itens.",
    ],
  },
  // 06/11/2026, 15:50
  {
    publicada: "2026-11-06T15:50",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: [
      "O Importar (ou Reimportar) da linha de cada tipo abre o mesmo diálogo do Importar Arquivo, só com a aba daquele tipo: escolhido o arquivo, a prévia mostra, mês a mês, o que muda, e nada é importado antes de você clicar em Importar.",
      "Serve o arquivo completo (o LISTAS REALIZADO, por exemplo) ou uma planilha só com aquela aba; as outras abas do arquivo ficam de fora.",
    ],
  },
  // 06/11/2026, 12:03
  {
    publicada: "2026-11-06T12:03",
    processo: "Arquivos Gerais",
    tela: "Treinamentos",
    rota: "/arquivos-gerais/treinamentos",
    itens: [
      "O processo entra em uso, na Controladoria: os arquivos dos treinamentos (apostilas, apresentações, vídeos, listas de presença…) guardados no SIG.",
      "Adicionar, à direita do título, envia um arquivo de qualquer tipo, até 500 MB, com a descrição que aparece na lista e serve para buscá-lo.",
      "No menu da coluna Ações, Visualizar abre o arquivo numa nova aba (PDF, imagem, vídeo, áudio ou texto), Baixar o salva com o nome original e Excluir o apaga, depois da confirmação.",
    ],
  },
  {
    publicada: "2026-11-06T12:03",
    processo: "Arquivos Gerais",
    tela: "Informativos",
    rota: "/arquivos-gerais/informativos",
    itens: [
      "A tela entra em uso: os arquivos dos informativos (comunicados, boletins, orientações…) guardados no SIG, com o Adicionar, o Visualizar, o Baixar e o Excluir, como em Treinamentos.",
    ],
  },
  {
    publicada: "2026-11-06T12:03",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: [
      "O botão de seta ao lado do menu de níveis recolhe todos os meses: a tabela mostra só o acumulado (o Realizado e o Vendido) e as variações, em todas as abas.",
      "Saiu o aviso dos Créditos de Impostos de 100% ou mais do custo da conta na unidade; a conta continua sem o ajuste naquele mês.",
    ],
  },
  {
    publicada: "2026-11-06T12:03",
    processo: TODO_O_SIG,
    tela: "Filtros das Tabelas",
    itens: [
      "No menu do filtro de cada coluna, abaixo do Limpar Filtro de, o Limpar Todos os Filtros limpa os filtros de todas as colunas da tabela.",
      "Saiu o Limpar Filtros que aparecia acima das tabelas (e no rodapé dos Lançamentos Manuais e dos Lançamentos de Contestações).",
    ],
  },
  // 05/11/2026, 08:20
  {
    publicada: "2026-11-05T08:20",
    processo: "Realizado por Obra",
    tela: "Resultados",
    rota: "/realizado-por-obra/resultados",
    itens: [
      "O processo entra em uso: a DRE de uma venda (a obra e a versão vendida, escolhidas na lista Venda, ao lado do Exportar), da receita à Margem de Contribuição, mês a mês, com o Realizado contra o Vendido da DRE do CONTROLE DAS VENDAS.",
      "O Consolidado e uma aba por linha da obra. Os custos são os da etapa Linhas: o direto nos centros da obra e a parte dela no rateio de cada linha. A receita é a faturada nos centros da obra, sem o Reconhecimento do CPV.",
      "Nos custos de Matérias Primas, de Gastos Gerais Variáveis da Produção e de Frete e Descarga, o ajuste pelos Créditos de Impostos do mês: na venda mercantil, sem o Estornado; na global, sem o Estornado e com o Creditado reaplicado.",
      "Clique num valor para ver como ele se formou (o direto, o rateio e os créditos) e, na Mão de Obra e nos Gastos Gerais, a memória do rateio.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "Nova aba Impostos (os Créditos de Impostos): em cada unidade (Matriz e Filial), o Creditado e o Estornado do mês das contas de Matérias Primas, de Gastos Gerais Variáveis da Produção e do Frete e Descarga, em R$ e em % sobre o valor da conta.",
      "No extrato de uma linha, Regras de Rateio, no canto de baixo, mostra as regras vigentes no mês: em cada chave, como o valor se divide entre as unidades, com o percentual e o volume de cada destino.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: [
      "Novo tipo Créditos de Impostos: a aba Impostos (Lista) do LISTAS REALIZADO (RESULTADOS), com o Creditado e o Estornado do mês por unidade e conta (a Atribuição e a Conta). As linhas de contas que não são de Matérias Primas nem de Gastos Gerais Variáveis da Produção ou do Frete ficam de fora, sem erro.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Fechamento Mensal",
    tela: "Linhas",
    rota: "/fechamento-mensal/0000-00/resultados?aba=linhas",
    itens: [
      "A etapa também grava as obras de cada linha (a base do Realizado por Obra). Numa competência fechada sem elas, o Gravar grava só as obras.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Fechamento Mensal",
    tela: "Prévias",
    rota: "/fechamento-mensal/0000-00/previas/receita",
    itens: [
      "Na Receita, a nota de saída vai à unidade da linha dela no cadastro (a nota da Estrutura, à Matriz).",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "Nova aba Impostos (os Créditos de Impostos): em cada unidade (Matriz e Filial), o Creditado e o Estornado de cada mês fechado, em R$ e em %, com os meses anteriores recolhidos ou não.",
      "No extrato de uma linha, Regras de Rateio, no canto de baixo, mostra as regras vigentes no mês.",
      "Na aba Obras, a receita da obra deixa de fora as contas de Reconhecimento do CPV; a receita prévia de frete vai ao Frete, e a complementar, à Complementar.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Contestações de Gastos",
    tela: "Contestações",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: [
      "No modal Contestar, as listas do Novo Centro de Custo e da Nova Conta de Resultado mostram todas as opções, com a barra de rolagem.",
      "A lupa ao lado de cada campo abre a lista inteira — os centros de custo (o departamento, a atribuição e o balde) e as Contas de Resultado (a linha e o grupo da DRE) —, e clicar num item o escolhe.",
      "Saem da lista os centros de custo genéricos (1.01, 1.02, 1.11…), os sem código e os de código mais longo: só os de código com três níveis.",
      "No canto de baixo do modal, Regras de Rateio mostra as regras vigentes no mês do movimento.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Painéis e Apresentações",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "O processo passa a se chamar Painéis e Apresentações; cada painel continua um Painel de Bordo.",
      "Na Competência, a opção Automática: o painel mostra sempre a última competência fechada, e a Comparação Padrão acompanha a marcação do cenário escolhido.",
      "Com o painel em elaboração, os editores convidados também mudam o Geral das Configurações: o nome, a competência, a visualização e o Compartilhar.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: [
      "Nas Configurações, o Comparativo com o título Cenário Comparado como o da Variação Máxima, o Escolher Cenário à direita e o Exportar depois do Limpar; nos Índices, depois do Incluir Índice; na Referência, o Remover da 2ª Referência ao lado do Carregar Referência.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: [
      "Nas Configurações, o Comparativo com o título Cenário Comparado como o da Variação Máxima, o Escolher Cenário à direita e o Exportar depois do Limpar; na Referência, o Carregar Realizado e o Realocar na altura do De e do Até.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: TODO_O_SIG,
    itens: [
      "No Sobre Esta Tela, o Exportar passa a ser um item do Como Usar Esta Tela, com o que é próprio de cada tela.",
    ],
  },
  {
    publicada: "2026-11-05T08:20",
    processo: TODO_O_SIG,
    soAdministrador: true,
    itens: [
      "Saíram do menu os processos em desenvolvimento Resultados PROVA e Custos Operacionais (Análises Gerenciais) e Balanço Patrimonial (Apuração dos Resultados).",
    ],
  },
  // 01/11/2026, 11:10
  {
    publicada: "2026-11-01T11:10",
    processo: "Painéis e Apresentações",
    rota: "/apresentacoes-de-resultados",
    itens: [
      "O processo entra em uso: painéis de bordo com fins variados, montados como os Relatórios Executivos — as páginas, os Cards e as Tabelas (Padrão e PROVA), as anotações, as imagens, os vídeos, a apresentação e o Exportar em PDF.",
      "Cada painel tem um nome, uma competência (pode haver vários da mesma) e a visualização: Privado (só quem o criou, os editores convidados e o Administrador o veem) ou Público (todos o veem, depois de finalizado).",
      "Novo Painel começa vazio ou como cópia de outro painel, com os dados da competência nova.",
      "Uma só tela, Painel de Bordo, com várias páginas, e o Finalizar e o Reabrir, como nos grupos dos Relatórios Executivos.",
      "As Configurações têm duas abas: Geral (o nome, a competência, a visualização, o Compartilhar e o Excluir Painel) e Comparativos (a Comparação Padrão e a Comparação PROVA).",
      "Compartilhar: quem criou o painel convida outros usuários para editá-lo junto; os convidados editam as páginas, os Comparativos e a finalização.",
      "Copiar e colar blocos entre um painel e um relatório, com as imagens e os vídeos.",
    ],
  },
  {
    publicada: "2026-11-01T11:10",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "No Adicionar › Objetos, os Cards passam a se chamar Cards Padrão e a Tabela, Tabela Padrão; entram os Cards PROVA e a Tabela PROVA, que comparam o realizado com os cenários marcados (Previsão, Orçado, Vendido e Anterior), cada um na sua cor.",
      "Nos Cards PROVA, embaixo do valor do mês e do acumulado, uma linha por cenário com a variação; o gráfico tem uma série por cenário.",
      "Na Tabela PROVA, cada cenário tem o seu grupo de colunas (o valor, o % e o R$/m³), depois do mês e depois do total.",
      "As Configurações têm dois grupos: a Comparação Padrão (o cenário dos objetos padrão, entre os cenários com marcação) e a Comparação PROVA (os cenários de todos os objetos PROVA do relatório, dois ou mais).",
      "No slide com objetos PROVA, a legenda traz o Realizado e os cenários, cada um na sua cor.",
    ],
  },
  {
    publicada: "2026-11-01T11:10",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "A lista Comparação vira um botão que abre o modal Comparação de Resultados Empresariais: Padrão (um cenário, como antes) ou PROVA (de dois a quatro cenários marcados). A escolha vale também no Painel de Bordo.",
      "Na PROVA, as abas com orçado mostram os cenários lado a lado, cada um na sua cor, com o mês e o acumulado de cada um.",
      "Nas abas com DRE, Produção e Serviços (PS) fica recolhido em Totais e Atribuições, e aberto em Contas; a seta dele o abre.",
    ],
  },
  {
    publicada: "2026-11-01T11:10",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "Com a Comparação PROVA, os cards trazem uma linha e uma série do gráfico por cenário; na aba Indicadores, as colunas de cada cenário ficam no lugar das do orçado, e o gráfico do indicador tem uma série por cenário.",
    ],
  },
  {
    publicada: "2026-11-01T11:10",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: ["Nas abas com DRE dos Resultados, Produção e Serviços (PS) fica recolhido em Totais e Atribuições, e aberto em Contas; a seta dele o abre."],
  },
  {
    publicada: "2026-11-01T11:10",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: ["Nas abas com DRE dos Resultados, Produção e Serviços (PS) fica recolhido em Totais e Atribuições, e aberto em Contas; a seta dele o abre."],
  },
  {
    publicada: "2026-11-01T11:10",
    processo: TODO_O_SIG,
    tela: "Modais",
    itens: ["Os modais mais altos que a tela rolam por si, com o título e os botões do rodapé sempre à vista."],
  },
  {
    publicada: "2026-11-01T11:10",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: ["Na matriz do perfil, as Análises Gerenciais trazem a tela Painéis de Bordo, que começa com as mesmas permissões dos Relatórios Executivos."],
  },
  // 30/10/2026, 16:57
  {
    publicada: "2026-10-30T16:57",
    processo: TODO_O_SIG,
    tela: "Exportar",
    itens: ["O Exportar fica sempre por último na barra de ações das telas, depois dos demais botões e filtros."],
  },
  {
    publicada: "2026-10-30T16:57",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: [
      "A Biblioteca de APIs passa a ser a tela APIs do processo Central de Conectividade, na Controladoria, acima dos Cadastros da Controladoria. O endereço, as APIs e as permissões continuam os mesmos.",
    ],
  },
  {
    publicada: "2026-10-30T16:57",
    processo: "Central de Conectividade",
    soAdministrador: true,
    itens: ["O processo Integrações e Consultas, em desenvolvimento, saiu do menu."],
  },
  {
    publicada: "2026-10-30T16:57",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: ["Na matriz do perfil, a Central de Conectividade fica sob a Controladoria, como no menu, com a tela APIs (antes, Biblioteca de APIs)."],
  },
  // 30/10/2026, 16:00
  {
    publicada: "2026-10-30T16:00",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "O Zoom dos cards: no menu da edição, a lupa amplia o card inteiro (os textos, os valores e o gráfico) em 125%, 150%, 200%, 250% ou 300%, no mesmo bloco; o que não couber, aumente o card.",
    ],
  },
  // 30/10/2026, 15:35
  {
    publicada: "2026-10-30T15:35",
    processo: "Contestações de Gastos",
    tela: "Contestações",
    rota: "/contestacoes-de-gastos/contestacoes/solicitadas",
    itens: [
      "O processo entra em uso: no balancete de uma conta (o modal dos movimentos, nos Resultados do mês e nos Resultados Empresariais), “Contestar” sugere o novo centro de custo e/ou a nova conta de resultado de um movimento, com o motivo.",
      "Contestar Anteriores e Contestar Posteriores levam junto os movimentos do mesmo fornecedor, conta e centro de custo nas outras competências, com o total que muda; a contestação continua uma só.",
      "A lista das contas novas traz só as do departamento do centro novo e as do Extra-Operacional, com o balde de rateio de cada uma.",
      "Nas abas Solicitadas e Recebidas, cada contestação mostra o Fornecedor, a Filial, o De e o Para e a Situação; o menu Ações traz Motivo, Justificativa, Ver Movimentos e, na Recebidas, Acatar e Recusar (com confirmação).",
      "Respondem pelo centro todos os usuários com Editar na Recebidas, cada um no seu recorte; a Recebidas traz só as pedidas por outros usuários.",
      "O movimento que chega a uma linha pelo rateio de outra mostra a etiqueta Rateio no lugar do Contestar: ele se contesta na linha de origem.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Contestações de Gastos",
    tela: "Validações",
    rota: "/contestacoes-de-gastos/validacoes",
    itens: [
      "Processar corrige os movimentos das contestações acatadas: na competência aberta, no próprio balancete; na fechada, pelo Importar da aba Contestações dos Lançamentos Manuais. Alterar Status muda a situação de qualquer contestação, com a justificativa.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Fechamento Mensal",
    tela: "Lançamentos Manuais",
    rota: "/fechamento-mensal/0000-00/lancamentos/controladoria",
    itens: ["O título da tela passa a ser Lançamentos Manuais (na barra das etapas, continua Lançamentos)."],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Fechamento Mensal",
    tela: "Lançamentos Manuais › Contestações",
    rota: "/fechamento-mensal/0000-00/lancamentos/contestacoes",
    itens: [
      "A aba Contestações traz, pelo Importar, os lançamentos das contestações acatadas de competências fechadas: para cada competência do movimento, o estorno no centro e na conta de antes e o lançamento no centro e na conta novos; abaixo do número, a competência do movimento.",
      "Com rateio, os dois se dividem entre as unidades pelos percentuais da competência do movimento, como ele foi dividido.",
      "A lixeira exclui a importação de uma contestação (os lançamentos dela), e ela volta à lista do Importar.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "Produção e Serviços (PS), com os volumes, aparece também nos níveis Totais e Atribuições.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "A lista Comparação mostra só o nome da marcação: Previsão, Orçamento, Anterior ou Vendido.",
      "Na aba Obras, o grupo Produção e Serviços (PS), com os volumes da obra nas Listas Operacionais e, com eles, o R$/m³ da obra.",
      "Produção e Serviços (PS), com os volumes, aparece também nos níveis Totais e Atribuições.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "O Adicionar fica em três grupos: Objetos (Cards e Tabela), Texto (Anotação, Texto Livre e Sumário) e Imagem e Vídeo.",
      "A Imagem de Fundo fica nos ícones ao lado das páginas: o ícone de imagem a envia; com ela na página, os de ajustar e remover.",
      "O ícone Transições, ao lado dos da Imagem de Fundo, abre o modal Transições do slide: a Animação (o Tipo) e o Cronômetro (Avançar Após, em segundos: na apresentação, o slide passa sozinho ao próximo), cada um com o seu Aplicar ao Grupo.",
      "Na Tabela, o grupo Colunas escolhe se entram os Valores Unitários (R$/m³), a Diferença, o Atingimento e a Eficiência.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: [
      "Acesso a Informações Sensíveis no perfil: sem ele, o usuário vê os valores das linhas de Mão de Obra Direta e Indireta, mas não as movimentações delas. Os perfis que já existiam continuam com o acesso.",
      "Inativar e Reativar os perfis (menos o Administrador), com a caixa Mostrar Inativados; no menu, os Perfis vêm antes dos Usuários.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: TODO_O_SIG,
    tela: "Tabelas",
    itens: [
      "O Exportar (Excel e PDF) em todas as telas com tabela, com as linhas que os filtros dos rótulos deixam.",
      "Ao recarregar a página, a aba que estava aberta continua aberta.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: TODO_O_SIG,
    tela: "Modais",
    itens: [
      "O modal aberto sobre outro escurece também o de baixo.",
      "O rodapé com os botões fica preso embaixo do modal ao rolar.",
      "As confirmações (excluir, inativar…) usam o modal do SIG, no lugar da confirmação do navegador.",
    ],
  },
  {
    publicada: "2026-10-30T15:35",
    processo: "Resultados PROVA",
    soAdministrador: true,
    itens: ["O processo Resultados ROVA, em desenvolvimento, passa a se chamar Resultados PROVA; o Indicadores VPR saiu de Análises Gerenciais."],
  },
  // 27/10/2026, 16:00
  {
    publicada: "2026-10-27T16:00",
    processo: "Contestações de Gastos",
    soAdministrador: true,
    itens: ["Novo processo em Apuração dos Resultados, logo acima do Fechamento Mensal, em desenvolvimento."],
  },
  {
    publicada: "2026-10-27T16:00",
    processo: "Registros dos Indicadores",
    soAdministrador: true,
    itens: ["Novo processo em Apuração dos Resultados, logo acima dos Cadastros da Apuração, em desenvolvimento."],
  },
  {
    publicada: "2026-10-27T16:00",
    processo: "Integrações e Consultas",
    soAdministrador: true,
    itens: ["O processo Integrações, da Central de Conectividade, passa a se chamar Integrações e Consultas."],
  },
  // 27/10/2026, 15:37
  {
    publicada: "2026-10-27T15:37",
    processo: "Demonstrativos Financeiros",
    soAdministrador: true,
    itens: ["Novo processo em Análises Gerenciais, em desenvolvimento."],
  },
  // 27/10/2026, 15:29
  {
    publicada: "2026-10-27T15:29",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: ["Na barra do topo, a situação do relatório (Em Elaboração ou Finalizado) fica à direita, depois das abas."],
  },
  {
    publicada: "2026-10-27T15:29",
    processo: "Fechamento Mensal",
    tela: "Barra de Etapas",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: ["A situação da competência fica à direita da barra de etapas, depois de Divergências."],
  },
  {
    publicada: "2026-10-27T15:29",
    processo: "Balanço Patrimonial",
    soAdministrador: true,
    itens: ["Novo processo em Apuração dos Resultados, em desenvolvimento."],
  },
  // 27/10/2026, fim da tarde
  {
    publicada: "2026-10-27T14:51",
    processo: "Relatórios Executivos",
    rota: RE,
    itens: [
      "O slide é montado na tela padrão (1920 × 1080) e, na apresentação e no PDF, se ajusta inteiro à tela de quem abre: os blocos ficam nos mesmos lugares em qualquer resolução.",
      "Transições, antes do Adicionar: Esmaecer, Rolar Vertical ou Rolar Horizontal, para os slides do grupo aberto.",
      "Na Imagem de Fundo, Aplicar Em Todo o Grupo põe a mesma imagem, com a posição e os ajustes, em todas as páginas do grupo.",
      "A Anotação e o Texto Livre crescem sozinhos quando o texto passa da altura da caixa.",
      "Cortar e Posicionar (ao adicionar uma imagem e no menu da edição): o tamanho do bloco — na proporção da imagem, numa fração do slide ou o atual —, a posição e o tamanho da imagem no quadro e os ajustes de brilho, matiz, saturação, desfoque e transparência.",
      "Nos modais das imagens, os valores das barras também se digitam, e o Restaurar Ajustes fica no rodapé.",
      "Ao criar um relatório a partir de outro, as imagens de fundo vêm sempre, mesmo sem manter as imagens e os textos.",
      "O Excluir Relatório fica na aba Configurações. Na lista do Cenário de Comparação, sem cenário escolhido, fica em destaque o marcado como Orçamento.",
    ],
  },
  {
    publicada: "2026-10-27T14:51",
    processo: "Fechamento Mensal",
    tela: "Linhas",
    rota: "/fechamento-mensal/0000-00/resultados?aba=linhas",
    itens: ["A etapa Linhas mostra a DRE das linhas no mês, na mesma estrutura da aba Linhas dos Resultados Empresariais."],
  },
  {
    publicada: "2026-10-27T14:51",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["A aba Rateios por Obras saiu da tela; ela volta, como Rateios das Linhas, no processo Resultados por Obra."],
  },
  {
    publicada: "2026-10-27T14:51",
    processo: "Painéis e Apresentações",
    soAdministrador: true,
    itens: ["Novo processo em Análises Gerenciais, em desenvolvimento."],
  },
  // 27/10/2026, tarde
  {
    publicada: "2026-10-27T12:35",
    processo: TODO_O_SIG,
    tela: "Sobre Esta Tela",
    itens: [
      "Os textos do Sobre e do Como Usar de cada tela trazem só o caminho e o uso atuais, com os nomes novos das telas do Fechamento Mensal.",
    ],
  },
  {
    publicada: "2026-10-27T12:35",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "No Exportar, em Excel, a caixa Incluir a Aba Detalhes acrescenta no fim do arquivo os movimentos do balancete de cada aba exportada, item a item (a emissão, o cliente ou fornecedor e o histórico), com a parte que vai à aba, como no Exportar dos extratos.",
    ],
  },
  {
    publicada: "2026-10-27T12:35",
    processo: "Fechamento Mensal",
    tela: "Totais",
    rota: "/fechamento-mensal/0000-00/painel-de-bordo",
    itens: [
      "A tela Totais junta os Indicadores e os Rateios do mês, cada um numa aba.",
    ],
  },
  {
    publicada: "2026-10-27T12:35",
    processo: "Fechamento Mensal",
    tela: "Prévias",
    rota: "/fechamento-mensal/0000-00/previas/receita",
    itens: [
      "A tela Prévias (Prévias de Receita e Estoque) junta a Receita e o Estoque do mês, cada um numa aba.",
    ],
  },
  {
    publicada: "2026-10-27T12:35",
    processo: "Fechamento Mensal",
    tela: "Resultados",
    rota: DRE,
    itens: [
      "A tela DRE do mês passa a se chamar Resultados.",
    ],
  },
  {
    publicada: "2026-10-27T12:35",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: [
      "Na matriz do perfil, as telas Totais (abas Indicadores e Rateios) e Prévias (abas Receita e Estoque) do Fechamento Mensal, com as permissões que cada perfil já tinha; a DRE do mês aparece como Resultados.",
    ],
  },
  // 27/10/2026
  {
    publicada: "2026-10-27T08:38",
    processo: TODO_O_SIG,
    tela: "Menu Lateral",
    itens: [
      "A Central de Conectividade passa para cima da Controladoria.",
    ],
  },
  {
    publicada: "2026-10-27T08:38",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: [
      "As abas Linhas e Rateios por Obras, antes de Obras: a DRE de cada linha de produto e de obra, da receita à Margem de Contribuição, e só os custos dela que não vieram dos centros de obra, com a lista das linhas por unidade.",
      "O Exportar traz a Linha Atual, Todas as Linhas e os Rateios por Obras de Todas as Linhas.",
    ],
  },
  {
    publicada: "2026-10-27T08:38",
    processo: "Fechamento Mensal",
    tela: "Linhas",
    rota: "/fechamento-mensal/0000-00/resultados?aba=linhas",
    itens: [
      "A etapa Linhas, depois da DRE: a apuração divide a DRE de cada unidade entre as linhas de produto e de obra e grava o resultado, que o fechamento trava.",
      "A conferência do mês antes de fechar: a Margem de Contribuição da DRE de cada unidade contra a soma das linhas, a margem de cada linha, de que passo veio cada valor, os documentos e os avisos.",
      "Nas competências fechadas antes da etapa, o botão Gravar grava as linhas uma vez; a competência apurada antes dela não fecha sem reapurar.",
    ],
  },
  {
    publicada: "2026-10-27T08:38",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: [
      "As Requisições e as Notas Fiscais voltaram (as abas Requisições (Lista) e Notas Fiscais (Lista) do LISTAS REALIZADO (RESULTADOS), também no Importar Arquivo): a tarefa delas leva os custos às linhas. Importá-las depois de apurar pede reapurar.",
      "As listas avisam os registros que citam uma linha inativa.",
    ],
  },
  {
    publicada: "2026-10-27T08:38",
    processo: "Cadastros da Controladoria",
    tela: "Alocação nas Linhas",
    rota: "/cadastros-gerais/controladoria/regras-de-rateio",
    itens: [
      "A aba Alocação nas Linhas: as regras com que os custos sem tarefa chegam às linhas — cada centro de custo, ou o rateio dos centros sem regra própria, vai a uma linha ou se divide por uma base (volume produzido, projetos, kg da metalúrgica e da armadura, dias de acompanhamento ou receita).",
    ],
  },
  {
    publicada: "2026-10-27T08:38",
    processo: "Cadastros da Controladoria",
    tela: "Regras de Rateio",
    rota: "/cadastros-gerais/controladoria/regras-de-rateio",
    itens: [
      "Nos rateios fixos, cada destino com percentual se divide entre as linhas da unidade dele, somando 100%: é como a parte do rateio chega às linhas na etapa Linhas.",
    ],
  },
  {
    publicada: "2026-10-27T08:38",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: [
      "As premissas trazem só as linhas ativas do cadastro (a Metalúrgica passa a ser linha de apoio, inativa).",
    ],
  },
  {
    publicada: "2026-10-27T08:38",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: [
      "Na matriz do perfil: a aba Alocação nas Linhas, a etapa Linhas do Fechamento Mensal (Editar grava as linhas dos meses fechados) e as abas Linhas e Rateios por Obras dos Resultados Empresariais.",
      "O grupo Central de Conectividade antes da Controladoria, como no menu.",
    ],
  },
  // 26/10/2026
  {
    publicada: "2026-10-26T15:47",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: ["O bloco movido uma só coluna ou linha, para um espaço vazio, passa a ficar no lugar novo: antes, não se salvava e voltava ao lugar ao escolher outro bloco."],
  },
  {
    publicada: "2026-10-26T09:56",
    processo: TODO_O_SIG,
    tela: "Novidades",
    itens: ["O modal Novidades, no menu do usuário: o resumo do que cada publicação trouxe às telas que você usa. O sino ao lado do nome avisa quando há novidades."],
  },
  {
    publicada: "2026-10-26T09:56",
    processo: TODO_O_SIG,
    tela: "Introdução ao SIG",
    itens: ["A Introdução ao SIG, no menu do usuário, ficou mais curta: vai direto ao layout e às partes das telas."],
  },
  {
    publicada: "2026-10-26T09:56",
    processo: "Central de Conectividade",
    tela: "APIs",
    rota: "/central-de-conectividade/apis",
    itens: [
      "A nova Central de Conectividade, com a Biblioteca de APIs: as DREs, os cards e os indicadores do Painel de Bordo dos Resultados Empresariais e dos Cenários para outros aplicativos (planilhas, o Power BI), em tabela ou em visual, com o login e a senha do SIG.",
      "Em abas: Como Conectar (os passos e os exemplos em curl e no Power Query), Resultados Empresariais e Cenários (as APIs, com Pré-visualizar) e Acesso às APIs (quem chama e de onde, com os bloqueios).",
      "As APIs ficam desligadas até o TI ligá-las no endereço com HTTPS; a biblioteca, a pré-visualização e os bloqueios já funcionam.",
    ],
  },
  {
    publicada: "2026-10-26T09:56",
    processo: "Controle de Usuários",
    tela: "Perfis",
    rota: "/controle-de-usuarios/perfis",
    itens: ["Na matriz do perfil, o grupo Central de Conectividade: a Biblioteca de APIs (Ler, para usar as APIs; Editar, para bloquear APIs, usuários e endereços)."],
  },
  {
    publicada: "2026-10-26T09:56",
    processo: "Controle de Usuários",
    tela: "Auditoria",
    rota: "/controle-de-usuarios/auditoria",
    itens: ["Os pedidos às APIs da Biblioteca entram com Incluir Acessos, como os acessos às telas."],
  },
  // 24/10/2026
  {
    publicada: "2026-10-24T14:59",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "A edição como no Canva: clique num bloco para escolhê-lo; os quadrados nos cantos e nos lados o redimensionam, e a borda destacada o move.",
      "Um só menu de edição, logo abaixo das abas, com as opções do bloco escolhido (as que não valem para ele ficam quase apagadas).",
      "As alterações se salvam sozinhas: no lugar do Gravar, o aviso Salvando…, Salvo às… ou Não Salvo, antes do Adicionar.",
      "Desfazer e Refazer no menu da edição (Ctrl+Z e Ctrl+Y).",
      "Copiar e colar os blocos (Ctrl+C, Ctrl+X e Ctrl+V, ou os botões do menu), também entre páginas, abas e relatórios.",
      "Colar textos e imagens de outros programas (o modal Colar no Slide) e links de vídeos do YouTube, do Instagram, do Facebook e do LinkedIn.",
      "Ao arrastar um bloco, os outros não piscam mais.",
    ],
  },
  {
    publicada: "2026-10-24T14:59",
    processo: "Controle de Usuários",
    tela: "Auditoria",
    rota: "/controle-de-usuarios/auditoria",
    itens: ["As gravações seguidas de um grupo dos Relatórios Executivos pela mesma pessoa ficam numa entrada só, a mais recente (com quantas foram e desde quando)."],
  },
  {
    publicada: "2026-10-24T11:40",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["Nos modais do extrato das contas e do Balancete, o botão Exportar baixa o Excel com as Movimentações e os Detalhes, item a item."],
  },
  {
    publicada: "2026-10-24T11:40",
    processo: "Fechamento Mensal",
    tela: "DRE",
    rota: DRE,
    itens: ["Nos modais do extrato das contas e do Balancete, o botão Exportar baixa o Excel com as Movimentações e os Detalhes, item a item."],
  },
  {
    publicada: "2026-10-24T11:04",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["Em Serviços, a linha Frete e Descarga nos Gastos Gerais Variáveis, com o frete dos complementares (o percentual sobre a Receita Líquida Complementar)."],
  },
  {
    publicada: "2026-10-24T11:04",
    processo: "Fechamento Mensal",
    tela: "DRE",
    rota: DRE,
    itens: ["Em Serviços, a linha Frete e Descarga nos Gastos Gerais Variáveis, com o frete dos complementares."],
  },
  {
    publicada: "2026-10-24T11:04",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: ["O Frete e Descarga dos complementares também nos cenários, na visão Serviços."],
  },
  {
    publicada: "2026-10-24T11:04",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: ["O Frete e Descarga dos complementares também nos cenários, nas premissas das linhas complementares."],
  },
  {
    publicada: "2026-10-24T09:39",
    processo: "Cadastros da Controladoria",
    tela: "Contas de Resultado",
    rota: "/cadastros-gerais/contabil/contas-de-resultado",
    itens: [
      "O Departamento da conta passou a ser editável.",
      "A gravação recusa a conta que nenhuma aba de Resultados lê e mostra as combinações permitidas, para escolher uma.",
      "Recarregar pela planilha também recusa essas contas, em vermelho na prévia.",
    ],
  },
  {
    publicada: "2026-10-24T09:39",
    processo: TODO_O_SIG,
    tela: "Topo da Tela",
    soAdministrador: true,
    itens: ["Para o Administrador, ao lado do nome, quantos usuários estão online (os nomes aparecem ao parar o mouse em cima)."],
  },
  // 23/10/2026
  {
    publicada: "2026-10-23T18:44",
    processo: TODO_O_SIG,
    tela: "Endereço e Banco de Dados",
    itens: ["O SIG passou para um novo banco de dados, no endereço http://192.168.0.16:3020; os dados e as telas continuam os mesmos."],
  },
  {
    publicada: "2026-10-23T18:44",
    processo: "Fechamento Mensal",
    tela: "DRE",
    rota: DRE,
    itens: ["O Apurar Competência ficou bem mais rápido (de cerca de 85 para 9 segundos)."],
  },
  {
    publicada: "2026-10-23T18:44",
    processo: "Controle de Usuários",
    tela: "Usuários",
    rota: "/controle-de-usuarios/usuarios",
    itens: ["Criar e alterar usuários com o perfil Administrador voltou a funcionar."],
  },
  {
    publicada: "2026-10-23T14:33",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: [
      "Nos cards com gráfico, o acumulado na largura de um mês, num quadro cinza; a legenda ACUM. em negrito.",
      "Na aba Indicadores, as colunas do orçado com o nome da marcação (Previsão AGO/26, Previsão Acum.).",
    ],
  },
  {
    publicada: "2026-10-23T14:33",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["A Comparação começa na primeira marcação que houver, na ordem Previsão, Orçamento, Anterior e Vendido."],
  },
  {
    publicada: "2026-10-23T14:33",
    processo: "Controle de Usuários",
    tela: "Auditoria",
    rota: "/controle-de-usuarios/auditoria",
    itens: ["Os Relatórios Executivos na Auditoria: a gravação, a finalização e a reabertura de cada grupo, com o mês."],
  },
  {
    publicada: "2026-10-23T14:33",
    processo: "Cadastros da Controladoria",
    tela: "Indicadores",
    rota: "/cadastros-gerais/analitico/resultados",
    itens: [
      "A Metodologia pode usar outros indicadores do cadastro e as metas, no mês ou no Acumulado no Ano.",
      "O Acumulado pode ter a própria fórmula (Fórmula do Acumulado); os indicadores de Cálculo do Sistema (GME 4, GME 8 e as Eficiências da Operação Totais) podem ser escritos pela Metodologia.",
    ],
  },
  {
    publicada: "2026-10-23T08:50",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "Sem o recorte de departamentos: quem lê a tela vê todas as abas, e quem a edita edita, finaliza e reabre todas.",
      "Finalizar (e Reabrir) vale para o grupo aberto, com todas as abas dele; o grupo finalizado ganha o check verde na barra do topo.",
      "Se outra pessoa gravou o mesmo grupo depois que você abriu o relatório, o aviso pergunta o que fazer: Recarregar ou Gravar por Cima.",
    ],
  },
  // 22/10/2026
  {
    publicada: "2026-10-22T19:48",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["Na Comparação, os cenários marcados de qualquer exercício (o ano na opção; num de outro exercício, os mesmos meses dele)."],
  },
  {
    publicada: "2026-10-22T19:48",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: ["Na Comparação, os cenários marcados de qualquer exercício."],
  },
  {
    publicada: "2026-10-22T19:48",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: ["As marcações com nomes curtos: Orçamento, Anterior, Vendido e Previsão."],
  },
  {
    publicada: "2026-10-22T19:48",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: ["As marcações com nomes curtos: Orçamento, Anterior, Vendido e Previsão."],
  },
  {
    publicada: "2026-10-22T19:48",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "A aba Configurações, antes da Capa, com o Cenário de Comparação dos cards e das tabelas (de início, o Orçamento; ou um dos cenários públicos).",
      "Nos cards e nas tabelas, o comparado com o nome do cenário escolhido.",
    ],
  },
  {
    publicada: "2026-10-22T16:37",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: ["Exportar em PDF: toda a apresentação, o grupo ou a aba atual.", "O bloco Tabela: os Resultados de uma aba, com o modo, os meses e as linhas."],
  },
  {
    publicada: "2026-10-22T16:37",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["No Exportar, a opção Imagem: a tabela do jeito que está na tela, em PNG."],
  },
  {
    publicada: "2026-10-22T16:37",
    processo: "Cenários Sintéticos",
    rota: "/cenarios-e-projecoes",
    itens: ["Nos Resultados do cenário, a opção Imagem no Exportar: a tabela do jeito que está na tela, em PNG."],
  },
  {
    publicada: "2026-10-22T16:37",
    processo: "Cenários Analíticos",
    rota: "/cenarios-e-projecoes",
    itens: ["Nos Resultados do cenário, a opção Imagem no Exportar: a tabela do jeito que está na tela, em PNG."],
  },
  {
    publicada: "2026-10-22T13:54",
    processo: "Resultados Empresariais",
    tela: "Painel de Bordo",
    rota: PAINEL,
    itens: ["Com a meta zero, o destaque com a cor de melhor ou pior.", "Os indicadores em reais com as unidades R$ em Milhões (M) e R$ em Milhares (K)."],
  },
  {
    publicada: "2026-10-22T13:54",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "Os cards de Indicadores no formato dos cards do Painel de Bordo, com o gráfico (os meses e o acumulado, só o acumulado ou nenhum), os Rótulos e o Tipo.",
      "Os blocos ficam onde se põem, em todas as páginas, sem se sobrepor; o bloco empurrado volta ao lugar quando o arrastado sai de cima dele.",
      "Na tela inteira, o rodapé com a legenda dos cards e o contador dos slides.",
    ],
  },
  {
    publicada: "2026-10-22T10:39",
    processo: "Relatórios Executivos",
    tela: "Relatório Executivo",
    rota: RE,
    itens: [
      "O slide tem a largura da tela inteira e se reduz na edição: a edição sai igual à apresentação.",
      "As fontes Roboto, Open Sans, Montserrat, Lato e Poppins, os tamanhos até 144 e as imagens PNG transparentes.",
      "Nas imagens, a borda, o sombreamento e o Trocar Imagem.",
    ],
  },
  {
    publicada: "2026-10-22T10:39",
    processo: "Fechamento Mensal",
    tela: "DRE",
    rota: DRE,
    itens: ["Sem o primeiro total da ROL, que passou a linha de resultado; os totais num tom mais forte.", "As exportações em Excel e PDF com os fundos amarelos da tela."],
  },
  {
    publicada: "2026-10-22T10:39",
    processo: "Resultados Empresariais",
    tela: "Resultados",
    rota: RESULTADOS,
    itens: ["As exportações em Excel e PDF sem o primeiro total da ROL e com os fundos amarelos da tela."],
  },
  {
    publicada: "2026-10-22T09:08",
    processo: "Fechamento Mensal",
    tela: "DRE",
    rota: DRE,
    itens: ["Ao fechar a competência, o aviso da Receita sem valor só aparece quando não há nem a receita calculada nem ajuste manual."],
  },
  {
    publicada: "2026-10-22T08:50",
    processo: "Fechamento Mensal",
    tela: "Importações",
    rota: "/fechamento-mensal/0000-00/importacoes",
    itens: ["O Balancete com mais de uma tabela dinâmica na aba: o total do mês é a soma dos Total Geral (o mesmo mês em duas tabelas é recusado)."],
  },
];

/** A publicação mais recente: ao abrir as Novidades, tudo até ela fica visto. */
export const ULTIMA_PUBLICACAO = NOVIDADES.reduce((m, n) => (n.publicada > m ? n.publicada : m), "");

/** As novidades das telas que o usuário alcança (as do Administrador, só para ele). */
export function novidadesDoUsuario(pode: (permissao: string) => boolean, administrador: boolean) {
  return NOVIDADES.filter((n) => {
    if (n.soAdministrador && !administrador) return false;
    const permissao = n.rota ? permissaoDaTela(n.rota) : null;
    return !permissao || pode(permissao);
  });
}

/** A ordem dos processos no modal: Todo o SIG e, depois, a do menu lateral. */
export function ordemDoProcesso(processo: string) {
  if (processo === TODO_O_SIG) return -1;
  const i = navGrupos.flatMap((g) => g.itens).findIndex((x) => x.title === processo);
  return i < 0 ? 999 : i;
}

/** O ícone do processo no menu lateral. */
export const iconeDoProcesso = (processo: string) => navGrupos.flatMap((g) => g.itens).find((x) => x.title === processo)?.icon;

/** Até quando o usuário viu as novidades (a publicada da última vista), guardado no navegador; nunca, null. */
const CHAVE = (usuarioId: string) => `sig-bpm:novidades-vistas:${usuarioId}`;
const EVENTO = "sig-bpm:novidades-vistas";

export function vistasAte(usuarioId: string): string | null {
  try {
    return localStorage.getItem(CHAVE(usuarioId));
  } catch {
    return null;
  }
}

export function marcarVistas(usuarioId: string) {
  try {
    localStorage.setItem(CHAVE(usuarioId), ULTIMA_PUBLICACAO);
  } catch {
    // Sem o armazenamento do navegador, o sino volta na próxima vez.
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Avisa quando as vistas mudam (nesta ou em outra aba do navegador), para o useSyncExternalStore. */
export function assinarVistas(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}
