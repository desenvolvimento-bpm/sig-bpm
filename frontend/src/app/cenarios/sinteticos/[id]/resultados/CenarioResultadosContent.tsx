"use client";

import { useMemo, useState } from "react";

import type { LinhaResultado, MesRelatorio } from "@/app/relatorios/services/relatoriosService";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { useAbaLembrada } from "@/hooks/useAbaLembrada";
import { Abas } from "@/components/shared/Abas";
import { ExportarRelatorio, type OpcaoExportar } from "@/app/relatorios/components/ExportarRelatorio";
import { CabecalhoDaTela } from "@/components/shared/CabecalhoDaTela";
import { FaixaIndicadores } from "@/components/shared/FaixaIndicadores";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";
import { useRegistrarAcessoTela } from "@/hooks/useRegistrarAcessoTela";
import { plural } from "@/lib/texto";

import { PainelDeLinhas, TabelaResultados } from "@/app/relatorios/resultados/ResultadosContent";
import { InfoAgrupamento } from "@/app/competencias/[anoMes]/dre/components/InfoAgrupamento";
import { BarraComLupa, ListaNaLupa } from "@/components/shared/ListaNaLupa";
import { mensagemDeErro } from "@/app/relatorios/services/relatoriosService";
import { useRotulosDosValores, useTipoGrafico } from "@/app/relatorios/components/GraficoRealizadoOrcado";

import { AvisoMarcado, estaTravado } from "../../../components/AvisoMarcado";
import { EdicaoDRE } from "../../../components/EdicaoDRE";
import { AvisoRateiosSemBase } from "../../../components/CentrosDoCenario";
import { ComposicaoDaLinhaDialog, ComposicaoDoValorDialog } from "../../../components/ComposicaoDaLinhaDialog";
import { BotaoContasDoBalancete } from "../../../components/ContasDoBalancete";
import { cenariosService, type Cenario } from "../../../services/cenariosService";
import { botaoPrimario } from "../../../components/CenarioDialog";
import { useTipoDoCenario } from "../../../components/tipoDoCenario";
import { IndicadoresDoCenario } from "../indicadores/CenarioIndicadoresContent";
import { ehAConta } from "@/lib/contasDaDRE";
import { NotaCustosDeServicosAgrupados } from "@/components/shared/NotaCustosDeServicosAgrupados";

/** As visões da DRE do cenário: as de Resultados Empresariais, sem os centros de custo. */
const VISOES = [
  { chave: "0", aba: "consolidado", nome: "Consolidado" },
  { chave: "1", aba: "matriz", nome: "Matriz" },
  { chave: "2", aba: "filial", nome: "Filial" },
  { chave: "3", aba: "servicos", nome: "Serviços" },
  { chave: "4", aba: "despesas", nome: "Despesas" },
  // O Extra-Operacional (27/11/2026, o teste da separação; a unidade 6), depois de Despesas.
  { chave: "6", aba: "extra_operacional", nome: "Extra-Operacional" },
  { chave: "5", aba: "rn", nome: "RN" },
  // A Leben (27/11/2026, pedido do Adão), depois do RN.
  { chave: "7", aba: "leben", nome: "Leben" },
];

const Carregando = () => <div className="h-64 animate-pulse rounded-sm bg-gray-100" />;

/**
 * As linhas que abrem a Composição do Valor nos analíticos (13/12/2026, pedido do Adão: "Inclua nas demais abas de Resultados"): todas,
 * menos os volumes (o servidor manda as linhas sem a lupa dos lançamentos, que o cenário não tem).
 */
const comComposicao = <D extends { linhas: LinhaResultado[] }>(d: D): D => ({ ...d, linhas: d.linhas.map((l) => ({ ...l, podeDetalhar: !l.volume })) });

/** O valor aberto na Composição do Valor: a linha da tabela e o mês. */
type ValorAberto = { linha: LinhaResultado; mes: MesRelatorio };

function Visao({ id, visao, nome, analitico }: { id: string; visao: number; nome: string; analitico: boolean }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "resultados", visao], queryFn: () => cenariosService.resultados(id, visao) });
  // Nos analíticos (13/12/2026), o valor de um mês abre a Composição do Valor, como na aba Linhas.
  const [composicao, setComposicao] = useState<ValorAberto | null>(null);
  const dados = useMemo(() => (analitico && consulta.data ? comComposicao(consulta.data) : consulta.data), [analitico, consulta.data]);
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os resultados do cenário.")}</p>
      </div>
    );
  }
  if (consulta.isPending || !dados) return <Carregando />;
  if (dados.linhas.every((l) => l.tipo === "SECAO")) {
    return (
      <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">
        {analitico
          ? `O cenário ainda não tem a DRE de ${nome}: ela é calculada a partir das premissas do cenário.`
          : `O cenário não tem a DRE de ${nome}. Importe um arquivo com a aba dela em Configurações / Cenário (Importar Arquivo, na barra da tabela das Referências).`}
      </p>
    );
  }
  return (
    <>
      <TabelaResultados
        key={visao}
        dados={dados}
        titulo={`Resultados · ${nome}`}
        visao={visao === 0 ? { consolidado: true } : { unidade: visao }}
        nomeVisao={nome}
        consultas={false}
        doCenario
        // O Consolidado sem as colunas R$/m³ (27/11/2026, pedido do Adão), como os Centros de Custo.
        semUnitario={visao === 0}
        // Nos analíticos (13/11/2026), as Contas do Balancete de cada conta (as linhas de item e os Impostos Operacionais, sem os volumes).
        acaoDaLinha={
          analitico
            ? (l) =>
                !l.volume && (l.tipo === "ITEM" || ehAConta(l, "Impostos Operacionais")) ? <BotaoContasDoBalancete id={id} linha={l.codigo} descricao={l.descricao} /> : null
            : undefined
        }
        aoAbrirMes={analitico ? (l, m) => setComposicao({ linha: l, mes: m }) : undefined}
        rotuloDoValor={analitico ? "Composição" : undefined}
      />
      {composicao ? (
        <ComposicaoDoValorDialog
          id={id}
          chave={["cenarios", id, "resultados", "composicao", visao, composicao.linha.codigo]}
          buscar={(mes) => cenariosService.composicaoDoValor(id, { visao, mes, codigo: composicao.linha.codigo })}
          tipo={visao === 0 ? "CONSOLIDADO" : "UNIDADE"}
          nome={nome}
          descricao={composicao.linha.descricao}
          onde={`na aba ${nome} dos Resultados do cenário`}
          mes={composicao.mes.mes}
          rotuloDoMes={composicao.mes.rotulo}
          meses={dados.meses}
          abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
          onFechar={() => setComposicao(null)}
        />
      ) : null}
    </>
  );
}


/**
 * A aba Centros de Custo dos Resultados de um cenário analítico (19/11/2026, pedido do Adão: como a de Resultados
 * Empresariais): a lista dos grupos de centros com valor (desde 11/12/2026, na lupa antes do nome, no rótulo da tabela), com a busca, e a DRE do escolhido (as contas, as
 * atribuições e o total do grupo, mês a mês, sobre as bases do Consolidado do cenário).
 */
function VisaoCentros({ id, escolhido, onEscolher }: { id: string; escolhido: string | null; onEscolher: (g: string) => void }) {
  const grupos = useQuery({ queryKey: ["cenarios", id, "resultados", "centros"], queryFn: () => cenariosService.centrosDosResultados(id) });
  const lista = grupos.data?.grupos ?? [];
  const grupo = (escolhido && lista.some((g) => g.grupo === escolhido) ? escolhido : lista[0]?.grupo) ?? null;
  const centro = useQuery({ queryKey: ["cenarios", id, "resultados", "centros", grupo], queryFn: () => cenariosService.resultadosDoCentro(id, grupo!), enabled: grupo !== null });
  // A Composição do Valor (13/12/2026): o valor de um mês de uma conta do grupo abre os destinos dele na DRE do cenário.
  const [composicao, setComposicao] = useState<ValorAberto & { grupo: string } | null>(null);
  const dadosDoCentro = useMemo(() => (centro.data ? comComposicao(centro.data) : undefined), [centro.data]);
  if (grupos.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(grupos.error, "Erro ao carregar os centros de custo do cenário.")}</p>
      </div>
    );
  }
  if (grupos.isPending) return <Carregando />;
  if (lista.length === 0) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhum centro de custo com valor no cenário.</p>;
  // A lista dos grupos na lupa antes do nome, no rótulo da tabela (11/12/2026, pedido do Adão), no lugar da lista à esquerda.
  const lupa = (
    <ListaNaLupa
      itens={lista.map((g) => ({ chave: g.grupo, nome: g.grupo }))}
      escolhido={grupo}
      onEscolher={onEscolher}
      rotulo="Pesquisar centro de custo"
      placeholder="Centro de Custo…"
      vazio="Nenhum centro com esse nome."
    />
  );
  return (
    <div>
      <div className="min-w-0">
        {centro.isError ? (
          <div className="space-y-3">
            <BarraComLupa lupa={lupa} nome={grupo ?? ""} />
            <div className="rounded-sm border border-red-200 bg-red-50 p-4">
              <p className="text-sm text-red-700">{mensagemDeErro(centro.error, "Erro ao carregar o centro de custo.")}</p>
            </div>
          </div>
        ) : centro.isPending || !centro.data || !dadosDoCentro ? (
          <Carregando />
        ) : (
          <div className="space-y-3">
            {/* O comparado sintético (22/11/2026) não tem centros de custo: sem a Média de Referência no cenário, a aba fica sem o comparativo, com o
                aviso no destaque padrão (08/12/2026: a borda esquerda amarelo-ouro, como os avisos das abas Departamentos e Linhas). */}
            {centro.data.comparadoSemCentros ? (
              <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
                O cenário comparado, {centro.data.comparadoSemCentros.nome}, é sintético e não tem centros de custo, e este cenário não tem a Média de
                Referência (Configurações / Cenário, na tabela da Referência): esta aba fica sem o comparativo.
              </p>
            ) : null}
            <TabelaResultados
              key={grupo ?? ""}
              dados={dadosDoCentro}
              titulo={grupo ?? ""}
              visao={{ grupo: grupo! }}
              nomeVisao={grupo ?? ""}
              consultas={false}
              doCenario
              // Sem as colunas R$/m³ (27/11/2026, pedido do Adão), como o Consolidado.
              semUnitario
              antesDoTitulo={lupa}
              aoLadoDoTitulo={<InfoAgrupamento grupo={grupo ?? ""} centros={centro.data.centros} periodo="no cenário" />}
              acaoDaLinha={(l) => (!l.volume && l.tipo === "ITEM" ? <BotaoContasDoBalancete id={id} linha={l.codigo} descricao={l.descricao} /> : null)}
              aoAbrirMes={(l, m) => grupo && setComposicao({ linha: l, mes: m, grupo })}
              rotuloDoValor="Composição"
            />
            {composicao ? (
              <ComposicaoDoValorDialog
                id={id}
                chave={["cenarios", id, "resultados", "composicao", "centros", composicao.grupo, composicao.linha.codigo]}
                buscar={(mes) => cenariosService.composicaoDoValor(id, { visao: "centros", mes, codigo: composicao.linha.codigo, grupo: composicao.grupo })}
                tipo="CENTRO"
                nome={composicao.grupo}
                descricao={composicao.linha.descricao}
                onde={`na aba Centros de Custo dos Resultados do cenário (${composicao.grupo})`}
                mes={composicao.mes.mes}
                rotuloDoMes={composicao.mes.rotulo}
                meses={dadosDoCentro.meses}
                abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
                onFechar={() => setComposicao(null)}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A aba Departamentos dos Resultados de um cenário analítico (23/11/2026, pedido do Adão), antes de Centros de Custo, como a de
 * Resultados Empresariais: a DRE do Consolidado do cenário, com os mesmos totais, mas cada departamento de CPP a DA aberto pelos
 * grupos de centros de custo (o valor de cada um no departamento, pelo rateio do cenário) e, depois deles, pelas atribuições com o que
 * não vem dos centros (as Premissas das unidades, os Investimentos…).
 */
function VisaoDepartamentos({ id }: { id: string }) {
  const consulta = useQuery({ queryKey: ["cenarios", id, "resultados", "departamentos"], queryFn: () => cenariosService.departamentosDosResultados(id) });
  // A Composição do Valor (13/12/2026): na linha de um grupo de centros, as partes dele no departamento; nas demais, as do Consolidado.
  const [composicao, setComposicao] = useState<ValorAberto | null>(null);
  const dados = useMemo(() => (consulta.data ? comComposicao(consulta.data) : undefined), [consulta.data]);
  if (consulta.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(consulta.error, "Erro ao carregar os departamentos do cenário.")}</p>
      </div>
    );
  }
  if (consulta.isPending || !dados) return <Carregando />;
  if (dados.linhas.every((l) => l.tipo === "SECAO")) {
    return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">O cenário ainda não tem a DRE: ela é calculada a partir das premissas do cenário.</p>;
  }
  // A linha de um grupo de centros (CPP.CENTRO.X; o CS agrupado, CS.CENTRO.X): o grupo é a descrição, e o departamento, a sigla do código.
  const grupoDa = (l: LinhaResultado) => (l.centro ? l.descricao : undefined);
  return (
    <div className="space-y-3">
      {/* No destaque padrão (02/12/2026, pedido do Adão), com a borda esquerda amarelo-ouro. */}
      {consulta.data.comparadoSemCentros ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
          O cenário comparado, {consulta.data.comparadoSemCentros.nome}, é sintético e não tem centros de custo: as linhas dos centros ficam sem o comparativo.
        </p>
      ) : null}
      <TabelaResultados
        dados={dados}
        titulo="Resultados · Departamentos"
        visao={{ consolidado: true }}
        nomeVisao="Departamentos"
        consultas={false}
        doCenario
        // As Contas do Balancete nas contas (não nas linhas dos centros), como no Consolidado.
        acaoDaLinha={(l) =>
          !l.volume && !l.centro && (l.tipo === "ITEM" || ehAConta(l, "Impostos Operacionais")) ? <BotaoContasDoBalancete id={id} linha={l.codigo} descricao={l.descricao} /> : null
        }
        aoAbrirMes={(l, m) => setComposicao({ linha: l, mes: m })}
        rotuloDoValor="Composição"
      />
      {composicao ? (
        <ComposicaoDoValorDialog
          id={id}
          chave={["cenarios", id, "resultados", "composicao", "departamentos", composicao.linha.codigo, grupoDa(composicao.linha) ?? ""]}
          buscar={(mes) => cenariosService.composicaoDoValor(id, { visao: "departamentos", mes, codigo: composicao.linha.codigo, grupo: grupoDa(composicao.linha) })}
          tipo={grupoDa(composicao.linha) ? "DEPARTAMENTO" : "CONSOLIDADO"}
          nome={grupoDa(composicao.linha) ? `Departamentos · ${composicao.linha.codigo.split(".")[0]}` : "Departamentos"}
          descricao={composicao.linha.descricao}
          onde="na aba Departamentos dos Resultados do cenário"
          mes={composicao.mes.mes}
          rotuloDoMes={composicao.mes.rotulo}
          meses={dados.meses}
          abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
          onFechar={() => setComposicao(null)}
        />
      ) : null}
    </div>
  );
}

/** A linha escolhida na aba Linhas (a primeira da lista, sem escolha): a lista e o id, também para o Exportar. */
function useLinhaDoCenario(id: string, ativo: boolean, escolhida: string | null) {
  const lista = useQuery({ queryKey: ["cenarios", id, "resultados", "linhas"], queryFn: () => cenariosService.linhasDosResultados(id), enabled: ativo });
  const linhas = lista.data?.linhas ?? [];
  const linhaId = (escolhida && linhas.some((l) => l.id === escolhida) ? escolhida : linhas[0]?.id) ?? null;
  return { lista, linhaId, linhas };
}

/**
 * A aba Linhas dos analíticos (07/12/2026, pedido do Adão), como a de Resultados Empresariais: a lista das linhas à esquerda, por
 * unidade, e a DRE da escolhida, da receita à Margem de Contribuição, com a DRE gravada do cenário dividida entre as linhas. O valor de um
 * mês abre a Composição do Valor (o cenário não tem lançamentos); com um comparado analítico, o comparativo, como nas outras abas.
 */
function VisaoLinhas({ id, escolhida, onEscolher }: { id: string; escolhida: string | null; onEscolher: (l: string) => void }) {
  const { lista, linhaId, linhas } = useLinhaDoCenario(id, true, escolhida);
  const [composicao, setComposicao] = useState<{ linha: LinhaResultado; mes: MesRelatorio } | null>(null);
  const linha = useQuery({ queryKey: ["cenarios", id, "resultados", "linhas", linhaId], queryFn: () => cenariosService.linhaDosResultados(id, linhaId!), enabled: linhaId !== null });
  if (lista.isError) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">{mensagemDeErro(lista.error, "Erro ao carregar as linhas do cenário.")}</p>
      </div>
    );
  }
  if (lista.isPending) return <Carregando />;
  if (!linhas.length) return <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Nenhuma linha das unidades que o seu perfil lê.</p>;
  const d = linha.data;
  const escolhidaAgora = linhas.find((l) => l.id === linhaId);
  return (
    <div className="space-y-4">
      {d && !d.temDRE ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">O cenário ainda não tem a DRE: ela é calculada a partir das premissas do cenário.</p>
      ) : null}
      {d && Math.abs(d.semLinhaNaUnidade) >= 1 && escolhidaAgora ? (
        <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
          <p className="font-medium text-gray-900">Sem Linha</p>
          <p className="mt-1">
            No exercício,{" "}
            <span className="font-semibold text-gray-900">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(d.semLinhaNaUnidade)}</span> da DRE de{" "}
            {escolhidaAgora.nomeUnidade} não foram a nenhuma linha: nos meses deles, a regra do grupo, a da conta, o volume da unidade (e, nas receitas, a receita das
            linhas) não levam o valor a nenhuma linha da unidade. Confira as Regras de Rateio (Configurações) e os volumes das linhas (Premissas).
          </p>
        </div>
      ) : null}
      {/* O comparado sintético (07/12/2026) não tem linhas: no destaque padrão, com a borda esquerda amarelo-ouro. */}
      {d?.comparadoSemLinhas ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-bpm-primary bg-white px-4 py-3 text-sm text-gray-700">
          O cenário comparado, {d.comparadoSemLinhas.nome}, é sintético e não tem linhas: a aba fica sem o comparativo.
        </p>
      ) : null}
      <PainelDeLinhas linhas={linhas} id={linhaId} onEscolher={onEscolher} linha={linha} doCenario aoAbrirValor={(l, m) => setComposicao({ linha: l, mes: m })} />
      {composicao && escolhidaAgora ? (
        <ComposicaoDaLinhaDialog
          id={id}
          linhaId={escolhidaAgora.id}
          nomeDaLinha={escolhidaAgora.nome}
          mes={composicao.mes.mes}
          rotuloDoMes={composicao.mes.rotulo}
          // Os meses da tabela (13/12/2026): o rodapé do modal abre o anterior e o seguinte com valor na linha da DRE.
          meses={d?.meses ?? [composicao.mes]}
          abreNoMes={(i) => !!composicao.linha.meses[i]?.valor}
          codigo={composicao.linha.codigo}
          descricao={composicao.linha.descricao}
          onFechar={() => setComposicao(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * A tela Resultados de um cenário: as visões da DRE mês a mês no exercício, como em Resultados Empresariais. No sintético,
 * quem edita os cenários edita a DRE aqui, e a aba Indicadores Manuais (12/11/2026, pedido do Adão), depois das visões,
 * digita os indicadores que não saem da DRE; no analítico (13/10/2026), a DRE é calculada a partir das premissas e fica
 * só para leitura (os Indicadores Manuais ficam nas Premissas).
 */
export function CenarioResultadosContent() {
  const { id } = useParams<{ id: string }>();
  const t = useTipoDoCenario();
  useRegistrarAcessoTela(`${t.base}/${id}/resultados`);
  const [escolhida, setVisao] = useAbaLembrada("visao", "0");
  // O grupo de centros escolhido na aba Centros de Custo (19/11/2026).
  const [grupoEscolhido, setGrupoEscolhido] = useState<string | null>(null);
  // A linha escolhida na aba Linhas (07/12/2026).
  const [linhaEscolhida, setLinhaEscolhida] = useState<string | null>(null);
  // Quem edita os cenários edita a DRE aqui mesmo (12/10/2026; antes, na tela Editar, que deixou de existir).
  const { hasPermission } = usePermissions();
  // O cenário marcado (12/10/2026) ou com a versão congelada (13/10/2026) não se edita: a tabela fica só para leitura, com o aviso.
  const cenario = useQuery({ queryKey: ["cenarios", id], queryFn: () => cenariosService.obter(id) });
  const travado = !!cenario.data && estaTravado(cenario.data);
  const analitico = t.tipo === "ANALITICO";
  // As visões (abas) que o perfil lê, e a edição de cada uma (14/10/2026).
  const visoes = VISOES.filter((v) => hasPermission(t.perm("resultados", "ler", v.aba)));
  // A aba Indicadores Manuais dos sintéticos (12/11/2026), depois das visões, com a permissão dela.
  const leManuais = !analitico && hasPermission(t.perm("resultados", "ler", "manuais"));
  // A aba Centros de Custo dos analíticos (19/11/2026, pedido do Adão), depois das unidades, com a permissão dela.
  const leCentrosDosResultados = analitico && hasPermission(t.perm("resultados", "ler", "centros"));
  // A aba Departamentos dos analíticos (23/11/2026, pedido do Adão), antes de Centros de Custo, com a permissão dela.
  const leDepartamentos = analitico && hasPermission(t.perm("resultados", "ler", "departamentos"));
  // A aba Linhas dos analíticos (07/12/2026, pedido do Adão), depois de Centros de Custo, com a permissão dela.
  const leLinhas = analitico && hasPermission(t.perm("resultados", "ler", "linhas"));
  // A aba Custos Operacionais (26/11/2026) saiu daqui em 02/12/2026 (pedido do Adão): está no Painel de Bordo, depois de Indicadores.
  const abas = [
    ...visoes.map((v) => ({ chave: v.chave, rotulo: v.nome })),
    ...(leDepartamentos ? [{ chave: "departamentos", rotulo: "Departamentos" }] : []),
    ...(leCentrosDosResultados ? [{ chave: "centros", rotulo: "Centros de Custo" }] : []),
    ...(leLinhas ? [{ chave: "linhas", rotulo: "Linhas" }] : []),
    ...(leManuais ? [{ chave: "manuais", rotulo: "Indicadores Manuais" }] : []),
  ];
  const visao = abas.some((a) => a.chave === escolhida) ? escolhida : (abas[0]?.chave ?? "");
  const naManuais = visao === "manuais";
  const nosCentros = visao === "centros";
  const nosDepartamentos = visao === "departamentos";
  const nasLinhas = visao === "linhas";
  const linhaDoExportar = useLinhaDoCenario(id, nasLinhas, linhaEscolhida);
  const nomeDaLinha = linhaDoExportar.linhas.find((l) => l.id === linhaDoExportar.linhaId)?.nome ?? "";
  const daVisao = VISOES.find((v) => v.chave === visao);
  const podeEditar = !analitico && !!daVisao && hasPermission(t.perm("resultados", "editar", daVisao.aba)) && !!cenario.data && !travado;
  const nome = daVisao?.nome ?? "";
  // O Tipo e os Rótulos do gráfico de cada indicador manual, os do Configurar Gráficos do Painel de Bordo.
  const [tipoGrafico] = useTipoGrafico();
  const [comRotulos] = useRotulosDosValores();
  // O Exportar (14/10/2026), como o de Resultados Empresariais: a visão na tela, as seis unidades e, nos analíticos, os
  // centros de custo (em Excel).
  const leTodas = VISOES.every((v) => hasPermission(t.perm("resultados", "ler", v.aba)));
  const leCentros = analitico && hasPermission(t.perm("premissas", "ler", "centros"));
  // O Recalcular (14/10/2026; 27/11/2026: com os reajustes da caixa Aplicar ao Recalcular): nos analíticos em aberto, refaz a DRE com as
  // alterações ainda não recalculadas.
  const podeRecalcular = analitico && !!cenario.data && !travado && hasPermission(t.perm("resultados", "editar"));
  const opcoesExportar: OpcaoExportar[] = [
    ...(daVisao || nosDepartamentos ? [{ chave: "atual", excel: "Visão Atual", pdf: "Visão Atual", params: { escopo: "atual", visao } }] : []),
    // Na aba Linhas (07/12/2026), a linha da tela ou todas, como em Resultados Empresariais.
    ...(nasLinhas && linhaDoExportar.linhaId
      ? [
          { chave: "linha", excel: "Linha Atual", pdf: "Linha Atual", params: { visao: "linhas", linha: linhaDoExportar.linhaId } },
          { chave: "linhas", excel: "Todas as Linhas (uma por aba)", pdf: "Todas as Linhas (uma por página)", params: { visao: "linhas", escopo: "linhas" } },
        ]
      : []),
    ...(leTodas ? [{ chave: "unidades", excel: "Todas as Unidades (uma por aba)", pdf: "Todas as Unidades (uma por página)", params: { escopo: "unidades" } }] : []),
    ...(leCentros
      ? [
          // Na aba Centros de Custo (19/11/2026), também o centro escolhido.
          ...(nosCentros && grupoEscolhido
            ? [{ chave: "centro", excel: "Centro de Custo Atual", pdf: null, params: { escopo: "atual", grupo: grupoEscolhido }, url: `/proxy/cenarios/${id}/centros/exportar` }]
            : []),
          { chave: "centros", excel: "Todos os Centros de Custo (um por aba)", pdf: null, params: { escopo: "centros" }, url: `/proxy/cenarios/${id}/centros/exportar` },
          { chave: "arquivos", excel: "Todos os Centros de Custo (um arquivo por centro)", pdf: null, params: { escopo: "centros_arquivos" }, url: `/proxy/cenarios/${id}/centros/exportar` },
        ]
      : []),
  ];
  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo="Resultados"
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            {podeRecalcular && cenario.data ? <ControlesDoRecalculo cenario={cenario.data} /> : null}
            {opcoesExportar.length ? <ExportarRelatorio
                endereco={`/proxy/cenarios/${id}/exportar`}
                opcoes={opcoesExportar}
                padrao={`${cenario.data?.nome ?? "Cenário"} - Resultados`}
                imagem={
                  daVisao || nosDepartamentos || (nasLinhas && nomeDaLinha)
                    ? { nome: `${cenario.data?.nome ?? "Cenário"} - Resultados - ${nosDepartamentos ? "Departamentos" : nasLinhas ? `Linha ${nomeDaLinha}` : nome}` }
                    : undefined
                }
              /> : null}
          </div>
        }
        comoUsar={
          <ul>
            <li>O nome do cenário fica na primeira etiqueta, à direita da barra do topo; para abrir outro, clique no nome do processo ({analitico ? "Cenários Analíticos" : "Cenários Sintéticos"}), no início do caminho, que volta à lista. No caminho, depois do processo, o Painel de Bordo, com as Variações e uma aba por tipo de indicador.</li>
            {analitico ? <li>No cenário analítico, a DRE é calculada a partir das premissas e não se edita aqui: os valores mudam com as premissas.</li> : null}
            {analitico ? (
              <li>
                Em todas as abas, o botão ao lado do nome de cada conta abre as Contas do Cubo Contábil: as contas do RM que caem nela (as que têm essa Linha da
                DRE em Cadastros Gerais › Contábil › Contas de Resultado), com o Reduzido, a Conta, a Descrição, o Departamento, o Rateio e a
                situação.
              </li>
            ) : null}
            {analitico ? (
              <li>
                Em todas as abas, clique no valor de um mês (num item ou num total; os volumes, não) para abrir a Composição do Valor: as partes
                que o formaram, separadas como nos extratos do realizado — as Alocações Diretas, as Alocações Indiretas (uma por rateio: Projeto,
                Produção, Metalurgia, Armadura e Acompanhamento, com o percentual do destino no mês) e o Ajuste à DRE Gravada (os reajustes e as
                alterações ainda sem Recalcular) —, cada uma com o total. No Consolidado e nas unidades, as partes da DRE do cenário: as premissas
                de cada linha e da unidade, os grupos de centros de custo (pelo balde e pelos rateios), a depreciação dos investimentos e as
                tabelas da Depreciação Base e do Extra-Operacional; no Consolidado, com a unidade de cada parte. Na aba Departamentos, a linha de
                um grupo de centros mostra o valor dele em cada unidade e conta do departamento, com a depreciação do grupo e os reajustes da DRE;
                as demais linhas, as partes do Consolidado. Na aba Centros de Custo, o valor de uma conta do grupo mostra para onde ele vai: o
                destino (a unidade e, em Serviços, a Montagem ou a Complementar) com o rateio e o percentual, a depreciação, os reajustes e o que
                o rateio não leva a nenhuma unidade (Fora da DRE, em destaque). Os grupos de centros de custo fora do recorte do seu perfil entram
                somados, sem o nome. No rodapé do modal, “Regras de Rateio” mostra as regras do cenário no mês (em cada chave, os destinos com o
                percentual e a base das Premissas e os grupos de centros que a usam; e os rateios diretos); no centro, o mês anterior e o
                seguinte (os com valor na linha); o “Exportar” baixa a tabela em Excel, com a Alocação de cada parte.
              </li>
            ) : null}
            <li>
              Escolha a visão nas abas: Consolidado ou cada unidade e, depois delas, {analitico ? "Departamentos, Centros de Custo e Linhas" : "Indicadores Manuais"} (as que o seu perfil lê). Os
              Custos Operacionais ficam no Painel de Bordo (aba Precificação).
            </li>
            {analitico ? (
              <li>
                Na aba Departamentos, como em Resultados Empresariais: a DRE do Consolidado do cenário, com os mesmos totais, mas, de Custo de
                Produto Vendido até Despesas Administrativas, cada departamento com centros de custo (Custos de Produção, Montagem, Complementares,
                Logística, Técnicas, Comerciais e Administrativas) mostra só os grupos de centros (os da aba Centros de Custo), cada um com o total
                dele no departamento, sem as atribuições e as contas (Mão de Obra Terceirizada, Matérias Primas, Gastos Gerais, Estoque,
                Depreciação…). O total de cada departamento é o do Consolidado: a soma dos grupos fica menor que ele pelo que não vem dos centros (as
                Premissas das unidades, a Depreciação Base do maquinário, a dos investimentos de maquinário sem Centro de Custo, a dos investimentos de
                Despesas da Logística, do Técnico e do Comercial sem Centro de Custo e, no seu recorte, os grupos que você não vê). Com o Recalcular
                pendente (o destaque Pendente de Recálculo), os grupos já trazem as premissas gravadas depois do último cálculo, e o total do
                departamento, ainda não: a soma dos grupos pode passar dele até o Recalcular. A depreciação entra nos grupos como na aba Centros de
                Custo: a dos investimentos com Centro de Custo no grupo dele, na conta do investimento (em Despesas, a Depreciação do Patrimônio do
                Departamento dele: Logística, Técnicas, Comerciais ou Administrativas), e o resto da Depreciação do Patrimônio das Despesas
                Administrativas pela participação. O valor de cada grupo segue o
                rateio do cenário (Configurações / Regras de Rateio: a parte da produção que vai para Serviços, a Montagem dos grupos complementares
                nos Complementares…), por isso um grupo pode aparecer em mais de um departamento; com a DRE calculada com os reajustes (Aplicar
                ao Recalcular), com eles. As Despesas Variáveis de Venda, sem centros, e do Lucro Operacional em diante, as linhas são as do Consolidado.
                Com um cenário comparado analítico, o comparativo abre do mesmo jeito, cada grupo dele no grupo deste com os mesmos centros de custo
                (pelo Código RM, mesmo com outro nome); um sintético não tem centros de custo, e as linhas dos grupos ficam sem o comparativo, com o
                aviso em destaque.
              </li>
            ) : null}
            {analitico ? (
              <li>
                Na aba Centros de Custo, como em Resultados Empresariais: a lista dos grupos de centros com valor no cenário na lupa antes do nome, no
                rótulo da tabela (busque pelo nome), e a DRE do escolhido, mês a mês — as contas do grupo com valor (as da aba Centros de Custo das Premissas, com os Benefícios
                Adicionais na conta Encargos e Benefícios, como na DRE; com a DRE calculada com os reajustes, a caixa Aplicar ao Recalcular, com eles, e os
                totais batem com o Consolidado), o subtotal de cada atribuição e o total de cada grupo da DRE, com o % sobre
                as bases do Consolidado do cenário (sem o R$/m³). O ícone ao lado do nome do grupo mostra os centros dele. São os valores antes da parte dos rateios
                que vai para Serviços (na DRE, nas contas da CSM ou da CSC). A depreciação de cada investimento com Centro de Custo (Premissas, aba
                Investimentos) entra inteira no grupo dele, na conta de depreciação do investimento (a Depreciação do Maquinário de Produção na
                Matriz e na Filial, a do Maquinário de Serviços em Serviços e, em Despesas, a Depreciação do Patrimônio do Departamento dele: das
                Despesas de Logística, Técnicas, Comerciais ou Administrativas), como na DRE do cenário (com os reajustes, quando ela os aplica). O
                resto da Depreciação do Patrimônio das Despesas Administrativas (a Depreciação Base de Despesas e os investimentos sem Centro de Custo
                nela) entra no grupo pela participação dele na mesma conta do realizado da Referência do cenário (Configurações / Cenário, na tabela da Referência; os
                centros em que o Cubo Contábil traz a depreciação), sobre o valor da conta na DRE do cenário; assim, a soma dos grupos dá a conta da DRE.
                A Depreciação Base do maquinário e os investimentos sem Centro de Custo do maquinário e da Logística, do Técnico e do Comercial ficam
                fora dos grupos. A lista soma a depreciação no total de cada grupo. A lista traz só os grupos do recorte do seu perfil: todos, os dos seus
                departamentos ou os que têm algum centro de custo seu, qualquer que seja o Acesso às Informações do cenário. Com um cenário comparado
                analítico, o grupo traz também o comparativo, como nas unidades: o total do grupo com os mesmos centros de custo no comparado (pelo
                Código RM, mesmo com outro nome; o % sobre o Consolidado dele), a Diferença, o Atingimento e a Eficiência. Um comparado sintético não tem centros de custo: no lugar dele, a
                coluna do comparado (com o rótulo Ritmo Realizado e o exercício da referência, como RITMO REALIZADO/26) traz a Média de Referência de cada conta do grupo (a média do realizado
                carregada em Configurações / Cenário (a tabela da Referência), a de todos os centros do grupo, também os juntados a ele) × 12 — parado sobre o rótulo, a dica diz isso; a da Depreciação do Patrimônio, a Média de Referência da Depreciação Base de Despesas × 12, na participação do grupo —, sem o % (a referência não tem as bases do Consolidado; a Eficiência fica com o traço). Sem a Média de
                Referência no cenário, a aba fica sem o comparativo, com o aviso.
              </li>
            ) : null}
            {analitico ? (
              <li>
                Na aba Linhas, como em Resultados Empresariais: as linhas de produto e de obra na lupa antes do nome, por unidade (as das unidades que o
                seu perfil lê), e a DRE da escolhida mês a mês, da receita à Margem de Contribuição, com o % sobre a receita da linha e, nas
                linhas que o têm, o R$/m³. É a DRE gravada de cada unidade dividida entre as linhas dela: o que as Premissas dão a cada linha (os
                volumes, as receitas, os custos variáveis, as despesas variáveis de venda e as comissões) fica nela; os grupos de centros de custo
                vão às linhas pela Regra de Rateio do grupo (Configurações / Centros de Custo e Regras de Rateio), sem ela pela regra da conta e,
                sem nenhuma, pelo volume da unidade (o m³ produzido na Matriz e na Filial, os dias de acompanhamento em Serviços); a depreciação de
                cada investimento com Centro de Custo, pela regra do grupo dele. Na Composição do Valor da aba (as seções e o rodapé, como nas
                outras abas), cada parte traz também o passo que a dividiu entre as linhas (Premissa da Linha, Regra do Centro de Custo, Regra da
                Conta, Receita das Linhas, Volume da Unidade ou Ajuste à DRE Gravada), a origem (o grupo de centros de custo, o investimento ou as
                Premissas) e a regra ou a base da divisão; nas Alocações Diretas, as premissas da linha, os grupos de centros de custo com rateio
                direto e a depreciação dos investimentos (inteira na unidade do investimento). Com um cenário
                comparado analítico, a linha traz o comparativo, como nas outras abas (o total da mesma linha no comparado, a Diferença, o
                Atingimento e a Eficiência), com as linhas do comparado divididas do mesmo jeito; um comparado sintético não tem linhas, e a aba
                fica sem o comparativo, com o aviso. Um destaque com a borda esquerda vermelha avisa quando parte da DRE da unidade não foi a
                nenhuma linha (Sem Linha).
              </li>
            ) : null}
            {analitico ? null : (
              <li>
                Na aba Indicadores Manuais, os quadros de lotação e os indicadores do Comercial e do Administrativo, que não saem da DRE: vêm da aba
                das metas do arquivo importado. Com a permissão de editar a aba, clique no valor de um mês para editá-lo no mesmo modal da DRE (o
                Valor Atual, o reajuste e o Valor Recalculado, com a chave “Replicar aos meses posteriores”; em branco, o mês fica sem valor): os
                valores digitados ficam em amarelo, e cada gravação vai para o histórico (tela Reajustes). Clique no indicador para ver o gráfico (no
                Tipo e com os Rótulos do Configurar Gráficos do Painel de Bordo).
                Com o cenário marcado ou com a versão congelada, os Indicadores Manuais não se editam. O Painel de Bordo mostra
                todos os indicadores do cenário, uma aba por tipo.
              </li>
            )}
            {analitico ? (
              <li>
                Nos analíticos, os rateios dos centros de custo seguem as regras de rateio do cenário (Configurações / Regras de Rateio) de cada
                mês (o percentual fixo, ou as bases das premissas entre os destinos das regras por volume). Os avisos em
                vermelho listam os meses do exercício com rateios sem regra vigente: sem regra, o cenário não se abre nem se fecha (Congelar e
                Reabrir Versão, Criar Revisão, em Configurações / Cenário). A chave Logística só conta quando algum centro de custo do cenário está nela.
              </li>
            ) : null}
            {analitico ? (
              <>
              <li>
                As gravações das Configurações, das Premissas e dos Índices de Reajuste não refazem a DRE: logo abaixo da barra do topo, o destaque Pendente
                de Recálculo, com a borda esquerda vermelha, conta as alterações ainda fora dela, por tela (Configurações, Premissas e Reajustes; parado
                sobre o número, o que cada um conta). “Recalcular” só fica clicável com alguma alteração pendente: ele refaz a DRE com todas (as
                premissas, as regras de rateio e os cadastros do cenário), zera o destaque e fica no histórico (tela Histórico). Congelar a
                versão e marcar o cenário pedem o Recalcular antes.
              </li>
              <li>
                Os reajustes seguem a caixa “Aplicar ao Recalcular”, em Configurações / Comparativo e Reajustes (antes do “Novo Índice” dos
                Índices de Reajuste): marcada, todo “Recalcular” aplica os Índices de Reajuste sobre as premissas na DRE, e a etiqueta Reajustes
                Aplicados aparece na barra do cenário; desmarcada, o “Recalcular” leva as premissas sem os reajustes. Mudar a caixa conta como um
                Reajuste pendente. As Configurações e as Premissas continuam editáveis, marcada ou não; parado sobre o “Recalcular”, a dica diz se
                ele aplica os reajustes.
              </li>
              <li>
                Nas abas das unidades (no Consolidado, não), a coluna Índice de Reajuste, antes de Janeiro, traz o índice de cada linha (as
                combinações dos Índices de Reajuste, em Configurações / Comparativo e Reajustes): numa conta, o dela na unidade da aba; num total
                ou numa atribuição, o das contas abaixo dele. Com índices diferentes (ou contas sem índice), “Vários”: passe o mouse para ver o
                de cada conta. Com um cenário comparado, a coluna Índice de Comparação, antes do Comparativo e nas cores dele, traz do mesmo
                jeito o Índice de Comparação de cada linha, com a variação máxima dele.
              </li>
              </>
            ) : null}
            <li>
              Use “Exportar” para baixar em Excel ou PDF, como em Resultados Empresariais: a visão atual ou todas as unidades (uma por aba ou por
              página; nos analíticos, também a aba Departamentos e, na aba Linhas, a linha atual ou todas as linhas, uma por aba ou por página); em Imagem, a Tabela Atual baixa a tabela da tela num PNG, do jeito que está (recolhida ou expandida), inteira.{analitico ? " Nos analíticos, também os centros de custo em Excel (os valores das premissas, sem os reajustes e sem a depreciação): na aba Centros de Custo, o centro escolhido; todos numa planilha (um por aba) ou um arquivo por centro (num ZIP, com o departamento e o centro no nome de cada arquivo)." : ""}
            </li>
            <li>
              As versões (Congelar Versão, Reabrir Versão e Criar Revisão) ficam em Configurações / Cenário, logo depois de “Gravar Configurações”,
              para quem edita a tela Resultados.
            </li>
            <li>
              Com um cenário comparado (Configurações / {analitico ? "Comparativo e Reajustes" : "Comparativo"}), depois do total do exercício vêm, em preto e cinza, o total do cenário comparado (valor, % e
              R$/m³; no Consolidado, em Departamentos e em Centros de Custo, sem o R$/m³) e, no mesmo preto e cinza, a Diferença (o cenário menos o comparado), o Atingimento (o cenário sobre o comparado menos 100%, com o sinal: 106,5% aparece como +6,5%, e 92,5%,
              como -7,5%) e a Eficiência (a diferença dos %, em pontos percentuais), como o orçado em Resultados Empresariais — sem o mês vigente, porque o cenário se olha nos 12 meses. O
              rótulo da coluna do comparado é o da marcação dele, com o exercício dele (ORÇADO TOTAL/26, FORECAST TOTAL/26, ANTERIOR TOTAL/25,
              VENDIDO TOTAL/26); sem marcação, COMPARADO TOTAL/26. O “Exportar” (Excel e PDF) leva o comparado e as três variações: no Excel, nas
              mesmas colunas da tela; no PDF, nas páginas Comparativo de cada visão, logo depois da DRE dela.
            </li>
            <li>No menu de níveis (a seta antes do título da tabela), escolha Totais, Atribuições ou Contas (Produção e Serviços, os volumes, aparece em todos: recolhido em Totais e Atribuições, aberto em Contas); a seta de cada total ou atribuição (e a de Produção e Serviços) abre e fecha só aquele grupo.</li>
            <li>O botão de seta ao lado do menu de níveis recolhe (seta para a esquerda) ou expande (seta para a direita) os meses — todos, dezembro também, deixando a descrição e os totais, que se esticam e enchem a tela; a escolha fica guardada neste navegador.</li>
            <li>A tabela rola para os lados: a descrição e os rótulos ficam presos, e a barra de rolagem fica no pé da janela, sempre à vista. Nas unidades, o total do exercício traz também o valor por m³ (os meses, não); no Consolidado e nas abas Departamentos e Centros de Custo, não há o R$/m³.</li>
            <li>
              As linhas da DRE seguem uma escala de amarelo até o dos rótulos: as contas em branco; as atribuições num amarelo claro; os totais (PS, ROB,
              IRB, CP, CS (CSM e CSC onde aparecem separados), DVV, DL, DT, DC, DA, DML, RFC, RFNC, DFC e DFNC) um tom acima; e as linhas de resultado (ROL, CPV, MB, MC, DFO,
              EBITDA, EBIT, NOPAT, RF, DF e RL) num amarelo mais forte, mais claro que o dos rótulos. As colunas do comparado e as variações
              (Diferença, Atingimento e Eficiência) seguem a mesma escala em cinza. O Exportar leva as mesmas cores nas linhas da DRE.
            </li>
            {podeEditar ? (
              <>
                <li>Edição (para quem edita a aba): nas abas Matriz, Filial, Serviços, Despesas, Extra-Operacional, RN e Leben, só os valores mensais das contas se editam; os totais, os percentuais e os valores por m³ são calculados. O Consolidado soma as unidades e não se edita.</li>
                <li>Para reajustar vários valores: marque as contas (a caixa de um total ou de uma atribuição marca as contas dele) e os meses (a caixa no rótulo de cada mês, ou o Marcar Todos os Meses, o calendário da barra da marcação, acima da tabela). Os valores marcados ficam contornados. Clique numa linha (ou no Reajustar Marcados, o % da barra) e informe o reajuste, percentual ou absoluto: ele vale para todos os marcados. Ao rolar a tela, a barra da marcação continua à vista, flutuando sobre a tabela, um pouco abaixo dos rótulos presos, com o Voltar ao Topo (a seta para cima) como último botão.</li>
                <li>Para editar um valor: clique nele. O modal mostra o valor atual, o reajuste (percentual ou absoluto) e o valor recalculado, que também se digita direto: ele começa com o valor atual em cinza, que some ao digitar (em branco, fica o valor atual), e o valor digitado ganha os pontos de milhar e a vírgula dos centavos (1.234,56). A chave “Replicar aos meses posteriores” copia o valor recalculado aos meses seguintes. Essa edição não olha as caixas marcadas.</li>
                <li>Na aba Serviços, as contas do CUSTOS DE SERVIÇOS (CS) e as receitas de serviços (Receita Bruta e Receita Líquida de Serviços) se editam como as outras linhas, e o valor vai às contas de origem (o CSM e o CSC; as receitas de montagem e complementar): o reajuste percentual, o mesmo em cada uma; o valor digitado e o reajuste absoluto, divididos na proporção dos valores delas no mês (com as duas em zero, na do total do exercício; com ele também em zero, tudo no CSM ou na receita de montagem). A caixa de uma linha ou de um total do CS marca as contas de origem dele.</li>
                <li>Cada gravação recalcula os totais da unidade e o Consolidado e fica no histórico (tela Reajustes, na barra do topo). O Limpar Seleção (a borracha da barra) desmarca as contas e os meses. Com os meses anteriores recolhidos, os meses marcados e escondidos continuam marcados (a barra mostra quantos). Nome, descrição, visualização e a referência (arquivo ou resultado realizado) ficam na tela Configurações, na barra do topo.</li>
              </>
            ) : null}
          </ul>
        }
        sobre={
          <>
            <NotaCustosDeServicosAgrupados />
            <p>
              A DRE do cenário mês a mês no exercício, como as abas de Resultados Empresariais{analitico ? " (nos analíticos, também a dos grupos de centros de custo)" : " (sem os centros de custo)"}: o valor e a participação (%)
              de cada mês e o total do exercício, com o valor unitário (R$/m³) no total das unidades (no Consolidado, em Departamentos e nos centros de custo, sem ele). Os valores são os digitados na ferramenta ou os da
              referência do cenário (um arquivo importado, ligado às linhas da Estrutura da DRE pela descrição, ou o resultado realizado); os totais são
              calculados pela Estrutura da DRE, e o Consolidado soma as unidades.{" "}
              {analitico
                ? "A tabela traz as contas com valor no cenário e as do cenário comparado (o sintético, com todas as linhas da visão)."
                : "Cada unidade mostra as linhas que a Estrutura da DRE dá a ela, e o Consolidado, todas as linhas da estrutura, com zero nas que o cenário não tem (como a Depreciação das Despesas de Logística, Técnicas e Comerciais nos cenários de antes dela), como em Resultados Empresariais."}
            </p>
            <p>
              A participação e o valor unitário seguem as bases de Resultados Empresariais: a ROB nas receitas e nos impostos; a Receita Líquida do
              Pré-Fabricado nos custos de produção; a de Montagem e a Complementar nos custos de serviços; a de Frete no Frete e Descarga; a ROL no
              resto. Em Despesas, no Extra-Operacional, no RN e na Leben, as bases são as do Consolidado.
            </p>
            {analitico ? (
              <p>
                O RN vem da tabela RN da aba Extra-Operacional das Premissas: as Assessorias e Consultorias das Despesas Administrativas (DA), o
                imposto de renda e a contribuição social (DML) e as receitas e despesas financeiras; a Leben, com as mesmas contas, da tabela Leben.
                Todas as contas da tabela aparecem, com zero nos meses sem valor, como em Resultados Empresariais.
              </p>
            ) : null}
            {analitico ? (
              <p>
                A aba Linhas divide a DRE gravada da Matriz, da Filial e de Serviços entre as linhas de cada unidade pelos critérios da aba Linhas
                de Resultados Empresariais, com as premissas e as regras do próprio cenário. No lugar da Receita Prévia e da tarefa das requisições
                e das notas fiscais, vale o que as Premissas dão a cada linha. Nos grupos de centros de custo, vale a Regra de Rateio do grupo, depois
                a regra da conta e, por último, o volume da unidade. As bases das regras são os volumes de cada linha nas Premissas (a produção, as
                pistas, a expedição, a metalurgia, a armadura, a montagem e os acompanhamentos; a Liberação de Projetos, que não tem linha, segue a
                produção), os percentuais por linha das regras fixas e a receita de cada linha. A soma das linhas de cada unidade é a DRE gravada da
                unidade: os reajustes (Aplicar ao Recalcular) seguem a proporção de cada linha, e, com alterações pendentes de recálculo, a divisão
                usa as premissas de agora sobre a DRE do último Recalcular.
              </p>
            ) : null}
            {analitico ? null : (
              <p>
                A aba Indicadores Manuais traz os indicadores do cenário que não saem da DRE (os quadros de lotação e os do Comercial e do
                Administrativo), mês a mês e acumulados, com o comparado; com as eficiências e a DRE, eles formam os indicadores do Painel de Bordo.
              </p>
            )}
          </>
        }
      />
      <Abas rotulo="Visão dos resultados do cenário" ativa={visao} onMudar={setVisao} abas={abas} />
      {/* As alterações ainda não recalculadas (21/11/2026, pedido do Adão), como o resumo da Conferência com a Planilha. */}
      {analitico && cenario.data ? <PendenteDeRecalculo cenario={cenario.data} /> : null}
      {cenario.data && travado && hasPermission(t.perm("resultados", "editar")) && !analitico && !naManuais ? <AvisoMarcado cenario={cenario.data} oQue="a DRE" /> : null}
      {analitico && cenario.data ? <AvisosDosRateios cenario={cenario.data} /> : null}
      {/* No analítico, o aviso dos rateios sem base nas premissas (13/10/2026): esse valor não entra na DRE. */}
      {analitico ? <AvisoRateiosSemBase id={id} /> : null}
      {naManuais ? (
        <IndicadoresDoCenario id={id} aba="manuais" tipo={tipoGrafico} comRotulos={comRotulos} />
      ) : nosDepartamentos ? (
        <VisaoDepartamentos id={id} />
      ) : nosCentros ? (
        <VisaoCentros id={id} escolhido={grupoEscolhido} onEscolher={setGrupoEscolhido} />
      ) : nasLinhas ? (
        <VisaoLinhas id={id} escolhida={linhaEscolhida} onEscolher={setLinhaEscolhida} />
      ) : !daVisao ? (
        <p className="rounded-sm border border-gray-200 bg-white p-6 text-sm text-gray-600">Seu perfil não tem acesso a nenhuma aba desta tela.</p>
      ) : podeEditar ? (
        <EdicaoDRE key={visao} id={id} visao={Number(visao)} nome={nome} />
      ) : (
        <Visao id={id} visao={Number(visao)} nome={nome} analitico={analitico} />
      )}
    </div>
  );
}

/** O cenário tem alterações fora da DRE: as contadas (21/11/2026) ou as regras de rateio mudadas depois do cálculo. */
const pendente = (c: Cenario) => (c.recalculo?.total ?? 0) > 0 || !!c.rateios?.desatualizados;

/**
 * O botão Recalcular (21/11/2026, pedido do Adão): refaz a DRE com as alterações pendentes, com os reajustes se a caixa Aplicar ao
 * Recalcular (27/11/2026: em Configurações / Comparativo e Reajustes; antes, ao lado deste botão) estiver marcada. Só fica clicável
 * com alguma alteração ainda não recalculada.
 */
function ControlesDoRecalculo({ cenario }: { cenario: Cenario }) {
  const queryClient = useQueryClient();
  const recalcular = useMutation({
    mutationFn: () => cenariosService.recalcular(cenario.id),
    onSuccess: (c) => {
      queryClient.invalidateQueries({ queryKey: ["cenarios"] });
      queryClient.invalidateQueries({ queryKey: ["relatorios"] });
      toast.success(c.reajustesAplicados ? "Cenário recalculado, com os reajustes aplicados." : "Cenário recalculado.");
    },
    onError: (e) => toast.error(mensagemDeErro(e, "Não foi possível recalcular o cenário.")),
  });
  const temPendencia = pendente(cenario);
  const comReajustes = cenario.reajustesAplicados ? ", com os reajustes (Aplicar ao Recalcular marcada)" : ", sem os reajustes (Aplicar ao Recalcular desmarcada)";
  return (
    <Button
      type="button"
      className={botaoPrimario}
      disabled={!temPendencia || recalcular.isPending}
      title={temPendencia ? `Refaz a DRE com as alterações pendentes de recálculo${comReajustes}` : "Nenhuma alteração pendente de recálculo"}
      onClick={() => recalcular.mutate()}
    >
      <RefreshCw className={`size-4 ${recalcular.isPending ? "animate-spin" : ""}`} />
      {recalcular.isPending ? "Recalculando…" : "Recalcular"}
    </Button>
  );
}

/**
 * O destaque Pendente de Recálculo (21/11/2026, pedido do Adão), no formato do resumo da Conferência com a Planilha, com a borda
 * vermelha: as alterações das Configurações, das Premissas e dos Reajustes que a DRE ainda não tem (o Recalcular as leva).
 */
function PendenteDeRecalculo({ cenario }: { cenario: Cenario }) {
  const r = cenario.recalculo;
  if (!r || !pendente(cenario)) return null;
  const itens = [
    {
      rotulo: plural(r.configuracoes, "Configuração", "Configurações"),
      valor: r.configuracoes,
      dica: "Gravações nas Configurações (a referência, os centros de custo, os benefícios padrão, as regras de rateio…) ainda fora da DRE",
    },
    { rotulo: plural(r.premissas, "Premissa", "Premissas"), valor: r.premissas, dica: "Gravações nas Premissas (os valores, o Quadro de Lotação, os investimentos, as importações…) ainda fora da DRE" },
    {
      rotulo: plural(r.reajustes, "Reajuste", "Reajustes"),
      valor: r.reajustes,
      dica: "A caixa Aplicar ao Recalcular (Configurações / Comparativo e Reajustes) mudada ou os Índices de Reajuste gravados com ela marcada, ainda fora da DRE",
    },
  ].filter((i) => i.valor > 0);
  return (
    <FaixaIndicadores
      titulo="Pendente de Recálculo:"
      borda="atencao"
      itens={
        itens.length
          ? itens.map((i) => ({ ...i, tom: "atencao" as const }))
          : [{ rotulo: "Regras de Rateio Alteradas", valor: "", tom: "atencao" as const, dica: "As regras de rateio do cenário mudaram depois do último cálculo" }]
      }
    />
  );
}

/** Os avisos dos rateios de um analítico (14/10/2026): os meses sem regra (as regras mudadas ficam no Pendente de Recálculo). */
function AvisosDosRateios({ cenario }: { cenario: Cenario }) {
  const avisos = cenario.rateios?.avisos ?? [];
  if (!avisos.length) return null;
  return (
    <div className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
      <p className="font-medium text-gray-900">Rateios do Cenário</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {avisos.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </div>
  );
}
