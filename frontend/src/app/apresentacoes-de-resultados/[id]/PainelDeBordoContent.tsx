"use client";

import { useParams } from "next/navigation";

import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { DocumentoDosSlides } from "@/app/apresentacoes-de-resultados/_slides/[id]/RelatorioExecutivoContent";
import { PAINEIS_DE_BORDO, ProvedorDoProcesso } from "@/app/apresentacoes-de-resultados/_slides/components/processo";

import { BarraDoPainel } from "../components/BarraDoPainel";
import { ConfiguracoesDoPainel } from "../components/ConfiguracoesDoPainel";

/**
 * As etapas da tela Configurações da apresentação no tour do Sobre Esta Tela (28/12/2026, pedido do Adão: o Sobre em tour): as abas Geral e
 * Comparativos e os grupos delas (as marcas `data-tour` de ConfiguracoesDoPainel, CompartilharPainel e ConfiguracoesDoRelatorio).
 */
const ETAPAS_DAS_CONFIGURACOES: EtapaDoTour[] = [
  {
    titulo: "Abas",
    alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
    texto: "Geral, com o nome, a referência, a visualização e os editores, e Comparativos, com as comparações dos cards e das tabelas.",
  },
  {
    titulo: "Apresentação",
    alvo: '[data-tour="grupo-apresentacao"]',
    texto: "O Nome, a Referência (o realizado de uma competência ou um cenário) e a Visualização (Privada ou Pública). As mudanças se salvam na hora.",
    semAlvo: "O grupo Apresentação fica na aba Geral.",
  },
  {
    titulo: "Compartilhar",
    alvo: '[data-tour="grupo-compartilhar"]',
    texto: "Os usuários que editam a apresentação com quem a criou: Convidar abre a lista dos usuários com a permissão de editar, e Remover tira um editor.",
    semAlvo: "O grupo Compartilhar fica na aba Geral.",
  },
  {
    titulo: "Comparativos",
    alvo: '[data-tour="comparacao-padrao"]',
    texto: "A Comparação Padrão, o orçado dos Cards e das Tabelas Padrão, e a Comparação PROVA, os cenários dos objetos PROVA, cada um na cor dele.",
    semAlvo: "A Comparação Padrão e a PROVA ficam na aba Comparativos.",
  },
];

/**
 * Uma apresentação de Apresentações de Resultados (28/12/2026; antes, um painel de bordo, 31/10/2026, pedido do Adão): a mesma tela dos
 * Relatórios Executivos (o editor, a apresentação, o PDF e os blocos), no processo das apresentações — a barra com a apresentação, as
 * Configurações (com o nome, a visualização e a competência) e uma tela só, Apresentação, com as páginas; a finalização de cada slide
 * (28/12/2026) e a competência automática (03/11/2026), a última fechada, sempre.
 */
export function PainelDeBordoContent() {
  const { id } = useParams<{ id: string }>();
  useRegistrarAcessoTela("/apresentacoes-de-resultados");
  return (
    <ProvedorDoProcesso value={PAINEIS_DE_BORDO}>
      <DocumentoDosSlides
        id={id}
        barra={(painel, chave, onMudar) => <BarraDoPainel painel={painel} chave={chave} onMudar={onMudar} />}
        configuracoes={(painel, excluir) => <ConfiguracoesDoPainel painelId={painel.id} excluir={excluir} />}
        conceito={(painel) =>
          `A apresentação ${painel.nome}, de ${painel.referencia ? `${painel.referencia.nome} até ${painel.rotuloMes}` : painel.automatica ? `${painel.rotuloMes} (a última competência fechada)` : painel.rotuloMes}: os slides com os cards, os gráficos, as tabelas de Resultados, as anotações, os textos, as imagens e os vídeos. Criada por ${painel.criadoPor}.`
        }
        etapasDasConfiguracoes={() => ETAPAS_DAS_CONFIGURACOES}
      />
    </ProvedorDoProcesso>
  );
}
