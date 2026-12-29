"use client";

import type { ReactNode } from "react";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { Paginacao } from "@/components/shared/Paginacao";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";

import { CaixaApenasAtivas, type ControleApenasAtivas } from "./ApenasAtivas";

type CadastroShellProps = {
  titulo: string;
  /**
   * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão): as etapas, repassadas ao CabecalhoDaTela, que acrescenta no fim as do
   * Exercício, das Tabelas e do Exportar. A tabela do cadastro é a parte `[data-tour="tabela-do-cadastro"]`.
   */
  tour?: EtapaDoTour[];
  /** O Sobre Esta Tela em painel, nas telas ainda sem o `tour`. */
  descricao?: string;
  /** Orientações de uso, no painel Sobre Esta Tela (sem o `tour`). */
  comoUsar?: ReactNode;
  total: number;
  pagina: number;
  porPagina: number;
  onPaginaChange: (pagina: number) => void;
  /** Sem ele, a quantidade por página é fixa. */
  onPorPaginaChange?: (porPagina: number) => void;
  carregando: boolean;
  /** Botões à direita do título, como o de recarga da planilha. */
  acoes?: ReactNode;
  /** A caixa "Apenas Ativas" (Cadastros Gerais), logo antes dos botões. */
  apenasAtivas?: ControleApenasAtivas;
  /** O Exportar da tabela (30/10/2026, `ExportarTabela`). */
  exportar?: ReactNode;
  /** O que o Exportar desta tela tem de próprio, no fim do item dele no Como Usar (07/12/2026: os Cargos; sem o `tour`). */
  comoExportar?: ReactNode;
  /** Um aviso entre o cabeçalho e a tabela, como o resumo do Lançamento Inicial da Gestão de Colaboradores. */
  aviso?: ReactNode;
  children: ReactNode;
};

/**
 * Moldura comum das telas de cadastro: o cabeçalho único, os filtros nos rótulos
 * da tabela e a paginação no rodapé (G6, G7 e G10 do levantamento de layout).
 * Cada tela cuida só das colunas.
 */
export function CadastroShell({
  titulo,
  tour,
  descricao,
  comoUsar,
  total,
  pagina,
  porPagina,
  onPaginaChange,
  onPorPaginaChange,
  carregando,
  acoes,
  apenasAtivas,
  exportar,
  comoExportar,
  aviso,
  children,
}: CadastroShellProps) {
  return (
    <div className="space-y-4">
      <CabecalhoDaTela
        titulo={titulo}
        tour={tour}
        sobre={tour || !descricao ? undefined : <p>{descricao}</p>}
        comoUsar={tour ? undefined : comoUsar}
        exportar={exportar}
        comoExportar={tour ? undefined : comoExportar}
        acoes={
          apenasAtivas ? (
            <div className="flex flex-wrap items-center gap-4">
              <CaixaApenasAtivas {...apenasAtivas} />
              {acoes}
            </div>
          ) : (
            acoes
          )
        }
      />
      {aviso}
      <div data-tour="tabela-do-cadastro">
        <QuadroTabela
          rodape={<Paginacao total={total} pagina={pagina} porPagina={porPagina} onPagina={onPaginaChange} onPorPagina={onPorPaginaChange} carregando={carregando} />}
        >
          {children}
        </QuadroTabela>
      </div>
    </div>
  );
}
