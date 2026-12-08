import { ProtectedLayout } from "@/components/layout/ProtectedLayout";

import { RedirecionarNoMes } from "../dre/components/RedirecionarNoMes";

/** O endereço da antiga aba Totais › Indicadores do mês: o Painel de Bordo da competência. */
export default function IndicadoresDoMesPage() {
  return (
    <ProtectedLayout>
      <RedirecionarNoMes destino="painel" />
    </ProtectedLayout>
  );
}
