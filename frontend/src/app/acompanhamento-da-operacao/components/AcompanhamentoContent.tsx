"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarRange } from "lucide-react";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { CAIXA_DO_CAMPO, CampoDaLista, useNaListaDeAcoes } from "@/components/ui/lista-de-acoes";
import type { EtapaDoTour } from "@/components/shared/TourDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { usePermissions } from "@/context/PermissionContext";
import { Seletor } from "@/app/resultados-empresariais/components/SeletorPeriodo";
import { SeletorComparaCom, useComparaCom } from "@/app/resultados-empresariais/components/ComparaCom";
import { ExportarRelatorio } from "@/app/resultados-empresariais/components/ExportarRelatorio";
import { ConfigurarGraficos } from "@/app/resultados-empresariais/components/ConfigurarGraficos";
import { SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/resultados-empresariais/components/GraficoRealizadoOrcado";
import { MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";

import { Apresentar, ApresentacaoDasAbas, type Configuracao } from "./Apresentacao";
import { ConteudoDaAba, useCenariosComparados } from "./ConteudoDaAba";
import { ABAS, abaPelaChave, abasDaTela, hrefDaAba, NOME_DA_TELA, PERMISSAO_DA_TELA, type AbaDoAcompanhamento } from "./definicoes";
import { InserirPistasDialog } from "./InserirPistasDialog";
import { usePeriodo } from "./usePeriodo";

/**
 * O Exercício digitado: vale ao sair do campo ou com Enter, com quatro algarismos (2000 a 2100). Na lista das ações (28/12/2026, pedido do
 * Adão: com a formatação dos demais itens), como os outros campos dela: o ícone e o nome à esquerda e a caixa na metade direita.
 */
function CampoDoExercicio({ ano, onMudar }: { ano: number; onMudar: (ano: number) => void }) {
  const naLista = useNaListaDeAcoes();
  const [texto, setTexto] = useState(String(ano));
  const [anterior, setAnterior] = useState(ano);
  if (ano !== anterior) {
    setAnterior(ano);
    setTexto(String(ano));
  }
  const aplicar = () => {
    const n = Number(texto.trim());
    if (Number.isInteger(n) && n >= 2000 && n <= 2100) {
      if (n !== ano) onMudar(n);
    } else setTexto(String(ano));
  };
  const campo = (
    <input
      inputMode="numeric"
      maxLength={4}
      value={texto}
      onChange={(e) => setTexto(e.target.value.replace(/\D/g, ""))}
      onBlur={aplicar}
      onKeyDown={(e) => {
        if (e.key === "Enter") aplicar();
      }}
      aria-label="Exercício"
      className={
        naLista
          ? `${CAIXA_DO_CAMPO} outline-none focus-visible:border-gray-500`
          : "h-8 w-20 rounded-sm border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      }
    />
  );
  if (naLista)
    return (
      <CampoDaLista icone={CalendarRange} rotulo="Exercício">
        {campo}
      </CampoDaLista>
    );
  return (
    <label className="flex items-center gap-2">
      <span className="text-xs font-medium whitespace-nowrap text-gray-600">Exercício</span>
      {campo}
    </label>
  );
}

/** A altura útil da tela abaixo do contêiner (até o fim da janela), para os cards caberem sem rolagem. */
function useAlturaUtil() {
  const ref = useRef<HTMLDivElement>(null);
  const [altura, setAltura] = useState<number | null>(null);
  useEffect(() => {
    const medir = () => {
      const el = ref.current;
      if (!el) return;
      const topo = el.getBoundingClientRect().top + window.scrollY;
      setAltura(Math.max(360, window.innerHeight - topo - 16));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(document.body);
    window.addEventListener("resize", medir);
    return () => {
      observador.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, []);
  return { ref, altura };
}

/** O que cada aba acompanha, numa frase. */
function oQueAcompanha(aba: AbaDoAcompanhamento): string {
  switch (aba.chave) {
    case "vendas-efetivadas":
      return "o valor das vendas fechadas pelo Comercial";
    case "receita-liquida-vendida":
      return "a receita líquida das vendas fechadas";
    case "margem-de-contribuicao-vendida":
      return "a margem de contribuição das vendas fechadas";
    case "demanda-vendida-matriz":
      return "o volume vendido para a Matriz";
    case "demanda-vendida-filial":
      return "as pistas vendidas para a Filial";
    case "demanda-vendida-montagem":
      return "o volume vendido de montagem";
  }
  if (aba.tela === "comercial") return "as vendas do Comercial";
  const unidade = aba.indicador.endsWith("_MATRIZ") ? " da Matriz" : aba.indicador.endsWith("_FILIAL") ? " da Filial" : aba.indicador.endsWith("_TOTAL") ? " da Matriz e da Filial" : "";
  if (aba.indicador === "PRODUCAO_PISTAS") return "as pistas concretadas na Filial";
  if (aba.indicador.startsWith("PROJETOS")) return `o volume de projetos liberados para a produção${unidade}`;
  if (aba.indicador.startsWith("PRODUCAO")) return `o volume concretado${unidade}`;
  if (aba.indicador.startsWith("EXPEDICAO")) return `o volume expedido${unidade}`;
  return "o volume montado nas obras";
}

/**
 * O Sobre Esta Tela em tour (28/12/2026, pedido do Adão: o Sobre em tour e os textos objetivos, no conceito e nas funcionalidades): o que a aba
 * acompanha, as partes do card e os botões da lista de ações.
 */
function tourDoAcompanhamento(aba: AbaDoAcompanhamento, podeInserir: boolean): EtapaDoTour[] {
  const comercial = aba.tela === "comercial";
  const fonte = comercial
    ? "Os números vêm da planilha de controle das vendas do Comercial."
    : aba.fonte === "DIGITADA"
      ? "Os números são digitados no SIG, no Inserir Dados: nenhum sistema registra as pistas."
      : "Os números vêm do Plannix, consultado ao abrir a aba.";
  return [
    {
      titulo: NOME_DA_TELA[aba.tela],
      texto: comercial
        ? `Acompanha, mês a mês, ${oQueAcompanha(aba)} no ano, para comparar com um cenário antes do fechamento. ${fonte}`
        : `Acompanha, dia a dia, ${oQueAcompanha(aba)} no mês, para comparar o realizado com a meta de um cenário antes do fechamento. ${fonte}`,
    },
    {
      titulo: "Abas",
      alvo: '[data-tour="caminho-da-tela"] [data-segmento="abas"]',
      texto: "Cada aba é um indicador desta tela. Clique no nome da aba aberta, no caminho, para trocar de aba.",
    },
    {
      titulo: comercial ? "Acumulado do Ano" : "Acumulado do Mês",
      alvo: '[data-tour="acumulado-da-aba"]',
      texto: comercial
        ? "O total do ano, de janeiro ao mês escolhido. Com a Comparação, mostra também quanto ele está acima ou abaixo do cenário."
        : "O total do mês até o último dia com dado. Com a Comparação, mostra também quanto ele está acima ou abaixo da meta do cenário nos mesmos dias.",
    },
    {
      titulo: comercial ? "Gráfico dos Meses" : "Gráfico dos Dias",
      alvo: '[data-tour="grafico-da-aba"]',
      texto: comercial
        ? "O realizado de cada mês e, com a Comparação, o do cenário. Pare o mouse sobre um mês para ver os valores."
        : "O realizado de cada dia e, com a Comparação, a meta do dia, só nos dias da Jornada do cenário. Pare o mouse sobre um dia para ver os valores.",
    },
    {
      titulo: "Exercício e Competência",
      acao: "Exercício",
      texto: "Escolhem o mês mostrado. Valem para todas as abas e telas do Acompanhamento da Operação.",
    },
    {
      titulo: "Comparação",
      acao: "Comparação",
      texto: "Escolhe o cenário de referência (Forecast, Orçamento, Anterior ou Vendido). A escolha é a mesma das telas de Resultados Empresariais.",
    },
    {
      titulo: "Configurar Gráficos",
      acao: "Configurar Gráficos",
      texto: "Mostra ou esconde os valores escritos nos gráficos e troca entre barras e área.",
    },
    ...(podeInserir
      ? [{ titulo: "Inserir Dados", acao: "Inserir Dados", texto: "Abre o calendário do mês, para digitar as pistas concretadas em cada dia." }]
      : []),
    {
      titulo: "Apresentar",
      acao: "Apresentar",
      texto: "Passa as abas escolhidas em tela inteira, uma após a outra, para reuniões e monitores.",
    },
    {
      titulo: "Exportar",
      acao: "Exportar",
      texto: "Leva a aba aberta, ou todas as abas da tela, a um arquivo Excel, com o cenário da Comparação.",
    },
  ];
}

/**
 * Uma aba do Acompanhamento da Operação (18/12/2026, pedido do Adão; Apuração dos Resultados): as ações (Exercício, Competência,
 * Comparação, Configurar Gráficos nas abas diárias, o Inserir Dados das pistas, Apresentar e Exportar) e o conteúdo, na altura útil da tela.
 */
export function AcompanhamentoContent({ chave }: { chave: string }) {
  const aba = abaPelaChave(chave);
  useRegistrarAcessoTela(hrefDaAba(aba));
  const { hasPermission } = usePermissions();
  const [{ ano, mes }, setPeriodo] = usePeriodo();
  const comparacao = useComparaCom(ano || null);
  const comparados = useCenariosComparados(comparacao);
  const { ref, altura } = useAlturaUtil();
  const [apresentando, setApresentando] = useState<Configuracao | null>(null);
  // O Tipo (Barras ou Área) e os Rótulos: os dos Painéis de Bordo, guardados neste navegador (os mesmos dos outros painéis).
  const [tipoGrafico, setTipoGrafico] = useTipoGrafico();
  const [comRotulos, setComRotulos] = useRotulosDosValores();
  const grafico = { tipo: tipoGrafico, comRotulos };
  const podeInserir = aba.tela === "producao" && aba.chave === "producao-pistas" && hasPermission(`${PERMISSAO_DA_TELA.producao}:editar`);
  const comparaCom: Record<string, string> = !comparacao.prova && comparacao.opcoes.length ? { comparaCom: comparacao.comparaCom } : {};
  const pronto = ano > 0;
  return (
    <div className="space-y-3">
      <CabecalhoDaTela
        titulo={NOME_DA_TELA[aba.tela]}
        tour={tourDoAcompanhamento(aba, podeInserir)}
        acoes={
          pronto ? (
            <div className="flex flex-wrap items-center justify-end gap-4">
              <CampoDoExercicio ano={ano} onMudar={(a) => setPeriodo({ ano: a, mes })} />
              <Seletor
                rotulo="Competência"
                valor={String(mes)}
                onMudar={(v) => setPeriodo({ ano, mes: Number(v) })}
                largura="w-36"
                opcoes={MESES.map((m, i) => ({
                  valor: String(i + 1),
                  rotulo: m,
                }))}
              />
              <SeletorComparaCom comparacao={comparacao} />
              <ConfigurarGraficos>
                <SeletorRotulos com={comRotulos} onMudar={setComRotulos} />
                <SeletorTipoGrafico tipo={tipoGrafico} onMudar={setTipoGrafico} />
              </ConfigurarGraficos>
              {podeInserir ? <InserirPistasDialog ano={ano} mes={mes} /> : null}
              <Apresentar ano={ano} mes={mes} onApresentar={setApresentando} />
            </div>
          ) : null
        }
        exportar={
          pronto ? (
            <ExportarRelatorio
              endereco="/proxy/acompanhamento-operacao/exportar"
              padrao={`Acompanhamento da Operação - ${NOME_DA_TELA[aba.tela]} ${ano}-${String(mes).padStart(2, "0")}`}
              opcoes={[
                {
                  chave: "aba",
                  excel: `A Aba ${aba.nome}`,
                  pdf: null,
                  params: {
                    tela: aba.tela,
                    ano,
                    mes,
                    aba: aba.chave,
                    ...comparaCom,
                  },
                },
                ...(abasDaTela(aba.tela).length > 1
                  ? [
                      {
                        chave: "todas",
                        excel: `Todas as Abas de ${NOME_DA_TELA[aba.tela]}`,
                        pdf: null,
                        params: { tela: aba.tela, ano, mes, ...comparaCom },
                      },
                    ]
                  : []),
              ]}
            />
          ) : null
        }
      />
      {/* Na altura útil da tela, no mínimo (18/12/2026: numa janela baixa, os cards ficam com a altura mínima deles e a página rola). */}
      <div ref={ref} className="flex flex-col" style={altura ? { minHeight: altura } : { minHeight: "70vh" }}>
        {pronto ? <ConteudoDaAba aba={aba} ano={ano} mes={mes} comparados={comparados} grafico={grafico} /> : null}
      </div>
      {apresentando ? (
        <ApresentacaoDasAbas
          abas={ABAS.filter((a) => apresentando.abas.includes(a.chave))}
          inicial={Math.max(
            0,
            ABAS.filter((a) => apresentando.abas.includes(a.chave)).findIndex((a) => a.chave === aba.chave),
          )}
          segundos={apresentando.segundos}
          transicao={apresentando.transicao}
          ano={ano}
          mes={mes}
          comparados={comparados}
          grafico={grafico}
          onSair={() => setApresentando(null)}
        />
      ) : null}
    </div>
  );
}
