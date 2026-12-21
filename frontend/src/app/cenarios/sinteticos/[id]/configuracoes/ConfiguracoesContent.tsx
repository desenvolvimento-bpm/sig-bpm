"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { Erro } from "../../../components/CenarioDialog";
import { ConfiguracoesCenario, type AbaDasConfiguracoes } from "../../../components/ConfiguracoesCenario";
import { cenariosService } from "../../../services/cenariosService";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";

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
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Configurações"
        comoUsar={
          <ul>
            <li>
              Na aba Cenário, Cadastros Gerais é a lista dos exercícios dos Cadastros Gerais, com o do cenário escolhido (o da criação; na cópia e na revisão, o
              do cenário de origem): a Estrutura da DRE e, nos analíticos, as cópias das abas Unidades, Departamentos, Centros de Custo, Regras de Rateio e
              Redistribuições de Gastos (e o Trazer Novos delas) vêm dele. Escolher outro exercício na lista abre o modal com o que muda (as contas da DRE sem par
              no exercício novo, cujos valores saem, e as cópias que ficam só no cenário, sem a origem nele): “Trocar” passa o cenário ao exercício escolhido, e
              Cancelar deixa o de antes; as edições do cenário ficam, e a DRE fica pendente de recálculo. A lista só muda no cenário que não está marcado nem com
              a versão congelada, por quem altera as Configurações dele.
            </li>
            <li>Na aba Cenário, mude o nome, a descrição, a visualização (Particular ou Pública) e a Edição das Configurações (Particular: só quem criou o cenário e os Administradores alteram esta tela; Pública: todos com permissão de editar as Configurações) e clique em “Gravar Configurações” (o disquete, o primeiro botão da barra do cenário, acima do quadro); a visualização e a Edição das Configurações só mudam por quem criou o cenário ou pelo Administrador. Depois da primeira revisão, o nome fica travado: é o mesmo em todas as versões do cenário. Com o cenário marcado ou com a versão congelada, o nome e a descrição não mudam (a visualização, sim).</li>
            <li>
              Com a visualização Particular (gravada), o Compartilhar, logo abaixo dela, lista os usuários convidados a ver o cenário: quem criou
              o cenário (ou o Administrador) clica em “Convidar”, marca os usuários (os ativos com acesso aos cenários; os Administradores já veem
              todos) e confirma; “Remover” tira um deles, depois da confirmação. Cada convidado usa as telas do cenário pelo seu perfil — Só
              Leitura: o perfil só lê os cenários e só vê, sem editar —, e a Edição das Configurações continua valendo nesta tela. Com a
              visualização Pública, todos com acesso aos cenários já o veem.
            </li>
            <li>
              A barra do cenário, acima do quadro, começa pela versão (VER01 aberta para edição, ou congelada) e traz os botões só com os ícones (o
              nome aparece ao parar o mouse em cima): “Gravar Configurações” (o disquete), “Marcar Cenário” (o marcador), que marca o cenário como
              Orçamento, Anterior, Vendido ou Forecast (cada marcação fica ativa em um cenário só: marcar este tira a do anterior), e “Excluir
              Cenário” (a lixeira), que o exclui (um cenário marcado não se exclui).
            </li>
            <li>
              As versões, no fim da barra do cenário (para quem edita a tela Resultados): “Congelar Versão” (o cadeado) trava o
              cenário na versão atual (VER00, VER01…), como o fechamento de uma competência — a DRE, os Indicadores Manuais e a referência não se
              editam mais
              {analitico
                ? "; no cenário analítico, só com a DRE recalculada (Resultados / Recalcular) e com as Verificações das Premissas (a última aba delas) todas corrigidas ou com o De Acordo"
                : ""}
              ; “Reabrir Versão” (o cadeado aberto) a destrava, como a reabertura de uma competência. “Criar Revisão” (as duas folhas, só numa versão congelada) cria uma cópia na
              próxima versão, aberta para edição: um cenário novo na lista, com a DRE, os indicadores, o comparativo e as justificativas, que abre
              nesta tela. A marcação fica na versão de origem: remarque a revisão à mão em “Marcar Cenário”.
            </li>
            {analitico ? (
              <>
                <li>
                  Abaixo do quadro da aba Cenário, a tabela da Referência (opcional): uma referência só. “Incluir Referência” (o +, na barra da tabela) abre
                  o modal: a Referência — o grupo Realizado (Realizado 2026, Realizado 2025…, as competências fechadas de cada exercício) ou um cenário
                  analítico com a versão congelada (a lista traz só os congelados) —, o Tipo de Importação (Média do Período, com o Período da Média De e
                  Até, ou Mês a Mês), Importar Quadro de Lotação (Sim ou Não) e Manter Valores dos Meses (Sim ou Não); o modal mostra o que a carga muda,
                  e “Carregar” grava. A tabela mostra a Referência, o Tipo de Importação (com os meses), o Quadro de Lotação e o Manter Valores dos Meses,
                  as Movimentações Fora do Padrão (quantas contas; só na carga do realizado) e quando ela foi carregada; o botão Ação da linha (os três
                  pontos) tem Editar (o mesmo modal, para carregar outra referência ou com outras opções), Recarregar (a mesma referência, com as mesmas
                  opções) e Realocar.
                </li>
                <li>
                  O realizado traz só as Médias de Referência — das premissas, dos centros de custo, da depreciação base, do extra-operacional e dos
                  indicadores manuais —, com os meses do cenário em branco (no Mês a Mês, também cada mês fechado no seu mês, menos nas premissas das
                  unidades); use “Replicar Médias” (as duas folhas com o visto, na barra da tabela da Referência) para levar as médias aos meses — nos
                  Centros de Custo, também as das Remunerações e dos Encargos e Benefícios, direto, sem o Quadro de Lotação (cada grupo assim ganha a
                  verificação Mão de Obra das Médias e volta ao quadro quando ele muda), e, em Serviços, a Demanda Diária 1 nos meses em branco das
                  linhas com os valores por dia útil; somados até o último mês da referência, os totais batem com o realizado (“Apagar Valores”, a
                  borracha, ao lado, deixa os doze meses de todas as abas das premissas em branco; os dois pedem editar todas as abas das premissas e
                  confirmam antes de gravar). Outro analítico traz as premissas, os centros, os investimentos e os indicadores dele; os valores de cada
                  grupo de centros dele vão para o grupo do cenário com os mesmos centros (pelo centro de origem ou pelo Código RM, mesmo com outro
                  nome), e os grupos dele que caem no mesmo grupo do cenário somam (os percentuais dos encargos ficam os do grupo de mesmo nome); um
                  grupo dele com os centros em mais de um grupo do cenário (ou em nenhum) fica de fora, citado no Histórico. Cada Média de Referência do
                  realizado (as contas dos centros de custo, as realocações, a depreciação base, o extra-operacional e os indicadores) é a soma do
                  período ÷ os meses dele, também quando a linha não tem valor em todos: uma conta com valor num só mês de uma referência de 9 meses
                  fica com esse valor ÷ 9 (nas premissas das unidades, o total do período ÷ o volume ou os dias úteis dele). Os avisos do que não coube
                  aparecem abaixo da barra da tabela. Com Manter Valores dos Meses em Sim, a referência troca só as Médias de Referência: os doze meses
                  do cenário (digitados ou importados), os investimentos, as linhas do Quadro de Lotação e a mão de obra das médias do cenário (com os
                  Encargos e Benefícios replicados; a do outro analítico não vem) ficam, e o resultado recalculado não muda; o Justificar? do Exportar
                  Premissas passa a comparar os meses com as médias novas, e o “Replicar Médias” as leva aos meses; em Não, a referência substitui
                  também os meses (os valores digitados se perdem). Os colaboradores do cenário vêm só da aba Quadro de Lotação das Premissas,
                  alimentada pela Gestão de Colaboradores: no realizado, Importar Quadro de Lotação em Sim troca as linhas dela pelas do Quadro de
                  Lotação mais recente da Gestão de Colaboradores (os colaboradores do fim da competência mais recente, em todos os meses), qualquer
                  que seja o período; os salários das linhas que o cenário já tinha ficam.
                </li>
                <li>A Correspondência Tarefa × Linha, que leva os custos do realizado às linhas, fica em Cadastros Gerais › Controladoria › Tarefas.</li>
                <li>
                  Se a carga do realizado encontrar movimentações fora dos padrões das premissas (mão de obra e gastos gerais sem centro de custo, em
                  centros fora do cenário — estoque, investimento, obras — ou numa conta fora do grupo do centro), a coluna Movimentações Fora do
                  Padrão da tabela da Referência mostra quantas contas, e o Realocar, no botão Ação da linha, abre o modal delas. Nele, cada conta mostra a alocação na DRE (Departamento, Atribuição e Conta de Resultado),
                  o valor do período e o centro de custo que a recebe (só os grupos com a mesma atribuição e conta; num centro de outro departamento,
                  ela entra como do departamento dele). Sem centro, a conta fica fora do cenário, e gravar assim pede confirmação. As realocações ficam
                  registradas no modal, entram na Média de Referência dos centros do cenário (no Mês a Mês, também nos meses; a DRE fica pendente de recálculo) e valem nas próximas cargas do realizado, ainda editáveis.
                </li>
                <li>
                  “Aplicar Padrão”, no pé do modal, preenche os centros pelo padrão (pela filial em que a conta mais lançou): Produção Matriz — MOD,
                  GGD e GGV em Estrutura, MOI e GGI em PCP (CRI); Produção Filial — MOD, GGD e GGV em Alveolares, MOI e GGI em PCP (FOR); Serviços —
                  MOD, GGD e GGV em Guindasteiros, MOI e GGI em Adm. de Obras; Logística em Logística; Técnico em Técnico; Comercial em Orçamentos;
                  Administrativo em Financeiro. Ele só preenche: confira e clique em “Gravar”.
                </li>
                <li>
                  As abas Unidades, Departamentos, Centros de Custo, Regras de Rateio e Redistribuições de Gastos, depois da aba Cenário, são as cópias dos cadastros com que
                  o cenário calcula: a cópia é tirada na criação do cenário (a revisão e a cópia de um cenário levam as do cenário de origem) e não muda
                  com os Cadastros Gerais — “Trazer Novos” (o ícone de importar, na barra da tabela), nessas abas, inclui as unidades, os departamentos, os centros, as regras de rateio e as
                  redistribuições que surgiram no exercício do cenário nos Cadastros Gerais depois da cópia, sem mexer no que foi editado no cenário (a
                  regra de uma chave que já tem regra ativa no cenário vem inativa, e o aviso do resultado a lista). Nas cinco abas, os rótulos das colunas ordenam e filtram a tabela, como nas
                  outras tabelas do SIG (em Centros de Custo, a coluna Ativo filtra a situação), e o Exportar leva o que está filtrado. Em Unidades, clique
                  numa linha para mudar o Nome no Cenário, a Ordem e se está Ativa, ou em “Nova Unidade” para uma que vale só no cenário (o Nome no
                  Cenário, a Ordem — em branco, o fim da lista — e Ativa): sem código e com “Só no cenário” em Nome nos Cadastros Gerais, ela fica fora da
                  DRE e das listas dos outros cadastros do cenário (Departamentos, Centros de Custo e Quadro de Lotação), que usam as unidades dos
                  Cadastros Gerais. Só a unidade incluída no cenário se exclui (“Excluir”, no modal); a dos Cadastros Gerais se inativa. Em Centros de Custo,
                  clique numa linha para editar o centro, ou em “Novo Centro” para um que vale só no cenário: o Centro de Custo (Controladoria) é o grupo
                  do centro (os valores das premissas são de cada grupo), e o Departamento, a Atribuição, a Regra de Rateio (uma das regras ativas da
                  aba Regras de Rateio do cenário: o destino do custo do centro na DRE vem dela) e a Unidade Dedicada decidem como o cenário agrupa e
                  aloca os gastos; os centros de estoque e de investimento ficam fora do cenário. “Excluir”, no modal, só vale para o
                  centro sem linhas no Quadro de Lotação do cenário (inative os outros). “Renomear Grupo” (o lápis, na barra da tabela) muda o nome de um grupo em todos os centros
                  dele, e os valores do grupo (as premissas, os encargos, os benefícios, as justificativas e as realocações) vão junto; levar o último
                  centro de um grupo para um grupo novo faz o mesmo. Se a mudança deixar um grupo sem centros, o SIG avisa antes de gravar: os valores
                  dele saem do cenário. Levar o último centro de um grupo para um grupo que já existe junta os dois: a Média de Referência do grupo que
                  sai e as realocações dele somam nas do grupo que recebe o centro (o Ritmo Realizado dos Resultados e a Média de Referência das
                  Premissas passam a trazer os dois), e os outros valores dele saem. Se o grupo que sai tem a mão de obra das médias (as Remunerações e
                  os Encargos e Benefícios do Replicar Médias), o grupo que recebe fica com elas pela Média de Referência somada, como num Replicar
                  Médias só da mão de obra dele. Cada mudança nos centros deixa a DRE do cenário pendente de
                  recálculo e fica no Histórico (aba Alterações). Quando um centro muda de grupo e o grupo de antes continua com outros centros, a Média
                  de Referência do centro fica no grupo de antes: para ela seguir os grupos novos, carregue de novo a referência do realizado (com
                  Manter Valores dos Meses em Sim, os meses ficam). O realizado dos centros dos Cadastros Gerais chega à cópia de cada um; o resto do SIG
                  segue os Cadastros Gerais.
                </li>
                <li>
                  As gravações das Configurações (a referência e as realocações, os centros de custo, os benefícios padrão, as regras de rateio) e
                  dos Índices de Reajuste não refazem a DRE: cada uma conta no destaque Pendente de Recálculo da tela Resultados (como uma
                  Configuração, ou um Reajuste, com a caixa Aplicar ao Recalcular marcada), cujo “Recalcular” refaz a DRE com todas. Os Índices de
                  Comparação, as unidades, os departamentos e as redistribuições não mudam a DRE.
                </li>
                <li>
                  Em Benefícios Padrão, depois de Centros de Custo, os benefícios do cenário (Cesta Básica, Vale-Transporte, Seguro de Vida, Plano de
                  Saúde, Plano Odontológico…): o Nome, a Descrição e o Valor Mensal (/ Colab.), com a coluna Em Uso no Quadro de Lotação (as linhas e os
                  valores — linha × mês — em que o benefício está aplicado). “Novo Benefício” inclui um; clique numa linha para editá-lo, com “Excluir”
                  no modal (o benefício em uso sai também do Quadro de Lotação). No modal, o Valor Mensal fica à esquerda e, ao sair do campo, ganha o
                  separador de milhar e duas casas (1500 vira 1.500,00). Na aba Quadro de Lotação das Premissas, o botão Benefícios aplica os
                  marcados às linhas e aos meses marcados: os Benefícios de cada mês da linha são os colaboradores dela × a soma do Valor Mensal dos
                  aplicados, e a linha Benefícios Padrão dos Encargos e Benefícios de cada grupo, na aba Centros de Custo, soma os dos centros dele.
                  Mudar o valor de um benefício em uso deixa a DRE do cenário pendente de recálculo; cada mudança fica no Histórico (aba Alterações). A revisão e a cópia
                  de um cenário levam os benefícios do cenário de origem, aplicados nas mesmas linhas.
                </li>
                <li>
                  Em Regras de Rateio, a cópia das Regras de Rateio dos Cadastros Gerais, com as incluídas só no cenário (coluna Origem): o cálculo do
                  cenário (e a conferência dos meses sem regra no Congelar, no Reabrir e no Criar Revisão) usa estas regras, e não as dos Cadastros
                  Gerais. A tabela mostra o Rótulo, o Tipo, o Resumo da tabela do tipo, quantos Centros do cenário usam a
                  regra, se ela está Ativa (as inativas ficam em cinza) e a Origem. “Nova Regra” abre o modal das Regras de Rateio dos Cadastros
                  Gerais: o Rótulo, o Tipo (Paramétrico, Resultados, Fixo ou Unidade) e a tabela do tipo; clique numa linha
                  para abrir a regra (com a permissão de editar, para alterá-la ou excluí-la, com “Excluir” no modal; sem ela, só para ler). No
                  cálculo do cenário, os centros das seis chaves (Projeto, Produção, Metalurgia, Armadura, Acompanhamento e Logística) se dividem pelas bases
                  das premissas do cenário, nas regras Paramétricas, ou pelos percentuais, nas Fixas; as regras de uma unidade só levam o custo a
                  ela; as de Resultados e as de várias unidades sem chave ainda não dividem a DRE, como nos Cadastros Gerais (o sinal de aviso antes
                  do Rótulo e o aviso no modal mostram quais). Os Rateios sem Tarefa não entram no cenário, que não tem tarefas. As regras não têm
                  vigência: a ativa vale em todos os meses do cenário, e cada chave tem uma regra ativa (para trocar, marque Ativa na outra
                  regra da chave: a de antes fica inativa, e os centros dela passam à nova). Cada centro do cenário aponta a sua Regra de Rateio (aba Centros de Custo). Os avisos no destaque listam as chaves sem regra
                  ativa; a Logística só entra neles quando algum centro de custo do cenário está nela. Cada mudança deixa a DRE do cenário pendente de recálculo e fica no Histórico (aba
                  Alterações).
                </li>
                <li>
                  Em Departamentos, clique numa linha para editar a unidade, o nome, os Departamentos da DRE (os grupos da DRE com linhas na unidade; cada
                  grupo num departamento ativo só da unidade), a ordem e se está ativo, ou em “Novo Departamento”; o departamento usado numa redistribuição
                  do cenário não se exclui. Em Redistribuições de Gastos, a tabela mostra o Nome de cada redistribuição e quantas Contas da DRE e quantos
                  Fornecedores ela tem (os nomes, com o mouse sobre a quantidade); clique numa linha para abrir a redistribuição (com a permissão de editar, para
                  alterá-la ou excluí-la) ou em “Nova Redistribuição”: o modal é o do cadastro (o Nome, o primeiro campo, o Departamento da DRE, a Unidade que filtra as contas,
                  as Contas da DRE pela busca ou pela lupa (que marca várias de uma vez), uma ou mais, os fornecedores com movimentos em qualquer delas, os centros de Redistribuir Para
                  pela busca ou pela lupa, cada um com a Conta da DRE dele — uma do departamento e da atribuição do centro (o Direto sem Mão de Obra
                  Indireta e Gastos Gerais Indiretos, o Indireto sem Mão de Obra Direta e Gastos Gerais Diretos), sugerida ao escolhê-lo — e os
                  percentuais somando 100%, e a vigência em MM/AAAA), com os departamentos e os centros de custo do cenário. Na carga do realizado da referência (a tabela da Referência, na aba Cenário), as redistribuições do cenário valem no lugar das dos
                  Cadastros Gerais, nas contas dos centros de custo: o movimento redistribuído pelos Cadastros Gerais volta ao centro dele, e o que casa
                  com uma redistribuição do cenário (uma das contas, um fornecedor marcado, o departamento e um mês da vigência) vai dividido entre os centros
                  dela, cada parte na Conta da DRE do centro. Mudar as redistribuições não recalcula nada: carregue o realizado de novo para a mudança chegar às Médias de Referência. Um centro
                  usado em Redistribuir Para não se exclui da aba Centros de Custo.
                </li>
              </>
            ) : (
              <>
                <li>
                  Abaixo do quadro da aba Cenário, a tabela das Referências (opcional): até duas, em meses distintos do cenário. “Incluir Referência” (o
                  +, na barra da tabela) abre o modal: a Referência — o grupo Realizado (Realizado 2026, Realizado 2025…, as competências fechadas de cada
                  exercício) ou um cenário congelado, sintético ou analítico (a lista traz só os congelados) —, o Mês (De) e o Mês (Até) do cenário (de
                  início, os primeiros meses sem referência) e o Tipo de Importação: Mês a Mês (cada mês da referência no mesmo mês do cenário; no
                  realizado, os meses sem competência fechada ficam vazios) ou Médias Replicadas (a média do Período da Média, De e Até — de início,
                  todos os meses fechados do realizado, ou os doze do cenário —, em todos os meses escolhidos). “Incluir” carrega a referência só nesses
                  meses: a DRE e os indicadores deles são substituídos, e os outros meses ficam.
                </li>
                <li>
                  A tabela mostra a Referência, os Meses do Cenário, o Tipo de Importação e quando cada uma foi carregada (e por quem); o botão Ação da
                  linha (os três pontos) tem Recarregar (a referência de novo, só nos meses dela) e Excluir (ela sai da lista, e os valores dos meses dela
                  ficam). A barra começa pela contagem (1 de 2 referências); os meses sem referência aparecem no aviso abaixo dela. “Importar Arquivo”
                  (na barra) importa um arquivo (.xlsx) com a DRE de cada unidade e as metas: ele substitui a DRE do cenário e limpa a lista. Os valores
                  carregados se editam depois na tela Resultados.
                </li>
              </>
            )}
            {analitico ? (
              <>
                <li>
                  Na aba Cenário, o Acesso às Informações: Geral (o padrão), todos os usuários com acesso ao cenário veem todas as premissas e todo o
                  histórico; Por Recorte, quem tem recorte no perfil (Controle de Usuários / Perfis) vê só o seu recorte nas Premissas e no Histórico — o
                  Gestor (recorte por Departamento), o que é dos departamentos dele, pela regra do Exportar Premissas (Produção: Matriz, Filial, os
                  centros de produção, os rateios, a depreciação e os investimentos delas; Serviços: a aba Serviços, os centros de serviços, os rateios e
                  os seus investimentos; Logística, Técnico, Comercial e Administrativo: os centros do departamento; Extra-Operacional: a aba
                  Extra-Operacional; os investimentos de Despesas, pelo Departamento de cada um; os indicadores manuais, pelo grupo); o
                  Coordenador (recorte por Centros de Custo), só os grupos de centros com algum centro dele, no Quadro de Lotação, nos Centros de Custo e
                  nos Rateios. Quem criou o cenário e os Administradores veem tudo; Resultados e Painel de Bordo mostram sempre a DRE inteira. Só quem
                  criou o cenário ou o Administrador muda o Acesso às Informações.
                </li>
                <li>
                  Na aba Comparativo e Reajustes, três quadros, um embaixo do outro: Cenário Comparado, Índices de Comparação e Índices de Reajuste
                  (cada um com a sua permissão no perfil). Em Cenário Comparado, “Escolher Cenário” abre a lista dos cenários com a versão congelada (o
                  comparado já gravado continua nela mesmo sem estar congelado); escolha um (ou
                  “Nenhum”, que desliga o comparativo) e clique em “Gravar”.
                </li>
                <li>
                  Os Índices de Comparação e os Índices de Reajuste ficam numa tabela cada, como os Centros de Custo: clique numa linha para abrir o
                  índice no modal, ou em “Novo Índice”; “Gravar”, no modal, grava o índice e atualiza a tabela (“Excluir”, no modal, o tira do
                  cenário). Cada índice de comparação tem a Descrição, a Observação e a Variação Máxima (em %, para mais ou para menos); cada
                  índice de reajuste, a Descrição, a Observação e até quatro reajustes, cada um com o Valor (%) e o mês em que Inicia Em, em meses
                  crescentes — cada reajuste vale sobre os anteriores, até dezembro (4% a partir de janeiro e 2% a partir de abril dão +4% de
                  janeiro a março e +4% e mais 2% sobre o reajustado, de abril em diante); a coluna Reajustes da tabela os descreve num texto só
                  (“4,00% em JAN/27, 2,00% em ABR/27”). Para considerar percentuais cumulativos, use o cálculo “((1+R1)*(1+R2)*(1+RN...))-1”
                  antes de inserir o percentual adotado.
                </li>
                <li>
                  No modal, as Combinações dizem onde o índice vale: “Incluir Combinação” abre uma linha com a Unidade (Todas, ou uma unidade do
                  cenário), o Departamento (Todos, ou um departamento da unidade escolhida: Configurações / Departamentos), a Atribuição (Todas, ou
                  uma atribuição do departamento — com o Departamento Todos, a mesma atribuição de todos os departamentos da unidade) e a Conta
                  (Todas, ou uma conta da atribuição e do departamento). Na Matriz, na Filial e em Serviços, o Departamento Receita Operacional
                  tem como atribuições a Receita Operacional Bruta, os Impostos Operacionais e a Receita Operacional Líquida, com as contas de cada
                  uma; nos Índices de Reajuste, reajustar os Impostos Operacionais multiplica os impostos de cada produto (a ROB menos a ROL) pelo
                  fator, e a ROL passa a ser a ROB menos eles — por isso, na mesma unidade, a ROL só pode ter o mesmo índice dos impostos (ou
                  nenhum). Assim, o índice vale numa unidade inteira, num departamento de uma
                  unidade, numa atribuição de um departamento ou só numa conta, e um índice tem quantas combinações precisar; a coluna Contas de
                  cada linha diz quantas contas (cada conta numa unidade) ela alcança. No modal, só as linhas das combinações rolam: os campos do índice e os rótulos da tabela ficam fixos, e os avisos e os botões, no pé. Nos Índices de Reajuste, a Venda (Todas, Global ou
                  Mercantil): Global ou Mercantil deixa na combinação só as contas dos Custos de Produção da Matriz e da Filial, na parte daquela
                  venda — cada conta reajusta a parte de cada venda: os valores das premissas
                  da tabela dela e, nas contas dos centros de custo e na depreciação, que não têm venda, a parte do volume produzido dela no mês
                  (sem volume no mês, tudo na Global). Os volumes de Produção e Serviços recebem só Índices de Comparação: não se reajustam. A
                  mesma conta não pode estar em duas combinações do índice nem em dois índices do mesmo tipo: o aviso no rodapé do modal diz quais
                  contas se repetem, e o “Gravar” só volta com elas corrigidas. Um departamento usado numa combinação não se exclui nem muda de
                  unidade (Configurações / Departamentos).
                </li>
                <li>
                  Os reajustes entram na DRE pela caixa “Aplicar ao Recalcular”, na barra da tabela dos Índices de Reajuste, antes do Novo Índice:
                  marcada, todo “Recalcular” (na tela Resultados) multiplica cada conta com índice, em cada mês, por (1 + Valor) de cada reajuste já
                  iniciado, sobre os valores das premissas; desmarcada, o Recalcular leva as premissas sem os reajustes. Mudar a caixa conta como um
                  Reajuste no Pendente de Recálculo; desmarcada, o aviso acima do quadro lembra que os reajustes ficam fora da DRE. Marcada, a barra
                  do cenário mostra a etiqueta
                  Reajustes Aplicados, e gravar um Índice de Reajuste deixa a DRE pendente de recálculo; as Configurações e as Premissas continuam
                  editáveis, e o próximo Recalcular aplica os reajustes sobre os valores novos. O histórico registra cada aplicação e remoção no
                  Recalcular (tela Histórico). As premissas não mudam: o reajuste fica só na DRE. A caixa segue a Edição das Configurações: com ela
                  Particular, só quem criou o cenário (ou o Administrador) a muda; sem nenhuma conta com Índice de Reajuste, ela não se marca.
                </li>
                <li>
                  Na tela Resultados, nas abas das unidades (no Consolidado, não), a coluna Índice de Reajuste, antes de Janeiro, traz o
                  índice de cada linha da DRE, e, com um cenário comparado, a coluna Índice de Comparação, antes do Comparativo, nas cores
                  dele, o de comparação. A variação máxima de cada conta, nas
                  Justificativas (tela Histórico) e no Justificar? do Exportar Premissas, é a do Índice de Comparação dela na unidade; no
                  Consolidado, a maior das unidades. Sem índice, a conta não se verifica.
                </li>
              </>
            ) : null}
            <li>O nome do cenário fica na primeira etiqueta, à direita da barra do topo; para abrir outro, clique no nome do processo ({analitico ? "Cenários Analíticos" : "Cenários Sintéticos"}), no início do caminho, que volta à lista. No caminho, depois do processo, as telas {analitico ? "Premissas, Resultados, Painel de Bordo e Histórico" : "Resultados, Painel de Bordo e Reajustes"}.</li>
            <li>Aparecem só as abas que o seu perfil lê, e os botões de cada aba só com a permissão de editar nela (Controle de Usuários / Perfis); sem ela, a aba se lê, com um aviso.</li>
            <li>
              A Edição das Configurações vale para toda esta tela (todas as abas e ações: o cenário, Marcar e Excluir, a referência, as realocações,
              o Replicar Médias e o Apagar Valores, {analitico ? "as unidades, os departamentos, os centros de custo, as regras de rateio e as redistribuições de gastos do cenário, " : ""}o comparativo, os índices e os reajustes). Particular (o padrão): só quem criou o cenário
              (ou o Administrador) altera as Configurações; num cenário público de outro usuário, as abas se leem, com um aviso que diz de quem é o
              cenário. Pública: todos os usuários com permissão de editar as Configurações as alteram.
            </li>
            <li>No modal da referência, ao escolher um Realizado, os meses fechados do exercício aparecem resumidos (por exemplo, “Fechada: de Janeiro a Agosto.”).</li>
            {analitico ? null : (
              <li>
              Na aba Comparativo, escolha o cenário com que este se compara (“Escolher Cenário” abre a lista dos cenários com a versão congelada; o
              comparado já gravado continua nela mesmo sem estar congelado) e a variação máxima (em %, para mais ou para menos) de cada conta, na
              estrutura da DRE vigente (totais, atribuições e contas, desde Produção e Serviços (PS), com os volumes; sem os totais que só somam
              outros, como CPV, MB, MC, DFO, EBITDA, EBIT, NOPAT, RF, DF e RL; a seta no rótulo da coluna escolhe até que nível mostrar — em Totais e em Atribuições, Produção e Serviços (PS) aparece
              recolhida, como em Resultados Empresariais —, e as setas das linhas abrem e fecham cada grupo). A variação digitada num total ou numa atribuição vale para todas as contas abaixo dele; com contas de
              variações diferentes, o campo dele fica em branco (“Várias”). Em branco, a conta não se verifica. Para preencher várias de uma vez, marque as
              linhas (a caixa de um total ou de uma atribuição marca as contas abaixo dele; a do rótulo, todas), digite o percentual em
              “Preencher Selecionados” e clique em “Aplicar” (o visto, na barra da tabela); “Limpar” (a borracha) deixa as marcadas em branco. Clique
              em “Gravar Comparativo” (o disquete). “Nenhum” desliga o comparativo (as variações ficam guardadas). Com o cenário
              marcado ou com a versão congelada, o comparativo só se lê.
              </li>
            )}
            <li>
              Com um cenário comparado, a tela Resultados traz, em preto e cinza depois do total, os totais dele (com a Diferença, o Atingimento e a
              Eficiência), os cards do Painel de Bordo comparam cada indicador com o dele, e a tela {analitico ? "Histórico" : "Reajustes"} ganha a aba Justificativas, com as contas acima da variação.
            </li>
            <li>
              Nas abas com tabela ({analitico ? "as cópias dos cadastros e os índices" : "o Comparativo"}), o nome da tabela fica no rótulo da primeira coluna (a
              descrição, na dica dele) e, acima da tabela, a barra dela: a contagem das linhas e, depois de um separador, os botões só com os ícones
              (o nome de cada um aparece ao parar o mouse em cima), como Novo, Gravar e “Exportar”; ao rolar a tela, a barra flutua sobre a tabela,
              logo abaixo dos rótulos presos, com as mesmas funções e, com a tela rolada, o Voltar ao Topo no fim (como nas Premissas). “Exportar”,
              o último botão da barra, leva o que está na tabela em Excel ou PDF.
              Os rótulos das colunas têm os filtros e a ordenação padrão{analitico ? "" : " (na tabela da DRE, com um filtro ou uma ordem, aparecem as linhas que passam, de todos os níveis, e sem eles a tabela volta à árvore)"}.
            </li>
          </ul>
        }
        sobre={
          analitico ? (
            <p>
              Os dados do cenário e a base opcional das premissas dele: o resultado realizado ou outro cenário analítico com a versão congelada (os
              analíticos só importam de analíticos). A DRE do analítico é sempre calculada das premissas, dos centros de custo, dos investimentos e do extra-operacional. Na
              referência realizada, os custos de cada conta vão para as linhas pela Correspondência Tarefa × Linha; o que não tem tarefa vai pelo volume.
              Os custos dos centros de custo vão às unidades da DRE pela Regra de Rateio de cada centro, entre as regras do cenário (a cópia das
              Regras de Rateio dos Cadastros Gerais): as das chaves dividem pelas bases das premissas do cenário ou pelos percentuais fixos.
            </p>
          ) : (
            <p>
              Os dados do cenário e a base opcional da DRE dele: um arquivo importado ou até duas referências, em meses distintos, entre o resultado
              realizado e outros cenários com a versão congelada. Sem referência, a DRE se digita inteira na tela Resultados, com os totais calculados pela Estrutura da DRE.
            </p>
          )
        }
      />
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
