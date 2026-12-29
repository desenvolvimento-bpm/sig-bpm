"use client";

import { Children, isValidElement, type ReactNode } from "react";

import { BarraDaTabela } from "@/components/shared/BarraDaMarcacao";
import { DestaqueFlutuante, useDestaqueFlutuante } from "@/components/shared/DestaqueFlutuante";
import { NomeDaTabela, RotuloDaColunaDoNome } from "@/components/shared/NomeDaTabela";
import { textoDe } from "@/components/ui/barra-de-icones";
import { plural } from "@/lib/texto";

import { TabelaLarga } from "@/app/resultados-empresariais/components/TabelaLarga";

/**
 * O padrão das abas com tabela (pedido do Adão de 20/11/2026, como nas Premissas; desde 18/12/2026, pedido dele, no modelo da barra da
 * marcação): o nome da tabela vai para o rótulo da primeira coluna (a descrição, na dica dele) e, acima da tabela, a barra dela — a
 * contagem das linhas e as funções da tabela só com os ícones, com o Exportar por último — flutua sobre a tabela ao rolar a tela
 * (useDestaqueFlutuante), e os rótulos da tabela ficam presos logo abaixo da barra do topo (TabelaLarga). Nas Configurações dos
 * cenários (as cópias dos cadastros, o Comparativo e os Reajustes), nas Verificações das Premissas, no Estoque, nos Estornos de
 * Impostos e na Receita Prévia.
 */

/** Uma coluna da tabela: o rótulo, a largura (px; as colunas se esticam até a largura da tela) e o alinhamento. */
export type ColunaDaTabela = { rotulo: ReactNode; largura: number; direita?: boolean; chave?: string };

/**
 * As células de texto das tabelas (as das Premissas): o texto ocupa a largura toda da coluna e, quando não cabe, quebra a
 * linha. As células de números, datas e códigos curtos acrescentam whitespace-nowrap, para ficarem numa linha só.
 */
export const TD = "px-3 py-1.5 break-words";

/** A contagem das linhas na barra da tabela: "12 unidades" ou, com os filtros, "3 de 12 unidades". */
export const contagem = (total: number, geral: number, [um, varios]: [string, string]) =>
  total === geral ? `${geral} ${plural(geral, um, varios)}` : `${total} de ${geral} ${plural(geral, um, varios)}`;

type PropsDoDestaque = {
  titulo: string;
  descricao: ReactNode;
  /** O texto da barra, antes das funções (a contagem das linhas). */
  texto?: ReactNode;
  children?: ReactNode;
  /** Os avisos, abaixo da barra (não flutuam com ela). */
  abaixo?: ReactNode;
};

/**
 * O destaque da tabela. Na TabelaComDestaque (18/12/2026), ele vira o nome no rótulo da primeira coluna (com a descrição na dica), a
 * barra da tabela (`texto` e as funções) e os avisos (`abaixo`) logo abaixo dela; sozinho (o Cenário Comparado), o cartão com o título,
 * a descrição e o botão à direita.
 */
export function Destaque({ titulo, descricao, children, abaixo }: PropsDoDestaque) {
  return (
    <div className="space-y-2 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        {/* Com muitos botões, eles descem para a linha de baixo (à direita), sem espremer o título e a descrição. */}
        <div className="min-w-72 flex-1">
          {/* A descrição no balão do título (28/12/2026, pedido do Adão: as descrições em balões). */}
          <h2 data-balao={textoDe(descricao).trim() || undefined} className="cursor-help text-base font-bold tracking-wide text-gray-900 uppercase">
            {titulo}
          </h2>
        </div>
        {children ? <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">{children}</div> : null}
      </div>
      {abaixo}
    </div>
  );
}

/** A linha de rótulos das colunas (na primeira, o nome da tabela, quando a TabelaComDestaque o passa). */
export function cabecalhoDe(colunas: ColunaDaTabela[]) {
  return (
    <tr className="border-b border-gray-300">
      {colunas.map((c, i) => (
        <th key={c.chave ?? (typeof c.rotulo === "string" ? c.rotulo : i)} className={`px-3 py-2 text-xs font-bold ${c.direita ? "text-right" : "text-left"}`}>
          {i === 0 ? <RotuloDaColunaDoNome rotulo={c.rotulo} /> : c.rotulo}
        </th>
      ))}
    </tr>
  );
}

/**
 * A tabela com o destaque: o nome no rótulo da primeira coluna e a barra acima da tabela, que flutua sobre ela ao rolar (sem texto nem
 * funções, sem a barra). As colunas (`colunas`) ou, para um cabeçalho próprio (duas linhas de rótulos), as larguras e o cabeçalho.
 */
export function TabelaComDestaque({
  destaque,
  colunas,
  larguras,
  cabecalho,
  corpo,
}: {
  destaque: ReactNode;
  colunas?: ColunaDaTabela[];
  larguras?: number[];
  cabecalho?: ReactNode;
  corpo: ReactNode;
}) {
  // O destaque (Destaque) em partes: o nome e a descrição para o rótulo, o texto e as funções para a barra, os avisos abaixo dela.
  const p = isValidElement(destaque) && destaque.type === Destaque ? (destaque.props as PropsDoDestaque) : null;
  const barra = p ? (p.texto || Children.toArray(p.children).length ? <BarraDaTabela texto={p.texto}>{p.children}</BarraDaTabela> : null) : destaque;
  const { refOriginal, refArea, refFlutuante, flutuar, rotulos } = useDestaqueFlutuante(!!barra);
  return (
    <NomeDaTabela.Provider value={p ? { titulo: p.titulo, dica: textoDe(p.descricao).trim() || undefined } : null}>
      <section className="space-y-2">
        {barra ? <div ref={refOriginal}>{barra}</div> : null}
        {p?.abaixo ? <div>{p.abaixo}</div> : null}
        <div ref={refArea}>
          {barra ? (
            <DestaqueFlutuante refFlutuante={refFlutuante} flutuar={flutuar} rotulos={rotulos} centralizada={!!p}>
              {barra}
            </DestaqueFlutuante>
          ) : null}
          <TabelaLarga larguras={larguras ?? (colunas ?? []).map((c) => c.largura)} cabecalho={cabecalho ?? cabecalhoDe(colunas ?? [])} corpo={corpo} />
        </div>
      </section>
    </NomeDaTabela.Provider>
  );
}

/** A linha da tabela vazia (ou do filtro sem resultado). */
export function LinhaVazia({ colunas, texto }: { colunas: number; texto: string }) {
  return (
    <tr>
      <td colSpan={colunas} className="px-3 py-6 text-center text-gray-500">
        {texto}
      </td>
    </tr>
  );
}
