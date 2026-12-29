"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { Termo } from "@/components/ui/balao";
import { Button } from "@/components/ui/button";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { botaoPrimario, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";

import { conectividadeService, copiarTexto, enderecoDaApi, type ApiDoCatalogo, type Catalogo } from "../services/conectividadeService";
import { Deslizante } from "./components/Deslizante";
import { PreviaDaApi } from "./components/PreviaDaApi";
import { BotaoTestarToken } from "./components/TestarToken";

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  return (
    <button
      type="button"
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-200 hover:text-gray-900"
      title={`Copiar ${rotulo}`}
      aria-label={`Copiar ${rotulo}`}
      onClick={() => void copiarTexto(texto).then(() => toast.success("Copiado."))}
    >
      <Copy className="size-4" />
    </button>
  );
}

/** Um exemplo de código, com o botão de copiar. */
function Codigo({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="flex items-center justify-between text-xs font-semibold text-gray-700">
        {titulo}
        <span className="flex items-center gap-1">
          {acao}
          <BotaoCopiar texto={texto} rotulo={`o exemplo ${titulo}`} />
        </span>
      </p>
      <pre className="overflow-x-auto rounded-sm border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-800">{texto}</pre>
    </div>
  );
}

/** O destaque da situação: amarelo-ouro à esquerda, como os das outras telas. */
function Destaque({ ligada = false, children }: { ligada?: boolean; children: ReactNode }) {
  const Icone = ligada ? ShieldCheck : ShieldAlert;
  return (
    <div className="flex gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
      <Icone className="mt-0.5 size-5 shrink-0 text-gray-700" />
      <p>{children}</p>
    </div>
  );
}

/**
 * A situação da API (o modo que o TI ligou) e o endereço desta página: desligada (o padrão sem a API_EXTERNA), só por
 * HTTPS ou também por HTTP (o desenvolvimento, ou a decisão do TI: a produção, só na rede interna, desde 16/11/2026).
 */
function Situacao({ c }: { c: Catalogo }) {
  const http = typeof window !== "undefined" && window.location.protocol === "http:";
  const token = `O token vale ${Math.round(c.duracaoDoToken / 60)} minutos.`;
  if (c.modo === "desligada") {
    return (
      <Destaque>
        <strong>As APIs estão desligadas neste endereço.</strong> Só o TI da BPM as liga. Até lá, os aplicativos recebem a recusa “API desligada”, sem a senha
        ser conferida. O catálogo, a pré-visualização e os bloqueios já funcionam nesta tela.
      </Destaque>
    );
  }
  if (c.modo === "https" && http) {
    return (
      <Destaque>
        <strong>As APIs só funcionam por HTTPS</strong> (regra de segurança do TI da BPM). Este endereço do SIG é HTTP: nos aplicativos, use o endereço do SIG
        com HTTPS, que o TI informa. {token}
      </Destaque>
    );
  }
  if (c.modo === "http") {
    return (
      <Destaque>
        <strong>As APIs aceitam HTTP neste ambiente</strong> (o desenvolvimento ou a decisão do TI, só na rede interna): <span className="font-mono">{enderecoDaApi()}</span>.{" "}
        {token} Sem o HTTPS, a senha e o token passam pela rede sem criptografia.
      </Destaque>
    );
  }
  return (
    <Destaque ligada>
      As APIs estão ligadas neste endereço, por HTTPS: <span className="font-mono">{enderecoDaApi()}</span>. {token}
    </Destaque>
  );
}

function ComoConectar() {
  const base = enderecoDaApi();
  const curl = `# 1. O token (uma hora), com o login e a senha do SIG
curl -X POST ${base}/token -H "Content-Type: application/json" \\
  -d '{"email": "seu.email@bpm.com.br", "senha": "sua senha do SIG"}'

# 2. Os dados, com o token no cabeçalho Authorization
curl "${base}/apis/resultados-dre?ano=2026&mes=9&visao=0" \\
  -H "Authorization: Bearer <o token>"`;
  const powerQuery = `let
    Base = "${base}",
    Token = Json.Document(Web.Contents(Base & "/token", [
        Headers = [#"Content-Type" = "application/json"],
        Content = Json.FromValue([email = "seu.email@bpm.com.br", senha = "sua senha do SIG"])
    ]))[data][token],
    Resposta = Json.Document(Web.Contents(Base & "/apis/resultados-dre", [
        Query = [ano = "2026", mes = "9", visao = "0"],
        Headers = [Authorization = "Bearer " & Token]
    ])),
    Tabela = Table.FromRecords(Resposta[data][linhas])
in
    Tabela`;
  return (
    // Os passos com os endereços à vista e a explicação de cada um no balão do nome (28/12/2026, pedido do Adão: as descrições em balões).
    <section data-tour="como-conectar" className="space-y-3 rounded-sm border border-gray-200 bg-white p-5">
      <h2
        data-balao="Cada login lê só o que lê no SIG, com as mesmas permissões e os mesmos recortes. Não compartilhe a sua senha: cada aplicativo usa o login de quem responde por ele."
        className="w-fit cursor-help text-base font-bold text-gray-900"
      >
        Como Conectar
      </h2>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-700">
        <li>
          <Termo dica="O aplicativo pede o token com o e-mail e a senha do SIG. O token vale uma hora; depois, outro pedido.">Token</Termo>:{" "}
          <span className="font-mono text-xs">POST {base}/token</span>
        </li>
        <li>
          <Termo dica="Em cada pedido, o token vai no cabeçalho Authorization e o código da API, no endereço.">Dados</Termo>:{" "}
          <span className="font-mono text-xs">GET {base}/apis/&#123;código&#125;?parâmetros</span>, com <span className="font-mono text-xs">Authorization: Bearer &lt;o token&gt;</span>
        </li>
        <li>
          <Termo dica="As APIs que o seu login lê.">Lista das APIs</Termo>: <span className="font-mono text-xs">GET {base}/apis</span>
        </li>
        <li>
          <Termo dica="Dados, o padrão, traz a tabela, com as colunas e as linhas dos valores. Visual traz os cards e as tabelas em SVG, como nas telas.">Formatos</Termo>:{" "}
          <span className="font-mono text-xs">formato=dados</span> ou <span className="font-mono text-xs">formato=visual</span>
        </li>
      </ol>
      <div data-tour="exemplos-de-codigo" className="space-y-3">
        <Codigo titulo="curl" texto={curl} acao={<BotaoTestarToken />} />
        <Codigo titulo="Power Query (Excel e Power BI)" texto={powerQuery} />
      </div>
    </section>
  );
}

function CartaoDaApi({ a, podeEditar, onPrevia }: { a: ApiDoCatalogo; podeEditar: boolean; onPrevia: () => void }) {
  const queryClient = useQueryClient();
  const bloquear = useMutation({
    mutationFn: (bloqueado: boolean) => conectividadeService.bloquear("API", a.codigo, bloqueado),
    onSuccess: (r) => {
      toast.success(`${a.nome}: ${r.bloqueado ? "bloqueada" : "liberada"}.`);
      void queryClient.invalidateQueries({ queryKey: ["conectividade"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível mudar o bloqueio.")),
  });
  return (
    <article data-tour="cartao-da-api" className={`flex flex-col gap-3 rounded-sm border bg-white p-4 ${a.bloqueio ? "border-red-300" : "border-gray-200"}`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-gray-900">{a.nome}</h3>
          <p className="mt-1 flex items-center gap-1">
            <code className="rounded-sm bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-900">{a.codigo}</code>
            <BotaoCopiar texto={a.codigo} rotulo={`o código ${a.codigo}`} />
          </p>
        </div>
        {podeEditar ? (
          <span data-tour="bloqueio-da-api" className="inline-flex">
            <Deslizante liberado={!a.bloqueio} rotulo={a.nome} desabilitado={bloquear.isPending} onMudar={(liberado) => bloquear.mutate(!liberado)} />
          </span>
        ) : a.bloqueio ? (
          <span className="text-xs font-semibold text-red-700">Bloqueada</span>
        ) : null}
      </header>
      <p className="text-sm text-gray-700">{a.descricao}</p>
      <p className="text-xs text-gray-600">
        <strong data-balao="A permissão que o perfil do login precisa ter, na tela Perfis, para ler esta API." className="cursor-help font-semibold text-gray-800">
          Exige:
        </strong>{" "}
        {a.exige} ·{" "}
        <strong
          data-balao="Dados traz a tabela, com as colunas e as linhas dos valores. Visual traz os cards e as tabelas em SVG, como nas telas."
          className="cursor-help font-semibold text-gray-800"
        >
          Formatos:
        </strong>{" "}
        {a.formatos.map((f) => (f === "dados" ? "Dados" : "Visual")).join(" e ")}
      </p>
      {a.bloqueio ? (
        <p className="text-xs text-red-700">
          Bloqueada{a.bloqueio.bloqueadoPor ? ` por ${a.bloqueio.bloqueadoPor}` : ""} em {new Date(a.bloqueio.bloqueadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}: os pedidos são
          recusados.
        </p>
      ) : null}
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
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        {a.alcanca ? (
          <span className="text-xs text-gray-500">O seu perfil lê estes dados.</span>
        ) : (
          <span className="flex items-center gap-1 text-xs text-gray-600">
            <Lock className="size-3.5" />O seu perfil não lê estes dados no SIG.
          </span>
        )}
        <Button type="button" data-tour="pre-visualizar" className={botaoPrimario} disabled={!a.alcanca} onClick={onPrevia}>
          <Eye className="size-4" />
          Pré-visualizar
        </Button>
      </div>
    </article>
  );
}

/**
 * As abas da tela (24/10/2026): como conectar e as APIs de cada origem (os acessos ficam na tela Acessos, 13/11/2026); o
 * Realizado por Obra logo antes dos Cenários (26/11/2026, pedido do Adão).
 */
const ABAS = [
  { chave: "conectar", rotulo: "Como Conectar" },
  { chave: "resultados", rotulo: "Resultados Empresariais" },
  { chave: "obras", rotulo: "Realizado por Obra" },
  { chave: "cenarios", rotulo: "Cenários" },
] as const;
type ChaveDaAba = (typeof ABAS)[number]["chave"];
const ORIGEM_DA_ABA = { resultados: "Resultados Empresariais", obras: "Realizado por Obra", cenarios: "Cenários" } as const;

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos): o que são as APIs, as abas e, na aba
 * aberta, a conexão (a situação, os passos e os exemplos) ou os cartões das APIs da origem (a pré-visualização e o bloqueio).
 */
function tourDasApis(aba: ChaveDaAba, podeEditar: boolean): EtapaDoTour[] {
  const daConexao: EtapaDoTour[] = [
    {
      titulo: "Situação",
      alvo: '[data-tour="situacao-das-apis"]',
      texto: "Diz se as APIs estão ligadas neste endereço, só por HTTPS ou também por HTTP, e o endereço delas. Só o TI da BPM muda a situação.",
    },
    {
      titulo: "Como Conectar",
      alvo: '[data-tour="como-conectar"]',
      texto:
        "O aplicativo pede o token com o e-mail e a senha do SIG e, depois, os dados, com o token no cabeçalho e o código da API no endereço. Pare o mouse sobre o nome de cada passo para ver a explicação.",
    },
    {
      titulo: "Exemplos",
      alvo: '[data-tour="exemplos-de-codigo"]',
      texto: "As chamadas em curl e no Power Query (Excel e Power BI), com o botão de copiar. O raio, ao lado do curl, pede um token com um login do SIG, para testar a conexão.",
    },
  ];
  const daOrigem: EtapaDoTour[] = [
    {
      titulo: "Cartões das APIs",
      alvo: '[data-tour="cartao-da-api"]',
      texto: "Cada API com o nome, o código (copie com o botão), o que ela traz, a permissão que exige, os formatos e os parâmetros. O asterisco marca os parâmetros obrigatórios.",
    },
    {
      titulo: "Pré-visualizar",
      alvo: '[data-tour="pre-visualizar"]',
      texto: "Mostra o que um aplicativo receberia com o seu login: escolha os parâmetros e o formato e clique em Ver. Sem a leitura dos dados no seu perfil, o botão fica desabilitado.",
    },
    ...(podeEditar
      ? [
          {
            titulo: "Bloquear uma API",
            alvo: '[data-tour="bloqueio-da-api"]',
            texto: "O controle deslizante bloqueia ou libera a API. O bloqueio vale na hora, para os pedidos e para o token, e fica na Auditoria.",
          },
        ]
      : []),
    {
      titulo: "Tabelas",
      alvo: "main table thead",
      texto: "Os parâmetros de cada API. Para ajustar a largura de uma coluna, arraste a divisa entre dois rótulos; dois cliques nela voltam às larguras padrão.",
      semAlvo: "As APIs desta aba não têm parâmetros.",
    },
  ];
  return [
    {
      titulo: "APIs",
      texto:
        "As APIs abrem os dados do SIG a outros aplicativos, como planilhas, o Power BI e os sistemas da empresa. O aplicativo entra com o login e a senha do SIG e lê só o que esse login lê no SIG.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto:
        "Como Conectar explica a conexão; Resultados Empresariais, Realizado por Obra e Cenários trazem as APIs de cada origem. Quem acessa as APIs, e de onde, fica na tela Acessos.",
    },
    ...(aba === "conectar" ? daConexao : daOrigem),
    {
      titulo: "Permissões",
      texto:
        "Para usar as APIs, o perfil precisa da tela APIs (Ler, na Central de Conectividade) e da leitura das telas dos dados, na tela Perfis. Cada pedido fica na Auditoria, com o endereço do computador que chamou.",
    },
  ];
}

/**
 * A tela APIs (24/10/2026, pedido do Adão; até 30/10/2026, o processo Biblioteca de APIs), na Central de Conectividade: o catálogo das APIs que abrem a outros
 * aplicativos os dados das DREs, dos cards e dos indicadores dos Resultados Empresariais e dos Cenários e a DRE das vendas do
 * Realizado por Obra (26/11/2026) — com o código, os
 * parâmetros, os formatos (dados e visual) e a pré-visualização — e como conectar, com o controle deslizante de quem edita a
 * tela para bloquear uma API. Em abas, com os blocos um abaixo do outro (24/10/2026, pedido do Adão). Os acessos (quem e de
 * onde) ficam na tela Acessos (13/11/2026).
 */
export function BibliotecaDeApisContent() {
  useRegistrarAcessoTela("/central-de-conectividade/apis");
  const consulta = useQuery({ queryKey: ["conectividade", "catalogo"], queryFn: conectividadeService.catalogo });
  const [aba, setAba] = useAbaLembrada<ChaveDaAba>("aba", "conectar", ABAS.map((a) => a.chave));
  const [previa, setPrevia] = useState<ApiDoCatalogo | null>(null);
  const c = consulta.data;
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="APIs"
        tour={tourDasApis(aba, c?.podeEditar ?? false)}
      />
      <Abas rotulo="Abas de APIs" ativa={aba} onMudar={(a) => setAba(a as ChaveDaAba)} abas={[...ABAS]} />
      {consulta.isError ? (
        <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar as APIs.")} />
      ) : !c ? (
        <div className="h-96 animate-pulse rounded-sm bg-gray-100" />
      ) : aba === "conectar" ? (
        <div className="space-y-4">
          <div data-tour="situacao-das-apis">
            <Situacao c={c} />
          </div>
          <ComoConectar />
        </div>
      ) : (
        // As APIs da origem, uma abaixo da outra, na ordem do catálogo (a DRE, os Cards e os Indicadores).
        <div className="space-y-4">
          {c.apis
            .filter((a) => a.origem === ORIGEM_DA_ABA[aba])
            .map((a) => (
              <CartaoDaApi key={a.codigo} a={a} podeEditar={c.podeEditar} onPrevia={() => setPrevia(a)} />
            ))}
        </div>
      )}
      {previa ? <PreviaDaApi api={previa} onFechar={() => setPrevia(null)} /> : null}
    </div>
  );
}
