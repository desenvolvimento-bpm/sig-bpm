import { Suspense } from "react";

import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ExerciciosContent } from "./ExerciciosContent";

/** Os Exercícios dos Cadastros Gerais (14/12/2026, pedido do Adão): o início do processo, como as Competências do Fechamento Mensal. */
export default function ExerciciosPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_exercicios:ler" fallback={<SemLeitura />}>
        <Suspense fallback={<div className="h-40 animate-pulse rounded-sm bg-gray-100" />}>
          <ExerciciosContent />
        </Suspense>
      </PermissionGuard>
    </ProtectedLayout>
  );
}
