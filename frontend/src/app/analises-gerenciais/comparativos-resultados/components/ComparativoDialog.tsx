"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, Lock } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { plural } from "@/lib/texto";

import { botaoPrimario, Erro } from "@/app/cenarios/components/CenarioDialog";
import { EtiquetaMarcacao, EtiquetaVigente } from "@/app/cenarios/components/EtiquetasCenario";
import { rotuloVersao } from "@/app/cenarios/services/cenariosService";
import { corDaMarcacao } from "@/app/relatorios/components/cenariosDoProva";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";

import { chaveDaFonte, comparativosService, fonteDaChave, ROTULO_DA_VISUALIZACAO, type Comparativo, type Fonte, type OpcoesDoComparativo, type Visualizacao } from "../services/comparativosService";
import { POSICOES } from "./posicoes";

/** As opções da visualização, como as dos cenários: o ícone e quem vê. */
const VISUALIZACOES: Array<{ v: Visualizacao; detalhe: string; Icone: typeof Lock }> = [
  { v: "PARTICULAR", detalhe: "Apenas você (quem criou) e os Administradores o veem.", Icone: Lock },
  { v: "PUBLICA", detalhe: "Todos os usuários com permissão em Comparativos de Resultados o veem; só você e os Administradores o alteram. Usa só cenários públicos.", Icone: Globe },
];

/** O contorno das etiquetas, o mesmo do Escolher Cenário Comparado (Configurações dos cenários); também na legenda do comparativo. */
export const ETIQUETA = "shrink-0 rounded-sm border border-gray-300 bg-white px-1.5 py-px text-xs font-medium whitespace-nowrap text-gray-700";
const ROTULO_DO_TIPO = { SINTETICO: "Sintético", ANALITICO: "Analítico" } as const;
/** O valor da opção “Nenhuma” das comparações 2 a 4 (a lista não aceita o valor vazio). */
const NENHUMA = "NENHUMA";

type Cenario = OpcoesDoComparativo["cenarios"][number];
type Realizado = OpcoesDoComparativo["realizados"][number];

/**
 * Uma linha da lista de valores, como no Escolher Cenário Comparado das Configurações dos cenários: o nome, a versão e o exercício e as
 * etiquetas — o tipo (Sintético ou Analítico), Vigente (a versão mais recente do cenário), a marcação e Particular. O realizado: o
 * exercício, a etiqueta Realizado e quantas competências dele estão fechadas.
 */
export function LinhaDoValor({
  cenario,
  realizado,
}: {
  cenario?: Pick<Cenario, "cenario" | "versao" | "ano" | "tipo" | "vigente" | "marcacao" | "particular">;
  realizado?: Pick<Realizado, "ano" | "meses">;
}) {
  if (realizado)
    return (
      <>
        <span className="min-w-0 truncate font-medium text-gray-900">Realizado</span>
        <span className="shrink-0 text-gray-600">{realizado.ano}</span>
        <span className={ETIQUETA}>Realizado</span>
        <span className={ETIQUETA}>
          {realizado.meses} {plural(realizado.meses, "competência fechada", "competências fechadas")}
        </span>
      </>
    );
  if (!cenario) return null;
  return (
    <>
      <span className="min-w-0 truncate font-medium text-gray-900" title={cenario.cenario}>
        {cenario.cenario}
      </span>
      <span className="shrink-0 text-gray-600">
        {rotuloVersao(cenario.versao)} · {cenario.ano}
      </span>
      <span className={ETIQUETA}>{ROTULO_DO_TIPO[cenario.tipo]}</span>
      {cenario.vigente ? <EtiquetaVigente classe={ETIQUETA} /> : null}
      <EtiquetaMarcacao marcacao={cenario.marcacao} classe={ETIQUETA} />
      {cenario.particular ? (
        <span className={`inline-flex items-center gap-1 ${ETIQUETA}`} title="Só quem criou o cenário, os convidados e os Administradores o veem">
          <Lock className="size-3 shrink-0" />
          Particular
        </span>
      ) : null}
    </>
  );
}

/**
 * Uma lista de valores (os Valores de Referência ou uma comparação): o realizado de cada exercício fechado e os cenários (os analíticos
 * e os sintéticos, cada grupo com o exercício mais recente primeiro), cada um com as etiquetas; o escolhido aparece no campo do mesmo
 * jeito. `ocupadas`: as chaves escolhidas nas outras listas (ficam desabilitadas); com o realizado escolhido em outra lista, os demais
 * realizados também (ele entra uma vez só no comparativo). `nenhuma`: a opção de deixar a comparação sem valor (as comparações 2 a 4).
 */
function CampoDeValores({
  id,
  opcoes,
  valor,
  onMudar,
  ocupadas,
  vazio,
  nenhuma = false,
}: {
  id: string;
  opcoes: OpcoesDoComparativo | undefined;
  valor: string;
  onMudar: (chave: string) => void;
  ocupadas: string[];
  vazio: string;
  nenhuma?: boolean;
}) {
  const realizadoEmOutra = ocupadas.some((c) => c.startsWith("REALIZADO:"));
  const grupo = (tipo: "ANALITICO" | "SINTETICO") => (opcoes?.cenarios ?? []).filter((c) => c.tipo === tipo);
  const daChave = (chave: string) => {
    const f = fonteDaChave(chave);
    if (!f || !opcoes) return null;
    return f.tipo === "REALIZADO" ? { realizado: opcoes.realizados.find((r) => r.ano === f.ano) } : { cenario: opcoes.cenarios.find((c) => c.id === f.cenarioId) };
  };
  // O item marca o modal como alterado (data-altera): a lista abre fora dele, no portal.
  const item = "gap-2 py-1.5";
  return (
    <Select value={valor || (nenhuma ? NENHUMA : null)} onValueChange={(v) => onMudar(v === NENHUMA || v === null ? "" : String(v))} disabled={!opcoes}>
      <SelectTrigger id={id} className="h-9 w-full rounded-sm border-gray-300 bg-white">
        <SelectValue>
          {(v: string | null) => {
            const escolhido = v && v !== NENHUMA ? daChave(v) : null;
            return escolhido && (escolhido.cenario || escolhido.realizado) ? (
              <span className="flex min-w-0 items-center gap-2">
                <LinhaDoValor {...escolhido} />
              </span>
            ) : (
              <span className="text-gray-500">{v === NENHUMA ? "Nenhuma" : vazio}</span>
            );
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="max-h-80">
        {nenhuma ? (
          <SelectItem value={NENHUMA} className={item} data-altera="">
            <span className="text-gray-700">Nenhuma</span>
          </SelectItem>
        ) : null}
        {opcoes?.realizados.length ? (
          <SelectGroup>
            <SelectLabel>Realizado</SelectLabel>
            {opcoes.realizados.map((r) => (
              <SelectItem key={r.ano} value={`REALIZADO:${r.ano}`} disabled={realizadoEmOutra} className={item} data-altera="">
                <LinhaDoValor realizado={r} />
              </SelectItem>
            ))}
          </SelectGroup>
        ) : null}
        {(["ANALITICO", "SINTETICO"] as const).map((tipo) =>
          grupo(tipo).length ? (
            <SelectGroup key={tipo}>
              <SelectLabel>{tipo === "ANALITICO" ? "Cenários Analíticos" : "Cenários Sintéticos"}</SelectLabel>
              {grupo(tipo).map((c) => (
                <SelectItem key={c.id} value={`CENARIO:${c.id}`} disabled={ocupadas.includes(`CENARIO:${c.id}`)} className={item} data-altera="">
                  <LinhaDoValor cenario={c} />
                </SelectItem>
              ))}
            </SelectGroup>
          ) : null,
        )}
      </SelectContent>
    </Select>
  );
}

/** O quadrado da cor das colunas de uma posição (a legenda da tela do comparativo). */
export function CorDaPosicao({ posicao }: { posicao: number }) {
  return <span aria-hidden className="inline-block size-3 shrink-0 rounded-[2px] border border-gray-300" style={{ backgroundColor: corDaMarcacao(POSICOES[posicao]) }} />;
}

/**
 * O modal Novo Comparativo / Editar Comparativo (08/12/2026): o Nome, os Valores de Referência (o realizado de um exercício ou um
 * cenário), os Valores para Comparação (de um a quatro, a primeira obrigatória; o realizado entra uma vez só no comparativo) e a
 * Visualização (de início, Particular). Criado, o comparativo abre.
 */
export function ComparativoDialog({ comparativo, onFechar }: { comparativo: Comparativo | null; onFechar: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const opcoes = useQuery({ queryKey: ["comparativos-resultados", "opcoes"], queryFn: () => comparativosService.opcoes() });
  const [nome, setNome] = useState(comparativo?.nome ?? "");
  // As escolhas gravadas que o usuário ainda alcança (as outras ficam fora das listas, com o aviso abaixo).
  const [referencia, setReferencia] = useState(comparativo?.dados.referencia && comparativo.referencia?.disponivel ? chaveDaFonte(comparativo.dados.referencia) : "");
  const [comparacoes, setComparacoes] = useState<string[]>(() => {
    const atuais = (comparativo?.dados.comparacoes ?? []).filter((_, k) => comparativo?.comparacoes[k]?.disponivel).map(chaveDaFonte);
    return Array.from({ length: POSICOES.length }, (_, k) => atuais[k] ?? "");
  });
  const [visualizacao, setVisualizacao] = useState<Visualizacao>(comparativo?.visualizacao ?? "PARTICULAR");
  const escolhidas = comparacoes.filter(Boolean);
  const fontes = [referencia, ...escolhidas].map(fonteDaChave).filter((f): f is Fonte => f !== null);
  // Num comparativo Público, os cenários particulares escolhidos (o servidor recusa; o aviso diz antes).
  const particulares =
    visualizacao === "PUBLICA" && opcoes.data
      ? fontes.flatMap((f) => (f.tipo === "CENARIO" ? opcoes.data.cenarios.filter((c) => c.id === f.cenarioId && c.particular).map((c) => c.nome) : []))
      : [];
  // As escolhas que já existiam e o usuário não vê mais (um cenário excluído ou particular de outro usuário) ficam fora das listas.
  const fora = comparativo ? [comparativo.referencia, ...comparativo.comparacoes].filter((x) => x && !x.disponivel).map((x) => x!.nome) : [];
  const gravar = useMutation({
    mutationFn: () => {
      const d = { nome: nome.trim(), referencia: fonteDaChave(referencia)!, comparacoes: escolhidas.map((c) => fonteDaChave(c)!), visualizacao };
      return comparativo ? comparativosService.alterar(comparativo.id, d) : comparativosService.criar(d);
    },
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: ["comparativos-resultados"] });
      toast.success(comparativo ? `Comparativo ${r.nome} gravado.` : `Comparativo ${r.nome} criado.`);
      onFechar();
      if (!comparativo) router.push(`/analises-gerenciais/comparativos-resultados/${r.id}/resultados`);
    },
  });
  // A lista de uma posição: as chaves escolhidas na referência e nas outras comparações ficam desabilitadas.
  const ocupadasPor = (k: number | "referencia") => [k === "referencia" ? "" : referencia, ...comparacoes.filter((c, j) => j !== k && c)].filter(Boolean);
  const pronto = !!nome.trim() && !!referencia && escolhidas.length > 0 && !particulares.length;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{comparativo ? "Editar Comparativo" : "Novo Comparativo"}</DialogTitle>
          <DialogDescription>
            A tela do comparativo é a dos Resultados Empresariais com os valores escolhidos: os Valores de Referência no lugar do realizado e os
            Valores para Comparação no lugar do orçado (cada um com a cor da posição dele).
          </DialogDescription>
        </DialogHeader>
        {opcoes.isError ? <Erro erro={mensagemDeErro(opcoes.error, "Erro ao carregar os valores.")} /> : null}
        <div className="space-y-1.5">
          <Label htmlFor="comparativo-nome">Nome</Label>
          <Input id="comparativo-nome" autoFocus value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Orçamento 2027 × Projeção 2026" className="rounded-sm" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="comparativo-referencia">Valores de Referência</Label>
          <CampoDeValores
            id="comparativo-referencia"
            opcoes={opcoes.data}
            valor={referencia}
            onMudar={setReferencia}
            ocupadas={ocupadasPor("referencia")}
            vazio="Escolha o realizado ou um cenário…"
          />
          <p className="text-xs text-gray-500">Os valores principais: os meses da tabela e o total deles. O realizado traz só as competências fechadas.</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm leading-none font-medium">Valores para Comparação</legend>
          <p className="pt-1 text-xs text-gray-500">
            De um a {POSICOES.length}: cenários e, uma vez só no comparativo, o realizado. Cada comparação traz o mês escolhido na tela (o mesmo
            mês, no exercício dela) e o acumulado de janeiro até ele.
          </p>
          {comparacoes.map((c, k) => (
            <div key={k} className="space-y-1">
              <Label htmlFor={`comparativo-comparacao-${k}`} className="flex items-center gap-1.5">
                <CorDaPosicao posicao={k} />
                Comparação {k + 1}
              </Label>
              <CampoDeValores
                id={`comparativo-comparacao-${k}`}
                opcoes={opcoes.data}
                valor={c}
                onMudar={(chave) => setComparacoes((atual) => atual.map((x, j) => (j === k ? chave : x)))}
                ocupadas={ocupadasPor(k)}
                vazio="Escolha um cenário ou o realizado…"
                nenhuma={k > 0}
              />
            </div>
          ))}
        </fieldset>
        <fieldset className="space-y-1.5">
          <legend className="text-sm leading-none font-medium">Visualização</legend>
          <div className="grid gap-2 pt-1.5 sm:grid-cols-2">
            {VISUALIZACOES.map(({ v, detalhe, Icone }) => (
              <label key={v} className={`flex cursor-pointer items-start gap-2 rounded-sm border px-3 py-2 text-sm hover:bg-gray-50 ${visualizacao === v ? "border-gray-900 bg-gray-50" : "border-gray-200"}`}>
                <input type="radio" name="visualizacao-do-comparativo" className="mt-1 accent-black" checked={visualizacao === v} onChange={() => setVisualizacao(v)} />
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-medium text-gray-900">
                    <Icone className="size-3.5" />
                    {ROTULO_DA_VISUALIZACAO[v]}
                  </span>
                  <span className="block text-xs text-gray-600">{detalhe}</span>
                </span>
              </label>
            ))}
          </div>
          {particulares.length ? (
            <p className="text-xs text-red-700">
              {particulares.length === 1 ? `O cenário ${particulares[0]} é particular` : `Os cenários ${particulares.join(", ")} são particulares`}: um comparativo Público só usa
              cenários públicos. Escolha a visualização Particular ou outro cenário.
            </p>
          ) : null}
        </fieldset>
        {fora.length ? (
          <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-3 py-2 text-xs text-gray-700">
            Fora das listas (excluídos ou particulares de outro usuário): {fora.join(", ")}. Escolha outros valores no lugar deles.
          </p>
        ) : null}
        <Erro erro={gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar o comparativo.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!pronto || gravar.isPending} onClick={() => gravar.mutate()}>
            {gravar.isPending ? "Gravando…" : comparativo ? "Gravar" : "Criar Comparativo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
