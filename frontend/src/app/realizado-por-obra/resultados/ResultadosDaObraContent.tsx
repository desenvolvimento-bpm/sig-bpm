"use client";

import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  ETAPA_DAS_TABELAS_DA_DRE,
  ETAPA_DOS_NIVEIS_E_MESES,
  ETAPAS_DOS_CUSTOS_DE_SERVICOS,
  linhaComUnitario,
  TabelaResultados,
} from "@/app/resultados-empresariais/resultados/ResultadosContent";
import { formato, mensagemDeErro, type LinhaResultado } from "@/app/resultados-empresariais/services/relatoriosService";
import { Abas } from "@/components/shared/Abas";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { type ColunaExportavel, ExportarTabela } from "@/components/shared/ExportarTabela";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";

import { MemoriaDoRateio, temMemoria } from "../components/MemoriaDoRateio";
import { AVISO, Carregando, Erro, MENSAGEM, SeletorVenda } from "../components/SeletorVenda";
import { realizadoObraService, rotuloDaVersao, type AbaDaObra, type ResultadosDaObra } from "../services/realizadoObraService";
import { agrupaNaVisao, agruparResultados } from "@/lib/custosDeServicosAgrupados";
import { ABA_FICHAS, exportarFichas, FichasTecnicas, useFichasTecnicas } from "./FichasTecnicas";

/** O nome da aba de uma linha: o da linha (com a unidade entre parênteses só quando duas abas têm o mesmo nome). */
export const nomeDaAba = (a: AbaDaObra, abas: AbaDaObra[]) => (a.nomeUnidade && abas.some((b) => b !== a && b.nome === a.nome) ? `${a.nome} (${a.nomeUnidade})` : a.nome);

const reais = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);

/**
 * A nota no alto do extrato de um item (03/11/2026): a composição do valor da célula, porque o extrato traz os lançamentos
 * dos centros da obra, e não o rateio, os créditos nem a parte de uma linha.
 */
function notaDaConsulta(aba: AbaDaObra, l: LinhaResultado, i: number, mes: string): ReactNode {
  const valor = l.meses[i]?.valor ?? 0;
  const consolidado = aba.chave === "consolidado";
  if (!consolidado && l.codigo.startsWith("IRB.")) {
    return (
      <>
        Na linha {aba.nome}, {mes}: <strong>{reais(valor)}</strong>, a receita bruta menos a receita líquida da linha: os impostos do pré-fabricado ou de
        Serviços, na proporção da receita bruta dela. Abaixo, os lançamentos da obra inteira.
      </>
    );
  }
  if (l.codigo.startsWith("ROB.") || l.codigo.startsWith("IRB.")) {
    return consolidado ? (
      <>
        No Realizado, {mes}: <strong>{reais(valor)}</strong>, os lançamentos dos centros da obra e a receita prévia de frete e complementar dela.
      </>
    ) : (
      <>
        Na linha {aba.nome}, {mes}: <strong>{reais(valor)}</strong>, a parte da linha pela Receita Prévia da obra. Abaixo, os lançamentos da obra inteira.
      </>
    );
  }
  const c = aba.composicao[l.codigo]?.[i];
  if (!c) return null;
  // As parcelas do valor (as zeradas ficam de fora, menos os lançamentos da obra, que o extrato mostra).
  const parcelas = [
    `${reais(c.direto)} dos lançamentos dos centros da obra${consolidado ? "" : " que foram à linha"}`,
    ...(Math.abs(c.rateio) >= 0.5 ? [`${reais(c.rateio)} do rateio da linha (os custos que não vieram dos centros de obra, pelas bases da etapa Linhas)`] : []),
    ...(Math.abs(c.creditos) >= 0.5 ? [`${reais(c.creditos)} dos Créditos de Impostos`] : []),
  ];
  return (
    <>
      {consolidado ? "No Realizado" : `Na linha ${aba.nome}`}, {mes}: <strong>{reais(valor)}</strong> = {parcelas.join(" + ")}. Abaixo, os lançamentos dos
      centros da obra{consolidado ? "" : ", de todas as linhas"}.
    </>
  );
}

/** Os avisos dos Resultados: os meses sem as obras gravadas, os do cálculo e os da tela (`outros`). */
export function AvisosDaObra({ dados, outros = [] }: { dados: ResultadosDaObra; outros?: string[] }) {
  const avisos = [
    ...(dados.semObras.length
      ? [`Competências fechadas sem as obras gravadas: ${dados.semObras.join(", ")}. Grave-as em cada mês (Fechamento Mensal › Resultados › Linhas, botão Gravar).`]
      : []),
    ...dados.avisos,
    ...outros,
  ];
  return avisos.length ? (
    <div className={`${AVISO} space-y-1`}>
      {avisos.map((a) => (
        <p key={a}>{a}</p>
      ))}
    </div>
  ) : null;
}

const texto = (l: LinhaResultado, v: number | null | undefined) => (l.tipo === "SECAO" || v === null || v === undefined ? "" : l.volume ? formato.valor(v) : formato.inteiro(v));

/** As colunas do Exportar: a descrição, os meses, o realizado, o vendido e a diferença. */
function colunasDa(aba: AbaDaObra, versao: number, comVendido: boolean): ColunaExportavel<LinhaResultado>[] {
  return [
    { chave: "descricao", rotulo: "Descrição", valor: (l) => l.descricao },
    ...aba.dados.meses.map((m, i): ColunaExportavel<LinhaResultado> => ({ chave: `m${i}`, rotulo: m.rotulo, tipo: "numero", moeda: false, valor: (l) => l.meses[i]?.valor ?? undefined, texto: (l) => texto(l, l.meses[i]?.valor) })),
    { chave: "realizado", rotulo: "Realizado", tipo: "numero", moeda: false, valor: (l) => l.total.valor ?? undefined, texto: (l) => texto(l, l.total.valor) },
    ...(comVendido
      ? [
          { chave: "vendido", rotulo: `Vendido ${rotuloDaVersao(versao)}`, tipo: "numero", moeda: false, valor: (l) => l.orcado?.total.valor ?? undefined, texto: (l) => texto(l, l.orcado?.total.valor) },
          {
            chave: "diferenca",
            rotulo: "Diferença",
            tipo: "numero",
            moeda: false,
            valor: (l) => (l.total.valor === null || !l.orcado ? undefined : l.total.valor - (l.orcado.total.valor ?? 0)),
            texto: (l) => texto(l, l.total.valor === null || !l.orcado ? null : l.total.valor - (l.orcado.total.valor ?? 0)),
          },
        ] satisfies ColunaExportavel<LinhaResultado>[]
      : []),
  ];
}

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): as abas,
 * a tabela da aba aberta (a DRE ou as Fichas Técnicas) e os botões da lista de ações.
 */
function tourDosResultadosDaObra(naFicha: boolean): EtapaDoTour[] {
  return [
    {
      titulo: "Resultados",
      texto:
        "A DRE da venda escolhida, da receita à Margem de Contribuição, mês a mês nas competências fechadas, com o realizado e o vendido. Quem lê a tela vê qualquer venda inteira, sem os recortes do perfil.",
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "O Consolidado, que junta todas as linhas da obra, uma aba por linha (Estrutura, Alveolares, Montagem…) e as Fichas Técnicas.",
      semAlvo: "As abas aparecem depois de escolher a venda.",
    },
    ...(naFicha
      ? [
          {
            titulo: "Fichas Técnicas",
            alvo: '[data-tour="fichas-tecnicas"]',
            texto:
              "Uma subdivisão por linha de produção da obra e uma da Montagem, com a capacidade, o volume médio das peças e o aço, mês a mês, contra o vendido. Ao abrir, a aba consulta o Plannix.",
          },
        ]
      : [
          {
            titulo: "Tabela da DRE",
            alvo: '[data-tour="tabela-resultados"]',
            texto:
              "Depois dos meses, o Realizado, o Vendido e as variações. Clique no valor de um mês para ver os lançamentos dos centros da obra; na Mão de Obra e nos Gastos Gerais, o valor abre a Memória de Cálculo do rateio.",
            semAlvo: "A tabela aparece depois de escolher a venda.",
          },
          {
            ...ETAPA_DOS_NIVEIS_E_MESES,
            texto: "O menu de níveis mostra os Totais, as Atribuições ou as Contas. A seta ao lado recolhe os meses: recolhidos, a tabela mostra só o Realizado, o Vendido e as variações.",
          },
          ...ETAPAS_DOS_CUSTOS_DE_SERVICOS,
        ]),
    ETAPA_DAS_TABELAS_DA_DRE,
    {
      titulo: "Venda",
      acao: "Venda",
      texto: "Escolhe a venda pelo código, pelo nome ou pela versão do vendido. A escolha fica gravada para o seu usuário e vale também no Painel de Bordo do Realizado por Obra.",
    },
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: "Leva a tabela da aba aberta a um arquivo Excel ou PDF: o Consolidado, a linha ou as Fichas Técnicas.",
    },
  ];
}

/**
 * Os Resultados do Realizado por Obra (03/11/2026, pedido do Adão): a DRE da venda escolhida na lista Venda, da receita à
 * Margem de Contribuição, mês a mês nas competências fechadas, com o total realizado e o vendido da versão escolhida; o
 * Consolidado e uma aba por linha da obra.
 */
export function ResultadosDaObraContent() {
  useRegistrarAcessoTela("/realizado-por-obra/resultados");
  const consulta = useQuery({ queryKey: ["realizado-obra", "resultados"], queryFn: realizadoObraService.resultados });
  const dados = consulta.data;
  const [escolhida, setAba] = useAbaLembrada("aba", "consolidado");
  const aba = dados?.abas.find((a) => a.chave === escolhida) ?? dados?.abas[0];
  // A aba Fichas Técnicas (18/12/2026, pedido do Adão), depois das linhas: pedida só quando abre (o servidor consulta o Plannix).
  const naFicha = escolhida === ABA_FICHAS && !!dados?.obra && !!aba;
  const fichas = useFichasTecnicas(naFicha);
  const comVendido = !!aba?.dados.comparado;
  // O Exportar com o CS e as receitas de serviços agrupados, como a tabela (03/12/2026, pedido do Adão: lib/custosDeServicosAgrupados).
  const linhasDoExportar = useMemo(() => {
    if (!aba) return [];
    const doArquivo = agrupaNaVisao({ consolidado: true }) ? agruparResultados(aba.dados) : aba.dados;
    return doArquivo.linhas.filter((l) => l.tipo !== "SECAO");
  }, [aba]);
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Resultados"
        acoes={<SeletorVenda />}
        exportar={
          dados?.obra && aba ? (
            naFicha ? (
              fichas.data ? <ExportarTabela titulo={`Realizado por Obra · ${dados.obra.codigo} · Fichas Técnicas`} {...exportarFichas(fichas.data)} /> : null
            ) : (
              <ExportarTabela
                titulo={`Realizado por Obra · ${dados.obra.codigo} · ${nomeDaAba(aba, dados.abas)}`}
                colunas={colunasDa(aba, dados.versao, comVendido)}
                linhas={linhasDoExportar}
              />
            )
          ) : null
        }
        tour={tourDosResultadosDaObra(naFicha)}
      />
      {consulta.isError ? (
        <Erro>{mensagemDeErro(consulta.error, "Erro ao carregar os resultados da obra.")}</Erro>
      ) : !dados ? (
        <Carregando />
      ) : !dados.obra ? (
        <p className={MENSAGEM}>Escolha a venda no campo Venda, na lista de ações (o botão Ações, as três barras em amarelo-ouro no fim da barra do topo).</p>
      ) : !aba ? (
        <>
          <AvisosDaObra dados={dados} />
          <p className={MENSAGEM}>A venda não tem valores gravados nas competências fechadas nem a DRE de venda.</p>
        </>
      ) : (
        <>
          <AvisosDaObra dados={dados} outros={aba.dados.meses.length ? [] : ["A venda não tem valores gravados nas competências fechadas: a tabela mostra só o vendido."]} />
          <Abas
            rotulo="Linhas da obra"
            ativa={naFicha ? ABA_FICHAS : aba.chave}
            onMudar={setAba}
            abas={[...dados.abas.map((a) => ({ chave: a.chave, rotulo: nomeDaAba(a, dados.abas) })), { chave: ABA_FICHAS, rotulo: "Fichas Técnicas" }]}
          />
          {naFicha ? (
            <FichasTecnicas />
          ) : (
            <TabelaResultados
              key={aba.chave}
              dados={aba.dados}
              titulo={nomeDaAba(aba, dados.abas)}
              visao={{ consolidado: true }}
              nomeVisao={`${dados.obra.codigo} · ${nomeDaAba(aba, dados.abas)}`}
              rotulosDoTotal={{ realizado: "REALIZADO", comparado: `VENDIDO ${rotuloDaVersao(dados.versao)}` }}
              // O R$/m³ (02/12/2026, pedido do Adão): só nas abas das linhas Estrutura, Alveolares, Estacas e Montagem; no Consolidado, não.
              semUnitario={!linhaComUnitario(aba.codigo)}
              recolheTodosOsMeses
              consultaDaVenda={{
                visao: (i) => (dados.centros[i] ? { obra: dados.centros[i]! } : null),
                nota: (l, i) => notaDaConsulta(aba, l, i, aba.dados.meses[i]?.rotulo ?? ""),
                obras: dados.obras,
                memoria: {
                  abre: temMemoria,
                  modal: (l, i, onFechar) => (
                    <MemoriaDoRateio mes={aba.dados.meses[i].mes} rotuloMes={aba.dados.meses[i].rotulo} aba={aba.chave} codigo={l.codigo} onFechar={onFechar} />
                  ),
                },
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
