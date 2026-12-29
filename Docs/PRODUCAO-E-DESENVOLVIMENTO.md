# Produção e Desenvolvimento

> **Desde 26/11/2026, publicar é o merge de `develop` em `main` (PR no GitHub), e o GitHub Actions faz o deploy**
> (`.github/workflows/deploy-producao.yml`, pasta `/root/dados/sig-bpm` no srv-docker, http://192.168.0.16:3020). O que
> as notas abaixo dizem da branch `postgres`, da `master` e do `deploy.log` é histórico. O número de cada publicação está em
> [A versão do SIG](#a-versão-do-sig-desde-07122026).

> **Desde 23/10/2026, a produção é http://192.168.0.16:3020 (PostgreSQL `sig_bpm`, pasta `/root/dados/sig-bpm-pg`).**
> A 3010 (SQLite) saiu do ar.
> - **Publicar:** o deploy automático acompanha a branch **`postgres`**, então publicar é enviar a `postgres` ao GitHub
>   (só com o "publique" do Adão).
> - **Back-ups:** o deploy faz um back-up do banco por `pg_dump` em `dados/backups/` antes de cada publicação. Há também
>   um back-up diário às 2h em `dados/backups/diario`, que guarda os 15 últimos.
> - **A `master` e a 3010:** não se usam por enquanto. O merge na `master` e a volta ao endereço 3010 ficam para depois,
>   feitos juntos com o TI.
>
> Abaixo, onde se lê 3010, `/root/dados/sig-bpm` ou `master`, leia 3020, `/root/dados/sig-bpm-pg` e `postgres`.

> **Desde 20/10/2026, a produção é o servidor da empresa** (`srv-docker`, http://192.168.0.16:3010), com deploy
> automático a cada envio à `master` do GitHub. **Publicar = enviar à `master`.** O notebook é só desenvolvimento: a
> produção antiga dele (portas 3000/3001, `backend/prisma/dev.db`) foi desligada e não deve voltar a ser usada como
> produção. As regras do servidor (o que pode e o que não pode, scripts de dados, back-up) estão em
> [SERVIDOR-DA-EMPRESA.md](./SERVIDOR-DA-EMPRESA.md). A tabela e os comandos de produção abaixo são histórico (15 a 20/10/2026).

## PostgreSQL (desde 23/10/2026, na branch `postgres`)

A migração do SQLite para o PostgreSQL, conduzida pelo TI (Eduardo Domingos), está em andamento. O banco fica no servidor
de banco da empresa, **192.168.0.40:5432** (PostgreSQL 15, ordenação `C`, igual à do SQLite):

| Banco | Usuário | Uso |
|---|---|---|
| `sig_bpm` | `sig_prod` | A produção, depois da virada. **Nunca usar no desenvolvimento.** |
| `sig_bpm_dev` | `sig_dev` | O desenvolvimento (porta 3100) |
| `sig_bpm_dev_sombra` | `sig_dev` | O banco-sombra do `prisma migrate dev` (descartável) |

- O código do PostgreSQL está na branch `postgres` e só vai à `master` na virada combinada com o TI (a `master` publica
  direto na produção, que segue no SQLite até lá).
- As URLs ficam no `backend/.env.development` (`DATABASE_URL` e `SHADOW_DATABASE_URL`), nunca no git; o modelo está no
  `backend/.env.example`. Para voltar a rodar a `master` (SQLite) no notebook: `DATABASE_URL=file:./prisma/desenvolvimento.db`.
- Migrações: as do SQLite ficaram em `backend/prisma/migrations-sqlite` (histórico); a inicial do PostgreSQL é a
  `backend/prisma/migrations/0_init` (o schema e, no fim, os gatilhos que deixam o `audit_log` imutável). No
  `sig_bpm_dev`, as tabelas foram criadas pelo TI e a `0_init` só foi registrada (`npx prisma migrate resolve --applied
  0_init`): não rodar `migrate deploy` nele. Para recarregar o `sig_bpm_dev` com a produção, pedir ao TI.
- O sinal da publicação (`.publicacao-em-andamento`) não vem mais da pasta do banco: vale a `PASTA_DO_SINAL` do .env ou,
  sem ela, `/dados` (a pasta do container no servidor, onde o `deploy.sh` o liga e desliga).
- `db:backup` e `db:copiar-producao` passam a usar o `pg_dump` e o `pg_restore` (versão 15 ou mais nova, no PATH ou em
  `PG_DUMP`/`PG_RESTORE`).
- O plano completo (fases, riscos e como voltar atrás) é o PLANO-MIGRACAO-POSTGRES.md do TI.

### O desenvolvimento e o teste no notebook (desde 13/11/2026)

Para trabalhar sem a VPN (pedido do Adão; o TI dispensou a criptografia do disco), o desenvolvimento e o teste usam um
PostgreSQL 15 no próprio notebook: o serviço do Windows `postgresql-x64-15` (instalador da EDB, início automático, porta
5432), com o banco `sig_bpm_dev` (esquemas `public` e `teste`) e o `sig_bpm_dev_sombra`, criados em UTF8 com a ordenação
`C`, do usuário `sig_local`. As senhas (`postgres` e `sig_local`) ficam no `backend/.env.postgres.local`, fora do git. A
carga foi um `pg_dump` do `sig_bpm_dev` do 192.168.0.40 (sem as tabelas `sig_*` da integração do RM, que não são do SIG),
conferida tabela a tabela. As linhas antigas do `DATABASE_URL` e do `SHADOW_DATABASE_URL` ficam comentadas no
`backend/.env.development` e no `backend/.env.teste`, para voltar ao servidor. Continuam precisando da rede da empresa (ou
da VPN): a cópia da produção para o teste, acompanhar o deploy e qualquer script no srv-docker. O banco do notebook não
entra nos back-ups do TI.

## Os três ambientes (desde 21/10/2026)

| | Desenvolvimento | Teste | Produção |
|---|---|---|---|
| Para quê | Fazer as alterações, com o Turbopack | Conferir as alterações já compiladas (as telas abrem em menos de 1 s) | O uso no dia a dia |
| Endereço | http://localhost:3100 | http://localhost:3200 | http://192.168.0.16:3020 |
| Backend | porta 3101 (nodemon) | porta 3201 (`backend/dist`) | o container `sig-bpm-pg-backend` |
| Banco | `sig_bpm_dev` (no notebook), esquema `public` | `sig_bpm_dev` (no notebook), esquema `teste` (uma cópia da produção) | `sig_bpm`, no servidor |
| Iniciar | `npm run dev` | `npm run teste:construir` (gera, ~1,5 min) e `npm run teste` | o deploy automático da `postgres` |
| Marca | borda e etiqueta vermelhas (Desenvolvimento) | borda e etiqueta laranja (Teste) | nenhuma |
| Cookie da sessão | `bpm_token_dev` | `bpm_token_teste` | `bpm_token` |

- O teste mostra o código do último `npm run teste:construir`: depois de uma alteração, gerar de novo (parar o teste antes) e
  iniciar.
- Por padrão (pedido do Adão, 04/11/2026), toda alteração feita no desenvolvimento vai também para o teste logo em seguida,
  sem precisar pedir. Isso vale também para as cargas de dados. A ordem: as migrações no esquema `teste`; parar o teste;
  `npm run teste:construir`; e `npm run teste`. Atualizar o teste não é publicar, nem copiar de novo os dados da produção.
- O `npm run teste:construir` confere os tipos antes de gerar (`npx tsc --noEmit` no backend e no frontend), porque o build
  das telas não os verifica. Com erro, ele para sem gerar nada, e a versão de teste de antes continua. Isso evita gerar o
  teste com um arquivo pela metade, de outra sessão editando a mesma pasta.
- O teste tem os dados da produção: o esquema `teste` do banco do desenvolvimento, com uma cópia do banco da produção
  (o back-up lógico, só de leitura), e a pasta `backend/uploads-teste`, com uma cópia dos arquivos enviados ao SIG. O que
  se grava no teste não chega à produção nem ao desenvolvimento, e a cópia não se atualiza sozinha. O login é o da
  produção (as mesmas senhas).
- O backend do teste lê o `backend/.env.teste` (fora do git): `NODE_ENV=production`, `PORT=3201`,
  `DATABASE_URL=postgresql://…/sig_bpm_dev?schema=teste` (o backend usa o esquema do parâmetro `schema`, como o
  `prisma migrate`), `UPLOAD_DIR=./uploads-teste`, `CORS_ORIGIN=http://localhost:3200`, `ENABLE_SWAGGER=false`; o segredo
  do JWT vem do `.env` comum. As migrações do esquema teste: `npx prisma migrate deploy` com esse `DATABASE_URL` no
  ambiente. As telas do teste falam com o backend 3201 (o `scripts/teste.mjs` passa o `BACKEND_URL`) e recebem a
  etiqueta pela compilação (`NEXT_PUBLIC_AMBIENTE=teste`).
- A compilação do teste fica em `frontend/.next` (a do desenvolvimento, em `frontend/.next/dev`): as duas convivem.

### A base teste Pré-Contestações (desativada)

**Desativada em 16/11/2026, pedido do Adão:** o esquema `pre_contestacoes`, a compilação (`backend/dist-pre-contestacoes`,
`frontend/.next-pre-contestacoes`) e a cópia dos arquivos (`backend/uploads-pre-contestacoes`) foram apagados. Ficam o
back-up de 10/11/2026 (a pasta abaixo, que não se apaga nem se move), o `backend/.env.pre-contestacoes`, os comandos e os
scripts da carga: para usá-la de novo, refaça a carga e gere (os passos abaixo).

Um segundo teste (pedido do Adão), com os dados da produção de antes de processar as contestações: o back-up de
10/11/2026 22:08 (`Backups/2026-11-10 back-up da produção (antes de processar as contestações)`, commit a3434c7), com
01 a 09/2026 fechadas, 10/2026 aberta e as 84 contestações (63 acatadas, 1 pendente, 20 recusadas) ainda sem processar.
Roda com o mesmo código do teste, ao lado dele, sem mexer no teste, no desenvolvimento nem na produção.

| | Pré-Contestações |
|---|---|
| Endereço | http://localhost:3300 |
| Backend | porta 3301 (`backend/dist-pre-contestacoes`) |
| Banco | `sig_bpm_dev` (no notebook), esquema `pre_contestacoes` |
| Iniciar | `npm run pre-contestacoes:construir` (gera) e `npm run pre-contestacoes` |
| Marca | borda e etiqueta violeta (Pré-Contestações) |
| Cookie da sessão | `bpm_token_pre_contestacoes` |

- O backend lê o `backend/.env.pre-contestacoes` (fora do git): o mesmo do teste, com `PORT=3301`,
  `DATABASE_URL=…/sig_bpm_dev?schema=pre_contestacoes`, `CORS_ORIGIN=http://localhost:3300` e
  `UPLOAD_DIR=./uploads-pre-contestacoes` (uma cópia da `backend/uploads-teste`, os arquivos da produção de 13/11/2026: o
  back-up de 10/11 só tem o banco).
- A compilação é própria: o backend em `backend/dist-pre-contestacoes` e as telas em `frontend/.next-pre-contestacoes` (o
  `NEXT_DIST_DIR` do `next.config.mjs`), com `NEXT_PUBLIC_AMBIENTE=pre-contestacoes`. Gerar o teste não muda a
  Pré-Contestações, e vice-versa. O `scripts/teste.mjs` devolve o `frontend/tsconfig.json` e o `next-env.d.ts` como
  estavam depois de gerar (o `next build` acrescenta a pasta da compilação a eles).
- A carga (16/11/2026): o esquema criado pelo `prisma migrate deploy` com as migrações do commit a3434c7
  (`backend/tmp-teste/prisma-pre-contestacoes`); as 5 linhas que as migrações põem em `colaboradores_tipos_movimentacao`
  apagadas; o back-up carregado pelo `backend/tmp-teste/carregar-esquema.mjs` (o carregador do teste, com o esquema do
  `DATABASE_URL` e sem as tabelas `sig_*` da integração do RM, que não são do SIG): 88 tabelas, 325.217 linhas, todas
  iguais ao back-up; depois, as migrações do código de agora.
- Levar ao código novo: as migrações no esquema `pre_contestacoes` (`DATABASE_URL="$(node tmp-teste/url-pre-contestacoes.mjs)"
  npx prisma migrate deploy`, na pasta backend), parar, `npm run pre-contestacoes:construir` e `npm run pre-contestacoes`.
- Voltar aos dados de antes das contestações: apagar o esquema (`DROP SCHEMA pre_contestacoes CASCADE`) e repetir a carga.
- Recriar depois da desativação: a carga acima (o esquema pelo `prisma migrate deploy` das migrações de a3434c7, sem as 5
  linhas de `colaboradores_tipos_movimentacao`, o `carregar-esquema.mjs` com o back-up e as migrações de agora), uma nova cópia
  da `backend/uploads-teste` em `backend/uploads-pre-contestacoes`, e `npm run pre-contestacoes:construir` e
  `npm run pre-contestacoes`.

### A base teste Custos de Serviços Agrupados (desativada)

**Desativada em 07/12/2026, pedido do Adão (só as bases 3100 e 3200 ficam no notebook):** o esquema `servicos_agrupados`, a
compilação (`backend/dist-servicos-agrupados`, `frontend/.next-servicos-agrupados`) e a cópia dos arquivos
(`backend/uploads-servicos-agrupados`) foram apagados. O agrupamento vale em todas as bases desde 03/12/2026. Ficam o back-up de
01/12/2026 (a pasta abaixo), o `backend/.env.servicos-agrupados`, os comandos e os scripts da carga: para usá-la de novo, refaça a
carga e gere (os passos abaixo).

Um terceiro teste (pedido do Adão, 01/12/2026), para apresentar aos gestores uma sugestão que pode ou não ser acatada: nas
DREs consolidadas, os Custos de Serviços: Montagem (CSM) e os Custos de Serviços: Complementares (CSC) aparecem somados num só
departamento, CUSTOS DE SERVIÇOS (CS). A soma é só na hora de mostrar, nas telas: os cadastros, as regras, as alocações, a
apuração e o banco continuam com o CSM e o CSC. Roda ao lado do teste, sem mexer no teste, no desenvolvimento nem na produção.

| | Custos de Serviços Agrupados |
|---|---|
| Endereço | http://localhost:3400 |
| Backend | porta 3401 (`backend/dist-servicos-agrupados`) |
| Banco | `sig_bpm_dev` (no notebook), esquema `servicos_agrupados` |
| Iniciar | `npm run servicos-agrupados:construir` (gera) e `npm run servicos-agrupados` |
| Marca | borda e etiqueta azul-petróleo (Custos de Serviços Agrupados) |
| Cookie da sessão | `bpm_token_servicos_agrupados` |

- Os dados: o back-up lógico da produção de 01/12/2026 15:05 (`Backups/2026-12-01 back-up da produção (antes da
  publicação)`, commit 90940d6). O esquema foi criado pelo `prisma migrate deploy` com as migrações desse commit
  (`backend/tmp-teste/prisma-servicos-agrupados`); as linhas que as migrações semeiam (`colaboradores_tipos_movimentacao` e
  `unidades_negocio`) foram apagadas; o back-up entrou pelo `backend/tmp-teste/carregar-esquema.mjs` (103 tabelas, 437.990
  linhas, todas iguais ao back-up); depois, as migrações do código de agora. Os arquivos: uma cópia da `backend/uploads-teste`
  em `backend/uploads-servicos-agrupados`. O login é o da produção.
- O backend lê o `backend/.env.servicos-agrupados` (fora do git): o mesmo do teste, com `PORT=3401`,
  `DATABASE_URL=…/sig_bpm_dev?schema=servicos_agrupados`, `CORS_ORIGIN=http://localhost:3400` e
  `UPLOAD_DIR=./uploads-servicos-agrupados`.
- O agrupamento só existe na compilação com `NEXT_PUBLIC_AMBIENTE=servicos-agrupados`
  (`frontend/src/lib/custosDeServicosAgrupados.ts`): nas outras bases, nada muda. Ele vale na tabela de Resultados com a visão
  Consolidado ou Serviços (as abas Consolidado, Serviços e Departamentos de Resultados Empresariais e dos Resultados dos
  cenários, as tabelas dessas abas nos Relatórios Executivos e nos Painéis de Bordo, e todas as abas do Realizado por Obra, que
  usam a visão do Consolidado) e nas abas Consolidado e Serviços da DRE do Fechamento Mensal. Além do CS (cada linha soma as do
  CSM e do CSC com a mesma atribuição e descrição), as receitas de montagem e complementar viram uma linha só: a Receita Bruta
  de Serviços (`ROB.RBS…`, no lugar da de Montagem) e a Receita Líquida de Serviços (`ROL.RLS…`). O % do CS é sobre a Receita
  Líquida de Serviços (também na obra; sem ela, traço); o das receitas de serviços, sobre a base das de origem (a soma dos %); o
  R$/m³, sobre a Montagem (m³). Nos cenários analíticos, o índice de uma linha agrupada é o das de origem, ou "Vários". Os
  arquivos do Exportar (Excel e PDF, que vêm do servidor) saem agrupados, como a tela; o extrato de uma linha agrupada soma os
  lançamentos das de origem, sem dizer de qual é cada um, e o Balancete e o Contestar de cada lançamento são os da linha de
  origem dele; na aba Serviços dos sintéticos, as linhas agrupadas se editam e o valor vai às contas de origem. O agrupamento vale
  em todas as bases (`AGRUPA_CUSTOS_DE_SERVICOS`).
- Levar ao código novo: as migrações no esquema `servicos_agrupados`
  (`DATABASE_URL="$(node tmp-teste/url-servicos-agrupados.mjs)" npx prisma migrate deploy`, na pasta backend), parar,
  `npm run servicos-agrupados:construir` e `npm run servicos-agrupados`.
- Desativar: parar, apagar o esquema (`DROP SCHEMA servicos_agrupados CASCADE`), a compilação
  (`backend/dist-servicos-agrupados`, `frontend/.next-servicos-agrupados`) e a `backend/uploads-servicos-agrupados`.

### A base teste Reformulação dos Indicadores (desativada)

**Desativada em 08/12/2026, pedido do Adão (a reformulação foi publicada na versão 1.11.0):** o esquema `indicadores`, a cópia
separada (a pasta `sig-bpm-indicadores`, com a compilação, o `backend/.env.indicadores` e a cópia dos arquivos) e a branch
`feature/reformulacao-dos-indicadores` foram apagados. Ficam o back-up de 07/12/2026 13:04 (a pasta em `Backups`), os comandos
(`npm run indicadores:construir` e `npm run indicadores`) e os scripts da carga, copiados para `backend/tmp-teste`
(`prisma-indicadores`, `_token-indicadores.ts`, `reformulacao/`): para usá-la de novo, recrie a cópia separada e refaça a carga
(os passos abaixo).

Um quarto teste (pedido do Adão, 07/12/2026), para trabalhar na reformulação dos indicadores: os tipos Resultados, Performance,
Eficiência, Operação e Precificação (as abas de Cadastros Gerais / Analítico e dos Painéis de Bordo, no lugar dos cadastros do Painel de
Bordo e dos Indicadores), o Departamento no lugar do Grupo, o Painel de Bordo do Fechamento Mensal (antes, Totais) e do Realizado por
Obra, e os Rateios e as Linhas como abas de Resultados do mês. O código fica numa cópia separada (a pasta `sig-bpm-indicadores`, ao lado
da `sig-bpm`, branch `feature/reformulacao-dos-indicadores`). A reformulação foi levada ao desenvolvimento e ao teste em 08/12/2026 e
publicada na versão 1.11.0, com o script dos dados rodado na produção logo depois do deploy; a cópia separada ficou no código de 07/12/2026.

| | Reformulação dos Indicadores |
|---|---|
| Endereço | http://localhost:3500 |
| Backend | porta 3501 (`backend/dist-indicadores`) |
| Banco | `sig_bpm_dev` (no notebook), esquema `indicadores` |
| Iniciar | na pasta `sig-bpm-indicadores`: `npm run indicadores:construir` (gera) e `npm run indicadores` |
| Marca | borda e etiqueta fúcsia (Reformulação dos Indicadores) |
| Cookie da sessão | `bpm_token_indicadores` |

- Os dados: o back-up lógico da produção de 07/12/2026 13:04 (commit 0ae63b23), carregado como nas outras bases teste
  (`backend/tmp-teste/prisma-indicadores` e `carregar-esquema.mjs`), com as migrações do código de agora e a
  20261208090000_reformulacao_dos_indicadores. Depois, o script da reformulação (`backend/tmp-teste/reformulacao/gravar.mjs`, com o plano
  em `plano.mjs` e a simulação em `simular.mjs`) levou os indicadores aos tipos, os itens do Painel de Bordo e os Custos Operacionais a
  indicadores, tirou os sem numeração e converteu os cards dos relatórios e dos painéis. Os arquivos: uma cópia da
  `backend/uploads-teste` em `backend/uploads-indicadores`. O login é o da produção.
- Os `node_modules` da pasta são ligações (junctions) para os da `sig-bpm`; o Turbopack recusa ligações para fora da raiz, e o
  `scripts/teste.mjs` passa a pasta de cima das duas em `RAIZ_DO_TURBOPACK` (o `next.config.mjs` a lê).
- O backend lê o `backend/.env.indicadores` (fora do git): o do teste com `PORT=3501`, `schema=indicadores`,
  `CORS_ORIGIN=http://localhost:3500` e `UPLOAD_DIR=./uploads-indicadores`.

### A base teste Automação de Mudanças da DRE

Um quinto teste (pedido do Adão, 09/12/2026; até 21/12/2026, a base teste Manutenção e Locação em GGI), com a automação das mudanças de atribuição (abaixo): para simular mudanças na Estrutura da DRE. Desde 21/12/2026 (pedido do
Adão), as automações estão também no desenvolvimento (a cópia de trabalho da `sig-bpm`, o dev 3100 e a base teste 3200) e na produção
(versão 1.33.0, 21/12/2026 20:03). A 3600 fica com o CF montado pela tela, para o comparativo com e sem CF para a gestão (pedido do
Adão); as atualizações dela vêm do código da `sig-bpm`. Usa o código da pasta `sig-bpm-ggi`, ao lado da
`sig-bpm`: desde 21/12/2026, o código da produção (a tag v1.31.0) com a automação. A `sig-bpm-ggi` é um worktree do git (branch
local `feature/base-ggi-automacao`, sem commits, na tag da produção), com os `node_modules` da `sig-bpm` por ligações: o `git diff`
de lá é só a automação (quando a 3600 segue a 3200, o que a `sig-bpm` tem além da tag fica marcado no índice, com `git add`). Para levar à 3600 o código
de agora da 3200: `git checkout -f -B feature/base-ggi-automacao vX.Y.Z` (a tag da produção) na `sig-bpm-ggi`, a cópia dos arquivos
da `sig-bpm` que diferem da tag, marcados no índice, o kit `aplicar-automacao.mjs` (pasta `ggi/automacao` do back-up de 09/12
abaixo; com qualquer trecho fora do lugar, não grava nada; se o código novo trouxer outra regra pelo código da conta, acrescentar a
troca no `trocas.json`), `npx prisma generate`, as migrações novas no esquema `ggi` e o `ggi:construir`.

| | Automação de Mudanças da DRE |
|---|---|
| Endereço | http://localhost:3600 |
| Backend | porta 3601 (`backend/dist-ggi`) |
| Banco | `sig_bpm_dev` (no notebook), esquema `ggi` |
| Iniciar | `npm run ggi:construir` (gera) e `npm run ggi`, na pasta `sig-bpm-ggi` (na `sig-bpm`, o `ggi:construir` recusa) |
| Marca | borda e etiqueta azul-céu (Automação de Mudanças da DRE) |
| Cookie da sessão | `bpm_token_ggi` |

- Os dados: a cópia do banco da produção de 21/12/2026 09:13, restaurada no esquema criado pelas migrações do worktree (120
  tabelas iguais às da produção; pasta `Backups/2026-12-21 back-up da produção (09h13, para a base teste 3600 e a simulação do CF)`,
  com o LEIA-ME e a simulação do grupo Custos de Frete), carregada de novo às 11h45 de 21/12/2026, sem o CF, para o Adão montá-lo
  pela tela (o estado com o CF simulado ficou no dump esquema-ggi-com-o-cf-simulado-2026-12-21.dump, na pasta Backups/2026-12-15
  base teste 3600 (cópia da base 3200)). Os arquivos: `sig-bpm-ggi/backend/uploads-ggi`, os da cópia da 3200 de
  15/12/2026. O login é o da 3200 (o da
  produção). O backend lê o `backend/.env.ggi` (fora do git): o da 3200 com `PORT=3601`, `schema=ggi`,
  `CORS_ORIGIN=http://localhost:3600` e `UPLOAD_DIR=./uploads-ggi`.
- A automação das mudanças de atribuição (só nesta base, fora das publicações): as regras seguem a Atribuição da Estrutura da DRE, e
  não a parte do código da conta; a Estrutura da DRE troca a Atribuição de uma conta também com movimentos (a conta muda de subtotal
  e as contas contábeis dela, de atribuição) e mostra as Pendências: as competências apuradas a reapurar (a fechada é reaberta,
  apurada e fechada de novo) e os cenários com valores na conta (Atualizar, Refazer Subtotais ou Manter). A mudança fica nas linhas
  do exercício da conta (a Estrutura da DRE é de cada exercício). Na Estrutura da DRE, as linhas também mudam de posição arrastando
  pela alça, como nos Indicadores (a ordem nova de todas as linhas do exercício, com o registro na Auditoria).
- O arrastar que reagrupa a Estrutura da DRE (só nesta base, fora das publicações): a linha leva as de dentro dela e, solta dentro de
  uma do nível acima, entra na soma dela (a conta num Grupo ou num Subtotal, o grupo num Subtotal, o subtotal num Total); um modal
  mostra as somas, o Grupo e a Atribuição, as Unidades que o destino ganha e a atualização das classificações das Contas de
  Resultado, e pede Inativar ou Excluir a soma que fica vazia. Os totais, os resultados, as receitas, o financeiro, o IR/CS e os
  volumes ficam fixos.
- A chave de rateio Logística (só nesta base, fora das publicações): reparte entre a Matriz e a Filial pela expedição do mês (m³),
  com a regra Logística em cada exercício. Ao gravar um centro de custo ou uma conta de resultado, as linhas da DRE em que os
  lançamentos dele caem (ou a Linha do DRE da conta) ganham as unidades da regra.
- A Conferência dos Departamentos (só nesta base, fora das publicações): a Classificação confere os grupos dos departamentos com
  Conferência Sim, no lugar da lista fixa; o arrastar troca também o grupo no cadastro Departamentos. Os Resultados por Linha, o
  Realizado por Obra e os cenários analíticos acham o grupo de cada conta pela Estrutura da DRE (o CF entra neles), e os cenários
  rateiam pela Logística com a expedição das premissas; num cenário, a chave Logística só é exigida quando algum centro de custo
  dele está nela.

De 15 a 20/10/2026 a ferramenta rodou no notebook em dois ambientes separados, com bancos separados.

| | Produção | Desenvolvimento |
|---|---|---|
| Para quê | O uso no dia a dia, por todos os usuários | Conferir as alterações antes de publicar |
| Endereço | http://localhost:3000 (na rede: http://IP-do-computador:3000) | http://localhost:3100 |
| Backend | porta 3001 | porta 3101 (Swagger em http://localhost:3101/api/docs) |
| Banco | `backend/prisma/dev.db` (o banco real) | `backend/prisma/desenvolvimento.db` (cópia do real) |
| Iniciar | `npm run producao` (na pasta `sig-bpm`) | `npm run dev` (na pasta `sig-bpm`) |
| Telas | Já compiladas: abrem em menos de 1 s | Compiladas ao abrir (Turbopack): a primeira vez demora alguns segundos |
| Cookie da sessão | `bpm_token` | `bpm_token_dev` (os dois ambientes não derrubam a sessão um do outro) |

> O nome `dev.db` do banco real é histórico. Trocar o nome fica para a migração ao servidor, quando o banco mudar de
> lugar de qualquer jeito.

### A base teste Exercícios (desativada)

**Desativada em 15/12/2026, pedido do Adão (os Exercícios foram levados ao desenvolvimento e à base teste no mesmo dia):** os servidores
3700/3701, o esquema `exercicios`, a cópia separada (a pasta `sig-bpm-exercicios`) e a branch `feature/exercicios` foram apagados. Na
cópia separada, as pastas `node_modules` eram ligações (junctions) para as da `sig-bpm`: desfaça as ligações (`cmd /c rmdir`) antes
de apagar a pasta, para não apagar as da `sig-bpm` junto.


Um teste separado (pedido do Adão, 14/12/2026), para construir os Exercícios dos Cadastros Gerais (SPEC.md, seção Exercícios dos Cadastros
Gerais) sem mexer no desenvolvimento, que outra sessão usava: http://localhost:3700 (backend 3701), o esquema `exercicios` do
`sig_bpm_dev` (a cópia da base teste de 14/12/2026) e o código numa cópia separada (a pasta `sig-bpm-exercicios`, ao lado da
`sig-bpm`, branch `feature/exercicios`, sem commits). Os comandos `npm run exercicios:construir` e `npm run exercicios` existem só
nessa cópia. Os Exercícios foram levados ao desenvolvimento e à base teste em 15/12/2026 (a migração `20261214180000_exercicios`
ensaiada antes nas cópias das duas bases). Para desativar: parar os servidores 3700/3701, apagar o esquema `exercicios`, a cópia
separada (a worktree, desfazendo antes as ligações do `node_modules`) e a branch.

## Configuração

O backend lê dois arquivos: primeiro o do ambiente (`.env.development` ou `.env.production`), depois o `.env` comum. O
que vem antes vale. **Sem `NODE_ENV`, o ambiente é o de desenvolvimento**, inclusive nos comandos do Prisma: um comando
esquecido cai na cópia, nunca no banco real.

| Arquivo | Conteúdo |
|---|---|
| `backend/.env` | Comum: `JWT_SECRET`, `JWT_EXPIRES_IN`, `ENABLE_AUDIT`, `UPLOAD_DIR`, `UPLOAD_MAX_MB`, TOTVS |
| `backend/.env.development` | `PORT=3101`, `DATABASE_URL=file:./prisma/desenvolvimento.db`, `CORS_ORIGIN=http://localhost:3100`, `ENABLE_SWAGGER=true` |
| `backend/.env.production` | `NODE_ENV=production`, `PORT=3001`, `DATABASE_URL=file:./prisma/dev.db`, `CORS_ORIGIN=http://localhost:3000`, `ENABLE_SWAGGER=false` |
| `frontend/.env.development.local` | `BACKEND_URL=http://localhost:3101` |
| `frontend/.env.production.local` | `BACKEND_URL=http://localhost:3001` |

Nenhum desses arquivos vai para o git. Os modelos estão em `backend/.env.example` e `frontend/.env.example`.

## Comandos (na pasta `sig-bpm`)

| Comando | O que faz |
|---|---|
| `npm run dev` | Inicia o desenvolvimento (3100/3101) |
| `npm run producao:construir` | Gera a versão de produção: o backend em `backend/dist` (cerca de 25 s) e o frontend em `frontend/.next` (cerca de 75 s) |
| `npm run producao` | Inicia a produção (3000/3001) a partir do que foi gerado |
| `npm run db:backup -- "C:/caminho/da/pasta"` | Back-up do banco de **produção** (uma cópia consistente, mesmo com a produção no ar) |
| `npm run db:copiar-producao` | Copia o banco de produção para o de desenvolvimento (pare o desenvolvimento antes) |
| `npm run db:migrar-producao` | Aplica as migrações no banco de **produção** (faça o back-up antes) |
| `npx prisma migrate deploy` (em `backend`) | Aplica as migrações no banco de **desenvolvimento** |

## A versão do SIG (desde 07/12/2026)

- **O número:** versionamento semântico, `MAIOR.MENOR.CORREÇÃO` (por exemplo, `1.8.0`):
  - **MENOR**, o segundo: sobe na publicação com novidades para os usuários (tela, aba, campo, cálculo novo ou mudado):
    `1.8.0` → `1.9.0`;
  - **CORREÇÃO**, o terceiro: sobe na publicação só de correções: `1.9.0` → `1.9.1`;
  - **MAIOR**, o primeiro: só numa reformulação, por decisão do Adão: `1.9.1` → `2.0.0`.
  - Os números da direita voltam a 0, e cada um é um contador, não uma casa decimal: depois de `1.9.0` vem `1.10.0`.
- **A 1.0.0** é a publicação de 26/11/2026, a troca para o GitHub (PR #3). As de antes não têm número.
- **Onde fica:** só no `versao.json`, na raiz do repositório. As telas o leem na compilação (`frontend/src/lib/versao.ts`)
  e o backend na subida (`backend/src/config/versao.ts`). Ele muda só no commit de cada publicação; quem desenvolve
  noutra branch não o altera.
- **Onde aparece:**
  - no pé do menu lateral (no desenvolvimento e no teste, com o nome do ambiente, porque o código deles tem também o que
    ainda não foi publicado);
  - no título de cada dia das Novidades (o campo `versao` dos registros de `frontend/src/lib/novidades.ts`);
  - no `/health` do backend (`versao`), na rota `/api/publicacao` das telas (`versao`, a das telas, e `versaoDoBackend`)
    e na linha de subida do log do backend.
- **A faixa da versão nova:** as telas abertas consultam a `/api/publicacao` a cada 60 s. Terminada uma publicação, quem
  estava com a página aberta vê “O SIG foi atualizado para a Versão …” com o botão Recarregar (com alterações não
  gravadas, o navegador pergunta antes de sair).

### Na publicação (PR de `develop` para `main`)

0. Antes de toda publicação (regra do Adão, 11/12/2026), um back-up completo e conferido da produção, mesmo com mais de
   uma publicação no mesmo dia. É o back-up lógico (`exportar-banco.mjs` pelo contêiner do backend), numa pasta nova em
   `Backups/` com a hora e a versão no nome: relido por inteiro, a contagem de cada tabela igual ao log, o sha256 e o
   LEIA-ME. Ele é um segundo back-up: o deploy continua fazendo o dele (abaixo, no item 5).
1. No commit da publicação: o `versao.json` com a versão nova (pela regra acima: novidades sobem o segundo número;
   só correções, o terceiro) e os registros das Novidades dela com `publicada` e `versao`.
2. O título do PR começa por “Versão X.Y.Z · …”. A tabela abaixo ganha a linha da versão.
3. Com o deploy verde no GitHub Actions, conferir a produção:
   `curl http://192.168.0.16:3020/api/publicacao` deve trazer `versao` e `versaoDoBackend` iguais à nova. Com a versão
   anterior, o deploy não trocou os contêineres (a produção segue na versão antiga, como no PR #12 de 02/12/2026).
4. Etiquetar o commit do merge na `main` (a lista das versões fica em
   https://github.com/desenvolvimento-bpm/sig-bpm/tags), com a data e a hora em que a versão entrou no ar:
   `GIT_COMMITTER_DATE="AAAA-MM-DD HH:MM:00 -0300" git tag -a vX.Y.Z <commit do merge> -m "Versão X.Y.Z" -m "<resumo>" -m "No ar em DD/MM/AAAA HH:MM (PR #N)."`
   e `git push origin vX.Y.Z`. A etiqueta não dispara o deploy: o workflow só acompanha os envios à `main`. As 1.0.0 a
   1.8.0 foram etiquetadas em 07/12/2026.
5. Para voltar a uma versão: a tag aponta o código dela, e o back-up do banco feito no deploy fica em
   `/root/dados/sig-bpm/dados/backups/` (o nome traz os 7 primeiros caracteres do commit).

### As versões publicadas

| Versão | No ar | PR | Merge na `main` | Tipo |
|---|---|---|---|---|
| 1.0.0 | 26/11/2026 15:47 | #3 | `5d7f9cc7` | A troca para o GitHub: Realizado por Obra nas APIs, Assessorias e Consultorias da DA no RN, custos de Serviços da referência |
| 1.1.0 | 27/11/2026 12:55 | #4 | `55acd9d4` | Novidades: Despesas e Extra-Operacional, Leben, Custos Operacionais, Configurações dos cenários |
| 1.1.1 | 30/11/2026 09:34 | #5 | `45fca561` | Correção: X-Forwarded-For só do IIS do TI (sig.bpm.interno) |
| 1.2.0 | 30/11/2026 09:50 | #6 | `20c45c09` | Novidades: frete pela expedição, cards com o nome atual, movimentações pelo ID |
| 1.3.0 | 30/11/2026 | #7 | `90940d61` | Novidades: referência e cálculo do frete pela expedição e pela demanda |
| 1.4.0 | 01/12/2026 15:41 | #9 | `ec8128a6` | Novidades: Resultados por Linha (departamentos de Serviços, receita de montagem) |
| 1.5.0 | 01/12/2026 17:26 | #10 | `acbae6fe` | Novidades: Ferramenta de Planejamento |
| 1.6.0 | 02/12/2026 14:05 | #11 | `4d51ab36` | Novidades: Regras de Rateio unificadas, Rateios sem Tarefa |
| 1.7.0 | 02/12/2026 17:57 | #13 | `c436499b` | Novidades: Tarefas por coluna, Extrato da Linha (traz também o PR #12, cujo deploy falhou) |
| 1.8.0 | 07/12/2026 10:32 | #14 | `0ae63b23` | Novidades: CS agrupado, sigla CP, rateios dos cenários, Exportar dos modais |
| 1.9.0 | 07/12/2026 16:11 | #15 | `b9f95034` | Novidades: versão do SIG, Realizado por Obra › Premissas, Cargos, depreciação nos centros dos analíticos, Centro de Custo dos investimentos |
| 1.10.0 | 07/12/2026 17:47 | #16 | `51aee93d` | Novidades: aba Linhas dos Resultados dos analíticos (Composição do Valor, comparativo), Departamento em todas as unidades dos investimentos |
| 1.11.0 | 08/12/2026 15:20 | #17 | `6870d900` | Novidades: Reformulação dos Indicadores (cinco tipos), Comparativos de Resultados, Depreciação em DL, DT e DC, meses no rodapé dos extratos |
| 1.12.0 | 08/12/2026 18:11 | #18 | `39dbb84d` | Novidades: Reclassificações em Contábil (Centro de Custo Reclassificado), Configurar dos Comparativos, comparações das abas Departamentos, Centros de Custo e Linhas, só cenários congelados nas listas |
| 1.13.0 | 08/12/2026 19:17 | #19 | `fa07e8c5` | Novidades: Matrícula e Reposição na Gestão de Colaboradores, Média de Referência que segue os centros de custo nos analíticos |
| 1.13.1 | 09/12/2026 09:17 | #20 | `7f50c4a9` | Correção: a mão de obra das médias vai junto quando os grupos de centros se juntam (cenários analíticos) |
| 1.14.0 | 09/12/2026 11:56 | #21 | `3c460c43` | Novidades: o Tipo de Movimentação (Admissão ou Demissão) no cadastro das Movimentações; sem a Reposição no modal das Movimentações do Quadro de Lotação, com a Origem e a Data de Admissão só na Demissão |
| 1.15.0 | 09/12/2026 14:15 | #22 | `efff4272` | Novidades: o tempo de empresa dos desligados; o Painel de Bordo da Gestão de Colaboradores com a aba Operação, só os indicadores ativos nos Resultados e o Filtrar Resultados; os modais dos indicadores e dos filtros sem os textos explicativos |
| 1.16.0 | 10/12/2026 12:26 | #23 | `deba4eb5` | Novidades: a Atualização nas Movimentações e a matrícula que traz o centro, o tipo e o cargo do Quadro de Lotação vigente; as linhas por percentual (Outros e Estacas) nas Premissas dos analíticos; o Tipo de Verificação das Contas de Resultado; as divisas internas mais escuras nas tabelas da DRE |
| 1.17.0 | 11/12/2026 10:35 | #24 | `bf6ef697` | Novidades: o modal Redistribuição de Gastos com um ou mais departamentos e unidades, as Contas da DRE e os Fornecedores em tabelas e a lupa dos fornecedores (Cadastros Gerais e cenários analíticos); as Classificações pelo Tipo de Movimentação. No Docs, a regra do back-up da produção antes de toda publicação |
| 1.18.0 | 13/12/2026 08:38 | #25 | `b68a622e` | Novidades: as Premissas dos analíticos com uma tabela por linha e todas as abas na largura da tela; as listas dos centros e das linhas na lupa antes do nome; o Voltar ao Topo; o arraste com espera nos slides e o clique na borda sem efeito; o Apenas Acumulado das Tabelas; a Referência dos Painéis e Apresentações (Realizado ou Cenários); a Jornada por colaborador; as Reclassificações por Item. 3 migrações (20261211160000_referencia_dos_paineis, 20261212210000_reclassificacao_por_item, 20261212220000_jornada_por_colaborador) |
| 1.19.0 | 13/12/2026 11:27 | #26 | `1264a8bd` | Novidades: a Composição do Valor dos Resultados dos analíticos em seções (Alocações Diretas, uma Alocações Indiretas por rateio e o Ajuste à DRE Gravada), com o botão Regras de Rateio, os meses e o Exportar no rodapé, em todas as abas (Consolidado, unidades, Departamentos, Centros de Custo e Linhas); a correção das linhas do CS na aba Linhas. Sem migração |
| 1.20.0 | 14/12/2026 11:58 | #27 | `5db590cb` | Novidades: a Criar Reclassificação das Validações das Contestações de Gastos e a aba Reclassificações por Contestação (Cadastros Gerais › Contábil), aplicada na classificação das competências da vigência; o Voltar ao Topo no centro do alto, abaixo da parte fixa; os Créditos e Estornos das contas das Reclassificações por Item divididos entre a origem e o destino (a aba Impostos e o Realizado por Obra); os textos da aba Contestações dos Lançamentos. 1 migração (20261214120000_reclassificacao_por_contestacao) |
| 1.21.0 | 14/12/2026 17:05 | #28 | `9d9f4923` | Novidades: os Gráficos dos Relatórios Executivos e dos Painéis de Bordo (Barras, Área c/ Linhas, Radar, Pizza/Rosca e Atingimento, com os Dados do SIG ou uma Tabela, e o Colar como Gráfico de uma tabela do Excel); os sete indicadores do Cálculo do Sistema em fórmulas, com os mesmos valores, e sem o aviso de reordenar das tabelas dos cadastros; o Tipo de Verificação Por Unidade das Contas de Resultado (e a pendência <UNI.!> Unidade na Classificação), com o Total renomeado para Departamento e Atribuição; o Valor Recalculado em cinza e a máscara #.##0,00 no Editar Valor dos cenários; os exercícios dos cenários desde 2024. 3 migrações (20261214150000_verificacao_por_unidade, 20261214160000_atingimentos_por_formula, 20261214170000_calculos_do_sistema_por_formula) |
| 1.22.0 | 15/12/2026 12:45 | #29 | `f8715e0c` | Novidades: os Exercícios dos Cadastros Gerais (a tela Exercícios, cada ano com a sua cópia dos cadastros, os atuais no Exercício 2026; as Regras de Rateio sem vigência; o exercício de cada cenário, com o Trocar; a Gestão de Colaboradores pelo exercício da competência); o Editar das movimentações do Quadro de Lotação; o Processar com a competência aberta e a coluna Processamento nas Validações das Contestações de Gastos; o "(Opcional)" com a inicial maiúscula nos rótulos. 1 migração (20261214180000_exercicios). Fora: a importação pelo TOTVS RM (o tipo ESTOQUE e a migração 20261215100000 ficam para quando o Adão liberar) |
| 1.23.0 | 15/12/2026 20:37 | #30 | `77e5365f` | Novidades: na Classificação do Fechamento Mensal, o ícone da Reclassificação na coluna Conta (o modal com a conta original e a nova) e, na aba Pendências, a coluna Ações com o Criar Reclassificação (o modal Nova Reclassificação por Conta com o centro e a conta do lançamento; Editar Reclassificação quando a regra já existe); na aba Cenário das Configurações dos cenários, as opções abaixo da Descrição na largura toda; a faixa da publicação só nas publicações (não mais com o backend ocupado lendo um arquivo grande). Sem migração. Fora: a importação pelo TOTVS RM e a aba Estornos de Créditos (até o Adão liberar) |
| 1.24.0 | 16/12/2026 10:15 | #31 | `66a596ea` | Novidades: a Fase 2 do SIG — a Origem dos Dados TOTVS RM no Importar Dados (o ex-Importar Arquivo) e no Importar da linha do Cubo Contábil, das Requisições, das Notas Fiscais, das Devoluções e das Saídas (o retrato da busca guardado como o arquivo); a aba TOTVS RM da Central de Conectividade › Externo; o Consultar RM dos Centros de Custo e das Contas de Resultado; o balancete com o nome Cubo Contábil em todas as telas. Sem migração. Fora: o Saldo do Estoque pelo RM (o valor ESTOQUE e a migração 20261215100000, até o Adão validar a tela) e a aba Estornos de Créditos (a migração 20261215140000). Produção sem as credenciais do RM no .env (com o TI): a origem TOTVS RM não aparece e o Consultar RM avisa que não consultou |
| 1.25.0 | 16/12/2026 23:15 | #32 | `53b913d8` | Novidades: as Divergências logo depois da Classificação, sem a faixa amarela das divergências abertas, e a etapa Conferência fora; os Resultados do mês sem a aba Obras e sem o aviso da gravação das Linhas; as lupas da Conta e do Centro de Custo, o Valor e as colunas de texto dos Lançamentos Manuais (e das Contestações); as imagens da Capa e do Encerramento no Novo Relatório dos Relatórios Executivos; o Saldo do Estoque pelo TOTVS RM nas Importações e na aba Estoque das Prévias; as linhas recusadas do Cubo Contábil que agora entram (a prévia, o Apurar e o Fechar avisam); o Apurar logo depois da importação (a apuração espera as importações do mês; a classificação de uma competência uma de cada vez); a aba Estornos de Impostos das Listas (os créditos de ICMS, PIS e COFINS do TOTVS RM; sem o RM no servidor, os Créditos de Impostos seguem pela importação). 4 migrações (20261215100000_saldo_do_estoque_do_rm, 20261216150000_estornos_de_impostos, 20261216180000_sem_a_conferencia, 20261216190000_sem_a_aba_obras); a tabela conferencias_planilha fica |
| 1.26.0 | 17/12/2026 09:26 | #33 | `82d0615c` | Novidades: as duas casas decimais de Projetos, Produção (Volume), Expedição e Montagem nas Listas; na Metodologia dos indicadores, a DRE (Unidades), a DRE (Linhas) e a DRE (Centros de Custo) (com os agrupadores S/ Centro de Custo), o montador sem a busca (o tipo e o subtipo lado a lado) e a legenda Departamento Diferente. no arrastar; o modal da Conta de Resultado sem as explicações e sem a Atribuição; o Tema, a Acessibilidade e o Zoom como listas no menu do usuário; o menu lateral sempre recolhido, aberto por cima da tela; os textos das tabelas quebrando a linha, sem reticências. Sem migração |
| 1.27.0 | 17/12/2026 11:45 | #34 | `b246fe84` | Novidades: no montador das fórmulas dos indicadores (Cadastros Gerais / Analítico), as linhas CS (o CSM e o CSC somados, como nos DREs) no lugar das do CSM e do CSC; as fórmulas gravadas passam às linhas do CS (13 indicadores de Montagem e de Complementares mudam de valor; a lista no PENDENCIAS.md). 1 migração (20261217100000_indicadores_com_o_cs, só dados) |
| 1.28.0 | 17/12/2026 14:11 | #35 | `09320997` | Novidades: as larguras das colunas guardadas (o arraste da divisa entre os rótulos) valem na proporção da tabela, em todas as telas: num monitor de outra resolução, as colunas com rótulo crescem ou diminuem juntas (antes, a sobra ia toda para a última coluna). Sem migração |
| 1.29.0 | 17/12/2026 15:12 | #36 | `d6c753c7` | Novidades: no montador das fórmulas dos indicadores, a sigla da atribuição nas linhas do CP e do CS (CP › MOD › Remunerações CLT); as unidades de medida R$/kg e kg; o modal de edição dos cadastros lê o registro do banco a cada abertura (a Ordem depois do arraste). Sem migração |
| 1.30.0 | 17/12/2026 16:41 | #37 | `df09e535` | Novidades: um indicador usado por metas de cenários se exclui (as metas saem dos cenários do exercício junto, também dos congelados; o aviso no modal de confirmação); a exclusão dos cadastros no modal de confirmação padrão; as abas dos Painéis de Bordo com a Operação antes da Performance; o alto do menu lateral sem a linha cinza e com o separador no menu recolhido. Sem migração; a origem Plannix (dev) ficou de fora |
| 1.31.0 | 17/12/2026 22:14 | #38 | `8b19ebd9` | Novidades: as colunas do cenário comparado com o exercício dele (FORECAST TOTAL/26 numa tabela de 2027), nos Resultados Empresariais e nas tabelas dos Relatórios Executivos e dos Painéis e Apresentações; as abas de Cadastros Gerais / Analítico com a Operação antes da Performance. Sem migração; a origem Plannix e a aba Produtos (dev) ficaram de fora |
| 1.32.0 | 21/12/2026 18:40 | #39 | `93ed9066` | Novidades: o Novo Cabeçalho (a barra do topo numa linha só em todas as telas: o caminho com o processo, a tela e a aba, as etiquetas à direita, o botão Ações com a lista dos botões; as barras das tabelas só com ícones; as legendas dos Painéis à direita dos grupos; o carrossel dos slides e o Zoom nos Relatórios Executivos e nos Painéis; as referências dos cenários numa tabela na aba Cenário, até duas nos sintéticos, com as rotas novas da referência) e o Painel de Bordo do Realizado por Obra só com o Acumulado, com a receita líquida por natureza nos Resultados da obra. Sem migração. Ficaram de fora: as automações da 3600, a origem Plannix com Produtos e Tarefas, os Acompanhamentos da Operação e dos Gastos e as Fichas Técnicas. |
| 1.33.0 | 21/12/2026 20:03 | #40 | `521e4e18` | Novidades: as automações das mudanças da DRE (arrastar e reagrupar a Estrutura da DRE, a Metodologia, as Pendências das mudanças de atribuição, a chave de rateio Logística, a Conferência dos Departamentos, os cenários pelo Grupo da linha, o CPV com todas as contas da soma), a origem Plannix com os cadastros Produtos e Tarefas, as Divergências sem classificação, os processos Acompanhamento da Operação e Acompanhamento dos Gastos e a aba Fichas Técnicas do Realizado por Obra. 16 migrações (simuladas numa cópia da produção: a regra Logística vazia, a Conferência igual à lista fixa, 43 produtos, as leituras das telas novas nos perfis, a carga do Comercial). |
| 1.34.0 | 29/12/2026 (no merge) | (PR) | (no merge) | Novidades: os endereços das telas pelos nomes atuais dos processos, das telas e das abas (as pastas de frontend/src/app movidas junto, os endereços antigos com redirecionamento 308, a aba aberta em ?aba=; ver Docs/PASTAS-DAS-TELAS.md), as explicações das telas em balões e o Sobre Esta Tela em etapas, o processo Cenários e Projeções (os dois tipos numa lista, o Tipo no Novo Cenário), o processo Apresentações de Resultados (os Relatórios Executivos convertidos em apresentações ao subir o servidor; Finalizar por slide), a aba Receitas por Obra nos Resultados, a aba Linhas da DRE e a Jornada no calendário dos analíticos e as metas diárias pela Jornada no Acompanhamento da Operação. 4 migrações e a conversão dos 3 Relatórios Executivos (simuladas numa cópia da produção: 3 apresentações novas, 24 editores convidados, 15 permissões nos perfis). |

## Publicar uma alteração (desde 20/10/2026)

Só com a autorização do Adão (“publique”); cada autorização vale para uma publicação.

1. Desenvolver e conferir em http://localhost:3100, com a cópia do banco. Com migração nova, aplicar primeiro no
   desenvolvimento (`npx prisma migrate deploy`, em `backend`) e conferir.
2. Etiquetar o commit (`git tag publicado-AAAA-MM-DD-…`) e enviar: `git push origin "<tag>^{commit}:refs/heads/master"` e
   `git push origin <tag>` (repositório https://github.com/desenvolvimento-bpm/sig-bpm; até 06/11/2026, github.com/AdaoBPM/sig-bpm, que redireciona). **Enviar à `master` já é publicar.**
3. Acompanhar o deploy no servidor (a cada 2 minutos o timer confere a `master`; ele faz o back-up do banco, aplica as
   migrações e troca os containers): `ssh srv-docker "cd /root/dados/sig-bpm && tail -20 deploy.log && docker compose ps"`.
4. Com script de dados: seguir as regras do servidor (simular sem `--gravar` e mostrar ao Adão, aprovação, conferir que
   não há deploy em andamento, back-up em `dados/backups/`, gravar e conferir) — em
   [SERVIDOR-DA-EMPRESA.md](./SERVIDOR-DA-EMPRESA.md), onde a alteração também fica registrada.
5. Conferir a produção em http://192.168.0.16:3010 e anotar a publicação nas NOTAS-MIGRACAO.

Nunca usar `npm run producao`, `db:migrar-producao` nem `db:backup` do notebook para publicar: eles atuam na base antiga
do notebook, não na produção.

## Migração para o servidor da empresa (feita pelo TI em 19–20/10/2026; histórico)

A produção foi separada já pensando no servidor, para que os usuários a usem com o notebook desligado. O que será preciso
lá:

- **Node.js 24** e a pasta do projeto (o repositório, sem `node_modules`; `npm install` na pasta `sig-bpm` instala e gera o
  cliente do Prisma).
- **Os arquivos de configuração** de produção (`backend/.env`, `backend/.env.production`,
  `frontend/.env.production.local`), com:
  - `DATABASE_URL` apontando para o banco no servidor;
  - `UPLOAD_DIR` para a pasta dos arquivos importados, copiada do notebook (`backend/uploads`): o banco guarda o hash de cada
    arquivo importado, e o arquivo fica nessa pasta;
  - um `JWT_SECRET` novo, com pelo menos 32 caracteres (a produção recusa um segredo fraco).
- **O banco:** copiar o banco real com `npm run db:backup` e levá-lo ao servidor. A troca para PostgreSQL é opcional e
  está descrita em `backend/prisma/PORTABILIDADE.md`.
- **Gerar e iniciar:** `npm run producao:construir` e `npm run producao`, como um serviço que inicie com o servidor (por
  exemplo, PM2 ou um serviço do Windows) e que reinicie se cair.
- **Rede:** liberar a porta 3000 no firewall do servidor. A porta 3001 (o backend) não precisa ficar aberta para a
  rede: o frontend fala com o backend no próprio servidor.
- **https (recomendado):** com um certificado (direto ou por um proxy, como IIS ou nginx, que envie
  `X-Forwarded-Proto: https`), o cookie da sessão passa a ser "seguro" sozinho. Por http na rede interna, também
  funciona.
- **Back-up periódico** do banco no servidor (`npm run db:backup`, agendado).
