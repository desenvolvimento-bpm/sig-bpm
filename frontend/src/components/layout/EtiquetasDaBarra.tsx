import type { ReactNode } from "react";

import { EtiquetasNaBarra } from "./BarraDoTopo";

/**
 * As etiquetas da barra de tarefas (27/10/2026, pedido do Adão; o padrão de todas as barras com etiquetas): a situação do
 * relatório, a da competência, a versão e a marcação do cenário… ficam à direita da barra do topo (17/12/2026: antes dos usuários
 * online e do menu do usuário), e não ao lado do nome do RE, da competência ou do cenário.
 */
export function EtiquetasDaBarra({ children }: { children: ReactNode }) {
  return <EtiquetasNaBarra>{children}</EtiquetasNaBarra>;
}
