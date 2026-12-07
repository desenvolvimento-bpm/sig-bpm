"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampoMesAno } from "@/components/shared/CampoMesAno";
import { ConfirmacaoDialog } from "@/components/shared/ConfirmacaoDialog";
import { atualizarCompetencia } from "@/lib/atualizarCompetencia";
import { plural } from "@/lib/texto";

import { botaoPrimario, classeSelect, Erro } from "@/app/cenarios/components/CenarioDialog";
import { lerNumero } from "@/app/cenarios/components/EdicaoDialogs";

import { edicaoService, mensagemDeErro, textoDoEfeito, type Opcao, type Registro } from "../services/edicaoService";

/** As duas abas (02/12/2026): as Regras de Rateio (dos centros e das contas) e os Rateios sem Tarefa (pela Origem). */
export type EntidadeDasRegras = "regras-rateio" | "rateios-sem-tarefa";
type Tipo = "PARAMETRICO" | "RESULTADOS" | "FIXO" | "UNIDADE";
type LinhaParametrica = { unidadeId: string; chave: string; origemDoVolume: string };
type UnidadeFixa = { unidadeId: string; texto: string; linhas: Record<string, string> };
type CamposDaRegra = Array<{ nome: string; opcoes?: Opcao[] }>;

export const NOMES_DO_TIPO: Record<Tipo, string> = { PARAMETRICO: "Paramétrico", RESULTADOS: "Resultados", FIXO: "Fixo", UNIDADE: "Unidade" };

/**
 * De onde o modal lê as regras e para onde as grava (03/12/2026, Etapa 3 da reformulação dos rateios): sem ela, as Regras de Rateio
 * dos Cadastros Gerais (edicaoService); com ela, as de outro lugar — a cópia das regras de um cenário analítico —, com o mesmo
 * formulário. `chaveDaConsulta`: o começo das chaves da definição e do registro; `aoMudar`: as invalidações depois de gravar ou excluir.
 */
export type FonteDasRegras = {
  chaveDaConsulta: readonly unknown[];
  definicao: () => Promise<{ campos: CamposDaRegra }>;
  ler: (id: string) => Promise<Registro>;
  gravar: (id: string | null, corpo: Record<string, unknown>) => Promise<unknown>;
  excluir: (id: string) => Promise<unknown>;
  aoMudar: () => void;
  textos: {
    /** O título do modal: o da regra aberta e o da nova. */
    titulo: { existente: string; nova: string };
    /** A descrição do modal, sob o título. */
    descricao: string;
    /** Os avisos depois de gravar e de excluir. */
    gravada: string;
    excluida: string;
    /** "Em uso por N centros de custo…". */
    emUso: (centros: number) => string;
    /** O texto das regras das chaves de sempre (o Tipo e a Chave não mudam). */
    daChave: (nomeDaChave: string) => string;
    /** A explicação do tipo Unidade. */
    unidade: string;
    /** O aviso da regra que a DRE ainda não divide entre as unidades. */
    semDestinoNaDRE: string;
    /** A pergunta da confirmação de Excluir. */
    exclusao: (nome: string, registro: Registro) => string;
  };
};
/** As linhas de montagem de Serviços (pelo Código): as da Montagem na DRE; as demais, da Complementar. */
const LINHAS_DE_MONTAGEM = new Set(["MONTAGEM", "VEDAÇÃO"]);
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`;
const textoDe = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** O percentual ao sair do campo: com duas casas (até quatro, se digitadas). */
const percentualNoCampo = (texto: string) => {
  const v = lerNumero(texto);
  return typeof v === "number" ? textoDe(v) : texto;
};
const fora = (v: number | null | undefined) => v === undefined || (typeof v === "number" && (v < 0 || v > 100));
const opcoesDe = (campos: Array<{ nome: string; opcoes?: Opcao[] }> | undefined, nome: string) => campos?.find((c) => c.nome === nome)?.opcoes ?? [];

/**
 * O modal de uma Regra de Rateio ou de um Rateio sem Tarefa (02/12/2026, pedido do Adão): o Rótulo (metade da largura) e, ao lado,
 * o Tipo; nos Rateios sem Tarefa, a Origem; a vigência; e a tabela do tipo — Paramétrico: Unidade, Chave e Destino (a chave divide
 * também entre as linhas da unidade); Resultados: a Receita Bruta ou a Líquida; Fixo: Unidade e Percentual, somando 100%, e, nas
 * unidades com linhas, a tabela das linhas logo abaixo, somando 100% na unidade (a linha recebe o da unidade × o dela); Unidade:
 * a unidade da filial do movimento e, nas linhas, a tarefa. Nas regras das chaves de sempre, o Tipo e a Chave não mudam.
 * Com `fonte` (03/12/2026), o mesmo modal lê e grava as regras de outro lugar (a cópia das regras de um cenário analítico).
 */
export function RegraDeRateioDialog({
  entidade,
  id,
  pode,
  onFechar,
  fonte,
}: {
  entidade: EntidadeDasRegras;
  id: string | null;
  pode: boolean;
  onFechar: () => void;
  fonte?: FonteDasRegras;
}) {
  const def = useQuery({
    queryKey: fonte ? [...fonte.chaveDaConsulta, "definicao"] : ["edicao", entidade, "definicao"],
    queryFn: (): Promise<{ campos: CamposDaRegra }> => (fonte ? fonte.definicao() : edicaoService.definicao(entidade)),
  });
  const registro = useQuery({
    queryKey: fonte ? [...fonte.chaveDaConsulta, "registro", id] : ["edicao", entidade, "registro", id],
    queryFn: () => (fonte ? fonte.ler(id!) : edicaoService.ler(entidade, id!)),
    enabled: !!id,
  });
  const semTarefa = entidade === "rateios-sem-tarefa";
  const titulo = fonte
    ? id
      ? fonte.textos.titulo.existente
      : fonte.textos.titulo.nova
    : semTarefa
      ? id
        ? "Rateio sem Tarefa"
        : "Novo Rateio sem Tarefa"
      : id
        ? "Regra de Rateio"
        : "Nova Regra de Rateio";
  const descricao = fonte
    ? fonte.textos.descricao
    : semTarefa
      ? "Os movimentos dos centros de obra sem tarefa com linha na unidade vão às linhas pelo Rateio sem Tarefa da Origem deles: Produção (os custos da Matriz e da Filial), Serviços (os de Serviços) ou Despesas (as despesas variáveis de venda)."
      : "Depois da tarefa, o custo vai às linhas pela regra do centro de custo; nos centros de obra, pelo Rateio sem Tarefa; depois, pela regra da conta. A regra também diz o destino do custo na DRE.";
  return (
    <Dialog open onOpenChange={(o) => (!o ? onFechar() : undefined)}>
      <DialogContent avisoAoSair className="max-h-[92vh] overflow-y-auto rounded-sm sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        {def.isError || registro.isError ? (
          <Erro erro={mensagemDeErro(def.error ?? registro.error, "Erro ao carregar a regra.")} />
        ) : def.isPending || (id && registro.isPending) ? (
          <div className="h-64 animate-pulse rounded-sm bg-gray-100" />
        ) : (
          <Formulario entidade={entidade} campos={def.data!.campos} registro={id ? (registro.data ?? null) : null} pode={pode} onFechar={onFechar} fonte={fonte} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({
  entidade,
  campos,
  registro,
  pode,
  onFechar,
  fonte,
}: {
  entidade: EntidadeDasRegras;
  campos: CamposDaRegra;
  registro: Registro | null;
  pode: boolean;
  onFechar: () => void;
  fonte?: FonteDasRegras;
}) {
  const queryClient = useQueryClient();
  const semTarefa = entidade === "rateios-sem-tarefa";
  const unidades = opcoesDe(campos, "unidadeId");
  const linhasDaUnidade = (unidadeId: string) => opcoesDe(campos, "linhaId").filter((l) => l.grupos?.includes(unidadeId));
  const chaves = opcoesDe(campos, "chave");
  const destinos = opcoesDe(campos, "origemDoVolume");
  const origens = opcoesDe(campos, "origem");
  const resultados = opcoesDe(campos, "resultado");
  const vigentes = unidades.filter((u) => u.grupos?.includes("ATIVA"));
  const codigoDa = (unidadeId: string) => Number(unidades.find((u) => u.valor === unidadeId)?.chave ?? 0);
  const ativaA = (l: Opcao) => (l.chave ?? "").startsWith("1|");
  const codigoDaLinha = (l: Opcao) => (l.chave ?? "").split("|")[1] ?? "";
  const r = registro as
    | (Registro & {
        nome: string;
        origem: string | null;
        tipo: Tipo;
        resultado: string | null;
        chave: string | null;
        vigenciaInicio: string | null;
        vigenciaFim: string | null;
        ativo: boolean;
        parametrico: LinhaParametrica[];
        fixo: Array<{ unidadeId: string; percentual: number; linhas: Array<{ linhaId: string; percentual: number }> }>;
        centros?: number;
        contas?: number;
        usada?: boolean;
      })
    | null;
  const chaveDaRegra = r?.chave ?? null;

  const [nome, setNome] = useState(r?.nome ?? "");
  const [tipo, setTipo] = useState<Tipo>(r?.tipo ?? "PARAMETRICO");
  const [origem, setOrigem] = useState(r?.origem ?? "");
  const [resultado, setResultado] = useState(r?.resultado ?? "RECEITA_BRUTA");
  const [inicio, setInicio] = useState(r?.vigenciaInicio ?? "");
  const [fim, setFim] = useState(r?.vigenciaFim ?? "");
  const [ativo, setAtivo] = useState(r?.ativo ?? true);
  const [parametrico, setParametrico] = useState<LinhaParametrica[]>(
    r?.parametrico?.length ? r.parametrico : [{ unidadeId: "", chave: chaveDaRegra ?? "", origemDoVolume: "" }],
  );
  const [fixo, setFixo] = useState<UnidadeFixa[]>(
    r?.fixo?.length
      ? r.fixo.map((u) => ({ unidadeId: u.unidadeId, texto: textoDe(u.percentual), linhas: Object.fromEntries(u.linhas.map((l) => [l.linhaId, textoDe(l.percentual)])) }))
      : [{ unidadeId: "", texto: "", linhas: {} }],
  );
  const [excluindo, setExcluindo] = useState(false);

  // --- conferências --------------------------------------------------------------------------------------------------------
  const destinosDe = (l: LinhaParametrica) => destinos.filter((d) => d.grupos?.includes(l.chave) && (!l.unidadeId || d.chave === String(codigoDa(l.unidadeId))));
  const parametricoCompleto = parametrico.every((l) => l.unidadeId && l.chave && l.origemDoVolume && destinosDe(l).some((d) => d.valor === l.origemDoVolume));
  const destinosRepetidos = new Set(parametrico.map((l) => l.origemDoVolume).filter(Boolean)).size < parametrico.filter((l) => l.origemDoVolume).length;

  const lidos = fixo.map((u) => {
    const valor = lerNumero(u.texto);
    const daUnidade = u.unidadeId ? linhasDaUnidade(u.unidadeId) : [];
    // As linhas da unidade: as ativas e as inativas com percentual (para passá-lo a outra); a única ativa já vem com 100%.
    const ativas = daUnidade.filter(ativaA);
    const linhas = daUnidade
      .filter((l) => ativaA(l) || (u.linhas[l.valor] ?? "") !== "")
      .map((l) => {
        const texto = u.linhas[l.valor] ?? (ativas.length === 1 && ativaA(l) ? "100,00" : "");
        return { linha: l, texto, valor: lerNumero(texto) };
      });
    const soma = linhas.reduce((s, l) => s + (typeof l.valor === "number" ? l.valor : 0), 0);
    const comLinhas = daUnidade.length > 0;
    const aberta = comLinhas && typeof valor === "number" && valor > 0;
    return {
      ...u,
      valor,
      linhas,
      soma,
      comLinhas,
      aberta,
      linhasInvalidas: linhas.some((l) => fora(l.valor) || (!ativaA(l.linha) && typeof l.valor === "number" && l.valor > 0)),
      linhasCertas: !aberta || Math.abs(soma - 100) <= 0.005,
    };
  });
  const somaFixo = lidos.reduce((s, u) => s + (typeof u.valor === "number" ? u.valor : 0), 0);
  const fixoInvalido = lidos.some((u) => !u.unidadeId || fora(u.valor) || u.valor === null);
  const unidadesRepetidas = new Set(fixo.map((u) => u.unidadeId).filter(Boolean)).size < fixo.filter((u) => u.unidadeId).length;
  const fixoCerto = !fixoInvalido && !unidadesRepetidas && Math.abs(somaFixo - 100) <= 0.005 && lidos.every((u) => !u.linhasInvalidas && u.linhasCertas);

  // O destino na DRE (como o servidor deriva): uma unidade só, ou o tipo Unidade; as demais esperam a DRE dividi-las.
  const semDestinoNaDRE = useMemo(() => {
    if (semTarefa || chaveDaRegra) return false;
    if (tipo === "UNIDADE") return false;
    if (tipo === "RESULTADOS") return true;
    if (tipo === "PARAMETRICO") {
      const lados = new Set(parametrico.filter((l) => l.origemDoVolume).map((l) => destinos.find((d) => d.valor === l.origemDoVolume)?.rotulo.split(":")[1]?.trim() ?? l.origemDoVolume));
      const unidadesDele = new Set(parametrico.filter((l) => l.unidadeId).map((l) => l.unidadeId));
      return unidadesDele.size > 1 || lados.size > 1;
    }
    const com = lidos.filter((u) => typeof u.valor === "number" && u.valor > 0);
    if (com.length !== 1) return com.length > 1;
    const u = com[0];
    if (codigoDa(u.unidadeId) !== 3) return false;
    return new Set(u.linhas.filter((l) => typeof l.valor === "number" && l.valor > 0).map((l) => LINHAS_DE_MONTAGEM.has(codigoDaLinha(l.linha)))).size > 1;
  }, [semTarefa, chaveDaRegra, tipo, parametrico, lidos, destinos]); // eslint-disable-line react-hooks/exhaustive-deps

  const vigenciaCerta = !!inicio && (!fim || fim >= inicio);
  const itensCertos = tipo === "PARAMETRICO" ? parametricoCompleto && !destinosRepetidos : tipo === "FIXO" ? fixoCerto : tipo === "RESULTADOS" ? !!resultado : true;
  const pronto = pode && !!nome.trim() && (!semTarefa || !!origem) && vigenciaCerta && itensCertos;

  const corpo = () => ({
    nome: nome.trim(),
    tipo,
    origem: semTarefa ? origem : null,
    resultado: tipo === "RESULTADOS" ? resultado : null,
    vigenciaInicio: inicio,
    vigenciaFim: fim || null,
    ativo,
    parametrico: tipo === "PARAMETRICO" ? parametrico : [],
    fixo:
      tipo === "FIXO"
        ? lidos.map((u) => ({
            unidadeId: u.unidadeId,
            percentual: u.valor ?? 0,
            linhas: u.linhas.filter((l) => typeof l.valor === "number" && l.valor > 0).map((l) => ({ linhaId: l.linha.valor, percentual: l.valor })),
          }))
        : [],
  });
  const aoGravar = (e: { apuradasPorReapurar: string[]; reclassificadas: string[]; aviso?: string | null }) => {
    queryClient.invalidateQueries({ queryKey: ["edicao", entidade] });
    queryClient.invalidateQueries({ queryKey: ["edicao", "centros-custo"] });
    queryClient.invalidateQueries({ queryKey: ["edicao", "contas-resultado"] });
    atualizarCompetencia(queryClient);
    const efeito = textoDoEfeito({ ...e, aviso: e.aviso ?? null });
    toast.success(`${semTarefa ? "Rateio sem Tarefa" : "Regra de Rateio"} gravado${semTarefa ? "" : "a"}.${efeito ? ` ${efeito}` : ""}`);
    onFechar();
  };
  // Com a fonte (a cópia das regras de um cenário), as invalidações e os avisos são os dela.
  const aoMudarNaFonte = (texto: string) => {
    fonte!.aoMudar();
    toast.success(texto);
    onFechar();
  };
  const gravar = useMutation({
    mutationFn: async () => {
      if (!fonte) return registro ? edicaoService.atualizar(entidade, registro.id, corpo()) : edicaoService.criar(entidade, corpo());
      await fonte.gravar(registro?.id ?? null, corpo());
      return null;
    },
    onSuccess: (e) => (e ? aoGravar(e) : aoMudarNaFonte(fonte!.textos.gravada)),
  });
  const apagar = useMutation({
    mutationFn: async () => {
      if (!fonte) return edicaoService.excluir(entidade, registro!.id);
      await fonte.excluir(registro!.id);
      return null;
    },
    onSuccess: (e) => {
      if (!e) return aoMudarNaFonte(fonte!.textos.excluida);
      queryClient.invalidateQueries({ queryKey: ["edicao", entidade] });
      atualizarCompetencia(queryClient);
      const efeito = textoDoEfeito(e);
      toast.success(`${semTarefa ? "Rateio sem Tarefa excluído" : "Regra de Rateio excluída"}.${efeito ? ` ${efeito}` : ""}`);
      onFechar();
    },
  });

  const campoPercentual = (id: string, rotulo: string, valor: string, mudar: (t: string) => void, errado: boolean, exemplo = "0,00") => (
    <div className="relative w-32">
      <Input
        id={id}
        aria-label={rotulo}
        value={valor}
        inputMode="decimal"
        placeholder={exemplo}
        disabled={!pode}
        onChange={(e) => mudar(e.target.value)}
        onBlur={() => mudar(percentualNoCampo(valor))}
        className={`h-8 rounded-sm pr-7 ${errado ? "border-red-400" : ""}`}
      />
      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-gray-500">%</span>
    </div>
  );
  const botaoTirar = (rotulo: string, desativado: boolean, tirar: () => void) =>
    pode ? (
      <button
        type="button"
        data-altera
        aria-label={rotulo}
        title={rotulo}
        disabled={desativado}
        onClick={tirar}
        className="rounded-sm p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-30"
      >
        <X className="size-4" />
      </button>
    ) : (
      <span />
    );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="rr-nome">Rótulo</Label>
          <Input id="rr-nome" value={nome} maxLength={120} disabled={!pode} onChange={(e) => setNome(e.target.value)} className="rounded-sm" />
        </div>
        {semTarefa ? (
          <div className="space-y-1.5">
            <Label htmlFor="rr-origem">Origem</Label>
            <select id="rr-origem" value={origem} disabled={!pode} onChange={(e) => setOrigem(e.target.value)} className={`${classeSelect} ${origem ? "" : "text-gray-500"}`}>
              <option value="">Escolha a Origem</option>
              {origens.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="rr-tipo">Tipo</Label>
          <select
            id="rr-tipo"
            value={tipo}
            disabled={!pode || !!chaveDaRegra}
            title={chaveDaRegra ? "Nas regras das chaves de sempre, o Tipo não muda." : undefined}
            onChange={(e) => setTipo(e.target.value as Tipo)}
            className={classeSelect}
          >
            {(Object.keys(NOMES_DO_TIPO) as Tipo[])
              .filter((t) => !semTarefa || t !== "UNIDADE")
              .map((t) => (
                <option key={t} value={t}>
                  {NOMES_DO_TIPO[t]}
                </option>
              ))}
          </select>
        </div>
        {/* Nos Rateios sem Tarefa, o Tipo fica sozinho na linha dele, e as vigências juntas na de baixo. */}
        {semTarefa ? <div className="hidden sm:block" /> : null}
        <div className="space-y-1.5">
          <Label htmlFor="rr-inicio">Vigência: Início</Label>
          <CampoMesAno id="rr-inicio" valor={inicio} onChange={setInicio} disabled={!pode} title="A regra vale a partir deste mês (MM/AAAA)" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rr-fim">Vigência: Fim (opcional)</Label>
          <CampoMesAno id="rr-fim" valor={fim} onChange={setFim} disabled={!pode} invalido={!!fim && !!inicio && fim < inicio} title="A regra vale até este mês (MM/AAAA), inteiro; vazio, sem fim" />
        </div>
      </div>
      {chaveDaRegra ? (
        fonte ? (
          <p className="text-xs text-gray-500">{fonte.textos.daChave(chaves.find((c) => c.valor === chaveDaRegra)?.rotulo ?? chaveDaRegra)}</p>
        ) : (
          <p className="text-xs text-gray-500">
            Regra da chave {chaves.find((c) => c.valor === chaveDaRegra)?.rotulo ?? chaveDaRegra}: o Tipo e a Chave não mudam. Os centros e as contas dela seguem, em cada mês, a regra
            da chave vigente nele; o destino usado em apurações não sai (encerre a vigência e crie outra regra).
          </p>
        )
      ) : null}

      {tipo === "PARAMETRICO" ? (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-gray-900">Unidades, Chaves e Destinos</h3>
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_2rem] gap-2 text-xs font-medium text-gray-600 sm:grid">
            <span>Unidade</span>
            <span>Chave</span>
            <span>Destino</span>
            <span />
          </div>
          {parametrico.map((l, i) => {
            const opcoes = destinosDe(l);
            const mudar = (x: Partial<LinhaParametrica>) => setParametrico((xs) => xs.map((y, j) => (j === i ? { ...y, ...x } : y)));
            return (
              <div key={i} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_2rem]">
                <select aria-label={`Unidade ${i + 1}`} value={l.unidadeId} disabled={!pode} onChange={(e) => mudar({ unidadeId: e.target.value, origemDoVolume: "" })} className={`${classeSelect} ${l.unidadeId ? "" : "text-gray-500"}`}>
                  <option value="">Escolha a Unidade</option>
                  {vigentes.map((u) => (
                    <option key={u.valor} value={u.valor}>
                      {u.rotulo}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Chave ${i + 1}`}
                  value={l.chave}
                  disabled={!pode || !!chaveDaRegra}
                  onChange={(e) => mudar({ chave: e.target.value, origemDoVolume: "" })}
                  className={`${classeSelect} ${l.chave ? "" : "text-gray-500"}`}
                >
                  <option value="">Escolha a Chave</option>
                  {chaves.map((c) => (
                    <option key={c.valor} value={c.valor}>
                      {c.rotulo}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Destino ${i + 1}`}
                  value={opcoes.some((d) => d.valor === l.origemDoVolume) ? l.origemDoVolume : ""}
                  disabled={!pode || !l.chave || !l.unidadeId}
                  onChange={(e) => mudar({ origemDoVolume: e.target.value })}
                  className={`${classeSelect} ${l.origemDoVolume ? "" : "text-gray-500"}`}
                >
                  <option value="">{!l.unidadeId || !l.chave ? "Escolha a Unidade e a Chave" : opcoes.length ? "Escolha o Destino" : "A chave não tem destino na unidade"}</option>
                  {opcoes.map((d) => (
                    <option key={d.valor} value={d.valor}>
                      {d.rotulo}
                    </option>
                  ))}
                </select>
                {botaoTirar("Tirar o destino", parametrico.length === 1, () => setParametrico((xs) => xs.filter((_, j) => j !== i)))}
              </div>
            );
          })}
          {pode ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-altera
              className="rounded-sm"
              onClick={() => setParametrico((xs) => [...xs, { unidadeId: "", chave: chaveDaRegra ?? xs[xs.length - 1]?.chave ?? "", origemDoVolume: "" }])}
            >
              <Plus className="size-4" />
              Adicionar Destino
            </Button>
          ) : null}
          {destinosRepetidos ? <p className="text-xs text-red-700">Um destino aparece mais de uma vez.</p> : null}
          <p className="text-xs text-gray-500">
            Cada unidade fica com o volume dos destinos dela no mês sobre o de todos os destinos da tabela; dentro da unidade, cada linha fica com o volume dela
            nesses destinos (por exemplo, os projetos liberados, a produção do pré-fabricado ou os dias de acompanhamento de cada linha).
          </p>
        </section>
      ) : null}

      {tipo === "RESULTADOS" ? (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-gray-900">Resultado</h3>
          <div className="sm:w-1/2">
            <select aria-label="Resultado" value={resultado} disabled={!pode} onChange={(e) => setResultado(e.target.value)} className={classeSelect}>
              {resultados.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-gray-500">
            Cada unidade e cada linha (Matriz, Filial e Serviços, com as linhas delas) ficam com a parte delas no total do Resultado escolhido no mês. As unidades sem
            receita operacional (Despesas, RN, Extra-Operacional e Leben) não recebem.
          </p>
        </section>
      ) : null}

      {tipo === "FIXO" ? (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-gray-900">Unidades e Percentuais</h3>
          <div className="hidden grid-cols-[minmax(0,1fr)_8rem_2rem] gap-2 text-xs font-medium text-gray-600 sm:grid">
            <span>Unidade</span>
            <span>Percentual</span>
            <span />
          </div>
          {lidos.map((u, i) => (
            <div key={i} className="space-y-2">
              <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_2rem]">
                <select
                  aria-label={`Unidade ${i + 1}`}
                  value={u.unidadeId}
                  disabled={!pode}
                  onChange={(e) => setFixo((xs) => xs.map((y, j) => (j === i ? { ...y, unidadeId: e.target.value, linhas: {} } : y)))}
                  className={`${classeSelect} ${u.unidadeId ? "" : "text-gray-500"}`}
                >
                  <option value="">Escolha a Unidade</option>
                  {vigentes.map((x) => (
                    <option key={x.valor} value={x.valor}>
                      {x.rotulo}
                    </option>
                  ))}
                </select>
                {campoPercentual(`rr-fixo-${i}`, `Percentual da unidade ${i + 1}`, u.texto, (t) => setFixo((xs) => xs.map((y, j) => (j === i ? { ...y, texto: t } : y))), fora(u.valor))}
                {botaoTirar("Tirar a unidade", fixo.length === 1, () => setFixo((xs) => xs.filter((_, j) => j !== i)))}
              </div>
              {u.comLinhas ? (
                <div className="ml-4 rounded-sm border border-gray-200 bg-gray-50 px-3 py-2">
                  <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2 pb-1 text-xs font-medium text-gray-600">
                    <span>Linha</span>
                    <span>Percentual</span>
                  </div>
                  {u.linhas.map((l) => (
                    <div key={l.linha.valor} className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-2 py-0.5">
                      <span className="text-sm text-gray-900">
                        {l.linha.rotulo}
                        {ativaA(l.linha) ? "" : " (inativa)"}
                      </span>
                      {campoPercentual(
                        `rr-fixo-${i}-${l.linha.valor}`,
                        `Percentual da linha ${l.linha.rotulo}`,
                        l.texto,
                        (t) => setFixo((xs) => xs.map((y, j) => (j === i ? { ...y, linhas: { ...y.linhas, [l.linha.valor]: t } } : y))),
                        fora(l.valor) || (!ativaA(l.linha) && typeof l.valor === "number" && l.valor > 0),
                        "",
                      )}
                    </div>
                  ))}
                  <p className={`pt-1 text-xs ${u.aberta && !u.linhasCertas ? "font-bold text-red-700" : "text-gray-500"}`}>
                    Soma das linhas: {pct(u.soma)}
                    {u.aberta && typeof u.valor === "number" ? ` · cada linha recebe ${pct(u.valor)} × o percentual dela` : ""}
                  </p>
                </div>
              ) : null}
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {pode ? (
              <Button type="button" variant="outline" size="sm" data-altera className="rounded-sm" onClick={() => setFixo((xs) => [...xs, { unidadeId: "", texto: "", linhas: {} }])}>
                <Plus className="size-4" />
                Adicionar Unidade
              </Button>
            ) : (
              <span />
            )}
            <span className={`text-sm font-bold ${Math.abs(somaFixo - 100) <= 0.005 ? "text-gray-900" : "text-red-700"}`}>Soma das unidades: {pct(somaFixo)}</span>
          </div>
          {unidadesRepetidas ? <p className="text-xs text-red-700">Uma unidade aparece mais de uma vez.</p> : null}
          {lidos.some((u) => u.linhasInvalidas) ? <p className="text-xs text-red-700">Cada percentual vai de 0% a 100%; uma linha inativa não recebe (passe o percentual dela a outra).</p> : null}
        </section>
      ) : null}

      {tipo === "UNIDADE" ? (
        <section className="space-y-1">
          <h3 className="text-sm font-bold text-gray-900">Unidade da Filial do Movimento</h3>
          <p className="text-sm text-gray-600">
            {fonte
              ? fonte.textos.unidade
              : "Cada movimento vai à unidade da filial dele: a filial 1 à Matriz, a filial 2 à Filial. Nas linhas, pela tarefa das requisições e das notas fiscais; o que a tarefa não leva segue o próximo passo (nos centros de obra, o Rateio sem Tarefa; depois, a regra da conta e o volume da unidade)."}
          </p>
        </section>
      ) : null}

      {semDestinoNaDRE ? (
        <p className="rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-3 py-2 text-sm text-gray-700">
          {fonte
            ? fonte.textos.semDestinoNaDRE
            : "A DRE ainda não divide uma regra assim (várias unidades, ou Resultados) entre as unidades: ela vale nas linhas, e os centros de custo e as contas só a escolhem quando a DRE passar a dividi-la."}
        </p>
      ) : null}
      {r && !semTarefa ? (
        <p className="text-xs text-gray-500">
          {fonte
            ? fonte.textos.emUso(r.centros ?? 0)
            : `Em uso por ${r.centros ?? 0} ${plural(r.centros ?? 0, "centro", "centros")} de custo e ${r.contas ?? 0} ${plural(r.contas ?? 0, "conta", "contas")}.`}
        </p>
      ) : null}
      <label className="flex h-9 items-center gap-2 text-sm text-gray-900">
        <input type="checkbox" checked={ativo} disabled={!pode} onChange={(e) => setAtivo(e.target.checked)} className="size-4 accent-black" />
        Ativa
      </label>

      <Erro erro={gravar.isError ? mensagemDeErro(gravar.error, "Não foi possível gravar a regra.") : apagar.isError ? mensagemDeErro(apagar.error, "Não foi possível excluir a regra.") : null} />
      {pode ? (
        <DialogFooter>
          {registro ? (
            <Button type="button" variant="outline" className="rounded-sm border-red-300 text-red-700 hover:bg-red-50 sm:mr-auto" onClick={() => setExcluindo(true)}>
              <Trash2 className="size-4" />
              Excluir
            </Button>
          ) : null}
          <Button type="button" variant="outline" className="rounded-sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" className={botaoPrimario} disabled={!pronto || gravar.isPending} onClick={() => gravar.mutate()}>
            {gravar.isPending ? "Gravando…" : "Gravar"}
          </Button>
        </DialogFooter>
      ) : null}
      {excluindo && registro ? (
        <ConfirmacaoDialog
          titulo={semTarefa ? "Excluir o Rateio sem Tarefa" : "Excluir a Regra de Rateio"}
          descricao={
            fonte
              ? fonte.textos.exclusao(nome || r?.nome || "", registro)
              : `Excluir ${semTarefa ? "o Rateio sem Tarefa" : "a Regra de Rateio"} ${nome || r?.nome}? A regra usada em apurações não se exclui: encerre a vigência.`
          }
          pendente={apagar.isPending}
          onConfirmar={() => apagar.mutate(undefined, { onSettled: () => setExcluindo(false) })}
          onFechar={() => setExcluindo(false)}
        />
      ) : null}
    </>
  );
}
