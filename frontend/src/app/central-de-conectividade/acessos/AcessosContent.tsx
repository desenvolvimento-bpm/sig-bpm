"use client";

import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { usePermissions } from "@/context/PermissionContext";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { AcessosDaApi } from "@/app/central-de-conectividade/apis/components/AcessosDaApi";

/** As abas da tela (13/11/2026): por ora, os acessos às APIs. */
const ABAS = [{ chave: "apis", rotulo: "APIs" }] as const;
type ChaveDaAba = (typeof ABAS)[number]["chave"];

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos): o que a tela mostra, o período, os
 * destaques, o gráfico e as tabelas dos pedidos e, para quem edita a tela, os bloqueios.
 */
function tourDosAcessos(editaTodos: boolean): EtapaDoTour[] {
  return [
    {
      titulo: "Acessos",
      texto: "Quem acessa os dados do SIG pelas APIs, e de onde: os pedidos de cada período, com o motivo das recusas. Cada pedido fica também na Auditoria.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "A aba APIs traz os pedidos às APIs da tela APIs, na Central de Conectividade.",
    },
    {
      titulo: "Período",
      alvo: '[data-tour="periodo-dos-acessos"]',
      texto: editaTodos
        ? "Escolhe os últimos 7, 30 ou 90 dias. Você edita a tela e vê os pedidos de todos os usuários."
        : "Escolhe os últimos 7, 30 ou 90 dias. Você vê os seus pedidos; quem edita a tela vê os de todos os usuários.",
    },
    {
      titulo: "Destaques",
      alvo: '[data-tour="destaques-dos-acessos"]',
      texto: "Os pedidos, os recusados, os usuários e os endereços do período. Os endereços são os computadores ou os servidores que chamaram as APIs.",
    },
    {
      titulo: "Pedidos por Dia",
      alvo: '[data-tour="pedidos-por-dia"]',
      texto: "Os pedidos atendidos e os recusados de cada dia. Pare o mouse sobre um dia para ver os números.",
    },
    {
      titulo: "Pedidos por Usuário e por Endereço",
      alvo: '[data-tour="pedidos-por-usuario"]',
      texto: "Os pedidos de cada usuário e de cada endereço, com os recusados e o último pedido.",
    },
    ...(editaTodos
      ? [
          {
            titulo: "Bloquear",
            alvo: '[data-tour="bloqueio-de-acesso"]',
            texto:
              "Na coluna Acesso, o controle deslizante bloqueia ou libera o usuário ou o endereço. O bloqueio vale na hora, para os pedidos e para o token, e fica na Auditoria; o bloqueio de uma API fica no cartão dela, na tela APIs.",
            semAlvo: "Nenhum usuário ou endereço no período para bloquear.",
          },
        ]
      : []),
    {
      titulo: "Pedidos por API",
      alvo: '[data-tour="pedidos-por-api"]',
      texto: "Quantas vezes cada API foi pedida no período, com os recusados.",
    },
    {
      titulo: "Últimos Pedidos",
      alvo: '[data-tour="ultimos-pedidos"]',
      texto: "Cada pedido, com o usuário, o endereço, a API, o resultado (com o motivo da recusa) e o tempo de resposta.",
    },
    {
      titulo: "Exportar",
      alvo: '[data-tour="exportar-dos-acessos"]',
      texto: "Leva os Últimos Pedidos do período a um arquivo Excel ou PDF.",
    },
    {
      titulo: "Tabelas",
      alvo: "main table thead",
      texto: "Para ajustar a largura de uma coluna, arraste a divisa entre dois rótulos; dois cliques nela voltam às larguras padrão.",
    },
  ];
}

/**
 * A tela Acessos (13/11/2026, pedido do Adão), na Central de Conectividade, logo depois de APIs: na aba APIs, os pedidos às APIs do
 * período — quem edita a tela vê os de todos e bloqueia ou libera um usuário ou um endereço; quem só lê vê os próprios.
 */
export function AcessosContent() {
  useRegistrarAcessoTela("/central-de-conectividade/acessos");
  const { hasPermission } = usePermissions();
  const [aba, setAba] = useAbaLembrada<ChaveDaAba>("aba", "apis", ABAS.map((a) => a.chave));
  return (
    <div className="space-y-6">
      <CabecalhoDaTela titulo="Acessos" tour={tourDosAcessos(hasPermission("conectividade_acessos.apis:editar"))} />
      <Abas rotulo="Abas de Acessos" ativa={aba} onMudar={(a) => setAba(a as ChaveDaAba)} abas={[...ABAS]} />
      {aba === "apis" ? <AcessosDaApi /> : null}
    </div>
  );
}
