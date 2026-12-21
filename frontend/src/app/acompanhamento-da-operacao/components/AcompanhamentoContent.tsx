"use client";

import { useEffect, useRef, useState } from "react";

import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { usePermissions } from "@/context/PermissionContext";
import { Seletor } from "@/app/relatorios/components/SeletorPeriodo";
import { SeletorComparaCom, useComparaCom } from "@/app/relatorios/components/ComparaCom";
import { ExportarRelatorio } from "@/app/relatorios/components/ExportarRelatorio";
import { ConfigurarGraficos } from "@/app/relatorios/components/ConfigurarGraficos";
import { SeletorRotulos, SeletorTipoGrafico, useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";
import { MESES } from "@/app/competencias/[anoMes]/utils/formatacao";

import { Apresentar, ApresentacaoDasAbas, type Configuracao } from "./Apresentacao";
import { ConteudoDaAba, useCenariosComparados } from "./ConteudoDaAba";
import { ABAS, abaPelaChave, abasDaTela, hrefDaAba, NOME_DA_TELA, PERMISSAO_DA_TELA, type AbaDoAcompanhamento } from "./definicoes";
import { InserirPistasDialog } from "./InserirPistasDialog";
import { usePeriodo } from "./usePeriodo";

/** O Exercício digitado: vale ao sair do campo ou com Enter, com quatro algarismos (2000 a 2100). */
function CampoDoExercicio({ ano, onMudar }: { ano: number; onMudar: (ano: number) => void }) {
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
  return (
    <label className="flex items-center gap-2">
      <span className="text-xs font-medium whitespace-nowrap text-gray-600">Exercício</span>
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
        className="h-8 w-20 rounded-sm border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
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

function Sobre({ aba }: { aba: AbaDoAcompanhamento }) {
  if (aba.tela === "comercial")
    return (
      <>
        <p>
          Os números da aba Painel da planilha CONTROLE DAS VENDAS - COMERCIAL, no arquivo salvo em 18/12/2026, às 09:41 (Período 2026):{" "}
          {aba.chave === "vendas-efetivadas"
            ? "a Venda Total (a linha TOTAL (GERAL) do bloco VENDA (R$))"
            : aba.chave === "receita-liquida-vendida"
              ? "a Receita Líquida Total (a linha TOTAL (GERAL) do bloco RECEITA LÍQUIDA (R$))"
              : aba.chave === "margem-de-contribuicao-vendida"
                ? "a Margem de Contribuição Total (a linha TOTAL (GERAL) do bloco MARGEM DE CONTRIB. (%))"
                : aba.chave === "demanda-vendida-matriz"
                  ? "a Demanda de Matriz (a linha TOTAL (MATRIZ) do bloco DEMANDA (m³))"
                  : aba.chave === "demanda-vendida-filial"
                    ? "a Demanda de Filial, em pistas (a linha TOTAL (FILIAL) do bloco DEMANDA (pistas))"
                    : "a Demanda de Montagem (a linha TOTAL (SERVIÇOS) do bloco DEMANDA (m³), igual à linha Montagem)"}
          .
        </p>
        <p className="mt-2">
          A planilha tem o mês de cada venda (não o dia): o card mostra o Acumulado do Ano, de janeiro ao mês da Competência (a soma dos meses
          {aba.chave === "margem-de-contribuicao-vendida"
            ? "; na Margem de Contribuição, a média dos meses ponderada pela Receita Líquida da mesma linha, como a coluna TOTAL da aba Painel"
            : ""}
          ). Com a Comparação, o indicador do cenário:{" "}
          {aba.chave === "vendas-efetivadas"
            ? "Venda: Total"
            : aba.chave === "receita-liquida-vendida"
              ? "Receita Líquida Vendida: Total"
              : aba.chave === "margem-de-contribuicao-vendida"
                ? "Margem de Contribuição: Total"
                : aba.chave === "demanda-vendida-matriz"
                  ? "Demanda (Vol.): Matriz"
                  : aba.chave === "demanda-vendida-filial"
                    ? "Demanda (Pistas.): Filial"
                    : "Demanda (Vol.): Montagem"}
          .
        </p>
      </>
    );
  // A rota do Plannix e a unidade da aba (21/12/2026: Projetos, Produção e Expedição por unidade).
  const rota = aba.indicador.startsWith("PROJETOS")
    ? "projetos"
    : aba.indicador.startsWith("PRODUCAO")
      ? "producao"
      : aba.indicador.startsWith("EXPEDICAO")
        ? "expedicao"
        : "montagem";
  const daUnidade = aba.indicador.endsWith("_MATRIZ")
    ? " da Matriz (as peças das linhas da unidade Matriz)"
    : aba.indicador.endsWith("_FILIAL")
      ? " da Filial (as peças das linhas da unidade Filial)"
      : aba.indicador.endsWith("_TOTAL")
        ? " da Matriz e da Filial juntas"
        : "";
  return (
    <>
      <p>
        {aba.fonte === "DIGITADA"
          ? "As pistas concretadas na Filial em cada dia do mês da Competência, digitadas no Inserir Dados (nenhum sistema as tem): o Acumulado do Mês e o gráfico dos dias."
          : `${rota === "projetos" ? "Os volumes liberados (m³) das obras de venda global (sigla com G)" : rota === "producao" ? "Os volumes das peças concretadas (m³)" : rota === "expedicao" ? "Os volumes expedidos (m³)" : "Os volumes montados (m³)"}${daUnidade} em cada dia do mês da Competência: o Acumulado do Mês e o gráfico dos dias.`}
      </p>
      {aba.fonte === "PLANNIX" ? (
        <p className="mt-2">
          Os volumes vêm do Plannix, pelas mesmas consultas da Lista Operacional{" "}
          {rota === "projetos" ? "Projetos" : rota === "producao" ? "Produção" : rota === "expedicao" ? "Expedição" : "Montagem"} do Fechamento Mensal, com as
          mesmas regras (
          {rota === "projetos"
            ? "todas as peças projetadas, cada uma com o volume dela"
            : rota === "producao"
              ? "as concretagens liberadas; a armação e as recusadas ficam fora"
              : rota === "expedicao"
                ? "as peças expedidas das cargas, com o volume adotado; as devolvidas ficam fora"
                : "as peças montadas das obras de venda global"}
          ), no dia da data do Plannix.{" "}
          {rota === "montagem"
            ? "Os produtos sem linha na Montagem em Cadastros Gerais › Controladoria › Produtos ficam fora."
            : "A unidade é a da linha do produto nessa lista em Cadastros Gerais › Controladoria › Produtos; as peças das linhas de Serviços e dos produtos sem linha ou fora do cadastro ficam fora da Matriz, da Filial e do Total."}{" "}
          A aba consulta o Plannix ao ser aberta (o mês da Competência; aberta de novo em menos de 5 minutos, mostra a mesma consulta) e, todo dia às 4h, o mês
          de ontem. Se o Plannix estiver no limite de consultas ou demorar, a aba mostra os valores da última consulta.
        </p>
      ) : null}
    </>
  );
}

function ComoUsar({ aba, podeInserir }: { aba: AbaDoAcompanhamento; podeInserir: boolean }) {
  return (
    <ul>
      <li>
        “Exercício” (digite o ano e tecle Enter) e “Competência” escolhem o mês dos cards; valem em todas as abas e telas do processo, até fechar o navegador.
      </li>
      {aba.tela === "comercial" ? (
        <li>
          O card mostra, à esquerda, o Acumulado do Ano (de janeiro ao mês da Competência; R$ em milhões) e, embaixo dele, com a Comparação, o desvio contra o
          cenário, como nas outras telas; à direita, o gráfico dos meses (a planilha tem o mês de cada venda, não o dia). Os números são os de 2026 (o Período
          da aba Painel): em outro exercício, um aviso diz que ele não tem os números do Comercial.
        </li>
      ) : (
        <li>
          O card da aba mostra, à esquerda, o Acumulado do Mês ({aba.unidade}), com os dias que ele soma, e, à direita, o gráfico dos dias, o dos cards dos
          Painéis de Bordo: o realizado de cada dia em amarelo-ouro e, com a Comparação, a meta do dia, com o número do dia embaixo. O dia sem valor
          {aba.fonte === "PLANNIX" ? " (depois da última consulta ao Plannix)" : " (não digitado)"} fica sem coluna. Passe o mouse sobre um dia para ver os
          valores dele.
        </li>
      )}
      <li>
        “Configurar Gráficos” escolhe os Rótulos (Com ou Sem: os valores escritos no gráfico) e o Tipo (Barras ou Área), como nos Painéis de Bordo; as escolhas
        valem na hora, em todas as abas e na apresentação, ficam guardadas neste navegador e são as mesmas dos outros painéis.
      </li>
      <li>
        “Comparação” escolhe o cenário marcado (Forecast, Orçamento, Anterior ou Vendido), como em Resultados Empresariais: a escolha é a mesma das telas de
        Resultados Empresariais, guardada neste navegador.{" "}
        {aba.tela === "comercial"
          ? "Na Padrão, o desvio do Acumulado do Ano contra o do cenário (a variação com o sinal: ▲ acima, ▼ abaixo; até 5%, amarelo; senão, verde ou vermelho), “vs.” o cenário e o valor dele, e o cenário no gráfico; na PROVA, uma linha por cenário, cada um na cor dele."
          : "A meta de um dia útil (de segunda a sexta, menos os feriados nacionais) é a do mês no cenário ÷ os dias úteis do mês: no gráfico, a série do cenário (na Padrão, em preto; na PROVA, cada cenário na cor dele; sem meta nos sábados, domingos e feriados). No Acumulado do Mês, como nos cards dos Painéis de Bordo, a soma das metas dos mesmos dias que têm valor (depois do fim do mês, a do mês inteiro): na Padrão, a variação (realizado ÷ meta − 100%) com o sinal — ▲ acima, ▼ abaixo; até 5%, amarelo; senão, verde (melhor) ou vermelho (pior) —, “vs.” o cenário e a meta; na PROVA, uma linha por cenário."}
      </li>
      {podeInserir ? (
        <li>
          “Inserir Dados” abre o calendário do mês da Competência (de domingo a sábado; os fins de semana e os feriados em cinza): digite as pistas concretadas
          de cada dia (em branco, sem valor) e clique em “Gravar”.
        </li>
      ) : null}
      <li>
        “Apresentar” abre o modal da apresentação: o Tempo por Aba (em segundos), a Transição (como nos Relatórios Executivos) e as Telas e Abas que entram (só
        as das telas que você lê; marcar uma tela marca as abas dela). No “Apresentar” do modal, as abas passam em tela inteira, sem o menu lateral, na ordem do
        menu e em ciclo, a partir da aba aberta; as setas do teclado trocam a aba, e Esc encerra. As escolhas ficam guardadas neste navegador.
      </li>
    </ul>
  );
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
        sobre={<Sobre aba={aba} />}
        comoUsar={<ComoUsar aba={aba} podeInserir={podeInserir} />}
        comoExportar={
          <>
            No Acompanhamento da Operação, o arquivo traz a aba aberta ou todas as abas da tela, uma aba do arquivo para cada{" "}
            {aba.tela === "comercial" ? "(as linhas, o mês e o Acumulado)" : "(os dias, o dia da semana, o valor e o Acumulado do Mês)"}; com a Comparação
            Padrão, também o cenário (nos dias, a meta do dia; no Acumulado do Mês, a soma das metas dos dias com valor) e o Atingimento.
          </>
        }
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
