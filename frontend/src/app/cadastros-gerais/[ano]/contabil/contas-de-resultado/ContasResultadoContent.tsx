"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { DataTable } from "@/components/shared/DataTable";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { BaldeBadge } from "@/components/shared/BaldeBadge";
import { CadastroShell } from "@/app/cadastros-gerais/components/CadastroShell";
import { useEdicaoCadastro } from "@/app/cadastros-gerais/components/EdicaoCadastro";
import { ConsultarRm } from "@/app/cadastros-gerais/components/ConsultarRm";
import { RecarregarPlanilha, usePodeRecarregarPlanilha } from "@/app/cadastros-gerais/components/RecarregarPlanilha";
import {
  ETAPA_DA_RECARGA,
  ETAPA_DA_RECLASSIFICACAO,
  etapaApenasAtivas,
  etapaDasAbas,
  etapaDaTabela,
  etapaDoConsultarRm,
  etapaDoEditar,
  etapaDoNovo,
  etapasPara,
} from "@/app/cadastros-gerais/components/etapasDoCadastro";
import {
  cadastrosService,
  ROTULO_DO_TIPO_DE_VERIFICACAO,
  type ContaResultado,
} from "@/app/cadastros-gerais/services/cadastrosService";
import { useApenasAtivas } from "@/app/cadastros-gerais/components/ApenasAtivas";

const ativoDoRegistro = (r: { ativo: boolean }) => r.ativo;

const POR_PAGINA_INICIAL = 50;
/** O cadastro inteiro vem de uma vez: o filtro e a ordem das colunas valem para todas as contas. */
const TODOS = 5000;

const COLUNAS: Coluna<ContaResultado>[] = [
  // Sem a Conta (21/12/2026, base teste 3600, pedido do Adão): o Reduzido e a Descrição a identificam; o Departamento, antes do
  // Destino na DRE, acha as contas de um departamento pelo filtro (as da Logística, no CF).
  { chave: "reduzido", rotulo: "Reduzido", valor: (c) => c.reduzido },
  { chave: "descricao", rotulo: "Descrição", valor: (c) => c.descricao },
  { chave: "tipo", rotulo: "Tipo", valor: (c) => (c.tipoConta === "ANALITICA" ? "Analítica" : "Sintética") },
  { chave: "departamento", rotulo: "Departamento", valor: (c) => c.departamento },
  {
    chave: "destino",
    rotulo: "Destino na DRE",
    // A analítica sem destino aparece como "sem destino", para achar as pendências pelo filtro; a Sem Resultado, com o
    // traço das sintéticas, filtra por "Sem Resultado" (13/11/2026).
    valor: (c) => c.linhaDRE?.descricao ?? (c.semResultado ? "Sem Resultado" : c.tipoConta === "ANALITICA" ? "sem destino" : null),
  },
  // O Tipo de Verificação (09/12/2026): o que a Classificação confere entre o centro e a conta.
  { chave: "tipoVerificacao", rotulo: "Tipo de Verificação", valor: (c) => ROTULO_DO_TIPO_DE_VERIFICACAO[c.tipoVerificacao] },
  { chave: "rateio", rotulo: "Regra de Rateio", valor: (c) => c.rateio ?? c.balde },
];
const EDITAR: Coluna<ContaResultado> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

export function ContasResultadoContent() {
  useRegistrarAcessoTela("/cadastros-gerais/contabil/contas-de-resultado");

  const edicao = useEdicaoCadastro("contas-resultado");
  const podeRecarregar = usePodeRecarregarPlanilha();

  const { data, isPending, isError } = useQuery({
    queryKey: ["cadastros", "contas-resultado", TODOS],
    queryFn: () =>
      cadastrosService.contasResultado({
        pagina: 1,
        porPagina: TODOS,
      }),
    placeholderData: keepPreviousData,
  });
  const colunas = useMemo(() => (edicao.pode ? [...COLUNAS, EDITAR] : COLUNAS), [edicao.pode]);
  const ativas = useApenasAtivas(data?.itens, ativoDoRegistro);
  const tabela = useTabelaFiltravel(ativas.itens, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  return (
    <CadastroShell
      apenasAtivas={ativas.controle}
      titulo="Contas de Resultado"
      exportar={<ExportarTabela titulo="Cadastros · Contas de Resultado" colunas={colunas} linhas={tabela.filtradas} />}
      tour={etapasPara(
        [
          {
            titulo: "Contas de Resultado",
            texto:
              "As contas de resultado do exercício. O Departamento escolhe o grupo da DRE, a Linha do DRE dá o destino e a atribuição da conta, e o Tipo de Verificação diz o que a Classificação confere entre o centro e a conta.",
          },
          etapaDasAbas("Contábil"),
          etapaDaTabela(
            "A conta aparece pelo Reduzido e pela Descrição, com o Departamento e o Destino na DRE. A analítica sem destino aparece em amarelo: é uma pendência do fechamento; a Sem Resultado, com o traço.",
          ),
          {
            titulo: "Tipo de Verificação",
            texto:
              "Departamento e Atribuição, o padrão, confere os dois; Só Departamento e Só Atribuição conferem um deles; Por Unidade confere a unidade das Regras de Rateio do centro e da conta.",
          },
          {
            titulo: "Regra de Rateio",
            texto:
              "A Regra de Rateio da conta vale para os movimentos sem centro de custo do cadastro. A gravação é recusada quando nenhuma aba de resultado lê a combinação da Linha do DRE com a regra: o aviso sugere as que alguma aba lê.",
          },
          etapaDoConsultarRm("ligadas pelo Reduzido"),
          ...(podeRecarregar ? [ETAPA_DA_RECARGA] : []),
          etapaDoNovo("Novo", "Inclui uma conta de resultado."),
          etapaDoEditar(
            "O lápis edita a conta; a exclusão fica dentro da edição. Na edição, a Linha do DRE mostra só as linhas do Departamento, e Sem Resultado deixa a conta fora da DRE.",
          ),
          etapaApenasAtivas(),
          ETAPA_DA_RECLASSIFICACAO,
        ],
        edicao.pode,
      )}
      acoes={
        <div className="flex items-center gap-2">
          {edicao.pode ? <ConsultarRm entidade="contas-resultado" /> : null}
          <RecarregarPlanilha />
          {edicao.botaoNovo}
        </div>
      }
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={isPending}
    >
      <DataTable<ContaResultado>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={isPending}
        error={isError ? "Erro ao carregar as contas de resultado." : null}
        emptyMessage="Nenhuma conta encontrada"
        emptyHint="Ajuste os filtros para ver outros registros."
        columns={[
          "Reduzido",
          "Descrição",
          "Tipo",
          "Departamento",
          "Destino na DRE",
          "Tipo de Verificação",
          "Regra de Rateio",
          ...edicao.colunaEditar,
        ]}
        renderRow={(item) => {
          // Conta analítica sem destino na DRE não entra na apuração — é a
          // pendência que impede o fechamento da competência (RF006). A Sem Resultado (13/11/2026) não é pendência: o traço.
          const pendente = item.tipoConta === "ANALITICA" && !item.linhaDRE && !item.semResultado;

          return (
            <tr
              key={item.id}
              className="border-b border-gray-100 hover:bg-gray-50"
            >
              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                {item.reduzido}
              </td>
              <td className="px-4 py-3 text-sm text-gray-900">
                {item.descricao}
              </td>
              <td className="px-4 py-3 text-xs text-gray-600">
                {item.tipoConta === "ANALITICA" ? "Analítica" : "Sintética"}
              </td>
              <td className="px-4 py-3 text-sm text-gray-600">
                {item.departamento ?? <span className="text-gray-400">—</span>}
              </td>
              <td className="px-4 py-3 text-sm">
                {item.linhaDRE ? (
                  <span className="text-gray-900">{item.linhaDRE.descricao}</span>
                ) : pendente ? (
                  <span className="inline-flex items-center gap-1 text-yellow-800">
                    <AlertTriangle className="size-3.5" />
                    sem destino
                  </span>
                ) : (
                  <span className="text-gray-400" title={item.semResultado ? "Sem Resultado" : undefined}>
                    —
                  </span>
                )}
              </td>
              <td className="px-4 py-3 text-sm text-gray-600">{ROTULO_DO_TIPO_DE_VERIFICACAO[item.tipoVerificacao]}</td>
              <td className="px-4 py-3 text-sm">
                {item.rateio ?? <BaldeBadge balde={item.balde} />}
              </td>
              {edicao.pode ? <td className="w-12 px-2 py-3">{edicao.botaoEditar(item.id)}</td> : null}
            </tr>
          );
        }}
      />
      {edicao.dialogo}
    </CadastroShell>
  );
}
