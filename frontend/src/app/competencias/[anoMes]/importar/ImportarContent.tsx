"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Lock, Upload } from "lucide-react";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Carregando, ErroCarga, Vazio } from "@/components/shared/Estados";
import { Paginacao } from "@/components/shared/Paginacao";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { ImportarLoteDialog } from "./components/ImportarLoteDialog";
import { ResultadoImportacao } from "./components/ResultadoImportacao";
import { importacoesService, type Importacao, type StatusImportacao } from "./services/importacoesService";
import { dataHora, inteiro, lerAnoMes, ROTULO_TIPO } from "../utils/formatacao";

const botaoPrimario = "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm";

/**
 * Os arquivos de todo mês, na ordem do fechamento: todos obrigatórios para fechar a competência (17/10/2026). Depois deles,
 * sempre visíveis, os opcionais: a DRE do Comercial e o saldo inicial (antes, só apareciam quando importados no mês).
 */
const TIPOS_DO_MES = ["BALANCETE", "PROJETO", "PRODUCAO", "PRODUCAO_PISTA", "PRODUCAO_ARMADURA", "PRODUCAO_METALURGIA", "EXPEDICAO", "MONTAGEM", "ACOMPANHAMENTO", "MEDICAO", "DEVOLUCAO", "SAIDA", "QUADRO_LOTACAO", "INDICADORES_ADMIN", "INDICADORES_COMERCIAL", "REQUISICOES", "NOTAS_FISCAIS"];
/** Os Créditos de Impostos do mês: na lista, só sem o TOTVS RM configurado no servidor (com ele, Listas › Estornos de Impostos). */
const TIPO_CREDITOS = "CREDITOS_IMPOSTOS";
/** O Saldo do Estoque do mês (15/12/2026): só do TOTVS RM, opcional (sem ele, a apuração calcula o saldo pela produção e expedição). */
const TIPOS_DO_RM = ["ESTOQUE"];
const TIPOS_EVENTUAIS = ["DRE_COMERCIAL", "ESTOQUE_INICIAL"];
/** Os opcionais para o fechamento: os eventuais e, desde 19/11/2026 (pedido do Adão), as Devoluções e as Saídas. */
const TIPOS_OPCIONAIS = ["DEVOLUCAO", "SAIDA", ...TIPOS_DO_RM, ...TIPOS_EVENTUAIS];

const ESTILO_STATUS: Record<StatusImportacao, { classe: string; rotulo: string }> = {
  PROCESSANDO: { classe: "border-blue-200 bg-blue-50 text-blue-700", rotulo: "Processando" },
  CONCLUIDA: { classe: "border-green-200 bg-green-50 text-green-700", rotulo: "Concluída" },
  REJEITADA: { classe: "border-red-200 bg-red-50 text-red-700", rotulo: "Recusada" },
};

function Selo({ classe, children }: { classe: string; children: React.ReactNode }) {
  return <span className={`inline-block rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${classe}`}>{children}</span>;
}

/** O selo da importação; o rótulo também é o texto do filtro da coluna Situação. */
function estiloSituacao(imp: Importacao) {
  if (imp.comparacao && imp.status === "CONCLUIDA") return { classe: "border-yellow-200 bg-yellow-50 text-yellow-800", rotulo: "Comparação" };
  if (imp.substituidaEm) return { classe: "border-gray-200 bg-gray-50 text-gray-500", rotulo: "Substituída" };
  return ESTILO_STATUS[imp.status];
}

function StatusImportacaoBadge({ imp }: { imp: Importacao }) {
  const { classe, rotulo } = estiloSituacao(imp);
  return <Selo classe={classe}>{rotulo}</Selo>;
}

/** A importação de cada tipo que vale no mês e, se for mais recente, a última tentativa que não a substituiu (recusada ou comparação). */
/** `semRegistros` (17/10/2026): sem importação em vigor, mas com o arquivo recusado por não ter registros no mês — o mês sem movimento da lista, que conta como entregue para o fechamento. */
type Situacao = { tipo: string; vigente: Importacao | null; ultimaTentativa: Importacao | null; semRegistros: boolean };

function situacaoPorTipo(itens: Importacao[], tipos: string[]): Situacao[] {
  return tipos.map((tipo) => {
    const doTipo = itens.filter((i) => i.tipo === tipo); // a lista vem da mais recente para a mais antiga
    const vigente = doTipo.find((i) => !i.comparacao && !i.substituidaEm && i.status !== "REJEITADA") ?? null;
    const ultima = doTipo[0] ?? null;
    const semRegistros = !vigente && doTipo.some((i) => i.status === "REJEITADA" && !i.comparacao && !!i.motivoRejeicao?.includes("não tem registros de"));
    return { tipo, vigente, ultimaTentativa: ultima && ultima !== vigente ? ultima : null, semRegistros };
  });
}

const instante = (iso: string) => new Date(iso).getTime();

const COLUNAS_VIGOR: Coluna<Situacao>[] = [
  { chave: "tipo", rotulo: "Tipo", valor: (s) => ROTULO_TIPO[s.tipo] ?? s.tipo },
  { chave: "arquivo", rotulo: "Arquivo", valor: (s) => s.vigente?.nomeArquivo },
  {
    chave: "importadoEm",
    rotulo: "Importado em",
    tipo: "data",
    valor: (s) => (s.vigente ? instante(s.vigente.importadoEm) : null),
    texto: (s) => (s.vigente ? dataHora(s.vigente.importadoEm) : null),
  },
  { chave: "por", rotulo: "Por", valor: (s) => s.vigente?.usuario?.nome },
  { chave: "aceitas", rotulo: "Aceitas", tipo: "numero", alinhamento: "direita", valor: (s) => s.vigente?.linhasAceitas, texto: (s) => (s.vigente ? inteiro(s.vigente.linhasAceitas) : null) },
  {
    chave: "rejeitadas",
    rotulo: "Rejeitadas",
    tipo: "numero",
    alinhamento: "direita",
    valor: (s) => s.vigente?.linhasRejeitadas,
    texto: (s) => (s.vigente ? inteiro(s.vigente.linhasRejeitadas) : null),
  },
  { chave: "situacao", rotulo: "Situação", valor: (s) => (s.vigente ? estiloSituacao(s.vigente).rotulo : s.semRegistros ? "Sem Registros no Mês" : "Não Importado") },
  { chave: "acoes", rotulo: "", semFiltro: true },
];

const COLUNAS_HISTORICO: Coluna<Importacao>[] = [
  { chave: "quando", rotulo: "Quando", tipo: "data", valor: (i) => instante(i.importadoEm), texto: (i) => dataHora(i.importadoEm) },
  { chave: "tipo", rotulo: "Tipo", valor: (i) => ROTULO_TIPO[i.tipo] ?? i.tipo },
  { chave: "arquivo", rotulo: "Arquivo", valor: (i) => i.nomeArquivo },
  { chave: "situacao", rotulo: "Situação", valor: (i) => estiloSituacao(i).rotulo },
  { chave: "aceitas", rotulo: "Aceitas", tipo: "numero", alinhamento: "direita", valor: (i) => i.linhasAceitas, texto: (i) => inteiro(i.linhasAceitas) },
  { chave: "rejeitadas", rotulo: "Rejeitadas", tipo: "numero", alinhamento: "direita", valor: (i) => i.linhasRejeitadas, texto: (i) => inteiro(i.linhasRejeitadas) },
  { chave: "por", rotulo: "Por", valor: (i) => i.usuario?.nome },
];


export function ImportarContent() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/competencias/${anoMes}/importar`);
  const { user } = useAuth();
  const { hasPermission } = usePermissions();

  const periodo = lerAnoMes(anoMes);
  const [aba, setAba] = useAbaLembrada<"vigor" | "historico">("aba", "vigor", ["vigor", "historico"]);
  const [aberta, setAberta] = useState<string | null>(null);
  // Importar ou Reimportar um tipo (da linha da tabela): o diálogo do Importar Dados, só com a aba dele. Fechado, guarda o tipo,
  // para o diálogo reabrir com o andamento (como o do Importar Dados); outro tipo começa do zero.
  const [doTipo, setDoTipo] = useState<{ tipo: string; titulo: string; aberto: boolean } | null>(null);
  // "Importar Dados": o arquivo inteiro, aba por aba, ou (origem TOTVS RM ou Plannix) todos os tipos que vêm de um deles.
  const [lote, setLote] = useState(false);

  const { data, isPending, isError, error } = useQuery({
    queryKey: ["importacoes", anoMes],
    queryFn: () => importacoesService.listar(anoMes),
    enabled: periodo !== null,
    // Enquanto houver importação em andamento (a fila do lote segue com o diálogo fechado), a lista se atualiza sozinha.
    refetchInterval: (q) => (q.state.data?.itens.some((i) => i.status === "PROCESSANDO") ? 2000 : false),
  });

  // Os Créditos de Impostos (a aba Impostos (Lista)) só se importam sem o TOTVS RM configurado no servidor (16/12/2026); com
  // ele, vêm de Listas › Estornos de Impostos.
  const rm = useQuery({ queryKey: ["importacoes-rm", anoMes], queryFn: () => importacoesService.rmDisponivel(anoMes), enabled: periodo !== null, staleTime: 5 * 60_000 });
  const creditosPelaPlanilha = rm.data?.configurado === false;

  // Memorizadas porque entram no filtro dos rótulos, que recalcula quando a lista muda.
  const situacoes = useMemo(() => {
    const lista = data?.itens ?? [];
    // Recorte por setor (Passo 22): o Alimentador só vê as listas dos seus setores.
    const alcanca = (t: string) => !user?.acesso.recorteSetor || user.acesso.setores.includes(t);
    // O Saldo Inicial do Estoque só na primeira competência do SIG (06/11/2026): a apuração do estoque parte dele só ali.
    const doMes = creditosPelaPlanilha ? [...TIPOS_DO_MES, TIPO_CREDITOS] : TIPOS_DO_MES;
    const tipos = [...doMes, ...TIPOS_DO_RM, ...TIPOS_EVENTUAIS].filter(alcanca).filter((t) => t !== "ESTOQUE_INICIAL" || data?.primeira);
    return situacaoPorTipo(lista, tipos);
  }, [data, user, creditosPelaPlanilha]);
  const vigor = useTabelaFiltravel(situacoes, COLUNAS_VIGOR);
  const historico = useTabelaFiltravel(data?.itens, COLUNAS_HISTORICO, { porPaginaInicial: 25 });

  if (!periodo) {
    return <ErroCarga mensagem={`Competência inválida na URL: ${anoMes}. Use o formato aaaa-mm.`} />;
  }

  const itens = data?.itens ?? [];
  const fechada = data?.competencia.status === "FECHADA";
  const podeImportar = hasPermission("importacao:editar");
  const mensagemErro = (error as { response?: { data?: { error?: string } } } | null)?.response?.data?.error ?? "Erro ao carregar as importações.";

  const importados = situacoes.filter((s) => s.vigente).length;

  // Com o mês fechado, só o balancete entra, para comparar (Passo 24).
  const podeEnviar = (tipo: string) => podeImportar && (!fechada || tipo === "BALANCETE");

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Importações"
        exportar={aba === "vigor" ? <ExportarTabela titulo={`Importações · Em Vigor · ${anoMes.slice(5)}/${anoMes.slice(0, 4)}`} colunas={COLUNAS_VIGOR} linhas={vigor.filtradas} /> : <ExportarTabela titulo={`Importações · Histórico · ${anoMes.slice(5)}/${anoMes.slice(0, 4)}`} colunas={COLUNAS_HISTORICO} linhas={historico.filtradas} />}
        selo={
          fechada ? (
            // Na lista das ações (18/12/2026), um item só de aviso, com o ícone, na fonte dos outros.
            <span
              className="flex w-full items-start gap-1.5 rounded-md px-1.5 py-1 text-sm text-gray-600"
              title="Competência fechada: só recebe o Cubo Contábil, para comparar com o que está gravado. As diferenças viram divergências e a competência não muda. Para substituir dados, ela precisa ser reaberta."
            >
              <Lock className="mt-0.5 size-4 shrink-0" />
              Fechada · só comparação do Cubo Contábil
            </span>
          ) : null
        }
        comoUsar={
          <ul>
            <li>Clique em “Importar Dados”, mantenha a origem Arquivo Excel e escolha a planilha (.xlsx); o diálogo lista os arquivos e as abas que servem. A ferramenta reconhece as abas pelo nome, confere a estrutura de cada uma e mostra a prévia: o que muda, mês a mês. Nada é importado antes de você clicar em “Importar”; aí as abas certas entram na fila, uma por vez, e uma aba com erro é avisada, sem parar as próximas.</li>
            <li>Uma aba sem diferença em relação à importação em vigor fica “Sem mudança” e não se importa de novo, a menos que nada tenha mudado no arquivo: aí “Importar” continua valendo e reimporta o mês atual assim mesmo (os meses anteriores ficam como estão). Um arquivo com vários meses atualiza todos eles; os meses já apurados que mudarem ganham a bola verde e pedem reapuração.</li>
            <li>
              No Cubo Contábil, a linha de uma conta fora do cadastro de contas de resultado é recusada. Cadastrada a conta, o mesmo arquivo (ou a
              mesma busca no RM) volta a ser importado: a prévia diz quantas linhas recusadas agora entram, de quais contas e o valor. Na competência
              fechada, o aviso pede para reabri-la antes. A apuração só traz essas linhas depois da nova importação.
            </li>
            <li>A lista do arquivo avisa quando a importação muda competências fechadas (o Cubo Contábil do ano inteiro, os preços da DRE do Comercial); as diferenças vão para Divergências.</li>
            <li>
              Para importar só um tipo, use “Importar” (ou “Reimportar”) na linha dele (também na DRE do Comercial e no saldo inicial do estoque): abre o
              mesmo diálogo, só com a aba daquele tipo. Escolha o arquivo completo ou uma pasta de trabalho só com essa aba; a prévia mostra só essa aba, mês a mês, e nada é importado
              antes de você confirmar.
            </li>
            <li>
              O Importar Dados e o Importar ou Reimportar da linha do Cubo Contábil, das Requisições, das Notas Fiscais, das Devoluções e das Saídas têm
              duas origens dos dados: o Arquivo Excel e o TOTVS RM. Com o TOTVS RM, “Buscar” traz os dados do mês direto do RM, pelas mesmas sentenças de
              onde as abas das planilhas saem (com os mesmos tipos de movimento e, no Cubo Contábil, as contas de resultado), e mostra a mesma prévia, um
              tipo por linha. No Importar Dados, a busca traz os tipos de todo mês de uma vez, com o Saldo do Estoque (os Projetos, a Produção, a
              Expedição e a Montagem vêm também do Plannix, e os demais tipos só da planilha); na linha, só o tipo dela. As listas levam de segundos a uns 2 minutos; o Cubo Contábil, uns 6 minutos (uma consulta por dia do mês),
              e o diálogo mostra o andamento. A
              prévia diz quantas linhas vieram do RM, quantas entram e o que ficou fora. Confirmada, os dados vão direto para o SIG, pelas mesmas regras
              da planilha, e a importação aparece no Histórico como “TOTVS RM -”, o tipo (ou Dados do Mês), o mês e a data e a hora da busca. Os valores
              do RM podem mudar depois do fechamento (o custo recalculado, uma conta reclassificada): a importação guarda o que o RM tinha na hora da
              busca.
            </li>
            <li>
              Os Projetos, a Produção, a Expedição e a Montagem têm também a origem Plannix, no Importar Dados (os quatro de uma vez) e no Importar ou
              Reimportar da linha, em competência aberta. “Buscar” traz as peças do mês direto do Plannix, uma linha por peça (com o Código Controle),
              pelas regras da planilha LISTAS REALIZADO (OPERAÇÃO): na Produção, as concretagens liberadas (a armação e as recusadas ficam fora); na
              Expedição, as peças expedidas nas cargas do mês (as devolvidas ficam fora); na Montagem, as peças das obras de venda global (sigla com G);
              nos Projetos, todas as peças projetadas no mês (o rateio de projeto conta só as de venda global). A linha de cada peça (e a unidade, a da
              linha) é a do produto dela no cadastro Produtos (Cadastros Gerais › Controladoria): o produto sem linha numa lista fica fora dela (a
              SAPATA, moldada na obra, fora da Produção), e o produto fora do cadastro tem as peças recusadas, com o nome dele na prévia, para ser
              incluído. A busca leva alguns segundos; se o Plannix
              estiver atendendo outras consultas da BPM, ele pede uma espera de cerca de 2 minutos, e o diálogo mostra a espera. A prévia diz quantas
              linhas vieram do Plannix, quantas entram e o que ficou fora; confirmada, a importação aparece no Histórico como “Plannix -”, o tipo (ou
              Dados do Mês), o mês e a data e a hora da busca. O Plannix muda depois (uma peça recusada ou devolvida, uma peça lançada com data
              passada): a importação guarda o que ele tinha na hora da busca.
            </li>
            <li>
              Saldo do Estoque: só do TOTVS RM (Importar da linha ou Importar Dados). É a posição das peças acabadas no último dia do mês (a ficha
              físico-financeira do RM), por obra e linha: o volume e o valor de custo do RM, com as estacas no depósito M9999. Com ele em vigor, o saldo
              de estoque da competência (Prévias › Estoque) é o do RM, e o movimento do mês é a diferença para o saldo anterior; sem ele, a apuração
              calcula o saldo pela produção menos a expedição. As obras do RM se ligam às do SIG pelo número da obra. O Saldo Inicial do Estoque (só na
              primeira competência do SIG) também vem do RM: a mesma posição, na véspera do primeiro mês.
            </li>
            <li>
              No Quadro de Lotação e nos Indicadores do Administrativo, o diálogo da linha tem também o “Apurar”: os valores do mês saem da competência do
              Quadro de Lotação (Gestão de Colaboradores), sem a planilha. O modal mostra o apurado e o registrado hoje; com “Gravar”, os indicadores ficam
              por cima do importado (como os digitados nas Listas) e o quadro vira a importação em vigor. Uma nova importação da planilha sobrescreve o apurado.
            </li>
            <li>Na aba Em Vigor, clique numa linha para abrir o relatório: linhas aceitas, recusadas e avisos.</li>
            <li>
              A aba Em Vigor mostra sempre todos os tipos, também os não importados. Para fechar a competência, todos precisam estar importados, menos os
              marcados como Opcional (as Devoluções, as Saídas, o Saldo do Estoque, a DRE do Comercial e, na primeira competência do SIG, a única em que
              aparece, o saldo inicial do estoque); os que faltam aparecem nos motivos do Fechar Competência, na tela Resultados. O
              arquivo recusado por não ter registros do mês (o mês sem movimento daquela lista) aparece como Sem Registros no Mês e conta como entregue.
            </li>
            <li>A aba Histórico guarda todas as importações, inclusive as recusadas e as substituídas.</li>
            <li>Em mês fechado, o Cubo Contábil só é comparado com o gravado; as diferenças vão para Divergências.</li>
            <li>Depois de importar o Cubo Contábil, confira a Classificação.</li>
          </ul>
        }
        sobre={
          <>
            <p>
              O Cubo Contábil (a aba Balancete (Lista) do LISTAS REALIZADO (RESULTADOS)), as listas operacionais — as abas (Resumo), Produção (Armaduras), Produção
              (Metalúrgica) e as demais do LISTAS REALIZADO (OPERAÇÃO) —, o Quadro de Lotação por centro de custo (a referência do
              quadro de lotação dos Cenários Analíticos, fora da apuração), os indicadores do Administrativo e do Comercial, a DRE do Comercial
              e o saldo inicial do estoque entram por aqui (o Cubo Contábil é detalhado: um movimento por linha, com o cliente ou fornecedor, a emissão, o histórico e o ID do movimento no RM, que o extrato de uma conta na DRE abre no modal Cubo Contábil; nas abas Requisições (Lista) e Notas Fiscais (Lista), a tarefa dos itens leva os custos às linhas, na etapa Linhas da apuração, e o IDENTIFICADOR liga os itens ao ID do movimento do Cubo Contábil, para o botão Itens dos extratos e das Contestações de Gastos) (as metas do orçamento ficam nos cenários: Análises Gerenciais / Cenários Sintéticos; os créditos de impostos vêm de Listas › Estornos de Impostos ou, enquanto o TOTVS RM não está configurado no servidor, da aba Impostos (Lista) do LISTAS REALIZADO (RESULTADOS), importada aqui). Reimportar um tipo substitui o
              lote anterior por inteiro.
            </p>
            <p>
              O Cubo Contábil, as Requisições, as Notas Fiscais, as Devoluções e as Saídas também vêm direto do TOTVS RM (origem TOTVS RM, no Importar
              Dados ou no Importar da linha): o RM devolve os dados do mês pelas mesmas sentenças de onde as abas das planilhas saem (o cubo contábil
              CUBO.0001, BPM.CONTR.004, BPM.CONTR.002, BPM.CONTR.005 e BPM.CONTR.001.X), e a ferramenta leva os dados direto para o SIG (o Cubo Contábil,
              as contas de resultado do mês, um lançamento por movimento, centro de custo e conta, como no cubo contábil). A planilha continua valendo:
              as duas origens passam pelas mesmas regras e conferências. O Saldo do Estoque vem só do RM (a ficha físico-financeira das peças acabadas,
              BPM.CONTR.015.1, no último dia do mês); o saldo inicial do estoque, da aba Estoque (2025) ou do RM (a mesma posição, na véspera do primeiro mês).
            </p>
            <p>
              Os Projetos, a Produção, a Expedição e a Montagem também vêm direto do Plannix, o sistema da produção (origem Plannix, no Importar Dados
              ou no Importar da linha): uma consulta por tipo à API do Plannix, pelo período do mês, e as peças vão direto para o SIG, uma linha por peça,
              pelas mesmas regras das abas da planilha LISTAS REALIZADO (OPERAÇÃO), com a linha de cada produto do cadastro Produtos (Cadastros Gerais ›
              Controladoria). A planilha continua valendo.
            </p>
            <p>
              &quot;Em vigor&quot; mostra o arquivo que vale para cada tipo neste mês. O histórico guarda toda importação, inclusive as recusadas e
              as substituídas.
            </p>
          </>
        }
        acoes={
          data && podeImportar ? (
            <Button type="button" className={botaoPrimario} onClick={() => setLote(true)}>
              <Upload className="size-4" />
              {fechada ? "Comparar Cubo Contábil" : "Importar Dados"}
            </Button>
          ) : null
        }
      />

      {isError ? <ErroCarga mensagem={mensagemErro} /> : null}

      <Abas
        rotulo="Importações"
        ativa={aba}
        onMudar={(c) => setAba(c as "vigor" | "historico")}
        abas={[
          { chave: "vigor", rotulo: "Em vigor" },
          { chave: "historico", rotulo: "Histórico" },
        ]}
      />

      {aba === "vigor" ? (
        <QuadroTabela>
          {isPending ? (
            <Carregando linhas={6} />
          ) : (
            <table className="tabela-sig w-full border-collapse">
              {vigor.cabecalho}
              <tbody>
                {vigor.visiveis.length === 0 ? <SemResultado colunas={COLUNAS_VIGOR.length} onLimpar={vigor.limpar} /> : null}
                {vigor.visiveis.map(({ tipo, vigente, ultimaTentativa, semRegistros }) => (
                  <tr
                    key={tipo}
                    onClick={vigente ? () => setAberta(vigente.id) : undefined}
                    className={`border-b border-gray-100 ${vigente ? "cursor-pointer hover:bg-gray-50" : ""}`}
                  >
                    <td className="px-4 text-sm font-medium whitespace-nowrap text-gray-900">
                      {ROTULO_TIPO[tipo] ?? tipo}
                      {/* Os opcionais para o fechamento (17/10/2026). */}
                      {TIPOS_OPCIONAIS.includes(tipo) ? <span className="ml-1.5 text-xs font-normal text-gray-500">(Opcional)</span> : null}
                    </td>
                    {/* O nome do arquivo ocupa a largura que sobra e quebra a linha quando não cabe, sem alargar a tabela. */}
                    <td className="w-full px-4 text-sm text-gray-900">
                      <div className="wrap-anywhere" title={vigente?.nomeArquivo}>
                        {vigente ? vigente.nomeArquivo : <span className="text-gray-400">—</span>}
                      </div>
                      {ultimaTentativa ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAberta(ultimaTentativa.id);
                          }}
                          className={`mt-0.5 block text-left text-xs hover:underline ${ultimaTentativa.status === "REJEITADA" ? "text-red-700" : "text-yellow-800"}`}
                        >
                          {ultimaTentativa.status === "REJEITADA"
                            ? `Recusada em ${dataHora(ultimaTentativa.importadoEm)}`
                            : ultimaTentativa.comparacao
                              ? `Comparado em ${dataHora(ultimaTentativa.importadoEm)}`
                              : `Enviado em ${dataHora(ultimaTentativa.importadoEm)}`}
                        </button>
                      ) : null}
                    </td>
                    <td className="px-4 text-sm whitespace-nowrap text-gray-600">{vigente ? dataHora(vigente.importadoEm) : ""}</td>
                    <td className="px-4 text-sm whitespace-nowrap text-gray-600">{vigente?.usuario?.nome ?? ""}</td>
                    <td className="px-4 text-right text-sm">{vigente ? inteiro(vigente.linhasAceitas) : ""}</td>
                    <td className="px-4 text-right text-sm">
                      {vigente ? vigente.linhasRejeitadas > 0 ? <span className="font-medium text-red-700">{inteiro(vigente.linhasRejeitadas)}</span> : <span className="text-gray-400">0</span> : ""}
                    </td>
                    <td className="px-4">
                      {vigente ? (
                        <StatusImportacaoBadge imp={vigente} />
                      ) : semRegistros ? (
                        <Selo classe="border-gray-300 bg-gray-50 text-gray-700">Sem Registros no Mês</Selo>
                      ) : (
                        <Selo classe="border-gray-200 bg-white text-gray-500">Não Importado</Selo>
                      )}
                    </td>
                    <td className="px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      {/* Todos os tipos têm o Importar da linha: o mesmo diálogo, só com o tipo dele (com a origem TOTVS RM ou Plannix, nos que vêm deles). */}
                      {podeEnviar(tipo) && (TIPOS_DO_MES.includes(tipo) || TIPOS_DO_RM.includes(tipo) || TIPOS_EVENTUAIS.includes(tipo) || (tipo === TIPO_CREDITOS && creditosPelaPlanilha)) ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-sm"
                          onClick={() => setDoTipo({ tipo, titulo: `${fechada ? "Comparar" : vigente ? "Reimportar" : "Importar"} ${ROTULO_TIPO[tipo] ?? tipo}`, aberto: true })}
                        >
                          {fechada ? "Comparar" : vigente ? "Reimportar" : "Importar"}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QuadroTabela>
      ) : (
        <QuadroTabela
          rodape={
            historico.total > 0 ? (
              <Paginacao
                total={historico.total}
                pagina={historico.pagina}
                porPagina={historico.porPagina}
                onPagina={historico.setPagina}
                onPorPagina={historico.setPorPagina}
              />
            ) : null
          }
        >
          {isPending ? (
            <Carregando linhas={6} />
          ) : itens.length === 0 ? (
            <Vazio titulo="Nenhuma importação nesta competência" dica={podeImportar ? "Use o botão Importar Dados." : undefined} />
          ) : (
            <table className="tabela-sig w-full border-collapse">
              {historico.cabecalho}
              <tbody>
                {historico.visiveis.length === 0 ? <SemResultado colunas={COLUNAS_HISTORICO.length} onLimpar={historico.limpar} /> : null}
                {historico.visiveis.map((imp) => (
                  <tr key={imp.id} onClick={() => setAberta(imp.id)} className={`cursor-pointer border-b border-gray-100 hover:bg-gray-50 ${imp.substituidaEm ? "text-gray-500" : ""}`}>
                    <td className="px-4 text-sm whitespace-nowrap">{dataHora(imp.importadoEm)}</td>
                    <td className="px-4 text-sm whitespace-nowrap">{ROTULO_TIPO[imp.tipo] ?? imp.tipo}</td>
                    <td className="w-full px-4 text-sm wrap-anywhere" title={imp.nomeArquivo}>
                      {imp.nomeArquivo}
                    </td>
                    <td className="px-4">
                      <StatusImportacaoBadge imp={imp} />
                    </td>
                    <td className="px-4 text-right text-sm">{inteiro(imp.linhasAceitas)}</td>
                    <td className="px-4 text-right text-sm">
                      {imp.linhasRejeitadas > 0 ? <span className="font-medium text-red-700">{inteiro(imp.linhasRejeitadas)}</span> : <span className="text-gray-400">0</span>}
                    </td>
                    <td className="px-4 text-sm whitespace-nowrap">{imp.usuario?.nome ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QuadroTabela>
      )}

      <ImportarLoteDialog
        anoMes={anoMes}
        aberto={lote}
        fechada={fechada}
        onFechar={() => setLote(false)}
        onAbrirRelatorio={(id) => {
          setLote(false);
          setAberta(id);
        }}
      />

      {doTipo ? (
        <ImportarLoteDialog
          key={doTipo.tipo}
          anoMes={anoMes}
          aberto={doTipo.aberto}
          fechada={fechada}
          tipo={doTipo.tipo}
          titulo={doTipo.titulo}
          onFechar={() => setDoTipo({ ...doTipo, aberto: false })}
          onAbrirRelatorio={(id) => {
            setDoTipo({ ...doTipo, aberto: false });
            setAberta(id);
          }}
        />
      ) : null}

      <Sheet open={aberta !== null} onOpenChange={(o) => (!o ? setAberta(null) : undefined)}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-6 data-[side=right]:sm:max-w-4xl">
          <SheetTitle className="sr-only">Relatório da Importação</SheetTitle>
          {aberta ? <ResultadoImportacao key={aberta} id={aberta} anoMes={anoMes} noPainel /> : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
