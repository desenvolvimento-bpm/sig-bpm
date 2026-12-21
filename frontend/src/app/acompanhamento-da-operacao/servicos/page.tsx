import { redirect } from "next/navigation";

/** A tela Serviços do Acompanhamento da Operação abre na primeira aba. */
export default function ServicosPage() {
  redirect("/acompanhamento-da-operacao/servicos/expedicao-matriz");
}
