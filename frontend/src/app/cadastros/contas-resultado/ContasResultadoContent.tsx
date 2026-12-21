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
import { CadastroShell } from "../components/CadastroShell";
import { useEdicaoCadastro } from "../components/EdicaoCadastro";
import { ConsultarRm } from "../components/ConsultarRm";
import { RecarregarPlanilha } from "../components/RecarregarPlanilha";
import {
  cadastrosService,
  ROTULO_DO_TIPO_DE_VERIFICACAO,
  type ContaResultado,
} from "../services/cadastrosService";
import { useApenasAtivas } from "../components/ApenasAtivas";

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
  useRegistrarAcessoTela("/cadastros/contas-resultado");

  const edicao = useEdicaoCadastro("contas-resultado");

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
      comoUsar={
        <ul>
          <li>Use os filtros nos rótulos das colunas.</li>
          <li>
            A conta aparece pelo Reduzido e pela Descrição. A coluna Departamento, antes do Destino na DRE, mostra o departamento da conta: o
            filtro dela acha as contas de um departamento (as sem departamento aparecem com o traço).
          </li>
          <li>Use “Novo” para incluir; o lápis edita, e a exclusão fica dentro da edição.</li>
          <li>
            Na edição, o Departamento escolhe o grupo da DRE, e a Linha do DRE mostra só as linhas dele. Ao trocar o Departamento, fica a linha de mesma
            atribuição e descrição, quando ele tem uma. A atribuição da conta é a da linha: o nome da linha a traz, entre o departamento e a descrição, e
            a gravação a copia para a conta.
          </li>
          <li>
            Na Linha do DRE, a opção Sem Resultado (com qualquer Departamento, ou sem ele) deixa a conta fora da DRE: os movimentos dela não entram no
            resultado e não aparecem como pendência na Classificação dos fechamentos. Na lista, a conta aparece com o traço (—) das sintéticas no Destino
            na DRE; o filtro da coluna a acha por “Sem Resultado”.
          </li>
          <li>
            O Tipo de Verificação diz o que a Classificação dos fechamentos confere entre o centro de custo do lançamento e a conta: Departamento e
            Atribuição (o padrão), os dois; Só Departamento, só o departamento (a conta pode ir a centros de qualquer atribuição, sem a pendência
            &lt;ATR.!&gt;); Só Atribuição, só a atribuição (sem a pendência &lt;DEP.!&gt;); Por Unidade, só a unidade (a pendência &lt;UNI.!&gt;
            quando são diferentes): a de destino da Regra de Rateio do centro e a da Regra de Rateio da conta — Matriz (as regras Matriz e
            Estrutura), Filial (Filial, Alveolares e Estacas), Serviços (Montagem, Obras e Complementar), Despesas, RN, Extra-Operacional e Leben;
            a regra Unidade, pela filial do movimento. Os rateios entre unidades (Projeto, Produção, Metalurgia, Armadura e Acompanhamento) e o
            centro sem regra não se conferem; no Por Unidade, a conta precisa de uma Regra de Rateio de uma unidade. Ao gravar, as competências
            ainda não apuradas são reclassificadas; as apuradas, ao reapurar.
          </li>
          <li>
            A Regra de Rateio da conta (na edição, com as regras em ordem alfabética) vale para os movimentos sem centro de custo do cadastro (de obras, de centros fora do cadastro e sem
            centro): o destino na DRE e, nos Resultados por Linha, como chegam às linhas depois da tarefa e, nas obras, do Rateio sem Tarefa. A gravação é
            recusada quando nenhuma aba de resultado lê a combinação da Linha do DRE com o destino da regra: esses lançamentos ficariam fora do resultado,
            com a pendência Sem Aba de Resultado. O aviso lista as combinações que alguma aba lê, com as abas de cada uma; “Usar” põe a escolhida no
            formulário, para conferir e gravar.
          </li>
          <li>
            Numa conta de custo ou de despesa operacional, a Linha do DRE ganha as unidades da Regra de Rateio ao gravar (com os subtotais e os
            totais acima dela, na Estrutura da DRE): a Logística, por exemplo, leva a linha à Matriz e à Filial. A conferência das abas já conta com
            essas unidades.
          </li>
          <li>Ao gravar, as competências ainda não apuradas são reclassificadas; as apuradas só mudam se forem reapuradas.</li>
          <li>
            “Recarregar da Planilha” mostra o que muda em relação ao arquivo enviado antes de gravar. A mesma regra das abas de resultado vale ali: a recarga
            não se confirma se deixar uma conta numa combinação que nenhuma aba lê (o quadro vermelho diz as combinações permitidas, para corrigir a
            planilha); a conta que já estava assim e não muda aparece entre os avisos.
          </li>
          <li>
            “Consultar RM” lê o cadastro do TOTVS RM (só lê) e lista as diferenças com o deste exercício: o que falta no SIG, o que falta no RM e os
            campos diferentes, com o valor de cada lado. Ligadas pelo Reduzido; do RM sem conta no SIG, só as do grupo 3 (as da DRE). A descrição do SIG pode ser um nome da controladoria, de propósito: nesse caso, feche a edição sem gravar. O lápis (ou o +, no que falta no SIG) abre a edição com os valores do RM
            destacados: confira e grave. Depois de gravar, a consulta se refaz. O botão aparece para quem edita o cadastro.
          </li>
          <li>Marque “Apenas Ativas”, ao lado dos botões, para esconder os registros inativos.</li>
          <li>Com movimentos (lançamentos, valores apurados, registros das listas), o Reduzido e a exclusão ficam bloqueados: essas informações ligam o cadastro a outras telas. O motivo aparece na edição; os demais campos continuam editáveis.</li>
          <li>Mudar este cadastro com uma competência apurada e ainda não fechada pede reapurar (vale para todos os Cadastros Gerais): até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a mensagem diz quais competências reapurar.</li>
        </ul>
      }
      descricao="As contas de resultado, editáveis aqui. O departamento escolhe o grupo da DRE; a atribuição vem da linha de destino; o Tipo de Verificação diz o que a Classificação confere entre o centro e a conta."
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
