"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Globe, Lock } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { cenariosService, DO_TIPO, rotuloDoCenario, ROTULO_DO_TIPO, type Cenario, type TipoCenario, type Visualizacao } from "../services/cenariosService";
import { exerciciosDosCenarios } from "./exerciciosDosCenarios";
import { useTipoDoCenario } from "./tipoDoCenario";
import { exercicioPadrao, exerciciosService } from "@/app/cadastros-gerais/services/exerciciosService";

export const botaoPrimario = "bg-bpm-primary hover:bg-bpm-primary-hover rounded-sm font-bold text-black shadow-sm";
export const classeSelect = "h-9 w-full rounded-sm border border-gray-300 bg-white px-3 text-sm";

export function Erro({ erro }: { erro: string | null }) {
  if (!erro) return null;
  return (
    <div className="flex items-center gap-2 rounded-sm border border-red-200 bg-red-50 p-3">
      <AlertCircle className="size-4 shrink-0 text-red-700" />
      <p className="text-sm text-red-700">{erro}</p>
    </div>
  );
}

/**
 * Uma opção de rádio numa linha (13/10/2026): o tipo à esquerda, numa coluna fixa, e o texto explicativo ao lado; as
 * opções ficam uma embaixo da outra (tela Configurações do cenário). Em tela estreita, o texto desce para baixo do tipo.
 */
export function OpcaoEmLinha({
  nome,
  marcada,
  onMarcar,
  rotulo,
  detalhe,
  Icone,
  desabilitada,
  dica,
}: {
  nome: string;
  marcada: boolean;
  onMarcar: () => void;
  rotulo: string;
  detalhe: string;
  Icone?: typeof Lock;
  desabilitada?: boolean;
  dica?: string;
}) {
  return (
    <label
      title={dica}
      className={`flex items-center gap-3 rounded-sm border px-3 py-2 text-sm ${marcada ? "border-gray-900 bg-gray-50" : "border-gray-200"} ${desabilitada ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-gray-50"}`}
    >
      <input type="radio" name={nome} className="accent-black" checked={marcada} disabled={desabilitada} onChange={onMarcar} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-4">
        <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-gray-900 sm:w-44">
          {Icone ? <Icone className="size-3.5" /> : null}
          {rotulo}
        </span>
        <span className="min-w-0 text-gray-600">{detalhe}</span>
      </span>
    </label>
  );
}

/**
 * A Visualização do cenário (11/10/2026): Particular (só quem criou e os Administradores, o perfil Administrador) ou Pública (todos com
 * permissão). `bloqueio` desabilita a escolha, com o motivo; `semParticular`, só a opção Particular (cenário marcado).
 * `emLinhas`: as opções uma embaixo da outra, com o texto ao lado (tela Configurações, 13/10/2026); sem ele, lado a lado (modal).
 * `tipo`: o do cenário, no texto da Pública (28/12/2026: o Novo Cenário da lista dos dois tipos); sem ele, o da tela aberta.
 */
export function CampoVisualizacao({
  valor,
  onMudar,
  bloqueio,
  semParticular,
  emLinhas,
  tipo,
}: {
  valor: Visualizacao;
  onMudar: (v: Visualizacao) => void;
  bloqueio?: string | null;
  semParticular?: string | null;
  emLinhas?: boolean;
  tipo?: TipoCenario | null;
}) {
  const daTela = useTipoDoCenario();
  const nomeDoTipo = tipo ? DO_TIPO[tipo].nomeDoTipo : tipo === null ? "cenários do tipo escolhido" : daTela.nomeDoTipo;
  const opcoes: Array<{ v: Visualizacao; rotulo: string; detalhe: string; Icone: typeof Lock; motivo?: string | null }> = [
    { v: "PARTICULAR", rotulo: "Particular", detalhe: "Apenas quem criou o cenário, os Administradores e os usuários convidados no Compartilhar têm acesso.", Icone: Lock, motivo: semParticular },
    { v: "PUBLICA", rotulo: "Pública", detalhe: `Todos os usuários com permissão nos ${nomeDoTipo} têm acesso.`, Icone: Globe },
  ];
  return (
    <fieldset className="space-y-1.5" disabled={!!bloqueio}>
      <legend className="text-sm leading-none font-medium">Visualização</legend>
      <div className={emLinhas ? "space-y-2 pt-1.5" : "grid gap-2 pt-1.5 sm:grid-cols-2"}>
        {opcoes.map(({ v, rotulo, detalhe, Icone, motivo }) => {
          const desabilitada = !!bloqueio || (!!motivo && valor !== v);
          if (emLinhas) {
            return (
              <OpcaoEmLinha
                key={v}
                nome="visualizacao"
                marcada={valor === v}
                onMarcar={() => onMudar(v)}
                rotulo={rotulo}
                detalhe={detalhe}
                Icone={Icone}
                desabilitada={desabilitada}
                dica={bloqueio ?? (desabilitada ? motivo! : undefined)}
              />
            );
          }
          return (
            <label
              key={v}
              title={bloqueio ?? (desabilitada ? motivo! : undefined)}
              className={`flex items-start gap-2 rounded-sm border px-3 py-2 text-sm ${valor === v ? "border-gray-900 bg-gray-50" : "border-gray-200"} ${desabilitada ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-gray-50"}`}
            >
              <input type="radio" name="visualizacao" className="mt-1 accent-black" checked={valor === v} disabled={desabilitada} onChange={() => onMudar(v)} />
              <span className="min-w-0">
                <span className="inline-flex items-center gap-1.5 font-medium text-gray-900">
                  <Icone className="size-3.5" />
                  {rotulo}
                </span>
                <span className="block text-xs text-gray-600">{detalhe}</span>
              </span>
            </label>
          );
        })}
      </div>
      {bloqueio ? <p className="text-xs text-gray-500">{bloqueio}</p> : semParticular && valor === "PUBLICA" ? <p className="text-xs text-gray-500">{semParticular}</p> : null}
    </fieldset>
  );
}

/** O que é cada tipo, na escolha do Novo Cenário (28/12/2026). */
const DETALHE_DO_TIPO: Record<TipoCenario, string> = {
  SINTETICO: "A DRE importada de um arquivo ou digitada na tela Resultados.",
  ANALITICO: "A DRE calculada a partir das premissas: as demandas, os centros de custo, os investimentos e o extra-operacional.",
};

/**
 * Novo cenário (vazio, num exercício, ou a cópia de outro, com a DRE e as metas dele) ou a edição do nome, da
 * descrição e da visualização de um cenário. No novo, o Tipo (28/12/2026, pedido do Adão: "Ao criar um cenário, o usuário deve escolher o
 * tipo"): `tipos`, os que o perfil cria (sem ele, o da tela aberta); com um só, ele já vem escolhido.
 */
export function CenarioDialog({ cenario, cenarios, tipos, onFechar }: { cenario: Cenario | null; cenarios: Cenario[]; tipos?: TipoCenario[]; onFechar: () => void }) {
  const queryClient = useQueryClient();
  const atual = new Date().getFullYear();
  const [nome, setNome] = useState(cenario?.nome ?? "");
  const [descricao, setDescricao] = useState(cenario?.descricao ?? "");
  const [ano, setAno] = useState(String(cenario?.ano ?? atual));
  const [copiarDe, setCopiarDe] = useState("");
  const [visualizacao, setVisualizacao] = useState<Visualizacao>(cenario?.visualizacao ?? "PUBLICA");
  // O tipo do cenário novo, escolhido no modal (28/12/2026); "Copiar de" traz só os do mesmo tipo.
  const daTela = useTipoDoCenario().tipo;
  const podeCriar = tipos ?? [daTela];
  const [tipoNovo, setTipoNovo] = useState<TipoCenario | null>(podeCriar.length === 1 ? podeCriar[0] : null);
  const tipo = cenario?.tipo ?? tipoNovo;
  const doTipo = cenarios.filter((c) => c.tipo === tipo);
  const origem = doTipo.find((c) => c.id === copiarDe);
  const escolherTipo = (t: TipoCenario) => {
    setTipoNovo(t);
    setCopiarDe("");
  };
  // O exercício dos Cadastros Gerais do cenário novo (14/12/2026, o Exercício Escolhido): o escolhido; sem escolha, o do ano do cenário
  // (se existe) ou o padrão; na cópia, o do cenário copiado.
  const anos = useQuery({ queryKey: ["exercicios", "anos"], queryFn: exerciciosService.anos, enabled: !cenario });
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const exercicio = origem?.exercicio ?? escolhido ?? (anos.data?.includes(Number(ano)) ? Number(ano) : exercicioPadrao(anos.data ?? []));

  const salvar = useMutation({
    mutationFn: () =>
      cenario
        ? cenariosService.atualizar(cenario.id, { nome: nome.trim(), descricao: descricao.trim() || null, visualizacao })
        : cenariosService.criar({ nome: nome.trim(), ano: Number(ano), descricao: descricao.trim() || null, copiarDe: origem ? copiarDe : null, visualizacao, tipo: tipo!, exercicio }),
    onSuccess: (c) => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      toast.success(cenario ? "Cenário alterado." : `Cenário ${c.nome} criado.`);
      onFechar();
    },
  });

  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle
            descricao={
              cenario
                ? "Muda o nome, a descrição e a visualização do cenário."
                : "Cria um cenário do tipo escolhido: vazio, num exercício, ou a cópia de outro cenário congelado do mesmo tipo, com a DRE e as metas dele."
            }
          >
            {cenario ? "Editar Cenário" : "Novo Cenário"}
          </DialogTitle>
          {cenario ? <DialogDescription>{rotuloDoCenario(cenario)}</DialogDescription> : null}
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {cenario ? null : (
            <fieldset className="space-y-1.5 sm:col-span-2">
              <legend data-balao="Sintético: a DRE importada ou digitada. Analítico: a DRE calculada a partir das premissas. O tipo não muda depois." className="cursor-help text-sm leading-none font-medium">
                Tipo
              </legend>
              <div className="space-y-2 pt-1.5">
                {(["SINTETICO", "ANALITICO"] as const).map((t) => (
                  <OpcaoEmLinha
                    key={t}
                    nome="tipo-do-cenario"
                    marcada={tipoNovo === t}
                    onMarcar={() => escolherTipo(t)}
                    rotulo={ROTULO_DO_TIPO[t]}
                    detalhe={DETALHE_DO_TIPO[t]}
                    desabilitada={!podeCriar.includes(t)}
                    dica={podeCriar.includes(t) ? undefined : `O seu perfil não cria ${DO_TIPO[t].nomeDoTipo}.`}
                  />
                ))}
              </div>
            </fieldset>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cenario-nome">Nome</Label>
            <Input id="cenario-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} className="rounded-sm" placeholder="Ex.: Cenário Adotado (REV02)" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cenario-descricao">Descrição (Opcional)</Label>
            <Input id="cenario-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={500} className="rounded-sm" />
          </div>
          {cenario ? null : (
            <>
              {/* Na largura do modal; o Exercício e os Cadastros Gerais lado a lado, abaixo (15/12/2026, pedido do Adão). */}
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cenario-copia" descricao="Um cenário congelado do tipo escolhido, copiado com a DRE e as metas dele. Sem ele, o cenário começa vazio.">
                  Copiar de (Opcional)
                </Label>
                <select id="cenario-copia" value={copiarDe} onChange={(e) => setCopiarDe(e.target.value)} disabled={!tipo} title={tipo ? undefined : "Escolha o tipo antes."} className={classeSelect}>
                  <option value="">Nenhum (cenário vazio)</option>
                  {/* Só os cenários congelados (08/12/2026, decisão do Adão), como as listas de escolha, do tipo escolhido. */}
                  {doTipo.filter((c) => c.versaoSalvaEm).map((c) => (
                    <option key={c.id} value={c.id}>
                      {rotuloDoCenario(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cenario-ano">Exercício</Label>
                <select id="cenario-ano" value={origem ? String(origem.ano) : ano} onChange={(e) => setAno(e.target.value)} disabled={!!origem} className={classeSelect}>
                  {exerciciosDosCenarios(atual).map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cenario-exercicio" descricao="O exercício dos Cadastros Gerais de onde vêm a Estrutura da DRE e, nos analíticos, as cópias das Configurações do cenário.">
                  Cadastros Gerais
                </Label>
                <select
                  id="cenario-exercicio"
                  value={exercicio ?? ""}
                  onChange={(e) => setEscolhido(Number(e.target.value))}
                  disabled={!!origem}
                  title={origem ? "Os do cenário copiado." : undefined}
                  className={classeSelect}
                >
                  {(anos.data ?? (exercicio ? [exercicio] : [])).map((a) => (
                    <option key={a} value={a}>
                      Exercício {a}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className="sm:col-span-2">
            <CampoVisualizacao
              valor={visualizacao}
              onMudar={setVisualizacao}
              tipo={tipo}
              bloqueio={cenario && !cenario.podeMudarVisualizacao ? "Só quem criou o cenário ou um Administrador muda a visualização." : null}
              semParticular={cenario?.marcacao ? "Um cenário marcado fica público: tire a marcação antes de torná-lo particular." : null}
            />
          </div>
        </div>
        <Erro erro={salvar.isError ? mensagemDeErro(salvar.error, "Não foi possível gravar o cenário.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            className={botaoPrimario}
            disabled={!nome.trim() || !tipo || salvar.isPending}
            title={!tipo ? "Escolha o tipo do cenário." : undefined}
            onClick={() => salvar.mutate()}
          >
            {salvar.isPending ? "Gravando…" : cenario ? "Gravar" : "Criar Cenário"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A exclusão de um cenário, com a confirmação; `aoExcluir` roda antes de recarregar a lista (a tela do cenário sai dele). */
export function ExcluirCenarioDialog({ cenario, onFechar, aoExcluir }: { cenario: Cenario; onFechar: () => void; aoExcluir?: () => void }) {
  const queryClient = useQueryClient();
  const excluir = useMutation({
    mutationFn: () => cenariosService.excluir(cenario.id),
    onSuccess: () => {
      aoExcluir?.();
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      toast.success(`Cenário ${cenario.nome} excluído.`);
      onFechar();
    },
  });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Excluir Cenário</DialogTitle>
          <DialogDescription>
            O cenário {cenario.nome} ({cenario.ano}) sai da lista, com a DRE e as metas dele. A exclusão fica no log de auditoria e não se desfaz.
          </DialogDescription>
        </DialogHeader>
        <Erro erro={excluir.isError ? mensagemDeErro(excluir.error, "Não foi possível excluir o cenário.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className="rounded-sm bg-red-700 font-bold text-white hover:bg-red-800" disabled={excluir.isPending} onClick={() => excluir.mutate()}>
            {excluir.isPending ? "Excluindo…" : "Excluir"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
