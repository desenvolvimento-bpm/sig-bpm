"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Lock, Upload } from "lucide-react";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Carregando, ErroCarga, Vazio } from "@/components/shared/Estados";
import { Paginacao } from "@/components/shared/Paginacao";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { ImportarLoteDialog } from "./components/ImportarLoteDialog";
import { ResultadoImportacao } from "./components/ResultadoImportacao";
import { importacoesService, type Importacao, type StatusImportacao } from "./services/importacoesService";
import { dataHora, inteiro, lerAnoMes, ROTULO_TIPO } from "../utils/formatacao";

const botaoPrimario = "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm";

/**
 * Os arquivos de todo mês, na ordem do fechamento: todos obrigatórios para fechar a competência (17/10/2026). Depois deles,
 * sempre visíveis, os opcionais: a DRE do Comercial e o saldo inicial (antes, só apareciam quando importados no mês).
 */
const TIPOS_DO_MES = ["BALANCETE", "PROJETO", "PRODUCAO", "PRODUCAO_PISTA", "PRODUCAO_ARMADURA", "PRODUCAO_METALURGIA", "EXPEDICAO", "MONTAGEM", "ACOMPANHAMENTO", "MEDICAO", "DEVOLUCAO", "SAIDA", "QUADRO_LOTACAO", "INDICADORES_ADMIN", "INDICADORES_COMERCIAL", "REQUISICOES", "NOTAS_FISCAIS"];
/** Os Créditos de Impostos do mês: na lista, só sem o TOTVS RM configurado no servidor (com ele, Listas › Estornos de Impostos). */
const TIPO_CREDITOS = "CREDITOS_IMPOSTOS";
/** O Saldo do Estoque do mês (15/12/2026): só do TOTVS RM, opcional (sem ele, a apuração calcula o saldo pela produção e expedição). */
const TIPOS_DO_RM = ["ESTOQUE"];
const TIPOS_EVENTUAIS = ["DRE_COMERCIAL", "ESTOQUE_INICIAL"];
/** Os opcionais para o fechamento: os eventuais e, desde 19/11/2026 (pedido do Adão), as Devoluções e as Saídas. */
const TIPOS_OPCIONAIS = ["DEVOLUCAO", "SAIDA", ...TIPOS_DO_RM, ...TIPOS_EVENTUAIS];

const ESTILO_STATUS: Record<StatusImportacao, { classe: string; rotulo: string }> = {
  PROCESSANDO: { classe: "border-blue-200 bg-blue-50 text-blue-700", rotulo: "Processando" },
  CONCLUIDA: { classe: "border-green-200 bg-green-50 text-green-700", rotulo: "Concluída" },
  REJEITADA: { classe: "border-red-200 bg-red-50 text-red-700", rotulo: "Recusada" },
};

function Selo({ classe, children }: { classe: string; children: React.ReactNode }) {
  return <span className={`inline-block rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${classe}`}>{children}</span>;
}

/** O selo da importação; o rótulo também é o texto do filtro da coluna Situação. */
function estiloSituacao(imp: Importacao) {
  if (imp.comparacao && imp.status === "CONCLUIDA") return { classe: "border-yellow-200 bg-yellow-50 text-yellow-800", rotulo: "Comparação" };
  if (imp.substituidaEm) return { classe: "border-gray-200 bg-gray-50 text-gray-500", rotulo: "Substituída" };
  return ESTILO_STATUS[imp.status];
}

function StatusImportacaoBadge({ imp }: { imp: Importacao }) {
  const { classe, rotulo } = estiloSituacao(imp);
  return <Selo classe={classe}>{rotulo}</Selo>;
}

/** A importação de cada tipo que vale no mês e, se for mais recente, a última tentativa que não a substituiu (recusada ou comparação). */
/** `semRegistros` (17/10/2026): sem importação em vigor, mas com o arquivo recusado por não ter registros no mês — o mês sem movimento da lista, que conta como entregue para o fechamento. */
type Situacao = { tipo: string; vigente: Importacao | null; ultimaTentativa: Importacao | null; semRegistros: boolean };

function situacaoPorTipo(itens: Importacao[], tipos: string[]): Situacao[] {
  return tipos.map((tipo) => {
    const doTipo = itens.filter((i) => i.tipo === tipo); // a lista vem da mais recente para a mais antiga
    const vigente = doTipo.find((i) => !i.comparacao && !i.substituidaEm && i.status !== "REJEITADA") ?? null;
    const ultima = doTipo[0] ?? null;
    const semRegistros = !vigente && doTipo.some((i) => i.status === "REJEITADA" && !i.comparacao && !!i.motivoRejeicao?.includes("não tem registros de"));
    return { tipo, vigente, ultimaTentativa: ultima && ultima !== vigente ? ultima : null, semRegistros };
  });
}

const instante = (iso: string) => new Date(iso).getTime();

/** O Sobre Esta Tela em tour, conforme a aba (Em Vigor ou Histórico), com os botões de quem importa. */
function tourDasImportacoes({ aba, importa, fechada }: { aba: "vigor" | "historico"; importa: boolean; fechada: boolean }): EtapaDoTour[] {
  return [
    {
      titulo: "Importações",
      texto:
        "Os dados que formam o mês: o Cubo Contábil, as listas operacionais, o Quadro de Lotação, os indicadores, a DRE do Comercial e o Saldo do Estoque. Vêm das planilhas do fechamento, do TOTVS RM ou do Plannix; reimportar um tipo substitui o lote anterior por inteiro.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Em Vigor mostra o que vale para cada tipo neste mês; Histórico guarda todas as importações, inclusive as recusadas e as substituídas.",
    },
    ...(aba === "vigor"
      ? [
          {
            titulo: "Tipos do Mês",
            alvo: "main table tbody tr",
            texto:
              "Todos os tipos, também os não importados. Para fechar a competência, todos precisam estar importados, menos os Opcionais; o arquivo recusado por não ter registros no mês conta como entregue. Clique numa linha para abrir o relatório da importação.",
          },
          ...(importa
            ? [
                {
                  titulo: fechada ? "Comparar da Linha" : "Importar da Linha",
                  alvo: '[data-tour="importar-da-linha"]',
                  texto: fechada
                    ? "Compara o Cubo Contábil da linha com o gravado: as diferenças viram divergências, e a competência não muda."
                    : "Importa ou reimporta só aquele tipo, no mesmo diálogo do Importar Dados. No Quadro de Lotação e nos Indicadores do Administrativo, o diálogo também apura os valores do mês na Gestão de Colaboradores.",
                },
              ]
            : []),
        ]
      : [
          {
            titulo: "Histórico",
            alvo: "main table tbody tr",
            texto: "Todas as importações do mês, da mais recente para a mais antiga. Clique numa linha para abrir o relatório.",
            semAlvo: "Nenhuma importação nesta competência.",
          },
        ]),
    ...(importa
      ? [
          fechada
            ? {
                titulo: "Comparar Cubo Contábil",
                acao: "Comparar Cubo Contábil",
                texto: "Na competência fechada, o Cubo Contábil só se compara com o gravado: as diferenças viram divergências, e a competência não muda. Para substituir os dados, reabra a competência.",
              }
            : {
                titulo: "Importar Dados",
                acao: "Importar Dados",
                texto:
                  "Escolha a origem (Arquivo Excel, TOTVS RM ou Plannix) e veja a prévia do que muda, mês a mês. Nada é importado antes de você confirmar; um arquivo com vários meses atualiza todos os ainda abertos.",
              },
        ]
      : []),
    {
      titulo: "Depois de Importar",
      texto: "Confira a Classificação depois do Cubo Contábil. Os meses já apurados que mudarem ganham a bola verde e pedem reapuração.",
    },
  ];
}

const COLUNAS_VIGOR: Coluna<Situacao>[] = [
  { chave: "tipo", rotulo: "Tipo", valor: (s) => ROTULO_TIPO[s.tipo] ?? s.tipo },
  { chave: "arquivo", rotulo: "Arquivo", valor: (s) => s.vigente?.nomeArquivo },
  {
    chave: "importadoEm",
    rotulo: "Importado em",
    tipo: "data",
    valor: (s) => (s.vigente ? instante(s.vigente.importadoEm) : null),
    texto: (s) => (s.vigente ? dataHora(s.vigente.importadoEm) : null),
  },
  { chave: "por", rotulo: "Por", valor: (s) => s.vigente?.usuario?.nome },
  { chave: "aceitas", rotulo: "Aceitas", tipo: "numero", alinhamento: "direita", valor: (s) => s.vigente?.linhasAceitas, texto: (s) => (s.vigente ? inteiro(s.vigente.linhasAceitas) : null) },
  {
    chave: "rejeitadas",
    rotulo: "Rejeitadas",
    tipo: "numero",
    alinhamento: "direita",
    valor: (s) => s.vigente?.linhasRejeitadas,
    texto: (s) => (s.vigente ? inteiro(s.vigente.linhasRejeitadas) : null),
  },
  { chave: "situacao", rotulo: "Situação", valor: (s) => (s.vigente ? estiloSituacao(s.vigente).rotulo : s.semRegistros ? "Sem Registros no Mês" : "Não Importado") },
  { chave: "acoes", rotulo: "", semFiltro: true },
];

const COLUNAS_HISTORICO: Coluna<Importacao>[] = [
  { chave: "quando", rotulo: "Quando", tipo: "data", valor: (i) => instante(i.importadoEm), texto: (i) => dataHora(i.importadoEm) },
  { chave: "tipo", rotulo: "Tipo", valor: (i) => ROTULO_TIPO[i.tipo] ?? i.tipo },
  { chave: "arquivo", rotulo: "Arquivo", valor: (i) => i.nomeArquivo },
  { chave: "situacao", rotulo: "Situação", valor: (i) => estiloSituacao(i).rotulo },
  { chave: "aceitas", rotulo: "Aceitas", tipo: "numero", alinhamento: "direita", valor: (i) => i.linhasAceitas, texto: (i) => inteiro(i.linhasAceitas) },
  { chave: "rejeitadas", rotulo: "Rejeitadas", tipo: "numero", alinhamento: "direita", valor: (i) => i.linhasRejeitadas, texto: (i) => inteiro(i.linhasRejeitadas) },
  { chave: "por", rotulo: "Por", valor: (i) => i.usuario?.nome },
];


export function ImportarContent() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/fechamento-mensal/${anoMes}/importacoes`);
  const { user } = useAuth();
  const { hasPermission } = usePermissions();

  const periodo = lerAnoMes(anoMes);
  const [aba, setAba] = useAbaLembrada<"vigor" | "historico">("aba", "vigor", ["vigor", "historico"]);
  const [aberta, setAberta] = useState<string | null>(null);
  // Importar ou Reimportar um tipo (da linha da tabela): o diálogo do Importar Dados, só com a aba dele. Fechado, guarda o tipo,
  // para o diálogo reabrir com o andamento (como o do Importar Dados); outro tipo começa do zero.
  const [doTipo, setDoTipo] = useState<{ tipo: string; titulo: string; aberto: boolean } | null>(null);
  // "Importar Dados": o arquivo inteiro, aba por aba, ou (origem TOTVS RM ou Plannix) todos os tipos que vêm de um deles.
  const [lote, setLote] = useState(false);

  const { data, isPending, isError, error } = useQuery({
    queryKey: ["importacoes", anoMes],
    queryFn: () => importacoesService.listar(anoMes),
    enabled: periodo !== null,
    // Enquanto houver importação em andamento (a fila do lote segue com o diálogo fechado), a lista se atualiza sozinha.
    refetchInterval: (q) => (q.state.data?.itens.some((i) => i.status === "PROCESSANDO") ? 2000 : false),
  });

  // Os Créditos de Impostos (a aba Impostos (Lista)) só se importam sem o TOTVS RM configurado no servidor (16/12/2026); com
  // ele, vêm de Listas › Estornos de Impostos.
  const rm = useQuery({ queryKey: ["importacoes-rm", anoMes], queryFn: () => importacoesService.rmDisponivel(anoMes), enabled: periodo !== null, staleTime: 5 * 60_000 });
  const creditosPelaPlanilha = rm.data?.configurado === false;

  // Memorizadas porque entram no filtro dos rótulos, que recalcula quando a lista muda.
  const situacoes = useMemo(() => {
    const lista = data?.itens ?? [];
    // Recorte por setor (Passo 22): o Alimentador só vê as listas dos seus setores.
    const alcanca = (t: string) => !user?.acesso.recorteSetor || user.acesso.setores.includes(t);
    // O Saldo Inicial do Estoque só na primeira competência do SIG (06/11/2026): a apuração do estoque parte dele só ali.
    const doMes = creditosPelaPlanilha ? [...TIPOS_DO_MES, TIPO_CREDITOS] : TIPOS_DO_MES;
    const tipos = [...doMes, ...TIPOS_DO_RM, ...TIPOS_EVENTUAIS].filter(alcanca).filter((t) => t !== "ESTOQUE_INICIAL" || data?.primeira);
    return situacaoPorTipo(lista, tipos);
  }, [data, user, creditosPelaPlanilha]);
  const vigor = useTabelaFiltravel(situacoes, COLUNAS_VIGOR);
  const historico = useTabelaFiltravel(data?.itens, COLUNAS_HISTORICO, { porPaginaInicial: 25 });

  if (!periodo) {
    return <ErroCarga mensagem={`Competência inválida na URL: ${anoMes}. Use o formato aaaa-mm.`} />;
  }

  const itens = data?.itens ?? [];
  const fechada = data?.competencia.status === "FECHADA";
  const podeImportar = hasPermission("importacao:editar");
  const mensagemErro = (error as { response?: { data?: { error?: string } } } | null)?.response?.data?.error ?? "Erro ao carregar as importações.";

  const importados = situacoes.filter((s) => s.vigente).length;

  // Com o mês fechado, só o balancete entra, para comparar (Passo 24).
  const podeEnviar = (tipo: string) => podeImportar && (!fechada || tipo === "BALANCETE");

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Importações"
        exportar={aba === "vigor" ? <ExportarTabela titulo={`Importações · Em Vigor · ${anoMes.slice(5)}/${anoMes.slice(0, 4)}`} colunas={COLUNAS_VIGOR} linhas={vigor.filtradas} /> : <ExportarTabela titulo={`Importações · Histórico · ${anoMes.slice(5)}/${anoMes.slice(0, 4)}`} colunas={COLUNAS_HISTORICO} linhas={historico.filtradas} />}
        selo={
          fechada ? (
            // Na lista das ações (18/12/2026), um item só de aviso, com o ícone, na fonte dos outros.
            <span
              className="flex w-full items-start gap-1.5 rounded-md px-1.5 py-1 text-sm text-gray-600"
              title="Competência fechada: só recebe o Cubo Contábil, para comparar com o que está gravado. As diferenças viram divergências e a competência não muda. Para substituir dados, ela precisa ser reaberta."
            >
              <Lock className="mt-0.5 size-4 shrink-0" />
              Fechada · só comparação do Cubo Contábil
            </span>
          ) : null
        }
        tour={tourDasImportacoes({ aba, importa: !!data && podeImportar, fechada })}
        acoes={
          data && podeImportar ? (
            <Button type="button" className={botaoPrimario} onClick={() => setLote(true)}>
              <Upload className="size-4" />
              {fechada ? "Comparar Cubo Contábil" : "Importar Dados"}
            </Button>
          ) : null
        }
      />

      {isError ? <ErroCarga mensagem={mensagemErro} /> : null}

      <Abas
        rotulo="Importações"
        ativa={aba}
        onMudar={(c) => setAba(c as "vigor" | "historico")}
        abas={[
          { chave: "vigor", rotulo: "Em vigor" },
          { chave: "historico", rotulo: "Histórico" },
        ]}
      />

      {aba === "vigor" ? (
        <QuadroTabela>
          {isPending ? (
            <Carregando linhas={6} />
          ) : (
            <table className="tabela-sig w-full border-collapse">
              {vigor.cabecalho}
              <tbody>
                {vigor.visiveis.length === 0 ? <SemResultado colunas={COLUNAS_VIGOR.length} onLimpar={vigor.limpar} /> : null}
                {vigor.visiveis.map(({ tipo, vigente, ultimaTentativa, semRegistros }) => (
                  <tr
                    key={tipo}
                    onClick={vigente ? () => setAberta(vigente.id) : undefined}
                    className={`border-b border-gray-100 ${vigente ? "cursor-pointer hover:bg-gray-50" : ""}`}
                  >
                    <td className="px-4 text-sm font-medium whitespace-nowrap text-gray-900">
                      {ROTULO_TIPO[tipo] ?? tipo}
                      {/* Os opcionais para o fechamento (17/10/2026). */}
                      {TIPOS_OPCIONAIS.includes(tipo) ? <span className="ml-1.5 text-xs font-normal text-gray-500">(Opcional)</span> : null}
                    </td>
                    {/* O nome do arquivo ocupa a largura que sobra e quebra a linha quando não cabe, sem alargar a tabela. */}
                    <td className="w-full px-4 text-sm text-gray-900">
                      <div className="wrap-anywhere" title={vigente?.nomeArquivo}>
                        {vigente ? vigente.nomeArquivo : <span className="text-gray-400">—</span>}
                      </div>
                      {ultimaTentativa ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAberta(ultimaTentativa.id);
                          }}
                          className={`mt-0.5 block text-left text-xs hover:underline ${ultimaTentativa.status === "REJEITADA" ? "text-red-700" : "text-yellow-800"}`}
                        >
                          {ultimaTentativa.status === "REJEITADA"
                            ? `Recusada em ${dataHora(ultimaTentativa.importadoEm)}`
                            : ultimaTentativa.comparacao
                              ? `Comparado em ${dataHora(ultimaTentativa.importadoEm)}`
                              : `Enviado em ${dataHora(ultimaTentativa.importadoEm)}`}
                        </button>
                      ) : null}
                    </td>
                    <td className="px-4 text-sm whitespace-nowrap text-gray-600">{vigente ? dataHora(vigente.importadoEm) : ""}</td>
                    <td className="px-4 text-sm whitespace-nowrap text-gray-600">{vigente?.usuario?.nome ?? ""}</td>
                    <td className="px-4 text-right text-sm">{vigente ? inteiro(vigente.linhasAceitas) : ""}</td>
                    <td className="px-4 text-right text-sm">
                      {vigente ? vigente.linhasRejeitadas > 0 ? <span className="font-medium text-red-700">{inteiro(vigente.linhasRejeitadas)}</span> : <span className="text-gray-400">0</span> : ""}
                    </td>
                    <td className="px-4">
                      {vigente ? (
                        <StatusImportacaoBadge imp={vigente} />
                      ) : semRegistros ? (
                        <Selo classe="border-gray-300 bg-gray-50 text-gray-700">Sem Registros no Mês</Selo>
                      ) : (
                        <Selo classe="border-gray-200 bg-white text-gray-500">Não Importado</Selo>
                      )}
                    </td>
                    <td className="px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      {/* Todos os tipos têm o Importar da linha: o mesmo diálogo, só com o tipo dele (com a origem TOTVS RM ou Plannix, nos que vêm deles). */}
                      {podeEnviar(tipo) && (TIPOS_DO_MES.includes(tipo) || TIPOS_DO_RM.includes(tipo) || TIPOS_EVENTUAIS.includes(tipo) || (tipo === TIPO_CREDITOS && creditosPelaPlanilha)) ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-sm"
                          data-tour="importar-da-linha"
                          onClick={() => setDoTipo({ tipo, titulo: `${fechada ? "Comparar" : vigente ? "Reimportar" : "Importar"} ${ROTULO_TIPO[tipo] ?? tipo}`, aberto: true })}
                        >
                          {fechada ? "Comparar" : vigente ? "Reimportar" : "Importar"}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QuadroTabela>
      ) : (
        <QuadroTabela
          rodape={
            historico.total > 0 ? (
              <Paginacao
                total={historico.total}
                pagina={historico.pagina}
                porPagina={historico.porPagina}
                onPagina={historico.setPagina}
                onPorPagina={historico.setPorPagina}
              />
            ) : null
          }
        >
          {isPending ? (
            <Carregando linhas={6} />
          ) : itens.length === 0 ? (
            <Vazio titulo="Nenhuma importação nesta competência" dica={podeImportar ? "Use o botão Importar Dados." : undefined} />
          ) : (
            <table className="tabela-sig w-full border-collapse">
              {historico.cabecalho}
              <tbody>
                {historico.visiveis.length === 0 ? <SemResultado colunas={COLUNAS_HISTORICO.length} onLimpar={historico.limpar} /> : null}
                {historico.visiveis.map((imp) => (
                  <tr key={imp.id} onClick={() => setAberta(imp.id)} className={`cursor-pointer border-b border-gray-100 hover:bg-gray-50 ${imp.substituidaEm ? "text-gray-500" : ""}`}>
                    <td className="px-4 text-sm whitespace-nowrap">{dataHora(imp.importadoEm)}</td>
                    <td className="px-4 text-sm whitespace-nowrap">{ROTULO_TIPO[imp.tipo] ?? imp.tipo}</td>
                    <td className="w-full px-4 text-sm wrap-anywhere" title={imp.nomeArquivo}>
                      {imp.nomeArquivo}
                    </td>
                    <td className="px-4">
                      <StatusImportacaoBadge imp={imp} />
                    </td>
                    <td className="px-4 text-right text-sm">{inteiro(imp.linhasAceitas)}</td>
                    <td className="px-4 text-right text-sm">
                      {imp.linhasRejeitadas > 0 ? <span className="font-medium text-red-700">{inteiro(imp.linhasRejeitadas)}</span> : <span className="text-gray-400">0</span>}
                    </td>
                    <td className="px-4 text-sm whitespace-nowrap">{imp.usuario?.nome ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QuadroTabela>
      )}

      <ImportarLoteDialog
        anoMes={anoMes}
        aberto={lote}
        fechada={fechada}
        onFechar={() => setLote(false)}
        onAbrirRelatorio={(id) => {
          setLote(false);
          setAberta(id);
        }}
      />

      {doTipo ? (
        <ImportarLoteDialog
          key={doTipo.tipo}
          anoMes={anoMes}
          aberto={doTipo.aberto}
          fechada={fechada}
          tipo={doTipo.tipo}
          titulo={doTipo.titulo}
          onFechar={() => setDoTipo({ ...doTipo, aberto: false })}
          onAbrirRelatorio={(id) => {
            setDoTipo({ ...doTipo, aberto: false });
            setAberta(id);
          }}
        />
      ) : null}

      <Sheet open={aberta !== null} onOpenChange={(o) => (!o ? setAberta(null) : undefined)}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-6 data-[side=right]:sm:max-w-4xl">
          <SheetTitle className="sr-only">Relatório da Importação</SheetTitle>
          {aberta ? <ResultadoImportacao key={aberta} id={aberta} anoMes={anoMes} noPainel /> : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
