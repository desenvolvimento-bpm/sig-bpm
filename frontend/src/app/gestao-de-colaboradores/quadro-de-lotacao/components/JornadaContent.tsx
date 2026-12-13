"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EllipsisVertical, PencilLine } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataTable } from "@/components/shared/DataTable";
import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { QuadroTabela } from "@/components/shared/QuadroTabela";
import { useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { botaoPrimario } from "@/app/cenarios/components/CenarioDialog";
import { mensagemDeErro } from "@/app/cadastros/services/edicaoService";

import { quadroService, type LinhaDaJornada } from "../../services/quadroService";
import { CabecalhoDoQuadro, rotuloDoMes } from "./CabecalhoDoQuadro";

/** Uma linha da tabela: a da jornada com a chave da linha (a matrícula; sem ela, a posição). */
type Linha = LinhaDaJornada & { chave: string };

const inteiro = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
const dia = (iso: string) => iso.split("-").reverse().join("/");
const simOuNao = (v: boolean | null) => (v === null ? null : v ? "Sim" : "Não");
/** As refeições digitadas ("1.250" ou "1250") → 1250; null fora de um inteiro de 0 a 9999. */
function refeicoesDoTexto(t: string): number | null {
  const s = t.trim().replace(/\./g, "");
  if (!/^\d{1,4}$/.test(s)) return null;
  return Number(s);
}

const COLUNAS: Coluna<Linha>[] = [
  { chave: "matricula", rotulo: "Matrícula", tipo: "numero", alinhamento: "direita", valor: (l) => l.matricula, texto: (l) => (l.matricula === null ? null : String(l.matricula)) },
  { chave: "departamento", rotulo: "Departamento", valor: (l) => l.departamento },
  { chave: "centro", rotulo: "Centro de Custo", valor: (l) => l.centroCusto },
  { chave: "funcao", rotulo: "Cargo", valor: (l) => l.funcao },
  { chave: "assiduidade", rotulo: "Assiduidade", valor: (l) => simOuNao(l.assiduidade) },
  { chave: "refeicoes", rotulo: "Refeições", tipo: "numero", alinhamento: "direita", valor: (l) => l.refeicoes, texto: (l) => inteiro(l.refeicoes) },
];
const ACOES: Coluna<Linha> = { chave: "acoes", rotulo: "Ações", semFiltro: true, classe: "w-20" };
const classeSelect = "h-9 w-full rounded-sm border border-gray-300 bg-white px-3 text-sm";

/** O modal Editar Jornada: a Assiduidade (Sim ou Não) e as Refeições (inteiro) do colaborador no mês. */
function EditarJornadaDialog({ anoMes, linha, onFechar }: { anoMes: string; linha: Linha & { matricula: number }; onFechar: () => void }) {
  const queryClient = useQueryClient();
  const [assiduidade, setAssiduidade] = useState(linha.assiduidade === null ? "" : linha.assiduidade ? "sim" : "nao");
  const [refeicoes, setRefeicoes] = useState(inteiro(linha.refeicoes));
  const numeroDasRefeicoes = refeicoesDoTexto(refeicoes);
  const gravar = useMutation({
    mutationFn: () => quadroService.gravarJornada(anoMes, { matricula: linha.matricula, assiduidade: assiduidade === "sim", refeicoes: numeroDasRefeicoes ?? 0 }),
    onSuccess: () => {
      toast.success("Jornada gravada.");
      void queryClient.invalidateQueries({ queryKey: ["quadro", "jornada", anoMes] });
      onFechar();
    },
  });
  const quem = [linha.funcao, linha.centroCusto].filter(Boolean).join(" · ");
  return (
    <Dialog open onOpenChange={(aberto) => (!aberto ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="rounded-sm sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar Jornada</DialogTitle>
          <DialogDescription>
            Matrícula {linha.matricula}
            {quem ? ` · ${quem}` : ""}, em {rotuloDoMes(anoMes)}: a assiduidade e as refeições.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="jornada-assiduidade">Assiduidade</Label>
            <select id="jornada-assiduidade" value={assiduidade} onChange={(e) => setAssiduidade(e.target.value)} className={classeSelect}>
              <option value="" disabled>
                Escolha
              </option>
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="jornada-refeicoes">Refeições</Label>
            <Input
              id="jornada-refeicoes"
              value={refeicoes}
              onChange={(e) => setRefeicoes(e.target.value)}
              onBlur={() => (numeroDasRefeicoes !== null ? setRefeicoes(inteiro(numeroDasRefeicoes)) : undefined)}
              placeholder="0"
              inputMode="numeric"
              className="rounded-sm"
            />
            {numeroDasRefeicoes === null ? <p className="text-xs text-red-700">Um número inteiro, de 0 a 9999.</p> : null}
          </div>
        </div>
        {gravar.isError ? <p className="text-sm text-red-700">{mensagemDeErro(gravar.error, "Não foi possível gravar a jornada.")}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!assiduidade || numeroDasRefeicoes === null || gravar.isPending} onClick={() => gravar.mutate()}>
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A aba Jornada de uma competência do Quadro de Lotação (13/11/2026, pedido do Adão; por colaborador desde 12/12/2026): uma linha por
 * colaborador do mês — os do quadro do fim do mês e os desligados nele —, com a Matrícula, o Departamento, o Centro de Custo, o Cargo, a
 * Assiduidade (Sim ou Não) e as Refeições, digitadas no Editar de cada linha. Sem o recorte (só a aba Aprovações tem).
 */
export function JornadaContent() {
  const { anoMes } = useParams<{ anoMes: string }>();
  useRegistrarAcessoTela(`/gestao-de-colaboradores/quadro-de-lotacao/${anoMes}/jornada`);
  const { hasPermission } = usePermissions();
  const consulta = useQuery({ queryKey: ["quadro", "jornada", anoMes], queryFn: () => quadroService.jornada(anoMes) });
  const aberta = consulta.data?.competencia.status === "ABERTA";
  const pode = hasPermission("colaboradores_quadro.jornada:editar") && aberta;
  const colunas = pode ? [...COLUNAS, ACOES] : COLUNAS;
  const linhas = useMemo<Linha[] | undefined>(
    () => consulta.data?.linhas.map((l, i) => ({ ...l, chave: l.matricula !== null ? String(l.matricula) : `sem-matricula-${i}` })),
    [consulta.data],
  );
  const tabela = useTabelaFiltravel(linhas, colunas, { porPaginaInicial: 50 });
  const [editando, setEditando] = useState<(Linha & { matricula: number }) | null>(null);
  const sim = tabela.filtradas.filter((l) => l.assiduidade === true).length;
  const nao = tabela.filtradas.filter((l) => l.assiduidade === false).length;
  const somaRefeicoes = tabela.filtradas.reduce((s, l) => s + l.refeicoes, 0);

  return (
    <div className="space-y-4">
      <CabecalhoDoQuadro
        anoMes={anoMes}
        aba="jornada"
        sobre={
          <p>
            A jornada do mês por colaborador: uma linha para cada colaborador do quadro de lotação do fim do mês e para cada desligado no mês (com a data
            da demissão abaixo do cargo), pela matrícula, com a assiduidade (Sim ou Não) e as refeições. Todas as linhas aparecem, com qualquer recorte.
          </p>
        }
        comoUsar={
          <ul>
            <li>
              No menu Ações de cada linha (os três pontos, na última coluna), clique em Editar, escolha a Assiduidade (Sim ou Não), digite as Refeições (um número
              inteiro) e clique em Gravar. A gravação fica na Auditoria.
            </li>
            <li>Sem informar, a Assiduidade aparece como um traço e as Refeições, como zero.</li>
            <li>O colaborador sem matrícula não se edita: informe a matrícula dele no Lançamento Inicial (Cadastros Auxiliares).</li>
            <li>Com a competência fechada, a jornada fica como está: reabra-a na lista das competências para mudar.</li>
            <li>Use os filtros nos rótulos das colunas; a linha Total conta as assiduidades Sim e Não e soma as refeições das linhas filtradas.</li>
          </ul>
        }
        exportar={<ExportarTabela titulo={`Quadro de Lotação · Jornada · ${rotuloDoMes(anoMes)}`} colunas={COLUNAS} linhas={tabela.filtradas} />}
      />
      <QuadroTabela>
        <DataTable<Linha>
          data={tabela.visiveis}
          cabecalho={tabela.cabecalho}
          filtrosAtivos={tabela.ativos}
          onLimparFiltros={tabela.limpar}
          isLoading={consulta.isPending}
          error={consulta.isError ? mensagemDeErro(consulta.error, "Erro ao carregar a jornada.") : null}
          emptyMessage="Nenhum colaborador no quadro desta competência"
          emptyHint="O quadro começa no Lançamento Inicial (Cadastros Auxiliares) e muda com as movimentações aprovadas."
          columns={colunas.map((c) => c.rotulo)}
          renderRow={(l) => {
            const matricula = l.matricula;
            return (
              <tr key={l.chave} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-2 text-right text-sm whitespace-nowrap">{matricula ?? <span className="text-gray-400">—</span>}</td>
                <td className="px-4 py-2 text-sm">{l.departamento ?? <span className="text-gray-400">—</span>}</td>
                <td className="px-4 py-2 text-sm">{l.centroCusto ?? <span className="text-gray-400">—</span>}</td>
                <td className="px-4 py-2 text-sm">
                  {l.funcao ?? <span className="text-gray-400">—</span>}
                  {l.desligadoEm ? <span className="block text-xs text-gray-500">Desligado em {dia(l.desligadoEm)}</span> : null}
                </td>
                <td className="px-4 py-2 text-sm">{simOuNao(l.assiduidade) ?? <span className="text-gray-400">—</span>}</td>
                <td className="px-4 py-2 text-right text-sm">{l.refeicoes ? inteiro(l.refeicoes) : <span className="text-gray-400">0</span>}</td>
                {pode ? (
                  <td className="px-2 py-2 whitespace-nowrap">
                    {/* O menu Ações de três pontos (16/11/2026, pedido do Adão), como nas Contestações de Gastos. */}
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        disabled={matricula === null}
                        render={
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="size-7 rounded-sm"
                            aria-label={`Ações da matrícula ${matricula ?? "—"}`}
                            title={matricula === null ? "Sem matrícula: informe-a no Lançamento Inicial" : "Ações: Editar"}
                          >
                            <EllipsisVertical className="size-4" />
                          </Button>
                        }
                      />
                      <DropdownMenuContent align="end" className="w-auto min-w-44">
                        <DropdownMenuItem onClick={() => (matricula !== null ? setEditando({ ...l, matricula }) : undefined)} title="Editar a assiduidade e as refeições">
                          <PencilLine />
                          Editar
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                ) : null}
              </tr>
            );
          }}
          rodape={
            tabela.filtradas.length ? (
              <tr className="border-t border-gray-300 bg-gray-50 text-sm font-bold">
                <td className="px-4 py-2" colSpan={4}>
                  Total
                </td>
                <td className="px-4 py-2 whitespace-nowrap">
                  {inteiro(sim)} Sim · {inteiro(nao)} Não
                </td>
                <td className="px-4 py-2 text-right">{inteiro(somaRefeicoes)}</td>
                {pode ? <td /> : null}
              </tr>
            ) : null
          }
        />
      </QuadroTabela>
      {editando ? <EditarJornadaDialog anoMes={anoMes} linha={editando} onFechar={() => setEditando(null)} /> : null}
    </div>
  );
}
