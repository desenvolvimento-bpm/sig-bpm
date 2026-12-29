"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { botaoPrimario, Erro } from "./CenarioDialog";
import { plural } from "@/lib/texto";

/** Lê um número digitado em pt-BR: "1.234,56", "-5,5", "10" (vazio: null; inválido: undefined). */
export function lerNumero(texto: string): number | null | undefined {
  const t = texto.trim().replace(/\s/g, "");
  if (!t) return null;
  // Com vírgula, os pontos são de milhar; sem ela, um ponto seguido de três dígitos também.
  const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  const n = Number(normal);
  return Number.isFinite(n) ? n : undefined;
}

/** O valor para um campo: até duas casas, sem separador de milhar (fácil de editar). */
export const paraCampo = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2, useGrouping: false });
/** O valor com separador de milhar e sempre duas casas (o valor atual e o recalculado da edição de um valor). */
export const comDuasCasas = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** O valor para ler: com separador de milhar e até duas casas. */
export const paraTexto = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/**
 * A máscara #.##0,00 do valor enquanto se digita (14/12/2026, pedido do Adão): só os dígitos, a vírgula dos centavos (até duas casas) e o
 * sinal de menos no começo; os pontos de milhar entram sozinhos ("1500" → "1.500", "1500,5" → "1.500,5"). Ao sair do campo, as duas casas
 * completam o valor ("1.500,50"), por comDuasCasas.
 */
export function mascaraDoValor(texto: string) {
  const negativo = /^\s*-/.test(texto);
  const limpo = texto.replace(/[^\d,]/g, "");
  const virgula = limpo.indexOf(",");
  let inteiro = (virgula < 0 ? limpo : limpo.slice(0, virgula)).replace(/^0+(?=\d)/, "");
  const decimais = virgula < 0 ? null : limpo.slice(virgula + 1).replace(/,/g, "").slice(0, 2);
  if (decimais !== null && !inteiro) inteiro = "0";
  return `${negativo ? "-" : ""}${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${decimais !== null ? `,${decimais}` : ""}`;
}

/**
 * O campo com a máscara #.##0,00 (mascaraDoValor): o cursor fica depois do mesmo dígito em que estava, mesmo quando um ponto de milhar
 * entra ou sai antes dele.
 */
function CampoDeValor({ valor, onMudar, ...props }: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & { valor: string; onMudar: (texto: string) => void }) {
  const campo = useRef<HTMLInputElement>(null);
  const cursor = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (cursor.current !== null && campo.current && document.activeElement === campo.current) campo.current.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  });
  return (
    <Input
      {...props}
      ref={campo}
      inputMode="decimal"
      value={valor}
      onChange={(e) => {
        const bruto = e.target.value;
        // Quantos dígitos, vírgulas e sinais havia antes do cursor: o cursor volta para depois do mesmo, no texto com a máscara.
        const antes = bruto.slice(0, e.target.selectionStart ?? bruto.length).replace(/[^\d,-]/g, "").length;
        const texto = mascaraDoValor(bruto);
        let p = 0;
        for (let n = 0; p < texto.length && n < antes; p++) if (/[\d,-]/.test(texto[p])) n++;
        cursor.current = p;
        onMudar(texto);
      }}
    />
  );
}

export type Reajuste = "PERCENTUAL" | "ABSOLUTO";
/** O valor reajustado: percentual (+5 = 5% a mais) ou absoluto (somado), em duas casas. */
export const reajustar = (atual: number, tipo: Reajuste, x: number) => Math.round((tipo === "PERCENTUAL" ? atual * (1 + x / 100) : atual + x) * 100) / 100;

/** A escolha do tipo do reajuste: Percentual (%) ou Absoluto (R$, ou a unidade da conta). */
function TipoReajuste({ tipo, onMudar }: { tipo: Reajuste; onMudar: (t: Reajuste) => void }) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label="Tipo do reajuste">
      {(
        [
          ["PERCENTUAL", "Percentual (%)"],
          ["ABSOLUTO", "Absoluto (valor)"],
        ] as const
      ).map(([v, rotulo]) => (
        <label key={v} className={`flex flex-1 cursor-pointer items-center gap-2 rounded-sm border px-3 py-1.5 text-sm ${tipo === v ? "border-gray-900 bg-gray-50 font-medium" : "border-gray-200 hover:bg-gray-50"}`}>
          <input type="radio" name="tipo-reajuste" className="accent-black" checked={tipo === v} onChange={() => onMudar(v)} />
          {rotulo}
        </label>
      ))}
    </div>
  );
}

/**
 * O reajuste dos valores marcados (as contas e os meses com a caixa marcada): percentual ou absoluto, aplicado a
 * cada valor. Mostra quantos valores mudam e a soma antes e depois.
 */
export function ReajusteDialog({
  valores,
  rotulo,
  gravando,
  erro,
  onAplicar,
  onFechar,
}: {
  /** Os valores marcados: a conta, o mês e o valor atual. */
  valores: Array<{ linha: string; mes: number; atual: number }>;
  rotulo: string;
  gravando: boolean;
  erro: string | null;
  onAplicar: (novos: Array<{ linha: string; mes: number; valor: number }>, reajuste: { modo: Reajuste; valor: number }) => void;
  onFechar: () => void;
}) {
  const [tipo, setTipo] = useState<Reajuste>("PERCENTUAL");
  const [texto, setTexto] = useState("");
  const x = lerNumero(texto);
  const ok = typeof x === "number" && valores.length > 0;
  const novos = ok ? valores.map((v) => ({ linha: v.linha, mes: v.mes, valor: reajustar(v.atual, tipo, x) })) : [];
  const somaAtual = valores.reduce((s, v) => s + v.atual, 0);
  const somaNova = novos.reduce((s, v) => s + v.valor, 0);
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-md">
        <DialogHeader>
          <DialogTitle descricao="Aplica o mesmo reajuste, percentual ou em valor, a todos os valores marcados na tabela.">Reajustar Valores Marcados</DialogTitle>
          <DialogDescription>{rotulo}</DialogDescription>
        </DialogHeader>
        {valores.length === 0 ? (
          <p className="rounded-sm border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm text-yellow-900">
            Nenhum valor marcado: marque as contas (a caixa de um total marca as contas dele) e os meses (a caixa no rótulo do mês).
          </p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              <span className="font-bold text-gray-900">{valores.length}</span> {plural(valores.length, "valor marcado", "valores marcados")}, somando <span className="font-bold text-gray-900">{paraTexto(somaAtual)}</span>.
            </p>
            <TipoReajuste tipo={tipo} onMudar={setTipo} />
            <div className="space-y-1.5">
              <Label
                htmlFor="reajuste-valor"
                descricao={tipo === "PERCENTUAL" ? "O percentual aplicado a cada valor marcado; negativo, reduz." : "O valor somado a cada valor marcado; negativo, reduz."}
              >
                {tipo === "PERCENTUAL" ? "Reajuste (%)" : "Reajuste (valor somado a cada um)"}
              </Label>
              <Input id="reajuste-valor" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={tipo === "PERCENTUAL" ? "Ex.: 5 ou -2,5" : "Ex.: 1.000 ou -500"} className="rounded-sm" />
              {x === undefined ? <p className="text-xs text-red-700">Número inválido.</p> : null}
            </div>
            {ok ? (
              <p className="text-sm text-gray-700">
                Soma depois do reajuste: <span className="font-bold text-gray-900">{paraTexto(somaNova)}</span> ({somaNova - somaAtual >= 0 ? "+" : ""}
                {paraTexto(somaNova - somaAtual)}).
              </p>
            ) : null}
          </div>
        )}
        <Erro erro={erro} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!ok || gravando} onClick={() => onAplicar(novos, { modo: tipo, valor: x as number })}>
            {gravando ? "Aplicando…" : "Aplicar Reajuste"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type GravarValor<V> = (valor: V, replicar: boolean, reajuste: { modo: Reajuste; valor: number } | null) => void;

/**
 * A edição de um valor (uma conta num mês): o valor atual, o reajuste (percentual ou absoluto) e o valor recalculado,
 * que também se digita direto (o reajuste acompanha). A chave replica o valor recalculado aos meses seguintes. Não
 * olha as caixas marcadas. Com `permiteVazio` (16/11/2026: os Indicadores Manuais dos cenários, em que o mês em branco é
 * sem valor, e não zero), o Valor Recalculado em branco grava o mês em branco, e o `atual` nulo é o mês em branco. `nota`
 * (03/12/2026): um aviso logo abaixo do título (as linhas agrupadas da DRE dos sintéticos: para onde vai o valor).
 * Desde 14/12/2026 (pedido do Adão), o Valor Recalculado começa vazio, com o valor atual em cinza (o placeholder, como o “Ex.: 5 ou -2,5”
 * do Reajuste): digitar substitui, e em branco fica o valor atual; o valor digitado segue a máscara #.##0,00 (CampoDeValor). Com
 * `permiteVazio`, em que o campo em branco é o mês sem valor, ele continua começando com o valor atual (só a máscara muda).
 */
export function ValorDialog({
  conta,
  rotuloMes,
  mesesSeguintes,
  atual,
  gravando,
  erro,
  onGravar,
  onFechar,
  permiteVazio = false,
  nota,
}: {
  conta: string;
  rotuloMes: string;
  nota?: string;
  /** Os rótulos dos meses depois deste (para a chave de replicar). */
  mesesSeguintes: string[];
  gravando: boolean;
  erro: string | null;
  onFechar: () => void;
} & (
  | {
      atual: number;
      permiteVazio?: false;
      /** O valor e, para o histórico, o reajuste informado (sem ele, o valor foi digitado direto). */
      onGravar: GravarValor<number>;
    }
  | { atual: number | null; permiteVazio: true; onGravar: GravarValor<number | null> }
)) {
  // O mês em branco reajusta a partir de zero.
  const base = atual ?? 0;
  const [tipo, setTipo] = useState<Reajuste>("PERCENTUAL");
  const [reajuste, setReajuste] = useState("");
  // O recalculado (14/12/2026): vazio, com o valor atual em cinza (o placeholder); com `permiteVazio`, o valor atual escrito (o campo em
  // branco é o mês sem valor). Sempre com separador de milhar e duas casas: ao digitar, pela máscara; ao sair do campo, as duas casas.
  const inicioDoNovo = permiteVazio && atual !== null ? comDuasCasas(atual) : "";
  const [novo, setNovo] = useState(inicioDoNovo);
  const [replicar, setReplicar] = useState(false);
  // Só o sinal de menos (o começo de um negativo) ainda não é um número, mas também não é erro.
  const digitandoSinal = novo.trim() === "-";
  const lido = digitandoSinal ? undefined : lerNumero(novo);
  // O valor que se grava: o digitado; o campo em branco, o valor atual (com `permiteVazio`, o mês sem valor).
  const valorNovo = lido === null && !permiteVazio ? base : lido;
  // O reajuste muda o valor recalculado; digitar o recalculado muda o reajuste (o percentual, só com valor atual).
  const mudarReajuste = (t: string, tp = tipo) => {
    setReajuste(t);
    const x = lerNumero(t);
    if (typeof x === "number") setNovo(comDuasCasas(reajustar(base, tp, x)));
    else if (x === null) setNovo(inicioDoNovo);
  };
  const mudarNovo = (t: string) => {
    setNovo(t);
    const v = lerNumero(t);
    if (v === null) setReajuste("");
    if (typeof v !== "number") return;
    if (tipo === "PERCENTUAL" && base !== 0) setReajuste(paraCampo(Math.round((v / base - 1) * 10000) / 100));
    else if (tipo === "ABSOLUTO") setReajuste(paraCampo(Math.round((v - base) * 100) / 100));
    else setReajuste("");
  };
  const ok = !digitandoSinal && (typeof valorNovo === "number" || (permiteVazio && valorNovo === null));
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-md">
        <DialogHeader>
          <DialogTitle descricao="Altera o valor de uma premissa no mês: digite o novo valor ou um reajuste sobre o atual.">Editar Valor</DialogTitle>
          <DialogDescription>
            <span>{conta}</span> · {rotuloMes}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {nota ? <p className="text-xs text-gray-600">{nota}</p> : null}
          <div className="space-y-1.5">
            <Label htmlFor="valor-atual" descricao="O valor gravado hoje no mês.">
              Valor Atual
            </Label>
            <Input id="valor-atual" value={atual === null ? "" : comDuasCasas(atual)} placeholder="Em branco" readOnly className="rounded-sm bg-gray-50 text-right text-gray-700" />
          </div>
          <TipoReajuste
            tipo={tipo}
            onMudar={(t) => {
              setTipo(t);
              mudarReajuste(reajuste, t);
            }}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="valor-reajuste" descricao="Um percentual ou um valor somado ao atual: o Valor Recalculado acompanha.">
                {tipo === "PERCENTUAL" ? "Reajuste (%)" : "Reajuste (valor)"}
              </Label>
              <Input id="valor-reajuste" value={reajuste} onChange={(e) => mudarReajuste(e.target.value)} placeholder="Ex.: 5 ou -2,5" className="rounded-sm" />
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="valor-novo"
                descricao={permiteVazio ? "O valor que vai ser gravado; em branco, o mês fica sem valor." : "O valor que vai ser gravado. Pode ser digitado direto; em branco, fica o valor atual."}
              >
                Valor Recalculado
              </Label>
              <CampoDeValor
                id="valor-novo"
                autoFocus
                valor={novo}
                onMudar={mudarNovo}
                onBlur={() => typeof lido === "number" && setNovo(comDuasCasas(lido))}
                placeholder={permiteVazio ? undefined : comDuasCasas(base)}
                className="rounded-sm text-right font-bold placeholder:font-normal"
              />
              {lido === undefined && !digitandoSinal ? <p className="text-xs text-red-700">Número inválido.</p> : null}
            </div>
          </div>
          {mesesSeguintes.length ? (
            <label className="flex cursor-pointer items-center gap-3 text-sm text-gray-900">
              {/* A chave: replica o valor recalculado aos meses seguintes. */}
              <button
                type="button"
                role="switch"
                aria-checked={replicar}
                onClick={() => setReplicar((r) => !r)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${replicar ? "bg-black" : "bg-gray-300"}`}
              >
                <span className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${replicar ? "translate-x-4" : "translate-x-0.5"}`} />
              </button>
              <span
                data-balao={`${mesesSeguintes.length === 1 ? mesesSeguintes[0] : `${mesesSeguintes[0]} a ${mesesSeguintes[mesesSeguintes.length - 1]}`} ${mesesSeguintes.length === 1 ? "fica" : "ficam"} com o valor recalculado.`}
                className="cursor-help"
              >
                Replicar aos meses posteriores
              </span>
            </label>
          ) : null}
        </div>
        <Erro erro={erro} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!ok || gravando} onClick={() => {
              const r = lerNumero(reajuste);
              (onGravar as GravarValor<number | null>)(valorNovo ?? null, replicar, typeof r === "number" ? { modo: tipo, valor: r } : null);
            }}
          >
            {gravando ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
