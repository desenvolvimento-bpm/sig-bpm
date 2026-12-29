"use client";

import { useMemo, useState } from "react";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { BuscaNaLista, type OpcaoDaBusca } from "@/components/shared/BuscaNaLista";
import { CampoMesAno } from "@/components/shared/CampoMesAno";
import { ListaDeMarcar } from "@/components/shared/ListaDeMarcar";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { botaoPrimario, classeSelect, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { CentrosDeCustoDialog } from "@/app/contestacoes-de-gastos/components/CentrosDeCustoDialog";
import { lerNumero } from "@/app/cenarios-e-projecoes/components/EdicaoDialogs";
import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";
import {
  redistribuicoesService as servico,
  contaDoCentro,
  contaDoDepartamento,
  type ContaDaRedistribuicao,
  type DadosDaRedistribuicao,
  type EfeitoDaRedistribuicao,
  type FornecedorDaCombinacao,
  type OpcoesDaRedistribuicao,
  type Redistribuicao,
} from "@/app/cadastros-gerais/services/redistribuicoesService";
import { ContasDaDREDialog } from "./ContasDaDREDialog";
import { COLUNAS_DO_FORNECEDOR, FornecedoresDialog, moeda, TotalRealizado, type LinhaDoFornecedor } from "./FornecedoresDialog";
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`;
const chave = (f: string) => f.trim().toUpperCase();

/** O texto do efeito de gravar ou excluir: as competências reclassificadas e as apuradas que pedem reapurar. */
export function textoDoEfeito(e: EfeitoDaRedistribuicao) {
  const partes: string[] = [];
  if (e.reclassificadas.length) partes.push(`Reclassificadas: ${e.reclassificadas.join(", ")}.`);
  if (e.apuradasPorReapurar.length) partes.push(`Reapure ${e.apuradasPorReapurar.length > 1 ? "as competências" : "a competência"} ${e.apuradasPorReapurar.join(", ")} para valer.`);
  return partes.join(" ");
}

/** O registro que o modal edita (o do cadastro ou o da cópia de um cenário). */
export type RegistroDaRedistribuicao = Omit<Redistribuicao, "competencias" | "departamento">;

/**
 * De onde o modal lê e onde grava (20/11/2026: o cadastro, ou a cópia de um cenário analítico — as Redistribuições de Gastos das
 * Configurações): os fornecedores da combinação, a gravação e a exclusão (com o texto do efeito para o aviso), o que atualizar
 * depois e os textos do modal.
 */
export type ServicoDaRedistribuicao = {
  chave: readonly unknown[];
  /** Os fornecedores das contas, nos departamentos (11/12/2026: nenhum, um ou mais). */
  fornecedores: (departamentosIds: string[], linhasDREIds: string[]) => Promise<FornecedorDaCombinacao[]>;
  gravar: (id: string | null, d: DadosDaRedistribuicao) => Promise<string>;
  excluir: (id: string) => Promise<string>;
  aoConcluir: (queryClient: QueryClient) => void;
  /** O que o modal faz, no balão do título (28/12/2026, as descrições em balões). */
  descricao: string;
  /** O texto da confirmação da exclusão, com o nome da redistribuição. */
  descricaoDaExclusao: (nome: string) => string;
};

/** O cadastro (Cadastros Gerais / Redistribuições de Gastos): grava e reclassifica as competências ainda não apuradas. */
const DO_CADASTRO: ServicoDaRedistribuicao = {
  chave: ["cadastros", "redistribuicoes", "fornecedores"],
  fornecedores: servico.fornecedores,
  gravar: async (id, d) => textoDoEfeito(await servico.gravar(id, d)),
  excluir: async (id) => textoDoEfeito(await servico.excluir(id)),
  aoConcluir: (queryClient) => {
    queryClient.invalidateQueries({ queryKey: ["cadastros", "redistribuicoes"] });
    atualizarCompetencia(queryClient);
  },
  descricao:
    "Os movimentos dos fornecedores marcados, nas Contas da DRE (e nos departamentos marcados), valem divididos entre os centros de custo de Redistribuir Para, pelos percentuais, nas competências da vigência — cada centro na Conta da DRE escolhida para ele, uma do departamento e da atribuição do centro. Movimentos redistribuídos não podem ser contestados.",
  descricaoDaExclusao: (nome) =>
    `A redistribuição ${nome} sai do cadastro, e as competências ainda não apuradas da vigência voltam a ser classificadas sem ela. Já usada numa competência apurada ou fechada, ela não se exclui: encerre a vigência.`,
};
/** Uma Conta da DRE escolhida (11/12/2026): o departamento (o grupo da DRE), a atribuição e a descrição. */
type ContaEscolhida = { id: string; departamento: string | null; atribuicao: string | null; descricao: string };
/** As contas escolhidas (11/12/2026, pedido do Adão: numa tabela, como os fornecedores): Departamento, Atribuição, Conta da DRE e o X. */
const COLUNAS_DAS_CONTAS: Coluna<ContaEscolhida>[] = [
  { chave: "departamento", rotulo: "Departamento", valor: (c) => c.departamento },
  { chave: "atribuicao", rotulo: "Atribuição", valor: (c) => c.atribuicao },
  { chave: "conta", rotulo: "Conta da DRE", valor: (c) => c.descricao },
  { chave: "tirar", rotulo: "", semFiltro: true, classe: "w-10" },
];

/** Os fornecedores selecionados (11/12/2026): as colunas da lupa e, na edição, o X de tirar. */
const COLUNAS_DOS_SELECIONADOS: Coluna<LinhaDoFornecedor>[] = [...COLUNAS_DO_FORNECEDOR, { chave: "tirar", rotulo: "", semFiltro: true, classe: "w-10" }];

/** A atribuição da conta combina com a do centro: Direta com os Diretos, Indireta com os Indiretos. */
const atribuicaoCombina = (atribuicaoDaConta: string | null, atribuicaoDoCentro: string | null) => {
  const a = atribuicaoDaConta ?? "";
  if (atribuicaoDoCentro === "DIRETA") return /diret/i.test(a) && !/indiret/i.test(a);
  if (atribuicaoDoCentro === "INDIRETA") return /indiret/i.test(a);
  return false;
};

/**
 * A conta sugerida para um centro de Redistribuir Para (23/11/2026): a atual, se for do departamento dele; senão, a primeira Conta da
 * DRE da redistribuição que for do departamento; senão, a equivalente no departamento (a mesma descrição — a da mesma atribuição ou a
 * que combina com a do centro). Sem nenhuma, vazia (o usuário escolhe).
 */
function contaSugerida(doCentro: ContaDaRedistribuicao[], atribuicaoDoCentro: string | null, origens: ContaDaRedistribuicao[], atual: string) {
  if (doCentro.some((l) => l.id === atual)) return atual;
  const propria = origens.find((o) => doCentro.some((l) => l.id === o.id));
  if (propria) return propria.id;
  for (const o of origens) {
    const mesmas = doCentro.filter((l) => l.descricao.trim().toUpperCase() === o.descricao.trim().toUpperCase());
    const escolhida = mesmas.find((l) => l.atribuicao === o.atribuicao) ?? mesmas.find((l) => atribuicaoCombina(l.atribuicao, atribuicaoDoCentro)) ?? mesmas[0];
    if (escolhida) return escolhida.id;
  }
  return "";
}

/** O percentual ao sair do campo: com duas casas (até quatro, se digitadas). */
const percentualNoCampo = (texto: string) => {
  const v = lerNumero(texto);
  return typeof v === "number" ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : texto;
};

/**
 * O modal Redistribuição de Gastos (13/11/2026, pedido do Adão): o Nome (25/11/2026, o primeiro campo), o Departamento da DRE (11/12/2026: um
 * ou mais, na lista com caixas; nenhum = Todos), a Unidade (também com caixas; nenhuma = Todas; só filtra as contas) e as Contas da DRE (20/11/2026: uma ou mais, pela busca ou pela lupa, listadas abaixo do campo), os
 * fornecedores com movimentos em qualquer das contas (de competências fechadas ou abertas; a tabela com os filtros nos rótulos
 * e a caixa de cada um e a de todos), os centros de Redistribuir Para (pela busca ou pela lupa, como no modal Contestar) com a Conta
 * da DRE de cada um (23/11/2026, pedido do Adão: uma conta do departamento e da atribuição do centro, sugerida ao escolher o centro) e o percentual
 * (somando 100%), e a vigência.
 *
 * 11/12/2026 (pedido do Adão): as Contas da DRE escolhidas numa tabela (Departamento, Atribuição, Conta da DRE e o X); os Fornecedores como as Contas da DRE — a busca e a lupa (FornecedoresDialog: todos os da
 * combinação, com os filtros nos rótulos e o Total Realizado) incluem; o modal mostra só os selecionados, numa tabela com os
 * filtros nos rótulos, o Total Realizado e o X de cada um. O Percentual até a borda
 * direita (o X de cada centro ao lado da lupa) e a Soma na linha da caixa Ativa, à direita.
 */
export function RedistribuicaoDialog({
  registro,
  opcoes,
  pode,
  onFechar,
  fonte = DO_CADASTRO,
}: {
  registro: RegistroDaRedistribuicao | null;
  opcoes: OpcoesDaRedistribuicao;
  pode: boolean;
  onFechar: () => void;
  fonte?: ServicoDaRedistribuicao;
}) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(registro?.nome ?? "");
  // Os departamentos e as unidades (11/12/2026, pedido do Adão: as listas com caixas; nenhum marcado = Todos / Todas).
  const [departamentosIds, setDepartamentosIds] = useState<string[]>(registro?.departamentosIds ?? []);
  const [linhasDREIds, setLinhasDREIds] = useState<string[]>(registro?.linhasDREIds ?? []);
  const [unidades, setUnidades] = useState<string[]>([]);
  // A busca da conta volta vazia a cada conta incluída (a chave remonta o campo).
  const [buscaDaConta, setBuscaDaConta] = useState(0);
  const [consulta, setConsulta] = useState<{ tipo: "contas" } | { tipo: "fornecedores" } | { tipo: "centros"; linha: number } | null>(null);
  // A busca do fornecedor também volta vazia a cada um incluído.
  const [buscaDoFornecedor, setBuscaDoFornecedor] = useState(0);
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set((registro?.fornecedores ?? []).map(chave)));
  const [destinos, setDestinos] = useState<Array<{ centroCustoId: string; linhaDREId: string; texto: string }>>(() =>
    registro
      ? registro.destinos.map((d) => ({ centroCustoId: d.centroCustoId, linhaDREId: d.linhaDREId ?? "", texto: d.percentual.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 }) }))
      : [{ centroCustoId: "", linhaDREId: "", texto: "" }],
  );
  // A vigência por mês, em MM/AAAA, com o calendário só de anos e meses (25/11/2026, pedido do Adão): "AAAA-MM" (vazio sem mês).
  const [mesDoInicio, setInicio] = useState((registro?.vigenciaInicio ?? "").slice(0, 7));
  const [mesDoFim, setFim] = useState((registro?.vigenciaFim ?? "").slice(0, 7));
  const [descricao, setDescricao] = useState(registro?.descricao ?? "");
  const [ativo, setAtivo] = useState(registro?.ativo ?? true);
  const [excluindo, setExcluindo] = useState(false);

  // As contas da DRE dos departamentos marcados (nenhum: todas) e das unidades (nenhuma: todas), fora as já escolhidas.
  const contasDosDepartamentos = (ids: string[]) => (ids.length ? new Set(opcoes.departamentos.filter((d) => ids.includes(d.id)).flatMap((d) => d.linhas)) : null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sai dos departamentos marcados e das opções.
  const doDepartamento = useMemo(() => contasDosDepartamentos(departamentosIds), [departamentosIds, opcoes]);
  const codigosDasUnidades = useMemo(() => unidades.map(Number), [unidades]);
  const escolhidas = useMemo(() => new Set(linhasDREIds), [linhasDREIds]);
  const contas = useMemo(
    () =>
      opcoes.linhas
        .filter((l) => (!doDepartamento || doDepartamento.has(l.id)) && (!codigosDasUnidades.length || l.unidades.some((u) => codigosDasUnidades.includes(u))) && !escolhidas.has(l.id))
        .map((l): OpcaoDaBusca => ({ id: l.id, codigo: "", nome: l.rotulo, detalhe: l.codigo })),
    [doDepartamento, codigosDasUnidades, escolhidas, opcoes],
  );
  // As opções das listas com caixas do Departamento da DRE e da Unidade.
  const departamentosDasOpcoes = useMemo(() => opcoes.departamentos.map((d) => ({ valor: d.id, rotulo: d.nome })), [opcoes]);
  const unidadesDasOpcoes = useMemo(() => opcoes.unidades.map((u) => ({ valor: String(u.codigo), rotulo: u.nome })), [opcoes]);
  // As escolhidas, na ordem; a que saiu da Estrutura da DRE (inativa) aparece com o que foi gravado.
  const contasEscolhidas = useMemo(
    () =>
      linhasDREIds.map((id): ContaEscolhida => {
        const l = opcoes.linhas.find((x) => x.id === id);
        const gravada = registro?.contas[registro.linhasDREIds.indexOf(id)];
        return { id, departamento: l?.grupo ?? gravada?.grupo ?? null, atribuicao: l?.atribuicao ?? gravada?.atribuicao ?? null, descricao: l?.descricao ?? gravada?.descricao ?? "Conta inativa" };
      }),
    [linhasDREIds, opcoes, registro],
  );
  const tabelaDasContas = useTabelaFiltravel(contasEscolhidas, COLUNAS_DAS_CONTAS);
  const incluirConta = (id: string) => {
    setLinhasDREIds((xs) => (xs.includes(id) ? xs : [...xs, id]));
    setBuscaDaConta((n) => n + 1);
  };
  const centros = useMemo(() => opcoes.centros.map((c): OpcaoDaBusca => ({ id: c.id, codigo: c.codigo, nome: c.nome, detalhe: c.detalhe })), [opcoes]);
  // As Contas da DRE de cada centro (23/11/2026): as do departamento dele.
  const contasDoCentro = useMemo(() => {
    const porCentro = new Map<string, ContaDaRedistribuicao[]>();
    for (const c of opcoes.centros) porCentro.set(c.id, opcoes.linhas.filter((l) => contaDoCentro(l, c)));
    return (centroCustoId: string) => porCentro.get(centroCustoId) ?? [];
  }, [opcoes]);
  // Ao escolher o centro, a conta sugerida (a de origem do departamento dele, ou a equivalente).
  const escolherCentro = (i: number, id: string) => {
    const centro = opcoes.centros.find((c) => c.id === id);
    const origens = linhasDREIds.flatMap((x) => opcoes.linhas.filter((l) => l.id === x));
    setDestinos((xs) => xs.map((x, j) => (j === i ? { ...x, centroCustoId: id, linhaDREId: centro ? contaSugerida(contasDoCentro(id), centro.atribuicao, origens, x.linhaDREId) : "" } : x)));
  };

  // Os fornecedores com movimentos em qualquer das contas; numa edição, também os marcados que hoje não têm movimentos.
  const fornecedores = useQuery({
    queryKey: [...fonte.chave, [...departamentosIds].sort().join(","), [...linhasDREIds].sort().join(",")],
    queryFn: () => fonte.fornecedores(departamentosIds, linhasDREIds),
    enabled: linhasDREIds.length > 0,
  });
  const linhas = useMemo<LinhaDoFornecedor[] | undefined>(() => {
    if (!fornecedores.data) return undefined;
    const lista: LinhaDoFornecedor[] = fornecedores.data.map((f) => ({ ...f, marcado: marcados.has(chave(f.fornecedor)) }));
    const presentes = new Set(lista.map((f) => chave(f.fornecedor)));
    for (const f of registro?.fornecedores ?? []) {
      if (!presentes.has(chave(f)) && marcados.has(chave(f))) lista.push({ fornecedor: f, movimentos: 0, valor: 0, competencias: "", marcado: true });
    }
    return lista;
  }, [fornecedores.data, marcados, registro]);
  const nomes = new Map((linhas ?? []).map((f) => [chave(f.fornecedor), f.fornecedor]));
  // Os selecionados (11/12/2026): só eles aparecem no modal, na tabela com os filtros e o X de cada um.
  const marcadosNaLista = useMemo(() => (linhas ?? []).filter((f) => f.marcado), [linhas]);
  const tabela = useTabelaFiltravel(marcadosNaLista, COLUNAS_DOS_SELECIONADOS);
  // A busca oferece os que ainda não foram selecionados, com o valor e os movimentos.
  const naoSelecionados = useMemo(
    () =>
      (linhas ?? [])
        .filter((f) => !f.marcado)
        .map((f): OpcaoDaBusca => ({ id: f.fornecedor, codigo: "", nome: f.fornecedor, detalhe: `R$ ${moeda(f.valor)} · ${f.movimentos.toLocaleString("pt-BR")} ${plural(f.movimentos, "movimento", "movimentos")}` })),
    [linhas],
  );
  const incluirFornecedores = (fs: string[]) => {
    setMarcados((atual) => new Set([...atual, ...fs.map(chave)]));
    setBuscaDoFornecedor((n) => n + 1);
  };
  const tirarFornecedor = (f: string) =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      novo.delete(chave(f));
      return novo;
    });

  // Os destinos: os percentuais lidos e a soma.
  const lidos = destinos.map((d) => ({ ...d, valor: lerNumero(d.texto) }));
  const soma = lidos.reduce((s, d) => s + (typeof d.valor === "number" ? d.valor : 0), 0);
  const somaCerta = Math.abs(soma - 100) <= 0.005;
  const percentualInvalido = lidos.some((d) => d.valor === undefined || (typeof d.valor === "number" && (d.valor <= 0 || d.valor > 100)));
  const centrosRepetidos = new Set(lidos.filter((d) => d.centroCustoId).map((d) => d.centroCustoId)).size !== lidos.filter((d) => d.centroCustoId).length;
  // A conta de cada centro (23/11/2026): uma do departamento e da atribuição dele; o centro sem departamento da DRE não recebe
  // redistribuições.
  const contaCerta = (d: { centroCustoId: string; linhaDREId: string }) => contasDoCentro(d.centroCustoId).some((l) => l.id === d.linhaDREId);
  const centroSemDepartamento = lidos.some((d) => d.centroCustoId && contasDoCentro(d.centroCustoId).length === 0);
  const semConta = lidos.some((d) => d.centroCustoId && contasDoCentro(d.centroCustoId).length > 0 && !contaCerta(d));
  const destinosCompletos = lidos.length > 0 && lidos.every((d) => d.centroCustoId && contaCerta(d) && typeof d.valor === "number");
  const vigenciaCerta = !!mesDoInicio && (!mesDoFim || mesDoFim >= mesDoInicio);
  const pronto = pode && !!nome.trim() && linhasDREIds.length > 0 && marcadosNaLista.length > 0 && destinosCompletos && !percentualInvalido && !centrosRepetidos && somaCerta && vigenciaCerta;

  const concluir = (msg: string, efeito: string) => {
    fonte.aoConcluir(queryClient);
    toast.success([msg, efeito].filter(Boolean).join(" "));
    onFechar();
  };
  const gravar = useMutation({
    mutationFn: () =>
      fonte.gravar(registro?.id ?? null, {
        nome: nome.trim(),
        departamentosIds,
        linhasDREIds,
        fornecedores: marcadosNaLista.map((f) => nomes.get(chave(f.fornecedor)) ?? f.fornecedor),
        destinos: lidos.map((d) => ({ centroCustoId: d.centroCustoId, linhaDREId: d.linhaDREId, percentual: d.valor as number })),
        vigenciaInicio: mesDoInicio,
        vigenciaFim: mesDoFim || null,
        descricao: descricao.trim() || null,
        ativo,
      }),
    onSuccess: (e) => concluir(registro ? "Redistribuição gravada." : "Redistribuição criada.", e),
  });
  const apagar = useMutation({ mutationFn: () => fonte.excluir(registro!.id), onSuccess: (e) => concluir("Redistribuição excluída.", e) });
  const erro = gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar.") : apagar.isError ? mensagemDeErro(apagar.error, "Não foi possível excluir.") : null;

  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle descricao={fonte.descricao}>Redistribuição de Gastos</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="rd-nome">Nome</Label>
            <Input
              id="rd-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={120}
              disabled={!pode}
              autoFocus={!registro}
              placeholder="Como a redistribuição aparece na tabela"
              className="rounded-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rd-departamento" descricao="Um ou mais departamentos; nenhum marcado vale para Todos. As contas escolhidas ficam só se forem de algum deles.">
              Departamento da DRE
            </Label>
            <ListaDeMarcar
              id="rd-departamento"
              opcoes={departamentosDasOpcoes}
              marcados={departamentosIds}
              todos="Todos"
              disabled={!pode}
              onMudar={(novos) => {
                setDepartamentosIds(novos);
                // As contas escolhidas ficam só se forem de algum dos departamentos marcados.
                const dosNovos = contasDosDepartamentos(novos);
                if (dosNovos) setLinhasDREIds((xs) => xs.filter((x) => dosNovos.has(x)));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rd-unidade" descricao="Uma ou mais unidades; nenhuma marcada vale para Todas. A Unidade só filtra as contas oferecidas.">
              Unidade
            </Label>
            <ListaDeMarcar id="rd-unidade" opcoes={unidadesDasOpcoes} marcados={unidades} todos="Todas" disabled={!pode} onMudar={setUnidades} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label
              htmlFor="rd-conta"
              descricao="Uma ou mais contas, pela busca ou pela lupa, que marca várias de uma vez; cada uma entra na tabela do campo, e o X a tira."
            >
              Conta da DRE
            </Label>
            {pode ? (
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <BuscaNaLista
                    key={buscaDaConta}
                    id="rd-conta"
                    opcoes={contas}
                    valor={null}
                    onEscolher={(o) => (o ? incluirConta(o.id) : undefined)}
                    placeholder="Digite parte do nome ou do código da conta para incluí-la"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0 rounded-sm"
                  onClick={() => setConsulta({ tipo: "contas" })}
                  aria-label="Ver todas as contas da DRE e incluir uma ou mais"
                  title="Ver todas as contas da DRE e incluir uma ou mais"
                >
                  <Search className="size-4" />
                </Button>
              </div>
            ) : null}
            {contasEscolhidas.length ? (
              // As contas escolhidas numa tabela, como os fornecedores (11/12/2026): Departamento, Atribuição, Conta da DRE e o X.
              <div className="max-h-60 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
                <table className="tabela-sig w-full border-collapse text-xs">
                  {tabelaDasContas.cabecalho}
                  <tbody>
                    {tabelaDasContas.visiveis.length === 0 ? (
                      <SemResultado colunas={COLUNAS_DAS_CONTAS.length} onLimpar={tabelaDasContas.limpar} />
                    ) : (
                      tabelaDasContas.visiveis.map((c) => (
                        <tr key={c.id} className="border-b border-gray-100 align-top">
                          <td className="px-3 py-1.5 text-gray-700">{c.departamento ?? <span className="text-gray-400">—</span>}</td>
                          <td className="px-3 py-1.5 text-gray-700">{c.atribuicao ?? <span className="text-gray-400">—</span>}</td>
                          <td className="px-3 py-1.5 text-gray-900">{c.descricao}</td>
                          <td className="w-10 px-3 py-1">
                            {pode ? (
                              <button
                                type="button"
                                data-altera
                                aria-label={`Tirar a conta ${c.descricao}`}
                                title="Tirar a conta"
                                onClick={() => setLinhasDREIds((xs) => xs.filter((x) => x !== c.id))}
                                className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900"
                              >
                                <X className="size-4" />
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : !pode ? (
              <Input id="rd-conta" value="" disabled className="rounded-sm" />
            ) : null}
          </div>
        </div>

        {/* Os fornecedores da combinação: a busca e a lupa incluem; só os selecionados aparecem, com o X de cada um. */}
        <section className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Label
              htmlFor="rd-fornecedor"
              descricao="Os fornecedores com movimentos nas Contas da DRE escolhidas, pela busca ou pela lupa. A regra guarda só os selecionados: um fornecedor que aparecer depois entra só se for incluído."
            >
              Fornecedores
            </Label>
            {linhas?.length ? (
              <span className="text-xs text-gray-600">
                {marcadosNaLista.length} de {linhas.length} {plural(linhas.length, "fornecedor selecionado", "fornecedores selecionados")}
              </span>
            ) : null}
          </div>
          {!linhasDREIds.length ? (
            <p className="rounded-sm border border-dashed border-gray-300 px-3 py-4 text-sm text-gray-500">Escolha ao menos uma Conta da DRE para ver os fornecedores com movimentos nelas.</p>
          ) : fornecedores.isPending ? (
            <div className="h-20 animate-pulse rounded-sm bg-gray-100" />
          ) : fornecedores.isError ? (
            <Erro erro={mensagemDeErro(fornecedores.error, "Erro ao carregar os fornecedores.")} />
          ) : !linhas?.length ? (
            <p className="rounded-sm border border-dashed border-gray-300 px-3 py-4 text-sm text-gray-500">Nenhum fornecedor com movimentos nesta combinação de departamento e contas.</p>
          ) : (
            <>
              {pode ? (
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <BuscaNaLista
                      key={buscaDoFornecedor}
                      id="rd-fornecedor"
                      opcoes={naoSelecionados}
                      valor={null}
                      onEscolher={(o) => (o ? incluirFornecedores([o.id]) : undefined)}
                      placeholder="Digite parte do nome do fornecedor para incluí-lo"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="shrink-0 rounded-sm"
                    onClick={() => setConsulta({ tipo: "fornecedores" })}
                    aria-label="Ver todos os fornecedores e incluir um ou mais"
                    title="Ver todos os fornecedores e incluir um ou mais"
                  >
                    <Search className="size-4" />
                  </Button>
                </div>
              ) : null}
              {marcadosNaLista.length ? (
                <div className="max-h-72 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
                  <table className="tabela-sig w-full border-collapse text-xs">
                    {tabela.cabecalho}
                    <tbody>
                      {tabela.visiveis.length === 0 ? (
                        <SemResultado colunas={COLUNAS_DOS_SELECIONADOS.length} onLimpar={tabela.limpar} />
                      ) : (
                        tabela.visiveis.map((f) => (
                          <tr key={f.fornecedor} className="border-b border-gray-100 align-top">
                            <td className="px-3 py-1.5 text-gray-900">{f.fornecedor}</td>
                            <td className="px-3 py-1.5 text-right text-gray-700">{f.movimentos.toLocaleString("pt-BR")}</td>
                            <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{moeda(f.valor)}</td>
                            <td className="px-3 py-1.5 text-gray-700">{f.competencias || "—"}</td>
                            <td className="w-10 px-3 py-1">
                              {pode ? (
                                <button
                                  type="button"
                                  data-altera
                                  aria-label={`Tirar o fornecedor ${f.fornecedor}`}
                                  title="Tirar o fornecedor"
                                  onClick={() => tirarFornecedor(f.fornecedor)}
                                  className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900"
                                >
                                  <X className="size-4" />
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <TotalRealizado linhas={tabela.filtradas} de={marcadosNaLista.length} depois={1} />
                  </table>
                </div>
              ) : (
                <p className="rounded-sm border border-dashed border-gray-300 px-3 py-4 text-sm text-gray-500">
                  Nenhum fornecedor selecionado: digite o nome no campo ou use a lupa para incluir um ou mais.
                </p>
              )}
            </>
          )}
        </section>

        {/* Redistribuir Para: os centros, a conta da DRE de cada um e os percentuais. */}
        <section className="space-y-2">
          <h3
            data-balao="Os centros de custo que recebem os movimentos, cada um com a Conta da DRE e o percentual. Os percentuais somam 100%: a Soma, ao lado da caixa Ativa, mostra o total."
            className="cursor-help text-sm font-bold text-gray-900"
          >
            Redistribuir Para
          </h3>
          <div className="space-y-2">
            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7rem] gap-2 text-xs font-medium text-gray-600 sm:grid">
              <span>Centro de Custo</span>
              <span
                data-balao="Uma conta do departamento e da atribuição do centro: o centro Direto não recebe as contas indiretas, e o Indireto, as diretas. Ao escolher o centro, o SIG sugere a conta."
                className="cursor-help"
              >
                Conta da DRE
              </span>
              <span>Percentual</span>
            </div>
            {destinos.map((d, i) => {
              const doCentro = contasDoCentro(d.centroCustoId);
              const contaGravada = registro?.destinos.find((x) => x.centroCustoId === d.centroCustoId && x.linhaDREId === d.linhaDREId)?.conta ?? null;
              const contaInvalida = !!d.centroCustoId && !doCentro.some((l) => l.id === d.linhaDREId);
              return (
                <div key={i} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7rem]">
                  {pode ? (
                    <div className="flex gap-2">
                      <div className="min-w-0 flex-1">
                        <BuscaNaLista
                          id={`rd-centro-${i}`}
                          opcoes={centros}
                          valor={centros.find((c) => c.id === d.centroCustoId) ?? null}
                          onEscolher={(o) => escolherCentro(i, o?.id ?? "")}
                          placeholder="Código ou nome do centro de custo"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="shrink-0 rounded-sm"
                        onClick={() => setConsulta({ tipo: "centros", linha: i })}
                        aria-label="Ver todos os centros de custo e escolher um"
                        title="Ver todos os centros de custo e escolher um"
                      >
                        <Search className="size-4" />
                      </Button>
                      {/* O X de tirar o centro ao lado da lupa (11/12/2026): o Percentual vai até a borda direita do modal. */}
                      <button
                        type="button"
                        data-altera
                        aria-label="Tirar o centro"
                        title="Tirar o centro"
                        disabled={destinos.length === 1}
                        onClick={() => setDestinos((xs) => xs.filter((_, j) => j !== i))}
                        className="shrink-0 rounded-sm p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-30"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  ) : (
                    <Input value={(() => { const c = centros.find((x) => x.id === d.centroCustoId); return c ? `${c.codigo} — ${c.nome}` : ""; })()} disabled className="rounded-sm" />
                  )}
                  {pode ? (
                    <select
                      aria-label={`Conta da DRE do centro ${i + 1}`}
                      title={doCentro.find((l) => l.id === d.linhaDREId)?.rotulo ?? "A Conta da DRE do centro: uma do departamento dele"}
                      value={doCentro.some((l) => l.id === d.linhaDREId) ? d.linhaDREId : ""}
                      disabled={!d.centroCustoId || doCentro.length === 0}
                      onChange={(e) => setDestinos((xs) => xs.map((x, j) => (j === i ? { ...x, linhaDREId: e.target.value } : x)))}
                      className={`${classeSelect} ${contaInvalida ? "border-red-400" : ""}`}
                    >
                      <option value="">{!d.centroCustoId ? "Escolha o centro" : doCentro.length === 0 ? (opcoes.centros.some((c) => c.id === d.centroCustoId && opcoes.linhas.some((l) => contaDoDepartamento(l, c))) ? "Sem contas da atribuição do centro" : "Centro sem departamento da DRE") : "Escolha a conta"}</option>
                      {doCentro.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.rotulo}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input value={doCentro.find((l) => l.id === d.linhaDREId)?.rotulo ?? contaGravada ?? ""} title={doCentro.find((l) => l.id === d.linhaDREId)?.rotulo ?? contaGravada ?? ""} disabled className="rounded-sm" />
                  )}
                  <div className="relative">
                    <Input
                      aria-label={`Percentual do centro ${i + 1}`}
                      value={d.texto}
                      inputMode="decimal"
                      disabled={!pode}
                      onChange={(e) => setDestinos((xs) => xs.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
                      onBlur={() => setDestinos((xs) => xs.map((x, j) => (j === i ? { ...x, texto: percentualNoCampo(x.texto) } : x)))}
                      className={`rounded-sm pr-7 ${lidos[i].valor === undefined || (typeof lidos[i].valor === "number" && (lidos[i].valor! <= 0 || lidos[i].valor! > 100)) ? "border-red-400" : ""}`}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-gray-500">%</span>
                  </div>
                </div>
              );
            })}
          </div>
          {pode ? (
            <Button type="button" variant="outline" size="sm" data-altera className="rounded-sm" onClick={() => setDestinos((xs) => [...xs, { centroCustoId: "", linhaDREId: "", texto: "" }])}>
              <Plus className="size-4" />
              Adicionar Centro
            </Button>
          ) : null}
          {percentualInvalido ? <p className="text-xs text-red-700">Cada percentual precisa ser maior que 0% e no máximo 100%.</p> : null}
          {centrosRepetidos ? <p className="text-xs text-red-700">Um centro de custo aparece mais de uma vez.</p> : null}
          {centroSemDepartamento ? <p className="text-xs text-red-700">Um centro sem contas do seu departamento e da sua atribuição (estoque, investimento…) não recebe redistribuições: escolha outro.</p> : null}
          {semConta && pode ? <p className="text-xs text-red-700">Escolha a Conta da DRE de cada centro: uma conta do departamento e da atribuição dele.</p> : null}
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rd-inicio" descricao="O mês (MM/AAAA) em que a redistribuição começa a valer: digite o mês ou escolha no calendário. Vale do primeiro ao último dia de cada mês.">
              Vigência: Início
            </Label>
            <CampoMesAno id="rd-inicio" valor={mesDoInicio} onChange={setInicio} disabled={!pode} title="A redistribuição vale a partir deste mês (MM/AAAA)" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rd-fim" descricao="O último mês (MM/AAAA) em que a redistribuição vale, inteiro; em branco, ela não tem fim.">
              Vigência: Fim (Opcional)
            </Label>
            <CampoMesAno
              id="rd-fim"
              valor={mesDoFim}
              onChange={setFim}
              disabled={!pode}
              title="A redistribuição vale até este mês (MM/AAAA), inteiro; vazio, sem fim"
              invalido={!!mesDoFim && !!mesDoInicio && mesDoFim < mesDoInicio}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="rd-descricao">Descrição (Opcional)</Label>
            <Input id="rd-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={500} disabled={!pode} className="rounded-sm" />
          </div>
          <label className="flex h-9 items-center gap-2 text-sm text-gray-900">
            <input type="checkbox" checked={ativo} disabled={!pode} onChange={(e) => setAtivo(e.target.checked)} className="size-4 accent-black" />
            Ativa
          </label>
          {/* A Soma dos percentuais de Redistribuir Para, na linha da caixa Ativa, à direita (11/12/2026). */}
          <span className={`flex h-9 items-center justify-end text-sm font-bold ${somaCerta ? "text-gray-900" : "text-red-700"}`}>Soma: {pct(soma)}</span>
        </div>

        <Erro erro={erro} />
        {pode ? (
          <DialogFooter>
            {registro ? (
              <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50 sm:mr-auto" onClick={() => setExcluindo(true)}>
                <Trash2 className="size-4" />
                Excluir
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="button" className={botaoPrimario} disabled={!pronto || gravar.isPending} onClick={() => gravar.mutate()}>
              {gravar.isPending ? "Gravando…" : "Gravar"}
            </Button>
          </DialogFooter>
        ) : null}
        {excluindo && registro ? (
          <ConfirmacaoDialog
            titulo="Excluir a Redistribuição"
            descricao={fonte.descricaoDaExclusao(registro.nome)}
            pendente={apagar.isPending}
            onConfirmar={() => apagar.mutate(undefined, { onSettled: () => setExcluindo(false) })}
            onFechar={() => setExcluindo(false)}
          />
        ) : null}
        {consulta?.tipo === "contas" ? (
          <ContasDaDREDialog
            contas={opcoes.linhas}
            unidades={opcoes.unidades}
            doDepartamento={doDepartamento}
            nomesDosDepartamentos={opcoes.departamentos.filter((d) => departamentosIds.includes(d.id)).map((d) => d.nome)}
            unidadesMarcadas={codigosDasUnidades}
            escolhidas={escolhidas}
            onEscolher={(marcadas) => {
              for (const c of marcadas) incluirConta(c.id);
              setConsulta(null);
            }}
            onFechar={() => setConsulta(null)}
          />
        ) : null}
        {consulta?.tipo === "fornecedores" && linhas ? (
          <FornecedoresDialog
            linhas={linhas}
            onIncluir={(fs) => {
              incluirFornecedores(fs);
              setConsulta(null);
            }}
            onFechar={() => setConsulta(null)}
          />
        ) : null}
        {consulta?.tipo === "centros" ? (
          <CentrosDeCustoDialog
            centros={opcoes.centros}
            descricao="Clique num centro para escolhê-lo nesta linha de Redistribuir Para. São os centros de custo ativos, com o departamento, o grupo, a atribuição e o rateio."
            onEscolher={(c) => {
              escolherCentro(consulta.linha, c.id);
              setConsulta(null);
            }}
            onFechar={() => setConsulta(null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
