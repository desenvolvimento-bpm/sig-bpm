import { redirect } from "next/navigation";

/** O endereço antigo da aba Painel de Bordo: Cadastros Gerais / Analítico abre na aba Resultados, a primeira dos tipos de indicador. */
export default function PainelBordoPage() {
  redirect("/cadastros/indicadores-resultados");
}
