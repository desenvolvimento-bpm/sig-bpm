"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { BuscaNaLista, type OpcaoDaBusca } from "@/components/shared/BuscaNaLista";
import { CampoMesAno } from "@/components/shared/CampoMesAno";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";

import { botaoPrimario, Erro } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { CentrosDeCustoDialog } from "@/app/contestacoes-de-gastos/components/CentrosDeCustoDialog";
import { ContasDeResultadoDialog } from "@/app/contestacoes-de-gastos/components/ContasDeResultadoDialog";
import { contaCabeNoCentro, ROTULO_DEPARTAMENTO } from "@/app/contestacoes-de-gastos/services/contestacoesService";
import { textoDoEfeito } from "@/app/cadastros-gerais/[ano]/controladoria/redistribuicoes-de-gastos/RedistribuicaoDialog";
import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";
import {
  reclassificacoesContestacaoService as servico,
  type CentroDaReclassificacaoContestacao,
  type CentroNoModal,
  type ContaDaReclassificacaoContestacao,
  type ContaNoModal,
  type DadosDaReclassificacaoContestacao,
  type ReclassificacaoContestacao,
} from "@/app/cadastros-gerais/services/reclassificacoesContestacaoService";

const opcaoDoCentro = (c: CentroNoModal): OpcaoDaBusca => ({
  id: c.id,
  codigo: c.codigoRM ?? "—",
  nome: c.nomeRM,
  detalhe: [c.departamento, c.atribuicao === "DIRETA" ? "Direta" : c.atribuicao === "INDIRETA" ? "Indireta" : null, c.ativo ? null : "Inativo"].filter(Boolean).join(" · ") || null,
});
const opcaoDaConta = (c: ContaNoModal): OpcaoDaBusca => ({
  id: c.id,
  codigo: c.reduzido,
  nome: c.descricao,
  detalhe: [c.linha ? `${c.linha.grupo} · ${c.linha.descricao}` : "Sem linha da DRE", c.ativo ? null : "Inativa"].filter(Boolean).join(" · "),
});

/** A contestação que originou a reclassificação (a ação Criar Reclassificação da tela Validações): o número e os valores iniciais. */
export type OrigemDaReclassificacao = { contestacaoId: string; numero: number; valores: DadosDaReclassificacaoContestacao };

/**
 * O modal Reclassificação por Contestação (14/12/2026, pedido do Adão): o Fornecedor (as duas colunas), o Centro de Custo Antigo e o Novo,
 * a Conta de Resultado Antiga e a Nova e a Vigência (De) e (Até), cada um numa coluna. Aberto pela ação Criar Reclassificação da tela
 * Validações (`origem`: os campos vêm da contestação, a Vigência (Até) em branco) ou pelo lápis da aba Reclassificações por Contestação
 * (`registro`, com o Excluir). O Fornecedor, o Centro de Custo Antigo e a Conta de Resultado Antiga vêm da contestação e ficam bloqueados
 * (pedido do Adão, 14/12/2026; o servidor também os tira da contestação). O centro novo: os de um departamento da DRE com o código de três
 * níveis (ou o antigo, quando só a conta muda); a conta nova: as ativas com destino na DRE do departamento do centro novo e do
 * Extra-Operacional (ou a antiga, quando só o centro muda) — pela busca ou pela lupa ao lado (as listas do modal Contestar).
 */
export function ReclassificacaoContestacaoDialog({
  registro,
  origem,
  pode,
  onFechar,
}: {
  registro: ReclassificacaoContestacao | null;
  origem: OrigemDaReclassificacao | null;
  pode: boolean;
  onFechar: () => void;
}) {
  const queryClient = useQueryClient();
  const opcoes = useQuery({ queryKey: ["cadastros", "reclassificacoes-contestacao", "opcoes"], queryFn: servico.opcoes, staleTime: 5 * 60_000 });
  const inicial: DadosDaReclassificacaoContestacao = registro ?? origem?.valores ?? { fornecedor: "", centroAntigoId: "", centroNovoId: "", contaAntigaId: "", contaNovaId: "", vigenciaInicio: "", vigenciaFim: null };
  // Os antigos e o fornecedor vêm da contestação e não se editam.
  const { fornecedor, centroAntigoId, contaAntigaId } = inicial;
  const [centroNovoId, setCentroNovoId] = useState(inicial.centroNovoId);
  const [contaNovaId, setContaNovaId] = useState(inicial.contaNovaId);
  const [consulta, setConsulta] = useState<"centros" | "contas" | null>(null);
  const [mesDoInicio, setInicio] = useState(inicial.vigenciaInicio.slice(0, 7));
  const [mesDoFim, setFim] = useState((inicial.vigenciaFim ?? "").slice(0, 7));
  const [excluindo, setExcluindo] = useState(false);

  const centros = opcoes.data?.centros ?? [];
  const contas = opcoes.data?.contas ?? [];
  const centroPorId = new Map(centros.map((c) => [c.id, c]));
  const contaPorId = new Map(contas.map((c) => [c.id, c]));
  const centroNovo = centroPorId.get(centroNovoId) ?? null;
  const departamentoDoCentroNovo = centroNovo?.departamentoDoRecorte ?? null;

  // O centro novo e a conta nova que se podem escolher (a busca e a lupa): os da regra, ou o antigo e a antiga (o que não muda).
  const centrosDaLupa = centros.filter((c) => c.podeSerNovo || c.id === centroAntigoId);
  const centrosNovos = centrosDaLupa.map(opcaoDoCentro);
  const contasDaLupa = contas.filter((c) => c.podeSerNova || c.id === contaAntigaId);
  const cabeNoCentroNovo = (c: ContaNoModal) => contaCabeNoCentro(departamentoDoCentroNovo, c.departamentoDoRecorte);
  const contasNovas = contasDaLupa.filter(cabeNoCentroNovo).map(opcaoDaConta);
  /** Os bloqueados (e os novos sem Editar), como a busca os mostra: "código — nome". */
  const textoDoCentro = (id: string, gravado?: CentroDaReclassificacaoContestacao) => {
    const c = centroPorId.get(id) ?? gravado;
    return c ? `${c.codigoRM ?? "—"} — ${c.nomeRM}` : "";
  };
  const textoDaConta = (id: string, gravada?: ContaDaReclassificacaoContestacao) => {
    const c = contaPorId.get(id) ?? gravada;
    return c ? `${c.reduzido} — ${c.descricao}` : "";
  };
  const centroEscolhido = (id: string) => {
    const c = centroPorId.get(id);
    return c ? opcaoDoCentro(c) : null;
  };
  const contaEscolhida = (id: string) => {
    const c = contaPorId.get(id);
    return c ? opcaoDaConta(c) : null;
  };

  // As regras do backend, para o aviso e o Gravar: o centro novo da lista, a conta nova no departamento dele, ao menos uma mudança e a vigência.
  const contaNova = contaPorId.get(contaNovaId) ?? null;
  const centroNovoInvalido = !!centroNovoId && !centrosNovos.some((o) => o.id === centroNovoId);
  const contaNovaForaDoCentro = !!contaNova && !cabeNoCentroNovo(contaNova);
  const contaNovaInvalida = !!contaNova && !contaNova.podeSerNova && contaNova.id !== contaAntigaId;
  const nadaMuda = !!centroAntigoId && !!contaAntigaId && centroNovoId === centroAntigoId && contaNovaId === contaAntigaId;
  const vigenciaCerta = !!mesDoInicio && (!mesDoFim || mesDoFim >= mesDoInicio);
  const pronto =
    pode && !!fornecedor.trim() && !!centroAntigoId && !!centroNovoId && !!contaAntigaId && !!contaNovaId && !centroNovoInvalido && !contaNovaForaDoCentro && !contaNovaInvalida && !nadaMuda && vigenciaCerta;

  const dados = (): DadosDaReclassificacaoContestacao => ({ fornecedor: fornecedor.trim(), centroAntigoId, centroNovoId, contaAntigaId, contaNovaId, vigenciaInicio: mesDoInicio, vigenciaFim: mesDoFim || null });
  const concluir = (msg: string, efeito: string) => {
    queryClient.invalidateQueries({ queryKey: ["cadastros", "reclassificacoes-contestacao"] });
    queryClient.invalidateQueries({ queryKey: ["contestacoes"] });
    atualizarCompetencia(queryClient);
    toast.success([msg, efeito].filter(Boolean).join(" "));
    onFechar();
  };
  const gravar = useMutation({
    mutationFn: async () => textoDoEfeito(registro ? await servico.atualizar(registro.id, dados()) : await servico.criar({ ...dados(), contestacaoId: origem?.contestacaoId ?? null })),
    onSuccess: (e) => concluir(registro ? "Reclassificação gravada." : "Reclassificação criada (Cadastros Gerais › Contábil › Reclassificações por Contestação).", e),
  });
  const apagar = useMutation({ mutationFn: async () => textoDoEfeito(await servico.excluir(registro!.id)), onSuccess: (e) => concluir("Reclassificação excluída.", e) });
  const erro = gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar.") : apagar.isError ? mensagemDeErro(apagar.error, "Não foi possível excluir.") : null;
  const numero = registro?.numeroDaContestacao ?? origem?.numero ?? null;

  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle
            descricao={`Nas competências da vigência, os movimentos do fornecedor no centro de custo antigo e na conta de resultado antiga (os do Cubo Contábil do RM) vão para o centro de custo novo e a conta de resultado nova, a cada fechamento ou reapuração. O fornecedor, o centro de custo antigo e a conta de resultado antiga vêm da contestação e não se editam.${
              registro ? "" : " Ao gravar, a regra vai para a aba Reclassificações por Contestação (Cadastros Gerais › Contábil)."
            }`}
          >
            {registro ? "Reclassificação por Contestação" : "Criar Reclassificação"}
          </DialogTitle>
          {numero ? <DialogDescription>Contestação nº {numero}</DialogDescription> : null}
        </DialogHeader>

        {opcoes.isError ? (
          <Erro erro={mensagemDeErro(opcoes.error, "Erro ao carregar os centros de custo e as contas.")} />
        ) : opcoes.isPending ? (
          <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rc-fornecedor">Fornecedor</Label>
              <Input id="rc-fornecedor" value={fornecedor} disabled title="O fornecedor da contestação, como no Cubo Contábil do RM" className="rounded-sm" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rc-centro-antigo">Centro de Custo Antigo</Label>
              <Input id="rc-centro-antigo" value={textoDoCentro(centroAntigoId, registro?.centroAntigo)} disabled title="O centro de custo do Cubo Contábil do RM, o da contestação" className="rounded-sm" />
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="rc-centro-novo"
                descricao="Um centro ativo de um departamento da DRE, com o código de três níveis, ou o próprio centro antigo, quando só a conta muda. Escolha pela busca ou pela lupa."
              >
                Centro de Custo Novo
              </Label>
              {pode ? (
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <BuscaNaLista id="rc-centro-novo" opcoes={centrosNovos} valor={centroEscolhido(centroNovoId)} onEscolher={(o) => setCentroNovoId(o?.id ?? "")} placeholder="Código ou nome do centro de custo" />
                  </div>
                  <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-sm" onClick={() => setConsulta("centros")} aria-label="Ver todos os centros de custo e escolher um" title="Ver todos os centros de custo e escolher um">
                    <Search className="size-4" />
                  </Button>
                </div>
              ) : (
                <Input id="rc-centro-novo" value={textoDoCentro(centroNovoId, registro?.centroNovo)} disabled className="rounded-sm" />
              )}
              {pode && centroNovoInvalido ? (
                <p className="text-xs text-red-700">O centro de custo novo precisa ser ativo, de um departamento da DRE e com o código de três níveis (ou o próprio centro antigo): escolha outro.</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rc-conta-antiga">Conta de Resultado Antiga</Label>
              <Input id="rc-conta-antiga" value={textoDaConta(contaAntigaId, registro?.contaAntiga)} disabled title="A conta do Cubo Contábil do RM, a da contestação" className="rounded-sm" />
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="rc-conta-nova"
                descricao="Uma conta ativa com destino na DRE, do departamento do centro de custo novo ou do Extra-Operacional, ou a própria conta antiga, quando só o centro muda."
              >
                Conta de Resultado Nova
              </Label>
              {pode ? (
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <BuscaNaLista id="rc-conta-nova" opcoes={contasNovas} valor={contaEscolhida(contaNovaId)} onEscolher={(o) => setContaNovaId(o?.id ?? "")} placeholder="Código ou nome da conta" />
                  </div>
                  <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-sm" onClick={() => setConsulta("contas")} aria-label="Ver todas as contas de resultado e escolher uma" title="Ver todas as contas de resultado e escolher uma">
                    <Search className="size-4" />
                  </Button>
                </div>
              ) : (
                <Input id="rc-conta-nova" value={textoDaConta(contaNovaId, registro?.contaNova)} disabled className="rounded-sm" />
              )}
              {pode && contaNovaForaDoCentro && departamentoDoCentroNovo ? (
                <p className="text-xs text-red-700">
                  A conta {contaNova!.reduzido} não é do departamento do centro de custo novo ({ROTULO_DEPARTAMENTO[departamentoDoCentroNovo]}) nem do Extra-Operacional: escolha
                  outra conta de resultado nova.
                </p>
              ) : pode && contaNovaInvalida ? (
                <p className="text-xs text-red-700">A conta {contaNova!.reduzido} não é uma conta ativa com destino na DRE: escolha outra.</p>
              ) : null}
            </div>
            {pode && nadaMuda ? <p className="-mt-2 text-xs text-red-700 sm:col-span-2">O centro de custo novo e a conta de resultado nova são os antigos: a reclassificação não mudaria nada.</p> : null}

            <div className="space-y-1.5">
              <Label htmlFor="rc-inicio" descricao="O mês (MM/AAAA) em que a reclassificação começa a valer: digite o mês ou escolha no calendário.">
                Vigência (De)
              </Label>
              <CampoMesAno id="rc-inicio" valor={mesDoInicio} onChange={setInicio} disabled={!pode} title="A reclassificação vale a partir deste mês (MM/AAAA)" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rc-fim" descricao="O último mês (MM/AAAA) em que a reclassificação vale, inteiro; em branco, ela não tem data limite.">
                Vigência (Até)
              </Label>
              <CampoMesAno
                id="rc-fim"
                valor={mesDoFim}
                onChange={setFim}
                disabled={!pode}
                title="A reclassificação vale até este mês (MM/AAAA), inteiro; em branco, sem data limite"
                invalido={!!mesDoFim && !!mesDoInicio && mesDoFim < mesDoInicio}
              />
            </div>
          </div>
        )}

        <Erro erro={erro} />
        {pode ? (
          <DialogFooter>
            {registro ? (
              <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50 sm:mr-auto" onClick={() => setExcluindo(true)}>
                <Trash2 className="size-4" />
                Excluir
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="button" className={botaoPrimario} disabled={!pronto || gravar.isPending} onClick={() => gravar.mutate()}>
              {gravar.isPending ? "Gravando…" : "Gravar"}
            </Button>
          </DialogFooter>
        ) : null}
        {consulta === "centros" ? (
          <CentrosDeCustoDialog
            centros={centrosDaLupa}
            descricao="Clique num centro para escolhê-lo como o centro de custo novo. São os ativos de um departamento da DRE, com o código de três níveis (como 1.01.00000001), e o centro antigo (quando só a conta muda). O rateio do centro decide como os lançamentos dele chegam às unidades (Regras de Rateio)."
            onEscolher={(c) => {
              setCentroNovoId(c.id);
              setConsulta(null);
            }}
            onFechar={() => setConsulta(null)}
          />
        ) : null}
        {consulta === "contas" ? (
          <ContasDeResultadoDialog
            contas={contasDaLupa}
            departamentoDoCentro={departamentoDoCentroNovo}
            descricao="Clique numa conta para escolhê-la como a conta de resultado nova. O rateio da conta (a chave de rateio ou o destino direto) vale para os lançamentos sem centro de custo; com centro, vale o rateio do centro."
            onEscolher={(c) => {
              setContaNovaId(c.id);
              setConsulta(null);
            }}
            onFechar={() => setConsulta(null)}
          />
        ) : null}
        {excluindo && registro ? (
          <ConfirmacaoDialog
            titulo="Excluir a Reclassificação por Contestação"
            descricao={`A reclassificação do fornecedor ${registro.fornecedor} sai do cadastro, e as competências ainda não apuradas da vigência voltam a ser classificadas sem ela. Já usada numa competência apurada ou fechada, ela não se exclui: encerre a vigência.`}
            pendente={apagar.isPending}
            onConfirmar={() => apagar.mutate(undefined, { onSettled: () => setExcluindo(false) })}
            onFechar={() => setExcluindo(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
