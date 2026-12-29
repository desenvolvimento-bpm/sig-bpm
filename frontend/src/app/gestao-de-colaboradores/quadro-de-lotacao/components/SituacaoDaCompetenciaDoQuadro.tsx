"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { StatusCompetenciaBadge } from "@/app/fechamento-mensal/components/StatusCompetenciaBadge";
import { usePermissions } from "@/context/PermissionContext";

import { quadroService } from "../../services/quadroService";

/** A competência do Quadro de Lotação no endereço ("/gestao-de-colaboradores/quadro-de-lotacao/2026-10/realizado" → "2026-10"). */
/**
 * O trecho do endereço de uma aba do Quadro de Lotação (29/12/2026, pedido do Adão: os endereços pelos nomes das abas): a Aprovações
 * fica em "aprovacoes"; a chave dela, nas permissões e nas consultas, continua "controle".
 */
export const trechoDaAba = (chave: string) => (chave === "controle" ? "aprovacoes" : chave);

export function competenciaDoQuadroNaRota(pathname: string) {
  return pathname.match(/^\/gestao-de-colaboradores\/quadro-de-lotacao\/(\d{4}-\d{2})(\/|$)/)?.[1] ?? null;
}

/**
 * A competência aberta (12/11/2026, pedido do Adão; antes, ao lado do título, depois do mês), nas etiquetas da barra do topo, como
 * a do Fechamento Mensal: o mês (17/12/2026: antes, no caminho do topo, que saiu com a barra numa linha só) e a situação. A mesma
 * consulta da lista das competências (o cache dela).
 */
export function SituacaoDaCompetenciaDoQuadro({ anoMes }: { anoMes: string }) {
  const lista = useQuery({ queryKey: ["quadro", "competencias"], queryFn: quadroService.competencias });
  const c = lista.data?.itens.find((x) => `${x.ano}-${String(x.mes).padStart(2, "0")}` === anoMes);
  return (
    <>
      <span className="inline-flex items-center rounded-sm border border-gray-300 bg-gray-50 px-2 py-0.5 text-xs font-bold whitespace-nowrap text-gray-800">
        Competência {anoMes.slice(5, 7)}/{anoMes.slice(0, 4)}
      </span>
      {c ? <StatusCompetenciaBadge status={c.status} /> : null}
    </>
  );
}

/** A última competência aberta neste navegador (o endereço com a aba), para o Quadro de Lotação da barra voltar a ela. */
const ULTIMA = "sig-quadro-ultima-competencia";
export function guardarCompetenciaAberta(caminho: string) {
  try {
    sessionStorage.setItem(ULTIMA, caminho);
  } catch {
    // Sem o armazenamento do navegador, a barra abre a competência mais recente.
  }
}
function ultimaCompetenciaAberta() {
  try {
    return sessionStorage.getItem(ULTIMA);
  } catch {
    return null;
  }
}

/**
 * O Quadro de Lotação sem competência (12/11/2026: a tela da barra): abre a última competência aberta neste navegador (na
 * mesma aba); sem ela, a aberta mais recente ou, sem nenhuma aberta, a mais recente, na primeira aba que o perfil alcança.
 * Sem competências, volta à lista (o início da Gestão de Colaboradores).
 */
export function AbrirQuadroDeLotacao() {
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const lista = useQuery({ queryKey: ["quadro", "competencias"], queryFn: quadroService.competencias });
  useEffect(() => {
    if (!lista.data && !lista.isError) return;
    const itens = lista.data?.itens ?? [];
    const anoMes = (c: { ano: number; mes: number }) => `${c.ano}-${String(c.mes).padStart(2, "0")}`;
    const ultima = ultimaCompetenciaAberta();
    const daUltima = ultima ? competenciaDoQuadroNaRota(ultima) : null;
    if (ultima && daUltima && itens.some((c) => anoMes(c) === daUltima)) return void router.replace(ultima);
    const escolhida = itens.find((c) => c.status === "ABERTA") ?? itens[0];
    const aba = ["movimentacoes", "controle", "realizado", "jornada"].find((a) => hasPermission(`colaboradores_quadro.${a}:ler`));
    router.replace(escolhida && aba ? `/gestao-de-colaboradores/quadro-de-lotacao/${anoMes(escolhida)}/${trechoDaAba(aba)}` : "/gestao-de-colaboradores");
  }, [lista.data, lista.isError, hasPermission, router]);
  return <div className="h-40 animate-pulse rounded-sm bg-gray-100" />;
}
