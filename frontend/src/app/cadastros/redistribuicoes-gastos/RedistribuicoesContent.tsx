"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";

import { DataTable } from "@/components/shared/DataTable";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { CadastroShell } from "../components/CadastroShell";
import { redistribuicoesService, vigenciaTexto, type Redistribuicao } from "../services/redistribuicoesService";
import { RedistribuicaoDialog } from "./RedistribuicaoDialog";

const POR_PAGINA_INICIAL = 50;
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`;
const destinosTexto = (r: Redistribuicao) => r.destinos.map((d) => `${d.centro}${d.conta ? ` (${d.conta})` : ""}: ${pct(d.percentual)}`).join("; ");

const COLUNAS: Coluna<Redistribuicao>[] = [
  { chave: "nome", rotulo: "Nome", valor: (r) => r.nome },
  { chave: "departamento", rotulo: "Departamento da DRE", valor: (r) => r.departamentos.join("; ") || "Todos" },
  // A quantidade de contas, como nos Fornecedores (25/11/2026, pedido do Adão); o arquivo e a dica levam os nomes.
  { chave: "contas", rotulo: "Contas da DRE", valor: (r) => r.contas.length, texto: (r) => r.contas.map((c) => c.rotulo).join("; "), tipo: "numero", alinhamento: "direita" },
  { chave: "fornecedores", rotulo: "Fornecedores", valor: (r) => r.fornecedores.length, texto: (r) => r.fornecedores.join("; "), tipo: "numero", alinhamento: "direita" },
  { chave: "destinos", rotulo: "Redistribuir Para", valor: destinosTexto },
  { chave: "vigencia", rotulo: "Vigência", valor: (r) => r.vigenciaInicio, texto: vigenciaTexto },
  { chave: "competencias", rotulo: "Competências", valor: (r) => r.competencias.length, texto: (r) => r.competencias.join(", "), tipo: "numero", alinhamento: "direita" },
  { chave: "situacao", rotulo: "Situação", valor: (r) => (r.ativo ? "Ativa" : "Inativa") },
];
const EDITAR: Coluna<Redistribuicao> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

/**
 * Cadastros Gerais / Controladoria / Redistribuições de Gastos (13/11/2026, pedido do Adão): as regras que
 * dividem os movimentos de fornecedores, nas contas da DRE escolhidas, entre centros de custo, pelos percentuais e na vigência.
 */
export function RedistribuicoesContent() {
  useRegistrarAcessoTela("/cadastros/redistribuicoes-gastos");
  const { hasPermission } = usePermissions();
  const pode = hasPermission("cadastro_controladoria.redistribuicoes:editar");
  // undefined: fechado; null: nova; a redistribuição: editando.
  const [aberto, setAberto] = useState<Redistribuicao | null | undefined>(undefined);

  const lista = useQuery({ queryKey: ["cadastros", "redistribuicoes", "lista"], queryFn: redistribuicoesService.listar });
  const opcoes = useQuery({ queryKey: ["cadastros", "redistribuicoes", "opcoes"], queryFn: redistribuicoesService.opcoes });
  const colunas = useMemo(() => (pode ? [...COLUNAS, EDITAR] : COLUNAS), [pode]);
  const tabela = useTabelaFiltravel(lista.data, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  return (
    <CadastroShell
      titulo="Redistribuições de Gastos"
      exportar={<ExportarTabela titulo="Cadastros · Controladoria · Redistribuições de Gastos" colunas={colunas} linhas={tabela.filtradas} />}
      descricao="Os movimentos dos fornecedores marcados, nas contas da DRE escolhidas (e em um ou mais departamentos, ou em todos), valem divididos entre centros de custo, cada um numa conta do departamento e da atribuição dele, pelos percentuais, nas competências da vigência."
      comoUsar={
        <ul>
          <li>Use os filtros nos rótulos das colunas.</li>
          <li>
            A tabela mostra o Nome de cada redistribuição e quantas Contas da DRE e quantos Fornecedores ela tem; pare o mouse sobre a quantidade
            para ver os nomes (o Exportar também os traz).
          </li>
          <li>
            Use “Novo” para incluir e o lápis para editar (a exclusão fica dentro da edição). No modal Redistribuição de Gastos, dê o Nome (o
            primeiro campo, obrigatório; muda a qualquer momento), marque na lista do Departamento da DRE um ou mais departamentos (nenhum:
            Todos) e, se quiser, na da Unidade uma ou mais unidades (nenhuma: Todas; elas só filtram as contas oferecidas).
          </li>
          <li>
            Em Conta da DRE, digite parte do nome ou do código da conta, ou use a lupa ao lado do campo para ver a lista das contas (com o código, o
            grupo, a atribuição e as unidades; de início, só as dos departamentos e das unidades marcados), marcar uma ou mais (a caixa ou a linha; a caixa do
            rótulo marca todas as da tabela) e clicar em “Incluir Marcadas”. Cada conta escolhida entra na tabela logo abaixo do campo (o
            Departamento, a Atribuição e a Conta da DRE, com os filtros nos rótulos), e o X a tira: escolha quantas contas precisar.
          </li>
          <li>
            Em Fornecedores, digite parte do nome do fornecedor, ou use a lupa ao lado do campo para ver todos os fornecedores com movimentos em
            qualquer das contas escolhidas, nos departamentos marcados, em competências fechadas ou abertas (com os movimentos, o valor, as competências, os
            filtros nos rótulos e o Total Realizado), marcar um ou mais (a caixa ou a linha; a caixa do rótulo marca todos os da tabela) e clicar em
            “Incluir Marcados”. O modal mostra só os selecionados, na tabela com os filtros nos rótulos e o Total Realizado, e o X de cada um o
            tira. A regra guarda só os selecionados: um fornecedor que aparecer depois entra só se for incluído.
          </li>
          <li>
            Em Redistribuir Para, adicione os centros de custo (digite o código ou o nome, ou use a lupa para ver a lista dos centros, com o
            departamento, o grupo, a atribuição e o rateio), a Conta da DRE de cada um e o percentual; o X ao lado da lupa tira o centro. A Soma,
            no fim do modal, à direita da caixa Ativa, mostra o total dos percentuais, e a gravação fica bloqueada enquanto ela não der 100%. Preencha a vigência em MM/AAAA (o mês do início e, se houver, o do fim): digite o mês ou escolha
            no calendário do campo, com o ano nas setas e os doze meses.
          </li>
          <li>
            A Conta da DRE de cada centro é uma conta do departamento e da atribuição dele (a lista mostra só essas): o centro Direto não recebe
            Mão de Obra Indireta nem Gastos Gerais Indiretos, e o Indireto não recebe Mão de Obra Direta nem Gastos Gerais Diretos, como na
            verificação da Classificação. Ao escolher o centro, o SIG sugere a conta: a Conta da DRE da regra, se for do departamento e da
            atribuição do centro, ou a equivalente (a mesma descrição) no departamento dele; troque-a se precisar. Um centro sem departamento
            da DRE (estoque, investimento…) não recebe redistribuições.
          </li>
          <li>
            Na classificação de cada competência da vigência, os movimentos dos fornecedores marcados, nas contas e em qualquer dos departamentos marcados (nenhum: todos), valem divididos
            entre os centros, pelos percentuais: cada parte vai à Conta da DRE do centro dela, à unidade e ao rateio dele. As partes não passam
            pela verificação de departamento e atribuição. A redistribuição vale por cima das reclassificações e das contestações.
          </li>
          <li>Movimentos redistribuídos não podem ser contestados: no Cubo Contábil e na Pesquisa, a coluna Ações mostra a etiqueta Redistribuição, com os destinos (o centro, a conta e o percentual de cada parte).</li>
          <li>
            Ao gravar, as competências ainda não apuradas da vigência são reclassificadas; as apuradas só mudam se forem reapuradas, e as fechadas
            ficam como foram fechadas. Numa mesma conta, duas redistribuições ativas com um departamento em comum (ou uma delas em Todos) não podem ter
            um fornecedor em comum no mesmo período.
          </li>
          <li>A coluna Competências diz em quantas competências a regra já valeu; uma regra usada numa competência apurada ou fechada não se exclui: encerre a vigência.</li>
        </ul>
      }
      acoes={
        pode ? (
          <Button type="button" onClick={() => setAberto(null)} disabled={!opcoes.data} className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm">
            <Plus className="size-4" />
            Novo
          </Button>
        ) : null
      }
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={lista.isPending}
    >
      <DataTable<Redistribuicao>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={lista.isPending}
        error={lista.isError ? "Erro ao carregar as redistribuições." : null}
        emptyMessage="Nenhuma redistribuição de gastos cadastrada"
        emptyHint="Use “Novo” para cadastrar uma, ou ajuste os filtros para ver outros registros."
        columns={colunas.map((c) => c.rotulo)}
        renderRow={(r) => (
          <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
            <td className="px-4 py-3 text-sm font-medium text-gray-900">
              <div className="max-w-72 truncate" title={r.nome}>
                {r.nome}
              </div>
            </td>
            <td className="px-4 py-3 text-sm text-gray-900" title={r.departamentos.join("\n") || "Todos"}>
              {r.departamentos.join("; ") || "Todos"}
            </td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.contas.map((c) => c.rotulo).join("\n")}>
              {r.contas.length} {plural(r.contas.length, "conta", "contas")}
            </td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.fornecedores.join("\n")}>
              {r.fornecedores.length} {plural(r.fornecedores.length, "fornecedor", "fornecedores")}
            </td>
            <td className="px-4 py-3 text-sm text-gray-700">
              <ul className="space-y-0.5">
                {r.destinos.map((d) => (
                  <li key={d.centroCustoId} className="flex max-w-80 items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate" title={d.centro}>
                        {d.centro}
                      </div>
                      <div className="truncate text-xs text-gray-500" title={d.conta ?? "Sem Conta da DRE: a parte fica na conta do movimento"}>
                        {d.conta ?? "Sem Conta da DRE"}
                      </div>
                    </div>
                    <span className="font-medium whitespace-nowrap text-gray-900">{pct(d.percentual)}</span>
                  </li>
                ))}
              </ul>
            </td>
            <td className="px-4 py-3 text-sm whitespace-nowrap text-gray-700">{vigenciaTexto(r)}</td>
            <td className="px-4 py-3 text-right text-sm text-gray-700" title={r.competencias.join(", ") || "Ainda não valeu em nenhuma competência"}>
              {r.competencias.length}
            </td>
            <td className="px-4 py-3 text-sm text-gray-700">{r.ativo ? "Ativa" : "Inativa"}</td>
            {pode ? (
              <td className="w-12 px-2 py-3">
                <button type="button" onClick={() => setAberto(r)} disabled={!opcoes.data} title="Editar" className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900">
                  <Pencil className="size-4" />
                </button>
              </td>
            ) : null}
          </tr>
        )}
      />
      {aberto !== undefined && opcoes.data ? <RedistribuicaoDialog registro={aberto} opcoes={opcoes.data} pode={pode} onFechar={() => setAberto(undefined)} /> : null}
    </CadastroShell>
  );
}
