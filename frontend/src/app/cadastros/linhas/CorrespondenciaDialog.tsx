"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListTree, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { usePermissions } from "@/context/PermissionContext";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { botaoPrimario, classeSelect, Erro } from "@/app/cenarios/components/CenarioDialog";
import { cenariosService, type ColunaDaTarefa, type CorrespondenciaDeTarefa, type Correspondencias } from "@/app/cenarios/services/cenariosService";

/** O nome da tarefa como o SIG compara (sem diferença de maiúsculas e de espaços). */
const normalizada = (t: string) => t.trim().replace(/\s+/g, " ").toUpperCase();

/** O botão da tela Linhas (14/10/2026; antes, na aba Referência dos cenários analíticos), na altura do título. */
export function BotaoCorrespondencia() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button type="button" className={botaoPrimario} onClick={() => setAberto(true)}>
        <ListTree className="size-4" />
        {/* Nome curto (14/10/2026): o modal se chama Correspondência Tarefa × Linha. */}
        Tarefas
      </Button>
      {aberto ? <CorrespondenciaDialog onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

/**
 * A correspondência tarefa × linha (14/10/2026; 02/12/2026, pedido do Adão: por coluna): cada tarefa das requisições e das notas
 * fiscais com a linha de cada unidade e departamento do custo — Produção (Matriz), Produção (Filial), DVV (Matriz), DVV (Filial), DVV
 * (Serviços) e Serviços —, cada coluna com as linhas da unidade dela. A unidade e o item da DRE do custo não mudam: a tarefa só escolhe a
 * linha dele. Vale nos Resultados por Linha e na referência realizada dos cenários analíticos.
 */
export function CorrespondenciaDialog({ onFechar }: { onFechar: () => void }) {
  const consulta = useQuery({ queryKey: ["cenarios", "correspondencias"], queryFn: () => cenariosService.correspondencias() });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-7xl">
        <DialogHeader>
          <DialogTitle>Correspondência Tarefa × Linha</DialogTitle>
          <DialogDescription>
            Cada tarefa das Requisições e das Notas Fiscais com a linha de cada unidade e departamento do custo. A unidade e a conta do custo não mudam: a tarefa escolhe a linha dele.
          </DialogDescription>
        </DialogHeader>
        {consulta.isError ? (
          <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar a correspondência.")} />
        ) : consulta.isPending ? (
          <div className="h-48 animate-pulse rounded-sm bg-gray-100" />
        ) : (
          <Formulario dados={consulta.data} onFechar={onFechar} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({ dados, onFechar }: { dados: Correspondencias; onFechar: () => void }) {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const pode = hasPermission("cadastro_controladoria.linhas:editar");
  const { colunas, linhas, inativas } = dados;
  const [itens, setItens] = useState<CorrespondenciaDeTarefa[]>(dados.itens);
  const mudar = (k: number, x: Partial<CorrespondenciaDeTarefa>) => setItens((a) => a.map((i, j) => (j === k ? { ...i, ...x } : i)));
  const mudarColuna = (k: number, coluna: ColunaDaTarefa, linha: string) => setItens((a) => a.map((i, j) => (j === k ? { ...i, colunas: { ...i.colunas, [coluna]: linha || null } } : i)));
  const nomes = itens.map((i) => normalizada(i.tarefa));
  const repetidas = new Set(nomes.filter((n, k) => n && nomes.indexOf(n) !== k));
  const semLinha = (i: CorrespondenciaDeTarefa) => !Object.values(i.colunas).some(Boolean);
  const invalido = itens.some((i) => !i.tarefa.trim() || semLinha(i)) || repetidas.size > 0;
  const gravar = useMutation({
    mutationFn: () => cenariosService.gravarCorrespondencias(itens.map((i) => ({ tarefa: i.tarefa.trim(), colunas: i.colunas }))),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cenarios", "correspondencias"] });
      toast.success("Correspondência gravada: vale na próxima apuração das linhas e na próxima carga do resultado realizado.");
      onFechar();
    },
  });
  // Nas colunas da Matriz, a única linha dela (a Estrutura) já vem escolhida na tarefa nova.
  const daMatriz = linhas.filter((l) => l.unidade === 1);
  const nova = (): CorrespondenciaDeTarefa => ({
    tarefa: "",
    colunas: daMatriz.length === 1 ? { PRODUCAO_MATRIZ: daMatriz[0].codigo, DVV_MATRIZ: daMatriz[0].codigo } : {},
  });
  // As linhas desativadas que ainda têm tarefas (o aviso some quando todas trocam de linha ou saem).
  const desativada = (codigo: string | null | undefined) => !!codigo && inativas.some((l) => l.codigo === codigo);
  const comTarefas = inativas
    .map((l) => ({ ...l, tarefas: itens.filter((i) => Object.values(i.colunas).includes(l.codigo)).map((i) => i.tarefa.trim() || "(sem nome)") }))
    .filter((l) => l.tarefas.length > 0);
  // Os filtros nos rótulos (02/12/2026, pedido do Adão): cada linha da tabela leva a posição dela na lista, que é a que se edita.
  const filas = useMemo(() => itens.map((item, k) => ({ k, item })), [itens]);
  const colunasDoFiltro = useMemo<Coluna<{ k: number; item: CorrespondenciaDeTarefa }>[]>(() => {
    const nomeDa = (codigo: string | null | undefined) => (codigo ? ([...linhas, ...inativas].find((l) => l.codigo === codigo)?.nome ?? codigo) : "");
    return [
      { chave: "tarefa", rotulo: "Tarefa", texto: (r) => r.item.tarefa.trim() },
      ...colunas.map((c): Coluna<{ k: number; item: CorrespondenciaDeTarefa }> => ({ chave: c.coluna, rotulo: c.rotulo, texto: (r) => nomeDa(r.item.colunas[c.coluna]) })),
    ];
  }, [colunas, linhas, inativas]);
  const tabela = useTabelaFiltravel(filas, colunasDoFiltro);
  // "Incluir Tarefa" (02/12/2026, pedido do Adão): a tabela rola até a tarefa nova, sem filtro, com o cursor no nome dela.
  const corpo = useRef<HTMLTableSectionElement>(null);
  const [mostrarNova, setMostrarNova] = useState(false);
  useEffect(() => {
    if (!mostrarNova) return;
    setMostrarNova(false);
    const ultima = corpo.current?.querySelector<HTMLTableRowElement>("tr[data-nova]");
    ultima?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    ultima?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  }, [mostrarNova]);
  const incluir = () => {
    tabela.limpar();
    setItens((a) => [...a, nova()]);
    setMostrarNova(true);
  };
  return (
    <>
      {comTarefas.length ? (
        <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
          <p className="font-medium text-gray-900">Linhas Desativadas com Tarefas</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {comTarefas.map((l) => (
              <li key={l.codigo}>
                {l.nome}
                {l.nomeUnidade ? ` (${l.nomeUnidade})` : ""}: {l.tarefas.join(", ")}.
              </li>
            ))}
          </ul>
          <p className="mt-1">Os custos dessas tarefas não vão para a linha: entram pelo Rateio sem Tarefa. Troque a linha ou deixe a coluna em branco.</p>
        </div>
      ) : null}
      {/* A tabela rola por dentro, com os rótulos fixos no topo (14/10/2026). */}
      <div className="max-h-[55vh] overflow-auto rounded-sm border border-gray-200 bg-white [--topo-tabela:0px]">
        <table className="tabela-sig w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="px-3 text-left text-xs font-bold">{tabela.rotuloDe("tarefa")}</th>
              {colunas.map((c) => (
                <th key={c.coluna} className="px-2 text-left text-xs font-bold whitespace-nowrap">
                  {tabela.rotuloDe(c.coluna)}
                </th>
              ))}
              <th className="w-10 px-2" aria-label="Excluir" />
            </tr>
          </thead>
          <tbody ref={corpo}>
            {tabela.visiveis.map(({ k, item: i }) => (
              <tr key={k} data-nova={k === itens.length - 1 ? "" : undefined} className="border-t border-gray-100">
                <td className="px-3 py-1">
                  <Input
                    aria-label="Tarefa"
                    value={i.tarefa}
                    onChange={(e) => mudar(k, { tarefa: e.target.value })}
                    disabled={!pode}
                    placeholder="Ex.: PILAR"
                    className={`h-9 min-w-56 rounded-sm ${!i.tarefa.trim() || repetidas.has(normalizada(i.tarefa)) || semLinha(i) ? "border-red-400" : ""}`}
                  />
                </td>
                {colunas.map((c) => {
                  const atual = i.colunas[c.coluna] ?? "";
                  return (
                    <td key={c.coluna} className="px-2 py-1">
                      <select
                        aria-label={`${c.rotulo} de ${i.tarefa || "a tarefa"}`}
                        value={atual}
                        disabled={!pode}
                        onChange={(e) => mudarColuna(k, c.coluna, e.target.value)}
                        className={`${classeSelect} w-36 ${desativada(atual) ? "border-red-400" : ""}`}
                      >
                        <option value="">—</option>
                        {desativada(atual) ? <option value={atual}>{inativas.find((l) => l.codigo === atual)?.nome} (Desativada)</option> : null}
                        {linhas
                          .filter((l) => l.unidade === c.unidade)
                          .map((l) => (
                            <option key={l.codigo} value={l.codigo}>
                              {l.nome}
                            </option>
                          ))}
                      </select>
                    </td>
                  );
                })}
                <td className="px-2 py-1 text-center">
                  {pode ? (
                    <button
                      type="button"
                      className="rounded-sm p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-700"
                      title="Excluir a tarefa"
                      aria-label={`Excluir ${i.tarefa || "a tarefa"}`}
                      onClick={() => setItens((a) => a.filter((_, j) => j !== k))}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {itens.length === 0 ? (
              <tr>
                <td colSpan={colunas.length + 2} className="px-3 py-4 text-center text-gray-500">
                  Nenhuma tarefa: os custos dos centros de obra vão pelo Rateio sem Tarefa.
                </td>
              </tr>
            ) : tabela.visiveis.length === 0 ? (
              <SemResultado colunas={colunas.length + 2} onLimpar={tabela.limpar} />
            ) : null}
          </tbody>
        </table>
      </div>
      <Erro
        erro={
          repetidas.size
            ? `A tarefa ${[...repetidas].join(", ")} aparece mais de uma vez.`
            : itens.some((i) => i.tarefa.trim() && semLinha(i))
              ? "Há uma tarefa sem nenhuma linha: escolha ao menos uma coluna ou exclua a tarefa."
              : gravar.isError
                ? mensagemDeErro(gravar.error, "Não foi possível gravar a correspondência.")
                : null
        }
      />
      {pode ? (
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm sm:mr-auto" onClick={incluir}>
            <Plus className="size-4" />
            Incluir Tarefa
          </Button>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={invalido || gravar.isPending} onClick={() => gravar.mutate()}>
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
      ) : null}
    </>
  );
}
