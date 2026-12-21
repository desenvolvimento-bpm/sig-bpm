"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { Erro } from "@/app/cenarios/components/CenarioDialog";

import { plannixService, type SituacaoDoPlannix } from "../services/conectividadeService";
import { BotaoCopiar, Secao } from "./pecas";

/**
 * A aba Plannix da tela Externo (17/12/2026, pedido do Adão): a API do Plannix, de onde vêm os Projetos, a Produção, a
 * Expedição e a Montagem do Fechamento Mensal (a origem Plannix do Importar) — o endereço, se a chave está configurada (nunca a
 * chave, que fica no .env do servidor), o Testar Chave, as rotas das importações com a regra de cada uma e o código da chamada.
 */
export function Plannix() {
  const situacao = useQuery({ queryKey: ["conectividade", "externo", "plannix"], queryFn: plannixService.situacao });
  const s = situacao.data;
  if (situacao.isError) return <Erro erro={mensagemDeErro(situacao.error, "Erro ao carregar a conexão com o Plannix.")} />;
  if (!s) return <div className="h-96 animate-pulse rounded-sm bg-gray-100" />;
  return (
    <div className="space-y-4">
      <InformacoesGerais s={s} />
      <RotasDasImportacoes s={s} />
      <Codigo s={s} />
    </div>
  );
}

const dataEHora = (x: string) => new Date(x).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function InformacoesGerais({ s }: { s: SituacaoDoPlannix }) {
  const teste = useMutation({ mutationFn: plannixService.testar });
  const Icone = s.configurado ? ShieldCheck : ShieldAlert;
  const t = teste.data;
  return (
    <Secao titulo="Informações Gerais">
      <div className="flex flex-wrap items-start gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
        <Icone className="mt-0.5 size-5 shrink-0 text-gray-700" />
        <div className="min-w-0 flex-1 space-y-1">
          <p>
            <strong className="font-semibold text-gray-900">Endereço:</strong> <span className="font-mono">{s.endereco}</span>
          </p>
          <p>
            <strong className="font-semibold text-gray-900">Chave Configurada:</strong> {s.configurado ? "Sim" : "Não"}
            {s.configurado ? " (a chave nunca aparece)" : " (a variável PLANNIX_API_KEY, no .env do backend: o TI configura)"}.
          </p>
        </div>
        <Button type="button" variant="outline" className="rounded-sm" disabled={teste.isPending || !s.configurado} onClick={() => teste.mutate()}>
          <KeyRound className="size-4" />
          {teste.isPending ? "Testando…" : "Testar Chave"}
        </Button>
      </div>
      {t ? (
        <p className="text-sm text-gray-700">
          <strong className="font-semibold text-gray-900">Atendido</strong> em {t.ms.toLocaleString("pt-BR")} ms: a chave vale
          {t.cliente ? `, para o cliente ${t.cliente}` : ""}, {t.validadeDaChave ? `até ${dataEHora(t.validadeDaChave)}` : "sem data de vencimento"}.
        </p>
      ) : null}
      <Erro erro={teste.isError ? mensagemDeErro(teste.error, "Não foi possível testar a chave.") : null} />
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        {(
          [
            ["Sistema", "Plannix, o sistema da produção da BPM (projeto, fabricação, logística e montagem das peças). A API é só de leitura: o SIG não muda nada nele."],
            [
              "Chave de API",
              "A da BPM no Plannix, enviada pelo Davi Dagostim, do Planejamento. Fica só no .env do servidor do SIG (nunca no banco, nas telas, no git ou no log), e vai em toda chamada no cabeçalho Authorization.",
            ],
            [
              "Limite",
              `O Plannix atende até 2 consultas ao mesmo tempo para a BPM inteira, somando o SIG e o Planejamento: o SIG faz uma por vez. Passou disso, o Plannix pede uma espera; o SIG espera ${s.esperaDoLimiteSegundos} segundos e tenta de novo, até ${s.tentativas} tentativas. A chave recusada não se repete.`,
            ],
            [
              "Peças",
              "Cada peça física tem um Código Controle no Plannix; o SIG grava uma linha por peça, com o código, nas listas do mês, na linha do produto dela no cadastro Produtos (Cadastros Gerais › Controladoria). Não grava o CPF e o CNPJ dos clientes, o motorista, as placas nem o preço de venda.",
            ],
            [
              "Uso no SIG",
              "Fechamento Mensal / Importações: a origem Plannix do Importar Dados e do Importar ou Reimportar da linha dos Projetos, da Produção, da Expedição e da Montagem, em competência aberta.",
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

function RotasDasImportacoes({ s }: { s: SituacaoDoPlannix }) {
  return (
    <Secao titulo="Rotas das Importações">
      <p className="text-sm text-gray-700">
        As rotas do Plannix de onde vêm os dados do mês da origem Plannix (Fechamento Mensal / Importações), uma consulta por tipo, pelo período do mês. As
        peças vão direto para o SIG, pelas regras da planilha LISTAS REALIZADO (OPERAÇÃO), com a linha de cada produto do cadastro Produtos (Cadastros
        Gerais › Controladoria): o produto sem linha numa lista fica fora dela.
      </p>
      <div className="overflow-x-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
        <table className="tabela-sig w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs font-bold text-gray-900">
              <th className="px-3 py-2">Importação</th>
              <th className="px-3 py-2">Rota</th>
              <th className="px-3 py-2">Parâmetros</th>
              <th className="px-3 py-2">O Que Entra</th>
            </tr>
          </thead>
          <tbody>
            {s.importacoes.map((i) => (
              <tr key={i.tipo} className="border-b border-gray-100 align-top">
                <td className="px-3 py-2 font-medium text-gray-900">{i.rotulo}</td>
                <td className="px-3 py-2 font-mono">/bi/{i.rota}</td>
                <td className="px-3 py-2 font-mono text-xs">{i.parametros.join("; ")}</td>
                <td className="px-3 py-2">{i.regra}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Secao>
  );
}

function Codigo({ s }: { s: SituacaoDoPlannix }) {
  const curl = [`curl -H "Authorization: Bearer SUA_CHAVE" \\`, `  "${s.endereco}/bi/producao?dataInicial=2026-11-01&dataFinal=2026-11-30"`].join("\n");
  return (
    <Secao titulo="Código">
      <p className="text-sm text-gray-700">
        A chamada de uma rota em curl, para usar fora do SIG, com a chave de quem a usar (nunca a do SIG). A resposta é a lista das linhas, em JSON. Respeite o
        limite: uma consulta por vez.
      </p>
      <div className="flex items-start gap-2 rounded-sm border border-gray-200 bg-gray-50 p-3">
        <pre className="min-w-0 flex-1 overflow-x-auto text-xs text-gray-800">{curl}</pre>
        <BotaoCopiar texto={curl} rotulo="o código" />
      </div>
    </Secao>
  );
}
