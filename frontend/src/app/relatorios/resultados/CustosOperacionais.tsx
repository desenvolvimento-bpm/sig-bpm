"use client";

import { useQuery } from "@tanstack/react-query";

import { type ColunaExportavel, ExportarTabela } from "@/components/shared/ExportarTabela";
import { fundoDoOrcado, ROTULO_DO_ORCADO } from "@/app/competencias/[anoMes]/dre/components/NiveisDRE";

import { TabelaLarga } from "../components/TabelaLarga";
import { ESTILOS_NA_TABELA, type CenarioDoProva } from "../components/cenariosDoProva";
import { formato, mensagemDeErro, relatoriosService, type CustosOperacionais, type MarcacaoComparavel } from "../services/relatoriosService";

/**
 * A aba Custos Operacionais do Painel de Bordo (26/11/2026, pedido do Adão; de início, na tela Resultados — 02/12/2026: no Painel
 * de Bordo, depois de Indicadores), em Resultados Empresariais e nos Cenários (Sintéticos e Analíticos): os custos de produção
 * (Matriz e Filial) e de serviços em R$/dia ou em R$/m³, com a unidade numa coluna própria (02/12/2026), a média de cada trimestre e
 * a Média Mensal. Na Comparação Padrão (e nos cenários, com o comparado deles), a Média Mensal do comparado numa coluna — a Média
 * Orçada, Prevista, Anterior ou Vendida, pela marcação dele (02/12/2026) — e, contra ela, a Diferença e o Atingimento (sem a
 * Eficiência, porque os valores não têm %). Na Comparação PROVA (02/12/2026), a Média Mensal de cada cenário dela, na ordem e nas
 * cores da PROVA, sem as variações (como o Consolidado com a PROVA).
 */

type LinhaDeCusto = CustosOperacionais["linhas"][number];
type Comparado = NonNullable<CustosOperacionais["comparado"]>;
type DoProva = NonNullable<CustosOperacionais["prova"]>[number];

const valor = (v: number | null | undefined) => (v === null || v === undefined ? "—" : formato.valor(v));
/** A Média Mensal menos a do comparado; sem um dos dois, null. */
const diferencaDe = (l: LinhaDeCusto) => (l.media === null || l.comparado === null ? null : l.media - l.comparado);
/** O texto com o sinal: + nos positivos; o que arredonda para zero fica sem sinal. */
function comSinal(v: number) {
  const t = formato.valor(v);
  if (!/[1-9]/.test(t)) return t.replace("-", "");
  return v > 0 ? `+${t}` : t;
}
const textoDaDiferenca = (l: LinhaDeCusto) => {
  const d = diferencaDe(l);
  return d === null ? "—" : comSinal(d);
};
/** O Atingimento: a Média Mensal sobre a do comparado menos 100%, com o sinal; o comparado zero (ou sem ele), traço. */
const textoDoAtingimento = (l: LinhaDeCusto) => (l.media === null || !l.comparado ? "—" : formato.atingimento(l.media / l.comparado));
/** A Média Mensal de um cenário da Comparação PROVA. */
const mediaDoProva = (l: LinhaDeCusto, c: DoProva) => l.prova?.[c.marcacao] ?? null;

/** "JAN/26, FEV/26 e MAR/26". */
const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));
/** Os meses de um trimestre (ou da média) na dica do rótulo. */
const dicaDosMeses = (meses: string[], oQue: string) => (meses.length ? `${oQue}: ${lista(meses)}` : `${oQue}: nenhum mês`);

/** O nome do comparado nas dicas: o rótulo e, se diferente, o cenário. */
const nomeDoComparado = (c: Comparado) => (c.nome && c.nome !== c.rotulo ? `${c.rotulo} (${c.nome})` : c.rotulo);
/** A dica da Média Comparada: o cenário dela ou, sem cenário com a marcação, o aviso. */
const dicaDoComparado = (c: Comparado) => (c.nome === null ? `Nenhum cenário marcado como ${c.rotulo}` : `A Média Mensal de ${nomeDoComparado(c)}`);
/** A dica da média de um cenário da PROVA: a marcação e o cenário. */
const dicaDoProva = (c: DoProva) => `A Média Mensal de ${c.rotulo}: ${c.cenario}`;

/** O fundo das colunas de um comparado numa linha (os indicadores são todos contas: o fundo branco das contas, no tom do orçado). */
const LINHA = { codigo: "", tipo: "ITEM" };

export function TabelaCustosOperacionais({ dados, titulo }: { dados: CustosOperacionais; titulo: string }) {
  // Na Comparação PROVA, as médias dos cenários dela, sem a do comparado e as variações.
  const prova = dados.prova ?? null;
  const comparado = prova ? null : dados.comparado;
  const th = "px-2 py-2 text-right text-xs font-bold whitespace-nowrap text-gray-900";
  const td = "px-2 py-1.5 text-right whitespace-nowrap";
  const larguras = [420, 88, ...dados.trimestres.map(() => 124), 120, ...(comparado ? [124, 112, 116] : []), ...(prova ?? []).map(() => 124)];
  return (
    <TabelaLarga
      larguras={larguras}
      cabecalho={
        <tr className="border-b border-gray-300">
          <th className="left-0 !z-20 px-3 py-2 text-left">
            <span className="block truncate text-sm font-bold tracking-wide whitespace-nowrap text-gray-900 uppercase" title={titulo}>
              {titulo}
            </span>
          </th>
          <th className={`${th} border-l border-gray-300 !text-left`} title="A unidade do indicador: por dia de trabalho (R$/dia) ou por m³ (R$/m³)">
            UNIDADE
          </th>
          {dados.trimestres.map((t, k) => (
            <th key={t.rotulo} className={`${th} ${k === 0 ? "border-l border-gray-300" : ""} !whitespace-normal leading-tight`} title={dicaDosMeses(t.meses, `Os meses do ${t.rotulo}`)}>
              MÉDIA {t.rotulo.toUpperCase()}
            </th>
          ))}
          <th className={`${th} border-l border-gray-300`} title={dicaDosMeses(dados.mesesDaMedia, "Os meses da Média Mensal")}>
            MÉDIA MENSAL
          </th>
          {comparado ? (
            <>
              <th className={`${th} ${ROTULO_DO_ORCADO} border-l border-gray-300`} title={dicaDoComparado(comparado)}>
                {comparado.rotuloDaMedia.toUpperCase()}
              </th>
              <th className={`${th} border-l border-gray-300`} title={`A Média Mensal menos a ${comparado.rotuloDaMedia}`}>
                DIFERENÇA
              </th>
              <th className={th} title={`A Média Mensal sobre a ${comparado.rotuloDaMedia}, menos 100%`}>
                ATINGIMENTO
              </th>
            </>
          ) : null}
          {(prova ?? []).map((c) => (
            <th key={c.marcacao} className={`${th} ${ESTILOS_NA_TABELA[c.marcacao].rotulo} border-l border-gray-300`} title={dicaDoProva(c)}>
              {c.rotuloDaMedia.toUpperCase()}
            </th>
          ))}
        </tr>
      }
      corpo={dados.linhas.map((l) => (
        <tr key={l.chave} className="border-t border-gray-100">
          <td className="sticky left-0 z-10 overflow-hidden bg-white py-1.5 pr-3 pl-4 whitespace-nowrap text-gray-700">
            <span className="block truncate" title={l.descricao}>
              {l.descricao}
            </span>
          </td>
          <td className="border-l border-gray-100 bg-white px-2 py-1.5 whitespace-nowrap text-gray-700">{l.unidade}</td>
          {l.trimestres.map((v, k) => (
            <td key={k} className={`${td} ${k === 0 ? "border-l border-gray-100" : ""} bg-white`}>
              {valor(v)}
            </td>
          ))}
          <td className={`${td} border-l border-gray-300 bg-white`}>{valor(l.media)}</td>
          {comparado ? (
            <>
              <td className={`${td} border-l border-gray-200 ${fundoDoOrcado(LINHA)}`} title={dicaDoComparado(comparado)}>
                {valor(l.comparado)}
              </td>
              <td className={`${td} border-l border-gray-100 bg-white`}>{textoDaDiferenca(l)}</td>
              <td className={`${td} bg-white`}>{textoDoAtingimento(l)}</td>
            </>
          ) : null}
          {(prova ?? []).map((c) => (
            <td key={c.marcacao} className={`${td} border-l border-gray-200 ${ESTILOS_NA_TABELA[c.marcacao].fundo(LINHA)}`} title={dicaDoProva(c)}>
              {valor(mediaDoProva(l, c))}
            </td>
          ))}
        </tr>
      ))}
    />
  );
}

/** O Exportar da aba (Excel ou PDF), com as colunas da tela. */
export function ExportarCustosOperacionais({ dados, titulo }: { dados: CustosOperacionais | undefined; titulo: string }) {
  if (!dados) return null;
  const prova = dados.prova ?? null;
  const comparado = prova ? null : dados.comparado;
  const colunas: ColunaExportavel<LinhaDeCusto>[] = [
    { chave: "indicador", rotulo: "Indicador", valor: (l) => l.descricao },
    { chave: "unidade", rotulo: "Unidade", valor: (l) => l.unidade },
    ...dados.trimestres.map(
      (t, k): ColunaExportavel<LinhaDeCusto> => ({
        chave: `trimestre${k}`,
        rotulo: `Média ${t.rotulo}`,
        tipo: "numero",
        moeda: false,
        valor: (l) => l.trimestres[k] ?? undefined,
        texto: (l) => valor(l.trimestres[k]),
      }),
    ),
    { chave: "media", rotulo: "Média Mensal", tipo: "numero", moeda: false, valor: (l) => l.media ?? undefined, texto: (l) => valor(l.media) },
    ...(comparado
      ? ([
          { chave: "comparado", rotulo: comparado.rotuloDaMedia, tipo: "numero", moeda: false, valor: (l) => l.comparado ?? undefined, texto: (l) => valor(l.comparado) },
          { chave: "diferenca", rotulo: "Diferença", tipo: "numero", moeda: false, valor: (l) => diferencaDe(l) ?? undefined, texto: textoDaDiferenca },
          { chave: "atingimento", rotulo: "Atingimento", texto: textoDoAtingimento },
        ] as ColunaExportavel<LinhaDeCusto>[])
      : []),
    ...(prova ?? []).map(
      (c): ColunaExportavel<LinhaDeCusto> => ({
        chave: `prova_${c.marcacao}`,
        rotulo: c.rotuloDaMedia,
        tipo: "numero",
        moeda: false,
        valor: (l) => mediaDoProva(l, c) ?? undefined,
        texto: (l) => valor(mediaDoProva(l, c)),
      }),
    ),
  ];
  const subtitulo = prova
    ? `Comparação PROVA: ${lista(prova.map((c) => `${c.rotuloDaMedia} (${c.cenario})`))}`
    : comparado
      ? comparado.nome === null
        ? `Nenhum cenário marcado como ${comparado.rotulo}`
        : `${comparado.rotuloDaMedia}: a Média Mensal de ${nomeDoComparado(comparado)}; a Diferença e o Atingimento contra ela`
      : null;
  return <ExportarTabela titulo={titulo} subtitulo={subtitulo} colunas={colunas} linhas={dados.linhas} />;
}

/** Os Custos Operacionais do realizado no período e na Comparação do Painel de Bordo de Resultados Empresariais (a Padrão ou a PROVA). */
export const useCustosOperacionais = (ano: number, ate: number, comparaCom: MarcacaoComparavel, prova: CenarioDoProva[] | null, ativo = true) => {
  const marcacoes = prova?.map((c) => c.marcacao);
  return useQuery({
    queryKey: ["relatorios", "painel", ano, ate, "custos_operacionais", comparaCom, marcacoes ?? null],
    queryFn: () => relatoriosService.custosOperacionais(ano, ate, comparaCom, marcacoes),
    enabled: ativo,
  });
};

/** A aba Custos Operacionais do Painel de Bordo de Resultados Empresariais: as competências fechadas do exercício até o Período. */
export function VisaoCustosOperacionais({ ano, ate, comparaCom, prova, ativo }: { ano: number; ate: number; comparaCom: MarcacaoComparavel; prova: CenarioDoProva[] | null; ativo: boolean }) {
  const consulta = useCustosOperacionais(ano, ate, comparaCom, prova, ativo);
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os custos operacionais.")}</p>
      </div>
    );
  }
  if (!consulta.data) return <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
  return <TabelaCustosOperacionais dados={consulta.data} titulo="Painel de Bordo · Custos Operacionais" />;
}

/** O Exportar da aba Custos Operacionais do Painel de Bordo, com os dados da tela. */
export function ExportarCustosDoPainel({ ano, ate, comparaCom, prova, ativo }: { ano: number; ate: number; comparaCom: MarcacaoComparavel; prova: CenarioDoProva[] | null; ativo: boolean }) {
  const { data } = useCustosOperacionais(ano, ate, comparaCom, prova, ativo);
  return <ExportarCustosOperacionais dados={data} titulo={`Painel de Bordo ${ano} · Custos Operacionais`} />;
}
