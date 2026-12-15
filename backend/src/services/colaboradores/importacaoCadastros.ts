import { centrosDoExercicio, unidadesDoExercicio } from "./cadastrosPelaIdentidade.js";
import { exercicioDoContexto, noExercicioDoAno } from "../../lib/exercicio.js";
import { getPrismaClient } from "../../config/prisma.js";
import { ArquivoInvalidoError, lerAba, listarAbas, type LinhaPlanilha, type ValorCelula } from "../../lib/xlsx.js";
import { auditar } from "../auditoriaService.js";
import { localizarCabecalho } from "../importacoes/listas/leituraListas.js";
import { plural } from "../../utils/plural.js";
import { ativoDaPlanilha, CAMPOS_DA_MATRIZ, COLUNAS_DOS_CARGOS, hojeNoBrasil, paragrafosComMarcador } from "./camposDosCargos.js";
import { tipoDoTexto, type TipoDoColaborador } from "./tiposDoColaborador.js";
import { travaDoLancamentoInicial } from "./travaDoLancamentoInicial.js";
import { matriculaDoTexto } from "./matricula.js";

/**
 * As importações da tela Cadastros da Gestão de Colaboradores (06/11/2026, pedido do Adão): a planilha de Cargos (07/12/2026:
 * antes, Funções; a coluna Cargo e as da descrição do cargo, opcionais) e a do Lançamento Inicial (Unidade, Tipo, Cargo e Centro de
 * Custo, um colaborador por linha; desde 08/12/2026, também a Matrícula, opcional). Os cabeçalhos de antes (Função, Competências) ainda valem. Primeiro a prévia, linha a linha; com uma linha inválida (um tipo, uma função ou um centro de custo
 * não cadastrado…), a importação é cancelada: nada se grava até a planilha vir certa. Gravar relê o arquivo e confere tudo
 * de novo.
 *
 * As duas importações substituem o cadastro inteiro (11/11/2026, pedido do Adão; antes, nas funções, as que não estavam
 * na planilha ficavam): o Lançamento Inicial anterior sai todo e entram as linhas da planilha, na competência escolhida (o
 * quadro do início do mês); nas funções, as da planilha são cadastradas de novo — a do mesmo nome (sem diferença de
 * maiúsculas e acentos) fica com os dados da planilha e com os vínculos dela — e as que não estão na planilha
 * são excluídas. Uma função excluída que o Lançamento Inicial usa apaga o Lançamento Inicial junto (importe-o de novo em
 * seguida); uma que as movimentações do Quadro de Lotação ou os cenários usam cancela a importação (é histórico).
 */

export class ImportacaoColaboradoresError extends Error {
  constructor(
    readonly status: 400 | 409,
    message: string,
  ) {
    super(message);
  }
}

export type TipoImportacaoColaboradores = "funcoes" | "lancamento-inicial";
export const TIPOS_IMPORTACAO_COLABORADORES: TipoImportacaoColaboradores[] = ["funcoes", "lancamento-inicial"];
export type SituacaoLinha = "NOVA" | "ALTERADA" | "IGUAL" | "INVALIDA";
export type LinhaDaPrevia = { linha: number; valores: Record<string, string>; situacao: SituacaoLinha; motivo?: string };
export type PreviaColaboradores = {
  tipo: TipoImportacaoColaboradores;
  nomeArquivo: string;
  aba: string;
  colunas: Array<{ chave: string; rotulo: string }>;
  linhas: LinhaDaPrevia[];
  resumo: Record<SituacaoLinha, number>;
  /** O Lançamento Inicial: a competência escolhida e o que ele substitui. */
  competencia?: string;
  substitui?: { competencia: string; colaboradores: number } | null;
  /** As funções (11/11/2026): as que saem do cadastro (não estão na planilha; até 200 nomes). */
  excluidas?: { total: number; nomes: string[] };
  /** As funções que saem e estão em movimentações do Quadro de Lotação ou nos cenários: a importação é recusada. */
  bloqueio?: string | null;
  /** O Lançamento Inicial que usa funções que saem: é apagado junto (`funcoes`, quantas das que saem ele usa). */
  apagaLancamentoInicial?: { competencia: string; colaboradores: number; funcoes: number } | null;
};

/** Sem acentos, sem espaços repetidos e em maiúsculas: a comparação dos nomes da planilha com os cadastros. */
export const chaveDoNome = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
const textoDaCelula = (v: ValorCelula | undefined) => (v === null || v === undefined ? "" : String(v).trim());
const mesAno = (ano: number, mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;

type Coluna = { chave: string; rotulo: string; cabecalhos: string[]; obrigatoria: boolean };
/** O cabeçalho em maiúsculas, com e sem acentos, e os nomes de antes. */
const cabecalhosDe = (rotulo: string, ...antes: string[]) => [
  ...new Set([rotulo, ...antes].flatMap((x) => [x.toUpperCase(), x.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase()])),
];
const opcional = (chave: string, rotulo: string, ...antes: string[]): Coluna => ({ chave, rotulo, cabecalhos: cabecalhosDe(rotulo, ...antes), obrigatoria: false });
/**
 * As colunas da planilha dos Cargos (07/12/2026): as que se importam da lista comum com o Exportar (camposDosCargos.ts), com os
 * rótulos de antes (a Função, as Competências). O Cargo é a coluna obrigatória (a chave continua "funcao").
 */
const COLUNAS_DO_CARGO: Coluna[] = COLUNAS_DOS_CARGOS.filter((c) => c.importa).map((c) =>
  c.chave === "funcao" ? { chave: c.chave, rotulo: c.rotulo, cabecalhos: cabecalhosDe(c.rotulo, ...(c.antes ?? [])), obrigatoria: true } : opcional(c.chave, c.rotulo, ...(c.antes ?? [])),
);
const COLUNA_CARGO = COLUNAS_DO_CARGO[0];
/** Os campos do cargo que vêm das colunas com o mesmo nome (os de texto). */
const CAMPOS_DE_TEXTO_DO_CARGO = ["cbo", "descricao", "missao", "competencias", "atividades", ...CAMPOS_DA_MATRIZ.map((m) => m.nome), "competenciasComportamentais"] as const;
type CampoDeTextoDoCargo = (typeof CAMPOS_DE_TEXTO_DO_CARGO)[number];
/** O texto da célula com as quebras de linha do SIG (\n): as do Windows (\r\n) também valem. */
const semRetorno = (v: string | undefined) => (v ?? "").replace(/\r\n?/g, "\n");
/** Os campos com o marcador no início de cada parágrafo. */
const COM_MARCADORES = new Set<string>(["competencias", "competenciasComportamentais"]);
const COLUNAS: Record<TipoImportacaoColaboradores, Coluna[]> = {
  funcoes: COLUNAS_DO_CARGO,
  "lancamento-inicial": [
    { chave: "unidade", rotulo: "Unidade", cabecalhos: ["UNIDADE"], obrigatoria: true },
    { chave: "tipo", rotulo: "Tipo", cabecalhos: ["TIPO"], obrigatoria: true },
    // A Matrícula depois do Tipo (08/12/2026, pedido do Adão): opcional (a planilha sem ela continua aceita), um número inteiro.
    opcional("matricula", "Matrícula"),
    COLUNA_CARGO,
    { chave: "centro", rotulo: "Centro de Custo", cabecalhos: ["CENTRO DE CUSTO", "CENTRO"], obrigatoria: true },
    // Sem os valores do colaborador (17/11/2026, pedido do Adão): as colunas de salário e de benefícios da planilha, se houver,
    // não se importam.
  ],
};

/** A linha sem dado: as células vazias ou com 0 (o resto de uma fórmula, como o das linhas sem colaborador). */
const linhaSemDado = (valores: Record<string, string>) => Object.values(valores).every((v) => !v || v === "0");

/**
 * As linhas da planilha, com o valor de cada coluna: a aba que tem o cabeçalho (até a 10ª linha) com mais das colunas
 * esperadas (11/11/2026: a planilha com várias abas, como a da carga inicial, que tem as funções e os colaboradores; no
 * empate, a primeira). Cada coluna aceita os nomes de `cabecalhos` (com ou sem acento); as linhas vazias (ou só com 0)
 * ficam de fora.
 */
export function lerPlanilha(conteudo: Uint8Array, tipo: TipoImportacaoColaboradores) {
  let abas: string[];
  try {
    abas = listarAbas(conteudo);
  } catch {
    throw new ImportacaoColaboradoresError(400, "O arquivo não é uma planilha .xlsx válida.");
  }
  const colunas = COLUNAS[tipo];
  let primeiroErro: string | null = null;
  let melhor: { aba: string; itens: Array<{ linha: number; valores: Record<string, string> }>; colunas: number; presentes: Set<string> } | null = null;
  for (const aba of abas) {
    let linhas: LinhaPlanilha[];
    try {
      linhas = lerAba(conteudo, () => aba).linhas;
    } catch (error) {
      if (error instanceof ArquivoInvalidoError) continue;
      throw error;
    }
    // Cada coluna pelo primeiro nome que a aba tem.
    const nomes = new Set(linhas.slice(0, 10).flatMap((l) => l.celulas.map((c) => textoDaCelula(c).toUpperCase())));
    const escolhidos = colunas.map((c) => c.cabecalhos.find((h) => nomes.has(h)) ?? c.cabecalhos[0]);
    const cab = localizarCabecalho(
      linhas,
      escolhidos.filter((_, i) => colunas[i].obrigatoria),
      escolhidos.filter((_, i) => !colunas[i].obrigatoria),
    );
    if ("erro" in cab) {
      primeiroErro ??= cab.erro;
      continue;
    }
    const itens = linhas
      .filter((l) => l.numero > cab.numero)
      .map((l) => ({
        linha: l.numero,
        valores: Object.fromEntries(colunas.map((c, i) => [c.chave, cab.col[escolhidos[i]] >= 0 ? textoDaCelula(l.celulas[cab.col[escolhidos[i]]]) : ""])),
      }))
      .filter((l) => !linhaSemDado(l.valores));
    const achadas = escolhidos.filter((h) => cab.col[h] >= 0).length;
    const presentes = new Set(colunas.filter((_, i) => cab.col[escolhidos[i]] >= 0).map((c) => c.chave));
    if (!melhor || achadas > melhor.colunas) melhor = { aba, itens, colunas: achadas, presentes };
  }
  // `presentes`: as chaves das colunas que a aba tem (07/12/2026: nos cargos, a coluna que falta deixa o campo como está).
  if (melhor) return { aba: melhor.aba, itens: melhor.itens, presentes: melhor.presentes };
  const esperado = colunas.filter((c) => c.obrigatoria).map((c) => c.rotulo).join(", ");
  throw new ImportacaoColaboradoresError(400, `Nenhuma aba da planilha tem as colunas ${esperado}. ${primeiroErro ?? ""}`.trim());
}

type Db = ReturnType<typeof getPrismaClient>;
const resumoDe = (linhas: LinhaDaPrevia[]) =>
  ({ NOVA: 0, ALTERADA: 0, IGUAL: 0, INVALIDA: 0, ...Object.fromEntries((["NOVA", "ALTERADA", "IGUAL", "INVALIDA"] as SituacaoLinha[]).map((s) => [s, linhas.filter((l) => l.situacao === s).length])) }) as Record<
    SituacaoLinha,
    number
  >;

// ------------------------------------------------------------------------------------------------------------- cargos
/** Os dados de um cargo da planilha: os campos das colunas que ela tem (os das que faltam ficam como estão). */
type DadosDoCargo = { nome: string; ativo: boolean } & Partial<Record<CampoDeTextoDoCargo, string | null>>;

/**
 * A prévia dos Cargos (07/12/2026: antes, as Funções). Cada linha é um cargo: o nome não se repete; o Superior Imediato, pelo
 * nome, é outro cargo da planilha, sem círculo (A acima de B e B acima de A). As colunas que a planilha não tem deixam os campos
 * dos cargos já cadastrados como estão. As Principais Atribuições e as Competências Comportamentais ganham o marcador em cada
 * parágrafo.
 */
async function previaFuncoes(db: Db, itens: Array<{ linha: number; valores: Record<string, string> }>, presentes: Set<string>) {
  const funcoes = await db.colaboradorFuncao.findMany({ include: { _count: { select: { cargaInicial: true, movimentacoes: true, cenarios: true } } } });
  // O cargo pelo nome (sem diferença de maiúsculas e acentos): o nome não se repete.
  const funcaoPorNome = new Map(funcoes.map((f) => [chaveDoNome(f.nome), f]));
  const nomePorId = new Map(funcoes.map((f) => [f.id, f.nome]));
  const comSuperior = presentes.has("superior");
  // A coluna Ativo (07/12/2026: a do Exportar): Sim ou Não; sem ela, os cargos da planilha ficam ativos.
  const comAtivo = presentes.has("ativo");
  const campos = CAMPOS_DE_TEXTO_DO_CARGO.filter((c) => presentes.has(c));
  // 1. Os cargos da planilha (a primeira linha de cada nome).
  const vistas = new Map<string, number>();
  const superiorDe = new Map<string, string>();
  const inativos = new Set<string>();
  const repetida = new Map<number, number>();
  for (const { linha, valores } of itens) {
    if (!valores.funcao) continue;
    const chave = chaveDoNome(valores.funcao);
    if (vistas.has(chave)) {
      repetida.set(linha, vistas.get(chave)!);
      continue;
    }
    vistas.set(chave, linha);
    if (comSuperior && valores.superior) superiorDe.set(chave, chaveDoNome(valores.superior));
    if (comAtivo && ativoDaPlanilha(valores.ativo) === false) inativos.add(chave);
  }
  /** O círculo dos Superiores Imediatos que passa pelo cargo, em nomes ("A → B → A"), ou nulo. */
  const nomeNaPlanilha = new Map(itens.filter((i) => i.valores.funcao).map((i) => [chaveDoNome(i.valores.funcao), i.valores.funcao]));
  const circulo = (chave: string) => {
    const caminho = [chave];
    for (let c = superiorDe.get(chave); c; c = superiorDe.get(c)) {
      if (c === chave) return [...caminho, c].map((x) => nomeNaPlanilha.get(x) ?? x).join(" → ");
      if (caminho.includes(c)) return null;
      caminho.push(c);
    }
    return null;
  };
  // 2. Cada linha.
  const ficam = new Set<string>();
  const gravar: Array<{ id: string | null; dados: DadosDoCargo; superior: string | null }> = [];
  const linhas: LinhaDaPrevia[] = itens.map(({ linha, valores }) => {
    const invalida = (motivo: string): LinhaDaPrevia => ({ linha, valores, situacao: "INVALIDA", motivo });
    if (!valores.funcao) return invalida("Sem o cargo.");
    if (repetida.has(linha)) return invalida(`Cargo repetido na planilha (linha ${repetida.get(linha)}).`);
    const chave = chaveDoNome(valores.funcao);
    const superior = comSuperior && valores.superior ? chaveDoNome(valores.superior) : null;
    if (superior === chave) return invalida("O cargo não pode ser o Superior Imediato dele mesmo.");
    if (superior && !vistas.has(superior)) return invalida(`O Superior Imediato ${valores.superior} não é um cargo da planilha.`);
    const ativo = comAtivo ? ativoDaPlanilha(valores.ativo) : true;
    if (ativo === null) return invalida(`Ativo: “${valores.ativo}” não é Sim nem Não.`);
    const volta = superior ? circulo(chave) : null;
    if (volta) return invalida(`Os Superiores Imediatos formam um círculo: ${volta}.`);
    // Cadastrado de novo: os dados da planilha (sem a coluna Ativo, ativo).
    const dados: DadosDoCargo = { nome: valores.funcao, ativo };
    for (const c of campos) dados[c] = COM_MARCADORES.has(c) ? paragrafosComMarcador(valores[c]) : semRetorno(valores[c]) || null;
    const existente = funcaoPorNome.get(chave);
    if (!existente) {
      if (superior && inativos.has(superior)) return invalida(`O Superior Imediato ${valores.superior} está inativo na planilha: escolha um cargo ativo.`);
      gravar.push({ id: null, dados, superior });
      return { linha, valores, situacao: "NOVA" };
    }
    // O do mesmo nome fica (com os vínculos dele: o Lançamento Inicial, as movimentações, os cenários).
    ficam.add(existente.id);
    const superiorAtual = existente.superiorImediatoId ? chaveDoNome(nomePorId.get(existente.superiorImediatoId) ?? "") : null;
    // O Superior Imediato inativo na planilha, como no modal: só no cargo que já o tem.
    if (superior && inativos.has(superior) && superior !== superiorAtual) return invalida(`O Superior Imediato ${valores.superior} está inativo na planilha: escolha um cargo ativo.`);
    const igual =
      existente.nome === dados.nome &&
      campos.every((c) => (existente[c] ?? null) === (dados[c] ?? null)) &&
      (!comSuperior || superiorAtual === superior) &&
      existente.ativo === ativo;
    if (igual) return { linha, valores, situacao: "IGUAL" };
    gravar.push({ id: existente.id, dados, superior });
    return { linha, valores, situacao: "ALTERADA" };
  });
  // Os que não estão na planilha saem. Os das movimentações do Quadro de Lotação e dos cenários não se excluem (é o
  // histórico): a importação é recusada; os do Lançamento Inicial apagam o Lançamento Inicial junto.
  const saem = funcoes.filter((f) => !ficam.has(f.id));
  const rotulo = (f: (typeof funcoes)[number]) => f.nome;
  const emUso = saem.filter((f) => f._count.movimentacoes || f._count.cenarios);
  const bloqueio = emUso.length
    ? `${emUso.length} ${plural(emUso.length, "cargo que não está", "cargos que não estão")} na planilha ${emUso.length === 1 ? "está" : "estão"} em movimentações do Quadro de Lotação ou nos cenários e não ${emUso.length === 1 ? "pode ser excluído" : "podem ser excluídos"}: ${emUso
        .slice(0, 10)
        .map(rotulo)
        .join("; ")}${emUso.length > 10 ? ` e mais ${emUso.length - 10}` : ""}. ${emUso.length === 1 ? "Inclua-o na planilha para mantê-lo." : "Inclua-os na planilha para mantê-los."}`
    : null;
  return { linhas, gravar, saem, comSuperior, rotulos: saem.map(rotulo), bloqueio, naCarga: saem.filter((f) => f._count.cargaInicial).length };
}

// ------------------------------------------------------------------------------------------------- lançamento inicial
/** Os campos de uma linha como a do Lançamento Inicial: os textos da planilha. */
export type CamposDoColaborador = { unidade: string; tipo: string; funcao: string; centro: string };
export type ColaboradorResolvido = { unidadeNegocioId: string; vinculo: TipoDoColaborador; funcaoId: string; centroCustoId: string };

/**
 * O nome sem o "(inativo)" que o Exportar do Lançamento Inicial põe nos cargos e nos centros inativos (08/12/2026): o cadastro é
 * achado, e a linha é recusada por estar inativo, não por não estar cadastrado. `chave`: já pela chaveDoNome.
 */
const semInativo = (chave: string) => chave.replace(/\s*\(INATIV[OA]\)$/, "");

/**
 * Os cadastros de uma linha como a do Lançamento Inicial pelos textos da planilha (09/11/2026: também a aba Quadro de
 * Lotação dos cenários analíticos): a unidade pelo nome ou pelo código, o tipo (CLT, PJ, Aprendiz ou Estagiário), a função
 * pelo nome (ativa) e o centro de custo pelo código, pelo "código - nome", pelo "código · nome" (o do Exportar, 08/12/2026) ou
 * pelo nome (ativo). Devolve os motivos de recusa ou os cadastros.
 */
/**
 * O resolvedor dos cadastros de uma linha de colaborador (a unidade, o tipo, a função e o centro, pelos nomes). `fonte`
 * (20/11/2026, Cadastros por cenário): as unidades e os centros de outra origem — as cópias de um cenário analítico (a aba Quadro
 * de Lotação do Importar Valores) —, no lugar dos dos Cadastros Gerais.
 */
export async function resolvedorDeColaboradores(
  db: Db,
  fonte?: { unidades: Array<{ id: string; codigo: number; nome: string }>; centros: Array<{ id: string; codigoRM: string | null; nomeRM: string; ativo: boolean }> },
) {
  // Sem `fonte`, as unidades e os centros pela identidade (14/12/2026, os Exercícios: o Lançamento Inicial grava a identidade), só os
  // dos Cadastros Gerais do exercício em análise (o do ano da competência do Lançamento Inicial).
  const [unidades, funcoes, centros] = await Promise.all([
    fonte ? fonte.unidades : unidadesDoExercicio(db),
    db.colaboradorFuncao.findMany(),
    fonte ? fonte.centros : centrosDoExercicio(db).then((l) => l.map((c) => ({ id: c.id, codigoRM: c.codigoRM, nomeRM: c.nomeRM, ativo: c.ativo }))),
  ]);
  const exercicio = exercicioDoContexto();
  const ondeFalta = fonte || exercicio === null ? "" : ` nos Cadastros Gerais do Exercício ${exercicio}`;
  const unidadePorNome = new Map(unidades.flatMap((u) => [[chaveDoNome(u.nome), u] as const, [String(u.codigo), u] as const]));
  const funcaoPorNome = new Map(funcoes.map((f) => [chaveDoNome(f.nome), f]));
  const centroPorCodigo = new Map(centros.filter((c) => c.codigoRM).map((c) => [chaveDoNome(c.codigoRM!), c]));
  // Pelo nome, só os que não se repetem no cadastro.
  const porNome = new Map<string, typeof centros>();
  for (const c of centros) porNome.set(chaveDoNome(c.nomeRM), [...(porNome.get(chaveDoNome(c.nomeRM)) ?? []), c]);
  const centroDe = (v: string) => {
    // O código, o "código - nome", o "código · nome" (o do Exportar do Lançamento Inicial, 08/12/2026) ou o nome.
    const chave = semInativo(chaveDoNome(v)).replace(/ · /g, " - ");
    const codigo = chave.split(" - ")[0].trim();
    const pelos = centroPorCodigo.get(chave) ?? centroPorCodigo.get(codigo);
    if (pelos) return pelos;
    const nomes = porNome.get(chave) ?? porNome.get(chave.split(" - ").slice(1).join(" - ").trim()) ?? [];
    return nomes.length === 1 ? nomes[0] : nomes.length > 1 ? ("REPETIDO" as const) : null;
  };
  return (valores: CamposDoColaborador): { motivos: string[]; cadastros: ColaboradorResolvido | null } => {
    const motivos: string[] = [];
    const unidade = unidadePorNome.get(chaveDoNome(valores.unidade));
    if (!valores.unidade) motivos.push("Sem a unidade.");
    else if (!unidade) motivos.push(`A unidade ${valores.unidade} não está cadastrada${ondeFalta}.`);
    const vinculo = tipoDoTexto(valores.tipo);
    if (!vinculo) motivos.push(valores.tipo ? `O tipo ${valores.tipo} não é CLT, PJ, Aprendiz nem Estagiário.` : "Sem o tipo (CLT, PJ, Aprendiz ou Estagiário).");
    const funcao = funcaoPorNome.get(semInativo(chaveDoNome(valores.funcao)));
    if (!valores.funcao) motivos.push("Sem o cargo.");
    else if (!funcao) motivos.push(`O cargo ${valores.funcao} não está cadastrado.`);
    else if (!funcao.ativo) motivos.push(`O cargo ${funcao.nome} está inativo.`);
    const centro = valores.centro ? centroDe(valores.centro) : null;
    if (!valores.centro) motivos.push("Sem o centro de custo.");
    else if (centro === "REPETIDO") motivos.push(`Há mais de um centro de custo com o nome ${valores.centro}: use o código.`);
    else if (!centro) motivos.push(`O centro de custo ${valores.centro} não está cadastrado${ondeFalta}.`);
    else if (!centro.ativo) motivos.push(`O centro de custo ${centro.codigoRM ?? centro.nomeRM} está inativo.`);
    if (motivos.length || !unidade || !vinculo || !funcao || !centro || centro === "REPETIDO") return { motivos, cadastros: null };
    return { motivos, cadastros: { unidadeNegocioId: unidade.id, vinculo, funcaoId: funcao.id, centroCustoId: centro.id } };
  };
}

/**
 * A prévia do Lançamento Inicial: os cadastros de cada linha e a Matrícula (08/12/2026: um número inteiro, opcional, que não se
 * repete na planilha).
 */
async function previaLancamentoInicial(db: Db, itens: Array<{ linha: number; valores: Record<string, string> }>) {
  const resolver = await resolvedorDeColaboradores(db);
  const gravar: Array<ColaboradorResolvido & { matricula: number | null; linhaArquivo: number }> = [];
  // A primeira linha de cada matrícula.
  const linhaDaMatricula = new Map<number, number>();
  for (const { linha, valores } of itens) {
    const m = matriculaDoTexto(valores.matricula);
    if (typeof m === "number" && !linhaDaMatricula.has(m)) linhaDaMatricula.set(m, linha);
  }
  const linhas: LinhaDaPrevia[] = itens.map(({ linha, valores }) => {
    const r = resolver(valores as CamposDoColaborador);
    const matricula = matriculaDoTexto(valores.matricula);
    const motivos = [...r.motivos];
    if (matricula === undefined) motivos.push(`Matrícula: “${valores.matricula}” não é um número inteiro.`);
    else if (matricula !== null && linhaDaMatricula.get(matricula) !== linha) motivos.push(`Matrícula repetida na planilha (linha ${linhaDaMatricula.get(matricula)}).`);
    if (!r.cadastros || motivos.length || matricula === undefined) return { linha, valores, situacao: "INVALIDA", motivo: motivos.join(" ") };
    gravar.push({ ...r.cadastros, matricula, linhaArquivo: linha });
    return { linha, valores, situacao: "NOVA" };
  });
  return { linhas, gravar };
}

/** "2026-11" → { ano, mes }. */
export function lerCompetencia(v: unknown) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(v ?? ""));
  const mes = m ? Number(m[2]) : 0;
  if (!m || mes < 1 || mes > 12) throw new ImportacaoColaboradoresError(400, "Escolha a competência do Lançamento Inicial (o mês do quadro).");
  return { ano: Number(m[1]), mes };
}

export const importacaoColaboradoresService = {
  /**
   * A prévia (sem `gravar`) ou a importação (com `gravar`, que recusa a planilha com alguma linha inválida). `competencia`
   * (aaaa-mm): a do Lançamento Inicial.
   */
  async importar(input: { tipo: TipoImportacaoColaboradores; nomeArquivo: string; conteudo: Uint8Array; competencia?: string; gravar: boolean; usuarioId: string }) {
    // O Lançamento Inicial com os Cadastros Gerais do exercício do ano da competência dele (14/12/2026, os Exercícios).
    const competencia = input.tipo === "lancamento-inicial" ? lerCompetencia(input.competencia) : null;
    return competencia ? noExercicioDoAno(competencia.ano, () => this.importarNoExercicio(input)) : this.importarNoExercicio(input);
  },

  /** O importar() já no exercício do Lançamento Inicial. */
  async importarNoExercicio(input: { tipo: TipoImportacaoColaboradores; nomeArquivo: string; conteudo: Uint8Array; competencia?: string; gravar: boolean; usuarioId: string }) {
    if (input.conteudo.length === 0) throw new ImportacaoColaboradoresError(400, "O arquivo enviado está vazio.");
    const db = getPrismaClient();
    // Com competências fechadas na Gestão de Colaboradores, o Lançamento Inicial não se importa (13/11/2026, pedido do Adão).
    const trava = await travaDoLancamentoInicial(db);
    if (input.tipo === "lancamento-inicial" && trava) throw new ImportacaoColaboradoresError(409, trava);
    const competencia = input.tipo === "lancamento-inicial" ? lerCompetencia(input.competencia) : null;
    const { aba, itens, presentes } = lerPlanilha(input.conteudo, input.tipo);
    if (itens.length === 0) throw new ImportacaoColaboradoresError(400, `A aba ${aba} não tem nenhuma linha preenchida abaixo do cabeçalho.`);

    const funcoes = input.tipo === "funcoes" ? await previaFuncoes(db, itens, presentes) : null;
    // A importação dos Cargos que apagaria o Lançamento Inicial também para com a trava (13/11/2026).
    if (funcoes && !funcoes.bloqueio && funcoes.naCarga && trava) {
      funcoes.bloqueio = `${funcoes.naCarga} ${plural(funcoes.naCarga, "cargo que sai da planilha está", "cargos que saem da planilha estão")} no Lançamento Inicial, e a importação o apagaria. ${trava}`;
    }
    const carga = input.tipo === "lancamento-inicial" ? await previaLancamentoInicial(db, itens) : null;
    const linhas = (funcoes ?? carga)!.linhas;
    const resumo = resumoDe(linhas);
    const anterior = carga || funcoes?.naCarga ? await db.colaboradorCargaInicial.findFirst({ select: { ano: true, mes: true } }) : null;
    const previa: PreviaColaboradores = {
      tipo: input.tipo,
      nomeArquivo: input.nomeArquivo,
      aba,
      // Nos cargos (07/12/2026), só as colunas que a planilha tem.
      colunas: COLUNAS[input.tipo].filter((c) => c.obrigatoria || presentes.has(c.chave)).map(({ chave, rotulo }) => ({ chave, rotulo })),
      linhas,
      resumo,
      ...(competencia ? { competencia: mesAno(competencia.ano, competencia.mes) } : {}),
      ...(carga ? { substitui: anterior ? { competencia: mesAno(anterior.ano, anterior.mes), colaboradores: await db.colaboradorCargaInicial.count() } : null } : {}),
      ...(funcoes
        ? {
            excluidas: { total: funcoes.saem.length, nomes: funcoes.rotulos.slice(0, 200) },
            bloqueio: funcoes.bloqueio,
            apagaLancamentoInicial:
              funcoes.naCarga && anterior ? { competencia: mesAno(anterior.ano, anterior.mes), colaboradores: await db.colaboradorCargaInicial.count(), funcoes: funcoes.naCarga } : null,
          }
        : {}),
    };
    if (!input.gravar) return previa;

    if (resumo.INVALIDA) {
      throw new ImportacaoColaboradoresError(
        409,
        `A importação foi cancelada: a planilha tem ${resumo.INVALIDA} ${plural(resumo.INVALIDA, "linha inválida", "linhas inválidas")}. Corrija a planilha (ou os cadastros) e escolha o arquivo de novo.`,
      );
    }
    if (funcoes) {
      if (funcoes.bloqueio) throw new ImportacaoColaboradoresError(409, `A importação foi cancelada: ${funcoes.bloqueio}`);
      // A substituição (11/11/2026): primeiro saem os que não estão na planilha (e, se ele usa algum, o Lançamento Inicial);
      // depois, os novos de uma vez (elaborados hoje, na Revisão 00) e os alterados um a um (com centenas de cargos, um a um, a
      // transação passava dos 5 s e era desfeita), sem mudar a revisão; por último, com a coluna, os Superiores Imediatos.
      const apagado = previa.apagaLancamentoInicial ?? null;
      await db.$transaction(
        async (tx) => {
          if (apagado) await tx.colaboradorCargaInicial.deleteMany({});
          if (funcoes.saem.length) await tx.colaboradorFuncao.deleteMany({ where: { id: { in: funcoes.saem.map((f) => f.id) } } });
          const hoje = hojeNoBrasil();
          const novas = funcoes.gravar.filter((g) => !g.id).map((g) => ({ ...g.dados, dataElaboracao: hoje, revisao: 0 }));
          if (novas.length) await tx.colaboradorFuncao.createMany({ data: novas });
          for (const g of funcoes.gravar) if (g.id) await tx.colaboradorFuncao.update({ where: { id: g.id }, data: g.dados });
          if (funcoes.comSuperior && funcoes.gravar.length) {
            const idPorNome = new Map((await tx.colaboradorFuncao.findMany({ select: { id: true, nome: true } })).map((f) => [chaveDoNome(f.nome), f.id]));
            for (const g of funcoes.gravar) {
              const id = idPorNome.get(chaveDoNome(g.dados.nome));
              if (id) await tx.colaboradorFuncao.update({ where: { id }, data: { superiorImediatoId: g.superior ? (idPorNome.get(g.superior) ?? null) : null } });
            }
          }
        },
        { timeout: 60_000 },
      );
      await auditar({
        usuarioId: input.usuarioId,
        acao: "IMPORTACAO",
        entidade: "colaborador_funcao",
        metadados: { arquivo: input.nomeArquivo, aba, novas: resumo.NOVA, alteradas: resumo.ALTERADA, iguais: resumo.IGUAL, excluidas: funcoes.saem.length, lancamentoInicialApagado: apagado },
      });
      if (apagado) {
        await auditar({
          usuarioId: input.usuarioId,
          acao: "EXCLUSAO",
          entidade: "colaborador_carga_inicial",
          antes: { competencia: apagado.competencia, colaboradores: apagado.colaboradores },
          metadados: { motivo: `importação dos cargos (${input.nomeArquivo}): ${apagado.funcoes} ${plural(apagado.funcoes, "cargo excluído estava", "cargos excluídos estavam")} no Lançamento Inicial` },
        });
      }
    }
    if (carga && competencia) {
      await db.$transaction(async (tx) => {
        await tx.colaboradorCargaInicial.deleteMany({});
        await tx.colaboradorCargaInicial.createMany({ data: carga.gravar.map((g) => ({ ...g, ano: competencia.ano, mes: competencia.mes })) });
      }, { timeout: 60_000 });
      await auditar({
        usuarioId: input.usuarioId,
        acao: "IMPORTACAO",
        entidade: "colaborador_carga_inicial",
        antes: previa.substitui ?? undefined,
        metadados: { arquivo: input.nomeArquivo, aba, competencia: previa.competencia, colaboradores: carga.gravar.length },
      });
    }
    return previa;
  },
};
