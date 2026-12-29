import { useSyncExternalStore } from "react";

/**
 * O Sobre Esta Tela da tela aberta (28/12/2026, pedido do Adão: no menu do usuário, o "Sobre esta Tela" no lugar da Introdução ao SIG,
 * repetindo o ícone de informação da barra do topo). O CabecalhoDaTela registra como abrir o dele; o menu do usuário abre o último
 * registrado (o da tela, ou o da aba dentro dela) e some nas telas sem Sobre.
 */
const abridores: Array<{ abrir: () => void }> = [];
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((o) => o());

/** Registra como abrir o Sobre da tela; devolve a função que tira o registro (ao sair da tela). */
export function registrarSobreDaTela(abrir: () => void): () => void {
  const item = { abrir };
  abridores.push(item);
  avisar();
  return () => {
    const k = abridores.indexOf(item);
    if (k >= 0) abridores.splice(k, 1);
    avisar();
  };
}

/** Abre o Sobre Esta Tela da tela aberta (o último registrado). */
export const abrirSobreDaTela = () => abridores.at(-1)?.abrir();

/** Se a tela aberta tem o Sobre Esta Tela. */
export function useTemSobreDaTela() {
  return useSyncExternalStore(
    (o) => {
      ouvintes.add(o);
      return () => ouvintes.delete(o);
    },
    () => abridores.length > 0,
    () => false,
  );
}
