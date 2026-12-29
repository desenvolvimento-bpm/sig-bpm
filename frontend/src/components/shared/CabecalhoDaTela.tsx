"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Info } from "lucide-react";

import { AcoesNaBarra, InfoNaBarra, useAbasNaBarra, useTituloNaBarra } from "@/components/layout/BarraDoTopo";
import { useAbasDaTela } from "@/components/shared/AbasDaTela";
import { PainelInformacao, SecaoPainel, TextoPainel } from "@/components/shared/PainelInformacao";
import { TourDaTela, type EtapaDoTour } from "@/components/shared/TourDaTela";
import { exercicioDaRota } from "@/lib/exercicioDaRota";
import { registrarSobreDaTela } from "@/lib/sobreDaTela";

type Props = {
  titulo: ReactNode;
  /** O que a tela faz, de onde vêm os dados: abre no painel "Sobre Esta Tela", pelo ícone logo depois do caminho da barra do topo. */
  sobre?: ReactNode;
  /** Orientações breves de uso, no mesmo painel, abaixo do "sobre". */
  comoUsar?: ReactNode;
  /** Selos no início da lista de ações, antes dos botões, como o de valores congelados. */
  selo?: ReactNode;
  /** Os botões da tela, na lista suspensa do botão Ações (as caixas de marcar como chaves, `OpcaoDasAcoes`). */
  acoes?: ReactNode;
  /** O Exportar da tabela da tela (30/10/2026, `ExportarTabela`): no fim da lista de ações, depois dos botões (pedido do Adão). */
  exportar?: ReactNode;
  /** O que o Exportar desta tela tem de próprio: vem no fim do item dele no Como Usar, depois do texto comum. */
  comoExportar?: ReactNode;
  /**
   * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão), no lugar do painel do `sobre` e do `comoUsar`: as etapas, que destacam as
   * partes da tela e os botões da lista de ações. Com o Exportar na tela e sem etapa dele, o tour termina com a etapa comum do Exportar.
   */
  tour?: EtapaDoTour[];
};

/** A etapa comum do Exportar, a última dos tours das telas que o têm. */
export const ETAPA_DO_EXPORTAR: EtapaDoTour = {
  titulo: "Exportar",
  acao: "Exportar",
  texto: "Leva a tabela da tela a um arquivo Excel ou PDF, com as linhas que os filtros dos rótulos deixam, na ordem escolhida.",
};

/** A etapa comum das tabelas (os rótulos que filtram e ordenam e a largura das colunas), nas telas com tabela fora dos modais. */
export const ETAPA_DAS_TABELAS: EtapaDoTour = {
  titulo: "Tabelas",
  alvo: "main table thead",
  texto:
    "Os rótulos das colunas filtram e ordenam as linhas, como no Excel. Para ajustar a largura de uma coluna, arraste a divisa entre dois rótulos; dois cliques nela voltam às larguras padrão.",
};

/** A etapa comum dos Cadastros Gerais: de qual exercício são os cadastros da tela. */
const etapaDoExercicio = (exercicio: number): EtapaDoTour => ({
  titulo: `Exercício ${exercicio}`,
  alvo: '[data-tour="etiquetas-da-barra"]',
  texto: `Os cadastros desta tela são os do Exercício ${exercicio}. Cada exercício tem os seus: mudar um cadastro deste exercício não muda os dos outros. Para abrir outro exercício, clique em Cadastros Gerais, no início do caminho.`,
});

/**
 * O cabeçalho de todas as telas (G3 e G10 do levantamento de layout), na barra do topo desde 17/12/2026 (pedido do Adão: o
 * cabeçalho numa linha só; antes, a linha do título, com o título, o ícone de informação e as ações, fixa abaixo da barra do
 * processo): não desenha nada no lugar dele.
 * - O título é o caminho das telas sem a barra de um processo (a lista das competências, os Usuários…); com a barra, o caminho
 *   mostra a tela aberta (a etapa, a tela do cenário…).
 * - As abas do endereço (os Cadastros Gerais, as etapas Totais e Prévias) vão para o caminho, depois da tela.
 * - O ícone de informação, logo depois do caminho, abre o painel lateral com o Sobre Esta Tela e o Como Usar Esta Tela.
 * - O selo, as ações e o Exportar (nessa ordem: o Exportar por último) vão para a lista suspensa do botão Ações, no fim da barra (18/12/2026:
 *   um embaixo do outro, os botões como itens da lista e as caixas de marcar como chaves).
 */
export function CabecalhoDaTela({ titulo, sobre, comoUsar, selo, acoes, exportar, comoExportar, tour }: Props) {
  // Numa tela com abas (17/10/2026), o título é o nome da tela, e as abas vêm no caminho; o painel Sobre segue o da aba.
  const daTela = useAbasDaTela();
  // Dentro de um exercício dos Cadastros Gerais (14/12/2026, os Exercícios): o Como Usar começa dizendo de qual exercício são os cadastros.
  const exercicio = exercicioDaRota(usePathname());
  const [sobreAberto, setSobreAberto] = useState(false);
  // O que o Como Usar explica além do texto da tela: a tabela (a largura das colunas), as abas e os botões, se a tela os tem.
  const [extras, setExtras] = useState({ tabela: false, abas: false });
  useTituloNaBarra(daTela?.titulo ?? titulo);
  const { marcador } = useAbasNaBarra(
    daTela ? { rotulo: `Abas de ${daTela.titulo}`, ativa: daTela.ativa, abas: daTela.abas.map((a) => ({ chave: a.href, rotulo: a.title, href: a.href })) } : null,
  );
  const comAcoes = !!(selo || acoes || exportar);
  // As etapas do tour aberto: as da tela e, no fim, as comuns que ela não traz (o Exercício, as Tabelas e o Exportar).
  const [etapas, setEtapas] = useState<EtapaDoTour[] | null>(null);
  const temSobre = !!(sobre || comoUsar || exportar || tour);
  const abrirSobre = () => {
    if (tour) {
      const temTabela = Array.from(document.querySelectorAll("main table thead")).some((t) => !t.closest('[role="dialog"]'));
      // O Exportar sempre por último (a etapa própria da tela ou a comum), depois do Exercício e das Tabelas.
      const doExportar = tour.filter((e) => e.acao === "Exportar");
      setEtapas([
        ...tour.filter((e) => e.acao !== "Exportar"),
        ...(exercicio !== null && !tour.some((e) => e.titulo.startsWith("Exercício")) ? [etapaDoExercicio(exercicio)] : []),
        ...(temTabela && !tour.some((e) => e.titulo === ETAPA_DAS_TABELAS.titulo) ? [ETAPA_DAS_TABELAS] : []),
        ...(doExportar.length ? doExportar : exportar ? [ETAPA_DO_EXPORTAR] : []),
      ]);
      return;
    }
    setExtras({
      // A tela tem tabela fora dos modais (com cabeçalho): o Como Usar explica a largura das colunas.
      tabela: Array.from(document.querySelectorAll("main table thead")).some((t) => !t.closest('[role="dialog"]')),
      // As abas no caminho da barra do topo.
      abas: !!document.querySelector('[data-tour="caminho-da-tela"] [data-segmento="abas"]'),
    });
    setSobreAberto(true);
  };
  // O Sobre desta tela também abre pelo menu do usuário (28/12/2026): o registro chama sempre o abrir mais recente.
  const abrirRef = useRef(abrirSobre);
  useLayoutEffect(() => {
    abrirRef.current = abrirSobre;
  });
  useEffect(() => (temSobre ? registrarSobreDaTela(() => abrirRef.current()) : undefined), [temSobre]);

  return (
    <>
      {marcador}
      {temSobre ? (
        <InfoNaBarra>
          <button
            type="button"
            data-tour="sobre-da-tela"
            onClick={abrirSobre}
            title="Sobre esta tela"
            aria-label="Sobre esta tela"
            className="rounded-sm p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-900"
          >
            <Info className="size-4" />
          </button>
        </InfoNaBarra>
      ) : null}
      {comAcoes ? (
        <AcoesNaBarra>
          {selo}
          {acoes}
          {exportar}
        </AcoesNaBarra>
      ) : null}
      {etapas ? <TourDaTela nome="Sobre Esta Tela" etapas={etapas} onEncerrar={() => setEtapas(null)} /> : null}
      {/* Painel lateral, da direita para a esquerda, como o relatório das importações em vigor. */}
      <PainelInformacao aberto={sobreAberto} onMudar={setSobreAberto} titulo="Sobre Esta Tela">
        {sobre ? <TextoPainel>{sobre}</TextoPainel> : null}
        {comoUsar || exportar ? (
          <SecaoPainel titulo="Como Usar Esta Tela">
            {/*
             * A barra do topo (17/12/2026): onde ficam as abas e os botões, antes dos itens da tela (que citam as abas e os botões pelo
             * nome).
             */}
            {extras.abas || comAcoes ? (
              <ul className="mb-1.5">
                {extras.abas ? (
                  <li>
                    As abas desta tela ficam no caminho da barra do topo, depois do nome da tela: clique no nome da aba aberta
                    para ver a lista das outras e trocar de aba.
                  </li>
                ) : null}
                {comAcoes ? (
                  <li>
                    Os botões desta tela ficam na lista de ações: clique no botão Ações (as três barras em amarelo-ouro, no fim da barra do topo) para abri-la, logo abaixo dele. As
                    opções de ligar e desligar são chaves, à direita do nome (a bolinha à direita, ligada). A lista fecha depois de escolher uma
                    ação, com outro clique no botão Ações, com o Esc ou com um clique fora dela.
                  </li>
                ) : null}
              </ul>
            ) : null}
            {exercicio !== null ? (
              <ul className="mb-1.5">
                <li>
                  Os cadastros desta tela são os do Exercício {exercicio} (à direita da barra do topo). Cada exercício tem os seus: mudar um cadastro
                  aqui não muda os dos outros exercícios. Para abrir outro exercício, clique em “Cadastros Gerais”, no início do caminho da barra do topo.
                </li>
              </ul>
            ) : null}
            {comoUsar}
            {/* A largura das colunas (13/11/2026), nas telas com tabela (fora dos modais): antes do Exportar, que fica por último. */}
            {extras.tabela ? (
              <ul className={comoUsar ? "mt-1.5" : undefined}>
                <li>
                  Para ajustar a largura de uma coluna, arraste a divisa à direita do rótulo dela (o traço claro entre os rótulos): a coluna alarga e a
                  vizinha da direita estreita, sem mudar a ordem nem a largura da tabela. Dois cliques na divisa voltam a tabela às larguras padrão. O SIG
                  guarda as larguras neste navegador, na proporção da tabela: num monitor de outra resolução (ou com a janela mais larga ou mais
                  estreita), a tabela continua na largura da tela, e as colunas crescem ou diminuem juntas; as colunas só com ícone (a alça de
                  arrastar a linha, o lápis) ficam como estão.
                </li>
              </ul>
            ) : null}
            {/*
             * O Exportar da tabela (30/10/2026), em todas as telas que o têm: o último item da lista do Como Usar (04/11/2026, pedido
             * do Adão; antes, numa seção à parte). Os Como Usar são listas: esta continua a da tela, com o mesmo espaço entre os itens.
             */}
            {exportar ? (
              <ul className={comoUsar ? "mt-1.5" : undefined}>
                <li>
                  “Exportar”, o último item da lista de ações, leva a tabela da tela a um arquivo Excel ou PDF: as linhas que os filtros dos rótulos
                  deixam, na ordem escolhida, e as colunas com rótulo (sem as de ações). O arquivo traz o título da tela, quem o gerou e quando.
                  {comoExportar ? <> {comoExportar}</> : null}
                </li>
              </ul>
            ) : null}
          </SecaoPainel>
        ) : null}
      </PainelInformacao>
    </>
  );
}
