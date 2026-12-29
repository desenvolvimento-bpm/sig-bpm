"use client";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Search, Sigma } from "lucide-react";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Abas } from "@/components/shared/Abas";
import { BarraComLupa, ListaNaLupa } from "@/components/shared/ListaNaLupa";

import type { EtapaDoTour } from "@/components/shared/TourDaTela";

import { lerAnoMes, moeda, moedaInteira } from "../utils/formatacao";
import { formato } from "@/app/resultados-empresariais/services/relatoriosService";
import type { SituacaoCompetencia } from "../../services/apuracaoService";
import { etapaDoCongelado } from "../../components/AvisoCongelado";
import { CreditosDoMes, ExportarCreditosDoMes } from "../impostos/components/CreditosDoMes";
import { AbaLinhas, BotaoGravarLinhas } from "../linhas/LinhasContent";
import { AbaRateios, AcoesDosRateios, SeloDosRateios, useRateiosNoTour } from "../rateios/RateiosContent";
import { DetalheDialog } from "./components/DetalheDialog";
import { ExportarDRE } from "./components/ExportarDRE";
import { AcoesApuracao, SituacaoApuracao, textoDaApuracao, useSituacaoDaApuracao } from "./components/PainelApuracao";
import { InfoAgrupamento } from "./components/InfoAgrupamento";
import { VolumesDialog } from "./components/VolumesDialog";
import { Agrupador, fundoDaLinha, SeletorNivel, semPrimeiroTotalDaRol, useNiveisDRE } from "./components/NiveisDRE";
import { dreService, mensagemDeErro, ROTULO_CHAVE, UNIDADES, type LinhaDRE, type VisaoDetalhe } from "./services/dreService";
import { useNomesDasUnidades } from "@/hooks/useNomesDasUnidades";
import { descricaoDeOrigem, ehAConta, slugDaDRE } from "@/lib/contasDaDRE";
import { agrupaNaDREDoMes, agruparDREDoMes, ehServicos } from "@/lib/custosDeServicosAgrupados";
import { ABA_RECEITAS_POR_OBRA, ExportarReceitasPorObra, ReceitasPorObraDosResultados, useReceitasPorObra } from "@/app/resultados-empresariais/resultados/ReceitasPorObra";

const ehVolume = (l: LinhaDRE) => l.grupoSigla === "P" || l.grupoSigla === "S";
/** As larguras das colunas de números, iguais nos rótulos da faixa do título e nas células (13/11/2026: o % e o R$/m³). */
const COLUNA = { valor: "w-36", pct: "w-24", unitario: "w-28" };
const volume = (v: string) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/**
 * Consolidado, uma das unidades (1 a 7), a visão por centro de custo (com os movimentos sem centro no topo da lista), as linhas, os
 * rateios ou os créditos de impostos. A aba Obras saiu em 16/12/2026 (pedido do Adão: o Realizado por Obra cumpre esse papel).
 */
type Visao = "consolidado" | "centros" | "linhas" | "rateios" | "impostos" | typeof ABA_RECEITAS_POR_OBRA | number;
const ABA_DA_UNIDADE = ["consolidado", "matriz", "filial", "servicos", "despesas", "rn", "extra_operacional", "leben"];
const VISOES: Array<{ visao: Visao; aba: string; nome: string }> = [
  { visao: "consolidado", aba: "consolidado", nome: "Consolidado" },
  ...UNIDADES.map((u) => ({
    visao: u.codigo as Visao,
    aba: ABA_DA_UNIDADE[u.codigo],
    get nome() {
      return u.nome;
    },
  })),
  // Os movimentos sem centro de custo ficam no topo da lista de Centros de Custo (07/12/2026, pedido do Adão, como em Resultados
  // Empresariais), para quem lê a aba sem_centros no perfil.
  { visao: "centros", aba: "centros", nome: "Centros de Custo" },
  // A DRE de cada unidade dividida entre as linhas, gravada na apuração (07/12/2026, pedido do Adão: depois de Centros de Custo).
  { visao: "linhas", aba: "linhas", nome: "Linhas" },
  // Os percentuais de cada chave de rateio do mês (07/12/2026, pedido do Adão: antes de Impostos).
  { visao: "rateios", aba: "rateios", nome: "Rateios" },
  // Os Créditos de Impostos do mês, como em Resultados Empresariais.
  { visao: "impostos", aba: "impostos", nome: "Impostos" },
  // As Receitas por Obra (28/12/2026, pedido do Adão; de início, no Painel de Bordo), no fim: as obras com movimento no mês e a receita
  // líquida de cada natureza.
  { visao: ABA_RECEITAS_POR_OBRA, aba: ABA_RECEITAS_POR_OBRA, nome: "Receitas por Obra" },
];

/**
 * Linhas que abrem o detalhamento até os lançamentos: os itens e os impostos
 * das unidades, desde que o usuário alcance as movimentações delas (o recorte
 * do Gestor por departamento, Passo 22, que o backend informa em podeDetalhar).
 */
// Os Impostos Operacionais pela descrição de origem (25/11/2026), que não muda com a Descrição.
const detalhavel = (l: LinhaDRE) => !ehVolume(l) && (l.tipo === "ITEM" || ehAConta(l, "Impostos Operacionais")) && l.podeDetalhar !== false;

/** Linhas de volume (Produção, Expedição, Montagem, Acompanhamento): abrem as listas por obra, no consolidado e nas unidades. */
const listavel = (l: LinhaDRE, visao: VisaoDetalhe) => ehVolume(l) && l.tipo === "ITEM" && ("unidade" in visao || "consolidado" in visao);

function Composicao({ l }: { l: LinhaDRE }) {
  const c = l.composicao;
  if (!c) return null;
  return (
    <div className="space-y-1 text-xs text-gray-600">
      <p>{c.regra}</p>
      {c.direto !== undefined ? <p>Diretos: {moeda(c.direto)}</p> : null}
      {c.rateios?.map((r) => (
        <p key={`${r.chave}|${r.destino}|${r.competencia ?? ""}`}>
          Rateio {ROTULO_CHAVE[r.chave] ?? r.chave}
          {r.competencia ? ` (lançamentos manuais, com os percentuais de ${r.competencia})` : ""}: {r.base.split(": ")[1] ? moeda(r.base.split(": ")[1]) : r.base} ×{" "}
          {(Number(r.percentual) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}% = {moeda(r.valor)}
        </p>
      ))}
      {c.unidades?.map((u) => (
        <p key={u.unidade}>
          {u.nome}: {ehVolume(l) ? volume(u.valor) : moeda(u.valor)}
        </p>
      ))}
      {c.centros?.map((cc) => (
        <p key={`${cc.codigoRM}|${cc.nome}`}>
          {cc.codigoRM ?? "sem código"} · {cc.nome}: {moeda(cc.valor)}
        </p>
      ))}
      {c.observacao ? <p className="text-gray-500">{c.observacao}</p> : null}
    </div>
  );
}


function TabelaDRE({
  linhas: recebidas,
  anoMes,
  visao,
  titulo,
  aoLadoDoTitulo,
  antesDoTitulo,
}: {
  linhas: LinhaDRE[];
  anoMes: string;
  visao: VisaoDetalhe;
  titulo: string;
  /** Conteúdo logo depois do título (o botão de informação do centro de custo). */
  aoLadoDoTitulo?: ReactNode;
  /** Logo antes do título (11/12/2026: a lupa da lista dos centros de custo). */
  antesDoTitulo?: ReactNode;
}) {
  // A base teste Custos de Serviços Agrupados (01/12/2026, pedido do Adão): no Consolidado e em Serviços, o CSM e o CSC somados num
  // só departamento, o CS, e as receitas de montagem e complementar nas de serviços (lib/custosDeServicosAgrupados; o Exportar também).
  // Os centros de custo da DRE do mês ficam com as linhas de origem (03/12/2026). Em Serviços, o % do Frete e Descarga sobre a Receita
  // Líquida de Serviços (03/12/2026, pedido do Adão).
  const agrupa = agrupaNaDREDoMes(visao);
  const servicos = ehServicos(visao);
  const todas = useMemo(() => (agrupa ? agruparDREDoMes(recebidas, { servicos }) : recebidas), [agrupa, recebidas, servicos]);
  // Os níveis (Totais, Atribuições, Contas) e os agrupadores, como no contorno da planilha; sem o primeiro total da ROL,
  // que repete o segundo (22/10/2026).
  const semRolRepetida = useMemo(() => semPrimeiroTotalDaRol(todas), [todas]);
  const niveis = useNiveisDRE(semRolRepetida, "sig.dre.nivel", undefined, "aberta");

  const [aberta, setAberta] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<string | null>(null);
  const [listasDe, setListasDe] = useState<LinhaDRE | null>(null);
  // As linhas que chegam aos lançamentos abrem o detalhamento; as de volume, as listas; as demais (totais) abrem a composição.
  const comLupa = (l: LinhaDRE) => detalhavel(l) || listavel(l, visao);
  const abre = (l: LinhaDRE) => !!l.composicao && !comLupa(l);
  const clica = (l: LinhaDRE) => comLupa(l) || abre(l);
  const nomeVisao = titulo.replace(/^DRE · /, "");
  // Sem a coluna R$/m³ no Consolidado (02/12/2026, pedido do Adão, como em Resultados Empresariais).
  const comUnitario = !("consolidado" in visao);
  return (
    // Destaque amarelo-ouro à esquerda, como nos quadros da Receita Prévia.
    <div data-tour="tabela-da-dre" className="rounded-sm border border-gray-200 bg-white">
      {/* Título como nos quadros da Receita Prévia e de Rateios; fica preso no topo ao rolar a DRE (E10 do levantamento de layout). */}
      <div data-tour="titulo-da-dre" className="sticky top-[var(--topo-tabela,0px)] z-10 flex items-center gap-4 border-b border-gray-200 bg-bpm-primary py-3 pl-4">
        {/* Os níveis da planilha (1, 2 e 3 do contorno do Excel), num menu. */}
        <SeletorNivel nivel={niveis.nivelGeral} onEscolher={niveis.escolherNivel} />
        {antesDoTitulo}
        <h2 className="text-base font-bold tracking-wide text-gray-900 uppercase">{titulo}</h2>
        {aoLadoDoTitulo}
        {/*
         * Sobre as colunas dos números, com as larguras e o espaço das células (o px-4): o Valor, o % e o R$/m³ (13/11/2026,
         * pedido do Adão, com as regras dos Resultados Empresariais). A faixa não tem o espaço da direita: o da última célula.
         */}
        <div className="ml-auto flex shrink-0">
          <span className={`${COLUNA.valor} px-4 text-right text-base font-bold tracking-wide text-gray-900 uppercase`}>Valor</span>
          <span className={`${COLUNA.pct} px-4 text-right text-base font-bold tracking-wide text-gray-900`}>%</span>
          {comUnitario ? <span className={`${COLUNA.unitario} px-4 text-right text-base font-bold tracking-wide text-gray-900`}>R$/m³</span> : null}
        </div>
      </div>
      <table className="tabela-sig w-full border-collapse text-sm">
        <tbody>
          {niveis.linhas
            .filter(niveis.visivel)
            .map((l) => {
              const destaque = l.tipo !== "ITEM";
              const aberto = aberta === l.codigo;
              return (
                <Fragment key={l.codigo}>
                  <tr
                    className={`${destaque ? "border-y border-gray-300 font-bold" : "border-t border-gray-100"} ${fundoDaLinha(l, niveis.nivelDa(l))} ${clica(l) ? "cursor-pointer hover:bg-gray-100" : ""}`}
                    onClick={() =>
                      detalhavel(l) ? setDetalhe(l.codigo) : listavel(l, visao) ? setListasDe(l) : abre(l) ? setAberta(aberto ? null : l.codigo) : undefined
                    }
                    title={detalhavel(l) ? "Ver os lançamentos de origem" : listavel(l, visao) ? "Ver as listas por obra" : abre(l) ? "Ver a composição" : undefined}
                  >
                    <td className={`py-1.5 pr-4 break-words ${niveis.recuo(l)} ${destaque ? "text-gray-900" : "text-gray-700"}`}>
                      <span className="inline-flex items-center gap-1">
                        {/* O agrupador da linha: abre e fecha o que está abaixo dela. */}
                        <Agrupador grupo={niveis.grupo(l)} fechado={niveis.fechado(l)} onAlternar={() => niveis.alternar(l.codigo)} />
                        {comLupa(l) ? <Search className="size-3.5 text-gray-400" /> : abre(l) ? <Sigma className="size-3.5 text-gray-400" /> : null}
                        {l.descricao}
                      </span>
                    </td>
                    <td className={`${COLUNA.valor} px-4 py-1.5 text-right`}>
                      {/* Os valores sem os centavos; os volumes com as casas da lista. */}
                      {l.tipo === "SECAO" ? "" : l.valor === null ? "—" : ehVolume(l) ? volume(l.valor) : moedaInteira(l.valor)}
                    </td>
                    {/* O % e o R$/m³, como nos Resultados Empresariais: em branco sem a coluna ou sem a base. */}
                    <td className={`${COLUNA.pct} px-4 py-1.5 text-right text-xs ${destaque ? "text-gray-700" : "text-gray-500"}`}>
                      {l.pct === null || l.pct === undefined ? "" : formato.pct(l.pct)}
                    </td>
                    {comUnitario ? (
                      <td className={`${COLUNA.unitario} px-4 py-1.5 text-right text-xs ${destaque ? "text-gray-700" : "text-gray-500"}`}>
                        {l.unitario === null || l.unitario === undefined ? "" : formato.valor(l.unitario)}
                      </td>
                    ) : null}
                  </tr>
                  {aberto && abre(l) ? (
                    <tr className="border-t border-gray-100 bg-gray-50/50">
                      <td colSpan={comUnitario ? 4 : 3} className="px-8 py-2">
                        <Composicao l={l} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
        </tbody>
      </table>
      {detalhe ? <DetalheDialog anoMes={anoMes} linha={detalhe} visao={visao} onFechar={() => setDetalhe(null)} /> : null}
      {listasDe ? (
        <VolumesDialog
          anoMes={anoMes}
          linha={listasDe.codigo}
          unidade={"unidade" in visao ? visao.unidade : undefined}
          nomeVisao={nomeVisao}
          valorApurado={listasDe.valor}
          onFechar={() => setListasDe(null)}
        />
      ) : null}
    </div>
  );
}

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const Erro = ({ erro, padrao }: { erro: unknown; padrao: string }) => (
  <div className="rounded-sm border border-red-200 bg-red-50 p-4">
    <p className="text-sm text-red-700">{mensagemDeErro(erro, padrao)}</p>
  </div>
);
const SemApuracao = () => (
  <div className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
    Nenhuma apuração ainda. Apure os rateios e a receita prévia do mês e, depois, a DRE.
  </div>
);
/** Centros de Custo (com os S/ Centro de Custo) saem dos lançamentos desde a importação do balancete. */
const SemLancamento = ({ oQue }: { oQue: string }) => (
  <div className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
    {oQue} Esta aba se consulta desde a importação do Cubo Contábil, antes da apuração, com os lançamentos já classificados.
  </div>
);

/**
 * Na DRE de um centro de custo, só os custos de produção e de serviços e as
 * despesas de logística, técnicas, comerciais e administrativas, nas
 * atribuições de mão de obra (direta e indireta), de gastos gerais (variáveis,
 * diretos, indiretos e comerciais) e de depreciação que têm valor. Cada total
 * soma só as atribuições que aparecem.
 */
const TOTAIS_DO_CENTRO = new Set(["CPP", "CSM", "CSC", "DL", "DT", "DC", "DA"]);
// Pela descrição de origem dos subtotais (25/11/2026: a última parte do código, que não muda com a Descrição).
const ATRIBUICOES_DO_CENTRO = new Set(
  ["MÃO DE OBRA DIRETA", "MÃO DE OBRA INDIRETA", "GASTOS GERAIS VARIÁVEIS", "GASTOS GERAIS DIRETOS", "GASTOS GERAIS INDIRETOS", "GASTOS GERAIS COMERCIAIS", "DEPRECIAÇÃO"].map(slugDaDRE),
);
function linhasDoCentro(linhas: LinhaDRE[]) {
  const partes = (c: string) => c.split(".");
  const prefixo = (c: string) => partes(c).slice(0, 2).join(".");
  const mostradas = linhas.filter(
    (l) =>
      l.tipo !== "ITEM" &&
      partes(l.codigo).length === 3 &&
      TOTAIS_DO_CENTRO.has(partes(l.codigo)[0]) &&
      ATRIBUICOES_DO_CENTRO.has(descricaoDeOrigem(l.codigo)) &&
      Number(l.valor ?? 0) !== 0,
  );
  const atribuicoes = new Set(mostradas.map((l) => prefixo(l.codigo)));
  // O total de cada grupo passa a ser a soma das atribuições mostradas, em centavos para não acumular erro.
  const soma = new Map<string, number>();
  for (const a of mostradas) {
    const g = partes(a.codigo)[0];
    soma.set(g, (soma.get(g) ?? 0) + Math.round(Number(a.valor) * 100));
  }
  return linhas
    .filter((l) => {
      if (l.tipo === "SECAO") return false;
      const p = partes(l.codigo);
      return p.length === 2 ? l.tipo !== "ITEM" && soma.has(p[0]) : atribuicoes.has(prefixo(l.codigo));
    })
    // Sem a composição (Σ): nos centros, os totais são a soma do que a tabela mostra.
    .map((l) => {
      const p = partes(l.codigo);
      return p.length === 2 ? { ...l, valor: (soma.get(p[0])! / 100).toFixed(2), composicao: null } : { ...l, composicao: null };
    });
}

/**
 * Os agrupadores dos movimentos sem centro de custo no topo da lista dos centros (07/12/2026, pedido do Adão, como em Resultados
 * Empresariais), em maiúsculas e em negrito: "S/ CENTRO DE CUSTO (MATRIZ)"… A chave deles leva o prefixo, para não se confundir com um
 * centro.
 */
const PREFIXO_SEM_CENTRO = "sem:";
const SUFIXO_SEM_CENTRO: Record<string, string> = {
  PRODUCAO_MATRIZ: "MATRIZ",
  PRODUCAO_FILIAL: "FILIAL",
  DVV_MATRIZ: "DVV MATRIZ",
  DVV_FILIAL: "DVV FILIAL",
  SERVICOS: "SERVIÇOS",
  LOGISTICA: "LOGÍSTICA",
  TECNICO: "TÉCNICO",
  COMERCIAL: "COMERCIAL",
  ADMINISTRATIVO: "ADMINISTRATIVO",
};
const nomeSemCentro = (g: { codigo: string; nome: string }) => `S/ CENTRO DE CUSTO (${SUFIXO_SEM_CENTRO[g.codigo] ?? g.nome.toUpperCase()})`;

/** Um item da lista dos centros: um agrupamento de centros ou um agrupador sem centro de custo. */
type ItemDosCentros = { chave: string; nome: string; grupo: string | null; semCentro: string | null };

/**
 * A lista dos centros do mês e o escolhido: o escolhido, enquanto existir no mês; senão, o primeiro da lista (os S/ Centro de Custo
 * vêm antes, para quem os vê: quem lê a aba Sem Centros de Custo no perfil, menos o Coordenador, que vê só os centros dele). A lista e o
 * escolhido, também para o Exportar.
 */
function useCentroEscolhido(anoMes: string, ativo: boolean, escolhido: string | null) {
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const comSemCentros = hasPermission("dre.sem_centros:ler") && (!user?.acesso.recorteCentro || !!user.acesso.recorteDepartamento);
  const grupos = useQuery({ queryKey: ["dre", anoMes, "grupos"], queryFn: () => dreService.grupos(anoMes), enabled: ativo });
  const semCentros = useQuery({ queryKey: ["dre", anoMes, "sem-centros"], queryFn: () => dreService.semCentros(anoMes), enabled: ativo && comSemCentros });
  const itens: ItemDosCentros[] = [
    ...(comSemCentros ? (semCentros.data?.grupos ?? []) : []).map((g) => ({ chave: `${PREFIXO_SEM_CENTRO}${g.codigo}`, nome: nomeSemCentro(g), grupo: null, semCentro: g.codigo })),
    ...(grupos.data?.grupos ?? []).map((g) => ({ chave: g.grupo, nome: g.grupo, grupo: g.grupo, semCentro: null })),
  ];
  const atual = (escolhido ? itens.find((i) => i.chave === escolhido) : undefined) ?? itens[0] ?? null;
  const carregando = grupos.isPending || (comSemCentros && semCentros.isPending);
  return { itens, atual, carregando, erro: grupos.error ?? (comSemCentros ? semCentros.error : null) };
}

function VisaoCentros({ anoMes, centros, onEscolher }: { anoMes: string; centros: ReturnType<typeof useCentroEscolhido>; onEscolher: (chave: string) => void }) {
  const { user } = useAuth();
  const { itens, atual, carregando, erro } = centros;
  const grupo = atual?.grupo ?? null;
  const semCentro = atual?.semCentro ?? null;
  const centro = useQuery({
    queryKey: ["dre", anoMes, "centros", grupo],
    queryFn: () => dreService.centros(anoMes, grupo!),
    enabled: grupo !== null,
  });
  const doSemCentro = useQuery({
    queryKey: ["dre", anoMes, "sem-centro", semCentro],
    queryFn: () => dreService.semCentro(anoMes, semCentro!),
    enabled: semCentro !== null,
  });
  const linhas = useMemo(() => linhasDoCentro(centro.data?.linhas ?? []), [centro.data]);

  if (erro) return <Erro erro={erro} padrao="Erro ao carregar os centros de custo." />;
  if (carregando) return <Carregando />;
  if (itens.length === 0) {
    return user?.acesso.recorteDepartamento ? (
      <div className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
        Nenhum centro de custo dos seus departamentos tem lançamento neste mês.
      </div>
    ) : (
      <SemLancamento oQue="Nenhum centro de custo tem lançamento classificado neste mês." />
    );
  }
  const consulta = semCentro !== null ? doSemCentro : centro;
  // A lista dos centros na lupa antes do nome, na barra do título da DRE (11/12/2026, pedido do Adão), no lugar da lista à esquerda.
  const lupa = (
    <ListaNaLupa
      itens={itens.map((i) => ({ chave: i.chave, nome: i.nome, negrito: !!i.semCentro }))}
      escolhido={atual?.chave ?? null}
      onEscolher={onEscolher}
      rotulo="Pesquisar centro de custo"
      placeholder="Centro de Custo…"
      vazio="Nenhum centro com esse nome."
    />
  );
  return (
    <div className="min-w-0">
      {consulta.isError ? (
        <div className="space-y-3">
          <BarraComLupa lupa={lupa} nome={atual?.nome ?? ""} />
          <Erro erro={consulta.error} padrao="Erro ao carregar o centro de custo." />
        </div>
      ) : consulta.isPending || !atual ? (
        <Carregando />
      ) : semCentro !== null ? (
        <TabelaDRE key={atual.chave} linhas={doSemCentro.data!.linhas} anoMes={anoMes} visao={{ semCentro }} titulo={atual.nome} antesDoTitulo={lupa} />
      ) : (
        <>
          <TabelaDRE
            key={atual.chave}
            linhas={linhas}
            anoMes={anoMes}
            visao={{ grupo: grupo! }}
            titulo={grupo ?? ""}
            antesDoTitulo={lupa}
            aoLadoDoTitulo={<InfoAgrupamento grupo={grupo ?? ""} centros={centro.data?.centros ?? []} />}
          />
          {linhas.length === 0 ? (
            <p className="mt-3 text-sm text-gray-600">Este centro não tem custos nem despesas de mão de obra ou de gastos gerais neste mês.</p>
          ) : null}
        </>
      )}
    </div>
  );
}

/** O que o tour da tela Resultados precisa saber dela: a aba, a situação da apuração, as permissões e os botões da lista de ações. */
type ContextoDoTour = {
  visao: Visao | null;
  situacao: SituacaoCompetencia | undefined;
  hasPermission: (p: string) => boolean;
  comExportar: boolean;
  rateios: ReturnType<typeof useRateiosNoTour>;
};

/** O Sobre Esta Tela em tour, conforme a aba aberta, com os botões da apuração que a lista de ações mostra. */
function tourDosResultados({ visao, situacao: s, hasPermission, comExportar, rateios }: ContextoDoTour): EtapaDoTour[] {
  const fechada = s?.competencia.status === "FECHADA";
  const editaCompetencia = hasPermission("competencias:editar");
  const extrato: EtapaDoTour = {
    titulo: "Extrato",
    texto:
      "No extrato de uma linha, a conta de um lançamento contábil abre o Cubo Contábil dela no mês: nele, o botão Itens mostra os itens da requisição ou da nota fiscal, e o Contestar sugere outro centro de custo ou outra conta. O ícone ao lado do centro ou da conta marca uma correção.",
  };
  const niveis: EtapaDoTour = {
    titulo: "Níveis",
    alvo: '[data-tour="titulo-da-dre"]',
    texto: "A seta antes do título escolhe até que nível a DRE se abre: Totais, Atribuições ou Contas. A seta à esquerda de cada total ou atribuição abre e fecha só aquele grupo.",
  };
  const agrupada = typeof visao === "number" || visao === "consolidado" ? agrupaNaDREDoMes(visao === "consolidado" ? { consolidado: true } : { unidade: visao }) : false;
  const daAba: EtapaDoTour[] =
    visao === "centros"
      ? [
          {
            titulo: "Centros de Custo",
            alvo: '[data-tour="titulo-da-dre"]',
            texto:
              "A lupa antes do nome abre a lista dos centros, com os S/ CENTRO DE CUSTO em negrito no topo; o ícone de informação ao lado do nome mostra os centros agrupados. A DRE do centro traz só os custos e as despesas de mão de obra, gastos gerais e depreciação.",
            semAlvo: "Nenhum centro de custo com lançamento neste mês.",
          },
          {
            titulo: "Antes da Apuração",
            texto: "Os centros saem dos lançamentos do Cubo Contábil: consultam-se desde a importação, com o que já está classificado, e mostram os valores apurados depois da apuração.",
          },
          extrato,
        ]
      : visao === "linhas"
        ? [
            {
              titulo: "Linhas",
              alvo: '[data-tour="aba-linhas"]',
              texto:
                "A DRE de cada linha de produto e de obra no mês, da receita à Margem de Contribuição. Escolha a linha pela lupa antes do nome; o valor de um item abre o Extrato da Linha, com os movimentos que o formaram. A DRE das linhas se exporta em Resultados Empresariais › Resultados, na aba Linhas.",
            },
            {
              titulo: "Gravação das Linhas",
              texto:
                "A apuração grava as linhas por último, e o fechamento as congela; enquanto faltarem as linhas ou as obras delas, um destaque diz o que fazer. Para corrigi-las, ajuste as Regras de Rateio, as tarefas das linhas ou os documentos e reapure.",
            },
            ...(hasPermission("dre.linhas:editar")
              ? [
                  {
                    titulo: "Gravar",
                    acao: "Gravar",
                    texto: "Grava, uma vez, as linhas ou as obras que faltam numa competência fechada, com os cadastros de hoje.",
                    semAlvo: "O Gravar aparece só na competência fechada sem as linhas ou as obras gravadas.",
                  },
                ]
              : []),
          ]
        : visao === "rateios"
          ? [
              {
                titulo: "Rateios",
                alvo: '[data-tour="aba-rateios"]',
                texto: `Os percentuais de cada chave de rateio, pelos volumes das listas do mês: uma seção por chave, com o volume total no título e um card por destino. Um Hoje em amarelo é o volume atual das listas, diferente do apurado: reapure para usá-lo.${rateios.apuradoEm ? ` Apurados em ${rateios.apuradoEm}.` : ""}`,
              },
              ...(rateios.botao && hasPermission("dre.rateios:editar")
                ? [{ titulo: rateios.botao, acao: rateios.botao, texto: "Apura os percentuais do mês. Depois da apuração da competência, a aba fica congelada: o que mudar só entra ao reapurar a competência." }]
                : []),
              ...(rateios.congelado ? [etapaDoCongelado(rateios.congelado === "fechada", "do rateio")] : []),
            ]
          : visao === "impostos"
            ? [
                {
                  titulo: "Créditos de Impostos",
                  alvo: '[data-tour="creditos-do-mes"]',
                  texto:
                    "Uma tabela por unidade, Matriz e Filial, com as contas de Matérias Primas, de Gastos Gerais Variáveis da Produção e o Frete e Descarga, o valor de cada uma na DRE apurada e o Creditado e o Estornado do mês, em R$ e em %. Os créditos vêm de Listas › Estornos de Impostos.",
                },
              ]
            : visao === ABA_RECEITAS_POR_OBRA
              ? [
                  {
                    titulo: "Receitas por Obra",
                    alvo: '[data-tour="receitas-por-obra"]',
                    texto:
                      "As obras com lançamento nos centros de obra no mês, a maior receita primeiro, com a receita líquida de cada natureza da Estrutura da DRE e o total. As obras só com custos no mês ficam com zero.",
                  },
                ]
              : visao === null
                ? []
                : [
                    {
                      titulo: "DRE",
                      alvo: '[data-tour="tabela-da-dre"]',
                      texto: `A DRE da aba, com o Valor, o %${visao === "consolidado" ? "" : " e o R$/m³"}. Clique numa linha com a lupa para ver os lançamentos de origem; nas linhas de volume, as listas somadas por obra; nos totais com Σ, a composição.${agrupada ? " Os Custos de Serviços de Montagem e Complementares aparecem somados em Custos de Serviços (CS)." : ""}`,
                      semAlvo: "Nenhuma apuração ainda: apure os rateios e a receita prévia do mês e, depois, a DRE.",
                    },
                    niveis,
                    extrato,
                  ];
  const apuracao: EtapaDoTour[] = s
    ? [
        ...(s.podeApurar && hasPermission("dre:editar")
          ? [
              {
                titulo: s.apurada ? "Reapurar Competência" : "Apurar Competência",
                acao: s.apurada ? "Reapurar Competência" : "Apurar Competência",
                texto: "Refaz o resultado do mês a partir das etapas e congela os valores. Use depois de importar, classificar e lançar os ajustes do mês; os meses se apuram em ordem.",
              },
            ]
          : []),
        ...(!fechada && editaCompetencia
          ? [
              {
                titulo: "Fechar Competência",
                acao: "Fechar Competência",
                texto: "Congela os valores do mês; os meses se fecham em ordem. Com algo pendente, o botão fica apagado, com o motivo na dica; a confirmação avisa as telas do mês sem nenhum valor.",
              },
            ]
          : []),
        ...(s.podeReabrir && editaCompetencia
          ? [{ titulo: "Reabrir Competência", acao: "Reabrir Competência", texto: "Reabre a competência fechada, com uma justificativa registrada; os valores continuam os da apuração até ela ser reapurada." }]
          : []),
        ...(s.reaberturas.length > 0 ? [{ titulo: "Reaberturas", acao: "Reaberturas", texto: "O histórico das reaberturas da competência, com quem reabriu e a justificativa." }] : []),
        ...(!fechada && editaCompetencia
          ? [
              {
                titulo: "Excluir Competência",
                acao: "Excluir Competência",
                texto: "Apaga a competência com tudo o que é dela. Só a mais recente e em aberto se exclui; nas outras, o botão fica apagado, com o motivo na dica.",
              },
            ]
          : []),
      ]
    : [];
  const textoDoExportar =
    visao === "centros"
      ? "Leva a DRE do centro escolhido a um arquivo Excel ou PDF."
      : visao === "impostos"
        ? "Leva as duas tabelas a um arquivo Excel ou PDF, com a unidade de cada linha."
        : visao === ABA_RECEITAS_POR_OBRA
          ? "Leva as obras que os filtros dos rótulos deixam a um arquivo Excel ou PDF."
          : "Leva a DRE da aba a um arquivo Excel ou PDF, com as mesmas cores; em Excel, também um arquivo por centro de custo, num ZIP.";
  return [
    {
      titulo: "Resultados",
      texto:
        "Os resultados do mês: a DRE consolidada, a de cada unidade e a de cada centro de custo, a partir da classificação, dos rateios, da receita prévia e dos lançamentos manuais. A DRE de cada obra fica no Realizado por Obra.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Consolidado, cada unidade (com o RN e a Leben), Centros de Custo, Linhas, Rateios, Impostos e Receitas por Obra. Aparecem só as abas que o seu perfil lê.",
    },
    {
      titulo: "Situação da Apuração",
      alvo: '[data-tour="situacao-da-apuracao"]',
      texto: `${s ? `${textoDaApuracao(s)} ` : ""}Os avisos mostram a competência fechada, as entradas ou os cadastros alterados depois da apuração (reapure para incluí-los) e o bloqueio por uma competência anterior desatualizada, com o atalho para ela.`,
      semAlvo: "Nenhum aviso: a apuração está em dia.",
    },
    ...daAba,
    ...apuracao,
    ...(comExportar ? [{ titulo: "Exportar", acao: "Exportar", texto: textoDoExportar }] : []),
  ];
}

export function DREContent() {
  // O nome das unidades no cadastro nas abas (25/11/2026): a tela se desenha de novo quando os nomes chegam.
  useNomesDasUnidades();
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/fechamento-mensal/${anoMes}/resultados`);
  const periodo = lerAnoMes(anoMes);
  // As abas que o perfil lê (14/10/2026).
  const { hasPermission } = usePermissions();
  const visoes = VISOES.filter((v) => hasPermission(`dre.${v.aba}:ler`));
  // A visão (a aba) lembrada ao recarregar (30/10/2026): guardada como texto; a de uma unidade, o número dela. A lembrada "sem_centros"
  // é a de Centros de Custo, onde os S/ Centro de Custo ficam.
  const [visaoLembrada, setVisaoLembrada] = useAbaLembrada("visao", "consolidado");
  const visaoEscolhida: Visao = /^\d+$/.test(visaoLembrada) ? Number(visaoLembrada) : visaoLembrada === "sem_centros" ? "centros" : (visaoLembrada as Visao);
  const setVisao = (v: Visao) => setVisaoLembrada(String(v));
  const visao: Visao | null = visoes.some((v) => v.visao === visaoEscolhida) ? visaoEscolhida : (visoes[0]?.visao ?? null);
  // A aba pedida no endereço (?aba=linhas, ?aba=rateios, os endereços das antigas telas Linhas e Rateios): desde 29/12/2026, as Abas leem e
  // escrevem a aba no endereço (com o nome dela; a chave antiga também vale).
  const leConsolidado = visoes.some((v) => v.visao === "consolidado");
  const [avisos, setAvisos] = useState<string[]>([]);
  // O centro de custo (ou o S/ Centro de Custo) escolhido fica aqui: o Exportar dele vai para a linha do título, como nas demais visões.
  const [centro, setCentro] = useState<string | null>(null);
  const centros = useCentroEscolhido(anoMes, periodo !== null && visao === "centros", centro);
  // As Receitas por Obra (28/12/2026): as desta competência, só com a aba aberta.
  const receitas = useReceitasPorObra(periodo?.ano, periodo?.mes, visao === ABA_RECEITAS_POR_OBRA);
  const centroEscolhido = centros.atual;
  // Para o tour: a situação da apuração (a consulta dos botões dela) e, na aba Rateios, o botão e o selo dos rateios.
  const situacaoDaApuracao = useSituacaoDaApuracao(anoMes);
  const rateiosNoTour = useRateiosNoTour(anoMes, visao === "rateios");

  // A consolidada também traz o estado da competência e da apuração para o cabeçalho.
  const consolidado = useQuery({
    queryKey: ["dre", anoMes, "consolidado"],
    queryFn: () => dreService.consolidado(anoMes),
    enabled: periodo !== null && leConsolidado,
  });
  const unidade = useQuery({
    // Chave própria ("unidade"): com a aba Consolidado aberta, ["dre", anoMes, visao] seria a mesma chave da consulta
    // consolidada, e a recarga depois da reapuração usava esta função, pedindo a "unidade consolidado" ao servidor.
    queryKey: ["dre", anoMes, "unidade", visao],
    queryFn: () => dreService.consultar(anoMes, visao as number),
    enabled: periodo !== null && typeof visao === "number",
  });

  if (!periodo) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">Competência inválida na URL: {anoMes}.</p>
      </div>
    );
  }
  // Sem a aba Consolidado, a apuração vem da unidade na tela.
  const cabecalho = leConsolidado ? consolidado.data : unidade.data;
  const consulta = visao === "consolidado" ? consolidado : unidade;

  // O Exportar, na linha do título, no fim da barra. Centros (e os S/ Centro de Custo): o Exportar desde a importação do balancete.
  // As abas Linhas e Rateios não têm Exportar (a DRE das linhas se exporta em Resultados Empresariais › Resultados › Linhas).
  const exportar =
    visao === "centros" ? (
      centroEscolhido ? (
        <ExportarDRE anoMes={anoMes} visao={centroEscolhido.semCentro ? { semCentro: centroEscolhido.semCentro } : { grupo: centroEscolhido.grupo! }} />
      ) : null
    ) : visao === "linhas" || visao === "rateios" ? null : visao === "impostos" ? (
      <ExportarCreditosDoMes anoMes={anoMes} />
    ) : visao === ABA_RECEITAS_POR_OBRA ? (
      <ExportarReceitasPorObra receitas={receitas} />
    ) : visao !== null && cabecalho?.apuradoEm ? (
      <ExportarDRE anoMes={anoMes} visao={visao as "consolidado" | number} />
    ) : null;
  // O botão da aba, antes do Exportar: o Apurar Rateios (Rateios) e o Gravar (Linhas, na competência fechada sem as linhas gravadas).
  const acaoDaAba = visao === "rateios" ? <AcoesDosRateios anoMes={anoMes} /> : visao === "linhas" ? <BotaoGravarLinhas anoMes={anoMes} /> : null;

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Resultados"
        tour={tourDosResultados({ visao, situacao: situacaoDaApuracao, hasPermission, comExportar: exportar !== null, rateios: rateiosNoTour })}
        selo={visao === "rateios" ? <SeloDosRateios anoMes={anoMes} /> : null}
        acoes={
          <AcoesApuracao
            anoMes={anoMes}
            onAvisos={setAvisos}
            exportar={
              visao === null ? null : (
                <>
                  {acaoDaAba}
                  {exportar}
                </>
              )
            }
          />
        }
      />

      <SituacaoApuracao anoMes={anoMes} />
      {avisos.length > 0 ? (
        <div className="flex items-start gap-2 rounded-sm border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <ul>{avisos.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      ) : null}

      {visao === null ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
      ) : (
      <>
      {/* As visões no caminho da barra do topo (17/12/2026). */}
      <Abas
        rotulo="Visão da DRE"
        ativa={String(visao)}
        onMudar={(c) => setVisao(VISOES.find((v) => String(v.visao) === c)!.visao)}
        abas={visoes.map((v) => ({ chave: String(v.visao), rotulo: v.nome }))}
      />

      {visao === "centros" ? (
        <VisaoCentros key={anoMes} anoMes={anoMes} centros={centros} onEscolher={setCentro} />
      ) : visao === "linhas" ? (
        <AbaLinhas key={anoMes} anoMes={anoMes} />
      ) : visao === "rateios" ? (
        <AbaRateios key={anoMes} anoMes={anoMes} />
      ) : visao === "impostos" ? (
        <CreditosDoMes key={anoMes} anoMes={anoMes} />
      ) : visao === ABA_RECEITAS_POR_OBRA ? (
        <div data-tour="receitas-por-obra">
          <ReceitasPorObraDosResultados receitas={receitas} />
        </div>
      ) : consulta.isError ? (
        <Erro erro={consulta.error} padrao="Erro ao carregar a DRE." />
      ) : consulta.isPending ? (
        <Carregando />
      ) : (consulta.data?.linhas ?? []).some((l) => l.valor !== null) ? (
        <TabelaDRE
          key={String(visao)}
          linhas={consulta.data!.linhas}
          anoMes={anoMes}
          visao={visao === "consolidado" ? { consolidado: true } : { unidade: visao as number }}
          titulo={`DRE · ${VISOES.find((v) => v.visao === visao)?.nome ?? ""}`}
        />
      ) : (
        <SemApuracao />
      )}
      </>
      )}
    </div>
  );
}
