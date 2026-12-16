"use client";

import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ListTree } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RodapeComMeses, type NavegacaoDosMeses } from "@/components/shared/NavegacaoDosMeses";
import { plural } from "@/lib/texto";

import { BalanceteDialog } from "../../competencias/[anoMes]/dre/components/BalanceteDialog";
import { TabelaLancamentos } from "../../competencias/[anoMes]/dre/components/DetalheDialog";
import type { LancamentoDetalhe } from "../../competencias/[anoMes]/dre/services/dreService";
import { MemoriaDaReceita } from "../../competencias/[anoMes]/receita-previa/components/MemoriaCalculoDialog";
import { ROTULO_NATUREZA } from "../../competencias/[anoMes]/receita-previa/services/receitaPreviaService";
import { mensagemDeErro, relatoriosService, type ExtratoDaLinha, type ReceitaDeServicosDaLinha } from "../services/relatoriosService";

const reais = (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

/**
 * O extrato de um valor da aba Linhas (02/12/2026, pedido do Adão): os grupos de lançamentos (a conta, o centro de custo e a filial do
 * balancete) ou a Receita Prévia que formaram o valor de um item da DRE (ou de um total, pelos itens dele) da linha no mês, com o passo da
 * etapa Linhas de cada um. São os valores gravados com as linhas, congelados com o fechamento. Com `destacaSemTarefa` (a etapa Linhas do
 * Fechamento Mensal), os que vieram pelo Rateio sem Tarefa ficam destacados (a borda vermelha à esquerda), com o total deles; a aba Linhas
 * dos Resultados Empresariais ficou sem o destaque em 07/12/2026 (pedido do Adão). Com `rateios` (07/12/2026: a aba Rateios por Linha das
 * Premissas do Realizado por Obra, que busca pelo `buscar` dela), só os movimentos rateados entre as obras da linha.
 *
 * O Balancete de cada grupo (02/12/2026, pedido do Adão): os movimentos do balancete da conta, no centro e na filial do grupo, no modal
 * Balancete dos extratos da DRE — com os Itens e o Contestar, pelas regras das Contestações de Gastos. O servidor recorta o extrato: só os
 * movimentos que o usuário consulta (o departamento dele, os centros dele, as informações sensíveis).
 *
 * As receitas das linhas de Serviços (08/12/2026, pedido do Adão), no lugar das linhas "Receita Prévia": na Vedação e nas complementares,
 * a tabela dos andamentos e das receitas das medições da linha (a memória de cálculo da Receita Prévia); na Montagem, o saldo — os
 * lançamentos de serviços de montagem, menos os impostos (na receita líquida), a Vedação e as complementares —, com os lançamentos (a conta
 * abre o Balancete). No centro do rodapé, o mês anterior e o seguinte (`navegacao`, 08/12/2026).
 */
export function ExtratoDaLinhaDialog({
  ano,
  mes,
  rotuloDoMes,
  linhaId,
  nomeDaLinha,
  codigo,
  descricao,
  destacaSemTarefa = false,
  rateios = false,
  buscar = relatoriosService.extratoDaLinha,
  navegacao,
  onFechar,
}: {
  ano: number;
  mes: number;
  rotuloDoMes: string;
  linhaId: string;
  nomeDaLinha: string;
  codigo: string;
  descricao: string;
  destacaSemTarefa?: boolean;
  rateios?: boolean;
  buscar?: (ano: number, mes: number, linha: string, codigo: string) => Promise<ExtratoDaLinha>;
  /** O mês anterior e o seguinte do mesmo valor (08/12/2026), no centro do rodapé. */
  navegacao?: NavegacaoDosMeses | null;
  onFechar: () => void;
}) {
  const consulta = useQuery({ queryKey: ["relatorios", "linhas", "extrato", rateios, ano, mes, linhaId, codigo], queryFn: () => buscar(ano, mes, linhaId, codigo) });
  const d = consulta.data;
  const varios = d ? new Set(d.linhas.map((x) => x.item)).size > 1 : false;
  const [balancete, setBalancete] = useState<ExtratoDaLinha["linhas"][number] | null>(null);
  // O Balancete de um lançamento do saldo da Montagem (08/12/2026): o da Receita Bruta de Montagem de Serviços.
  const [doSaldo, setDoSaldo] = useState<LancamentoDetalhe | null>(null);
  const anoMes = `${ano}-${String(mes).padStart(2, "0")}`;
  // Só os grupos de uma conta do balancete abrem o Balancete (a Receita Prévia, não).
  const comBalancete = (x: ExtratoDaLinha["linhas"][number]) => !!x.reduzido && x.passo !== "RECEITA" && x.passo !== "UNIDADE";
  const receita = d && !d.semExtrato ? (d.receitaDeServicos ?? null) : null;
  if (doSaldo && receita?.tipo === "SALDO") {
    return (
      <BalanceteDialog
        anoMes={anoMes}
        linha={doSaldo.linha ?? receita.itemDosLancamentos}
        visao={{ unidade: 3 }}
        rotuloMes={rotuloDoMes}
        lancamento={doSaldo}
        onVoltar={() => setDoSaldo(null)}
      />
    );
  }
  if (balancete && d) {
    return (
      <BalanceteDialog
        anoMes={anoMes}
        linha={balancete.codigoDoItem}
        visao={{ unidade: d.unidade }}
        rotuloMes={rotuloDoMes}
        lancamento={{
          id: "",
          filial: balancete.filial ?? 0,
          centro: balancete.codigoCentro ? { codigoRM: balancete.codigoCentro, nome: balancete.nomeDoCentro } : null,
          conta: { reduzido: balancete.reduzido!, descricao: balancete.descricaoDaConta ?? "" },
          contaAdotada: null,
          balde: null,
          alocacao: null,
          valor: String(balancete.valor),
          parcela: String(balancete.valor),
        }}
        onVoltar={() => setBalancete(null)}
      />
    );
  }
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      {/* Com a tabela das medições ou o saldo da Montagem (08/12/2026), mais largo. */}
      <DialogContent className={`max-h-[90vh] overflow-y-auto rounded-sm ${receita ? "sm:max-w-7xl" : "sm:max-w-6xl"}`}>
        <DialogHeader>
          <DialogTitle>
            {rateios ? "Extrato do Rateio" : "Extrato da Linha"}: {nomeDaLinha} · {descricao} · {rotuloDoMes}
          </DialogTitle>
          <DialogDescription>
            {receita?.tipo === "PREVIA" ? (
              "As medições da linha na Receita Prévia de Serviços, com o andamento e as receitas de cada uma, como foram apuradas: elas formam o valor."
            ) : receita?.tipo === "SALDO" ? (
              `O saldo da receita de serviços: os lançamentos de serviços de montagem, menos ${receita.impostos !== null ? "os impostos, " : ""}a Vedação e as complementares (o valor de cada linha no mesmo item). A conta de um lançamento abre o Cubo Contábil dela no mês.`
            ) : (
              <>
                {rateios
                  ? "Os movimentos rateados entre as obras da linha (sem a parte que foi direto às obras pela tarefa dos centros de obra), por conta, centro de custo e filial, com o passo da etapa Linhas de cada um."
                  : "Os movimentos que formaram o valor, por conta, centro de custo e filial, com o passo da etapa Linhas de cada um."}
                {destacaSemTarefa ? " Os que vieram pelo Rateio sem Tarefa (os custos dos centros de obra sem tarefa com linha na coluna) estão destacados." : ""} “Cubo Contábil” abre os
                movimentos de cada um.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        {consulta.isError ? (
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar o extrato.")}</p>
        ) : consulta.isPending || !d ? (
          <div className="h-48 animate-pulse rounded-sm bg-gray-100" />
        ) : d.semExtrato ? (
          <p className="rounded-sm border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
            As linhas de {d.competencia} foram gravadas antes do extrato: ele aparece depois que a etapa Linhas da competência for gravada de novo.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-gray-700">
              <span>
                Total: <span className="font-semibold text-gray-900">{reais(d.total)}</span>
              </span>
              {destacaSemTarefa ? (
                <span>
                  Pelo Rateio sem Tarefa: <span className="font-semibold text-gray-900">{reais(d.rateioSemTarefa)}</span>
                </span>
              ) : null}
              {!d.recortado && Math.abs(d.total - d.gravado) >= 0.01 ? <span>O valor gravado na linha é {reais(d.gravado)}.</span> : null}
            </div>
            {d.recortado ? (
              <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
                Só os movimentos do seu recorte (os seus departamentos ou centros de custo, e as informações sensíveis que o seu perfil vê): o total
                deles é {reais(d.total)}, e o valor gravado na linha, {reais(d.gravado)}.
              </p>
            ) : null}
            {receita?.tipo === "PREVIA" ? (
              <MedicoesDaLinha anoMes={anoMes} receita={receita} />
            ) : receita?.tipo === "SALDO" ? (
              <SaldoDaMontagem receita={receita} nomeDaLinha={nomeDaLinha} valorDaLinha={d.total} onBalancete={setDoSaldo} />
            ) : (
              <div className="max-h-[60vh] overflow-auto rounded-sm border border-gray-200 bg-white [--topo-tabela:0px]">
                <table className="tabela-sig w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="px-3 text-left text-xs font-bold">Passo</th>
                      {varios ? <th className="px-3 text-left text-xs font-bold">Item</th> : null}
                      <th className="px-3 text-left text-xs font-bold">Conta</th>
                      <th className="px-3 text-left text-xs font-bold">Centro de Custo</th>
                      <th className="px-3 text-left text-xs font-bold">Filial</th>
                      <th className="px-3 text-left text-xs font-bold">Tarefas</th>
                      <th className="px-3 text-right text-xs font-bold">Valor (R$)</th>
                      <th className="px-3 text-right text-xs font-bold">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.linhas.map((x, k) => {
                      const semTarefa = destacaSemTarefa && x.passo === "SEM_TAREFA";
                      return (
                        <tr key={k} className="border-t border-gray-100">
                          <td className={`px-3 py-1.5 whitespace-nowrap ${semTarefa ? "border-l-4 border-l-red-600 font-semibold text-gray-900" : "text-gray-700"}`}>{x.rotuloDoPasso}</td>
                          {varios ? <td className="px-3 py-1.5 text-gray-700">{x.item}</td> : null}
                          <td className="px-3 py-1.5 text-gray-700">{x.conta ?? "—"}</td>
                          <td className="px-3 py-1.5 text-gray-700">{x.centro ?? "—"}</td>
                          <td className="px-3 py-1.5 text-gray-700">{x.filial ?? "—"}</td>
                          <td className="px-3 py-1.5 text-gray-700">{x.tarefas ?? ""}</td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{reais(x.valor)}</td>
                          <td className="px-3 py-1 text-right whitespace-nowrap">
                            {comBalancete(x) ? (
                              <button
                                type="button"
                                onClick={() => setBalancete(x)}
                                title="Os movimentos do Cubo Contábil da conta, no centro de custo e na filial"
                                className="inline-flex items-center gap-1 rounded-sm border border-gray-300 px-2 py-0.5 text-xs text-gray-800 hover:bg-gray-100"
                              >
                                <ListTree className="size-3.5" />
                                Cubo Contábil
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                    {d.linhas.length === 0 ? (
                      <tr>
                        <td colSpan={varios ? 8 : 7} className="px-3 py-4 text-center text-gray-500">
                          Nenhum movimento neste valor.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        {/* O mês anterior e o seguinte (08/12/2026, pedido do Adão), no centro do rodapé, preso embaixo; também enquanto o mês carrega. */}
        {navegacao?.anterior || navegacao?.proximo ? <RodapeComMeses navegacao={navegacao} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/** A tabela dos andamentos e das receitas das medições da linha (a Vedação e as complementares), uma por natureza da Receita Prévia. */
function MedicoesDaLinha({ anoMes, receita }: { anoMes: string; receita: Extract<ReceitaDeServicosDaLinha, { tipo: "PREVIA" }> }) {
  return (
    <div className="space-y-3">
      {receita.naturezas.map((n) => (
        <div key={n} className="space-y-2 rounded-sm border border-gray-200 p-3">
          <p className="text-sm font-bold text-gray-900">Receita Prévia · {ROTULO_NATUREZA[n]}</p>
          <MemoriaDaReceita anoMes={anoMes} unidade={3} natureza={n} linha={receita.linha} embutida />
        </div>
      ))}
    </div>
  );
}

/**
 * O saldo da Montagem: os lançamentos de serviços de montagem, menos os impostos (na receita líquida), a Vedação, as complementares (cada
 * uma abaixo do total delas) e a Sem Linha, se houver; a conferência com o valor da linha; e os lançamentos, cuja conta abre o Balancete.
 */
function SaldoDaMontagem({
  receita,
  nomeDaLinha,
  valorDaLinha,
  onBalancete,
}: {
  receita: Extract<ReceitaDeServicosDaLinha, { tipo: "SALDO" }>;
  nomeDaLinha: string;
  valorDaLinha: number;
  onBalancete: (l: LancamentoDetalhe) => void;
}) {
  const soma = (xs: Array<{ valor: number }>) => xs.reduce((t, x) => t + x.valor, 0);
  const vedacao = soma(receita.vedacao);
  const complementares = soma(receita.complementares);
  const calculado = receita.totalDosLancamentos - (receita.impostos ?? 0) - vedacao - complementares - receita.semLinha;
  const fecha = Math.abs(calculado - valorDaLinha) <= 0.05;
  // Uma parcela que sai do saldo e, abaixo dela, as linhas que a formam (só quando são mais de uma).
  const parcela = (rotulo: string, valor: number, linhas: Array<{ nome: string; valor: number }> = []) => (
    <Fragment key={rotulo}>
      <tr className="border-t border-gray-100">
        <td className="px-3 py-1.5 text-gray-700">(−) {rotulo}</td>
        <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{reais(valor)}</td>
      </tr>
      {linhas.length > 1
        ? linhas.map((l) => (
            <tr key={l.nome}>
              <td className="py-1 pr-3 pl-10 text-xs text-gray-500">{l.nome}</td>
              <td className="px-3 py-1 text-right text-xs whitespace-nowrap text-gray-500">{reais(l.valor)}</td>
            </tr>
          ))
        : null}
    </Fragment>
  );
  return (
    <div className="space-y-3">
      <div className="rounded-sm border border-gray-200 bg-white">
        <table className="tabela-sig w-full border-collapse text-sm [--topo-tabela:0px]">
          <thead>
            <tr>
              <th className="px-3 text-left text-xs font-bold">Composição do Saldo</th>
              <th className="px-3 text-right text-xs font-bold">Valor (R$)</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-gray-100">
              <td className="px-3 py-1.5 text-gray-700">Lançamentos de Serviços de Montagem</td>
              <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{reais(receita.totalDosLancamentos)}</td>
            </tr>
            {receita.impostos !== null ? parcela("Impostos", receita.impostos) : null}
            {receita.vedacao.length ? parcela(receita.vedacao.length === 1 ? receita.vedacao[0].nome : "Vedação", vedacao, receita.vedacao) : null}
            {receita.complementares.length ? parcela("Complementares", complementares, receita.complementares) : null}
            {Math.abs(receita.semLinha) >= 0.005 ? parcela("Sem Linha", receita.semLinha) : null}
            <tr className="border-y border-gray-300 font-bold text-gray-900">
              <td className="px-3 py-1.5">Saldo · {nomeDaLinha}</td>
              <td className="px-3 py-1.5 text-right whitespace-nowrap">{reais(calculado)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className={`flex items-center gap-2 rounded-sm border p-3 text-sm ${fecha ? "border-green-200 bg-green-50 text-green-800" : "border-yellow-200 bg-yellow-50 text-yellow-800"}`}>
        {fecha ? <CheckCircle2 className="size-4 shrink-0" /> : <AlertTriangle className="size-4 shrink-0" />}
        Saldo: {reais(calculado)} · valor da linha: {reais(valorDaLinha)}
      </div>
      <div className="space-y-2 rounded-sm border border-gray-200 p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-gray-900">Lançamentos de Serviços de Montagem</p>
            <p className="text-xs text-gray-500">
              os da Receita Bruta de Montagem de Serviços, no sinal da DRE · {receita.lancamentos.length} {plural(receita.lancamentos.length, "lançamento", "lançamentos")}
            </p>
          </div>
          <p className="text-sm font-bold">{reais(receita.totalDosLancamentos)}</p>
        </div>
        {receita.lancamentos.length ? (
          <TabelaLancamentos lancamentos={receita.lancamentos} multiplica onDocumentos={onBalancete} />
        ) : (
          <p className="text-xs text-gray-500">Nenhum lançamento.</p>
        )}
      </div>
    </div>
  );
}
