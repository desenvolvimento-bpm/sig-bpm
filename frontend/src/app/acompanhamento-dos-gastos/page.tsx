import { redirect } from "next/navigation";

/** O Acompanhamento dos Gastos abre na aba Departamentos (o menu abre na primeira aba que o perfil lê). */
export default function AcompanhamentoDosGastosPage() {
  redirect("/acompanhamento-dos-gastos/departamentos");
}
