"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BuscaNaLista } from "@/components/shared/BuscaNaLista";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import { iniciaisMaiusculas } from "@/lib/texto";
import { siglaNaTela } from "@/lib/siglaNaTela";

import { fatorDaEscalaDa } from "@/app/resultados-empresariais/services/relatoriosService";

import {
  edicaoService,
  mensagemDeErro,
  sugestoesDoErro,
  textoDoEfeito,
  type Campo,
  type DefinicaoCadastro,
  type Efeito,
  type Registro,
  type Sugestao,
  type TesteDaFormula,
  type ValoresDaMetodologia,
} from "../services/edicaoService";
import { EditorFormula, formatarValorDoItem } from "./EditorFormula";
import { EditorMetodologia } from "./EditorMetodologia";
import { CHAVE_DOS_NOMES_DAS_UNIDADES } from "@/hooks/useNomesDasUnidades";

/** Os cadastros dos indicadores, um por tipo (Cadastros Gerais / Analítico): a Metodologia testável e o nome trocado com confirmação. */
const ehDosIndicadores = (entidade: string) => entidade.startsWith("indicadores-");

/** O valor do indicador no teste: em %, 0,00%; nos demais, #.##0,00 na escala da unidade (R$ M, R$ K), com ela. */
function formatarDoIndicador(v: number | null, unidade?: string) {
  if (v === null) return "—";
  if (unidade === "%") return formatarValorDoItem(v, true);
  return `${formatarValorDoItem(v * fatorDaEscalaDa(unidade ?? ""), false)}${unidade ? ` ${unidade}` : ""}`;
}

/**
 * `sugeridos` (15/12/2026, o Consultar RM dos Centros de Custo e das Contas de Resultado): valores de fora (os do TOTVS RM) que o
 * formulário abre no lugar dos gravados, destacados para conferir e gravar; `origemDosSugeridos` diz de onde vêm.
 */
type Props = {
  entidade: string;
  id: string | null;
  onFechar: () => void;
  sugeridos?: Record<string, unknown>;
  origemDosSugeridos?: string;
};

/** O valor de um campo como a tela o mostra, para dizer o que estava gravado: Sim/Não, o rótulo da opção ou o texto. */
function textoDoValor(c: Campo, v: unknown) {
  if (c.tipo === "booleano") return v === false ? "Não" : "Sim";
  if (v === null || v === undefined || v === "") return "—";
  if (c.tipo === "opcao") return c.opcoes?.find((o) => o.valor === v)?.rotulo ?? String(v);
  return String(v);
}

/** "A, B e C". */
const emLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));

const classeSelect = "h-9 w-full rounded-sm border border-gray-300 bg-white px-3 text-sm";

/** O valor do campo como a tela o edita. */
const paraTela = (c: Campo, v: unknown) => {
  if (c.tipo === "booleano") return v !== false;
  if (c.tipo === "multipla") return Array.isArray(v) ? v.map(String) : [];
  if (v === null || v === undefined) return "";
  // O decimal com vírgula, sem o resíduo de ponto flutuante da planilha (1298,1919999999998).
  if (c.tipo === "decimal" && c.moeda) return Number(v).toFixed(2).replace(".", ",");
  return c.tipo === "decimal" ? String(Number(Number(v).toFixed(6))).replace(".", ",") : String(v);
};

/** O número de um campo decimal como se digita ("5.200,50", "5200,5", "5200", "R$ 5.200"); vazio ou inválido: nulo. */
function numeroDoCampo(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = String(v ?? "").replace(/R\$/gi, "").replace(/\s/g, "");
  if (!t) return null;
  const n = Number(t.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : null;
}
/**
 * O valor de um derivado com `soma` (16/11/2026: o Salário Total do Lançamento Inicial): a soma dos campos dele como estão no
 * formulário, em duas casas; vazio sem nenhum valor.
 */
function valorDaSoma(c: Campo, valores: Record<string, unknown>) {
  const ns = (c.soma ?? []).map((nome) => numeroDoCampo(valores[nome])).filter((n): n is number => n !== null);
  return ns.length ? ns.reduce((a, b) => a + b, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
}

/**
 * As opções do campo: as do valor escolhido no campo que o filtra, quando há um (11/10/2026); sem o próprio registro, no campo
 * `semOProprio`, e sem as `soSeEscolhida` que não são a escolhida nem a gravada (07/12/2026: o Superior Imediato dos Cargos).
 */
const opcoesVisiveis = (c: Campo, valores: Record<string, unknown>, registro?: Registro | null) =>
  (c.opcoes ?? []).filter(
    (o) =>
      (!c.filtradoPor || !o.grupos || o.grupos.includes(String(valores[c.filtradoPor] ?? ""))) &&
      !(c.semOProprio && registro && o.valor === registro.id) &&
      !(o.soSeEscolhida && o.valor !== valores[c.nome] && o.valor !== registro?.[c.nome]),
  );

/** Um bloco do formulário: um campo; os campos de uma `mesmaLinha`, lado a lado; ou uma matriz, com as linhas e as colunas. */
type Bloco =
  | { tipo: "campo"; chave: string; campo: Campo }
  | { tipo: "linha"; chave: string; campos: Campo[] }
  | { tipo: "matriz"; chave: string; titulo: string; colunas: string[]; linhas: Array<{ titulo: string; campos: Campo[] }> };

/** Os campos em blocos (07/12/2026): os seguidos de uma mesma linha ou de uma mesma matriz ficam juntos. */
function blocosDoFormulario(campos: Campo[]): Bloco[] {
  const blocos: Bloco[] = [];
  for (const c of campos) {
    const ultimo = blocos[blocos.length - 1];
    if (c.matriz) {
      const m = c.matriz;
      const bloco = ultimo?.tipo === "matriz" && ultimo.titulo === m.grupo ? ultimo : null;
      if (!bloco) {
        blocos.push({ tipo: "matriz", chave: `matriz:${m.grupo}`, titulo: m.grupo, colunas: [m.coluna], linhas: [{ titulo: m.linha, campos: [c] }] });
        continue;
      }
      if (!bloco.colunas.includes(m.coluna)) bloco.colunas.push(m.coluna);
      const linha = bloco.linhas.find((l) => l.titulo === m.linha);
      if (linha) linha.campos.push(c);
      else bloco.linhas.push({ titulo: m.linha, campos: [c] });
    } else if (c.mesmaLinha) {
      if (ultimo?.tipo === "linha" && ultimo.chave === `linha:${c.mesmaLinha}`) ultimo.campos.push(c);
      else blocos.push({ tipo: "linha", chave: `linha:${c.mesmaLinha}`, campos: [c] });
    } else blocos.push({ tipo: "campo", chave: c.nome, campo: c });
  }
  return blocos;
}

/** O marcador do início dos parágrafos (07/12/2026: as Principais Atribuições e as Competências Comportamentais dos Cargos). */
const MARCADOR = "▪";
/** O começo de uma linha colada que vira o marcador: os espaços e um "•", "▪" ou "■", ou um "-" ou "*" seguido de espaço. */
const INICIO_COM_MARCADOR = /^[ \t]*(?:[•▪■][ \t]*|[-*][ \t]+)?/;

/**
 * O texto com o marcador no início de cada parágrafo (07/12/2026, pedido do Adão): o primeiro caractere digitado no campo vazio
 * entra com o marcador; o Enter abre o parágrafo seguinte com ele, e o Shift+Enter quebra a linha sem ele; o texto colado ganha
 * o marcador em cada linha (um "•", "-" ou "*" do começo vira o marcador). Apagar o marcador de um parágrafo vale.
 */
function TextoComMarcadores({ id, valor, onMuda, travado, linhas }: { id: string; valor: string; onMuda: (v: string) => void; travado: boolean; linhas: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // A posição do cursor depois da troca do texto feita aqui (o React o levaria para o fim).
  const cursor = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (cursor.current !== null && ref.current) {
      ref.current.setSelectionRange(cursor.current, cursor.current);
      cursor.current = null;
    }
  }, [valor]);
  const inserir = (el: HTMLTextAreaElement, texto: string) => {
    const [a, b] = [el.selectionStart, el.selectionEnd];
    cursor.current = a + texto.length;
    onMuda(el.value.slice(0, a) + texto + el.value.slice(b));
  };
  return (
    <textarea
      ref={ref}
      id={id}
      value={valor}
      disabled={travado}
      rows={linhas}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
        e.preventDefault();
        inserir(e.currentTarget, e.currentTarget.value.trim() ? `\n${MARCADOR} ` : `${MARCADOR} `);
      }}
      onPaste={(e) => {
        e.preventDefault();
        const el = e.currentTarget;
        const antes = el.value.slice(0, el.selectionStart);
        // A primeira linha colada no começo de uma linha vazia ganha o marcador; no meio do texto (ou depois do marcador), continua.
        const noComeco = antes.slice(antes.lastIndexOf("\n") + 1) === "";
        const coladas = e.clipboardData
          .getData("text/plain")
          .replace(/\r\n?/g, "\n")
          .split("\n")
          .map((l, i) => {
            if (i === 0 && !noComeco) return l;
            const t = l.replace(INICIO_COM_MARCADOR, "").trimEnd();
            return t ? `${MARCADOR} ${t}` : "";
          });
        inserir(el, coladas.join("\n"));
      }}
      onChange={(e) => {
        const v = e.target.value;
        // O primeiro caractere no campo vazio: com o marcador antes.
        if (!valor.trim() && v.trim() && !v.trimStart().startsWith(MARCADOR)) {
          cursor.current = (e.target.selectionStart ?? v.length) + MARCADOR.length + 1;
          onMuda(`${MARCADOR} ${v.trimStart()}`);
          return;
        }
        onMuda(v);
      }}
      className="w-full rounded-sm border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 disabled:bg-gray-50"
    />
  );
}

function CampoForm({
  c,
  valor,
  onMuda,
  editando,
  comMovimento,
  opcoes,
  semFiltro,
  valoresDaMetodologia,
  rotulo,
  rotuloClasse,
}: {
  c: Campo;
  valor: unknown;
  onMuda: (v: unknown) => void;
  editando: boolean;
  comMovimento: boolean;
  /** As opções a mostrar (já filtradas). */
  opcoes: Campo["opcoes"];
  /** O rótulo do campo que filtra a lista, ainda sem valor. */
  semFiltro?: string;
  /** Os valores acumulados dos itens da Metodologia (11/11/2026). */
  valoresDaMetodologia?: ValoresDaMetodologia;
  /** O rótulo no lugar do do campo e a classe dele (07/12/2026: na Matriz, o nível, escondido na tela larga). */
  rotulo?: string;
  rotuloClasse?: string;
}) {
  // Travado: calculado, só na criação, ou campo-chave de um registro com movimentos (11/10/2026).
  const travado = c.derivado || (editando && c.somenteNaCriacao) || comMovimento;
  const id = `campo-${c.nome}`;
  if (c.tipo === "booleano") {
    return (
      // Na altura de um campo (h-9) e encostada embaixo da célula: ao lado de uma lista ou de um campo com rótulo, a caixa
      // fica na meia altura dele (20/10/2026).
      <label className="flex h-9 items-center gap-2 text-sm text-gray-900">
        <input type="checkbox" checked={valor === true} disabled={travado} onChange={(e) => onMuda(e.target.checked)} className="size-4 accent-black" />
        {/* A explicação do campo no balão do nome (28/12/2026, as descrições em balões). */}
        {c.ajuda ? (
          <span data-balao={c.ajuda} className="cursor-help">
            {iniciaisMaiusculas(c.rotulo)}
          </span>
        ) : (
          iniciaisMaiusculas(c.rotulo)
        )}
      </label>
    );
  }
  return (
    <div className="space-y-1.5">
      {/* A ajuda do campo no balão do nome (28/12/2026, as descrições em balões). */}
      <Label htmlFor={id} className={rotuloClasse} descricao={c.ajuda}>
        {rotulo ?? c.rotulo}
        {c.obrigatorio && !travado ? <span className="text-red-700"> *</span> : null}
      </Label>
      {c.tipo === "formula" ? (
        <EditorFormula id={id} valor={String(valor ?? "")} onMuda={onMuda} opcoes={c.opcoes ?? []} travado={travado} valores={valoresDaMetodologia} />
      ) : c.tipo === "metodologia" ? (
        // A Metodologia da Estrutura da DRE (21/12/2026, base teste 3600): as linhas somadas ou subtraídas, pelo nome.
        <EditorMetodologia id={id} valor={String(valor ?? "")} onMuda={onMuda} opcoes={c.opcoes ?? []} travado={travado} />
      ) : c.tipo === "opcao" && c.busca && !travado ? (
        // A lista com busca (13/11/2026): digitar filtra pelos termos, sem acento e em qualquer ordem.
        <BuscaNaLista
          id={id}
          opcoes={(opcoes ?? []).map((o) => ({ id: o.valor, codigo: "", nome: o.rotulo }))}
          valor={(() => {
            const o = opcoes?.find((x) => x.valor === valor);
            return o ? { id: o.valor, codigo: "", nome: o.rotulo } : null;
          })()}
          onEscolher={(o) => onMuda(o?.id ?? "")}
          placeholder={`Digite para buscar: ${c.rotulo.toLowerCase()}`}
        />
      ) : c.tipo === "opcao" && !travado ? (
        // Com a ajuda ao lado (21/10/2026), a lista na metade da linha; a explicação fica no balão do nome.
        <div className={c.ajudaAoLado ? "grid items-center gap-x-4 gap-y-1.5 sm:grid-cols-2" : undefined}>
          <select id={id} value={String(valor ?? "")} onChange={(e) => onMuda(e.target.value)} className={classeSelect}>
            <option value="">{semFiltro ? `Escolha antes: ${semFiltro}` : c.obrigatorio ? "Escolha…" : "—"}</option>
            {opcoes?.some((o) => o.secao)
              ? // As opções agrupadas pela seção (18/12/2026: as linhas dos Produtos, pela unidade), na ordem em que vêm.
                [...new Set(opcoes.map((o) => o.secao ?? ""))].map((secao) => (
                  <optgroup key={secao} label={secao || "Outras"}>
                    {opcoes
                      .filter((o) => (o.secao ?? "") === secao)
                      .map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </option>
                      ))}
                  </optgroup>
                ))
              : opcoes?.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
          </select>
        </div>
      ) : c.tipo === "multipla" ? (
        <div className="flex flex-wrap gap-3">
          {c.opcoes?.map((o) => {
            const lista = (valor as string[]) ?? [];
            return (
              <label key={o.valor} className="flex items-center gap-1.5 text-sm text-gray-700">
                <input
                  type="checkbox"
                  disabled={travado}
                  checked={lista.includes(o.valor)}
                  onChange={(e) => onMuda(e.target.checked ? [...lista, o.valor] : lista.filter((x) => x !== o.valor))}
                  className="size-4 accent-black"
                />
                {o.rotulo}
              </label>
            );
          })}
        </div>
      ) : c.tipo === "texto" && c.multilinha && c.marcadores ? (
        <TextoComMarcadores id={id} valor={String(valor ?? "")} onMuda={onMuda} travado={travado} linhas={c.linhas ?? 4} />
      ) : c.tipo === "texto" && c.multilinha ? (
        // O texto longo (06/11/2026: as Atividades dos cargos); com `linhas`, o médio (07/12/2026: 2 linhas na Matriz dos Cargos).
        <textarea
          id={id}
          value={String(valor ?? "")}
          disabled={travado}
          rows={c.linhas ?? 4}
          onChange={(e) => onMuda(e.target.value)}
          className="w-full rounded-sm border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 disabled:bg-gray-50"
        />
      ) : (
        <Input
          id={id}
          // O calculado com a sigla de um grupo da DRE (a Sigla do Departamento dos centros) como a tela a chama (03/12/2026: CP).
          value={c.tipo === "opcao" ? (c.opcoes?.find((o) => o.valor === valor)?.rotulo ?? String(valor ?? "")) : c.siglaDaDRE && c.derivado ? siglaNaTela(String(valor ?? "")) : String(valor ?? "")}
          disabled={travado}
          type={c.tipo === "data" ? "date" : "text"}
          inputMode={c.tipo === "inteiro" || c.tipo === "decimal" ? "decimal" : undefined}
          onChange={(e) => onMuda(e.target.value)}
          className="rounded-sm"
        />
      )}
    </div>
  );
}

function Formulario({
  def,
  registro,
  entidade,
  onFechar,
  sugeridos,
  origemDosSugeridos,
}: {
  def: DefinicaoCadastro;
  registro: Registro | null;
  entidade: string;
  onFechar: () => void;
  sugeridos?: Record<string, unknown>;
  origemDosSugeridos?: string;
}) {
  const queryClient = useQueryClient();
  const sugerido = (nome: string) => !!sugeridos && Object.hasOwn(sugeridos, nome);
  const gravadoOuPadrao = (c: Campo) => (registro ? registro[c.nome] : (c.padrao ?? (c.tipo === "booleano" ? true : undefined)));
  const [valores, setValores] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(def.campos.map((c) => [c.nome, paraTela(c, sugerido(c.nome) ? sugeridos![c.nome] : gravadoOuPadrao(c))])),
  );
  // Os campos que os sugeridos mudam (15/12/2026, o Consultar RM): o destaque e o valor que estava gravado (no Novo, nenhum).
  const [destacados] = useState(
    () =>
      new Map(
        def.campos
          .filter((c) => sugerido(c.nome) && JSON.stringify(paraTela(c, sugeridos![c.nome])) !== JSON.stringify(paraTela(c, gravadoOuPadrao(c))))
          .map((c) => [c.nome, registro ? textoDoValor(c, registro[c.nome]) : null]),
      ),
  );
  const [confirmaExclusao, setConfirmaExclusao] = useState(false);
  // A troca do nome de um indicador ou de um card (19/11/2026): confirmada antes, com o que ela atualiza.
  const [confirmaNome, setConfirmaNome] = useState(false);
  const camposDaTroca = ehDosIndicadores(entidade) ? ["nome"] : [];
  const trocaONome = !!registro && camposDaTroca.some((c) => String(valores[c] ?? "").trim().replace(/\s+/g, " ") !== String(registro[c] ?? ""));
  // A gravação recusada com as correções possíveis (24/10/2026: a conta que nenhuma aba de resultado lê).
  const [recusa, setRecusa] = useState<{ mensagem: string; sugestoes: Sugestao[] } | null>(null);
  const travas = registro?.__travas;
  // A Metodologia testável (11/11/2026): os valores dos itens ao lado de cada um e o Testar, com o resultado até mudar o formulário.
  const comTeste = ehDosIndicadores(entidade);
  const valoresDaMetodologia = useQuery({
    queryKey: ["edicao", entidade, "valores-da-metodologia"],
    queryFn: () => edicaoService.valoresDaMetodologia(entidade),
    enabled: comTeste,
    staleTime: 5 * 60_000,
  });
  const [teste, setTeste] = useState<TesteDaFormula | null>(null);
  const testar = useMutation({
    mutationFn: () => edicaoService.testar(entidade, valores, registro?.id ?? null),
    onSuccess: setTeste,
    onError: (e) => {
      setTeste(null);
      toast.error(mensagemDeErro(e, "Não foi possível testar."));
    },
  });
  const aplicar = (s: Sugestao) => {
    setValores((x) => {
      const novo = { ...x };
      for (const [nome, v] of Object.entries(s.valores)) {
        const c = def.campos.find((y) => y.nome === nome);
        if (c) novo[nome] = paraTela(c, v);
      }
      return novo;
    });
    setRecusa(null);
  };
  const concluir = (msg: string, efeito?: Efeito) => {
    const extra = efeito ? textoDoEfeito(efeito) : "";
    toast.success(`${msg}${extra ? ` ${extra}` : ""}`);
    atualizarCompetencia(queryClient);
    // O nome de uma unidade (25/11/2026: muda a qualquer momento) já nas abas e nos títulos das telas.
    if (entidade === "unidades") void queryClient.invalidateQueries({ queryKey: CHAVE_DOS_NOMES_DAS_UNIDADES });
    onFechar();
  };
  // `comoRevisao` (07/12/2026: o Gravar como Revisão dos Cargos): o servidor soma um à revisão e grava o dia.
  const salvar = useMutation({
    mutationFn: (comoRevisao: boolean) => {
      const enviar = Object.fromEntries(
        def.campos.filter((c) => !c.derivado && c.noFormulario !== false && !registro?.__travas?.campos.includes(c.nome)).map((c) => [c.nome, valores[c.nome]]),
      );
      if (comoRevisao) enviar.__comoRevisao = true;
      return registro ? edicaoService.atualizar(entidade, registro.id, enviar) : edicaoService.criar(entidade, enviar);
    },
    onSuccess: (r, comoRevisao) =>
      concluir(comoRevisao ? `${def.titulo} gravado como Revisão ${String(r.registro.revisao ?? "")}.` : registro ? `${def.titulo} atualizado.` : `${def.titulo} criado.`, r),
    onError: (e) => {
      setConfirmaNome(false);
      const sugestoes = sugestoesDoErro(e);
      if (sugestoes.length) setRecusa({ mensagem: mensagemDeErro(e, "Não foi possível gravar."), sugestoes });
      else toast.error(mensagemDeErro(e, "Não foi possível gravar."));
    },
  });
  const campoSemDestaque = (c: Campo, extra?: { rotulo?: string; rotuloClasse?: string }) => (
    <CampoForm
      c={c}
      valor={c.soma ? valorDaSoma(c, valores) : valores[c.nome]}
      editando={!!registro}
      comMovimento={!!travas?.campos.includes(c.nome)}
      opcoes={opcoesVisiveis(c, valores, registro)}
      semFiltro={c.filtradoPor && !valores[c.filtradoPor] ? def.campos.find((x) => x.nome === c.filtradoPor)?.rotulo : undefined}
      valoresDaMetodologia={valoresDaMetodologia.data}
      rotulo={extra?.rotulo}
      rotuloClasse={extra?.rotuloClasse}
      onMuda={(v) => {
        setRecusa(null);
        setTeste(null);
        setValores((x) => {
          const novo = { ...x, [c.nome]: v };
          // A lista que depende deste campo perde a escolha que não é mais dele; fica a equivalente, quando a
          // opção tem chave e o novo filtro tem uma de mesma chave (a linha da DRE ao trocar o departamento).
          for (const d of def.campos.filter((y) => y.filtradoPor === c.nome)) {
            if (!novo[d.nome] || opcoesVisiveis(d, novo, registro).some((o) => o.valor === novo[d.nome])) continue;
            const chave = d.opcoes?.find((o) => o.valor === novo[d.nome])?.chave;
            novo[d.nome] = (chave && opcoesVisiveis(d, novo, registro).find((o) => o.chave === chave)?.valor) || "";
          }
          return novo;
        });
      }}
    />
  );
  /** Um campo do formulário; `rotulo`: o rótulo no lugar do do campo (na Matriz, o nível). O que vem de fora, destacado. */
  const campo = (c: Campo, extra?: { rotulo?: string; rotuloClasse?: string }) => {
    const elemento = campoSemDestaque(c, extra);
    if (!destacados.has(c.nome)) return elemento;
    const antes = destacados.get(c.nome);
    return (
      <div className="space-y-1 rounded-sm border-l-4 border-l-bpm-primary bg-bpm-primary/10 py-1.5 pr-2 pl-2">
        {elemento}
        <p className="text-xs text-gray-600">
          Do RM{antes !== null && antes !== undefined ? ` (no SIG: ${antes})` : ""}
          {travas?.campos.includes(c.nome) ? ". Não muda: o registro tem movimentos." : "."}
        </p>
      </div>
    );
  };
  const excluir = useMutation({
    mutationFn: () => edicaoService.excluir(entidade, registro!.id),
    onSuccess: (r) => concluir(`${def.titulo} excluído.`, r),
    onError: (e) => {
      setConfirmaExclusao(false);
      toast.error(mensagemDeErro(e, "Não foi possível excluir."));
    },
  });

  return (
    <>
      {destacados.size ? (
        <div className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2.5 text-sm text-gray-700">
          <p className="font-medium text-gray-900">Dados do TOTVS RM</p>
          <p>
            {destacados.size > 1 ? "Os campos destacados trazem" : "O campo destacado traz"} o valor do RM{origemDosSugeridos ? ` (${origemDosSugeridos})` : ""}
            {registro ? ", no lugar do gravado. Confira e grave; o Cancelar não muda nada." : ". Complete os demais campos, confira e grave; o Cancelar não inclui nada."}
          </p>
        </div>
      ) : null}
      {travas?.movimentos ? (
        <div className="rounded-sm border border-l-4 border-gray-200 border-l-yellow-600 bg-white px-4 py-2.5 text-sm text-gray-700">
          <p className="font-medium text-gray-900">Registro com movimentos.</p>
          <p>
            {travas.movimentos}{" "}
            {travas.campos.length
              ? `Por isso, ${emLista(def.campos.filter((c) => travas.campos.includes(c.nome)).map((c) => c.rotulo))} ${travas.campos.length > 1 ? "não mudam" : "não muda"}${def.excluir ? " e o registro não se exclui" : ""}: ${travas.campos.length > 1 ? "essas informações ligam" : "essa informação liga"} o cadastro a outras telas.`
              : ""}
          </p>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {blocosDoFormulario(def.campos.filter((c) => c.noFormulario !== false && (!c.visivelSe || c.visivelSe.valores.includes(String(valores[c.visivelSe.campo] ?? ""))))).map((b) =>
          b.tipo === "matriz" ? (
            // A matriz (07/12/2026: a Matriz de Diferenciação por Senioridade dos Cargos): o título, os níveis no alto (na tela
            // larga) e uma linha por campo, com uma caixa por nível; na tela estreita, cada caixa com o nível no rótulo.
            <fieldset key={b.chave} className="space-y-3 rounded-sm border border-gray-200 px-3 pt-2 pb-3 sm:col-span-2">
              <legend className="px-1 text-sm font-semibold text-gray-900">{b.titulo}</legend>
              <div className="hidden gap-3 sm:grid sm:grid-cols-3">
                {b.colunas.map((col) => (
                  <p key={col} className="text-xs font-semibold text-gray-500">
                    {col}
                  </p>
                ))}
              </div>
              {b.linhas.map((l) => (
                <div key={l.titulo} className="space-y-1.5">
                  <p className="text-sm font-medium text-gray-900">{l.titulo}</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {l.campos.map((c) => (
                      <div key={c.nome}>{campo(c, { rotulo: c.matriz?.coluna, rotuloClasse: "sm:sr-only" })}</div>
                    ))}
                  </div>
                </div>
              ))}
            </fieldset>
          ) : b.tipo === "linha" ? (
            // Os campos lado a lado, encostados à esquerda (07/12/2026: a Data de Elaboração / Revisão e a Revisão dos Cargos).
            <div key={b.chave} className="flex flex-col gap-4 sm:col-span-2 sm:flex-row sm:items-end">
              {b.campos.map((c) => (
                <div key={c.nome} className="sm:w-56">
                  {campo(c)}
                </div>
              ))}
            </div>
          ) : (
            <div
              key={b.chave}
              className={
                b.campo.larguraInteira || b.campo.tipo === "multipla" || b.campo.tipo === "formula" || b.campo.tipo === "metodologia" || b.campo.nome === "expressao" || b.campo.nome === "definicao"
                  ? "sm:col-span-2"
                  : b.campo.tipo === "booleano"
                    ? "self-end"
                    : ""
              }
            >
              {campo(b.campo)}
            </div>
          ),
        )}
      </div>
      {recusa ? (
        // Rola até o aviso quando ele aparece: com o formulário longo, ficaria abaixo da área visível.
        <div ref={(el) => el?.scrollIntoView({ block: "nearest" })} className="rounded-sm border border-l-4 border-gray-200 border-l-red-700 bg-white px-4 py-2.5 text-sm text-gray-700">
          <p className="font-medium text-gray-900">A gravação foi recusada.</p>
          <p>{recusa.mensagem}</p>
          <ul className="mt-2 divide-y divide-gray-100">
            {recusa.sugestoes.map((s) => (
              <li key={s.rotulo} className="flex items-center justify-between gap-3 py-1.5">
                <span>
                  {s.rotulo}
                  {s.detalhe ? <span className="text-gray-500"> · {s.detalhe}</span> : null}
                </span>
                <Button type="button" size="sm" variant="outline" className="shrink-0 rounded-sm" onClick={() => aplicar(s)}>
                  Usar
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {teste ? (
        // O resultado do Testar (11/11/2026), num destaque; some ao mudar o formulário.
        // A margem de rolagem deixa o destaque acima do rodapé fixo do modal.
        <div ref={(el) => el?.scrollIntoView({ block: "nearest" })} className="scroll-mb-24 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2.5 text-sm text-gray-700">
          <p data-balao="A competência fechada mais recente em Resultados Empresariais, com a fórmula do formulário, sem gravar." className="cursor-help font-medium text-gray-900">
            Teste em {teste.competencia}
          </p>
          <p>
            Realizado (Atual): <span className="font-semibold text-gray-900">{formatarDoIndicador(teste.realizado, teste.unidade)}</span> · Acumulado:{" "}
            <span className="font-semibold text-gray-900">{formatarDoIndicador(teste.acumulado ?? null, teste.unidade)}</span>
          </p>
          {teste.realizado === null ? <p className="text-xs text-gray-500">Sem valor: falta o dado de algum item no mês, ou há uma divisão por zero.</p> : null}
        </div>
      ) : null}
      <DialogFooter className="sm:justify-between">
        <div>
          {registro && def.excluir && travas?.exclusao ? (
            // Com movimentos, a exclusão fica bloqueada; o motivo, na dica do botão.
            <Button type="button" variant="ghost" className="rounded-sm text-gray-400" disabled title={travas.exclusao}>
              <Trash2 className="size-4" />
              Excluir
            </Button>
          ) : registro && def.excluir ? (
            // A confirmação no modal padrão (17/12/2026; antes, o botão Confirmar Exclusão no lugar do Excluir), com o que a exclusão
            // leva junto, quando leva (as metas dos cenários de um indicador).
            <Button type="button" variant="ghost" className="rounded-sm text-red-700" onClick={() => setConfirmaExclusao(true)}>
              <Trash2 className="size-4" />
              Excluir
            </Button>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          {/* O Testar (11/11/2026), logo antes do Gravar: o Realizado (Atual) com a fórmula do formulário. */}
          {comTeste ? (
            <Button type="button" variant="outline" className="rounded-sm" disabled={testar.isPending} onClick={() => testar.mutate()}>
              <FlaskConical className="size-4" />
              {testar.isPending ? "Testando…" : "Testar"}
            </Button>
          ) : null}
          {/* O Gravar como Revisão (07/12/2026, pedido do Adão: os Cargos), só no Editar, ao lado do Gravar. */}
          {def.revisao && registro ? (
            <Button type="button" variant="outline" className="rounded-sm" disabled={salvar.isPending} onClick={() => salvar.mutate(true)}>
              {salvar.isPending && salvar.variables ? "Gravando…" : "Gravar como Revisão"}
            </Button>
          ) : null}
          <Button
            type="button"
            disabled={salvar.isPending}
            onClick={() => (trocaONome ? setConfirmaNome(true) : salvar.mutate(false))}
            className="bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm"
          >
            {salvar.isPending && !salvar.variables ? "Gravando…" : "Gravar"}
          </Button>
        </div>
      </DialogFooter>
      {confirmaExclusao && registro ? (
        <ConfirmacaoDialog
          titulo={`Excluir ${def.titulo}`}
          descricao={
            nomeDoRegistro(registro) ? (
              <>
                <strong>{nomeDoRegistro(registro)}</strong> sai do cadastro. A exclusão fica no log de auditoria.
              </>
            ) : (
              "O registro sai do cadastro. A exclusão fica no log de auditoria."
            )
          }
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate()}
          onFechar={() => setConfirmaExclusao(false)}
        >
          {travas?.avisoExclusao ? (
            <div className="rounded-sm border border-l-4 border-gray-200 border-l-yellow-600 bg-white px-4 py-2.5 text-sm text-gray-700">
              <p className="font-medium text-gray-900">Registro com movimentos.</p>
              <p>{travas.avisoExclusao}</p>
            </div>
          ) : null}
        </ConfirmacaoDialog>
      ) : null}
      {confirmaNome && registro ? (
        <ConfirmacaoDialog
          titulo="Trocar o Nome"
          descricao={
            <>
              O indicador passa a se chamar <strong>{String(valores.nome ?? "").trim()}</strong> (antes, {String(registro.nome)}). As fórmulas, os cards, os
              valores e os cenários mostram o nome novo. As importações recusam o nome antigo: mude o nome nas planilhas antes de importar.
            </>
          }
          acao="Trocar"
          acaoPendente="Trocando…"
          destrutiva={false}
          pendente={salvar.isPending}
          onConfirmar={() => salvar.mutate(false)}
          onFechar={() => setConfirmaNome(false)}
        />
      ) : null}
    </>
  );
}

/** O nome do registro na confirmação da exclusão (17/12/2026): o código e o nome, como na Auditoria. */
const nomeDoRegistro = (r: Registro) =>
  [r.codigoRM ?? r.reduzido ?? r.codigo, r.nomeRM ?? r.descricao ?? r.nome]
    .filter((x) => x !== undefined && x !== null && String(x).trim() !== "")
    .map(String)
    .join(" · ");

/** Edição de um registro de qualquer cadastro, pelo que a definição dele declara (Passo 25). */
export function EditarRegistroDialog({ entidade, id, onFechar, sugeridos, origemDosSugeridos }: Props) {
  const def = useQuery({ queryKey: ["edicao", entidade, "definicao"], queryFn: () => edicaoService.definicao(entidade) });
  // O registro lido do banco a cada abertura do modal (17/12/2026, pedido do Adão: a Ordem antiga depois de arrastar a linha): sem guardar
  // a leitura depois de fechar (gcTime 0), o formulário nunca começa com valores velhos — a Ordem renumerada pelo arraste ou pela
  // gravação de outro registro, ou a mudança de outro usuário.
  const reg = useQuery({ queryKey: ["edicao", entidade, "registro", id], queryFn: () => edicaoService.ler(entidade, id!), enabled: id !== null, gcTime: 0 });
  const pronto = def.data && (id === null || reg.data);
  // O que o modal faz, no balão do título (28/12/2026, as descrições em balões): o texto do cadastro (14/10/2026: as regras de rateio) ou
  // o de sempre e, nos cadastros que classificam os lançamentos, o que a gravação reclassifica.
  const descricao = def.data
    ? [
        def.data.explicacao ?? "A alteração fica no log de auditoria, com o antes e o depois.",
        def.data.reclassifica ? "Este cadastro classifica os lançamentos: ao gravar, as competências ainda não apuradas se reclassificam; as apuradas mudam só ao reapurar." : null,
      ]
        .filter(Boolean)
        .join(" ")
    : undefined;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      {/* O modal largo (07/12/2026: os Cargos, com a Matriz de Diferenciação por Senioridade). */}
      <DialogContent avisoAoSair className={`max-h-[90vh] overflow-y-auto rounded-sm ${def.data?.largo ? "sm:max-w-4xl" : "sm:max-w-2xl"}`}>
        <DialogHeader>
          <DialogTitle descricao={descricao}>{def.data ? `${id ? "Editar" : "Novo Registro:"} ${def.data.titulo}` : "Carregando…"}</DialogTitle>
        </DialogHeader>
        {def.isError || reg.isError ? <p className="text-sm text-red-700">{mensagemDeErro(def.error ?? reg.error, "Erro ao carregar o cadastro.")}</p> : null}
        {pronto ? (
          <Formulario
            def={def.data!}
            registro={id ? reg.data! : null}
            entidade={entidade}
            onFechar={onFechar}
            sugeridos={sugeridos}
            origemDosSugeridos={origemDosSugeridos}
          />
        ) : (
          <div className="h-40 animate-pulse rounded-sm bg-gray-100" />
        )}
      </DialogContent>
    </Dialog>
  );
}
