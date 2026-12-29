"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";
import { mudancasDeAtribuicaoService, type AcaoDoCenario, type PendenciasDaEstrutura } from "@/app/cadastros-gerais/services/mudancasDeAtribuicaoService";

/**
 * As Pendências das mudanças de atribuição (10/12/2026, pedido do Adão): trocar a Atribuição de uma conta na Estrutura da DRE muda as
 * regras na hora (premissas, centros, índices, créditos, verificações), mas os valores gravados — a DRE apurada das competências e a
 * DRE dos cenários — só mudam pelos passos guiados: a competência fechada é reaberta, apurada e fechada de novo (nenhuma fechada se
 * reapura sem ser reaberta), e cada cenário é atualizado, tem só os subtotais refeitos ou fica como está.
 */

const CHAVE = ["cadastros", "estrutura-dre", "pendencias"];
type Cenario = PendenciasDaEstrutura["cenarios"][number];
type Competencia = PendenciasDaEstrutura["competencias"][number];

const ROTULO_DA_ACAO: Record<AcaoDoCenario, string> = { ATUALIZAR: "Atualizar", SUBTOTAIS: "Refazer Subtotais", MANTER: "Manter" };
const SITUACAO: Record<string, string> = { FECHADA: "Fechada", ABERTA: "Aberta", EM_CONFERENCIA: "Em Conferência" };

const EXPLICACAO_DA_ACAO: Record<AcaoDoCenario, string> = {
  ATUALIZAR:
    "A referência é carregada de novo, mantendo os meses (só as Médias de Referência mudam); as Médias de Referência das contas que mudaram, agora nos centros de custo, vão aos doze meses; nas premissas delas e das contas de mesmo nome dos outros departamentos (CP, CSM e CSC), a média nova entra nos meses vazios ou iguais à média de antes (os digitados ficam); e o cenário é recalculado. Fica no Histórico.",
  SUBTOTAIS:
    "Em cada visão e mês, o valor das contas que mudaram sai do subtotal da atribuição de antes e entra no da nova. As contas, os outros subtotais e os totais ficam como estão. Fica no Histórico.",
  MANTER: "O cenário fica como está (por exemplo, uma versão congelada, como histórico) e sai das pendências. Fica no Histórico.",
};

function textoDoResultado(acao: AcaoDoCenario, r: Awaited<ReturnType<typeof mudancasDeAtribuicaoService.conduzir>>) {
  if (acao === "MANTER") return `${r.cenario}: mantido como está.`;
  if (acao === "SUBTOTAIS") return `${r.cenario}: subtotais refeitos (${r.movidos ?? 0} ${plural(r.movidos ?? 0, "valor movido", "valores movidos")}).`;
  const partes = [
    r.realocadas ? `${r.realocadas} ${plural(r.realocadas, "movimentação sem centro pelo padrão", "movimentações sem centro pelo padrão")}` : null,
    `${r.linhasCentros ?? 0} ${plural(r.linhasCentros ?? 0, "linha dos centros", "linhas dos centros")} e ${r.linhasPremissas ?? 0} ${plural(r.linhasPremissas ?? 0, "premissa", "premissas")} com a média nos meses`,
    r.digitados ? `${r.digitados} ${plural(r.digitados, "mês digitado ficou", "meses digitados ficaram")}` : null,
  ].filter(Boolean);
  return `${r.cenario}: atualizado (${partes.join("; ")}) e recalculado.`;
}

export function PendenciasDaEstrutura({ podeConduzir }: { podeConduzir: boolean }) {
  const queryClient = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [competencias, setCompetencias] = useState<Competencia[] | null>(null);
  const [justificativa, setJustificativa] = useState("");
  const [cenario, setCenario] = useState<{ c: Cenario; acao: AcaoDoCenario } | null>(null);
  const [aplicarPadrao, setAplicarPadrao] = useState(true);
  const [andamento, setAndamento] = useState<string | null>(null);

  const consulta = useQuery({ queryKey: CHAVE, queryFn: mudancasDeAtribuicaoService.pendencias });
  const p = consulta.data;
  const atualizar = () => atualizarCompetencia(queryClient);

  // As competências em ordem (a mais antiga primeiro): a apuração de cada mês usa o saldo do estoque do anterior.
  const reapurar = useMutation({
    mutationFn: async ({ lista, texto }: { lista: Competencia[]; texto: string }) => {
      const feitas: string[] = [];
      for (const c of [...lista].sort((a, b) => a.ano - b.ano || a.mes - b.mes)) {
        setAndamento(`Reapurando ${c.rotulo}…`);
        const r = await mudancasDeAtribuicaoService.reapurar(c.ano, c.mes, texto);
        feitas.push(r.fechada ? `${r.competencia} reaberta, apurada e fechada` : r.reaberta ? `${r.competencia} reaberta e apurada, mas não fechou (${r.motivos.join(" ")})` : `${r.competencia} apurada`);
      }
      return feitas;
    },
    onSuccess: (feitas) => {
      toast.success(`${feitas.join("; ")}.`);
      setCompetencias(null);
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível reapurar.")),
    onSettled: () => {
      setAndamento(null);
      atualizar();
    },
  });

  const conduzir = useMutation({
    mutationFn: ({ c, acao }: { c: Cenario; acao: AcaoDoCenario }) => mudancasDeAtribuicaoService.conduzir(c.id, acao, aplicarPadrao),
    onSuccess: (r, { acao }) => {
      toast.success(textoDoResultado(acao, r));
      setCenario(null);
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível concluir o passo do cenário.")),
    onSettled: () => atualizar(),
  });

  if (!p || (!p.competencias.length && !p.cenarios.length)) return null;
  const abrirCompetencias = (lista: Competencia[]) => {
    setJustificativa(`Mudança de atribuição na Estrutura da DRE: ${[...new Set(lista.flatMap((c) => c.contas))].join("; ")}.`.slice(0, 500));
    setCompetencias(lista);
  };
  const fechadas = (lista: Competencia[]) => lista.filter((c) => c.status === "FECHADA").length;

  return (
    <>
      <div
        data-tour="pendencias-da-estrutura"
        className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700"
      >
        <p>
          Mudanças de atribuição com pendências:{" "}
          {p.competencias.length ? `${p.competencias.length} ${plural(p.competencias.length, "competência para reapurar", "competências para reapurar")}` : null}
          {p.competencias.length && p.cenarios.length ? " e " : null}
          {p.cenarios.length ? `${p.cenarios.length} ${plural(p.cenarios.length, "cenário para conduzir", "cenários para conduzir")}` : null}. Os valores gravados só
          mudam por estes passos.
        </p>
        <Button size="sm" onClick={() => setAberto(true)}>
          Pendências
        </Button>
      </div>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle descricao="As contas que trocaram de atribuição na Estrutura da DRE e o que ainda tem os valores gravados com a atribuição de antes: as competências para reapurar e os cenários para conduzir.">
              Pendências das Mudanças de Atribuição
            </DialogTitle>
          </DialogHeader>

          <section className="space-y-2">
            <h3 className="text-sm font-bold text-gray-800">Mudanças</h3>
            <ul className="space-y-1 text-sm text-gray-700">
              {p.mudancas.map((m) => (
                <li key={m.id}>
                  {m.conta}: {m.de} → {m.para} <span className="text-xs text-gray-500">({new Date(m.criadoEm).toLocaleString("pt-BR")})</span>
                </li>
              ))}
            </ul>
          </section>

          {p.competencias.length ? (
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  data-balao="As apuradas antes da mudança e com valor nas contas. Reapurar reabre a fechada (com a justificativa), apura com os Cadastros Gerais atuais e fecha de novo; a aberta só é apurada."
                  className="cursor-help text-sm font-bold text-gray-800"
                >
                  Competências
                </h3>
                {podeConduzir && p.competencias.length > 1 ? (
                  <Button size="sm" variant="outline" disabled={reapurar.isPending} onClick={() => abrirCompetencias(p.competencias)}>
                    Reapurar Todas
                  </Button>
                ) : null}
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                    <th className="py-1.5 pr-3 font-medium">Competência</th>
                    <th className="py-1.5 pr-3 font-medium">Situação</th>
                    <th className="py-1.5 pr-3 font-medium">Contas</th>
                    <th className="py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {p.competencias.map((c) => (
                    <tr key={c.rotulo} className="border-b border-gray-100 align-top">
                      <td className="py-2 pr-3 whitespace-nowrap">{c.rotulo}</td>
                      <td className="py-2 pr-3 whitespace-nowrap text-gray-600">{SITUACAO[c.status] ?? c.status}</td>
                      <td className="py-2 pr-3 text-xs text-gray-600">{c.contas.join("; ")}</td>
                      <td className="py-2 text-right">
                        {podeConduzir ? (
                          <Button size="sm" variant="outline" disabled={reapurar.isPending} onClick={() => abrirCompetencias([c])}>
                            Reapurar
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {p.cenarios.length ? (
            <section className="space-y-2">
              <h3
                data-balao="Os cenários com valores nas contas. Atualizar: os analíticos abertos com referência (conduza antes o cenário que é a referência de outro, e congele-o). Refazer Subtotais: só os subtotais das duas atribuições. Manter: o cenário fica como está."
                className="cursor-help text-sm font-bold text-gray-800"
              >
                Cenários
              </h3>
              <p className="text-xs text-gray-500">A sugestão de cada cenário vem marcada em amarelo.</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                    <th className="py-1.5 pr-3 font-medium">Cenário</th>
                    <th className="py-1.5 pr-3 font-medium">Situação</th>
                    <th className="py-1.5 pr-3 font-medium">Referência</th>
                    <th className="py-1.5 pr-3 font-medium">Contas</th>
                    <th className="py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {p.cenarios.map((c) => (
                    <tr key={c.id} className="border-b border-gray-100 align-top">
                      <td className="py-2 pr-3">
                        {c.nome} <span className="text-xs text-gray-500">({c.tipo === "ANALITICO" ? "Analítico" : "Sintético"}, {c.ano})</span>
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap text-gray-600">{[c.congelado ? "Congelado" : "Aberto", c.marcado ? "Marcado" : null].filter(Boolean).join(", ")}</td>
                      <td className="py-2 pr-3 text-xs text-gray-600">{c.referencia ?? "—"}</td>
                      <td className="py-2 pr-3 text-xs text-gray-600">{c.contas.join("; ")}</td>
                      <td className="py-2 text-right">
                        {podeConduzir ? (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {c.acoes.map((a) => (
                              <Button key={a} size="sm" variant={a === c.sugerida ? "default" : "outline"} disabled={conduzir.isPending} onClick={() => setCenario({ c, acao: a })}>
                                {ROTULO_DA_ACAO[a]}
                              </Button>
                            ))}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}
        </DialogContent>
      </Dialog>

      {competencias ? (
        <ConfirmacaoDialog
          titulo={competencias.length === 1 ? `Reapurar ${competencias[0].rotulo}` : `Reapurar ${competencias.length} Competências`}
          descricao={
            fechadas(competencias)
              ? `${fechadas(competencias)} ${plural(fechadas(competencias), "competência fechada é reaberta", "competências fechadas são reabertas")} com a Justificativa da Reabertura, ${plural(fechadas(competencias), "apurada", "apuradas")} com os Cadastros Gerais atuais e ${plural(fechadas(competencias), "fechada", "fechadas")} de novo; as abertas só são apuradas. A ordem é da mais antiga para a mais recente.`
              : "As competências são apuradas com os Cadastros Gerais atuais, da mais antiga para a mais recente."
          }
          acao="Reapurar"
          acaoPendente={andamento ?? "Reapurando…"}
          pendente={reapurar.isPending}
          destrutiva={false}
          onConfirmar={() => reapurar.mutate({ lista: competencias, texto: justificativa })}
          onFechar={() => (reapurar.isPending ? undefined : setCompetencias(null))}
        >
          {fechadas(competencias) ? (
            <label className="block space-y-1 text-sm text-gray-700">
              <span className="font-medium">Justificativa da Reabertura</span>
              <textarea
                className="block w-full rounded-sm border border-gray-300 px-2 py-1.5 text-sm"
                rows={3}
                maxLength={500}
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
              />
            </label>
          ) : null}
        </ConfirmacaoDialog>
      ) : null}

      {cenario ? (
        <ConfirmacaoDialog
          titulo={`${ROTULO_DA_ACAO[cenario.acao]}: ${cenario.c.nome}`}
          descricao={EXPLICACAO_DA_ACAO[cenario.acao]}
          acao={ROTULO_DA_ACAO[cenario.acao]}
          acaoPendente="Conduzindo…"
          pendente={conduzir.isPending}
          destrutiva={false}
          onConfirmar={() => conduzir.mutate(cenario)}
          onFechar={() => (conduzir.isPending ? undefined : setCenario(null))}
        >
          {cenario.acao === "ATUALIZAR" && cenario.c.referencia === "Resultado realizado" ? (
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" className="mt-0.5" checked={aplicarPadrao} onChange={(e) => setAplicarPadrao(e.target.checked)} />
              <span>Aplicar o padrão nas movimentações sem centro de custo das contas que mudaram (as sem decisão nas Realocações).</span>
            </label>
          ) : null}
        </ConfirmacaoDialog>
      ) : null}
    </>
  );
}
