"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { BuscaNaLista, type OpcaoDaBusca } from "@/components/shared/BuscaNaLista";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";

import { botaoPrimario } from "@/app/cenarios/components/CenarioDialog";
import { CentrosDeCustoDialog } from "@/app/contestacoes-de-gastos/components/CentrosDeCustoDialog";
import { ContasDeResultadoDialog } from "@/app/contestacoes-de-gastos/components/ContasDeResultadoDialog";
import { contaCabeNoCentro, ROTULO_DEPARTAMENTO } from "@/app/contestacoes-de-gastos/services/contestacoesService";

import { cadastrosService, type OpcoesDasReclassificacoes } from "../services/cadastrosService";
import { edicaoService, mensagemDeErro, textoDoEfeito, type Efeito, type Registro } from "../services/edicaoService";

type CentroDaLista = OpcoesDasReclassificacoes["centros"][number];
type ContaDaLista = OpcoesDasReclassificacoes["contas"][number];
type Consulta = "original" | "reclassificado" | "contaOriginal" | "contaReclassificada";

const ENTIDADE = "reclassificacoes";

/** O centro na lista com busca: o valor é o código RM (a reclassificação guarda o código, como o balancete). */
const opcaoDoCentro = (c: CentroDaLista): OpcaoDaBusca => ({ id: c.codigoRM ?? c.id, codigo: c.codigoRM ?? "", nome: `${c.nomeRM}${c.ativo ? "" : " (inativo)"}`, detalhe: c.departamento });
/** A conta na lista com busca: o código, a descrição e, embaixo, o departamento, a atribuição e a linha da DRE. */
const opcaoDaConta = (c: ContaDaLista): OpcaoDaBusca => ({
  id: c.id,
  codigo: c.reduzido,
  nome: `${c.descricao}${c.ativo ? "" : " (inativa)"}`,
  detalhe: [c.departamento, c.atribuicao, c.linha?.descricao].filter(Boolean).join(" · ") || null,
});

/** O centro e a conta do lançamento (15/12/2026, a ação Criar Reclassificação da aba Pendências da Classificação): vêm preenchidos e não se editam. */
export type OrigemFixa = { codigoCentroCusto: string; contaOrigemId: string };

/**
 * Um campo do modal: o rótulo, a lista com busca e a lupa ao lado, e a ajuda embaixo. O fixo (o centro e a conta originais vindos
 * da Classificação) é só o texto da escolha, sem a lista e sem a lupa, como os campos que vêm da contestação na Reclassificação por Contestação.
 */
function CampoComLupa({
  id,
  rotulo,
  opcoes,
  valor,
  onEscolher,
  placeholder,
  onLupa,
  tituloDaLupa,
  ajuda,
  fixo = false,
}: {
  id: string;
  rotulo: string;
  opcoes: OpcaoDaBusca[];
  valor: string;
  onEscolher: (valor: string) => void;
  placeholder: string;
  onLupa: () => void;
  tituloDaLupa: string;
  ajuda: string;
  fixo?: boolean;
}) {
  if (fixo) {
    const o = opcoes.find((x) => x.id === valor);
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id}>{rotulo}</Label>
        <Input id={id} value={o ? `${o.codigo} — ${o.nome}` : valor} disabled title="Vem do lançamento da Classificação e não se edita" className="rounded-sm" />
        <p className="text-xs text-gray-500">{ajuda}</p>
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {rotulo}
        <span className="text-red-700"> *</span>
      </Label>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <BuscaNaLista id={id} opcoes={opcoes} valor={opcoes.find((o) => o.id === valor) ?? null} onEscolher={(o) => onEscolher(o?.id ?? "")} placeholder={placeholder} />
        </div>
        <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-sm" onClick={onLupa} aria-label={tituloDaLupa} title={tituloDaLupa}>
          <Search className="size-4" />
        </Button>
      </div>
      <p className="text-xs text-gray-500">{ajuda}</p>
    </div>
  );
}

function Formulario({
  opcoes,
  registro,
  origemFixa,
  onFechar,
}: {
  opcoes: OpcoesDasReclassificacoes;
  registro: Registro | null;
  origemFixa: OrigemFixa | null;
  onFechar: () => void;
}) {
  const queryClient = useQueryClient();
  const fixa = origemFixa !== null;
  // A nova vinda da Classificação começa com o centro e a conta do lançamento, e o reclassificado igual ao original (só a conta muda).
  const [original, setOriginal] = useState(String(registro?.codigoCentroCusto ?? origemFixa?.codigoCentroCusto ?? ""));
  const [reclassificado, setReclassificado] = useState(String(registro?.codigoCentroCustoDestino ?? origemFixa?.codigoCentroCusto ?? ""));
  const [contaOriginal, setContaOriginal] = useState(String(registro?.contaOrigemId ?? origemFixa?.contaOrigemId ?? ""));
  const [contaReclassificada, setContaReclassificada] = useState(String(registro?.contaDestinoId ?? ""));
  const [motivo, setMotivo] = useState(String(registro?.motivo ?? ""));
  const [ativa, setAtiva] = useState(registro ? registro.ativo !== false : true);
  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [confirmaExclusao, setConfirmaExclusao] = useState(false);

  const departamentoDe = (codigo: string) => opcoes.centros.find((c) => c.codigoRM === codigo)?.departamentoDoRecorte ?? null;
  const departamento = departamentoDe(reclassificado);
  const centros = opcoes.centros.map(opcaoDoCentro);
  // O original fora do cadastro (um centro de obra da carga antiga) continua na lista do registro que o tem.
  const gravado = String(registro?.codigoCentroCusto ?? "");
  const centrosDoOriginal = gravado && !centros.some((o) => o.id === gravado) ? [{ id: gravado, codigo: gravado, nome: "fora do cadastro" }, ...centros] : centros;
  // A Conta Reclassificada: as ativas com linha na DRE (e a gravada), do departamento do Centro de Custo Reclassificado ou do Extra-Operacional.
  const contasComLinha = opcoes.contas.filter((c) => c.linha && (c.ativo || c.id === registro?.contaDestinoId));
  const contasReclassificadas = contasComLinha.filter((c) => contaCabeNoCentro(departamento, c.departamentoDoRecorte)).map(opcaoDaConta);
  const contasOriginais = opcoes.contas.map(opcaoDaConta);

  const escolherReclassificado = (codigo: string) => {
    setReclassificado(codigo);
    // A conta escolhida que não cabe no departamento do centro novo sai.
    const c = opcoes.contas.find((x) => x.id === contaReclassificada);
    if (c && !contaCabeNoCentro(departamentoDe(codigo), c.departamentoDoRecorte)) setContaReclassificada("");
  };
  const escolherOriginal = (codigo: string) => {
    setOriginal(codigo);
    // O reclassificado começa igual ao original (só a conta muda) e o acompanha enquanto não for outro centro.
    if (!reclassificado || reclassificado === original) escolherReclassificado(codigo);
  };

  const falta = !original
    ? "Escolha o Centro de Custo Original"
    : !reclassificado
      ? "Escolha o Centro de Custo Reclassificado"
      : !contaOriginal
        ? "Escolha a Conta Original"
        : !contaReclassificada
          ? "Escolha a Conta Reclassificada"
          : original === reclassificado && contaOriginal === contaReclassificada
            ? "Mude o centro de custo e/ou a conta: os reclassificados são iguais aos originais"
            : null;

  const concluir = (mensagem: string, efeito: Efeito) => {
    const extra = textoDoEfeito(efeito);
    toast.success(`${mensagem}${extra ? ` ${extra}` : ""}`);
    atualizarCompetencia(queryClient);
    onFechar();
  };
  const gravar = useMutation({
    mutationFn: () => {
      const valores = { codigoCentroCusto: original, codigoCentroCustoDestino: reclassificado, contaOrigemId: contaOriginal, contaDestinoId: contaReclassificada, motivo, ativo: ativa };
      return registro ? edicaoService.atualizar(ENTIDADE, registro.id, valores) : edicaoService.criar(ENTIDADE, valores);
    },
    onSuccess: (r) => concluir(registro ? "Reclassificação por Conta atualizada." : "Reclassificação por Conta criada.", r),
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível gravar.")),
  });
  const excluir = useMutation({
    mutationFn: () => edicaoService.excluir(ENTIDADE, registro!.id),
    onSuccess: (r) => concluir("Reclassificação por Conta excluída.", r),
    onError: (e) => {
      setConfirmaExclusao(false);
      toast.error(mensagemDeErro(e, "Não foi possível excluir."));
    },
  });

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoComLupa
          id="rc-original"
          rotulo="Centro de Custo Original"
          opcoes={centrosDoOriginal}
          valor={original}
          onEscolher={escolherOriginal}
          placeholder="Código ou nome do centro de custo"
          onLupa={() => setConsulta("original")}
          tituloDaLupa="Ver todos os centros de custo e escolher o original"
          ajuda={fixa ? "O centro de custo em que o RM lançou: o do lançamento da Classificação." : "O centro de custo em que o RM lançou."}
          fixo={fixa}
        />
        <CampoComLupa
          id="rc-reclassificado"
          rotulo="Centro de Custo Reclassificado"
          opcoes={centros}
          valor={reclassificado}
          onEscolher={escolherReclassificado}
          placeholder="Código ou nome do centro de custo"
          onLupa={() => setConsulta("reclassificado")}
          tituloDaLupa="Ver todos os centros de custo e escolher o reclassificado"
          ajuda="O centro de custo que vale na DRE; começa igual ao original, para trocar só a conta."
        />
        <CampoComLupa
          id="rc-conta-original"
          rotulo="Conta Original"
          opcoes={contasOriginais}
          valor={contaOriginal}
          onEscolher={setContaOriginal}
          placeholder="Código ou nome da conta"
          onLupa={() => setConsulta("contaOriginal")}
          tituloDaLupa="Ver todas as contas de resultado e escolher a original"
          ajuda={fixa ? "A conta em que o RM lançou: a do lançamento da Classificação, a do Cubo Contábil." : "A conta em que o RM lançou: qualquer conta analítica."}
          fixo={fixa}
        />
        <CampoComLupa
          id="rc-conta-reclassificada"
          rotulo="Conta Reclassificada"
          opcoes={contasReclassificadas}
          valor={contaReclassificada}
          onEscolher={setContaReclassificada}
          placeholder="Código ou nome da conta"
          onLupa={() => setConsulta("contaReclassificada")}
          tituloDaLupa="Ver todas as contas de resultado e escolher a reclassificada"
          ajuda={
            departamento
              ? `A conta que vale na DRE: as de ${ROTULO_DEPARTAMENTO[departamento]} (o departamento do Centro de Custo Reclassificado) e as do Extra-Operacional.`
              : "A conta que vale na DRE: as do departamento do Centro de Custo Reclassificado e as do Extra-Operacional."
          }
        />
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="rc-motivo">Motivo</Label>
          <Input id="rc-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} className="rounded-sm" />
        </div>
        <label className="flex h-9 items-center gap-2 text-sm text-gray-900">
          <input type="checkbox" checked={ativa} onChange={(e) => setAtiva(e.target.checked)} className="size-4 accent-black" />
          Ativa
        </label>
      </div>
      <p className="text-xs text-gray-500">
        Este cadastro classifica os lançamentos: ao gravar, as competências ainda não apuradas são reclassificadas; as apuradas só mudam se forem reapuradas.
      </p>
      <DialogFooter className="sm:justify-between">
        <div>
          {registro ? (
            <Button type="button" variant="ghost" className="rounded-sm text-red-700" onClick={() => setConfirmaExclusao(true)}>
              <Trash2 className="size-4" />
              Excluir
            </Button>
          ) : null}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!!falta || gravar.isPending} title={falta ?? undefined} onClick={() => gravar.mutate()}>
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </div>
      </DialogFooter>
      {consulta === "original" || consulta === "reclassificado" ? (
        <CentrosDeCustoDialog
          centros={opcoes.centros}
          descricao={
            consulta === "original"
              ? "Clique num centro para escolhê-lo como o Centro de Custo Original: o centro em que o RM lançou."
              : "Clique num centro para escolhê-lo como o Centro de Custo Reclassificado: o centro que vale na DRE. A Conta Reclassificada é do departamento dele ou do Extra-Operacional; o rateio do centro decide como os lançamentos chegam às unidades (Regras de Rateio)."
          }
          onEscolher={(c) => {
            if (consulta === "original") escolherOriginal(c.codigoRM ?? "");
            else escolherReclassificado(c.codigoRM ?? "");
            setConsulta(null);
          }}
          onFechar={() => setConsulta(null)}
        />
      ) : null}
      {consulta === "contaOriginal" ? (
        <ContasDeResultadoDialog
          contas={opcoes.contas}
          departamentoDoCentro={null}
          descricao="Clique numa conta para escolhê-la como a Conta Original: a conta em que o RM lançou. São todas as contas analíticas, de qualquer departamento."
          onEscolher={(c) => {
            setContaOriginal(c.id);
            setConsulta(null);
          }}
          onFechar={() => setConsulta(null)}
        />
      ) : null}
      {consulta === "contaReclassificada" ? (
        <ContasDeResultadoDialog
          contas={contasComLinha}
          departamentoDoCentro={departamento}
          descricao="Clique numa conta para escolhê-la como a Conta Reclassificada: a conta que vale na DRE. Só as do departamento do Centro de Custo Reclassificado e as do Extra-Operacional podem ser escolhidas."
          onEscolher={(c) => {
            setContaReclassificada(c.id);
            setConsulta(null);
          }}
          onFechar={() => setConsulta(null)}
        />
      ) : null}
      {confirmaExclusao && registro ? (
        <ConfirmacaoDialog
          titulo="Excluir a Reclassificação por Conta"
          descricao="A reclassificação sai do cadastro. As competências ainda não apuradas são reclassificadas sem ela; as apuradas só mudam se forem reapuradas."
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate()}
          onFechar={() => setConfirmaExclusao(false)}
        />
      ) : null}
    </>
  );
}

/**
 * O modal das Reclassificações por Conta (08/12/2026, pedido do Adão; antes, o modal comum dos cadastros): na primeira linha, o
 * Centro de Custo Original e o Centro de Custo Reclassificado; na segunda, a Conta Original e a Conta Reclassificada; o Motivo nas
 * duas colunas e a Ativa. Cada lista tem a busca e a lupa, que abre a lista inteira dos centros de custo ou das contas de resultado
 * (as do modal Contestar das Contestações de Gastos). A Conta Reclassificada é do departamento do Centro de Custo Reclassificado ou do
 * Extra-Operacional; a Conta Original é qualquer conta analítica (a do RM, que pode ser de outro departamento). Grava pela edição dos
 * cadastros (`reclassificacoes`), que confere tudo de novo e reclassifica as competências ainda não apuradas.
 *
 * Aberto pela ação Criar Reclassificação da aba Pendências da Classificação (15/12/2026, pedido do Adão), vem com a `origemFixa`: o
 * Centro de Custo Original e a Conta Original são os do lançamento e não se editam; ficam para preencher o Centro de Custo
 * Reclassificado (que começa igual ao original) e a Conta Reclassificada. Com a regra do par já cadastrada, a ação a abre para editar (o id).
 */
export function ReclassificacaoContaDialog({ id, origemFixa = null, onFechar }: { id: string | null; origemFixa?: OrigemFixa | null; onFechar: () => void }) {
  const opcoes = useQuery({ queryKey: ["cadastros", "reclassificacoes", "opcoes"], queryFn: cadastrosService.opcoesDasReclassificacoes, staleTime: 60_000 });
  // Lido do banco a cada abertura (gcTime 0, 17/12/2026), como no EditarRegistroDialog.
  const registro = useQuery({ queryKey: ["edicao", ENTIDADE, "registro", id], queryFn: () => edicaoService.ler(ENTIDADE, id!), enabled: id !== null, gcTime: 0 });
  const pronto = opcoes.data && (id === null || registro.data);
  const erro = opcoes.isError || registro.isError ? mensagemDeErro(opcoes.error ?? registro.error, "Erro ao carregar a reclassificação.") : null;
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{id ? "Editar Reclassificação por Conta" : "Nova Reclassificação por Conta"}</DialogTitle>
          <DialogDescription>
            O lançamento do Centro de Custo Original na Conta Original vale no Centro de Custo Reclassificado e na Conta Reclassificada. A alteração fica no
            log de auditoria, com o antes e o depois.
            {origemFixa ? " O Centro de Custo Original e a Conta Original vêm do lançamento da Classificação e não se editam." : ""}
          </DialogDescription>
        </DialogHeader>
        {erro ? <p className="text-sm text-red-700">{erro}</p> : null}
        {pronto ? (
          <Formulario opcoes={opcoes.data!} registro={id ? registro.data! : null} origemFixa={origemFixa} onFechar={onFechar} />
        ) : erro ? null : (
          <div className="h-40 animate-pulse rounded-sm bg-gray-100" />
        )}
      </DialogContent>
    </Dialog>
  );
}
