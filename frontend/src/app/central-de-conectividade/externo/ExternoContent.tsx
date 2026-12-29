"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FlaskConical, KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";

import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { Button } from "@/components/ui/button";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { BotaoCopiar, Informacoes, Secao } from "./pecas";
import { TotvsRm } from "./TotvsRm";
import { Plannix } from "./Plannix";
import { botaoPrimario, classeSelect, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";

import {
  ABAS_DA_FERRAMENTA,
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

const TABELAS_DA_ABA: EtapaDoTour = {
  titulo: "Tabelas",
  alvo: "main table thead",
  texto: "Para ajustar a largura de uma coluna, arraste a divisa entre dois rótulos; dois cliques nela voltam às larguras padrão.",
};
const INFORMACOES = "Pare o mouse sobre o nome de cada informação para ver a explicação.";

/** As etapas do tour de cada aba: o sistema, as informações gerais, o teste, as APIs ou as consultas, o código e a permissão. */
const TOUR_DA_ABA: Record<ChaveDaAba, EtapaDoTour[]> = {
  planejamento: [
    {
      titulo: "Ferramenta de Planejamento",
      texto:
        "O Painel de Bordo Planejamento, do Planejamento. O SIG lê dela as simulações do Resultado Vendido e as premissas do SIG de cada uma, que o botão Do Planejamento do Importar Valores leva às Premissas dos cenários analíticos.",
    },
    {
      titulo: "Informações Gerais",
      alvo: '[data-tour="informacoes-gerais"]',
      texto: `O endereço da API, se a chave de API está configurada no servidor do SIG e a origem das chamadas; a chave nunca aparece. ${INFORMACOES}`,
    },
    {
      titulo: "Testar Chave",
      alvo: '[data-tour="testar-chave"]',
      texto: "Chama a lista das simulações com a chave e mostra em quanto tempo a Ferramenta atendeu, ou o motivo da recusa.",
    },
    {
      titulo: "APIs",
      alvo: '[data-tour="apis-da-ferramenta"]',
      texto:
        "Um cartão por API, com o código, o endereço, o que ela traz, onde o SIG a usa e os parâmetros. Testar chama a API com a chave e mostra o resultado; a leitura das premissas fica na Auditoria em seu nome.",
    },
    {
      titulo: "Código",
      alvo: '[data-tour="codigo-da-aba"]',
      texto: "As chamadas em curl e um exemplo de resposta, para usar a API fora do SIG com a chave de quem as usa, nunca a do SIG.",
    },
    TABELAS_DA_ABA,
    {
      titulo: "Permissões",
      texto:
        "A aba pede a permissão Externo › Ferramenta de Planejamento, na tela Perfis. O Do Planejamento pede também Editar numa das abas Matriz, Filial, Serviços ou Indicadores Manuais dos cenários analíticos.",
    },
  ],
  totvs_rm: [
    {
      titulo: "TOTVS RM",
      texto:
        "O ERP da BPM. O SIG lê dele, pelas sentenças SQL cadastradas no RM, os dados do mês da origem TOTVS RM das Importações do Fechamento Mensal e, quando ligadas, as sincronizações dos cadastros.",
    },
    {
      titulo: "Informações Gerais",
      alvo: '[data-tour="informacoes-gerais"]',
      texto: `Os endereços dos serviços do RM, o usuário, se a senha está configurada no servidor do SIG, a coligada e o sistema padrão; a senha nunca aparece. ${INFORMACOES}`,
    },
    {
      titulo: "Testar Conexão",
      alvo: '[data-tour="testar-conexao"]',
      texto: "Roda uma sentença leve no RM e mostra em quanto tempo ele atendeu e quantas linhas vieram, ou o motivo da recusa.",
    },
    {
      titulo: "Sentenças das Importações",
      alvo: '[data-tour="sentencas-das-importacoes"]',
      texto: "As sentenças de onde vêm os dados do mês da origem TOTVS RM, com o sistema, a coligada, os parâmetros e quantas consultas cada uma faz por mês.",
    },
    {
      titulo: "Sincronização dos Cadastros",
      alvo: '[data-tour="sincronizacao-dos-cadastros"]',
      texto: "As sentenças que copiam os cadastros do RM para as tabelas de integração do SIG, ligadas ou não neste servidor.",
    },
    {
      titulo: "Código",
      alvo: '[data-tour="codigo-da-aba"]',
      texto: "A chamada de uma sentença em curl, para usar fora do SIG com o usuário e a senha de quem a usa, nunca os do SIG.",
    },
    TABELAS_DA_ABA,
    { titulo: "Permissões", texto: "A aba pede a permissão Externo › TOTVS RM (Central de Conectividade), na tela Perfis." },
  ],
  plannix: [
    {
      titulo: "Plannix",
      texto:
        "O sistema da produção da BPM. O SIG lê dele, pela API, os Projetos, a Produção, a Expedição e a Montagem do mês da origem Plannix das Importações do Fechamento Mensal, peça a peça.",
    },
    {
      titulo: "Informações Gerais",
      alvo: '[data-tour="informacoes-gerais"]',
      texto: `O endereço da API e se a chave está configurada no servidor do SIG; a chave nunca aparece. ${INFORMACOES}`,
    },
    {
      titulo: "Testar Chave",
      alvo: '[data-tour="testar-chave"]',
      texto: "Confere a chave no Plannix e mostra em quanto tempo ele atendeu e até quando a chave vale, ou o motivo da recusa.",
    },
    {
      titulo: "Rotas das Importações",
      alvo: '[data-tour="rotas-das-importacoes"]',
      texto: "As rotas do Plannix de onde vêm os dados do mês, com os parâmetros e o que entra de cada uma.",
    },
    {
      titulo: "Código",
      alvo: '[data-tour="codigo-da-aba"]',
      texto: "A chamada de uma rota em curl, para usar fora do SIG com a chave de quem a usa, nunca a do SIG.",
    },
    TABELAS_DA_ABA,
    { titulo: "Permissões", texto: "A aba pede a permissão Externo › Plannix (Central de Conectividade), na tela Perfis." },
  ],
};

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos): o que a tela reúne, as abas e as partes
 * da aba aberta.
 */
function tourDoExterno(aba: ChaveDaAba): EtapaDoTour[] {
  return [
    {
      titulo: "Externo",
      texto: "Os sistemas de fora que o SIG lê pelas APIs deles, um por aba. A tela APIs é o contrário: o SIG abrindo os seus dados a outros aplicativos.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto:
        "Cada aba é um sistema: a Ferramenta de Planejamento, o TOTVS RM e o Plannix, com as informações gerais, o teste, as APIs ou as consultas e o código das chamadas. Aparecem só as abas que o seu perfil lê.",
    },
    ...TOUR_DA_ABA[aba],
  ];
}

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
        tour={tourDoExterno(aba)}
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
    <Secao
      titulo="Informações Gerais"
      tour="informacoes-gerais"
      dica="Pelas regras do TI da BPM, só o servidor do SIG chama a API da Ferramenta, com a chave de API da conta de serviço do SIG: ninguém digita um login da Ferramenta no SIG."
    >
      <div className="flex flex-wrap items-start gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
        <Icone className="mt-0.5 size-5 shrink-0 text-gray-700" />
        <div className="min-w-0 flex-1 space-y-1">
          <p>
            A API da Ferramenta de Planejamento fica em <span className="font-mono">{s.endereco}</span>.
          </p>
          <p>
            <strong data-balao="A chave fica só no servidor do SIG e nunca aparece nas telas." className="cursor-help font-semibold text-gray-900">
              Chave Configurada:
            </strong>{" "}
            {s.configurada ? "Sim" : "Não"}
            {!s.configurada ? " (a variável PLANEJAMENTO_API_KEY, no .env do backend: o TI configura; sem ela, as APIs e o Do Planejamento do Importar Valores respondem que falta a configuração)" : ""}
            .
          </p>
          <p>
            <strong
              data-balao="O X-Origem de toda chamada: “teste” fora da produção e “sig” na produção, para o registro de uso da Ferramenta."
              className="cursor-help font-semibold text-gray-900"
            >
              Origem das Chamadas:
            </strong>{" "}
            {s.origem}
          </p>
        </div>
        <Button type="button" data-tour="testar-chave" variant="outline" className="rounded-sm" disabled={teste.isPending} onClick={() => teste.mutate()}>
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
      <Informacoes
        itens={[
          ["Sistema", "Ferramenta de Planejamento (Painel de Bordo Planejamento), do Planejamento."],
          [
            "API",
            "Resultado Vendido, versão 1, pela rota pública /api/v1, só de leitura, em JSON.",
            "Em HTTPS com certificado válido e só da rede interna. A resposta vem em { data } ou, no erro, em { error, code }.",
          ],
          [
            "Chave de API",
            "A da conta de serviço do SIG na Ferramenta, na variável PLANEJAMENTO_API_KEY do .env do servidor do SIG.",
            "Gerada pelo administrador do Planejamento, vale um ano e pode ser revogada a qualquer momento. Fica só no servidor, nunca no banco, nas telas, no git ou no log. Recusada, as chamadas param com o aviso para o administrador.",
          ],
          ["Permissão na Ferramenta", "A leitura do Resultado Vendido, dada à conta de serviço do SIG pelo Planejamento.", "Sem ela, a Ferramenta recusa as consultas."],
          [
            "Os Números",
            "Os de quando a simulação foi salva na Ferramenta (calculadoEm).",
            "Só as simulações salvas depois da API têm as premissas, e só dos anos com os doze meses. Não vêm o realizado do ano anterior nem as justificativas.",
          ],
          [
            "Uso no SIG",
            "Cenários e Projeções / Premissas (cenários analíticos), Importar Valores, botão Do Planejamento.",
            "Nas abas Matriz, Filial, Serviços e Indicadores Manuais, a Ferramenta é consultada só no clique. Cada leitura e cada importação ficam na Auditoria em nome de quem as fez.",
          ],
        ]}
      />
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
    <Secao titulo="APIs" tour="apis-da-ferramenta">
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
    <Secao
      titulo="Código"
      tour="codigo-da-aba"
      dica="As chamadas que o SIG faz, em curl, para usar a API fora do SIG (num terminal, numa planilha, no Power BI), com a chave de API do seu sistema, gerada pelo administrador do Planejamento. Não guarde a chave no código; o X-Origem “teste” marca as chamadas de teste no registro de uso da Ferramenta."
    >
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
