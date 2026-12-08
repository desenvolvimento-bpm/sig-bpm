import { ProtectedLayout } from "@/components/layout/ProtectedLayout";

import { RedirecionarNoMes } from "../dre/components/RedirecionarNoMes";

/** O endereço da antiga tela Rateios do mês: a aba Rateios da tela Resultados. */
export default function RateiosPage() {
  return (
    <ProtectedLayout>
      <RedirecionarNoMes destino="dre?aba=rateios" />
    </ProtectedLayout>
  );
}
