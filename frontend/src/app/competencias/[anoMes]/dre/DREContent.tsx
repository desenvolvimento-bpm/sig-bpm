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
import { CampoBusca } from "@/components/shared/Filtros";

import { lerAnoMes, moeda, moedaInteira } from "../utils/formatacao";
import { formato } from "@/app/relatorios/services/relatoriosService";
import { CreditosDoMes, ExportarCreditosDoMes } from "../impostos/components/CreditosDoMes";
import { AbaLinhas, BotaoGravarLinhas } from "../linhas/LinhasContent";
import { AbaRateios, AcoesDosRateios, SeloDosRateios, SobreOsRateios } from "../rateios/RateiosContent";
import { DetalheDialog } from "./components/DetalheDialog";
import { ExportarDRE } from "./components/ExportarDRE";
import { AcoesApuracao, SituacaoApuracao, TextoApuracao } from "./components/PainelApuracao";
import { InfoAgrupamento } from "./components/InfoAgrupamento";
import { VolumesDialog } from "./components/VolumesDialog";
import { Agrupador, fundoDaLinha, SeletorNivel, semPrimeiroTotalDaRol, useNiveisDRE } from "./components/NiveisDRE";
import { dreService, mensagemDeErro, ROTULO_CHAVE, UNIDADES, type LinhaDRE, type VisaoDetalhe } from "./services/dreService";
import { useNomesDasUnidades } from "@/hooks/useNomesDasUnidades";
import { descricaoDeOrigem, ehAConta, slugDaDRE } from "@/lib/contasDaDRE";
import { AGRUPA_CUSTOS_DE_SERVICOS, agrupaNaDREDoMes, agruparDREDoMes, ehServicos } from "@/lib/custosDeServicosAgrupados";
import { NotaCustosDeServicosAgrupados } from "@/components/shared/NotaCustosDeServicosAgrupados";

const ehVolume = (l: LinhaDRE) => l.grupoSigla === "P" || l.grupoSigla === "S";
/** As larguras das colunas de números, iguais nos rótulos da faixa do título e nas células (13/11/2026: o % e o R$/m³). */
const COLUNA = { valor: "w-36", pct: "w-24", unitario: "w-28" };
const volume = (v: string) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/**
 * Consolidado, uma das unidades (1 a 7), a visão por centro de custo (com os movimentos sem centro no topo da lista), as linhas, a por
 * obra, os rateios ou os créditos de impostos.
 */
type Visao = "consolidado" | "centros" | "linhas" | "obras" | "rateios" | "impostos" | number;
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
  { visao: "obras", aba: "obras", nome: "Obras" },
  // Os percentuais de cada chave de rateio do mês (07/12/2026, pedido do Adão: antes de Impostos).
  { visao: "rateios", aba: "rateios", nome: "Rateios" },
  // Os Créditos de Impostos do mês, como em Resultados Empresariais.
  { visao: "impostos", aba: "impostos", nome: "Impostos" },
];

/**
 * Linhas que abrem o detalhamento até os lançamentos: os itens e os impostos
 * das unidades, desde que o usuário alcance as movimentações delas (o recorte
 * do Gestor por departamento, Passo 22, que o backend informa em podeDetalhar).
 */
// Os Impostos Operacionais pela descrição de origem (25/11/2026), que não muda com a Descrição.
const detalhavel = (l: LinhaDRE) => !ehVolume(l) && (l.tipo === "ITEM" || ehAConta(l, "Impostos Operacionais")) && l.podeDetalhar !== false;

/** Linhas de volume (Produção, Expedição, Montagem, Acompanhamento): abrem as listas por obra, no consolidado, nas unidades e na obra (só as dela). */
const listavel = (l: LinhaDRE, visao: VisaoDetalhe) => ehVolume(l) && l.tipo === "ITEM" && ("unidade" in visao || "consolidado" in visao || "obra" in visao);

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
}: {
  linhas: LinhaDRE[];
  anoMes: string;
  visao: VisaoDetalhe;
  titulo: string;
  /** Conteúdo logo depois do título (o botão de informação do centro de custo). */
  aoLadoDoTitulo?: ReactNode;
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
    <div className="rounded-sm border border-gray-200 bg-white">
      {/* Título como nos quadros da Receita Prévia e de Rateios; fica preso no topo ao rolar a DRE (E10 do levantamento de layout). */}
      <div className="sticky top-[var(--topo-tabela,0px)] z-10 flex items-center gap-4 border-b border-gray-200 bg-bpm-primary py-3 pl-4">
        {/* Os níveis da planilha (1, 2 e 3 do contorno do Excel), num menu. */}
        <SeletorNivel nivel={niveis.nivelGeral} onEscolher={niveis.escolherNivel} />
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
                    <td className={`py-1.5 pr-4 whitespace-nowrap ${niveis.recuo(l)} ${destaque ? "text-gray-900" : "text-gray-700"}`}>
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
          obra={"obra" in visao ? visao.obra : undefined}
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
/** Centros de Custo (com os S/ Centro de Custo) e Obras saem dos lançamentos desde a importação do balancete. */
const SemLancamento = ({ oQue }: { oQue: string }) => (
  <div className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
    {oQue} Esta aba se consulta desde a importação do balancete, antes da apuração, com os lançamentos já classificados.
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
  const [busca, setBusca] = useState("");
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
  const t = busca.trim().toLowerCase();
  const filtrados = itens.filter((i) => !t || i.nome.toLowerCase().includes(t));
  const consulta = semCentro !== null ? doSemCentro : centro;
  return (
    // A lista dos centros, com busca, à esquerda da DRE do centro (E11 do levantamento de layout); sem o total de cada um.
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      <div className="rounded-sm border border-gray-200 bg-white lg:sticky lg:top-[calc(var(--topo-tabela,0px)+1rem)]">
        <div className="border-b border-gray-200 p-2">
          <CampoBusca rotulo="Buscar centro de custo" valor={busca} onMudar={setBusca} placeholder="Centro de Custo…" largura="w-full" />
        </div>
        <ul className="max-h-[60vh] overflow-y-auto py-1" aria-label="Centros de custo">
          {filtrados.map((i) => (
            <li key={i.chave}>
              <button
                type="button"
                onClick={() => onEscolher(i.chave)}
                aria-current={i.chave === atual?.chave ? "true" : undefined}
                className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left text-sm ${i.semCentro ? "font-bold" : ""} ${i.chave === atual?.chave ? "bg-black text-white" : "text-gray-800 hover:bg-gray-100"}`}
              >
                <span className="min-w-0 truncate" title={i.nome}>
                  {i.nome}
                </span>
              </button>
            </li>
          ))}
          {filtrados.length === 0 ? <li className="px-3 py-2 text-sm text-gray-500">Nenhum centro com esse nome.</li> : null}
        </ul>
      </div>

      <div className="min-w-0">
        {consulta.isError ? (
          <Erro erro={consulta.error} padrao="Erro ao carregar o centro de custo." />
        ) : consulta.isPending || !atual ? (
          <Carregando />
        ) : semCentro !== null ? (
          <TabelaDRE key={atual.chave} linhas={doSemCentro.data!.linhas} anoMes={anoMes} visao={{ semCentro }} titulo={atual.nome} />
        ) : (
          <>
            <TabelaDRE
              key={atual.chave}
              linhas={linhas}
              anoMes={anoMes}
              visao={{ grupo: grupo! }}
              titulo={grupo ?? ""}
              aoLadoDoTitulo={<InfoAgrupamento grupo={grupo ?? ""} centros={centro.data?.centros ?? []} />}
            />
            {linhas.length === 0 ? (
              <p className="mt-3 text-sm text-gray-600">Este centro não tem custos nem despesas de mão de obra ou de gastos gerais neste mês.</p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * A visão por obra (09/10/2026): a lista das obras do mês — os centros de obra do RM (1.98 e 1.99) com lançamento —
 * com busca (sem o resultado de cada uma, pedido de 09/10/2026), à esquerda da DRE da obra, como em Centros de Custo. A DRE da obra tem todos os
 * movimentos: receita operacional, impostos, custos, despesas e receitas e despesas financeiras; e, no grupo PS, os volumes da obra
 * nas listas (30/10/2026).
 */
function VisaoObras({ anoMes, escolhida, onEscolher }: { anoMes: string; escolhida: string | null; onEscolher: (obra: string) => void }) {
  const [busca, setBusca] = useState("");
  const obras = useQuery({ queryKey: ["dre", anoMes, "obras"], queryFn: () => dreService.obras(anoMes) });
  const lista = obras.data?.obras ?? [];
  const obra = useQuery({
    queryKey: ["dre", anoMes, "obra", escolhida],
    queryFn: () => dreService.obra(anoMes, escolhida!),
    enabled: escolhida !== null,
  });

  if (obras.isError) return <Erro erro={obras.error} padrao="Erro ao carregar as obras." />;
  if (obras.isPending) return <Carregando />;
  if (lista.length === 0) return <SemLancamento oQue="Nenhuma obra tem lançamento classificado neste mês." />;
  const t = busca.trim().toLowerCase();
  const filtradas = lista.filter((o) => !t || o.nome.toLowerCase().includes(t) || o.codigo.includes(t));
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      <div className="rounded-sm border border-gray-200 bg-white lg:sticky lg:top-[calc(var(--topo-tabela,0px)+1rem)]">
        <div className="border-b border-gray-200 p-2">
          <CampoBusca rotulo="Buscar obra" valor={busca} onMudar={setBusca} placeholder="Obra ou Código…" largura="w-full" />
        </div>
        <ul className="max-h-[60vh] overflow-y-auto py-1" aria-label="Obras">
          {filtradas.map((o) => (
            <li key={o.codigo}>
              <button
                type="button"
                onClick={() => onEscolher(o.codigo)}
                aria-current={o.codigo === escolhida ? "true" : undefined}
                title={`${o.nome} (${o.codigo})`}
                className={`block w-full px-3 py-1.5 text-left text-sm ${o.codigo === escolhida ? "bg-black text-white" : "text-gray-800 hover:bg-gray-100"}`}
              >
                {/* O código do centro de obra no RM acima do nome (09/10/2026). */}
                <span className={`block text-xs ${o.codigo === escolhida ? "text-gray-300" : "text-gray-500"}`}>{o.codigo}</span>
                <span className="block truncate">{o.nome}</span>
              </button>
            </li>
          ))}
          {filtradas.length === 0 ? <li className="px-3 py-2 text-sm text-gray-500">Nenhuma obra com esse nome ou código.</li> : null}
        </ul>
      </div>

      <div className="min-w-0">
        {obra.isError ? (
          <Erro erro={obra.error} padrao="Erro ao carregar a obra." />
        ) : obra.isPending ? (
          <Carregando />
        ) : (
          <TabelaDRE
            key={escolhida ?? ""}
            linhas={obra.data.linhas}
            anoMes={anoMes}
            visao={{ obra: escolhida! }}
            titulo={obra.data.obra.nome}
            aoLadoDoTitulo={<span className="text-sm whitespace-nowrap text-gray-800">{obra.data.obra.codigo}</span>}
          />
        )}
      </div>
    </div>
  );
}


export function DREContent() {
  // O nome das unidades no cadastro nas abas (25/11/2026): a tela se desenha de novo quando os nomes chegam.
  useNomesDasUnidades();
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/competencias/${anoMes}/dre`);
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
  // A aba pedida no endereço (?aba=linhas, ?aba=rateios: os endereços das antigas telas Linhas e Rateios levam a esta, na aba delas):
  // vira a lembrada, e o endereço volta ao da tela.
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const pedida = new URLSearchParams(window.location.search).get("aba");
    if (!pedida) return;
    if (VISOES.some((v) => String(v.visao) === pedida)) setVisaoLembrada(pedida);
    router.replace(pathname);
    // Só ao abrir a tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const leConsolidado = visoes.some((v) => v.visao === "consolidado");
  const [avisos, setAvisos] = useState<string[]>([]);
  // O centro de custo (ou o S/ Centro de Custo) escolhido fica aqui: o Exportar dele vai para a linha do título, como nas demais visões.
  const [centro, setCentro] = useState<string | null>(null);
  const centros = useCentroEscolhido(anoMes, periodo !== null && visao === "centros", centro);
  const centroEscolhido = centros.atual;
  // A obra escolhida, do mesmo jeito: vale enquanto tiver lançamento no mês; senão, a primeira da lista.
  const [obra, setObra] = useState<string | null>(null);
  const obras = useQuery({ queryKey: ["dre", anoMes, "obras"], queryFn: () => dreService.obras(anoMes), enabled: periodo !== null && visao === "obras" });
  const listaObras = obras.data?.obras ?? [];
  const obraEscolhida = (obra && listaObras.some((o) => o.codigo === obra) ? obra : listaObras[0]?.codigo) ?? null;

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

  // O Exportar, na linha do título, no fim da barra. Centros (e os S/ Centro de Custo) e obras: o Exportar desde a importação do
  // balancete. As abas Linhas e Rateios não têm Exportar (a DRE das linhas se exporta em Resultados Empresariais › Resultados › Linhas).
  const exportar =
    visao === "centros" ? (
      centroEscolhido ? (
        <ExportarDRE anoMes={anoMes} visao={centroEscolhido.semCentro ? { semCentro: centroEscolhido.semCentro } : { grupo: centroEscolhido.grupo! }} />
      ) : null
    ) : visao === "linhas" || visao === "rateios" ? null : visao === "obras" ? (
      obraEscolhida ? <ExportarDRE anoMes={anoMes} visao={{ obra: obraEscolhida }} /> : null
    ) : visao === "impostos" ? (
      <ExportarCreditosDoMes anoMes={anoMes} />
    ) : visao !== null && cabecalho?.apuradoEm ? (
      <ExportarDRE anoMes={anoMes} visao={visao as "consolidado" | number} />
    ) : null;
  // O botão da aba, antes do Exportar: o Apurar Rateios (Rateios) e o Gravar (Linhas, na competência fechada sem as linhas gravadas).
  const acaoDaAba = visao === "rateios" ? <AcoesDosRateios anoMes={anoMes} /> : visao === "linhas" ? <BotaoGravarLinhas anoMes={anoMes} /> : null;

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Resultados"
        comoUsar={
          <ul>
            <li>
              Escolha a visão nas abas: Consolidado, cada unidade (com o RN e a Leben), Centros de Custo, Linhas, Obras (com a lista dos centros, das
              linhas ou das obras à esquerda), Rateios (os percentuais de cada chave de rateio) ou Impostos (os Créditos de Impostos). Aparecem só as
              abas que o seu perfil lê (Controle de Usuários / Perfis).
            </li>
            <li>
              Centros de Custo e Obras saem dos lançamentos do balancete: consultam-se desde a importação, antes da apuração (com o que já está
              classificado). Depois da apuração, os centros de custo mostram os valores apurados.
            </li>
            <li>
              No topo da lista de Centros de Custo, em negrito, os S/ CENTRO DE CUSTO (MATRIZ, FILIAL, DVV MATRIZ, DVV FILIAL, SERVIÇOS…): os
              lançamentos de mão de obra e de gastos gerais sem centro de custo do cadastro, por grupo (pelo departamento da conta e pela filial),
              como em Resultados Empresariais. Aparecem para quem lê os Sem Centros de Custo no perfil (menos o recorte por centro de custo).
            </li>
            <li>
              Em Linhas, escolha a linha na lista à esquerda, por unidade: a tabela mostra a DRE dela no mês, da receita à Margem de Contribuição, com o
              % e (só nas linhas Estrutura, Alveolares, Estacas e Montagem) o R$/m³ da unidade dela, como a aba Linhas dos Resultados Empresariais. O
              valor de um item (menos os volumes) abre o Extrato da Linha: os movimentos que o formaram, com o passo de cada um. Nas linhas de Serviços, a Receita Bruta e a Líquida de Serviços abrem, na Vedação e nas complementares, as medições da
              linha na Receita Prévia (o andamento e as receitas de cada uma) e, na Montagem, o saldo: os lançamentos de serviços de montagem, menos os
              impostos (na receita líquida), a Vedação e as complementares. A lista traz as linhas das unidades (Matriz, Filial e Serviços) cujas abas o seu perfil lê nesta tela, e a linha inativa só quando tem
              valor no mês. O destaque acima da tabela diz quando as linhas foram gravadas (a apuração as grava por último) ou o que falta para
              gravá-las. Uma competência fechada sem as linhas gravadas mostra o botão Gravar, à direita do título: grava as linhas e as obras uma
              vez, com as Regras de Rateio e as tarefas de hoje; a fechada com as linhas e sem as obras grava só as obras. Depois, só reabrindo e
              reapurando. O exercício de cada linha, mês a mês, fica em Resultados Empresariais › Resultados, na aba Linhas.
            </li>
            <li>
              Para levar o custo de uma tarefa à linha dela, escolha a linha na coluna do custo em Cadastros Gerais › Linhas › Correspondência Tarefa ×
              Linha e reapure; para corrigir as linhas, ajuste as Regras de Rateio, as tarefas das linhas ou os documentos (etapa Importações) e
              reapure. As tarefas sem linha e sem regra e a Sem Tarefa estão na etapa Divergências.
            </li>
            <li>
              Em Rateios, cada seção é uma chave de rateio, com o volume total no título e um card por destino: o percentual em destaque e o volume
              apurado. Um “Hoje:” em amarelo, sob o volume, é o volume atual das listas, diferente do apurado: reapure para usá-lo. Para conferir os
              volumes de origem, veja as Listas Operacionais. “Apurar Rateios” (ou “Reapurar Rateios”), à direita do título, apura os percentuais
              do mês; depois da apuração da competência, a aba fica congelada: o que mudar só entra ao reapurar a competência.
            </li>
            <li>Clique numa linha com lupa para ver os lançamentos de origem; nas linhas de volume (Produção, Expedição, Montagem, Acompanhamento), as listas somadas por obra, com o “Exportar” no canto de baixo, à direita (a tabela em Excel, com o total). Nas linhas de Receita Bruta e Líquida de Frete, de Montagem e Complementar, a parte da receita prévia traz no extrato a tabela dos itens importados (os valores e, nos serviços, o andamento de cada medição); nas demais receitas (Pré-Fabricado e Devoluções e Inventários), o botão abre a memória de cálculo.</li>
            <li>
              As colunas % e R$/m³ ficam em branco nas linhas sem elas (os volumes, as contas sem R$/m³) e quando a base é zero; nos centros de custo e sem
              centro de custo, antes da apuração, também (a base é o Consolidado apurado). O Consolidado não tem a coluna R$/m³, só o %. O Exportar leva as
              colunas da aba.
            </li>
            <li>
              No extrato, clique na conta de um lançamento contábil para ver o balancete dela no mês (o modal Balancete): os movimentos da aba
              Balancete (Lista) do LISTAS REALIZADO (RESULTADOS), com a emissão, o cliente ou fornecedor e o histórico de cada um. Abre no centro
              de custo e na filial do lançamento, com a soma ao lado do valor dele; desmarque a caixa para ver a conta inteira.
            </li>
            <li>
              No Balancete, a coluna ID mostra o ID do movimento no RM (a coluna ID do Balancete (Lista)), e o botão Itens, na coluna Ações, abre os itens
              da requisição ou da nota fiscal com esse ID (as abas Requisições (Lista) e Notas Fiscais (Lista) importadas): o produto, o centro de custo, a
              conta, a quantidade e os valores. Abre com os itens do centro de custo e da conta do movimento, que somam o valor dele; desmarque a caixa para
              ver o documento inteiro, com os do movimento em amarelo. Quem contesta marca os itens do movimento e clica em “Contestar Selecionados” (no
              rodapé, à direita): a contestação leva só o valor deles para o novo centro de custo e/ou a nova conta (o item já contestado mostra o número
              da contestação). Quando nenhum item está na conta e no centro de custo do movimento (a nota ou a requisição lançada no balancete em outra
              conta, como num pagamento a fornecedor), os itens ficam sem a caixa, e um aviso diz onde eles estão: conteste o movimento inteiro no
              Balancete. “Voltar aos Movimentos” (à esquerda) volta ao Balancete. “Exportar”, no canto de baixo, à direita, baixa em Excel os itens que
              o modal mostra: as notas fiscais numa aba e as requisições em outra, com o total.
            </li>
            <li>
              “Regras de Rateio”, no canto de baixo do extrato, mostra as regras de rateio vigentes no mês: em cada chave (Projeto, Produção,
              Metalurgia, Armadura e Acompanhamento), como o valor se divide entre as unidades, com um card por destino (o percentual do mês e o volume);
              e os rateios diretos, que não se dividem.
            </li>
            <li>
              “Exportar”, no pé do extrato, baixa um Excel com a aba Movimentações (os lançamentos do extrato, por bloco, com o valor e a parcela na
              linha) e a aba Detalhes (os movimentos do balancete de cada lançamento, item a item: a emissão, o cliente ou fornecedor e o histórico). No
              Balancete, o “Exportar” baixa só a conta: o lançamento numa aba e os movimentos que o modal mostra (no recorte da caixa) na outra.
            </li>
            <li>
              No extrato e no balancete, o centro de custo e a conta são os que valem na DRE. Os corrigidos — pela reclassificação por conta ou por fornecedor (Cadastros
              Gerais / Contábil) ou por uma contestação validada (Contestações de Gastos) — têm um ícone ao lado, que abre o original (o do balancete do
              RM) e o corrigido.
            </li>
            <li>
              No balancete, a coluna Ações tem “Contestar” (de quem edita Contestações de Gastos › Contestações › Solicitadas): o modal sugere o novo centro
              de custo (os de um departamento da DRE, com o código de três níveis, como 1.01.00000001) e/ou a nova conta de resultado (as do departamento do centro e as do Extra-Operacional) do movimento
              (as listas buscam por código ou nome) e, se quiser, o motivo. Com um centro novo de outro departamento, a conta do movimento não serve, e a nova
              conta é obrigatória. “Contestar Anteriores” e “Contestar Posteriores” levam junto os movimentos do
              mesmo fornecedor, conta e centro de custo nas competências anteriores e nas seguintes, com o total que muda. O movimento com uma contestação
              em andamento mostra o número e a situação dela; o que chega à linha pelo rateio de outra (como os da Metalurgia nas linhas de Serviços)
              mostra “Rateio”: contesta-se na linha de origem. A lupa ao lado de cada campo abre a lista inteira — os centros de custo (o departamento, a atribuição e o rateio) e as Contas de Resultado (a linha e o grupo da DRE, o departamento, a atribuição e o rateio) —, e clicar num item o escolhe. No canto de baixo do modal, “Regras de Rateio” mostra as regras vigentes no mês do movimento: como cada rateio se divide entre as unidades.
            </li>
            <li>
              Os lançamentos de rateio das contestações de competências fechadas (Lançamentos / Contestações) entram no extrato em blocos à parte,
              “com os percentuais de” cada competência dos movimentos: o percentual é o daquela competência, e não o deste mês.
            </li>
            <li>
              Sem o Acesso a Informações Sensíveis no perfil (Controle de Usuários / Perfis), as linhas de Mão de Obra Direta e Indireta (Remunerações
              CLT e PJ, Horas Extras, Multas Rescisórias, Encargos e Benefícios e Pró Labore Diretoria) mostram os valores, mas não abrem o extrato.
            </li>
            <li>No menu de níveis (a seta antes do título da tabela), escolha Totais, Atribuições ou Contas para recolher ou expandir a DRE nos três níveis da planilha; as contas, sem negrito, só aparecem em Contas, menos as de Produção e Serviços (PS), os volumes, que aparecem em todos os níveis. A seta à esquerda de cada total ou atribuição abre e fecha só aquele grupo.</li>
            <li>
              Em Impostos, uma tabela por unidade (Matriz e Filial), com as contas de Matérias Primas, de Gastos Gerais Variáveis da Produção e o Frete e
              Descarga, o valor de cada uma na DRE apurada da unidade e o Creditado (R$) e o Estornado (R$) do mês, cada um com o % sobre o valor da conta.
              Os R$ vêm da aba Impostos (Lista) importada (Importações); sem ela, um traço. O Total e cada grupo somam os R$ das contas, com o % sobre a soma
              delas. Os menus de níveis e as setas dos grupos funcionam como na DRE. No recorte
              por departamento ou por centro de custo, a aba não aparece.
            </li>
            <li>Em Centros de Custo, escolha o centro na lista à esquerda; o ícone de informação ao lado do nome mostra o agrupamento e os centros de custo agrupados. A DRE do centro traz só os custos e as despesas de mão de obra, gastos gerais e depreciação.</li>
            <li>Em Obras, escolha a obra na lista à esquerda (o código do centro de custo da obra fica acima do nome; a busca aceita os dois): a DRE da obra traz todos os movimentos lançados no centro de custo dela — receita, impostos, custos, despesas e financeiros —, sem as margens e os resultados calculados. Nas receitas, como na DRE das unidades: as contas de Reconhecimento do CPV ficam de fora (no centro da obra, elas anulam o faturamento, porque a DRE reconhece a receita na produção); a receita prévia de frete da obra sai da Receita Bruta do Pré-Fabricado e vai à de Frete; a complementar sai da de Montagem e vai à Complementar. No extrato dessas linhas, o botão da receita prévia abre a memória de cálculo só com a obra.</li>
            <li>
              “Excluir Competência” apaga a competência com tudo o que é dela (importações, lançamentos, listas, apuração, divergências): só a mais
              recente e em aberto (não fechada) — nas outras, o botão fica apagado, com o motivo na dica. A confirmação mostra o que sai e pede a
              competência digitada (MM/AAAA); a exclusão fica no log de auditoria e não se desfaz.
            </li>
            <li>
              A Receita Operacional Líquida (ROL) aparece uma vez, depois da receita bruta e dos impostos (o total do topo, que a repetia, não aparece;
              nas visões que só têm ele, fica). As atribuições (Mão de Obra Direta, Gastos Gerais Indiretos, Impostos Operacionais…) ficam num amarelo
              claro; os totais (PS, ROB, IRB, CP, CS (CSM e CSC onde aparecem separados), DVV, DL, DT, DC, DA, DML, RFC, RFNC, DFC e DFNC), num amarelo um tom acima; e as linhas de
              resultado (ROL, CPV, MB, MC, DFO, EBITDA, EBIT, NOPAT, RF, DF e RL), num amarelo mais forte, mais claro que o dos rótulos. O Exportar leva as
              mesmas cores.
            </li>
            <li>Use “Apurar Competência” (ou “Reapurar Competência”) depois de importar, classificar e lançar os ajustes do mês.</li>
            <li>
              O aviso amarelo “Entradas ou cadastros alterados depois da apuração” lista o que mudou — as entradas do mês e, com a competência ainda
              aberta, qualquer Cadastro da Controladoria (Unidades, Centros de Custo, Contas de Resultado, Linhas, Estrutura da DRE, Regras de
              Rateio e os Indicadores): reapure para usar; até lá, a competência não fecha. O aviso vermelho “Apuração
              bloqueada” aparece quando uma competência anterior tem entradas ou cadastros alterados: reapure as anteriores, em ordem, pelos botões
              “Ir para MM/AAAA”.
            </li>
            <li>Com o mês conferido, “Fechar Competência” congela os valores — os meses se fecham em ordem: com uma competência anterior em aberto, o botão fica desabilitado (passe o mouse para ver o motivo). Na confirmação, um aviso lista as telas do mês sem nenhum valor (Importações sem requisições nem notas fiscais, Lançamentos, Prévias › Receita, Painel de Bordo (os indicadores importados ou digitados), Prévias › Estoque, Conferência), para conferir antes de fechar; ele não impede o fechamento. “Reaberturas” mostra o histórico das reaberturas.</li>
            <li>
              “Exportar”, na linha do título, baixa a DRE da aba aberta em Excel ou PDF; em Excel, também um arquivo por centro de custo (num ZIP, com o
              departamento e o centro no nome de cada arquivo). Em Impostos, ele leva as duas tabelas, com a unidade de cada linha. Linhas e Rateios
              não têm Exportar: a DRE das linhas se exporta em Resultados Empresariais › Resultados, na aba Linhas.
            </li>
          </ul>
        }
        sobre={
          <>
            <NotaCustosDeServicosAgrupados />
            <p>
              Os resultados do mês: a DRE consolidada, a de cada unidade e a de cada centro de custo, a partir da classificação, dos rateios, da
              receita prévia e dos lançamentos manuais, e a de cada obra, com os lançamentos do balancete nos centros de custo de obra (1.98 e 1.99),
              a receita prévia de frete e complementar da obra e, em Produção e Serviços (PS), os volumes da obra nas Listas Operacionais. O lançamento é
              da obra pelo centro de custo que vale para ele: o que uma contestação ou uma reclassificação (por conta ou por fornecedor) levou a outro centro, e o
              redistribuído, não entram na obra.
            </p>
            <p>
              Ao lado do valor, o % e o R$/m³ (no Consolidado, só o %), como em Resultados Empresariais: o % da receita bruta, dos impostos e das receitas líquidas por natureza
              sobre a receita bruta (ROB); dos custos de produção, de montagem e complementares sobre a receita líquida do pré-fabricado, de montagem e
              complementar; do Frete e Descarga sobre a receita líquida de frete (em Serviços,{" "}
              {AGRUPA_CUSTOS_DE_SERVICOS ? "a Receita Líquida de Serviços: a de montagem mais a complementar" : "a complementar"}); o resto sobre a receita líquida (ROL). O
              R$/m³ da receita do pré-fabricado e dos custos de produção sobre a produção (m³), da receita e dos custos de montagem sobre a montagem (m³) e
              do Frete e Descarga sobre a expedição (m³). Em Despesas, no Extra-Operacional, no RN, na Leben, nos centros de custo e sem centro de custo, as bases são as do
              Consolidado; em cada obra, a receita (a ROB nas receitas e nos impostos, a ROL no resto) e os volumes da própria obra.
            </p>
            <p>
              O RN soma os lançamentos manuais do rateio RN: as Assessorias e Consultorias das Despesas Administrativas (DA), o imposto de renda e a
              contribuição social (DML) e as receitas e despesas financeiras. A Leben é uma cópia do RN: as mesmas contas, com os lançamentos manuais do
              rateio LEBEN. Cada unidade mostra as linhas que a Estrutura da DRE dá a ela, e o Consolidado, todas as linhas da estrutura; no mês
              apurado, a linha sem valor apurado (como a Depreciação das Despesas de Logística, Técnicas e Comerciais nos meses apurados antes
              dela) aparece com zero.
            </p>
            <p>
              Em Impostos, os créditos de impostos do mês em cada unidade (Matriz e Filial): o Creditado e o Estornado das contas de Matérias Primas, de
              Gastos Gerais Variáveis da Produção e do Frete e Descarga (da aba Impostos (Lista) do LISTAS REALIZADO (RESULTADOS), com cada conta pela
              atribuição e pelo nome, como na Estrutura da DRE; as linhas das demais contas ficam de fora), em R$ e em % sobre o valor da conta na unidade. O Realizado por Obra usa esses percentuais nos custos dessas contas: nas vendas mercantis, tira o Estornado (custo
              × (1 − % Estornado)); nas globais, tira o Estornado e reaplica o Creditado (custo × (1 − % Estornado) ÷ (1 − % Creditado)). O exercício,
              mês a mês, está em Realizado por Obra › Premissas › Créditos e Estornos.
            </p>
            <p>
              Em Linhas, a DRE de cada unidade (Matriz, Filial e Serviços) dividida entre as linhas de produto e de obra, da receita à Margem de
              Contribuição. A apuração grava as linhas por último, depois da DRE, e o fechamento as congela: mudar as Regras de Rateio, as tarefas
              das linhas ou os documentos depois de apurar pede reapurar, como os outros cadastros e entradas. A receita vem da Receita Prévia das
              linhas; em Serviços, a receita de montagem da DRE é o balancete menos as complementares (a Vedação fica com as medições dela, e a
              Montagem, com o resto). Os custos e as despesas variáveis de venda vêm dos lançamentos que formaram cada valor da unidade, e cada
              lançamento vai às linhas por esta ordem: a tarefa das requisições e das notas fiscais (Cadastros Gerais › Linhas › Tarefas), na linha
              da coluna do custo; no resto, a Regra de Rateio do centro de custo; nos centros de obra, o Rateio sem Tarefa da Origem (só entre as
              linhas da unidade); a Regra de Rateio da conta e, por último, o volume da unidade (Cadastros Gerais › Controladoria › Regras de Rateio
              e Rateios sem Tarefa). A tarefa sem linha que nenhuma regra leva vira uma divergência da competência (etapa Divergências). A
              apuração divide também cada linha entre as obras dela, para o Realizado por Obra.
            </p>
            <SobreOsRateios anoMes={anoMes} />
            <p>
              <TextoApuracao anoMes={anoMes} />
            </p>
          </>
        }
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
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <Abas
            rotulo="Visão da DRE"
            ativa={String(visao)}
            onMudar={(c) => setVisao(VISOES.find((v) => String(v.visao) === c)!.visao)}
            abas={visoes.map((v) => ({ chave: String(v.visao), rotulo: v.nome }))}
          />
        </div>
      </div>

      {visao === "centros" ? (
        <VisaoCentros key={anoMes} anoMes={anoMes} centros={centros} onEscolher={setCentro} />
      ) : visao === "linhas" ? (
        <AbaLinhas key={anoMes} anoMes={anoMes} />
      ) : visao === "obras" ? (
        <VisaoObras key={anoMes} anoMes={anoMes} escolhida={obraEscolhida} onEscolher={setObra} />
      ) : visao === "rateios" ? (
        <AbaRateios key={anoMes} anoMes={anoMes} />
      ) : visao === "impostos" ? (
        <CreditosDoMes key={anoMes} anoMes={anoMes} />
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
