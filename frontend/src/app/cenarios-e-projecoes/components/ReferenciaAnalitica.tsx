"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RefreshCw, Shuffle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { plural } from "@/lib/texto";

import { cenariosService, type Cenario, type DetalheDaReferencia } from "../services/cenariosService";
import { AvisoMarcado, estaTravado } from "./AvisoMarcado";
import { botaoPrimario, classeSelect, Erro } from "./CenarioDialog";
import { Destaque, LinhaVazia, TabelaComDestaque, TD } from "./DestaqueDaAba";
import { descreverFechadas } from "./descreverFechadas";
import { BotaoApagarValores, BotaoReplicarMedias, useEditaTodasAsAbas } from "./PlanilhaPremissas";
import { RealocacoesDialog } from "./RealocacoesDialog";
import { anoDaOrigem, dataHora, faixa, MenuDaLinha, MESES, OpcoesDaReferencia, origemDoRealizado, textoDosMeses, useOrigensDaReferencia } from "./referencias";

const abrev = (m: number) => MESES[m - 1].slice(0, 3);
type Escolha = { origem: string; modo: "MES_A_MES" | "MEDIA"; de: number | null; ate: number | null; importarQuadro: boolean; manterMeses: boolean };
type DoAnalitico = Extract<DetalheDaReferencia, { tipo: "REALIZADO" | "CENARIO" }>;

/**
 * A referência de um cenário analítico (14/10/2026): outro cenário analítico com a versão congelada (as premissas, os centros de custo, os
 * investimentos e os indicadores dele) ou o resultado realizado de um exercício — Média do Período ou Mês a Mês —, que carrega as Médias
 * de Referência das premissas, os grupos de centros de custo, a depreciação base, o extra-operacional e os indicadores. Desde 18/12/2026
 * (pedido do Adão: "também mude para uma tabela em Configurações / Cenário, mas ainda com apenas uma referência"), uma tabela de uma
 * linha em Configurações / Cenário, como a dos sintéticos: a Referência, o Tipo de Importação, o Quadro de Lotação e o Manter Valores dos
 * Meses (Sim ou Não), as Movimentações Fora do Padrão (a quantidade de contas, só na carga do realizado) e a carga; no botão Ação da
 * linha, Editar (o modal da referência), Recarregar e Realocar. Na barra, Incluir Referência (sem referência), Replicar Médias e Apagar
 * Valores.
 */
export function ReferenciaAnalitica({ cenario, podeEditar = true, aviso }: { cenario: Cenario; podeEditar?: boolean; aviso?: string }) {
  const queryClient = useQueryClient();
  const origens = useOrigensDaReferencia(cenario, ["ANALITICO"]);
  const travado = estaTravado(cenario);
  const edita = podeEditar && !travado;
  const editaTodasAsAbas = useEditaTodasAsAbas();
  const d = cenario.referenciaDetalhe && cenario.referenciaDetalhe.tipo !== "COMPOSTA" ? (cenario.referenciaDetalhe as DoAnalitico) : null;
  const temReferencia = !!d || !!cenario.nomeArquivo;
  const [modal, setModal] = useState<{ titulo: string; inicial: Escolha } | null>(null);
  const [realocando, setRealocando] = useState(false);
  const [avisos, setAvisos] = useState<string[]>([]);
  // A carga do realizado: Média do Período (o padrão) ou Mês a Mês; a do cenário é a cópia dele. As antigas (sem o modo gravado) pelo nome.
  const media = d?.tipo === "REALIZADO" ? (d.modo ?? (/^Médias?/i.test(cenario.nomeArquivo ?? "") ? "MEDIA" : "MES_A_MES")) === "MEDIA" : false;
  const escolhaGravada: Escolha | null =
    d?.tipo === "REALIZADO"
      ? { origem: origemDoRealizado(d.ano), modo: media ? "MEDIA" : "MES_A_MES", de: d.de ?? d.meses[0] ?? null, ate: d.ate ?? d.meses[d.meses.length - 1] ?? null, importarQuadro: d.importarQuadro ?? false, manterMeses: d.manterMeses ?? false }
      : d?.tipo === "CENARIO"
        ? { origem: d.cenarioId, modo: "MES_A_MES", de: null, ate: null, importarQuadro: false, manterMeses: d.manterMeses ?? false }
        : null;
  const novaEscolha: Escolha = { origem: origens.anos[0] ? origemDoRealizado(origens.anos[0]) : (origens.cenarios[0]?.id ?? ""), modo: "MEDIA", de: null, ate: null, importarQuadro: false, manterMeses: false };
  // A origem gravada ainda se carrega? O realizado com competências fechadas, ou o cenário ainda congelado (o servidor recusa os outros):
  // sem ela, o Editar começa na primeira origem da lista, e o Recarregar não aparece.
  const anoGravado = escolhaGravada ? anoDaOrigem(escolhaGravada.origem) : null;
  const origemDisponivel = !!escolhaGravada && (anoGravado !== null ? origens.anos.includes(anoGravado) : origens.cenarios.some((c) => c.id === escolhaGravada.origem));
  const paraEditar: Escolha = escolhaGravada ? (origemDisponivel ? escolhaGravada : { ...escolhaGravada, origem: novaEscolha.origem, modo: novaEscolha.modo }) : novaEscolha;
  const nomeDaReferencia = d?.tipo === "REALIZADO" ? `Realizado ${d.ano}` : d?.tipo === "CENARIO" ? (origens.nomeDoId(d.cenarioId) ?? cenario.nomeArquivo ?? "Cenário") : (cenario.nomeArquivo ?? "");
  const importacao =
    d?.tipo === "REALIZADO"
      ? media
        ? `Média do Período (${d.meses.length ? textoDosMeses(d.meses) : "—"})`
        : `Mês a Mês (${d.meses.length ? textoDosMeses(d.meses) : "—"})`
      : d?.tipo === "CENARIO"
        ? "Cópia do Cenário"
        : "—";
  const simOuNao = (v: boolean | undefined) => (v === undefined ? "—" : v ? "Sim" : "Não");
  const movimentacoes = cenario.realocacoes?.movimentacoes.length ?? 0;
  const colunas = [
    { rotulo: "Referência", largura: 300 },
    { rotulo: "Tipo de Importação", largura: 300 },
    { rotulo: "Quadro de Lotação", largura: 150 },
    { rotulo: "Manter Valores dos Meses", largura: 190 },
    { rotulo: "Movimentações Fora do Padrão", largura: 220 },
    { rotulo: "Carregada em", largura: 170 },
    { rotulo: "", largura: 64 },
  ];
  const destaque = (
    <Destaque
      titulo="Referência"
      descricao="A base das premissas do cenário, uma só: o resultado realizado de um exercício ou outro cenário analítico com a versão congelada. Ela carrega as Médias de Referência das premissas, dos centros de custo, da depreciação, do extra-operacional e dos indicadores."
      texto={temReferencia ? "1 referência" : "Nenhuma referência"}
      abaixo={
        avisos.length ? (
          <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
            <p className="font-medium text-gray-900">Avisos da Referência Carregada</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        ) : null
      }
    >
      {edita ? (
        <Button
          type="button"
          className={botaoPrimario}
          disabled={temReferencia}
          title={temReferencia ? "O cenário analítico tem uma referência só: use Editar, no botão Ação da linha" : undefined}
          onClick={() => setModal({ titulo: "Incluir Referência", inicial: novaEscolha })}
        >
          <Plus className="size-4" />
          Incluir Referência
        </Button>
      ) : null}
      {/* O Replicar Médias e o Apagar Valores (12/11/2026; desde 18/12/2026, na barra da tabela): mexem nos meses de todas as abas das premissas. */}
      {/* As Contas Bloqueadas (28/12/2026, Configurações / Linhas da DRE): só quem criou o cenário e o Administrador as replicam ou apagam. */}
      {edita && editaTodasAsAbas ? <BotaoReplicarMedias id={cenario.id} podeBloqueadas={cenario.podeMudarVisualizacao} /> : null}
      {edita && editaTodasAsAbas ? <BotaoApagarValores id={cenario.id} podeBloqueadas={cenario.podeMudarVisualizacao} /> : null}
    </Destaque>
  );

  return (
    <div className="space-y-3">
      {!podeEditar ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm text-gray-600">{aviso ?? "Seu perfil só lê a referência."}</p>
      ) : travado ? (
        <AvisoMarcado cenario={cenario} oQue="a referência" />
      ) : null}
      <TabelaComDestaque
        destaque={destaque}
        colunas={colunas}
        corpo={
          !temReferencia ? (
            <LinhaVazia colunas={colunas.length} texto={edita ? "Nenhuma referência: use Incluir Referência (o +, na barra da tabela)." : "Nenhuma referência: as premissas são as digitadas."} />
          ) : (
            <tr className="border-t border-gray-100">
              <td className={`${TD} font-medium text-gray-900`} title={cenario.nomeArquivo ?? undefined}>
                {nomeDaReferencia}
              </td>
              <td className={TD}>{importacao}</td>
              <td className={TD}>{d?.tipo === "REALIZADO" ? simOuNao(d.importarQuadro) : "—"}</td>
              <td className={TD}>{d ? simOuNao(d.manterMeses) : "—"}</td>
              {/* Só a quantidade de contas, na carga do realizado (em branco na cópia de outro cenário); o Realocar, no botão Ação. */}
              <td className={TD}>{d?.tipo === "REALIZADO" ? (movimentacoes ? `${movimentacoes} ${plural(movimentacoes, "conta", "contas")}` : "Nenhuma") : ""}</td>
              <td className={`${TD} text-gray-600`}>{dataHora(cenario.importadoEm) ?? "—"}</td>
              <td className="px-2 py-1 text-right">
                <MenuDaLinha
                  rotulo={nomeDaReferencia}
                  acoes={[
                    ...(edita ? [{ icone: Pencil, nome: "Editar", onClick: () => setModal({ titulo: "Editar Referência", inicial: paraEditar }) }] : []),
                    ...(edita && escolhaGravada && origemDisponivel ? [{ icone: RefreshCw, nome: "Recarregar", onClick: () => setModal({ titulo: "Recarregar Referência", inicial: escolhaGravada }) }] : []),
                    ...(movimentacoes ? [{ icone: Shuffle, nome: edita ? "Realocar" : "Realocações", onClick: () => setRealocando(true) }] : []),
                  ]}
                />
              </td>
            </tr>
          )
        }
      />
      {modal ? (
        <ReferenciaAnaliticaDialog
          cenario={cenario}
          origens={origens}
          titulo={modal.titulo}
          inicial={modal.inicial}
          onFechar={() => setModal(null)}
          aoCarregar={(mensagem, lista) => {
            queryClient.invalidateQueries({ queryKey: ["cenarios"] });
            queryClient.invalidateQueries({ queryKey: ["relatorios"] });
            toast.success(mensagem);
            setAvisos(lista);
            setModal(null);
          }}
        />
      ) : null}
      {realocando ? <RealocacoesDialog cenario={cenario} podeEditar={edita} onFechar={() => setRealocando(false)} /> : null}
    </div>
  );
}

/**
 * O modal da referência do analítico (18/12/2026: a importação e a edição, no lugar dos campos da aba Referência): a Referência (o
 * grupo Realizado, um exercício por linha, e os cenários analíticos congelados), o Tipo de Importação e o período da média (no
 * realizado), o Importar Quadro de Lotação e o Manter Valores dos Meses, em listas de Sim ou Não, e o que a carga muda, antes do
 * Carregar.
 */
function ReferenciaAnaliticaDialog({
  cenario,
  origens,
  titulo,
  inicial,
  onFechar,
  aoCarregar,
}: {
  cenario: Cenario;
  origens: ReturnType<typeof useOrigensDaReferencia>;
  titulo: string;
  inicial: Escolha;
  onFechar: () => void;
  aoCarregar: (mensagem: string, avisos: string[]) => void;
}) {
  const [e, setE] = useState<Escolha>(inicial);
  const mudar = (m: Partial<Escolha>) => setE((x) => ({ ...x, ...m }));
  const ano = anoDaOrigem(e.origem);
  const realizado = ano !== null;
  const fechadas = realizado ? origens.fechadasDoAno(ano) : [];
  const de = e.de !== null && fechadas.includes(e.de) ? e.de : fechadas[0];
  const ate = e.ate !== null && fechadas.includes(e.ate) ? e.ate : fechadas[fechadas.length - 1];
  const periodo = de && ate ? faixa(de, ate) : [];
  const abertas = periodo.filter((m) => !fechadas.includes(m));
  const origem = realizado ? null : origens.cenarios.find((c) => c.id === e.origem);
  const mediaDoPeriodo = realizado && e.modo === "MEDIA";
  const erro = !e.origem
    ? "Escolha a referência."
    : realizado
      ? !fechadas.length
        ? `Nenhuma competência de ${ano} fechada.`
        : mediaDoPeriodo && !periodo.length
          ? "O mês inicial vem depois do final."
          : mediaDoPeriodo && abertas.length
            ? `O período tem ${plural(abertas.length, "um mês", "meses")} sem competência fechada: ${textoDosMeses(abertas)}.`
            : null
      : !origem
        ? "Escolha um cenário analítico com a versão congelada."
        : null;
  const doRealizado = realizado ? `do realizado de ${ano} (${mediaDoPeriodo ? `${abrev(de)} a ${abrev(ate)}` : fechadas.map(abrev).join(", ")})` : "";
  const carregar = useMutation({
    mutationFn: async () =>
      !realizado
        ? cenariosService.referenciaCenario(cenario.id, origem!.id, e.manterMeses).then(() => ({ avisos: [] as string[], vigente: "" }))
        : cenariosService
            .referenciaRealizado(cenario.id, ano!, mediaDoPeriodo ? { modo: "MEDIA", de, ate, manterMeses: e.manterMeses, importarQuadro: e.importarQuadro } : { modo: "MES_A_MES", manterMeses: e.manterMeses, importarQuadro: e.importarQuadro })
            .then((r) => ({
              avisos: r.avisos ?? [],
              vigente: r.quadroVigente
                ? ` Quadro de Lotação Vigente importado: ${r.quadroVigente.colaboradores} colaboradores do fim de ${r.quadroVigente.competencia}, em ${r.quadroVigente.linhas} linhas.`
                : "",
            })),
    onSuccess: ({ avisos, vigente }) =>
      aoCarregar(
        (e.manterMeses
          ? `Médias de Referência ${realizado ? doRealizado : `de ${origem!.nome}`} carregadas; os meses do cenário ficaram como estavam, e a DRE fica pendente de recálculo (Resultados / Recalcular).`
          : !realizado
            ? `${origem!.nome} carregado no cenário; a DRE fica pendente de recálculo (Resultados / Recalcular).`
            : mediaDoPeriodo
              ? `Médias ${doRealizado} carregadas: os meses do cenário ficaram em branco (use Replicar Médias, na barra da tabela da Referência).`
              : `Resultado realizado de ${ano} carregado; a DRE fica pendente de recálculo (Resultados / Recalcular).`) + vigente,
        avisos,
      ),
  });
  const simNao = (id: string, rotulo: string, valor: boolean, onMudar: (v: boolean) => void, dica: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id} descricao={dica}>
        {rotulo}
      </Label>
      <select id={id} value={valor ? "SIM" : "NAO"} onChange={(x) => onMudar(x.target.value === "SIM")} className={classeSelect}>
        <option value="SIM">Sim</option>
        <option value="NAO">Não</option>
      </select>
    </div>
  );
  return (
    <Dialog open onOpenChange={(o) => (!o && !carregar.isPending ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle descricao="A base das premissas do cenário, que depois se editam na tela Premissas. O cenário analítico tem uma referência só: carregar outra a substitui.">{titulo}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="refa-origem">Referência</Label>
            <select id="refa-origem" value={e.origem} onChange={(x) => mudar({ origem: x.target.value, de: null, ate: null })} className={classeSelect}>
              <OpcoesDaReferencia origens={origens} />
            </select>
            {realizado ? <p className="text-xs text-gray-600">{descreverFechadas(fechadas)}</p> : null}
          </div>
          {realizado ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="refa-modo" descricao="Média do Período: a média dos meses escolhidos vira a Média de Referência, e os meses ficam em branco. Mês a Mês: também cada mês fechado no seu mês.">
                  Tipo de Importação
                </Label>
                <select id="refa-modo" value={e.modo} onChange={(x) => mudar({ modo: x.target.value as Escolha["modo"] })} className={classeSelect}>
                  <option value="MEDIA">Média do Período</option>
                  <option value="MES_A_MES">Mês a Mês</option>
                </select>
              </div>
              {simNao(
                "refa-quadro",
                "Importar Quadro de Lotação",
                e.importarQuadro,
                (v) => mudar({ importarQuadro: v }),
                "Sim: as linhas da aba Quadro de Lotação passam a ser as do Quadro de Lotação mais recente da Gestão de Colaboradores. Não: ficam como estão.",
              )}
              {mediaDoPeriodo && fechadas.length ? (
                <>
                  {(
                    [
                      ["refa-de", "Período da Média (De)", de, (m: number) => mudar({ de: m })],
                      ["refa-ate", "Período da Média (Até)", ate, (m: number) => mudar({ ate: m })],
                    ] as const
                  ).map(([id, rotulo, valor, onMudar]) => (
                    <div key={id} className="space-y-1.5">
                      <Label htmlFor={id}>{rotulo}</Label>
                      <select id={id} value={valor ?? ""} onChange={(x) => onMudar(Number(x.target.value))} className={classeSelect}>
                        {fechadas.map((m) => (
                          <option key={m} value={m}>
                            {MESES[m - 1]}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </>
              ) : null}
            </>
          ) : null}
          {simNao(
            "refa-manter",
            "Manter Valores dos Meses",
            e.manterMeses,
            (v) => mudar({ manterMeses: v }),
            "Sim: a referência muda só as Médias de Referência; os doze meses, os investimentos e as linhas do Quadro de Lotação ficam. Não: substitui também os doze meses.",
          )}
        </div>
        {erro ? (
          <p className="text-sm text-red-700">{erro}</p>
        ) : (
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-gray-700">
            {e.manterMeses ? (
              <>
                <li>
                  As Médias de Referência das premissas, dos centros de custo, da depreciação base, do extra-operacional e dos indicadores passam a ser{" "}
                  {realizado ? `as ${doRealizado}` : `as de ${origem?.nome}`}.
                </li>
                <li>Os doze meses do cenário (digitados ou importados), os investimentos e as linhas do Quadro de Lotação ficam como estão.</li>
              </>
            ) : !realizado ? (
              <li>
                As premissas, os centros de custo, os investimentos e os indicadores do cenário são substituídos pelos de {origem?.nome}
                {origem && origem.ano !== cenario.ano ? ` (de ${origem.ano}: os meses vão para os mesmos meses de ${cenario.ano})` : ""}.
              </li>
            ) : (
              <>
                <li>
                  As premissas são substituídas pelas Médias de Referência {doRealizado}, por linha e venda, e os doze meses ficam em branco. Os dias úteis e os
                  ajustes voltam ao padrão.
                </li>
                <li>
                  Os centros de custo, a depreciação base e o extra-operacional são substituídos pelos do realizado
                  {mediaDoPeriodo ? ": só as Médias de Referência, com os meses em branco" : ": as Médias de Referência e cada mês fechado no seu mês"}; os indicadores manuais, do
                  mesmo jeito. Os investimentos ficam.
                </li>
              </>
            )}
            {realizado ? (
              e.importarQuadro ? (
                <li>As linhas da aba Quadro de Lotação são trocadas pelas do Quadro de Lotação mais recente da Gestão de Colaboradores (os salários das linhas que já havia ficam).</li>
              ) : (
                <li>As linhas da aba Quadro de Lotação ficam como estão.</li>
              )
            ) : null}
            <li>A DRE do cenário fica pendente de recálculo (Resultados / Recalcular).{e.manterMeses ? "" : " Os valores digitados nas premissas se perdem."}</li>
          </ul>
        )}
        <Erro erro={carregar.isError ? mensagemDeErro(carregar.error, "Não foi possível carregar a referência.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" disabled={carregar.isPending} onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!!erro || carregar.isPending} onClick={() => carregar.mutate()}>
            {carregar.isPending ? "Carregando…" : "Carregar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
