// O createPortal do react-dom (17/12/2026, a barra do topo: o seletor, as etiquetas e as ações de cada tela vão para os espaços dela
// por portais). O pacote react-dom não traz os tipos e o @types/react-dom não está instalado: só a assinatura usada.
declare module "react-dom" {
  import type { ReactNode, ReactPortal } from "react";

  export function createPortal(children: ReactNode, container: Element | DocumentFragment, key?: string | null): ReactPortal;
}
