"use client";

import { Fragment, useRef, useState } from "react";
import { Copy, Percent } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { BarraDeRolagem } from "@/components/shared/BarraDeRolagem";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { DestaqueFlutuante, useDestaqueFlutuante } from "@/components/shared/DestaqueFlutuante";
import { Button } from "@/components/ui/button";

import { Agrupador, FUNDO_DE_RESULTADO, guardarNivel, nivelGuardado, SeletorNivel, type Nivel, type OpcaoDeNivel } from "@/app/competencias/[anoMes]/dre/components/NiveisDRE";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { cenariosService, type LinhaDaPremissa, type OrigemDaGravacao, type PremissasDaUnidade, type TabelaDePremissas } from "../services/cenariosService";
import { botaoPrimario } from "./CenarioDialog";
import { ReajusteDialog, ValorDialog } from "./EdicaoDialogs";
import { plural } from "@/lib/texto";

/** As larguras das colunas (a premissa, a unidade, a Média de Referência, os meses, o Total e a Média): as mesmas nos rótulos e no corpo. */
const LARGURA = { premissa: 340, und: 92, referencia: 116, mes: 104, total: 116 };

/**
 * O fundo das linhas e das colunas com os valores calculados pelo SIG (27/11/2026, pedido do Adão), nas Premissas: o amarelo claro
 * dos totais das DREs (fundoDaLinha), para separá-los dos valores digitados ou importados.
 */
export const FUNDO_CALCULADO = "bg-yellow-100";

/** Os botões da barra de marcação, como os da edição da DRE dos sintéticos. */
const botaoCinza = "rounded-sm border border-gray-200 bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-900 hover:bg-gray-200";

/** O número como a tabela mostra: as casas da linha (os valores em R$ do resultado, sem casas). */
function formatar(v: number | null, l: Pick<LinhaDaPremissa, "casas" | "und">) {
  if (v === null || v === undefined) return "—";
  const casas = l.und === "R$" ? 0 : l.casas;
  return v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

/**
 * A unidade de uma taxa ou de um percentual (19/11/2026): R$/m³, kg/m³, m³/dia, %/ROB, % — a soma dos meses não tem
 * sentido; o Total mostra a média, como os percentuais no Exportar dos centros.
 */
export const ehTaxa = (und: string) => und.includes("/") || und.startsWith("%");
/**
 * A linha é uma taxa ou um percentual? O Volume no Mês das linhas por percentual (10/12/2026, pedido do Adão: Outros e Estacas, em
 * %) é um volume, como o m³: o Total é a soma dos meses, e ele fica à vista com a linha de produto ou de obra recolhida.
 */
const ehTaxaDaLinha = (l: Pick<LinhaDaPremissa, "chave" | "und">) => !l.chave.startsWith("VOLUME:") && ehTaxa(l.und);

/**
 * O Total e a Média dos doze meses de uma linha (19/11/2026, pedido do Adão): nos valores e nas quantidades, o Total é a soma
 * dos meses e a Média, o Total ÷ os doze meses; nos colaboradores, os dois são a média do ano (a soma ÷ 12, como os quadros de
 * lotação no Exportar dos centros); nas taxas e nos percentuais, os dois são a média dos meses com valor. O mês em branco (a
 * premissa sem valor gravado) não conta; sem nenhum mês com valor, sem Total nem Média.
 */
export function totalEMedia(
  valores: Array<number | null>,
  und: string,
  emBranco: (i: number) => boolean = () => false,
  taxa = ehTaxa(und),
): { total: number | null; media: number | null } {
  const comValor = valores.flatMap((v, i) => (v === null || v === undefined || emBranco(i) ? [] : [v]));
  if (!comValor.length) return { total: null, media: null };
  const soma = comValor.reduce((s, v) => s + v, 0);
  if (taxa) {
    const media = soma / comValor.length;
    return { total: media, media };
  }
  if (und === "colab.") {
    const media = soma / valores.length;
    return { total: media, media };
  }
  return { total: soma, media: soma / valores.length };
}

/** O Total mostra a média (as taxas, os percentuais e os colaboradores)? */
const totalEhMedia = (l: Pick<LinhaDaPremissa, "chave" | "und">) => ehTaxaDaLinha(l) || l.und === "colab.";

/** A linha em negrito: a marcada (19/10/2026) ou, sem a marca, os cálculos em R$ (os totais). */
const negrito = (l: LinhaDaPremissa) => l.negrito ?? (l.tipo === "CALCULO" && l.und === "R$");

/**
 * O Total e a Média da linha, depois dos meses (19/11/2026), no estilo dela; a Média com uma casa ao menos (fora dos R$). `fundo`:
 * o da célula (os valores na linha amarela do título de uma seção).
 */
function CelulasDoTotal({ l, fundo = "bg-gray-50" }: { l: LinhaDaPremissa; fundo?: string }) {
  const { total, media } =
    l.totalDoAno !== undefined ? { total: l.totalDoAno, media: l.totalDoAno } : totalEMedia(l.valores, l.und, (i) => l.tipo === "PREMISSA" && !l.gravados[i] && !l.valores[i], ehTaxaDaLinha(l));
  const classe = `px-3 py-1.5 text-right text-sm whitespace-nowrap ${fundo} ${negrito(l) ? "font-bold text-gray-900" : "text-gray-700"}`;
  const casasDaMedia = { ...l, casas: l.und === "R$" ? l.casas : Math.max(l.casas, 1) };
  return (
    <>
      <td className={`${classe} border-l border-gray-300`}>{formatar(total, totalEhMedia(l) ? casasDaMedia : l)}</td>
      <td className={classe}>{formatar(media, casasDaMedia)}</td>
    </>
  );
}

/**
 * Os níveis da tabela (24/11/2026, pedido do Adão: a tabela Premissas da aba Centros de Custo), como os da DRE de Resultados: o
 * botão de níveis, no rótulo da primeira coluna, mostra a tabela até os Totais (só os títulos das seções de total, com os valores),
 * as Atribuições (também os títulos das outras seções, com os valores) ou as Contas (tudo aberto); a seta de cada seção recolhe e
 * expande só as linhas dela.
 */
export type NiveisDaTabela = {
  /** Onde o navegador guarda o nível escolhido. */
  chave: string;
  /** Os nomes dos três níveis no botão (02/12/2026: Totais, Linhas e Unitários nas unidades); sem eles, Totais, Atribuições e Contas. */
  opcoes?: OpcaoDeNivel[];
  /** O nível da seção: "TOTAL" aparece em todos os níveis; "ATRIBUICAO", a partir do segundo (Atribuições, Linhas). */
  nivelDaSecao: (secao: string) => "TOTAL" | "ATRIBUICAO";
  /** O nível a partir do qual a seção vem aberta (02/12/2026: nas unidades, o primeiro); sem ele, só no terceiro (Contas). */
  abertaDesde?: (secao: string) => Nivel;
  /** Os valores na linha do título da seção; sem eles, a linha só com o nome. */
  titulo?: (secao: string) => LinhaDaPremissa | null;
  /** A seção que é só o título (os valores dela estão nele): as linhas dela não aparecem, nem a seta. */
  soTitulo?: (secao: string) => boolean;
  /**
   * Com ela (02/12/2026: as tabelas das unidades), os subtítulos (as linhas de produto ou de obra) também têm a seta: recolhidos,
   * mostram só as linhas para as quais ela diz não (os volumes do mês); as outras (os unitários) aparecem com o subtítulo aberto, e
   * ele vem aberto só no terceiro nível (Unitários).
   */
  unitaria?: (l: LinhaDaPremissa) => boolean;
};

/**
 * Os níveis das tabelas das unidades (02/12/2026, pedido do Adão: Matriz, Filial e Serviços), como os da aba Centros de Custo: em
 * Totais, só as seções sem as linhas de produto ou de obra (a Jornada e o Resultado das Premissas); em Linhas, também as outras
 * seções, com os subtítulos das linhas recolhidos (cada um com os volumes do mês dele: o Volume no Mês, a Expedição no Mês, o kg da
 * armadura e da metalurgia, os acompanhamentos); em Unitários, tudo aberto (também os valores por unidade e os percentuais: as
 * demandas diárias, os kg por unidade, as receitas, os impostos, os custos e as despesas). A seta de cada seção recolhe e expande
 * a seção; a de cada linha de produto ou de obra, os unitários dela.
 */
const NIVEIS_DAS_UNIDADES: OpcaoDeNivel[] = [
  { nivel: 1, rotulo: "Totais", dica: "A Jornada e o Resultado das Premissas" },
  { nivel: 2, rotulo: "Linhas", dica: "Também as linhas de produto e de obra, com os volumes do mês" },
  { nivel: 3, rotulo: "Unitários", dica: "Tudo: também os valores por unidade e os percentuais" },
];
function niveisDasUnidades(linhas: LinhaDaPremissa[]): NiveisDaTabela {
  const comLinhas = new Set(linhas.filter((l) => l.grupo).map((l) => l.secao));
  return {
    chave: "sig.cenarios.premissas.unidades.nivel",
    opcoes: NIVEIS_DAS_UNIDADES,
    nivelDaSecao: (secao) => (comLinhas.has(secao) ? "ATRIBUICAO" : "TOTAL"),
    abertaDesde: () => 1,
    // Os unitários: as taxas e os percentuais (R$/m³, m³/dia, kg/m³, %/ROB…), não os volumes do mês (m³, kg, pistas, acomp. e,
    // nas linhas por percentual, o Volume no Mês em %).
    unitaria: (l) => ehTaxaDaLinha(l),
  };
}

/** A caixa de marcar, com o estado "alguns" (indeterminado) dos subtítulos. */
function Caixa({ marcada, alguns, rotulo, onMudar }: { marcada: boolean; alguns?: boolean; rotulo: string; onMudar: (marcar: boolean) => void }) {
  return (
    <input
      type="checkbox"
      aria-label={rotulo}
      className="size-3.5 shrink-0 cursor-pointer accent-black"
      checked={marcada}
      ref={(el) => {
        if (el) el.indeterminate = !!alguns && !marcada;
      }}
      onChange={(e) => onMudar(e.target.checked)}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

/**
 * Uma tabela das premissas (13/10/2026): uma unidade numa venda (Matriz · Global, Matriz · Mercantil…). As linhas vêm em
 * seções (Jornada, Produção e Serviços, Receita Operacional, Custos, Despesas Variáveis de Venda e o Resultado
 * das Premissas), com o subtítulo de cada linha de produto ou de obra; depois da descrição, a unidade, a Média de
 * Referência e os doze meses. As premissas se editam como a DRE dos sintéticos: clicar num valor edita aquele mês (com
 * a chave de replicar aos meses seguintes); as caixas das linhas e dos meses marcam valores, e "Reajustar Marcados"
 * aplica um reajuste (percentual ou absoluto) a todos. Os cálculos (volumes, receita líquida média, resultado) não se
 * editam. O valor em cinza é o padrão (os dias úteis do calendário, ou zero), ainda não gravado.
 */
export function TabelaPremissas({ id, dados, tabela, editavel }: { id: string; dados: PremissasDaUnidade; tabela: TabelaDePremissas; editavel: boolean }) {
  return (
    <TabelaEditavel
      titulo={`${dados.nome} · ${tabela.titulo}`}
      // O nome da tabela dentro do destaque (16/11/2026, pedido do Adão), como na aba Centros de Custo.
      tituloNoDestaque
      meses={dados.meses}
      linhas={tabela.linhas}
      editavel={editavel}
      aoGravar={(alteracoes, origem) =>
        cenariosService.gravarPremissas(
          id,
          dados.unidade,
          alteracoes.map((a) => ({ venda: tabela.venda, chave: a.linha, mes: a.mes, valor: a.valor })),
          origem,
        )
      }
      mensagem={(n) => `${n} ${plural(n, "premissa gravada", "premissas gravadas")}; a DRE fica pendente de recálculo (Resultados / Recalcular).`}
      // Recolher e expandir as seções e as linhas, e os níveis Totais, Linhas e Unitários (02/12/2026, pedido do Adão), como na aba Centros de Custo.
      niveis={niveisDasUnidades(tabela.linhas)}
      titulosFortes
    />
  );
}

/**
 * A tabela editável mês a mês (13/10/2026): as premissas de uma unidade e venda e as contas de um centro de custo. As
 * linhas vêm em seções, com subtítulos; depois da descrição, a unidade, a Média de Referência (`comReferencia`) e os
 * meses (em branco, os meses sem valor gravado, 15/10/2026). Clicar num valor edita aquele mês (com a chave de replicar aos meses seguintes); as caixas das linhas e dos
 * meses marcam valores, e "Reajustar Marcados" aplica um reajuste a todos; "Replicar Referências" (13/11/2026, nas tabelas com
 * a Média de Referência) leva a média de cada linha marcada aos meses marcados. As linhas de cálculo não se editam. Com
 * `tituloNoDestaque` (11/11/2026: a aba Centros de Custo), o título e o subtítulo ficam dentro do card de destaque, à
 * esquerda, e a marcação à direita, antes de "Reajustar Marcados"; com `semTitulo` (a aba Rateios), sem o título. Ao rolar
 * (16/11/2026), o destaque flutua sobre a tabela, logo abaixo dos rótulos presos (DestaqueFlutuante); com `envolver` (a aba
 * Centros de Custo), quem usa a tabela monta o destaque e a tabela na tela (a cópia flutuante continua sobre a tabela).
 */
export function TabelaEditavel({
  titulo,
  subtitulo,
  meses: mesesDaTabela,
  linhas: linhasDaTabela,
  editavel,
  aoGravar,
  mensagem,
  comReferencia = true,
  item = ["premissa", "premissas"],
  // 19/10/2026: "PREMISSAS" (antes, "PREMISSA"), nas unidades e nos centros de custo.
  cabecalho = "PREMISSAS",
  tituloNoDestaque = false,
  semTitulo = false,
  acaoDaLinha,
  envolver,
  chave,
  comTotais = true,
  niveis,
  titulosFortes = false,
}: {
  titulo: string;
  subtitulo?: React.ReactNode;
  meses: Array<{ mes: number; rotulo: string }>;
  linhas: LinhaDaPremissa[];
  editavel: boolean;
  aoGravar?: (alteracoes: Array<{ linha: string; mes: number; valor: number }>, origem: OrigemDaGravacao) => Promise<{ alteradas: number }>;
  mensagem?: (alteradas: number) => string;
  comReferencia?: boolean;
  /** O que se marca, na barra, no singular e no plural (["premissa", "premissas"], ["conta", "contas"]). */
  item?: [string, string];
  /** O rótulo da primeira coluna. */
  cabecalho?: string;
  /** O título e o subtítulo dentro do card de destaque (11/11/2026: a aba Centros de Custo); o card aparece também sem edição. */
  tituloNoDestaque?: boolean;
  /** Sem o título nem o subtítulo acima da tabela (11/11/2026: a aba Rateios); o título continua no modal do reajuste. */
  semTitulo?: boolean;
  /** Um botão depois da descrição da linha (13/11/2026: as Contas do Balancete das contas da aba Centros de Custo). */
  acaoDaLinha?: (l: LinhaDaPremissa) => React.ReactNode;
  /**
   * Monta o destaque e a tabela na tela (16/11/2026: a aba Centros de Custo, com o destaque acima da lista dos centros e a
   * tabela ao lado dela). Sem ele, o destaque fica logo acima da tabela.
   */
  envolver?: (partes: { destaque: React.ReactNode; tabela: React.ReactNode }) => React.ReactNode;
  /** O que a tabela mostra (o grupo de centros): ao mudar, a marcação recomeça (sem remontar a tabela nem o que a envolve). */
  chave?: string;
  /** As colunas Total e Média depois dos meses (19/11/2026; sem elas, a aba Rateios). */
  comTotais?: boolean;
  /** Os níveis e as setas das seções (24/11/2026: a aba Centros de Custo); sem eles, as seções sempre abertas. */
  niveis?: NiveisDaTabela;
  /**
   * Os títulos das seções no amarelo das linhas de resultado das DREs (03/12/2026, pedido do Adão: Matriz, Filial, Serviços, Centros
   * de Custo e a Depreciação dos Investimentos); sem ele, no amarelo claro dos cálculos.
   */
  titulosFortes?: boolean;
}) {
  const queryClient = useQueryClient();
  const fundoDoTitulo = titulosFortes ? FUNDO_DE_RESULTADO : "bg-yellow-100";
  const [linhas, setLinhas] = useState<Set<string>>(new Set());
  const [meses, setMeses] = useState<Set<number>>(new Set());
  const [reajuste, setReajuste] = useState(false);
  const [replicandoReferencias, setReplicandoReferencias] = useState(false);
  const [valor, setValor] = useState<{ l: LinhaDaPremissa; i: number } | null>(null);
  // O nível (guardado no navegador) e as seções que a seta abriu ou fechou ao contrário dele (o nível escolhido recomeça).
  const [nivelGeral, setNivelGeral] = useState<Nivel>(() => (niveis ? nivelGuardado(niveis.chave) : 3));
  const [alternadas, setAlternadas] = useState<Set<string>>(new Set());
  const [chaveAtual, setChaveAtual] = useState(chave);
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setLinhas(new Set());
    setMeses(new Set());
    setReajuste(false);
    setReplicandoReferencias(false);
    setValor(null);
    setAlternadas(new Set());
  }
  /**
   * A seção recolhida: pelo nível (sem `abertaDesde`, em Contas nenhuma e em Totais e em Atribuições todas; com ele, abaixo do nível
   * dela) ou ao contrário dele, pela seta.
   */
  const fechada = (s: string) => !!niveis && (nivelGeral < (niveis.abertaDesde?.(s) ?? 3)) !== alternadas.has(s);
  /** O subtítulo (a linha de produto ou de obra) recolhido, com `unitaria` (02/12/2026): aberto só em Unitários, ou ao contrário, pela seta. */
  const chaveDoSubtitulo = (s: string, g: string) => `SUBTITULO|${s}|${g}`;
  const subtituloFechado = (s: string, g: string) => !!niveis?.unitaria && (nivelGeral !== 3) !== alternadas.has(chaveDoSubtitulo(s, g));
  const alternar = (s: string) =>
    setAlternadas((a) => {
      const n = new Set(a);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });
  const escolherNivel = (n: Nivel) => {
    setNivelGeral(n);
    if (niveis) guardarNivel(niveis.chave, n);
    setAlternadas(new Set());
  };
  const gravar = useMutation({
    mutationFn: ({ alteracoes, origem }: { alteracoes: Array<{ linha: string; mes: number; valor: number }>; origem: OrigemDaGravacao }) => aoGravar!(alteracoes, origem),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      queryClient.invalidateQueries({ queryKey: ["relatorios"] });
      toast.success(mensagem ? mensagem(r.alteradas) : `${r.alteradas} ${plural(r.alteradas, "valor gravado", "valores gravados")}.`);
      setReajuste(false);
      setReplicandoReferencias(false);
      setValor(null);
    },
  });
  const porChave = new Map(linhasDaTabela.map((l) => [l.chave, l]));
  const premissas = linhasDaTabela.filter((l) => l.tipo === "PREMISSA");
  const marcados = [...linhas]
    .filter((c) => porChave.get(c)?.tipo === "PREMISSA")
    .flatMap((c) => [...meses].sort((a, b) => a - b).map((i) => ({ linha: c, mes: mesesDaTabela[i].mes, atual: porChave.get(c)!.valores[i] ?? 0 })));
  // Replicar Referências (13/11/2026, pedido do Adão): a Média de Referência de cada linha marcada nos meses marcados; as
  // linhas sem a média ficam como estão.
  const dasReferencias = marcados.flatMap((m) => {
    const referencia = porChave.get(m.linha)!.referencia;
    return referencia === null || referencia === undefined ? [] : [{ linha: m.linha, mes: m.mes, valor: referencia }];
  });
  const linhasSemReferencia = new Set(marcados.filter((m) => porChave.get(m.linha)!.referencia === null || porChave.get(m.linha)!.referencia === undefined).map((m) => m.linha)).size;
  const marcarLinhas = (chaves: string[], marcar: boolean) =>
    setLinhas((s) => {
      const n = new Set(s);
      for (const c of chaves) if (marcar) n.add(c);
      else n.delete(c);
      return n;
    });
  const todosOsMeses = meses.size === mesesDaTabela.length;
  const erroGravar = gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar.") : null;
  const colunas = (comReferencia ? 3 : 2) + mesesDaTabela.length + (comTotais ? 2 : 0);
  // Como a tabela de Indicadores: os rótulos ficam presos logo abaixo do título da tela, numa tabela própria que acompanha
  // a rolagem lateral do corpo, e a barra de rolagem fica no pé da janela.
  const topo = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const total = LARGURA.premissa + LARGURA.und + (comReferencia ? LARGURA.referencia : 0) + LARGURA.mes * mesesDaTabela.length + (comTotais ? 2 * LARGURA.total : 0);
  const colgroup = (
    <colgroup>
      <col style={{ width: LARGURA.premissa }} />
      <col style={{ width: LARGURA.und }} />
      {comReferencia ? <col style={{ width: LARGURA.referencia }} /> : null}
      {mesesDaTabela.map((m) => (
        <col key={m.mes} style={{ width: LARGURA.mes }} />
      ))}
      {comTotais ? (
        <>
          <col style={{ width: LARGURA.total }} />
          <col style={{ width: LARGURA.total }} />
        </>
      ) : null}
    </colgroup>
  );

  // As linhas da tabela com os títulos das seções e os subtítulos das linhas de produto.
  const corpo: React.ReactNode[] = [];
  let secao = "";
  let grupo: string | null = null;
  for (const l of linhasDaTabela) {
    // Com os níveis (24/11/2026): a seção de nível ATRIBUICAO some em Totais; as linhas somem com a seção recolhida e nas seções que
    // são só o título.
    const soTitulo = !!niveis?.soTitulo?.(l.secao);
    const secaoVisivel = !niveis || niveis.nivelDaSecao(l.secao) === "TOTAL" || nivelGeral !== 1;
    const linhaVisivel = secaoVisivel && !fechada(l.secao) && !soTitulo;
    if (l.secao !== secao) {
      secao = l.secao;
      grupo = null;
      const s = secao;
      const daSecao = premissas.filter((p) => p.secao === s).map((p) => p.chave);
      const marcadas = daSecao.filter((c) => linhas.has(c)).length;
      // A seta da seção (sem ela, o lugar dela, na seção que é só o título).
      const seta = niveis ? <Agrupador grupo={!soTitulo} fechado={fechada(s)} onAlternar={() => alternar(s)} /> : null;
      const nome = (
        <span className="inline-flex items-center gap-2">
          {editavel && daSecao.length ? <Caixa marcada={marcadas === daSecao.length} alguns={marcadas > 0} rotulo={`Marcar ${s}`} onMudar={(m) => marcarLinhas(daSecao, m)} /> : null}
          {seta}
          {s}
        </span>
      );
      // Os valores na linha do título (o total da seção, como os totais e as atribuições da DRE).
      const sub = niveis?.titulo?.(s) ?? null;
      if (!secaoVisivel) {
        // A seção de nível ATRIBUICAO, em Totais.
      } else if (sub) {
        const celula = "px-3 py-2 text-right text-sm font-bold whitespace-nowrap text-gray-900";
        corpo.push(
          <tr key={`s-${s}`} className={`border-y border-gray-300 ${fundoDoTitulo}`}>
            <td className={`sticky left-0 z-10 ${fundoDoTitulo} py-2 pr-3 pl-3 text-sm font-bold tracking-wide text-gray-900 uppercase`}>{nome}</td>
            <td className="px-3 py-2 text-xs whitespace-nowrap text-gray-600">{sub.und}</td>
            {comReferencia ? <td className={`${celula} border-r border-gray-300`}>{formatar(sub.referencia, sub)}</td> : null}
            {sub.valores.map((v, i) => (
              <td key={i} className={celula}>
                {formatar(v, sub)}
              </td>
            ))}
            {comTotais ? <CelulasDoTotal l={{ ...sub, negrito: true }} fundo={fundoDoTitulo} /> : null}
          </tr>,
        );
      } else {
        corpo.push(
          <tr key={`s-${s}`} className="border-y border-gray-300">
            <td colSpan={colunas} className={`${fundoDoTitulo} px-3 py-2 text-sm font-bold tracking-wide text-gray-900 uppercase`}>
              <span className="sticky left-3 inline-flex items-center gap-2">{nome}</span>
            </td>
          </tr>,
        );
      }
    }
    if (l.grupo && l.grupo !== grupo) {
      grupo = l.grupo;
      const g = grupo;
      const s = secao;
      const doGrupo = premissas.filter((p) => p.secao === s && p.grupo === g).map((p) => p.chave);
      const marcadas = doGrupo.filter((c) => linhas.has(c)).length;
      // A seta do subtítulo (02/12/2026, com `unitaria`): recolhe e expande os unitários da linha de produto ou de obra.
      const comUnitarias = !!niveis?.unitaria && linhasDaTabela.some((x) => x.secao === s && x.grupo === g && niveis.unitaria!(x));
      if (linhaVisivel) {
        corpo.push(
          <tr key={`g-${secao}-${g}`} className="border-t border-gray-200 bg-gray-50">
            <td className="sticky left-0 z-10 bg-gray-50 py-1.5 pr-3 pl-4 text-sm font-bold text-gray-900">
              <span className="inline-flex items-center gap-2">
                {editavel && doGrupo.length ? <Caixa marcada={marcadas === doGrupo.length} alguns={marcadas > 0} rotulo={`Marcar ${g}`} onMudar={(m) => marcarLinhas(doGrupo, m)} /> : null}
                {niveis?.unitaria ? <Agrupador grupo={comUnitarias} fechado={subtituloFechado(s, g)} onAlternar={() => alternar(chaveDoSubtitulo(s, g))} /> : null}
                {g}
              </span>
            </td>
            <td colSpan={colunas - 1} />
          </tr>,
        );
      }
    }
    if (!linhaVisivel) continue;
    // Os unitários da linha de produto ou de obra recolhida (02/12/2026).
    if (l.grupo && niveis?.unitaria?.(l) && subtituloFechado(l.secao, l.grupo)) continue;
    const ePremissa = l.tipo === "PREMISSA";
    const marcada = linhas.has(l.chave);
    corpo.push(
      // As linhas calculadas pelo SIG (27/11/2026, pedido do Adão) no amarelo claro dos totais das DREs: não se digitam nem se importam.
      <tr key={l.chave} className={`border-t border-gray-100 ${ePremissa ? "" : FUNDO_CALCULADO}`}>
        <td className={`sticky left-0 z-10 ${ePremissa ? "bg-white" : FUNDO_CALCULADO} py-1.5 pr-3 text-sm ${l.grupo ? "pl-9" : "pl-4"} ${ePremissa ? "text-gray-900" : "text-gray-600"} ${negrito(l) ? "font-bold" : ""}`}>
          <span className="inline-flex items-center gap-2">
            {editavel && ePremissa ? <Caixa marcada={marcada} rotulo={`Marcar ${l.rotulo}`} onMudar={(m) => marcarLinhas([l.chave], m)} /> : editavel ? <span className="size-3.5 shrink-0" aria-hidden /> : null}
            {l.rotulo}
            {acaoDaLinha ? acaoDaLinha(l) : null}
          </span>
        </td>
        <td className="px-3 py-1.5 text-xs whitespace-nowrap text-gray-500">{l.und}</td>
        {comReferencia ? <td className={`border-r border-gray-300 ${ePremissa ? "bg-gray-50" : FUNDO_CALCULADO} px-3 py-1.5 text-right text-sm whitespace-nowrap text-gray-700`}>{formatar(l.referencia, l)}</td> : null}
        {l.valores.map((v, i) => {
          const contornado = ePremissa && marcada && meses.has(i);
          // O mês sem valor gravado fica em branco (15/10/2026); o padrão diferente de zero (os dias úteis), em cinza.
          const texto = ePremissa && !l.gravados[i] && !v ? "" : formatar(v, l);
          const classe = `px-3 py-1.5 text-right text-sm whitespace-nowrap ${contornado ? "outline outline-1 -outline-offset-1 outline-gray-900" : ""} ${
            ePremissa ? (l.gravados[i] ? "text-gray-900" : "text-gray-400") : negrito(l) ? "font-bold text-gray-900" : "text-gray-600"
          }`;
          return editavel && ePremissa ? (
            <td key={i} className={`${classe} cursor-pointer hover:bg-gray-100`} title={l.gravados[i] ? "Editar o valor" : texto ? "Valor padrão; clique para editar" : "Em branco; clique para editar"} onClick={() => setValor({ l, i })}>
              {texto}
            </td>
          ) : (
            <td key={i} className={classe}>
              {texto}
            </td>
          );
        })}
        {comTotais ? <CelulasDoTotal l={l} fundo={ePremissa ? undefined : FUNDO_CALCULADO} /> : null}
      </tr>,
    );
  }

  const cabecalhoDaTabela = (
    <div className="min-w-0">
      <h2 className="text-base font-bold tracking-wide text-gray-900 uppercase">{titulo}</h2>
      {subtitulo ? <p className="text-xs text-gray-600">{subtitulo}</p> : null}
    </div>
  );
  // A marcação: os valores marcados, Marcar Todos os Meses, Limpar Seleção e Reajustar Marcados.
  const marcacao = (
    <>
      <span className="text-gray-700">
        <span className="font-bold text-gray-900">{marcados.length}</span> {plural(marcados.length, "valor marcado", "valores marcados")} · {linhas.size} {plural(linhas.size, ...item)} × {meses.size} {plural(meses.size, "mês", "meses")}
      </span>
      <button type="button" className={botaoCinza} onClick={() => setMeses(todosOsMeses ? new Set() : new Set(mesesDaTabela.map((_, i) => i)))}>
        {todosOsMeses ? "Desmarcar os Meses" : "Marcar Todos os Meses"}
      </button>
      {linhas.size || meses.size ? (
        <button
          type="button"
          className={botaoCinza}
          onClick={() => {
            setLinhas(new Set());
            setMeses(new Set());
          }}
        >
          Limpar Seleção
        </button>
      ) : null}
    </>
  );
  const reajustar = (
    <>
      <Button type="button" className={`${botaoPrimario} ${tituloNoDestaque ? "" : "ml-auto"}`} disabled={marcados.length === 0} onClick={() => setReajuste(true)}>
        <Percent className="size-4" />
        Reajustar Marcados
      </Button>
      {/* Logo depois do Reajustar Marcados, nas tabelas com a Média de Referência (13/11/2026, pedido do Adão). */}
      {comReferencia ? (
        <Button type="button" className={botaoPrimario} disabled={dasReferencias.length === 0} onClick={() => setReplicandoReferencias(true)}>
          <Copy className="size-4" />
          Replicar Referências
        </Button>
      ) : null}
    </>
  );
  // O destaque: com o título dentro dele (as unidades, os centros, a depreciação e o extra-operacional), também sem a edição;
  // sem o título, só a marcação (com a edição).
  const destaque = tituloNoDestaque ? (
    // O título dentro do card de destaque, à esquerda, e a marcação à direita, antes de Reajustar Marcados (11/11/2026).
    <div className="flex items-center gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm">
      <div className="min-w-0 flex-1">{cabecalhoDaTabela}</div>
      {editavel ? (
        <div className="flex shrink-0 items-center gap-3 whitespace-nowrap">
          {marcacao}
          {reajustar}
        </div>
      ) : null}
    </div>
  ) : editavel ? (
    <div className="flex flex-wrap items-center gap-3 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm">
      {marcacao}
      {reajustar}
    </div>
  ) : null;
  const { refOriginal, refArea, refFlutuante, flutuar, rotulos } = useDestaqueFlutuante(!!destaque);
  const noLugar = destaque ? <div ref={refOriginal}>{destaque}</div> : null;
  const tabela = (
    <div ref={refArea}>
      {destaque ? <DestaqueFlutuante refFlutuante={refFlutuante} flutuar={flutuar} rotulos={rotulos}>{destaque}</DestaqueFlutuante> : null}
      <div className="rounded-sm border border-gray-200 bg-white">
        <div ref={topo} data-topo-da-tabela className="sticky top-[var(--topo-tabela,0px)] z-30 overflow-hidden">
        <table className="tabela-sig table-fixed border-collapse [--topo-tabela:0px]" style={{ width: total, minWidth: "100%" }}>
          {colgroup}
          <thead>
            <tr className="border-b border-gray-300">
              {/* !z-20: a regra .tabela-sig th (z-index 1) venceria o z-20, e os meses passariam por cima do rótulo fixo ao correr a tabela. */}
              <th className={`sticky left-0 !z-20 py-2 text-left text-xs font-bold ${niveis ? "px-3" : "px-4"}`}>
                {/* O botão dos níveis (24/11/2026), antes do rótulo, como na DRE de Resultados. */}
                {niveis ? (
                  <span className="flex items-center gap-2">
                    <SeletorNivel nivel={nivelGeral} onEscolher={escolherNivel} nome="Níveis das Premissas" legenda="Mostrar as premissas até" opcoes={niveis.opcoes} />
                    {cabecalho}
                  </span>
                ) : (
                  cabecalho
                )}
              </th>
              <th className="px-3 py-2 text-left text-xs font-bold">Und.</th>
              {comReferencia ? (
                <th className="border-r border-gray-300 px-3 py-2 text-right text-xs font-bold whitespace-nowrap" title="As médias do realizado da referência do cenário">
                  Média de Ref.
                </th>
              ) : null}
              {mesesDaTabela.map((m, i) => (
                <th key={m.mes} className="px-3 py-2 text-right text-xs font-bold whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    {editavel ? (
                      <Caixa
                        marcada={meses.has(i)}
                        rotulo={`Marcar ${m.rotulo}`}
                        onMudar={(marcar) =>
                          setMeses((s) => {
                            const n = new Set(s);
                            if (marcar) n.add(i);
                            else n.delete(i);
                            return n;
                          })
                        }
                      />
                    ) : null}
                    {m.rotulo}
                  </span>
                </th>
              ))}
              {comTotais ? (
                <>
                  <th
                    className="border-l border-gray-300 px-3 py-2 text-right text-xs font-bold whitespace-nowrap"
                    title="A soma dos doze meses; nos colaboradores, a média do ano; nas taxas e nos percentuais, a média dos meses com valor"
                  >
                    Total
                  </th>
                  <th className="px-3 py-2 text-right text-xs font-bold whitespace-nowrap" title="O Total ÷ os doze meses; nas taxas e nos percentuais, a média dos meses com valor">
                    Média
                  </th>
                </>
              ) : null}
            </tr>
          </thead>
        </table>
        </div>
        <div
          ref={area}
          className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            if (topo.current && topo.current.scrollLeft !== e.currentTarget.scrollLeft) topo.current.scrollLeft = e.currentTarget.scrollLeft;
          }}
        >
        <table className="tabela-sig table-fixed border-collapse" style={{ width: total, minWidth: "100%" }}>
          {colgroup}
          <tbody>
            {corpo.map((r, k) => (
              <Fragment key={k}>{r}</Fragment>
            ))}
          </tbody>
        </table>
        </div>
        <BarraDeRolagem area={area} />
      </div>
    </div>
  );
  return (
    <section className="space-y-2">
      {tituloNoDestaque || semTitulo ? null : cabecalhoDaTabela}
      {envolver ? (
        envolver({ destaque: noLugar, tabela })
      ) : (
        <>
          {noLugar}
          {tabela}
        </>
      )}
      {reajuste ? (
        <ReajusteDialog
          valores={marcados}
          rotulo={`${titulo}. O reajuste vale para todos os valores marcados.`}
          gravando={gravar.isPending}
          erro={erroGravar}
          onAplicar={(novos, r) => gravar.mutate({ alteracoes: novos, origem: { tipo: "MARCADOS", modo: r.modo, reajuste: r.valor, replicado: false } })}
          onFechar={() => {
            setReajuste(false);
            gravar.reset();
          }}
        />
      ) : null}
      {replicandoReferencias ? (
        <ConfirmacaoDialog
          titulo="Replicar Referências"
          descricao={`${titulo}. A Média de Referência de cada ${item[0]} marcada vai para os meses marcados: ${dasReferencias.length} ${plural(dasReferencias.length, "valor", "valores")}.`}
          acao="Replicar"
          acaoPendente="Replicando…"
          destrutiva={false}
          pendente={gravar.isPending}
          onConfirmar={() => gravar.mutate({ alteracoes: dasReferencias, origem: { tipo: "MARCADOS", modo: "REFERENCIA", reajuste: null, replicado: false } })}
          onFechar={() => {
            setReplicandoReferencias(false);
            gravar.reset();
          }}
        >
          {linhasSemReferencia ? (
            <p className="text-sm text-gray-600">
              {linhasSemReferencia} {plural(linhasSemReferencia, `${item[0]} marcada não tem`, `${item[1]} marcadas não têm`)} a Média de Referência e{" "}
              {plural(linhasSemReferencia, "fica", "ficam")} como {plural(linhasSemReferencia, "está", "estão")}.
            </p>
          ) : null}
          {erroGravar ? <p className="text-sm text-red-700">{erroGravar}</p> : null}
        </ConfirmacaoDialog>
      ) : null}
      {valor ? (
        <ValorDialog
          conta={[titulo, valor.l.grupo, valor.l.rotulo].filter(Boolean).join(" · ") + ` (${valor.l.und})`}
          rotuloMes={mesesDaTabela[valor.i].rotulo}
          mesesSeguintes={mesesDaTabela.slice(valor.i + 1).map((m) => m.rotulo)}
          atual={valor.l.valores[valor.i] ?? 0}
          gravando={gravar.isPending}
          erro={erroGravar}
          onGravar={(v, replicar, r) =>
            gravar.mutate({
              alteracoes: mesesDaTabela.slice(valor.i, replicar ? mesesDaTabela.length : valor.i + 1).map((m) => ({ linha: valor.l.chave, mes: m.mes, valor: v })),
              origem: { tipo: "VALOR", modo: r ? r.modo : "DIGITADO", reajuste: r ? r.valor : null, replicado: replicar },
            })
          }
          onFechar={() => {
            setValor(null);
            gravar.reset();
          }}
        />
      ) : null}
    </section>
  );
}
