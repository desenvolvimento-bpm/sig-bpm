"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExportarDoModal, type TabelaDoModal } from "@/components/shared/ExportarDoModal";
import { navegacaoEntre, RodapeComMeses } from "@/components/shared/NavegacaoDosMeses";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { cenariosService, type ComposicaoDoValor, type RegrasDeRateioDoCenario } from "../services/cenariosService";
import { RegrasDeRateioDoCenarioDialog } from "./RegrasDeRateioDoCenarioDialog";

const reais = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const numero = (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`;

/** A ordem das seções: as diretas, os rateios (na ordem das chaves) e o ajuste à DRE gravada. */
const ORDEM = ["DIRETA", "PROJETO", "PRODUCAO", "METALURGIA", "ARMADURA", "ACOMPANHAMENTO", "LOGISTICA", "AJUSTE"];
const NOME_DO_RATEIO: Record<string, string> = { PROJETO: "Projeto", PRODUCAO: "Produção", METALURGIA: "Metalurgia", ARMADURA: "Armadura", ACOMPANHAMENTO: "Acompanhamento", LOGISTICA: "Logística" };
/** Os passos em destaque (a borda esquerda vermelha): o que não foi a nenhuma linha e o que fica fora da DRE. */
const EM_DESTAQUE = new Set(["SEM_LINHA", "FORA"]);
/** Os grupos de centros fora do recorte do perfil, que o servidor manda somados. */
const FORA_DO_RECORTE = "Outros Centros de Custo (fora do seu recorte)";

type Tipo = ComposicaoDoValor["tipo"];
type Parte = ComposicaoDoValor["linhas"][number];
type Secao = { alocacao: string; titulo: string; texto: string; partes: Parte[]; total: number };

/** O título de uma seção: Alocações Diretas, Alocações Indiretas · Rateio: Produção ou Ajuste à DRE Gravada (nos grupos, Reajustes da DRE). */
const tituloDa = (a: string, tipo: Tipo) =>
  a === "DIRETA" ? "Alocações Diretas" : a === "AJUSTE" ? (doGrupo(tipo) ? "Reajustes da DRE" : "Ajuste à DRE Gravada") : `Alocações Indiretas · Rateio: ${NOME_DO_RATEIO[a] ?? a}`;
/** As abas de um grupo de centros: a linha dele em Departamentos e as contas dele em Centros de Custo. */
const doGrupo = (tipo: Tipo) => tipo === "DEPARTAMENTO" || tipo === "CENTRO";

/**
 * O destino das partes nas chaves de rateio, para o percentual do mês no texto da seção (só com uma unidade): a Matriz e a Filial pela
 * unidade; em Serviços, a Montagem (CSM) ou a Complementar (CSC), pelos itens da seção (com os dois, ou outros, sem o percentual).
 */
function destinoDaSecao(unidade: number | null, partes: Parte[]) {
  if (unidade === 1) return "MATRIZ";
  if (unidade === 2) return "FILIAL";
  if (unidade !== 3) return undefined;
  const prefixos = new Set(partes.map((p) => p.codigoDoItem.split(".")[0]));
  return prefixos.size === 1 ? ({ CSM: "MONTAGEM", CSC: "COMPLEMENTAR" } as Record<string, string>)[[...prefixos][0]] : undefined;
}

/** O texto de uma seção, em cada aba: o que entra nela e como chega ao valor. */
function textoDa(tipo: Tipo, alocacao: string, percentual: number | undefined) {
  const rateio = NOME_DO_RATEIO[alocacao] ?? alocacao;
  const doMes = percentual !== undefined ? ` (× ${pct(percentual)})` : "";
  if (alocacao === "DIRETA") {
    if (tipo === "LINHA") return "As premissas da linha e os grupos de centros de custo (e os investimentos) com rateio direto, que chegam inteiros à unidade; a regra de cada um os divide entre as linhas.";
    if (doGrupo(tipo))
      return "O valor do grupo de centros de custo com rateio direto, que vai inteiro a uma unidade, e a depreciação do grupo (a dos investimentos com o Centro de Custo nele e a parte dele na Depreciação do Patrimônio).";
    return "As premissas (de cada linha e da unidade), os grupos de centros de custo com rateio direto, a depreciação dos investimentos e as tabelas da Depreciação Base e do Extra-Operacional, que chegam inteiros à unidade.";
  }
  if (alocacao === "AJUSTE") {
    if (doGrupo(tipo)) return "Os reajustes da DRE (Aplicar ao Recalcular) sobre o valor do grupo em cada destino, pelo Índice de Reajuste da conta de destino.";
    return "O acerto com a DRE gravada do cenário: os reajustes e as alterações ainda sem Recalcular.";
  }
  if (tipo === "LINHA") return `Os grupos de centros de custo com o rateio ${rateio}, que chegam à unidade pelo percentual dela no mês${doMes}; a regra de cada um os divide entre as linhas.`;
  if (tipo === "UNIDADE") return `Os grupos de centros de custo com o rateio ${rateio}, que chegam à unidade pelo percentual dela no mês${doMes}.`;
  if (tipo === "CONSOLIDADO") return `Os grupos de centros de custo com o rateio ${rateio}, divididos entre as unidades pelo percentual de cada uma no mês (na coluna Regra ou Base).`;
  return `O valor do grupo de centros de custo, com o rateio ${rateio}, dividido entre os destinos pelo percentual de cada um no mês (na coluna Regra ou Base).`;
}

/** As partes em seções (13/12/2026): as diretas, uma por rateio e o ajuste, cada uma com o total e o texto dela. */
function secoesDa(d: ComposicaoDoValor, regras: RegrasDeRateioDoCenario | undefined): Secao[] {
  const por = new Map<string, Parte[]>();
  for (const x of d.linhas) por.set(x.alocacao, [...(por.get(x.alocacao) ?? []), x]);
  return [...por]
    .sort(([a], [b]) => (ORDEM.indexOf(a) < 0 ? 99 : ORDEM.indexOf(a)) - (ORDEM.indexOf(b) < 0 ? 99 : ORDEM.indexOf(b)))
    .map(([alocacao, partes]) => {
      const destino = d.tipo === "LINHA" || d.tipo === "UNIDADE" ? destinoDaSecao(d.unidade, partes) : undefined;
      const percentual = destino ? regras?.chaves.find((c) => c.chave === alocacao)?.destinos.find((x) => x.destino === destino)?.percentual : undefined;
      return { alocacao, titulo: tituloDa(alocacao, d.tipo), texto: textoDa(d.tipo, alocacao, percentual), partes, total: partes.reduce((s, x) => s + x.valor, 0) };
    });
}

/** As colunas da tabela: a Unidade (no Consolidado e na linha de um grupo em Departamentos) e o Item (num total). */
type Colunas = { unidade: boolean; item: boolean; origem: string };

/** A tabela da composição no Exportar do modal: a alocação de cada parte (a seção), as colunas da tela e a linha do total. */
function tabelaDaComposicao(d: ComposicaoDoValor, c: Colunas): TabelaDoModal {
  const texto = (t: string | null) => ({ texto: t ?? "—", numero: null });
  const vazias = [...(c.unidade ? [texto("")] : []), ...(c.item ? [texto("")] : [])];
  return {
    nome: "Composição",
    colunas: [
      { rotulo: "Alocação", tipo: "texto" },
      { rotulo: "Passo", tipo: "texto" },
      ...(c.unidade ? [{ rotulo: "Unidade", tipo: "texto" as const }] : []),
      ...(c.item ? [{ rotulo: "Item", tipo: "texto" as const }] : []),
      { rotulo: c.origem, tipo: "texto" },
      { rotulo: "Regra ou Base", tipo: "texto" },
      { rotulo: "Valor (R$)", tipo: "moeda" },
    ],
    linhas: secoesDa(d, undefined).flatMap((s) =>
      s.partes.map((x) => [
        texto(s.titulo),
        texto(x.rotuloDoPasso),
        ...(c.unidade ? [texto(x.unidade)] : []),
        ...(c.item ? [texto(x.item)] : []),
        texto(x.origem),
        texto(x.regra),
        { texto: "", numero: x.valor },
      ]),
    ),
    total: [{ texto: "Total", numero: null }, texto(""), ...vazias, texto(""), texto(""), { texto: "", numero: d.total }],
  };
}

/** Uma seção da composição, como os blocos do extrato do realizado: o título e o total em cima, o texto e a tabela das partes. */
function SecaoDaComposicao({ s, c }: { s: Secao; c: Colunas }) {
  return (
    <section className="rounded-sm border border-gray-200 bg-white">
      {/* O título e o total na mesma linha, e o texto embaixo, como nos blocos do extrato do realizado. */}
      <header className="px-3 pt-2.5 pb-2">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="min-w-0 text-sm font-bold text-gray-900">{s.titulo}</h3>
          <span className="text-sm font-bold whitespace-nowrap text-gray-900">{reais(s.total)}</span>
        </div>
        <p className="text-xs text-gray-600">
          {s.texto} {s.partes.length} {s.partes.length === 1 ? "parte" : "partes"}.
        </p>
      </header>
      <div className="overflow-x-auto border-t border-gray-100 [--topo-tabela:0px]">
        <table className="tabela-sig w-full border-collapse text-sm" data-sem-larguras>
          <thead>
            <tr>
              <th className="px-3 text-left text-xs font-bold">Passo</th>
              {c.unidade ? <th className="px-3 text-left text-xs font-bold">Unidade</th> : null}
              {c.item ? <th className="px-3 text-left text-xs font-bold">Item</th> : null}
              <th className="px-3 text-left text-xs font-bold">{c.origem}</th>
              <th className="px-3 text-left text-xs font-bold">Regra ou Base</th>
              <th className="px-3 text-right text-xs font-bold">Valor (R$)</th>
            </tr>
          </thead>
          <tbody>
            {s.partes.map((x, k) => (
              <tr key={k} className="border-t border-gray-100">
                <td className={`px-3 py-1.5 whitespace-nowrap ${EM_DESTAQUE.has(x.passo) ? "border-l-4 border-l-red-600 font-semibold text-gray-900" : "text-gray-700"}`}>{x.rotuloDoPasso}</td>
                {c.unidade ? <td className="px-3 py-1.5 whitespace-nowrap text-gray-700">{x.unidade ?? "—"}</td> : null}
                {c.item ? <td className="px-3 py-1.5 text-gray-700">{x.item}</td> : null}
                <td className="px-3 py-1.5 text-gray-700">{x.origem}</td>
                <td className="px-3 py-1.5 text-gray-700">{x.regra ?? "—"}</td>
                <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{numero(x.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** O texto do modal em cada aba: de onde vêm as partes. */
function descricaoDoModal(tipo: Tipo) {
  if (tipo === "LINHA")
    return "As partes que formaram o valor, separadas como nos extratos do realizado: as Alocações Diretas (o que as Premissas dão à linha e os grupos de centros de custo com rateio direto), as Alocações Indiretas, uma por rateio, e o ajuste à DRE gravada do cenário. Em cada parte, a regra que a dividiu entre as linhas da unidade (a do centro de custo, a da conta, a receita das linhas ou o volume da unidade).";
  if (tipo === "CENTRO")
    return "Para onde vai o valor do grupo de centros de custo na DRE do cenário, separado como nos extratos do realizado: direto a uma unidade ou pelo rateio, com o destino e o percentual dele no mês; a depreciação do grupo, os reajustes da DRE e o que o rateio não leva a nenhuma unidade (Fora da DRE).";
  if (tipo === "DEPARTAMENTO")
    return "As partes do valor do grupo de centros de custo no departamento: o valor dele em cada unidade e conta da DRE, separado como nos extratos do realizado (direto ou pelo rateio, com o percentual do destino no mês), a depreciação do grupo e os reajustes da DRE.";
  return `As partes que formaram o valor na DRE do cenário, separadas como nos extratos do realizado: as Alocações Diretas (as premissas, os grupos de centros de custo com rateio direto, os investimentos e as tabelas mensais), as Alocações Indiretas, uma por rateio (com o percentual do destino no mês), e o ajuste à DRE gravada (os reajustes e as alterações ainda sem Recalcular).${
    tipo === "CONSOLIDADO" ? " No Consolidado, as partes de todas as unidades, com a unidade de cada uma." : ""
  }`;
}

/**
 * A Composição do Valor (07/12/2026, pedido do Adão): no clique num valor dos Resultados dos cenários analíticos — de início, só na aba
 * Linhas; desde 13/12/2026 (pedido do Adão: "Inclua nas demais abas de Resultados"), também no Consolidado, nas unidades, na aba
 * Departamentos e na aba Centros de Custo —, as partes que o formaram (num total, as dos itens dele, com o sinal de cada um). Desde
 * 13/12/2026 (pedido do Adão: "separe os valores entre Alocações Diretas e Alocações Indiretas (uma por rateio), como já é separado nos
 * modais com lançamentos contábeis"), as partes vêm em seções, como os blocos do extrato do realizado — as Alocações Diretas, uma Alocações
 * Indiretas por rateio (Projeto, Produção, Metalurgia, Armadura, Acompanhamento) e o Ajuste à DRE Gravada (nos grupos, os Reajustes da
 * DRE) —, cada uma com o total; e o rodapé do extrato: à esquerda, as Regras de Rateio do cenário no mês; no centro, o mês anterior e o
 * seguinte (os meses com valor na tabela); à direita, o Exportar, que baixa a tabela (com a Alocação de cada parte).
 *
 * `buscar` pede a composição de um mês (a da aba Linhas ou a das demais: cenariosService); `chave`, a chave da consulta (sem o mês);
 * `tipo`, o da aba (o texto do modal antes da resposta); `nome`, o começo do título (a linha, a unidade, o Consolidado ou o grupo de
 * centros); `onde`, o fim da frase do Exportar.
 */
export function ComposicaoDoValorDialog({
  id,
  chave,
  buscar,
  tipo,
  nome,
  descricao,
  onde,
  mes,
  rotuloDoMes,
  meses,
  abreNoMes = () => true,
  onFechar,
}: {
  id: string;
  chave: unknown[];
  buscar: (mes: number) => Promise<ComposicaoDoValor>;
  tipo: Tipo;
  nome: string;
  descricao: string;
  onde: string;
  mes: number;
  rotuloDoMes: string;
  /** Os meses da tabela, para a navegação entre eles no modal (13/12/2026). */
  meses: Array<{ mes: number; rotulo: string }>;
  /** O mês (pelo índice em `meses`) que abre a composição: o com valor na tabela. */
  abreNoMes?: (i: number) => boolean;
  onFechar: () => void;
}) {
  // O mês aberto (13/12/2026): os botões do rodapé trocam de mês sem fechar o modal.
  const [aberto, setAberto] = useState({ mes, rotulo: rotuloDoMes });
  const [regrasAbertas, setRegrasAbertas] = useState(false);
  const consulta = useQuery({ queryKey: [...chave, aberto.mes], queryFn: () => buscar(aberto.mes) });
  // As Regras de Rateio do mês: o percentual da unidade no texto das seções dos rateios (e o modal do botão, com a mesma consulta).
  const regras = useQuery({ queryKey: ["cenarios", id, "resultados", "rateios", aberto.mes], queryFn: () => cenariosService.regrasDeRateioDoMes(id, aberto.mes) });
  const d = consulta.data;
  const colunas: Colunas = { unidade: !!d?.porUnidade, item: !!d && new Set(d.linhas.map((x) => x.codigoDoItem)).size > 1, origem: d?.rotuloDaOrigem ?? "Origem" };
  const secoes = d ? secoesDa(d, regras.data) : [];
  const titulo = `Composição do Valor: ${nome} · ${descricao} · ${aberto.rotulo}`;
  const navegacao = navegacaoEntre(meses, aberto, abreNoMes, (m) => setAberto({ mes: m.mes, rotulo: m.rotulo }));
  const foraDoRecorte = !!d?.linhas.some((x) => x.origem === FORA_DO_RECORTE);
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {descricaoDoModal(d?.tipo ?? tipo)}
            {colunas.item ? " Num total, as partes dos itens dele, com o sinal de cada um." : ""}
            {foraDoRecorte ? " Os grupos de centros de custo fora do recorte do seu perfil entram somados, sem o nome." : ""}
          </DialogDescription>
        </DialogHeader>
        {consulta.isError ? (
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar a composição.")}</p>
        ) : consulta.isPending || !d ? (
          <div className="h-48 animate-pulse rounded-sm bg-gray-100" />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-gray-700">
              <span>
                Total: <span className="font-semibold text-gray-900">{reais(d.total)}</span>
              </span>
              {Math.abs(d.total - d.valor) >= 0.05 ? <span>O valor da tabela é {reais(d.valor)}, com cada item arredondado nos centavos.</span> : null}
            </div>
            {secoes.length ? (
              secoes.map((s) => <SecaoDaComposicao key={s.alocacao} s={s} c={colunas} />)
            ) : (
              <p className="rounded-sm border border-gray-200 bg-white px-3 py-4 text-center text-sm text-gray-500">Nenhuma parte neste valor.</p>
            )}
            {secoes.length ? (
              <div className="flex items-center justify-between rounded-sm border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-900">
                <span>Total</span>
                <span>{numero(d.total)}</span>
              </div>
            ) : null}
          </div>
        )}
        {/* O rodapé dos extratos (13/12/2026): as Regras de Rateio do mês à esquerda, os meses no centro e o Exportar à direita. */}
        <RodapeComMeses
          navegacao={navegacao}
          rotulo="a composição"
          esquerda={
            <Button type="button" variant="outline" className="rounded-sm" onClick={() => setRegrasAbertas(true)} title="As Regras de Rateio do cenário no mês">
              Regras de Rateio
            </Button>
          }
          direita={
            <ExportarDoModal
              titulo={titulo}
              subtitulo={d ? `A composição do valor ${onde}.` : null}
              linhas={d?.linhas.length ?? 0}
              tabelas={() => (d ? [tabelaDaComposicao(d, colunas)] : [])}
            />
          }
        />
        {regrasAbertas ? <RegrasDeRateioDoCenarioDialog id={id} mes={aberto.mes} onFechar={() => setRegrasAbertas(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/** A Composição do Valor da aba Linhas (07/12/2026): a de uma linha do cadastro, pela consulta dela. */
export function ComposicaoDaLinhaDialog({
  id,
  linhaId,
  nomeDaLinha,
  codigo,
  ...resto
}: {
  id: string;
  linhaId: string;
  nomeDaLinha: string;
  mes: number;
  rotuloDoMes: string;
  meses: Array<{ mes: number; rotulo: string }>;
  abreNoMes?: (i: number) => boolean;
  codigo: string;
  descricao: string;
  onFechar: () => void;
}) {
  return (
    <ComposicaoDoValorDialog
      id={id}
      chave={["cenarios", id, "resultados", "linhas", linhaId, "composicao", codigo]}
      buscar={(mes) => cenariosService.composicaoDaLinha(id, linhaId, mes, codigo)}
      tipo="LINHA"
      nome={nomeDaLinha}
      onde={`na aba Linhas dos Resultados do cenário (${nomeDaLinha})`}
      {...resto}
    />
  );
}
