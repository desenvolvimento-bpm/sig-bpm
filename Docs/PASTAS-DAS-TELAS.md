# Pastas e endereços das telas (mudança da versão 1.34.0, 29/12/2026)

Este documento é para quem desenvolve telas do SIG em outro ramo (`feature/wagner-*` e os próximos). Na versão 1.34.0, os endereços das telas passaram a seguir os nomes atuais dos processos, das telas e das abas, e as pastas de `frontend/src/app` foram movidas junto. Um ramo criado antes disso precisa ser atualizado com os passos da seção "Como atualizar um ramo".

## O que mudou

- **O endereço de cada tela segue o caminho da barra do topo:** Processo › Tela (› Aba), com os nomes atuais, sem acentos e com hífens. O grupo do menu lateral não entra (saíram `/analises-gerenciais/`, `/processos-administrativos/` e `/gestao-do-patrimonio/`). Exemplos: `/fechamento-mensal/2026-09/resultados`, `/cenarios-e-projecoes/analiticos/<id>/premissas`, `/cadastros-gerais/2027/controladoria/linhas`, `/gestao-de-colaboradores/quadro-de-lotacao/2026-11/aprovacoes`.
- **A pasta de cada tela em `frontend/src/app` é o endereço dela.** A tabela abaixo dá a pasta antiga e a nova.
- **As abas vão para o endereço.** As que levam a outra tela (Lançamentos, Prévias, Cadastros Gerais, Listas, Quadro de Lotação, Contestações) são parte do caminho. As que trocam o conteúdo da tela vão depois de `?aba=`, com o nome da aba (`?aba=matriz`; as de dentro de uma aba, em `?subaba=`). Quem faz isso é o componente `Abas` (`frontend/src/components/shared/Abas.tsx`), sozinho.
- **Os endereços antigos continuam abrindo:** redirecionam (308) para os novos pela tabela `frontend/src/lib/enderecosAntigos.json`, lida no `redirects()` do `frontend/next.config.mjs`. Favoritos, links salvos e as Novidades antigas continuam valendo.
- **O que NÃO mudou:**
  - as rotas da API do backend (`/api/...`), os services do frontend que as chamam (`api.get("/cenarios/...")` continua igual) e o banco;
  - os códigos das permissões (por exemplo, `colaboradores_quadro.controle` na aba Aprovações do Quadro de Lotação, e `cenarios_analiticos_reajustes` na tela Histórico dos analíticos);
  - as chaves internas das abas e das etapas (por exemplo, `controle` no Quadro de Lotação, mesmo com o endereço `aprovacoes`).

## Pasta antiga → pasta nova (em `frontend/src/app`)

| Pasta antiga | Pasta nova |
|---|---|
| `relatorios` | `resultados-empresariais` |
| `relatorios/painel` | `resultados-empresariais/painel-de-bordo` |
| `competencias` | `fechamento-mensal` |
| `competencias/[anoMes]/importar` | `fechamento-mensal/[anoMes]/importacoes` |
| `competencias/[anoMes]/dre` | `fechamento-mensal/[anoMes]/resultados` |
| `competencias/[anoMes]/painel` | `fechamento-mensal/[anoMes]/painel-de-bordo` |
| `competencias/[anoMes]/lancamentos-manuais` | `fechamento-mensal/[anoMes]/lancamentos/controladoria` |
| `competencias/[anoMes]/lancamentos-contestacoes` | `fechamento-mensal/[anoMes]/lancamentos/contestacoes` |
| `competencias/[anoMes]/receita-previa` | `fechamento-mensal/[anoMes]/previas/receita` |
| `competencias/[anoMes]/estoque` | `fechamento-mensal/[anoMes]/previas/estoque` |
| `divergencias` | `fechamento-mensal/divergencias` |
| `cenarios` | `cenarios-e-projecoes` |
| `cenarios/analiticos/[id]/painel` | `cenarios-e-projecoes/analiticos/[id]/painel-de-bordo` |
| `cenarios/sinteticos/[id]/painel` | `cenarios-e-projecoes/sinteticos/[id]/painel-de-bordo` |
| `cenarios/analiticos/[id]/reajustes` | `cenarios-e-projecoes/analiticos/[id]/historico` |
| `analises-gerenciais/paineis-de-bordo` | `apresentacoes-de-resultados` |
| `analises-gerenciais/relatorios-executivos` | `apresentacoes-de-resultados/_slides` |
| `analises-gerenciais/comparativos-resultados` | `comparativos-de-resultados` |
| `analises-gerenciais/comparativos-resultados/[id]/painel` | `comparativos-de-resultados/[id]/painel-de-bordo` |
| `analises-gerenciais/demonstrativos-financeiros` | `demonstrativos-financeiros` |
| `cadastros` | `cadastros-gerais` |
| `cadastros/precos-contrato` | `cadastros-da-apuracao/precos-do-contrato` |
| `cadastros/tipos-movimento` | `cadastros-da-apuracao/tipos-de-movimento` |
| `cadastros/tabela-estacas` | `cadastros-da-apuracao/tabela-de-estacas` |
| `cadastros/unidades` | `cadastros-gerais/[ano]/contabil/unidades` |
| `cadastros/centros-custo` | `cadastros-gerais/[ano]/contabil/centros-de-custo` |
| `cadastros/contas-resultado` | `cadastros-gerais/[ano]/contabil/contas-de-resultado` |
| `cadastros/reclassificacoes` | `cadastros-gerais/[ano]/contabil/reclassificacoes-por-conta` |
| `cadastros/reclassificacoes-fornecedor` | `cadastros-gerais/[ano]/contabil/reclassificacoes-por-fornecedor` |
| `cadastros/reclassificacoes-item` | `cadastros-gerais/[ano]/contabil/reclassificacoes-por-item` |
| `cadastros/reclassificacoes-contestacao` | `cadastros-gerais/[ano]/contabil/reclassificacoes-por-contestacao` |
| `cadastros/departamentos` | `cadastros-gerais/[ano]/controladoria/departamentos` |
| `cadastros/linhas` | `cadastros-gerais/[ano]/controladoria/linhas` |
| `cadastros/produtos` | `cadastros-gerais/[ano]/controladoria/produtos` |
| `cadastros/tarefas` | `cadastros-gerais/[ano]/controladoria/tarefas` |
| `cadastros/estrutura-dre` | `cadastros-gerais/[ano]/controladoria/estrutura-da-dre` |
| `cadastros/regras-rateio` | `cadastros-gerais/[ano]/controladoria/regras-de-rateio` |
| `cadastros/rateios-sem-tarefa` | `cadastros-gerais/[ano]/controladoria/rateios-sem-tarefa` |
| `cadastros/redistribuicoes-gastos` | `cadastros-gerais/[ano]/controladoria/redistribuicoes-de-gastos` |
| `cadastros/indicadores-resultados` | `cadastros-gerais/[ano]/analitico/resultados` |
| `cadastros/indicadores-operacao` | `cadastros-gerais/[ano]/analitico/operacao` |
| `cadastros/indicadores-performance` | `cadastros-gerais/[ano]/analitico/performance` |
| `cadastros/indicadores-eficiencia` | `cadastros-gerais/[ano]/analitico/eficiencia` |
| `cadastros/indicadores-precificacao` | `cadastros-gerais/[ano]/analitico/precificacao` |
| `central-de-conectividade/biblioteca-de-apis` | `central-de-conectividade/apis` |
| `gestao-de-colaboradores/cadastros` | `cadastros-auxiliares/gestao-de-colaboradores` |
| `gestao-de-colaboradores/cadastros/funcoes` | `cadastros-auxiliares/gestao-de-colaboradores/cargos` |
| `gestao-de-colaboradores/painel` | `gestao-de-colaboradores/painel-de-bordo` |
| `gestao-de-colaboradores/quadro-de-lotacao/[anoMes]/controle` | `gestao-de-colaboradores/quadro-de-lotacao/[anoMes]/aprovacoes` |
| `contestacoes-de-gastos/solicitadas` | `contestacoes-de-gastos/contestacoes/solicitadas` |
| `contestacoes-de-gastos/recebidas` | `contestacoes-de-gastos/contestacoes/recebidas` |
| `perfis` | `controle-de-usuarios/perfis` |
| `usuarios` | `controle-de-usuarios/usuarios` |
| `auditoria` | `controle-de-usuarios/auditoria` |
| `realizado-por-obra/painel` | `realizado-por-obra/painel-de-bordo` |
| `processos-administrativos/fluxo-de-caixa` | `fluxo-de-caixa` |
| `processos-administrativos/gestao-da-seguranca` | `gestao-da-seguranca` |
| `processos-administrativos/gestao-de-credores` | `gestao-de-credores` |
| `gestao-do-patrimonio/auditoria-de-investimentos` | `auditoria-de-investimentos` |

As mudanças valem para tudo o que está dentro de cada pasta (por exemplo, `competencias/[anoMes]/classificacao` passou a `fechamento-mensal/[anoMes]/classificacao`). Nos Cadastros Gerais, o código de cada aba saiu de `cadastros/<aba>` e foi para dentro do exercício, `cadastros-gerais/[ano]/<tela>/<aba>`: dois níveis a mais, o que muda os imports relativos (`../`).

## Páginas que saíram

Estas páginas só redirecionavam para outra tela; o redirecionamento passou para `enderecosAntigos.json`:

- `relatorios/indicadores/page.tsx`
- `competencias/[anoMes]/linhas/page.tsx`
- `competencias/[anoMes]/rateios/page.tsx`
- `competencias/[anoMes]/indicadores/page.tsx`
- `cenarios/analiticos/page.tsx`
- `cenarios/sinteticos/page.tsx`
- `cenarios/analiticos/[id]/indicadores/page.tsx`
- `cenarios/sinteticos/[id]/indicadores/page.tsx`
- `analises-gerenciais/relatorios-executivos/page.tsx`
- `analises-gerenciais/relatorios-executivos/[id]/page.tsx`
- `cadastros/alocacao-linhas/page.tsx`
- `cadastros/estrutura-indicadores/page.tsx`
- `cadastros/painel-bordo/page.tsx`
- `cadastros/[ano]/unidades/page.tsx`
- `cadastros/[ano]/centros-custo/page.tsx`
- `cadastros/[ano]/contas-resultado/page.tsx`
- `cadastros/[ano]/reclassificacoes/page.tsx`
- `cadastros/[ano]/reclassificacoes-fornecedor/page.tsx`
- `cadastros/[ano]/reclassificacoes-item/page.tsx`
- `cadastros/[ano]/reclassificacoes-contestacao/page.tsx`
- `cadastros/[ano]/departamentos/page.tsx`
- `cadastros/[ano]/linhas/page.tsx`
- `cadastros/[ano]/produtos/page.tsx`
- `cadastros/[ano]/tarefas/page.tsx`
- `cadastros/[ano]/estrutura-dre/page.tsx`
- `cadastros/[ano]/regras-rateio/page.tsx`
- `cadastros/[ano]/rateios-sem-tarefa/page.tsx`
- `cadastros/[ano]/redistribuicoes-gastos/page.tsx`
- `cadastros/[ano]/indicadores-resultados/page.tsx`
- `cadastros/[ano]/indicadores-operacao/page.tsx`
- `cadastros/[ano]/indicadores-performance/page.tsx`
- `cadastros/[ano]/indicadores-eficiencia/page.tsx`
- `cadastros/[ano]/indicadores-precificacao/page.tsx`

## Como atualizar um ramo criado antes da 1.34.0

1. Com o trabalho do ramo gravado (commit), traga o develop: `git fetch origin` e `git merge origin/develop` no seu ramo. O git reconhece a maior parte das pastas movidas como renomeações e leva as suas alterações junto.
2. **Arquivos novos que você criou numa pasta antiga** ficam na pasta antiga depois do merge. Mova cada um para a pasta nova com `git mv` (pela tabela acima).
3. **Imports:** troque os `@/app/<pasta antiga>/...` pelos novos. Nos arquivos que mudaram de profundidade (os dos Cadastros Gerais, os das Prévias e dos Lançamentos do Fechamento Mensal), confira os imports relativos.
4. **Endereços de tela no código** (só eles; as chamadas da API ficam como estão): `href` de `Link`, `router.push`/`router.replace`, `redirect`, `useRegistrarAcessoTela("...")`, as rotas das entradas das Novidades, o `sobreDaTela`, o menu e as permissões das telas em `frontend/src/lib/navigation-config.ts`.
5. **Procure restos** de endereços antigos nos seus arquivos e confira um a um (o que for chamada da API, fica):

   ```bash
   git diff --name-only origin/develop... -- frontend/src | xargs grep -nE "[\"'\`]/(competencias|relatorios|cenarios|cadastros|analises-gerenciais|divergencias|perfis|usuarios|auditoria|processos-administrativos|gestao-do-patrimonio|comparativos-resultados)(/|[\"'\`?])"
   ```

6. Rode `npx tsc --noEmit` no frontend e no backend e o ESLint do frontend, e abra as suas telas pelo menu (o endereço tem de ser o novo, sem passar por redirecionamento).

## Tela nova: onde e como

- **A pasta é o endereço:** `frontend/src/app/<processo>/<tela>` com os nomes atuais, em minúsculas, sem acentos e com hífens (a tela dentro de um mês ou de um cenário fica dentro de `[anoMes]` ou `[id]`, como as outras do processo).
- **Registre a tela:** o item do menu e a permissão em `PERMISSAO_DA_TELA` (`frontend/src/lib/navigation-config.ts`), com o endereço novo; `useRegistrarAcessoTela("<endereço>")` na tela; a entrada do `sobreDaTela` (o tour do Sobre Esta Tela).
- **Abas:** use o componente `Abas` com `onMudar`; a aba vai para o endereço sozinha. Para abas dentro de uma aba, passe `parametro="subaba"`. Não leia nem escreva `?aba=` à mão.
- **Renomear ou mover uma tela que já existe:** além de mover a pasta, inclua uma regra em `frontend/src/lib/enderecosAntigos.json` (`{ "de": "<endereço antigo>", "para": "<endereço novo>" }`, na sintaxe dos redirecionamentos do Next, com `:param` e `:resto*`; vale a primeira regra que casa, então as mais específicas vêm antes). Assim os links antigos continuam abrindo.

## Arquivos para conhecer

| Arquivo | Para quê |
|---|---|
| `frontend/src/lib/enderecosAntigos.json` | As regras dos endereços antigos para os novos |
| `frontend/src/lib/enderecosAntigos.ts` | `enderecoAtual(endereco)`: traduz um endereço antigo (usado na Auditoria, nas larguras das colunas guardadas e nas permissões dos cadastros) |
| `frontend/next.config.mjs` | Os redirecionamentos 308, a partir do JSON |
| `frontend/src/lib/navigation-config.ts` | O menu e as permissões das telas (`PERMISSAO_DA_TELA`) |
| `frontend/src/lib/exercicioDaRota.ts` | O exercício dos Cadastros Gerais no endereço (`/cadastros-gerais/<ano>/<tela>/<aba>`), que vai no cabeçalho `X-Exercicio` |
| `frontend/src/lib/etapasDoMes.ts` | As etapas do Fechamento Mensal e os endereços delas |
| `frontend/src/components/shared/Abas.tsx` | As abas e o `?aba=` / `?subaba=` do endereço |
| `frontend/src/proxy.ts` | O exercício padrão nos Cadastros Gerais sem o ano |

Dúvidas sobre a mudança: com o Adão.
