"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { PlugZap, ShieldAlert, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { Erro } from "@/app/cenarios/components/CenarioDialog";

import { totvsRmService, type SituacaoDoRm } from "../services/conectividadeService";
import { BotaoCopiar, Secao } from "./pecas";

/**
 * A aba TOTVS RM da tela Externo (14/12/2026, pedido do Adão): as informações da conexão do SIG com o TOTVS RM — o endereço,
 * o usuário, se a senha está configurada (nunca a senha, que fica no .env do servidor), a coligada e o sistema —, o Testar
 * Conexão, as sentenças das importações do Fechamento Mensal e das sincronizações dos cadastros, e o código da chamada.
 */
export function TotvsRm() {
  const situacao = useQuery({ queryKey: ["conectividade", "externo", "totvs-rm"], queryFn: totvsRmService.situacao });
  const s = situacao.data;
  if (situacao.isError) return <Erro erro={mensagemDeErro(situacao.error, "Erro ao carregar a conexão com o TOTVS RM.")} />;
  if (!s) return <div className="h-96 animate-pulse rounded-sm bg-gray-100" />;
  return (
    <div className="space-y-4">
      <InformacoesGerais s={s} />
      <SentencasDasImportacoes s={s} />
      <SincronizacaoDosCadastros s={s} />
      <Codigo s={s} />
    </div>
  );
}

function InformacoesGerais({ s }: { s: SituacaoDoRm }) {
  const teste = useMutation({ mutationFn: totvsRmService.testar });
  const Icone = s.configurado ? ShieldCheck : ShieldAlert;
  const t = teste.data;
  return (
    <Secao titulo="Informações Gerais">
      <div className="flex flex-wrap items-start gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
        <Icone className="mt-0.5 size-5 shrink-0 text-gray-700" />
        <div className="min-w-0 flex-1 space-y-1">
          <p>
            <strong className="font-semibold text-gray-900">Endereço (wsConsultaSQL):</strong>{" "}
            {s.endereco ? <span className="font-mono">{s.endereco}</span> : "não configurado (a variável TOTVS_CONSULTA_SQL_URL, no .env do backend)"}
          </p>
          {s.enderecoDataServer ? (
            <p>
              <strong className="font-semibold text-gray-900">Endereço (wsDataServer):</strong> <span className="font-mono">{s.enderecoDataServer}</span>
            </p>
          ) : null}
          <p>
            <strong className="font-semibold text-gray-900">Usuário:</strong> {s.usuario ?? "não configurado (a variável TOTVS_USER)"}
          </p>
          <p>
            <strong className="font-semibold text-gray-900">Senha Configurada:</strong> {s.senhaConfigurada ? "Sim" : "Não"}
            {s.senhaConfigurada ? " (a senha nunca aparece)" : " (a variável TOTVS_PASSWORD, no .env do backend: o TI configura)"}.
          </p>
          <p>
            <strong className="font-semibold text-gray-900">Coligada:</strong> {s.coligada} · <strong className="font-semibold text-gray-900">Sistema Padrão:</strong>{" "}
            {s.sistema}
          </p>
        </div>
        <Button type="button" variant="outline" className="rounded-sm" disabled={teste.isPending || !s.configurado} onClick={() => teste.mutate()}>
          <PlugZap className="size-4" />
          {teste.isPending ? "Testando…" : "Testar Conexão"}
        </Button>
      </div>
      {t ? (
        <p className="text-sm text-gray-700">
          <strong className="font-semibold text-gray-900">Atendido</strong> em {t.ms.toLocaleString("pt-BR")} ms: a sentença {t.sentenca} (as devoluções de {t.dia})
          devolveu {t.linhas.toLocaleString("pt-BR")} {plural(t.linhas, "linha", "linhas")}. O endereço, o usuário e a senha valem, e havia licença.
        </p>
      ) : null}
      <Erro erro={teste.isError ? mensagemDeErro(teste.error, "Não foi possível testar a conexão.") : null} />
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        {(
          [
            ["Sistema", "TOTVS RM (o ERP da BPM), na nuvem da TOTVS: as sentenças SQL cadastradas no RM e a leitura de registros. Só leitura."],
            [
              "Serviços",
              "wsConsultaSQL (RealizarConsultaSQL): roda uma sentença do RM com os parâmetros dela e devolve as linhas. wsDataServer (ReadRecord): lê um registro, como um movimento com os itens.",
            ],
            [
              "Usuário e Senha",
              "Os da integração do SIG no RM (autenticação Basic). Ficam só no .env do servidor do SIG (nunca no banco, nas telas, no git ou no log); a troca muda só as variáveis TOTVS_USER e TOTVS_PASSWORD.",
            ],
            [
              "Coligada",
              "A da chave da sentença: 0 na sentença global (a CUBO.0001, o cubo contábil) e a da BPM (1) nas demais. Na sentença global, a coligada dos dados vai no parâmetro CODCOLIGADA.",
            ],
            [
              "Licenças",
              "Cada chamada ocupa uma licença do RM enquanto roda: o SIG faz uma por vez. Sem licença livre, até 3 tentativas, com 5 segundos entre elas; com a conexão interrompida, até 3 tentativas, com 3 segundos entre elas.",
            ],
            [
              "Uso no SIG",
              "Fechamento Mensal / Importações: a origem TOTVS RM do Importar Dados e do Importar ou Reimportar da linha (Cubo Contábil, Requisições, Notas Fiscais, Devoluções e Saídas). A consulta de um movimento pelo número, pelo wsDataServer (a tela Movimento, do TI, fora do menu). As sincronizações dos cadastros, quando ligadas.",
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

function SentencasDasImportacoes({ s }: { s: SituacaoDoRm }) {
  return (
    <Secao titulo="Sentenças das Importações">
      <p className="text-sm text-gray-700">
        As sentenças de onde vêm os dados do mês da origem TOTVS RM (Fechamento Mensal / Importações), as mesmas de onde as abas das planilhas saíam.
        Os dados vão direto para o SIG, pelas mesmas regras da planilha.
      </p>
      <div className="overflow-x-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
        <table className="tabela-sig w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs font-bold text-gray-900">
              <th className="px-3 py-2">Importação</th>
              <th className="px-3 py-2">Sentença</th>
              <th className="px-3 py-2">Sistema</th>
              <th className="px-3 py-2">Coligada da Chave</th>
              <th className="px-3 py-2">Parâmetros</th>
              <th className="px-3 py-2">Consultas por Mês</th>
            </tr>
          </thead>
          <tbody>
            {s.importacoes.map((i) => (
              <tr key={i.tipo} className="border-b border-gray-100 align-top">
                <td className="px-3 py-2 font-medium text-gray-900">{i.rotulo}</td>
                <td className="px-3 py-2 font-mono">{i.sentenca}</td>
                <td className="px-3 py-2">{i.sistema}</td>
                <td className="px-3 py-2">{i.coligadaDaChave}</td>
                <td className="px-3 py-2 font-mono text-xs">{i.parametros.join("; ")}</td>
                <td className="px-3 py-2">{i.porDia ? "Uma por dia (início igual ao fim)" : "Uma"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Secao>
  );
}

function SincronizacaoDosCadastros({ s }: { s: SituacaoDoRm }) {
  return (
    <Secao titulo="Sincronização dos Cadastros">
      <p className="text-sm text-gray-700">
        As sentenças que o TI usa para copiar os cadastros do RM para as tabelas de integração do SIG, a cada 2 horas, quando a sincronização está ligada
        no .env do servidor.
      </p>
      <div className="overflow-x-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
        <table className="tabela-sig w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs font-bold text-gray-900">
              <th className="px-3 py-2">Cadastro</th>
              <th className="px-3 py-2">Sentença</th>
              <th className="px-3 py-2">Situação</th>
            </tr>
          </thead>
          <tbody>
            {s.cadastros.map((c) => (
              <tr key={c.sentenca} className="border-b border-gray-100">
                <td className="px-3 py-2 font-medium text-gray-900">{c.rotulo}</td>
                <td className="px-3 py-2 font-mono">{c.sentenca}</td>
                <td className="px-3 py-2">{c.ativa ? "Ligada" : "Desligada neste servidor"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Secao>
  );
}

function Codigo({ s }: { s: SituacaoDoRm }) {
  const endereco = s.endereco ?? "https://<servidor-do-rm>/wsConsultaSQL/IwsConsultaSQL";
  const curl = [
    `curl -u "USUARIO:SENHA" -H "Content-Type: text/xml; charset=utf-8" \\`,
    `  -H 'SOAPAction: "http://www.totvs.com/IwsConsultaSQL/RealizarConsultaSQL"' \\`,
    `  -d '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tot="http://www.totvs.com/"><soap:Body><tot:RealizarConsultaSQL><tot:codSentenca>BPM.CONTR.005</tot:codSentenca><tot:codColigada>1</tot:codColigada><tot:codSistema>T</tot:codSistema><tot:codUsuario>USUARIO</tot:codUsuario><tot:parameters>P_DT_EMI_INICIAL=01/01/2027;P_DT_EMI_FINAL=31/01/2027;IDENTIFICADOR=0</tot:parameters></tot:RealizarConsultaSQL></soap:Body></soap:Envelope>' \\`,
    `  "${endereco}"`,
  ].join("\n");
  return (
    <Secao titulo="Código">
      <p className="text-sm text-gray-700">
        A chamada de uma sentença em curl, para usar fora do SIG, com o usuário e a senha de quem a usar (nunca os do SIG). A resposta traz as linhas no
        elemento RealizarConsultaSQLResult, um Resultado por linha.
      </p>
      <div className="flex items-start gap-2 rounded-sm border border-gray-200 bg-gray-50 p-3">
        <pre className="min-w-0 flex-1 overflow-x-auto text-xs text-gray-800">{curl}</pre>
        <BotaoCopiar texto={curl} rotulo="o código" />
      </div>
    </Secao>
  );
}
