"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { AvisoSemLinhas, PainelDeLinhas } from "@/app/relatorios/resultados/ResultadosContent";
import { ExportarRelatorio, type OpcaoExportar } from "@/app/relatorios/components/ExportarRelatorio";
import { SeletorPeriodo, useExercicios } from "@/app/relatorios/components/SeletorPeriodo";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { NotaCustosDeServicosAgrupados } from "@/components/shared/NotaCustosDeServicosAgrupados";
import { usePermissions } from "@/context/PermissionContext";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { realizadoObraService } from "../services/realizadoObraService";
import { CreditosEEstornos, ExportarCreditos } from "./CreditosEEstornos";

/** As abas da tela, na ordem (07/12/2026, pedido do Adão): os Rateios por Linha e, depois, os Créditos e Estornos. */
const ABAS = [
  { chave: "rateios_linhas", rotulo: "Rateios por Linha" },
  { chave: "creditos_estornos", rotulo: "Créditos e Estornos" },
] as const;

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const Erro = ({ erro, padrao }: { erro: unknown; padrao: string }) => (
  <div className="rounded-sm border border-red-200 bg-red-50 p-4">
    <p className="text-sm text-red-700">{mensagemDeErro(erro, padrao)}</p>
  </div>
);

/** A lista das linhas da aba Rateios por Linha e a escolhida (a primeira, sem escolha): também para o Exportar. */
function useLinhaDosRateios(ano: number, ate: number, ativo: boolean, escolhida: string | null) {
  const lista = useQuery({ queryKey: ["realizado-obra", "premissas", "linhas", ano, ate], queryFn: () => realizadoObraService.premissas.linhas(ano, ate), enabled: ativo });
  const linhas = lista.data?.linhas ?? [];
  const id = (escolhida && linhas.some((l) => l.id === escolhida) ? escolhida : linhas[0]?.id) ?? null;
  return { lista, id };
}

/**
 * A aba Rateios por Linha: a lista das linhas à esquerda, por unidade, e a DRE da escolhida só com o que ela divide entre as obras — os
 * custos que não foram direto a uma obra pela tarefa dos centros de obra —, sobre os volumes; o valor de um mês abre o extrato dos
 * movimentos rateados. Como a aba Linhas dos Resultados Empresariais (PainelDeLinhas, com `rateios`).
 */
function RateiosPorLinha({ ano, ate, escolhida, onEscolher }: { ano: number; ate: number; escolhida: string | null; onEscolher: (l: string) => void }) {
  const { lista, id } = useLinhaDosRateios(ano, ate, true, escolhida);
  const linhas = lista.data?.linhas ?? [];
  const linha = useQuery({ queryKey: ["realizado-obra", "premissas", "linhas", ano, ate, id], queryFn: () => realizadoObraService.premissas.linha(ano, ate, id!), enabled: id !== null });
  if (lista.isError) return <Erro erro={lista.error} padrao="Erro ao carregar as linhas." />;
  if (lista.isPending) return <Carregando />;
  if (linhas.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma linha no período.</p>;
  return (
    <div className="space-y-4">
      <AvisoSemLinhas semLinhas={lista.data?.semLinhas ?? []} />
      <PainelDeLinhas linhas={linhas} id={id} onEscolher={onEscolher} linha={linha} rateios buscarExtrato={realizadoObraService.premissas.extrato} />
    </div>
  );
}

/**
 * As Premissas do Realizado por Obra (07/12/2026, pedido do Adão), depois de Resultados: o que vai às obras além dos lançamentos delas —
 * na aba Rateios por Linha, o que cada linha divide entre as obras (antes, a aba Rateios das Linhas dos Resultados Empresariais, fora da tela
 * desde 27/10/2026); na aba Créditos e Estornos, os créditos de impostos de cada mês (antes, a aba Impostos de Resultados Empresariais ›
 * Resultados). As competências fechadas do exercício, até o mês escolhido.
 */
export function PremissasContent() {
  useRegistrarAcessoTela("/realizado-por-obra/premissas");
  const exercicios = useExercicios();
  const { hasPermission } = usePermissions();
  const abas = ABAS.filter((a) => hasPermission(`realizado_obra_premissas.${a.chave}:ler`));
  const [abaEscolhida, setAba] = useAbaLembrada("aba", "rateios_linhas");
  const aba = abas.some((a) => a.chave === abaEscolhida) ? abaEscolhida : (abas[0]?.chave ?? "");
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [ateEscolhido, setAte] = useState<number | null>(null);
  const ano = anoEscolhido ?? exercicios.anos[0];
  const meses = ano ? exercicios.mesesDe(ano) : [];
  // O mês escolhido vale se foi fechado no exercício; senão, o último fechado.
  const ate = ateEscolhido && meses.includes(ateEscolhido) ? ateEscolhido : meses[meses.length - 1];
  const [linha, setLinha] = useState<string | null>(null);
  const { id: linhaEscolhida } = useLinhaDosRateios(ano ?? 0, ate ?? 0, aba === "rateios_linhas" && !!ano && !!ate, linha);
  const periodo = { ano: ano ?? 0, ate: ate ?? 0 };
  const opcoesExportar: OpcaoExportar[] = [
    ...(linhaEscolhida ? [{ chave: "atual", excel: "Linha Atual", pdf: "Linha Atual", params: { ...periodo, linha: linhaEscolhida } }] : []),
    { chave: "linhas", excel: "Todas as Linhas (uma por aba)", pdf: "Todas as Linhas (uma por página)", params: { ...periodo, escopo: "linhas" } },
  ];

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Premissas"
        comoUsar={
          <ul>
            <li>Escolha o exercício e o mês até onde ver; só as competências fechadas aparecem (os meses abertos ou em conferência ficam de fora).</li>
            <li>Troque entre as abas Rateios por Linha e Créditos e Estornos.</li>
            <li>
              Em Rateios por Linha, a lupa antes do nome, no rótulo da tabela, traz as linhas de produto e de obra, por unidade (Matriz, Filial e
              Serviços), com a busca; a tabela mostra a DRE da escolhida só com o que ela divide entre as obras: os custos do CPV (de produção, de serviços e dos demais grupos que ele soma, como o de frete) e as despesas variáveis de venda que não foram
              direto a uma obra pela tarefa dos centros de obra — os lançamentos dos centros de custo operacionais (os do Quadro de Lotação), os sem
              centro de custo e os sem tarefa —, com os volumes da linha (a base do rateio) no alto. O % é sobre a mesma base da aba Linhas de
              Resultados Empresariais (a receita líquida da linha), e o R$/m³ aparece nas linhas Estrutura, Alveolares, Estacas e Montagem, no mês de
              referência e no total. Uma competência fechada sem as linhas gravadas aparece sem
              valor até alguém gravar as linhas dela (Fechamento Mensal › competência › Resultados › Linhas, botão Gravar).
            </li>
            <li>
              No menu de níveis (a seta antes do título da tabela), escolha Totais, Atribuições ou Contas; a seta de cada grupo abre e fecha só ele. O
              botão de seta ao lado do menu recolhe (seta para a esquerda) ou expande (seta para a direita) os meses anteriores ao escolhido; a escolha
              fica guardada neste navegador.
            </li>
            <li>
              Clique no valor de um mês (menos os volumes) para abrir o Extrato do Rateio: os movimentos rateados que formaram o valor, por conta,
              centro de custo e filial, com o passo da etapa Linhas de cada um. “Cubo Contábil”, na coluna Ações, abre os movimentos do Cubo Contábil da conta,
              no centro de custo e na filial do grupo, com os Itens e o Contestar, pelas regras das Contestações de Gastos. O extrato segue o recorte do
              seu perfil (os departamentos, os centros de custo e as informações sensíveis, em Controle de Usuários / Perfis): os itens fora dele não
              abrem, e os totais mostram só os movimentos que você consulta (um destaque avisa). No centro do rodapé do extrato, “&lt; Maio” e
              “Julho &gt;” abrem o extrato do mesmo valor no mês anterior e no seguinte (só os meses fechados com valor na linha).
            </li>
            <li>
              Em Créditos e Estornos, uma tabela por unidade (Matriz e Filial), no padrão do Consolidado: no alto, o Total e, embaixo, cada grupo
              (Matérias Primas e Gastos Gerais Variáveis, com o Frete e Descarga) com as contas dele; cada mês fechado do exercício, até o mês escolhido,
              tem o Creditado (R$) e o Estornado (R$), cada um com o % (sobre o valor da conta na unidade); o % do Total e dos grupos é sobre a soma das
              contas; um traço é o mês sem os créditos importados (Fechamento Mensal › Resultados › Impostos). Na conta de destino de uma Reclassificação
              por Item (Cadastros Gerais › Contábil), os R$ são a parte dos da conta de origem na proporção do valor que passou para ela no mês, com o
              mesmo % da origem. O menu de níveis, a seta de cada grupo e a
              seta dos meses anteriores funcionam como em Rateios por Linha; recolhidos os meses, o Creditado e o Estornado ficam com a mesma largura, e
              a sobra vai para a descrição. O filtro ao lado do nome da unidade escolhe as contas que aparecem (o Total e os grupos ficam, com os valores
              inteiros).
            </li>
            <li>
              “Exportar”, o último item da lista de ações: em Rateios por Linha, baixa em Excel ou PDF a Linha Atual ou Todas as Linhas (uma por aba
              no Excel, uma por página no PDF), ou a tabela da tela numa imagem (PNG), do jeito que está, mas inteira; em Créditos e Estornos, baixa as
              duas tabelas em Excel ou PDF.
            </li>
          </ul>
        }
        sobre={
          <>
            <NotaCustosDeServicosAgrupados />
            <p>
              As premissas do Realizado por Obra: o que vai às obras além dos lançamentos dos centros de custo delas. Os valores são os das competências
              fechadas do exercício, gravados e congelados com o fechamento.
            </p>
            <p>
              Em Rateios por Linha, o rateio de cada linha de produto e de obra: na etapa Linhas da apuração do Fechamento Mensal, cada custo vai às linhas da
              unidade dele (pela tarefa das requisições e das notas fiscais, pelas Regras de Rateio ou pelo volume da unidade); a parte que um centro de
              obra levou a uma linha pela tarefa é direta na obra, e o resto — os custos dos centros de custo operacionais, os sem centro de custo e os
              dos centros de obra sem tarefa — é o rateio da linha, que se divide entre as obras dela pelas bases da etapa Linhas (os custos de produção
              pelo m³ produzido, os de montagem da linha Montagem pelo m³ montado, os complementares e os demais serviços pelos dias de acompanhamento e
              as despesas variáveis de venda pela receita bruta). A obra sem movimento na linha não recebe, e as obras genéricas ficam fora da base.
              A receita não entra: cada obra fica com a dela, pela Receita Prévia.
            </p>
            <p>
              Em Créditos e Estornos, em cada unidade (Matriz e Filial), as contas de Matérias Primas, de Gastos Gerais Variáveis da Produção e o Frete e
              Descarga, com o Creditado e o Estornado de cada mês fechado, em R$ e em % sobre o valor da conta na unidade (Fechamento Mensal › Resultados ›
              Impostos). Nas Reclassificações por Item, o Creditado e o Estornado da conta de origem se dividem entre ela e a conta de destino, na
              proporção do valor que ficou em cada uma no mês: as duas ficam com o mesmo %. Os Resultados do Realizado por Obra usam esses percentuais
              nos custos dessas contas: na venda mercantil, sem o Estornado; na venda global, sem o Estornado e com o Creditado reaplicado.
            </p>
          </>
        }
        acoes={
          ano && ate ? (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <SeletorPeriodo
                ano={ano}
                ate={ate}
                anos={exercicios.anos}
                meses={meses}
                onAno={(a) => {
                  setAno(a);
                  setAte(null);
                }}
                onAte={setAte}
              />
              {/* O Exportar de cada aba, por último. */}
              {aba === "creditos_estornos" ? (
                <ExportarCreditos ano={ano} ate={ate} />
              ) : aba === "rateios_linhas" ? (
                <ExportarRelatorio
                  endereco="/proxy/realizado-por-obra/premissas/exportar"
                  opcoes={opcoesExportar}
                  padrao={`Premissas ${ano} - Rateios por Linha`}
                  imagem={{ nome: `Premissas ${ano} - Rateios por Linha` }}
                />
              ) : null}
            </div>
          ) : null
        }
      />

      {exercicios.carregando ? (
        <Carregando />
      ) : !ano || !ate ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma competência fechada ainda.</p>
      ) : !abas.length ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
      ) : (
        <>
          <Abas rotulo="Premissas do Realizado por Obra" ativa={aba} onMudar={setAba} abas={abas.map((a) => ({ chave: a.chave, rotulo: a.rotulo }))} />
          {aba === "rateios_linhas" ? (
            <RateiosPorLinha ano={ano} ate={ate} escolhida={linha} onEscolher={setLinha} />
          ) : aba === "creditos_estornos" ? (
            <CreditosEEstornos ano={ano} ate={ate} />
          ) : null}
        </>
      )}
    </div>
  );
}
