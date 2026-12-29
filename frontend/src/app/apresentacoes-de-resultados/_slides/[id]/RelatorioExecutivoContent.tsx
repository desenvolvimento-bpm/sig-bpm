"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, CloudAlert, CloudCheck, CloudOff, CopyPlus, Crop, EyeOff, FilePlus2, FileX2, Image as Imagem, ImageOff, ImagePlus, ImageUp, LayoutGrid, LayoutList, ListOrdered, LoaderCircle, LockOpen, Maximize, MoveHorizontal, Pencil, Plus, Presentation, StickyNote, Table2, TableProperties, Trash2, Type, Video, ZoomIn } from "lucide-react";
import { toast } from "sonner";

import { ETIQUETA_DO_SELETOR, SalvamentoNaBarra, SeletorNaBarra, TelasNaBarra } from "@/components/layout/BarraDoTopo";
import { processoDoMenu } from "@/lib/navigation-config";
import { EtiquetasDaBarra } from "@/components/layout/EtiquetasDaBarra";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { useAlteracoesPendentes, useSalvamentoPendente } from "@/lib/alteracoesPendentes";
import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { useCoresDoPainel } from "@/app/resultados-empresariais/painel-de-bordo/PainelContent";
import { RotulosDoGrafico, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { botaoPrimario, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";

import { AdicionarCardsDialog } from "../components/AdicionarCardsDialog";
import { ApresentacaoDoRelatorio, entrarEmTelaInteira, type Slide } from "../components/ApresentacaoDoRelatorio";
import { EtiquetaSituacao } from "../components/EtiquetaSituacao";
import { AjustarFundoDialog } from "../components/FundoDoSlide";
import { prepararFoto } from "../components/enviarImagem";
import { ConfigurarSumarioDialog } from "../components/SumarioDoRelatorio";
import { ConfigurarTabelaDialog } from "../components/TabelaDoRelatorio";
import { ExportarPdfDoRelatorio } from "../components/ExportarPdfDoRelatorio";
import { CONFIGURACOES, ConfiguracoesDoRelatorio } from "../components/ConfiguracoesDoRelatorio";
import { MAXIMO_DO_VIDEO, proporcaoDoArquivo, TIPOS_DE_VIDEO, VideoDialog, videoDoTexto, type VideoEscolhido } from "../components/VideoDialog";
import { BarraDeEdicao, COLUNAS, escrevendoAgora, GradeDoRelatorio, larguraDoSlide, linhasDaFoto, linhasDaPagina, linhasDoTexto, lugarLivre, tamanhoInicial, type AjusteDoSlide } from "../components/GradeDoRelatorio";
import { CarrosselDosSlides } from "../components/CarrosselDosSlides";
import { ColarNoSlideDialog, type Colado, type ComoColar } from "../components/ColarNoSlideDialog";
import { DadosDoGraficoDialog, IconeDoGrafico, MiniaturaDaTabela, TiposDeGraficoDialog, tiposSemDados } from "../components/DialogosDoGrafico";
import { dadosParaOTipo, nomeDoTipo, opcoesDoTipo, tabelaDoExcel, TIPOS_DE_GRAFICO } from "../components/graficos";
import { TransicoesDoSlide, type MudancaDoSlide } from "../components/TransicoesDoSlide";
import { copiaDe, copiaPeloTexto, formatacaoBasica, TIPO_DA_COPIA, useCopia, type Copia } from "../components/copiarColar";
import { deTexto, limparHtml, TAMANHO_PADRAO } from "../components/TextoRico";
import { comArtigo, doDocumento, useProcesso, type ProcessoDosSlides } from "../components/processo";
import { ABAS_SEM_NUMERO, type Bloco, type ConteudoDoBloco, type DadosDoGrafico, type Fundo, type Pagina, type Relatorio, type TelaDoSumario, type TipoDeGrafico } from "../services/relatoriosExecutivosService";

/** Um id para o bloco novo (sem o crypto.randomUUID, que o navegador só dá em https). */
const novoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

/** O grupo que outro usuário gravou depois (23/10/2026): o 409 CONFLITO do servidor, com quem e quando; nos outros erros, null. */
type Conflito = { aba: string; nome: string; atualizadoPor: string | null; atualizadoEm: string };
function conflitoDe(e: unknown): Conflito | null {
  const r = (e as { response?: { status?: number; data?: { codigo?: string; detalhes?: Conflito } } }).response;
  return r?.status === 409 && r.data?.codigo === "CONFLITO" && r.data.detalhes ? r.data.detalhes : null;
}

/** O nome da página: o escolhido ou, sem ele, "Página N". */
const nomeDaPagina = (p: Pagina, k: number) => p.nome?.trim() || `Página ${k + 1}`;
/** As páginas de uma aba: no máximo 30 (o limite da gravação). */
const MAXIMO_DE_PAGINAS = 30;

/** Onde o Zoom do slide fica guardado no navegador (17/12/2026). */
const CHAVE_DO_AJUSTE = "sig-zoom-do-slide";

/** A aba e a página abertas. */
type Aberta = { chave: string; pagina: string | null };

/**
 * Um Relatório Executivo (15/10/2026): o de uma competência fechada, com as sete abas (17/10/2026: Introdução, Resultados,
 * Comercial, Produção, Serviços e Administrativo; 20/10/2026: a Capa, antes da Introdução; na barra do topo, como as etapas do
 * Fechamento Mensal) e, em cada uma, as
 * páginas (16/10/2026), cada página com a grade dos blocos. Quem edita a aba (Introdução e Resultados, todos os que editam a
 * tela; as performances, o gestor do departamento, pelo recorte) inclui e exclui páginas, adiciona cards (do Painel de Bordo, com ou sem
 * gráfico, e dos Indicadores), anotações (positivas, negativas e de atenção) e fotos, move, redimensiona e exclui os
 * blocos, grava e finaliza a aba; a aba finalizada todos a leem, e quem a edita (ou o Administrador) a reabre. A aba em
 * elaboração só aparece para quem a edita. Apresentar mostra as páginas como slides, em tela inteira.
 */
export function RelatorioExecutivoContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela("/apresentacoes-de-resultados");
  return (
    <DocumentoDosSlides
      id={id}
      barra={(relatorio, chave, onMudar) => <BarraDoRelatorio relatorio={relatorio} chave={chave} onMudar={onMudar} />}
      configuracoes={(relatorio, excluir) => (
        <>
          <ConfiguracoesDoRelatorio relatorioId={relatorio.id} />
          {excluir}
        </>
      )}
      conceito={(relatorio) =>
        `O relatório executivo de ${relatorio.rotuloMes}: em cada aba, as páginas com os cards do Painel de Bordo e dos Indicadores, os gráficos, as tabelas, as anotações dos pontos positivos, negativos e de atenção, os textos e as imagens. Criado por ${relatorio.criadoPor}.`
      }
      etapasDasConfiguracoes={() => [
        {
          titulo: "Comparação Padrão",
          alvo: '[data-tour="comparacao-padrao"]',
          texto: "O cenário do orçado dos Cards Padrão e das Tabelas Padrão: de início, o marcado como Orçamento. Quem edita escolhe, e a escolha se salva na hora.",
        },
        {
          titulo: "Comparação PROVA",
          alvo: '[data-tour="comparacao-prova"]',
          texto: "Os cenários dos Cards PROVA e das Tabelas PROVA: dois ou mais dos cenários marcados, cada um na cor dele.",
        },
      ]}
    />
  );
}

/** O que muda de um processo para o outro na tela do documento (31/10/2026: os Relatórios Executivos e os Painéis de Bordo). */
export type PartesDoDocumento = {
  /** A barra do topo: o documento, a aba Configurações e os grupos (as abas do relatório; a tela do painel). */
  barra: (relatorio: Relatorio, chave: string, onMudar: (chave: string) => void) => React.ReactNode;
  /**
   * O conteúdo da aba Configurações, com o botão Excluir (nulo para quem não exclui): o relatório o põe embaixo das
   * comparações; o painel (01/11/2026), na aba Geral.
   */
  configuracoes: (relatorio: Relatorio, excluir: React.ReactNode) => React.ReactNode;
  /** O conceito do documento, na primeira etapa do tour do Sobre Esta Tela (28/12/2026). */
  conceito: (relatorio: Relatorio) => string;
  /** As etapas da tela Configurações no tour do Sobre Esta Tela (28/12/2026). */
  etapasDasConfiguracoes: (relatorio: Relatorio) => EtapaDoTour[];
};

/**
 * A tela de um documento com slides (31/10/2026: um relatório executivo ou um painel de bordo, pelo processo do contexto):
 * lê o documento e monta o editor, com as partes de cada processo.
 */
export function DocumentoDosSlides({ id, ...partes }: { id: string } & PartesDoDocumento) {
  const processo = useProcesso();
  const consulta = useQuery({ queryKey: [processo.rota, "relatorio", id], queryFn: () => processo.servico.obter(id) });
  // A aba e a página abertas ficam aqui, para não mudarem quando o editor remonta (ao finalizar, reabrir ou recarregar).
  const [aberta, setAberta] = useState<Aberta | null>(null);
  // O Recarregar do conflito (24/10/2026): o editor remonta com o relatório de agora.
  const [geracao, setGeracao] = useState(0);
  if (consulta.isError) {
    return (
      <div className="space-y-6">
        <CabecalhoDaTela titulo={processo.nome} />
        <Erro erro={mensagemDeErro(consulta.error, `Erro ao carregar ${comArtigo(processo)}.`)} />
      </div>
    );
  }
  if (!consulta.data) return <div className="h-96 animate-pulse rounded-sm bg-gray-100" />;
  // Remonta ao finalizar ou reabrir uma aba e ao recarregar, com o que o servidor devolveu. O salvamento automático
  // (24/10/2026) não remonta: o editor continua com o bloco escolhido, o cursor no texto e o histórico do Desfazer.
  const versao = `${geracao};${consulta.data.abas.map((a) => a.situacao).join(";")}`;
  // De início, a primeira aba que o usuário edita; sem nenhuma, a primeira que ele vê.
  const abas = consulta.data.abas;
  const inicial = { chave: (abas.find((a) => a.podeEditar) ?? abas.find((a) => a.visivel) ?? abas[0])?.chave ?? "", pagina: null };
  const recarregar = async () => {
    await consulta.refetch();
    setGeracao((g) => g + 1);
  };
  return <Editor key={versao} relatorio={consulta.data} aberta={aberta ?? inicial} setAberta={setAberta} onRecarregar={recarregar} {...partes} />;
}

/** O salvamento automático: 2 s depois da última alteração, ou 10 s depois da primeira, numa edição sem pausa. */
const ESPERA = 2000;
const ESPERA_MAXIMA = 10_000;
/** O histórico do Desfazer: até 100 passos; as alterações a menos de 1 s uma da outra (a digitação) são um passo só. */
const PASSOS = 100;
const JUNTAR = 1000;

/** Um estado das páginas no histórico do Desfazer, com a aba e a página onde a alteração aconteceu. */
type Passo = { paginas: Record<string, Pagina[]>; aberta: Aberta };

function Editor({
  relatorio,
  aberta,
  setAberta,
  onRecarregar,
  barra,
  configuracoes: conteudoDasConfiguracoes,
  conceito,
  etapasDasConfiguracoes,
}: { relatorio: Relatorio; aberta: Aberta; setAberta: (a: Aberta) => void; onRecarregar: () => Promise<void> } & PartesDoDocumento) {
  const queryClient = useQueryClient();
  const router = useRouter();
  // O processo (31/10/2026): o relatório executivo ou o painel de bordo — a rota da API, as consultas e os nomes.
  const processo = useProcesso();
  const { rota, servico, documento } = processo;
  const dados = useQuery({ queryKey: [rota, "dados", relatorio.id], queryFn: () => servico.dados(relatorio.id) });
  const [cores] = useCoresDoPainel();
  const [tipo] = useTipoGrafico();
  // A base de cada grupo (23/10/2026): as páginas e a versão (quando o grupo foi gravado) do que o usuário abriu ou gravou
  // por último; a gravação manda a versão, e o servidor recusa se outro gravou o grupo depois. `baseAgora` é a base do
  // salvamento em andamento (o estado só chega na tela no próximo desenho).
  const [base, setBase] = useState(() => ({
    paginas: Object.fromEntries(relatorio.abas.map((a) => [a.chave, a.paginas])) as Record<string, Pagina[]>,
    versoes: Object.fromEntries(relatorio.abas.map((a) => [a.chave, a.atualizadoEm])) as Record<string, string>,
  }));
  const baseAgora = useRef(base);
  const mudarBase = (b: typeof base) => {
    baseAgora.current = b;
    setBase(b);
  };
  const gravadas = base.paginas;
  const [paginas, setPaginas] = useState<Record<string, Pagina[]>>(() => base.paginas);
  const paginasAgora = useRef(paginas);
  useLayoutEffect(() => {
    paginasAgora.current = paginas;
  }, [paginas]);
  // O grupo que outro usuário gravou depois que este abriu o relatório (a gravação foi recusada) e se o aviso dele está
  // aberto: com o Cancelar, o grupo fica sem salvar até o usuário escolher (o "Não Salvo" reabre o aviso).
  const [conflito, setConflito] = useState<Conflito | null>(null);
  const conflitoAgora = useRef(conflito);
  useLayoutEffect(() => {
    conflitoAgora.current = conflito;
  }, [conflito]);
  const [vendoConflito, setVendoConflito] = useState(false);
  // O histórico da sessão (24/10/2026, o Desfazer e o Refazer): os estados de antes de cada alteração e os desfeitos.
  const [historico, setHistorico] = useState<{ passado: Passo[]; futuro: Passo[] }>({ passado: [], futuro: [] });
  const ultimaMudanca = useRef(0);
  // O Adicionar Cards Padrão ou, desde 31/10/2026, o Adicionar Cards PROVA.
  const [adicionando, setAdicionando] = useState<"padrao" | "prova" | null>(null);
  // O Adicionar Vídeo (20/10/2026): "novo" (um bloco novo) ou o id do quadro de vídeo vazio que recebe o vídeo.
  const [escolhendoVideo, setEscolhendoVideo] = useState<string | null>(null);
  // O andamento do envio do vídeo (0 a 1), no botão Adicionar.
  const [enviando, setEnviando] = useState<number | null>(null);
  const [apresentando, setApresentando] = useState<number | null>(null);
  // A Imagem de Fundo em ajuste (20/10/2026) e o Adicionar Sumário aberto.
  const [ajustandoFundo, setAjustandoFundo] = useState<Fundo | null>(null);
  const [adicionandoSumario, setAdicionandoSumario] = useState(false);
  // O Adicionar Tabela Padrão (22/10/2026) ou, desde 31/10/2026, o Adicionar Tabela PROVA.
  const [adicionandoTabela, setAdicionandoTabela] = useState<"padrao" | "prova" | null>(null);
  // O Adicionar Gráfico (14/12/2026): o tipo escolhido no menu, no modal dos dados.
  const [adicionandoGrafico, setAdicionandoGrafico] = useState<TipoDeGrafico | null>(null);
  const [confirmar, setConfirmar] = useState<"finalizar" | "excluir" | "excluirPagina" | null>(null);
  // A página com o nome em edição (16/10/2026; no carrossel dos slides desde 17/12/2026).
  const [renomeando, setRenomeando] = useState<string | null>(null);
  // O Zoom do slide (17/12/2026, pedido do Adão), guardado neste navegador: Ajustar à Largura (o padrão, o modelo de antes) ou à Tela.
  const [ajuste, setAjuste] = useState<AjusteDoSlide>(() => {
    try {
      return window.localStorage.getItem(CHAVE_DO_AJUSTE) === "tela" ? "tela" : "largura";
    } catch {
      return "largura";
    }
  });
  const mudarAjusteDoZoom = (a: AjusteDoSlide) => {
    setAjuste(a);
    try {
      window.localStorage.setItem(CHAVE_DO_AJUSTE, a);
    } catch {
      // sem armazenamento: o Zoom vale só nesta visita
    }
  };
  const moverPagina = (de: string, para: string) => {
    const origem = daAba.findIndex((x) => x.id === de);
    const destino = daAba.findIndex((x) => x.id === para);
    if (origem < 0 || destino < 0 || origem === destino) return;
    const lista = [...daAba];
    const [movida] = lista.splice(origem, 1);
    lista.splice(destino, 0, movida);
    mudarPaginas(lista);
  };
  const seletorDeFoto = useRef<HTMLInputElement>(null);
  const seletorDeImagem = useRef<HTMLInputElement>(null);
  const seletorDeFundo = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const chave = aberta.chave;
  const aba = relatorio.abas.find((a) => a.chave === chave);
  const daAba = paginas[chave] ?? [];
  // A página aberta: a escolhida, se ainda existe; senão, a primeira da aba.
  const pagina = daAba.find((p) => p.id === aberta.pagina) ?? daAba[0];
  const nPagina = pagina ? daAba.indexOf(pagina) : -1;
  const mudadas = relatorio.abas.filter((a) => a.podeEditar && JSON.stringify(paginas[a.chave] ?? []) !== JSON.stringify(gravadas[a.chave] ?? []));
  const mudouAba = mudadas.some((a) => a.chave === chave);
  // Os grupos que o salvamento automático grava: os alterados, menos o em conflito (espera a escolha do usuário).
  const aSalvar = mudadas.filter((a) => a.chave !== conflito?.aba);
  const daPagina = pagina?.blocos ?? [];
  // Cada alteração entra no histórico (a anterior a menos de 1 s, como a digitação, fica no mesmo passo) e limpa os desfeitos.
  const mudarPaginas = (lista: Pagina[]) => {
    const agora = Date.now();
    const novoPasso = agora - ultimaMudanca.current > JUNTAR;
    ultimaMudanca.current = agora;
    setHistorico((h) => (novoPasso ? { passado: [...h.passado, { paginas, aberta: { chave, pagina: pagina?.id ?? null } }].slice(-PASSOS), futuro: [] } : h.futuro.length ? { ...h, futuro: [] } : h));
    setPaginas((p) => ({ ...p, [chave]: lista }));
  };
  // Desfazer e Refazer (24/10/2026): voltam as páginas ao passo do histórico e abrem a aba e a página onde a alteração
  // aconteceu; o salvamento automático grava o resultado. O texto em edição perde o foco antes, para receber o conteúdo.
  const irNoHistorico = (de: "passado" | "futuro") => {
    const passo = historico[de].at(-1);
    if (!passo) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const para = de === "passado" ? "futuro" : "passado";
    setHistorico({ [de]: historico[de].slice(0, -1), [para]: [...historico[para], { paginas, aberta: passo.aberta }] } as typeof historico);
    ultimaMudanca.current = 0;
    setPaginas(passo.paginas);
    setAberta(passo.aberta);
  };
  const desfazer = historico.passado.length ? () => irNoHistorico("passado") : undefined;
  const refazer = historico.futuro.length ? () => irNoHistorico("futuro") : undefined;
  const mudarPagina = (blocos: Bloco[]) => mudarPaginas(daAba.map((p) => (p.id === pagina?.id ? { ...p, blocos } : p)));
  // A Imagem de Fundo da página aberta (20/10/2026); sem ela, a página fica sem fundo.
  const mudarFundo = (fundo: Fundo | undefined) => mudarPaginas(daAba.map((p) => (p.id === pagina?.id ? { ...p, fundo } : p)));
  // O bloco novo entra logo abaixo do último bloco da página; a anotação e a foto, ao lado do último bloco, se couberem na linha.
  const fim = daPagina.reduce((m, b) => Math.max(m, b.y + b.h), 0);
  const ultimo = daPagina.reduce<Bloco | null>((u, b) => (!u || b.y > u.y || (b.y === u.y && b.x > u.x) ? b : u), null);
  const posicao = (n: ConteudoDoBloco, k: number) => {
    const t = tamanhoInicial(n as Bloco);
    if (n.tipo === "ANOTACAO" && ultimo && ultimo.x + ultimo.w + t.w <= COLUNAS) return { x: ultimo.x + ultimo.w, y: ultimo.y, ...t, h: Math.max(t.h, ultimo.h) };
    return { x: 0, y: fim + k, ...t };
  };
  // O bloco adicionado (24/10/2026: também o colado) fica escolhido, com o menu da edição dele.
  const [escolher, setEscolher] = useState<{ id: string; cortar?: boolean } | undefined>(undefined);
  const incluir = (novos: ConteudoDoBloco[]) => {
    const blocos = novos.map((n, k) => ({ ...n, id: novoId(), ...posicao(n, k) }) as Bloco);
    mudarPagina([...daPagina, ...blocos]);
    if (blocos[0]) setEscolher({ id: blocos[0].id });
  };
  // A foto (16/10/2026): reduzida no navegador, enviada ao servidor e incluída como as anotações, na altura da proporção dela.
  // A Imagem Livre (21/10/2026) é a foto com `livre`: só a imagem, sem a legenda (a altura, só a da imagem).
  const foto = useMutation({
    mutationFn: async ({ arquivo }: { arquivo: File; livre: boolean }) => {
      const { foto: conteudo, proporcao } = await prepararFoto(arquivo);
      const { arquivo: nome } = await servico.enviarFoto(relatorio.id, conteudo);
      return { nome, proporcao };
    },
    onSuccess: ({ nome, proporcao }, { livre }) => {
      const t = tamanhoInicial({ tipo: "FOTO" });
      // A grade tem 24 px a mais que a área (as margens de fora dos blocos).
      const h = linhasDaFoto(t.w, proporcao, larguraDoSlide(), livre);
      const p = ultimo && ultimo.x + ultimo.w + t.w <= COLUNAS ? { x: ultimo.x + ultimo.w, y: ultimo.y } : { x: 0, y: fim };
      const id = novoId();
      mudarPagina([...daPagina, { tipo: "FOTO", tamanho: TAMANHO_PADRAO, arquivo: nome, legenda: "", proporcao, ...(livre ? { livre: true } : {}), id, ...p, w: t.w, h }]);
      // A imagem adicionada abre o Cortar e Posicionar (27/10/2026); o Cancelar a deixa como entrou.
      setEscolher({ id, cortar: true });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível enviar a foto.")),
  });
  // A imagem de um quadro de foto vazio (17/10/2026: o relatório importado sem as imagens): entra no próprio bloco, que
  // fica com a altura da proporção dela.
  const imagemNoQuadro = useMutation({
    mutationFn: async ({ arquivo }: { id: string; arquivo: File }) => {
      const { foto: conteudo, proporcao } = await prepararFoto(arquivo);
      const { arquivo: nome } = await servico.enviarFoto(relatorio.id, conteudo);
      return { nome, proporcao };
    },
    onSuccess: ({ nome, proporcao }, { id }) => {
      const largura = larguraDoSlide();
      // O quadro cortado (27/10/2026) fica do tamanho dele, com a imagem centralizada; o outro, na proporção da imagem.
      mudarPagina(
        daPagina.map((b) =>
          b.id !== id || b.tipo !== "FOTO" ? b : b.recorte ? { ...b, arquivo: nome, proporcao, recorte: { zoom: 1, x: 0.5, y: 0.5 } } : { ...b, arquivo: nome, proporcao, h: linhasDaFoto(b.w, proporcao, largura, !!b.livre) },
        ),
      );
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível enviar a foto.")),
  });
  // O vídeo (20/10/2026): o arquivo vai ao servidor (com o andamento no botão); o link entra direto. O bloco novo entra como a
  // foto, ao lado do último bloco, se couber na linha, na altura da proporção dele; o quadro vazio recebe o vídeo no lugar.
  const video = useMutation({
    mutationFn: async ({ v }: { v: VideoEscolhido; quadro: string | null }) => {
      if (v.origem === "LINK") return { origem: "LINK" as const, arquivo: "", url: v.url, proporcao: v.proporcao };
      setEnviando(0);
      try {
        const { arquivo } = await servico.enviarVideo(relatorio.id, v.arquivo, setEnviando);
        return { origem: "ARQUIVO" as const, arquivo, url: "", proporcao: v.proporcao };
      } finally {
        setEnviando(null);
      }
    },
    onSuccess: (m, { quadro }) => {
      const largura = larguraDoSlide();
      if (quadro) {
        mudarPagina(daPagina.map((b) => (b.id === quadro && b.tipo === "VIDEO" ? { ...b, ...m, h: linhasDaFoto(b.w, m.proporcao, largura) } : b)));
        return;
      }
      const t = tamanhoInicial({ tipo: "VIDEO" });
      const h = linhasDaFoto(t.w, m.proporcao, largura);
      const p = ultimo && ultimo.x + ultimo.w + t.w <= COLUNAS ? { x: ultimo.x + ultimo.w, y: ultimo.y } : { x: 0, y: fim };
      const id = novoId();
      mudarPagina([...daPagina, { tipo: "VIDEO", tamanho: TAMANHO_PADRAO, ...m, legenda: "", id, ...p, w: t.w, h }]);
      setEscolher({ id });
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível enviar o vídeo.")),
  });
  // A Imagem de Fundo (20/10/2026): enviada como as fotos (até 2560 px) e logo ajustada no modal; só entra na página no Aplicar.
  const imagemDeFundo = useMutation({
    mutationFn: async (arquivo: File) => {
      const { foto: conteudo, proporcao } = await prepararFoto(arquivo, 2560);
      const { arquivo: nome } = await servico.enviarFoto(relatorio.id, conteudo);
      return { arquivo: nome, proporcao, zoom: 1, x: 0.5, y: 0.5 };
    },
    onSuccess: (f) => setAjustandoFundo(f),
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível enviar a imagem.")),
  });
  // Colar os blocos copiados (24/10/2026, pedido do Adão): na página aberta, cada um o mais perto do lugar de onde veio em
  // que caiba sem encobrir outro bloco. Os de outro relatório trazem antes as fotos e os vídeos para a pasta deste; os que
  // não vêm (não estão lá, ou o relatório foi excluído) ficam como o quadro vazio, com o Carregar.
  const copia = useCopia();
  const colarBlocos = async (c: Copia) => {
    let blocos = c.blocos;
    // A origem (31/10/2026): o relatório ou o painel de onde veio a cópia (sem o processo, as cópias de antes, um relatório).
    const origem = { id: c.relatorioId, processo: c.processo ?? ("relatorios-executivos" as const) };
    const outro = origem.processo === "paineis-de-bordo" ? "do outro painel" : "do outro relatório";
    const arquivos = origem.id === relatorio.id && origem.processo === rota ? [] : blocos.flatMap((b) => ((b.tipo === "FOTO" || b.tipo === "VIDEO") && b.arquivo ? [b.arquivo] : []));
    if (arquivos.length) {
      const faltando = await servico.copiarArquivos(relatorio.id, origem, arquivos).then(
        (r) => r.faltando,
        () => arquivos,
      );
      if (faltando.length) {
        toast.warning(`${plural(faltando.length, `1 imagem ou vídeo ${outro} não veio`, `${faltando.length} imagens ou vídeos ${outro} não vieram`)}: o bloco fica com o quadro vazio.`);
        blocos = blocos.map((b) => ((b.tipo === "FOTO" || b.tipo === "VIDEO") && faltando.includes(b.arquivo) ? ({ ...b, arquivo: "" } as Bloco) : b));
      }
    }
    const linhas = linhasDaPagina();
    const novos: Bloco[] = [];
    for (const b of blocos) {
      const w = Math.min(b.w, COLUNAS);
      novos.push({ ...structuredClone(b), id: novoId(), w, ...lugarLivre([...daPagina, ...novos], w, b.h, b.x, b.y, linhas) });
    }
    mudarPagina([...daPagina, ...novos]);
    setEscolher({ id: novos[0].id });
  };
  // O que veio de outro programa (24/10/2026): o texto e a imagem esperam a escolha no Colar no Slide; o vídeo entra direto.
  const [colado, setColado] = useState<Colado | null>(null);
  // Uma tabela do Excel colada (14/12/2026, pedido do Adão): o modal Colar como Gráfico, com os tipos em ícones grandes; o texto e a
  // imagem que vieram junto ficam para o Colar no Slide (o botão Texto ou Imagem).
  const [coladoComoGrafico, setColadoComoGrafico] = useState<{ dados: NonNullable<ReturnType<typeof tabelaDoExcel>>; colado: Colado } | null>(null);
  const colarGrafico = (modelo: TipoDeGrafico, t: NonNullable<ReturnType<typeof tabelaDoExcel>>, texto: string) => {
    setColadoComoGrafico(null);
    const { percentual, cortada, ...dados } = t;
    const valores = dados.series.flatMap((s) => s.valores).filter((v): v is number => v !== null);
    // O formato pelo que veio: o % (percentual), o R$ (reais) ou o número, com as casas (nenhuma, se todos são inteiros).
    const casas = valores.every((v) => Number.isInteger(percentual ? Math.round(v * 1e6) / 1e4 : v)) ? 0 : percentual ? 1 : 2;
    const formato = { tipo: percentual ? ("PERCENTUAL" as const) : /R\$/.test(texto) ? ("MOEDA" as const) : ("NUMERO" as const), casas: casas as 0 | 1 | 2, escala: "UNIDADE" as const };
    if (cortada) toast.warning("A tabela colada passava dos limites do gráfico: entraram as 60 primeiras categorias e as 12 primeiras séries.");
    incluir([{ tipo: "GRAFICO", modelo, dados: dadosParaOTipo(dados as DadosDoGrafico, modelo), formato, opcoes: opcoesDoTipo(modelo) }]);
  };
  const colarVideo = async (arquivo: File) => {
    if (arquivo.size > MAXIMO_DO_VIDEO) return void toast.error("O vídeo colado passa de 200 MB.");
    video.mutate({ v: { origem: "ARQUIVO", arquivo, proporcao: await proporcaoDoArquivo(arquivo) }, quadro: null });
  };
  // O texto entra como Texto Livre ou Anotação (com a formatação básica, se escolhida, nos limites do servidor), no lugar
  // mais perto do alto da página em que caiba; a imagem, como a do Adicionar (com Legenda ou Livre) ou a de Fundo.
  const aplicarColado = (c: Colado, como: ComoColar) => {
    setColado(null);
    if (como.tipo === "IMAGEM") {
      if (!c.imagem) return;
      if (como.como === "FUNDO") imagemDeFundo.mutate(c.imagem);
      else foto.mutate({ arquivo: c.imagem, livre: como.como === "LIVRE" });
      return;
    }
    const texto = c.texto.trim().slice(0, 5000);
    const formatado = como.formatado && c.html ? limparHtml(formatacaoBasica(c.html)) : "";
    const html = formatado && formatado.length <= 30_000 ? formatado : deTexto(texto);
    const w = 6;
    const h = linhasDoTexto(texto, w, como.tipo === "ANOTACAO" ? 30 : 0);
    const conteudo = como.tipo === "ANOTACAO" ? { tipo: "ANOTACAO" as const, tamanho: TAMANHO_PADRAO, nota: como.nota, texto, html } : { tipo: "TEXTO" as const, tamanho: TAMANHO_PADRAO, texto, html };
    const id = novoId();
    mudarPagina([...daPagina, { ...conteudo, id, w, h, ...lugarLivre(daPagina, w, h, 0, 0, linhasDaPagina()) }]);
    setEscolher({ id });
  };
  // As páginas (16/10/2026): a nova entra depois da aberta; excluir pede confirmação quando a página tem blocos.
  // A transição e o Avançar Após de cada página (30/10/2026; antes, a transição do grupo, igual em todas): cada um na aberta
  // ou, com o "Aplicar ao Grupo" dele, em todas as do grupo. A página nova entra com os da aberta.
  const ajusteDaPagina = { ...(pagina?.transicao ? { transicao: pagina.transicao } : {}), ...(pagina?.avancarApos ? { avancarApos: pagina.avancarApos } : {}) };
  const uniformes = {
    transicao: daAba.every((p) => p.transicao === pagina?.transicao),
    avancarApos: daAba.every((p) => (p.avancarApos ?? 0) === (pagina?.avancarApos ?? 0)),
  };
  // O Aplicar à Apresentação (28/12/2026) pula os slides finalizados, que ficam como estão.
  const mudarAjuste = (m: MudancaDoSlide, aoGrupo: boolean) =>
    mudarPaginas(daAba.map((p) => ((aoGrupo && p.situacao !== "FINALIZADO") || p.id === pagina?.id ? { ...p, [m.campo]: m.valor } : p)));
  // Recomeçar ao Terminar (11/11/2026, só nos painéis): o painel inteiro (marcado em todas as páginas).
  const recomecarAoTerminar = daAba.length > 0 && daAba.every((p) => p.recomecarAoTerminar);
  const mudarRecomecar = (marcado: boolean) => mudarPaginas(daAba.map((p) => ({ ...p, recomecarAoTerminar: marcado || undefined })));
  const novaPagina = () => {
    const nova: Pagina = { id: novoId(), blocos: [], ...ajusteDaPagina, ...(recomecarAoTerminar ? { recomecarAoTerminar: true } : {}) };
    mudarPaginas([...daAba.slice(0, nPagina + 1), nova, ...daAba.slice(nPagina + 1)]);
    setAberta({ chave, pagina: nova.id });
  };
  // Duplicar Página (12/11/2026, pedido do Adão): a cópia inteira da aberta (os blocos, a Imagem de Fundo, a transição, o
  // Avançar Após e o Ocultar), logo depois dela; o nome escolhido ganha "(Cópia)" (sem ele, a cópia fica "Página N").
  const duplicarPagina = () => {
    if (!pagina) return;
    // A cópia começa em elaboração (28/12/2026: sem a situação do slide copiado).
    const { situacao: _situacao, finalizadoPor: _por, finalizadoEm: _em, ...semSituacao } = structuredClone(pagina);
    const copia: Pagina = {
      ...semSituacao,
      id: novoId(),
      nome: pagina.nome?.trim() ? `${pagina.nome.trim().slice(0, 52)} (Cópia)` : undefined,
      blocos: pagina.blocos.map((b) => ({ ...structuredClone(b), id: novoId() })),
    };
    mudarPaginas([...daAba.slice(0, nPagina + 1), copia, ...daAba.slice(nPagina + 1)]);
    setAberta({ chave, pagina: copia.id });
  };
  const cheia = daAba.length >= MAXIMO_DE_PAGINAS;
  // Ocultar Página (12/11/2026, pedido do Adão): a página oculta fica fora dos slides — o Apresentar pula para a próxima.
  const ocultarPagina = () => mudarPaginas(daAba.map((p) => (p.id === pagina?.id ? { ...p, oculta: p.oculta ? undefined : true } : p)));
  const excluirPagina = () => {
    const resto = daAba.filter((p) => p.id !== pagina?.id);
    mudarPaginas(resto);
    setAberta({ chave, pagina: resto[Math.max(0, nPagina - 1)]?.id ?? null });
    setConfirmar(null);
  };
  // Recuar e avançar: pelas páginas de todas as abas, na ordem (a aba que o usuário não vê conta como uma página).
  const sequencia = relatorio.abas.flatMap((a) => (a.visivel ? (paginas[a.chave] ?? []).map((p) => ({ chave: a.chave, pagina: p.id as string | null })) : [{ chave: a.chave, pagina: null }]));
  const aqui = sequencia.findIndex((s) => s.chave === chave && (s.pagina === null || s.pagina === pagina?.id));
  const ir = (d: number) => {
    const s = sequencia[aqui + d];
    if (s) setAberta(s);
  };
  // Os slides da apresentação: as páginas com algum bloco ou com a Imagem de Fundo (20/10/2026) das abas que o usuário vê
  // (o que está na tela, gravado ou não), menos as ocultas (12/11/2026). A contagem (o contador do topo dos slides e os
  // números do Sumário) começa na Introdução: os slides da Capa e do Encerramento (20/10/2026) não contam.
  const comConteudo = relatorio.abas.flatMap((a) => {
    const ps = a.visivel ? (paginas[a.chave] ?? []) : [];
    return ps.flatMap((p, k) => (!p.oculta && (p.blocos.length || p.fundo) ? [{ aba: a.chave, chave: `${a.chave}|${p.id}`, nome: a.titulo, pagina: nomeDaPagina(p, k), blocos: p.blocos, fundo: p.fundo, transicao: p.transicao, avancarApos: p.avancarApos, recomecarAoTerminar: p.recomecarAoTerminar }] : []));
  });
  const contados = comConteudo.filter((x) => !ABAS_SEM_NUMERO.has(x.aba)).length;
  let contagem = 0;
  const slides: Array<Slide & { aba: string }> = comConteudo.map((x) => ({ ...x, numero: ABAS_SEM_NUMERO.has(x.aba) ? null : ++contagem, total: contados }));
  // O Sumário (20/10/2026): as telas da Introdução às performances (sem a Capa e o Encerramento), com os slides e os números de cada uma.
  const sumario: TelaDoSumario[] = relatorio.abas
    .filter((a) => !ABAS_SEM_NUMERO.has(a.chave))
    .map((a) => ({ chave: a.chave, titulo: a.titulo, slides: slides.filter((x) => x.aba === a.chave).map((x) => ({ nome: x.pagina, numero: x.numero ?? 0 })) }));
  // A apresentação começa na página aberta; se ela não é slide (oculta ou vazia), na próxima que é (sem nenhuma depois, na primeira).
  const apresentar = () => {
    entrarEmTelaInteira();
    const ordem = relatorio.abas.flatMap((a) => (a.visivel ? (paginas[a.chave] ?? []).map((p) => `${a.chave}|${p.id}`) : []));
    const daAberta = ordem.indexOf(`${chave}|${pagina?.id}`);
    setApresentando(Math.max(0, slides.findIndex((s) => ordem.indexOf(s.chave) >= daAberta)));
  };
  const atualizar = (r: Relatorio) => {
    queryClient.setQueryData([rota, "relatorio", relatorio.id], r);
    queryClient.invalidateQueries({ queryKey: [rota], exact: true });
  };
  // O salvamento automático (24/10/2026, pedido do Adão, como no Canva; antes, o Gravar): grava os grupos alterados, um a
  // um, cada um com a versão dele, depois do salvamento em andamento (um de cada vez; o que mudar durante ele se grava em
  // seguida). `forcar`: o grupo que o usuário escolheu gravar por cima. Num conflito, os já gravados ficam (a base deles
  // passa a ser o gravado) e o aviso pergunta o que fazer com o recusado.
  const emAndamento = useRef<Promise<void> | null>(null);
  // O Recarregar e o Excluir Relatório descartam o que falta salvar (o editor sai sem gravar).
  const descartar = useRef(false);
  const alteradas = () =>
    relatorio.abas.filter((a) => a.podeEditar && JSON.stringify(paginasAgora.current[a.chave] ?? []) !== JSON.stringify(baseAgora.current.paginas[a.chave] ?? []));
  const salvar = (forcar: string | null = null) => {
    const anterior = emAndamento.current;
    const vez = (async () => {
      await anterior?.catch(() => undefined);
      let r: Relatorio | null = null;
      for (const a of alteradas()) {
        if (a.chave === conflitoAgora.current?.aba && forcar !== a.chave) continue;
        const enviadas = paginasAgora.current[a.chave] ?? [];
        const gravado = await servico.gravarAba(relatorio.id, a.chave, enviadas, { versao: baseAgora.current.versoes[a.chave], forcar: forcar === a.chave });
        r = gravado;
        const versao = gravado.abas.find((x) => x.chave === a.chave)?.atualizadoEm;
        const b = baseAgora.current;
        mudarBase({ paginas: { ...b.paginas, [a.chave]: enviadas }, versoes: { ...b.versoes, [a.chave]: versao ?? b.versoes[a.chave] } });
      }
      // O relatório do cache com o gravado (para quem volta à tela), sem remontar o editor.
      if (r) queryClient.setQueryData([rota, "relatorio", relatorio.id], r);
    })();
    emAndamento.current = vez;
    vez.then(
      () => (emAndamento.current === vez ? (emAndamento.current = null) : undefined),
      () => (emAndamento.current === vez ? (emAndamento.current = null) : undefined),
    );
    return vez;
  };
  // A situação do salvamento, no lugar do Gravar: as falhas (sem conexão, a publicação) tentam de novo em 5 s, 10 s… até 30 s.
  const [salvamento, setSalvamento] = useState<{ fase: "pronto" | "salvando" | "erro"; em: Date | null; erro: string | null; falhas: number }>({ fase: "pronto", em: null, erro: null, falhas: 0 });
  const autoSalvar = async (forcar: string | null = null) => {
    setSalvamento((s) => ({ ...s, fase: "salvando" }));
    try {
      await salvar(forcar);
      setSalvamento({ fase: "pronto", em: new Date(), erro: null, falhas: 0 });
    } catch (e) {
      const c = conflitoDe(e);
      if (c) {
        setConflito(c);
        setVendoConflito(true);
        setSalvamento((s) => ({ ...s, fase: "pronto" }));
      } else setSalvamento((s) => ({ ...s, fase: "erro", erro: mensagemDeErro(e, "Não foi possível salvar."), falhas: s.falhas + 1 }));
    }
  };
  const pendenteDesde = useRef<number | null>(null);
  const haPendentes = aSalvar.length > 0;
  useEffect(() => {
    if (!haPendentes) {
      pendenteDesde.current = null;
      return;
    }
    if (salvamento.fase === "salvando") return;
    const agora = Date.now();
    pendenteDesde.current ??= agora;
    const espera = salvamento.fase === "erro" ? Math.min(30_000, 5_000 * salvamento.falhas) : Math.max(0, Math.min(ESPERA, pendenteDesde.current + ESPERA_MAXIMA - agora));
    const t = setTimeout(() => {
      pendenteDesde.current = null;
      void autoSalvar();
    }, espera);
    return () => clearTimeout(t);
    // A cada alteração (paginas), o prazo recomeça.
  }, [paginas, haPendentes, salvamento]);
  // Saindo da tela (um link, outro relatório): o que falta segue gravando em segundo plano.
  useEffect(
    () => () => {
      if (!descartar.current && alteradas().length) salvar().catch(() => undefined);
    },
    [],
  );
  // Fechar a aba do navegador antes de salvar pergunta; com a falha ou o conflito, também sair pela tela (o que falta não se grava).
  useSalvamentoPendente(haPendentes || salvamento.fase === "salvando");
  useAlteracoesPendentes(salvamento.fase === "erro" || !!conflito);
  // O que outro usuário gravou num grupo que este não alterou (o relatório lido de novo do servidor) entra na tela.
  useEffect(() => {
    const b = baseAgora.current;
    const novos = relatorio.abas.filter((a) => a.atualizadoEm !== b.versoes[a.chave] && JSON.stringify(paginasAgora.current[a.chave] ?? []) === JSON.stringify(b.paginas[a.chave] ?? []));
    if (!novos.length || emAndamento.current) return;
    mudarBase({ paginas: { ...b.paginas, ...Object.fromEntries(novos.map((a) => [a.chave, a.paginas])) }, versoes: { ...b.versoes, ...Object.fromEntries(novos.map((a) => [a.chave, a.atualizadoEm])) } });
    setPaginas((p) => ({ ...p, ...Object.fromEntries(novos.map((a) => [a.chave, a.paginas])) }));
    // O histórico tem as páginas de antes: o Desfazer não volta a elas por cima do que o outro gravou.
    setHistorico({ passado: [], futuro: [] });
  }, [relatorio]);
  const situacao = useMutation({
    mutationFn: async (acao: "finalizar" | "reabrir") => {
      // Finalizar salva antes o que falta (24/10/2026: depois do salvamento em andamento).
      if (acao === "finalizar") await salvar();
      // Na apresentação (28/12/2026), o slide aberto; no relatório, o grupo.
      if (!processo.comGrupos && pagina) return acao === "finalizar" ? servico.finalizarPagina(relatorio.id, chave, pagina.id) : servico.reabrirPagina(relatorio.id, chave, pagina.id);
      return acao === "finalizar" ? servico.finalizarAba(relatorio.id, chave) : servico.reabrirAba(relatorio.id, chave);
    },
    onSuccess: (r, acao) => {
      setConfirmar(null);
      atualizar(r);
      if (!processo.comGrupos) {
        // O slide (28/12/2026); com ele, a apresentação inteira pode ficar finalizada (a pública passa a aparecer para os demais) ou voltar à elaboração.
        const nome = pagina ? nomeDaPagina(pagina, nPagina) : "";
        const publico = relatorio.visualizacao === "PUBLICO";
        const mudou = r.situacao !== relatorio.situacao;
        if (acao === "finalizar")
          toast.success(`Slide ${nome} finalizado, só para leitura${mudou ? `: com todos os slides finalizados, a apresentação está finalizada${publico ? " e agora aparece para os demais" : ""}.` : "."}`);
        else toast.success(`Slide ${nome} reaberto para a edição${mudou && publico ? ": a apresentação voltou à elaboração e não aparece mais para os demais até todos os slides estarem finalizados." : "."}`);
      } else toast.success(acao === "finalizar" ? `${aba?.nome}: finalizado, com todas as abas (só para leitura).` : `${aba?.nome}: reaberto para a edição.`);
    },
    onError: (e) => {
      const c = conflitoDe(e);
      if (!c) return;
      setConfirmar(null);
      setConflito(c);
      setVendoConflito(true);
    },
  });
  const excluir = useMutation({
    mutationFn: () => {
      descartar.current = true;
      return servico.excluir(relatorio.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [rota] });
      toast.success(`${Documento} ${processo.feminino ? "excluída" : "excluído"}.`);
      router.push(processo.tela);
    },
  });
  // Na apresentação (28/12/2026, pedido do Adão), a situação é de cada slide: o finalizado fica só para leitura até ser reaberto; quem
  // edita a apresentação ainda inclui, duplica e move slides, e o Finalizar e o Reabrir ficam nos botões do slide, na parte cinza do menu.
  const porSlide = !processo.comGrupos;
  const editaDocumento = aba?.podeEditar ?? false;
  const slideFinalizado = porSlide && pagina?.situacao === "FINALIZADO";
  const editavel = editaDocumento && !slideFinalizado;
  // "Relatório" ou "Painel" (31/10/2026), no Excluir e nos avisos.
  const Documento = documento[0].toUpperCase() + documento.slice(1);
  // O Excluir Relatório só na aba Configurações (27/10/2026, pedido do Adão), embaixo do Cenário de Comparação; no painel
  // (01/11/2026), na aba Geral. Quem o põe é a parte das Configurações de cada processo.
  const botaoExcluir = relatorio.podeExcluir ? (
    <div className="flex justify-end">
      <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50" onClick={() => setConfirmar("excluir")}>
        <Trash2 className="size-4" />
        Excluir {Documento}
      </Button>
    </div>
  ) : null;
  // A aba Configurações (22/10/2026), antes da Capa: só o painel dela, sem páginas.
  const configuracoes = chave === CONFIGURACOES;
  const emConfirmacao = confirmar === "finalizar" ? situacao : excluir;
  const vazia = daAba.every((p) => p.blocos.length === 0);
  const botaoIcone = "inline-flex size-8 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 disabled:pointer-events-none disabled:opacity-40";
  const editaAlgum = relatorio.abas.some((a) => a.podeEditar);
  // O título da tela (o da aba aberta; no painel, o nome da tela), também o da primeira etapa do tour do Sobre Esta Tela.
  const tituloDaTela = configuracoes ? "Configurações" : processo.comGrupos ? (aba?.titulo ?? `RE - ${relatorio.rotuloMes}`) : (aba?.nome ?? processo.nome);
  // O Colar do menu da edição (24/10/2026): o último bloco copiado no SIG (o botão não lê a área de transferência).
  const colarDoMenu = editavel && copia ? () => void colarBlocos(copia) : undefined;
  // Nas etiquetas da barra do topo (17/12/2026): do tamanho das etiquetas.
  const classeDaSituacao = "inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-xs whitespace-nowrap";
  // O Ctrl+Z e o Ctrl+Y (ou Ctrl+Shift+Z) fora dos textos em edição (neles, valem os do navegador, na digitação) e dos modais.
  useEffect(() => {
    if (configuracoes || !editaAlgum) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector("[role=dialog]")) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      const tecla = e.key.toLowerCase();
      const acao = tecla === "z" && !e.shiftKey ? desfazer : tecla === "y" || (tecla === "z" && e.shiftKey) ? refazer : undefined;
      if (tecla !== "z" && tecla !== "y") return;
      e.preventDefault();
      acao?.();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });
  // O Ctrl+V na página (24/10/2026): os blocos copiados no SIG entram direto, e o vídeo (o arquivo ou o link de uma das
  // plataformas) também; o texto e a imagem de outro programa abrem o Colar no Slide. Num texto em edição, vale a colagem
  // do navegador, menos para os blocos do SIG e para a imagem sem texto (que não cabem no texto).
  useEffect(() => {
    if (configuracoes || !editavel || !pagina) return;
    const aoColar = (e: ClipboardEvent) => {
      const dados = e.clipboardData;
      if (!dados || document.querySelector("[role=dialog]")) return;
      const arquivos = [...dados.files];
      const imagem = arquivos.find((a) => a.type.startsWith("image/")) ?? null;
      const arquivoDeVideo = arquivos.find((a) => TIPOS_DE_VIDEO.includes(a.type));
      const texto = dados.getData("text/plain");
      // O tipo do SIG; sem ele (a área de transferência que só guarda o texto), fora dos textos em edição, a última cópia do
      // SIG com esse texto.
      const doSig = copiaDe(dados.getData(TIPO_DA_COPIA)) ?? (arquivos.length || escrevendoAgora() ? null : copiaPeloTexto(texto));
      if (escrevendoAgora() && !doSig && !(imagem && !texto.trim())) return;
      // O link (sem espaços) ou o código "incorporar" da plataforma.
      const link = !imagem && (/^<iframe/i.test(texto.trim()) || (!!texto.trim() && !/\s/.test(texto.trim()))) ? videoDoTexto(texto) : null;
      if (!doSig && !arquivoDeVideo && !link && !imagem && !texto.trim()) return;
      e.preventDefault();
      if (doSig) void colarBlocos(doSig);
      else if (arquivoDeVideo) void colarVideo(arquivoDeVideo);
      else if (link) video.mutate({ v: link, quadro: null });
      else {
        const doColado = { imagem, texto, html: dados.getData("text/html") };
        // A tabela do Excel (com as tabulações e algum número) abre o Colar como Gráfico (14/12/2026).
        const tabela = tabelaDoExcel(texto);
        if (tabela) setColadoComoGrafico({ dados: tabela, colado: doColado });
        else setColado(doColado);
      }
    };
    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
  });
  // O Adicionar (17/12/2026, pedido do Adão): no menu da edição, como ícone, antes do Dados do Card; enviando, o andamento no lugar do ícone.
  const enviandoAlgo = foto.isPending || video.isPending || imagemDeFundo.isPending;
  const menuAdicionar = editavel ? (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="inline-flex h-7 min-w-7 items-center justify-center gap-1 rounded-sm px-1 text-gray-700 hover:bg-gray-100 hover:text-gray-900 disabled:cursor-default disabled:text-gray-400"
            disabled={enviandoAlgo}
            title={enviando !== null ? `Enviando… ${Math.round(enviando * 100)}%` : enviandoAlgo ? "Enviando…" : "Adicionar (objetos, texto, imagem, vídeo e gráficos)"}
            aria-label="Adicionar"
          >
            {enviandoAlgo ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {enviando !== null ? <span className="text-xs">{Math.round(enviando * 100)}%</span> : null}
          </button>
        }
      />
      {/* Na largura das opções, sem quebrar linha (22/10/2026: "Imagem com Legenda" quebrava). */}
      {/* Em três grupos (30/10/2026, pedido do Adão): Objetos, Texto e Imagem e Vídeo; a Imagem de Fundo vai para os botões das páginas. */}
      <DropdownMenuContent align="start" className="w-max min-w-44 [&_[role=menuitem]]:whitespace-nowrap">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">Objetos</DropdownMenuLabel>
          <DropdownMenuItem disabled={!dados.data} onClick={() => setAdicionando("padrao")}>
            <LayoutGrid className="size-4" />
            Cards Padrão
          </DropdownMenuItem>
          {/* Os Cards PROVA (31/10/2026, pedido do Adão): o realizado contra até quatro cenários marcados. */}
          <DropdownMenuItem disabled={!dados.data} onClick={() => setAdicionando("prova")}>
            <LayoutList className="size-4" />
            Cards PROVA
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setAdicionandoTabela("padrao")}>
            <Table2 className="size-4" />
            Tabela Padrão
          </DropdownMenuItem>
          {/* A Tabela PROVA (31/10/2026, pedido do Adão): os cenários marcados lado a lado. */}
          <DropdownMenuItem onClick={() => setAdicionandoTabela("prova")}>
            <TableProperties className="size-4" />
            Tabela PROVA
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">Texto</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => incluir([{ tipo: "ANOTACAO", tamanho: TAMANHO_PADRAO, nota: "POSITIVO", texto: "" }])}>
            <StickyNote className="size-4" />
            Anotação
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => incluir([{ tipo: "TEXTO", tamanho: TAMANHO_PADRAO, texto: "" }])}>
            <Type className="size-4" />
            Texto Livre
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setAdicionandoSumario(true)}>
            <ListOrdered className="size-4" />
            Sumário
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">Imagem e Vídeo</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => seletorDeFoto.current?.click()}>
            <ImagePlus className="size-4" />
            Imagem com Legenda
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => seletorDeImagem.current?.click()}>
            <Imagem className="size-4" />
            Imagem Livre
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setEscolhendoVideo("novo")}>
            <Video className="size-4" />
            Vídeo
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* Os Gráficos (14/12/2026, pedido do Adão): os dados do SIG (as séries pela Metodologia) ou uma tabela. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">Gráficos</DropdownMenuLabel>
          {TIPOS_DE_GRAFICO.map((t) => (
            <DropdownMenuItem key={t.tipo} onClick={() => setAdicionandoGrafico(t.tipo)}>
              <IconeDoGrafico tipo={t.tipo} className="size-4" />
              {t.nome}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null;
  // Os botões do slide e o Zoom (17/12/2026, pedido do Adão): no fim do menu da edição, na parte cinza-escuro, com os ícones em branco.
  const botaoDoSlide = "inline-flex size-7 items-center justify-center rounded-sm text-white hover:bg-white/15 disabled:pointer-events-none disabled:opacity-40";
  // O Finalizar e o Reabrir do slide (28/12/2026, pedido do Adão: na parte cinza do menu), com o nome ao lado do ícone.
  const botaoComNomeDoSlide = "inline-flex h-7 items-center gap-1 rounded-sm px-1.5 text-xs font-semibold text-white hover:bg-white/15 disabled:pointer-events-none disabled:opacity-40";
  const botoesDoSlide =
    configuracoes || !aba?.visivel ? null : (
      <>
        {editaDocumento ? (
          <>
            {/* O slide finalizado (28/12/2026) não muda: sem o lápis, o Excluir, o Ocultar, a Imagem de Fundo e as Transições; Nova e Duplicar ficam. */}
            {editavel ? (
              <button type="button" className={botaoDoSlide} disabled={!pagina} onClick={() => pagina && setRenomeando(pagina.id)} title="Mudar o nome da página (o do slide)" aria-label="Mudar o nome da página">
                <Pencil className="size-4" />
              </button>
            ) : null}
            <button
              type="button"
              className={botaoDoSlide}
              disabled={cheia}
              onClick={novaPagina}
              title={cheia ? `A aba já tem ${MAXIMO_DE_PAGINAS} páginas (o máximo)` : "Nova Página (depois da aberta)"}
              aria-label="Nova Página"
            >
              <FilePlus2 className="size-4" />
            </button>
            {/* Duplicar Página (12/11/2026, pedido do Adão): a cópia inteira da aberta, logo depois dela. */}
            <button
              type="button"
              className={botaoDoSlide}
              disabled={!pagina || cheia}
              onClick={duplicarPagina}
              title={cheia ? `A aba já tem ${MAXIMO_DE_PAGINAS} páginas (o máximo)` : "Duplicar Página (a cópia da aberta entra depois dela)"}
              aria-label="Duplicar Página"
            >
              <CopyPlus className="size-4" />
            </button>
            {editavel ? (
            <>
            <button
              type="button"
              className={`${botaoDoSlide} hover:text-red-300`}
              disabled={daAba.length <= 1}
              onClick={() => (daPagina.length ? setConfirmar("excluirPagina") : excluirPagina())}
              title={daAba.length <= 1 ? "A única página da aba não se exclui" : "Excluir a página aberta"}
              aria-label="Excluir a página"
            >
              <FileX2 className="size-4" />
            </button>
            {/* Ocultar Página (12/11/2026, pedido do Adão): ativo, o Apresentar pula a página (e ela fica fora do PDF). */}
            <button
              type="button"
              className={`${botaoDoSlide} ${pagina?.oculta ? "bg-white/25" : ""}`}
              disabled={!pagina}
              aria-pressed={!!pagina?.oculta}
              onClick={ocultarPagina}
              title={pagina?.oculta ? "Página oculta: o Apresentar a pula (clique para mostrá-la de novo)" : "Ocultar Página (o Apresentar a pula e passa à próxima)"}
              aria-label="Ocultar Página"
            >
              <EyeOff className="size-4" />
            </button>
            {/* A Imagem de Fundo da página (20/10/2026): sem ela, o ícone que a envia (30/10/2026, pedido do Adão; antes, no
                Adicionar); com ela, no lugar dele, os de ajustar e remover. */}
            {pagina?.fundo ? (
              <>
                <button type="button" className={botaoDoSlide} onClick={() => setAjustandoFundo(pagina.fundo ?? null)} title="Ajustar a Imagem de Fundo da página" aria-label="Ajustar a Imagem de Fundo">
                  <Crop className="size-4" />
                </button>
                <button type="button" className={`${botaoDoSlide} hover:text-red-300`} onClick={() => mudarFundo(undefined)} title="Remover a Imagem de Fundo da página" aria-label="Remover a Imagem de Fundo">
                  <ImageOff className="size-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                className={botaoDoSlide}
                disabled={!pagina || imagemDeFundo.isPending}
                onClick={() => seletorDeFundo.current?.click()}
                title={imagemDeFundo.isPending ? "Enviando a Imagem de Fundo…" : "Imagem de Fundo da página"}
                aria-label="Imagem de Fundo da página"
              >
                <ImageUp className="size-4" />
              </button>
            )}
            {/* As Transições do slide (30/10/2026, pedido do Adão; antes, o botão Transições do topo): o ícone abre o modal
                com a Animação e o Cronômetro, do slide aberto ou do grupo. */}
            {pagina ? (
              <TransicoesDoSlide
                key={pagina.id}
                className={botaoDoSlide}
                ajuste={ajusteDaPagina}
                nomeDoSlide={nomeDaPagina(pagina, nPagina)}
                uniformes={uniformes}
                onMudar={mudarAjuste}
                recomecar={processo.rota === "paineis-de-bordo" ? { marcado: recomecarAoTerminar, onMudar: mudarRecomecar } : undefined}
              />
            ) : null}
            </>
            ) : null}
            {/* O Finalizar e o Reabrir do slide aberto (28/12/2026, pedido do Adão: valem só para ele). */}
            {porSlide && pagina ? (
              slideFinalizado ? (
                <button
                  type="button"
                  className={botaoComNomeDoSlide}
                  disabled={situacao.isPending}
                  onClick={() => situacao.mutate("reabrir")}
                  title={`Reabrir o slide ${nomeDaPagina(pagina, nPagina)} para a edição${pagina.finalizadoPor ? ` (finalizado por ${pagina.finalizadoPor})` : ""}`}
                >
                  <LockOpen className="size-4" />
                  Reabrir
                </button>
              ) : (
                <button
                  type="button"
                  className={botaoComNomeDoSlide}
                  onClick={() => (conflito ? setVendoConflito(true) : setConfirmar("finalizar"))}
                  title={`Finalizar o slide ${nomeDaPagina(pagina, nPagina)} (fica só para leitura, até ser reaberto)`}
                >
                  <CheckCheck className="size-4" />
                  Finalizar
                </button>
              )
            ) : null}
            <span aria-hidden className="mx-1 h-5 w-px bg-white/30" />
          </>
        ) : null}
        <button type="button" className={botaoDoSlide} disabled={aqui <= 0} onClick={() => ir(-1)} title="Página anterior" aria-label="Página anterior">
          <ChevronLeft className="size-4" />
        </button>
        <button type="button" className={botaoDoSlide} disabled={aqui < 0 || aqui >= sequencia.length - 1} onClick={() => ir(1)} title="Próxima página" aria-label="Próxima página">
          <ChevronRight className="size-4" />
        </button>
        <span aria-hidden className="mx-1 h-5 w-px bg-white/30" />
        {/* O Zoom do slide (17/12/2026, pedido do Adão): Ajustar à Tela (o slide inteiro à vista) ou Ajustar à Largura. */}
        <ZoomDoSlide ajuste={ajuste} onMudar={mudarAjusteDoZoom} />
      </>
    );
  return (
    // O nome do comparado (22/10/2026: o cenário das Configurações) no "vs." dos cards e na legenda, na tela, na apresentação e no PDF.
    // A Referência do painel num cenário (11/12/2026): a descrição dele (Orçado, Vendido, Forecast, Anterior…) no lugar do "Realizado".
    <RotulosDoGrafico.Provider value={{ realizado: dados.data?.referencia?.rotulo ?? "Realizado", orcado: dados.data?.indicadores.rotuloComparado ?? "Orçado" }}>
    {/* A largura da área (a da grade, menos as margens de fora), para a altura da foto nova. */}
    <div ref={area} className="space-y-6">
      {barra(relatorio, chave, (c) => setAberta({ chave: c, pagina: null }))}
      {/* Os seletores de arquivo do Adicionar (a Imagem com Legenda e a Livre) e da Imagem de Fundo. */}
      <input
        ref={seletorDeFoto}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          if (arquivo) foto.mutate({ arquivo, livre: false });
        }}
      />
      <input
        ref={seletorDeImagem}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          if (arquivo) foto.mutate({ arquivo, livre: true });
        }}
      />
      <input
        ref={seletorDeFundo}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          if (arquivo) imagemDeFundo.mutate(arquivo);
        }}
      />
      {/*
        A situação do salvamento automático (24/10/2026, no lugar do Gravar), na barra do topo, sempre logo à esquerda dos usuários online
        (18/12/2026, pedido do Adão; antes, antes do Adicionar, na linha do título).
      */}
      {configuracoes ? null : (
        <SalvamentoNaBarra>
        {editaAlgum ? (
          conflito ? (
            <button
              type="button"
              data-tour="salvamento"
              className={`${classeDaSituacao} font-semibold text-red-700 hover:bg-red-50`}
              title={`${conflito.atualizadoPor ?? "Outro usuário"} gravou ${conflito.nome} depois que você abriu ${comArtigo(processo)}: clique para escolher o que fazer.`}
              onClick={() => setVendoConflito(true)}
            >
              <CloudAlert className="size-3.5" />
              Não Salvo
            </button>
          ) : salvamento.fase === "erro" ? (
            <button type="button" data-tour="salvamento" className={`${classeDaSituacao} font-semibold text-red-700 hover:bg-red-50`} title={`${salvamento.erro} Tentando de novo; clique para tentar agora.`} onClick={() => void autoSalvar()}>
              <CloudOff className="size-3.5" />
              Não Salvo
            </button>
          ) : haPendentes || salvamento.fase === "salvando" ? (
            <span data-tour="salvamento" className={`${classeDaSituacao} text-gray-500`} role="status">
              <LoaderCircle className="size-3.5 animate-spin" />
              Salvando…
            </span>
          ) : (
            <span data-tour="salvamento" className={`${classeDaSituacao} text-gray-500`} role="status" title="As alterações se salvam sozinhas.">
              <CloudCheck className="size-3.5" />
              {salvamento.em ? `Salvo às ${salvamento.em.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Salvo"}
            </span>
          )
        ) : null}
        </SalvamentoNaBarra>
      )}
      <CabecalhoDaTela
        // O título da tela é o da aba aberta (17/10/2026: Introdução, Performance da Produção…); o mês fica no seletor da barra do topo.
        // No painel (31/10/2026), o nome da tela, Painel de Bordo (o título da aba, o nome do painel, fica nos slides).
        titulo={tituloDaTela}
        acoes={
          // Na aba Configurações (22/10/2026), sem as ações: ela não tem páginas nem slides (não se apresenta nem se exporta).
          configuracoes ? undefined : (
          <div className="flex flex-wrap items-center gap-2">
            {/* O Finalizar do grupo, só nos relatórios (na apresentação, desde 28/12/2026, o de cada slide, nos botões do slide). */}
            {processo.comGrupos && editavel ? (
              <Button type="button" className={botaoPrimario} onClick={() => (conflito?.aba === chave ? setVendoConflito(true) : setConfirmar("finalizar"))}>
                <CheckCheck className="size-4" />
                Finalizar
              </Button>
            ) : null}
            {processo.comGrupos && aba?.podeReabrir ? (
              <Button type="button" className={botaoPrimario} disabled={situacao.isPending} onClick={() => situacao.mutate("reabrir")}>
                <LockOpen className="size-4" />
                Reabrir
              </Button>
            ) : null}
            <Button
              type="button"
              className={botaoPrimario}
              disabled={!slides.length}
              title={slides.length ? "Apresentar as páginas em tela inteira" : "Nenhuma página com blocos (e não oculta) para apresentar"}
              onClick={apresentar}
            >
              <Presentation className="size-4" />
              Apresentar
            </Button>
            {/* O Exportar no fim da barra, como nas demais telas (30/10/2026). */}
            <ExportarPdfDoRelatorio
              relatorioId={relatorio.id}
              periodo={relatorio.rotuloMes}
              nome={relatorio.nome}
              slides={slides}
              grupo={{ chave, nome: aba?.nome ?? "" }}
              pagina={{ chave: `${chave}|${pagina?.id}`, nome: pagina ? nomeDaPagina(pagina, nPagina) : "" }}
              sumario={sumario}
              dados={dados.data}
              cores={cores}
              tipo={tipo}
            />
          </div>
          )
        }
        tour={tourDosSlides(processo, {
          titulo: tituloDaTela,
          conceito: conceito(relatorio),
          configuracoes,
          etapasDasConfiguracoes: etapasDasConfiguracoes(relatorio),
          editavel,
          editaDocumento,
          editaAlgum,
        })}
      />
      {configuracoes ? conteudoDasConfiguracoes(relatorio, botaoExcluir) : null}
      {dados.isError ? <Erro erro={mensagemDeErro(dados.error, "Erro ao carregar os dados dos cards.")} /> : null}
      {configuracoes ? null : !aba?.visivel ? (
        <p className="rounded-sm border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
          A aba {aba?.nome} não está disponível.
        </p>
      ) : (
        // O carrossel dos slides à esquerda do slide em edição (17/12/2026, pedido do Adão, como no PowerPoint).
        <div className="flex items-start gap-4">
          <CarrosselDosSlides
            rotulo={`Páginas de ${aba.nome}`}
            paginas={daAba}
            aberta={pagina?.id}
            editavel={editaDocumento}
            nomeDaPagina={nomeDaPagina}
            renomeando={renomeando}
            onRenomear={(id, nome) => {
              if (id) setRenomeando(id);
              else {
                if (renomeando !== null && nome !== undefined) mudarPaginas(daAba.map((x) => (x.id === renomeando ? { ...x, nome: nome || undefined } : x)));
                setRenomeando(null);
              }
            }}
            onAbrir={(id) => setAberta({ chave, pagina: id })}
            onMover={moverPagina}
            relatorioId={relatorio.id}
            dados={dados.data}
            cores={cores}
            tipo={tipo}
            sumario={sumario}
          />
          {/* A área da grade tem 12 px a mais de cada lado (as margens de fora dos blocos): o recuo põe o contorno do slide nas bordas da coluna. */}
          <div className="min-w-0 flex-1 space-y-6 px-3">
            {daPagina.length === 0 && !pagina?.fundo ? (
              <>
                {/* O menu da edição também na página vazia (o Desfazer traz de volta o último bloco excluído). */}
                {editavel ? (
                  <BarraDeEdicao desfazer={desfazer} refazer={refazer} colar={colarDoMenu} adicionar={menuAdicionar} doSlide={botoesDoSlide} />
                ) : (
                  <BarraDeEdicao somenteDoSlide doSlide={botoesDoSlide} />
                )}
                <p className="rounded-sm border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
                  {editavel ? "A página está vazia: use o Adicionar (o ícone +), no menu da edição." : "Nada nesta página."}
                </p>
              </>
            ) : (
              <GradeDoRelatorio
                key={pagina?.id}
                relatorioId={relatorio.id}
                blocos={daPagina}
                sumario={sumario}
                fundo={pagina?.fundo}
                dados={dados.data}
                editavel={editavel}
                cores={cores}
                tipo={tipo}
                linhas={linhasDaPagina()}
                ajuste={ajuste}
                adicionar={menuAdicionar}
                doSlide={botoesDoSlide}
                onCarregarImagem={(id, arquivo) => imagemNoQuadro.mutate({ id, arquivo })}
                onEscolherVideo={(id) => setEscolhendoVideo(id)}
                desfazer={desfazer}
                refazer={refazer}
                colar={colarDoMenu}
                escolher={escolher}
                onMudar={mudarPagina}
              />
            )}
          </div>
        </div>
      )}
      {/*
        O grupo gravado por outro usuário depois que este abriu o relatório (23/10/2026): recarregar (as alterações não
        salvas deste grupo se perdem) ou gravar por cima (as do outro, nesse grupo, se perdem). Com o Cancelar, o grupo fica
        sem salvar (24/10/2026; o "Não Salvo" reabre o aviso).
      */}
      {conflito && vendoConflito ? (
        <Dialog open onOpenChange={(o) => (!o ? setVendoConflito(false) : undefined)}>
          <DialogContent className="rounded-sm sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Gravado por Outro Usuário</DialogTitle>
              <DialogDescription>
                {conflito.atualizadoPor ?? "Outro usuário"} gravou {conflito.nome} em {dataHora(conflito.atualizadoEm)}, depois que você abriu {comArtigo(processo)}. As
                suas alterações deste grupo não foram salvas.
              </DialogDescription>
            </DialogHeader>
            <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
              <li>
                <strong>Recarregar</strong> traz {comArtigo(processo)} como está {processo.feminino ? "gravada" : "gravado"} agora, com as alterações de {conflito.atualizadoPor ?? "quem gravou"}; as suas
                alterações deste grupo se perdem.
              </li>
              <li>
                <strong>Gravar por Cima</strong> grava a sua versão de {conflito.nome}; as alterações de {conflito.atualizadoPor ?? "quem gravou"} nesse grupo se
                perdem.
              </li>
            </ul>
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setVendoConflito(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-sm border-red-300 text-red-700 hover:bg-red-50"
                onClick={() => {
                  const c = conflito.aba;
                  setConflito(null);
                  setVendoConflito(false);
                  void autoSalvar(c);
                }}
              >
                Gravar por Cima
              </Button>
              <Button
                type="button"
                className={botaoPrimario}
                onClick={() => {
                  setVendoConflito(false);
                  // O relatório de agora: o editor remonta com ele, depois de salvar os outros grupos (as alterações do grupo em conflito saem).
                  void salvar()
                    .catch(() => undefined)
                    .then(() => {
                      descartar.current = true;
                      return onRecarregar();
                    });
                }}
              >
                Recarregar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {coladoComoGrafico && pagina ? (
        <TiposDeGraficoDialog
          titulo="Colar como Gráfico"
          descricao={`A tabela copiada do Excel entra na página ${nomeDaPagina(pagina, nPagina)} como um gráfico: escolha o tipo. As linhas são as categorias, e as colunas, as séries; o Editar Dados, no menu da edição, muda os valores.`}
          desabilitados={tiposSemDados(coladoComoGrafico.dados.categorias.length)}
          antes={<MiniaturaDaTabela dados={coladoComoGrafico.dados} />}
          rodape={
            <Button
              type="button"
              variant="outline"
              className="rounded-sm sm:mr-auto"
              title="Colar como texto (Texto Livre ou Anotação) ou como imagem, no Colar no Slide"
              onClick={() => {
                setColado(coladoComoGrafico.colado);
                setColadoComoGrafico(null);
              }}
            >
              <Type className="size-4" />
              Texto ou Imagem
            </Button>
          }
          onFechar={() => setColadoComoGrafico(null)}
          onEscolher={(modelo) => colarGrafico(modelo, coladoComoGrafico.dados, coladoComoGrafico.colado.texto)}
        />
      ) : null}
      {adicionandoGrafico ? (
        <DadosDoGraficoDialog
          relatorioId={relatorio.id}
          titulo={`Adicionar Gráfico: ${nomeDoTipo(adicionandoGrafico)}`}
          tipo={adicionandoGrafico}
          cores={cores}
          botao="Adicionar"
          onFechar={() => setAdicionandoGrafico(null)}
          onAplicar={({ dados: d, formato }) => {
            incluir([{ tipo: "GRAFICO", modelo: adicionandoGrafico, dados: d, formato, opcoes: opcoesDoTipo(adicionandoGrafico) }]);
            setAdicionandoGrafico(null);
          }}
        />
      ) : null}
      {colado && pagina ? (
        <ColarNoSlideDialog colado={colado} pagina={nomeDaPagina(pagina, nPagina)} temFundo={!!pagina.fundo} onColar={(como) => aplicarColado(colado, como)} onFechar={() => setColado(null)} />
      ) : null}
      {apresentando !== null ? (
        <ApresentacaoDoRelatorio
          relatorioId={relatorio.id}
          periodo={relatorio.rotuloMes}
          slides={slides}
          sumario={sumario}
          inicial={apresentando}
          dados={dados.data}
          cores={cores}
          tipo={tipo}
          onSair={() => setApresentando(null)}
        />
      ) : null}
      {ajustandoFundo ? (
        <AjustarFundoDialog
          relatorioId={relatorio.id}
          fundo={ajustandoFundo}
          grupo={aba?.nome}
          onFechar={() => setAjustandoFundo(null)}
          onAplicar={(f, todoOGrupo) => {
            // Em todas as páginas do grupo (27/10/2026) ou só na aberta.
            // Na apresentação (28/12/2026), menos nos slides finalizados.
            if (todoOGrupo) mudarPaginas(daAba.map((p) => (p.situacao === "FINALIZADO" && p.id !== pagina?.id ? p : { ...p, fundo: f })));
            else mudarFundo(f);
            setAjustandoFundo(null);
          }}
        />
      ) : null}
      {adicionandoSumario ? (
        <ConfigurarSumarioDialog
          titulo="Adicionar Sumário"
          sumario={sumario}
          onFechar={() => setAdicionandoSumario(false)}
          onAplicar={(o) => {
            incluir([{ tipo: "SUMARIO", ...o }]);
            setAdicionandoSumario(false);
          }}
        />
      ) : null}
      {adicionandoTabela ? (
        <ConfigurarTabelaDialog
          relatorioId={relatorio.id}
          titulo={adicionandoTabela === "prova" ? "Adicionar Tabela PROVA" : "Adicionar Tabela Padrão"}
          prova={adicionandoTabela === "prova"}
          onFechar={() => setAdicionandoTabela(null)}
          onAplicar={(o) => {
            incluir([{ tipo: "TABELA", ...o }]);
            setAdicionandoTabela(null);
          }}
        />
      ) : null}
      {escolhendoVideo ? (
        <VideoDialog
          titulo={escolhendoVideo === "novo" ? "Adicionar Vídeo" : "Carregar Vídeo"}
          onFechar={() => setEscolhendoVideo(null)}
          onEscolher={(v) => {
            video.mutate({ v, quadro: escolhendoVideo === "novo" ? null : escolhendoVideo });
            setEscolhendoVideo(null);
          }}
        />
      ) : null}
      {adicionando && dados.data ? (
        <AdicionarCardsDialog
          dados={dados.data}
          prova={adicionando === "prova"}
          onFechar={() => setAdicionando(null)}
          onAdicionar={(novos) => {
            incluir(novos);
            setAdicionando(null);
          }}
        />
      ) : null}
      {confirmar === "excluirPagina" ? (
        <Dialog open onOpenChange={(o) => (!o ? setConfirmar(null) : undefined)}>
          <DialogContent className="rounded-sm sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Excluir a Página {pagina ? nomeDaPagina(pagina, nPagina) : ""}</DialogTitle>
              <DialogDescription>
                A página {pagina ? nomeDaPagina(pagina, nPagina) : ""} {processo.comGrupos ? `da aba ${aba?.nome}` : "da apresentação"} sai com os blocos dela. O Desfazer, no menu da edição, a traz de volta.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setConfirmar(null)}>
                Cancelar
              </Button>
              <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50" onClick={excluirPagina}>
                Excluir
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : confirmar ? (
        <Dialog open onOpenChange={(o) => (!o ? setConfirmar(null) : undefined)}>
          <DialogContent className="rounded-sm sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{confirmar === "finalizar" ? (processo.comGrupos ? `Finalizar ${aba?.nome ?? ""}` : "Finalizar Slide") : `Excluir ${Documento}`}</DialogTitle>
              <DialogDescription>
                {confirmar === "finalizar"
                  ? processo.comGrupos
                    ? `O grupo ${aba?.nome} de ${relatorio.rotuloMes}, com todas as abas dele, fica finalizado, só para leitura.${mudouAba ? " As alterações ainda não salvas são salvas antes." : ""}${vazia ? " O grupo está vazio." : ""} Você pode reabri-lo depois.`
                    : // O slide (28/12/2026): com todos finalizados, a apresentação fica finalizada (a pública aparece para os demais).
                      `O slide ${pagina ? nomeDaPagina(pagina, nPagina) : ""} fica finalizado, só para leitura, até ser reaberto (o Reabrir, nos botões do slide).${mudouAba ? " As alterações ainda não salvas são salvas antes." : ""} Quando todos os slides que aparecem estiverem finalizados, a apresentação fica finalizada${relatorio.visualizacao === "PUBLICO" ? " e passa a aparecer para todos os que leem Apresentações de Resultados (é Pública)" : " (é Privada: continua só para quem a criou, os editores convidados e os Administradores)"}.`
                  : relatorio.nome
                    ? `A apresentação ${relatorio.nome}, com todas as páginas, as imagens e os vídeos, é excluída.`
                    : `O relatório de ${relatorio.rotuloMes}, com todas as abas, é excluído.`}
              </DialogDescription>
            </DialogHeader>
            <Erro erro={emConfirmacao.isError ? mensagemDeErro(emConfirmacao.error, "Não foi possível concluir.") : null} />
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setConfirmar(null)}>
                Cancelar
              </Button>
              {confirmar === "finalizar" ? (
                <Button type="button" className={botaoPrimario} disabled={situacao.isPending} onClick={() => situacao.mutate("finalizar")}>
                  {situacao.isPending ? "Finalizando…" : "Finalizar"}
                </Button>
              ) : (
                <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50" disabled={excluir.isPending} onClick={() => excluir.mutate()}>
                  {excluir.isPending ? "Excluindo…" : "Excluir"}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
    </RotulosDoGrafico.Provider>
  );
}

/** As opções do Zoom do slide (17/12/2026). */
const AJUSTES: Array<{ valor: AjusteDoSlide; rotulo: string; dica: string; Icone: typeof Maximize }> = [
  { valor: "tela", rotulo: "Ajustar à Tela", dica: "O slide inteiro à vista, sem rolar a tela", Icone: Maximize },
  { valor: "largura", rotulo: "Ajustar à Largura", dica: "O slide na largura toda da tela (rolando para ver a parte de baixo)", Icone: MoveHorizontal },
];

/** O Zoom do slide (17/12/2026, pedido do Adão), no fim do menu da edição: a lista com Ajustar à Tela e Ajustar à Largura, a escolhida em amarelo. */
function ZoomDoSlide({ ajuste, onMudar }: { ajuste: AjusteDoSlide; onMudar: (a: AjusteDoSlide) => void }) {
  const atual = AJUSTES.find((a) => a.valor === ajuste) ?? AJUSTES[1];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          // Na parte cinza-escuro do menu da edição: o ícone branco, com a seta da lista.
          <button
            type="button"
            className="inline-flex h-7 items-center justify-center gap-0.5 rounded-sm px-1 text-white hover:bg-white/15"
            title={`Zoom do slide: ${atual.rotulo}`}
            aria-label="Zoom do slide"
          >
            <ZoomIn className="size-4" />
            <ChevronDown className="size-3" />
          </button>
        }
      />
      <DropdownMenuContent align="end" className="w-max min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-gray-500">Zoom do slide</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={ajuste} onValueChange={(v) => onMudar(v as AjusteDoSlide)}>
            {AJUSTES.map((a) => (
              <DropdownMenuRadioItem
                key={a.valor}
                value={a.valor}
                title={a.dica}
                className={a.valor === ajuste ? "bg-bpm-primary font-bold text-black focus:bg-bpm-primary focus:text-black" : undefined}
              >
                <a.Icone className="size-4" />
                {a.rotulo}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades), comum
 * aos Relatórios Executivos e às Apresentações de Resultados: nas Configurações, as etapas de cada processo; nos slides, o caminho, o
 * carrossel, o menu da edição, o slide, o salvamento e os botões da lista de ações (as marcas `data-tour` do CarrosselDosSlides e do
 * GradeDoRelatorio). As etapas da edição só para quem edita a página aberta.
 */
function tourDosSlides(
  p: ProcessoDosSlides,
  o: { titulo: string; conceito: string; configuracoes: boolean; etapasDasConfiguracoes: EtapaDoTour[]; editavel: boolean; editaDocumento: boolean; editaAlgum: boolean },
): EtapaDoTour[] {
  const g = p.comGrupos;
  if (o.configuracoes)
    return [
      {
        titulo: "Configurações",
        texto: `As configurações ${doDocumento(p)}, antes dos slides: elas não têm páginas e não entram na apresentação nem no PDF.`,
      },
      {
        titulo: "Telas",
        alvo: '[data-tour="caminho-da-tela"]',
        texto: g
          ? "Clique na tela aberta, no caminho, para a lista: as Configurações e as abas do relatório."
          : "Clique na tela aberta, no caminho, para a lista: as Configurações e a tela Apresentação.",
      },
      ...o.etapasDasConfiguracoes,
    ];
  return [
    { titulo: o.titulo, texto: o.conceito },
    {
      titulo: g ? "Abas" : "Telas",
      alvo: '[data-tour="caminho-da-tela"]',
      texto: g
        ? "Relatórios Executivos, no início do caminho, volta à lista. A aba aberta abre a lista das abas, com o check verde nas finalizadas; as etiquetas mostram o mês e a situação do relatório."
        : "Apresentações de Resultados, no início do caminho, volta à lista. A tela aberta abre a lista, com as Configurações; as etiquetas mostram o nome, a competência, a situação e a visualização.",
    },
    {
      titulo: "Páginas",
      alvo: '[data-tour="carrossel-dos-slides"]',
      texto: o.editaDocumento
        ? "Cada página é um slide, com o número, a miniatura e o nome. Clique numa para abri-la; dois cliques no nome o editam, e arrastar a miniatura troca a ordem."
        : "Cada página é um slide, com o número, a miniatura e o nome. Clique numa para abri-la.",
    },
    ...(o.editavel
      ? [
          {
            titulo: "Menu da Edição",
            alvo: '[data-tour="menu-da-edicao"]',
            texto:
              "As opções do bloco escolhido, sempre nos mesmos lugares: Desfazer e Refazer, Copiar e Colar, os dados e o gráfico dos cards, o Zoom, Configurar, a formatação do texto e Excluir. As que não valem para o bloco ficam apagadas.",
          },
          {
            titulo: "Adicionar",
            alvo: '[data-tour="botao-adicionar"]',
            texto: "Inclui na página os Cards e as Tabelas, Padrão e PROVA, a Anotação, o Texto Livre, o Sumário, as imagens, o vídeo e os gráficos.",
          },
        ]
      : []),
    {
      titulo: "Botões das Páginas",
      alvo: '[data-tour="botoes-do-slide"]',
      texto: o.editavel
        ? `Na parte cinza-escuro do menu: incluir, duplicar, excluir e ocultar a página, a Imagem de Fundo, as Transições${g ? "" : ", o Finalizar do slide"} e o Zoom do slide; as setas passam de uma página para a outra.`
        : "Na parte cinza-escuro do menu: as setas passam de uma página para a outra, e o Zoom escolhe o tamanho do slide na tela.",
    },
    {
      titulo: "Slide",
      alvo: '[data-tour="slide-em-edicao"]',
      texto: o.editavel
        ? "A página no tamanho da tela padrão. Clique num bloco para escolhê-lo: arraste a borda para mover e os quadrados de ancoragem para redimensionar; o Delete o exclui."
        : "A página no tamanho da tela padrão, como na apresentação.",
      semAlvo: "A página aberta está vazia.",
    },
    ...(o.editavel
      ? [
          {
            titulo: "Copiar e Colar",
            alvo: '[data-tour="slide-em-edicao"]',
            texto:
              "O Ctrl+C e o Ctrl+V copiam e colam os blocos, também entre documentos. Um texto, uma imagem ou uma tabela do Excel copiados de outro programa entram pelo Colar no Slide.",
            semAlvo: "A página aberta está vazia.",
          },
        ]
      : []),
    ...(o.editaAlgum
      ? [
          {
            titulo: "Salvamento",
            alvo: '[data-tour="salvamento"]',
            texto: "As alterações se salvam sozinhas, poucos segundos depois da última. Não Salvo, em vermelho, tenta de novo; clique nele para tentar na hora.",
          },
        ]
      : []),
    ...(g && o.editavel
      ? [
          {
            titulo: "Finalizar",
            acao: "Finalizar",
            texto: "Finaliza o grupo aberto, com todas as abas dele, só para leitura; Reabrir o devolve à elaboração. O relatório fica Finalizado com todos os grupos finalizados.",
          },
        ]
      : []),
    ...(!g && o.editaDocumento
      ? [
          {
            titulo: "Finalizar Slide",
            alvo: '[data-tour="botoes-do-slide"]',
            texto: `O Finalizar, nos botões do slide, deixa o slide só para leitura, e o Reabrir o devolve à elaboração. Com todos os slides finalizados, ${comArtigo(p)} fica finalizada, e a Pública aparece para os demais.`,
          },
        ]
      : []),
    {
      titulo: "Apresentar",
      acao: "Apresentar",
      texto: "Mostra as páginas como slides, em tela inteira, a partir da página aberta. Clique num bloco para ampliá-lo; as setas do teclado mudam o slide, e o Esc encerra.",
    },
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: g
        ? "Leva os slides a um PDF, um por página, como na apresentação: Toda a Apresentação, o Grupo Atual ou a Aba Atual."
        : "Leva os slides a um PDF, um por página, como na apresentação: Toda a Apresentação ou a Aba Atual.",
    },
  ];
}

/**
 * As partes do relatório na barra do topo (17/12/2026; antes, numa barra própria, no formato da barra de etapas do Fechamento
 * Mensal): o mês na primeira etiqueta (18/12/2026, sem a lista: outro relatório, por Relatórios Executivos, no início do caminho); o processo e a aba aberta no caminho, com a lista das abas
 * (o nome curto; o título na dica), com o check nos finalizados (a dica diz quem finalizou e quando); e a situação do relatório nas
 * etiquetas.
 */
function BarraDoRelatorio({ relatorio, chave, onMudar }: { relatorio: Relatorio; chave: string; onMudar: (chave: string) => void }) {
  return (
    <>
      {/* O mês do relatório, na primeira etiqueta (18/12/2026, pedido do Adão: branca com borda cinza, como as outras, sem a lista; outro relatório, pelos Relatórios Executivos, no início do caminho). */}
      <SeletorNaBarra>
        <span className={ETIQUETA_DO_SELETOR}>RE · {relatorio.rotuloMes}</span>
      </SeletorNaBarra>
      <TelasNaBarra
        rotulo="Abas do relatório"
        processo={processoDoMenu("/apresentacoes-de-resultados")}
        atual={chave}
        telas={[
          // Configurações (22/10/2026), antes da Capa: preliminar à apresentação (sem slides).
          { chave: CONFIGURACOES, rotulo: "Configurações", dica: "Configurações do relatório (o cenário de comparação)", onClick: () => onMudar(CONFIGURACOES) },
          ...relatorio.abas.map((a) => ({
            chave: a.chave,
            rotulo: a.nome,
            dica: a.titulo,
            onClick: () => onMudar(a.chave),
            // O check das etapas feitas do Fechamento Mensal (23/10/2026; antes, o check no círculo).
            sinal:
              a.situacao === "FINALIZADO" ? (
                <span title={`Finalizado${a.finalizadoPor ? ` por ${a.finalizadoPor}` : ""}${a.finalizadoEm ? ` em ${dataHora(a.finalizadoEm)}` : ""}`}>
                  <Check className="size-4 text-green-500" aria-label="Finalizado" />
                </span>
              ) : undefined,
          })),
        ]}
      />
      {/* A situação do relatório à direita da barra (27/10/2026; antes, ao lado do mês). */}
      <EtiquetasDaBarra>
        <EtiquetaSituacao situacao={relatorio.situacao} />
      </EtiquetasDaBarra>
    </>
  );
}
