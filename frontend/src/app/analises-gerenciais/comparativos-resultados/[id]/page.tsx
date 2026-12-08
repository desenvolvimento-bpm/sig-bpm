import { redirect } from "next/navigation";

/** O comparativo abre na tela Resultados (08/12/2026; a outra tela é o Painel de Bordo), como um cenário. */
export default async function ComparativoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/analises-gerenciais/comparativos-resultados/${id}/resultados`);
}
