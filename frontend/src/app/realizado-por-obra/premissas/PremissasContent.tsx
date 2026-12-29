"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { AvisoSemLinhas, ETAPA_DAS_TABELAS_DA_DRE, ETAPA_DOS_NIVEIS_E_MESES, PainelDeLinhas } from "@/app/resultados-empresariais/resultados/ResultadosContent";
import { ExportarRelatorio, type OpcaoExportar } from "@/app/resultados-empresariais/components/ExportarRelatorio";
import { SeletorPeriodo, useExercicios } from "@/app/resultados-empresariais/components/SeletorPeriodo";
import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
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
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): as abas,
 * as partes da aba aberta e os botões da lista de ações.
 */
function tourDasPremissasDaObra(aba: string): EtapaDoTour[] {
  const nosCreditos = aba === "creditos_estornos";
  return [
    {
      titulo: "Premissas",
      texto:
        "O que vai às obras além dos lançamentos dos centros de custo delas: o rateio de cada linha e os créditos e estornos de impostos. Os valores são os das competências fechadas, congelados com o fechamento.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Rateios por Linha, com o que cada linha divide entre as obras dela, e Créditos e Estornos, com os créditos de impostos de cada mês.",
      semAlvo: "Seu perfil não tem acesso a nenhuma aba desta tela.",
    },
    ...(nosCreditos
      ? [
          {
            titulo: "Créditos e Estornos",
            alvo: '[data-tour="creditos-e-estornos"]',
            texto:
              "Uma tabela por unidade (Matriz e Filial), com o Creditado e o Estornado de cada mês, em R$ e em % do valor da conta. Os Resultados do Realizado por Obra usam esses percentuais nos custos das obras.",
            semAlvo: "A tabela aparece com uma competência fechada.",
          },
          {
            titulo: "Níveis, Meses e Contas",
            alvo: '[data-tour="creditos-e-estornos"] thead',
            texto: "O menu de níveis mostra o Total, os grupos ou as contas; a seta ao lado recolhe os meses anteriores, e o filtro ao lado do nome da unidade escolhe as contas.",
          },
        ]
      : [
          {
            titulo: "Linha",
            alvo: '[data-tour="lupa-da-tabela"]',
            texto: "A lupa antes do nome abre a lista das linhas de produto e de obra de cada unidade, com a busca.",
            semAlvo: "Nenhuma linha no período.",
          },
          {
            titulo: "Rateio da Linha",
            alvo: '[data-tour="tabela-resultados"]',
            texto:
              "A DRE da linha só com o que ela divide entre as obras: os custos que não foram direto a uma obra, com os volumes da linha no alto. Clique no valor de um mês para abrir o Extrato do Rateio.",
            semAlvo: "A tabela aparece com uma competência fechada.",
          },
          ETAPA_DOS_NIVEIS_E_MESES,
        ]),
    ETAPA_DAS_TABELAS_DA_DRE,
    {
      titulo: "Exercício e Até o Mês",
      acao: "Exercício",
      texto: "Escolhem o exercício e o último mês mostrado. Só as competências fechadas aparecem.",
    },
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: nosCreditos
        ? "Leva as tabelas das duas unidades a um arquivo Excel ou PDF."
        : "Leva a Linha Atual ou Todas as Linhas a um arquivo Excel ou PDF; em Imagem, a tabela da tela.",
    },
  ];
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
        tour={tourDasPremissasDaObra(aba)}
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
