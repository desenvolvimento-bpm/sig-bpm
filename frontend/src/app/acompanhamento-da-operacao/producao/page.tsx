import { redirect } from "next/navigation";

/** A tela Produção do Acompanhamento da Operação abre na primeira aba. */
export default function ProducaoPage() {
  redirect("/acompanhamento-da-operacao/producao/producao-volume-matriz");
}
