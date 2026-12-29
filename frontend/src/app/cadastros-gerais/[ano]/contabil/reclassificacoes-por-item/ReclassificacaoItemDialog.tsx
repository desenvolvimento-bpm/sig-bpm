"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { BuscaNaLista, type OpcaoDaBusca } from "@/components/shared/BuscaNaLista";
import { CampoMesAno } from "@/components/shared/CampoMesAno";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { botaoPrimario, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { ContasDaDREDialog } from "@/app/cadastros-gerais/[ano]/controladoria/redistribuicoes-de-gastos/ContasDaDREDialog";
import { textoDoEfeito } from "@/app/cadastros-gerais/[ano]/controladoria/redistribuicoes-de-gastos/RedistribuicaoDialog";
import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";
import {
  reclassificacoesItemService as servico,
  type ContaDaReclassificacaoItemNoModal,
  type OpcoesDaReclassificacaoItem,
  type ReclassificacaoItem,
} from "@/app/cadastros-gerais/services/reclassificacoesItemService";
import { COLUNAS_DO_PRODUTO, moeda, ProdutosDialog, TotalDosProdutos, type LinhaDoProduto } from "./ProdutosDialog";

/** Uma Conta da DRE de origem escolhida: o grupo, a atribuição e a descrição. */
type ContaEscolhida = { id: string; grupo: string | null; atribuicao: string | null; descricao: string };
const COLUNAS_DAS_CONTAS: Coluna<ContaEscolhida>[] = [
  { chave: "grupo", rotulo: "Grupo", valor: (c) => c.grupo },
  { chave: "atribuicao", rotulo: "Atribuição", valor: (c) => c.atribuicao },
  { chave: "conta", rotulo: "Conta da DRE", valor: (c) => c.descricao },
  { chave: "tirar", rotulo: "", semFiltro: true, classe: "w-10" },
];
/** Os produtos selecionados: as colunas da lupa e, na edição, o X de tirar. */
const COLUNAS_DOS_SELECIONADOS: Coluna<LinhaDoProduto>[] = [...COLUNAS_DO_PRODUTO, { chave: "tirar", rotulo: "", semFiltro: true, classe: "w-10" }];

/** As contas combinam: o mesmo grupo e a mesma atribuição (os totais deles não mudam). */
const combinam = (a: { grupoSigla: string; atribuicao: string | null }, b: { grupoSigla: string; atribuicao: string | null }) =>
  a.grupoSigla === b.grupoSigla && (a.atribuicao ?? "") === (b.atribuicao ?? "");
const rotuloDoGrupo = (l: { grupo: string; atribuicao: string | null }) => [l.grupo, l.atribuicao].filter(Boolean).join(" · ");

/**
 * O modal Reclassificação por Item (12/12/2026, pedido do Adão): o Nome, as Contas da DRE de origem (pela busca ou pela lupa, listadas
 * numa tabela), a Conta da DRE de destino (uma só, do mesmo grupo e da mesma atribuição das de origem e nas unidades delas), os Produtos
 * (pela busca ou pela lupa, com os itens das requisições e das notas fiscais nas contas de origem; o modal mostra só os selecionados,
 * com o X de cada um), a vigência, o Motivo e a caixa Ativa.
 */
export function ReclassificacaoItemDialog({
  registro,
  opcoes,
  pode,
  onFechar,
}: {
  registro: ReclassificacaoItem | null;
  opcoes: OpcoesDaReclassificacaoItem;
  pode: boolean;
  onFechar: () => void;
}) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(registro?.nome ?? "");
  const [linhasDREIds, setLinhasDREIds] = useState<string[]>(registro?.linhasDREIds ?? []);
  const [destinoId, setDestinoId] = useState(registro?.linhaDREDestinoId ?? "");
  // A busca da conta e a do produto voltam vazias a cada inclusão (a chave remonta o campo).
  const [buscaDaConta, setBuscaDaConta] = useState(0);
  const [buscaDoProduto, setBuscaDoProduto] = useState(0);
  const [consulta, setConsulta] = useState<"contas" | "produtos" | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set((registro?.produtos ?? []).map((p) => p.codigo)));
  const [mesDoInicio, setInicio] = useState((registro?.vigenciaInicio ?? "").slice(0, 7));
  const [mesDoFim, setFim] = useState((registro?.vigenciaFim ?? "").slice(0, 7));
  const [motivo, setMotivo] = useState(registro?.motivo ?? "");
  const [ativo, setAtivo] = useState(registro?.ativo ?? true);
  const [excluindo, setExcluindo] = useState(false);

  const porId = useMemo(() => new Map(opcoes.linhas.map((l) => [l.id, l])), [opcoes]);
  const origens = useMemo(() => linhasDREIds.flatMap((id) => (porId.has(id) ? [porId.get(id)!] : [])), [linhasDREIds, porId]);
  const destino = porId.get(destinoId) ?? null;
  // A referência do grupo e da atribuição: a primeira conta de origem; sem ela, a de destino.
  const referencia: ContaDaReclassificacaoItemNoModal | null = origens[0] ?? destino;
  const escolhidas = useMemo(() => new Set(linhasDREIds), [linhasDREIds]);
  // As contas de origem que se podem incluir: as do grupo e da atribuição da referência, fora a de destino e as já escolhidas.
  const permitidasNaOrigem = useMemo(
    () => (referencia ? new Set(opcoes.linhas.filter((l) => combinam(l, referencia) && l.id !== destinoId).map((l) => l.id)) : null),
    [opcoes, referencia, destinoId],
  );
  const contas = useMemo(
    () =>
      opcoes.linhas
        .filter((l) => (!permitidasNaOrigem || permitidasNaOrigem.has(l.id)) && !escolhidas.has(l.id) && l.id !== destinoId)
        .map((l): OpcaoDaBusca => ({ id: l.id, codigo: "", nome: l.rotulo, detalhe: l.codigo })),
    [opcoes, permitidasNaOrigem, escolhidas, destinoId],
  );
  // A Conta da DRE de destino: do grupo e da atribuição das de origem, fora delas, e em todas as unidades delas.
  const unidadesDasOrigens = useMemo(() => [...new Set(origens.flatMap((o) => o.unidades))], [origens]);
  const destinos = useMemo(
    () =>
      opcoes.linhas
        .filter((l) => !escolhidas.has(l.id) && (!origens.length || (combinam(l, origens[0]) && unidadesDasOrigens.every((u) => l.unidades.includes(u)))))
        .map((l): OpcaoDaBusca => ({ id: l.id, codigo: "", nome: l.rotulo, detalhe: l.codigo })),
    [opcoes, escolhidas, origens, unidadesDasOrigens],
  );
  const destinoNaLista = destinos.find((o) => o.id === destinoId) ?? null;
  const destinoInvalido = !!destinoId && !destinoNaLista;

  const contasEscolhidas = useMemo(
    () =>
      linhasDREIds.map((id): ContaEscolhida => {
        const l = porId.get(id);
        const gravada = registro?.contas[registro.linhasDREIds.indexOf(id)];
        return { id, grupo: l?.grupo ?? gravada?.grupo ?? null, atribuicao: l?.atribuicao ?? gravada?.atribuicao ?? null, descricao: l?.descricao ?? gravada?.descricao ?? "Conta inativa" };
      }),
    [linhasDREIds, porId, registro],
  );
  const tabelaDasContas = useTabelaFiltravel(contasEscolhidas, COLUNAS_DAS_CONTAS);
  const incluirConta = (id: string) => {
    setLinhasDREIds((xs) => (xs.includes(id) ? xs : [...xs, id]));
    setBuscaDaConta((n) => n + 1);
  };

  // Os produtos dos itens nas contas de origem; numa edição, também os marcados que hoje não têm itens nelas.
  const produtos = useQuery({
    queryKey: ["cadastros", "reclassificacoes-item", "produtos", [...linhasDREIds].sort().join(",")],
    queryFn: () => servico.produtos(linhasDREIds),
    enabled: linhasDREIds.length > 0,
  });
  const linhas = useMemo<LinhaDoProduto[] | undefined>(() => {
    if (!produtos.data) return undefined;
    const lista: LinhaDoProduto[] = produtos.data.map((p) => ({ ...p, marcado: marcados.has(p.codigo) }));
    const presentes = new Set(lista.map((p) => p.codigo));
    for (const p of registro?.produtos ?? []) {
      if (!presentes.has(p.codigo) && marcados.has(p.codigo)) lista.push({ codigo: p.codigo, descricao: p.descricao ?? "", itens: 0, valor: 0, competencias: "", origem: "", marcado: true });
    }
    return lista;
  }, [produtos.data, marcados, registro]);
  const selecionados = useMemo(() => (linhas ?? []).filter((p) => p.marcado), [linhas]);
  const tabela = useTabelaFiltravel(selecionados, COLUNAS_DOS_SELECIONADOS);
  const naoSelecionados = useMemo(
    () =>
      (linhas ?? [])
        .filter((p) => !p.marcado)
        .map((p): OpcaoDaBusca => ({ id: p.codigo, codigo: p.codigo, nome: p.descricao, detalhe: `R$ ${moeda(p.valor)} · ${p.itens.toLocaleString("pt-BR")} ${plural(p.itens, "item", "itens")}` })),
    [linhas],
  );
  const incluirProdutos = (codigos: string[]) => {
    setMarcados((atual) => new Set([...atual, ...codigos]));
    setBuscaDoProduto((n) => n + 1);
  };
  const tirarProduto = (codigo: string) =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      novo.delete(codigo);
      return novo;
    });

  const vigenciaCerta = !!mesDoInicio && (!mesDoFim || mesDoFim >= mesDoInicio);
  const pronto = pode && !!nome.trim() && linhasDREIds.length > 0 && !!destinoId && !destinoInvalido && marcados.size > 0 && vigenciaCerta;

  const concluir = (msg: string, efeito: string) => {
    queryClient.invalidateQueries({ queryKey: ["cadastros", "reclassificacoes-item"] });
    atualizarCompetencia(queryClient);
    toast.success([msg, efeito].filter(Boolean).join(" "));
    onFechar();
  };
  const gravar = useMutation({
    mutationFn: async () =>
      textoDoEfeito(
        await servico.gravar(registro?.id ?? null, {
          nome: nome.trim(),
          linhasDREIds,
          linhaDREDestinoId: destinoId,
          produtos: [...marcados],
          vigenciaInicio: mesDoInicio,
          vigenciaFim: mesDoFim || null,
          motivo: motivo.trim() || null,
          ativo,
        }),
      ),
    onSuccess: (e) => concluir(registro ? "Reclassificação gravada." : "Reclassificação criada.", e),
  });
  const apagar = useMutation({ mutationFn: async () => textoDoEfeito(await servico.excluir(registro!.id)), onSuccess: (e) => concluir("Reclassificação excluída.", e) });
  const erro = gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar.") : apagar.isError ? mensagemDeErro(apagar.error, "Não foi possível excluir.") : null;

  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle descricao="Nos movimentos das Contas da DRE de origem, a parte dos itens dos produtos marcados (pelas requisições e pelas notas fiscais de cada movimento) vai à Conta da DRE de destino, nas competências da vigência; o resto fica na conta do movimento. As contas são do mesmo grupo e da mesma atribuição: os totais deles não mudam. Movimentos reclassificados por item não podem ser contestados.">
            Reclassificação por Item
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="ri-nome">Nome</Label>
            <Input
              id="ri-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={120}
              disabled={!pode}
              autoFocus={!registro}
              placeholder="Como a reclassificação aparece na tabela"
              className="rounded-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="ri-conta"
              descricao="Uma ou mais contas, pela busca ou pela lupa, que marca várias de uma vez; o X tira a conta. As de origem e a de destino são do mesmo grupo e da mesma atribuição."
            >
              Contas da DRE de Origem
            </Label>
            {pode ? (
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <BuscaNaLista
                    key={buscaDaConta}
                    id="ri-conta"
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
                  onClick={() => setConsulta("contas")}
                  aria-label="Ver todas as contas da DRE e incluir uma ou mais"
                  title="Ver todas as contas da DRE e incluir uma ou mais"
                >
                  <Search className="size-4" />
                </Button>
              </div>
            ) : null}
            {contasEscolhidas.length ? (
              <div className="max-h-60 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
                <table className="tabela-sig w-full border-collapse text-xs">
                  {tabelaDasContas.cabecalho}
                  <tbody>
                    {tabelaDasContas.visiveis.length === 0 ? (
                      <SemResultado colunas={COLUNAS_DAS_CONTAS.length} onLimpar={tabelaDasContas.limpar} />
                    ) : (
                      tabelaDasContas.visiveis.map((c) => (
                        <tr key={c.id} className="border-b border-gray-100 align-top">
                          <td className="px-3 py-1.5 text-gray-700">{c.grupo ?? <span className="text-gray-400">—</span>}</td>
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
              <Input id="ri-conta" value="" disabled className="rounded-sm" />
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ri-destino" descricao="Uma conta só, do grupo e da atribuição das contas de origem e nas unidades delas.">
              Conta da DRE de Destino
            </Label>
            {pode ? (
              <BuscaNaLista
                id="ri-destino"
                opcoes={destinos}
                valor={destinoNaLista}
                onEscolher={(o) => setDestinoId(o?.id ?? "")}
                placeholder={origens.length ? "Uma conta do grupo e da atribuição das contas de origem" : "Digite parte do nome ou do código da conta"}
              />
            ) : (
              <Input id="ri-destino" value={destino?.rotulo ?? registro?.destino.rotulo ?? ""} title={destino?.rotulo ?? registro?.destino.rotulo ?? ""} disabled className="rounded-sm" />
            )}
            {destinoInvalido && pode ? (
              <p className="text-xs text-red-700">
                A Conta da DRE de destino precisa ser do grupo e da atribuição das contas de origem{referencia ? ` (${rotuloDoGrupo(referencia)})` : ""}, fora delas e nas
                unidades delas: escolha outra.
              </p>
            ) : null}
          </div>
        </div>

        {/* Os produtos: a busca e a lupa incluem; só os selecionados aparecem, com o X de cada um. */}
        <section className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Label
              htmlFor="ri-produto"
              descricao="Os produtos dos itens das requisições e das notas fiscais importadas nas contas de origem, pela busca ou pela lupa. A regra guarda só os selecionados: um produto novo entra só se for incluído."
            >
              Produtos
            </Label>
            {linhas?.length ? (
              <span className="text-xs text-gray-600">
                {selecionados.length} de {linhas.length} {plural(linhas.length, "produto selecionado", "produtos selecionados")}
              </span>
            ) : null}
          </div>
          {!linhasDREIds.length ? (
            <p className="rounded-sm border border-dashed border-gray-300 px-3 py-4 text-sm text-gray-500">Escolha ao menos uma Conta da DRE de origem para ver os produtos dos itens nelas.</p>
          ) : produtos.isPending ? (
            <div className="h-20 animate-pulse rounded-sm bg-gray-100" />
          ) : produtos.isError ? (
            <Erro erro={mensagemDeErro(produtos.error, "Erro ao carregar os produtos.")} />
          ) : !linhas?.length ? (
            <p className="rounded-sm border border-dashed border-gray-300 px-3 py-4 text-sm text-gray-500">Nenhum produto com itens importados nas contas de origem.</p>
          ) : (
            <>
              {pode ? (
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <BuscaNaLista
                      key={buscaDoProduto}
                      id="ri-produto"
                      opcoes={naoSelecionados}
                      valor={null}
                      onEscolher={(o) => (o ? incluirProdutos([o.id]) : undefined)}
                      placeholder="Digite parte do código ou da descrição do produto para incluí-lo"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="shrink-0 rounded-sm"
                    onClick={() => setConsulta("produtos")}
                    aria-label="Ver todos os produtos e incluir um ou mais"
                    title="Ver todos os produtos e incluir um ou mais"
                  >
                    <Search className="size-4" />
                  </Button>
                </div>
              ) : null}
              {selecionados.length ? (
                <div className="max-h-72 overflow-auto rounded-sm border border-gray-200 [--topo-tabela:0px]">
                  <table className="tabela-sig w-full border-collapse text-xs">
                    {tabela.cabecalho}
                    <tbody>
                      {tabela.visiveis.length === 0 ? (
                        <SemResultado colunas={COLUNAS_DOS_SELECIONADOS.length} onLimpar={tabela.limpar} />
                      ) : (
                        tabela.visiveis.map((p) => (
                          <tr key={p.codigo} className="border-b border-gray-100 align-top">
                            <td className="px-3 py-1.5 font-medium whitespace-nowrap text-gray-900">{p.codigo}</td>
                            <td className="px-3 py-1.5 text-gray-900">{p.descricao || "—"}</td>
                            <td className="px-3 py-1.5 text-right text-gray-700">{p.itens.toLocaleString("pt-BR")}</td>
                            <td className="px-3 py-1.5 text-right whitespace-nowrap text-gray-700">{moeda(p.valor)}</td>
                            <td className="px-3 py-1.5 whitespace-nowrap text-gray-700">{p.competencias || "—"}</td>
                            <td className="px-3 py-1.5 whitespace-nowrap text-gray-700">{p.origem || "—"}</td>
                            <td className="w-10 px-3 py-1">
                              {pode ? (
                                <button
                                  type="button"
                                  data-altera
                                  aria-label={`Tirar o produto ${p.codigo}`}
                                  title="Tirar o produto"
                                  onClick={() => tirarProduto(p.codigo)}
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
                    <TotalDosProdutos linhas={tabela.filtradas} de={selecionados.length} depois={1} />
                  </table>
                </div>
              ) : (
                <p className="rounded-sm border border-dashed border-gray-300 px-3 py-4 text-sm text-gray-500">
                  Nenhum produto selecionado: digite o código ou a descrição no campo ou use a lupa para incluir um ou mais.
                </p>
              )}
            </>
          )}
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ri-inicio" descricao="O mês (MM/AAAA) em que a reclassificação começa a valer: digite o mês ou escolha no calendário. Vale do primeiro ao último dia de cada mês.">
              Vigência: Início
            </Label>
            <CampoMesAno id="ri-inicio" valor={mesDoInicio} onChange={setInicio} disabled={!pode} title="A reclassificação vale a partir deste mês (MM/AAAA)" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ri-fim" descricao="O último mês (MM/AAAA) em que a reclassificação vale, inteiro; em branco, ela não tem fim.">
              Vigência: Fim (Opcional)
            </Label>
            <CampoMesAno
              id="ri-fim"
              valor={mesDoFim}
              onChange={setFim}
              disabled={!pode}
              title="A reclassificação vale até este mês (MM/AAAA), inteiro; vazio, sem fim"
              invalido={!!mesDoFim && !!mesDoInicio && mesDoFim < mesDoInicio}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ri-motivo">Motivo (Opcional)</Label>
            <Input id="ri-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} disabled={!pode} className="rounded-sm" />
          </div>
          <label className="flex h-9 items-center gap-2 text-sm text-gray-900">
            <input type="checkbox" checked={ativo} disabled={!pode} onChange={(e) => setAtivo(e.target.checked)} className="size-4 accent-black" />
            Ativa
          </label>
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
            titulo="Excluir a Reclassificação por Item"
            descricao={`A reclassificação ${registro.nome} sai do cadastro, e as competências ainda não apuradas da vigência voltam a ser classificadas sem ela. Já usada numa competência apurada ou fechada, ela não se exclui: encerre a vigência.`}
            pendente={apagar.isPending}
            onConfirmar={() => apagar.mutate(undefined, { onSettled: () => setExcluindo(false) })}
            onFechar={() => setExcluindo(false)}
          />
        ) : null}
        {consulta === "contas" ? (
          <ContasDaDREDialog
            contas={opcoes.linhas}
            unidades={opcoes.unidades}
            doDepartamento={permitidasNaOrigem}
            nomesDosDepartamentos={referencia ? [rotuloDoGrupo(referencia)] : []}
            unidadesMarcadas={[]}
            escolhidas={new Set([...escolhidas, ...(destinoId ? [destinoId] : [])])}
            descricao="Marque as contas (a caixa ou a linha; a caixa do rótulo marca todas as da tabela) e clique em Incluir Marcadas. São as linhas de item ativas da Estrutura da DRE; as contas de origem e a de destino são do mesmo grupo e da mesma atribuição."
            rotuloDoFiltro="Só as do Grupo e da Atribuição"
            foraDoFiltro={referencia ? `Fora do grupo e da atribuição ${rotuloDoGrupo(referencia)}: as contas de origem e a de destino são do mesmo grupo e da mesma atribuição` : undefined}
            onEscolher={(marcadas) => {
              for (const c of marcadas) incluirConta(c.id);
              setConsulta(null);
            }}
            onFechar={() => setConsulta(null)}
          />
        ) : null}
        {consulta === "produtos" && linhas ? (
          <ProdutosDialog
            linhas={linhas}
            onIncluir={(codigos) => {
              incluirProdutos(codigos);
              setConsulta(null);
            }}
            onFechar={() => setConsulta(null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
