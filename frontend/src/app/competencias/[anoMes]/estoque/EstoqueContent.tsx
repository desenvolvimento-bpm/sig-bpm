"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Calculator, Info } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { Button } from "@/components/ui/button";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Vazio } from "@/components/shared/Estados";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { contagem, Destaque, TabelaComDestaque } from "@/app/cenarios/components/DestaqueDaAba";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { AvisoCongelado } from "../../components/AvisoCongelado";
import { dataHora, lerAnoMes, moeda } from "../utils/formatacao";
import { estoqueService, mensagemDeErro, ROTULO_CRITERIO_ESTOQUE, type SaldoEstoque } from "./services/estoqueService";

const m3 = (v: string) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const ROTULO_MEDIA: Record<string, string> = { ESTRUTURA: "Estrutura", ALVEOLARES: "Alveolares", ESTACAS: "Estacas", GERAL: "Geral" };

/** Coluna de número à direita: ordena pelo valor e filtra pelo texto formatado como na célula. */
function numerica(chave: string, rotulo: string, campo: (s: SaldoEstoque) => string, formato: (v: string) => string): Coluna<SaldoEstoque> {
  return { chave, rotulo, tipo: "numero", alinhamento: "direita", valor: (s) => Number(campo(s)), texto: (s) => formato(campo(s)) };
}

/** A valoração do saldo: o critério do cálculo do SIG ou, com o Saldo do Estoque do TOTVS RM (15/12/2026), o custo do RM. */
const valoracao = (s: SaldoEstoque, doRm: boolean) => (s.criterio ? ROTULO_CRITERIO_ESTOQUE[s.criterio] ?? s.criterio : doRm ? "Custo do RM" : null);

const colunasDoEstoque = (doRm: boolean): Coluna<SaldoEstoque>[] => [
  { chave: "obra", rotulo: "Obra", valor: (s) => s.obra, texto: (s) => (s.nomeObra !== s.obra ? `${s.obra} ${s.nomeObra}` : s.obra) },
  { chave: "linha", rotulo: "Linha", valor: (s) => s.linha },
  numerica("movimentoVolume", "Movimento (m³)", (s) => s.movimentoVolume, m3),
  numerica("movimentoValor", "Movimento (R$)", (s) => s.movimentoValor, moeda),
  { chave: "valoracao", rotulo: "Valoração", valor: (s) => valoracao(s, doRm) },
  numerica("saldoVolume", "Saldo (m³)", (s) => s.saldoVolume, m3),
  numerica("saldoValor", "Saldo (R$)", (s) => s.saldoValor, moeda),
  numerica("precoMedio", "R$/m³", (s) => s.precoMedio, moeda),
];

export function EstoqueContent() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/competencias/${anoMes}/estoque`);
  const periodo = lerAnoMes(anoMes);
  const queryClient = useQueryClient();
  const [avisos, setAvisos] = useState<string[]>([]);

  const estoque = useQuery({
    queryKey: ["estoque", anoMes],
    queryFn: () => estoqueService.consultar(anoMes),
    enabled: periodo !== null,
  });
  const apurar = useMutation({
    mutationFn: () => estoqueService.apurar(anoMes),
    onSuccess: (r) => {
      setAvisos(r.avisos ?? []);
      toast.success("Saldo de estoque apurado.");
      queryClient.setQueryData(["estoque", anoMes], r);
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível apurar.")),
  });

  const dados = estoque.data;
  const saldos = useMemo(() => dados?.saldos ?? [], [dados]);
  const doRm = dados?.doRm ?? null;
  const COLUNAS = useMemo(() => colunasDoEstoque(!!doRm), [doRm]);
  // Todos os saldos; o recorte é pelos filtros dos rótulos.
  const tabela = useTabelaFiltravel(saldos, COLUNAS);

  if (!periodo) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">Competência inválida na URL: {anoMes}.</p>
      </div>
    );
  }
  const bloqueada = dados?.competencia.status === "FECHADA" || dados?.congelado;

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Estoque Prévio"
        selo={
          dados?.congelado || dados?.competencia.status === "FECHADA" ? (
            <AvisoCongelado anoMes={anoMes} fechada={dados?.competencia.status === "FECHADA"} oQue="do saldo de estoque" />
          ) : null
        }
        comoUsar={
          <ul>
            <li>A tela Prévias (Prévias de Receita e Estoque) tem duas abas: Receita (a receita prévia do mês) e Estoque (esta, com o saldo de estoque prévio).</li>
            <li>Os cards no alto trazem o saldo de cada linha (Estrutura, Alveolares, Estacas) e o geral, em m³ e em reais, com o Preço Médio (com o saldo do TOTVS RM, o Custo Médio).</li>
            <li>Use os filtros nos rótulos das colunas; nas colunas de Movimento, por exemplo, para ver só as obras que se moveram no mês. A coluna Valoração diz como o saldo da obra foi valorado.</li>
            <li>A tabela dos saldos tem o nome, Saldos por Obra, no rótulo da primeira coluna (a descrição, na dica dele) e, acima dela, a barra da tabela — a contagem dos saldos e o “Exportar” (Excel ou PDF, o que está filtrado), só com o ícone —, que flutua sobre a tabela ao rolar a tela, com os rótulos das colunas presos logo abaixo e, com a tela rolada, o Voltar ao Topo no fim.</li>
            <li>
              Use “Apurar Estoque” para apurar o saldo. Com o Saldo do Estoque do TOTVS RM importado no mês (Fechamento Mensal › Importações), o saldo é a
              posição das peças acabadas do RM no último dia do mês, com o volume e o valor de custo do RM, e o movimento é a diferença para o saldo
              anterior; sem ele, o saldo do mês anterior mais a produção, menos a expedição, valorado pelo preço do contrato. O mês seguinte parte dele.
              As peças de uma linha de Serviços (as que a origem Plannix traz quando o produto está numa linha de Serviços em Cadastros Gerais ›
              Controladoria › Produtos) não entram no estoque: ele é o das fábricas, a Matriz e a Filial.
            </li>
            <li>Depois da apuração, a aba fica congelada: o que mudar só entra ao reapurar a competência, na tela Resultados.</li>
          </ul>
        }
        sobre={
          <p>
            O saldo de estoque das peças acabadas por obra e linha. Com o Saldo do Estoque do TOTVS RM em vigor no mês, é a posição do RM no último dia
            do mês (a ficha físico-financeira), com o valor de custo do RM; sem ele, o saldo do mês anterior mais a produção, menos a expedição. Serve
            para conferência e não entra no resultado. O primeiro mês da ferramenta parte do saldo inicial importado (a aba Estoque (2025) ou o RM).{" "}
            {dados?.apuradoEm ? `Apurado em ${dataHora(dados.apuradoEm)}.` : "Ainda não apurado."}
          </p>
        }
        acoes={
          !bloqueada && dados ? (
            <PermissionGuard permission="previas.estoque:editar">
              <Button
                type="button"
                onClick={() => apurar.mutate()}
                disabled={apurar.isPending}
                className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm"
              >
                <Calculator className="size-4" />
                {apurar.isPending ? "Apurando…" : dados.apuradoEm ? "Apurar de Novo" : "Apurar Estoque"}
              </Button>
            </PermissionGuard>
          ) : null
        }
      />

      {/* Com o Saldo do Estoque do TOTVS RM, o aviso só aparece quando a tabela é de antes da importação (16/12/2026, pedido do Adão). */}
      {doRm ? (
        dados?.apuradoEm && new Date(dados.apuradoEm) < new Date(doRm.importadoEm) ? (
          <div className="flex items-center gap-2 rounded-sm border border-gray-200 bg-gray-50 p-4">
            <Info className="size-4 shrink-0 text-gray-500" />
            <p className="text-sm text-gray-600">
              {dados.congelado
                ? "O saldo da tabela é de antes da importação do Saldo do Estoque do TOTVS RM e está congelado pela apuração: reapure a competência (tela Resultados) para aplicar a posição do RM."
                : "O saldo da tabela é de antes da importação do Saldo do Estoque do TOTVS RM: apure o estoque de novo."}
            </p>
          </div>
        ) : null
      ) : dados?.inicial ? (
        <div className="flex items-center gap-2 rounded-sm border border-gray-200 bg-gray-50 p-4">
          <Info className="size-4 shrink-0 text-gray-500" />
          <p className="text-sm text-gray-600">Primeiro mês da ferramenta: parte do saldo inicial importado, em vez do saldo do mês anterior.</p>
        </div>
      ) : null}
      {avisos.length > 0 ? (
        <div className="flex items-start gap-2 rounded-sm border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <ul>{avisos.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      ) : null}

      {estoque.isError ? (
        <div className="rounded-sm border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{mensagemDeErro(estoque.error, "Erro ao carregar o estoque.")}</p>
        </div>
      ) : estoque.isPending ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : dados && dados.saldos.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {dados.medias.map((m) => (
              <div key={m.linha} className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white p-4">
                <p className="text-xs font-bold text-gray-600">{ROTULO_MEDIA[m.linha] ?? m.linha}</p>
                <p className="mt-1 text-xl font-extrabold text-gray-900">{m3(m.volume)} m³</p>
                <p className="text-sm text-gray-700">{moeda(m.valor)}</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {doRm ? "Custo Médio" : "Preço Médio"} {moeda(m.precoMedio)}/m³
                </p>
              </div>
            ))}
          </div>

          {/* Os saldos (21/11/2026, pedido do Adão: o padrão das telas com tabela, como os Investimentos dos Cenários Analíticos). */}
          <TabelaComDestaque
            destaque={
              <Destaque
                titulo="Saldos por Obra"
                descricao={
                  doRm
                    ? "A posição do TOTVS RM no fim do mês, por obra e linha, com o valor de custo do RM e o movimento do mês (a diferença para o saldo anterior)."
                    : "O saldo do mês anterior mais a produção, menos a expedição, por obra e linha, com o movimento do mês e a valoração."
                }
                texto={contagem(tabela.total, tabela.totalGeral, ["saldo", "saldos"])}
              >
                <ExportarTabela titulo={`Estoque Prévio · ${anoMes.slice(5)}/${anoMes.slice(0, 4)}`} colunas={COLUNAS} linhas={tabela.filtradas} />
              </Destaque>
            }
            larguras={[230, 140, 140, 160, 190, 130, 160, 130]}
            cabecalho={tabela.linhaDoCabecalho}
            corpo={
              <>
                {saldos.length > 0 && tabela.total === 0 ? <SemResultado colunas={COLUNAS.length} onLimpar={tabela.limpar} /> : null}
                {tabela.visiveis.map((s) => (
                  <tr key={`${s.obra}|${s.linha}`} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-gray-900">{s.obra}</div>
                      {s.nomeObra !== s.obra ? (
                        <div className="text-xs break-words text-gray-500" title={s.nomeObra}>
                          {s.nomeObra}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-1.5 text-gray-700">{s.linha}</td>
                    <td className="px-3 py-1.5 text-right text-gray-700">{m3(s.movimentoVolume)}</td>
                    <td className="px-3 py-1.5 text-right text-gray-700">{moeda(s.movimentoValor)}</td>
                    <td className="px-3 py-1.5 text-xs break-words text-gray-600">
                      {valoracao(s, !!doRm) ?? "—"}
                      {s.precoMovimento ? <div className="whitespace-nowrap">{moeda(s.precoMovimento)}/m³</div> : null}
                    </td>
                    <td className="px-3 py-1.5 text-right text-gray-700">{m3(s.saldoVolume)}</td>
                    <td className="px-3 py-1.5 text-right text-gray-700">{moeda(s.saldoValor)}</td>
                    <td className="px-3 py-1.5 text-right text-gray-600">{moeda(s.precoMedio)}</td>
                  </tr>
                ))}
              </>
            }
          />
        </>
      ) : (
        <div className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
          Nenhum saldo ainda. Apure o estoque: com o Saldo do Estoque do TOTVS RM importado no mês, a posição do RM; sem ele, o mês anterior precisa
          ter saldo — ou, no primeiro mês da ferramenta, o saldo inicial precisa estar importado.
        </div>
      )}
    </div>
  );
}
