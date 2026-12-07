"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Plus } from "lucide-react";

import { ExportarTabela } from "@/components/shared/ExportarTabela";
import { SemResultado, useTabelaFiltravel } from "@/components/shared/TabelaFiltravel";
import { Button } from "@/components/ui/button";
import type { Coluna } from "@/lib/filtrosDeTabela";
import { plural } from "@/lib/texto";

import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { NOMES_DO_TIPO, RegraDeRateioDialog, type FonteDasRegras } from "@/app/cadastros/regras-rateio/RegraDeRateioDialog";

import { cenariosService, type RegraDoCenario, type RegrasDoCenario } from "../services/cenariosService";
import { useTrazerNovos } from "./CadastrosDoCenario";
import { botaoPrimario, Erro } from "./CenarioDialog";
import { Destaque, LinhaVazia, TabelaComDestaque, TD } from "./DestaqueDaAba";

/**
 * A aba Regras de Rateio das Configurações dos cenários analíticos (21/11/2026, pedido do Adão; 03/12/2026, Etapa 3 da reformulação
 * dos rateios: no modelo das Regras de Rateio dos Cadastros Gerais): a cópia das regras com que o cenário calcula — o Rótulo, o Tipo
 * (Paramétrico, Resultados, Fixo ou Unidade), a vigência e a tabela do tipo —, no mesmo modal dos Cadastros Gerais (RegraDeRateioDialog
 * com a fonte do cenário). "Nova Regra" inclui uma regra só no cenário; o clique numa linha abre a regra (quem não edita, só lê);
 * "Trazer Novos" inclui as regras que surgiram nos Cadastros Gerais. Cada mudança deixa a DRE do cenário pendente de recálculo.
 */

/** "MM/AAAA" → "AAAA-MM", para a ordem das colunas de mês. */
const ordemDoMes = (t: string | null) => {
  const m = /^(\d{2})\/(\d{4})$/.exec(t ?? "");
  return m ? `${m[2]}-${m[1]}` : t;
};
const origemDa = (r: RegraDoCenario) => (r.doCenario ? "Só no cenário" : "Cadastros Gerais");

const COLUNAS: Coluna<RegraDoCenario>[] = [
  { chave: "rotulo", rotulo: "Rótulo", valor: (r) => r.nome },
  { chave: "tipo", rotulo: "Tipo", valor: (r) => NOMES_DO_TIPO[r.tipo] ?? r.tipo },
  { chave: "resumo", rotulo: "Resumo", valor: (r) => r.resumo },
  { chave: "inicio", rotulo: "Início", tipo: "data", valor: (r) => ordemDoMes(r.inicioTexto), texto: (r) => r.inicioTexto },
  { chave: "fim", rotulo: "Fim", tipo: "data", valor: (r) => ordemDoMes(r.fimTexto), texto: (r) => r.fimTexto },
  { chave: "centros", rotulo: "Centros", tipo: "numero", alinhamento: "direita", valor: (r) => r.centros },
  { chave: "ativo", rotulo: "Ativa", valor: (r) => (r.ativo ? "Sim" : "Não") },
  { chave: "origem", rotulo: "Origem", valor: origemDa },
];
const LARGURAS = [300, 120, 380, 100, 100, 100, 80, 150];

/** A fonte do modal das regras: a cópia das regras do cenário (as opções dos campos vêm com a lista). */
function fonteDoCenario(id: string, dados: RegrasDoCenario, aoMudar: () => void): FonteDasRegras {
  return {
    chaveDaConsulta: ["cenarios", id, "cadastros", "regras"],
    definicao: () => Promise.resolve({ campos: dados.campos }),
    ler: (regraId) => cenariosService.regraDoCenario(id, regraId),
    gravar: (regraId, corpo) => cenariosService.gravarRegraDoCenario(id, regraId, corpo),
    excluir: (regraId) => cenariosService.excluirRegraDoCenario(id, regraId),
    aoMudar,
    textos: {
      titulo: { existente: "Regra de Rateio do Cenário", nova: "Nova Regra de Rateio do Cenário" },
      descricao:
        "A regra divide o custo dos centros de custo do cenário entre as unidades da DRE (o destino do custo na DRE vem dela). As regras das chaves dividem pelas bases das premissas do cenário.",
      gravada: "Regra de Rateio gravada no cenário.",
      excluida: "Regra de Rateio excluída do cenário.",
      emUso: (centros) => `Em uso por ${centros} ${plural(centros, "centro de custo", "centros de custo")} do cenário.`,
      daChave: (chave) =>
        `Regra da chave ${chave}: o Tipo e a Chave não mudam. Os centros do cenário com ela seguem, em cada mês, a regra da chave vigente nele; as Paramétricas dividem pelas bases das premissas do cenário, e as Fixas, pelos percentuais.`,
      unidade:
        "O custo de cada grupo de centros vai à unidade da filial dele: a filial em que os centros do grupo mais lançaram no realizado (a filial 1, a Matriz; a 2, a Filial).",
      semDestinoNaDRE:
        "A DRE do cenário ainda não divide uma regra assim (várias unidades sem chave, ou Resultados) entre as unidades, como nos Cadastros Gerais: os centros de custo do cenário só a escolhem quando a DRE passar a dividi-la.",
      exclusao: (nome, registro) =>
        `Excluir a Regra de Rateio ${nome} do cenário?${registro.doCenario ? "" : " Nos Cadastros Gerais, ela continua."} A DRE do cenário fica pendente de recálculo (Resultados / Recalcular).`,
    },
  };
}

export function RegrasDoCenarioAba({ id, podeEditar }: { id: string; podeEditar: boolean }) {
  const queryClient = useQueryClient();
  const consulta = useQuery({ queryKey: ["cenarios", id, "cadastros", "regras"], queryFn: () => cenariosService.regrasDoCenario(id) });
  const [aberta, setAberta] = useState<{ id: string | null } | null>(null);
  const trazerNovos = useTrazerNovos(id);
  const tabela = useTabelaFiltravel(consulta.data?.regras, COLUNAS);
  if (consulta.isError) return <Erro erro={mensagemDeErro(consulta.error, "Erro ao carregar as regras de rateio do cenário.")} />;
  if (consulta.isPending) return <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;
  const dados = consulta.data;
  const pode = podeEditar && dados.editavel;
  // A DRE do cenário fica pendente de recálculo: as telas do cenário (e o destaque dos Resultados) se atualizam.
  const fonte = fonteDoCenario(id, dados, () => queryClient.invalidateQueries({ queryKey: ["cenarios", id] }));
  const destaque = (
    <Destaque
      titulo="Regras de Rateio"
      descricao="A cópia das Regras de Rateio dos Cadastros Gerais neste cenário, com as incluídas só nele: o cálculo do cenário usa estas regras. As das chaves dividem pelas bases das premissas do cenário; as Fixas, pelos percentuais."
      abaixo={
        dados.avisos.length ? (
          <ul className="space-y-0.5 text-xs text-red-700">
            {dados.avisos.map((a) => (
              <li key={a} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                {a}
              </li>
            ))}
          </ul>
        ) : null
      }
    >
      {pode ? (
        <>
          {trazerNovos.botao}
          <Button type="button" className={botaoPrimario} onClick={() => setAberta({ id: null })}>
            <Plus className="size-4" />
            Nova Regra
          </Button>
        </>
      ) : null}
      <ExportarTabela titulo="Cenário · Configurações · Regras de Rateio" colunas={COLUNAS} linhas={tabela.filtradas} />
    </Destaque>
  );
  return (
    <>
      <TabelaComDestaque
        destaque={destaque}
        larguras={LARGURAS}
        cabecalho={tabela.linhaDoCabecalho}
        corpo={
          dados.regras.length === 0 ? (
            <LinhaVazia colunas={COLUNAS.length} texto="Nenhuma regra de rateio no cenário." />
          ) : tabela.visiveis.length === 0 ? (
            <SemResultado colunas={COLUNAS.length} onLimpar={tabela.limpar} />
          ) : (
            tabela.visiveis.map((r) => (
              <tr
                key={r.id}
                className={`cursor-pointer border-t border-gray-100 hover:bg-gray-100 ${r.ativo ? "" : "text-gray-400"}`}
                onClick={() => setAberta({ id: r.id })}
                title={pode ? "Editar a regra no cenário" : "Ver a regra"}
              >
                <td className={`${TD} font-medium`} title={r.semEfeitoNaDRE ? `${r.nome}: ${r.semEfeitoNaDRE}` : r.nome}>
                  {r.semEfeitoNaDRE ? <AlertTriangle aria-label="A DRE ainda não divide esta regra" className="mr-1.5 inline size-3.5 align-[-2px] text-gray-500" /> : null}
                  {r.nome}
                </td>
                <td className={TD}>{NOMES_DO_TIPO[r.tipo] ?? r.tipo}</td>
                <td className={TD} title={r.resumo}>
                  {r.resumo}
                </td>
                <td className={TD}>{r.inicioTexto}</td>
                <td className={TD}>{r.fimTexto ?? "—"}</td>
                <td className={`${TD} text-right`}>{r.centros || "—"}</td>
                <td className={TD}>{r.ativo ? "Sim" : "Não"}</td>
                <td className={TD}>{origemDa(r)}</td>
              </tr>
            ))
          )
        }
      />
      {trazerNovos.dialogo}
      {aberta ? <RegraDeRateioDialog entidade="regras-rateio" id={aberta.id} pode={pode} fonte={fonte} onFechar={() => setAberta(null)} /> : null}
    </>
  );
}
