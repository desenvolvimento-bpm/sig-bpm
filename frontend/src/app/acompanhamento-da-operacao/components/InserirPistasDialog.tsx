"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardPen } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Carregando } from "@/components/shared/Estados";
import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";
import { mensagemDeErro } from "@/app/cadastros-gerais/services/edicaoService";
import { MESES } from "@/app/fechamento-mensal/[anoMes]/utils/formatacao";

import { acompanhamentoService } from "../services/acompanhamentoService";
import { DIAS_DA_SEMANA } from "./definicoes";

const texto = (v: number | null) => (v === null ? "" : v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
/** O número digitado (com vírgula ou ponto decimal); vazio, sem valor; inválido, NaN. */
function numero(t: string): number | null {
  const s = t.trim();
  if (!s) return null;
  // Com vírgula, ela é a decimal (e os pontos, os milhares); sem ela, o ponto é a decimal.
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * O Inserir Dados da aba Produção: Pistas (Filial) (18/12/2026, pedido do Adão): o calendário do mês da Competência na tela (de domingo
 * a sábado), cada dia com as pistas concretadas; em branco, o dia fica sem valor. Grava todos os dias de uma vez.
 */
export function InserirPistasDialog({ ano, mes }: { ano: number; mes: number }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button type="button" className={botaoPrimario} onClick={() => setAberto(true)} title="Digitar as pistas concretadas de cada dia do mês">
        <ClipboardPen className="size-4" />
        Inserir Dados
      </Button>
      {aberto ? <Formulario ano={ano} mes={mes} onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function Formulario({ ano, mes, onFechar }: { ano: number; mes: number; onFechar: () => void }) {
  const qc = useQueryClient();
  const atuais = useQuery({
    queryKey: ["acompanhamento", "aba", "producao-pistas", ano, mes],
    queryFn: () => acompanhamentoService.diario("producao-pistas", ano, mes),
  });
  const [digitados, setDigitados] = useState<Record<number, string>>({});
  const n = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const valorDe = (dia: number) => digitados[dia] ?? texto(atuais.data?.dias[dia - 1] ?? null);
  const invalidos = Array.from({ length: n }, (_, i) => i + 1).filter((dia) => {
    const v = numero(valorDe(dia));
    return v !== null && (Number.isNaN(v) || v < 0);
  });
  const gravar = useMutation({
    mutationFn: () =>
      acompanhamentoService.gravarPistas(
        ano,
        mes,
        Array.from({ length: n }, (_, i) => ({
          dia: i + 1,
          valor: numero(valorDe(i + 1)),
        })),
      ),
    onSuccess: (r) => {
      qc.setQueryData(["acompanhamento", "aba", "producao-pistas", ano, mes], r);
      toast.success(`Pistas de ${MESES[mes - 1]}/${ano} gravadas.`);
      onFechar();
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível gravar as pistas.")),
  });
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle descricao="Digite as pistas concretadas em cada dia do mês. Os fins de semana e os feriados ficam em cinza; o dia em branco fica sem valor.">
            Inserir Dados
          </DialogTitle>
          <DialogDescription>
            {MESES[mes - 1]}/{ano}
          </DialogDescription>
        </DialogHeader>
        {atuais.isPending ? (
          <Carregando linhas={6} />
        ) : (
          // Um calendário (Adão, 21/12/2026): as colunas de domingo a sábado; o dia 1 na coluna do seu dia da semana.
          <div className="grid grid-cols-7 gap-1.5">
            {DIAS_DA_SEMANA.map((semana, i) => (
              <span key={semana} className={`pb-0.5 text-center text-xs font-semibold ${i === 0 || i === 6 ? "text-gray-400" : "text-gray-600"}`}>
                {semana}
              </span>
            ))}
            {Array.from({ length: new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay() }, (_, i) => (
              <span key={`vazio-${i}`} aria-hidden />
            ))}
            {Array.from({ length: n }, (_, i) => {
              const dia = i + 1;
              const util = atuais.data?.uteis[i] ?? true;
              const invalido = invalidos.includes(dia);
              return (
                <label
                  key={dia}
                  className={`flex flex-col gap-1 rounded-sm border p-1.5 text-sm ${util ? "border-gray-200 bg-white" : "border-gray-200 bg-gray-50"}`}
                >
                  <span className={`text-xs font-semibold ${util ? "text-gray-800" : "text-gray-400"}`}>{String(dia).padStart(2, "0")}</span>
                  <input
                    inputMode="decimal"
                    value={valorDe(dia)}
                    onChange={(e) => setDigitados((d) => ({ ...d, [dia]: e.target.value }))}
                    aria-label={`Pistas do dia ${dia}`}
                    aria-invalid={invalido || undefined}
                    className={`h-8 w-full min-w-0 rounded-sm border bg-white px-2 text-sm outline-none focus:border-gray-500 ${invalido ? "border-red-600" : "border-gray-300"}`}
                  />
                </label>
              );
            })}
          </div>
        )}
        {invalidos.length ? (
          <p className="text-sm text-red-700">Digite um número maior ou igual a zero (com vírgula decimal) nos dias {invalidos.join(", ")}.</p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            className={botaoPrimario}
            disabled={atuais.isPending || gravar.isPending || invalidos.length > 0}
            onClick={() => gravar.mutate()}
          >
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
