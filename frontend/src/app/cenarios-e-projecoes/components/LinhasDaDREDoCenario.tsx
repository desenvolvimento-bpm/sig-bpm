"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeftRight, Lock, Save, Square, SquareCheckBig } from "lucide-react";

import { type ColunaExportavel, ExportarTabela } from "@/components/shared/ExportarTabela";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { Button } from "@/components/ui/button";

import { useAlteracoesPendentes } from "@/lib/alteracoesPendentes";
import { plural } from "@/lib/texto";

import { Agrupador, fundoDaLinha, SeletorNivel, useNiveisDRE } from "@/app/fechamento-mensal/[anoMes]/resultados/components/NiveisDRE";
import { mensagemDeErro } from "@/app/resultados-empresariais/services/relatoriosService";

import { cenariosService, type LinhasDaDREDoCenario } from "../services/cenariosService";
import { botaoPrimario, Erro } from "./CenarioDialog";
import { Caixa } from "./ComparativoCenario";
import { Destaque, TabelaComDestaque } from "./DestaqueDaAba";

type LinhaDaAba = LinhasDaDREDoCenario["linhas"][number];

/**
 * A aba Linhas da DRE das Configurações dos analíticos (28/12/2026, pedido do Adão: "lista as contas por Departamento e Grupo, com check box
 * (como em Cenários Sintéticos / Configurações / Comparativo)... Acima da tabela com as contas deve ter uma barra de ações com: (em cinza)
 * Selecionar Todas, Desmarcar Todas e Inverter Seleção"): as contas que as Premissas editam, na árvore da DRE (os Departamentos, os Grupos e
 * as contas, com as setas e os níveis da Variação Máxima dos sintéticos). A conta marcada é editável por todos que editam a aba dela nas
 * Premissas; a desmarcada (bloqueada), só por quem criou o cenário e pelo Administrador. A caixa de um Departamento ou de um Grupo marca as
 * contas abaixo dele. Na barra, a contagem e, só com os ícones, em cinza como o resto da barra (28/12/2026, pedido do Adão), Selecionar Todas,
 * Desmarcar Todas e Inverter Seleção (com um filtro, só nas contas que passam por ele), o Gravar e, por último, o Exportar.
 */
export function LinhasDaDREDoCenarioAba({ id, podeEditar }: { id: string; podeEditar: boolean }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "linhas-dre"], queryFn: () => cenariosService.linhasDaDRE(id) });
  if (consulta.isError) return <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar as Linhas da DRE.")} />;
  if (consulta.isPending) return <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
  return <Formulario key={JSON.stringify(consulta.data.linhas.map((l) => [l.codigo, l.editavel]))} id={id} dados={consulta.data} podeEditar={podeEditar && consulta.data.podeEditar} />;
}

function Formulario({ id, dados, podeEditar }: { id: string; dados: LinhasDaDREDoCenario; podeEditar: boolean }) {
  const queryClient = useQueryClient();
  const contas = dados.linhas.filter((l) => l.conta);
  const original = new Set(contas.filter((l) => l.editavel).map((l) => l.codigo));
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set(original));
  const niveis = useNiveisDRE(dados.linhas, "sig.cenarios.linhasDaDRE.nivel");
  const nome = new Map(dados.linhas.map((l) => [l.codigo, l.descricao]));
  // As contas de um Departamento ou de um Grupo: a caixa dele marca todas.
  const contasDe = (l: LinhaDaAba) => (l.conta ? [l.codigo] : niveis.abaixo(l).filter((x) => x.conta).map((x) => x.codigo));
  const marcacaoDe = (codigos: string[]) => {
    const n = codigos.filter((c) => marcadas.has(c)).length;
    return n === 0 ? ("nenhuma" as const) : n === codigos.length ? ("todas" as const) : ("parte" as const);
  };
  const marcar = (codigos: string[], marcar: boolean) =>
    setMarcadas((atual) => {
      const novo = new Set(atual);
      for (const c of codigos) {
        if (marcar) novo.add(c);
        else novo.delete(c);
      }
      return novo;
    });
  const mudou = contas.length !== 0 && (marcadas.size !== original.size || [...marcadas].some((c) => !original.has(c)));
  useAlteracoesPendentes(mudou);
  const gravar = useMutation({
    mutationFn: () => cenariosService.gravarLinhasDaDRE(id, contas.filter((l) => !marcadas.has(l.codigo)).map((l) => l.codigo)),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      const bloqueadas = r.linhas.filter((l) => l.conta && !l.editavel).length;
      toast.success(`Linhas da DRE gravadas: ${bloqueadas} ${plural(bloqueadas, "conta bloqueada", "contas bloqueadas")}.`);
    },
  });
  const situacao = (l: LinhaDaAba) => {
    const estado = marcacaoDe(contasDe(l));
    return estado === "todas" ? "Editável" : estado === "nenhuma" ? "Bloqueada" : "Várias";
  };
  // Os filtros padrão nos rótulos: sem filtro nem ordem, a árvore da DRE; com eles, as linhas que passam (de todos os níveis).
  const colunasDoFiltro: Coluna<LinhaDaAba>[] = [
    { chave: "linha", rotulo: "Linha da DRE", valor: (l) => l.descricao },
    { chave: "edicao", rotulo: "Edição nas Premissas", valor: situacao },
  ];
  const tabela = useTabelaFiltravel(niveis.linhas, colunasDoFiltro);
  const visiveis = tabela.ativos ? tabela.filtradas : niveis.linhas.filter(niveis.visivel);
  // A parte cinza vale para as contas que passam pelos filtros (sem filtro, todas).
  const alvo = (tabela.ativos ? tabela.filtradas.flatMap((l) => contasDe(l)) : contas.map((l) => l.codigo)).filter((c, k, xs) => xs.indexOf(c) === k);
  const inverter = () =>
    setMarcadas((atual) => {
      const novo = new Set(atual);
      for (const c of alvo) {
        if (novo.has(c)) novo.delete(c);
        else novo.add(c);
      }
      return novo;
    });
  // O Exportar: as contas, com o Departamento e o Grupo de cada uma e a edição gravada.
  const colunasExportadas: ColunaExportavel<LinhaDaAba>[] = [
    { chave: "departamento", rotulo: "Departamento", valor: (l) => nome.get(l.acima[0] ?? "") ?? "" },
    { chave: "grupo", rotulo: "Grupo", valor: (l) => (l.acima.length > 1 ? (nome.get(l.acima[l.acima.length - 1]) ?? "") : "") },
    { chave: "conta", rotulo: "Conta", valor: (l) => l.descricao },
    { chave: "edicao", rotulo: "Edição nas Premissas", valor: (l) => (l.editavel ? "Editável" : "Bloqueada") },
  ];
  const destaque = (
    <Destaque
      titulo="Linhas da DRE"
      descricao="As contas que as Premissas editam, por Departamento e Grupo. Marcadas: editáveis por todos que editam a aba delas nas Premissas. Desmarcadas (bloqueadas): só quem criou o cenário e o Administrador as editam."
      texto={`${marcadas.size} de ${contas.length} ${plural(contas.length, "conta editável", "contas editáveis")}${mudou ? " (não gravado)" : ""}`}
      abaixo={gravar.isError ? <Erro erro={mensagemDeErro(gravar.error, "Não foi possível gravar as Linhas da DRE.")} /> : null}
    >
      {/* A seleção das contas: só os ícones, como o resto da barra (o nome na dica). */}
      {podeEditar ? (
        <Button type="button" variant="outline" disabled={!alvo.length} onClick={() => marcar(alvo, true)} title={tabela.ativos ? "marca as contas que passam pelos filtros" : "marca todas as contas"}>
          <SquareCheckBig className="size-4" />
          Selecionar Todas
        </Button>
      ) : null}
      {podeEditar ? (
        <Button type="button" variant="outline" disabled={!alvo.length} onClick={() => marcar(alvo, false)} title={tabela.ativos ? "desmarca as contas que passam pelos filtros" : "desmarca todas as contas"}>
          <Square className="size-4" />
          Desmarcar Todas
        </Button>
      ) : null}
      {podeEditar ? (
        <Button type="button" variant="outline" disabled={!alvo.length} onClick={inverter} title={tabela.ativos ? "inverte a marcação das contas que passam pelos filtros" : "inverte a marcação de todas as contas"}>
          <ArrowLeftRight className="size-4" />
          Inverter Seleção
        </Button>
      ) : null}
      {podeEditar ? (
        <Button type="button" className={botaoPrimario} disabled={!mudou || gravar.isPending} onClick={() => gravar.mutate()}>
          <Save className="size-4" />
          {gravar.isPending ? "Gravando…" : "Gravar"}
        </Button>
      ) : null}
      <ExportarTabela titulo="Cenário · Configurações · Linhas da DRE" colunas={colunasExportadas} linhas={contas} />
    </Destaque>
  );
  return (
    <TabelaComDestaque
      destaque={destaque}
      larguras={[620, 260]}
      cabecalho={tabela.linhaDoCabecalhoCom(
        {},
        {
          linha: (
            <>
              <SeletorNivel nivel={niveis.nivelGeral} onEscolher={niveis.escolherNivel} />
              {podeEditar ? <Caixa rotulo="Marcar todas as contas" estado={marcacaoDe(contas.map((l) => l.codigo))} onMudar={(m) => marcar(contas.map((l) => l.codigo), m)} /> : null}
            </>
          ),
        },
      )}
      corpo={
        visiveis.length === 0 ? (
          <SemResultado colunas={2} onLimpar={tabela.limpar} />
        ) : (
          visiveis.map((l) => {
            const codigos = contasDe(l);
            const estado = marcacaoDe(codigos);
            return (
              <tr key={l.codigo} className={`border-t border-gray-100 ${fundoDaLinha(l)}`}>
                <td className={`py-1.5 pr-3 ${niveis.recuo(l)} ${l.conta ? "text-gray-700" : "font-bold text-gray-900"}`}>
                  <span className="flex min-w-0 items-center gap-1">
                    <Agrupador grupo={niveis.grupo(l)} fechado={niveis.fechado(l)} onAlternar={() => niveis.alternar(l.codigo)} />
                    {podeEditar ? (
                      <Caixa rotulo={`Marcar ${l.descricao}`} estado={estado} onMudar={(m) => marcar(codigos, m)} />
                    ) : (
                      <input type="checkbox" aria-label={l.descricao} className="size-3.5 shrink-0 accent-black" checked={estado === "todas"} disabled readOnly />
                    )}
                    <span className="min-w-0 break-words" title={l.descricao}>
                      {l.descricao}
                    </span>
                  </span>
                </td>
                <td className="px-3 py-1.5 text-gray-700">
                  {estado === "nenhuma" ? (
                    <span className="inline-flex items-center gap-1.5" title="Só quem criou o cenário e o Administrador editam nas Premissas">
                      <Lock className="size-3.5 shrink-0" />
                      Bloqueada
                    </span>
                  ) : estado === "todas" ? (
                    "Editável"
                  ) : (
                    `Várias (${codigos.filter((c) => marcadas.has(c)).length} de ${codigos.length} editáveis)`
                  )}
                </td>
              </tr>
            );
          })
        )
      }
    />
  );
}
