import { redirect } from "next/navigation";

/** A tela Comercial do Acompanhamento da Operação abre na primeira aba. */
export default function ComercialPage() {
  redirect("/acompanhamento-da-operacao/comercial/vendas-efetivadas");
}
