"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { type ColunaExportavel, ExportarTabela } from "@/components/shared/ExportarTabela";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { cenariosService, type DadosDoInvestimento, type InvestimentoDoCenario, type InvestimentosDoCenario as Dados, NOME_DO_DEPARTAMENTO_DO_INVESTIMENTO, type OrigemDaGravacao, type DepartamentoDoInvestimento } from "../services/cenariosService";
import { botaoPrimario, classeSelect, Erro } from "./CenarioDialog";
import { lerNumero } from "./EdicaoDialogs";
import { contagem, Destaque, TabelaComDestaque } from "./DestaqueDaAba";
import { FUNDO_CALCULADO, MarcacaoUnica, TabelaEditavel } from "./TabelaPremissas";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const reais = (v: number | null) => (v === null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const paraCampo = (v: number | null | undefined) => (v === null || v === undefined ? "" : v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
const NOME_DA_UNIDADE: Record<number, string> = { 1: "Matriz", 2: "Filial", 3: "Serviços", 4: "Despesas" };
/** A vida útil na lista: "1 mês", "60 meses". */
const mesesDeVida = (n: number) => `${n} ${plural(n, "mês", "meses")}`;
/** O autor de um investimento na lista (os de antes do registro, sem ele). */
const autorDoInvestimento = (i: InvestimentoDoCenario) => i.incluidoPor ?? "—";

/**
 * O Departamento das unidades sem escolha (07/12/2026, pedido do Adão: o campo aparece em todas as unidades): Produção na Matriz e
 * na Filial, Serviços em Serviços. Em Despesas, o Departamento é escolhido.
 */
const DEPARTAMENTO_DA_UNIDADE: Record<number, string> = { 1: "Produção", 2: "Produção", 3: "Serviços" };

/** O Departamento de um investimento na lista: o da unidade; em Despesas, o escolhido (sem ele, os cinco: “Todos”). */
const departamentoDoInvestimento = (i: InvestimentoDoCenario) =>
  i.unidade !== 4 ? (DEPARTAMENTO_DA_UNIDADE[i.unidade] ?? "—") : i.departamento ? NOME_DO_DEPARTAMENTO_DO_INVESTIMENTO[i.departamento] : "Todos";

/**
 * A conta de um investimento de Despesas (08/12/2026, pedido do Adão: as contas de Depreciação em DL, DT e DC): a Depreciação do
 * Patrimônio do Departamento dele — Logística, Técnico e Comercial nas deles; Administrativo, Extra-Operacional e sem Departamento, na
 * das Despesas Administrativas —, pela sigla do departamento da DRE.
 */
const SIGLA_DA_CONTA_DO_DEPARTAMENTO: Partial<Record<DepartamentoDoInvestimento, string>> = { LOGISTICA: "DL", TECNICO: "DT", COMERCIAL: "DC" };
const siglaDaContaDeDespesas = (departamento: DepartamentoDoInvestimento | "" | null) => (departamento ? SIGLA_DA_CONTA_DO_DEPARTAMENTO[departamento] : undefined) ?? "DA";
/** O rótulo da conta na lista e no modal: o da unidade e, em Despesas, com a sigla do departamento ("Depreciação do Patrimônio (DC)"). */
const rotuloDaConta = (contas: Dados["contasDosInvestimentos"], unidade: number, departamento: DepartamentoDoInvestimento | "" | null) => {
  const rotulo = contas.find((c) => c.unidade === unidade)?.rotulo ?? "";
  return unidade === 4 && rotulo ? `${rotulo} (${siglaDaContaDeDespesas(departamento)})` : rotulo;
};

/**
 * As colunas da lista dos investimentos, com a largura de cada uma (16/11/2026: os rótulos presos ao rolar a página, como nas demais
 * tabelas, numa tabela à parte com as mesmas larguras); a partir do Início, à direita. Desde 11/12/2026 (pedido do Adão), os filtros
 * padrão nos rótulos e, na lista, só o Nome de Referência, o Centro de Custo, a Conta, o Início, os valores, a Vida Útil, a Depreciação
 * Mensal e o Incluído por: a Unidade, o Departamento, a Descrição e a Condição de Pagamento ficam no modal, no Exportar e na planilha
 * das premissas. As larguras somam os 1.599 px úteis de uma tela de 1920 px com o menu aberto (a tela padrão do SIG), sem rolar para
 * os lados: o Centro de Custo, a Conta e o Incluído por inteiros, e o Nome de Referência com o resto; o texto longo quebra a linha.
 */
function colunasDaLista(contas: Dados["contasDosInvestimentos"], comCaixas: boolean): Array<Coluna<InvestimentoDoCenario> & { largura: number }> {
  return [
    // As caixas de marcar (com a edição), sem filtro; a do rótulo marca todos os da lista.
    ...(comCaixas ? [{ chave: "marcar", rotulo: "", semFiltro: true, classe: "!px-3", largura: 40 }] : []),
    { chave: "nome", rotulo: "Nome de Referência", valor: (i) => i.nomeReferencia, largura: comCaixas ? 207 : 247 },
    { chave: "centro", rotulo: "Centro de Custo", valor: (i) => i.centroCusto, largura: 238 },
    { chave: "conta", rotulo: "Conta", valor: (i) => rotuloDaConta(contas, i.unidade, i.departamento), largura: 298 },
    { chave: "inicio", rotulo: "Início", tipo: "data", valor: (i) => i.inicio, texto: (i) => MESES[i.inicio - 1], alinhamento: "direita", largura: 90 },
    { chave: "valorTotal", rotulo: "Valor Total", tipo: "numero", valor: (i) => i.valorTotal, texto: (i) => reais(i.valorTotal), alinhamento: "direita", largura: 130 },
    { chave: "valorPosUso", rotulo: "Valor Pós Uso", tipo: "numero", valor: (i) => i.valorPosUso, texto: (i) => reais(i.valorPosUso), alinhamento: "direita", largura: 136 },
    { chave: "vidaUtil", rotulo: "Vida Útil", tipo: "numero", valor: (i) => i.vidaUtil, texto: (i) => mesesDeVida(i.vidaUtil), alinhamento: "direita", largura: 104 },
    { chave: "depreciacao", rotulo: "Depreciação Mensal", tipo: "numero", valor: (i) => i.depreciacaoMensal, texto: (i) => reais(i.depreciacaoMensal), alinhamento: "direita", largura: 174 },
    // Quem incluiu (19/11/2026, pedido do Adão: com recorte, cada um altera e exclui só os seus).
    { chave: "incluidoPor", rotulo: "Incluído por", valor: (i) => i.incluidoPor, largura: 182 },
  ];
}

/** Os grupos da DRE dos Centros de Custo de cada departamento de Despesas (07/12/2026); o Extra-Operacional não tem centros. */
const GRUPOS_DO_DEPARTAMENTO: Record<DepartamentoDoInvestimento, string[]> = { LOGISTICA: ["DL"], TECNICO: ["DT"], COMERCIAL: ["DC"], ADMINISTRATIVO: ["DA"], EXTRA_OPERACIONAL: [] };
/**
 * Os Centros de Custo do modal: só os grupos de centros do cenário do Departamento — os de produção (CPP) na Matriz e na Filial
 * (Produção), os de serviços (CSM e CSC) em Serviços e, em Despesas, os do Departamento escolhido (sem ele, os quatro de despesas).
 */
function centrosDaUnidade(centros: Dados["centros"], unidade: number, departamento: DepartamentoDoInvestimento | "") {
  const grupos = unidade === 1 || unidade === 2 ? ["CPP"] : unidade === 3 ? ["CSM", "CSC"] : departamento ? GRUPOS_DO_DEPARTAMENTO[departamento] : ["DL", "DT", "DC", "DA"];
  return centros.filter((c) => grupos.includes(c.grupoDRE)).map((c) => c.grupo);
}

/** A confirmação do Excluir Selecionados (15/10/2026): a lista dos marcados e a soma do valor total; a DRE fica pendente de recálculo (21/11/2026). */
function ExcluirInvestimentosDialog({ id, investimentos, onFechar }: { id: string; investimentos: InvestimentoDoCenario[]; onFechar: (excluiu: boolean) => void }) {
  const queryClient = useQueryClient();
  const excluir = useMutation({
    mutationFn: () => cenariosService.excluirInvestimentos(id, investimentos.map((i) => i.id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      queryClient.invalidateQueries({ queryKey: ["relatorios"] });
      toast.success(`${investimentos.length} ${plural(investimentos.length, "investimento excluído", "investimentos excluídos")}; a DRE fica pendente de recálculo (Resultados / Recalcular).`);
      onFechar(true);
    },
  });
  const total = investimentos.reduce((s, i) => s + i.valorTotal, 0);
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar(false) : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-lg">
        <DialogHeader>
          <DialogTitle
            descricao={`A depreciação ${plural(investimentos.length, "do investimento", "dos investimentos")} sai da DRE do cenário no Recalcular dos Resultados, e a exclusão fica no histórico (tela Histórico, aba Alterações).`}
          >
            Excluir Investimentos Selecionados
          </DialogTitle>
          <DialogDescription>
            {investimentos.length} {plural(investimentos.length, "investimento", "investimentos")}, com o valor total de {reais(total)}
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
          {investimentos.map((i) => (
            <li key={i.id}>
              {i.nomeReferencia} <span className="text-gray-500">· {i.descricao} · {NOME_DA_UNIDADE[i.unidade]} · {reais(i.valorTotal)}</span>
            </li>
          ))}
        </ul>
        <Erro erro={excluir.isError ? mensagemDeErro(excluir.error, "Não foi possível excluir.") : null} />
        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-sm" onClick={() => onFechar(false)}>
            Cancelar
          </Button>
          <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50" disabled={excluir.isPending} onClick={() => excluir.mutate()}>
            <Trash2 className="size-4" />
            {excluir.isPending ? "Excluindo…" : "Excluir"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A aba Investimentos das premissas de um cenário analítico (13/10/2026): em cima, a Depreciação Base de cada unidade
 * mês a mês (digitada, com a replicação e o reajuste das premissas), com a depreciação dos investimentos e a total; embaixo,
 * a lista dos investimentos (Novo Investimento; clicar numa linha edita ou exclui), com a depreciação mensal (19/10/2026: sem o
 * Ganho Previsto, a Receita Bruta Prevista e o ROI; 11/12/2026: com os filtros nos rótulos e, como a Depreciação, na largura útil da
 * tela padrão — a Unidade, o Departamento, a Descrição e a Condição de Pagamento só no modal e no Exportar). As
 * caixas da lista (15/10/2026) marcam os investimentos, e "Excluir Selecionados" exclui os marcados de uma vez. Cada
 * investimento tem o Nome de Referência, único no cenário, que o identifica na planilha das premissas.
 */
export function InvestimentosDoCenario({ id, editavel }: { id: string; editavel: boolean }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "investimentos"], queryFn: () => cenariosService.investimentos(id) });
  const [aberto, setAberto] = useState<InvestimentoDoCenario | "novo" | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set());
  const [excluindo, setExcluindo] = useState(false);
  const pode = editavel && !!consulta.data?.editavel;
  // Os filtros padrão nos rótulos da lista (11/12/2026, pedido do Adão), com a ordem e o Exportar da lista filtrada.
  const contas = consulta.data?.contasDosInvestimentos;
  const colunas = useMemo(() => colunasDaLista(contas ?? [], pode), [contas, pode]);
  const tabela = useTabelaFiltravel(consulta.data?.investimentos, colunas);
  if (consulta.isError) return <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar os investimentos.")} />;
  if (consulta.isPending) return <Carregando />;
  const dados = consulta.data;
  const colunasDosInvestimentos: ColunaExportavel<InvestimentoDoCenario>[] = [
    { chave: "nome", rotulo: "Nome de Referência", valor: (i) => i.nomeReferencia },
    { chave: "unidade", rotulo: "Unidade", valor: (i) => NOME_DA_UNIDADE[i.unidade] },
    { chave: "departamento", rotulo: "Departamento", valor: (i) => departamentoDoInvestimento(i) },
    { chave: "centro", rotulo: "Centro de Custo", valor: (i) => i.centroCusto ?? "—" },
    { chave: "conta", rotulo: "Conta", valor: (i) => rotuloDaConta(dados.contasDosInvestimentos, i.unidade, i.departamento) },
    { chave: "descricao", rotulo: "Descrição", valor: (i) => i.descricao },
    { chave: "condicao", rotulo: "Condição de Pagamento", valor: (i) => i.condicaoPagamento ?? "—" },
    { chave: "inicio", rotulo: "Início", valor: (i) => MESES[i.inicio - 1] },
    { chave: "valorTotal", rotulo: "Valor Total", tipo: "numero", moeda: true, valor: (i) => Number(i.valorTotal), texto: (i) => reais(i.valorTotal) },
    { chave: "valorPosUso", rotulo: "Valor Pós Uso", tipo: "numero", moeda: true, valor: (i) => Number(i.valorPosUso), texto: (i) => reais(i.valorPosUso) },
    { chave: "vidaUtil", rotulo: "Vida Útil (meses)", tipo: "numero", valor: (i) => i.vidaUtil },
    { chave: "depreciacao", rotulo: "Depreciação Mensal", tipo: "numero", moeda: true, valor: (i) => Number(i.depreciacaoMensal), texto: (i) => reais(i.depreciacaoMensal) },
    { chave: "incluidoPor", rotulo: "Incluído por", valor: (i) => autorDoInvestimento(i) },
  ];
  // Os que o usuário altera e exclui (19/11/2026): com recorte, só os que ele incluiu; os outros ficam sem a caixa e sem a edição.
  // Com os filtros (11/12/2026), só os que eles deixam à mostra: o Excluir Selecionados não leva um marcado que o filtro escondeu.
  const alteraveis = tabela.filtradas.filter((i) => i.podeAlterar);
  // Só os marcados que ainda estão na lista (e que ele altera).
  const selecionados = alteraveis.filter((i) => marcados.has(i.id));
  const todos = alteraveis.length > 0 && selecionados.length === alteraveis.length;
  const marcar = (ids: string[], marca: boolean) =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      for (const x of ids) {
        if (marca) novo.add(x);
        else novo.delete(x);
      }
      return novo;
    });
  // As funções da lista (12/11/2026, pedido do Adão), com o Exportar por último; o Excluir Selecionados antes do Novo Investimento
  // (07/12/2026, pedido do Adão). Desde 18/12/2026 (pedido do Adão), na barra da tabela, só com os ícones, e o nome no rótulo da coluna
  // do nome (a descrição, na dica dele), como nas outras tabelas (TabelaComDestaque).
  const destaqueDaLista = (
    <Destaque
      titulo="Investimentos"
      descricao="Os investimentos do cenário, com o valor, o início e a vida útil. O SIG calcula a depreciação mensal de cada um a partir do Início."
      texto={`${contagem(tabela.total, tabela.totalGeral, ["investimento", "investimentos"])}${selecionados.length ? ` · ${selecionados.length} ${plural(selecionados.length, "marcado", "marcados")}` : ""}`}
    >
      {pode ? (
        <>
          <Button
            type="button"
            variant="outline"
            className="rounded-sm border-red-300 text-red-700 hover:bg-red-50"
            disabled={!selecionados.length}
            title={selecionados.length ? undefined : "Marque os investimentos na lista"}
            onClick={() => setExcluindo(true)}
          >
            <Trash2 className="size-4" />
            Excluir Selecionados
          </Button>
          <Button type="button" className={botaoPrimario} onClick={() => setAberto("novo")}>
            <Plus className="size-4" />
            Novo Investimento
          </Button>
        </>
      ) : null}
      {/* O Exportar (30/10/2026): a lista dos investimentos, com os filtros e a ordem dela e todas as colunas (11/12/2026: também a
          Unidade, o Departamento, a Descrição e a Condição de Pagamento, que saíram da lista). */}
      <ExportarTabela titulo="Cenário · Investimentos" colunas={colunasDosInvestimentos} linhas={tabela.filtradas} />
    </Destaque>
  );
  return (
    <div className="space-y-8">
      {/* O título e a descrição no card de destaque, com as funções da tabela à direita (12/11/2026, pedido do Adão). A Depreciação
          segue o recorte (19/11/2026): sem unidade no recorte (o Coordenador que edita a aba), só a lista dos investimentos. */}
      {dados.depreciacao.length ? (
        <TabelaEditavel
          titulo="Depreciação"
          subtitulo="A Depreciação Base de cada unidade, somada com a depreciação dos investimentos da tabela Investimentos."
          tituloNoDestaque
          meses={dados.meses}
          linhas={dados.depreciacao}
          editavel={pode}
          item={["conta", "contas"]}
          cabecalho="CONTA"
          titulosFortes
          // Na largura útil da tela padrão do SIG, sem rolar para os lados (11/12/2026, pedido do Adão).
          naTelaPadrao
          aoGravar={(alteracoes, origem) => cenariosService.gravarMensais(id, "BASE", alteracoes, origem)}
          mensagem={(n) => `${n} ${plural(n, "valor", "valores")} da depreciação base ${plural(n, "gravado", "gravados")}; a DRE fica pendente de recálculo (Resultados / Recalcular).`}
        />
      ) : null}
      <TabelaComDestaque
        destaque={destaqueDaLista}
        larguras={colunas.map((c) => c.largura)}
        cabecalho={tabela.linhaDoCabecalhoCom({
          // A caixa do rótulo marca e desmarca todos os da lista (com os filtros) que o usuário altera.
          marcar: (
            <input
              type="checkbox"
              aria-label="Marcar todos os investimentos"
              className="accent-black"
              checked={todos}
              disabled={!alteraveis.length}
              ref={(el) => {
                if (el) el.indeterminate = selecionados.length > 0 && !todos;
              }}
              onChange={() => marcar(alteraveis.map((i) => i.id), !todos)}
            />
          ),
        })}
        corpo={
          dados.investimentos.length === 0 ? (
            <tr>
              <td colSpan={colunas.length} className="px-3 py-6 text-center text-gray-500">
                Nenhum investimento no cenário.
              </td>
            </tr>
          ) : tabela.visiveis.length === 0 ? (
            <SemResultado colunas={colunas.length} onLimpar={tabela.limpar} />
          ) : (
            tabela.visiveis.map((i) => {
              // Com recorte, só os que ele incluiu se editam (19/11/2026); os outros, só na lista.
              const edita = pode && i.podeAlterar;
              return (
                <tr
                  key={i.id}
                  className={`border-t border-gray-100 ${edita ? "cursor-pointer hover:bg-gray-100" : ""}`}
                  onClick={edita ? () => setAberto(i) : undefined}
                  title={
                    edita
                      ? "Editar ou excluir o investimento"
                      : pode
                        ? `Incluído ${i.incluidoPor ? `por ${i.incluidoPor}` : "antes do registro de quem inclui"}: você altera e exclui só os investimentos que incluiu.`
                        : undefined
                  }
                >
                  {pode ? (
                    // A caixa marca sem abrir a edição (o clique na linha abre).
                    <td className="px-3 py-1.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Marcar ${i.nomeReferencia}`}
                        className="accent-black disabled:opacity-30"
                        disabled={!i.podeAlterar}
                        checked={i.podeAlterar && marcados.has(i.id)}
                        onChange={(e) => marcar([i.id], e.target.checked)}
                      />
                    </td>
                  ) : null}
                  <td className="px-3 py-1.5 font-medium break-words text-gray-900" title={i.nomeReferencia}>
                    {i.nomeReferencia}
                  </td>
                  <td className="px-3 py-1.5 break-words" title={i.centroCusto ?? undefined}>
                    {i.centroCusto ?? "—"}
                  </td>
                  <td className="px-3 py-1.5 break-words">{rotuloDaConta(dados.contasDosInvestimentos, i.unidade, i.departamento)}</td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">{MESES[i.inicio - 1]}</td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">{reais(i.valorTotal)}</td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">{reais(i.valorPosUso)}</td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">{mesesDeVida(i.vidaUtil)}</td>
                  {/* A Depreciação Mensal, calculada pelo SIG, no amarelo claro (27/11/2026, pedido do Adão). */}
                  <td className={`${FUNDO_CALCULADO} px-3 py-1.5 text-right font-bold whitespace-nowrap`}>{reais(i.depreciacaoMensal)}</td>
                  <td className="px-3 py-1.5 break-words text-gray-600" title={i.incluidoPor ?? undefined}>
                    {autorDoInvestimento(i)}
                  </td>
                </tr>
              );
            })
          )
        }
      />
      {aberto ? <InvestimentoDialog id={id} dados={dados} investimento={aberto === "novo" ? null : aberto} onFechar={() => setAberto(null)} /> : null}
      {excluindo ? (
        <ExcluirInvestimentosDialog
          id={id}
          investimentos={selecionados}
          onFechar={(excluiu) => {
            setExcluindo(false);
            if (excluiu) setMarcados(new Set());
          }}
        />
      ) : null}
    </div>
  );
}

/** O formulário de um investimento (novo ou existente, com Excluir), com a depreciação mensal calculada enquanto se digita. */
function InvestimentoDialog({ id, dados, investimento, onFechar }: { id: string; dados: Dados; investimento: InvestimentoDoCenario | null; onFechar: () => void }) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(investimento?.nomeReferencia ?? "");
  // As unidades da lista (19/11/2026): todas para quem edita a aba Investimentos, qualquer que seja o recorte.
  const [unidade, setUnidade] = useState<number>(investimento?.unidade ?? dados.contasDosInvestimentos[0]?.unidade ?? 1);
  // O Departamento dos investimentos de Despesas (12/11/2026; sem ele, é dos cinco).
  const [departamento, setDepartamento] = useState<DepartamentoDoInvestimento | "">(investimento?.departamento ?? "");
  // O Centro de Custo (07/12/2026): um grupo de centros do cenário, da unidade e do Departamento; em branco, sem centro.
  const [centro, setCentro] = useState(investimento?.centroCusto ?? "");
  const opcoesDeCentro = (u: number, d: DepartamentoDoInvestimento | "") => centrosDaUnidade(dados.centros, u, u === 4 ? d : "");
  // O de antes fica na lista, mesmo fora da unidade (o importado pela planilha).
  const centros = [...new Set([...opcoesDeCentro(unidade, departamento), ...(centro ? [centro] : [])])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  // Ao trocar a unidade ou o Departamento, o centro que não é deles sai.
  const mudarUnidade = (u: number) => {
    setUnidade(u);
    if (centro && !opcoesDeCentro(u, departamento).includes(centro)) setCentro("");
  };
  const mudarDepartamento = (d: DepartamentoDoInvestimento | "") => {
    setDepartamento(d);
    if (centro && !opcoesDeCentro(unidade, d).includes(centro)) setCentro("");
  };
  const [descricao, setDescricao] = useState(investimento?.descricao ?? "");
  const [condicao, setCondicao] = useState(investimento?.condicaoPagamento ?? "");
  const [inicio, setInicio] = useState(investimento?.inicio ?? 1);
  const [total, setTotal] = useState(paraCampo(investimento?.valorTotal));
  const [posUso, setPosUso] = useState(paraCampo(investimento?.valorPosUso ?? 0));
  const [vida, setVida] = useState(investimento ? String(investimento.vidaUtil) : "");
  const [excluir, setExcluir] = useState(false);
  const n = { total: lerNumero(total), posUso: lerNumero(posUso), vida: lerNumero(vida) };
  const valido =
    !!nome.trim() && !!descricao.trim() && typeof n.total === "number" && n.total > 0 && (n.posUso === null || (typeof n.posUso === "number" && n.posUso >= 0)) && typeof n.vida === "number" && n.vida >= 1 && Number.isInteger(n.vida);
  const mensal = typeof n.total === "number" && typeof n.vida === "number" && n.vida > 0 ? (n.total - (n.posUso ?? 0)) / n.vida : null;
  const gravar = useMutation({
    mutationFn: (apagar: boolean) => {
      if (apagar) return cenariosService.excluirInvestimento(id, investimento!.id);
      const d: DadosDoInvestimento = {
        nomeReferencia: nome.trim(),
        unidade: unidade as 1 | 2 | 3 | 4,
        descricao: descricao.trim(),
        condicaoPagamento: condicao.trim() || null,
        inicio,
        valorTotal: n.total as number,
        valorPosUso: (n.posUso as number | null) ?? 0,
        vidaUtil: n.vida as number,
        departamento: unidade === 4 && departamento ? departamento : null,
        centroCusto: centro || null,
      };
      return investimento ? cenariosService.alterarInvestimento(id, investimento.id, d) : cenariosService.criarInvestimento(id, d);
    },
    onSuccess: (_, apagar) => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      queryClient.invalidateQueries({ queryKey: ["relatorios"] });
      // A alteração que não muda a depreciação (o Centro de Custo, o nome, a descrição…) não pede o Recalcular (07/12/2026), como no serviço.
      // O Departamento que muda a conta de Despesas (08/12/2026) pede.
      const mesmaDepreciacao =
        !!investimento &&
        investimento.unidade === unidade &&
        (unidade !== 4 || investimento.conta.startsWith(`${siglaDaContaDeDespesas(departamento)}.`)) &&
        investimento.inicio === inicio &&
        investimento.vidaUtil === n.vida &&
        investimento.valorTotal.toFixed(2) === (n.total as number).toFixed(2) &&
        investimento.valorPosUso.toFixed(2) === ((n.posUso as number | null) ?? 0).toFixed(2);
      toast.success(
        apagar
          ? "Investimento excluído; a DRE fica pendente de recálculo (Resultados / Recalcular)."
          : mesmaDepreciacao
            ? "Investimento alterado."
            : investimento
              ? "Investimento alterado; a DRE fica pendente de recálculo (Resultados / Recalcular)."
              : "Investimento incluído; a DRE fica pendente de recálculo (Resultados / Recalcular).",
      );
      onFechar();
    },
  });
  const campo = (rotulo: string, idCampo: string, valor: string, mudar: (v: string) => void, extra?: { placeholder?: string; numero?: boolean; invalido?: boolean; descricao?: string }) => (
    <div className="space-y-1.5">
      <Label htmlFor={idCampo} descricao={extra?.descricao}>
        {rotulo}
      </Label>
      <Input
        id={idCampo}
        value={valor}
        onChange={(e) => mudar(e.target.value)}
        placeholder={extra?.placeholder}
        inputMode={extra?.numero ? "decimal" : undefined}
        className={`rounded-sm ${extra?.numero ? "text-right" : ""} ${extra?.invalido ? "border-red-400" : ""}`}
      />
    </div>
  );
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="max-h-[90vh] overflow-y-auto rounded-sm sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle descricao="A depreciação do investimento entra na conta da unidade (em Despesas, na do Departamento), mês a mês, a partir do Início e pela Vida Útil, somada à depreciação base.">
            {investimento ? "Editar Investimento" : "Novo Investimento"}
          </DialogTitle>
          {investimento ? <DialogDescription>{investimento.nomeReferencia}</DialogDescription> : null}
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {/* O Nome de Referência (15/10/2026): único no cenário; a planilha das premissas reconhece o investimento por ele. */}
          <div className="sm:col-span-2">{campo("Nome de Referência", "inv-nome", nome, setNome, { placeholder: "Ex.: Ponte Rolante 2027", descricao: "Único no cenário: a planilha das premissas reconhece o investimento por ele." })}</div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-unidade">Unidade</Label>
            <select id="inv-unidade" value={unidade} onChange={(e) => mudarUnidade(Number(e.target.value))} className={classeSelect}>
              {dados.contasDosInvestimentos.map((c) => (
                <option key={c.unidade} value={c.unidade}>
                  {c.nomeUnidade}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-conta" descricao="A conta de depreciação da unidade: a do maquinário de produção, a do maquinário de serviços ou a do patrimônio; em Despesas, a do Departamento.">
              Conta
            </Label>
            {/* A conta é a de depreciação da unidade: a do maquinário de produção, de serviços ou do patrimônio; em Despesas, a do
                Departamento (08/12/2026). */}
            <select id="inv-conta" value={unidade} disabled className={`${classeSelect} bg-gray-50 text-gray-700`}>
              <option value={unidade}>{rotuloDaConta(dados.contasDosInvestimentos, unidade, departamento)}</option>
            </select>
          </div>
          {/* O Departamento em todas as unidades, em meio modal e, logo depois, o Centro de Custo (07/12/2026, pedido do Adão): na Matriz,
              na Filial e em Serviços, o da unidade, fixo como a Conta; em Despesas, escolhido. */}
          <div className="space-y-1.5">
            <Label htmlFor="inv-departamento">Departamento</Label>
            {unidade === 4 ? (
              <select id="inv-departamento" value={departamento} onChange={(e) => mudarDepartamento(e.target.value as DepartamentoDoInvestimento | "")} className={classeSelect}>
                <option value="">Todos os Departamentos de Despesas</option>
                {dados.departamentos.map((d) => (
                  <option key={d} value={d}>
                    {NOME_DO_DEPARTAMENTO_DO_INVESTIMENTO[d]}
                  </option>
                ))}
              </select>
            ) : (
              <select id="inv-departamento" value={unidade} disabled className={`${classeSelect} bg-gray-50 text-gray-700`}>
                <option value={unidade}>{DEPARTAMENTO_DA_UNIDADE[unidade]}</option>
              </select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-centro" descricao="O grupo de centros de custo que recebe a depreciação do investimento, nos Resultados do cenário.">
              Centro de Custo
            </Label>
            <select id="inv-centro" value={centro} onChange={(e) => setCentro(e.target.value)} className={classeSelect}>
              <option value="">Sem Centro de Custo</option>
              {centros.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">{campo("Descrição", "inv-descricao", descricao, setDescricao)}</div>
          <div className="sm:col-span-2">{campo("Condição de Pagamento", "inv-condicao", condicao, setCondicao, { placeholder: "Ex.: entrada de 30% + 10 parcelas mensais" })}</div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-inicio">Início</Label>
            <select id="inv-inicio" value={inicio} onChange={(e) => setInicio(Number(e.target.value))} className={classeSelect}>
              {MESES.map((m, k) => (
                <option key={m} value={k + 1}>
                  {m}/{dados.ano}
                </option>
              ))}
            </select>
          </div>
          {campo("Valor Total (R$)", "inv-total", total, setTotal, { numero: true, invalido: total !== "" && !(typeof n.total === "number" && n.total > 0) })}
          {campo("Valor Pós Uso (R$)", "inv-posuso", posUso, setPosUso, { numero: true, invalido: n.posUso === undefined })}
          {campo("Vida Útil (meses)", "inv-vida", vida, setVida, { numero: true, invalido: vida !== "" && !(typeof n.vida === "number" && n.vida >= 1 && Number.isInteger(n.vida)) })}
          <div className="rounded-sm border border-gray-200 bg-gray-50 px-3 py-2 text-sm sm:col-span-2">
            <p>
              <span className="text-gray-600">Depreciação Mensal: </span>
              <span className="font-bold text-gray-900">{reais(mensal)}</span>
            </p>
          </div>
        </div>
        <Erro erro={gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar o investimento.") : null} />
        <DialogFooter>
          {investimento ? (
            excluir ? (
              <span className="flex items-center gap-2 text-sm text-gray-700 sm:mr-auto">
                Excluir o investimento?
                <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50" disabled={gravar.isPending} onClick={() => gravar.mutate(true)}>
                  Sim, Excluir
                </Button>
              </span>
            ) : (
              <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50 sm:mr-auto" onClick={() => setExcluir(true)}>
                <Trash2 className="size-4" />
                Excluir
              </Button>
            )
          ) : null}
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!valido || gravar.isPending} onClick={() => gravar.mutate(false)}>
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A aba Extra-Operacional das premissas de um cenário analítico (13/10/2026), como os Lançamentos Manuais do
 * fechamento: o imposto de renda e a contribuição social e as receitas e despesas financeiras, mês a mês, em Despesas e
 * Extra e no RN (no RN, também as Assessorias e Consultorias da DA, 26/11/2026), com a replicação e o reajuste das premissas.
 */
export function ExtraDoCenario({ id, editavel }: { id: string; editavel: boolean }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "extra"], queryFn: () => cenariosService.extraOperacional(id) });
  if (consulta.isError) return <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar o extra-operacional.")} />;
  if (consulta.isPending) return <Carregando />;
  const dados = consulta.data;
  const pode = editavel && dados.editavel;
  const aoGravar = (alteracoes: Array<{ linha: string; mes: number; valor: number }>, origem: OrigemDaGravacao) => cenariosService.gravarMensais(id, "EXTRA", alteracoes, origem);
  const mensagem = (n: number) => `${n} ${plural(n, "valor", "valores")} do extra-operacional ${plural(n, "gravado", "gravados")}; a DRE fica pendente de recálculo (Resultados / Recalcular).`;
  return (
    // Uma barra da marcação só, para as tabelas de todas as unidades (18/12/2026, pedido do Adão): MarcacaoUnica.
    <MarcacaoUnica
      tabelas={pode ? dados.tabelas.map((t) => ({ id: String(t.unidade), titulo: t.nome, linhas: t.linhas, aoGravar })) : []}
      meses={dados.meses}
      editavel={pode}
      item={["conta", "contas"]}
      mensagem={mensagem}
    >
    <div className="space-y-8">
      {dados.tabelas.map((t) => (
        <TabelaEditavel
          key={t.unidade}
          chave={String(t.unidade)}
          titulo={t.nome}
          // O título no card de destaque, com as funções da tabela à direita (12/11/2026, pedido do Adão).
          tituloNoDestaque
          meses={dados.meses}
          linhas={t.linhas}
          editavel={pode}
          item={["conta", "contas"]}
          cabecalho="CONTA"
          // Na largura útil da tela padrão do SIG, sem rolar para os lados, como a Depreciação (11/12/2026, pedido do Adão).
          naTelaPadrao
          aoGravar={aoGravar}
          mensagem={mensagem}
        />
      ))}
    </div>
    </MarcacaoUnica>
  );
}
