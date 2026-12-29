"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, Lock, Plus, Bookmark, Star } from "lucide-react";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { OpcaoDasAcoes } from "@/components/ui/lista-de-acoes";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { DataTable } from "@/components/shared/DataTable";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { formato } from "@/app/resultados-empresariais/services/relatoriosService";

import { botaoPrimario, CenarioDialog } from "../components/CenarioDialog";
import { EtiquetaMarcacao, EtiquetaTipo, EtiquetaVigente } from "../components/EtiquetasCenario";
import { useCenariosDosDoisTipos } from "../components/tipoDoCenario";
import { DO_TIPO, PROCESSO_DOS_CENARIOS, rotuloVersao, ROTULO_DO_TIPO, ROTULO_VISUALIZACAO, type Cenario } from "../services/cenariosService";

/** O contorno das etiquetas Vigente e da marcação, ao lado do nome (14/10/2026). */
const ETIQUETA = "rounded-sm border border-gray-300 bg-white px-1.5 py-px align-middle text-xs font-medium whitespace-nowrap text-gray-900";
const dataCurta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : null);

/** Uma coluna dos resultados do exercício (13/10/2026): o valor em R$ e, embaixo, o %; ordena e filtra pelo valor. */
const colunaDeResultado = (chave: "rol" | "cpv" | "ebitda" | "rl", rotulo: string): Coluna<Cenario> => ({
  chave,
  rotulo,
  tipo: "numero",
  alinhamento: "direita",
  valor: (c) => c.resultados?.[chave].valor ?? null,
  texto: (c) => (c.resultados ? reaisAbreviados(c.resultados[chave].valor) : null),
  classe: "!px-3",
});

// A ordem das colunas (13/10/2026): Exercício, Tipo (28/12/2026, a lista dos dois tipos juntos), Cenário, Criado Por, Visualização e
// os resultados (ROL, CPV, EBITDA e RL). Sem
// as colunas Conteúdo, Arquivo e Marcação e sem os ícones de ações: a marcação é uma etiqueta na coluna Cenário (muda em
// Configurações / Cenário), e a importação num cenário fica na aba Referência das Configurações.
// As colunas com 12 px de cada lado (13/10/2026), para a tabela caber na largura da tela.
const COLUNAS: Coluna<Cenario>[] = [
  { chave: "ano", rotulo: "Exercício", classe: "!px-3", tipo: "numero", valor: (c) => c.ano, texto: (c) => String(c.ano) },
  { chave: "tipo", rotulo: "Tipo", classe: "!px-3", valor: (c) => ROTULO_DO_TIPO[c.tipo] },
  // O nome com a versão, para o filtro separar as revisões.
  { chave: "nome", rotulo: "Cenário", classe: "!px-3", valor: (c) => `${c.nome} ${rotuloVersao(c.versao)}` },
  { chave: "criadoPor", rotulo: "Criado Por", classe: "!px-3", valor: (c) => c.criadoPor },
  { chave: "visualizacao", rotulo: "Visualização", classe: "!px-3", valor: (c) => ROTULO_VISUALIZACAO[c.visualizacao] },
  colunaDeResultado("rol", "ROL"),
  colunaDeResultado("cpv", "CPV"),
  colunaDeResultado("ebitda", "EBITDA"),
  colunaDeResultado("rl", "RL"),
];

type Dialogo = { tipo: "novo" } | null;

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): o que são
 * os cenários, a lista e as etiquetas dela e os botões da lista de ações.
 */
function tourDaLista(cria: boolean): EtapaDoTour[] {
  return [
    {
      titulo: PROCESSO_DOS_CENARIOS.nome,
      texto:
        "Os cenários e as projeções dos resultados, de dois tipos: os sintéticos, com a DRE importada de um arquivo ou digitada, e os analíticos, com a DRE calculada a partir das premissas.",
    },
    {
      titulo: "Lista",
      alvo: '[data-tour="lista-de-cenarios"]',
      texto: "Cada linha é um cenário, com o tipo, quem o criou e a visualização. Clique na linha para abrir o cenário nas telas dele. Aparecem os tipos cuja Lista de Cenários o seu perfil lê.",
    },
    {
      titulo: "Versões e Etiquetas",
      alvo: '[data-tour="lista-de-cenarios"]',
      texto:
        "Ao lado do nome, a versão (VER00, VER01…), com o cadeado quando congelada, a etiqueta Vigente na versão mais alta de cada cenário e a da marcação: Orçamento, Anterior, Vendido ou Forecast.",
    },
    {
      titulo: "Resultados",
      alvo: "main table thead",
      texto: "As colunas ROL, CPV, EBITDA e RL trazem o total do exercício no Consolidado, em reais abreviados e em percentual, como na tela Resultados do cenário.",
    },
    { titulo: "Apenas com Marcação", acao: "Apenas com Marcação", texto: "Mostra só os cenários marcados." },
    { titulo: "Apenas Vigentes", acao: "Apenas Vigentes", texto: "Mostra só a versão mais alta de cada cenário." },
    ...(cria
      ? [
          {
            titulo: "Novo Cenário",
            acao: "Novo Cenário",
            texto: "Cria um cenário sintético ou analítico: vazio, num exercício, ou a cópia de um cenário congelado do mesmo tipo. O tipo não muda depois.",
          },
        ]
      : []),
  ];
}

/** O valor em reais abreviado (13/10/2026): R$ 86,42M nos milhões, R$ 532,10 mil nos milhares. */
const reaisAbreviados = (v: number) => {
  const duas = (x: number) => x.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (Math.abs(v) >= 1e6) return `R$ ${duas(v / 1e6)}M`;
  if (Math.abs(v) >= 1e3) return `R$ ${duas(v / 1e3)} mil`;
  return `R$ ${duas(v)}`;
};

/** A célula de um resultado: o valor em R$ e, embaixo, o % (a ROL, 100%, sem ele), como no total da tela Resultados. */
function CelulaResultado({ c, chave }: { c: Cenario; chave: "rol" | "cpv" | "ebitda" | "rl" }) {
  if (!c.resultados) return <span className="text-gray-400">—</span>;
  const r = c.resultados[chave];
  return (
    <>
      <div className="text-gray-900">{reaisAbreviados(r.valor)}</div>
      {chave !== "rol" && r.pct !== null ? <div className="text-xs text-gray-500">{formato.pct(r.pct)}</div> : null}
    </>
  );
}

/**
 * A lista do processo Cenários e Projeções (28/12/2026, pedido do Adão: os Cenários Sintéticos e os Analíticos num processo só): os
 * cenários dos dois tipos juntos, com a etiqueta do tipo, os de cada tipo cuja Lista de Cenários o perfil lê.
 */
export function CenariosContent() {
  const p = PROCESSO_DOS_CENARIOS;
  useRegistrarAcessoTela(p.lista);
  const router = useRouter();
  const { data, isPending, isError } = useCenariosDosDoisTipos("lerLista");
  // Os tipos que o perfil cria (o Tipo do Novo Cenário).
  const { hasPermission } = usePermissions();
  const criaveis = (["SINTETICO", "ANALITICO"] as const).filter((t) => hasPermission(DO_TIPO[t].editar));
  // Os filtros Apenas com Marcação e Apenas Vigentes (13/10/2026; vigente: a versão mais alta de cada cenário).
  const [soMarcados, setSoMarcados] = useState(false);
  const [soVigentes, setSoVigentes] = useState(false);
  const filtrados = data?.filter((c) => (!soMarcados || c.marcacao) && (!soVigentes || c.vigente));
  const tabela = useTabelaFiltravel(filtrados, COLUNAS);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const abrir = (c: Cenario) => router.push(`${DO_TIPO[c.tipo].base}/${c.id}/resultados`);

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo={p.nome}
        exportar={<ExportarTabela titulo={p.nome} colunas={COLUNAS} linhas={tabela.filtradas} />}
        tour={tourDaLista(criaveis.length > 0)}
        acoes={
          <div className="flex flex-wrap items-center gap-4">
            <OpcaoDasAcoes icone={Bookmark} rotulo="Apenas com Marcação" marcada={soMarcados} onMudar={setSoMarcados} />
            <OpcaoDasAcoes icone={Star} rotulo="Apenas Vigentes" marcada={soVigentes} onMudar={setSoVigentes} />
            <PermissionGuard permission={`${DO_TIPO.SINTETICO.editar}|${DO_TIPO.ANALITICO.editar}`}>
              <Button type="button" className={botaoPrimario} onClick={() => setDialogo({ tipo: "novo" })}>
                <Plus className="size-4" />
                Novo Cenário
              </Button>
            </PermissionGuard>
          </div>
        }
      />

      <div data-tour="lista-de-cenarios">
        <QuadroTabela>
          <DataTable<Cenario>
            data={tabela.visiveis}
            cabecalho={tabela.cabecalho}
            filtrosAtivos={tabela.ativos}
            onLimparFiltros={tabela.limpar}
            isLoading={isPending}
            error={isError ? "Erro ao carregar os cenários." : null}
            emptyMessage="Nenhum cenário gerado"
            emptyHint="Use Novo Cenário para criar o primeiro."
            columns={COLUNAS.map((c) => c.rotulo)}
            renderRow={(c) => (
              <tr key={c.id} onClick={() => abrir(c)} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50">
                <td className="px-3 text-sm">{c.ano}</td>
                <td className="px-3 text-sm">
                  <EtiquetaTipo tipo={c.tipo} />
                </td>
                <td className="min-w-48 px-3 py-2 text-sm">
                  {/* O nome, a versão e a marcação numa linha só (13/10/2026). */}
                  <div className="whitespace-nowrap">
                    <Link href={`${DO_TIPO[c.tipo].base}/${c.id}/resultados`} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900">
                      {c.nome}
                    </Link>
                    {/* A versão (13/10/2026), com o cadeado quando congelada. */}
                    <span
                      className={`ml-2 inline-flex items-center gap-1 ${ETIQUETA}`}
                      title={c.versaoSalvaEm ? "Versão congelada: os dados não se editam" : "Versão aberta para edição"}
                    >
                      {c.versaoSalvaEm ? <Lock className="size-3 shrink-0" aria-label="Congelada" /> : null}
                      {rotuloVersao(c.versao)}
                    </span>
                    {/* Depois da versão, a etiqueta Vigente (14/10/2026) e a da marcação (13/10/2026; antes, embaixo da descrição). */}
                    {c.vigente ? <EtiquetaVigente classe={`ml-1.5 ${ETIQUETA}`} /> : null}
                    <EtiquetaMarcacao marcacao={c.marcacao} classe={`ml-1.5 ${ETIQUETA}`} />
                  </div>
                  {c.descricao ? <div className="text-xs text-gray-500">{c.descricao}</div> : null}
                </td>
                {/* Criado Por e Visualização em colunas (13/10/2026; antes, embaixo do nome). */}
                <td className="px-3 py-2 text-sm whitespace-nowrap">
                  {c.criadoPor ?? <span className="text-gray-400">—</span>}
                  <div className="text-xs text-gray-500">em {dataCurta(c.criadoEm)}</div>
                </td>
                <td className="px-3 text-sm whitespace-nowrap">
                  <span className={`inline-flex items-center gap-1 ${c.visualizacao === "PARTICULAR" ? "font-medium text-gray-900" : "text-gray-700"}`}>
                    {c.visualizacao === "PARTICULAR" ? <Lock className="size-3.5" /> : <Globe className="size-3.5" />}
                    {ROTULO_VISUALIZACAO[c.visualizacao]}
                  </span>
                </td>
                {(["rol", "cpv", "ebitda", "rl"] as const).map((k) => (
                  <td key={k} className="px-3 py-2 text-right text-sm whitespace-nowrap">
                    <CelulaResultado c={c} chave={k} />
                  </td>
                ))}
              </tr>
            )}
          />
        </QuadroTabela>
      </div>

      {dialogo?.tipo === "novo" ? <CenarioDialog cenario={null} cenarios={data ?? []} tipos={criaveis} onFechar={() => setDialogo(null)} /> : null}
    </div>
  );
}
