"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { toast } from "sonner";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { DataTable } from "@/components/shared/DataTable";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { botaoPrimario, classeSelect, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import type { VisualizacaoDoPainel } from "@/app/apresentacoes-de-resultados/_slides/services/relatoriosExecutivosService";
import { EtiquetaSituacao, ROTULO_SITUACAO } from "@/app/apresentacoes-de-resultados/_slides/components/EtiquetaSituacao";

import { CampoDaReferencia, type TipoDaReferencia } from "./components/ReferenciaDoPainel";
import { CampoVisualizacaoDoPainel, RotuloDaVisualizacao } from "./components/VisualizacaoDoPainel";
import {
  AUTOMATICA,
  paineisDeBordoService,
  ROTULO_DA_VISUALIZACAO,
  rotuloDaCompetencia,
  rotuloDaReferencia,
  type ListaDePaineis,
  type ResumoDoPainel,
} from "./services/paineisDeBordoService";

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const COLUNAS: Coluna<ResumoDoPainel>[] = [
  { chave: "nome", rotulo: "Apresentação", classe: "!px-3", valor: (p) => p.nome },
  // A Referência (11/12/2026): o realizado ou o cenário.
  { chave: "referencia", rotulo: "Referência", classe: "!px-3", valor: rotuloDaReferencia },
  // O automático (03/11/2026), na competência que mostra: a última fechada. Na Referência num cenário (11/12/2026), o mês dele.
  { chave: "competencia", rotulo: "Competência", classe: "!px-3", tipo: "numero", valor: (p) => p.ano * 100 + p.mes, texto: rotuloDaCompetencia },
  { chave: "visualizacao", rotulo: "Visualização", classe: "!px-3", valor: (p) => ROTULO_DA_VISUALIZACAO[p.visualizacao] },
  // A situação (01/11/2026), como a dos relatórios: o público só aparece para os demais finalizado.
  { chave: "situacao", rotulo: "Situação", classe: "!px-3", valor: (p) => ROTULO_SITUACAO[p.situacao] },
  { chave: "criadoPor", rotulo: "Criado Por", classe: "!px-3", valor: (p) => p.criadoPor },
  { chave: "atualizadoEm", rotulo: "Atualizado em", classe: "!px-3", tipo: "data", valor: (p) => new Date(p.atualizadoEm).getTime(), texto: (p) => dataCurta(p.atualizadoEm) },
];

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): a lista,
 * a visualização e a situação e a Nova Apresentação.
 */
function tourDasApresentacoes(pode: boolean): EtapaDoTour[] {
  return [
    {
      titulo: "Apresentações de Resultados",
      texto:
        "As apresentações dos resultados, entre elas os Relatórios Executivos de cada mês. Cada uma tem a referência (o realizado de uma competência ou um cenário) e os slides, que se apresentam em tela inteira e se exportam em PDF.",
    },
    {
      titulo: "Lista das Apresentações",
      alvo: '[data-tour="lista-das-apresentacoes"]',
      texto: "Cada linha é uma apresentação. Clique na linha para abri-la; a etiqueta Compartilhado marca as que você edita a convite de quem as criou.",
    },
    {
      titulo: "Visualização e Situação",
      alvo: '[data-tour="visualizacao-da-apresentacao"]',
      texto:
        "Privada: só quem criou a apresentação, os editores convidados e os Administradores a veem. Pública: todos a veem quando todos os slides estiverem finalizados, com a Situação Finalizado.",
      semAlvo: "Nenhuma apresentação criada ainda.",
    },
    ...(pode
      ? [
          {
            titulo: "Nova Apresentação",
            acao: "Nova Apresentação",
            texto: "Cria uma apresentação: o Nome, a Referência (o realizado de uma competência ou um cenário), a Visualização e, se quiser, as páginas de outra apresentação.",
          },
        ]
      : []),
  ];
}

/**
 * A lista de Apresentações de Resultados (28/12/2026: os Relatórios Executivos e os Painéis e Apresentações num processo só; antes, a dos
 * Painéis e Apresentações, 31/10/2026): as apresentações que o usuário vê (as suas, as compartilhadas com ele e as públicas finalizadas; o
 * Administrador, todas), com o nome, a competência (várias por competência), a visualização, a situação e quem a criou. Clicar na linha
 * abre a apresentação; “Nova Apresentação” cria uma.
 */
export function PaineisDeBordoContent() {
  useRegistrarAcessoTela("/apresentacoes-de-resultados");
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const pode = hasPermission("paineis_de_bordo:editar");
  const [criando, setCriando] = useState(false);
  const consulta = useQuery({ queryKey: ["paineis-de-bordo"], queryFn: () => paineisDeBordoService.listar() });
  const tabela = useTabelaFiltravel(consulta.data?.paineis, COLUNAS);
  const competencias = consulta.data?.competencias ?? [];
  // O Nova Apresentação precisa de uma competência fechada ou de um cenário da Referência (11/12/2026).
  const semReferencia = !!consulta.data && !competencias.length && !consulta.data.cenarios.length;
  const abrir = (p: ResumoDoPainel) => router.push(`/apresentacoes-de-resultados/${p.id}`);
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Apresentações de Resultados"
        exportar={<ExportarTabela titulo="Apresentações de Resultados" colunas={COLUNAS} linhas={tabela.filtradas} />}
        acoes={
          pode ? (
            <Button type="button" className={botaoPrimario} disabled={!consulta.data || semReferencia} title={semReferencia ? "Nenhuma competência fechada nem cenário público congelado" : undefined} onClick={() => setCriando(true)}>
              <Plus className="size-4" />
              Nova Apresentação
            </Button>
          ) : null
        }
        tour={tourDasApresentacoes(pode)}
      />
      <div data-tour="lista-das-apresentacoes">
      <QuadroTabela>
        <DataTable<ResumoDoPainel>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={consulta.isPending}
          error={consulta.isError ? mensagemDeErro(consulta.error, "Erro ao carregar as apresentações.") : null}
          emptyMessage="Nenhuma apresentação criada"
          emptyHint={pode ? "Use Nova Apresentação para criar uma apresentação." : undefined}
          columns={COLUNAS.map((c) => c.rotulo)}
          renderRow={(p) => (
            <tr key={p.id} onClick={() => abrir(p)} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50">
              <td className="px-3 py-2 text-sm font-bold text-gray-900">
                {p.nome}
                {/* Compartilhado com o usuário (01/11/2026): ele é um dos editores convidados. */}
                {p.compartilhado ? (
                  <span title="Compartilhada com você: você edita esta apresentação" className="ml-2 inline-flex items-center gap-1 rounded-sm border border-gray-300 bg-white px-1.5 py-px align-middle text-xs font-medium whitespace-nowrap text-gray-700">
                    <Users className="size-3" />
                    Compartilhado
                  </span>
                ) : null}
              </td>
              <td className="px-3 py-2 text-sm">
                {p.referencia ? (
                  <>
                    {p.referencia.nome}
                    <div className="text-xs text-gray-500">{p.referencia.rotulo} no lugar do Realizado</div>
                  </>
                ) : (
                  "Realizado"
                )}
              </td>
              <td className="px-3 py-2 text-sm whitespace-nowrap">
                {p.rotuloMes}
                {p.automatica ? <div className="text-xs text-gray-500">Automática</div> : null}
              </td>
              <td data-tour="visualizacao-da-apresentacao" className="px-3 py-2 text-sm whitespace-nowrap">
                <RotuloDaVisualizacao visualizacao={p.visualizacao} />
              </td>
              <td className="px-3 py-2 text-sm">
                <EtiquetaSituacao situacao={p.situacao} />
              </td>
              <td className="px-3 py-2 text-sm whitespace-nowrap">
                {p.criadoPor}
                <div className="text-xs text-gray-500">em {dataCurta(p.criadoEm)}</div>
              </td>
              <td className="px-3 py-2 text-sm whitespace-nowrap text-gray-700">{dataHora(p.atualizadoEm)}</td>
            </tr>
          )}
        />
      </QuadroTabela>
      </div>
      {criando && consulta.data ? <NovoPainelDialog dados={consulta.data} onFechar={() => setCriando(false)} /> : null}
    </div>
  );
}

/**
 * O modal Nova Apresentação (31/10/2026): o nome, a competência (uma das fechadas; de início, a mais recente; ou, desde 03/11/2026,
 * a Automática: a última fechada, sempre), a visualização (de início, Pública, como nos cenários) e a apresentação de onde copiar
 * as páginas (de início, nenhuma). Desde 11/12/2026 (pedido do Adão), a Referência: Realizado (a competência) ou Cenários (a Lista de
 * Cenários e o Mês, de início dezembro; CampoDaReferencia).
 */
function NovoPainelDialog({ dados, onFechar }: { dados: ListaDePaineis; onFechar: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [nome, setNome] = useState("");
  const [competencia, setCompetencia] = useState(dados.competencias[0] ? `${dados.competencias[0].ano}|${dados.competencias[0].mes}` : "");
  const automatica = competencia === AUTOMATICA;
  const [ano, mes] = competencia.split("|").map(Number);
  const [visualizacao, setVisualizacao] = useState<VisualizacaoDoPainel>("PUBLICO");
  // A Referência (11/12/2026): de início, o realizado (sem competência fechada, os cenários).
  const [tipo, setTipo] = useState<TipoDaReferencia>(dados.competencias.length ? "REALIZADO" : "CENARIOS");
  const [cenarioId, setCenarioId] = useState<string | null>(null);
  const [mesDoCenario, setMesDoCenario] = useState(12);
  const noCenario = tipo === "CENARIOS";
  const [copiarDe, setCopiarDe] = useState("");
  const [manter, setManter] = useState(true);
  const criar = useMutation({
    mutationFn: () =>
      paineisDeBordoService.criar({
        nome: nome.trim(),
        visualizacao,
        ...(noCenario ? { cenarioReferenciaId: cenarioId!, mes: mesDoCenario } : automatica ? { automatica: true as const } : { ano, mes }),
        copiarDe: copiarDe || null,
        manterImagensEAnotacoes: manter,
      }),
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: ["paineis-de-bordo"] });
      toast.success(`Apresentação ${p.nome} criada.`);
      router.push(`/apresentacoes-de-resultados/${p.id}`);
    },
  });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle descricao="Uma apresentação com os slides, que você edita; cada slide se finaliza à parte, e a Pública só aparece para os demais quando todos estiverem finalizados. O nome, a referência e a visualização mudam depois, nas Configurações, onde você também convida outros usuários para editá-la.">
            Nova Apresentação
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="novo-painel-nome">Nome</Label>
          <Input id="novo-painel-nome" autoFocus value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Produção da Matriz" className="rounded-sm" />
        </div>
        <CampoDaReferencia
          tipo={tipo}
          onTipo={setTipo}
          competencia={
            <div className="space-y-1.5">
              <Label
                htmlFor="novo-painel-competencia"
                descricao="Os cards e as tabelas trazem as competências fechadas até ela. Na Automática, a apresentação mostra sempre a última competência fechada; as anotações e os textos livres não mudam com a competência."
              >
                Competência
              </Label>
              <select id="novo-painel-competencia" value={competencia} onChange={(e) => setCompetencia(e.target.value)} className={classeSelect}>
                {dados.competencias[0] ? <option value={AUTOMATICA}>Automática (a última fechada: {dados.competencias[0].rotulo})</option> : null}
                {dados.competencias.map((c) => (
                  <option key={`${c.ano}|${c.mes}`} value={`${c.ano}|${c.mes}`}>
                    {c.rotulo}
                  </option>
                ))}
              </select>
              {!dados.competencias.length ? <p className="text-xs text-gray-500">Nenhuma competência fechada.</p> : null}
            </div>
          }
          cenarios={dados.cenarios}
          cenarioId={cenarioId}
          onCenario={(c) => setCenarioId(c.id)}
          mes={mesDoCenario}
          onMes={setMesDoCenario}
        />
        <CampoVisualizacaoDoPainel valor={visualizacao} onMudar={setVisualizacao} />
        <div className="space-y-1.5">
          <Label
            htmlFor="novo-painel-copiar"
            descricao="A apresentação de onde vêm as páginas, com os blocos (os cards e os gráficos com os dados da competência nova), as Imagens de Fundo e as comparações das Configurações. Os slides copiados começam em elaboração."
          >
            Copiar de
          </Label>
          <select id="novo-painel-copiar" value={copiarDe} onChange={(e) => setCopiarDe(e.target.value)} className={classeSelect}>
            <option value="">Nenhuma (apresentação vazia)</option>
            {dados.paineis.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} · {rotuloDaCompetencia(p)}
              </option>
            ))}
          </select>
          {copiarDe ? (
            <label className="flex items-center gap-2 pt-1 text-sm">
              <input type="checkbox" className="accent-black" checked={manter} onChange={(e) => setManter(e.target.checked)} />
              <span
                data-balao="Marcada, as imagens, os vídeos e as anotações vêm iguais. Desmarcada, as anotações vêm em branco e as imagens e os vídeos, como o quadro vazio, esperando o arquivo."
                className="cursor-help"
              >
                Manter Imagens e Anotações
              </span>
            </label>
          ) : null}
        </div>
        <Erro erro={criar.isError ? mensagemDeErro(criar.error, "Não foi possível criar a apresentação.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!nome.trim() || (noCenario ? !cenarioId : !competencia) || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending ? "Criando…" : "Criar Apresentação"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
