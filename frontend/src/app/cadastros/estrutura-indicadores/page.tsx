import { redirect } from "next/navigation";

/** O endereço antigo da aba Indicadores: Cadastros Gerais / Analítico abre na aba Resultados, a primeira dos tipos de indicador. */
export default function EstruturaIndicadoresPage() {
  redirect("/cadastros/indicadores-resultados");
}
