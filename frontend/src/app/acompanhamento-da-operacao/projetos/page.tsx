import { redirect } from "next/navigation";

/** A tela Projetos do Acompanhamento da Operação abre na primeira aba. */
export default function ProjetosPage() {
  redirect("/acompanhamento-da-operacao/projetos/liberacao-de-projetos-matriz");
}
