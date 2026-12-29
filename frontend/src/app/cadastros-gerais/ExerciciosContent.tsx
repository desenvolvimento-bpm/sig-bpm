"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { DataTable } from "@/components/shared/DataTable";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { comOExercicio } from "@/lib/exercicioDaRota";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { itemPermitido, navGrupos } from "@/lib/navigation-config";
import { plural } from "@/lib/texto";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { dataHora } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";

import { mensagemDeErro } from "./services/edicaoService";
import { exercicioPadrao, exerciciosService, type Exercicio } from "./services/exerciciosService";

const classeSelect = "h-9 rounded-sm border border-gray-300 bg-white px-3 text-sm";
const instante = (iso: string | null) => (iso ? new Date(iso).getTime() : null);
const numero = (n: number) => n.toLocaleString("pt-BR");

// As larguras cabem na tela padrão (1.920 px com o menu aberto): o Criado em com quem criou na segunda linha.
const COLUNAS: Coluna<Exercicio>[] = [
  { chave: "ano", rotulo: "Exercício", tipo: "numero", valor: (e) => e.ano, texto: (e) => String(e.ano), classe: "w-32" },
  { chave: "baseadoEm", rotulo: "Baseado em", valor: (e) => (e.baseadoEm ? String(e.baseadoEm) : null), classe: "w-36" },
  { chave: "cenarios", rotulo: "Cenários", tipo: "numero", alinhamento: "direita", valor: (e) => e.cenarios },
  { chave: "centros", rotulo: "Centros de Custo", tipo: "numero", alinhamento: "direita", valor: (e) => e.centros },
  { chave: "contas", rotulo: "Contas de Resultado", tipo: "numero", alinhamento: "direita", valor: (e) => e.contas },
  { chave: "linhasDRE", rotulo: "Linhas da DRE", tipo: "numero", alinhamento: "direita", valor: (e) => e.linhasDRE },
  { chave: "regras", rotulo: "Regras de Rateio", tipo: "numero", alinhamento: "direita", valor: (e) => e.regras },
  { chave: "indicadores", rotulo: "Indicadores", tipo: "numero", alinhamento: "direita", valor: (e) => e.indicadores },
  { chave: "criadoEm", rotulo: "Criado em", tipo: "data", valor: (e) => instante(e.criadoEm), texto: (e) => `${dataHora(e.criadoEm)}${e.criadoPor ? ` · ${e.criadoPor}` : ""}`, classe: "w-48" },
];
const ACOES: Coluna<Exercicio> = { chave: "acoes", rotulo: "Ações", semFiltro: true, classe: "w-20" };

/** Por que o exercício não se exclui (nulo se pode). */
function recusaDaExclusao(e: Exercicio, total: number) {
  if (total <= 1) return "É o único exercício: crie outro antes de excluí-lo.";
  if (e.competencias) return `Tem ${e.competencias} ${plural(e.competencias, "competência", "competências")} no Fechamento Mensal.`;
  if (e.cenarios) return `${e.cenarios} ${plural(e.cenarios, "cenário usa", "cenários usam")} os cadastros dele.`;
  return null;
}

/**
 * Os Exercícios dos Cadastros Gerais (14/12/2026, pedido do Adão: "criar uma tela anterior de Exercícios (como as Competências dos
 * Fechamentos Mensais)"): o início do processo. Clicar num exercício abre as telas Contábil, Controladoria e Analítico com os cadastros
 * dele; o Novo Exercício nasce vazio ou com a cópia de todos os cadastros de um anterior.
 */
export function ExerciciosContent() {
  useRegistrarAcessoTela("/cadastros-gerais");
  const router = useRouter();
  const busca = useSearchParams();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const pode = hasPermission("cadastro_exercicios:editar");
  const lista = useQuery({ queryKey: ["exercicios"], queryFn: exerciciosService.listar });
  const itens = lista.data;
  const tabela = useTabelaFiltravel(itens, pode ? [...COLUNAS, ACOES] : COLUNAS, { porPaginaInicial: 25 });
  const [novo, setNovo] = useState<{ ano: number; baseadoEm: number | null } | null>(null);
  const [excluindo, setExcluindo] = useState<Exercicio | null>(null);

  // A primeira aba que o perfil alcança (as telas Contábil, Controladoria e Analítico).
  const grupo = navGrupos.flatMap((g) => g.itens).find((i) => i.inicio?.href === "/cadastros-gerais");
  const primeiraAba = grupo ? itemPermitido({ ...grupo, inicio: undefined }, hasPermission)?.telas?.[0]?.href : undefined;
  const entrar = (ano: number, aba = primeiraAba) => (aba ? router.push(comOExercicio(aba, ano)) : undefined);

  // O endereço antigo de uma aba (/cadastros/<aba>, que o proxy manda para cá com ?aba=): a aba no exercício padrão.
  const abaPedida = busca.get("aba");
  useEffect(() => {
    if (!abaPedida || !itens?.length) return;
    const ano = exercicioPadrao(itens.map((e) => e.ano));
    if (ano !== null) router.replace(comOExercicio(`/cadastros-gerais/${abaPedida}`, ano));
  }, [abaPedida, itens, router]);

  const depois = () => {
    void queryClient.invalidateQueries({ queryKey: ["exercicios"] });
    void queryClient.invalidateQueries({ queryKey: ["unidades"] });
  };
  const criar = useMutation({
    mutationFn: (n: { ano: number; baseadoEm: number | null }) => exerciciosService.criar(n.ano, n.baseadoEm),
    onSuccess: (r) => {
      toast.success(r.baseadoEm ? `Exercício ${r.ano} criado com a cópia dos Cadastros Gerais de ${r.baseadoEm}.` : `Exercício ${r.ano} criado, sem cadastros.`);
      setNovo(null);
      depois();
    },
  });
  const excluir = useMutation({
    mutationFn: (e: Exercicio) => exerciciosService.excluir(e.ano),
    onSuccess: (_r, e) => {
      toast.success(`Exercício ${e.ano} excluído.`);
      setExcluindo(null);
      depois();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível excluir o exercício.")),
  });

  // O Novo Exercício sugere o ano seguinte ao mais novo, com a cópia dele.
  const sugestao = () => {
    const maisNovo = itens?.[0]?.ano ?? new Date().getFullYear() - 1;
    return { ano: maisNovo + 1, baseadoEm: itens?.length ? maisNovo : null };
  };

  return (
    <div className="space-y-4">
      <CabecalhoDaTela
        titulo="Exercícios"
        tour={[
          {
            titulo: "Exercícios",
            texto:
              "Cada exercício tem os seus Cadastros Gerais, nas telas Contábil, Controladoria e Analítico. O Fechamento Mensal usa os do ano de cada competência, e cada cenário usa os do exercício escolhido nele.",
          },
          {
            titulo: "Lista dos Exercícios",
            alvo: "main table",
            texto:
              "Clique num exercício para abrir os cadastros dele; Cadastros Gerais, no início do caminho, volta a esta lista. As colunas contam os cenários que usam o exercício e os cadastros dele.",
          },
          ...(pode
            ? [
                {
                  titulo: "Novo Exercício",
                  acao: "Novo Exercício",
                  texto:
                    "Cria um ano, vazio ou com a cópia de todos os cadastros do exercício escolhido em Com Base em. Depois de criado, mudar um cadastro dele não muda os dos outros.",
                },
                {
                  titulo: "Depois da Cópia",
                  texto:
                    "No exercício novo, marque Ativa na Regra de Rateio de cada chave que vale nele. As Redistribuições de Gastos e as Reclassificações por Item e por Contestação passam ao ano novo só se valem até dezembro.",
                },
                {
                  titulo: "Excluir",
                  alvo: '[data-tour="excluir-exercicio"]',
                  texto:
                    "A lixeira apaga o exercício e todos os cadastros dele. Ela fica bloqueada com competências do ano no Fechamento Mensal, com cenários que usam os cadastros dele ou quando ele é o único: a dica diz o motivo.",
                  semAlvo: "A lixeira aparece no fim de cada linha da lista.",
                },
              ]
            : []),
          {
            titulo: "Outras Telas",
            texto:
              "As telas que mostram um ano (Resultados Empresariais, Realizado por Obra, Apresentações de Resultados, Comparativos) usam os cadastros do exercício desse ano; sem ele, os do exercício mais próximo antes.",
          },
        ]}
        acoes={
          pode && itens ? (
            <Button type="button" className={botaoPrimario} onClick={() => (criar.reset(), setNovo(sugestao()))}>
              <Plus className="size-4" />
              Novo Exercício
            </Button>
          ) : null
        }
        exportar={<ExportarTabela titulo="Cadastros Gerais · Exercícios" colunas={COLUNAS} linhas={tabela.filtradas} />}
      />
      <QuadroTabela>
        <DataTable<Exercicio>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={lista.isPending}
          error={lista.isError ? "Erro ao carregar os exercícios." : null}
          emptyMessage="Nenhum exercício"
          emptyHint={pode ? "Use Novo Exercício para criar o primeiro." : undefined}
          columns={(pode ? [...COLUNAS, ACOES] : COLUNAS).map((c) => c.rotulo)}
          renderRow={(e) => {
            const recusa = recusaDaExclusao(e, itens?.length ?? 0);
            return (
              <tr key={e.ano} onClick={() => entrar(e.ano)} className="cursor-pointer border-b border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 text-sm font-bold whitespace-nowrap text-gray-900">{e.ano}</td>
                <td className="px-4 py-3 text-sm whitespace-nowrap text-gray-600">{e.baseadoEm ?? ""}</td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">{numero(e.cenarios)}</td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">{numero(e.centros)}</td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">{numero(e.contas)}</td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">{numero(e.linhasDRE)}</td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">{numero(e.regras)}</td>
                <td className="px-4 py-3 text-right text-sm text-gray-600">{numero(e.indicadores)}</td>
                <td className="px-4 py-3 text-sm text-gray-600">
                  <span className="whitespace-nowrap">{dataHora(e.criadoEm)}</span>
                  {e.criadoPor ? <span className="block text-xs text-gray-500">{e.criadoPor}</span> : null}
                </td>
                {pode ? (
                  <td className="px-4 py-2" onClick={(ev) => ev.stopPropagation()}>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      data-tour="excluir-exercicio"
                      className="size-7 rounded-sm"
                      aria-label={`Excluir o exercício ${e.ano}`}
                      title={recusa ?? "Excluir"}
                      disabled={!!recusa}
                      onClick={() => setExcluindo(e)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                ) : null}
              </tr>
            );
          }}
        />
      </QuadroTabela>

      <Dialog open={novo !== null} onOpenChange={(o) => (!o ? setNovo(null) : undefined)}>
        <DialogContent className="rounded-sm sm:max-w-md" avisoAoSair>
          <DialogHeader>
            <DialogTitle descricao="O exercício nasce com a cópia de todos os Cadastros Gerais do exercício escolhido em Com Base em, ou vazio. Depois de criado, os cadastros dele mudam sem mudar os dos outros.">
              Novo Exercício
            </DialogTitle>
          </DialogHeader>
          {novo ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="grid gap-1.5">
                <Label htmlFor="exercicio-ano">Ano</Label>
                <input
                  id="exercicio-ano"
                  type="number"
                  min={2000}
                  max={2999}
                  value={novo.ano}
                  onChange={(ev) => setNovo({ ...novo, ano: Number(ev.target.value) })}
                  className={`${classeSelect} w-28`}
                />
              </div>
              <div className="grid gap-1.5">
                <Label
                  htmlFor="exercicio-base"
                  descricao="O exercício copiado, com todos os cadastros e a situação de cada Regra de Rateio; Nenhum (Vazio) começa sem cadastros."
                >
                  Com Base em
                </Label>
                <select
                  id="exercicio-base"
                  value={novo.baseadoEm ?? ""}
                  onChange={(ev) => setNovo({ ...novo, baseadoEm: ev.target.value ? Number(ev.target.value) : null })}
                  className={`${classeSelect} w-48`}
                >
                  {(itens ?? []).map((e) => (
                    <option key={e.ano} value={e.ano}>
                      {e.ano}
                    </option>
                  ))}
                  <option value="">Nenhum (Vazio)</option>
                </select>
              </div>
            </div>
          ) : null}
          {criar.isError ? <p className="text-sm text-red-700">{mensagemDeErro(criar.error, "Não foi possível criar o exercício.")}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-sm" onClick={() => setNovo(null)}>
              Cancelar
            </Button>
            <Button type="button" className={botaoPrimario} disabled={criar.isPending || !novo} onClick={() => novo && criar.mutate(novo)}>
              {criar.isPending ? "Criando…" : "Criar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {excluindo ? (
        <ConfirmacaoDialog
          titulo="Excluir Exercício"
          descricao="O exercício e todos os Cadastros Gerais dele (unidades, centros de custo, contas, Estrutura da DRE, Regras de Rateio, reclassificações, redistribuições e indicadores) saem. Não é possível desfazer."
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate(excluindo)}
          onFechar={() => setExcluindo(null)}
        >
          <p className="rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">Exercício {excluindo.ano}</p>
        </ConfirmacaoDialog>
      ) : null}
    </div>
  );
}
