"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * O nome da tabela no rótulo da primeira coluna (18/12/2026, pedido do Adão: os cards de destaque sobre as tabelas no modelo da barra
 * da marcação, com o nome no rótulo da tabela, como "Montagem" no lugar de "Premissas"): a TabelaComDestaque passa o nome e a
 * descrição; a coluna do nome (a primeira, ou a primeira depois da caixa de marcar) mostra o nome, e a dica traz a descrição e o rótulo
 * da coluna.
 */
export const NomeDaTabela = createContext<{ titulo: string; dica?: string } | null>(null);

/** O rótulo da coluna do nome: com o nome da tabela, ele no lugar do rótulo; sem ele, o rótulo da coluna. */
export function RotuloDaColunaDoNome({ rotulo }: { rotulo: ReactNode }) {
  const nome = useContext(NomeDaTabela);
  if (!nome) return <>{rotulo}</>;
  const dica = [nome.dica, typeof rotulo === "string" && rotulo ? `Coluna: ${rotulo}` : null].filter(Boolean).join("\n");
  return (
    <span className="min-w-0 whitespace-normal uppercase" title={dica || undefined}>
      {nome.titulo}
    </span>
  );
}
