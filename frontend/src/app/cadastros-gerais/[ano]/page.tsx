"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { usePermissions } from "@/context/PermissionContext";
import { comOExercicio } from "@/lib/exercicioDaRota";
import { itemPermitido, navGrupos } from "@/lib/navigation-config";

/** Um exercício dos Cadastros Gerais sem a aba (14/12/2026, /cadastros/aaaa): abre a primeira aba que o perfil alcança nele. */
export default function ExercicioPage() {
  const { ano } = useParams<{ ano: string }>();
  const router = useRouter();
  const { hasPermission } = usePermissions();
  useEffect(() => {
    const grupo = navGrupos.flatMap((g) => g.itens).find((i) => i.inicio?.href === "/cadastros-gerais");
    const primeira = grupo ? itemPermitido({ ...grupo, inicio: undefined }, hasPermission)?.telas?.[0]?.href : undefined;
    router.replace(primeira && /^\d{4}$/.test(ano) ? comOExercicio(primeira, Number(ano)) : "/cadastros-gerais");
  }, [ano, hasPermission, router]);
  return (
    <ProtectedLayout>
      <div className="h-40 animate-pulse rounded-sm bg-gray-100" />
    </ProtectedLayout>
  );
}
