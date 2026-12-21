"use client";

import { Fragment, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { Download, Save } from "lucide-react";
import { toast } from "sonner";

import { contagem, Destaque, LinhaVazia, TabelaComDestaque } from "@/app/cenarios/components/DestaqueDaAba";
import { TabelaLarga } from "@/app/relatorios/components/TabelaLarga";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { useAlteracoesPendentes } from "@/lib/alteracoesPendentes";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { AvisoCongelado } from "../../../components/AvisoCongelado";
import { lerAnoMes } from "../../utils/formatacao";
import { mensagemDeErro } from "../services/listasService";
import {
  estornosImpostosService,
  LISTA_ESTORNOS,
  UNIDADES_DOS_ESTORNOS,
  type ContaDoRm,
  type CreditoGravado,
  type DestinoDoDePara,
  type EstornosDoMes,
  type Imposto,
  type Pendencias,
  type ResultadoDaGravacao,
} from "../services/estornosImpostosService";
import { useAbasDasListas } from "./useAbasDasListas";

const botaoPrimario = "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm";
const FORA = "__fora__";
const TD = "px-4 py-1.5 text-sm whitespace-nowrap";

/** A busca que terminou com erro no servidor (a mensagem já vem pronta). */
class ErroDaBusca extends Error {}

/** R$ com duas casas, sem o símbolo (as colunas dizem "(R$)"). */
const reais = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const centavos = (v: number) => Math.round(v * 100) / 100;
const pct = (fracao: number) => `${(fracao * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`;
/** O Estornado (%) dos créditos gravados, sempre com duas casas. */
const fracaoDoEstorno = (estornado: number, creditado: number) => (creditado > 0 ? estornado / creditado : null);
function percentualDoEstorno(estornado: number, creditado: number) {
  const f = fracaoDoEstorno(estornado, creditado);
  return f === null ? "—" : `${(f * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/** A mensagem do erro de uma gravação: a do servidor ou, sem resposta dele (a base reiniciando), o pedido para tentar de novo. */
function erroDaGravacao(e: unknown, padrao: string) {
  return axios.isAxiosError(e) && !e.response ? `${padrao} O servidor não respondeu: tente de novo em instantes.` : mensagemDeErro(e, padrao);
}

/** A fração em % com até 4 casas, como o campo a mostra ("19,47"). */
const emTexto = (fracao: number | null) => (fracao === null ? "" : (fracao * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4, useGrouping: false }));

/** "19,47" ou "19.47" → 0,1947; vazio → null; inválido ou fora de 0 a 100 → undefined. */
function lerPercentual(t: string): number | null | undefined {
  const s = t.trim().replace("%", "").trim();
  if (!s) return null;
  if (!/^\d{1,3}([.,]\d{1,4})?$/.test(s)) return undefined;
  const n = Number(s.replace(",", "."));
  return n >= 0 && n <= 100 ? Math.round(n * 10_000) / 1_000_000 : undefined;
}

/** A Conta da DRE como a tabela a mostra: a conta dos créditos, Fora dos Créditos ou Sem Conta da DRE. */
function nomeDaContaDaDre(c: ContaDoRm, destinos: Map<string, DestinoDoDePara>) {
  if (c.fora) return "Fora dos Créditos";
  if (!c.linhaDREId) return "Sem Conta da DRE";
  const d = destinos.get(c.linhaDREId);
  return d ? `${d.atribuicao ?? ""} › ${d.descricao}` : "Sem Conta da DRE";
}

/** As colunas das tabelas das unidades (as mesmas na Matriz e na Filial). */
function colunas(destinos: Map<string, DestinoDoDePara>): Coluna<ContaDoRm>[] {
  const numero = (chave: "icms" | "pis" | "cofins" | "creditado", rotulo: string): Coluna<ContaDoRm> => ({
    chave,
    rotulo,
    tipo: "numero",
    alinhamento: "direita",
    valor: (c) => c[chave],
    texto: (c) => reais(c[chave]),
  });
  return [
    { chave: "contaRm", rotulo: "Conta no RM", valor: (c) => c.contaRm },
    { chave: "descricao", rotulo: "Descrição", valor: (c) => c.descricao ?? "" },
    numero("icms", "ICMS (R$)"),
    numero("pis", "PIS (R$)"),
    numero("cofins", "COFINS (R$)"),
    numero("creditado", "Creditado (R$)"),
    {
      chave: "estornado",
      rotulo: "Estornado (R$)",
      tipo: "numero",
      alinhamento: "direita",
      valor: (c) => c.estornado,
      texto: (c) => (c.estornado === null ? "—" : reais(c.estornado)),
    },
    { chave: "semEstorno", rotulo: "Sem Estorno", valor: (c) => (c.semEstorno ? "Sim" : "Não") },
    { chave: "contaDaDre", rotulo: "Conta da DRE", valor: (c) => nomeDaContaDaDre(c, destinos) },
  ];
}
/** As larguras das colunas (px), na largura útil da tela padrão: a Descrição e a Conta da DRE ficam com a sobra. */
const LARGURAS = [120, 330, 130, 130, 130, 140, 140, 110, 300];

/** O que falta para gravar os valores finais, numa frase, e quantos itens são (para o "Falta" ou "Faltam"). */
function oQueFalta(p: Pendencias) {
  const partes: string[] = [];
  let itens = 0;
  for (const u of UNIDADES_DOS_ESTORNOS) {
    const daUnidade = p.semAproveitamento.filter((a) => a.unidade === u.codigo);
    const campos = [
      ...(daUnidade.some((a) => a.imposto !== "ICMS") ? ["o Aprov. % PIS/COFINS"] : []),
      ...(daUnidade.some((a) => a.imposto === "ICMS") ? ["o Aprov. % ICMS"] : []),
    ];
    if (campos.length) partes.push(`${campos.join(" e ")} da ${u.nome}`);
    itens += campos.length;
  }
  if (p.semDePara.length) {
    const contas = [...new Set(p.semDePara.map((c) => c.contaRm))];
    partes.push(`a Conta da DRE ${plural(contas.length, "da conta", "das contas")} ${contas.join(", ")}`);
    itens += contas.length;
  }
  const texto = partes.length > 1 ? `${partes.slice(0, -1).join("; ")}; e ${partes[partes.length - 1]}` : (partes[0] ?? "");
  return { texto, itens };
}

/** As colunas da tabela dos créditos gravados, com os filtros das tabelas das unidades. */
const COLUNAS_DOS_GRAVADOS: Coluna<CreditoGravado>[] = [
  { chave: "unidade", rotulo: "Unidade", valor: (i) => i.unidadeNome },
  { chave: "atribuicao", rotulo: "Atribuição", valor: (i) => i.atribuicao ?? "" },
  { chave: "conta", rotulo: "Conta", valor: (i) => i.conta },
  { chave: "creditado", rotulo: "Creditado (R$)", tipo: "numero", alinhamento: "direita", valor: (i) => i.creditado, texto: (i) => reais(i.creditado) },
  { chave: "estornado", rotulo: "Estornado (R$)", tipo: "numero", alinhamento: "direita", valor: (i) => i.estornado, texto: (i) => reais(i.estornado) },
  {
    chave: "percentual",
    rotulo: "Estornado (%)",
    tipo: "numero",
    alinhamento: "direita",
    valor: (i) => fracaoDoEstorno(i.estornado, i.creditado),
    texto: (i) => percentualDoEstorno(i.estornado, i.creditado),
  },
];
const LARGURAS_DOS_GRAVADOS = [140, 280, 420, 180, 180, 160];

/**
 * Os créditos gravados de cada unidade por conta dos Créditos de Impostos, com o total de cada unidade e o Total Geral, que somam as
 * linhas que passam nos filtros. A ordem escolhida num rótulo vale dentro de cada unidade. O Exportar, na lista de ações, leva as
 * linhas como a tabela as mostra.
 */
function TabelaDosGravados({ itens, vazia, rotuloMes }: { itens: CreditoGravado[]; vazia: string; rotuloMes: string }) {
  const tabela = useTabelaFiltravel(itens, COLUNAS_DOS_GRAVADOS);
  const unidades = [...new Set(tabela.visiveis.map((i) => i.unidade))].sort((a, b) => a - b);
  const naOrdemDaTela = unidades.flatMap((u) => tabela.filtradas.filter((i) => i.unidade === u));
  const total = (rotulo: string, linhas: CreditoGravado[]) => {
    const creditado = centavos(linhas.reduce((s, i) => s + i.creditado, 0));
    const estornado = centavos(linhas.reduce((s, i) => s + i.estornado, 0));
    return (
      <tr className="border-t border-gray-300 bg-gray-50 font-bold text-gray-900">
        <td className={TD} colSpan={3}>
          {rotulo}
        </td>
        <td className={`${TD} text-right`}>{reais(creditado)}</td>
        <td className={`${TD} text-right`}>{reais(estornado)}</td>
        <td className={`${TD} text-right`}>{percentualDoEstorno(estornado, creditado)}</td>
      </tr>
    );
  };
  const colunas = COLUNAS_DOS_GRAVADOS.length;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-gray-900">Créditos de Impostos Gravados</h2>
        <ExportarTabela
          titulo={`Listas Operacionais · ${LISTA_ESTORNOS.rotulo} · Créditos de Impostos Gravados · ${rotuloMes}`}
          colunas={COLUNAS_DOS_GRAVADOS}
          linhas={naOrdemDaTela}
        />
      </div>
      <TabelaLarga
        larguras={LARGURAS_DOS_GRAVADOS}
        cabecalho={tabela.linhaDoCabecalho}
        corpo={
          itens.length === 0 ? (
            <LinhaVazia colunas={colunas} texto={vazia} />
          ) : tabela.total === 0 ? (
            <SemResultado colunas={colunas} onLimpar={tabela.limpar} />
          ) : (
            <>
              {unidades.map((u) => {
                const daUnidade = tabela.visiveis.filter((i) => i.unidade === u);
                return (
                  <Fragment key={u}>
                    {daUnidade.map((i) => (
                      <tr key={`${i.unidade}|${i.linhaDREId}`} className="border-t border-gray-100 hover:bg-gray-50">
                        <td className={`${TD} text-gray-600`}>{i.unidadeNome}</td>
                        <td className={`${TD} text-gray-600`}>{i.atribuicao ?? "—"}</td>
                        <td className={`${TD} text-gray-900`}>{i.conta}</td>
                        <td className={`${TD} text-right text-gray-600`}>{reais(i.creditado)}</td>
                        <td className={`${TD} text-right text-gray-600`}>{reais(i.estornado)}</td>
                        <td className={`${TD} text-right text-gray-600`}>{percentualDoEstorno(i.estornado, i.creditado)}</td>
                      </tr>
                    ))}
                    {total(`Total da ${daUnidade[0]?.unidadeNome}`, daUnidade)}
                  </Fragment>
                );
              })}
              {total("Total Geral", tabela.filtradas)}
            </>
          )
        }
      />
    </section>
  );
}

/** O seletor da Conta da DRE de uma conta do RM: as contas dos Créditos de Impostos por atribuição e o Fora dos Créditos. */
function SeletorDaContaDaDre({
  conta,
  destinos,
  onEscolher,
  pendente,
}: {
  conta: ContaDoRm;
  destinos: DestinoDoDePara[];
  onEscolher: (linhaDREId: string | null) => void;
  pendente: boolean;
}) {
  const grupos = [...new Set(destinos.map((d) => d.atribuicao ?? ""))];
  const valor = conta.fora ? FORA : (conta.linhaDREId ?? "");
  return (
    <select
      aria-label={`Conta da DRE da conta ${conta.contaRm}`}
      value={valor}
      disabled={pendente}
      onChange={(e) => onEscolher(e.target.value === FORA ? null : e.target.value)}
      className={`h-8 w-64 rounded-sm border bg-white px-2 text-sm ${valor ? "border-gray-300 text-gray-700" : "border-red-600 text-red-700"}`}
    >
      {valor ? null : (
        <option value="" disabled>
          Sem Conta da DRE
        </option>
      )}
      {grupos.map((g) => (
        <optgroup key={g} label={g}>
          {destinos
            .filter((d) => (d.atribuicao ?? "") === g)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.descricao}
              </option>
            ))}
        </optgroup>
      ))}
      <option value={FORA}>Fora dos Créditos</option>
    </select>
  );
}

/** Um percentual digitável da barra de uma tabela ("Aprov. % PIS/COFINS", "Aprov. % ICMS"), com o rótulo antes do campo. */
function CampoPercentual({
  rotulo,
  nome,
  texto,
  falta,
  onMudar,
  onEnter,
}: {
  rotulo: string;
  nome: string;
  texto: string;
  falta: boolean;
  onMudar: (t: string) => void;
  onEnter: () => void;
}) {
  const invalido = lerPercentual(texto) === undefined;
  return (
    // Na barra da tabela (18/12/2026), compacto: o nome e a caixa do percentual, na altura dos ícones.
    <Label
      className="flex items-center gap-1.5 pl-1 text-xs font-normal whitespace-nowrap text-gray-700"
      title={invalido ? "Digite o percentual de 0 a 100, com até 4 casas depois da vírgula" : undefined}
    >
      {rotulo}
      <Input
        aria-label={nome}
        value={texto}
        onChange={(e) => onMudar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onEnter();
        }}
        inputMode="decimal"
        placeholder="0,00"
        className={`h-7 w-20 rounded-sm text-xs ${invalido || (falta && !texto.trim()) ? "border-red-600" : "border-gray-300"}`}
      />
    </Label>
  );
}

type PropsDaUnidade = {
  anoMes: string;
  rotuloMes: string;
  unidade: (typeof UNIDADES_DOS_ESTORNOS)[number];
  dados: EstornosDoMes;
  cols: Coluna<ContaDoRm>[];
  destinos: Map<string, DestinoDoDePara>;
  podeEditar: boolean;
  fechada: boolean;
  /** As escolhas por conta (a Conta da DRE e o Sem Estorno), que valem para as duas unidades. */
  onContaDaDre: (contaRm: string, linhaDREId: string | null) => void;
  contaDaDrePendente: string | null;
  onSemEstorno: (contaRm: string, semEstorno: boolean) => void;
  semEstornoPendente: string | null;
  aposGravar: (r: ResultadoDaGravacao, oQue: string) => void;
};

/**
 * A tabela de uma unidade (16/12/2026, pedido do Adão: "Separe as tabelas da Matriz e Filial, e inclua linhas de totais em ambas"):
 * as contas do RM da unidade e o Total dela, com a barra de ações das Premissas, que flutua sobre a tabela ao rolar. Na barra, o
 * "Aprov. % PIS/COFINS" da unidade (o mesmo no PIS e no COFINS), o "Aprov. % ICMS" (com ICMS creditado na unidade), o Gravar e, por
 * último, o Exportar (18/12/2026: na barra da tabela, os botões só com os ícones, e o nome da unidade no rótulo da primeira coluna).
 */
function TabelaDaUnidade({
  anoMes,
  rotuloMes,
  unidade,
  dados,
  cols,
  destinos,
  podeEditar,
  fechada,
  onContaDaDre,
  contaDaDrePendente,
  onSemEstorno,
  semEstornoPendente,
  aposGravar,
}: PropsDaUnidade) {
  const queryClient = useQueryClient();
  const contas = useMemo(() => dados.contas.filter((c) => c.unidade === unidade.codigo), [dados.contas, unidade.codigo]);
  const tabela = useTabelaFiltravel(contas, cols);

  // Os percentuais gravados: o PIS e o COFINS têm o mesmo (o do PIS ou, sem ele, o do COFINS).
  const gravado = (imposto: Imposto) => dados.aproveitamentos.find((a) => a.unidade === unidade.codigo && a.imposto === imposto)?.percentual ?? null;
  const inicial = { pisCofins: emTexto(gravado("PIS") ?? gravado("COFINS")), icms: emTexto(gravado("ICMS")) };
  const comIcms = contas.some((c) => c.icms !== 0) || gravado("ICMS") !== null;
  const falta = (icms: boolean) => dados.pendencias.semAproveitamento.some((a) => a.unidade === unidade.codigo && (a.imposto === "ICMS") === icms);

  // O que foi digitado e ainda não gravado (sem edição, o campo mostra o gravado).
  const [digitado, setDigitado] = useState<{ pisCofins?: string; icms?: string }>({});
  const texto = { pisCofins: digitado.pisCofins ?? inicial.pisCofins, icms: digitado.icms ?? inicial.icms };
  const mudouPisCofins = texto.pisCofins.trim() !== inicial.pisCofins;
  const mudouIcms = comIcms && texto.icms.trim() !== inicial.icms;
  const lido = { pisCofins: lerPercentual(texto.pisCofins), icms: lerPercentual(texto.icms) };
  const invalido = lido.pisCofins === undefined || (comIcms && lido.icms === undefined);
  useAlteracoesPendentes(mudouPisCofins || mudouIcms);

  const gravar = useMutation({
    mutationFn: async () => {
      const r = await estornosImpostosService.gravarAproveitamentos(anoMes, [
        ...(mudouPisCofins ? (["PIS", "COFINS"] as const).map((imposto) => ({ unidade: unidade.codigo, imposto, percentual: lido.pisCofins ?? null })) : []),
        ...(mudouIcms ? [{ unidade: unidade.codigo, imposto: "ICMS" as const, percentual: lido.icms ?? null }] : []),
      ]);
      // A aba recarregada antes de limpar o digitado: o campo passa direto ao valor gravado.
      await queryClient.invalidateQueries({ queryKey: ["listas", anoMes, LISTA_ESTORNOS.slug] });
      return r;
    },
    onSuccess: (r) => {
      setDigitado({});
      aposGravar(r, `Aproveitamento da ${unidade.nome} gravado.`);
    },
    onError: (e) => toast.error(erroDaGravacao(e, `Não foi possível gravar o aproveitamento da ${unidade.nome}.`)),
  });
  const podeGravar = (mudouPisCofins || mudouIcms) && !invalido && !gravar.isPending;
  const aoGravar = () => {
    if (podeGravar) gravar.mutate();
  };

  // O Total da unidade: as linhas que passam nos filtros; o Estornado fica "—" enquanto falta o aproveitamento de uma conta.
  const soma = (f: (c: ContaDoRm) => number) => centavos(tabela.filtradas.reduce((s, c) => s + f(c), 0));
  const estornadoPendente = tabela.filtradas.some((c) => !c.fora && c.estornado === null);

  const leitura = (rotulo: string, fracao: number | null, pendente: boolean) => (
    <span className="px-1 text-xs whitespace-nowrap text-gray-700">
      {rotulo} <span className={`font-bold ${pendente ? "text-red-700" : "text-gray-900"}`}>{fracao === null ? "—" : pct(fracao)}</span>
    </span>
  );
  const destaque = (
    <Destaque
      titulo={unidade.nome}
      descricao={`Os créditos de ICMS, PIS e COFINS das notas de entrada da ${unidade.nome} no TOTVS RM, por conta, e o Estornado pelo aproveitamento da unidade.`}
      texto={contagem(tabela.total, tabela.totalGeral, ["conta", "contas"])}
    >
      {podeEditar ? (
        <>
          <CampoPercentual
            rotulo="Aprov. % PIS/COFINS"
            nome={`Aproveitamento do PIS e do COFINS da ${unidade.nome} (%)`}
            texto={texto.pisCofins}
            falta={falta(false)}
            onMudar={(t) => setDigitado((d) => ({ ...d, pisCofins: t }))}
            onEnter={aoGravar}
          />
          {comIcms ? (
            <CampoPercentual
              rotulo="Aprov. % ICMS"
              nome={`Aproveitamento do ICMS da ${unidade.nome} (%)`}
              texto={texto.icms}
              falta={falta(true)}
              onMudar={(t) => setDigitado((d) => ({ ...d, icms: t }))}
              onEnter={aoGravar}
            />
          ) : null}
          <Button type="button" className={botaoPrimario} disabled={!podeGravar} onClick={aoGravar} title="Grava os percentuais de aproveitamento da unidade">
            <Save className="size-4" />
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </>
      ) : (
        <>
          {leitura("Aprov. % PIS/COFINS", gravado("PIS") ?? gravado("COFINS"), falta(false))}
          {comIcms ? leitura("Aprov. % ICMS", gravado("ICMS"), falta(true)) : null}
        </>
      )}
      <ExportarTabela titulo={`Listas Operacionais · ${LISTA_ESTORNOS.rotulo} · ${unidade.nome} · ${rotuloMes}`} colunas={cols} linhas={tabela.filtradas} />
    </Destaque>
  );

  const vazia = dados.busca
    ? `Nenhum crédito da ${unidade.nome} na busca de ${rotuloMes}.`
    : fechada
      ? `Nenhum crédito buscado no TOTVS RM em ${rotuloMes}. A competência está fechada: a aba só mostra os créditos gravados.`
      : !dados.rmConfigurado
        ? "Sem o TOTVS RM configurado neste servidor, os créditos não se buscam: importe a aba Impostos (Lista) em Importações."
        : `Nenhum crédito buscado no TOTVS RM em ${rotuloMes}. Use “Buscar Créditos” para ler as notas de entrada do mês no RM.`;

  return (
    <TabelaComDestaque
      destaque={destaque}
      larguras={LARGURAS}
      cabecalho={tabela.linhaDoCabecalho}
      corpo={
        contas.length === 0 ? (
          <LinhaVazia colunas={cols.length} texto={vazia} />
        ) : tabela.total === 0 ? (
          <SemResultado colunas={cols.length} onLimpar={tabela.limpar} />
        ) : (
          <>
            {tabela.visiveis.map((c) => (
              <tr
                key={c.id}
                className="border-t border-gray-100 hover:bg-gray-50"
                title={`${c.itens} ${plural(c.itens, "item", "itens")} de nota com imposto creditado`}
              >
                <td className={`${TD} text-gray-900`}>{c.contaRm}</td>
                <td className="px-4 py-1.5 text-sm break-words text-gray-600" title={c.descricao ?? undefined}>
                  {c.descricao ?? "—"}
                </td>
                <td className={`${TD} text-right text-gray-600`}>{reais(c.icms)}</td>
                <td className={`${TD} text-right text-gray-600`}>{reais(c.pis)}</td>
                <td className={`${TD} text-right text-gray-600`}>{reais(c.cofins)}</td>
                <td className={`${TD} text-right text-gray-900`}>{reais(c.creditado)}</td>
                <td className={`${TD} text-right text-gray-600`}>{c.estornado === null ? "—" : reais(c.estornado)}</td>
                <td className={`${TD} text-gray-600`}>
                  {podeEditar ? (
                    <input
                      type="checkbox"
                      aria-label={`Sem Estorno na conta ${c.contaRm}`}
                      checked={c.semEstorno}
                      disabled={semEstornoPendente === c.contaRm}
                      onChange={(e) => onSemEstorno(c.contaRm, e.target.checked)}
                      className="size-4 accent-gray-700"
                    />
                  ) : c.semEstorno ? (
                    "Sim"
                  ) : (
                    "Não"
                  )}
                </td>
                <td className="px-4 py-1 text-sm whitespace-nowrap">
                  {podeEditar ? (
                    <SeletorDaContaDaDre
                      conta={c}
                      destinos={dados.destinos}
                      pendente={contaDaDrePendente === c.contaRm}
                      onEscolher={(linhaDREId) => onContaDaDre(c.contaRm, linhaDREId)}
                    />
                  ) : (
                    <span className={!c.fora && !c.linhaDREId ? "text-red-700" : "text-gray-600"}>{nomeDaContaDaDre(c, destinos)}</span>
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-t border-gray-300 bg-gray-50 font-bold text-gray-900">
              <td className={TD} colSpan={2}>
                Total da {unidade.nome}
              </td>
              <td className={`${TD} text-right`}>{reais(soma((c) => c.icms))}</td>
              <td className={`${TD} text-right`}>{reais(soma((c) => c.pis))}</td>
              <td className={`${TD} text-right`}>{reais(soma((c) => c.cofins))}</td>
              <td className={`${TD} text-right`}>{reais(soma((c) => c.creditado))}</td>
              <td className={`${TD} text-right`} title={estornadoPendente ? "Falta o aproveitamento de uma conta da tabela" : undefined}>
                {estornadoPendente ? "—" : reais(soma((c) => c.estornado ?? 0))}
              </td>
              <td className={TD} colSpan={2} />
            </tr>
          </>
        )
      }
    />
  );
}

/**
 * A aba Estornos de Impostos das Listas (16/12/2026, pedido do Adão): os créditos de ICMS, PIS e COFINS do mês buscados no TOTVS RM
 * por unidade e conta, numa tabela por unidade, com o percentual de aproveitamento na barra de cada uma e a Conta da DRE (o De>Para)
 * de cada conta do RM, uma conta dos Créditos de Impostos. Os valores finais, gravados quando completos, são os Créditos de Impostos
 * do mês (o Realizado por Obra, a aba Impostos dos Resultados e as Premissas os usam).
 */
export function ListaEstornosImpostos() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/competencias/${anoMes}/listas/${LISTA_ESTORNOS.slug}`);
  const periodo = lerAnoMes(anoMes);
  const abas = useAbasDasListas(anoMes);
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const [andamento, setAndamento] = useState<string | null>(null);
  const [erroDaBusca, setErroDaBusca] = useState<string | null>(null);

  const consulta = useQuery({
    queryKey: ["listas", anoMes, LISTA_ESTORNOS.slug],
    queryFn: () => estornosImpostosService.doMes(anoMes),
    enabled: periodo !== null,
  });
  const d = consulta.data;
  const destinos = useMemo(() => new Map((d?.destinos ?? []).map((x) => [x.id, x])), [d?.destinos]);
  const cols = useMemo(() => colunas(destinos), [destinos]);

  /** Depois de gravar: a aba, a competência (a bola dos dados novos e as pendências da etapa Listas) e as telas que leem os créditos. */
  const atualizar = () => {
    atualizarCompetencia(queryClient, anoMes);
    void queryClient.invalidateQueries({ queryKey: ["impostos-do-mes", anoMes] });
    void queryClient.invalidateQueries({ queryKey: ["realizado-obra"] });
  };
  const aposGravar = (r: ResultadoDaGravacao, oQue: string) => {
    atualizar();
    if (r.gravou) toast.success(`${oQue} Os valores finais foram gravados nos Créditos de Impostos.`);
    else {
      const f = oQueFalta(r.pendencias);
      toast.success(`${oQue} Os valores finais ainda não foram gravados: ${plural(f.itens, "falta", "faltam")} ${f.texto}.`);
    }
  };

  // A busca roda em segundo plano no servidor: o Buscar Créditos começa e acompanha a situação a cada 2 segundos até o fim.
  const buscar = useMutation({
    mutationFn: async () => {
      let b = await estornosImpostosService.buscar(anoMes);
      while (b.situacao === "BUSCANDO") {
        setAndamento(`${b.andamento ? `${b.andamento}… ` : ""}${b.segundos} s`);
        await new Promise((r) => setTimeout(r, 2000));
        b = await estornosImpostosService.situacaoDaBusca(anoMes, b.id);
      }
      if (b.situacao === "ERRO") throw new ErroDaBusca(b.mensagem ?? "Não foi possível buscar no TOTVS RM.");
      return b.resultado!;
    },
    onMutate: () => setErroDaBusca(null),
    onSettled: () => setAndamento(null),
    onSuccess: (r) =>
      aposGravar({ gravou: r.gravou, pendencias: r.pendencias }, `Créditos buscados no TOTVS RM: ${r.contas} ${plural(r.contas, "conta", "contas")}.`),
    onError: (e) => setErroDaBusca(e instanceof ErroDaBusca ? e.message : mensagemDeErro(e, "Não foi possível buscar no TOTVS RM.")),
  });

  const contaDaDre = useMutation({
    mutationFn: (v: { contaRm: string; linhaDREId: string | null }) => estornosImpostosService.gravarDePara(anoMes, v.contaRm, v.linhaDREId),
    onSuccess: (r, v) => aposGravar(r, `Conta da DRE da conta ${v.contaRm} gravada.`),
    onError: (e) => toast.error(erroDaGravacao(e, "Não foi possível gravar a Conta da DRE.")),
  });

  const semEstorno = useMutation({
    mutationFn: (v: { contaRm: string; semEstorno: boolean }) => estornosImpostosService.gravarSemEstorno(anoMes, v.contaRm, v.semEstorno),
    onSuccess: (r, v) => aposGravar(r, `Conta ${v.contaRm} ${v.semEstorno ? "marcada" : "desmarcada"} como Sem Estorno.`),
    onError: (e) => toast.error(erroDaGravacao(e, "Não foi possível gravar o Sem Estorno.")),
  });

  if (!periodo) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">Competência inválida na URL: {anoMes}.</p>
      </div>
    );
  }
  const rotuloMes = `${String(periodo.mes).padStart(2, "0")}/${periodo.ano}`;
  const fechada = d?.competencia.status === "FECHADA";
  const podeEditar = !!d && !fechada && hasPermission("listas_operacionais:editar");
  const buscando = buscar.isPending;
  const temPendencias = !!d && d.contas.length > 0 && (d.pendencias.semAproveitamento.length > 0 || d.pendencias.semDePara.length > 0);
  const falta = d ? oQueFalta(d.pendencias) : null;

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Listas Operacionais"
        selo={fechada ? <AvisoCongelado anoMes={anoMes} fechada oQue="dos estornos" /> : null}
        sobre={
          <>
            <p>
              Os créditos de ICMS, PIS e COFINS do mês e os estornos deles, que o Realizado por Obra usa nos custos das obras (na venda global e na mercantil),
              e que a aba Impostos dos Resultados e as Premissas do Realizado por Obra (Créditos e Estornos) mostram. O Creditado vem das notas fiscais de
              entrada do TOTVS RM (a sentença BPM.CONTR.002), numa tabela por unidade (Matriz e Filial), por conta contábil; o Estornado é o Creditado × (100% −
              o percentual de aproveitamento da unidade: o mesmo no PIS e no COFINS e outro no ICMS), menos nas contas Sem Estorno, que ficam com o crédito
              inteiro; e a Conta da DRE leva cada conta do RM a uma conta dos Créditos de Impostos (Matérias Primas, Gastos Gerais Variáveis e Frete e Descarga)
              ou a deixa Fora dos Créditos.
            </p>
            <p className="mt-2">
              Os valores finais, somados por unidade e conta dos créditos, são os Créditos de Impostos do mês. O crédito do ativo imobilizado (o DCIP 1/48 do
              CIAP) não está nas notas de entrada e fica fora.
            </p>
          </>
        }
        comoUsar={
          <ul>
            <li>
              “Buscar Créditos” lê no TOTVS RM as notas de entrada do mês, de todos os tipos de movimento (perto de um minuto), e substitui as contas da busca
              anterior. Entra só o imposto de CST que dá crédito (no PIS e no COFINS, de 50 a 56 e de 60 a 66; no ICMS, todos menos 90, 40 e 51); o imposto de
              um item rateado entre centros de custo se divide pelo valor de cada centro; e a conta é a contábil do item ou, sem ela, a debitada.
            </li>
            <li>
              Sem o TOTVS RM configurado no servidor, o “Buscar Créditos” não aparece: os Créditos de Impostos do mês se importam pela aba Impostos (Lista) do
              LISTAS REALIZADO (RESULTADOS), em Importações, e a tabela Créditos de Impostos Gravados mostra os valores importados. Com o RM configurado, a
              importação dessa aba fica de fora, e os créditos vêm só da busca.
            </li>
            <li>
              Na barra da tabela de cada unidade (o nome da unidade fica no rótulo da primeira coluna; a barra começa pela contagem das contas), digite o
              “Aprov. % PIS/COFINS” do mês (o mesmo no PIS e no COFINS) e, quando a unidade tem ICMS creditado, o “Aprov. % ICMS”, e clique em Gravar (o
              disquete, depois dos campos) ou tecle Enter. O campo em vermelho é o que falta.
            </li>
            <li>
              Na coluna Conta da DRE, escolha a conta dos Créditos de Impostos de cada conta do RM, ou Fora dos Créditos. Marque Sem Estorno nas contas cujo
              crédito fica inteiro, sem o aproveitamento (os Fretes, “Exclusivo Não Cumulativo” no arquivo da Contabilidade). As duas escolhas valem para a
              conta nas duas unidades e nas buscas dos meses seguintes.
            </li>
            <li>
              Os valores finais vão para os Créditos de Impostos do mês quando toda conta tem a Conta da DRE e todo imposto creditado (fora os das contas Sem
              Estorno) tem o aproveitamento da unidade. Até lá, o quadro vermelho diz o que falta, os créditos gravados antes ficam como estão, e a etapa Listas,
              na lista das etapas (o caminho da barra do topo), mostra, em amarelo, o número das tabelas sem o aproveitamento gravado.
            </li>
            <li>
              A linha Total de cada tabela soma as contas que passam nos filtros. A tabela Créditos de Impostos Gravados, no fim, traz os valores gravados no
              mês por unidade e conta dos créditos, com o Estornado (%), o total de cada unidade e o Total Geral, que também somam as linhas que passam nos
              filtros (a ordem escolhida num rótulo vale dentro de cada unidade). O “Exportar” de cada tabela leva ao Excel ou ao PDF as linhas que passam nos
              filtros, na ordem da tela, sem as linhas de total. Com a competência fechada, a aba só mostra os valores.
            </li>
          </ul>
        }
        acoes={
          podeEditar && d.rmConfigurado ? (
            <Button type="button" className={botaoPrimario} disabled={buscando} onClick={() => buscar.mutate()} title="As notas de entrada do mês no TOTVS RM">
              <Download className="size-4" />
              {buscando ? "Buscando…" : "Buscar Créditos"}
            </Button>
          ) : null
        }
      />

      <Abas rotulo="Listas" ativa={LISTA_ESTORNOS.slug} abas={abas} />

      {buscando ? (
        <p className="rounded-sm border border-gray-200 bg-white px-4 py-2 text-sm text-gray-700">Buscando no TOTVS RM{andamento ? `: ${andamento}` : "…"}</p>
      ) : null}
      {erroDaBusca ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-2 text-sm text-gray-700">{erroDaBusca}</p>
      ) : null}
      {d && !d.rmConfigurado ? (
        <p className="text-sm text-gray-600">
          O TOTVS RM não está configurado neste servidor: os Créditos de Impostos do mês se importam pela aba Impostos (Lista), em Importações, e a tabela
          Créditos de Impostos Gravados mostra os valores importados.
        </p>
      ) : null}
      {temPendencias && falta ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-2 text-sm text-gray-700">
          Os valores finais desta busca ainda não foram gravados nos Créditos de Impostos de {rotuloMes}. {plural(falta.itens, "Falta", "Faltam")} {falta.texto}
          .
        </p>
      ) : null}

      {consulta.isError ? (
        <div className="rounded-sm border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os estornos.")}</p>
        </div>
      ) : !d ? (
        <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
      ) : (
        <>
          {UNIDADES_DOS_ESTORNOS.map((u) => (
            <TabelaDaUnidade
              key={u.codigo}
              anoMes={anoMes}
              rotuloMes={rotuloMes}
              unidade={u}
              dados={d}
              cols={cols}
              destinos={destinos}
              podeEditar={podeEditar}
              fechada={fechada}
              onContaDaDre={(contaRm, linhaDREId) => contaDaDre.mutate({ contaRm, linhaDREId })}
              contaDaDrePendente={contaDaDre.isPending ? (contaDaDre.variables?.contaRm ?? null) : null}
              onSemEstorno={(contaRm, marcar) => semEstorno.mutate({ contaRm, semEstorno: marcar })}
              semEstornoPendente={semEstorno.isPending ? (semEstorno.variables?.contaRm ?? null) : null}
              aposGravar={aposGravar}
            />
          ))}
        </>
      )}

      {d ? <TabelaDosGravados itens={d.gravados.itens} vazia={`Nenhum Crédito de Impostos gravado em ${rotuloMes}.`} rotuloMes={rotuloMes} /> : null}
    </div>
  );
}
