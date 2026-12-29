"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";
import { plural } from "@/lib/texto";

import { cenariosService, type Cenario, type ParteDaReferencia, type ParteGravada } from "../services/cenariosService";
import { AvisoMarcado, estaTravado } from "./AvisoMarcado";
import { botaoPrimario, classeSelect, Erro } from "./CenarioDialog";
import { Destaque, LinhaVazia, TabelaComDestaque, TD } from "./DestaqueDaAba";
import { descreverFechadas } from "./descreverFechadas";
import { ImportarCenarioDialog } from "./ImportarCenarioDialog";
import { anoDaOrigem, dataHora, DOZE, faixa, MenuDaLinha, MESES, OpcoesDaReferencia, origemDoRealizado, textoDosMeses, textoFaixa, useOrigensDaReferencia } from "./referencias";

/** O máximo de referências de um cenário sintético. */
const MAXIMO = 2;

/**
 * As referências de um cenário sintético (15/10/2026: um arquivo ou até duas referências de cenários e realizados, cada uma com os meses
 * do cenário que preenche, sem meses em comum). Desde 18/12/2026 (pedido do Adão: "mude a aba para uma tabela que lista as referências,
 * em Configurações / Cenário"), uma tabela em Configurações / Cenário, com a barra: Incluir Referência abre o modal (a Referência — um
 * Realizado por exercício ou um cenário congelado —, o Mês (De), o Mês (Até) e o Tipo de Importação) e carrega a referência só nos meses
 * dela; no botão Ação de cada linha, Recarregar (de novo, só nos meses dela) e Excluir (sai da lista; os valores ficam). Os meses sem
 * referência aparecem no aviso abaixo da barra. Importar Arquivo (um .xlsx com a DRE de cada unidade e as metas) substitui a DRE e
 * limpa a lista.
 */
export function ReferenciaSintetica({ cenario, podeEditar, aviso }: { cenario: Cenario; podeEditar: boolean; aviso: string }) {
  const queryClient = useQueryClient();
  const origens = useOrigensDaReferencia(cenario, ["SINTETICO", "ANALITICO"]);
  const partes: ParteGravada[] = cenario.referenciaDetalhe?.tipo === "COMPOSTA" ? cenario.referenciaDetalhe.partes : [];
  const travado = estaTravado(cenario);
  const edita = podeEditar && !travado;
  const [incluindo, setIncluindo] = useState(false);
  const [importando, setImportando] = useState(false);
  const [recarregando, setRecarregando] = useState<number | null>(null);
  const [excluindo, setExcluindo] = useState<number | null>(null);
  const aoMudar = (mensagem: string) => {
    queryClient.invalidateQueries({ queryKey: ["cenarios"] });
    queryClient.invalidateQueries({ queryKey: ["relatorios"] });
    toast.success(mensagem);
  };
  const recarregar = useMutation({
    mutationFn: (i: number) => cenariosService.recarregarReferencia(cenario.id, i),
    onSuccess: (_, i) => {
      aoMudar(`Referência recarregada nos meses dela: ${partes[i]?.nome ?? ""}.`);
      setRecarregando(null);
    },
  });
  const excluir = useMutation({
    mutationFn: (i: number) => cenariosService.excluirReferencia(cenario.id, i),
    onSuccess: (_, i) => {
      aoMudar(`Referência excluída: ${partes[i]?.nome ?? ""}. Os valores dos meses dela ficaram.`);
      setExcluindo(null);
    },
  });
  const semReferencia = DOZE.filter((m) => !partes.some((p) => m >= p.mesDe && m <= p.mesAte));
  const nomeDaOrigem = (p: ParteDaReferencia) => (p.tipo === "REALIZADO" ? `Realizado ${p.ano}` : (origens.nomeDoId(p.origemId) ?? "Cenário"));
  const importacao = (p: ParteDaReferencia) =>
    p.modo === "MEDIA" ? `Médias Replicadas (média de ${p.de && p.ate ? textoFaixa(p.de, p.ate) : "todos os meses fechados"})` : "Mês a Mês";
  const colunas = [
    { rotulo: "Referência", largura: 440 },
    { rotulo: "Meses do Cenário", largura: 240 },
    { rotulo: "Tipo de Importação", largura: 380 },
    { rotulo: "Carregada em", largura: 280 },
    { rotulo: "", largura: 64 },
  ];
  const destaque = (
    <Destaque
      titulo="Referências"
      descricao="Até duas referências, em meses distintos do cenário: o resultado realizado de um exercício ou outro cenário com a versão congelada, Mês a Mês ou com as Médias Replicadas. Cada uma substitui a DRE e os indicadores dos meses dela; depois, a DRE se edita na tela Resultados."
      texto={`${partes.length} de ${MAXIMO} ${plural(MAXIMO, "referência", "referências")}`}
      abaixo={
        <div className="space-y-2">
          {partes.length && semReferencia.length ? (
            <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-2 text-sm text-gray-700">
              {plural(semReferencia.length, "O mês", "Os meses")} {textoDosMeses(semReferencia)} {plural(semReferencia.length, "está", "estão")} sem referência
              {partes.length < MAXIMO ? ": inclua outra referência para cobri-los." : " e ficam com os valores de antes."}
            </p>
          ) : null}
          {!partes.length && cenario.nomeArquivo ? (
            <p className="rounded-sm border border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-600">
              Última referência carregada fora da tabela: {cenario.nomeArquivo}
              {cenario.importadoEm ? `, em ${dataHora(cenario.importadoEm)}` : ""}. Inclua as referências para listá-las.
            </p>
          ) : null}
        </div>
      }
    >
      {edita ? (
        <>
          <Button
            type="button"
            className={botaoPrimario}
            disabled={partes.length >= MAXIMO}
            title={partes.length >= MAXIMO ? "O cenário já tem duas referências: exclua uma antes de incluir outra" : undefined}
            onClick={() => setIncluindo(true)}
          >
            <Plus className="size-4" />
            Incluir Referência
          </Button>
          <Button type="button" variant="outline" title="Um arquivo (.xlsx) com a DRE de cada unidade e as metas: substitui a DRE do cenário e limpa a lista das referências" onClick={() => setImportando(true)}>
            <Upload className="size-4" />
            Importar Arquivo
          </Button>
        </>
      ) : null}
    </Destaque>
  );

  return (
    <div className="space-y-3">
      {!podeEditar ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-2 text-sm text-gray-600">{aviso}</p>
      ) : travado ? (
        <AvisoMarcado cenario={cenario} oQue="a referência" />
      ) : null}
      <TabelaComDestaque
        destaque={destaque}
        colunas={colunas}
        corpo={
          partes.length === 0 ? (
            <LinhaVazia colunas={colunas.length} texto={edita ? "Nenhuma referência: use Incluir Referência (o +, na barra da tabela)." : "Nenhuma referência."} />
          ) : (
            partes.map((p, i) => (
              <tr key={`${p.mesDe}-${p.mesAte}`} className="border-t border-gray-100">
                <td className={`${TD} font-medium text-gray-900`} title={p.nome}>
                  {nomeDaOrigem(p)}
                </td>
                <td className={TD}>{textoFaixa(p.mesDe, p.mesAte)}</td>
                <td className={TD}>{importacao(p)}</td>
                <td className={`${TD} text-gray-600`}>
                  {dataHora(p.carregadaEm)} · {p.carregadaPor}
                </td>
                <td className="px-2 py-1 text-right">
                  {edita ? (
                    <MenuDaLinha
                      rotulo={nomeDaOrigem(p)}
                      acoes={[
                        { icone: RefreshCw, nome: "Recarregar", onClick: () => (recarregar.reset(), setRecarregando(i)) },
                        { icone: Trash2, nome: "Excluir", destrutiva: true, onClick: () => (excluir.reset(), setExcluindo(i)) },
                      ]}
                    />
                  ) : null}
                </td>
              </tr>
            ))
          )
        }
      />

      {incluindo ? <IncluirReferenciaDialog cenario={cenario} partes={partes} origens={origens} onFechar={() => setIncluindo(false)} aoIncluir={aoMudar} /> : null}
      {importando ? <ImportarCenarioDialog cenario={cenario} onFechar={() => setImportando(false)} /> : null}
      {recarregando !== null && partes[recarregando] ? (
        <ConfirmacaoDialog
          titulo="Recarregar Referência"
          descricao={`${nomeDaOrigem(partes[recarregando])}, ${importacao(partes[recarregando])}: a DRE e os indicadores de ${textoFaixa(partes[recarregando].mesDe, partes[recarregando].mesAte)} são substituídos pelos da referência de novo (os valores editados nesses meses se perdem). Os outros meses ficam.`}
          acao="Recarregar"
          acaoPendente="Recarregando…"
          destrutiva={false}
          pendente={recarregar.isPending}
          onConfirmar={() => recarregar.mutate(recarregando)}
          onFechar={() => (recarregar.isPending ? undefined : setRecarregando(null))}
        >
          <Erro erro={recarregar.isError ? mensagemDeErro(recarregar.error, "Não foi possível recarregar a referência.") : null} />
        </ConfirmacaoDialog>
      ) : null}
      {excluindo !== null && partes[excluindo] ? (
        <ConfirmacaoDialog
          titulo="Excluir Referência"
          descricao={`${nomeDaOrigem(partes[excluindo])} (${textoFaixa(partes[excluindo].mesDe, partes[excluindo].mesAte)}) sai da lista das referências. Os valores desses meses ficam como estão, sem referência.`}
          pendente={excluir.isPending}
          onConfirmar={() => excluir.mutate(excluindo)}
          onFechar={() => (excluir.isPending ? undefined : setExcluindo(null))}
        >
          <Erro erro={excluir.isError ? mensagemDeErro(excluir.error, "Não foi possível excluir a referência.") : null} />
        </ConfirmacaoDialog>
      ) : null}
    </div>
  );
}

/**
 * O modal Incluir Referência (18/12/2026, pedido do Adão): a Referência (o grupo Realizado, um exercício por linha, e os cenários
 * congelados, por tipo), o Mês (De) e o Mês (Até) do cenário — de início, os primeiros meses sem referência — e o Tipo de Importação:
 * Mês a Mês (cada mês da referência no mesmo mês do cenário) ou Médias Replicadas (a média de um período, em todos os meses escolhidos;
 * o período começa com todos os meses fechados do realizado, ou os doze do cenário). Incluir carrega a referência só nesses meses.
 */
function IncluirReferenciaDialog({
  cenario,
  partes,
  origens,
  onFechar,
  aoIncluir,
}: {
  cenario: Cenario;
  partes: ParteGravada[];
  origens: ReturnType<typeof useOrigensDaReferencia>;
  onFechar: () => void;
  aoIncluir: (mensagem: string) => void;
}) {
  const livres = DOZE.filter((m) => !partes.some((p) => m >= p.mesDe && m <= p.mesAte));
  const primeiro = livres[0] ?? 1;
  let ultimo = primeiro;
  while (livres.includes(ultimo + 1)) ultimo++;
  const [origem, setOrigem] = useState(origens.anos[0] ? origemDoRealizado(origens.anos[0]) : (origens.cenarios[0]?.id ?? ""));
  const [mesDe, setMesDe] = useState(primeiro);
  const [mesAte, setMesAte] = useState(ultimo);
  const [modo, setModo] = useState<"MES_A_MES" | "MEDIA">("MES_A_MES");
  const [deEscolhido, setDe] = useState<number | null>(null);
  const [ateEscolhido, setAte] = useState<number | null>(null);
  const ano = anoDaOrigem(origem);
  const realizado = ano !== null;
  const fechadas = realizado ? origens.fechadasDoAno(ano) : [];
  const mesesDaMedia = realizado ? fechadas : DOZE;
  const de = deEscolhido !== null && mesesDaMedia.includes(deEscolhido) ? deEscolhido : mesesDaMedia[0];
  const ate = ateEscolhido !== null && mesesDaMedia.includes(ateEscolhido) ? ateEscolhido : mesesDaMedia[mesesDaMedia.length - 1];
  const alvo = faixa(mesDe, mesAte);
  const comuns = alvo.filter((m) => !livres.includes(m));
  const periodo = de && ate ? faixa(de, ate) : [];
  const abertas = realizado ? periodo.filter((m) => !fechadas.includes(m)) : [];
  const noAlvo = realizado ? fechadas.filter((m) => alvo.includes(m)) : alvo;
  const nomeDaOrigem = realizado ? `o resultado realizado de ${ano}` : (origens.nomeDoId(origem) ?? "o cenário");
  const daOrigem = realizado ? `do resultado realizado de ${ano}` : `de ${nomeDaOrigem}`;
  const erro = !origem
    ? "Escolha a referência."
    : !alvo.length
      ? "O Mês (De) vem depois do Mês (Até)."
      : comuns.length
        ? `${plural(comuns.length, "O mês", "Os meses")} ${textoDosMeses(comuns)} já ${plural(comuns.length, "tem", "têm")} referência: escolha meses distintos.`
        : modo === "MEDIA"
          ? !periodo.length
            ? "O período da média começa depois de terminar."
            : abertas.length
              ? `O período da média tem ${plural(abertas.length, "um mês", "meses")} sem competência fechada: ${textoDosMeses(abertas)}.`
              : null
          : realizado && !noAlvo.length
            ? `Nenhuma competência de ${ano} fechada em ${textoFaixa(mesDe, mesAte)}.`
            : null;
  const texto =
    modo === "MEDIA"
      ? `A média ${daOrigem} em ${textoFaixa(de, ate)} (${periodo.length} ${plural(periodo.length, "mês", "meses")}), replicada em ${textoFaixa(mesDe, mesAte)} do cenário.`
      : realizado
        ? `O realizado de ${ano} mês a mês: ${noAlvo.length ? textoDosMeses(noAlvo) : "nenhum mês fechado"}${noAlvo.length < alvo.length ? ` (os meses sem competência fechada ficam vazios)` : ""}.`
        : `A DRE e os indicadores de ${nomeDaOrigem}, ${textoFaixa(mesDe, mesAte)}, cada mês no seu mês.`;
  const parte: ParteDaReferencia = realizado
    ? { tipo: "REALIZADO", ano: ano!, modo, ...(modo === "MEDIA" ? { de, ate } : {}), mesDe, mesAte }
    : { tipo: "CENARIO", origemId: origem, modo, ...(modo === "MEDIA" ? { de, ate } : {}), mesDe, mesAte };
  const incluir = useMutation({
    mutationFn: () => cenariosService.incluirReferencia(cenario.id, parte),
    onSuccess: () => {
      aoIncluir(`Referência incluída e carregada em ${textoFaixa(mesDe, mesAte)}.`);
      onFechar();
    },
  });
  const seletorDeMes = (idCampo: string, rotulo: string, valor: number, meses: number[], onMudar: (m: number) => void) => (
    <div className="space-y-1.5">
      <Label htmlFor={idCampo}>{rotulo}</Label>
      <select id={idCampo} value={valor} onChange={(e) => onMudar(Number(e.target.value))} className={classeSelect}>
        {meses.map((m) => (
          <option key={m} value={m}>
            {MESES[m - 1]}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <Dialog open onOpenChange={(o) => (!o && !incluir.isPending ? onFechar() : undefined)}>
      <DialogContent className="rounded-sm sm:max-w-xl">
        <DialogHeader>
          <DialogTitle descricao="A referência substitui a DRE e os indicadores dos meses escolhidos do cenário, e os valores editados neles se perdem. Os outros meses ficam.">Incluir Referência</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-3">
            <Label htmlFor="ref-origem">Referência</Label>
            <select id="ref-origem" value={origem} onChange={(e) => (setOrigem(e.target.value), setDe(null), setAte(null))} className={classeSelect}>
              <OpcoesDaReferencia origens={origens} />
            </select>
            {realizado ? <p className="text-xs text-gray-600">{descreverFechadas(fechadas)}</p> : null}
          </div>
          {seletorDeMes("ref-mes-de", "Mês (De)", mesDe, DOZE, setMesDe)}
          {seletorDeMes("ref-mes-ate", "Mês (Até)", mesAte, DOZE, setMesAte)}
          <div className="space-y-1.5">
            <Label htmlFor="ref-modo" descricao="Mês a Mês: cada mês da referência no mesmo mês do cenário. Médias Replicadas: a média de um período em todos os meses escolhidos.">
              Tipo de Importação
            </Label>
            <select id="ref-modo" value={modo} onChange={(e) => setModo(e.target.value as "MES_A_MES" | "MEDIA")} className={classeSelect}>
              <option value="MES_A_MES">Mês a Mês</option>
              <option value="MEDIA">Médias Replicadas</option>
            </select>
          </div>
          {modo === "MEDIA" && mesesDaMedia.length ? (
            <>
              {seletorDeMes("ref-media-de", "Período da Média (De)", de, mesesDaMedia, setDe)}
              {seletorDeMes("ref-media-ate", "Período da Média (Até)", ate, mesesDaMedia, setAte)}
            </>
          ) : null}
        </div>
        <p className={`text-sm ${erro ? "text-red-700" : "text-gray-600"}`}>{erro ?? texto}</p>
        <Erro erro={incluir.isError ? mensagemDeErro(incluir.error, "Não foi possível incluir a referência.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" disabled={incluir.isPending} onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!!erro || incluir.isPending} onClick={() => incluir.mutate()}>
            {incluir.isPending ? "Incluindo…" : "Incluir"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
