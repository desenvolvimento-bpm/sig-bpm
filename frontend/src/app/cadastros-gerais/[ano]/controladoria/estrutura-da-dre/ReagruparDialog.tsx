"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { plural } from "@/lib/texto";

import type { PlanoReagrupar } from "@/app/cadastros-gerais/services/edicaoService";
import { metodologiaPorExtenso } from "@/app/cadastros-gerais/components/metodologiaDaDRE";
import { NOME_DO_PAPEL } from "./arrastarNaEstrutura";

type Escolha = { atualizarClassificacoes: boolean; vazio: "INATIVAR" | "EXCLUIR" | null };

/**
 * O modal do arrastar que reagrupa (20/12/2026, base teste 3600): o que muda na Estrutura da DRE antes de gravar — de onde a linha
 * sai e onde entra, o grupo novo, as somas, o Grupo e a Atribuição das linhas, as Unidades —, a pergunta das classificações das
 * Contas de Resultado e, quando a soma de antes fica vazia, Cancelar, Inativar ou Excluir.
 */
/** `nomesDasLinhas`: o nome de cada linha pelo código, para as Metodologias das Somas por extenso (21/12/2026, base teste 3600). */
export function ReagruparDialog({
  plano,
  nomesDasLinhas,
  gravando,
  onCancelar,
  onConfirmar,
}: {
  plano: PlanoReagrupar;
  nomesDasLinhas: Map<string, string>;
  gravando: boolean;
  onCancelar: () => void;
  onConfirmar: (e: Escolha) => void;
}) {
  const [classificacoes, setClassificacoes] = useState(true);
  const nomes = (us: number[]) => us.map((u) => plano.nomesDasUnidades[u] ?? String(u)).join(", ");
  const temClassificacoes = plano.classificacoes.contas > 0 || plano.classificacoes.centros.length > 0 || plano.classificacoes.departamentos.length > 0;
  const papel = NOME_DO_PAPEL[plano.linha.papel] ?? "a linha";
  const de = plano.de.map((d) => d.descricao).join(" e ");
  const confirmar = (vazio: Escolha["vazio"]) => onConfirmar({ atualizarClassificacoes: temClassificacoes && classificacoes, vazio });
  const papelDoVazio = plano.vazio ? (NOME_DO_PAPEL[plano.vazio.papel] ?? "a linha") : "";

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !gravando && onCancelar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle descricao="O que muda na Estrutura da DRE ao mover a linha, antes de gravar: as somas, o Grupo e a Atribuição das linhas, as Unidades e as classificações. As competências apuradas e ainda não fechadas pedem reapurar; as fechadas ficam com os valores de quando foram apuradas até serem reabertas e reapuradas.">
            Mover Linha da DRE
          </DialogTitle>
          <DialogDescription>
            {papel.charAt(0).toUpperCase() + papel.slice(1)} {plano.linha.descricao} ({plano.linha.codigo}) {de ? `sai de ${de} e ` : ""}entra em{" "}
            {plano.novoGrupo ? `${plano.novoGrupo.descricao}, um grupo novo de ${plano.para?.descricao}` : plano.para?.descricao}, com as linhas de dentro dele.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm text-gray-800">
          {plano.novoGrupo ? (
            <section className="space-y-1">
              <h3 className="font-semibold text-gray-900">Grupo Novo</h3>
              <p>
                {plano.para?.descricao} não tem o grupo da atribuição da conta: o SIG cria {plano.novoGrupo.descricao} (
                <code className="text-xs">{plano.novoGrupo.codigo}</code>), com a conta dentro.
              </p>
            </section>
          ) : null}

          {plano.campos.length ? (
            <section className="space-y-1">
              <h3 className="font-semibold text-gray-900">Grupo e Atribuição</h3>
              <p>
                {plano.campos.length} {plural(plano.campos.length, "linha passa", "linhas passam")} a{" "}
                {plano.campos[0].para.grupoSigla}
                {plano.linha.papel === "CONTA" && plano.campos[0].para.atribuicaoSigla ? ` · ${plano.campos[0].para.atribuicaoSigla}` : ""} (o Código não
                muda).
                {plano.mudancaDeAtribuicao
                  ? ` A Atribuição passa de ${plano.mudancaDeAtribuicao.de.nome} para ${plano.mudancaDeAtribuicao.para.nome}: as competências apuradas e os cenários com valores na conta vão para as Pendências.`
                  : ""}
              </p>
            </section>
          ) : null}

          <section className="space-y-1">
            <h3 className="font-semibold text-gray-900">Somas</h3>
            <ul className="space-y-1">
              {[...new Map([...plano.expressoes, ...(plano.vazio?.expressoesSemEle ?? [])].map((x) => [x.id, x])).values()].map((x) => (
                  <li key={x.id} className="text-xs text-gray-700">
                    <span className="font-medium text-gray-900">{x.descricao}</span>: {x.para ? metodologiaPorExtenso(x.para, nomesDasLinhas) : "—"}
                  </li>
                ))}
            </ul>
          </section>

          {plano.unidades.length ? (
            <section className="space-y-1">
              <h3 data-balao="As somas que recebem as linhas passam a aparecer também nas unidades delas." className="cursor-help font-semibold text-gray-900">
                Unidades
              </h3>
              <ul className="space-y-0.5 text-xs text-gray-700">
                {plano.unidades.map((u) => (
                  <li key={u.id}>
                    <span className="font-medium text-gray-900">{u.descricao}</span>: + {nomes(u.ganha)}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {temClassificacoes ? (
            <section className="space-y-1">
              <h3 className="font-semibold text-gray-900">Classificações</h3>
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={classificacoes} onChange={(e) => setClassificacoes(e.target.checked)} className="mt-0.5 size-4 accent-black" />
                <span>
                  Atualizar também as classificações das Contas de Resultado: {plano.classificacoes.contas}{" "}
                  {plural(plano.classificacoes.contas, "conta contábil passa", "contas contábeis passam")} ao Departamento e à Atribuição novos
                  {plano.classificacoes.centros.length
                    ? `, e ${plural(plano.classificacoes.centros.length, "o centro de custo", "os centros de custo")} ${plano.classificacoes.centros.join(", ")} ao Departamento novo`
                    : ""}
                  {plano.classificacoes.departamentos.length
                    ? `; no cadastro Departamentos, ${plano.classificacoes.departamentos.join("; ")}`
                    : ""}
                  . As competências ainda não apuradas se reclassificam.
                </span>
              </label>
            </section>
          ) : null}

          {plano.vazio ? (
            <p className="rounded-sm border border-gray-200 border-l-4 border-l-red-600 bg-white px-3 py-2">
              {papelDoVazio.charAt(0).toUpperCase() + papelDoVazio.slice(1)} {plano.vazio.descricao} ({plano.vazio.codigo}) fica sem nenhuma linha na soma:
              inative-o ou exclua-o (ele sai também das somas que o tinham).
              {plano.vazioMotivo ? ` ${plano.vazioMotivo}` : ""}
              {plano.vazioNosIndicadores.length
                ? ` ${plural(plano.vazioNosIndicadores.length, "O indicador", "Os indicadores")} ${plano.vazioNosIndicadores.join(", ")} ${plural(plano.vazioNosIndicadores.length, "cita", "citam")} ${plano.vazio.descricao}: sem ele, ${plural(plano.vazioNosIndicadores.length, "fica", "ficam")} sem esse valor; troque a fórmula em Cadastros Gerais › Analítico.`
                : ""}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={gravando} onClick={onCancelar}>
            Cancelar
          </Button>
          {plano.vazio ? (
            <>
              <Button variant="outline" disabled={gravando} onClick={() => confirmar("INATIVAR")}>
                Inativar
              </Button>
              <span title={plano.vazioMotivo ?? undefined}>
                <Button disabled={gravando || !plano.vazioPodeExcluir} onClick={() => confirmar("EXCLUIR")}>
                  Excluir
                </Button>
              </span>
            </>
          ) : (
            <Button disabled={gravando} onClick={() => confirmar(null)}>
              Mover
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
