"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { DataTable } from "@/components/shared/DataTable";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { siglaNaTela } from "@/lib/siglaNaTela";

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
  type CentroCusto,
} from "@/app/cadastros-gerais/services/cadastrosService";
import { useApenasAtivas } from "@/app/cadastros-gerais/components/ApenasAtivas";

const ativoDoRegistro = (r: { ativo: boolean }) => r.ativo;

const POR_PAGINA_INICIAL = 50;
/** O cadastro inteiro vem de uma vez: o filtro e a ordem das colunas valem para todos os centros. */
const TODOS = 5000;

const COLUNAS: Coluna<CentroCusto>[] = [
  { chave: "codigo", rotulo: "Código RM", valor: (c) => c.codigoRM },
  { chave: "nome", rotulo: "Nome", valor: (c) => c.nomeRM },
  { chave: "controladoria", rotulo: "Controladoria", valor: (c) => c.nomeControladoria },
  { chave: "departamento", rotulo: "Departamento", valor: (c) => c.departamento },
  { chave: "atribuicao", rotulo: "Atribuição", valor: (c) => c.atribuicao },
  { chave: "rateio", rotulo: "Regra de Rateio", valor: (c) => c.rateio ?? c.balde },
];
const EDITAR: Coluna<CentroCusto> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

export function CentrosCustoContent() {
  useRegistrarAcessoTela("/cadastros-gerais/contabil/centros-de-custo");

  const edicao = useEdicaoCadastro("centros-custo");
  const podeRecarregar = usePodeRecarregarPlanilha();

  const { data, isPending, isError } = useQuery({
    queryKey: ["cadastros", "centros-custo", TODOS],
    queryFn: () => cadastrosService.centrosCusto({ pagina: 1, porPagina: TODOS }),
    placeholderData: keepPreviousData,
  });
  const colunas = useMemo(() => (edicao.pode ? [...COLUNAS, EDITAR] : COLUNAS), [edicao.pode]);
  const ativas = useApenasAtivas(data?.itens, ativoDoRegistro);
  const tabela = useTabelaFiltravel(ativas.itens, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });

  return (
    <CadastroShell
      apenasAtivas={ativas.controle}
      titulo="Centros de Custo"
      exportar={<ExportarTabela titulo="Cadastros · Centros de Custo" colunas={colunas} linhas={tabela.filtradas} />}
      tour={etapasPara(
        [
          {
            titulo: "Centros de Custo",
            texto:
              "Os centros de custo do exercício, com o departamento, a atribuição e a Regra de Rateio de cada um. A classificação dos lançamentos do Fechamento Mensal usa este cadastro.",
          },
          etapaDasAbas("Contábil"),
          etapaDaTabela(
            "O Código RM liga o centro ao TOTVS RM, e a Controladoria é o nome dele nos Resultados. A Regra de Rateio diz para onde vai o custo do centro na DRE e como chega às linhas; sem ela, vale a da conta do movimento.",
          ),
          etapaDoConsultarRm("ligados pelo Código RM"),
          ...(podeRecarregar ? [ETAPA_DA_RECARGA] : []),
          etapaDoNovo("Novo", "Inclui um centro de custo, com o departamento, a atribuição e a Regra de Rateio."),
          etapaDoEditar(
            "O lápis edita o centro; a exclusão fica dentro da edição. Com movimentos, o Código RM e a exclusão ficam bloqueados, e a edição diz o motivo.",
          ),
          etapaApenasAtivas(),
          {
            titulo: "Controladoria",
            texto:
              "O nome da Controladoria muda também com movimentos: o realizado e as lotações importadas do grupo passam ao nome novo. Os cenários analíticos ficam com o nome deles.",
          },
          ETAPA_DA_RECLASSIFICACAO,
        ],
        edicao.pode,
      )}
      acoes={
        <div className="flex items-center gap-2">
          {edicao.pode ? <ConsultarRm entidade="centros-custo" /> : null}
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
      <DataTable<CentroCusto>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={isPending}
        error={isError ? "Erro ao carregar os centros de custo." : null}
        emptyMessage="Nenhum centro de custo encontrado"
        emptyHint="Ajuste os filtros para ver outros registros."
        columns={[
          "Código RM",
          "Nome",
          "Controladoria",
          "Departamento",
          "Atribuição",
          "Regra de Rateio",
          ...edicao.colunaEditar,
        ]}
        renderRow={(item) => (
          <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50">
            <td className="px-4 py-3 text-sm font-medium text-gray-900">
              {item.codigoRM ?? (
                <span
                  className="text-gray-400"
                  title="Centro mantido só pela controladoria, sem correspondente no ERP"
                >
                  sem código
                </span>
              )}
            </td>
            <td className="px-4 py-3 text-sm text-gray-900">
              <div className="break-words" title={item.nomeRM}>
                {item.nomeRM}
              </div>
            </td>
            <td className="px-4 py-3 text-sm text-gray-600">
              <div className="break-words" title={item.nomeControladoria ?? undefined}>
                {item.nomeControladoria ?? "—"}
              </div>
            </td>
            <td className="px-4 py-3 text-sm text-gray-600">
              <div className="break-words" title={item.departamento ?? undefined}>
              {item.departamento ?? "—"}
              {/* A sigla só quando o nome não a traz ("DESPESAS ADMINISTRATIVAS (DA)" já traz); como a tela a chama (03/12/2026: CP, e não CPP). */}
              {item.departamentoSigla && !item.departamento?.includes(`(${siglaNaTela(item.departamentoSigla)})`) ? (
                <span className="ml-1 text-xs text-gray-400">({siglaNaTela(item.departamentoSigla)})</span>
              ) : null}
              </div>
            </td>
            <td className="px-4 py-3 text-sm text-gray-600">
              {item.atribuicao ?? "—"}
            </td>
            <td className="px-4 py-3 text-sm">
              {item.rateio ?? (item.balde ? <BaldeBadge balde={item.balde} /> : <span className="text-gray-400">—</span>)}
            </td>
            {edicao.pode ? <td className="w-12 px-2 py-3">{edicao.botaoEditar(item.id)}</td> : null}
          </tr>
        )}
      />
      {edicao.dialogo}
    </CadastroShell>
  );
}
