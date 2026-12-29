"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";

import { quadroService, ROTULO_ORIGEM, type Movimentacao, type NovaMovimentacao } from "../../services/quadroService";
import { ROTULO_DO_TIPO, TIPOS_DO_COLABORADOR, type TipoDoColaborador } from "../../services/tiposDoColaborador";
import { rotuloDoMes } from "./CabecalhoDoQuadro";
import { QuadroVigenteDialog } from "./QuadroVigenteDialog";

const classeSelect = "h-9 w-full rounded-sm border border-gray-300 bg-white px-3 text-sm";

/** A data padrão: hoje, se for do mês da competência; senão, o primeiro dia dele. */
function dataPadrao(anoMes: string) {
  const hoje = new Date();
  const local = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  return local.startsWith(anoMes) ? local : `${anoMes}-01`;
}

/** A largura de um campo na grade de quatro colunas do modal (10/12/2026: a Matrícula e o Tipo com ¼). */
const LARGURA = { 1: "", 2: "sm:col-span-2", 4: "sm:col-span-4" } as const;

function Campo({
  id,
  rotulo,
  obrigatorio,
  descricao,
  children,
  largura = 2,
}: {
  id: string;
  rotulo: string;
  obrigatorio?: boolean;
  /** A explicação do campo, no balão do nome. */
  descricao?: string;
  children: React.ReactNode;
  largura?: 1 | 2 | 4;
}) {
  return (
    <div className={`min-w-0 space-y-1.5 ${LARGURA[largura]}`}>
      <Label htmlFor={id} descricao={descricao}>
        {rotulo}
        {obrigatorio ? <span className="text-red-700"> *</span> : null}
      </Label>
      {children}
    </div>
  );
}

/** A explicação do centro de custo, do tipo e do cargo: vêm da matrícula do quadro, conforme o Tipo de Movimentação. */
const DA_MATRICULA = "Na Demissão, vem da matrícula do quadro e fica bloqueado; na Atualização, vem dela e se edita; na Admissão, escolha-o.";

/**
 * O modal Nova Movimentação (06/11/2026): a Movimentação e a Classificação (13/11/2026, pedido do Adão: a movimentação primeiro;
 * desde 10/12/2026, a lista da Classificação traz as do Tipo de Movimentação da movimentação escolhida); a data (hoje, por padrão) e, ao lado, a Matrícula e o Tipo (10/12/2026,
 * pedido do Adão: os dois com ¼ da largura, a Matrícula com a lupa do Quadro de Lotação vigente); o centro de custo; o cargo; o motivo; e
 * a Origem e, ao lado dela, a Data de Admissão, sempre à mostra e editáveis só na movimentação do Tipo de Movimentação Demissão (o
 * cadastro, 09/12/2026, pedido do Adão).
 *
 * Pela matrícula (10/12/2026, pedido do Adão): o centro de custo, o tipo e o cargo vêm do colaborador do Quadro de Lotação vigente e
 * ficam bloqueados, salvo na Atualização (o Tipo de Movimentação do cadastro), em que vêm da matrícula e se editam. A Demissão e a
 * Atualização pedem uma matrícula do quadro; a Admissão, uma que não esteja nele (os três se escolhem). Nos tipos sem o Tipo de
 * Movimentação (as vagas), bloqueiam só se a matrícula estiver no quadro.
 *
 * Com `editando` (15/12/2026, pedido do Adão), o modal Editar Movimentação: os mesmos campos, preenchidos com os da movimentação, e as
 * mesmas regras, com o Quadro de Lotação vigente sem ela; a movimentação, a classificação, o centro e o cargo dela ficam nas listas
 * mesmo inativos.
 */
export function NovaMovimentacaoDialog({ anoMes, editando, onFechar }: { anoMes: string; editando?: Movimentacao; onFechar: () => void }) {
  const queryClient = useQueryClient();
  const opcoes = useQuery({ queryKey: ["quadro", "opcoes"], queryFn: quadroService.opcoes });
  const vigentes = useQuery({ queryKey: ["quadro", "vigentes", anoMes, editando?.id ?? null], queryFn: () => quadroService.vigentes(anoMes, editando?.id) });
  const [lupa, setLupa] = useState(false);
  const [inicial] = useState<NovaMovimentacao>(() =>
    editando
      ? {
          tipoMovimentacaoId: editando.tipoMovimentacaoId,
          classificacaoId: editando.classificacaoId,
          data: editando.data,
          centroCustoId: editando.centroCustoId,
          vinculo: editando.vinculo,
          funcaoId: editando.funcaoId,
          motivo: editando.motivo,
          origem: editando.origem,
          matricula: editando.matricula === null ? "" : String(editando.matricula),
          dataAdmissao: editando.dataAdmissao,
        }
      : {
          tipoMovimentacaoId: "",
          classificacaoId: null,
          data: dataPadrao(anoMes),
          centroCustoId: "",
          vinculo: "CLT",
          funcaoId: "",
          motivo: null,
          origem: null,
          matricula: "",
          dataAdmissao: null,
        },
  );
  const [v, setV] = useState<NovaMovimentacao>(inicial);
  const muda = (parte: Partial<NovaMovimentacao>) => setV((x) => ({ ...x, ...parte }));
  // As listas só têm os cadastros ativos: no Editar, a movimentação, a classificação, o centro e o cargo da movimentação entram nelas.
  const o = opcoes.data
    ? {
        ...opcoes.data,
        tipos: [
          ...opcoes.data.tipos,
          ...(editando && !opcoes.data.tipos.some((t) => t.id === editando.tipoMovimentacaoId)
            ? [{ id: editando.tipoMovimentacaoId, nome: editando.tipo, contagem: editando.contagem, natureza: editando.natureza, aprovacao: editando.aprovacao }]
            : []),
        ],
        classificacoes: [
          ...opcoes.data.classificacoes,
          ...(editando?.classificacaoId && editando.natureza && !opcoes.data.classificacoes.some((c) => c.id === editando.classificacaoId)
            ? [{ id: editando.classificacaoId, nome: editando.classificacao ?? "", natureza: editando.natureza }]
            : []),
        ],
        centros: [...opcoes.data.centros, ...(editando && !opcoes.data.centros.some((c) => c.id === editando.centroCustoId) ? [{ id: editando.centroCustoId, nome: editando.centroCusto }] : [])],
        funcoes: [...opcoes.data.funcoes, ...(editando && !opcoes.data.funcoes.some((f) => f.id === editando.funcaoId) ? [{ id: editando.funcaoId, nome: editando.funcao }] : [])],
      }
    : undefined;
  const tipo = o?.tipos.find((t) => t.id === v.tipoMovimentacaoId);
  const natureza = tipo?.natureza ?? null;
  // A Origem e a Data de Admissão só se editam na Demissão (o Tipo de Movimentação do cadastro, 09/12/2026).
  const desligamento = natureza === "DEMISSAO";
  const atualizacao = natureza === "ATUALIZACAO";
  // O colaborador da matrícula no Quadro de Lotação vigente.
  const doQuadroDe = (matricula: string) => (matricula ? vigentes.data?.itens.find((c) => String(c.matricula) === matricula) : undefined);
  const doQuadro = doQuadroDe(v.matricula);
  // Bloqueados: na Demissão (vazios até a matrícula do quadro) e, nos tipos sem o Tipo de Movimentação, com a matrícula do quadro.
  const travado = desligamento || (!natureza && !!doQuadro);
  const centroCustoId = travado ? (doQuadro?.centroCustoId ?? "") : v.centroCustoId;
  const vinculo = travado ? (doQuadro?.vinculo ?? "") : v.vinculo;
  const funcaoId = travado ? (doQuadro?.funcaoId ?? "") : v.funcaoId;
  // A matrícula traz o centro, o tipo e o cargo (na Admissão, nada: o colaborador é novo).
  const daMatricula = (matricula: string, naturezaDoTipo = natureza): Partial<NovaMovimentacao> => {
    const c = doQuadroDe(matricula);
    return c && naturezaDoTipo !== "ADMISSAO" ? { centroCustoId: c.centroCustoId, vinculo: c.vinculo, funcaoId: c.funcaoId } : {};
  };
  const aviso = !v.matricula || vigentes.isPending ? null : natureza === "ADMISSAO" && doQuadro ? "Já está no quadro." : (desligamento || atualizacao) && !doQuadro ? "Fora do quadro." : null;
  // As classificações do Tipo de Movimentação da movimentação escolhida (10/12/2026; sem ele, nenhuma).
  const classificacoes = (o?.classificacoes ?? []).filter((c) => !!natureza && c.natureza === natureza);
  // O centro e o cargo da matrícula entram na lista se estiverem inativos (a lista só tem os ativos).
  const centros = [...(o?.centros ?? []), ...(doQuadro && !o?.centros.some((c) => c.id === doQuadro.centroCustoId) ? [{ id: doQuadro.centroCustoId, nome: doQuadro.centroCusto }] : [])];
  const funcoes = [...(o?.funcoes ?? []), ...(doQuadro && !o?.funcoes.some((f) => f.id === doQuadro.funcaoId) ? [{ id: doQuadro.funcaoId, nome: doQuadro.funcao }] : [])];

  const registrar = useMutation({
    mutationFn: async () => {
      const m: NovaMovimentacao = {
        ...v,
        centroCustoId,
        vinculo: (vinculo || v.vinculo) as TipoDoColaborador,
        funcaoId,
        origem: desligamento ? v.origem : null,
        dataAdmissao: desligamento ? v.dataAdmissao : null,
      };
      if (editando) return (await quadroService.editarMovimentacao(editando.id, m)).status;
      await quadroService.registrar(anoMes, m);
      return null;
    },
    onSuccess: (status) => {
      toast.success(
        editando
          ? status === "PENDENTE"
            ? "Movimentação alterada e Pendente: aguarda a aprovação na aba Aprovações."
            : "Movimentação alterada."
          : tipo?.aprovacao === "MANUAL"
            ? "Movimentação registrada como Pendente: aguarda a aprovação na aba Aprovações."
            : "Movimentação registrada e aprovada.",
      );
      void queryClient.invalidateQueries({ queryKey: ["quadro"] });
      onFechar();
    },
  });
  // No Editar, o Gravar só com alguma mudança.
  const alterado = !editando || JSON.stringify({ ...v, motivo: v.motivo?.trim() || null }) !== JSON.stringify({ ...inicial, motivo: inicial.motivo?.trim() || null });
  const completo = v.tipoMovimentacaoId && v.data && centroCustoId && funcaoId && !aviso && (!desligamento || (v.origem && v.dataAdmissao)) && alterado;
  // Sem a Demissão, os dois campos ficam à mostra, desabilitados e vazios.
  const semTipo = !v.tipoMovimentacaoId;
  const classeBloqueavel = `${classeSelect} disabled:bg-gray-50 disabled:text-gray-500`;
  const vazioDoBloqueado = travado ? "Pela matrícula" : "Escolha…";

  return (
    <Dialog open onOpenChange={(aberto) => (!aberto ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle
            descricao={
              editando
                ? "Altera a movimentação, com as regras da Nova Movimentação. Na de aprovação Manual, a reprovada, e a aprovada com outra movimentação, matrícula, centro de custo, tipo ou cargo, voltam a Pendente."
                : "Registra uma movimentação do mês. Com o modelo de aprovação Manual, ela fica Pendente até ser aprovada na aba Aprovações; com o Automático, vale ao gravar."
            }
          >
            {editando ? "Editar Movimentação" : "Nova Movimentação"}
          </DialogTitle>
          <DialogDescription>Competência {rotuloDoMes(anoMes)}</DialogDescription>
        </DialogHeader>
        {opcoes.isPending ? (
          <div className="h-40 animate-pulse rounded-sm bg-gray-100" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-4">
            <Campo id="mov-tipo" rotulo="Movimentação" obrigatorio descricao="O tipo da movimentação, do cadastro Movimentações (Cadastros Auxiliares). O Tipo de Movimentação dele decide os campos que se editam.">
              <select
                id="mov-tipo"
                value={v.tipoMovimentacaoId}
                onChange={(e) => {
                  // A classificação fica só se for do Tipo de Movimentação da nova; a Origem e a Data de Admissão, só na Demissão; a matrícula traz o
                  // centro, o tipo e o cargo (fora da Admissão).
                  const classificacao = o?.classificacoes.find((c) => c.id === v.classificacaoId);
                  const novo = o?.tipos.find((t) => t.id === e.target.value)?.natureza ?? null;
                  muda({
                    tipoMovimentacaoId: e.target.value,
                    classificacaoId: classificacao && classificacao.natureza === novo ? v.classificacaoId : null,
                    ...(novo === "DEMISSAO" ? {} : { origem: null, dataAdmissao: null }),
                    ...daMatricula(v.matricula, novo),
                  });
                }}
                className={classeSelect}
              >
                <option value="">Escolha…</option>
                {o?.tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="mov-classificacao" rotulo="Classificação" descricao="Os motivos padronizados do Tipo de Movimentação da movimentação escolhida, do cadastro Classificações (Cadastros Auxiliares).">
              <select
                id="mov-classificacao"
                value={v.classificacaoId ?? ""}
                onChange={(e) => muda({ classificacaoId: e.target.value || null })}
                disabled={!classificacoes.length}
                className={classeBloqueavel}
              >
                <option value="">{!v.tipoMovimentacaoId ? "Escolha a movimentação antes" : classificacoes.length ? "—" : "Nenhuma para esta movimentação"}</option>
                {classificacoes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="mov-data" rotulo="Data da Movimentação" obrigatorio descricao="Um dia do mês da competência.">
              <Input id="mov-data" type="date" value={v.data} min={`${anoMes}-01`} max={`${anoMes}-31`} onChange={(e) => muda({ data: e.target.value })} className="rounded-sm" />
            </Campo>
            {/* A Matrícula com a lupa do Quadro de Lotação vigente e, ao lado, o Tipo, os dois com ¼ da largura (10/12/2026, pedido do Adão). */}
            <Campo
              id="mov-matricula"
              rotulo="Matrícula"
              obrigatorio={desligamento || atualizacao}
              largura={1}
              descricao="Pela matrícula, o SIG traz o centro de custo, o tipo e o cargo do colaborador no Quadro de Lotação vigente; a lupa abre o quadro. Na Demissão e na Atualização, ela precisa estar no quadro; na Admissão, não pode estar."
            >
              <div className="flex gap-1.5">
                <Input
                  id="mov-matricula"
                  inputMode="numeric"
                  maxLength={10}
                  value={v.matricula}
                  // Só os algarismos: a matrícula é um número inteiro.
                  onChange={(e) => {
                    const matricula = e.target.value.replace(/\D/g, "");
                    muda({ matricula, ...daMatricula(matricula) });
                  }}
                  className="min-w-0 flex-1 rounded-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0 rounded-sm"
                  onClick={() => setLupa(true)}
                  disabled={vigentes.isPending}
                  aria-label="Consultar o Quadro de Lotação vigente"
                  title="Consultar o Quadro de Lotação vigente"
                >
                  <Search className="size-4" />
                </Button>
              </div>
              {aviso ? <p className="text-xs text-red-700">{aviso}</p> : null}
            </Campo>
            <Campo id="mov-vinculo" rotulo="Tipo" obrigatorio largura={1} descricao={`CLT, PJ, Aprendiz ou Estagiário. ${DA_MATRICULA}`}>
              <select
                id="mov-vinculo"
                value={vinculo}
                disabled={travado}
                onChange={(e) => muda({ vinculo: e.target.value as TipoDoColaborador })}
                className={classeBloqueavel}
              >
                {vinculo ? null : <option value="">{vazioDoBloqueado}</option>}
                {TIPOS_DO_COLABORADOR.map((t) => (
                  <option key={t} value={t}>
                    {ROTULO_DO_TIPO[t]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="mov-centro" rotulo="Centro de Custo" obrigatorio largura={4} descricao={DA_MATRICULA}>
              <select id="mov-centro" value={centroCustoId} disabled={travado} onChange={(e) => muda({ centroCustoId: e.target.value })} className={classeBloqueavel}>
                <option value="">{vazioDoBloqueado}</option>
                {centros.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="mov-funcao" rotulo="Cargo" obrigatorio largura={4} descricao={DA_MATRICULA}>
              <select id="mov-funcao" value={funcaoId} disabled={travado} onChange={(e) => muda({ funcaoId: e.target.value })} className={classeBloqueavel}>
                <option value="">{vazioDoBloqueado}</option>
                {funcoes.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="mov-motivo" rotulo="Motivo da Movimentação" largura={4}>
              <textarea
                id="mov-motivo"
                rows={3}
                value={v.motivo ?? ""}
                onChange={(e) => muda({ motivo: e.target.value })}
                className="w-full rounded-sm border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </Campo>
            {/* Sempre à mostra; editáveis (e obrigatórias) só na Demissão (09/12/2026, pedido do Adão). */}
            <Campo id="mov-origem" rotulo="Origem" obrigatorio={desligamento} descricao="Iniciativa da Empresa ou Pedido do Colaborador. Só se preenche na Demissão, em que é obrigatória.">
              <select
                id="mov-origem"
                value={v.origem ?? ""}
                disabled={!desligamento}
                onChange={(e) => muda({ origem: (e.target.value || null) as NovaMovimentacao["origem"] })}
                className={classeBloqueavel}
              >
                <option value="">{desligamento ? "Escolha…" : semTipo ? "Escolha o tipo antes" : "Só na Demissão"}</option>
                {Object.entries(ROTULO_ORIGEM).map(([valor, rotulo]) => (
                  <option key={valor} value={valor}>
                    {rotulo}
                  </option>
                ))}
              </select>
            </Campo>
            {/* Depois da Origem, a Data de Admissão do colaborador desligado (até a data da movimentação). */}
            <Campo
              id="mov-admissao"
              rotulo="Data de Admissão"
              obrigatorio={desligamento}
              descricao="A admissão do colaborador desligado, até a data da movimentação. Só se preenche na Demissão: com ela, o SIG grava o tempo de empresa, que os filtros do Painel de Bordo usam."
            >
              <Input
                id="mov-admissao"
                type="date"
                value={v.dataAdmissao ?? ""}
                max={v.data || undefined}
                disabled={!desligamento}
                onChange={(e) => muda({ dataAdmissao: e.target.value || null })}
                className="rounded-sm disabled:bg-gray-50"
              />
            </Campo>
          </div>
        )}
        {registrar.isError ? (
          <p className="text-sm text-red-700">{mensagemDeErro(registrar.error, editando ? "Não foi possível alterar a movimentação." : "Não foi possível registrar a movimentação.")}</p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!completo || registrar.isPending} onClick={() => registrar.mutate()}>
            {registrar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
        {lupa && vigentes.data ? (
          <QuadroVigenteDialog
            anoMes={anoMes}
            colaboradores={vigentes.data.itens}
            onEscolher={(c) => {
              const matricula = String(c.matricula);
              muda({ matricula, ...daMatricula(matricula) });
              setLupa(false);
            }}
            onFechar={() => setLupa(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
