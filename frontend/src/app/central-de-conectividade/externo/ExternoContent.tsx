"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Copy, FlaskConical, KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Button } from "@/components/ui/button";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { BotaoCopiar, Secao } from "./pecas";
import { TotvsRm } from "./TotvsRm";
import { Plannix } from "./Plannix";
import { botaoPrimario, classeSelect, Erro } from "@/app/cenarios/components/CenarioDialog";

import {
  ABAS_DA_FERRAMENTA,
  copiarTexto,
  externoService,
  MESES_DA_FERRAMENTA,
  type AbaDaFerramenta,
  type PremissasDaFerramenta,
  type SimulacaoDaFerramenta,
  type SituacaoDaFerramenta,
} from "../services/conectividadeService";

/** As abas da tela (27/11/2026): um sistema de fora por aba, cada uma com a sua permissão (desde 14/12/2026, também o TOTVS RM; desde 17/12/2026, o Plannix). */
const ABAS = [
  { chave: "planejamento", rotulo: "Ferramenta de Planejamento", permissao: "conectividade_externo.planejamento:ler" },
  { chave: "totvs_rm", rotulo: "TOTVS RM", permissao: "conectividade_externo.totvs_rm:ler" },
  { chave: "plannix", rotulo: "Plannix", permissao: "conectividade_externo.plannix:ler" },
] as const;
type ChaveDaAba = (typeof ABAS)[number]["chave"];

const quando = (x: string | null | undefined) => (x ? new Date(x).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
const numero = (v: unknown) => (typeof v === "number" ? v.toLocaleString("pt-BR", { maximumFractionDigits: 4 }) : v === null || v === undefined ? "" : String(v));

/**
 * A tela Externo (27/11/2026, pedido do Adão), na Central de Conectividade, logo depois de Acessos: os sistemas de fora que o
 * SIG lê. Na aba Ferramenta de Planejamento, a API do Resultado Vendido dela — as informações gerais (o endereço e a situação),
 * as APIs com os botões de teste e o código das chamadas —, com a chave de API do SIG, que fica no .env do servidor (regras do
 * TI, 30/11/2026). O botão Do Planejamento do Importar Valores (Cenários Analíticos / Premissas) usa essa API.
 */
export function ExternoContent() {
  useRegistrarAcessoTela("/central-de-conectividade/externo");
  const { hasPermission } = usePermissions();
  const abas = ABAS.filter((a) => hasPermission(a.permissao));
  const [aba, setAba] = useAbaLembrada<ChaveDaAba>("aba", abas[0]?.chave ?? "planejamento", abas.map((a) => a.chave));
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Externo"
        sobre={
          <>
            <p>
              Na Central de Conectividade, da Controladoria, os sistemas de fora que o SIG lê pelas APIs deles (a tela APIs é o contrário: o SIG abrindo os
              seus dados a outros aplicativos). Cada sistema tem uma aba, com as informações gerais, as APIs, os botões de teste e o código das chamadas.
            </p>
            <p>
              Ferramenta de Planejamento: o Painel de Bordo Planejamento, do Planejamento. O SIG lê dela a API do Resultado Vendido — a lista das simulações e as
              premissas do SIG de cada uma (as abas Matriz, Filial, Serviços e Indicadores Manuais, o mesmo conteúdo do botão “Exportar Premissas (SIG)” da tela
              Resultado Vendido, linha por linha e mês a mês). Em Cenários Analíticos / Premissas, o botão Do Planejamento do Importar Valores leva essas
              premissas à lista dos arquivos a importar.
              Os números são os de quando a simulação foi salva na Ferramenta; ela não manda o realizado do ano anterior nem as justificativas.
            </p>
            <p>
              Pelas regras do TI da BPM, só o servidor do SIG chama a rota pública da API da Ferramenta (/api/v1, no endereço oficial, em HTTPS com
              certificado válido e só da rede interna; o SIG confere o certificado e não segue redirecionamentos), com a chave de API da conta de serviço do
              SIG, que fica só no servidor: ninguém digita aqui um login da Ferramenta, e a tela só diz se a chave está configurada. Toda chamada leva a
              origem (X-Origem): “teste” fora da produção e “sig” na produção, para o registro de uso da Ferramenta.
            </p>
            <p>
              TOTVS RM: o ERP da BPM. O SIG lê dele, pelas sentenças SQL cadastradas no RM, os dados do mês da origem TOTVS RM das importações do
              Fechamento Mensal (Cubo Contábil, Requisições, Notas Fiscais, Devoluções e Saídas) e, quando ligadas, as sincronizações dos cadastros do TI.
              O endereço, o usuário e a senha da integração ficam só no .env do servidor, como a chave da Ferramenta: a tela mostra o endereço e o usuário,
              diz se a senha está configurada (nunca a mostra) e lista as sentenças que o SIG usa.
            </p>
            <p>
              Plannix: o sistema da produção da BPM. O SIG lê dele, pela API, os Projetos, a Produção, a Expedição e a Montagem do mês da origem Plannix
              das importações do Fechamento Mensal, peça a peça, pelas regras da planilha LISTAS REALIZADO (OPERAÇÃO) e com a linha de cada produto do
              cadastro Produtos (Cadastros Gerais › Controladoria). A chave de API da BPM fica só no
              .env do servidor: a tela mostra o endereço, diz se a chave está configurada (nunca a mostra) e lista as rotas que o SIG usa.
            </p>
          </>
        }
        comoUsar={
          <ul>
            <li>
              Informações Gerais: no destaque, o endereço da API da Ferramenta, se a chave de API está configurada no servidor do SIG (Sim ou Não; a chave
              nunca aparece) e a origem das chamadas. “Testar Chave” chama a lista das simulações com a chave e mostra o resultado (quantas simulações, em
              quanto tempo) ou o motivo da recusa: a chave inválida, revogada ou vencida (avise o administrador do Planejamento ou o TI), o servidor fora da
              rede interna, a conta de serviço sem a leitura do Resultado Vendido, o limite de chamadas ou a Ferramenta fora do ar. Abaixo, a lista
              Sistema, API, Chave de API, Permissão na Ferramenta, Os Números e Uso no SIG.
            </li>
            <li>
              APIs: um cartão por API (as Simulações do Resultado Vendido, Uma Simulação e as Premissas do SIG de uma Simulação), com o código (copie com o
              botão), o método e o endereço, o que ela traz, onde o SIG a usa e os parâmetros (o asterisco marca os obrigatórios). “Testar” chama a API com a
              chave e mostra a situação (Atendido ou o motivo da recusa) e o resultado: a tabela das simulações; o JSON de uma simulação; nas premissas, a
              simulação, o ano (os que ela tem) e a aba, e a tabela das linhas (a identificação, a Variação Máxima e os doze meses). A leitura das premissas
              fica na Auditoria em seu nome (Leitura em sistema externo), com a simulação, o ano e o calculadoEm.
            </li>
            <li>
              As chamadas que falham de passagem se repetem sozinhas: a Ferramenta fora do ar ou lenta, até 3 tentativas (15 segundos cada, até 45 segundos
              no total); o limite de chamadas (60 por minuto), depois da espera que ela pede, até 2 vezes. A chave recusada não se repete.
            </li>
            <li>Código: as chamadas em curl, para usar a API fora do SIG, com o botão de copiar (com a chave de API de quem as usar, nunca a do SIG).</li>
            <li>
              Aba TOTVS RM: em Informações Gerais, os endereços (wsConsultaSQL e wsDataServer), o usuário, se a senha está configurada no servidor (Sim
              ou Não; a senha nunca aparece), a coligada e o sistema padrão. “Testar Conexão” roda uma sentença leve (as devoluções de hoje, BPM.CONTR.005)
              e mostra em quanto tempo o RM atendeu e quantas linhas vieram, ou o motivo da recusa (o usuário ou a senha recusados, sem licença livre, o
              RM fora do ar). Abaixo, as sentenças das importações do Fechamento Mensal (com o sistema, a coligada da chave, os parâmetros e quantas
              consultas por mês: o Cubo Contábil, uma por dia), as das sincronizações dos cadastros (ligadas ou não neste servidor) e o código da chamada em
              curl. A aba pede a permissão Externo › TOTVS RM (Central de Conectividade, na tela Perfis).
            </li>
            <li>
              Aba Plannix: em Informações Gerais, o endereço da API e se a chave está configurada no servidor (Sim ou Não; a chave nunca aparece).
              “Testar Chave” confere a chave no Plannix (uma chamada que não entra no limite das consultas) e mostra em quanto tempo ele atendeu e até
              quando a chave vale, ou o motivo da recusa (a chave ausente ou recusada, o Plannix fora do ar). Abaixo, a lista Sistema, Chave de API,
              Limite, Peças e Uso no SIG, as rotas das importações (com os parâmetros e o que entra de cada uma) e o código da chamada em curl. A aba pede
              a permissão Externo › Plannix (Central de Conectividade, na tela Perfis).
            </li>
            <li>
              Para usar a aba e o botão Do Planejamento do Importar Valores (Cenários Analíticos / Premissas), o perfil precisa da permissão Externo ›
              Ferramenta de Planejamento (Central de Conectividade, na tela Perfis); o Do Planejamento pede também Editar numa das abas Matriz, Filial,
              Serviços ou Indicadores Manuais dos Cenários Analíticos.
            </li>
          </ul>
        }
      />
      <Abas rotulo="Abas de Externo" ativa={aba} onMudar={(a) => setAba(a as ChaveDaAba)} abas={abas.map(({ chave, rotulo }) => ({ chave, rotulo }))} />
      {aba === "planejamento" && hasPermission(ABAS[0].permissao) ? <FerramentaDePlanejamento /> : null}
      {aba === "totvs_rm" && hasPermission(ABAS[1].permissao) ? <TotvsRm /> : null}
      {aba === "plannix" && hasPermission(ABAS[2].permissao) ? <Plannix /> : null}
    </div>
  );
}

const CHAVE_DA_SITUACAO = ["conectividade", "externo", "situacao"];

/** A aba Ferramenta de Planejamento: as Informações Gerais, as APIs e o Código. */
function FerramentaDePlanejamento() {
  const situacao = useQuery({ queryKey: CHAVE_DA_SITUACAO, queryFn: externoService.situacao });
  const s = situacao.data;
  if (situacao.isError) return <Erro erro={mensagemDeErro(situacao.error, "Erro ao carregar a situação da Ferramenta de Planejamento.")} />;
  if (!s) return <div className="h-96 animate-pulse rounded-sm bg-gray-100" />;
  return (
    <div className="space-y-4">
      <InformacoesGerais s={s} />
      <ApisDaFerramenta s={s} />
      <CodigoDaFerramenta endereco={s.endereco} />
    </div>
  );
}

function InformacoesGerais({ s }: { s: SituacaoDaFerramenta }) {
  // O Testar Chave (TI, 30/11/2026): um GET na lista das simulações, com a chave.
  const teste = useMutation({ mutationFn: externoService.testarChave });
  const Icone = s.configurada ? ShieldCheck : ShieldAlert;
  const t = teste.data;
  return (
    <Secao titulo="Informações Gerais">
      <div className="flex flex-wrap items-start gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
        <Icone className="mt-0.5 size-5 shrink-0 text-gray-700" />
        <div className="min-w-0 flex-1 space-y-1">
          <p>
            A API da Ferramenta de Planejamento fica em <span className="font-mono">{s.endereco}</span>.
          </p>
          <p>
            <strong className="font-semibold text-gray-900">Chave Configurada:</strong> {s.configurada ? "Sim" : "Não"}
            {!s.configurada ? " (a variável PLANEJAMENTO_API_KEY, no .env do backend: o TI configura; até lá, as APIs e o Do Planejamento do Importar Valores respondem que falta a configuração)" : ""}
            .
          </p>
          <p>
            <strong className="font-semibold text-gray-900">Origem das Chamadas:</strong> {s.origem}
          </p>
        </div>
        <Button type="button" variant="outline" className="rounded-sm" disabled={teste.isPending} onClick={() => teste.mutate()}>
          <KeyRound className="size-4" />
          {teste.isPending ? "Testando…" : "Testar Chave"}
        </Button>
      </div>
      {t ? (
        <p className="text-sm text-gray-700">
          <strong className="font-semibold text-gray-900">Atendido</strong> em {t.meta.ms.toLocaleString("pt-BR")} ms: a chave vale, e a Ferramenta listou{" "}
          {t.data.simulacoes} {plural(t.data.simulacoes, "simulação", "simulações")}.
        </p>
      ) : null}
      <Erro erro={teste.isError ? mensagemDeErro(teste.error, "Não foi possível testar a chave.") : null} />
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        {(
          [
            ["Sistema", "Ferramenta de Planejamento (Painel de Bordo Planejamento), do Planejamento."],
            ["API", "Resultado Vendido, versão 1, pela rota pública /api/v1, em HTTPS com certificado válido e só da rede interna: só leitura, em JSON ({ data } ou, no erro, { error, code })."],
            [
              "Chave de API",
              "A chave da conta de serviço do SIG na Ferramenta, gerada pelo administrador do Planejamento (vale um ano; ele a revoga a qualquer momento). Fica só no .env do servidor do SIG (nunca no banco, nas telas, no git ou no log) e vai em toda chamada. Recusada (inválida, revogada ou vencida), as chamadas param com o aviso para o administrador; a troca muda só a variável PLANEJAMENTO_API_KEY.",
            ],
            ["Permissão na Ferramenta", "A leitura do Resultado Vendido, dada à conta de serviço do SIG pelo Planejamento; sem ela, a Ferramenta recusa as consultas."],
            [
              "Os Números",
              "Os de quando a simulação foi salva na Ferramenta (calculadoEm). Só as simulações salvas depois da API têm as premissas, e só dos anos com os doze meses; sem o realizado do ano anterior e sem as justificativas.",
            ],
            [
              "Uso no SIG",
              "Cenários Analíticos / Premissas, Importar Valores, botão Do Planejamento (as abas Matriz, Filial, Serviços e Indicadores Manuais): a Ferramenta é consultada só no clique. Cada leitura e cada importação ficam na Auditoria em nome de quem as fez.",
            ],
          ] as const
        ).map(([titulo, d]) => (
          <div key={titulo} className="contents">
            <dt className="font-semibold text-gray-800">{titulo}</dt>
            <dd className="text-gray-700">{d}</dd>
          </div>
        ))}
      </dl>
    </Secao>
  );
}

type Parametro = { nome: string; exemplo: string; descricao: string; obrigatorio: boolean };
type ApiDaFerramenta = { codigo: string; nome: string; metodo: "GET" | "POST"; caminho: string; descricao: string; uso: string; parametros: Parametro[] };
const APIS: ApiDaFerramenta[] = [
  {
    codigo: "rv-simulacoes",
    nome: "Simulações do Resultado Vendido",
    metodo: "GET",
    caminho: "/resultado-vendido/simulacoes",
    descricao: "As simulações salvas, da mais recente para a mais antiga, com o resumo e os anos que têm as premissas do SIG.",
    uso: "A lista das simulações do Do Planejamento (Importar Valores), lida a cada clique no botão.",
    parametros: [],
  },
  {
    codigo: "rv-simulacao",
    nome: "Uma Simulação",
    metodo: "GET",
    caminho: "/resultado-vendido/simulacoes/{id}",
    descricao: "Os dados de uma simulação, como na lista.",
    uso: "O Do Planejamento do Importar Valores (o atualizadoEm da pré-visualização e, no Gravar, a conferência de que a simulação não foi salva de novo).",
    parametros: [{ nome: "id", exemplo: "a1b2c3d4-…", descricao: "O id da simulação (a lista traz).", obrigatorio: true }],
  },
  {
    codigo: "rv-premissas-sig",
    nome: "Premissas do SIG de uma Simulação",
    metodo: "GET",
    caminho: "/resultado-vendido/simulacoes/{id}/premissas-sig",
    descricao:
      "As premissas do SIG de um ano, como o “Exportar Premissas (SIG)” da Ferramenta (Matriz, Filial, Serviços e Indicadores Manuais): a identificação de cada linha (venda, seção, linha, premissa e und.; nos indicadores, grupo, indicador e und.), a variação máxima e os doze meses.",
    uso: "O Do Planejamento do Importar Valores (as quatro abas, no ano do cenário; de novo no Gravar, para conferir cada valor).",
    parametros: [
      { nome: "id", exemplo: "a1b2c3d4-…", descricao: "O id da simulação.", obrigatorio: true },
      { nome: "ano", exemplo: "2027", descricao: "Um dos anos da simulação (o campo anos da lista).", obrigatorio: true },
      { nome: "aba", exemplo: "matriz", descricao: "Só uma aba (matriz, filial, servicos ou indicadores); sem ela, as quatro.", obrigatorio: false },
    ],
  },
];

/** Os cartões das APIs, cada um com o teste dele. */
function ApisDaFerramenta({ s }: { s: SituacaoDaFerramenta }) {
  return (
    <Secao titulo="APIs">
      <div className="space-y-4">
        {APIS.map((a) => (
          <CartaoDaApi key={a.codigo} a={a} configurada={s.configurada} endereco={s.endereco} />
        ))}
      </div>
    </Secao>
  );
}

function CartaoDaApi({ a, configurada, endereco }: { a: ApiDaFerramenta; configurada: boolean; endereco: string }) {
  const [testando, setTestando] = useState(false);
  return (
    <article className="flex flex-col gap-3 rounded-sm border border-gray-200 bg-white p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-gray-900">{a.nome}</h3>
          <p className="mt-1 flex items-center gap-1">
            <code className="rounded-sm bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-900">{a.codigo}</code>
            <BotaoCopiar texto={a.codigo} rotulo={`o código ${a.codigo}`} />
          </p>
        </div>
        <p className="flex items-center gap-1 font-mono text-xs text-gray-700">
          <span className="rounded-sm border border-gray-300 px-1.5 py-0.5 font-semibold">{a.metodo}</span>
          <span className="break-all">
            {endereco}
            {a.caminho}
          </span>
          <BotaoCopiar texto={`${endereco}${a.caminho}`} rotulo={`o endereço de ${a.nome}`} />
        </p>
      </header>
      <p className="text-sm text-gray-700">{a.descricao}</p>
      <p className="text-xs text-gray-600">
        <strong className="font-semibold text-gray-800">No SIG:</strong> {a.uso}
      </p>
      {a.parametros.length ? (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-gray-200 text-left text-gray-600">
              <th className="py-1 pr-2 font-semibold">Parâmetro</th>
              <th className="py-1 pr-2 font-semibold">Exemplo</th>
              <th className="py-1 font-semibold">O Que É</th>
            </tr>
          </thead>
          <tbody>
            {a.parametros.map((p) => (
              <tr key={p.nome} className="border-b border-gray-100 align-top last:border-b-0">
                <td className="py-1 pr-2 font-mono whitespace-nowrap text-gray-900">
                  {p.nome}
                  {p.obrigatorio ? <span className="text-red-700" title="Obrigatório"> *</span> : null}
                </td>
                <td className="py-1 pr-2 font-mono whitespace-nowrap text-gray-700">{p.exemplo}</td>
                <td className="py-1 text-gray-700">{p.descricao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div className="mt-auto flex items-center justify-end gap-2 pt-1">
        {!configurada ? <span className="text-xs text-gray-500">Sem a chave de API no servidor, o teste mostra a falta da configuração.</span> : null}
        <Button type="button" className={botaoPrimario} onClick={() => setTestando((x) => !x)}>
          <FlaskConical className="size-4" />
          {testando ? "Fechar Teste" : "Testar"}
        </Button>
      </div>
      {testando ? a.codigo === "rv-simulacoes" ? <TesteDasSimulacoes /> : a.codigo === "rv-simulacao" ? <TesteDeUmaSimulacao /> : <TesteDasPremissas /> : null}
    </article>
  );
}

/** A linha da situação do teste: Atendido (com o tempo) ou o motivo da recusa. */
function SituacaoDoTeste({ ms, erro, resumo }: { ms?: number; erro?: unknown; resumo?: string }) {
  if (erro) return <Erro erro={mensagemDeErro(erro, "A Ferramenta de Planejamento recusou a chamada.")} />;
  if (ms === undefined) return null;
  return (
    <p className="text-sm text-gray-700">
      <strong className="font-semibold text-gray-900">Atendido</strong> em {ms.toLocaleString("pt-BR")} ms{resumo ? ` · ${resumo}` : ""}.
    </p>
  );
}

function TesteDasSimulacoes() {
  const teste = useMutation({ mutationFn: externoService.simulacoes });
  const lista = teste.data?.data;
  return (
    <div className="space-y-2 border-t border-gray-100 pt-3">
      <Button type="button" variant="outline" className="rounded-sm" disabled={teste.isPending} onClick={() => teste.mutate()}>
        <FlaskConical className="size-4" />
        {teste.isPending ? "Chamando…" : "Chamar a API"}
      </Button>
      <SituacaoDoTeste ms={teste.data?.meta.ms} erro={teste.error} resumo={lista ? `${lista.length} ${plural(lista.length, "simulação", "simulações")}` : undefined} />
      {lista ? <TabelaDeSimulacoes lista={lista} /> : null}
    </div>
  );
}

/** A tabela das simulações do teste. */
function TabelaDeSimulacoes({ lista }: { lista: SimulacaoDaFerramenta[] }) {
  return (
    <div className="max-h-96 overflow-auto rounded-sm border border-gray-200">
      <table className="tabela-sig w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-white">
          <tr className="border-b border-gray-200 text-left">
            {["Simulação", "Atualizada Em", "Atualizada Por", "Premissas do SIG", "Calculadas Em", "Id"].map((t) => (
              <th key={t} className="px-3 py-2 text-xs font-bold whitespace-nowrap">
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lista.map((x) => (
            <tr key={x.id} className="border-b border-gray-100 align-top last:border-b-0">
              <td className="px-3 py-2 text-gray-900">{x.nome}</td>
              <td className="px-3 py-2 whitespace-nowrap">{quando(x.atualizadoEm)}</td>
              <td className="px-3 py-2">{x.atualizadoPor}</td>
              <td className="px-3 py-2">{x.temFoto && x.anos.length ? x.anos.join(", ") : "Sem premissas (abra e salve a simulação na Ferramenta)"}</td>
              <td className="px-3 py-2 whitespace-nowrap">{quando(x.calculadoEm)}</td>
              <td className="px-3 py-2">
                <span className="flex items-center gap-1 font-mono text-xs">
                  {x.id.slice(0, 8)}…
                  <BotaoCopiar texto={x.id} rotulo={`o id de ${x.nome}`} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A lista das simulações para os testes que pedem uma (sem chamar a cada troca). */
function useSimulacoes() {
  return useQuery({ queryKey: ["conectividade", "externo", "simulacoes"], queryFn: externoService.simulacoes, retry: false });
}

function TesteDeUmaSimulacao() {
  const simulacoes = useSimulacoes();
  const [id, setId] = useState("");
  const teste = useMutation({ mutationFn: (x: string) => externoService.simulacao(x) });
  return (
    <div className="space-y-2 border-t border-gray-100 pt-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid w-full max-w-md gap-1 text-sm">
          <span className="font-medium text-gray-800">Simulação</span>
          <select className={classeSelect} value={id} onChange={(e) => setId(e.target.value)} disabled={!simulacoes.data}>
            <option value="">{simulacoes.isPending ? "Carregando…" : "Escolha"}</option>
            {(simulacoes.data?.data ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="outline" className="rounded-sm" disabled={!id || teste.isPending} onClick={() => teste.mutate(id)}>
          <FlaskConical className="size-4" />
          {teste.isPending ? "Chamando…" : "Chamar a API"}
        </Button>
      </div>
      <SituacaoDoTeste erro={simulacoes.error ?? undefined} />
      <SituacaoDoTeste ms={teste.data?.meta.ms} erro={teste.error} />
      {teste.data ? (
        <pre className="max-h-80 overflow-auto rounded-sm border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800">{JSON.stringify(teste.data.data, null, 2)}</pre>
      ) : null}
    </div>
  );
}

function TesteDasPremissas() {
  const simulacoes = useSimulacoes();
  const comPremissas = (simulacoes.data?.data ?? []).filter((x) => x.temFoto && x.anos.length);
  const [id, setId] = useState("");
  const escolhida = comPremissas.find((x) => x.id === id);
  const [ano, setAno] = useState<number | null>(null);
  const [aba, setAba] = useState<AbaDaFerramenta | "">("");
  const anoValido = escolhida && ano && escolhida.anos.includes(ano) ? ano : (escolhida?.anos[0] ?? null);
  const teste = useMutation({ mutationFn: () => externoService.premissasSig(id, anoValido!, aba || undefined) });
  const p = teste.data?.data;
  const linhas = p ? p.abas.reduce((s, a) => s + a.linhas.length, 0) : 0;
  return (
    <div className="space-y-2 border-t border-gray-100 pt-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid w-full max-w-md gap-1 text-sm">
          <span className="font-medium text-gray-800">Simulação</span>
          <select className={classeSelect} value={id} onChange={(e) => setId(e.target.value)} disabled={!simulacoes.data}>
            <option value="">{simulacoes.isPending ? "Carregando…" : comPremissas.length ? "Escolha" : "Nenhuma simulação com as premissas do SIG"}</option>
            {comPremissas.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="grid w-28 gap-1 text-sm">
          <span className="font-medium text-gray-800">Ano</span>
          <select className={classeSelect} value={anoValido ?? ""} onChange={(e) => setAno(Number(e.target.value))} disabled={!escolhida}>
            {(escolhida?.anos ?? []).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="grid w-48 gap-1 text-sm">
          <span className="font-medium text-gray-800">Aba</span>
          <select className={classeSelect} value={aba} onChange={(e) => setAba(e.target.value as AbaDaFerramenta | "")}>
            <option value="">Todas as Abas</option>
            {ABAS_DA_FERRAMENTA.map((a) => (
              <option key={a.chave} value={a.chave}>
                {a.nome}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="outline" className="rounded-sm" disabled={!escolhida || !anoValido || teste.isPending} onClick={() => teste.mutate()}>
          <FlaskConical className="size-4" />
          {teste.isPending ? "Chamando…" : "Chamar a API"}
        </Button>
      </div>
      <SituacaoDoTeste erro={simulacoes.error ?? undefined} />
      <SituacaoDoTeste
        ms={teste.data?.meta.ms}
        erro={teste.error}
        resumo={p ? `${p.abas.map((a) => `${a.nome}: ${a.linhas.length} ${plural(a.linhas.length, "linha", "linhas")}`).join("; ")} (${linhas} no total), calculadas em ${quando(p.calculadoEm)}` : undefined}
      />
      {p ? <TabelaDasPremissas p={p} /> : null}
    </div>
  );
}

/** As linhas das premissas de cada aba: a identificação, a Variação Máxima e os doze meses. */
function TabelaDasPremissas({ p }: { p: PremissasDaFerramenta }) {
  return (
    <div className="space-y-3">
      {p.abas.map((a) => {
        const ids = Object.keys(a.linhas[0] ?? {}).filter((k) => k !== "meses" && k !== "variacaoMaxima");
        const rotulo = (k: string) => ({ venda: "Venda", secao: "Seção", linha: "Linha", premissa: "Premissa", und: "Und.", grupo: "Grupo", indicador: "Indicador" })[k] ?? k;
        return (
          <div key={a.aba} className="space-y-1">
            <p className="text-xs font-semibold text-gray-800">
              {a.nome} · {a.linhas.length} {plural(a.linhas.length, "linha", "linhas")}
            </p>
            <div className="max-h-80 overflow-auto rounded-sm border border-gray-200">
              <table className="tabela-sig w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-gray-200 text-left">
                    {[...ids.map(rotulo), "Variação Máxima (%)", ...MESES_DA_FERRAMENTA.map((m) => `${m[0].toUpperCase()}${m.slice(1)}/${String(p.ano).slice(2)}`)].map((t) => (
                      <th key={t} className="px-2 py-1.5 font-bold whitespace-nowrap">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {a.linhas.map((l, i) => (
                    <tr key={i} className="border-b border-gray-100 last:border-b-0">
                      {ids.map((k) => (
                        <td key={k} className="px-2 py-1 whitespace-nowrap">
                          {numero(l[k])}
                        </td>
                      ))}
                      <td className="px-2 py-1 text-right">{numero(l.variacaoMaxima)}</td>
                      {MESES_DA_FERRAMENTA.map((m) => (
                        <td key={m} className="px-2 py-1 text-right whitespace-nowrap">
                          {numero(l.meses?.[m])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** As chamadas em curl, pela rota pública da API da Ferramenta. */
function CodigoDaFerramenta({ endereco }: { endereco: string }) {
  const curl = `# A chave de API do seu sistema (o administrador do Planejamento a gera), numa variável de ambiente; nunca no código.
# 1. As simulações do Resultado Vendido (o id e os anos com as premissas)
curl ${endereco}/resultado-vendido/simulacoes \\
  -H "Authorization: Bearer $PLANEJAMENTO_API_KEY" -H "X-Origem: teste"

# 2. As premissas do SIG de uma simulação num ano (as quatro abas; ou &aba=matriz, filial, servicos ou indicadores)
curl "${endereco}/resultado-vendido/simulacoes/<id>/premissas-sig?ano=2027" \\
  -H "Authorization: Bearer $PLANEJAMENTO_API_KEY" -H "X-Origem: teste"`;
  const resposta = `{
  "data": {
    "simulacao": { "id": "a1b2c3d4-…", "nome": "Carteira 2027" },
    "ano": 2027,
    "calculadoEm": "2026-11-27T14:05:00.000Z",
    "abas": [
      {
        "aba": "matriz",
        "nome": "Matriz",
        "linhas": [
          { "venda": "Global", "secao": "PRODUÇÃO E SERVIÇOS", "linha": "Estrutura (m³)", "premissa": "Demanda Diária", "und": "m³/dia",
            "variacaoMaxima": null, "meses": { "jan": 41.2, "fev": 39.8, "…": 0, "dez": 35.1 } }
        ]
      }
    ]
  }
}`;
  return (
    <Secao titulo="Código">
      <p className="text-sm text-gray-700">
        As chamadas que o SIG faz, em curl, para usar a API fora do SIG (num terminal, numa planilha, no Power BI), com a chave de API do seu sistema (o
        administrador do Planejamento a gera). Não guarde a chave no código; o X-Origem “teste” marca as chamadas de teste no registro de uso da Ferramenta.
      </p>
      {(
        [
          ["Chamadas (curl)", curl],
          ["Resposta das Premissas do SIG (exemplo)", resposta],
        ] as const
      ).map(([titulo, texto]) => (
        <div key={titulo} className="space-y-1">
          <p className="flex items-center justify-between text-xs font-semibold text-gray-700">
            {titulo}
            <BotaoCopiar texto={texto} rotulo={`o exemplo ${titulo}`} />
          </p>
          <pre className="overflow-x-auto rounded-sm border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-800">{texto}</pre>
        </div>
      ))}
    </Secao>
  );
}
