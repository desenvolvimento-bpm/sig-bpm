import { redirect } from "next/navigation";

/**
 * A antiga aba Alocação nas Linhas: as Regras de Rateio (02/12/2026) a substituíram. O endereço antigo leva para lá.
 */
export default function AlocacaoLinhasPage() {
  redirect("/cadastros/regras-rateio");
}
