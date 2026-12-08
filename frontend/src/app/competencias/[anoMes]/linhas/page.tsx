import { ProtectedLayout } from "@/components/layout/ProtectedLayout";

import { RedirecionarNoMes } from "../dre/components/RedirecionarNoMes";

/** O endereço da antiga etapa Linhas do mês: a aba Linhas da tela Resultados. */
export default function LinhasPage() {
  return (
    <ProtectedLayout>
      <RedirecionarNoMes destino="dre?aba=linhas" />
    </ProtectedLayout>
  );
}
