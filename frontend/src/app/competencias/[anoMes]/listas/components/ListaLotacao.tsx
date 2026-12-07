"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { DataTable } from "@/components/shared/DataTable";
import { FaixaIndicadores } from "@/components/shared/FaixaIndicadores";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";

import { AvisoCongelado } from "../../../components/AvisoCongelado";
import { inteiro, lerAnoMes } from "../../utils/formatacao";
import { LISTA_LOTACAO, listasService, mensagemDeErro, type CentroDaLotacao } from "../services/listasService";
import { useAbasDasListas } from "./useAbasDasListas";

const ABA = "Quadro de Lotação do SIG BPM 2026 - LISTAS REALIZADO (OPERAÇÃO)";

/** As colunas, com os filtros e a ordem nos rótulos, como nas demais listas. */
const COLUNAS: Coluna<CentroDaLotacao>[] = [
  { chave: "centroCusto", rotulo: "Centro de Custo", valor: (c) => c.centroCusto },
  { chave: "grupo", rotulo: "Grupo no Cadastro", valor: (c) => c.grupo ?? "Sem grupo" },
  { chave: "unidade", rotulo: "Unidade", valor: (c) => c.unidade, classe: "w-px" },
  { chave: "departamento", rotulo: "Departamento", valor: (c) => c.departamento, classe: "w-px" },
  { chave: "atribuicao", rotulo: "Atribuição", valor: (c) => c.atribuicao, classe: "w-px" },
  { chave: "clt", rotulo: "CLT", tipo: "numero", alinhamento: "direita", valor: (c) => c.clt, texto: (c) => inteiro(c.clt), classe: "w-24" },
  { chave: "pj", rotulo: "PJ", tipo: "numero", alinhamento: "direita", valor: (c) => c.pj, texto: (c) => inteiro(c.pj), classe: "w-24" },
  { chave: "total", rotulo: "Total", tipo: "numero", alinhamento: "direita", valor: (c) => c.total, texto: (c) => inteiro(c.total), classe: "w-24" },
];

/**
 * A aba Quadro de Lotação das Listas (19/10/2026): os colaboradores do mês por centro de custo (CLT e PJ), importados da
 * aba de mesmo nome do LISTAS REALIZADO (OPERAÇÃO) ou apurados da Gestão de Colaboradores (o Apurar da linha Quadro de
 * Lotação em Importações). Só consulta: não entra na apuração, nos indicadores de quadro de lotação do mês (aba
 * Administrativo) nem nos Cenários Analíticos (os colaboradores deles vêm só do QL Realizado da Gestão de Colaboradores,
 * 12/11/2026). O Grupo no Cadastro é o Nome Controladoria de um centro ativo com o mesmo nome (lotacaoDosCentros.ts).
 * Só leitura: corrige-se no arquivo, reimportado em Importações, ou apurando de novo.
 */
export function ListaLotacao() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/competencias/${anoMes}/listas/${LISTA_LOTACAO.slug}`);
  const periodo = lerAnoMes(anoMes);
  const abas = useAbasDasListas(anoMes);
  const dados = useQuery({ queryKey: ["listas", anoMes, LISTA_LOTACAO.slug], queryFn: () => listasService.lotacao(anoMes), enabled: periodo !== null });
  const d = dados.data;
  const tabela = useTabelaFiltravel(d?.itens, COLUNAS);
  const fechada = d?.competencia.status === "FECHADA";
  const semGrupo = d?.itens.filter((c) => !c.grupo) ?? [];

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Listas Operacionais"
        exportar={<ExportarTabela titulo={`Listas Operacionais · Quadro de Lotação · ${anoMes.slice(5)}/${anoMes.slice(0, 4)}`} colunas={COLUNAS} linhas={tabela.filtradas} />}
        selo={fechada ? <AvisoCongelado anoMes={anoMes} fechada oQue="das listas" /> : null}
        comoUsar={
          <ul>
            <li>Escolha a lista nas abas e use os filtros nos rótulos das colunas.</li>
            <li>A faixa de indicadores traz os colaboradores do mês: o Total, CLT e PJ, e quantos centros de custo.</li>
            <li>
              A lista não se digita: vem da importação da aba {ABA} ou do Apurar da linha Quadro de Lotação em Importações (a Gestão de Colaboradores).
              Para corrigi-la, reimporte o arquivo ou apure de novo em Importações, com a competência aberta.
            </li>
            <li>
              O Grupo no Cadastro é o Nome Controladoria do cadastro Centros de Custo igual ao Centro de Custo da linha (sem diferença de acentos,
              maiúsculas e espaços repetidos), entre os centros ativos. “Sem grupo” é um nome sem par no cadastro: confira a grafia no arquivo, por
              exemplo o espaço antes do parêntese, e reimporte.
            </li>
          </ul>
        }
        sobre={
          <p>
            Os colaboradores do mês por centro de custo, CLT e PJ, importados da aba {ABA} ou apurados da Gestão de Colaboradores. A lista é só de
            consulta: não entra na apuração, não muda os indicadores de quadro de lotação do mês, que seguem a aba Indicadores (Admin.) (aba
            Administrativo), e não alimenta os Cenários Analíticos, cujos colaboradores vêm do QL Realizado da Gestão de Colaboradores. De 01 a 08/2026,
            a lista entrou por uma carga retroativa, sem reabrir as competências.
          </p>
        }
      />

      <Abas rotulo="Listas" ativa={LISTA_LOTACAO.slug} abas={abas} />

      {d && !d.importacao ? (
        <div className="rounded-sm border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900">
          A aba {ABA} ainda não foi importada neste mês.{" "}
          <Link href={`/competencias/${anoMes}/importar`} className="font-medium underline underline-offset-2">
            Ir para Importações
          </Link>
        </div>
      ) : null}

      {d && semGrupo.length > 0 ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-2 text-sm text-gray-700">
          Sem grupo no cadastro Centros de Custo: {semGrupo.map((c) => c.centroCusto).join(", ")}. O nome não corresponde ao Nome Controladoria de
          nenhum centro ativo: confira a grafia no arquivo, por exemplo o espaço antes do parêntese, e reimporte o mês.
        </p>
      ) : null}

      {d && d.itens.length > 0 ? (
        <FaixaIndicadores
          itens={[
            { rotulo: "Colaboradores: Total", rotuloAntes: true, valor: inteiro(d.totais.total) },
            { rotulo: "CLT", rotuloAntes: true, valor: inteiro(d.totais.clt) },
            { rotulo: "PJ", rotuloAntes: true, valor: inteiro(d.totais.pj) },
            { rotulo: "Centros de Custo", rotuloAntes: true, valor: inteiro(d.itens.length) },
          ]}
        />
      ) : null}

      <QuadroTabela>
        <DataTable<CentroDaLotacao>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={dados.isPending}
          error={dados.isError ? mensagemDeErro(dados.error, "Erro ao carregar a lista.") : null}
          emptyMessage="Nenhum centro de custo nesta competência"
          emptyHint="Importe a aba Quadro de Lotação em Importações."
          columns={COLUNAS.map((c) => c.rotulo)}
          renderRow={(c) => (
            <tr key={c.id} className="border-b border-gray-100 hover:bg-gray-50" title={`Linha ${c.linhaArquivo} do arquivo importado`}>
              <td className="px-4 py-2 text-sm font-medium text-gray-900">{c.centroCusto}</td>
              <td className="px-4 py-2 text-sm text-gray-600">{c.grupo ?? <span className="text-red-700">Sem grupo</span>}</td>
              <td className="px-4 py-2 text-sm whitespace-nowrap text-gray-600">{c.unidade ?? "—"}</td>
              <td className="px-4 py-2 text-sm whitespace-nowrap text-gray-600">{c.departamento ?? "—"}</td>
              <td className="px-4 py-2 text-sm whitespace-nowrap text-gray-600">{c.atribuicao ?? "—"}</td>
              <td className="px-4 py-2 text-right text-sm whitespace-nowrap text-gray-600">{inteiro(c.clt)}</td>
              <td className="px-4 py-2 text-right text-sm whitespace-nowrap text-gray-600">{inteiro(c.pj)}</td>
              <td className="px-4 py-2 text-right text-sm whitespace-nowrap text-gray-600">{inteiro(c.total)}</td>
            </tr>
          )}
        />
      </QuadroTabela>
    </div>
  );
}
