"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/**
 * Leva o endereço de uma tela que saiu do mês à tela nova da mesma competência (07/12/2026, pedido do Adão): as antigas telas Rateios
 * e Linhas são abas da tela Resultados (`dre?aba=rateios`, `dre?aba=linhas`), e a antiga Totais › Indicadores é o Painel de Bordo
 * (`painel`). `destino`: o trecho depois de /competencias/AAAA-MM/.
 */
export function RedirecionarNoMes({ destino }: { destino: string }) {
  const { anoMes } = useParams<{ anoMes: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/fechamento-mensal/${anoMes}/${destino}`);
  }, [anoMes, destino, router]);
  return <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
}
