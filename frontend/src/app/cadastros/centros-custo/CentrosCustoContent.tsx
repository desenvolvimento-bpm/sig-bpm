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
import { CadastroShell } from "../components/CadastroShell";
import { useEdicaoCadastro } from "../components/EdicaoCadastro";
import { ConsultarRm } from "../components/ConsultarRm";
import { RecarregarPlanilha } from "../components/RecarregarPlanilha";
import {
  cadastrosService,
  type CentroCusto,
} from "../services/cadastrosService";
import { useApenasAtivas } from "../components/ApenasAtivas";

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
  useRegistrarAcessoTela("/cadastros/centros-custo");

  const edicao = useEdicaoCadastro("centros-custo");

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
      comoUsar={
        <ul>
          <li>Use os filtros nos rótulos das colunas.</li>
          <li>Use “Novo” para incluir; o lápis edita, e a exclusão fica dentro da edição.</li>
          <li>Ao gravar, as competências ainda não apuradas são reclassificadas; as apuradas só mudam se forem reapuradas.</li>
          <li>
            A Regra de Rateio do centro (na edição) diz para onde vai o custo dele na DRE — a unidade e a aba — e, nos Resultados por Linha, como chega
            às linhas depois da tarefa (Paramétrico, Resultados, Fixo ou Unidade). As regras ficam em Cadastros Gerais › Controladoria › Regras de
            Rateio; a lista da edição traz as que a DRE divide entre as unidades, em ordem alfabética. O centro sem Regra de Rateio segue a da conta do movimento, como
            os centros de obra (1.98 e 1.99).
          </li>
          <li>
            “Recarregar da Planilha” mostra o que muda em relação ao arquivo enviado antes de gravar. O que impede a recarga (uma linha da DRE em uso que
            sairia, uma conta que nenhuma aba de resultado leria) aparece num quadro vermelho, e a confirmação fica bloqueada até a planilha ser corrigida.
          </li>
          <li>
            “Consultar RM” lê o cadastro do TOTVS RM (só lê) e lista as diferenças com o deste exercício: o que falta no SIG, o que falta no RM e os
            campos diferentes, com o valor de cada lado. Ligados pelo Código RM; o centro sem código acha o do RM de mesmo nome (o código vem do RM). Ficam de fora os centros de obra (1.98 e 1.99), os de outras coligadas e os inativos no RM que o SIG não tem. O lápis (ou o +, no que falta no SIG) abre a edição com os valores do RM
            destacados: confira e grave. Depois de gravar, a consulta se refaz. O botão aparece para quem edita o cadastro.
          </li>
          <li>Marque “Apenas Ativas”, ao lado dos botões, para esconder os registros inativos.</li>
          <li>Com movimentos (lançamentos, valores apurados, registros das listas), o Código RM e a exclusão ficam bloqueados: o código liga o cadastro a outras telas. O motivo aparece na edição; os demais campos continuam editáveis.</li>
          <li>
            O Centro de Custo (Controladoria) muda também com movimentos: o realizado (todas as competências, também as fechadas) passa ao nome novo, e as
            lotações importadas do grupo (Listas / Quadro de Lotação) vão junto — mude o nome também na planilha antes de importar. Os cenários analíticos
            ficam com o nome deles (para trocar, Configurações / Centros de Custo de cada cenário); os Resultados ligam os dois pelo Código RM. A mensagem
            depois de gravar diz o que mudou.
          </li>
          <li>Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais): até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a mensagem diz quais competências reapurar.</li>
        </ul>
      }
      descricao="Os centros de custo, editáveis aqui. O departamento é o do cadastro; a sigla vem dele."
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
