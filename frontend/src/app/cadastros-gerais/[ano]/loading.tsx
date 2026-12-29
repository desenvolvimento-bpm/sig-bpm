import { LoadingSkeleton } from "@/components/shared/LoadingSkeleton";

/**
 * As telas de um exercício dos Cadastros Gerais (14/12/2026, os Exercícios) têm o ano na URL, como as da competência: o Next as renderiza
 * a cada requisição, e este arquivo dá a elas a fronteira de Suspense que o Cache Components exige.
 */
export default function CarregandoExercicio() {
  return (
    <div className="p-4 md:p-6">
      <LoadingSkeleton rows={6} />
    </div>
  );
}
