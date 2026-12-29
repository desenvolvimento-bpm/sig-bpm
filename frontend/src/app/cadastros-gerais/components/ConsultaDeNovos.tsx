"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { DatabaseZap, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable } from "@/components/shared/DataTable";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { exercicioDaRota } from "@/lib/exercicioDaRota";

import { botaoPrimario, classeSelect } from "@/app/cenarios-e-projecoes/components/CenarioDialog";

import { edicaoService, mensagemDeErro } from "../services/edicaoService";
import { EditarRegistroDialog } from "./EditarRegistroDialog";

/** Uma coluna da tabela da consulta: o texto da célula e, nas de número, o valor (à direita). */
export type ColunaDaConsulta<I> = { chave: string; rotulo: string; texto: (i: I) => string; numero?: (i: I) => number };

type Props<D extends { consultadoEm: string }, I> = {
  /** A entidade da edição genérica (tarefas, produtos): a lista que diz o que já está cadastrado e o modal de inclusão. */
  entidade: string;
  /** O botão da aba ("Consultar RM") e o título do modal. */
  rotuloDoBotao: string;
  titulo: string;
  /** O que o modal lista: no balão do título (28/12/2026, as descrições em balões). */
  descricao: string;
  /** O campo do nome no cadastro (tarefa, nome) e como o SIG o compara. */
  campoDoNome: string;
  chaveDoNome: (nome: string) => string;
  consultar: (mes: string) => Promise<D>;
  itensDe: (d: D) => I[];
  nomeDe: (i: I) => string;
  colunas: ColunaDaConsulta<I>[];
  /** A frase do que a consulta leu, com quantos são novos. */
  resumo: (d: D, novos: number) => string;
  /** O que aparece enquanto consulta (o sistema e quanto pode levar). */
  consultando: string;
  /** A tabela sem nenhum novo. */
  vazio: string;
};

const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const dois = (n: number) => String(n).padStart(2, "0");

/** O mês sugerido: o anterior ao de hoje no exercício de hoje; dezembro nos anteriores; janeiro nos seguintes. */
function mesSugerido(ano: number) {
  const hoje = new Date();
  if (ano < hoje.getFullYear()) return 12;
  if (ano > hoje.getFullYear()) return 1;
  return Math.max(1, hoje.getMonth());
}

/**
 * A consulta das tarefas novas (no TOTVS RM) e dos produtos novos (no Plannix), nas abas Tarefas e Produtos de Cadastros Gerais ›
 * Controladoria (18/12/2026, pedido do Adão). O botão abre o modal, que consulta o mês sugerido (o anterior ao de hoje) e lista o que
 * a consulta trouxe e o cadastro ainda não tem; o "+" abre a inclusão (o mesmo modal do Incluir) com o nome. Ao gravar, o registro sai
 * da lista, sem consultar de novo. Outro mês: escolha-o e clique em Consultar.
 */
export function ConsultaDeNovos<D extends { consultadoEm: string }, I>(props: Props<D, I>) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className="rounded-sm" onClick={() => setAberto(true)}>
        <DatabaseZap className="size-4" />
        {props.rotuloDoBotao}
      </Button>
      {aberto ? <ModalDaConsulta {...props} onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function ModalDaConsulta<D extends { consultadoEm: string }, I>({ entidade, titulo, descricao, campoDoNome, chaveDoNome, consultar, itensDe, nomeDe, colunas, resumo, consultando, vazio, onFechar }: Props<D, I> & { onFechar: () => void }) {
  const ano = exercicioDaRota(usePathname()) ?? new Date().getFullYear();
  const [mes, setMes] = useState(mesSugerido(ano));
  const doMes = `${ano}-${dois(mes)}`;
  // A consulta guardada no modal (e não no cache das consultas): gravar uma inclusão atualiza a lista do cadastro, não a consulta.
  const consulta = useMutation({ mutationFn: (m: string) => consultar(m) });
  const primeira = useRef(false);
  useEffect(() => {
    if (primeira.current) return;
    primeira.current = true;
    consulta.mutate(doMes);
  }, [consulta, doMes]);

  // O que já está no cadastro: a mesma lista da aba (a inclusão a atualiza).
  const lista = useQuery({ queryKey: ["edicao", entidade, "lista"], queryFn: () => edicaoService.listar(entidade) });
  const cadastrados = useMemo(() => new Set((lista.data ?? []).map((r) => chaveDoNome(String(r[campoDoNome] ?? "")))), [lista.data, campoDoNome, chaveDoNome]);
  const novos = useMemo(() => (consulta.data ? itensDe(consulta.data).filter((i) => !cadastrados.has(chaveDoNome(nomeDe(i)))) : undefined), [consulta.data, cadastrados, itensDe, nomeDe, chaveDoNome]);

  const colunasDoFiltro = useMemo<Coluna<I>[]>(
    () => [
      ...colunas.map(
        (c): Coluna<I> => (c.numero ? { chave: c.chave, rotulo: c.rotulo, valor: c.numero, texto: c.texto, tipo: "numero", alinhamento: "direita" } : { chave: c.chave, rotulo: c.rotulo, texto: c.texto }),
      ),
      { chave: "incluir", rotulo: "", semFiltro: true, classe: "w-12" },
    ],
    [colunas],
  );
  const tabela = useTabelaFiltravel(novos, colunasDoFiltro);
  const [incluindo, setIncluindo] = useState<I | null>(null);

  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle descricao={descricao}>{titulo}</DialogTitle>
        </DialogHeader>

        {/* O resumo à esquerda, quebrando a linha antes do Mês e do Consultar, que ficam à direita, na altura dele (18/12/2026, pedido do Adão). */}
        <div className="flex items-center gap-4 text-sm text-gray-700">
          <p className="min-w-0 flex-1">{consulta.isPending ? consultando : consulta.data && novos ? `Consulta de ${hora(consulta.data.consultadoEm)}: ${resumo(consulta.data, novos.length)}` : null}</p>
          <div className="flex shrink-0 items-center gap-2">
            <label htmlFor="mes-da-consulta" data-balao="O mês consultado: de início, o anterior ao de hoje. Para outro, escolha-o e clique em Consultar." className="cursor-help text-sm text-gray-700">
              Mês
            </label>
            <select id="mes-da-consulta" value={mes} onChange={(e) => setMes(Number(e.target.value))} className={`${classeSelect} w-32`} disabled={consulta.isPending}>
              {Array.from({ length: 12 }, (_, k) => k + 1).map((m) => (
                <option key={m} value={m}>
                  {dois(m)}/{ano}
                </option>
              ))}
            </select>
            <Button type="button" className={botaoPrimario} disabled={consulta.isPending} onClick={() => consulta.mutate(doMes)}>
              <Search className="size-4" />
              {consulta.isPending ? "Consultando…" : "Consultar"}
            </Button>
          </div>
        </div>

        {consulta.isError ? (
          <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-2.5 text-sm text-gray-700">
            <p className="font-medium text-gray-900">A consulta falhou.</p>
            <p>{mensagemDeErro(consulta.error, "Não foi possível consultar.")}</p>
          </div>
        ) : (
          <DataTable<I>
            data={tabela.visiveis}
            cabecalho={tabela.cabecalho}
            filtrosAtivos={tabela.ativos}
            onLimparFiltros={tabela.limpar}
            isLoading={consulta.isPending || lista.isPending}
            emptyMessage={consulta.data ? vazio : "Escolha o mês e clique em Consultar."}
            emptyHint=""
            columns={[...colunas.map((c) => c.rotulo), ""]}
            renderRow={(item) => (
              <tr key={nomeDe(item)} className="border-b border-gray-100 hover:bg-gray-50">
                {colunas.map((c) => (
                  <td key={c.chave} className={`px-4 py-2.5 text-sm text-gray-900 ${c.numero ? "text-right whitespace-nowrap" : ""}`}>
                    {c.texto(item)}
                  </td>
                ))}
                <td className="w-12 px-2 py-2.5">
                  <button
                    type="button"
                    onClick={() => setIncluindo(item)}
                    title="Incluir no cadastro"
                    aria-label={`Incluir ${nomeDe(item)}`}
                    className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900"
                  >
                    <Plus className="size-4" />
                  </button>
                </td>
              </tr>
            )}
          />
        )}

        {incluindo ? (
          <EditarRegistroDialog
            entidade={entidade}
            id={null}
            sugeridos={{ [campoDoNome]: nomeDe(incluindo) }}
            origemDosSugeridos={consulta.data ? `consulta de ${hora(consulta.data.consultadoEm)}` : undefined}
            onFechar={() => setIncluindo(null)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
