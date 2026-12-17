"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { DataTable } from "@/components/shared/DataTable";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { CadastroShell } from "../components/CadastroShell";
import { useEdicaoCadastro } from "../components/EdicaoCadastro";
import { Parametros } from "@/components/shared/Parametros";
import {
  cadastrosService,
  type Reclassificacao,
} from "../services/cadastrosService";
import { ReclassificacaoContaDialog } from "./ReclassificacaoContaDialog";

const POR_PAGINA_INICIAL = 50;
/** O cadastro inteiro vem de uma vez: o filtro e a ordem das colunas valem para todas as reclassificações. */
const TODOS = 5000;

const conta = (c: Reclassificacao["contaOrigem"]) => `${c.reduzido} · ${c.descricao}`;
const centro = (codigo: string, c: Reclassificacao["centro"]) => `${codigo} · ${c?.nomeRM ?? "fora do cadastro"}`;

const COLUNAS: Coluna<Reclassificacao>[] = [
  { chave: "centro", rotulo: "Centro de Custo Original", valor: (r) => centro(r.codigoCentroCusto, r.centro) },
  { chave: "origem", rotulo: "Conta Original", valor: (r) => conta(r.contaOrigem) },
  { chave: "seta", rotulo: "", semFiltro: true },
  { chave: "centroDestino", rotulo: "Centro de Custo Reclassificado", valor: (r) => centro(r.codigoCentroCustoDestino, r.centroDestino) },
  { chave: "destino", rotulo: "Conta Reclassificada", valor: (r) => conta(r.contaDestino) },
  // Sem a coluna Motivo (08/12/2026, pedido do Adão): o motivo fica no modal.
];
const EDITAR: Coluna<Reclassificacao> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

/** O centro na tabela: o código, o nome em cinza ao lado e, embaixo, o departamento e a atribuição. */
function CelulaDoCentro({ codigo, c, destaque = false }: { codigo: string; c: Reclassificacao["centro"]; destaque?: boolean }) {
  return (
    <td className="px-4 py-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <span className={`shrink-0 whitespace-nowrap text-gray-900 ${destaque ? "font-semibold" : "font-medium"}`}>{codigo}</span>
        <span className="min-w-0 text-xs break-words text-gray-600" title={c?.nomeRM}>
          {c?.nomeRM ?? <span className="text-yellow-800">fora do cadastro</span>}
        </span>
      </div>
      {c ? <Parametros departamento={c.departamento} atribuicao={c.atribuicao} /> : null}
    </td>
  );
}

/** A conta na tabela: o código e a descrição e, embaixo, o departamento e a atribuição. */
function CelulaDaConta({ c, destaque = false }: { c: Reclassificacao["contaOrigem"]; destaque?: boolean }) {
  return (
    <td className="px-4 py-3 text-sm">
      <div className={`break-words text-gray-900 ${destaque ? "font-medium" : ""}`} title={`${c.reduzido} ${c.descricao}`}>
        <span>{c.reduzido}</span> {c.descricao}
      </div>
      <Parametros departamento={c.departamento} atribuicao={c.atribuicao} />
    </td>
  );
}

/**
 * Cadastros Gerais › Contábil › Reclassificações por Conta (08/12/2026, pedido do Adão; antes, Cadastros da Apuração ›
 * Reclassificações › Por Conta): o lançamento do Centro de Custo Original na Conta Original vale no Centro de Custo Reclassificado e
 * na Conta Reclassificada. O modal próprio (ReclassificacaoContaDialog) tem as listas com a lupa.
 */
export function ReclassificacoesContent() {
  useRegistrarAcessoTela("/cadastros/reclassificacoes");

  const edicao = useEdicaoCadastro("reclassificacoes", { modal: (id, onFechar) => <ReclassificacaoContaDialog id={id} onFechar={onFechar} /> });

  const { data, isPending, isError } = useQuery({
    queryKey: ["cadastros", "reclassificacoes", TODOS],
    queryFn: () =>
      cadastrosService.reclassificacoes({
        pagina: 1,
        porPagina: TODOS,
      }),
    placeholderData: keepPreviousData,
  });
  const colunas = useMemo(() => (edicao.pode ? [...COLUNAS, EDITAR] : COLUNAS), [edicao.pode]);
  const tabela = useTabelaFiltravel(data?.itens, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  return (
    <CadastroShell
      titulo="Reclassificações por Conta"
      exportar={<ExportarTabela titulo="Cadastros · Reclassificações por Conta" colunas={colunas} linhas={tabela.filtradas} />}
      comoUsar={
        <ul>
          <li>Use os filtros nos rótulos das colunas.</li>
          <li>
            Use “Novo” para cadastrar uma reclassificação: o Centro de Custo Original e a Conta Original (onde o RM lançou) e o Centro de Custo
            Reclassificado e a Conta Reclassificada (o que vale na DRE). O lápis edita, e a exclusão fica dentro da edição.
          </li>
          <li>
            A reclassificação também se cria pela aba Pendências da Classificação (Fechamento Mensal), na coluna Ações: “Criar Reclassificação”
            abre este modal com o Centro de Custo Original e a Conta Original do lançamento, que não se editam.
          </li>
          <li>
            No modal, cada campo tem a busca (digite parte do código ou do nome) e a lupa, que abre a lista inteira dos centros de custo ou das
            contas de resultado; clicar num item o escolhe.
          </li>
          <li>
            O Centro de Custo Reclassificado começa igual ao original: para trocar só a conta, deixe-o assim. A Conta Reclassificada é do
            departamento do Centro de Custo Reclassificado ou do Extra-Operacional; a Conta Original pode ser qualquer conta analítica.
          </li>
          <li>
            A reclassificação vale pelo centro do Cubo Contábil do RM, também nos movimentos que vão para o centro imperativo do fornecedor (aba
            Reclassificações por Fornecedor): neles, a conta muda, e o centro imperativo vale no lugar do reclassificado. A contestação validada
            e a regra da aba Reclassificações por Contestação continuam por cima.
          </li>
          <li>Ao gravar, as competências ainda não apuradas são reclassificadas; as apuradas só mudam se forem reapuradas.</li>
        </ul>
      }
      descricao="O lançamento do centro de custo original na conta original vale no centro de custo reclassificado e na conta reclassificada. Corrige lançamentos feitos em conta de outro departamento ou atribuição, ou no centro de custo errado."
      acoes={edicao.botaoNovo}
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={isPending}
    >
      <DataTable<Reclassificacao>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={isPending}
        error={isError ? "Erro ao carregar as reclassificações." : null}
        emptyMessage="Nenhuma reclassificação encontrada"
        emptyHint="Ajuste os filtros para ver outros registros."
        columns={["Centro de Custo Original", "Conta Original", "", "Centro de Custo Reclassificado", "Conta Reclassificada", ...edicao.colunaEditar]}
        renderRow={(r) => (
          <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
            <CelulaDoCentro codigo={r.codigoCentroCusto} c={r.centro} />
            <CelulaDaConta c={r.contaOrigem} />
            <td className="px-2 py-3 text-gray-400">
              <ArrowRight className="size-4" />
            </td>
            <CelulaDoCentro codigo={r.codigoCentroCustoDestino} c={r.centroDestino} destaque={r.codigoCentroCustoDestino !== r.codigoCentroCusto} />
            <CelulaDaConta c={r.contaDestino} destaque />
            {edicao.pode ? <td className="w-12 px-2 py-3">{edicao.botaoEditar(r.id)}</td> : null}
          </tr>
        )}
      />
      {edicao.dialogo}
    </CadastroShell>
  );
}
