"use client";

import { createContext, Fragment, useContext, useRef, useState } from "react";
import { Copy, Lock, Percent } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { BarraDeRolagem } from "@/components/shared/BarraDeRolagem";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { DestaqueFlutuante, useDestaqueFlutuante } from "@/components/shared/DestaqueFlutuante";
import { BarraDaMarcacao } from "@/components/shared/BarraDaMarcacao";
import { Button } from "@/components/ui/button";

import { Agrupador, FUNDO_DE_RESULTADO, guardarNivel, nivelGuardado, SeletorNivel, type Nivel, type OpcaoDeNivel } from "@/app/fechamento-mensal/[anoMes]/resultados/components/NiveisDRE";
import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { cenariosService, type LinhaDaPremissa, type OrigemDaGravacao, type PremissasDaUnidade, type TabelaDePremissas } from "../services/cenariosService";
import { botaoPrimario } from "./CenarioDialog";
import { ReajusteDialog, ValorDialog } from "./EdicaoDialogs";
import { JornadaDialog } from "./JornadaDialog";
import { plural } from "@/lib/texto";

/** As larguras das colunas (a premissa, a unidade, a Média de Referência, os meses, o Total e a Média): as mesmas nos rótulos e no corpo. */
type Larguras = { premissa: number; und: number; referencia: number; mes: number; total: number; media: number };
const LARGURA_PADRAO: Larguras = { premissa: 340, und: 92, referencia: 116, mes: 104, total: 116, media: 116 };
/**
 * As larguras na tela padrão (11/12/2026, pedidos do Adão: as tabelas das Premissas cabem, sem rolar para os lados, nos 1.599 px úteis
 * de uma tela de 1920 px com o menu aberto), com as colunas depois da descrição com 8 px de cada lado (e não 12) e a caixa do mês mais
 * perto do rótulo; cada conjunto soma 1.599 px, pelos valores mais largos medidos na base teste (a cópia da produção):
 * - `contas`: a Depreciação da aba Investimentos e o Extra-Operacional (meses de até sete algarismos; o Total, de até nove);
 * - `unidades`: as tabelas das linhas da Matriz, da Filial e de Serviços, sem a Média (pedido do Adão; o Total fica): meses de até
 *   5.539.286 em negrito ou 144.293,86, o Total de até oito algarismos e a Und. de até "acomp./dia";
 * - `centros`: a tabela do grupo da aba Centros de Custo (a lista dos grupos na lupa do destaque), com a Und. de até "colab.".
 */
const LARGURAS_NA_TELA_PADRAO = {
  contas: { premissa: 279, und: 46, referencia: 98, mes: 84, total: 88, media: 80 },
  unidades: { premissa: 241, und: 80, referencia: 98, mes: 90, total: 100, media: 0 },
  centros: { premissa: 253, und: 72, referencia: 98, mes: 84, total: 88, media: 80 },
} satisfies Record<string, Larguras>;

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
 * o da célula (os valores na linha amarela do título de uma seção). Sem `comMedia` (11/12/2026: as tabelas das unidades), só o Total.
 */
function CelulasDoTotal({ l, fundo = "bg-gray-50", px = "px-3", comMedia = true }: { l: LinhaDaPremissa; fundo?: string; px?: string; comMedia?: boolean }) {
  const { total, media } =
    l.totalDoAno !== undefined ? { total: l.totalDoAno, media: l.totalDoAno } : totalEMedia(l.valores, l.und, (i) => l.tipo === "PREMISSA" && !l.gravados[i] && !l.valores[i], ehTaxaDaLinha(l));
  const classe = `${px} py-1.5 text-right text-sm whitespace-nowrap ${fundo} ${negrito(l) ? "font-bold text-gray-900" : "text-gray-700"}`;
  const casasDaMedia = { ...l, casas: l.und === "R$" ? l.casas : Math.max(l.casas, 1) };
  return (
    <>
      <td className={`${classe} border-l border-gray-300`}>{formatar(total, totalEhMedia(l) ? casasDaMedia : l)}</td>
      {comMedia ? <td className={classe}>{formatar(media, casasDaMedia)}</td> : null}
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
  /** Os valores na linha do subtítulo (11/12/2026: os subtotais dos subgrupos dos custos das unidades); sem eles, a linha só com o nome. */
  tituloDoGrupo?: (secao: string, grupo: string) => LinhaDaPremissa | null;
  /** A seção que é só o título (os valores dela estão nele): as linhas dela não aparecem, nem a seta. */
  soTitulo?: (secao: string) => boolean;
  /**
   * Os unitários (02/12/2026: as tabelas das unidades; desde 11/12/2026, nas seções de cada linha): abaixo do terceiro nível
   * (Unitários), a seção aberta mostra só as linhas para as quais ela diz não (os volumes do mês); a seção só de unitários vem
   * recolhida. A seta abre a seção inteira (com os unitários) e, aberta, a recolhe.
   */
  unitaria?: (l: LinhaDaPremissa) => boolean;
};

/** As seções das tabelas das linhas que ficam em Totais (11/12/2026). */
const JORNADA = "JORNADA";
const RESULTADO = "RESULTADO DAS PREMISSAS";

/**
 * Os níveis das tabelas das unidades (02/12/2026, pedido do Adão: Matriz, Filial e Serviços; desde 11/12/2026, também pedidos dele,
 * uma tabela por linha), como os da aba Centros de Custo: em Totais, só a Jornada e o Resultado das Premissas; em Volumes, também as
 * outras seções, só com os volumes do mês (o Volume no Mês, a Expedição no Mês, o kg da armadura e da metalurgia, os
 * acompanhamentos; as seções só de unitários, recolhidas); em Unitários, tudo aberto (também os valores por unidade e os
 * percentuais: as demandas diárias, os kg por unidade, as receitas, os impostos, os custos e as despesas). O nível vale para todas
 * as tabelas da aba (TabelaPremissas); a seta de cada seção a abre inteira ou a recolhe.
 */
const NIVEIS_DAS_UNIDADES: NiveisDaTabela = {
  chave: "sig.cenarios.premissas.unidades.nivel",
  opcoes: [
    { nivel: 1, rotulo: "Totais", dica: "A Jornada e o Resultado das Premissas" },
    { nivel: 2, rotulo: "Volumes", dica: "Também as outras seções, com os volumes do mês" },
    { nivel: 3, rotulo: "Unitários", dica: "Tudo: também os valores por unidade e os percentuais" },
  ],
  nivelDaSecao: (s) => (s === JORNADA || s === RESULTADO ? "TOTAL" : "ATRIBUICAO"),
  abertaDesde: () => 1,
  // Os unitários: as taxas e os percentuais (R$/m³, m³/dia, kg/m³, %/ROB…), não os volumes do mês (m³, kg, pistas, acomp. e,
  // nas linhas por percentual, o Volume no Mês em %).
  unitaria: (l) => ehTaxaDaLinha(l),
};

/** A soma dos valores das vendas: em branco (nulo) só sem nenhum valor. */
const somarVendas = (lista: Array<number | null | undefined>) => (lista.some((v) => v !== null && v !== undefined) ? lista.reduce<number>((s, v) => s + (v ?? 0), 0) : null);

/** A seção dos volumes das linhas: como a Jornada, sem o total dos unitários (11/12/2026). */
const PRODUCAO_E_SERVICOS = "PRODUÇÃO E SERVIÇOS";

/**
 * Os subgrupos dos custos das unidades (11/12/2026, pedido do Adão: "Em CUSTOS DE PRODUÇÃO/SERVIÇOS, crie subgrupos para Mão de Obra
 * Terceirizada, Matérias Primas, Gastos Gerais Variáveis e Estoque"), pela atribuição da conta da linha
 * (CUSTO:<linha>:<grupo da DRE>.<atribuição>.<conta>, como CUSTO:ESTRUTURA:CPP.MOT.PROJETOS_TERCEIRIZADOS).
 */
const SUBGRUPOS_DOS_CUSTOS: Record<string, string> = { MOT: "Mão de Obra Terceirizada", MP: "Matérias Primas", GGV: "Gastos Gerais Variáveis", E: "Estoque" };
const subgrupoDoCusto = (l: LinhaDaPremissa) => {
  if (!l.secao.startsWith("CUSTOS DE") || !l.chave.startsWith("CUSTO:")) return null;
  // Base teste 3600: pela atribuição do cadastro, que o servidor põe no início do rótulo ("GGV: …", "Estoque: …").
  const doRotulo = l.rotulo.split(":")[0] ?? "";
  const atribuicao = doRotulo === "Estoque" ? "E" : doRotulo;
  return SUBGRUPOS_DOS_CUSTOS[atribuicao] ?? "Outros Custos";
};

/**
 * As linhas que entram nos totais das seções e nos subtotais (11/12/2026, pedido do Adão: "inclua os somatórios dos unitários das
 * linhas"): os valores por unidade em reais (R$/m³, R$/m², R$/dia, R$/%…), menos a Receita Líquida Média, que já é o total da receita
 * depois dos impostos; os percentuais (os Impostos Operacionais e as Comissões, em %/ROB) não se somam com eles.
 */
const entraNaSoma = (l: LinhaDaPremissa) => l.und.startsWith("R$/") && !l.chave.startsWith("RL:");
/** O mês em branco de uma premissa (sem valor gravado): fica fora da soma, como fica fora do Total da linha. */
const emBrancoNaLinha = (l: LinhaDaPremissa, i: number) => l.tipo === "PREMISSA" && !l.gravados[i] && !l.valores[i];
/** A soma dos unitários das linhas, mês a mês e na Média de Referência; sem nenhuma linha que entre na soma, nula. */
function somaDosUnitarios(linhas: LinhaDaPremissa[], chave: string, rotulo: string): LinhaDaPremissa | null {
  const somadas = linhas.filter(entraNaSoma);
  const base = somadas[0];
  if (!base) return null;
  return {
    ...base,
    chave,
    rotulo,
    grupo: null,
    tipo: "CALCULO",
    negrito: true,
    totalDoAno: undefined,
    referencia: somarVendas(somadas.map((l) => l.referencia)),
    valores: base.valores.map((_, i) => somarVendas(somadas.filter((l) => !emBrancoNaLinha(l, i)).map((l) => l.valores[i]))),
    gravados: base.gravados.map(() => false),
  };
}

/** Uma soma de linhas do resultado (o Custos de Produção ou de Serviços): os meses, a referência e o total do ano. */
function somaDoResultado(linhas: LinhaDaPremissa[], chave: string, rotulo: string): LinhaDaPremissa | null {
  const base = linhas[0];
  if (!base) return null;
  const totais = linhas.map((l) => l.totalDoAno);
  return {
    ...base,
    chave,
    rotulo,
    referencia: somarVendas(linhas.map((l) => l.referencia)),
    valores: base.valores.map((_, i) => somarVendas(linhas.map((l) => l.valores[i]))),
    gravados: base.gravados.map(() => false),
    totalDoAno: totais.every((t) => t === undefined) ? undefined : somarVendas(totais),
  };
}

/**
 * O Resultado das Premissas de uma tabela (11/12/2026, pedido do Adão: "deixe apenas Receita Operacional Bruta, Receita Operacional
 * Líquida, Custos de Produção / Serviços e Despesas Variáveis de Venda"): a Receita Bruta e a Líquida com o nome das linhas da DRE, os
 * custos (Matérias Primas, Mão de Obra Terceirizada, Gastos Gerais Variáveis e Estoque) somados numa linha e as Despesas Variáveis de
 * Venda. As outras seções ficam como estão.
 */
function resultadoResumido(linhas: LinhaDaPremissa[], unidade: number): LinhaDaPremissa[] {
  const doResultado = linhas.filter((l) => l.secao === RESULTADO);
  if (!doResultado.length) return linhas;
  const tipo = (l: LinhaDaPremissa) => l.chave.split(":")[1] ?? "";
  const sufixo = (l: LinhaDaPremissa) => l.chave.split(":").slice(2).join(":");
  const doTipo = (t: string) => doResultado.find((l) => tipo(l) === t);
  const rob = doTipo("ROB");
  const rol = doTipo("ROL");
  const dvv = doTipo("DVV");
  const dosCustos = ["MP", "MOT", "GGV", "E"].flatMap((t) => doResultado.filter((l) => tipo(l) === t));
  const fim = sufixo(doResultado[0]) ? `:${sufixo(doResultado[0])}` : "";
  const custos = somaDoResultado(dosCustos, `RESULTADO:CUSTOS${fim}`, unidade === 3 ? "Custos de Serviços" : "Custos de Produção");
  const resumido = [
    rob ? { ...rob, rotulo: "Receita Operacional Bruta" } : null,
    rol ? { ...rol, rotulo: "Receita Operacional Líquida" } : null,
    custos,
    dvv,
  ].filter((l): l is LinhaDaPremissa => !!l);
  return [...linhas.filter((l) => l.secao !== RESULTADO), ...resumido];
}

/**
 * Os níveis de uma tabela de linha (11/12/2026): os de todas as unidades, com o total dos unitários na linha do título das seções (menos a
 * Jornada, a Produção e Serviços e o Resultado das Premissas) e o subtotal na linha de cada subgrupo dos custos.
 */
function niveisDaTabela(linhas: LinhaDaPremissa[]): NiveisDaTabela {
  const titulos = new Map<string, LinhaDaPremissa | null>();
  const subtotais = new Map<string, LinhaDaPremissa | null>();
  for (const s of new Set(linhas.map((l) => l.secao))) {
    if (s === JORNADA || s === PRODUCAO_E_SERVICOS || s === RESULTADO) continue;
    const daSecao = linhas.filter((l) => l.secao === s);
    titulos.set(s, somaDosUnitarios(daSecao, `TOTAL:${s}`, s));
    for (const g of new Set(daSecao.map((l) => l.grupo).filter((g): g is string => !!g))) {
      subtotais.set(`${s}|${g}`, somaDosUnitarios(daSecao.filter((l) => l.grupo === g), `SUBTOTAL:${s}:${g}`, g));
    }
  }
  return { ...NIVEIS_DAS_UNIDADES, titulo: (s) => titulos.get(s) ?? null, tituloDoGrupo: (s, g) => subtotais.get(`${s}|${g}`) ?? null };
}

/**
 * As tabelas de uma unidade, uma por linha de produto ou de obra e venda (11/12/2026, pedidos do Adão: "Agrupe os itens por linha…
 * Na Matriz e Filial, cada Linha deve ser dividida em Global e Mercantil" e "Cada linha deve ficar num grupo próprio, com seu
 * próprio cabeçalho e barra de ações"): o nome — Estrutura (Global), Estrutura (Mercantil)…; em Serviços, só a linha — e as seções
 * das premissas dela: a Jornada (a da unidade e venda, a mesma em todas as linhas dela), Produção e Serviços, Receita Operacional,
 * Custos, Despesas Variáveis de Venda e o Resultado das Premissas da linha. No fim, a tabela do Total da unidade: o Resultado das
 * Premissas das vendas somadas, sem a edição.
 */
function tabelasPorLinha(dados: PremissasDaUnidade) {
  const comVenda = dados.tabelas.length > 1;
  const r: Array<{ chave: string; titulo: string; venda: TabelaDePremissas["venda"] | null; linhas: LinhaDaPremissa[] }> = [];
  for (const linha of dados.linhas)
    for (const t of dados.tabelas)
      r.push({
        chave: `${linha.codigo}|${t.venda}`,
        titulo: comVenda ? `${linha.nome} (${t.titulo})` : linha.nome,
        venda: t.venda,
        // Os custos nos subgrupos pela atribuição da conta (11/12/2026); o Resultado das Premissas resumido.
        linhas: resultadoResumido(
          [...t.linhas.filter((l) => l.secao === JORNADA && !l.grupo), ...t.linhas.filter((l) => l.grupo === linha.grupo).map((l) => ({ ...l, grupo: subgrupoDoCusto(l) }))],
          dados.unidade,
        ),
      });
  const total: LinhaDaPremissa[] = [];
  for (const l of dados.tabelas[0]?.linhas ?? []) {
    if (l.secao !== RESULTADO || l.grupo) continue;
    const dasVendas = dados.tabelas.map((t) => t.linhas.find((x) => x.chave === l.chave && !x.grupo));
    total.push({
      ...l,
      referencia: somarVendas(dasVendas.map((x) => x?.referencia)),
      valores: l.valores.map((_, k) => somarVendas(dasVendas.map((x) => x?.valores[k]))),
      gravados: l.gravados.map(() => false),
    });
  }
  r.push({ chave: "TOTAL", titulo: `Total ${dados.unidade === 3 ? "de" : "da"} ${dados.nome}`, venda: null, linhas: resultadoResumido(total, dados.unidade) });
  return r;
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

/** Uma alteração gravada pela tabela: a linha, o mês e o valor. */
type Alteracao = { linha: string; mes: number; valor: number };
type Gravar = (alteracoes: Alteracao[], origem: OrigemDaGravacao) => Promise<{ alteradas: number }>;

/**
 * Os valores marcados de uma tabela: as linhas de premissa marcadas × os meses marcados (com o valor atual), os da Média de Referência
 * (Replicar Referências: as linhas sem a média ficam como estão) e quantas linhas marcadas não têm a média.
 */
function marcacaoDaTabela(linhasDaTabela: LinhaDaPremissa[], mesesDaTabela: Array<{ mes: number }>, linhas: Set<string>, meses: Set<number>) {
  const porChave = new Map(linhasDaTabela.map((l) => [l.chave, l]));
  const ordem = [...meses].filter((i) => i < mesesDaTabela.length).sort((a, b) => a - b);
  const marcados = [...linhas]
    .filter((c) => porChave.get(c)?.tipo === "PREMISSA")
    .flatMap((c) => ordem.map((i) => ({ linha: c, mes: mesesDaTabela[i].mes, atual: porChave.get(c)!.valores[i] ?? 0 })));
  const referencia = (c: string) => porChave.get(c)!.referencia;
  const dasReferencias = marcados.flatMap((m) => {
    const r = referencia(m.linha);
    return r === null || r === undefined ? [] : [{ linha: m.linha, mes: m.mes, valor: r }];
  });
  const linhasSemReferencia = new Set(marcados.filter((m) => referencia(m.linha) === null || referencia(m.linha) === undefined).map((m) => m.linha)).size;
  return { marcados, dasReferencias, linhasSemReferencia };
}

/** A marcação de várias tabelas numa barra só (MarcacaoUnica): os meses de todas, as linhas de cada uma, a barra e onde ela fica. */
type MarcacaoCompartilhada = {
  meses: Set<number>;
  setMeses: React.Dispatch<React.SetStateAction<Set<number>>>;
  linhasDe: (id: string) => Set<string>;
  marcarLinhas: (id: string, chaves: string[], marcar: boolean) => void;
  barra: React.ReactNode;
  original: HTMLDivElement | null;
};
const MarcacaoContexto = createContext<MarcacaoCompartilhada | null>(null);
const NENHUMA = new Set<string>();

/** Uma tabela da barra única: o nome dela na marcação (a `chave` da TabelaEditavel ou o título), o título, as linhas e a gravação. */
export type TabelaDaMarcacao = { id: string; titulo: string; linhas: LinhaDaPremissa[]; aoGravar?: Gravar };

/**
 * A barra única da marcação (18/12/2026, pedido do Adão: "Nas premissas, deixe apenas uma barra suspensa para todas as tabelas"): numa
 * aba com várias tabelas editáveis (as linhas da Matriz, da Filial e de Serviços; as unidades do Extra-Operacional), uma barra só, acima
 * da primeira tabela e flutuando sobre a tabela que se rola. Os meses marcados valem para todas as tabelas (a caixa de um mês, em
 * qualquer uma, marca o mês em todas); as linhas, cada tabela as suas. O texto soma os valores marcados de todas; Reajustar Marcados e
 * Replicar Referências gravam os de todas as tabelas de uma vez (cada uma pela gravação dela), com uma mensagem só.
 */
export function MarcacaoUnica({
  tabelas,
  meses: mesesDasTabelas,
  editavel,
  item = ["premissa", "premissas"],
  comReferencia = true,
  mensagem,
  children,
}: {
  tabelas: TabelaDaMarcacao[];
  meses: Array<{ mes: number; rotulo: string }>;
  editavel: boolean;
  item?: [string, string];
  comReferencia?: boolean;
  mensagem?: (alteradas: number) => string;
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const [meses, setMeses] = useState<Set<number>>(new Set());
  const [linhas, setLinhas] = useState<Map<string, Set<string>>>(new Map());
  const [original, setOriginal] = useState<HTMLDivElement | null>(null);
  const [reajuste, setReajuste] = useState(false);
  const [replicando, setReplicando] = useState(false);
  const porTabela = tabelas
    .filter((t) => t.aoGravar)
    .map((t) => ({ t, ...marcacaoDaTabela(t.linhas, mesesDasTabelas, linhas.get(t.id) ?? NENHUMA, meses) }));
  const marcados = porTabela.flatMap((p) => p.marcados);
  const dasReferencias = porTabela.flatMap((p) => p.dasReferencias);
  const linhasSemReferencia = porTabela.reduce((s, p) => s + p.linhasSemReferencia, 0);
  const linhasMarcadas = porTabela.reduce((s, p) => s + (linhas.get(p.t.id)?.size ?? 0), 0);
  const nomesDasMarcadas = porTabela.filter((p) => p.marcados.length).map((p) => p.t.titulo).join(", ");
  const gravar = useMutation({
    // Uma tabela depois da outra; numa falha, as já gravadas ficam (a consulta recarrega de qualquer jeito).
    mutationFn: async ({ partes, origem }: { partes: Array<{ aoGravar: Gravar; alteracoes: Alteracao[] }>; origem: OrigemDaGravacao }) => {
      let alteradas = 0;
      for (const p of partes) if (p.alteracoes.length) alteradas += (await p.aoGravar(p.alteracoes, origem)).alteradas;
      return { alteradas };
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      queryClient.invalidateQueries({ queryKey: ["relatorios"] });
    },
    onSuccess: (r) => {
      toast.success(mensagem ? mensagem(r.alteradas) : `${r.alteradas} ${plural(r.alteradas, "valor gravado", "valores gravados")}.`);
      setReajuste(false);
      setReplicando(false);
    },
  });
  const erroGravar = gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar.") : null;
  const todosOsMeses = meses.size === mesesDasTabelas.length;
  const barra = editavel ? (
    <BarraDaMarcacao
      texto={
        <>
          <span className="font-bold text-gray-900">{marcados.length}</span> {plural(marcados.length, "valor marcado", "valores marcados")} · {linhasMarcadas} {plural(linhasMarcadas, ...item)} × {meses.size} {plural(meses.size, "mês", "meses")}
        </>
      }
      todosOsMeses={todosOsMeses}
      onMeses={() => setMeses(todosOsMeses ? new Set() : new Set(mesesDasTabelas.map((_, i) => i)))}
      temMarcacao={linhasMarcadas > 0 || meses.size > 0}
      onLimpar={() => {
        setLinhas(new Map());
        setMeses(new Set());
      }}
      grupos={[
        [
          { icone: Percent, nome: "Reajustar Marcados", dica: "um reajuste percentual ou absoluto em todos os valores marcados, em todas as tabelas", desabilitado: marcados.length === 0, onClicar: () => setReajuste(true) },
          ...(comReferencia
            ? [{ icone: Copy, nome: "Replicar Referências", dica: "a Média de Referência de cada linha marcada nos meses marcados, em todas as tabelas", desabilitado: dasReferencias.length === 0, onClicar: () => setReplicando(true) }]
            : []),
        ],
      ]}
    />
  ) : null;
  const valor: MarcacaoCompartilhada = {
    meses,
    setMeses,
    linhasDe: (id) => linhas.get(id) ?? NENHUMA,
    marcarLinhas: (id, chaves, marcar) =>
      setLinhas((m) => {
        const s = new Set(m.get(id) ?? []);
        for (const c of chaves) if (marcar) s.add(c);
        else s.delete(c);
        return new Map(m).set(id, s);
      }),
    barra,
    original,
  };
  return (
    <MarcacaoContexto.Provider value={valor}>
      <div className="space-y-2">
        {barra ? <div ref={setOriginal}>{barra}</div> : null}
        {children}
      </div>
      {reajuste ? (
        <ReajusteDialog
          valores={marcados}
          rotulo={`${nomesDasMarcadas}. O reajuste vale para todos os valores marcados.`}
          gravando={gravar.isPending}
          erro={erroGravar}
          onAplicar={(novos, r) => {
            // Os novos valores vêm na ordem dos marcados: cada tabela leva os dela.
            let k = 0;
            const partes = porTabela.map((p) => {
              const alteracoes = novos.slice(k, k + p.marcados.length);
              k += p.marcados.length;
              return { aoGravar: p.t.aoGravar!, alteracoes };
            });
            gravar.mutate({ partes, origem: { tipo: "MARCADOS", modo: r.modo, reajuste: r.valor, replicado: false } });
          }}
          onFechar={() => {
            setReajuste(false);
            gravar.reset();
          }}
        />
      ) : null}
      {replicando ? (
        <ConfirmacaoDialog
          titulo="Replicar Referências"
          descricao={`${nomesDasMarcadas}. A Média de Referência de cada ${item[0]} marcada vai para os meses marcados: ${dasReferencias.length} ${plural(dasReferencias.length, "valor", "valores")}.`}
          acao="Replicar"
          acaoPendente="Replicando…"
          destrutiva={false}
          pendente={gravar.isPending}
          onConfirmar={() =>
            gravar.mutate({
              partes: porTabela.map((p) => ({ aoGravar: p.t.aoGravar!, alteracoes: p.dasReferencias })),
              origem: { tipo: "MARCADOS", modo: "REFERENCIA", reajuste: null, replicado: false },
            })
          }
          onFechar={() => {
            setReplicando(false);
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
    </MarcacaoContexto.Provider>
  );
}

/** A gravação das premissas de uma venda da unidade. */
const gravarDaVenda = (id: string, unidade: PremissasDaUnidade["unidade"], venda: TabelaDePremissas["venda"]): Gravar => (alteracoes, origem) =>
  cenariosService.gravarPremissas(
    id,
    unidade,
    alteracoes.map((a) => ({ venda, chave: a.linha, mes: a.mes, valor: a.valor })),
    origem,
  );

/**
 * As tabelas das premissas de uma unidade (13/10/2026; desde 11/12/2026, pedidos do Adão, uma por linha e venda, com o nome no
 * destaque, que flutua sobre ela ao rolar: tabelasPorLinha). Cada uma traz as seções da linha (Jornada, Produção e Serviços, Receita
 * Operacional, Custos, Despesas Variáveis de Venda e o Resultado das Premissas); depois da descrição, a unidade, a Média de
 * Referência e os doze meses. As premissas se editam como a DRE dos sintéticos: clicar num valor edita aquele mês (com a chave de
 * replicar aos meses seguintes); as caixas das linhas e dos meses marcam valores, e "Reajustar Marcados" aplica um reajuste
 * (percentual ou absoluto) a todos. Os cálculos (volumes, receita líquida média, resultado) não se editam. O valor em cinza é o
 * padrão (os dias úteis do calendário, ou zero), ainda não gravado. O nível (Totais, Volumes, Unitários) é o mesmo em todas.
 */
export function TabelaPremissas({ id, dados, editavel }: { id: string; dados: PremissasDaUnidade; editavel: boolean }) {
  const comVenda = dados.tabelas.length > 1;
  const [nivel, setNivel] = useState<Nivel>(() => nivelGuardado(NIVEIS_DAS_UNIDADES.chave));
  // A Jornada no calendário (28/12/2026, pedido do Adão): a venda e o mês clicados na linha da Jornada.
  const [jornada, setJornada] = useState<{ venda: TabelaDePremissas["venda"]; indice: number } | null>(null);
  const tabelaDaJornada = jornada ? dados.tabelas.find((t) => t.venda === jornada.venda) : undefined;
  const tabelas = tabelasPorLinha(dados);
  const mensagem = (n: number) => `${n} ${plural(n, "premissa gravada", "premissas gravadas")}; a DRE fica pendente de recálculo (Resultados / Recalcular).`;
  return (
    // Uma barra da marcação só, para todas as tabelas da unidade (18/12/2026, pedido do Adão): MarcacaoUnica.
    <MarcacaoUnica
      tabelas={tabelas.flatMap((t) => (editavel && t.venda ? [{ id: t.chave, titulo: t.titulo, linhas: t.linhas, aoGravar: gravarDaVenda(id, dados.unidade, t.venda) }] : []))}
      meses={dados.meses}
      editavel={editavel}
      mensagem={mensagem}
    >
    <div className="space-y-8">
      {tabelas.map((t) => {
        const venda = t.venda;
        return (
          <TabelaEditavel
            key={t.chave}
            chave={t.chave}
            titulo={t.titulo}
            // O nome da linha (e da venda) dentro do destaque (16/11/2026 e 11/12/2026, pedidos do Adão), como na aba Centros de Custo.
            tituloNoDestaque
            meses={dados.meses}
            linhas={t.linhas}
            editavel={editavel && !!venda}
            aoGravar={venda ? gravarDaVenda(id, dados.unidade, venda) : undefined}
            mensagem={mensagem}
            // Recolher e expandir as seções, e os níveis Totais, Volumes e Unitários (02/12/2026 e 11/12/2026, pedidos do Adão), os mesmos em todas as tabelas.
            // Com os totais dos unitários nas seções e os subtotais dos subgrupos dos custos (11/12/2026, pedido do Adão).
            niveis={niveisDaTabela(t.linhas)}
            nivel={nivel}
            onNivel={setNivel}
            titulosFortes
            // Na largura útil da tela padrão do SIG, sem rolar para os lados e sem a coluna Média (11/12/2026, pedido do Adão; o Total fica).
            naTelaPadrao="unidades"
            comMedia={false}
            editarJornada={venda ? (_, i) => setJornada({ venda, indice: i }) : undefined}
            // A Jornada é da unidade e venda (a mesma em todas as linhas dela): o modal diz isso.
            nomeDoValor={(l) =>
              l.secao === JORNADA
                ? [dados.nome, comVenda ? dados.tabelas.find((x) => x.venda === venda)?.titulo : null, "Jornada de Todas as Linhas", l.rotulo].filter(Boolean).join(" · ")
                : [dados.nome, t.titulo, l.rotulo].join(" · ")
            }
          />
        );
      })}
    </div>
    {jornada && tabelaDaJornada ? <JornadaDialog id={id} dados={dados} tabela={tabelaDaJornada} indice={jornada.indice} onFechar={() => setJornada(null)} /> : null}
    </MarcacaoUnica>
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
  nivel: nivelDeFora,
  onNivel,
  nomeDoValor,
  naTelaPadrao = false,
  comMedia = true,
  antesDoTitulo,
  editarJornada,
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
   * Monta o destaque e a tabela na tela (16/11/2026: a aba Centros de Custo; desde 11/12/2026, com a tabela esmaecida enquanto o grupo
   * escolhido carrega). Sem ele, o destaque fica logo acima da tabela.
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
  /**
   * O nível dos `niveis` vindo de fora (11/12/2026: as tabelas das linhas de uma unidade, todas no mesmo nível) e quem o muda; sem
   * eles, cada tabela guarda o seu.
   */
  nivel?: Nivel;
  onNivel?: (n: Nivel) => void;
  /** O nome do valor no modal de um valor, antes da unidade (11/12/2026: nas unidades, com a linha e a venda); sem ele, o título, o subtítulo e a premissa. */
  nomeDoValor?: (l: LinhaDaPremissa) => string;
  /**
   * As larguras da tela padrão (11/12/2026), com as colunas dos valores mais estreitas (LARGURAS_NA_TELA_PADRAO): `true`, as das contas
   * (a Depreciação e o Extra-Operacional); "unidades", as das tabelas das linhas da Matriz, da Filial e de Serviços; "centros", a do
   * grupo da aba Centros de Custo.
   */
  naTelaPadrao?: boolean | "unidades" | "centros";
  /** A coluna Média depois do Total (sem ela, 11/12/2026: as tabelas das unidades, para caberem na tela padrão). */
  comMedia?: boolean;
  /** Antes do título, no destaque (11/12/2026: a lupa dos grupos da aba Centros de Custo). */
  antesDoTitulo?: React.ReactNode;
  /**
   * A edição da Jornada (28/12/2026, pedido do Adão: o calendário do mês no lugar do modal do valor, só na Jornada): clicar num mês da
   * linha da Jornada chama esta função, e não o modal do valor.
   */
  editarJornada?: (l: LinhaDaPremissa, i: number) => void;
}) {
  const queryClient = useQueryClient();
  const naTela = naTelaPadrao === true ? "contas" : naTelaPadrao || null;
  const LARGURA = naTela ? LARGURAS_NA_TELA_PADRAO[naTela] : LARGURA_PADRAO;
  // O espaço dos lados das colunas depois da descrição (na tela padrão, 8 px) e, nos rótulos dos meses, entre a caixa e o mês.
  const px = naTela ? "px-2" : "px-3";
  const vaoDoMes = naTela ? "gap-1" : "gap-1.5";
  const fundoDoTitulo = titulosFortes ? FUNDO_DE_RESULTADO : "bg-yellow-100";
  // Dentro da barra única (MarcacaoUnica), os meses são os de todas as tabelas e as linhas, as desta guardadas lá.
  const marcacao = useContext(MarcacaoContexto);
  const idNaMarcacao = chave ?? titulo;
  const [linhasProprias, setLinhas] = useState<Set<string>>(new Set());
  const [mesesProprios, setMesesProprios] = useState<Set<number>>(new Set());
  const linhas = marcacao ? marcacao.linhasDe(idNaMarcacao) : linhasProprias;
  const meses = marcacao ? marcacao.meses : mesesProprios;
  const setMeses = marcacao ? marcacao.setMeses : setMesesProprios;
  const [reajuste, setReajuste] = useState(false);
  const [replicandoReferencias, setReplicandoReferencias] = useState(false);
  const [valor, setValor] = useState<{ l: LinhaDaPremissa; i: number } | null>(null);
  // O nível (guardado no navegador, ou o de fora) e as seções que a seta abriu (true) ou recolheu (false) ao contrário dele (o
  // nível escolhido recomeça).
  const [nivelProprio, setNivelProprio] = useState<Nivel>(() => (niveis ? nivelGuardado(niveis.chave) : 3));
  const nivelGeral = nivelDeFora ?? nivelProprio;
  const [alternadas, setAlternadas] = useState<Map<string, boolean>>(new Map());
  const [chaveAtual, setChaveAtual] = useState(chave);
  if (chave !== chaveAtual) {
    setChaveAtual(chave);
    setLinhas(new Set());
    setMesesProprios(new Set());
    setReajuste(false);
    setReplicandoReferencias(false);
    setValor(null);
    setAlternadas(new Map());
  }
  // O nível mudado em outra tabela (o de fora): as setas recomeçam.
  const [nivelAnterior, setNivelAnterior] = useState(nivelGeral);
  if (nivelGeral !== nivelAnterior) {
    setNivelAnterior(nivelGeral);
    setAlternadas(new Map());
  }
  /**
   * Como a seção aparece: "fechada" (só o título), "volumes" (com `unitaria`, abaixo de Unitários: sem os unitários) ou "aberta". Pelo
   * nível — sem `abertaDesde`, em Contas aberta e em Totais e em Atribuições fechada; com ele, fechada abaixo do nível dela; a seção só
   * de unitários, fechada até Unitários —, ou como a seta a deixou: aberta ou fechada.
   */
  const estadoDaSecao = (s: string): "fechada" | "volumes" | "aberta" => {
    if (!niveis) return "aberta";
    const pela = alternadas.get(s);
    if (pela !== undefined) return pela ? "aberta" : "fechada";
    if (nivelGeral < (niveis.abertaDesde?.(s) ?? 3)) return "fechada";
    if (!niveis.unitaria || nivelGeral === 3) return "aberta";
    const daSecao = linhasDaTabela.filter((x) => x.secao === s);
    if (!daSecao.some((x) => niveis.unitaria!(x))) return "aberta";
    return daSecao.some((x) => !niveis.unitaria!(x)) ? "volumes" : "fechada";
  };
  /** A seta: a seção aberta recolhe; a fechada ou só com os volumes abre inteira. */
  const alternar = (s: string) => {
    const abrir = estadoDaSecao(s) !== "aberta";
    setAlternadas((a) => new Map(a).set(s, abrir));
  };
  const escolherNivel = (n: Nivel) => {
    if (onNivel) onNivel(n);
    else setNivelProprio(n);
    if (niveis) guardarNivel(niveis.chave, n);
    setAlternadas(new Map());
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
  // As contas bloqueadas para o usuário (28/12/2026, Configurações / Linhas da DRE) não se marcam nem se editam.
  const premissas = linhasDaTabela.filter((l) => l.tipo === "PREMISSA" && !l.bloqueada);
  // Replicar Referências (13/11/2026, pedido do Adão): a Média de Referência de cada linha marcada nos meses marcados; as
  // linhas sem a média ficam como estão.
  const { marcados, dasReferencias, linhasSemReferencia } = marcacaoDaTabela(linhasDaTabela, mesesDaTabela, linhas, meses);
  const marcarLinhas = (chaves: string[], marcar: boolean) =>
    marcacao
      ? marcacao.marcarLinhas(idNaMarcacao, chaves, marcar)
      : setLinhas((s) => {
          const n = new Set(s);
          for (const c of chaves) if (marcar) n.add(c);
          else n.delete(c);
          return n;
        });
  const todosOsMeses = meses.size === mesesDaTabela.length;
  const erroGravar = gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar.") : null;
  const colunas = (comReferencia ? 3 : 2) + mesesDaTabela.length + (comTotais ? (comMedia ? 2 : 1) : 0);
  // Como a tabela de Indicadores: os rótulos ficam presos logo abaixo do título da tela, numa tabela própria que acompanha
  // a rolagem lateral do corpo, e a barra de rolagem fica no pé da janela.
  const topo = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const total = LARGURA.premissa + LARGURA.und + (comReferencia ? LARGURA.referencia : 0) + LARGURA.mes * mesesDaTabela.length + (comTotais ? LARGURA.total + (comMedia ? LARGURA.media : 0) : 0);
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
          {comMedia ? <col style={{ width: LARGURA.media }} /> : null}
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
    // A seção só com os volumes (11/12/2026: com `unitaria`, abaixo de Unitários) esconde os unitários.
    const estado = estadoDaSecao(l.secao);
    const grupoVisivel = secaoVisivel && estado !== "fechada" && !soTitulo;
    const linhaVisivel = grupoVisivel && !(estado === "volumes" && !!niveis?.unitaria?.(l));
    if (l.secao !== secao) {
      secao = l.secao;
      grupo = null;
      const s = secao;
      const daSecao = premissas.filter((p) => p.secao === s).map((p) => p.chave);
      const marcadas = daSecao.filter((c) => linhas.has(c)).length;
      // A seta da seção (sem ela, o lugar dela, na seção que é só o título).
      const seta = niveis ? <Agrupador grupo={!soTitulo} fechado={estadoDaSecao(s) !== "aberta"} onAlternar={() => alternar(s)} /> : null;
      const nome = (
        <span className="inline-flex items-center gap-2">
          {/* Sem premissas, o lugar da caixa (11/12/2026), para os nomes ficarem alinhados. */}
          {editavel ? daSecao.length ? <Caixa marcada={marcadas === daSecao.length} alguns={marcadas > 0} rotulo={`Marcar ${s}`} onMudar={(m) => marcarLinhas(daSecao, m)} /> : <span className="size-3.5 shrink-0" aria-hidden /> : null}
          {seta}
          {s}
        </span>
      );
      // Os valores na linha do título (o total da seção, como os totais e as atribuições da DRE).
      const sub = niveis?.titulo?.(s) ?? null;
      if (!secaoVisivel) {
        // A seção de nível ATRIBUICAO, em Totais.
      } else if (sub) {
        const celula = `${px} py-2 text-right text-sm font-bold whitespace-nowrap text-gray-900`;
        corpo.push(
          <tr key={`s-${s}`} className={`border-y border-gray-300 ${fundoDoTitulo}`}>
            <td className={`sticky left-0 z-10 ${fundoDoTitulo} py-2 pr-3 pl-3 text-sm font-bold tracking-wide text-gray-900 uppercase`}>{nome}</td>
            <td className={`${px} py-2 text-xs whitespace-nowrap text-gray-600`}>{sub.und}</td>
            {comReferencia ? <td className={`${celula} border-r border-gray-300`}>{formatar(sub.referencia, sub)}</td> : null}
            {sub.valores.map((v, i) => (
              <td key={i} className={celula}>
                {formatar(v, sub)}
              </td>
            ))}
            {comTotais ? <CelulasDoTotal l={{ ...sub, negrito: true }} fundo={fundoDoTitulo} px={px} comMedia={comMedia} /> : null}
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
      // Os valores do subtotal (11/12/2026: os subgrupos dos custos das unidades), em negrito no cinza do subtítulo.
      const subDoGrupo = niveis?.tituloDoGrupo?.(s, g) ?? null;
      const celulaDoGrupo = `${px} py-1.5 text-right text-sm font-bold whitespace-nowrap text-gray-900`;
      if (grupoVisivel) {
        corpo.push(
          <tr key={`g-${secao}-${g}`} className="border-t border-gray-200 bg-gray-50">
            <td className="sticky left-0 z-10 bg-gray-50 py-1.5 pr-3 pl-4 text-sm font-bold text-gray-900">
              <span className="inline-flex items-center gap-2">
                {editavel ? doGrupo.length ? <Caixa marcada={marcadas === doGrupo.length} alguns={marcadas > 0} rotulo={`Marcar ${g}`} onMudar={(m) => marcarLinhas(doGrupo, m)} /> : <span className="size-3.5 shrink-0" aria-hidden /> : null}
                {g}
              </span>
            </td>
            {subDoGrupo ? (
              <>
                <td className={`${px} py-1.5 text-xs whitespace-nowrap text-gray-600`}>{subDoGrupo.und}</td>
                {comReferencia ? <td className={`${celulaDoGrupo} border-r border-gray-300`}>{formatar(subDoGrupo.referencia, subDoGrupo)}</td> : null}
                {subDoGrupo.valores.map((v, i) => (
                  <td key={i} className={celulaDoGrupo}>
                    {formatar(v, subDoGrupo)}
                  </td>
                ))}
                {comTotais ? <CelulasDoTotal l={{ ...subDoGrupo, negrito: true }} fundo="bg-gray-50" px={px} comMedia={comMedia} /> : null}
              </>
            ) : (
              <td colSpan={colunas - 1} />
            )}
          </tr>,
        );
      }
    }
    if (!linhaVisivel) continue;
    const ePremissa = l.tipo === "PREMISSA";
    const marcada = linhas.has(l.chave);
    corpo.push(
      // As linhas calculadas pelo SIG (27/11/2026, pedido do Adão) no amarelo claro dos totais das DREs: não se digitam nem se importam.
      <tr key={l.chave} className={`border-t border-gray-100 ${ePremissa ? "" : FUNDO_CALCULADO}`}>
        <td className={`sticky left-0 z-10 ${ePremissa ? "bg-white" : FUNDO_CALCULADO} py-1.5 pr-3 text-sm ${l.grupo ? "pl-9" : "pl-4"} ${ePremissa ? "text-gray-900" : "text-gray-600"} ${negrito(l) ? "font-bold" : ""}`}>
          <span className="inline-flex items-center gap-2">
            {editavel && ePremissa && !l.bloqueada ? <Caixa marcada={marcada} rotulo={`Marcar ${l.rotulo}`} onMudar={(m) => marcarLinhas([l.chave], m)} /> : editavel ? <span className="size-3.5 shrink-0" aria-hidden /> : null}
            {l.rotulo}
            {/* A conta bloqueada (28/12/2026, Configurações / Linhas da DRE): o cadeado, com o porquê na dica. */}
            {l.bloqueada ? (
              <span
                data-tour="conta-bloqueada"
                title="Conta bloqueada nas Configurações (aba Linhas da DRE): só quem criou o cenário ou o Administrador a edita."
                className="inline-flex shrink-0 text-gray-500"
              >
                <Lock className="size-3.5" aria-label="Conta bloqueada" />
              </span>
            ) : null}
            {acaoDaLinha ? acaoDaLinha(l) : null}
          </span>
        </td>
        <td className={`${px} py-1.5 text-xs whitespace-nowrap text-gray-500`}>{l.und}</td>
        {comReferencia ? <td className={`border-r border-gray-300 ${ePremissa ? "bg-gray-50" : FUNDO_CALCULADO} ${px} py-1.5 text-right text-sm whitespace-nowrap text-gray-700`}>{formatar(l.referencia, l)}</td> : null}
        {l.valores.map((v, i) => {
          const contornado = ePremissa && marcada && meses.has(i);
          // O mês sem valor gravado fica em branco (15/10/2026); o padrão diferente de zero (os dias úteis), em cinza.
          const texto = ePremissa && !l.gravados[i] && !v ? "" : formatar(v, l);
          const classe = `${px} py-1.5 text-right text-sm whitespace-nowrap ${contornado ? "outline outline-1 -outline-offset-1 outline-gray-900" : ""} ${
            ePremissa ? (l.gravados[i] ? "text-gray-900" : "text-gray-400") : negrito(l) ? "font-bold text-gray-900" : "text-gray-600"
          }`;
          const naJornada = !!editarJornada && l.secao === "JORNADA";
          return editavel && ePremissa && !l.bloqueada ? (
            <td
              key={i}
              className={`${classe} cursor-pointer hover:bg-gray-100`}
              data-tour={naJornada ? "jornada-editavel" : "valor-editavel"}
              title={naJornada ? "Abrir o calendário do mês" : l.gravados[i] ? "Editar o valor" : texto ? "Valor padrão; clique para editar" : "Em branco; clique para editar"}
              onClick={() => (naJornada ? editarJornada(l, i) : setValor({ l, i }))}
            >
              {texto}
            </td>
          ) : (
            <td key={i} className={classe}>
              {texto}
            </td>
          );
        })}
        {comTotais ? <CelulasDoTotal l={l} fundo={ePremissa ? undefined : FUNDO_CALCULADO} px={px} comMedia={comMedia} /> : null}
      </tr>,
    );
  }

  // O nome da tabela no rótulo da primeira coluna (18/12/2026, pedido do Adão: "Montagem" no lugar de "Premissas"), com a lupa dos grupos
  // antes dele (a aba Centros de Custo) e o subtítulo embaixo, menor (o rótulo antigo, como "Conta", fica na dica).
  const rotuloComNome = tituloNoDestaque ? (
    <span className="flex min-w-0 items-center gap-2" title={cabecalho !== "PREMISSAS" ? `${titulo} (${cabecalho.toLowerCase()})` : undefined}>
      {antesDoTitulo ? <span className="shrink-0 normal-case">{antesDoTitulo}</span> : null}
      <span className="min-w-0">
        <span className={`block uppercase ${typeof subtitulo === "string" ? "cursor-help" : ""}`} data-balao={typeof subtitulo === "string" ? subtitulo : undefined}>
          {titulo}
        </span>
        {subtitulo && typeof subtitulo !== "string" ? <span className="block text-[11px] font-normal text-gray-700 normal-case">{subtitulo}</span> : null}
      </span>
    </span>
  ) : null;
  const tituloESubtitulo = (
    <div className="min-w-0">
      <h2
        className={`text-base font-bold tracking-wide text-gray-900 uppercase ${typeof subtitulo === "string" ? "cursor-help" : ""}`}
        data-balao={typeof subtitulo === "string" ? subtitulo : undefined}
      >
        {titulo}
      </h2>
      {subtitulo && typeof subtitulo !== "string" ? <p className="text-xs text-gray-600">{subtitulo}</p> : null}
    </div>
  );
  // Com `antesDoTitulo` (11/12/2026: a lupa dos grupos da aba Centros de Custo), ele vem antes do título, na mesma linha.
  const cabecalhoDaTabela = antesDoTitulo ? (
    <div className="flex min-w-0 items-center gap-3">
      <div className="shrink-0">{antesDoTitulo}</div>
      {tituloESubtitulo}
    </div>
  ) : (
    tituloESubtitulo
  );
  // A barra da marcação (18/12/2026, pedido do Adão: no modelo do menu da edição dos slides; antes, um card de destaque com o nome da
  // tabela e os botões com nome): os valores marcados, Marcar Todos os Meses e Limpar Seleção e, depois, Reajustar Marcados e, nas
  // tabelas com a Média de Referência, Replicar Referências. Só na edição; o nome da tabela vai para o rótulo da primeira coluna. Na
  // barra única (MarcacaoUnica), a barra é a de todas as tabelas: fica acima da primeira e flutua sobre esta.
  const destaque = !editavel ? null : marcacao ? marcacao.barra : (
    <BarraDaMarcacao
      texto={
        <>
          <span className="font-bold text-gray-900">{marcados.length}</span> {plural(marcados.length, "valor marcado", "valores marcados")} · {linhas.size} {plural(linhas.size, ...item)} × {meses.size} {plural(meses.size, "mês", "meses")}
        </>
      }
      todosOsMeses={todosOsMeses}
      onMeses={() => setMesesProprios(todosOsMeses ? new Set() : new Set(mesesDaTabela.map((_, i) => i)))}
      temMarcacao={linhas.size > 0 || meses.size > 0}
      onLimpar={() => {
        setLinhas(new Set());
        setMesesProprios(new Set());
      }}
      grupos={[
        [
          { icone: Percent, nome: "Reajustar Marcados", dica: "um reajuste percentual ou absoluto em todos os valores marcados", desabilitado: marcados.length === 0, onClicar: () => setReajuste(true) },
          ...(comReferencia
            ? [{ icone: Copy, nome: "Replicar Referências", dica: "a Média de Referência de cada linha marcada nos meses marcados", desabilitado: dasReferencias.length === 0, onClicar: () => setReplicandoReferencias(true) }]
            : []),
        ],
      ]}
    />
  );
  const { refOriginal, refArea, refFlutuante, flutuar, rotulos } = useDestaqueFlutuante(!!destaque, marcacao ? marcacao.original : undefined);
  const noLugar = destaque && !marcacao ? <div ref={refOriginal}>{destaque}</div> : null;
  const tabela = (
    <div ref={refArea}>
      {destaque ? <DestaqueFlutuante refFlutuante={refFlutuante} flutuar={flutuar} rotulos={rotulos} centralizada>{destaque}</DestaqueFlutuante> : null}
      {/* Na tela padrão (11/12/2026), as larguras arrastadas pelo usuário ficam guardadas à parte (LargurasDasColunas): as do
          Extra-Operacional, com os mesmos rótulos, não alargam a Depreciação. */}
      <div className="rounded-sm border border-gray-200 bg-white" data-tour="tabela-premissas" data-larguras={naTela ? "tela-padrao" : undefined}>
        <div ref={topo} data-topo-da-tabela className="sticky top-[var(--topo-tabela,0px)] z-30 overflow-hidden">
        <table className="tabela-sig table-fixed border-collapse [--topo-tabela:0px]" style={{ width: total, minWidth: "100%" }}>
          {colgroup}
          <thead>
            <tr className="border-b border-gray-300">
              {/* !z-20: a regra .tabela-sig th (z-index 1) venceria o z-20, e os meses passariam por cima do rótulo fixo ao correr a tabela. */}
              <th className={`sticky left-0 !z-20 py-2 text-left text-xs font-bold ${niveis ? "px-3" : "px-4"}`}>
                {/* O botão dos níveis (24/11/2026), antes do rótulo, como na DRE de Resultados. */}
                {niveis || rotuloComNome ? (
                  <span className="flex items-center gap-2">
                    {niveis ? <SeletorNivel nivel={nivelGeral} onEscolher={escolherNivel} nome="Níveis das Premissas" legenda="Mostrar as premissas até" opcoes={niveis.opcoes} /> : null}
                    {rotuloComNome ?? cabecalho}
                  </span>
                ) : (
                  cabecalho
                )}
              </th>
              <th className={`${px} py-2 text-left text-xs font-bold`}>Und.</th>
              {comReferencia ? (
                <th
                  data-tour="media-de-referencia"
                  className={`border-r border-gray-300 ${px} py-2 text-right text-xs font-bold whitespace-nowrap`}
                  title="A média do realizado no período de referência do cenário: o ponto de partida para preencher os meses."
                >
                  Média de Ref.
                </th>
              ) : null}
              {mesesDaTabela.map((m, i) => (
                <th key={m.mes} className={`${px} py-2 text-right text-xs font-bold whitespace-nowrap`}>
                  <span className={`inline-flex items-center ${vaoDoMes}`}>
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
                    className={`border-l border-gray-300 ${px} py-2 text-right text-xs font-bold whitespace-nowrap`}
                    title="A soma dos doze meses; nos colaboradores, a média do ano; nas taxas e nos percentuais, a média dos meses com valor"
                  >
                    Total
                  </th>
                  {comMedia ? (
                    <th className={`${px} py-2 text-right text-xs font-bold whitespace-nowrap`} title="O Total ÷ os doze meses; nas taxas e nos percentuais, a média dos meses com valor">
                      Média
                    </th>
                  ) : null}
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
          conta={(nomeDoValor ? nomeDoValor(valor.l) : [titulo, valor.l.grupo, valor.l.rotulo].filter(Boolean).join(" · ")) + ` (${valor.l.und})`}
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
