import { exercicioAtual } from "../../../lib/exercicio.js";
import { chaveDoProduto, type TipoDoPlannix } from "../../importacoes/plannix/fontesPlannix.js";
import { COLUNAS_DA_TAREFA } from "../../resultadosLinha/alocacaoNasLinhas.js";
import { nomeDaUnidade } from "../nomesDasUnidades.js";
import type { Campo, DefinicaoCadastro, Opcao, Valores } from "./definicoesCadastros.js";
import { RegraCadastroError } from "./erroCadastro.js";

/**
 * As abas Tarefas e Produtos de Cadastros Gerais › Controladoria (18/12/2026, pedido do Adão: "deixe-as com a aparência da aba
 * Departamentos, com os botões de edição à direita da tabela, abrindo um modal de criação / edição"), na edição genérica dos
 * cadastros: a tabela com o lápis em cada registro, o Incluir (o Novo) e o modal comum, com a exclusão dentro dele.
 *
 * - Tarefas: a Correspondência Tarefa × Linha, cada tarefa das requisições e das notas fiscais com a linha de cada unidade e
 *   departamento do custo (as colunas de COLUNAS_DA_TAREFA), cada coluna com as linhas da unidade dela. No banco, uma linha por tarefa
 *   e coluna (CorrespondenciaTarefa); na tela, um registro por tarefa, cujo ID é o nome dela (em base64url, para caber no endereço). O
 *   nome é a chave (o do RM) e só se digita na inclusão; para corrigi-lo, exclui-se e inclui-se de novo.
 * - Produtos: os produtos do Plannix (ProdutoPlannix) com a linha das peças em cada Lista Operacional da origem Plannix, entre as
 *   linhas vigentes (as de produto e as de Serviços, agrupadas pela unidade no modal).
 *
 * As listas guardam o Código da linha (o valor das opções): o Código não muda, e a Estrutura vem escolhida nas colunas da Matriz
 * da tarefa nova pelo Código. A linha desativada aparece com "(Desativada)" só no registro que já a tem.
 */

type Db = Parameters<DefinicaoCadastro["listar"]>[0];

const texto = (v: unknown) => (v === undefined || v === null ? null : String(v).trim() || null);
const exigir = (v: unknown, rotulo: string) => {
  const t = texto(v);
  if (!t) throw new RegraCadastroError(400, `${rotulo} é obrigatório.`);
  return t;
};
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const contem = (busca: string | undefined, ...campos: Array<string | null | undefined>) => !busca || campos.some((c) => c && semAcento(c).includes(semAcento(busca)));

/** As linhas que se escolhem: as do cadastro Linhas (sem as de faturamento das medições). */
const TIPOS_DE_LINHA = ["PRODUTO", "OBRA"] as const;
type LinhaDaOpcao = { id: string; codigo: string; nome: string; ativo: boolean; unidade: number | null };

async function linhasDoCadastro(db: Db): Promise<LinhaDaOpcao[]> {
  const ls = await db.linha.findMany({
    where: { tipo: { in: [...TIPOS_DE_LINHA] } },
    orderBy: { ordem: "asc" },
    select: { id: true, codigo: true, nome: true, ativo: true, unidadeNegocio: { select: { codigo: true } } },
  });
  return ls.map(({ unidadeNegocio, ...l }) => ({ ...l, unidade: unidadeNegocio?.codigo ?? null }));
}

const opcaoDaLinha = (l: LinhaDaOpcao, comSecao: boolean): Opcao => ({
  valor: l.codigo,
  rotulo: l.ativo ? l.nome : `${l.nome} (Desativada)`,
  ...(comSecao && l.unidade !== null ? { secao: nomeDaUnidade(l.unidade) } : {}),
  ...(l.ativo ? {} : { soSeEscolhida: true }),
});

/**
 * A linha escolhida numa coluna: o Código de uma linha do cadastro (da unidade, quando a coluna tem uma), ativa ou a que o registro
 * já tinha; devolve o ID dela.
 */
function linhaEscolhida(codigo: string, linhas: LinhaDaOpcao[], coluna: { rotulo: string; unidade?: number }, gravada: string | null, de: string): string {
  const l = linhas.find((x) => x.codigo === codigo);
  if (!l) throw new RegraCadastroError(400, `${de}: a linha ${codigo} da coluna ${coluna.rotulo} não está no cadastro Linhas deste exercício.`);
  if (coluna.unidade !== undefined && l.unidade !== coluna.unidade) throw new RegraCadastroError(400, `${de}: a linha ${l.nome} não é da unidade da coluna ${coluna.rotulo}.`);
  if (!l.ativo && l.id !== gravada) throw new RegraCadastroError(400, `${de}: a linha ${l.nome} da coluna ${coluna.rotulo} está desativada.`);
  return l.id;
}

// ------------------------------------------------------------------------------------------------------------------- tarefas
/** O nome da tarefa como o SIG compara (sem diferença de maiúsculas e de espaços). */
export const nomeDaTarefa = (t: string) => t.trim().replace(/\s+/g, " ").toUpperCase();
const idDaTarefa = (tarefa: string) => Buffer.from(tarefa, "utf8").toString("base64url");
const tarefaDoId = (id: string) => Buffer.from(id, "base64url").toString("utf8");

/** A ajuda de cada coluna: o custo que ela leva à linha. */
const AJUDA_DA_COLUNA: Record<string, string> = {
  PRODUCAO_MATRIZ: "A linha dos custos de produção da Matriz com esta tarefa.",
  PRODUCAO_FILIAL: "A linha dos custos de produção da Filial com esta tarefa.",
  DVV_MATRIZ: "A linha das despesas variáveis de venda da Matriz com esta tarefa.",
  DVV_FILIAL: "A linha das despesas variáveis de venda da Filial com esta tarefa.",
  DVV_SERVICOS: "A linha das despesas variáveis de venda de Serviços com esta tarefa.",
  SERVICOS: "A linha dos custos de serviços (CSM e CSC) com esta tarefa.",
};

/** As ligações de uma tarefa no exercício: a linha (ID e Código) de cada coluna. */
async function ligacoesDa(db: Db, tarefa: string) {
  return db.correspondenciaTarefa.findMany({ where: { tarefa }, select: { coluna: true, linhaId: true, linha: { select: { codigo: true } } } });
}

const tarefas: DefinicaoCadastro = {
  entidade: "tarefas",
  titulo: "Tarefa",
  auditoria: "correspondencia_tarefa",
  criar: true,
  excluir: true,
  explicacao:
    "A linha de cada coluna leva à linha os custos da tarefa naquela unidade e departamento (Produção, DVV ou Serviços); cada coluna lista só as linhas da unidade dela, e em branco a tarefa não tem linha ali. A unidade e a conta do custo não mudam.",
  campos: [
    {
      nome: "tarefa",
      rotulo: "Tarefa",
      tipo: "texto",
      obrigatorio: true,
      somenteNaCriacao: true,
      larguraInteira: true,
      ajuda: "O nome da tarefa como o RM o manda nas requisições e nas notas fiscais (sem diferença de maiúsculas e de espaços). Não muda depois: para corrigi-lo, exclua a tarefa e inclua de novo.",
    },
    ...COLUNAS_DA_TAREFA.map(
      (c): Campo => ({
        nome: c.coluna,
        rotulo: c.rotulo,
        tipo: "opcao",
        ajuda: AJUDA_DA_COLUNA[c.coluna],
        // Nas colunas da Matriz, a Estrutura (a única linha dela) já vem escolhida na tarefa nova.
        ...(c.unidade === 1 ? { padrao: "ESTRUTURA" } : {}),
        opcoes: async (db) => (await linhasDoCadastro(db)).filter((l) => l.unidade === c.unidade).map((l) => opcaoDaLinha(l, false)),
      }),
    ),
  ],
  async listar(db, busca) {
    const ligacoes = await db.correspondenciaTarefa.findMany({ select: { tarefa: true, coluna: true, linha: { select: { codigo: true } } }, orderBy: [{ tarefa: "asc" }, { coluna: "asc" }] });
    const porTarefa = new Map<string, Valores>();
    for (const l of ligacoes) {
      const r = porTarefa.get(l.tarefa) ?? { id: idDaTarefa(l.tarefa), tarefa: l.tarefa };
      r[l.coluna] = l.linha.codigo;
      porTarefa.set(l.tarefa, r);
    }
    return [...porTarefa.values()].filter((r) => contem(busca, String(r.tarefa)));
  },
  async ler(db, id) {
    const tarefa = tarefaDoId(id);
    const ligacoes = tarefa ? await ligacoesDa(db, tarefa) : [];
    if (!ligacoes.length) return null;
    return { id, tarefa, ...Object.fromEntries(ligacoes.map((l) => [l.coluna, l.linha.codigo])) };
  },
  async preparar(db, v, id) {
    const tarefa = id ? tarefaDoId(id) : nomeDaTarefa(exigir(v.tarefa, "A tarefa"));
    const gravadas = new Map(id ? (await ligacoesDa(db, tarefa)).map((l) => [l.coluna as string, l.linhaId]) : []);
    if (!id) {
      const outra = (await db.correspondenciaTarefa.findMany({ select: { tarefa: true }, distinct: ["tarefa"] })).find((t) => nomeDaTarefa(t.tarefa) === tarefa);
      if (outra) throw new RegraCadastroError(409, `Já existe a tarefa ${outra.tarefa}.`);
    }
    const linhas = await linhasDoCadastro(db);
    const ligacoes: Record<string, string> = {};
    for (const c of COLUNAS_DA_TAREFA) {
      const codigo = texto(v[c.coluna]);
      if (codigo) ligacoes[c.coluna] = linhaEscolhida(codigo, linhas, c, gravadas.get(c.coluna) ?? null, `Na tarefa ${tarefa}`);
    }
    if (!Object.keys(ligacoes).length) throw new RegraCadastroError(400, "Escolha a linha de ao menos uma coluna: sem nenhuma, a tarefa não leva custo a linha nenhuma.");
    return { tarefa, ligacoes };
  },
  async gravar(db, dados) {
    const tarefa = String(dados.tarefa);
    const ligacoes = dados.ligacoes as Record<string, string>;
    const exercicio = await exercicioAtual();
    // As ligações da tarefa são gravadas de novo (a coluna em branco deixa de ter linha), numa transação.
    await db.$transaction(async (tx) => {
      await tx.correspondenciaTarefa.deleteMany({ where: { tarefa, exercicio } });
      for (const c of COLUNAS_DA_TAREFA) {
        const linhaId = ligacoes[c.coluna];
        if (linhaId) await tx.correspondenciaTarefa.create({ data: { tarefa, coluna: c.coluna, linhaId, exercicio } });
      }
    });
    return idDaTarefa(tarefa);
  },
  async remover(db, id) {
    await db.correspondenciaTarefa.deleteMany({ where: { tarefa: tarefaDoId(id), exercicio: await exercicioAtual() } });
  },
};

// ------------------------------------------------------------------------------------------------------------------ produtos
/** As colunas dos Produtos: a Lista Operacional do Plannix e o campo da linha no cadastro. */
export const COLUNAS_DO_PRODUTO = [
  { coluna: "PROJETO", rotulo: "Projeto", lista: "Projetos", campo: "linhaProjetoId" },
  { coluna: "PRODUCAO", rotulo: "Produção", lista: "Produção", campo: "linhaProducaoId" },
  { coluna: "EXPEDICAO", rotulo: "Expedição", lista: "Expedição", campo: "linhaExpedicaoId" },
  { coluna: "MONTAGEM", rotulo: "Montagem", lista: "Montagem", campo: "linhaMontagemId" },
] as const satisfies ReadonlyArray<{ coluna: TipoDoPlannix; rotulo: string; lista: string; campo: string }>;

const comAsLinhas = { linhaProjeto: { select: { codigo: true } }, linhaProducao: { select: { codigo: true } }, linhaExpedicao: { select: { codigo: true } }, linhaMontagem: { select: { codigo: true } } } as const;
type ProdutoComLinhas = { id: string; nome: string; linhaProjeto: { codigo: string } | null; linhaProducao: { codigo: string } | null; linhaExpedicao: { codigo: string } | null; linhaMontagem: { codigo: string } | null };
const naTela = (p: ProdutoComLinhas): Valores => ({
  id: p.id,
  nome: p.nome,
  PROJETO: p.linhaProjeto?.codigo ?? null,
  PRODUCAO: p.linhaProducao?.codigo ?? null,
  EXPEDICAO: p.linhaExpedicao?.codigo ?? null,
  MONTAGEM: p.linhaMontagem?.codigo ?? null,
});

const produtos: DefinicaoCadastro = {
  entidade: "produtos",
  titulo: "Produto",
  auditoria: "produto_plannix",
  criar: true,
  excluir: true,
  explicacao:
    "A linha das peças do produto em cada Lista Operacional da origem Plannix; em branco, o produto fica fora daquela lista. A peça numa linha de Serviços fica na unidade Serviços (veja o Como Usar da aba).",
  campos: [
    {
      nome: "nome",
      rotulo: "Produto",
      tipo: "texto",
      obrigatorio: true,
      larguraInteira: true,
      ajuda: "O produto como o Plannix o chama (por exemplo, LAJE ALVEOLAR), sem diferença de maiúsculas e acentos.",
    },
    ...COLUNAS_DO_PRODUTO.map(
      (c): Campo => ({
        nome: c.coluna,
        rotulo: c.rotulo,
        tipo: "opcao",
        ajuda: `A linha das peças do produto na lista ${c.lista} da origem Plannix; em branco, o produto fica fora dela.`,
        opcoes: async (db) => (await linhasDoCadastro(db)).map((l) => opcaoDaLinha(l, true)),
      }),
    ),
  ],
  async listar(db, busca) {
    const ps = await db.produtoPlannix.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true, ...comAsLinhas } });
    return ps.map(naTela).filter((p) => contem(busca, String(p.nome)));
  },
  async ler(db, id) {
    const p = await db.produtoPlannix.findUnique({ where: { id }, select: { id: true, nome: true, ...comAsLinhas } });
    return p ? naTela(p) : null;
  },
  async preparar(db, v, id) {
    const nome = exigir(v.nome, "O produto").replace(/\s+/g, " ").toUpperCase();
    const outro = (await db.produtoPlannix.findMany({ select: { id: true, nome: true } })).find((p) => p.id !== id && chaveDoProduto(p.nome) === chaveDoProduto(nome));
    if (outro) throw new RegraCadastroError(409, `Já existe o produto ${outro.nome}.`);
    const gravado = id ? await db.produtoPlannix.findUnique({ where: { id } }) : null;
    const linhas = await linhasDoCadastro(db);
    const dados: Record<string, unknown> = { nome };
    for (const c of COLUNAS_DO_PRODUTO) {
      const codigo = texto(v[c.coluna]);
      dados[c.campo] = codigo ? linhaEscolhida(codigo, linhas, c, gravado?.[c.campo] ?? null, `No produto ${nome}`) : null;
    }
    return dados;
  },
  async gravar(db, d, id) {
    const dados = d as { nome: string; linhaProjetoId: string | null; linhaProducaoId: string | null; linhaExpedicaoId: string | null; linhaMontagemId: string | null };
    if (id) return (await db.produtoPlannix.update({ where: { id }, data: dados })).id;
    return (await db.produtoPlannix.create({ data: { ...dados, exercicio: await exercicioAtual() } })).id;
  },
  // As importações guardam a linha de cada peça: o produto não é referenciado.
  remover: async (db, id) => void (await db.produtoPlannix.delete({ where: { id } })),
};

export const DEFINICOES_TAREFAS_E_PRODUTOS: DefinicaoCadastro[] = [tarefas, produtos];
