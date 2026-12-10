import type { Prisma } from "../../../generated/prisma/client.js";
import { plural } from "../../../utils/plural.js";
import { ROTULO_DO_TIPO } from "../../colaboradores/tiposDoColaborador.js";
import { travaDoLancamentoInicial } from "../../colaboradores/travaDoLancamentoInicial.js";
import { CAMPOS_DA_MATRIZ, GRUPO_DA_MATRIZ, hojeNoBrasil, textoComMarcadores, textoDaRevisao } from "../../colaboradores/camposDosCargos.js";
import type { Campo, DefinicaoCadastro, Opcao, Valores } from "./definicoesCadastros.js";
import { RegraCadastroError } from "./erroCadastro.js";
import { departamentoEUnidade } from "../../colaboradores/departamentoEUnidade.js";
import { matriculaDoTexto } from "../../colaboradores/matricula.js";

/**
 * Os cadastros da Gestão de Colaboradores (06/11/2026, pedido do Adão; a tela Cadastros dos Processos Administrativos), na
 * edição genérica dos cadastros: Cargos (antes, Funções), Movimentações (os tipos de movimentação do Quadro de Lotação),
 * Classificações (as de cada tipo) e o Lançamento Inicial (o quadro de lotação do início de um mês, um registro por
 * colaborador). A lista leva `emUso` em cada registro — o motivo de não poder ser excluído, ou nulo —, para a tela deixar o
 * Excluir do menu Ações só nos que não têm registros em outras telas; esses se inativam.
 */

type Db = Parameters<DefinicaoCadastro["listar"]>[0];

const texto = (v: unknown) => (v === undefined || v === null ? null : String(v).trim() || null);
const exigir = (v: unknown, rotulo: string) => {
  const t = texto(v);
  if (!t) throw new RegraCadastroError(400, `${rotulo} é obrigatório.`);
  return t;
};
const booleano = (v: unknown) => v === true || v === "true" || v === 1 || v === "1";
const ativoDe = (v: Valores) => (v.ativo === undefined ? true : booleano(v.ativo));
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const contem = (busca: string | undefined, ...campos: Array<string | null | undefined>) =>
  !busca || campos.some((c) => c && semAcento(c).includes(semAcento(busca)));
/** O nome sem repetir outro registro (sem diferença de maiúsculas); a mensagem cita o nome como está no cadastro. */
async function nomeLivre(achar: () => Promise<{ id: string; nome: string } | null>, id: string | null, mensagem: (nome: string) => string) {
  const outro = await achar();
  if (outro && outro.id !== id) throw new RegraCadastroError(409, mensagem(outro.nome));
}
/** A lista com o motivo de não excluir cada registro (`emUso`). */
async function comUso<T extends { id: string }>(itens: T[], uso: (id: string) => Promise<string | null>) {
  return Promise.all(itens.map(async (i) => ({ ...i, emUso: await uso(i.id) })));
}
const inativo = (ativo: boolean) => (ativo ? "" : " (inativa)");
/** "A, B e C". */
const emLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));
/** Os usos no Lançamento Inicial e nas movimentações do Quadro de Lotação, em texto. */
const usosNoQuadro = (carga: number, movimentacoes: number, cenarios = 0) =>
  [
    carga ? `${carga} ${plural(carga, "colaborador", "colaboradores")} do Lançamento Inicial` : "",
    movimentacoes ? `${movimentacoes} ${plural(movimentacoes, "movimentação", "movimentações")} do Quadro de Lotação` : "",
    // A aba Quadro de Lotação dos cenários analíticos (09/11/2026).
    cenarios ? `${cenarios} ${plural(cenarios, "linha", "linhas")} do Quadro de Lotação dos cenários analíticos` : "",
  ].filter(Boolean);

export const ROTULO_CONTAGEM: Record<string, string> = { POSITIVA: "Positiva", NEGATIVA: "Negativa", NULA: "Nula" };
export const ROTULO_APROVACAO: Record<string, string> = { AUTOMATICA: "Automática", MANUAL: "Manual" };
/** O Tipo de Movimentação do cadastro (09/12/2026): Admissão ou Demissão; desde 10/12/2026, também a Atualização. */
export const ROTULO_NATUREZA: Record<string, string> = { ADMISSAO: "Admissão", DEMISSAO: "Demissão", ATUALIZACAO: "Atualização" };
const opcoesDe = (rotulos: Record<string, string>): Opcao[] => Object.entries(rotulos).map(([valor, rotulo]) => ({ valor, rotulo }));

const opcoesFuncoes = async (db: Db) =>
  (await db.colaboradorFuncao.findMany({ orderBy: { nome: "asc" } })).map((f) => ({ valor: f.id, rotulo: `${f.nome}${f.ativo ? "" : " (inativo)"}` }));
/** Os cargos vigentes (07/12/2026: o Superior Imediato); o inativo só no cargo que já o tem. */
const opcoesSuperiores = async (db: Db): Promise<Opcao[]> =>
  (await db.colaboradorFuncao.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true, ativo: true } })).map((f) => ({
    valor: f.id,
    rotulo: `${f.nome}${f.ativo ? "" : " (inativo)"}`,
    ...(f.ativo ? {} : { soSeEscolhida: true }),
  }));
const opcoesTipos = async (db: Db) =>
  (await db.colaboradorTipoMovimentacao.findMany({ orderBy: [{ ordem: "asc" }, { nome: "asc" }] })).map((t) => ({ valor: t.id, rotulo: `${t.nome}${inativo(t.ativo)}` }));
const opcoesUnidades = async (db: Db) => (await db.unidadeNegocio.findMany({ orderBy: { codigo: "asc" } })).map((u) => ({ valor: u.id, rotulo: u.nome }));
const opcoesCentros = async (db: Db) =>
  (await db.centroCusto.findMany({ orderBy: [{ codigoRM: "asc" }, { nomeRM: "asc" }], select: { id: true, codigoRM: true, nomeRM: true, ativo: true } })).map((c) => ({
    valor: c.id,
    rotulo: `${c.codigoRM ? `${c.codigoRM} · ` : ""}${c.nomeRM}${c.ativo ? "" : " (inativo)"}`,
  }));

// ------------------------------------------------------------------------------------------------------------- cargos
/**
 * Os Cargos (07/12/2026, pedido do Adão: antes, as Funções; a entidade, a tabela e as ligações funcaoId ficam), com a descrição
 * do cargo: o CBO, o Superior Imediato (um cargo vigente), a Data de Elaboração / Revisão e a Revisão (do sistema: ao criar, o dia
 * e a 00; o Gravar como Revisão soma um e grava o dia), a Missão do Cargo, as Principais Atribuições (a coluna competencias) e as
 * Competências Comportamentais com marcadores, e a Matriz de Diferenciação por Senioridade.
 */
const camposDaMatriz: Campo[] = CAMPOS_DA_MATRIZ.map((m) => ({
  nome: m.nome,
  rotulo: m.rotulo,
  tipo: "texto",
  naTabela: false,
  matriz: { grupo: GRUPO_DA_MATRIZ, linha: m.linha, coluna: m.nivel },
  ...(m.tamanho === "curto" ? {} : { multilinha: true, linhas: m.tamanho === "medio" ? 2 : 4 }),
}));
/** O cargo como a tela o mostra: a Revisão com dois dígitos ("00"). */
const cargoNaTela = <T extends { revisao: number }>(f: T) => ({ ...f, revisao: textoDaRevisao(f.revisao) });

const funcoes: DefinicaoCadastro = {
  entidade: "colaboradores-funcoes",
  titulo: "Cargo",
  auditoria: "colaborador_funcao",
  criar: true,
  excluir: true,
  revisao: true,
  largo: true,
  explicacao:
    "A Data de Elaboração / Revisão e a Revisão são do sistema: ao criar, o dia e a 00; Gravar como Revisão passa à seguinte. Nas Principais Atribuições e nas " +
    "Competências Comportamentais, o Enter abre o parágrafo com o marcador ▪, e o Shift+Enter quebra a linha sem ele.",
  campos: [
    { nome: "nome", rotulo: "Cargo", tipo: "texto", obrigatorio: true, larguraInteira: true },
    { nome: "cbo", rotulo: "CBO", tipo: "texto", larguraInteira: true },
    { nome: "superiorImediatoId", rotulo: "Superior Imediato", tipo: "opcao", larguraInteira: true, semOProprio: true, opcoes: opcoesSuperiores },
    { nome: "dataElaboracao", rotulo: "Data de Elaboração / Revisão", rotuloColuna: "Data", tipo: "data", derivado: true, mesmaLinha: "revisao", estreita: true },
    { nome: "revisao", rotulo: "Revisão", tipo: "texto", derivado: true, mesmaLinha: "revisao", estreita: true },
    { nome: "descricao", rotulo: "Descrição", tipo: "texto", larguraInteira: true },
    { nome: "missao", rotulo: "Missão do Cargo", tipo: "texto", multilinha: true, larguraInteira: true, naTabela: false },
    { nome: "competencias", rotulo: "Principais Atribuições", tipo: "texto", multilinha: true, marcadores: true, larguraInteira: true, naTabela: false },
    { nome: "atividades", rotulo: "Atividades", tipo: "texto", multilinha: true, larguraInteira: true, naTabela: false },
    ...camposDaMatriz,
    { nome: "competenciasComportamentais", rotulo: "Competências Comportamentais", tipo: "texto", multilinha: true, marcadores: true, larguraInteira: true, naTabela: false },
    { nome: "ativo", rotulo: "Ativo", tipo: "booleano" },
  ],
  listar: async (db, busca) =>
    comUso(
      (await db.colaboradorFuncao.findMany({ orderBy: { nome: "asc" } })).filter((f) => contem(busca, f.nome, f.descricao, f.cbo)).map(cargoNaTela),
      (id) => funcoes.impedimentoExclusao!(db, id),
    ),
  ler: async (db, id) => {
    const f = await db.colaboradorFuncao.findUnique({ where: { id } });
    return f ? cargoNaTela(f) : null;
  },
  async preparar(db, v, id) {
    const nome = exigir(v.nome, "O cargo");
    await nomeLivre(() => db.colaboradorFuncao.findFirst({ where: { nome: { equals: nome, mode: "insensitive" } }, select: { id: true, nome: true } }), id, (n) => `Já existe o cargo ${n}.`);
    const cargos = await db.colaboradorFuncao.findMany({ select: { id: true, nome: true, ativo: true, superiorImediatoId: true, revisao: true } });
    const porId = new Map(cargos.map((c) => [c.id, c]));
    const atual = id ? porId.get(id) : undefined;
    const superiorImediatoId = texto(v.superiorImediatoId);
    if (superiorImediatoId) {
      const superior = porId.get(superiorImediatoId);
      if (!superior) throw new RegraCadastroError(400, "O cargo do Superior Imediato não existe.");
      if (superiorImediatoId === id) throw new RegraCadastroError(400, "O cargo não pode ser o Superior Imediato dele mesmo.");
      // O inativo só fica no cargo que já o tinha.
      if (!superior.ativo && superiorImediatoId !== atual?.superiorImediatoId) {
        throw new RegraCadastroError(400, `O cargo ${superior.nome} está inativo: escolha um cargo vigente para o Superior Imediato.`);
      }
      // Sem círculo: subindo pelos Superiores Imediatos a partir do escolhido, não se chega a este cargo.
      const vistos = new Set<string>();
      let c: typeof superior | undefined = superior;
      while (id && c && !vistos.has(c.id)) {
        if (c.superiorImediatoId === id) throw new RegraCadastroError(400, `O cargo ${superior.nome} está abaixo deste cargo (o Superior Imediato dele leva a este): escolha outro.`);
        vistos.add(c.id);
        c = c.superiorImediatoId ? porId.get(c.superiorImediatoId) : undefined;
      }
    }
    const comoRevisao = id !== null && booleano(v.__comoRevisao);
    const matriz = Object.fromEntries(CAMPOS_DA_MATRIZ.map((m) => [m.nome, texto(v[m.nome])]));
    return {
      nome,
      cbo: texto(v.cbo),
      superiorImediatoId,
      descricao: texto(v.descricao),
      missao: texto(v.missao),
      competencias: textoComMarcadores(v.competencias),
      atividades: texto(v.atividades),
      ...matriz,
      competenciasComportamentais: textoComMarcadores(v.competenciasComportamentais),
      ativo: ativoDe(v),
      // A data e a revisão: ao criar, o dia e a 00; no Gravar como Revisão, o dia e a seguinte; no Gravar, ficam.
      ...(id === null ? { dataElaboracao: hojeNoBrasil(), revisao: 0 } : comoRevisao ? { dataElaboracao: hojeNoBrasil(), revisao: (atual?.revisao ?? 0) + 1 } : {}),
    };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.ColaboradorFuncaoUncheckedCreateInput;
    return id ? (await db.colaboradorFuncao.update({ where: { id }, data: dados })).id : (await db.colaboradorFuncao.create({ data: dados })).id;
  },
  async impedimentoExclusao(db, id) {
    const [c, m, l, subordinados] = await Promise.all([
      db.colaboradorCargaInicial.count({ where: { funcaoId: id } }),
      db.colaboradorMovimentacao.count({ where: { funcaoId: id } }),
      db.cenarioLotacao.count({ where: { funcaoId: id } }),
      db.colaboradorFuncao.findMany({ where: { superiorImediatoId: id }, orderBy: { nome: "asc" }, select: { nome: true } }),
    ]);
    const usos = usosNoQuadro(c, m, l);
    if (usos.length) return `O cargo está em ${emLista(usos)}: inative-o em vez de excluir.`;
    const n = subordinados.length;
    const nomes = subordinados.map((x) => x.nome);
    return n
      ? `O cargo é o Superior Imediato ${plural(n, "do cargo", "dos cargos")} ${n > 5 ? `${nomes.slice(0, 5).join(", ")} e de mais ${n - 5}` : emLista(nomes)}: troque o Superior Imediato ${plural(n, "dele", "deles")} antes de excluir.`
      : null;
  },
  remover: async (db, id) => void (await db.colaboradorFuncao.delete({ where: { id } })),
};

// ------------------------------------------------------------------------------- movimentações (tipos de movimentação)
const movimentacoes: DefinicaoCadastro = {
  entidade: "colaboradores-movimentacoes",
  titulo: "Movimentação",
  auditoria: "colaborador_tipo_movimentacao",
  criar: true,
  excluir: true,
  explicacao:
    "A Contagem diz como a movimentação mexe no Quadro de Lotação: Positiva soma um colaborador, Negativa subtrai um, Nula não muda o quadro (as vagas). " +
    "Na aprovação Automática, a movimentação vale ao ser registrada; na Manual, fica Pendente até o gestor do centro de custo aprová-la ou recusá-la. " +
    "O Tipo de Movimentação Demissão libera a Origem e a Data de Admissão no registro da movimentação, no Quadro de Lotação. " +
    "A Atualização muda o centro de custo, o tipo ou o cargo de um colaborador do quadro (pela matrícula), com a contagem sempre Nula: tira um da linha anterior e soma um na nova.",
  campos: [
    { nome: "nome", rotulo: "Movimentação", tipo: "texto", obrigatorio: true, ajuda: "Ex.: Admissão, Reposição, Desligamento, Abertura de Vaga." },
    // Ao lado da Movimentação (09/12/2026, pedido do Adão): Admissão, Demissão ou (10/12/2026) Atualização; vazio nas demais (as vagas).
    {
      nome: "natureza",
      rotulo: "Tipo de Movimentação",
      tipo: "opcao",
      opcoes: async () => opcoesDe(ROTULO_NATUREZA),
      ajuda: "Na Demissão, o registro pede a Origem e a Data de Admissão. Na Atualização, o centro de custo, o tipo e o cargo da matrícula se editam.",
    },
    { nome: "descricao", rotulo: "Descrição", tipo: "texto", larguraInteira: true },
    { nome: "contagem", rotulo: "Tipo de Contagem", rotuloColuna: "Contagem", tipo: "opcao", obrigatorio: true, opcoes: async () => opcoesDe(ROTULO_CONTAGEM) },
    { nome: "aprovacao", rotulo: "Modelo de Aprovação", rotuloColuna: "Aprovação", tipo: "opcao", obrigatorio: true, opcoes: async () => opcoesDe(ROTULO_APROVACAO) },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  listar: async (db, busca) =>
    comUso(
      (await db.colaboradorTipoMovimentacao.findMany({ orderBy: [{ ordem: "asc" }, { nome: "asc" }] })).filter((t) =>
        contem(busca, t.nome, t.descricao, t.natureza ? ROTULO_NATUREZA[t.natureza] : null),
      ),
      (id) => movimentacoes.impedimentoExclusao!(db, id),
    ),
  ler: (db, id) => db.colaboradorTipoMovimentacao.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const nome = exigir(v.nome, "A movimentação");
    // O nome entra nas fórmulas dos indicadores ([MQL|nome] no editor; gravado pelo ID desde 30/11/2026).
    if (/[|[\]]/.test(nome)) throw new RegraCadastroError(400, "O nome não pode ter | [ ou ]: eles são da escrita das fórmulas.");
    await nomeLivre(() => db.colaboradorTipoMovimentacao.findFirst({ where: { nome: { equals: nome, mode: "insensitive" } }, select: { id: true, nome: true } }), id, (n) => `Já existe a movimentação ${n}.`);
    let contagem = exigir(v.contagem, "O tipo de contagem");
    const aprovacao = exigir(v.aprovacao, "O modelo de aprovação");
    if (!(contagem in ROTULO_CONTAGEM)) throw new RegraCadastroError(400, "Tipo de contagem inválido.");
    if (!(aprovacao in ROTULO_APROVACAO)) throw new RegraCadastroError(400, "Modelo de aprovação inválido.");
    const natureza = texto(v.natureza);
    if (natureza && !(natureza in ROTULO_NATUREZA)) throw new RegraCadastroError(400, "Tipo de movimentação inválido: Admissão, Demissão ou Atualização.");
    // A Atualização (10/12/2026) só troca a linha do colaborador no quadro: a contagem é sempre Nula.
    if (natureza === "ATUALIZACAO") contagem = "NULA";
    return { nome, descricao: texto(v.descricao), contagem, natureza, aprovacao, ativo: ativoDe(v) };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.ColaboradorTipoMovimentacaoCreateInput;
    return id
      ? (await db.colaboradorTipoMovimentacao.update({ where: { id }, data: dados })).id
      : (await db.colaboradorTipoMovimentacao.create({ data: { ...dados, ordem: (await db.colaboradorTipoMovimentacao.count()) + 1 } })).id;
  },
  async impedimentoExclusao(db, id) {
    const [c, m] = await Promise.all([db.colaboradorClassificacao.count({ where: { tipoMovimentacaoId: id } }), db.colaboradorMovimentacao.count({ where: { tipoMovimentacaoId: id } })]);
    const usos = [c ? `${c} ${plural(c, "classificação", "classificações")}` : "", m ? `${m} ${plural(m, "registro", "registros")} do Quadro de Lotação` : ""].filter(Boolean);
    if (usos.length) return `A movimentação tem ${emLista(usos)}: inative-a em vez de excluir.`;
    const indicadores = await indicadoresComAMovimentacao(db, id);
    return indicadores.length
      ? `A movimentação está na Metodologia ${plural(indicadores.length, "do indicador", "dos indicadores")} ${emLista(indicadores)} (Cadastros Gerais / Analítico, na aba do tipo de cada um): tire-a da fórmula antes de excluir.`
      : null;
  },
  remover: async (db, id) => void (await db.colaboradorTipoMovimentacao.delete({ where: { id } })),
};

/**
 * Os indicadores com a movimentação nas fórmulas (30/11/2026: o [MQL] pelo ID; o nome, num item que ainda o tenha): a
 * Metodologia, o Peso da Média e a Fórmula do Acumulado (a coluna do peso).
 */
async function indicadoresComAMovimentacao(db: Db, id: string): Promise<string[]> {
  const t = await db.colaboradorTipoMovimentacao.findUnique({ where: { id }, select: { nome: true } });
  const itens = [`[MQL|${id}]`, ...(t ? [`[MQL|${t.nome}]`] : [])];
  const comEla = await db.indicadorEstrutura.findMany({
    where: { OR: itens.flatMap((item) => [{ formula: { contains: item } }, { peso: { contains: item } }]) },
    orderBy: { ordem: "asc" },
    select: { nome: true },
  });
  return comEla.map((i) => i.nome);
}

// ----------------------------------------------------------------------------------------------------- classificações
const classificacoes: DefinicaoCadastro = {
  entidade: "colaboradores-classificacoes",
  titulo: "Classificação",
  auditoria: "colaborador_classificacao",
  criar: true,
  excluir: true,
  campos: [
    { nome: "tipoMovimentacaoId", rotulo: "Movimentação", tipo: "opcao", obrigatorio: true, opcoes: opcoesTipos },
    { nome: "nome", rotulo: "Classificação", tipo: "texto", obrigatorio: true },
    { nome: "descricao", rotulo: "Descrição", tipo: "texto", larguraInteira: true },
    { nome: "ativo", rotulo: "Ativa", tipo: "booleano" },
  ],
  listar: async (db, busca) =>
    comUso(
      (await db.colaboradorClassificacao.findMany({ orderBy: [{ tipoMovimentacao: { ordem: "asc" } }, { nome: "asc" }], include: { tipoMovimentacao: { select: { nome: true } } } }))
        .filter((c) => contem(busca, c.nome, c.descricao, c.tipoMovimentacao.nome))
        .map(({ tipoMovimentacao: _t, ...c }) => c),
      (id) => classificacoes.impedimentoExclusao!(db, id),
    ),
  ler: (db, id) => db.colaboradorClassificacao.findUnique({ where: { id } }),
  async preparar(db, v, id) {
    const tipoMovimentacaoId = exigir(v.tipoMovimentacaoId, "A movimentação");
    const tipo = await db.colaboradorTipoMovimentacao.findUnique({ where: { id: tipoMovimentacaoId }, select: { nome: true } });
    if (!tipo) throw new RegraCadastroError(400, "Movimentação inexistente.");
    const nome = exigir(v.nome, "A classificação");
    await nomeLivre(
      () => db.colaboradorClassificacao.findFirst({ where: { tipoMovimentacaoId, nome: { equals: nome, mode: "insensitive" } }, select: { id: true, nome: true } }),
      id,
      (n) => `Já existe a classificação ${n} em ${tipo.nome}.`,
    );
    return { tipoMovimentacaoId, nome, descricao: texto(v.descricao), ativo: ativoDe(v) };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.ColaboradorClassificacaoUncheckedCreateInput;
    return id ? (await db.colaboradorClassificacao.update({ where: { id }, data: dados })).id : (await db.colaboradorClassificacao.create({ data: dados })).id;
  },
  async impedimentoExclusao(db, id) {
    const m = await db.colaboradorMovimentacao.count({ where: { classificacaoId: id } });
    return m ? `A classificação está em ${m} ${plural(m, "movimentação", "movimentações")} do Quadro de Lotação: inative-a em vez de excluir.` : null;
  },
  remover: async (db, id) => void (await db.colaboradorClassificacao.delete({ where: { id } })),
};

// ------------------------------------------------------------------------------------------------- lançamento inicial
/** O Tipo do colaborador (16/11/2026: com o Aprendiz e o Estagiário; tiposDoColaborador.ts). */
export const ROTULO_VINCULO: Record<string, string> = ROTULO_DO_TIPO;
const mesAno = (ano: number, mes: number) => `${String(mes).padStart(2, "0")}/${ano}`;

/** A competência do Lançamento Inicial em vigor (todos os registros são do mesmo mês), ou nula sem nenhum. */
export async function competenciaDaCarga(db: Db) {
  const c = await db.colaboradorCargaInicial.findFirst({ select: { ano: true, mes: true } });
  return c ? { ano: c.ano, mes: c.mes } : null;
}

const lancamentoInicial: DefinicaoCadastro = {
  entidade: "colaboradores-lancamento-inicial",
  titulo: "Colaborador do Lançamento Inicial",
  auditoria: "colaborador_carga_inicial",
  criar: true,
  excluir: true,
  explicacao: "Um colaborador do quadro de lotação do início da competência do Lançamento Inicial. Para trocar a competência, importe a planilha de novo.",
  // Com competências fechadas na Gestão de Colaboradores, o quadro inicial não muda (13/11/2026, pedido do Adão).
  trava: travaDoLancamentoInicial,
  // A tabela com só as colunas do modal (16/11/2026, pedido do Adão): sem a Competência (no destaque acima da tabela); com a
  // Matrícula depois do Tipo (08/12/2026). Sem os
  // valores do colaborador (17/11/2026, pedido do Adão: os salários e os benefícios saíram da tela e da importação; as colunas do
  // banco ficam, sem uso, até a migração que as tira).
  campos: [
    { nome: "competencia", rotulo: "Competência", tipo: "texto", derivado: true, noFormulario: false, naTabela: false, estreita: true },
    { nome: "unidadeNegocioId", rotulo: "Unidade", tipo: "opcao", obrigatorio: true, opcoes: opcoesUnidades },
    { nome: "vinculo", rotulo: "Tipo", tipo: "opcao", obrigatorio: true, opcoes: async () => opcoesDe(ROTULO_VINCULO) },
    // A Matrícula depois do Tipo (08/12/2026, pedido do Adão): inteira, opcional, sem repetir no Lançamento Inicial.
    { nome: "matricula", rotulo: "Matrícula", tipo: "inteiro", estreita: true },
    // O Cargo com a largura das duas colunas do modal (16/11/2026, pedido do Adão).
    { nome: "funcaoId", rotulo: "Cargo", tipo: "opcao", obrigatorio: true, larguraInteira: true, opcoes: opcoesFuncoes },
    { nome: "centroCustoId", rotulo: "Centro de Custo", tipo: "opcao", obrigatorio: true, larguraInteira: true, opcoes: opcoesCentros },
  ],
  async listar(db, busca) {
    const [itens, du] = await Promise.all([
      db.colaboradorCargaInicial.findMany({
        orderBy: [{ centroCusto: { codigoRM: "asc" } }, { funcao: { nome: "asc" } }, { linhaArquivo: "asc" }],
        include: { funcao: { select: { nome: true } }, centroCusto: { select: { codigoRM: true, nomeRM: true, departamento: true, departamentoSigla: true } } },
      }),
      departamentoEUnidade(db),
    ]);
    return itens
      .filter((i) => contem(busca, i.funcao.nome, i.centroCusto.nomeRM, i.centroCusto.codigoRM, ROTULO_VINCULO[i.vinculo], i.matricula === null ? null : String(i.matricula)))
      .map(({ funcao: _f, centroCusto, ...i }) => {
        // O departamento (do cadastro Departamentos, pelo grupo da DRE do centro) e a unidade, para os quadros de destaque (18/11/2026).
        const d = du.departamento(centroCusto);
        const u = du.unidade(i.unidadeNegocioId);
        return {
          ...i,
          competencia: mesAno(i.ano, i.mes),
          emUso: null,
          departamentoDoCadastro: d?.nome ?? null,
          ordemDoDepartamento: d?.ordem ?? null,
          unidade: u?.nome ?? null,
          ordemDaUnidade: u?.ordem ?? null,
        };
      });
  },
  ler: async (db, id) => {
    const i = await db.colaboradorCargaInicial.findUnique({ where: { id } });
    return i ? { ...i, competencia: mesAno(i.ano, i.mes) } : null;
  },
  async preparar(db, v, id) {
    const atual = id ? await db.colaboradorCargaInicial.findUnique({ where: { id }, select: { ano: true, mes: true } }) : await competenciaDaCarga(db);
    if (!atual) throw new RegraCadastroError(409, "Importe primeiro o Lançamento Inicial: a importação pede a competência do quadro.");
    const vinculo = exigir(v.vinculo, "O tipo");
    if (!(vinculo in ROTULO_VINCULO)) throw new RegraCadastroError(400, "Tipo inválido: CLT, PJ, Aprendiz ou Estagiário.");
    const unidadeNegocioId = exigir(v.unidadeNegocioId, "A unidade");
    const funcaoId = exigir(v.funcaoId, "O cargo");
    const centroCustoId = exigir(v.centroCustoId, "O centro de custo");
    const [u, f, c] = await Promise.all([
      db.unidadeNegocio.findUnique({ where: { id: unidadeNegocioId }, select: { id: true } }),
      db.colaboradorFuncao.findUnique({ where: { id: funcaoId }, select: { id: true } }),
      db.centroCusto.findUnique({ where: { id: centroCustoId }, select: { id: true } }),
    ]);
    if (!u || !f || !c) throw new RegraCadastroError(400, "Unidade, cargo ou centro de custo inexistente.");
    const matricula = matriculaDoTexto(v.matricula);
    if (matricula === undefined) throw new RegraCadastroError(400, "A matrícula é um número inteiro, sem pontos nem letras.");
    if (matricula !== null) {
      const outro = await db.colaboradorCargaInicial.findFirst({ where: { matricula, ...(id ? { id: { not: id } } : {}) }, select: { id: true } });
      if (outro) throw new RegraCadastroError(409, `A matrícula ${matricula} já está em outro colaborador do Lançamento Inicial.`);
    }
    return { ano: atual.ano, mes: atual.mes, unidadeNegocioId, vinculo, matricula, funcaoId, centroCustoId };
  },
  async gravar(db, d, id) {
    const dados = d as Prisma.ColaboradorCargaInicialUncheckedCreateInput;
    return id ? (await db.colaboradorCargaInicial.update({ where: { id }, data: dados })).id : (await db.colaboradorCargaInicial.create({ data: dados })).id;
  },
  remover: async (db, id) => void (await db.colaboradorCargaInicial.delete({ where: { id } })),
};

export const DEFINICOES_COLABORADORES: DefinicaoCadastro[] = [funcoes, movimentacoes, classificacoes, lancamentoInicial];
