"use client";

import { Fragment } from "react";
import { useQuery } from "@tanstack/react-query";

import { FUNDO_DE_RESULTADO, fundoDaLinha, fundoDoOrcado, ROTULO_DO_ORCADO } from "@/app/fechamento-mensal/[anoMes]/resultados/components/NiveisDRE";
import { BotaoMeses, useMesesRecolhidos } from "@/app/resultados-empresariais/components/MesesRecolhidos";
import { TabelaLarga } from "@/app/resultados-empresariais/components/TabelaLarga";
import { formato, mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import type { ColunaExportavel } from "@/components/shared/ExportarTabela";

import { AVISO, Carregando, Erro, MENSAGEM } from "../components/SeletorVenda";
import { realizadoObraService, rotuloDaVersao, type FichasTecnicas as Fichas, type IndicadorDaFicha } from "../services/realizadoObraService";

/** A chave da aba Fichas Técnicas, a última dos Resultados (depois das linhas da obra). */
export const ABA_FICHAS = "fichas-tecnicas";

/** As Fichas Técnicas da venda escolhida, pedidas só com a aba aberta (o servidor consulta o Plannix). */
export const useFichasTecnicas = (ativa: boolean) => useQuery({ queryKey: ["realizado-obra", "fichas-tecnicas"], queryFn: realizadoObraService.fichasTecnicas, enabled: ativa });

/** O valor com duas casas; o que arredonda para zero sai sem o sinal ("0,00", e não "-0,00"). */
const texto = (v: number | null | undefined) => {
  if (v === null || v === undefined) return "—";
  const t = formato.valor(v);
  return /[1-9]/.test(t) ? t : t.replace("-", "");
};
/** Diferença: o realizado menos o vendido, com o sinal (o que arredonda para zero, sem sinal). */
const diferenca = (i: IndicadorDaFicha) => {
  if (i.realizado === null || i.vendido === null) return "—";
  const d = i.realizado - i.vendido;
  const t = formato.valor(d);
  return d > 0 && /[1-9]/.test(t) ? `+${t}` : t;
};
/** Atingimento: o realizado sobre o vendido menos 100%, com o sinal; sem o vendido, traço. */
const atingimento = (i: IndicadorDaFicha) => (i.realizado === null || !i.vendido ? "—" : formato.atingimento(i.realizado / i.vendido));

/** Uma linha do Exportar: a da tabela, com o nome da linha da obra. */
type LinhaDoExportar = IndicadorDaFicha & { linha: string };

/** As colunas e as linhas do Exportar da aba: os indicadores na ordem da tabela, com a linha da obra (a subdivisão) na primeira coluna. */
export function exportarFichas(dados: Fichas): { colunas: ColunaExportavel<LinhaDoExportar>[]; linhas: LinhaDoExportar[] } {
  const numero = (chave: string, rotulo: string, valor: (l: LinhaDoExportar) => number | null): ColunaExportavel<LinhaDoExportar> => ({
    chave,
    rotulo,
    tipo: "numero",
    moeda: false,
    valor: (l) => valor(l) ?? undefined,
    texto: (l) => texto(valor(l)),
  });
  return {
    colunas: [
      { chave: "linha", rotulo: "Linha", valor: (l) => l.linha },
      { chave: "descricao", rotulo: "Descrição", valor: (l) => l.descricao },
      ...dados.meses.map((m, i) => numero(`m${i}`, m.rotulo, (l) => l.meses[i] ?? null)),
      numero("realizado", "Realizado", (l) => l.realizado),
      ...(dados.comVendido
        ? [
            numero("vendido", `Vendido ${rotuloDaVersao(dados.versao)}`, (l) => l.vendido),
            { chave: "diferenca", rotulo: "Diferença", texto: diferenca } satisfies ColunaExportavel<LinhaDoExportar>,
            { chave: "atingimento", rotulo: "Atingimento", texto: atingimento } satisfies ColunaExportavel<LinhaDoExportar>,
          ]
        : []),
    ],
    linhas: dados.tabelas.flatMap((t) => t.indicadores.map((i) => ({ ...i, linha: t.nome }))),
  };
}

const th = "px-1.5 py-2 text-right text-xs font-bold whitespace-nowrap text-gray-900";
const td = "px-1.5 py-1.5 text-right whitespace-nowrap";

/**
 * A tabela da aba (20/12/2026, pedido do Adão: uma tabela só): a descrição, os meses (recolhidos, nenhum), o Realizado, o Vendido e as
 * variações; cada linha da obra (e a Montagem) é uma subdivisão, no amarelo dos títulos das seções das Premissas dos analíticos
 * (FUNDO_DE_RESULTADO), com os indicadores dela embaixo.
 */
function TabelaDasFichas({ dados, recolhido, alternarMeses }: { dados: Fichas; recolhido: boolean; alternarMeses: () => void }) {
  const meses = recolhido ? [] : dados.meses.map((_, i) => i);
  const fundo = fundoDaLinha({ codigo: "", tipo: "ITEM" });
  const doVendido = fundoDoOrcado({ codigo: "", tipo: "ITEM" });
  // As larguras dos Resultados: a descrição em 420 px, o mês em 96, os totais em 104 e as variações em 96.
  const larguras = [420, ...meses.map(() => 96), 104, ...(dados.comVendido ? [104, 96, 96] : [])];
  return (
    <TabelaLarga
      larguras={larguras}
      cabecalho={
        <tr className="border-b border-gray-300">
          <th className="left-0 !z-20 px-3 py-2 text-left">
            <span className="flex items-center gap-3">
              {dados.meses.length ? (
                <span data-fora-da-imagem className="flex shrink-0 items-center gap-1.5">
                  <BotaoMeses recolhido={recolhido} onAlternar={alternarMeses} todos />
                </span>
              ) : null}
              <span className="truncate text-sm font-bold tracking-wide whitespace-nowrap text-gray-900 uppercase">Fichas Técnicas</span>
            </span>
          </th>
          {meses.map((i) => (
            <th key={dados.meses[i].mes} className={`${th} border-l border-gray-300`}>
              {dados.meses[i].rotulo}
            </th>
          ))}
          <th className={`${th} border-l border-gray-300`}>REALIZADO</th>
          {dados.comVendido ? (
            <>
              <th className={`${th} ${ROTULO_DO_ORCADO}`}>VENDIDO {rotuloDaVersao(dados.versao)}</th>
              <th className={`${th} ${ROTULO_DO_ORCADO} border-l border-gray-300`}>DIFERENÇA</th>
              <th className={`${th} ${ROTULO_DO_ORCADO}`}>ATINGIMENTO</th>
            </>
          ) : null}
        </tr>
      }
      corpo={dados.tabelas.map((t) => (
        <Fragment key={t.chave}>
          {/* A subdivisão da linha da obra, como os títulos das seções das Premissas: o nome preso à esquerda ao rolar para os lados. */}
          <tr className="border-y border-gray-300">
            <td colSpan={larguras.length} className={`${FUNDO_DE_RESULTADO} px-3 py-2 text-sm font-bold tracking-wide text-gray-900 uppercase`}>
              <span className="sticky left-3">{t.nome}</span>
            </td>
          </tr>
          {t.indicadores.map((i) => (
            <tr key={i.chave} className="border-t border-gray-100">
              <td className={`sticky left-0 z-10 py-1.5 pr-3 pl-4 break-words text-gray-700 ${fundo}`}>{i.descricao}</td>
              {meses.map((k) => (
                <td key={k} className={`${td} border-l border-gray-100 ${fundo}`}>
                  {texto(i.meses[k])}
                </td>
              ))}
              <td className={`${td} border-l border-gray-100 ${fundo}`}>{texto(i.realizado)}</td>
              {dados.comVendido ? (
                <>
                  <td className={`${td} ${doVendido}`}>{texto(i.vendido)}</td>
                  <td className={`${td} border-l border-gray-200 ${doVendido}`}>{diferenca(i)}</td>
                  <td className={`${td} ${doVendido}`}>{atingimento(i)}</td>
                </>
              ) : null}
            </tr>
          ))}
        </Fragment>
      ))}
    />
  );
}

/**
 * A aba Fichas Técnicas dos Resultados do Realizado por Obra (18/12/2026, pedido do Adão): uma tabela, com uma subdivisão por linha de
 * produção da obra (a Capacidade de Produção, o Volume Médio e o Aço CA e CP) e, com montagem, uma da Montagem (a Capacidade de
 * Montagem); os avisos no alto.
 */
export function FichasTecnicas() {
  const consulta = useFichasTecnicas(true);
  const [recolhido, alternarMeses] = useMesesRecolhidos();
  const dados = consulta.data;
  if (consulta.isError) return <Erro>{mensagemDeErro(consulta.error, "Erro ao carregar as fichas técnicas.")}</Erro>;
  if (!dados) return <Carregando />;
  return (
    <div data-tour="fichas-tecnicas" className="space-y-6">
      {dados.avisos.length ? (
        <div className={`${AVISO} space-y-1`}>
          {dados.avisos.map((a) => (
            <p key={a}>{a}</p>
          ))}
        </div>
      ) : null}
      {dados.tabelas.length ? (
        <TabelaDasFichas dados={dados} recolhido={recolhido} alternarMeses={alternarMeses} />
      ) : (
        <p className={MENSAGEM}>A venda não tem linhas de produção nem Montagem com valores.</p>
      )}
    </div>
  );
}
