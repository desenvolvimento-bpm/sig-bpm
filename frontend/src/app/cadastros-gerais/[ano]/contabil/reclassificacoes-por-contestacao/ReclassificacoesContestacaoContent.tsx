"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";

import { DataTable } from "@/components/shared/DataTable";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { CadastroShell } from "@/app/cadastros-gerais/components/CadastroShell";
import { ETAPA_DA_RECLASSIFICACAO, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapasPara } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { moeda } from "@/app/cadastros-gerais/[ano]/contabil/reclassificacoes-por-item/ProdutosDialog";
import { vigenciaTexto } from "@/app/cadastros-gerais/services/redistribuicoesService";
import {
  reclassificacoesContestacaoService,
  type CentroDaReclassificacaoContestacao,
  type ContaDaReclassificacaoContestacao,
  type ReclassificacaoContestacao,
} from "@/app/cadastros-gerais/services/reclassificacoesContestacaoService";
import { ReclassificacaoContestacaoDialog } from "./ReclassificacaoContestacaoDialog";

const POR_PAGINA_INICIAL = 50;
const centroTexto = (c: CentroDaReclassificacaoContestacao) => `${c.codigoRM ?? "sem código"} · ${c.nomeRM}`;
const contaTexto = (c: ContaDaReclassificacaoContestacao) => `${c.reduzido} · ${c.descricao}`;
/** O novo, ou "O mesmo" quando não muda (só a conta ou só o centro muda). */
const centroNovoTexto = (r: ReclassificacaoContestacao) => (r.centroNovoId === r.centroAntigoId ? "O mesmo" : centroTexto(r.centroNovo));
const contaNovaTexto = (r: ReclassificacaoContestacao) => (r.contaNovaId === r.contaAntigaId ? "A mesma" : contaTexto(r.contaNova));

const COLUNAS: Coluna<ReclassificacaoContestacao>[] = [
  { chave: "contestacao", rotulo: "Contestação", tipo: "numero", valor: (r) => r.numeroDaContestacao, texto: (r) => (r.numeroDaContestacao ? `Nº ${r.numeroDaContestacao}` : "—") },
  { chave: "fornecedor", rotulo: "Fornecedor", valor: (r) => r.fornecedor },
  { chave: "centroAntigo", rotulo: "Centro de Custo Antigo", valor: (r) => centroTexto(r.centroAntigo) },
  { chave: "centroNovo", rotulo: "Centro de Custo Novo", valor: centroNovoTexto },
  { chave: "contaAntiga", rotulo: "Conta de Resultado Antiga", valor: (r) => contaTexto(r.contaAntiga) },
  { chave: "contaNova", rotulo: "Conta de Resultado Nova", valor: contaNovaTexto },
  { chave: "vigencia", rotulo: "Vigência", valor: (r) => r.vigenciaInicio, texto: vigenciaTexto },
  // As competências em que a regra valeu ficam embaixo do valor, na tela (a largura útil); o Exportar as tem numa coluna.
  { chave: "valor", rotulo: "Valor Reclassificado", valor: (r) => r.valor, texto: (r) => moeda(r.valor), tipo: "numero", alinhamento: "direita" },
];
const COMPETENCIAS: Coluna<ReclassificacaoContestacao> = { chave: "competencias", rotulo: "Competências", valor: (r) => r.competencias.join(", ") };
const EDITAR: Coluna<ReclassificacaoContestacao> = { chave: "editar", rotulo: "", semFiltro: true, classe: "w-12" };

/** Um centro ou uma conta: o código e o nome e, embaixo, o departamento ou a linha da DRE; o texto longo quebra a linha. */
function Item({ codigo, nome, detalhe, igual }: { codigo: string; nome: string; detalhe?: string | null; igual?: string }) {
  if (igual) return <span className="text-gray-400">{igual}</span>;
  return (
    <div>
      <div className="break-words text-gray-900" title={`${codigo} · ${nome}`}>
        <span className="font-medium">{codigo}</span> <span className="text-gray-600">· {nome}</span>
      </div>
      {detalhe ? (
        <div className="text-xs break-words text-gray-500" title={detalhe}>
          {detalhe}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Cadastros Gerais › Contábil › Reclassificações por Contestação (14/12/2026, pedido do Adão): as regras criadas pela ação Criar
 * Reclassificação da tela Validações das Contestações de Gastos. Nas competências da vigência, os movimentos do fornecedor no centro de custo
 * e na conta de resultado antigos (os do balancete) valem no centro e na conta novos.
 */
export function ReclassificacoesContestacaoContent() {
  useRegistrarAcessoTela("/cadastros-gerais/contabil/reclassificacoes-por-contestacao");
  const { hasPermission } = usePermissions();
  const pode = hasPermission("cadastro_contabil.reclassificacoes_contestacao:editar");
  const [aberto, setAberto] = useState<ReclassificacaoContestacao | null>(null);

  const lista = useQuery({ queryKey: ["cadastros", "reclassificacoes-contestacao", "lista"], queryFn: reclassificacoesContestacaoService.listar });
  const colunas = useMemo(() => (pode ? [...COLUNAS, EDITAR] : COLUNAS), [pode]);
  const tabela = useTabelaFiltravel(lista.data, colunas, { porPaginaInicial: POR_PAGINA_INICIAL });
  const colunasDoExportar = [...COLUNAS, COMPETENCIAS];

  return (
    <CadastroShell
      titulo="Reclassificações por Contestação"
      exportar={<ExportarTabela titulo="Cadastros · Contábil · Reclassificações por Contestação" colunas={colunasDoExportar} linhas={tabela.filtradas} />}
      tour={etapasPara(
        [
          {
            titulo: "Reclassificações por Contestação",
            texto:
              "Nas competências da vigência, os movimentos do fornecedor no centro de custo e na conta de resultado antigos vão para o centro e a conta novos, a cada fechamento ou reapuração. As regras nascem das contestações.",
          },
          etapaDasAbas("Contábil"),
          etapaDaTabela(
            "Cada regra com a contestação de origem, o fornecedor, o centro de custo e a conta antigos e os novos (O mesmo ou A mesma quando não mudam), a vigência e o Valor Reclassificado, com as competências em que já valeu; o Exportar traz as competências numa coluna.",
          ),
          {
            titulo: "Criar Reclassificação",
            texto:
              "Na tela Validações das Contestações de Gastos, o menu Ações da contestação de um movimento inteiro tem Criar Reclassificação: o modal vem com os campos da contestação, e o Gravar traz a regra para esta aba.",
          },
          etapaDoEditar(
            "O lápis edita o centro de custo novo, a conta nova e a vigência; o fornecedor, o centro e a conta antigos, os da contestação, ficam bloqueados. A exclusão fica dentro da edição.",
          ),
          {
            titulo: "Regras por Cima",
            texto:
              "A regra vale por cima das Reclassificações por Conta e por Fornecedor. A Redistribuição de Gastos e a contestação própria do movimento valem por cima dela, e o movimento reclassificado não pode ser contestado.",
          },
          ETAPA_DA_RECLASSIFICACAO,
        ],
        pode,
      )}
      total={tabela.total}
      pagina={tabela.pagina}
      porPagina={tabela.porPagina}
      onPorPaginaChange={tabela.setPorPagina}
      onPaginaChange={tabela.setPagina}
      carregando={lista.isPending}
    >
      <DataTable<ReclassificacaoContestacao>
        data={tabela.visiveis}
        cabecalho={tabela.cabecalho}
        filtrosAtivos={tabela.ativos}
        onLimparFiltros={tabela.limpar}
        isLoading={lista.isPending}
        error={lista.isError ? "Erro ao carregar as reclassificações por contestação." : null}
        emptyMessage="Nenhuma reclassificação por contestação cadastrada"
        emptyHint="Crie uma pelo menu Ações de uma contestação, na tela Validações das Contestações de Gastos, ou ajuste os filtros para ver outros registros."
        columns={colunas.map((c) => c.rotulo)}
        renderRow={(r) => (
          <tr key={r.id} className="border-b border-gray-100 align-top hover:bg-gray-50">
            <td className="px-3 py-3 text-sm whitespace-nowrap text-gray-900">{r.numeroDaContestacao ? `Nº ${r.numeroDaContestacao}` : <span className="text-gray-400">—</span>}</td>
            <td className="px-3 py-3 text-sm">
              <div className="font-medium break-words text-gray-900" title={r.fornecedor}>
                {r.fornecedor}
              </div>
            </td>
            <td className="px-3 py-3 text-sm">
              <Item codigo={r.centroAntigo.codigoRM ?? "sem código"} nome={r.centroAntigo.nomeRM} detalhe={r.centroAntigo.departamento} />
            </td>
            <td className="px-3 py-3 text-sm">
              <Item codigo={r.centroNovo.codigoRM ?? "sem código"} nome={r.centroNovo.nomeRM} detalhe={r.centroNovo.departamento} igual={r.centroNovoId === r.centroAntigoId ? "O mesmo" : undefined} />
            </td>
            <td className="px-3 py-3 text-sm">
              <Item codigo={r.contaAntiga.reduzido} nome={r.contaAntiga.descricao} detalhe={r.contaAntiga.linha ? `${r.contaAntiga.linha.grupo} · ${r.contaAntiga.linha.descricao}` : null} />
            </td>
            <td className="px-3 py-3 text-sm">
              <Item
                codigo={r.contaNova.reduzido}
                nome={r.contaNova.descricao}
                detalhe={r.contaNova.linha ? `${r.contaNova.linha.grupo} · ${r.contaNova.linha.descricao}` : null}
                igual={r.contaNovaId === r.contaAntigaId ? "A mesma" : undefined}
              />
            </td>
            <td className="px-3 py-3 text-sm whitespace-nowrap text-gray-700">{vigenciaTexto(r)}</td>
            <td
              className="px-3 py-3 text-right text-sm whitespace-nowrap text-gray-700"
              title={`${r.movimentos.toLocaleString("pt-BR")} ${plural(r.movimentos, "movimento reclassificado", "movimentos reclassificados")}${r.competencias.length ? ` em ${r.competencias.join(", ")}` : ""}`}
            >
              {moeda(r.valor)}
              <div className="text-xs text-gray-500">{r.competencias.length ? `${r.competencias.length} ${plural(r.competencias.length, "competência", "competências")}` : "Nenhuma competência"}</div>
            </td>
            {pode ? (
              <td className="w-12 px-2 py-3">
                <button type="button" data-tour="editar-registro" onClick={() => setAberto(r)} title="Editar" className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900">
                  <Pencil className="size-4" />
                </button>
              </td>
            ) : null}
          </tr>
        )}
      />
      {aberto ? <ReclassificacaoContestacaoDialog registro={aberto} origem={null} pode={pode} onFechar={() => setAberto(null)} /> : null}
    </CadastroShell>
  );
}
