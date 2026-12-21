import { redirect } from "next/navigation";

/** O Acompanhamento da Operação abre na primeira aba de Projetos (o menu abre na primeira tela que o perfil lê). */
export default function AcompanhamentoDaOperacaoPage() {
  redirect("/acompanhamento-da-operacao/projetos/liberacao-de-projetos-matriz");
}
