"use client";

import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useNomesDasUnidades } from "@/hooks/useNomesDasUnidades";
import { nomeDaUnidade } from "@/lib/nomesDasUnidades";
import { plural } from "@/lib/texto";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { ROTULO_BALDE } from "@/app/contestacoes-de-gastos/components/RegrasDeRateioDialog";

import { cenariosService, type RegrasDeRateioDoCenario } from "../services/cenariosService";

/** O nome de cada destino das chaves. */
const destino = (d: string) =>
  ({ MATRIZ: nomeDaUnidade(1), FILIAL: nomeDaUnidade(2), MONTAGEM: `${nomeDaUnidade(3)}: Montagem`, COMPLEMENTAR: `${nomeDaUnidade(3)}: Complementar` })[d] ?? d;

/** Para onde vai, inteiro, cada balde direto (como no cálculo do cenário: alocarCentros). */
const vaiPara = (balde: string) =>
  ({
    MATRIZ: nomeDaUnidade(1),
    FILIAL: nomeDaUnidade(2),
    UNIDADE: `${nomeDaUnidade(1)} ou ${nomeDaUnidade(2)}, pela filial dos centros do grupo`,
    OBRAS: `${nomeDaUnidade(3)}: Montagem`,
    COMPLEMENTAR: `${nomeDaUnidade(3)}: Complementar`,
    DESPESAS: nomeDaUnidade(4),
    EXTRA: nomeDaUnidade(6),
    RN: nomeDaUnidade(5),
    LEBEN: nomeDaUnidade(7),
  })[balde] ?? balde;

const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const quantidade = (v: number, base: string) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} ${base}`;
/** "a Matriz e a Filial", "a Matriz, a Filial e os Serviços". */
const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/** Os nomes dos grupos de centros, em etiquetas. */
function Grupos({ nomes }: { nomes: string[] }) {
  return (
    <p className="flex flex-wrap gap-1">
      {nomes.map((n) => (
        <span key={n} className="rounded-sm border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] text-gray-700">
          {n}
        </span>
      ))}
    </p>
  );
}

type Chave = RegrasDeRateioDoCenario["chaves"][number];

/** Uma chave de rateio no mês: como se divide, os grupos de centros que a usam e um card por destino, com o percentual e a base do mês. */
function CartaoDaChave({ c }: { c: Chave }) {
  if (!c.destinos.length)
    return (
      <section className="rounded-sm border border-gray-200 bg-white px-4 py-3">
        <h3 className="text-sm font-bold text-gray-900">{c.nome}</h3>
        <p className="mt-1 text-sm text-gray-700">Sem regra vigente no mês: os valores dos grupos de centros com este rateio não vão para nenhuma unidade.</p>
        {c.grupos.length ? <div className="mt-2">{<Grupos nomes={c.grupos} />}</div> : null}
      </section>
    );
  const base = c.destinos[0]?.base ?? "";
  const semBase = !c.fixo && c.destinos.every((d) => !d.percentual);
  return (
    <section className="rounded-sm border border-gray-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5">
        <h3 className="text-sm font-bold text-gray-900">{c.nome}</h3>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-700">
          <span className="rounded-sm border border-gray-200 bg-gray-50 px-1.5 py-0.5">{c.fixo ? "Percentuais Fixos" : `Pelo Volume das Premissas (${base})`}</span>
          {c.regras.map((v) => (
            <span key={v} className="rounded-sm border border-gray-200 bg-gray-50 px-1.5 py-0.5">
              Regra {v}
            </span>
          ))}
        </div>
      </header>
      <div className="space-y-3 px-4 py-3">
        <p className="text-sm text-gray-700">
          Os valores dos grupos de centros com o rateio {c.nome} se dividem entre {lista(c.destinos.map((d) => destino(d.destino)))}{" "}
          {c.fixo ? "por percentuais fixos." : `pelo volume de cada um no mês, nas Premissas do cenário (em ${base}).`}{" "}
          {c.grupos.length ? `Usam este rateio ${c.grupos.length} ${plural(c.grupos.length, "grupo de centros de custo", "grupos de centros de custo")}:` : "Nenhum grupo de centros de custo usa este rateio."}
        </p>
        {c.grupos.length ? <Grupos nomes={c.grupos} /> : null}
        {semBase ? (
          <p className="rounded-sm border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm text-yellow-900">Sem base no mês nas Premissas: os valores dos grupos com este rateio não vão para nenhuma unidade.</p>
        ) : null}
        {/* Os destinos em cards de destaque, como no modal do realizado: o percentual do mês em destaque e a base embaixo. */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {c.destinos.map((d) => (
            <div key={d.destino} className="min-w-0 rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-3 py-2">
              <p className="truncate text-xs font-bold text-gray-600">{destino(d.destino)}</p>
              <p className="text-xl font-extrabold text-gray-900">{pct(d.percentual)}</p>
              <p className="truncate text-xs text-gray-600">{c.fixo ? `Fixo${d.quantidade ? ` · ${quantidade(d.quantidade, d.base)}` : ""}` : quantidade(d.quantidade, d.base)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * As Regras de Rateio do cenário num mês (13/12/2026, pedido do Adão: o botão Regras de Rateio da Composição do Valor, "com os rateios do
 * cenário para o mês em análise"), como as do extrato do realizado: uma por chave (Projeto, Produção, Metalurgia, Armadura e
 * Acompanhamento), com a divisão pelo volume das Premissas ou por percentuais fixos (as Regras de Rateio do cenário, Configurações), a
 * regra ativa (o Rótulo), os grupos de centros que a usam e um card por destino, com o percentual e a base do mês (os da aba Rateios das Premissas);
 * embaixo, os rateios diretos, que vão inteiros a uma unidade, com os grupos de cada um.
 */
export function RegrasDeRateioDoCenarioDialog({ id, mes, onFechar }: { id: string; mes: number; onFechar: () => void }) {
  useNomesDasUnidades();
  const consulta = useQuery({ queryKey: ["cenarios", id, "resultados", "rateios", mes], queryFn: () => cenariosService.regrasDeRateioDoMes(id, mes) });
  const d = consulta.data;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Regras de Rateio do Cenário{d ? ` · ${d.rotuloMes}` : ""}</DialogTitle>
          <DialogDescription>
            As regras do cenário no mês (Configurações / Regras de Rateio), com as bases e os percentuais da aba Rateios das Premissas. O rateio do grupo de
            centros de custo decide como o valor dele chega às unidades: nas seis chaves (Projeto, Produção, Metalurgia, Armadura, Acompanhamento e Logística), ele se divide entre os destinos; nos rateios diretos, vai
            inteiro a uma unidade.
          </DialogDescription>
        </DialogHeader>
        {consulta.isError ? (
          <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar as regras de rateio do cenário.")}</p>
        ) : !d ? (
          <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
        ) : (
          <div className="space-y-3">
            {d.chaves.map((c) => (
              <CartaoDaChave key={c.chave} c={c} />
            ))}
            <section className="rounded-sm border border-gray-200 bg-white">
              <header className="border-b border-gray-100 px-4 py-2.5">
                <h3 className="text-sm font-bold text-gray-900">Rateios Diretos</h3>
              </header>
              <div className="space-y-3 px-4 py-3">
                {d.diretos.length ? (
                  d.diretos.map((x) => (
                    <div key={x.balde} className="space-y-1.5">
                      <p className="text-sm text-gray-700">
                        <span className="font-semibold text-gray-900">{ROTULO_BALDE[x.balde] ?? x.balde}</span>: vai inteiro a {vaiPara(x.balde)} ·{" "}
                        {x.grupos.length} {plural(x.grupos.length, "grupo de centros de custo", "grupos de centros de custo")}
                      </p>
                      <Grupos nomes={x.grupos} />
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gray-600">Nenhum grupo de centros de custo com rateio direto.</p>
                )}
              </div>
            </section>
          </div>
        )}
        <DialogFooter className="shrink-0">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
