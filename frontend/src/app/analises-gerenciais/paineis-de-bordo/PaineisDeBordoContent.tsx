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
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { botaoPrimario, classeSelect, Erro } from "@/app/cenarios/components/CenarioDialog";
import type { VisualizacaoDoPainel } from "@/app/analises-gerenciais/relatorios-executivos/services/relatoriosExecutivosService";
import { EtiquetaSituacao, ROTULO_SITUACAO } from "@/app/analises-gerenciais/relatorios-executivos/components/EtiquetaSituacao";

import { CampoDaReferencia, type TipoDaReferencia } from "./components/ReferenciaDoPainel";
import { CampoVisualizacaoDoPainel, RotuloDaVisualizacao } from "./components/VisualizacaoDoPainel";
import {
  AUTOMATICA,
  paineisDeBordoService,
  ROTULO_DA_VISUALIZACAO,
  rotuloDaCompetencia,
  rotuloDaReferencia,
  TEXTO_DA_AUTOMATICA,
  type ListaDePaineis,
  type ResumoDoPainel,
} from "./services/paineisDeBordoService";

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const COLUNAS: Coluna<ResumoDoPainel>[] = [
  { chave: "nome", rotulo: "Painel", classe: "!px-3", valor: (p) => p.nome },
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
 * A lista de Painéis e Apresentações (31/10/2026, Análises Gerenciais; pedido do Adão), como a dos Relatórios Executivos: os
 * painéis que o usuário vê (os seus e, desde 01/11/2026, os públicos finalizados; o Administrador, todos), com o nome, a
 * competência (vários painéis por competência), a visualização, a situação e quem o criou. Clicar na linha abre o painel; “Novo Painel” cria um.
 */
export function PaineisDeBordoContent() {
  useRegistrarAcessoTela("/analises-gerenciais/paineis-de-bordo");
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const pode = hasPermission("paineis_de_bordo:editar");
  const [criando, setCriando] = useState(false);
  const consulta = useQuery({ queryKey: ["paineis-de-bordo"], queryFn: () => paineisDeBordoService.listar() });
  const tabela = useTabelaFiltravel(consulta.data?.paineis, COLUNAS);
  const competencias = consulta.data?.competencias ?? [];
  // O Novo Painel precisa de uma competência fechada ou de um cenário da Referência (11/12/2026).
  const semReferencia = !!consulta.data && !competencias.length && !consulta.data.cenarios.length;
  const abrir = (p: ResumoDoPainel) => router.push(`/analises-gerenciais/paineis-de-bordo/${p.id}`);
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Painéis e Apresentações"
        exportar={<ExportarTabela titulo="Painéis e Apresentações" colunas={COLUNAS} linhas={tabela.filtradas} />}
        acoes={
          pode ? (
            <Button type="button" className={botaoPrimario} disabled={!consulta.data || semReferencia} title={semReferencia ? "Nenhuma competência fechada nem cenário público congelado" : undefined} onClick={() => setCriando(true)}>
              <Plus className="size-4" />
              Novo Painel
            </Button>
          ) : null
        }
        comoUsar={
          <ul>
            <li>
              Cada linha é um painel de bordo: o nome, a referência (Realizado ou o cenário), a competência (nos painéis com a competência
              automática, a última fechada, com “Automática” embaixo; na referência num cenário, o mês escolhido dele), a visualização, a situação
              e quem o criou. Clique na linha para abrir o painel.
            </li>
            <li>
              A Visualização é a dos cenários: Privado (só quem criou o painel, os editores convidados e os Administradores o veem; os demais não o veem na lista) ou Público
              (todos os que leem Painéis e Apresentações o veem, depois de finalizado). A Situação é Em Elaboração ou Finalizado, como nos Relatórios
              Executivos: em elaboração, o painel só aparece para quem o criou, para os editores convidados e para os Administradores, mesmo o
              Público; finalizado, fica só para leitura. Quem criou o painel, os editores convidados (Configurações / Geral / Compartilhar) e o
              Administrador o editam, o finalizam e o reabrem; a etiqueta Compartilhado, ao lado do nome, marca os painéis que você edita a convite de
              quem os criou. Nos públicos finalizados, os demais o veem, o apresentam e o exportam, só para leitura.
            </li>
            {pode ? (
              <li>
                “Novo Painel” cria um painel: o Nome, a Referência e a Visualização. Na Referência, Realizado mostra o campo Competência (uma das
                fechadas, e vários painéis podem ser do mesmo mês; ou Automática: o painel mostra sempre a última competência fechada, e a que fechar
                depois entra sozinha ao abrir o painel); Cenários mostra a Lista de Cenários — os públicos com a versão congelada, sintéticos e
                analíticos, com o ano, o tipo e a marcação; clique na linha para escolher — e o Mês dele (de início, dezembro): os cards e as tabelas
                trazem os valores do cenário no lugar do realizado, com o mês escolhido no Atual e o acumulado de janeiro até ele, e a descrição
                do cenário (Orçado, Vendido, Forecast ou Anterior, pela marcação; sem marcação, o nome e a versão) no lugar do “Realizado”. As
                comparações continuam as das Configurações do painel (Comparativos). Em Copiar
                de, escolha um painel de onde vêm as abas, com todos os blocos (os cards e os gráficos, com os dados da competência nova, as tabelas, os
                textos, as imagens, os vídeos e as anotações) e as Imagens de Fundo, e as comparações das Configurações, ou Nenhum, para começar vazio; sem
                “Manter Imagens e Anotações”, as anotações vêm em branco (com a nota e o título) e as imagens e os vídeos, como o quadro vazio, esperando o
                arquivo (os demais blocos e as Imagens de Fundo vêm iguais). O nome, a referência, a competência e a visualização mudam depois, nas Configurações do painel.
              </li>
            ) : null}
            <li>Use os filtros nos rótulos das colunas.</li>
          </ul>
        }
        sobre={
          <p>
            Painéis e Apresentações reúne painéis com fins variados, feitos a partir dos Relatórios Executivos, com as mesmas ferramentas: cada um tem o nome, a
            visualização (Privado ou Público) e a referência — o realizado de uma competência ou um cenário —, e uma tela, Painel de Bordo, com uma ou mais abas, onde entram os cards do Painel de Bordo e
            dos Indicadores, os gráficos, as tabelas de Resultados, as anotações, os textos, o sumário, as imagens e os vídeos; o painel se apresenta em tela inteira e
            se exporta em PDF. No realizado, os cards trazem só as competências fechadas, até a do painel (na competência automática, até a última fechada); num
            cenário, os meses dele até o escolhido. Quem cria o painel o monta e o finaliza; o Público só aparece para os demais depois de finalizado.
          </p>
        }
      />
      <QuadroTabela>
        <DataTable<ResumoDoPainel>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={consulta.isPending}
          error={consulta.isError ? mensagemDeErro(consulta.error, "Erro ao carregar os painéis.") : null}
          emptyMessage="Nenhum painel criado"
          emptyHint={pode ? "Use Novo Painel para criar um painel de bordo." : undefined}
          columns={COLUNAS.map((c) => c.rotulo)}
          renderRow={(p) => (
            <tr key={p.id} onClick={() => abrir(p)} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50">
              <td className="px-3 py-2 text-sm font-bold text-gray-900">
                {p.nome}
                {/* Compartilhado com o usuário (01/11/2026): ele é um dos editores convidados. */}
                {p.compartilhado ? (
                  <span title="Compartilhado com você: você edita este painel" className="ml-2 inline-flex items-center gap-1 rounded-sm border border-gray-300 bg-white px-1.5 py-px align-middle text-xs font-medium whitespace-nowrap text-gray-700">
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
              <td className="px-3 py-2 text-sm whitespace-nowrap">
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
      {criando && consulta.data ? <NovoPainelDialog dados={consulta.data} onFechar={() => setCriando(false)} /> : null}
    </div>
  );
}

/**
 * O modal Novo Painel (31/10/2026): o nome, a competência (uma das fechadas; de início, a mais recente; ou, desde 03/11/2026,
 * a Automática: a última fechada, sempre), a visualização (de início, Público, como nos cenários) e o painel de onde copiar
 * as abas (de início, nenhum). Desde 11/12/2026 (pedido do Adão), a Referência: Realizado (a competência) ou Cenários (a Lista de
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
      toast.success(`Painel ${p.nome} criado.`);
      router.push(`/analises-gerenciais/paineis-de-bordo/${p.id}`);
    },
  });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Novo Painel de Bordo</DialogTitle>
          <DialogDescription>
            Um painel com a tela Painel de Bordo, que você (e o Administrador) edita e finaliza; ele começa Em Elaboração, e o Público só aparece para os
            demais depois de finalizado. O nome, a referência e a visualização mudam depois, nas Configurações, onde você também convida outros
            usuários para editá-lo (Compartilhar).
          </DialogDescription>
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
              <Label htmlFor="novo-painel-competencia">Competência</Label>
              <select id="novo-painel-competencia" value={competencia} onChange={(e) => setCompetencia(e.target.value)} className={classeSelect}>
                {dados.competencias[0] ? <option value={AUTOMATICA}>Automática (a última fechada: {dados.competencias[0].rotulo})</option> : null}
                {dados.competencias.map((c) => (
                  <option key={`${c.ano}|${c.mes}`} value={`${c.ano}|${c.mes}`}>
                    {c.rotulo}
                  </option>
                ))}
              </select>
              {automatica ? <p className="text-xs text-gray-500">{TEXTO_DA_AUTOMATICA}</p> : !dados.competencias.length ? <p className="text-xs text-gray-500">Nenhuma competência fechada.</p> : null}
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
          <Label htmlFor="novo-painel-copiar">Copiar de</Label>
          <select id="novo-painel-copiar" value={copiarDe} onChange={(e) => setCopiarDe(e.target.value)} className={classeSelect}>
            <option value="">Nenhum (painel vazio)</option>
            {dados.paineis.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} · {rotuloDaCompetencia(p)}
              </option>
            ))}
          </select>
          {copiarDe ? (
            <>
              <p className="text-xs text-gray-500">
                {manter
                  ? "As abas do painel escolhido, com todos os blocos (os cards e os gráficos com os dados da competência nova) e as Imagens de Fundo, e as comparações das Configurações."
                  : "As abas do painel escolhido, com as anotações em branco e as imagens e os vídeos como o quadro vazio (os demais blocos e as Imagens de Fundo vêm iguais), e as comparações das Configurações."}
              </p>
              <label className="flex items-center gap-2 pt-1 text-sm">
                <input type="checkbox" className="accent-black" checked={manter} onChange={(e) => setManter(e.target.checked)} />
                Manter Imagens e Anotações
              </label>
            </>
          ) : null}
        </div>
        <Erro erro={criar.isError ? mensagemDeErro(criar.error, "Não foi possível criar o painel.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!nome.trim() || (noCenario ? !cenarioId : !competencia) || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending ? "Criando…" : "Criar Painel"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
